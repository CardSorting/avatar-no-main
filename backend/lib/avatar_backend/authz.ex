defmodule AvatarBackend.Authz do
  @moduledoc """
  Channel-join authorization.

  Firestore stays the single source of truth: for resource topics we attempt to
  read the backing document using the *user's own* Firebase ID token, so the
  existing Firestore Security Rules are the gate. No ownership/permission data is
  duplicated inside Phoenix.

  The implementation is swappable via the `:authz_impl` application env, which
  lets tests stub authorization without network access.
  """

  @typedoc "Resource kind a channel topic refers to."
  @type kind :: :generation | :project | :dream

  @callback can_join?(kind(), id :: String.t(), assigns :: map()) :: boolean()

  @doc "Returns true when the socket is allowed to join the given resource topic."
  def can_join?(kind, id, assigns), do: impl().can_join?(kind, id, assigns)

  defp impl, do: Application.get_env(:avatar_backend, :authz_impl, __MODULE__.FirestorePassthrough)

  defmodule FirestorePassthrough do
    @moduledoc """
    Authorizes by reading the resource document from Firestore with the user's
    ID token. A `200` means Firestore Security Rules permitted the read, so the
    user may subscribe; anything else denies the join.

    NOTE: The collection paths below are assumptions. Adjust `document_path/2` to
    match your Firestore schema (e.g. subcollections under `users/{uid}`).
    """
    @behaviour AvatarBackend.Authz
    require Logger

    @impl true
    def can_join?(kind, id, %{id_token: token}) when is_binary(token) and is_binary(id) do
      case document_path(kind, id) do
        {:ok, path} -> document_readable?(path, token)
        :error -> false
      end
    end

    def can_join?(_kind, _id, _assigns), do: false

    defp document_readable?(path, token) do
      url =
        "https://firestore.googleapis.com/v1/projects/#{project_id()}/databases/(default)/documents/#{path}"

      headers = [{"authorization", "Bearer #{token}"}]

      case AvatarBackend.HttpClient.request(:get, url, headers) do
        {:ok, {{_, 200, _}, _headers, _body}} ->
          true

        {:ok, {{_, status, _}, _headers, _body}} ->
          Logger.info("Channel authorization denied path=#{path} status=#{status}")
          false

        {:error, reason} ->
          Logger.warning("Channel authorization unavailable path=#{path}: #{inspect(reason)}")
          false
      end
    end

    defp document_path(:generation, id), do: {:ok, "generations/#{encode(id)}"}
    defp document_path(:project, id), do: {:ok, "projects/#{encode(id)}"}
    defp document_path(:dream, id), do: {:ok, "dreams/#{encode(id)}"}
    defp document_path(_kind, _id), do: :error

    defp encode(id), do: URI.encode(id, &URI.char_unreserved?/1)

    defp project_id, do: Application.get_env(:avatar_backend, :firebase_project_id)
  end
end
