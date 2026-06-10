defmodule AvatarBackend.Ledger.Store.File do
  @moduledoc """
  Append-only JSONL ledger store for local development and tests.
  """
  @behaviour AvatarBackend.Ledger.Store

  alias AvatarBackend.Ledger.Journal

  @impl true
  def load, do: Journal.load(path())

  @impl true
  def append(entry), do: Journal.append_line(path(), entry)

  @impl true
  def reset do
    File.rm(path())
    :ok
  end

  defp path do
    Application.get_env(:avatar_backend, :ledger_path) ||
      Path.join(ledger_data_dir(), "journal.jsonl")
  end

  defp ledger_data_dir do
    Application.get_env(:avatar_backend, :ledger_data_dir) ||
      Path.expand("tmp/ledger", Application.app_dir(:avatar_backend, ".."))
  end
end
