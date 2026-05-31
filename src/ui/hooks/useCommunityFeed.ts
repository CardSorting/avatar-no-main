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

export function useCommunityFeed(pageSize: number = 10): UseCommunityFeedResult {
  const coordinatorRef = useRef(new CommunityFeedCoordinator());
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);

  const loadMore = useCallback(async () => {
    if (loading || !hasMore) return;
    setLoading(true);
    try {
      const newPosts = await coordinatorRef.current.getFeed(page, pageSize);
      if (newPosts.length === 0) {
        setHasMore(false);
      } else {
        setPosts((prev) => [...prev, ...newPosts]);
        setPage((p) => p + 1);
      }
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, loading, hasMore]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setPage(1);
    setHasMore(true);
    try {
      const freshPosts = await coordinatorRef.current.getFeed(1, pageSize);
      setPosts(freshPosts);
    } finally {
      setLoading(false);
    }
  }, [pageSize]);

  useEffect(() => {
    refresh();
  }, []);

  return { posts, loading, loadMore, refresh, hasMore };
}