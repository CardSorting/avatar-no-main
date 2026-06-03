/**
 * [LAYER: INFRASTRUCTURE]
 */
'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Compass,
  Heart,
  MessageCircle,
  Layers,
  Bookmark
} from 'lucide-react';
import { Footer } from '../../components/Footer';
import { GalxLogo } from '../../components/GalxLogo';
import { ManagedImage } from '../../components/ManagedImage';
import { Pagination } from '../../components/Pagination';
import { PublicCollectionCard } from '../../components/PublicCollectionCard';
import { PublicCollectionFloorPagination } from '../../components/PublicCollectionFloorPagination';
import { avatarStorage, CommunityPost, PublicCollection } from '../../services/storageService';
import { auth } from '../../src/infrastructure/firebase';
import {
  filterPublicCollectionsByQuery,
  sortPublicCollections,
  type PublicCollectionSortMode,
} from '../../src/ui/publicCollections';

const DEFAULT_DISCOVERY_PAGE_SIZE = 9;
const DEFAULT_COLLECTIONS_PAGE_SIZE = 6;
const getPostCommentsCount = (post: CommunityPost) => post.commentsCount ?? post.comments.length;

export default function DiscoveryPage() {
  const router = useRouter();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [publicCollections, setPublicCollections] = useState<PublicCollection[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [collectionsPage, setCollectionsPage] = useState(1);
  const [collectionsSearch, setCollectionsSearch] = useState('');
  const [collectionsSort, setCollectionsSort] = useState<PublicCollectionSortMode>('newest');
  const [activeCommentsPostId, setActiveCommentsPostId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');

  const publicNavItems = [
    { label: 'Discover', href: '/discovery?sort=daily' },
    { label: 'Create', href: '/onboarding/free/forge' }
  ];

  useEffect(() => {
    let cancelled = false;

    const fetchDiscover = async () => {
      try {
        const [feedItems, collectionItems] = await Promise.all([
          avatarStorage.getAllCommunityPosts({
            maxPosts: 150,
            maxCommentsPerPost: 20,
          }),
          avatarStorage.getAllPublicCollections(80),
        ]);
        if (cancelled) return;
        setPosts(feedItems);
        setPublicCollections(collectionItems);
      } catch (err) {
        console.error('Failed to load Discover:', err);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    void fetchDiscover();

    return () => {
      cancelled = true;
    };
  }, []);

  const postById = useMemo(() => new Map(posts.map((post) => [post.id, post])), [posts]);
  const collectionById = useMemo(
    () => new Map(publicCollections.map((entry) => [entry.id, entry])),
    [publicCollections]
  );

  const totalPages = Math.ceil(posts.length / DEFAULT_DISCOVERY_PAGE_SIZE);
  const filteredCollections = useMemo(() => {
    const filtered = filterPublicCollectionsByQuery(publicCollections, collectionsSearch);
    return sortPublicCollections(filtered, collectionsSort);
  }, [collectionsSearch, collectionsSort, publicCollections]);

  const collectionsTotalPages = Math.max(
    1,
    Math.ceil(filteredCollections.length / DEFAULT_COLLECTIONS_PAGE_SIZE)
  );
  const visibleCollections = useMemo(() => {
    const start = (collectionsPage - 1) * DEFAULT_COLLECTIONS_PAGE_SIZE;
    return filteredCollections.slice(start, start + DEFAULT_COLLECTIONS_PAGE_SIZE);
  }, [collectionsPage, filteredCollections]);
  const visibleWorks = useMemo(() => {
    const start = (currentPage - 1) * DEFAULT_DISCOVERY_PAGE_SIZE;
    return posts.slice(start, start + DEFAULT_DISCOVERY_PAGE_SIZE);
  }, [currentPage, posts]);

  useEffect(() => {
    setCurrentPage(1);
    setActiveCommentsPostId(null);
    setCommentDraft('');
  }, [posts]);

  useEffect(() => {
    setCollectionsPage(1);
  }, [publicCollections, collectionsSearch, collectionsSort]);

  useEffect(() => {
    setCollectionsPage((page) => Math.min(page, collectionsTotalPages));
  }, [collectionsTotalPages]);

  useEffect(() => {
    setCurrentPage((page) => Math.min(page, Math.max(1, totalPages)));
  }, [totalPages]);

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

  const toggleCollectionLike = async (id: string) => {
    if (!requireSignedIn()) return;

    const user = auth.currentUser!;
    const entry = collectionById.get(id);
    if (!entry) return;

    const toggled = !entry.hasLiked;
    const previous = entry;

    setPublicCollections((current) =>
      current.map((item) =>
        item.id === id
          ? {
              ...item,
              hasLiked: toggled,
              likesCount: toggled ? item.likesCount + 1 : Math.max(0, item.likesCount - 1),
            }
          : item
      )
    );

    try {
      await avatarStorage.likePublicCollection(id, user.uid, toggled);
    } catch (error) {
      console.error('Failed to like public collection:', error);
      setPublicCollections((current) =>
        current.map((item) => (item.id === id ? previous : item))
      );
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
            <GalxLogo />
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

        <div className="mb-10">
          <h1 className="text-3xl font-extrabold tracking-tight text-white">Discover</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-400 leading-relaxed">
            Browse public variant collections (base avatar + linked style edits) and single-avatar
            posts from the community feed.
          </p>
        </div>

        {publicCollections.length > 0 && (
          <section
            className="os-floor mb-14 rounded-[20px] border border-[#263947] bg-[#04111d] p-5 sm:p-7 shadow-[0_8px_40px_rgba(0,0,0,0.25)]"
            aria-labelledby="public-collections-heading"
          >
            <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2
                  id="public-collections-heading"
                  className="text-xl font-semibold text-white tracking-[-0.02em]"
                >
                  Collections
                </h2>
                <p className="text-sm text-[#8a939b] mt-1.5 max-w-lg">
                  Variant sets with a base portrait and linked edits — each has an items gallery.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <input
                  type="search"
                  value={collectionsSearch}
                  onChange={(e) => setCollectionsSearch(e.target.value)}
                  placeholder="Search collections"
                  className="os-input flex-1 sm:w-52 min-w-[10rem] h-10 px-3 text-sm placeholder:text-[#6d7680]"
                  aria-label="Search public collections"
                />
                <select
                  value={collectionsSort}
                  onChange={(e) => setCollectionsSort(e.target.value as PublicCollectionSortMode)}
                  className="os-input h-10 px-3 text-sm"
                  aria-label="Sort public collections"
                >
                  <option value="newest">Newest</option>
                  <option value="popular">Most favorited</option>
                </select>
              </div>
            </div>
            {filteredCollections.length === 0 ? (
              <p className="text-sm text-[#8a939b] rounded-xl border border-[#263947] bg-[#0d1b2a] px-4 py-8 text-center">
                No collections match your search.
              </p>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 lg:gap-6">
              {visibleCollections.map((entry) => (
                <PublicCollectionCard
                  key={entry.id}
                  collection={entry}
                  onToggleLike={toggleCollectionLike}
                />
              ))}
            </div>
            )}
            {collectionsTotalPages > 1 && filteredCollections.length > 0 && (
              <PublicCollectionFloorPagination
                currentPage={collectionsPage}
                totalPages={collectionsTotalPages}
                onPageChange={setCollectionsPage}
                ariaLabel="Public collections pages"
              />
            )}
          </section>
        )}

        <section aria-labelledby="community-feed-heading">
          <div className="mb-6">
            <h2 id="community-feed-heading" className="text-lg font-bold text-white">
              Community feed
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Single avatars shared via Publish Generated Avatar in Collections.
            </p>
          </div>

        {posts.length === 0 ? (
          <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/55 px-6 py-12 text-center">
            <div
              className="absolute inset-0 bg-[linear-gradient(to_right,#1f2937_1px,transparent_1px),linear-gradient(to_bottom,#1f2937_1px,transparent_1px)] bg-[size:2.5rem_2.5rem] opacity-10"
              aria-hidden="true"
            />
            <div className="relative mx-auto max-w-xl">
              <div className="mx-auto mb-7 grid max-w-sm grid-cols-3 gap-3" aria-hidden="true">
                {[0, 1, 2].map((item) => (
                  <div
                    key={item}
                    className="aspect-[4/5] rounded-xl border border-slate-800 bg-slate-950/80 p-2 shadow-lg shadow-slate-950/30"
                  >
                    <div className="h-full rounded-lg border border-slate-800 bg-slate-900">
                      <div className="h-2/3 rounded-t-lg bg-slate-800/60" />
                      <div className="space-y-1.5 p-2">
                        <div className="h-1.5 rounded-full bg-slate-700" />
                        <div className="h-1.5 w-2/3 rounded-full bg-slate-800" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[#00e59b]/25 bg-[#00e59b]/10 text-[#00e59b]">
                <Compass className="h-5 w-5" />
              </div>
              <h3 className="text-xl font-extrabold tracking-tight text-white">
                {publicCollections.length > 0
                  ? 'Community feed is empty'
                  : 'Nothing on Discover yet'}
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-400">
                {publicCollections.length > 0 ? (
                  <>
                    Public collections are live above. Share a single avatar with{' '}
                    <strong className="text-slate-300 font-semibold">Publish Generated Avatar</strong>{' '}
                    in Collections to fill this feed.
                  </>
                ) : (
                  <>
                    Publish a whole variant collection with{' '}
                    <strong className="text-slate-300 font-semibold">Publish to Discover</strong>, or
                    share one avatar with{' '}
                    <strong className="text-slate-300 font-semibold">Publish Generated Avatar</strong>.
                  </>
                )}
              </p>
              <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link
                  href="/dashboard/collections"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#05cc47] px-5 text-sm font-bold text-black transition hover:bg-[#00e59b]"
                >
                  <Layers className="h-4 w-4" />
                  Publish from Collections
                </Link>
                <Link
                  href="/onboarding/free/forge"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-950 px-5 text-sm font-semibold text-slate-300 transition hover:border-slate-700 hover:text-white"
                >
                  Create artwork
                </Link>
                <Link
                  href="/"
                  className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-800 bg-slate-950 px-5 text-sm font-semibold text-slate-300 transition hover:border-slate-700 hover:text-white sm:ml-0"
                >
                  Back home
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6" style={{ gridAutoRows: 'auto' }}>
              {visibleWorks.map(art => {
                const isLiked = art.hasLiked;
                const isSaved = art.hasSaved;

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
      </section>

      {/* Footer */}
      <Footer />
    </div>
  );
}
