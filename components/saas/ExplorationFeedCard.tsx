/**
 * [LAYER: INFRASTRUCTURE]
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronRight,
  Copy,
  Heart,
  Layers,
  MessageCircle,
  Send,
  UserPlus
} from 'lucide-react';
import { CommunityPost } from './CommunityFeedPage';
import { ManagedImage } from '../ManagedImage';

interface ExplorationFeedCardProps {
  post: CommunityPost;
  isSaved: boolean;
  isWatched: boolean;
  onLikePost: (postId: string) => void;
  onAddComment: (postId: string, commentText: string) => void;
  onRemixPrompt: (prompt: string) => void;
  onToggleSaved: (postId: string) => void;
  onToggleWatchedCreator: (creatorName: string) => void;
}

const getPostCollection = (post: CommunityPost): string => {
  if (post.collection) return post.collection;
  if (post.isUserPost) return 'My Generated Portfolio';
  const firstTag = post.tags[0]?.replace('#', '');
  return firstTag ? `${firstTag.charAt(0).toUpperCase()}${firstTag.slice(1)} Gallery` : 'Avatar Studies';
};

const getPostTitle = (post: CommunityPost): string => {
  if (post.title) return post.title;
  const firstTag = post.tags[0]?.replace('#', '');
  if (post.isUserPost) return 'Generated Avatar Study';
  return firstTag ? `${firstTag.charAt(0).toUpperCase()}${firstTag.slice(1)} Avatar` : 'Community Avatar';
};

const getPostCommentsCount = (post: CommunityPost) => post.commentsCount ?? post.comments.length;

export const ExplorationFeedCard: React.FC<ExplorationFeedCardProps> = React.memo(({
  post,
  isSaved,
  isWatched,
  onLikePost,
  onAddComment,
  onRemixPrompt,
  onToggleSaved,
  onToggleWatchedCreator
}) => {
  const [activeComments, setActiveComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [remixedStatus, setRemixedStatus] = useState(false);
  const [copiedPromptId, setCopiedPromptId] = useState<string | null>(null);
  const [creatorImageError, setCreatorImageError] = useState(false);
  const [postImageError, setPostImageError] = useState(false);
  const remixedTimerRef = useRef<number | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  const collection = getPostCollection(post);
  const title = getPostTitle(post);
  const remixCount = post.remixesCount || Math.floor(post.likesCount / 9);

  useEffect(() => {
    setCreatorImageError(false);
  }, [post.creatorAvatar]);

  useEffect(() => {
    setPostImageError(false);
  }, [post.imageUrl]);

  useEffect(() => {
    return () => {
      if (remixedTimerRef.current !== null) {
        window.clearTimeout(remixedTimerRef.current);
      }
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed) return;
    onAddComment(post.id, trimmed);
    setCommentText('');
  };

  const handleRemixClick = () => {
    onRemixPrompt(post.prompt);
    setRemixedStatus(true);
    if (remixedTimerRef.current !== null) {
      window.clearTimeout(remixedTimerRef.current);
    }
    remixedTimerRef.current = window.setTimeout(() => {
      setRemixedStatus(false);
      remixedTimerRef.current = null;
    }, 2000);
  };

  const handleCopyPrompt = async () => {
    await navigator.clipboard.writeText(post.prompt);
    setCopiedPromptId(post.id);
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
    }
    copiedTimerRef.current = window.setTimeout(() => {
      setCopiedPromptId(null);
      copiedTimerRef.current = null;
    }, 1800);
  };

  return (
    <div className="bg-slate-900 border border-slate-850 rounded-2xl flex flex-col justify-between overflow-hidden shadow-lg transition-transform hover:scale-[1.01] hover:border-slate-800 [content-visibility:auto] [contain-intrinsic-size:520px]">
      {/* Creator header */}
      <div className="p-4 flex items-center justify-between border-b border-slate-850 bg-slate-900/60 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#00e59b] to-[#05cc47] p-0.5 shadow-md shrink-0">
            {post.creatorAvatar && !creatorImageError ? (
              <ManagedImage
                src={post.creatorAvatar}
                alt={post.creatorName}
                className="w-full h-full object-cover rounded-full bg-slate-950"
                referrerPolicy="no-referrer"
                onError={() => setCreatorImageError(true)}
              />
            ) : (
              <div className="w-full h-full rounded-full bg-slate-700 flex items-center justify-center text-xs text-slate-300 font-bold">
                {post.creatorName.charAt(1).toUpperCase()}
              </div>
            )}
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

      {/* Image area */}
      <div className="aspect-square w-full relative bg-slate-950 group overflow-hidden border-b border-slate-850">
        {post.imageUrl && !postImageError ? (
          <ManagedImage
            src={post.imageUrl}
            alt={post.prompt}
            className="w-full h-full object-cover transition-transform duration-500 select-none group-hover:scale-[1.03]"
            referrerPolicy="no-referrer"
            onError={() => setPostImageError(true)}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-800 to-slate-900">
            <Layers className="w-12 h-12 text-slate-600" />
          </div>
        )}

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
              onClick={handleRemixClick}
              className="da-btn-green text-[9px] font-black uppercase tracking-wider px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition active:scale-95 shadow-lg shadow-emerald-950/20"
            >
              <Layers className="w-3 h-3 text-black" />
              {remixedStatus ? 'Sent to Forge' : 'Make Variant'}
            </button>

            <button
              onClick={handleCopyPrompt}
              className="bg-slate-900/90 hover:bg-slate-800 text-slate-200 font-mono text-[9px] font-bold uppercase tracking-wider px-3 py-2 rounded-xl border border-slate-700/80 flex items-center gap-1 transition"
            >
              <Copy className="w-3 h-3 text-slate-400" />
              <span>{copiedPromptId === post.id ? 'Copied' : 'Copy Prompt'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Stats bar */}
      <div className="px-4 py-3 border-b border-slate-850 flex items-center gap-4">
        <button
          onClick={() => onLikePost(post.id)}
          className={`flex items-center gap-1.5 text-xs font-bold font-mono transition-transform active:scale-125 ${post.hasLiked ? 'text-red-500' : 'text-slate-400 hover:text-slate-200'}`}
        >
          <Heart className={`w-5 h-5 ${post.hasLiked ? 'fill-red-500 text-red-500' : ''}`} />
          <span className="text-[11px] mt-0.5">{post.likesCount}</span>
        </button>

        <button
          onClick={() => setActiveComments((prev) => !prev)}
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
            onClick={handleRemixClick}
            className="text-[10px] text-[#00e59b] hover:underline font-mono font-bold flex items-center gap-0.5"
          >
            <span>Start Build</span>
            <ChevronRight className="w-3.5 h-3.5 text-[#00e59b]" />
          </button>
        </div>
      </div>

      {/* Content area */}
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
            &ldquo;{post.prompt}&rdquo;
          </p>
        </div>

        {/* Comments section */}
        {activeComments && (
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

            <form onSubmit={handleCommentSubmit} className="flex gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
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
