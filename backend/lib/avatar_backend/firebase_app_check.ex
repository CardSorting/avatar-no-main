defmodule AvatarBackend.FirebaseAppCheck do
  @moduledoc """
  Verifies Firebase App Check tokens for protected backend routes.
  """
  require Logger

  @verify_url "https://firebaseappcheck.googleapis.com/v1/projects"

  def verify_header(nil), do: enforcement_result(:missing)
  def verify_header(""), do: enforcement_result(:missing)
  def verify_header(token) when is_binary(token), do: verify_token(String.trim(token))
  def verify_header(_), do: enforcement_result(:missing)

  defp verify_token(token) do
    cond do
      token == "" ->
        enforcement_result(:missing)

      byte_size(token) > 8192 ->
        {:error, :invalid_app_check_token}

      true ->
        if enforce?() do
          verify_with_google(token)
        else
          :ok
        end
    end
  end

  defp verify_with_google(token) do
    with {:ok, access_token} <- AvatarBackend.FirebaseAdmin.get_cloud_platform_token(),
         {:ok, app_id} <- firebase_app_id(),
         {:ok, project_id} <- firebase_project_id(),
         url <- "#{@verify_url}/#{project_id}/apps/#{app_id}:verifyAppCheckToken",
         body <- :json.encode(%{"appCheckToken" => token}) |> IO.iodata_to_binary(),
         headers <- [
           {"authorization", "Bearer #{access_token}"},
           {"content-type", "application/json"}
         ],
         {:ok, response} <- AvatarBackend.HttpClient.request(:post, url, headers, body) do
      case response do
        {{_, status, _}, _headers, response_body} when status in 200..299 ->
          case safe_decode_json(response_body) do
            {:ok, _} -> :ok
            _ -> {:error, :invalid_app_check_token}
          end

        {{_, status, _}, _headers, _body} ->
          Logger.warning("App Check verification failed with status #{status}")
          {:error, :invalid_app_check_token}
      end
    else
      {:error, :service_account_unconfigured} ->
        Logger.warning("App Check enforcement enabled but no service account is configured")
        {:error, :app_check_unavailable}

      error ->
        Logger.warning("App Check verification unavailable: #{inspect(error)}")
        {:error, :app_check_unavailable}
    end
  end

  defp enforcement_result(:missing) do
    if enforce?(), do: {:error, :missing_app_check_token}, else: :ok
  end

  defp enforce? do
    Application.get_env(:avatar_backend, :app_check_enforce, false)
  end

  defp firebase_app_id do
    case Application.get_env(:avatar_backend, :firebase_app_id) do
      value when is_binary(value) and value != "" -> {:ok, value}
      _ -> {:error, :missing_firebase_app_id}
    end
  end

  defp firebase_project_id do
    case Application.get_env(:avatar_backend, :firebase_project_id) do
      value when is_binary(value) and value != "" -> {:ok, value}
      _ -> {:error, :missing_firebase_project_id}
    end
  end

  defp safe_decode_json(body) do
    {:ok, :json.decode(body)}
  rescue
    _ -> {:error, :bad_json}
  end
end
