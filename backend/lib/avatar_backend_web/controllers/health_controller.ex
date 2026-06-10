defmodule AvatarBackendWeb.HealthController do
  use Phoenix.Controller, formats: [:json]

  def show(conn, _params) do
    json(conn, %{
      "status" => "ok",
      "mode" => "headless",
      "auth" => "api_key",
      "credits" => "local",
      "version" => 6
    })
  end
end
