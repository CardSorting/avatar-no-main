defmodule AvatarBackendWeb.Landing.PreviewAvatars do
  @moduledoc false

  @rotation_tabs [
    {"live", "Live Now"},
    {"upcoming", "Up Next"},
    {"all", "Full Roster"}
  ]

  def rotation_tabs, do: @rotation_tabs

  def category_tabs(nil), do: [{"all", "All Collections"}]

  def category_tabs(banner) do
    categories =
      (banner.characters ++ banner.upcoming ++ banner.waiting)
      |> Enum.map(& &1.category)
      |> Enum.uniq()
      |> Enum.sort()

    [{"all", "All Collections"} | Enum.map(categories, &category_tab/1)]
  end

  def from_banner(nil), do: []

  def from_banner(banner) do
    (banner.characters ++ banner.upcoming ++ banner.waiting)
    |> Enum.uniq_by(& &1.id)
  end

  def filter(avatars, rotation, category) do
    avatars
    |> filter_rotation(rotation)
    |> filter_category(category)
  end

  defp filter_rotation(avatars, "live"), do: Enum.filter(avatars, &(&1.status in ["live", "sold_out"]))
  defp filter_rotation(avatars, "upcoming"), do: Enum.filter(avatars, &(&1.status == "upcoming"))
  defp filter_rotation(avatars, _), do: avatars

  defp filter_category(avatars, "all"), do: avatars
  defp filter_category(avatars, category), do: Enum.filter(avatars, &(&1.category == category))

  defp category_tab(category_id) do
    {category_id, category_label(category_id)}
  end

  defp category_label(category) when is_binary(category) do
    category
    |> String.replace("_", " ")
    |> String.split()
    |> Enum.map_join(" ", &String.capitalize/1)
  end
end
