defmodule AvatarBackendWeb.AuthReturnTo do
  @moduledoc false

  @default "/forge"
  @max_len 512

  @doc """
  Keeps post-login redirects on same-origin app paths only.
  """
  def sanitize(nil), do: @default
  def sanitize(""), do: @default

  def sanitize(value) when is_binary(value) do
    value
    |> URI.decode()
    |> String.trim()
    |> validate_path()
  end

  def sanitize(_), do: @default

  def login_path(nil), do: "/login"
  def login_path(""), do: "/login"

  def login_path(return_to) when is_binary(return_to) do
    safe = sanitize(return_to)

    if safe == @default do
      "/login"
    else
      "/login?" <> URI.encode_query(%{"return_to" => safe})
    end
  end

  @doc """
  Builds a sign-in href for a protected destination (used in marketplace CTAs).
  """
  def sign_in_href(nil), do: "/login"
  def sign_in_href(""), do: "/login"
  def sign_in_href(path) when is_binary(path), do: login_path(sanitize(path))

  defp validate_path(path) do
    path_only = path |> URI.parse() |> Map.get(:path, path)

    cond do
      path_only == @default -> @default
      not valid_path?(path) -> @default
      blocked_path?(path_only) -> @default
      byte_size(path) > @max_len -> @default
      true -> path
    end
  end

  defp valid_path?(path) do
    String.starts_with?(path, "/") and not String.starts_with?(path, "//")
  end

  defp blocked_path?(path) do
    String.starts_with?(path, "/login") or
      String.starts_with?(path, "/auth/") or
      String.starts_with?(path, "/api/")
  end
end
