defmodule AvatarBackend.Ledger.Store do
  @moduledoc """
  Persistence backend for the cryptographic credit ledger.
  """

  @type journal_state :: AvatarBackend.Ledger.Journal.state()
  @type entry :: AvatarBackend.Ledger.Entry.t()

  @callback load() :: {:ok, journal_state()} | {:error, term()}
  @callback append(entry()) :: :ok | {:error, term()}
  @callback reset() :: :ok

  def impl do
    Application.get_env(:avatar_backend, AvatarBackend.Ledger, [])
    |> Keyword.get(:store, AvatarBackend.Ledger.Store.File)
  end
end
