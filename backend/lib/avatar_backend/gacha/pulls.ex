defmodule AvatarBackend.Gacha.Pulls do
  @moduledoc false
  use Agent

  @type pull :: %{
          pull_id: String.t(),
          collectible_id: String.t(),
          character: %{id: String.t(), name: String.t()},
          variation: %{id: String.t(), name: String.t()},
          display_name: String.t()
        }

  def start_link(_opts) do
    Agent.start_link(fn -> %{} end, name: __MODULE__)
  end

  @doc "Stores pull metadata for a batch so LiveView can show display names."
  def put(batch_id, %{} = pull) when is_binary(batch_id) do
    Agent.update(__MODULE__, &Map.put(&1, batch_id, pull))
    :ok
  end

  @doc "Returns pull metadata for a batch, if this batch was created by the gacha."
  def get(batch_id) when is_binary(batch_id) do
    Agent.get(__MODULE__, &Map.get(&1, batch_id))
  end
end
