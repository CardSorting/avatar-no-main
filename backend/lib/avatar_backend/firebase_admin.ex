defmodule AvatarBackend.FirebaseAdmin do
  @moduledoc """
  Obtains Google OAuth access tokens from a Firebase service account for
  privileged Firestore operations. Falls back to the caller's ID token when
  no service account is configured (local development).
  """
  use GenServer

  @scope "https://www.googleapis.com/auth/datastore"
  @cloud_platform_scope "https://www.googleapis.com/auth/cloud-platform"
  @token_refresh_buffer_seconds 60

  def start_link(_opts) do
    GenServer.start_link(__MODULE__, %{}, name: __MODULE__)
  end

  @doc """
  Returns `{:ok, access_token}` when a service account is configured,
  otherwise `{:error, :service_account_unconfigured}`.
  """
  def get_access_token do
    case service_account_credentials() do
      {:ok, _} -> GenServer.call(__MODULE__, {:get_token, @scope}, 15_000)
      error -> error
    end
  end

  def get_cloud_platform_token do
    case service_account_credentials() do
      {:ok, _} -> GenServer.call(__MODULE__, {:get_token, @cloud_platform_scope}, 15_000)
      error -> error
    end
  end

  @doc """
  Prefers a service-account token for Firestore REST calls and falls back to
  the verified user ID token during local development.
  """
  def firestore_bearer_token(user_token) do
    case get_access_token() do
      {:ok, admin_token} -> admin_token
      {:error, _} -> user_token
    end
  end

  @impl true
  def init(state), do: {:ok, state}

  @impl true
  def handle_call({:get_token, scope}, _from, state) do
    now = System.system_time(:second)

    case Map.get(state, scope) do
      %{token: token, expires_at: expires_at}
      when is_binary(token) and expires_at > now + @token_refresh_buffer_seconds ->
        {:reply, {:ok, token}, state}

      _ ->
        with {:ok, credentials} <- service_account_credentials(),
             {:ok, token, expires_in} <- fetch_access_token(credentials, scope) do
          {:reply, {:ok, token}, Map.put(state, scope, %{token: token, expires_at: now + expires_in})}
        else
          error -> {:reply, error, state}
        end
    end
  end

  defp service_account_credentials do
    cond do
      json = Application.get_env(:avatar_backend, :firebase_service_account_json) ->
        decode_service_account(json)

      path = Application.get_env(:avatar_backend, :firebase_service_account_path) ->
        read_service_account_file(path)

      json = System.get_env("FIREBASE_SERVICE_ACCOUNT_JSON") ->
        decode_service_account(json)

      path = System.get_env("GOOGLE_APPLICATION_CREDENTIALS") ->
        read_service_account_file(path)

      cloud_run?() ->
        {:ok, :metadata_server}

      true ->
        {:error, :service_account_unconfigured}
    end
  end

  defp cloud_run? do
    System.get_env("K_SERVICE") not in [nil, ""]
  end

  defp read_service_account_file(path) when is_binary(path) and path != "" do
    case File.read(path) do
      {:ok, contents} -> decode_service_account(contents)
      {:error, reason} -> {:error, {:service_account_read_failed, reason}}
    end
  end

  defp read_service_account_file(_), do: {:error, :service_account_unconfigured}

  defp decode_service_account(json) do
    with {:ok, map} <- safe_decode_json(json),
         {:ok, client_email} <- fetch_required(map, "client_email"),
         {:ok, private_key} <- fetch_required(map, "private_key"),
         {:ok, token_uri} <- fetch_required(map, "token_uri") do
      {:ok,
       %{
         client_email: client_email,
         private_key: String.replace(private_key, "\\n", "\n"),
         token_uri: token_uri
       }}
    else
      _ -> {:error, :invalid_service_account}
    end
  end

  defp fetch_required(map, key) do
    case Map.get(map, key) do
      value when is_binary(value) and value != "" -> {:ok, value}
      _ -> {:error, {:missing_service_account_field, key}}
    end
  end

  defp fetch_access_token(:metadata_server, scope), do: fetch_metadata_access_token(scope)

  defp fetch_access_token(credentials, scope),
    do: fetch_service_account_access_token(credentials, scope)

  defp fetch_metadata_access_token(scope) do
    url =
      "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token?scopes=#{URI.encode_www_form(scope)}"

    headers = [{"metadata-flavor", "Google"}]

    case AvatarBackend.HttpClient.request(:get, url, headers, nil) do
      {:ok, {{_, status, _}, _headers, response_body}} when status in 200..299 ->
        case safe_decode_json(response_body) do
          {:ok, %{"access_token" => token, "expires_in" => expires_in}} when is_binary(token) ->
            {:ok, token, parse_expires_in(expires_in)}

          _ ->
            {:error, :invalid_metadata_token_response}
        end

      {:ok, {{_, status, _}, _headers, response_body}} ->
        {:error, {:metadata_token_failed, status, response_body}}

      {:error, reason} ->
        {:error, {:metadata_token_unavailable, reason}}
    end
  end

  defp fetch_service_account_access_token(credentials, scope) do
    %{client_email: client_email, private_key: private_key, token_uri: token_uri} = credentials
    now = System.system_time(:second)

    claims = %{
      "iss" => client_email,
      "sub" => client_email,
      "aud" => token_uri,
      "iat" => now,
      "exp" => now + 3600,
      "scope" => scope
    }

    with {:ok, assertion} <- sign_jwt(claims, private_key),
         {:ok, token, expires_in} <- exchange_assertion(token_uri, assertion) do
      {:ok, token, expires_in}
    end
  end

  defp sign_jwt(claims, pem) do
    header = %{"alg" => "RS256", "typ" => "JWT"}

    with {:ok, signing_input} <- encode_signing_input(header, claims),
         {:ok, private_key} <- decode_private_key(pem),
         signature <- :public_key.sign(signing_input, :sha256, private_key) do
      {:ok, "#{signing_input}.#{base64url(signature)}"}
    else
      {:error, reason} -> {:error, reason}
      _ -> {:error, :jwt_sign_failed}
    end
  end

  defp encode_signing_input(header, claims) do
    with {:ok, header_json} <- safe_encode_json(header),
         {:ok, claims_json} <- safe_encode_json(claims) do
      {:ok, "#{base64url(header_json)}.#{base64url(claims_json)}"}
    end
  end

  defp decode_private_key(pem) do
    entries = :public_key.pem_decode(pem)

    case entries do
      [entry | _] ->
        {:ok, :public_key.pem_entry_decode(entry)}

      _ ->
        {:error, :invalid_private_key}
    end
  end

  defp exchange_assertion(token_uri, assertion) do
    body =
      URI.encode_query(%{
        "grant_type" => "urn:ietf:params:oauth:grant-type:jwt-bearer",
        "assertion" => assertion
      })

    headers = [{"content-type", "application/x-www-form-urlencoded"}]

    case AvatarBackend.HttpClient.request(:post, token_uri, headers, body, content_type: "application/x-www-form-urlencoded") do
      {:ok, {{_, status, _}, _headers, response_body}} when status in 200..299 ->
        case safe_decode_json(response_body) do
          {:ok, %{"access_token" => token, "expires_in" => expires_in}} when is_binary(token) ->
            {:ok, token, parse_expires_in(expires_in)}

          _ ->
            {:error, :invalid_oauth_response}
        end

      {:ok, {{_, status, _}, _headers, response_body}} ->
        {:error, {:oauth_failed, status, response_body}}

      {:error, reason} ->
        {:error, {:oauth_unavailable, reason}}
    end
  end

  defp parse_expires_in(value) when is_integer(value), do: value

  defp parse_expires_in(value) when is_binary(value) do
    case Integer.parse(value) do
      {seconds, _} -> seconds
      :error -> 3600
    end
  end

  defp parse_expires_in(_), do: 3600

  defp base64url(data) when is_binary(data), do: Base.url_encode64(data, padding: false)

  defp safe_decode_json(body) do
    {:ok, :json.decode(body)}
  rescue
    _ -> {:error, :bad_json}
  end

  defp safe_encode_json(term) do
    {:ok, :json.encode(term) |> IO.iodata_to_binary()}
  rescue
    _ -> {:error, :bad_json}
  end
end
