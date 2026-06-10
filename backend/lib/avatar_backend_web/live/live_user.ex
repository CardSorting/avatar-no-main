defmodule AvatarBackendWeb.LiveUser do
  @moduledoc false
  import Phoenix.Component
  import Phoenix.LiveView

  def on_mount(:default, _params, session, socket) do
    {:cont, assign_user(socket, session)}
  end

  def on_mount(:require_auth, _params, session, socket) do
    case session_user(session) do
      {uid, email} when is_binary(uid) and uid != "" ->
        {:cont,
         socket
         |> assign(:user_id, uid)
         |> assign(:firebase_uid, uid)
         |> assign(:user_email, email)}

      _ ->
        {:halt, redirect(socket, to: "/login")}
    end
  end

  def on_mount(:redirect_if_authenticated, _params, session, socket) do
    case session_user(session) do
      {uid, _email} when is_binary(uid) and uid != "" ->
        {:halt, redirect(socket, to: "/forge")}

      _ ->
        {:cont, assign_user(socket, session)}
    end
  end

  defp assign_user(socket, session) do
    {uid, email} = session_user(session)

    socket
    |> assign(:user_id, uid)
    |> assign(:firebase_uid, uid)
    |> assign(:user_email, email)
  end

  defp session_user(session) do
    uid = session["firebase_uid"]
    email = session["user_email"]
    {uid, email}
  end
end
