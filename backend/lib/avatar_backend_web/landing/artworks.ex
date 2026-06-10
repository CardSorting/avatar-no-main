defmodule AvatarBackendWeb.Landing.Artworks do
  @moduledoc false

  @styles ~w(all cyberpunk clay watercolor anime fantasy)
  @sorts ~w(hot daily popular undiscovered)

  @artworks [
    %{
      id: "art-cyber-1",
      creator_name: "@neon_dreamer",
      creator_avatar:
        "https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=150&h=150&fit=crop",
      creator_tier: "PRO ARTIST",
      image_url:
        "https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=400&h=520&fit=crop",
      prompt:
        "Vivid portrait of a cyberpunk female pilot, neon pink hair, mechanical traits, holographic projections, anime cell-shaded overlay",
      likes_count: 245,
      comments_count: 28,
      style_category: "cyberpunk",
      created_at: "2 hours ago"
    },
    %{
      id: "art-clay-1",
      creator_name: "@clay_sculptor",
      creator_avatar:
        "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?q=80&w=150&h=150&fit=crop",
      creator_tier: "CREATIVE GURU",
      image_url:
        "https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?q=80&w=400&h=400&fit=crop",
      prompt:
        "Bubbly 3D vinyl toy character, cute stylized mechanic boy with circular goggles and leather details, soft pastel studio lighting",
      likes_count: 189,
      comments_count: 14,
      style_category: "clay",
      created_at: "5 hours ago"
    },
    %{
      id: "art-anime-1",
      creator_name: "@retro_shutter",
      creator_avatar:
        "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?q=80&w=150&h=150&fit=crop",
      creator_tier: "GUILD LEADER",
      image_url:
        "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?q=80&w=400&h=580&fit=crop",
      prompt:
        "A classic 1980s retro anime manga print illustration, stylish cyberpunk ranger wearing huge glowing visor, high contrast dithered pixel shading",
      likes_count: 312,
      comments_count: 42,
      style_category: "anime",
      created_at: "1 day ago"
    },
    %{
      id: "art-watercolor-1",
      creator_name: "@watercolor_mystic",
      creator_avatar:
        "https://images.unsplash.com/photo-1494790108377-be9c29b29330?q=80&w=150&h=150&fit=crop",
      creator_tier: "MASTER COLORIST",
      image_url:
        "https://images.unsplash.com/photo-1518020382113-a7e8fc38eac9?q=80&w=400&h=300&fit=crop",
      prompt:
        "Whimsical watercolor illustration, forest elf princess sitting on a magic crystal, soft atmospheric bloom, highly detailed paper texture",
      likes_count: 156,
      comments_count: 9,
      style_category: "watercolor",
      created_at: "12 hours ago"
    },
    %{
      id: "art-fantasy-1",
      creator_name: "@paladipixel",
      creator_avatar:
        "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?q=80&w=150&h=150&fit=crop",
      creator_tier: "STYLIST PRO",
      image_url:
        "https://images.unsplash.com/photo-1552053831-71594a27632d?q=80&w=400&h=500&fit=crop",
      prompt:
        "Heroic golden paladin clad in glowing white armor, intricate Norse rune engravings, epic cinematic mood, volumetric smoke highlights",
      likes_count: 221,
      comments_count: 23,
      style_category: "fantasy",
      created_at: "2 days ago"
    },
    %{
      id: "art-cyber-2",
      creator_name: "@gravity_hacker",
      creator_avatar:
        "https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&h=150&fit=crop",
      creator_tier: "AVANT_GARDE",
      image_url:
        "https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?q=80&w=400&h=380&fit=crop",
      prompt:
        "Glitch-art vaporwave singer portrait with purple chrome sunglasses, holographic projections, glowing scanline overlay, cyber-grid room",
      likes_count: 298,
      comments_count: 31,
      style_category: "cyberpunk",
      created_at: "3 days ago"
    }
  ]

  def all, do: @artworks

  def styles, do: @styles

  def sorts, do: @sorts

  def filter(artworks, style, search, sort) do
    artworks
    |> Enum.filter(&matches_style?(&1, style))
    |> Enum.filter(&matches_search?(&1, search))
    |> Enum.filter(&matches_sort_bucket?(&1, sort))
    |> sort_artworks(sort)
  end

  defp matches_style?(_art, "all"), do: true
  defp matches_style?(art, style), do: art.style_category == style

  defp matches_search?(_art, ""), do: true

  defp matches_search?(art, query) do
    q = String.downcase(query)

    String.contains?(String.downcase(art.prompt), q) or
      String.contains?(String.downcase(art.creator_name), q)
  end

  defp matches_sort_bucket?(art, "daily") do
    art.id in ["art-cyber-1", "art-anime-1", "art-fantasy-1"]
  end

  defp matches_sort_bucket?(_art, _sort), do: true

  defp sort_artworks(artworks, "popular") do
    Enum.sort_by(artworks, & &1.likes_count, :desc)
  end

  defp sort_artworks(artworks, "undiscovered") do
    Enum.sort_by(artworks, & &1.likes_count, :asc)
  end

  defp sort_artworks(artworks, _sort), do: artworks

  def toggle_like(artworks, id) do
    Enum.map(artworks, fn art ->
      if art.id == id do
        liked? = Map.get(art, :has_liked, false)
        delta = if liked?, do: -1, else: 1

        art
        |> Map.put(:has_liked, !liked?)
        |> Map.update!(:likes_count, &(&1 + delta))
      else
        art
      end
    end)
  end

  def with_like_state(artworks) do
    Enum.map(artworks, fn art -> Map.put_new(art, :has_liked, false) end)
  end
end
