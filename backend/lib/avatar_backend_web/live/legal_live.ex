defmodule AvatarBackendWeb.LegalLive do
  @moduledoc """
  Legal and policy pages — terms, privacy, marketplace rules.
  """
  use AvatarBackendWeb, :landing_live

  import AvatarBackendWeb.LandingComponents

  alias AvatarBackendWeb.LegalComponents

  @impl true
  def mount(_params, _session, socket) do
    {:ok, socket}
  end

  @impl true
  def handle_params(_params, _uri, socket) do
    action = socket.assigns.live_action

    {:noreply,
     socket
     |> assign(:page_title, page_title(action))
     |> assign(:legal_active, action)}
  end

  @impl true
  def render(assigns) do
    ~H"""
    <div class="landing-page legal-page">
      <div class="landing-bg-radial"></div>
      <div class="landing-bg-grid"></div>

      <.landing_header authenticated={@user_id != nil} user_email={@user_email} />

      <div class="legal-main landing-shell">
        <LegalComponents.draft_notice />
        <LegalComponents.nav active={@legal_active} />

        <%= case @legal_active do %>
          <% :terms -> %>
            <LegalComponents.terms_content />
          <% :privacy -> %>
            <LegalComponents.privacy_content />
          <% :marketplace -> %>
            <LegalComponents.marketplace_rules_content />
        <% end %>

        <LegalComponents.footer_links />
      </div>

      <.landing_footer authenticated={@user_id != nil} />
    </div>
    """
  end

  defp page_title(:terms), do: "Terms of service · Galx"
  defp page_title(:privacy), do: "Privacy policy · Galx"
  defp page_title(:marketplace), do: "Marketplace rules · Galx"
  defp page_title(_), do: "Legal · Galx"
end
