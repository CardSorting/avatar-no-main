defmodule AvatarBackend.FirebaseConfig do
  @moduledoc """
  Public Firebase web client configuration for the browser SDK.
  """

  def client_config do
    %{
      apiKey: config(:firebase_api_key),
      authDomain: config(:firebase_auth_domain),
      projectId: config(:firebase_project_id),
      storageBucket: config(:firebase_storage_bucket),
      messagingSenderId: config(:firebase_messaging_sender_id),
      appId: config(:firebase_app_id)
    }
    |> Enum.reject(fn {_key, value} -> is_nil(value) or value == "" end)
    |> Map.new()
  end

  def configured? do
    client_config()
    |> Map.take([:apiKey, :authDomain, :projectId, :appId])
    |> Enum.all?(fn {_key, value} -> is_binary(value) and value != "" end)
  end

  defp config(key), do: Application.get_env(:avatar_backend, key)
end
