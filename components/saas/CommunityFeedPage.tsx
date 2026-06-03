import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Bookmark,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  Folder,
  Heart,
  Layers,
  LayoutGrid,
  LayoutList,
  MessageCircle,
  Plus,
  Search,
  Send,
  Sparkles,
  TrendingUp,
  UserPlus
} from 'lucide-react';
import { ManagedImage } from '../ManagedImage';
import { Pagination } from '../Pagination';

export interface CommunityPost {
  id: string;
  creatorName: string;
  creatorAvatar: string;
  creatorTier: string;
  imageUrl: string;
  prompt: string;
  likesCount: number;
  hasLiked: boolean;
  comments: { id: string; author: string; text: string; timestamp: number }[];
  commentsCount?: number;
  tags: string[];
  createdAt: number;
  isUserPost?: boolean;
  title?: string;
  collection?: string;
  remixesCount?: number;
}

interface CommunityFeedPageProps {
  workspaceName: string;
  posts: CommunityPost[];
  onLikePost: (postId: string) => void;
  onAddComment: (postId: string, commentText: string) => void;
  onRemixPrompt: (prompt: string) => void;
  onNavigateTab?: (tabId: 'overview' | 'forge' | 'collections' | 'billing') => void;
}

type FeedFilter = 'all' | 'trending' | 'recent' | 'watched' | 'saved' | 'user';
type FeedViewMode = 'grid' | 'list';

const DEFAULT_COLLECTION = 'Avatar Studies';
const DEFAULT_POSTS_PER_PAGE = 12;
const POSTS_PER_PAGE_OPTIONS = [9, 12, 24] as const;

const CREATOR_BRIEFS = [
  {
    title: 'Adoptable Icon Set',
    collection: 'Adoptables',
    prompt: 'Create a polished adoptable avatar icon: expressive face, distinctive silhouette, clean character design, transparent sticker-ready framing, vibrant but balanced color palette'
  },
  {
    title: 'Cyber OC Redesign',
    collection: 'Original Characters',
    prompt: 'Design an original cyberpunk avatar persona with readable facial features, asymmetrical techwear, luminous accessory details, and a portfolio-quality portrait composition'
  },
  {
    title: 'Guild Badge Portrait',
    collection: 'Challenge Builds',
    prompt: 'Forge a fantasy guild avatar portrait with crest-inspired accessories, dramatic rim lighting, ornate costume details, and a strong hero profile'
  }
];

const getPostCollection = (post: CommunityPost) => {
  if (post.collection) return post.collection;
  if (post.isUserPost) return 'My Generated Portfolio';
  const firstTag = post.tags[0]?.replace('#', '');
  return firstTag ? `${firstTag.charAt(0).toUpperCase()}${firstTag.slice(1)} Gallery` : DEFAULT_COLLECTION;
};

const getPostTitle = (post: CommunityPost) => {
  if (post.title) return post.title;
  const firstTag = post.tags[0]?.replace('#', '');
  if (post.isUserPost) return 'Generated Avatar Study';
  return firstTag ? `${firstTag.charAt(0).toUpperCase()}${firstTag.slice(1)} Avatar` : 'Community Avatar';
};

const getPostCommentsCount = (post: CommunityPost) => post.commentsCount ?? post.comments.length;

interface CommunityFeedPostCardProps {
  post: CommunityPost;
  isSaved: boolean;
  isWatched: boolean;
  isRemixed: boolean;
  isCopied: boolean;
  isCommentsOpen: boolean;
  commentDraft: string;
  onLikePost: (postId: string) => void;
  onToggleSaved: (postId: string) => void;
  onToggleWatchedCreator: (creatorName: string) => void;
  onToggleComments: (postId: string) => void;
  onRemixPost: (postId: string, prompt: string) => void;
  onCopyPrompt: (postId: string, prompt: string) => void;
  onCommentDraftChange: (draft: string) => void;
  onCommentSubmit: (postId: string, event: React.FormEvent) => void;
}

interface CommunityFeedPostListItemProps extends CommunityFeedPostCardProps {}

const CommunityFeedPostCard: React.FC<CommunityFeedPostCardProps> = React.memo(({
  post,
  isSaved,
  isWatched,
  isRemixed,
  isCopied,
  isCommentsOpen,
  commentDraft,
  onLikePost,
  onToggleSaved,
  onToggleWatchedCreator,
  onToggleComments,
  onRemixPost,
  onCopyPrompt,
  onCommentDraftChange,
  onCommentSubmit,
}) => {
  const collection = getPostCollection(post);
  const title = getPostTitle(post);
  const remixCount = post.remixesCount || Math.floor(post.likesCount / 9);

  return (
    <div className="bg-slate-900 border border-slate-850 rounded-2xl flex flex-col justify-between overflow-hidden shadow-lg transition-transform hover:scale-[1.01] hover:border-slate-800 [content-visibility:auto] [contain-intrinsic-size:520px]">
      <div className="p-4 flex items-center justify-between border-b border-slate-850 bg-slate-900/60 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#00e59b] to-[#05cc47] p-0.5 shadow-md shrink-0">
            <ManagedImage
              src={post.creatorAvatar}
              alt={post.creatorName}
              className="w-full h-full object-cover rounded-full bg-slate-950"
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-bold text-white flex items-center gap-1 truncate">
              <span className="truncate">{post.creatorName}</span>
              {post.isUserPost && (
                <span className="text-[8px] bg-[#00e59b]/20 text-[#00e59b] border border-[#00e59b]/30 px-1 py-0.2 rounded font-mono font-bold leading-normal shrink-0">YOU</span>
              )}
            </h4>
            <span className="text-[9px] text-[#00e59b] uppercase font-mono font-bold truncate block">
              {post.creatorTier}
            </span>
          </div>
        </div>

        <button
          onClick={() => onToggleWatchedCreator(post.creatorName)}
          className={`text-[9px] font-mono font-bold uppercase tracking-wider px-2 py-1.5 rounded-lg border transition flex items-center gap-1 shrink-0 ${isWatched ? 'bg-[#00e59b]/10 border-[#00e59b]/25 text-[#00e59b]' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'}`}
        >
          <UserPlus className="w-3 h-3" />
          {isWatched ? 'Watching' : 'Watch'}
        </button>
      </div>

      <div className="aspect-square w-full relative bg-slate-950 group overflow-hidden border-b border-slate-850">
        <ManagedImage
          src={post.imageUrl}
          alt={post.prompt}
          className="w-full h-full object-cover transition-transform duration-500 select-none group-hover:scale-[1.03]"
          referrerPolicy="no-referrer"
        />

        <div className="absolute top-3 left-3 right-3 flex items-start justify-between gap-2">
          <span className="text-[9px] font-mono font-bold uppercase text-[#00e59b] bg-slate-950/80 border border-[#00e59b]/20 px-2 py-1 rounded-lg backdrop-blur-sm truncate">
            {collection}
          </span>
          <button
            onClick={() => onToggleSaved(post.id)}
            className={`p-2 rounded-lg border backdrop-blur-sm transition ${isSaved ? 'bg-[#00e59b] border-[#00e59b] text-black' : 'bg-slate-950/80 border-slate-700 text-slate-300 hover:text-white'}`}
            title={isSaved ? 'Remove from saved prompts' : 'Save prompt reference'}
          >
            <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-black text-black' : ''}`} />
          </button>
        </div>

        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity p-4 flex flex-col justify-end">
          <div className="flex gap-2">
            <button
              onClick={() => onRemixPost(post.id, post.prompt)}
              className="da-btn-green text-[9px] font-black uppercase tracking-wider px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition active:scale-95 shadow-lg shadow-emerald-950/20"
            >
              <Layers className="w-3 h-3 text-black" />
              {isRemixed ? 'Sent to Forge' : 'Make Variant'}
            </button>

            <button
              onClick={() => onCopyPrompt(post.id, post.prompt)}
              className="bg-slate-900/90 hover:bg-slate-800 text-slate-200 font-mono text-[9px] font-bold uppercase tracking-wider px-3 py-2 rounded-xl border border-slate-700/80 flex items-center gap-1 transition"
            >
              <Copy className="w-3 h-3 text-slate-400" />
              <span>{isCopied ? 'Copied' : 'Copy Prompt'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="px-4 py-3 border-b border-slate-850 flex items-center gap-4">
        <button
          onClick={() => onLikePost(post.id)}
          className={`flex items-center gap-1.5 text-xs font-bold font-mono transition-transform active:scale-125 ${post.hasLiked ? 'text-red-500' : 'text-slate-400 hover:text-slate-200'}`}
        >
          <Heart className={`w-5 h-5 ${post.hasLiked ? 'fill-red-500 text-red-500' : ''}`} />
          <span className="text-[11px] mt-0.5">{post.likesCount}</span>
        </button>

        <button
          onClick={() => onToggleComments(post.id)}
          className="flex items-center gap-1.5 text-xs font-bold font-mono text-slate-400 hover:text-slate-200"
        >
          <MessageCircle className="w-5 h-5" />
          <span className="text-[11px] mt-0.5">{getPostCommentsCount(post)}</span>
        </button>

        <span className="flex items-center gap-1.5 text-[11px] font-bold font-mono text-slate-500">
          <Layers className="w-4 h-4 text-slate-500" />
          {remixCount}
        </span>

        <div className="ml-auto">
          <button
            onClick={() => onRemixPost(post.id, post.prompt)}
            className="text-[10px] text-[#00e59b] hover:underline font-mono font-bold flex items-center gap-0.5"
          >
            <span>Start Build</span>
            <ChevronRight className="w-3.5 h-3.5 text-[#00e59b]" />
          </button>
        </div>
      </div>

      <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
        <div className="space-y-2">
          <div>
            <h3 className="text-sm text-white font-bold leading-tight">{title}</h3>
            <p className="text-[10px] text-slate-500 font-mono uppercase mt-0.5">Generated with avatar maker</p>
          </div>

          <div className="flex flex-wrap gap-1">
            {post.tags.map((tag, idx) => (
              <span key={idx} className="text-[8.5px] font-mono font-bold text-[#00e59b] bg-emerald-950/40 px-1.5 py-0.5 rounded border border-[#00e59b]/20">
                {tag.startsWith('#') ? tag : `#${tag}`}
              </span>
            ))}
          </div>

          <p className="text-xs text-slate-300 leading-normal font-semibold font-sans italic selection:bg-emerald-950">
            "{post.prompt}"
          </p>
        </div>

        {isCommentsOpen && (
          <div className="pt-3 border-t border-slate-800 space-y-3 animate-scale-in">
            <span className="text-[9px] font-mono font-extrabold text-slate-500 block uppercase">Creator Notes ({getPostCommentsCount(post)})</span>

            <div className="space-y-2 max-h-[140px] overflow-y-auto pr-1 scrollbar-thin">
              {post.comments.length === 0 ? (
                <p className="text-[10px] text-slate-550 font-sans italic">No notes yet. Add a response below.</p>
              ) : (
                post.comments.map((comm) => (
                  <div key={comm.id} className="text-[11px] leading-normal bg-slate-950 p-2 rounded-lg border border-slate-850 flex flex-col gap-0.5">
                    <span className="font-bold text-white font-mono text-[9px] uppercase tracking-wide">{comm.author}</span>
                    <span className="text-slate-400">{comm.text}</span>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={(event) => onCommentSubmit(post.id, event)} className="flex gap-2">
              <input
                type="text"
                value={commentDraft}
                onChange={(event) => onCommentDraftChange(event.target.value)}
                placeholder="Add a creator note"
                className="flex-1 bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-[11px] text-slate-300 focus:border-[#00e59b] outline-none placeholder-slate-700"
                maxLength={100}
              />
              <button
                type="submit"
                className="bg-[#05cc47] hover:bg-[#00e59b] text-black p-1.5 rounded-lg transition"
              >
                <Send className="w-3.5 h-3.5 text-black" />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
});

const CommunityFeedPostListItem: React.FC<CommunityFeedPostListItemProps> = React.memo(({
  post,
  isSaved,
  isWatched,
  isRemixed,
  isCopied,
  isCommentsOpen,
  commentDraft,
  onLikePost,
  onToggleSaved,
  onToggleWatchedCreator,
  onToggleComments,
  onRemixPost,
  onCopyPrompt,
  onCommentDraftChange,
  onCommentSubmit,
}) => {
  const collection = getPostCollection(post);
  const title = getPostTitle(post);
  const remixCount = post.remixesCount || Math.floor(post.likesCount / 9);

  return (
    <div className="rounded-2xl border border-slate-850 bg-slate-900 p-4 space-y-3 [content-visibility:auto] [contain-intrinsic-size:180px]">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center gap-2 min-w-0">
            <ManagedImage
              src={post.creatorAvatar}
              alt={post.creatorName}
              className="h-8 w-8 rounded-full object-cover bg-slate-950 shrink-0"
              referrerPolicy="no-referrer"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="text-sm font-bold text-white truncate">{title}</h3>
                {post.isUserPost && (
                  <span className="text-[8px] bg-[#00e59b]/20 text-[#00e59b] border border-[#00e59b]/30 px-1 py-0.2 rounded font-mono font-bold leading-normal shrink-0">YOU</span>
                )}
              </div>
              <p className="text-[10px] text-slate-500 font-mono truncate">{post.creatorName} · {post.creatorTier}</p>
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">{post.prompt}</p>

          <div className="flex flex-wrap gap-1">
            <span className="text-[8.5px] font-mono font-bold text-[#00e59b] bg-emerald-950/40 px-1.5 py-0.5 rounded border border-[#00e59b]/20">
              {collection}
            </span>
            {post.tags.slice(0, 4).map((tag, idx) => (
              <span key={`${post.id}-${tag}-${idx}`} className="text-[8.5px] font-mono font-bold text-slate-400 bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800">
                {tag.startsWith('#') ? tag : `#${tag}`}
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap sm:justify-end items-center gap-2 shrink-0">
          <button
            onClick={() => onLikePost(post.id)}
            className={`flex items-center gap-1.5 text-xs font-bold font-mono rounded-lg border border-slate-800 px-2.5 py-2 ${post.hasLiked ? 'text-red-500 bg-red-950/20' : 'text-slate-400 hover:text-slate-200 bg-slate-950'}`}
          >
            <Heart className={`w-4 h-4 ${post.hasLiked ? 'fill-red-500 text-red-500' : ''}`} />
            <span>{post.likesCount}</span>
          </button>
          <button
            onClick={() => onToggleComments(post.id)}
            className={`flex items-center gap-1.5 text-xs font-bold font-mono rounded-lg border border-slate-800 px-2.5 py-2 ${isCommentsOpen ? 'text-[#00e59b] bg-[#00e59b]/10' : 'text-slate-400 hover:text-slate-200 bg-slate-950'}`}
          >
            <MessageCircle className="w-4 h-4" />
            <span>{getPostCommentsCount(post)}</span>
          </button>
          <span className="flex items-center gap-1.5 text-xs font-bold font-mono text-slate-500 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2">
            <Layers className="w-4 h-4 text-slate-500" />
            {remixCount}
          </span>
          <button
            onClick={() => onToggleSaved(post.id)}
            className={`p-2 rounded-lg border transition ${isSaved ? 'bg-[#00e59b] border-[#00e59b] text-black' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'}`}
            title={isSaved ? 'Remove from saved prompts' : 'Save prompt reference'}
          >
            <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-black text-black' : ''}`} />
          </button>
          <button
            onClick={() => onToggleWatchedCreator(post.creatorName)}
            className={`text-[9px] font-mono font-bold uppercase tracking-wider px-2.5 py-2 rounded-lg border transition flex items-center gap-1 ${isWatched ? 'bg-[#00e59b]/10 border-[#00e59b]/25 text-[#00e59b]' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'}`}
          >
            <UserPlus className="w-3 h-3" />
            {isWatched ? 'Watching' : 'Watch'}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => onRemixPost(post.id, post.prompt)}
          className="da-btn-green text-[9px] font-black uppercase tracking-wider px-3 py-2 rounded-xl flex items-center gap-1.5 transition active:scale-95 shadow-lg shadow-emerald-950/20"
        >
          <Layers className="w-3 h-3 text-black" />
          {isRemixed ? 'Sent to Forge' : 'Make Variant'}
        </button>
        <button
          onClick={() => onCopyPrompt(post.id, post.prompt)}
          className="bg-slate-950 hover:bg-slate-800 text-slate-200 font-mono text-[9px] font-bold uppercase tracking-wider px-3 py-2 rounded-xl border border-slate-800 flex items-center gap-1 transition"
        >
          <Copy className="w-3 h-3 text-slate-400" />
          <span>{isCopied ? 'Copied' : 'Copy Prompt'}</span>
        </button>
      </div>

      {isCommentsOpen && (
        <div className="pt-3 border-t border-slate-800 space-y-3 animate-scale-in">
          <span className="text-[9px] font-mono font-extrabold text-slate-500 block uppercase">Creator Notes ({getPostCommentsCount(post)})</span>
          <div className="space-y-2 max-h-[140px] overflow-y-auto pr-1 scrollbar-thin">
            {post.comments.length === 0 ? (
              <p className="text-[10px] text-slate-550 font-sans italic">No notes yet. Add a response below.</p>
            ) : (
              post.comments.map((comm) => (
                <div key={comm.id} className="text-[11px] leading-normal bg-slate-950 p-2 rounded-lg border border-slate-850 flex flex-col gap-0.5">
                  <span className="font-bold text-white font-mono text-[9px] uppercase tracking-wide">{comm.author}</span>
                  <span className="text-slate-400">{comm.text}</span>
                </div>
              ))
            )}
          </div>
          <form onSubmit={(event) => onCommentSubmit(post.id, event)} className="flex gap-2">
            <input
              type="text"
              value={commentDraft}
              onChange={(event) => onCommentDraftChange(event.target.value)}
              placeholder="Add a creator note"
              className="flex-1 bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-[11px] text-slate-300 focus:border-[#00e59b] outline-none placeholder-slate-700"
              maxLength={100}
            />
            <button type="submit" className="bg-[#05cc47] hover:bg-[#00e59b] text-black p-1.5 rounded-lg transition">
              <Send className="w-3.5 h-3.5 text-black" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
});

export const CommunityFeedPage: React.FC<CommunityFeedPageProps> = ({
  workspaceName,
  posts,
  onLikePost,
  onAddComment,
  onRemixPrompt,
  onNavigateTab
}) => {
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCommentsPostId, setActiveCommentsPostId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [remixedStatusText, setRemixedStatusText] = useState<{ [postId: string]: boolean }>({});
  const [copiedPromptId, setCopiedPromptId] = useState<string | null>(null);
  const [savedPostIds, setSavedPostIds] = useState<string[]>([]);
  const [watchedCreators, setWatchedCreators] = useState<string[]>(['@neon_dreamer']);
  const [collectionFilter, setCollectionFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<FeedViewMode>('grid');
  const [currentPage, setCurrentPage] = useState(1);
  const [postsPerPage, setPostsPerPage] = useState(DEFAULT_POSTS_PER_PAGE);
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const remixedTimersRef = useRef<Map<string, number>>(new Map());
  const copiedTimerRef = useRef<number | null>(null);

  const savedPostIdSet = useMemo(() => new Set(savedPostIds), [savedPostIds]);
  const watchedCreatorSet = useMemo(() => new Set(watchedCreators), [watchedCreators]);

  useEffect(() => {
    return () => {
      remixedTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      remixedTimersRef.current.clear();
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const collectionStats = useMemo(() => {
    return posts.reduce<Record<string, number>>((acc, post) => {
      const collection = getPostCollection(post);
      acc[collection] = (acc[collection] || 0) + 1;
      return acc;
    }, {});
  }, [posts]);

  const totalRemixes = useMemo(() => {
    return posts.reduce((sum, post) => sum + (post.remixesCount || Math.floor(post.likesCount / 9)), 0);
  }, [posts]);

  const filteredPosts = useMemo(() => {
    const normalizedQuery = deferredSearchQuery.trim().toLowerCase();

    return posts
      .filter((post) => {
        const title = getPostTitle(post);
        const collection = getPostCollection(post);
        const matchesSearch =
          normalizedQuery.length === 0 ||
          post.prompt.toLowerCase().includes(normalizedQuery) ||
          title.toLowerCase().includes(normalizedQuery) ||
          collection.toLowerCase().includes(normalizedQuery) ||
          post.tags.some((tag) => tag.toLowerCase().includes(normalizedQuery)) ||
          post.creatorName.toLowerCase().includes(normalizedQuery);

        if (!matchesSearch) return false;
        if (collectionFilter !== 'all' && collection !== collectionFilter) return false;
        if (filter === 'trending') return post.likesCount > 180;
        if (filter === 'recent') return Date.now() - post.createdAt < 4 * 24 * 60 * 60 * 1000;
        if (filter === 'watched') return watchedCreatorSet.has(post.creatorName);
        if (filter === 'saved') return savedPostIdSet.has(post.id);
        if (filter === 'user') return post.isUserPost === true;
        return true;
      })
      .sort((a, b) => {
        if (filter === 'trending') return b.likesCount - a.likesCount;
        if (filter === 'recent') return b.createdAt - a.createdAt;
        return 0;
      });
  }, [collectionFilter, deferredSearchQuery, filter, posts, savedPostIdSet, watchedCreatorSet]);

  const totalPages = Math.ceil(filteredPosts.length / postsPerPage);
  const paginatedPosts = useMemo(() => {
    const start = (currentPage - 1) * postsPerPage;
    return filteredPosts.slice(start, start + postsPerPage);
  }, [currentPage, filteredPosts, postsPerPage]);
  const resultStart = filteredPosts.length === 0 ? 0 : (currentPage - 1) * postsPerPage + 1;
  const resultEnd = Math.min(currentPage * postsPerPage, filteredPosts.length);
  const hasActiveFilters = filter !== 'all' || collectionFilter !== 'all' || searchQuery.trim().length > 0;

  useEffect(() => {
    setCurrentPage(1);
  }, [collectionFilter, deferredSearchQuery, filter, postsPerPage]);

  useEffect(() => {
    setCurrentPage((page) => Math.min(page, Math.max(1, totalPages)));
  }, [totalPages]);

  const resetFilters = useCallback(() => {
    setFilter('all');
    setSearchQuery('');
    setCollectionFilter('all');
  }, []);

  const handleCommentSubmit = useCallback((postId: string, e: React.FormEvent) => {
    e.preventDefault();
    const commentText = commentDraft.trim();
    if (!commentText) return;

    onAddComment(postId, commentText);
    setCommentDraft('');
  }, [commentDraft, onAddComment]);

  const toggleCommentsPanel = useCallback((postId: string) => {
    setActiveCommentsPostId((currentPostId) => {
      const nextPostId = currentPostId === postId ? null : postId;
      setCommentDraft('');
      return nextPostId;
    });
  }, []);

  const handleRemixClick = useCallback((postId: string, prompt: string) => {
    onRemixPrompt(prompt);
    setRemixedStatusText((prev) => ({ ...prev, [postId]: true }));
    const existingTimer = remixedTimersRef.current.get(postId);
    if (existingTimer) window.clearTimeout(existingTimer);

    const nextTimer = window.setTimeout(() => {
      setRemixedStatusText((prev) => {
        const { [postId]: _removed, ...rest } = prev;
        return rest;
      });
      remixedTimersRef.current.delete(postId);
    }, 2000);
    remixedTimersRef.current.set(postId, nextTimer);
  }, [onRemixPrompt]);

  const handleCopyPrompt = useCallback(async (postId: string, prompt: string) => {
    await navigator.clipboard.writeText(prompt);
    setCopiedPromptId(postId);
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
    }
    copiedTimerRef.current = window.setTimeout(() => {
      setCopiedPromptId(null);
      copiedTimerRef.current = null;
    }, 1800);
  }, []);

  const toggleSaved = useCallback((postId: string) => {
    setSavedPostIds((prev) => (
      prev.includes(postId) ? prev.filter((id) => id !== postId) : [...prev, postId]
    ));
  }, []);

  const toggleWatchedCreator = useCallback((creatorName: string) => {
    setWatchedCreators((prev) => (
      prev.includes(creatorName) ? prev.filter((name) => name !== creatorName) : [...prev, creatorName]
    ));
  }, []);

  const feedTabs = [
    { id: 'all', label: 'All Avatars', icon: Sparkles },
    { id: 'trending', label: 'Trending', icon: TrendingUp },
    { id: 'recent', label: 'Newest', icon: Clock },
    { id: 'watched', label: 'Watched', icon: Eye },
    { id: 'saved', label: 'Saved', icon: Bookmark },
    { id: 'user', label: 'My Portfolio', icon: Award }
  ] as const;

  return (
    <div className="w-full space-y-6 animate-fade-in pb-12 text-left">
      <div className="relative overflow-hidden rounded-2xl border border-slate-900 bg-[linear-gradient(45deg,#0d111d_0%,#020617_100%)] p-6 sm:p-8">
        <div className="absolute top-0 right-0 w-[400px] h-full bg-gradient-to-l from-emerald-500/5 to-transparent blur-3xl pointer-events-none" />
        <div className="absolute bottom-[-20px] right-20 text-[110px] leading-none opacity-[0.03] font-extrabold font-mono pointer-events-none select-none">SHOWROOM</div>

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 relative z-10">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 bg-[#00e59b]/10 border border-[#00e59b]/25 text-[#00e59b] px-3 py-1 rounded-full text-[10px] font-bold tracking-wider font-mono">
              <Sparkles className="w-3 h-3 text-[#00e59b]" /> AVATAR-MAKER DISCOVERY
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-none">
              Community Showroom
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Browse generated avatar pieces, save prompt references, watch creators, and start your own version in the avatar maker.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="bg-slate-900/80 border border-slate-800 px-4 py-3 rounded-xl grid grid-cols-3 gap-4">
              <div>
                <span className="text-[9px] text-slate-500 block font-mono uppercase leading-none">Pieces</span>
                <span className="text-sm font-bold text-slate-100 font-mono leading-none mt-1 inline-block">{posts.length}</span>
              </div>
              <div>
                <span className="text-[9px] text-slate-500 block font-mono uppercase leading-none">Remix Starts</span>
                <span className="text-sm font-bold text-[#00e59b] font-mono leading-none mt-1 inline-block">{totalRemixes}</span>
              </div>
              <div>
                <span className="text-[9px] text-slate-500 block font-mono uppercase leading-none">Watched</span>
                <span className="text-sm font-bold text-amber-400 font-mono leading-none mt-1 inline-block">{watchedCreators.length}</span>
              </div>
            </div>
            {onNavigateTab && (
              <button
                onClick={() => onNavigateTab('forge')}
                className="da-btn-green text-xs uppercase py-3 px-5 rounded-xl shadow-lg transition-all active:scale-[0.98] cursor-pointer flex items-center justify-center gap-2"
              >
                <Plus className="w-4 h-4 text-black" />
                Create Avatar
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-3 space-y-4">
          <div className="bg-slate-900 border border-slate-850 p-4 rounded-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                <Folder className="w-4 h-4 text-[#00e59b]" /> Gallery Folders
              </h3>
              <span className="text-[10px] font-mono text-slate-500">{Object.keys(collectionStats).length}</span>
            </div>
            <div className="space-y-1.5">
              <button
                onClick={() => setCollectionFilter('all')}
                className={`w-full flex items-center justify-between text-left px-3 py-2 rounded-lg text-xs transition ${collectionFilter === 'all' ? 'bg-[#00e59b]/10 text-[#00e59b] border border-[#00e59b]/25' : 'text-slate-400 hover:bg-slate-950 hover:text-white border border-transparent'}`}
              >
                <span>All folders</span>
                <span className="font-mono text-[10px]">{posts.length}</span>
              </button>
              {Object.entries(collectionStats).map(([collection, count]) => (
                <button
                  key={collection}
                  onClick={() => setCollectionFilter(collection)}
                  className={`w-full flex items-center justify-between text-left px-3 py-2 rounded-lg text-xs transition ${collectionFilter === collection ? 'bg-[#00e59b]/10 text-[#00e59b] border border-[#00e59b]/25' : 'text-slate-400 hover:bg-slate-950 hover:text-white border border-transparent'}`}
                >
                  <span className="truncate">{collection}</span>
                  <span className="font-mono text-[10px] ml-2">{count}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-850 p-4 rounded-2xl space-y-3">
            <div className="border-b border-slate-800 pb-3">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#00e59b]" /> Avatar Briefs
              </h3>
              <p className="text-[10px] text-slate-500 mt-1 leading-normal">
                Start from community-style prompts and maker presets only.
              </p>
            </div>
            <div className="space-y-2">
              {CREATOR_BRIEFS.map((brief) => (
                <div key={brief.title} className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2">
                  <div>
                    <h4 className="text-xs font-bold text-slate-200">{brief.title}</h4>
                    <span className="text-[9px] font-mono text-[#00e59b] uppercase">{brief.collection}</span>
                  </div>
                  <button
                    onClick={() => handleRemixClick(`brief-${brief.title}`, brief.prompt)}
                    className="w-full text-[10px] bg-slate-900 hover:bg-slate-800 text-slate-200 font-mono font-bold uppercase tracking-wider py-2 rounded-lg border border-slate-800 transition flex items-center justify-center gap-1.5"
                  >
                    <Layers className="w-3 h-3 text-[#00e59b]" />
                    {remixedStatusText[`brief-${brief.title}`] ? 'Sent to Forge' : 'Make From Brief'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-9 space-y-4">
          <div className="flex flex-col gap-4 bg-slate-900 border border-slate-850 p-4 rounded-2xl">
            <div className="flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-1.5 p-1 bg-slate-950 rounded-xl border border-slate-800 w-full overflow-x-auto">
                {feedTabs.map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setFilter(tab.id)}
                      className={`flex-1 md:flex-none text-[11px] font-semibold px-3 py-2 rounded-lg transition uppercase flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${filter === tab.id ? 'bg-[#05cc47] text-black shadow font-bold' : 'text-slate-400 hover:text-white hover:bg-slate-900'}`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex w-full md:w-auto flex-col sm:flex-row gap-2">
                <div className="relative w-full md:min-w-[240px]">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none">
                    <Search className="w-4 h-4" />
                  </span>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search prompts, tags, creators"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2 pl-10 pr-4 text-xs font-semibold text-slate-200 focus:border-[#00e59b] focus:ring-1 focus:ring-[#00e59b] outline-none transition"
                  />
                </div>
                <label>
                  <span className="sr-only">Posts per page</span>
                  <select
                    value={postsPerPage}
                    onChange={(event) => setPostsPerPage(Number(event.target.value))}
                    className="w-full sm:w-[130px] bg-slate-950 border border-slate-800 rounded-xl py-2 px-3 text-xs font-semibold text-slate-200 focus:border-[#00e59b] focus:ring-1 focus:ring-[#00e59b] outline-none transition"
                  >
                    {POSTS_PER_PAGE_OPTIONS.map((size) => (
                      <option key={size} value={size}>{size} / page</option>
                    ))}
                  </select>
                </label>
                <div className="grid grid-cols-2 rounded-xl border border-slate-800 bg-slate-950 p-1">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-[10px] font-bold uppercase ${viewMode === 'grid' ? 'bg-[#05cc47] text-black' : 'text-slate-400 hover:text-slate-200'}`}
                    aria-pressed={viewMode === 'grid'}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    Grid
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-[10px] font-bold uppercase ${viewMode === 'list' ? 'bg-[#05cc47] text-black' : 'text-slate-400 hover:text-slate-200'}`}
                    aria-pressed={viewMode === 'list'}
                  >
                    <LayoutList className="h-3.5 w-3.5" />
                    List
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                Showing <span className="text-slate-300">{resultStart}-{resultEnd}</span> of{' '}
                <span className="text-slate-300">{filteredPosts.length}</span>
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-slate-400 hover:text-slate-200 underline-offset-4 hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>

          {filteredPosts.length === 0 ? (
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
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  onClick={resetFilters}
                  className="w-full sm:w-auto text-xs bg-slate-950 hover:bg-slate-850 text-[#00e59b] font-mono py-2.5 px-4 rounded-xl border border-slate-800 transition"
                >
                  Reset Filters
                </button>
                {onNavigateTab && (
                  <button
                    onClick={() => onNavigateTab('forge')}
                    className="w-full sm:w-auto text-xs da-btn-green uppercase py-2.5 px-5 rounded-xl shadow-lg transition-all active:scale-[0.98] cursor-pointer"
                  >
                    Create Avatar
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
            <div className={viewMode === 'grid' ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6' : 'flex flex-col gap-3'}>
              {paginatedPosts.map((post) => (
                viewMode === 'grid' ? (
                  <CommunityFeedPostCard
                    key={post.id}
                    post={post}
                    isSaved={savedPostIdSet.has(post.id)}
                    isWatched={watchedCreatorSet.has(post.creatorName)}
                    isRemixed={Boolean(remixedStatusText[post.id])}
                    isCopied={copiedPromptId === post.id}
                    isCommentsOpen={activeCommentsPostId === post.id}
                    commentDraft={activeCommentsPostId === post.id ? commentDraft : ''}
                    onLikePost={onLikePost}
                    onToggleSaved={toggleSaved}
                    onToggleWatchedCreator={toggleWatchedCreator}
                    onToggleComments={toggleCommentsPanel}
                    onRemixPost={handleRemixClick}
                    onCopyPrompt={handleCopyPrompt}
                    onCommentDraftChange={setCommentDraft}
                    onCommentSubmit={handleCommentSubmit}
                  />
                ) : (
                  <CommunityFeedPostListItem
                  key={post.id}
                  post={post}
                  isSaved={savedPostIdSet.has(post.id)}
                  isWatched={watchedCreatorSet.has(post.creatorName)}
                  isRemixed={Boolean(remixedStatusText[post.id])}
                  isCopied={copiedPromptId === post.id}
                  isCommentsOpen={activeCommentsPostId === post.id}
                  commentDraft={activeCommentsPostId === post.id ? commentDraft : ''}
                  onLikePost={onLikePost}
                  onToggleSaved={toggleSaved}
                  onToggleWatchedCreator={toggleWatchedCreator}
                  onToggleComments={toggleCommentsPanel}
                  onRemixPost={handleRemixClick}
                  onCopyPrompt={handleCopyPrompt}
                  onCommentDraftChange={setCommentDraft}
                  onCommentSubmit={handleCommentSubmit}
                />
                )
              ))}
            </div>
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
              ariaLabel="Community feed pages"
            />
            </>
          )}
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-850 p-6 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="flex gap-4 items-start text-left">
          <div className="w-10 h-10 bg-[#00e59b]/10 border border-[#00e59b]/25 text-[#00e59b] rounded-lg flex items-center justify-center shrink-0 mt-0.5">
            <Award className="w-5 h-5 text-[#00e59b]" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-white uppercase tracking-wide">Publish Generated Avatar Work</h4>
            <p className="text-xs text-slate-400 leading-relaxed mt-1 max-w-xl">
              Create in Forge, organize in My Style Portfolio, then publish selected generated avatars to this showroom.
            </p>
          </div>
        </div>
        {onNavigateTab && (
          <button
            onClick={() => onNavigateTab('collections')}
            className="w-full sm:w-auto text-xs bg-slate-950 hover:bg-slate-850 text-[#00e59b] font-mono font-bold uppercase tracking-wider py-2.5 px-5 rounded-xl border border-slate-800 transition cursor-pointer"
          >
            Open Portfolio
          </button>
        )}
      </div>
    </div>
  );
};
