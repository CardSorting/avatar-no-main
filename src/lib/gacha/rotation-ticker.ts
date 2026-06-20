import { broadcast, topics } from "../events/bus";
import { currentBanner } from "./rotation";

let started = false;
let lastCycleKey: string | null = null;

/** Starts the 1s rotation ticker (RotationTicker GenServer port). Idempotent. */
export function ensureRotationTicker(): void {
  if (started) return;
  started = true;

  setInterval(() => {
    const banner = currentBanner();
    const cycleKey = `${banner.cycleIndex}:${banner.cycleTotal}`;

    broadcast(topics.gachaRotation(), "rotation_tick", {
      secondsRemaining: banner.secondsRemaining,
      timeRemaining: banner.timeRemaining,
      cycleIndex: banner.cycleIndex,
      cycleEndsAt: banner.cycleEndsAt,
    });

    if (cycleKey !== lastCycleKey) {
      lastCycleKey = cycleKey;
      broadcast(topics.gachaRotation(), "rotation_changed", { banner });
    }
  }, 1000);
}
