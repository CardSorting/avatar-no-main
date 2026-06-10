defmodule AvatarBackendWeb.HealthController do
  use Phoenix.Controller, formats: [:json]

  def show(conn, _params) do
    ledger = AvatarBackend.Ledger.status()

    json(conn, %{
      "status" => "ok",
      "mode" => "headless",
      "auth" => "firebase",
      "credits" => "ledger",
      "ledgerStore" => ledger.store,
      "ledger" => %{
        "entries" => ledger.entries,
        "integrity" => ledger.integrity,
        "connectivity" => ledger.connectivity,
        "headSeq" => ledger.head_seq
      },
      "version" => 6
    })
  end
end
