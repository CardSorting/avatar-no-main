import { EventEmitter } from "node:events";

/**
 * In-process realtime event bus.
 * Port of legacy Elixir events.ex (Phoenix.PubSub wrapper) plus the
 * topic-naming helpers from gacha/broadcasts.ex and marketplace/broadcasts.ex.
 *
 * `broadcast(topic, event, payload)` fans an event out to every subscriber of a
 * topic; `subscribe(topic, listener)` registers a listener and returns an
 * unsubscribe function. SSE route handlers subscribe and forward events to the
 * browser as Server-Sent Events.
 *
 * CONSISTENCY CAVEAT (documented in MIGRATION.md): this bus is in-process, so it
 * fans out within a single server instance — exactly as Phoenix.PubSub did on
 * the single BEAM node. True multi-instance horizontal scaling would require a
 * shared transport (Redis pub/sub or Firestore listeners) behind this same
 * interface. The public API here is transport-agnostic so that swap is local.
 */

export interface BusEvent {
  event: string;
  payload: unknown;
  at: number;
}

type Listener = (e: BusEvent) => void;

// A single emitter keyed by topic. High max-listeners ceiling: each open SSE
// connection is one listener per subscribed topic.
const emitter = new EventEmitter();
emitter.setMaxListeners(10_000);

/** Publishes a domain event to a topic (Events.broadcast/3). */
export function broadcast(topic: string, event: string, payload: unknown): void {
  emitter.emit(topic, { event, payload, at: Date.now() } satisfies BusEvent);
}

/** Subscribes to a topic; returns an unsubscribe function (Events.subscribe/1). */
export function subscribe(topic: string, listener: Listener): () => void {
  emitter.on(topic, listener);
  return () => emitter.off(topic, listener);
}

// ---- topic naming (Events.*_topic + Broadcasts modules) ----

export const topics = {
  user: (uid: string) => `user:${uid}`,
  generation: (id: string) => `generation:${id}`,
  batch: (id: string) => `batch:${id}`,
  // gacha
  gachaActivity: () => "gacha:activity",
  gachaRotation: () => "gacha:rotation",
  // marketplace
  marketAuction: (auctionId: string) => `marketplace:auction:${auctionId}`,
  marketCharacter: (characterId: string) => `marketplace:character:${characterId}`,
  marketBrowse: () => "marketplace:browse",
  marketEndingSoon: () => "marketplace:ending_soon",
  marketUser: (uid: string) => `marketplace:user:${uid}`,
  // studio
  studioActivity: () => "studio:activity",
  studioBrowse: () => "studio:browse",
  studioCollection: (id: string) => `studio:collection:${id}`,
  studioUser: (uid: string) => `studio:user:${uid}`,
};

/**
 * Whitelist of topic patterns a browser is allowed to subscribe to over SSE.
 * Per-user topics are gated separately (the SSE route checks the session uid),
 * so they are NOT in this public set.
 */
export function isPublicTopic(topic: string): boolean {
  if (
    topic === topics.gachaActivity() ||
    topic === topics.gachaRotation() ||
    topic === topics.marketBrowse() ||
    topic === topics.marketEndingSoon() ||
    topic === topics.studioActivity() ||
    topic === topics.studioBrowse()
  ) {
    return true;
  }
  return (
    topic.startsWith("marketplace:auction:") ||
    topic.startsWith("marketplace:character:") ||
    topic.startsWith("studio:collection:")
  );
}
