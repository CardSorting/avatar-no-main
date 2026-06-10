defmodule AvatarBackendWeb.LiveUser do
  @moduledoc false
  import Phoenix.Component

  def on_mount(:default, _params, _session, socket) do
    user_id = Application.get_env(:avatar_backend, :user_id, "local")
    {:cont, assign(socket, :user_id, user_id)}
  end
end
