/**
 * [LAYER: INFRASTRUCTURE]
 */
'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Search,
  TrendingUp,
  Clock,
  Flame,
  Compass,
  Award,
  Users,
  Sparkles,
  ArrowRight
} from 'lucide-react';

interface ExploreCreator {
  name: string;
  avatar: string;
  specialty: string;
  followers: string;
  creations: number;
  rank: number;
}

const EXPLORE_CREATORS: ExploreCreator[] = [
  { rank: 1, name: '@neon_dreamer', avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=150&h=150&fit=crop', specialty: 'Cyberpunk & Sci-Fi', followers: '14.2K', creations: 1420 },
  { rank: 2, name: '@retro_shutter', avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?q=80&w=150&h=150&fit=crop', specialty: 'Anime & Manga', followers: '22.8K', creations: 2011 },
  { rank: 3, name: '@clay_sculptor', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?q=80&w=150&h=150&fit=crop', specialty: '3D Vinyl Toys', followers: '9.4K', creations: 841 },
  { rank: 4, name: '@watercolor_mystic', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?q=80&w=150&h=150&fit=crop', specialty: 'Watercolor Fantasy', followers: '5.1K', creations: 642 },
  { rank: 5, name: '@paladipixel', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?q=80&w=150&h=150&fit=crop', specialty: 'Epic Fantasy Armor', followers: '12.3K', creations: 1104 },
];

const TRENDING_TAGS = ['#cyberpunk', '#anime', '#fantasy', '#watercolor', '#3dtoy', '#neon', '#vaporwave', '#scifi', '#clay', '#manga', '#retro', '#glitch'];

export default function ExplorePage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTag, setActiveTag] = useState('');

  const filteredCreators = EXPLORE_CREATORS.filter(c =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.specialty.toLowerCase().includes(searchQuery.toLowerCase())
  );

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
            <Link href="/gallery" className="text-sm font-medium text-slate-300 hover:text-white transition-colors">Gallery</Link>
            <Link href="/explore" className="text-sm font-medium text-white">Discover</Link>
            <Link href="/onboarding" className="text-sm font-medium text-slate-300 hover:text-white transition-colors">Create</Link>
          </nav>
        </div>
      </header>

      <section className="py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        {/* Hero */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6 mb-10">
          <div>
            <span className="text-xs font-bold font-mono text-[#00e59b] uppercase tracking-widest flex items-center gap-1.5 mb-2">
              <Compass className="w-4 h-4" /> DISCOVER CREATORS
            </span>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">Explore</h1>
            <p className="text-sm text-slate-400 mt-2">Find top creators and trending styles in the community</p>
          </div>
          <div className="relative w-full md:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search creators..."
              className="w-full bg-slate-900 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-sm text-slate-200 focus:border-[#00e59b] outline-none transition"
            />
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4 mb-12 max-w-lg">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-center">
            <span className="text-2xl font-bold text-white block">384K+</span>
            <span className="text-[9px] text-slate-500 font-mono uppercase tracking-widest">Avatars</span>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-center">
            <span className="text-2xl font-bold text-[#00e59b] block">12.5M</span>
            <span className="text-[9px] text-slate-500 font-mono uppercase tracking-widest">Likes</span>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-center">
            <span className="text-2xl font-bold text-amber-400 block">92.4K</span>
            <span className="text-[9px] text-slate-500 font-mono uppercase tracking-widest">Remixes</span>
          </div>
        </div>

        {/* Trending Tags */}
        <div className="mb-12">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2 mb-4">
            <Flame className="w-4 h-4 text-amber-400" /> Trending Tags
          </h2>
          <div className="flex flex-wrap gap-2">
            {TRENDING_TAGS.map(tag => (
              <button
                key={tag}
                onClick={() => setActiveTag(activeTag === tag ? '' : tag)}
                className={`text-xs font-mono font-bold px-3 py-1.5 rounded-lg border transition cursor-pointer ${
                  activeTag === tag
                    ? 'bg-[#00e59b]/20 border-[#00e59b]/40 text-[#00e59b]'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        {/* Creator Leaderboard */}
        <div className="mb-12">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2 mb-4">
            <Award className="w-4 h-4 text-[#00e59b]" /> Top Creators
          </h2>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
            {filteredCreators.map(creator => (
              <div
                key={creator.name}
                className="flex items-center justify-between px-5 py-4 border-b border-slate-800 last:border-b-0 hover:bg-slate-850/50 transition"
              >
                <div className="flex items-center gap-4">
                  <span className="text-sm font-mono font-bold text-slate-500 w-6">#{creator.rank}</span>
                  <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-[#00e59b] to-[#05cc47] p-0.5">
                    <img src={creator.avatar} alt={creator.name} className="w-full h-full object-cover rounded-full bg-slate-950" referrerPolicy="no-referrer" />
                  </div>
                  <div>
                    <span className="text-sm font-bold text-white block">{creator.name}</span>
                    <span className="text-[10px] text-[#00e59b] font-mono">{creator.specialty}</span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-sm font-bold text-white block">{creator.followers}</span>
                  <span className="text-[10px] text-slate-500 font-mono">{creator.creations} creations</span>
                </div>
              </div>
            ))}
            {filteredCreators.length === 0 && (
              <div className="p-8 text-center text-sm text-slate-400">No creators found matching your search.</div>
            )}
          </div>
        </div>

        {/* Call to action */}
        <div className="relative rounded-2xl overflow-hidden bg-gradient-to-r from-emerald-950/40 via-slate-900 to-emerald-950/40 border border-[#00e59b]/20 p-8 text-center">
          <h2 className="text-xl font-extrabold text-white">Join the Community</h2>
          <p className="text-xs text-slate-400 mt-2 max-w-md mx-auto">Create your own avatars and share them with the world</p>
          <Link
            href="/onboarding"
            className="inline-flex items-center gap-2 mt-4 da-btn-green text-xs font-bold uppercase px-6 py-3 rounded-xl transition"
          >
            <Sparkles className="w-4 h-4" /> Get Started <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-900 py-8 px-4 text-center text-xs text-slate-500">
        <p>© 2026 galx.ai — Explore Creators</p>
        <div className="flex justify-center gap-4 mt-2">
          <Link href="/" className="hover:text-[#00e59b] transition">Home</Link>
          <Link href="/gallery" className="hover:text-[#00e59b] transition">Gallery</Link>
          <Link href="/onboarding" className="hover:text-[#00e59b] transition">Get Started</Link>
        </div>
      </footer>
    </div>
  );
}