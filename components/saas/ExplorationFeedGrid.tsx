/**
 * [LAYER: INFRASTRUCTURE]
 */
import React, { useMemo } from 'react';
import { Search } from 'lucide-react';
import { CommunityPost } from './CommunityFeedPage';
import { ExplorationFeedCard } from './ExplorationFeedCard';

interface ExplorationFeedGridProps {
  posts: CommunityPost[];
  savedPostIds: string[];
  watchedCreators: string[];
  onLikePost: (postId: string) => void;
  onAddComment: (postId: string, commentText: string) => void;
  onRemixPrompt: (prompt: string) => void;
  onToggleSaved: (postId: string) => void;
  onToggleWatchedCreator: (creatorName: string) => void;
  /** Optional callback when no posts match — e.g. reset filters */
  onResetFilters?: () => void;
}

export const ExplorationFeedGrid: React.FC<ExplorationFeedGridProps> = ({
  posts,
  savedPostIds,
  watchedCreators,
  onLikePost,
  onAddComment,
  onRemixPrompt,
  onToggleSaved,
  onToggleWatchedCreator,
  onResetFilters
}) => {
  const savedPostIdSet = useMemo(() => new Set(savedPostIds), [savedPostIds]);
  const watchedCreatorSet = useMemo(() => new Set(watchedCreators), [watchedCreators]);

  if (posts.length === 0) {
    return (
      <div className="py-20 px-6 text-center rounded-2xl bg-slate-900 border border-slate-850 space-y-5 max-w-lg mx-auto">
        <div className="w-16 h-16 mx-auto rounded-full bg-[#00e59b]/10 border border-[#00e59b]/25 flex items-center justify-center">
          <Search className="w-7 h-7 text-[#00e59b]" />
        </div>
        <div className="space-y-2">
          <h3 className="text-lg font-bold text-white uppercase tracking-wider leading-none">No avatar pieces matched</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
            Reset the filters or make a new generated avatar for your portfolio.
          </p>
        </div>
        {onResetFilters && (
          <button
            onClick={onResetFilters}
            className="text-xs bg-slate-950 hover:bg-slate-850 text-[#00e59b] font-mono py-2.5 px-4 rounded-xl border border-slate-800 transition"
          >
            Reset Filters
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {posts.map((post) => (
        <ExplorationFeedCard
          key={post.id}
          post={post}
          isSaved={savedPostIdSet.has(post.id)}
          isWatched={watchedCreatorSet.has(post.creatorName)}
          onLikePost={onLikePost}
          onAddComment={onAddComment}
          onRemixPrompt={onRemixPrompt}
          onToggleSaved={onToggleSaved}
          onToggleWatchedCreator={onToggleWatchedCreator}
        />
      ))}
    </div>
  );
};
