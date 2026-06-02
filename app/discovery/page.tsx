/**
 * [LAYER: INFRASTRUCTURE]
 */
'use client';

import React, { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search,
  Compass,
  Heart,
  LayoutGrid,
  LayoutList,
  MessageCircle,
  Layers,
  Bookmark
} from 'lucide-react';
import { Footer } from '../../components/Footer';
import { ManagedImage } from '../../components/ManagedImage';
import { Pagination } from '../../components/Pagination';
import { avatarStorage, CommunityPost } from '../../services/storageService';
import { auth } from '../../src/infrastructure/firebase';

const DEFAULT_DISCOVERY_PAGE_SIZE = 9;
const DISCOVERY_PAGE_SIZE_OPTIONS = [9, 18, 27] as const;
type DiscoveryViewMode = 'grid' | 'list';
const getPostCommentsCount = (post: CommunityPost) => post.commentsCount ?? post.comments.length;

export default function DiscoveryPage() {
  const router = useRouter();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [activeCategory, setActiveCategory] = useState('all');
  const [viewMode, setViewMode] = useState<DiscoveryViewMode>('grid');
  const [currentPage, setCurrentPage] = useState(1);
  const [postsPerPage, setPostsPerPage] = useState(DEFAULT_DISCOVERY_PAGE_SIZE);
  const [activeCommentsPostId, setActiveCommentsPostId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');

  const categories = ['all', 'Cyberpunk', '3D Art', 'Anime', 'Watercolor', 'Fantasy'];
  const categoryLabels: Record<string, string> = {
    all: 'All',
    '3D Art': '3D'
  };
  const publicNavItems = [
    { label: 'Gallery', href: '/discovery' },
    { label: 'Discover', href: '/discovery?sort=daily' },
    { label: 'Create', href: '/onboarding/free/forge' },
    { label: 'About', href: '/#showroom-grid' }
  ];

  useEffect(() => {
    let cancelled = false;

    const fetchPosts = async () => {
      try {
        const items = await avatarStorage.getAllCommunityPosts({
          maxPosts: 150,
          maxCommentsPerPost: 20,
        });
        if (cancelled) return;
        setPosts(items);
      } catch (err) {
        console.error("Failed to load community explore feed:", err);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    fetchPosts();

    return () => {
      cancelled = true;
    };
  }, []);

  const postById = useMemo(() => new Map(posts.map((post) => [post.id, post])), [posts]);

  const filtered = useMemo(() => {
    const normalizedQuery = deferredSearchQuery.trim().toLowerCase();

    return posts.filter(art => {
      const matchSearch = normalizedQuery === '' ||
        art.title.toLowerCase().includes(normalizedQuery) ||
        art.creatorName.toLowerCase().includes(normalizedQuery) ||
        art.prompt.toLowerCase().includes(normalizedQuery) ||
        art.collection.toLowerCase().includes(normalizedQuery) ||
        art.tags.some(t => t.toLowerCase().includes(normalizedQuery));
      const matchCategory = activeCategory === 'all' || art.collection === activeCategory;
      return matchSearch && matchCategory;
    });
  }, [activeCategory, deferredSearchQuery, posts]);

  const totalPages = Math.ceil(filtered.length / postsPerPage);
  const visibleWorks = useMemo(() => {
    const start = (currentPage - 1) * postsPerPage;
    return filtered.slice(start, start + postsPerPage);
  }, [currentPage, filtered, postsPerPage]);
  const resultStart = filtered.length === 0 ? 0 : (currentPage - 1) * postsPerPage + 1;
  const resultEnd = Math.min(currentPage * postsPerPage, filtered.length);
  const hasActiveFilters = activeCategory !== 'all' || searchQuery.trim().length > 0;

  useEffect(() => {
    setCurrentPage(1);
    setActiveCommentsPostId(null);
    setCommentDraft('');
  }, [activeCategory, deferredSearchQuery, postsPerPage]);

  useEffect(() => {
    setCurrentPage((page) => Math.min(page, Math.max(1, totalPages)));
  }, [totalPages]);

  const resetFilters = useCallback(() => {
    setSearchQuery('');
    setActiveCategory('all');
  }, []);

  const requireSignedIn = (): boolean => {
    const user = auth.currentUser;
    if (!user || user.isAnonymous) {
      router.push('/onboarding/free/overview');
      return false;
    }
    return true;
  };

  const toggleLike = async (id: string) => {
    if (!requireSignedIn()) return;

    const user = auth.currentUser!;
    const post = postById.get(id);
    if (!post) return;

    const toggled = !post.hasLiked;
    const previousPost = post;

    setPosts((currentPosts) =>
      currentPosts.map((item) =>
        item.id === id
          ? {
              ...item,
              hasLiked: toggled,
              likesCount: toggled ? item.likesCount + 1 : item.likesCount - 1,
            }
          : item
      )
    );

    try {
      await avatarStorage.likeCommunityPost(id, user.uid, toggled);
    } catch (error) {
      console.error('Failed to like community post:', error);
      setPosts((currentPosts) => currentPosts.map((item) => (item.id === id ? previousPost : item)));
    }
  };

  const toggleSave = async (id: string) => {
    if (!requireSignedIn()) return;

    const post = postById.get(id);
    if (!post) return;

    const toggled = !post.hasSaved;
    const previousPost = post;

    setPosts((currentPosts) =>
      currentPosts.map((item) => (item.id === id ? { ...item, hasSaved: toggled } : item))
    );

    if (!toggled) return;

    try {
      await avatarStorage.saveAvatar({
        id: `saved-avatar-${post.id}-${Date.now()}`,
        imageData: post.imageUrl,
        prompt: post.prompt,
        createdAt: Date.now(),
        category: 'Saved Gallery',
      });
    } catch (error) {
      console.error('Failed to save avatar from discovery feed:', error);
      setPosts((currentPosts) => currentPosts.map((item) => (item.id === id ? previousPost : item)));
    }
  };

  const handleRemix = (prompt: string) => {
    try {
      localStorage.setItem('galx_remix_seed_prompt', prompt);
      router.push('/onboarding/free/forge');
    } catch (e) {
      console.warn("Storage is blocked, redirecting directly", e);
      router.push('/onboarding/free/forge');
    }
  };

  const handleCommentSubmit = async (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (!requireSignedIn()) return;

    const commentText = commentDraft.trim();
    if (!commentText) return;

    const newComment = {
      id: `c-user-${Date.now()}-${Math.random()}`,
      author: '@you',
      text: commentText,
      timestamp: Date.now(),
    };

    const previousPost = postById.get(postId);

    setPosts((currentPosts) =>
      currentPosts.map((post) =>
        post.id === postId
          ? {
              ...post,
              comments: [...post.comments, newComment].slice(-20),
              commentsCount: getPostCommentsCount(post) + 1,
            }
          : post
      )
    );

    try {
      await avatarStorage.addCommunityComment(postId, newComment);
      setCommentDraft('');
    } catch (error) {
      console.error('Failed to add community comment:', error);
      if (previousPost) {
        setPosts((currentPosts) => currentPosts.map((post) => (post.id === postId ? previousPost : post)));
      }
    }
  };

  const toggleCommentsPanel = useCallback((postId: string) => {
    setActiveCommentsPostId((currentPostId) => {
      const nextPostId = currentPostId === postId ? null : postId;
      setCommentDraft('');
      return nextPostId;
    });
  }, []);
  const getRelativeTime = (timestamp: number) => {
    const diff = Date.now() - timestamp;
    const hours = Math.floor(diff / (1000 * 60 * 60));
    if (hours < 1) return 'Just now';
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days === 1) return 'Yesterday';
    return `${days}d ago`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center gap-4">
        <div className="w-10 h-10 border-4 border-[#00e59b] border-t-transparent rounded-full animate-spin" />
        <span className="text-xs font-mono text-slate-500 uppercase tracking-widest">Hydrating explore registry...</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-950/95 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-slate-900 border border-[#00e59b]/30 flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-[18px] h-[18px] fill-[#00e59b]">
                <path d="M19.3 2.5h-5.2l-.4.4-2.8 5.3H7.3v3.6h5.8l-5.3 10v1.7h5.2l.4-.4 2.8-5.3h3.6v-3.6h-5.8l5.3-10V2.5z"/>
              </svg>
            </div>
            <span className="font-bold text-xl tracking-tight text-white">galx<span className="text-[#00e59b]">/</span>art</span>
          </Link>

          <nav className="hidden md:flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/60 p-1" aria-label="Main navigation">
            {publicNavItems.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className={`text-sm font-semibold rounded-lg px-3 py-2 transition-colors ${
                  item.href === '/discovery'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <Link 
              href="/login"
              className="text-sm font-semibold text-slate-300 hover:text-white transition-colors px-3.5 py-2 hover:bg-slate-900 rounded-xl"
            >
              Log In
            </Link>
            <Link 
              href="/onboarding/free/forge"
              className="bg-[#05cc47] hover:bg-[#00e59b] text-black text-sm font-bold px-4 py-2 rounded-xl transition-colors shadow-lg shadow-emerald-950/20"
            >
              Get Started
            </Link>
          </div>
        </div>
        <nav className="md:hidden border-t border-slate-900 px-4 py-2 overflow-x-auto" aria-label="Mobile navigation">
          <div className="flex min-w-max items-center gap-2">
            {publicNavItems.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className={`text-xs font-bold border border-slate-800 rounded-lg px-3 py-2 ${
                  item.href === '/discovery'
                    ? 'bg-slate-800 text-white'
                    : 'bg-slate-900 text-slate-300'
                }`}
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/login"
              className="text-xs font-bold text-slate-300 bg-slate-900 border border-slate-800 rounded-lg px-3 py-2"
            >
              Log In
            </Link>
            <Link
              href="/onboarding/free/forge"
              className="text-xs font-bold text-black bg-[#05cc47] rounded-lg px-3 py-2"
            >
              Get Started
            </Link>
          </div>
        </nav>
      </header>

      {/* Hero */}
      <section className="py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        {/* Breadcrumbs */}
        <nav className="flex items-center gap-2 text-[10px] font-mono font-bold tracking-wider text-slate-500 mb-6 uppercase" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-[#00e59b] transition-colors">Home</Link>
          <span className="text-slate-800">/</span>
          <span className="text-slate-300">Discover</span>
        </nav>

        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6 mb-8 border-b border-slate-900 pb-8">
          <div className="space-y-2 text-left">
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
              Community Gallery
            </h1>
            <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
              Explore the social collection of community-generated visual designs. Click "Remix" to load prompts directly into your canvas workspace.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full lg:w-auto shrink-0">
            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search prompt, tag, creator..."
                  className="w-full bg-slate-900 border border-slate-850 focus:border-[#00e59b] text-xs text-slate-200 placeholder-slate-600 rounded-xl py-3 pl-11 pr-4 outline-none transition"
                />
              </div>

              <label>
                <span className="sr-only">Artwork per page</span>
                <select
                  value={postsPerPage}
                  onChange={(event) => setPostsPerPage(Number(event.target.value))}
                  className="w-full sm:w-[130px] bg-slate-900 border border-slate-850 focus:border-[#00e59b] text-xs text-slate-200 rounded-xl py-3 px-3 outline-none transition"
                >
                  {DISCOVERY_PAGE_SIZE_OPTIONS.map((size) => (
                    <option key={size} value={size}>{size} / page</option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 rounded-xl border border-slate-850 bg-slate-900 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[10px] font-bold uppercase ${viewMode === 'grid' ? 'bg-[#05cc47] text-black' : 'text-slate-400 hover:text-slate-200'}`}
                  aria-pressed={viewMode === 'grid'}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Grid
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[10px] font-bold uppercase ${viewMode === 'list' ? 'bg-[#05cc47] text-black' : 'text-slate-400 hover:text-slate-200'}`}
                  aria-pressed={viewMode === 'list'}
                >
                  <LayoutList className="h-3.5 w-3.5" />
                  List
                </button>
              </div>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
              {categories.map(cat => (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`text-[11px] font-extrabold font-mono uppercase px-3.5 py-2.5 rounded-xl transition cursor-pointer whitespace-nowrap ${
                    activeCategory === cat
                      ? 'bg-[#05cc47] text-black shadow-md shadow-emerald-950/20 font-black'
                      : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {categoryLabels[cat] || cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Showing <span className="text-slate-300">{resultStart}-{resultEnd}</span> of{' '}
            <span className="text-slate-300">{filtered.length}</span>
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

        {/* Grid */}
        {filtered.length === 0 ? (
          <div className="py-20 text-center">
            <Compass className="w-12 h-12 text-slate-600 mx-auto mb-4" />
            <h3 className="text-lg font-bold text-white">No artwork found</h3>
            <p className="text-sm text-slate-400 mt-2">Try adjusting your search or filters</p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-5 text-xs bg-slate-900 hover:bg-slate-800 text-[#00e59b] font-mono py-2.5 px-4 rounded-xl border border-slate-800 transition"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <>
            <div
              className={viewMode === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6' : 'flex flex-col gap-3'}
              style={viewMode === 'grid' ? { gridAutoRows: 'auto' } : undefined}
            >
              {visibleWorks.map(art => {
                const isLiked = art.hasLiked;
                const isSaved = art.hasSaved;
                if (viewMode === 'list') {
                  return (
                    <div key={art.id} className="rounded-2xl border border-slate-800 bg-slate-900 p-4 space-y-3 [content-visibility:auto] [contain-intrinsic-size:170px]">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <ManagedImage
                              src={art.creatorAvatar}
                              alt={art.creatorName}
                              className="h-8 w-8 rounded-full object-cover bg-slate-950 shrink-0"
                              referrerPolicy="no-referrer"
                            />
                            <div className="min-w-0">
                              <h3 className="text-sm font-bold text-white truncate">{art.title}</h3>
                              <p className="text-[10px] text-slate-500 font-mono truncate">{art.creatorName} · {getRelativeTime(art.createdAt)}</p>
                            </div>
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">{art.prompt}</p>
                          <div className="flex flex-wrap gap-1 overflow-hidden">
                            <span className="text-[9px] font-mono text-[#00e59b] bg-emerald-950/40 px-1.5 py-0.5 rounded border border-[#00e59b]/20">{art.collection}</span>
                            {art.tags.slice(0, 4).map(tag => (
                              <span key={tag} className="text-[9px] font-mono text-slate-400 bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800">#{tag}</span>
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-wrap sm:justify-end items-center gap-2 shrink-0 text-xs text-slate-400">
                          <button
                            onClick={() => toggleLike(art.id)}
                            className={`flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 transition ${isLiked ? 'text-red-400' : 'hover:text-white'}`}
                            aria-label={isLiked ? `Unlike ${art.title}` : `Like ${art.title}`}
                          >
                            <Heart className={`w-4 h-4 ${isLiked ? 'fill-red-400' : ''}`} />
                            <span>{art.likesCount}</span>
                          </button>
                          <button
                            onClick={() => toggleCommentsPanel(art.id)}
                            className={`flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 transition hover:text-white ${activeCommentsPostId === art.id ? 'text-[#00e59b]' : ''}`}
                            aria-label="Toggle comments"
                          >
                            <MessageCircle className="w-4 h-4" />
                            <span>{getPostCommentsCount(art)}</span>
                          </button>
                          <button
                            onClick={() => toggleSave(art.id)}
                            className={`p-2 rounded-lg border transition ${isSaved ? 'bg-[#00e59b] border-[#00e59b] text-black' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'}`}
                            aria-label={isSaved ? `Unsave ${art.title}` : `Save ${art.title}`}
                          >
                            <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-black' : ''}`} />
                          </button>
                          <button
                            onClick={() => handleRemix(art.prompt)}
                            className="flex items-center gap-1 rounded-lg border border-[#00e59b]/25 bg-[#00e59b]/10 px-2.5 py-2 text-[#00e59b] hover:text-[#05cc47] transition"
                            aria-label="Remix avatar prompt"
                          >
                            <Layers className="w-4 h-4" />
                            <span>Remix</span>
                          </button>
                        </div>
                      </div>

                      {activeCommentsPostId === art.id && (
                        <div className="pt-3 border-t border-slate-800 space-y-2 text-left">
                          <span className="text-[9px] font-mono font-bold text-slate-500 uppercase block">Creator Notes ({getPostCommentsCount(art)})</span>
                          <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                            {art.comments.length === 0 ? (
                              <p className="text-[10px] text-slate-500 italic">No notes yet. Add a note below.</p>
                            ) : (
                              art.comments.map(comm => (
                                <div key={comm.id} className="text-[10px] bg-slate-950 p-2 rounded border border-slate-850 flex flex-col gap-0.5">
                                  <span className="font-bold text-white font-mono text-[8px] uppercase">{comm.author}</span>
                                  <span className="text-slate-400">{comm.text}</span>
                                </div>
                              ))
                            )}
                          </div>
                          <form onSubmit={(e) => handleCommentSubmit(art.id, e)} className="flex gap-2 mt-1">
                            <input
                              type="text"
                              value={commentDraft}
                              onChange={(e) => setCommentDraft(e.target.value)}
                              placeholder="Add a creator note..."
                              className="flex-1 bg-slate-950 border border-slate-800 rounded px-2.5 py-1 text-[11px] text-slate-350 focus:border-[#00e59b] outline-none"
                              maxLength={100}
                            />
                            <button type="submit" className="bg-[#05cc47] hover:bg-[#00e59b] text-black px-2.5 py-1 rounded text-[10px] font-bold transition">
                              Send
                            </button>
                          </form>
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <div key={art.id} className="h-full bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden group hover:border-slate-700 transition flex flex-col justify-between [content-visibility:auto] [contain-intrinsic-size:560px]">
                    <div>
                      {/* Image */}
                      <div className="w-full shrink-0 relative overflow-hidden bg-slate-950" style={{ aspectRatio: '4 / 5' }}>
                        <ManagedImage
                          src={art.imageUrl}
                          alt={art.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute top-3 left-3">
                          <span className="text-[10px] font-mono font-bold text-[#00e59b] bg-slate-950/80 px-2 py-1 rounded-lg border border-[#00e59b]/20">
                            {art.collection}
                          </span>
                        </div>
                        <button
                          onClick={() => toggleSave(art.id)}
                          className={`absolute top-3 right-3 p-2 rounded-lg border backdrop-blur-sm transition ${
                            isSaved ? 'bg-[#00e59b] border-[#00e59b] text-black' : 'bg-slate-950/80 border-slate-700 text-slate-300 hover:text-white'
                          }`}
                          aria-label={isSaved ? `Unsave ${art.title}` : `Save ${art.title}`}
                        >
                          <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-black' : ''}`} />
                        </button>
                      </div>
                      {/* Info */}
                      <div className="p-4 flex flex-col gap-3">
                        <div className="flex items-center justify-between h-6">
                          <div className="flex items-center gap-2 min-w-0">
                            <ManagedImage
                              src={art.creatorAvatar} 
                              alt={art.creatorName} 
                              className="w-6 h-6 rounded-full object-cover shrink-0" 
                              referrerPolicy="no-referrer" 
                            />
                            <span className="text-xs font-bold text-white truncate">{art.creatorName}</span>
                          </div>
                          <span className="text-[10px] text-slate-500 font-mono shrink-0 ml-3">{getRelativeTime(art.createdAt)}</span>
                        </div>
                        <h3 className="text-sm font-bold text-white leading-tight line-clamp-1 h-5">{art.title}</h3>
                        <div className="flex items-center gap-4 text-xs text-slate-400 h-5">
                          <button
                            onClick={() => toggleLike(art.id)}
                            className={`flex items-center gap-1 transition ${isLiked ? 'text-red-400' : 'hover:text-white'}`}
                            aria-label={isLiked ? `Unlike ${art.title}` : `Like ${art.title}`}
                          >
                            <Heart className={`w-4 h-4 ${isLiked ? 'fill-red-400' : ''}`} />
                            <span>{art.likesCount}</span>
                          </button>
                          <button
                            onClick={() => toggleCommentsPanel(art.id)}
                            className={`flex items-center gap-1 transition hover:text-white ${activeCommentsPostId === art.id ? 'text-[#00e59b]' : ''}`}
                            aria-label="Toggle comments"
                          >
                            <MessageCircle className="w-4 h-4" />
                            <span>{getPostCommentsCount(art)}</span>
                          </button>
                          <button
                            onClick={() => handleRemix(art.prompt)}
                            className="flex items-center gap-1 text-[#00e59b] hover:text-[#05cc47] transition"
                            aria-label="Remix avatar prompt"
                          >
                            <Layers className="w-4 h-4" />
                            <span>Remix</span>
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1 overflow-hidden" style={{ minHeight: 22, maxHeight: 45 }}>
                          {art.tags.map(tag => (
                            <span key={tag} className="text-[9px] font-mono text-[#00e59b] bg-emerald-950/40 px-1.5 py-0.5 rounded border border-[#00e59b]/20">#{tag}</span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Comments Drawer inside Card */}
                    {activeCommentsPostId === art.id && (
                      <div className="px-4 pb-4 pt-3 border-t border-slate-800 space-y-2 text-left bg-slate-950/30">
                        <span className="text-[9px] font-mono font-bold text-slate-500 uppercase block">Creator Notes ({getPostCommentsCount(art)})</span>
                        <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                          {art.comments.length === 0 ? (
                            <p className="text-[10px] text-slate-500 italic">No notes yet. Add a note below.</p>
                          ) : (
                            art.comments.map(comm => (
                              <div key={comm.id} className="text-[10px] bg-slate-950 p-2 rounded border border-slate-850 flex flex-col gap-0.5">
                                <span className="font-bold text-white font-mono text-[8px] uppercase">{comm.author}</span>
                                <span className="text-slate-400">{comm.text}</span>
                              </div>
                            ))
                          )}
                        </div>
                        <form onSubmit={(e) => handleCommentSubmit(art.id, e)} className="flex gap-2 mt-1">
                          <input
                            type="text"
                            value={commentDraft}
                            onChange={(e) => setCommentDraft(e.target.value)}
                            placeholder="Add a creator note..."
                            className="flex-1 bg-slate-950 border border-slate-800 rounded px-2.5 py-1 text-[11px] text-slate-350 focus:border-[#00e59b] outline-none"
                            maxLength={100}
                          />
                          <button type="submit" className="bg-[#05cc47] hover:bg-[#00e59b] text-black px-2.5 py-1 rounded text-[10px] font-bold transition">
                            Send
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
              ariaLabel="Discovery gallery pages"
            />
          </>
        )}
      </section>

      {/* Footer */}
      <Footer />
    </div>
  );
}
