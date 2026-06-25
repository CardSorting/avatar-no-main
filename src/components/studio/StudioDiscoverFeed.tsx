"use client";

import { useCallback, useState } from "react";
import { useEventStream } from "@/hooks/useEventStream";
import { studioTopics } from "@/lib/studio/client-topics";
import {
  clientRowToDiscoveryEntry,
  fetchPublicCollections,
} from "@/lib/firebase/public-collections";
import type { PublicCollectionEntry } from "@/lib/studio/discovery";
import { DiscoverEntryCard } from "./DiscoverEntryCard";

interface StudioDiscoverFeedProps {
  initial: PublicCollectionEntry[];
  creatorId?: string;
}

const FIRESTORE_ENABLED = Boolean(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);

async function loadDiscoverEntries(
  creatorId?: string,
): Promise<PublicCollectionEntry[]> {
  const limit = 48;
  const params = new URLSearchParams({ limit: String(limit) });
  if (creatorId) params.set("creatorId", creatorId);

  if (FIRESTORE_ENABLED) {
    try {
      const rows = await fetchPublicCollections({ limit, creatorId });
      if (rows.length > 0) {
        return rows.map(clientRowToDiscoveryEntry);
      }
    } catch {
      /* fall through to API */
    }
  }

  const res = await fetch(`/api/studio/discover?${params}`);
  if (!res.ok) return [];
  const data = (await res.json()) as { collections?: PublicCollectionEntry[] };
  return data.collections ?? [];
}

export function StudioDiscoverFeed({ initial, creatorId }: StudioDiscoverFeedProps) {
  const [entries, setEntries] = useState(initial);
  const [refreshing, setRefreshing] = useState(false);
  const [source, setSource] = useState<"firestore" | "api">(
    FIRESTORE_ENABLED && initial.length > 0 ? "firestore" : "api",
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const rows = await loadDiscoverEntries(creatorId);
      setEntries(rows);
      setSource(FIRESTORE_ENABLED && rows.length > 0 ? "firestore" : "api");
    } finally {
      setRefreshing(false);
    }
  }, [creatorId]);

  useEventStream([studioTopics.browse()], refresh, { onReconnect: refresh });

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-gray-500">
          Live feed · {source === "firestore" ? "Firestore direct" : "API"} · updates on mints and
          publishes
        </p>
        <button
          type="button"
          onClick={refresh}
          disabled={refreshing}
          className="rounded-lg border border-edge px-3 py-1 text-xs text-gray-400 transition hover:border-neon/40 hover:text-white disabled:opacity-50"
        >
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>
      {entries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-edge bg-panel p-12 text-center">
          <p className="text-gray-400">No public collections yet.</p>
          <p className="mt-2 text-sm text-gray-500">
            Publish from Creator Studio to appear in the cross-app discover feed.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {entries.map((entry) => (
            <DiscoverEntryCard key={entry.id} entry={entry} />
          ))}
        </div>
      )}
    </div>
  );
}
