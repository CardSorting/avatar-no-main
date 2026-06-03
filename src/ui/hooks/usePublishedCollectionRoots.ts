import { useCallback, useEffect, useState } from 'react';
import { avatarStorage } from '../../../services/storageService';
import { auth } from '../../infrastructure/firebase';
import { onAuthStateChanged } from 'firebase/auth';

export function usePublishedCollectionRoots() {
  const [publishedRootIds, setPublishedRootIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const user = auth.currentUser;
    if (!user || user.isAnonymous) {
      setPublishedRootIds(new Set());
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const rootIds = await avatarStorage.getPublishedCollectionRootIdsForUser(user.uid);
      setPublishedRootIds(new Set(rootIds));
    } catch (error) {
      console.warn('Failed to refresh published collection roots:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, () => {
      void refresh();
    });
    return unsubscribe;
  }, [refresh]);

  const isPublished = useCallback(
    (rootId: string) => publishedRootIds.has(rootId),
    [publishedRootIds]
  );

  const markPublished = useCallback((rootId: string) => {
    setPublishedRootIds((current) => new Set([...current, rootId]));
  }, []);

  return {
    publishedRootIds,
    isPublished,
    markPublished,
    refresh,
    loading,
  };
}
