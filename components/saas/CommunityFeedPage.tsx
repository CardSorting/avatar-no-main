import React, { useState } from 'react';
import { 
  Heart, 
  MessageCircle, 
  Sparkles, 
  Send, 
  Copy, 
  Layers, 
  Search, 
  TrendingUp, 
  Award, 
  Clock,
  ExternalLink,
  ChevronRight,
  Plus
} from 'lucide-react';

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
  tags: string[];
  createdAt: number;
  isUserPost?: boolean;
}

interface CommunityFeedPageProps {
  workspaceName: string;
  posts: CommunityPost[];
  onLikePost: (postId: string) => void;
  onAddComment: (postId: string, commentText: string) => void;
  onRemixPrompt: (prompt: string) => void;
  onNavigateTab?: (tabId: 'overview' | 'feed' | 'forge' | 'library' | 'sequencer' | 'billing') => void;
}

export const CommunityFeedPage: React.FC<CommunityFeedPageProps> = ({
  workspaceName,
  posts,
  onLikePost,
  onAddComment,
  onRemixPrompt,
  onNavigateTab
}) => {
  const [filter, setFilter] = useState<'all' | 'trending' | 'recent' | 'user'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCommentsPostId, setActiveCommentsPostId] = useState<string | null>(null);
  const [newCommentText, setNewCommentText] = useState<{ [postId: string]: string }>({});
  const [remixedStatusText, setRemixedStatusText] = useState<{ [postId: string]: boolean }>({});

  const handleCommentSubmit = (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    const commentText = newCommentText[postId]?.trim();
    if (!commentText) return;
    
    onAddComment(postId, commentText);
    setNewCommentText(prev => ({ ...prev, [postId]: '' }));
  };

  const handleRemixClick = (postId: string, prompt: string) => {
    onRemixPrompt(prompt);
    setRemixedStatusText(prev => ({ ...prev, [postId]: true }));
    setTimeout(() => {
      setRemixedStatusText(prev => ({ ...prev, [postId]: false }));
    }, 2000);
  };

  // Filter & Search logic
  const filteredPosts = posts.filter(post => {
    // 1. Tag or prompt search
    const matchesSearch = post.prompt.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          post.tags.some(tag => tag.toLowerCase().includes(searchQuery.toLowerCase())) ||
                          post.creatorName.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;

    // 2. Tab Filter
    if (filter === 'trending') return post.likesCount > 40;
    if (filter === 'recent') return Date.now() - post.createdAt < 4 * 24 * 60 * 60 * 1000;
    if (filter === 'user') return post.isUserPost === true;
    return true;
  });

  return (
    <div className="w-full space-y-6 animate-fade-in pb-12 text-left">
      
      {/* 1. Header Banner of Welcome */}
      <div className="relative overflow-hidden rounded-3xl border border-slate-900 bg-[linear-gradient(45deg,#0d111d_0%,#020617_100%)] p-6 sm:p-8">
        <div className="absolute top-0 right-0 w-[400px] h-full bg-gradient-to-l from-indigo-500/5 to-transparent blur-3xl pointer-events-none" />
        <div className="absolute bottom-[-20px] right-20 text-[110px] leading-none opacity-[0.03] font-extrabold font-mono pointer-events-none select-none">GALX.AI</div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6 relative z-10">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 px-3 py-1 rounded-full text-[10px] font-bold tracking-wider font-mono">
              <Sparkles className="w-3 h-3 text-indigo-400" /> COMMUNITY CREATOR EXPLORE
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-none">
              galx.ai Social Grid
            </h2>
            <p className="text-xs text-slate-400">
              Browse exquisite, community-generated avatar personas. Like, comment, and instantly remix prompts to forge your own characters!
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="bg-slate-900/80 border border-slate-800 px-4 py-3 rounded-2xl flex items-center gap-3">
              <div className="text-right">
                <span className="text-[9px] text-slate-500 block font-mono uppercase leading-none">Global Drops</span>
                <span className="text-sm font-bold text-slate-100 font-mono leading-none mt-1 inline-block">{posts.length} Avatars</span>
              </div>
              <div className="w-1 h-8 bg-indigo-500/30 rounded-full" />
              <div className="text-right">
                <span className="text-[9px] text-slate-500 block font-mono uppercase leading-none font-bold">Trending Rank</span>
                <span className="text-sm font-bold text-amber-400 font-mono leading-none mt-1 inline-block">1st Page</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Search and Tab filter bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-900 border border-slate-850 p-4 rounded-2xl">
        <div className="flex items-center gap-1.5 p-1 bg-slate-950 rounded-xl border border-slate-800 w-full sm:w-auto">
          {([
            { id: 'all', label: 'All Style Drops', icon: Sparkles },
            { id: 'trending', label: 'Trending 🔥', icon: TrendingUp },
            { id: 'recent', label: 'Fresh Drops', icon: Clock },
            { id: 'user', label: 'My Showroom 🌌', icon: Award }
          ] as const).map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id)}
                className={`flex-1 sm:flex-none text-[11px] font-semibold px-3 py-2 rounded-lg transition uppercase flex items-center justify-center gap-1.5 whitespace-nowrap
                  ${filter === tab.id 
                    ? 'bg-indigo-605 bg-indigo-600 text-white shadow' 
                    : 'text-slate-400 hover:text-white hover:bg-slate-900'}`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Searching field */}
        <div className="relative w-full sm:w-72">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none">
            <Search className="w-4 h-4" />
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search prompt, style or artist..."
            className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2 pl-10 pr-4 text-xs font-semibold text-slate-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition"
          />
        </div>
      </div>

      {/* 3. Social Grid (Instagram for avatars style layout) */}
      {filteredPosts.length === 0 ? (
        filter === 'user' ? (
          <div className="py-20 px-6 text-center rounded-3xl bg-gradient-to-b from-slate-900 to-slate-950 border border-slate-850/80 space-y-6 max-w-lg mx-auto">
            <div className="w-16 h-16 mx-auto rounded-full bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-2xl animate-pulse">
              🌌
            </div>
            <div className="space-y-2">
              <h3 className="text-lg font-bold text-white uppercase tracking-wider leading-none">Your Showroom is Empty</h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
                Connect your unique visual personas with the active creator community! Create an avatar first, open your portfolio, and instantly share it with the galx.ai social grid.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              {onNavigateTab && (
                <>
                  <button 
                    onClick={() => onNavigateTab('forge')}
                    className="w-full sm:w-auto text-xs bg-indigo-600 hover:bg-indigo-500 text-white font-mono font-bold uppercase tracking-wider py-2.5 px-5 rounded-xl shadow-lg shadow-indigo-950/50 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                  >
                    Forge New Avatar ✨
                  </button>
                  <button 
                    onClick={() => onNavigateTab('library')}
                    className="w-full sm:w-auto text-xs bg-slate-900 hover:bg-slate-850 text-indigo-305 text-indigo-300 font-mono font-bold uppercase tracking-wider py-2.5 px-5 rounded-xl border border-slate-800 transition cursor-pointer"
                  >
                    Open Style Portfolio 🖼️
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="py-24 text-center rounded-3xl bg-slate-900 border border-slate-850 space-y-4 max-w-md mx-auto">
            <div className="text-4xl">🌌</div>
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-white uppercase tracking-wider">No style drops matched</h3>
              <p className="text-xs text-slate-400 max-w-xs mx-auto leading-normal">
                Try modifying your search tags or share your custom crafted avatars from parent Library page!
              </p>
            </div>
            <button 
              onClick={() => { setFilter('all'); setSearchQuery(''); }}
              className="text-xs bg-slate-950 hover:bg-slate-850 text-indigo-300 font-mono py-2 px-4 rounded-xl border border-slate-800 transition"
            >
              Reset Explorations
            </button>
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPosts.map(post => (
            <div 
              key={post.id}
              className="bg-slate-900 border border-slate-850 rounded-2xl flex flex-col justify-between overflow-hidden shadow-lg transition-transform hover:scale-[1.01] hover:border-slate-800"
            >
              
              {/* Creator Profile Header */}
              <div className="p-4 flex items-center justify-between border-b border-slate-850 bg-slate-900/60">
                <div className="flex items-center gap-3">
                  {/* Creator Avatar with neon layout */}
                  <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 p-0.5 shadow-md">
                    <img 
                      src={post.creatorAvatar} 
                      alt={post.creatorName}
                      className="w-full h-full object-cover rounded-full bg-slate-950" 
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white flex items-center gap-1">
                      {post.creatorName}
                      {post.isUserPost && (
                        <span className="text-[8px] bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-1 py-0.2 rounded font-mono font-bold leading-normal">YOU</span>
                      )}
                    </h4>
                    <span className="text-[9px] text-slate-500 uppercase font-mono font-bold">
                      {post.creatorTier}
                    </span>
                  </div>
                </div>

                <div className="flex items-center text-[10px] font-mono text-slate-500">
                  <span>Community Spec</span>
                </div>
              </div>

              {/* Character Render Container */}
              <div className="aspect-square w-full relative bg-slate-950 group overflow-hidden border-b border-slate-850">
                <img 
                  src={post.imageUrl} 
                  alt={post.prompt}
                  className="w-full h-full object-cover transition-transform duration-500 select-none group-hover:scale-[1.03]"
                  referrerPolicy="no-referrer"
                />
                
                {/* Visual hovering quick actions list */}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity p-4 flex flex-col justify-end">
                  <div className="flex gap-2">
                    <button 
                      onClick={() => handleRemixClick(post.id, post.prompt)}
                      className="bg-indigo-600 hover:bg-indigo-550 text-white font-mono text-[9px] font-bold uppercase tracking-wider px-3 py-2 rounded-xl flex items-center gap-1.5 transition active:scale-95 shadow-lg shadow-indigo-950"
                    >
                      <Layers className="w-3 h-3" />
                      {remixedStatusText[post.id] ? 'Prompt Copied! ✓' : 'Remix Prompt'}
                    </button>
                    
                    <button 
                      onClick={() => {
                        setActiveCommentsPostId(activeCommentsPostId === post.id ? null : post.id);
                      }}
                      className="bg-slate-900/90 hover:bg-slate-800 text-slate-200 font-mono text-[9px] font-bold uppercase tracking-wider px-3 py-2 rounded-xl border border-slate-700/80 flex items-center gap-1 transition"
                    >
                      <MessageCircle className="w-3 h-3 text-slate-400" />
                      <span>{post.comments.length} Comm</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Instagram Like / Comment Toolbar */}
              <div className="px-4 py-3 border-b border-slate-850 flex items-center gap-4">
                <button 
                  onClick={() => onLikePost(post.id)}
                  className={`flex items-center gap-1.5 text-xs font-bold font-mono transition-transform active:scale-125
                    ${post.hasLiked ? 'text-red-500' : 'text-slate-400 hover:text-slate-200'}`}
                >
                  <Heart className={`w-5 h-5 ${post.hasLiked ? 'fill-red-500 text-red-500' : ''}`} />
                  <span className="text-[11px] mt-0.5">{post.likesCount}</span>
                </button>

                <button 
                  onClick={() => setActiveCommentsPostId(activeCommentsPostId === post.id ? null : post.id)}
                  className="flex items-center gap-1.5 text-xs font-bold font-mono text-slate-400 hover:text-slate-200"
                >
                  <MessageCircle className="w-5 h-5" />
                  <span className="text-[11px] mt-0.5">{post.comments.length}</span>
                </button>

                {/* Remix indicator pin */}
                <div className="ml-auto">
                  <button 
                    onClick={() => handleRemixClick(post.id, post.prompt)}
                    className="text-[10px] text-indigo-400 hover:text-indigo-305 hover:underline font-mono font-bold flex items-center gap-0.5"
                  >
                    <span>Instant Remix</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Text Caption Details */}
              <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                <div className="space-y-2">
                  {/* Tags cluster */}
                  <div className="flex flex-wrap gap-1">
                    {post.tags.map((tag, idx) => (
                      <span key={idx} className="text-[8.5px] font-mono font-bold text-indigo-300 bg-indigo-950/40 px-1.5 py-0.5 rounded border border-indigo-900/30">
                        {tag.startsWith('#') ? tag : `#${tag}`}
                      </span>
                    ))}
                  </div>

                  {/* Character visual descriptor caption */}
                  <p className="text-xs text-slate-300 leading-normal font-semibold font-sans italic selection:bg-indigo-900">
                    "{post.prompt}"
                  </p>
                </div>

                {/* Drawer/Area of Comments */}
                {activeCommentsPostId === post.id && (
                  <div className="pt-3 border-t border-slate-800 space-y-3 animate-scale-in">
                    <span className="text-[9px] font-mono font-extrabold text-slate-500 block uppercase">CREATOR CHAT FEED ({post.comments.length})</span>
                    
                    {/* Comments iteration list */}
                    <div className="space-y-2 max-h-[140px] overflow-y-auto pr-1 scrollbar-thin">
                      {post.comments.length === 0 ? (
                        <p className="text-[10px] text-slate-550 font-sans italic">No comments listed. Write the first drop feed comment below!</p>
                      ) : (
                        post.comments.map(comm => (
                          <div key={comm.id} className="text-[11px] leading-normal bg-slate-950 p-2 rounded-lg border border-slate-850 flex flex-col gap-0.5">
                            <span className="font-bold text-white font-mono text-[9px] uppercase tracking-wide">{comm.author}</span>
                            <span className="text-slate-400">{comm.text}</span>
                          </div>
                        ))
                      )}
                    </div>

                    {/* Submit Comment feedback form */}
                    <form onSubmit={(e) => handleCommentSubmit(post.id, e)} className="flex gap-2">
                      <input 
                        type="text"
                        value={newCommentText[post.id] || ''}
                        onChange={(e) => setNewCommentText(prev => ({ ...prev, [post.id]: e.target.value }))}
                        placeholder="Type amazing response..."
                        className="flex-1 bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2.5 text-[11px] text-slate-300 focus:border-indigo-505 outline-none placeholder-slate-700"
                        maxLength={100}
                      />
                      <button 
                        type="submit"
                        className="bg-indigo-600 hover:bg-indigo-500 text-white p-1.5 rounded-lg transition"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </div>
                )}
              </div>

            </div>
          ))}
        </div>
      )}

      {/* 4. Creator Callout banner for Sharing */}
      <div className="bg-slate-900 border border-slate-850 p-6 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="flex gap-4 items-start text-left">
          <div className="w-10 h-10 bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 rounded-lg flex items-center justify-center shrink-0 mt-0.5">
            <Award className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-white uppercase tracking-wide">Share Your Creations to community Drop Feed</h4>
            <p className="text-xs text-slate-400 leading-relaxed mt-1 max-w-xl">
              Did you forge a stunning new avatar masterpiece? Open your private **Style Gallery / Portfolio** tab, view your avatar card details, and click **"Share to Galx Social 🌌"** to instantly lock it into our community's Instagram explore page.
            </p>
          </div>
        </div>
      </div>

    </div>
  );
};
