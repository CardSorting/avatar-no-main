/**
 * Smoke test for the persistence backend selector + store lifecycle hooks.
 *
 * Verifies:
 *   - storeBackend() defaults to "file" and flips to "firestore" via env
 *   - ensureHydrated()/flushStores() are safe no-ops in file mode
 *   - the Firestore doc-store and ledger-store modules load and their
 *     enabled-guards short-circuit cleanly when Firestore is disabled
 *
 * This does NOT require real Firestore credentials. A full live Firestore test
 * needs FIREBASE_PROJECT_ID + service-account creds and is run manually.
 *
 * Run: npx tsx scripts/verify-firestore.mts
 */
function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
  console.log("ok  -", msg);
}

// 1. Default backend is file.
{
  delete process.env.STORE_BACKEND;
  const { storeBackend, firestoreEnabled } = await import("../src/lib/firestore/admin.ts");
  assert(storeBackend() === "file", "defaults to file backend");
  assert(firestoreEnabled() === false, "firestore disabled by default");
}

// 2. doc-store no-ops when Firestore disabled (loadAll returns [], put/remove resolve).
{
  const { docStore } = await import("../src/lib/firestore/doc-store.ts");
  const s = docStore<{ id: string }>("test_collection");
  const rows = await s.loadAll();
  assert(Array.isArray(rows) && rows.length === 0, "doc-store loadAll() returns [] when disabled");
  await s.put("x", { id: "x" }); // should resolve without throwing
  await s.remove("x");
  assert(true, "doc-store put/remove are safe no-ops when disabled");
}

// 3. store.ts lifecycle hooks are no-ops in file mode.
{
  const { ensureHydrated, flushStores } = await import("../src/lib/store.ts");
  await ensureHydrated();
  await flushStores();
  assert(true, "ensureHydrated/flushStores no-op in file mode");
}

// 3b. stock Firestore hooks are safe no-ops in file mode (no Firestore access).
{
  const stock = await import("../src/lib/gacha/stock.ts");
  await stock.ensureStockHydrated();
  await stock.flushStock();
  assert(true, "stock ensureStockHydrated/flushStock no-op in file mode");
}

// 4. getDb() throws clearly when Firestore is not enabled.
{
  const { getDb } = await import("../src/lib/firestore/admin.ts");
  let threw = false;
  try {
    await getDb();
  } catch {
    threw = true;
  }
  assert(threw, "getDb() throws when STORE_BACKEND!=firestore");
}

// 5. Backend selector flips with env at call time (reads process.env live).
{
  const { storeBackend } = await import("../src/lib/firestore/admin.ts");
  process.env.STORE_BACKEND = "firestore";
  assert(storeBackend() === "firestore", "STORE_BACKEND=firestore selects firestore backend");
  delete process.env.STORE_BACKEND;
  assert(storeBackend() === "file", "reverts to file when env cleared");
}

console.log("\nALL FIRESTORE SELECTOR CHECKS PASSED");
