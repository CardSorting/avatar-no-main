defmodule AvatarBackendWeb.LegalLive do
  @moduledoc """
  Draft legal and policy pages — terms, privacy, marketplace rules.
  """
  use AvatarBackendWeb, :live_view

  alias AvatarBackendWeb.LegalComponents

  @impl true
  def mount(_params, _session, socket) do
    {:ok, assign(socket, :nav_active, nil)}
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
    <div class="legal-page">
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
    """
  end

  defp page_title(:terms), do: "Terms of service"
  defp page_title(:privacy), do: "Privacy policy"
  defp page_title(:marketplace), do: "Marketplace rules"
  defp page_title(_), do: "Legal"
end
