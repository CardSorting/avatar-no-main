defmodule AvatarBackendWeb.HealthController do
  use Phoenix.Controller, formats: [:json]

  def show(conn, _params) do
    json(conn, %{
      "status" => "ok",
      "auth" => "firebase",
      "credits" => "firestore",
      "billing" => "stripe",
      "realtime" => "phoenix_pubsub",
      "version" => 5
    })
  end
end
