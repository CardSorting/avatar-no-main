"use client";

import { StudioActivityFeed } from "./StudioActivityFeed";
import type { RecentMint } from "@/lib/studio/types";

/** Live mint feed. */
export function StudioLiveActivity({ initial }: { initial: RecentMint[] }) {
  return <StudioActivityFeed mints={initial} />;
}
