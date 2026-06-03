/**
 * [LAYER: UI]
 *
 * Re-exports collection preview helpers from domain rules for UI consumption.
 */

export {
  ALL_COLLECTION_ID,
  STANDALONE_COLLECTION_ID,
  type CollectionPreviewData as CollectionPreview,
  buildCollectionPreviews,
  collectionMatchesSearch,
  getAvatarDeletionIds,
  getAvatarsInCollection,
  getCollectionMemberCount,
  getCollectionPreviewLabel,
  isCollectionBase,
  normalizeAvatarLineage,
  resolveCollectionRootId,
  truncateCollectionLabel,
} from '../domain/rules/CollectionLineage';
