defmodule AvatarBackend.Cors do
  @doc """
  Validates browser CORS preflight and mutating requests against the configured
  frontend origin. Non-browser clients without an Origin header are allowed unless
  `require_browser_origin` is enabled.
  """
  def allowed?(method, headers, path \\ nil)

  def allowed?(method, _headers, "/api/billing/webhook") when method == "POST" do
    true
  end

  def allowed?(method, headers, _path) when method in ["OPTIONS", "POST"] do
    configured = Application.fetch_env!(:avatar_backend, :frontend_origin)
    require_origin? = Application.get_env(:avatar_backend, :require_browser_origin, false)
    origin = Map.get(headers, "origin")

    cond do
      configured == "*" and not require_origin? ->
        true

      require_origin? and not is_binary(origin) ->
        false

      not is_binary(origin) ->
        true

      origin == configured ->
        true

      true ->
        false
    end
  end

  def allowed?(_method, _headers, _path), do: true

  def response_origin(headers) do
    configured = Application.fetch_env!(:avatar_backend, :frontend_origin)
    origin = Map.get(headers, "origin")

    cond do
      configured == "*" ->
        "*"

      is_binary(origin) and origin == configured ->
        configured

      true ->
        configured
    end
  end
end
