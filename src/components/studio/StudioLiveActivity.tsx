"use client";

import { useRouter } from "next/navigation";
import { useEventStream } from "@/hooks/useEventStream";
import { studioTopics } from "@/lib/studio/client-topics";
import { StudioActivityFeed } from "./StudioActivityFeed";
import type { RecentMint } from "@/lib/studio/types";

/** Live mint feed — subscribes to studio:activity SSE and refreshes on events. */
export function StudioLiveActivity({ initial }: { initial: RecentMint[] }) {
  const router = useRouter();

  useEventStream(
    [studioTopics.activity(), studioTopics.browse()],
    () => router.refresh(),
    { onReconnect: () => router.refresh() },
  );

  return <StudioActivityFeed mints={initial} />;
}
