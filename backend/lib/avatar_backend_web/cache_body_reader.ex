defmodule AvatarBackendWeb.CacheBodyReader do
  @moduledoc """
  Custom Plug.Parsers body reader that caches the raw request body on the conn so
  the Stripe webhook controller can verify the signature against the exact bytes
  Stripe signed, even after JSON parsing.
  """

  @doc false
  def read_body(conn, opts) do
    read_body(conn, opts, [])
  end

  defp read_body(conn, opts, acc) do
    case Plug.Conn.read_body(conn, opts) do
      {:ok, body, conn} ->
        body = IO.iodata_to_binary(Enum.reverse([body | acc]))
        conn = update_in(conn.assigns[:raw_body], fn chunks -> [body | chunks || []] end)
        {:ok, body, conn}

      {:more, body, conn} ->
        read_body(conn, opts, [body | acc])

      {:error, reason} ->
        {:error, reason}
    end
  end

  @doc "Returns the cached raw request body as a single binary."
  def raw_body(%Plug.Conn{assigns: %{raw_body: chunks}}) when is_list(chunks) do
    chunks |> Enum.reverse() |> IO.iodata_to_binary()
  end

  def raw_body(_conn), do: ""
end
