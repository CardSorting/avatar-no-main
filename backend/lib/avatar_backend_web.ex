defmodule AvatarBackendWeb do
  @moduledoc false

  def static_paths, do: ~w(assets fonts images favicon.ico favicon.svg apple-touch-icon.png robots.txt)

  def router do
    quote do
      use Phoenix.Router, helpers: false

      import Plug.Conn
      import Phoenix.Controller
      import Phoenix.LiveView.Router
    end
  end

  def controller do
    quote do
      use Phoenix.Controller, formats: [:html, :json]

      import Plug.Conn

      unquote(verified_routes())
    end
  end

  def live_view do
    quote do
      use Phoenix.LiveView,
        layout: {AvatarBackendWeb.Layouts, :app}

      unquote(html_helpers())
    end
  end

  def landing_live do
    quote do
      use Phoenix.LiveView,
        layout: {AvatarBackendWeb.Layouts, :landing}

      unquote(html_helpers())
    end
  end

  def live_component do
    quote do
      use Phoenix.LiveComponent

      unquote(html_helpers())
    end
  end

  def html do
    quote do
      use Phoenix.Component

      unquote(html_helpers())
    end
  end

  defp html_helpers do
    quote do
      import Phoenix.HTML
      import Phoenix.Controller, only: [get_csrf_token: 0]
      import AvatarBackendWeb.CoreComponents

      alias Phoenix.LiveView.JS
      alias AvatarBackendWeb.Layouts

      unquote(verified_routes())
    end
  end

  defp verified_routes do
    quote do
      use Phoenix.VerifiedRoutes,
        endpoint: AvatarBackendWeb.Endpoint,
        router: AvatarBackendWeb.Router,
        statics: AvatarBackendWeb.static_paths()
    end
  end

  defmacro __using__(which) when is_atom(which) do
    apply(__MODULE__, which, [])
  end
end
