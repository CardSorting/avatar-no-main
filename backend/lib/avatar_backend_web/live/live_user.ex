defmodule AvatarBackendWeb.LiveUser do
  @moduledoc false
  import Phoenix.Component
  import Phoenix.LiveView

  alias AvatarBackendWeb.AuthReturnTo

  def on_mount(:default, _params, session, socket) do
    {:cont, socket |> assign_user(session) |> assign_layout_defaults()}
  end

  def on_mount(:require_auth, _params, session, socket) do
    case session_user(session) do
      {uid, email} when is_binary(uid) and uid != "" ->
        {:cont,
         socket
         |> assign(:user_id, uid)
         |> assign(:firebase_uid, uid)
         |> assign(:user_email, email)
         |> assign_layout_defaults()}

      _ ->
        {:halt, redirect(socket, to: AuthReturnTo.login_path(return_path(socket)))}
    end
  end

  def on_mount(:redirect_if_authenticated, params, session, socket) do
    case session_user(session) do
      {uid, _email} when is_binary(uid) and uid != "" ->
        {:halt, redirect(socket, to: AuthReturnTo.sanitize(params["return_to"]))}

      _ ->
        {:cont, socket |> assign_user(session) |> assign_layout_defaults()}
    end
  end

  defp assign_user(socket, session) do
    {uid, email} = session_user(session)

    socket
    |> assign(:user_id, uid)
    |> assign(:firebase_uid, uid)
    |> assign(:user_email, email)
  end

  defp assign_layout_defaults(socket) do
    assign_new(socket, :nav_active, fn -> nil end)
  end

  defp session_user(session) do
    uid = session["firebase_uid"]
    email = session["user_email"]
    {uid, email}
  end

  defp return_path(socket) do
    case get_connect_info(socket, :uri) do
      %URI{path: path} = uri when is_binary(path) and path != "" ->
        if uri.query in [nil, ""], do: path, else: path <> "?" <> uri.query

      _ ->
        nil
    end
  end
end
