defmodule AvatarBackendWeb.ErrorJSON do
  @moduledoc """
  Renders error responses as JSON. Used by the endpoint for uncaught errors and
  unmatched routes (e.g. 404), matching the `{"error": "..."}` shape the frontend
  expects.
  """

  def render(template, _assigns) do
    %{"error" => Phoenix.Controller.status_message_from_template(template)}
  end
end
