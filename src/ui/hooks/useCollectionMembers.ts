'use client';

import { useEffect, useMemo, useState } from 'react';
import { Avatar } from '@/src/domain/models/Avatar';
import { avatarStorage } from '../../../services/storageService';
import {
  ALL_COLLECTION_ID,
  getAvatarsInCollection,
  getCollectionFirestoreId,
  mergeAvatarsById,
  normalizeAvatarLineage,
  sortCollectionMembersBaseFirst,
  STANDALONE_COLLECTION_ID,
} from '../collectionPreviews';

export function useCollectionMembers(
  collectionRootId: string,
  localAvatars: Avatar[],
  enabled: boolean
): {
  members: Avatar[];
  remoteMembers: Avatar[] | null;
  loading: boolean;
  error: string | null;
  syncedFromFirestore: boolean;
  isLive: boolean;
  retry: () => void;
} {
  const [remoteMembers, setRemoteMembers] = useState<Avatar[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLive, setIsLive] = useState(false);
  const [syncGeneration, setSyncGeneration] = useState(0);

  const firestoreCollectionId = useMemo(
    () => getCollectionFirestoreId(collectionRootId, localAvatars),
    [collectionRootId, localAvatars]
  );

  const shouldSyncRemote =
    enabled &&
    collectionRootId !== ALL_COLLECTION_ID &&
    collectionRootId !== STANDALONE_COLLECTION_ID;

  useEffect(() => {
    if (!shouldSyncRemote) {
      setRemoteMembers(null);
      setError(null);
      setLoading(false);
      setIsLive(false);
      return;
    }

    let cancelled = false;
    let unsubscribe = () => {};

    const startSubscription = () => {
      if (cancelled || document.visibilityState === 'hidden') return;

      stopSubscription();
      setLoading(true);
      setError(null);
      setIsLive(false);

      unsubscribe = avatarStorage.subscribeMembersForCollectionRoot(
        collectionRootId,
        (rows) => {
          if (cancelled || document.visibilityState === 'hidden') return;
          setRemoteMembers(rows);
          setLoading(false);
          setIsLive(true);
          setError(null);
        },
        (syncError) => {
          if (cancelled) return;
          setIsLive(false);
          setRemoteMembers(null);
          setError(syncError.message || 'Could not sync this collection.');
          setLoading(false);

          void avatarStorage
            .getMembersForCollectionRoot(collectionRootId)
            .then((rows) => {
              if (!cancelled && document.visibilityState !== 'hidden') {
                setRemoteMembers(rows);
              }
            })
            .catch(() => {
              /* keep subscription error */
            })
            .finally(() => {
              if (!cancelled) setLoading(false);
            });
        }
      );
    };

    const stopSubscription = () => {
      unsubscribe();
      unsubscribe = () => {};
      setIsLive(false);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        stopSubscription();
        return;
      }
      startSubscription();
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    if (document.visibilityState !== 'hidden') {
      startSubscription();
    }

    return () => {
      cancelled = true;
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
      stopSubscription();
    };
  }, [shouldSyncRemote, collectionRootId, firestoreCollectionId, syncGeneration]);

  const members = useMemo(() => {
    const localMembers = getAvatarsInCollection(localAvatars, collectionRootId);
    const merged = remoteMembers
      ? normalizeAvatarLineage(mergeAvatarsById(localMembers, remoteMembers))
      : normalizeAvatarLineage(localMembers);

    if (
      collectionRootId === ALL_COLLECTION_ID ||
      collectionRootId === STANDALONE_COLLECTION_ID
    ) {
      return merged;
    }

    return sortCollectionMembersBaseFirst(merged, collectionRootId);
  }, [collectionRootId, localAvatars, remoteMembers]);

  return {
    members,
    remoteMembers,
    loading,
    error,
    syncedFromFirestore: Boolean(remoteMembers?.length),
    isLive,
    retry: () => setSyncGeneration((generation) => generation + 1),
  };
}
