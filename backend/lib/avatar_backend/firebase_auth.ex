defmodule AvatarBackend.FirebaseAuth do
  require Logger

  @max_token_age_seconds 3_600
  @max_clock_skew_seconds 300

  @doc """
  Verifies the Firebase ID token with Google, then validates critical claims.
  """
  def verify_token(nil), do: {:error, :missing_token}
  def verify_token("Bearer " <> token), do: verify_token(token)
  def verify_token("bearer " <> token), do: verify_token(token)

  def verify_token(token) when is_binary(token) do
    token = String.trim(token)

    cond do
      token == "" ->
        {:error, :missing_token}

      byte_size(token) > 8192 ->
        {:error, :invalid_token}

      true ->
        verify_trimmed_token(token)
    end
  end

  def verify_token(_), do: {:error, :invalid_token}

  defp verify_trimmed_token(token) do
    with {:ok, payload} <- decode_jwt_payload(token),
         :ok <- check_claims(payload),
         :ok <- verify_with_google(token, payload) do
      {:ok, payload}
    else
      err ->
        Logger.warning("Firebase token verification failed: #{inspect(err)}")
        {:error, :invalid_token}
    end
  end

  defp decode_jwt_payload(token) do
    case String.split(token, ".") do
      [_, payload_b64, _] ->
        padded = pad_base64(payload_b64)

        case Base.url_decode64(padded) do
          {:ok, json_bytes} ->
            {:ok, :json.decode(json_bytes)}

          _ ->
            {:error, :invalid_payload}
        end

      _ ->
        {:error, :invalid_token_format}
    end
  end

  defp pad_base64(str) do
    case rem(byte_size(str), 4) do
      0 -> str
      2 -> str <> "=="
      3 -> str <> "="
      _ -> str
    end
  end

  defp check_claims(payload) do
    now = System.system_time(:second)
    exp = Map.get(payload, "exp")
    iat = Map.get(payload, "iat")
    auth_time = Map.get(payload, "auth_time")
    iss = Map.get(payload, "iss")
    aud = Map.get(payload, "aud")
    sub = Map.get(payload, "sub")
    project_id = project_id()
    issuer = if project_id, do: "https://securetoken.google.com/#{project_id}", else: nil

    cond do
      is_nil(project_id) ->
        {:error, :missing_project_id}

      !is_integer(exp) or exp < now ->
        {:error, :token_expired}

      is_integer(iat) and iat > now + @max_clock_skew_seconds ->
        {:error, :issued_in_future}

      is_integer(auth_time) and auth_time > now + @max_clock_skew_seconds ->
        {:error, :auth_time_in_future}

      !is_integer(auth_time) ->
        {:error, :missing_auth_time}

      is_integer(auth_time) and now - auth_time > @max_token_age_seconds ->
        {:error, :auth_session_stale}

      iss != issuer ->
        {:error, :invalid_issuer}

      aud != project_id ->
        {:error, :invalid_audience}

      get_in(payload, ["firebase", "sign_in_provider"]) == "anonymous" ->
        {:error, :anonymous_auth}

      get_in(payload, ["firebase", "sign_in_provider"]) != "google.com" ->
        {:error, :unsupported_auth_provider}

      Map.get(payload, "email_verified") == false ->
        {:error, :email_not_verified}

      not valid_email?(Map.get(payload, "email")) ->
        {:error, :missing_email}

      !valid_uid?(sub) ->
        {:error, :invalid_subject}

      true ->
        :ok
    end
  end

  defp valid_uid?(uid) when is_binary(uid) do
    byte_size(uid) > 0 and byte_size(uid) <= 128 and String.match?(uid, ~r/^[A-Za-z0-9._-]+$/)
  end

  defp valid_uid?(_), do: false

  defp valid_email?(email) when is_binary(email) do
    byte_size(email) > 0 and byte_size(email) <= 320 and String.match?(email, ~r/^[^\s@]+@[^\s@]+\.[^\s@]+$/)
  end

  defp valid_email?(_), do: false

  defp verify_with_google(token, payload) do
    if Application.get_env(:avatar_backend, :verify_firebase_signature, true) do
      with {:ok, api_key} <- firebase_api_key(),
           {:ok, local_id} <- lookup_account(token, api_key),
           true <- local_id == Map.get(payload, "sub") do
        :ok
      else
        false -> {:error, :subject_mismatch}
        error -> error
      end
    else
      :ok
    end
  end

  defp lookup_account(token, api_key) do
    url =
      "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=#{URI.encode_www_form(api_key)}"

    body =
      %{"idToken" => token}
      |> :json.encode()
      |> IO.iodata_to_binary()

    headers = [{"content-type", "application/json"}]

    case AvatarBackend.HttpClient.request(:post, url, headers, body) do
      {:ok, {{_, status, _}, _headers, response_body}} when status in 200..299 ->
        case safe_decode_json(response_body) do
          {:ok, %{"users" => [%{"localId" => local_id} = user | _]}} when is_binary(local_id) ->
            cond do
              Map.get(user, "disabled") == true ->
                {:error, :account_disabled}

              Map.get(user, "emailVerified") == false ->
                {:error, :email_not_verified}

              true ->
                {:ok, local_id}
            end

          _ ->
            {:error, :firebase_lookup_rejected_token}
        end

      {:ok, {{_, status, _}, _headers, _response_body}} ->
        {:error, {:firebase_lookup_failed, status}}

      {:error, reason} ->
        {:error, {:firebase_lookup_unavailable, reason}}
    end
  end

  defp safe_decode_json(body) do
    {:ok, :json.decode(body)}
  rescue
    _ -> {:error, :bad_json}
  end

  defp project_id do
    case Application.get_env(:avatar_backend, :firebase_project_id) do
      id when is_binary(id) and id != "" -> id
      _ -> nil
    end
  end

  defp firebase_api_key do
    case Application.get_env(:avatar_backend, :firebase_api_key) do
      value when is_binary(value) and value != "" -> {:ok, value}
      _ -> {:error, :missing_firebase_api_key}
    end
  end
end
