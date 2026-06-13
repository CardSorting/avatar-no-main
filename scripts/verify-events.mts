/**
 * Verifies the in-process event bus + topic authorization (no HTTP, no browser).
 * Exercises: broadcast→subscriber delivery, unsubscribe, topic isolation,
 * public-topic whitelist, and per-user topic gating logic.
 *
 * Run: npx tsx scripts/verify-events.mts
 */
function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
  console.log("ok  -", msg);
}

const bus = await import("../src/lib/events/bus.ts");

// 1. broadcast delivers to a subscriber on the same topic
{
  const received: Array<{ event: string; payload: unknown }> = [];
  const off = bus.subscribe("batch:b1", (e) => received.push({ event: e.event, payload: e.payload }));
  bus.broadcast("batch:b1", "generation_completed", { imageUrl: "/generated/x.png" });
  assert(received.length === 1, "subscriber received one event");
  assert(received[0].event === "generation_completed", "event name delivered");
  assert((received[0].payload as { imageUrl: string }).imageUrl === "/generated/x.png", "payload delivered");
  off();
}

// 2. unsubscribe stops delivery
{
  let count = 0;
  const off = bus.subscribe("batch:b2", () => (count += 1));
  bus.broadcast("batch:b2", "x", {});
  off();
  bus.broadcast("batch:b2", "x", {});
  assert(count === 1, "no delivery after unsubscribe");
}

// 3. topic isolation — a subscriber only hears its own topic
{
  let other = 0;
  const off = bus.subscribe("batch:isolated", () => (other += 1));
  bus.broadcast("batch:different", "x", {});
  assert(other === 0, "events do not cross topics");
  off();
}

// 4. multiple subscribers on one topic both receive
{
  let a = 0;
  let b = 0;
  const offA = bus.subscribe("gacha:activity", () => (a += 1));
  const offB = bus.subscribe("gacha:activity", () => (b += 1));
  bus.broadcast("gacha:activity", "pull_collected", {});
  assert(a === 1 && b === 1, "fan-out to multiple subscribers");
  offA();
  offB();
}

// 5. public-topic whitelist
{
  assert(bus.isPublicTopic("gacha:activity"), "gacha:activity is public");
  assert(bus.isPublicTopic("marketplace:browse"), "marketplace:browse is public");
  assert(bus.isPublicTopic("marketplace:ending_soon"), "ending_soon is public");
  assert(bus.isPublicTopic("marketplace:auction:abc"), "per-auction topic is public");
  assert(bus.isPublicTopic("marketplace:character:char_1"), "per-character topic is public");
  assert(bus.isPublicTopic("batch:b1"), "batch topic is public");
  assert(bus.isPublicTopic("generation:g1"), "generation topic is public");
  assert(!bus.isPublicTopic("user:alice"), "user topic is NOT public");
  assert(!bus.isPublicTopic("marketplace:user:alice"), "marketplace user topic is NOT public");
}

// 6. topic helpers produce the documented names
{
  assert(bus.topics.batch("b9") === "batch:b9", "batch topic helper");
  assert(bus.topics.user("u9") === "user:u9", "user topic helper");
  assert(bus.topics.marketAuction("a9") === "marketplace:auction:a9", "auction topic helper");
  assert(bus.topics.marketUser("u9") === "marketplace:user:u9", "market user topic helper");
}

console.log("\nALL EVENT BUS CHECKS PASSED");
