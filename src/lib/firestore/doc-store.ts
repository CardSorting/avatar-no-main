import { getDb, firestoreEnabled } from "./admin";

/**
 * Generic document-collection persistence for entity stores (registry
 * instances, marketplace auctions). Last-write-wins per document, plus a
 * loadAll() used for cold-start hydration.
 *
 * This mirrors the Firestore document stores behind
 * backend/lib/avatar_backend/gacha/registry.ex (Firestore variant) and
 * marketplace/store/firestore.ex — without the Elixir REST plumbing, since the
 * firebase-admin SDK serializes plain JS objects directly.
 *
 * Entities are stored as a single JSON payload field plus any indexed fields
 * the caller supplies, so queries (e.g. active auctions) remain cheap while the
 * full object round-trips losslessly.
 */

export interface DocStore<T> {
  loadAll(): Promise<T[]>;
  put(id: string, entity: T, indexed?: Record<string, unknown>): Promise<void>;
  remove(id: string): Promise<void>;
}

export function docStore<T>(collection: string): DocStore<T> {
  return {
    async loadAll(): Promise<T[]> {
      if (!firestoreEnabled()) return [];
      const db = await getDb();
      const snap = await db.collection(collection).get();
      const out: T[] = [];
      for (const doc of snap.docs) {
        const data = doc.data() as { payload?: string };
        if (typeof data.payload !== "string") continue;
        try {
          out.push(JSON.parse(data.payload) as T);
        } catch {
          /* skip malformed */
        }
      }
      return out;
    },

    async put(id: string, entity: T, indexed: Record<string, unknown> = {}): Promise<void> {
      if (!firestoreEnabled()) return;
      const db = await getDb();
      await db
        .collection(collection)
        .doc(id)
        .set({ ...indexed, payload: JSON.stringify(entity), updatedAt: new Date().toISOString() });
    },

    async remove(id: string): Promise<void> {
      if (!firestoreEnabled()) return;
      const db = await getDb();
      await db.collection(collection).doc(id).delete();
    },
  };
}
