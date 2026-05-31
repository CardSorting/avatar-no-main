/**
 * [LAYER: INFRASTRUCTURE]
 */
'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  Compass,
  Heart,
  MessageCircle,
  Layers,
  Bookmark,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';

interface DiscoveryArtwork {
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

const MOCK_DISCOVERY: DiscoveryArtwork[] = [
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
  },
  {
    id: 'g-7',
    title: 'Moonlit Shrine Guardian',
    creatorName: '@miko_maker',
    creatorAvatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?q=80&w=150&h=150&fit=crop',
    imageUrl: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?q=80&w=400&h=520&fit=crop',
    prompt: 'Anime shrine guardian with fox-mask ornaments, moonlit fabric folds, luminous ink details',
    likesCount: 264,
    commentsCount: 19,
    tags: ['#anime', '#guardian', '#moonlight'],
    category: 'Anime',
    createdAt: '4 days ago'
  },
  {
    id: 'g-8',
    title: 'Tiny Astral Courier',
    creatorName: '@orbitalsketch',
    creatorAvatar: 'https://images.unsplash.com/photo-1527980965255-d3b416303d12?q=80&w=150&h=150&fit=crop',
    imageUrl: 'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?q=80&w=400&h=500&fit=crop',
    prompt: 'Cute 3D courier mascot with star satchel, toy-like silhouette, soft studio lighting',
    likesCount: 178,
    commentsCount: 11,
    tags: ['#3dtoy', '#space', '#mascot'],
    category: '3D Art',
    createdAt: '4 days ago'
  },
  {
    id: 'g-9',
    title: 'Ink Bloom Witch',
    creatorName: '@brushspell',
    creatorAvatar: 'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?q=80&w=150&h=150&fit=crop',
    imageUrl: 'https://images.unsplash.com/photo-1490750967868-88aa4486c946?q=80&w=400&h=560&fit=crop',
    prompt: 'Watercolor witch avatar with botanical cloak, ink blooms, soft transparent pigment edges',
    likesCount: 203,
    commentsCount: 17,
    tags: ['#watercolor', '#witch', '#botanical'],
    category: 'Watercolor',
    createdAt: '5 days ago'
  },
  {
    id: 'g-10',
    title: 'Obsidian Dragon Knight',
    creatorName: '@forge_lore',
    creatorAvatar: 'https://images.unsplash.com/photo-1507591064344-4c6ce005b128?q=80&w=150&h=150&fit=crop',
    imageUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af2176?q=80&w=400&h=520&fit=crop',
    prompt: 'Dark fantasy dragon knight, obsidian armor, ember-lit cape, cinematic crest design',
    likesCount: 336,
    commentsCount: 38,
    tags: ['#fantasy', '#dragon', '#armor'],
    category: 'Fantasy',
    createdAt: '6 days ago'
  },
  {
    id: 'g-11',
    title: 'Chrome Alley Hacker',
    creatorName: '@cipherghost',
    creatorAvatar: 'https://images.unsplash.com/photo-1502823403499-6ccfcf4fb453?q=80&w=150&h=150&fit=crop',
    imageUrl: 'https://images.unsplash.com/photo-1519608487953-e999c86e7455?q=80&w=400&h=460&fit=crop',
    prompt: 'Cyberpunk hacker portrait in rain-gloss alley, chrome jacket, terminal light reflections',
    likesCount: 287,
    commentsCount: 26,
    tags: ['#cyberpunk', '#hacker', '#chrome'],
    category: 'Cyberpunk',
    createdAt: '1 week ago'
  },
  {
    id: 'g-12',
    title: 'Porcelain Cloud Dancer',
    creatorName: '@softvolume',
    creatorAvatar: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?q=80&w=150&h=150&fit=crop',
    imageUrl: 'https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?q=80&w=400&h=500&fit=crop',
    prompt: 'Elegant 3D porcelain dancer avatar floating through clouds, glossy toy finish',
    likesCount: 147,
    commentsCount: 8,
    tags: ['#3dtoy', '#porcelain', '#clouds'],
    category: '3D Art',
    createdAt: '1 week ago'
  },
  {
    id: 'g-13',
    title: 'Sunblade Cartographer',
    creatorName: '@mapmage',
    creatorAvatar: 'https://images.unsplash.com/photo-1544723795-3fb6469f5b39?q=80&w=150&h=150&fit=crop',
    imageUrl: 'https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?q=80&w=400&h=560&fit=crop',
    prompt: 'Fantasy cartographer hero with glowing map tattoos, brass compass halo, explorer cloak',
    likesCount: 192,
    commentsCount: 16,
    tags: ['#fantasy', '#map', '#explorer'],
    category: 'Fantasy',
    createdAt: '8 days ago'
  },
  {
    id: 'g-14',
    title: 'Rain Garden Poet',
    creatorName: '@paperlantern',
    creatorAvatar: 'https://images.unsplash.com/photo-1520813792240-56fc4a3765a7?q=80&w=150&h=150&fit=crop',
    imageUrl: 'https://images.unsplash.com/photo-1493246507139-91e8fad9978e?q=80&w=400&h=520&fit=crop',
    prompt: 'Soft watercolor poet avatar in rain garden, translucent umbrella, gentle blue-green wash',
    likesCount: 169,
    commentsCount: 12,
    tags: ['#watercolor', '#rain', '#poet'],
    category: 'Watercolor',
    createdAt: '9 days ago'
  },
  {
    id: 'g-15',
    title: 'Circuit Idol Unit',
    creatorName: '@idolbyte',
    creatorAvatar: 'https://images.unsplash.com/photo-1547425260-76bcadfb4f2c?q=80&w=150&h=150&fit=crop',
    imageUrl: 'https://images.unsplash.com/photo-1516280440614-37939bbacd81?q=80&w=400&h=520&fit=crop',
    prompt: 'High-energy anime idol avatar with circuit-pattern jacket, stage lights, electric smile',
    likesCount: 318,
    commentsCount: 35,
    tags: ['#anime', '#idol', '#stage'],
    category: 'Anime',
    createdAt: '10 days ago'
  },
  {
    id: 'g-16',
    title: 'Low-Poly Grove Sprite',
    creatorName: '@polybean',
    creatorAvatar: 'https://images.unsplash.com/photo-1499996860823-5214fcc65f8f?q=80&w=150&h=150&fit=crop',
    imageUrl: 'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?q=80&w=400&h=500&fit=crop',
    prompt: 'Low-poly 3D grove sprite with leaf cape, rounded toy proportions, collectible pose',
    likesCount: 132,
    commentsCount: 7,
    tags: ['#3dtoy', '#sprite', '#forest'],
    category: '3D Art',
    createdAt: '11 days ago'
  },
  {
    id: 'g-17',
    title: 'Signal Ronin',
    creatorName: '@neon_katana',
    creatorAvatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?q=80&w=150&h=150&fit=crop',
    imageUrl: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?q=80&w=400&h=500&fit=crop',
    prompt: 'Cyberpunk ronin avatar with signal-scrambled armor, green visor, rain and neon signage',
    likesCount: 276,
    commentsCount: 24,
    tags: ['#cyberpunk', '#ronin', '#neon'],
    category: 'Cyberpunk',
    createdAt: '12 days ago'
  },
  {
    id: 'g-18',
    title: 'Crystal Orchard Healer',
    creatorName: '@aetherbloom',
    creatorAvatar: 'https://images.unsplash.com/photo-1512316609839-ce289d3eba0a?q=80&w=150&h=150&fit=crop',
    imageUrl: 'https://images.unsplash.com/photo-1497250681960-ef046c08a56e?q=80&w=400&h=520&fit=crop',
    prompt: 'Fantasy healer avatar with crystal orchard staff, luminous fruit charms, embroidered robe',
    likesCount: 238,
    commentsCount: 20,
    tags: ['#fantasy', '#healer', '#crystal'],
    category: 'Fantasy',
    createdAt: '2 weeks ago'
  }
];

const DISCOVERY_PAGE_SIZE = 6;

const getPageNumbers = (currentPage: number, totalPages: number) => {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages = new Set([1, totalPages, currentPage, currentPage - 1, currentPage + 1]);
  return Array.from(pages)
    .filter((page) => page >= 1 && page <= totalPages)
    .sort((a, b) => a - b)
    .reduce<(number | 'gap')[]>((acc, page) => {
      const previous = acc[acc.length - 1];
      if (typeof previous === 'number' && page - previous > 1) {
        acc.push('gap');
      }
      acc.push(page);
      return acc;
    }, []);
};

export default function DiscoveryPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);

  const categories = ['all', 'Cyberpunk', '3D Art', 'Anime', 'Watercolor', 'Fantasy'];
  const categoryLabels: Record<string, string> = {
    all: 'All',
    '3D Art': '3D'
  };

  const filtered = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    return MOCK_DISCOVERY.filter(art => {
      const matchSearch = normalizedQuery === '' ||
        art.title.toLowerCase().includes(normalizedQuery) ||
        art.creatorName.toLowerCase().includes(normalizedQuery) ||
        art.prompt.toLowerCase().includes(normalizedQuery) ||
        art.category.toLowerCase().includes(normalizedQuery) ||
        art.tags.some(t => t.toLowerCase().includes(normalizedQuery));
      const matchCategory = activeCategory === 'all' || art.category === activeCategory;
      return matchSearch && matchCategory;
    });
  }, [activeCategory, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / DISCOVERY_PAGE_SIZE));
  const pageNumbers = useMemo(() => getPageNumbers(currentPage, totalPages), [currentPage, totalPages]);
  const paginated = useMemo(() => {
    const startIndex = (currentPage - 1) * DISCOVERY_PAGE_SIZE;
    return filtered.slice(startIndex, startIndex + DISCOVERY_PAGE_SIZE);
  }, [currentPage, filtered]);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeCategory, searchQuery]);

  useEffect(() => {
    setCurrentPage((page) => Math.min(page, totalPages));
  }, [totalPages]);

  const toggleLike = (id: string) => {
    setLikedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const toggleSave = (id: string) => {
    setSavedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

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

          <nav className="hidden md:flex items-center gap-8">
            <Link href="/discovery" className="text-sm font-medium text-white">Discover</Link>
            <Link href="/onboarding" className="text-sm font-medium text-slate-300 hover:text-white transition-colors">Create</Link>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-6">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Discover</h1>

          <div className="flex flex-col md:flex-row md:items-center gap-3 w-full lg:w-auto">
            <div className="relative w-full md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search"
                className="w-full bg-slate-900 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-sm text-slate-200 focus:border-[#00e59b] outline-none transition"
              />
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1 md:pb-0">
              {categories.map(cat => (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`text-xs font-bold font-mono uppercase px-3 py-2 rounded-xl transition cursor-pointer whitespace-nowrap ${
                    activeCategory === cat
                      ? 'bg-[#05cc47] text-black'
                      : 'bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {categoryLabels[cat] || cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Grid */}
        {filtered.length === 0 ? (
          <div className="py-20 text-center">
            <Compass className="w-12 h-12 text-slate-600 mx-auto mb-4" />
            <h3 className="text-lg font-bold text-white">No artwork found</h3>
            <p className="text-sm text-slate-400 mt-2">Try adjusting your search or filters</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6" style={{ gridAutoRows: '1fr' }}>
              {paginated.map(art => {
                const isLiked = likedIds.includes(art.id);
                const isSaved = savedIds.includes(art.id);
                return (
                  <div key={art.id} className="h-full bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden group hover:border-slate-700 transition flex flex-col">
                    {/* Image */}
                    <div className="w-full shrink-0 relative overflow-hidden bg-slate-950" style={{ aspectRatio: '4 / 5' }}>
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
                        aria-label={isSaved ? `Unsave ${art.title}` : `Save ${art.title}`}
                      >
                        <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-black' : ''}`} />
                      </button>
                    </div>
                    {/* Info */}
                    <div className="p-4 flex flex-1 flex-col gap-3">
                      <div className="flex items-center justify-between h-6">
                        <div className="flex items-center gap-2 min-w-0">
                          <img src={art.creatorAvatar} alt={art.creatorName} className="w-6 h-6 rounded-full object-cover shrink-0" referrerPolicy="no-referrer" />
                          <span className="text-xs font-bold text-white truncate">{art.creatorName}</span>
                        </div>
                        <span className="text-[10px] text-slate-500 font-mono shrink-0 ml-3">{art.createdAt}</span>
                      </div>
                      <h3 className="text-sm font-bold text-white leading-tight line-clamp-1 h-5">{art.title}</h3>
                      <div className="flex items-center gap-4 text-xs text-slate-400 h-5">
                        <button
                          onClick={() => toggleLike(art.id)}
                          className={`flex items-center gap-1 transition ${isLiked ? 'text-red-400' : 'hover:text-white'}`}
                          aria-label={isLiked ? `Unlike ${art.title}` : `Like ${art.title}`}
                        >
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
                      <div className="flex flex-wrap gap-1 overflow-hidden mt-auto" style={{ minHeight: 22, maxHeight: 45 }}>
                        {art.tags.map(tag => (
                          <span key={tag} className="text-[9px] font-mono text-[#00e59b] bg-emerald-950/40 px-1.5 py-0.5 rounded border border-[#00e59b]/20">{tag}</span>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {totalPages > 1 && (
              <nav className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-slate-800 pt-6" aria-label="Discovery pagination">
                <p className="text-xs font-mono text-slate-500">
                  Page <span className="text-slate-200 font-bold">{currentPage}</span> of {totalPages}
                </p>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handlePageChange(currentPage - 1)}
                    disabled={currentPage === 1}
                    className="h-9 w-9 rounded-lg border border-slate-800 bg-slate-900 text-slate-300 flex items-center justify-center transition hover:bg-slate-800 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed"
                    aria-label="Previous discovery page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <div className="flex items-center gap-1">
                    {pageNumbers.map((page, index) => (
                      page === 'gap' ? (
                        <span key={`gap-${index}`} className="w-7 text-center text-xs text-slate-600">...</span>
                      ) : (
                        <button
                          key={page}
                          onClick={() => handlePageChange(page)}
                          className={`h-9 min-w-9 rounded-lg px-3 text-xs font-bold font-mono transition ${
                            currentPage === page
                              ? 'bg-[#05cc47] text-black'
                              : 'border border-slate-800 bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-white'
                          }`}
                          aria-current={currentPage === page ? 'page' : undefined}
                        >
                          {page}
                        </button>
                      )
                    ))}
                  </div>

                  <button
                    onClick={() => handlePageChange(currentPage + 1)}
                    disabled={currentPage === totalPages}
                    className="h-9 w-9 rounded-lg border border-slate-800 bg-slate-900 text-slate-300 flex items-center justify-center transition hover:bg-slate-800 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed"
                    aria-label="Next discovery page"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </nav>
            )}
          </>
        )}
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-900 py-8 px-4 text-center text-xs text-slate-500">
        <p>© 2026 galx.ai - Discovery</p>
        <div className="flex justify-center gap-4 mt-2">
          <Link href="/" className="hover:text-[#00e59b] transition">Home</Link>
          <Link href="/discovery" className="hover:text-[#00e59b] transition">Discover</Link>
          <Link href="/onboarding" className="hover:text-[#00e59b] transition">Get Started</Link>
        </div>
      </footer>
    </div>
  );
}
