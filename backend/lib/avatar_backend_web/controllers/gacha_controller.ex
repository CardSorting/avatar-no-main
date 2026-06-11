defmodule AvatarBackendWeb.GachaController do
  use Phoenix.Controller, formats: [:json]

  alias AvatarBackend.Gacha
  alias AvatarBackend.Gacha.{Catalog, Presenter}

  def recent_pulls(conn, _params) do
    json(conn, %{
      "pulls" => Presenter.recent_pulls(Gacha.recent_pulls(12)),
      "stats" => Presenter.live_stats(Gacha.live_stats())
    })
  end

  def rotation(conn, _params) do
    case Gacha.rotation_banner() do
      {:ok, banner} -> json(conn, Presenter.rotation_banner(banner))
      {:error, _} -> conn |> put_status(503) |> json(%{"error" => "Gacha catalog unavailable"})
    end
  end

  def portrait(conn, %{"character_id" => character_id}) do
    case Catalog.portrait_path(character_id) do
      {:ok, path} ->
        conn
        |> put_resp_header("cache-control", "public, max-age=3600")
        |> send_file(200, path)

      {:error, :not_found} ->
        conn |> put_status(404) |> json(%{"error" => "Portrait not found"})
    end
  end

  def watchlist(conn, _params) do
    uid = conn.assigns.user_id
    context = Gacha.forge_context(uid)

    json(conn, %{
      "entries" => Presenter.watchlist_entries(Gacha.watchlist_entries(uid)),
      "featuredCount" => context.watchlist.featured_count,
      "notifications" => context.watchlist.notifications
    })
  end

  def acknowledge_notifications(conn, _params) do
    uid = conn.assigns.user_id

    case Gacha.rotation_banner() do
      {:ok, banner} ->
        :ok = Gacha.acknowledge_watchlist_banner(uid, banner.cycle_index)
        json(conn, %{"ok" => true, "cycleIndex" => banner.cycle_index})

      _ ->
        conn |> put_status(503) |> json(%{"error" => "Gacha catalog unavailable"})
    end
  end

  def pity(conn, _params) do
    uid = conn.assigns.user_id
    json(conn, Presenter.pity_summary(Gacha.pity_summary(uid)))
  end

  def welfare(conn, _params) do
    uid = conn.assigns.user_id
    json(conn, Presenter.welfare_summary(Gacha.welfare_summary(uid)))
  end

  def toggle_watch(conn, %{"character_id" => character_id}) do
    uid = conn.assigns.user_id

    case Gacha.toggle_watch(uid, character_id) do
      {:ok, watched?} ->
        json(conn, %{"characterId" => character_id, "watched" => watched?})

      error ->
        conn |> put_status(400) |> json(%{"error" => inspect(error)})
    end
  end
end
