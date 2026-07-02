import { dbEnabled } from "../db/pool";
import {
  syncPublicCollection,
  syncPublicCollectionLikes,
  listPublicCollections,
} from "../db/public-collections-store";
import type { PublicCollectionEntry } from "./discovery";

/**
 * Syncs studio discovery entries to PostgreSQL (public_collections table).
 * Replaces the former Firestore public_collections sync.
 * Now a thin re-export over the db layer so callers keep the same import path.
 */

export {
  syncPublicCollection as syncPublicCollectionToPostgres,
  syncPublicCollectionLikes,
  listPublicCollections as listPublicCollectionsFromPostgres,
};

export { dbEnabled as postgresEnabled };
