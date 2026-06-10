defmodule AvatarBackendWeb.HealthController do
  use Phoenix.Controller, formats: [:json]

  def show(conn, _params) do
    json(conn, %{
      "status" => "ok",
      "mode" => "headless",
      "auth" => "none",
      "credits" => "local",
      "version" => 6
    })
  end
end
