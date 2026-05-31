/**
 * [LAYER: INFRASTRUCTURE]
 */
'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Search,
  Compass,
  Heart,
  MessageCircle,
  Layers,
  Sparkles,
  Bookmark
} from 'lucide-react';

interface GalleryArtwork {
  id: string;
  title: string;
  creatorName: string;
  creatorAvatar: string;
  imageUrl: string;
  prompt: string;
  likesCount: number;
  commentsCount: number;
  tags: string[];
  category: string;
  createdAt: string;
}

const MOCK_GALLERY: GalleryArtwork[] = [
  {
    id: 'g-1',
    title: 'Neon Cyberpunk Pilot',
    creatorName: '@neon_dreamer',
    creatorAvatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=150&h=150&fit=crop',
    imageUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=400&h=520&fit=crop',
    prompt: 'Vivid portrait of a cyberpunk female pilot, neon pink hair, mechanical traits, holographic projections',
    likesCount: 245,
    commentsCount: 28,
    tags: ['#cyberpunk', '#neon', '#scifi'],
    category: 'Cyberpunk',
    createdAt: '2 hours ago'
  },
  {
    id: 'g-2',
    title: 'Clay Mechanic Boy',
    creatorName: '@clay_sculptor',
    creatorAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?q=80&w=150&h=150&fit=crop',
    imageUrl: 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?q=80&w=400&h=400&fit=crop',
    prompt: 'Bubbly 3D vinyl toy character, cute stylized mechanic boy with circular goggles',
    likesCount: 189,
    commentsCount: 14,
    tags: ['#clay', '#3dtoy', '#cute'],
    category: '3D Art',
    createdAt: '5 hours ago'
  },
  {
    id: 'g-3',
    title: 'Retro Anime Ranger',
    creatorName: '@retro_shutter',
    creatorAvatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?q=80&w=150&h=150&fit=crop',
    imageUrl: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?q=80&w=400&h=580&fit=crop',
    prompt: 'Classic 1980s retro anime manga illustration, cyberpunk ranger with glowing visor',
    likesCount: 312,
    commentsCount: 42,
    tags: ['#anime', '#manga', '#retro'],
    category: 'Anime',
    createdAt: '1 day ago'
  },
  {
    id: 'g-4',
    title: 'Watercolor Forest Elf',
    creatorName: '@watercolor_mystic',
    creatorAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?q=80&w=150&h=150&fit=crop',
    imageUrl: 'https://images.unsplash.com/photo-1518020382113-a7e8fc38eac9?q=80&w=400&h=300&fit=crop',
    prompt: 'Whimsical watercolor illustration, forest elf princess on a magic crystal',
    likesCount: 156,
    commentsCount: 9,
    tags: ['#watercolor', '#elf', '#fantasy'],
    category: 'Watercolor',
    createdAt: '12 hours ago'
  },
  {
    id: 'g-5',
    title: 'Golden Paladin',
    creatorName: '@paladipixel',
    creatorAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?q=80&w=150&h=150&fit=crop',
    imageUrl: 'https://images.unsplash.com/photo-1552053831-71594a27632d?q=80&w=400&h=500&fit=crop',
    prompt: 'Heroic golden paladin in glowing white armor, Norse rune engravings',
    likesCount: 221,
    commentsCount: 23,
    tags: ['#fantasy', '#armor', '#cinematic'],
    category: 'Fantasy',
    createdAt: '2 days ago'
  },
  {
    id: 'g-6',
    title: 'Vaporwave Singer',
    creatorName: '@gravity_hacker',
    creatorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&h=150&fit=crop',
    imageUrl: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?q=80&w=400&h=380&fit=crop',
    prompt: 'Glitch-art vaporwave singer with purple chrome sunglasses, holographic projections',
    likesCount: 298,
    commentsCount: 31,
    tags: ['#vaporwave', '#glitch', '#neon'],
    category: 'Cyberpunk',
    createdAt: '3 days ago'
  }
];

export default function GalleryPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);

  const categories = ['all', 'Cyberpunk', '3D Art', 'Anime', 'Watercolor', 'Fantasy'];

  const filtered = MOCK_GALLERY.filter(art => {
    const matchSearch = searchQuery === '' ||
      art.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      art.creatorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      art.tags.some(t => t.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchCategory = activeCategory === 'all' || art.category === activeCategory;
    return matchSearch && matchCategory;
  });

  const toggleLike = (id: string) => {
    setLikedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const toggleSave = (id: string) => {
    setSavedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="border-b border-slate-900 bg-slate-950/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-slate-900 border border-[#00e59b]/35 flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-[#00e59b]">
                <path d="M19.3 2.5h-5.2l-.4.4-2.8 5.3H7.3v3.6h5.8l-5.3 10v1.7h5.2l.4-.4 2.8-5.3h3.6v-3.6h-5.8l5.3-10V2.5z"/>
              </svg>
            </div>
            <span className="font-bold text-lg tracking-tight text-white">galx<span className="text-[#00e59b]">/</span>art</span>
          </Link>
          <nav className="flex items-center gap-6 text-xs font-bold uppercase tracking-widest text-slate-400">
            <Link href="/gallery" className="text-[#00e59b]">Gallery</Link>
            <Link href="/explore" className="hover:text-white transition-colors">Explore</Link>
            <Link href="/onboarding" className="hover:text-white transition-colors">Get Started</Link>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6 mb-8">
          <div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">Public Gallery</h1>
            <p className="text-sm text-slate-400 mt-2">Browse community-created avatars and artwork</p>
          </div>
          <div className="relative w-full md:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search gallery..."
              className="w-full bg-slate-900 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-sm text-slate-200 focus:border-[#00e59b] outline-none transition"
            />
          </div>
        </div>

        {/* Category filters */}
        <div className="flex flex-wrap gap-2 mb-8">
          {categories.map(cat => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`text-xs font-bold font-mono uppercase px-4 py-2 rounded-xl transition cursor-pointer ${
                activeCategory === cat
                  ? 'bg-[#05cc47] text-black'
                  : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              {cat === 'all' ? 'All Works' : cat}
            </button>
          ))}
        </div>

        {/* Grid */}
        {filtered.length === 0 ? (
          <div className="py-20 text-center">
            <Compass className="w-12 h-12 text-slate-600 mx-auto mb-4" />
            <h3 className="text-lg font-bold text-white">No artwork found</h3>
            <p className="text-sm text-slate-400 mt-2">Try adjusting your search or filters</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map(art => {
              const isLiked = likedIds.includes(art.id);
              const isSaved = savedIds.includes(art.id);
              return (
                <div key={art.id} className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden group hover:border-slate-700 transition">
                  {/* Image */}
                  <div className="aspect-[4/5] relative overflow-hidden bg-slate-950">
                    <img
                      src={art.imageUrl}
                      alt={art.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute top-3 left-3">
                      <span className="text-[10px] font-mono font-bold text-[#00e59b] bg-slate-950/80 px-2 py-1 rounded-lg border border-[#00e59b]/20">
                        {art.category}
                      </span>
                    </div>
                    <button
                      onClick={() => toggleSave(art.id)}
                      className={`absolute top-3 right-3 p-2 rounded-lg border backdrop-blur-sm transition ${
                        isSaved ? 'bg-[#00e59b] border-[#00e59b] text-black' : 'bg-slate-950/80 border-slate-700 text-slate-300 hover:text-white'
                      }`}
                    >
                      <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-black' : ''}`} />
                    </button>
                  </div>
                  {/* Info */}
                  <div className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <img src={art.creatorAvatar} alt={art.creatorName} className="w-6 h-6 rounded-full object-cover" referrerPolicy="no-referrer" />
                        <span className="text-xs font-bold text-white">{art.creatorName}</span>
                      </div>
                      <span className="text-[10px] text-slate-500 font-mono">{art.createdAt}</span>
                    </div>
                    <h3 className="text-sm font-bold text-white leading-tight">{art.title}</h3>
                    <p className="text-xs text-slate-400 italic line-clamp-2">&ldquo;{art.prompt}&rdquo;</p>
                    <div className="flex items-center gap-4 text-xs text-slate-400">
                      <button onClick={() => toggleLike(art.id)} className={`flex items-center gap-1 transition ${isLiked ? 'text-red-400' : 'hover:text-white'}`}>
                        <Heart className={`w-4 h-4 ${isLiked ? 'fill-red-400' : ''}`} />
                        <span>{art.likesCount + (isLiked ? 1 : 0)}</span>
                      </button>
                      <span className="flex items-center gap-1">
                        <MessageCircle className="w-4 h-4" />
                        <span>{art.commentsCount}</span>
                      </span>
                      <span className="flex items-center gap-1">
                        <Layers className="w-4 h-4" />
                        <span>Remix</span>
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {art.tags.map(tag => (
                        <span key={tag} className="text-[9px] font-mono text-[#00e59b] bg-emerald-950/40 px-1.5 py-0.5 rounded border border-[#00e59b]/20">{tag}</span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-900 py-8 px-4 text-center text-xs text-slate-500">
        <p>© 2026 galx.ai — Public Gallery</p>
        <div className="flex justify-center gap-4 mt-2">
          <Link href="/" className="hover:text-[#00e59b] transition">Home</Link>
          <Link href="/explore" className="hover:text-[#00e59b] transition">Explore</Link>
          <Link href="/onboarding" className="hover:text-[#00e59b] transition">Get Started</Link>
        </div>
      </footer>
    </div>
  );
}