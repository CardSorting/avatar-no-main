defmodule AvatarBackend.Gacha.RotationTicker do
  @moduledoc """
  Placeholder GenServer kept for supervision-tree compatibility.

  Collection stock updates are broadcast via pull activity events; there is no
  timed banner rotation to tick.
  """
  use GenServer

  def start_link(opts) do
    GenServer.start_link(__MODULE__, opts, name: __MODULE__)
  end

  @impl true
  def init(_opts), do: {:ok, %{}}
end
