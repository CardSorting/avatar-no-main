/**
 * [LAYER: UI]
 */
// [UI LAYER] Hook — thin wrapper around CommunityFeedCoordinator

import { useState, useEffect, useCallback, useRef } from 'react';
import { CommunityFeedCoordinator, CommunityPost } from '../../core/CommunityFeedCoordinator';

export interface UseCommunityFeedResult {
  posts: CommunityPost[];
  loading: boolean;
  loadMore: () => Promise<void>;
  refresh: () => Promise<void>;
  hasMore: boolean;
}

export function useCommunityFeed(pageSize: number = 10, maxCachedPages: number = 5): UseCommunityFeedResult {
  const coordinatorRef = useRef(new CommunityFeedCoordinator());
  const mountedRef = useRef(true);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const maxCachedPosts = pageSize * maxCachedPages;

  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadMore = useCallback(async () => {
    if (loading || !hasMore) return;
    setLoading(true);
    try {
      const newPosts = await coordinatorRef.current.getFeed(page, pageSize);
      if (!mountedRef.current) return;
      if (newPosts.length === 0) {
        setHasMore(false);
      } else {
        setPosts((prev) => [...prev, ...newPosts].slice(-maxCachedPosts));
        setPage((p) => p + 1);
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [page, pageSize, loading, hasMore, maxCachedPosts]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setPage(1);
    setHasMore(true);
    try {
      const freshPosts = await coordinatorRef.current.getFeed(1, pageSize);
      if (!mountedRef.current) return;
      setPosts(freshPosts);
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [pageSize]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { posts, loading, loadMore, refresh, hasMore };
}
