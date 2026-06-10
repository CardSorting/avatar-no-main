defmodule AvatarBackendWeb.GachaController do
  use Phoenix.Controller, formats: [:json]

  alias AvatarBackend.Gacha

  def rotation(conn, _params) do
    case Gacha.rotation_banner() do
      {:ok, banner} -> json(conn, banner)
      {:error, _} -> conn |> put_status(503) |> json(%{"error" => "Gacha catalog unavailable"})
    end
  end
end
