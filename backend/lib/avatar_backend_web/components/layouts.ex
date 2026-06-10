defmodule AvatarBackendWeb.Layouts do
  @moduledoc false
  use AvatarBackendWeb, :html

  embed_templates "layouts/*"

  def truncate_uid(nil), do: ""
  def truncate_uid(""), do: ""

  def truncate_uid(uid) when is_binary(uid) do
    if String.length(uid) > 12 do
      String.slice(uid, 0, 8) <> "…"
    else
      uid
    end
  end
end
