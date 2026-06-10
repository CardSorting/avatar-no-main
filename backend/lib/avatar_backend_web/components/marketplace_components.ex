defmodule AvatarBackendWeb.MarketplaceComponents do
  @moduledoc false
  use AvatarBackendWeb, :html

  attr :active, :atom, required: true
  attr :signed_in, :boolean, default: false

  def nav_tabs(assigns) do
    ~H"""
    <nav class="marketplace-tabs" aria-label="Marketplace sections">
      <.tab_link label="Browse" to={~p"/marketplace"} active={@active == :browse} />
      <.tab_link label="Ending soon" to={~p"/marketplace/ending-soon"} active={@active == :ending_soon} />
      <.tab_link
        :if={@signed_in}
        label="My activity"
        to={~p"/marketplace/my"}
        active={@active == :my}
      />
      <.tab_link
        :if={@signed_in}
        label="Sell"
        to={~p"/marketplace/sell"}
        active={@active == :sell}
      />
      <.tab_link :if={not @signed_in} label="Sign in to sell" to={~p"/login"} active={false} />
    </nav>
    """
  end

  attr :label, :string, required: true
  attr :to, :string, required: true
  attr :active, :boolean, default: false

  defp tab_link(assigns) do
    ~H"""
    <a href={@to} class={["marketplace-tab", @active && "marketplace-tab-active"]}>
      {@label}
    </a>
    """
  end

  attr :segments, :list, required: true

  def breadcrumbs(assigns) do
    ~H"""
    <nav class="marketplace-breadcrumbs" aria-label="Breadcrumb">
      <ol>
        <li :for={{label, to} <- @segments}>
          <a :if={to} href={to}>{label}</a>
          <span :if={is_nil(to)} aria-current="page">{label}</span>
        </li>
      </ol>
    </nav>
    """
  end

  attr :character, :map, required: true

  def character_card(assigns) do
    ~H"""
    <a
      href={~p"/marketplace/characters/#{@character["characterId"]}"}
      class="marketplace-character-card"
    >
      <div class="marketplace-card-media">
        <img
          :if={@character["previewImageUrl"]}
          src={@character["previewImageUrl"]}
          alt={@character["name"]}
          loading="lazy"
        />
        <div :if={is_nil(@character["previewImageUrl"])} class="marketplace-card-placeholder" />
      </div>
      <div class="marketplace-card-body">
        <p class="marketplace-card-eyebrow">{format_category(@character["category"])}</p>
        <h3 class="marketplace-card-title">{@character["name"]}</h3>
        <p class="marketplace-card-meta">{@character["listingsLabel"]}</p>
        <p :if={@character["floorPrice"]} class="marketplace-card-price">
          {@character["floorPriceLabel"]}
        </p>
      </div>
    </a>
    """
  end

  attr :listing, :map, required: true
  attr :character_id, :string, default: nil

  def listing_card(assigns) do
    character_id = assigns.character_id || assigns.listing["characterId"]
    assigns = assign(assigns, :character_id, character_id)

    ~H"""
    <a
      href={
        ~p"/marketplace/characters/#{@character_id}/listings/#{@listing["id"]}"
      }
      class="marketplace-listing-card"
    >
      <div class="marketplace-card-media">
        <img src={@listing["imageUrl"]} alt={@listing["title"]} loading="lazy" />
        <span :if={@listing["endingSoon"]} class="marketplace-badge-ending">Ending soon</span>
      </div>
      <div class="marketplace-card-body">
        <p class="marketplace-card-eyebrow">{@listing["statusLabel"]}</p>
        <h3 class="marketplace-card-title">{@listing["title"]}</h3>
        <p class="marketplace-card-price">{@listing["priceLabel"]}</p>
        <p class="marketplace-card-meta">{@listing["timeRemainingLabel"]}</p>
      </div>
    </a>
    """
  end

  attr :options, :list, required: true
  attr :value, :string, required: true
  attr :name, :string, default: "sort"

  def sort_select(assigns) do
    ~H"""
    <label class="marketplace-sort">
      <span>Sort by</span>
      <select name={@name} phx-change="sort">
        <option
          :for={{label, value} <- @options}
          value={value}
          selected={value == @value}
        >
          {label}
        </option>
      </select>
    </label>
    """
  end

  attr :categories, :list, required: true
  attr :active, :string, default: ""

  def category_filter(assigns) do
    ~H"""
    <div class="marketplace-filters" role="group" aria-label="Filter by category">
      <button
        type="button"
        phx-click="filter_category"
        phx-value-category=""
        class={["marketplace-chip", @active == "" && "marketplace-chip-active"]}
      >
        All
      </button>
      <button
        :for={category <- @categories}
        type="button"
        phx-click="filter_category"
        phx-value-category={category}
        class={["marketplace-chip", @active == category && "marketplace-chip-active"]}
      >
        {format_category(category)}
      </button>
    </div>
    """
  end

  defp format_category(nil), do: "Unknown"
  defp format_category(category), do: category |> String.replace("_", " ") |> String.capitalize()
end
