import { currentUser } from "@/lib/firebase/session";
import { subscribe, isPublicTopic, topics, type BusEvent } from "@/lib/events/bus";
import { getBatch } from "@/lib/batches/orchestration";

/**
 * GET /api/events/stream?topics=a,b,c
 * Server-Sent Events endpoint. Replaces Phoenix Channels / LiveView PubSub.
 *
 * Subscribes the connection to the requested topics and forwards each
 * broadcast as an SSE `event:`/`data:` frame. Public topics (gacha activity,
 * rotation, marketplace browse/ending-soon, per-auction, per-character) are open;
 * batch and generation topics require the authenticated owner. Per-user topics (`user:<uid>`, `marketplace:user:<uid>`)
 * are only granted when they match the authenticated session uid.
 *
 * A heartbeat comment is sent every 25s to keep proxies from closing idle
 * connections; the stream tears down all subscriptions on client disconnect.
 */
export const dynamic = "force-dynamic";

const HEARTBEAT_MS = 25_000;

function authorizeBatchTopic(topic: string, uid: string | null): boolean {
  if (!uid) return false;
  const batchId = topic.startsWith("batch:")
    ? topic.slice("batch:".length)
    : topic.startsWith("generation:")
      ? topic.slice("generation:".length)
      : null;
  if (!batchId) return false;
  const batch = getBatch(batchId);
  return batch?.userId === uid;
}

function authorizeTopics(requested: string[], uid: string | null): string[] {
  const allowed: string[] = [];
  for (const t of requested) {
    if (t.startsWith("batch:") || t.startsWith("generation:")) {
      if (authorizeBatchTopic(t, uid)) allowed.push(t);
    } else if (isPublicTopic(t)) {
      allowed.push(t);
    } else if (uid && (t === topics.user(uid) || t === topics.marketUser(uid) || t === topics.studioUser(uid))) {
      allowed.push(t);
    }
    // Anything else (another user's private topic) is silently dropped.
  }
  return allowed;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const requested = (url.searchParams.get("topics") ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  if (requested.length === 0) {
    return new Response("topics query param required", { status: 400 });
  }

  const user = await currentUser();
  const allowed = authorizeTopics(requested, user?.uid ?? null);
  if (allowed.length === 0) {
    return new Response("no authorized topics", { status: 403 });
  }

  const encoder = new TextEncoder();
  const unsubscribers: Array<() => void> = [];
  let heartbeat: ReturnType<typeof setInterval> | undefined;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let seq = 0;

      const send = (topic: string, e: BusEvent) => {
        try {
          seq += 1;
          const data = JSON.stringify({ topic, payload: e.payload, at: e.at });
          controller.enqueue(
            encoder.encode(`id: ${seq}\nevent: ${e.event}\ndata: ${data}\n\n`),
          );
        } catch {
          /* controller closed; ignore */
        }
      };

      // Initial comment so the client's onopen fires promptly.
      controller.enqueue(encoder.encode(`: connected ${allowed.join(",")}\n\n`));

      for (const topic of allowed) {
        unsubscribers.push(subscribe(topic, (e) => send(topic, e)));
      }

      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: ping\n\n`));
        } catch {
          /* ignore */
        }
      }, HEARTBEAT_MS);
    },
    cancel() {
      if (heartbeat) clearInterval(heartbeat);
      for (const off of unsubscribers) off();
    },
  });

  // Tear down on client disconnect.
  req.signal.addEventListener("abort", () => {
    if (heartbeat) clearInterval(heartbeat);
    for (const off of unsubscribers) off();
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
