defmodule AvatarBackendWeb.LiveUiSync do
  @moduledoc """
  Cross-cutting live UI sync policy for Phoenix LiveViews.

  ## Rules

  1. **Server assigns are authoritative.** PubSub handlers update `@assigns`;
     LiveView patches the DOM. Never rely on client-side DOM surgery for content.
  2. **`push_event` is not used for listing, stat, or feed content.**
  3. **`phx-update="ignore"` is only for countdown/timer faces** managed by hooks
     that tick from `data-ends-at` / `data-starts-at`.
  4. **Poll timers are fallbacks** for hidden tabs or missed messages. Live syncs
     set `last_live_sync_at` so polls back off briefly.
  5. **Fan-out dedupe:** auction events may arrive on multiple topics; dedupe per
     `{auction_id, event}` within a short window.

  Implementation lives in `GachaLiveSync` and `MarketplaceLiveSync`.
  """

  @doc "Normalizes `Gacha.rotation_banner/0` results to a banner map or nil."
  @spec unwrap_rotation_banner(term()) :: map() | nil
  def unwrap_rotation_banner({:ok, banner}) when is_map(banner), do: banner
  def unwrap_rotation_banner(_), do: nil

  @doc "Reads per-surface recent pull feed cap (default 8)."
  @spec recent_pulls_limit(map()) :: pos_integer()
  def recent_pulls_limit(assigns) when is_map(assigns) do
    case Map.get(assigns, :recent_pulls_limit) do
      limit when is_integer(limit) and limit > 0 -> limit
      _ -> 8
    end
  end
end
