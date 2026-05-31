import React, { useState } from 'react';
import { 
  Heart, 
  MessageCircle, 
  Layers, 
  Search, 
  Award, 
  Clock, 
  ArrowRight, 
  Check, 
  HelpCircle, 
  Sparkles, 
  Plus, 
  Compass, 
  Users, 
  Flame, 
  Filter, 
  TrendingUp,
  ExternalLink,
  Code
} from 'lucide-react';
import { SubscriptionTier } from '../../types';

interface LandingPageProps {
  onStartOnboarding: (selectedTier: SubscriptionTier) => void;
  onQuickAccess: () => void;
  currentCredits: number;
  currentTier: string;
}

interface FeatureArtwork {
  id: string;
  creatorName: string;
  creatorAvatar: string;
  creatorTier: string;
  imageUrl: string;
  prompt: string;
  likesCount: number;
  hasLiked: boolean;
  commentsCount: number;
  tags: string[];
  styleCategory: 'all' | 'cyberpunk' | 'clay' | 'watercolor' | 'anime' | 'fantasy';
  createdAt: string;
}

export const LandingPage: React.FC<LandingPageProps> = ({ 
  onStartOnboarding, 
  onQuickAccess,
  currentCredits,
  currentTier
}) => {
  // Mock style category states
  const [selectedStyle, setSelectedStyle] = useState<'all' | 'cyberpunk' | 'clay' | 'watercolor' | 'anime' | 'fantasy'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [customPrompt, setCustomPrompt] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Community-sourced DeviantArt featured grid array
  const [featuredArtworks, setFeaturedArtworks] = useState<FeatureArtwork[]>([
    {
      id: 'art-cyber-1',
      creatorName: '@neon_dreamer',
      creatorAvatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=150&h=150&fit=crop',
      creatorTier: 'PRO ARTIST',
      imageUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=400&h=400&fit=crop',
      prompt: 'Vivid portrait of a cyberpunk female pilot, neon pink hair, mechanical traits, holographic projections, anime cell-shaded overlay',
      likesCount: 245,
      hasLiked: false,
      commentsCount: 28,
      tags: ['#cyberpunk', '#plasma', '#neon', '#scifi'],
      styleCategory: 'cyberpunk',
      createdAt: '2 hours ago'
    },
    {
      id: 'art-clay-1',
      creatorName: '@clay_sculptor',
      creatorAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?q=80&w=150&h=150&fit=crop',
      creatorTier: 'CREATIVE GURU',
      imageUrl: 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?q=80&w=400&h=400&fit=crop',
      prompt: 'Bubbly 3D vinyl toy character, cute stylized mechanic boy with circular goggles and leather details, soft pastel studio lighting',
      likesCount: 189,
      hasLiked: false,
      commentsCount: 14,
      tags: ['#clay', '#3dtoy', '#cute', '#vinyl'],
      styleCategory: 'clay',
      createdAt: '5 hours ago'
    },
    {
      id: 'art-anime-1',
      creatorName: '@retro_shutter',
      creatorAvatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?q=80&w=150&h=150&fit=crop',
      creatorTier: 'GUILD LEADER',
      imageUrl: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?q=80&w=400&h=400&fit=crop',
      prompt: 'A classic 1980s retro anime manga print illustration, stylish cyberpunk ranger wearing huge glowing visor, high contrast dithered pixel shading',
      likesCount: 312,
      hasLiked: false,
      commentsCount: 42,
      tags: ['#vintageanime', '#manga', '#1980s', '#visor'],
      styleCategory: 'anime',
      createdAt: '1 day ago'
    },
    {
      id: 'art-watercolor-1',
      creatorName: '@watercolor_mystic',
      creatorAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?q=80&w=150&h=150&fit=crop',
      creatorTier: 'MASTER COLORIST',
      imageUrl: 'https://images.unsplash.com/photo-1518020382113-a7e8fc38eac9?q=80&w=400&h=400&fit=crop',
      prompt: 'Whimsical watercolor illustration, forest elf princess sitting on a magic crystal, soft atmospheric bloom, highly detailed paper texture',
      likesCount: 156,
      hasLiked: false,
      commentsCount: 9,
      tags: ['#watercolor', '#elf', '#fantasy', '#fairytale'],
      styleCategory: 'watercolor',
      createdAt: '12 hours ago'
    },
    {
      id: 'art-fantasy-1',
      creatorName: '@paladipixel',
      creatorAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?q=80&w=150&h=150&fit=crop',
      creatorTier: 'STYLIST PRO',
      imageUrl: 'https://images.unsplash.com/photo-1552053831-71594a27632d?q=80&w=400&h=400&fit=crop',
      prompt: 'Heroic golden paladin clad in glowing white armor, intricate Norse rune engravings, epic cinematic mood, volumetric smoke highlights',
      likesCount: 221,
      hasLiked: false,
      commentsCount: 23,
      tags: ['#fantasy', '#armor', '#paladin', '#cinematic'],
      styleCategory: 'fantasy',
      createdAt: '2 days ago'
    },
    {
      id: 'art-cyber-2',
      creatorName: '@gravity_hacker',
      creatorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150&h=150&fit=crop',
      creatorTier: 'AVANT_GARDE',
      imageUrl: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?q=80&w=400&h=400&fit=crop',
      prompt: 'Glitch-art vaporwave singer portrait with purple chrome sunglasses, holographic projections, glowing scanline overlay, cyber-grid room',
      likesCount: 298,
      hasLiked: false,
      commentsCount: 31,
      tags: ['#vaporwave', '#sunglasses', '#glitchy', '#neonpurple'],
      styleCategory: 'cyberpunk',
      createdAt: '3 days ago'
    }
  ]);

  // Handle on-screen likes
  const handleLikeClick = (id: string) => {
    setFeaturedArtworks(prev => prev.map(art => {
      if (art.id === id) {
        const toggle = !art.hasLiked;
        return {
          ...art,
          hasLiked: toggle,
          likesCount: toggle ? art.likesCount + 1 : art.likesCount - 1
        };
      }
      return art;
    }));
  };

  // Trigger instant remix blueprint logic
  const handleRemixClick = (prompt: string) => {
    localStorage.setItem('galx_remix_seed_prompt', prompt);
    showToast("✨ Action Locked! Style seed cloned to your canvas. Launching setup wizard...");
    setTimeout(() => {
      onStartOnboarding('free');
    }, 1500);
  };

  // Submit mock text prompt box
  const handleCustomPromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customPrompt.trim()) return;
    localStorage.setItem('galx_remix_seed_prompt', customPrompt);
    showToast("🚀 Synthesis Seed loaded successfully into local workspace ledger! Initiating onboarding...");
    setTimeout(() => {
      onStartOnboarding('creator');
    }, 1800);
  };

  const showToast = (message: string) => {
    setToastMessage(message);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Filtering Logic
  const filteredArt = featuredArtworks.filter(art => {
    const matchesStyle = selectedStyle === 'all' || art.styleCategory === selectedStyle;
    const matchesSearch = searchQuery === '' || 
      art.prompt.toLowerCase().includes(searchQuery.toLowerCase()) || 
      art.creatorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      art.tags.some(t => t.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesStyle && matchesSearch;
  });

  return (
    <div className="w-full bg-slate-950 text-slate-100 min-h-screen flex flex-col font-sans selection:bg-indigo-500/30 overflow-x-hidden relative text-left">
      
      {/* Background radial atmosphere */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-950/20 via-slate-950 to-slate-950 pointer-events-none -z-10" />
      <div className="absolute top-0 left-0 right-0 h-[600px] bg-[linear-gradient(to_right,#090d1f_1px,transparent_1px),linear-gradient(to_bottom,#090d1f_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] pointer-events-none -z-10 opacity-40" />

      {/* Floating Status Notification Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 animate-slide-up bg-slate-900 border-2 border-indigo-500/40 p-4 rounded-2xl shadow-2xl text-xs font-mono font-bold max-w-sm flex items-center gap-3 text-indigo-300">
          <Sparkles className="w-5 h-5 shrink-0 text-amber-400 animate-spin" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Floating Global News Alert */}
      <div className="bg-indigo-950/40 border-b border-indigo-900/55 py-2 px-4 text-center text-xs text-indigo-300 font-mono flex items-center justify-center gap-2">
        <span className="flex h-2 w-2 relative">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500"></span>
        </span>
        <strong>NEW:</strong> Immersive Social Guild Timeline is Live • Claim your handles and show off style blueprints.
      </div>

      {/* Header */}
      <header className="border-b border-slate-900 bg-slate-950/80 backdrop-blur-md sticky top-0 z-50 transition-all">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-550 to-purple-650 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Sparkles className="w-5 h-5 text-white animate-pulse" />
            </div>
            <span className="font-display font-bold text-2xl tracking-tight text-white flex items-center gap-0.5">
              galx<span className="text-indigo-400">.ai</span>
              <span className="text-[10px] font-mono leading-none bg-slate-900 border border-slate-800 text-indigo-300 px-2 py-0.5 rounded ml-1.5 uppercase font-extrabold tracking-widest">SHOWROOM</span>
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-xs font-bold tracking-widest uppercase text-slate-400">
            <a href="#showroom-grid" className="hover:text-white transition-colors flex items-center gap-1.5"><Compass className="w-3.5 h-3.5" /> Explore Showcase</a>
            <a href="#guilds-leaderboard" className="hover:text-white transition-colors flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> Creators Guild</a>
            <a href="#help-faq" className="hover:text-white transition-colors flex items-center gap-1.5"><HelpCircle className="w-3.5 h-3.5" /> Support</a>
          </nav>

          <div className="flex items-center gap-4">
            <button 
              onClick={onQuickAccess}
              className="text-xs font-extrabold font-mono text-slate-300 hover:text-indigo-300 tracking-wider uppercase transition-colors px-3 py-2"
            >
              Quick Guest Sandbox
            </button>
            <button 
              onClick={() => onStartOnboarding('free')}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs uppercase tracking-wider px-5 py-3 rounded-xl shadow-lg shadow-indigo-950 transition-all hover:-translate-y-0.5 flex items-center gap-2 cursor-pointer"
            >
              Sign In / Establish Handle <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Immersive Social Hero Segment */}
      <section className="relative pt-16 pb-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          
          {/* Hero Left: Text copy & quick prompt box */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 bg-indigo-500/10 border border-indigo-500/25 px-3 py-1.5 rounded-full text-xs font-semibold font-mono text-indigo-300">
              <Flame className="w-4 h-4 text-amber-500 animate-pulse" /> DEVIANTART-STYLE GENERATIVE ART CO-OP
            </div>
            
            <h1 className="text-4xl sm:text-6xl font-extrabold text-white tracking-tight leading-none">
              Where Generative <br/>
              <span className="bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 via-purple-400 to-indigo-300">
                Avatar Persona Artists
              </span> <br />
              Forge Together.
            </h1>

            <p className="text-sm sm:text-base text-slate-400 leading-relaxed max-w-xl">
              Welcome to the social frontier of visual identities. Browse stunning AI avatars generated via Cloudflare Workers AI visual engine, rate community drops, instantly remix exact prompt presets, and secure your design spot as a verified creator.
            </p>

            {/* Quick Prompt Playground input box */}
            <form onSubmit={handleCustomPromptSubmit} className="bg-slate-900 border border-slate-800 p-2 rounded-2xl max-w-lg shadow-xl shadow-slate-950/80">
              <div className="flex flex-col sm:flex-row gap-2">
                <input 
                  type="text" 
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="Paste your style prompt (e.g. A retro cartoon cat wizard)..."
                  className="bg-slate-950 border border-transparent focus:border-indigo-500/30 text-xs text-slate-200 placeholder-slate-600 rounded-xl px-4 py-3 flex-1 outline-none transition"
                  required
                />
                <button 
                  type="submit"
                  className="bg-indigo-600 hover:bg-indigo-500 text-white font-mono text-xs font-bold uppercase tracking-wide px-5 py-3 rounded-xl flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>Synthesize Instantly</span>
                </button>
              </div>
            </form>

            <div className="flex items-center gap-6 text-xs text-slate-450 font-mono text-slate-550 pt-2">
              <span className="flex items-center gap-1.5">🟢 142 Active Renderers</span>
              <span>•</span>
              <span>⚡ 2.4s Average Generation SLA</span>
              <span>•</span>
              <span>🌌 Persistent Local Ledger Safe</span>
            </div>
          </div>

          {/* Hero Right: Featured Community Masterpiece Display Card */}
          <div className="lg:col-span-5">
            <div className="relative group max-w-sm mx-auto">
              <div className="absolute inset-x-0 -bottom-6 h-[80%] bg-gradient-to-t from-indigo-600/10 via-purple-600/5 to-transparent blur-3xl pointer-events-none" />
              
              <div className="bg-slate-900/90 border border-slate-800/80 p-3 rounded-3xl shadow-2xl relative overflow-hidden transform hover:scale-[1.01] transition-all">
                {/* Visual Image */}
                <div className="aspect-square w-full rounded-2xl overflow-hidden bg-slate-950 relative group/img">
                  <img 
                    src="https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?q=80&w=400&h=400&fit=crop" 
                    alt="Hero artwork"
                    className="w-full h-full object-cover select-none"
                    referrerPolicy="no-referrer"
                  />
                  
                  {/* Category Pin */}
                  <span className="absolute top-3 left-3 bg-indigo-600/90 border border-indigo-400/30 text-white font-mono text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-md tracking-widest shadow">
                    TRENDING DROP #1
                  </span>
                </div>

                {/* Info panel */}
                <div className="p-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 p-0.5">
                        <img 
                          src="https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=150&h=150&fit=crop" 
                          alt="Artist avatar"
                          className="w-full h-full object-cover rounded-full bg-slate-950" 
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-white block">@neon_dreamer</span>
                        <span className="text-[9px] text-slate-500 uppercase font-mono tracking-wider">CREATOR GUILD LEADER</span>
                      </div>
                    </div>

                    <button 
                      onClick={() => handleLikeClick('art-cyber-1')}
                      className="flex items-center gap-1 text-[11px] font-mono font-bold text-red-400 bg-red-950/20 px-2 py-1 rounded-lg border border-red-900/30 hover:bg-slate-950 transition"
                    >
                      <Heart className="w-3.5 h-3.5 fill-red-400" />
                      <span>245</span>
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-350 italic font-semibold leading-normal font-sans line-clamp-2">
                    "A classic 1980s retro anime manga print illustration, stylish cyberpunk ranger wearing huge glowing visor, high contrast dithered pixel shading"
                  </p>

                  <div className="flex gap-2 pt-1">
                    <button 
                      onClick={() => handleRemixClick('Vivid portrait of a cyberpunk female pilot, neon pink hair, mechanical traits, holographic projections, anime cell-shaded overlay')}
                      className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-mono text-[10px] font-bold uppercase tracking-wider py-2 rounded-xl flex items-center justify-center gap-1 shadow-md shadow-indigo-950 transition"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Remix Prompt Blueprint
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* Community Gallery Showroom section (DeviantArt style) */}
      <section id="showroom-grid" className="py-20 border-t border-slate-900 bg-[linear-gradient(to_bottom,#080b18_0%,#020617_100%)] relative">
        <div className="absolute inset-0 bg-radial-[ellipse_60%_50%_at_50%_100%] from-indigo-950/5 to-transparent pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 relative z-10">
          
          {/* Category Section Header */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-1 text-left">
              <span className="text-xs font-bold text-indigo-400 font-mono uppercase tracking-widest flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-indigo-400 animate-spin-slow" /> STYLES EXPLORE STREAM
              </span>
              <h2 className="text-2xl sm:text-3.5xl font-extrabold text-white tracking-tight">
                Live Community Showroom
              </h2>
              <p className="text-xs text-slate-400 max-w-xl">
                Browse, index, and instantly clone visual styles of exquisite community personas. Customize any output within your personal creator forge.
              </p>
            </div>

            {/* In-shelf Search Query Field */}
            <div className="relative w-full sm:w-72">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none">
                <Search className="w-4 h-4" />
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search prompt, artist or tag..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2 pl-10 pr-4 text-xs font-semibold text-slate-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition"
              />
            </div>
          </div>

          {/* Social Filter Buttons bar (DeviantArt Category style) */}
          <div className="flex flex-wrap items-center gap-2 p-1 bg-slate-950 border border-slate-900 rounded-2xl w-fit">
            {([
              { id: 'all', label: 'All Showcases 🌌', icon: Compass },
              { id: 'cyberpunk', label: 'Cyberpunk & Visors 🌆', icon: Flame },
              { id: 'clay', label: '3D Clay Vinyls 🧸', icon: Sparkles },
              { id: 'watercolor', label: 'Watercolor Dream 🎨', icon: Award },
              { id: 'anime', label: 'Vintage Anime 📺', icon: Clock },
              { id: 'fantasy', label: 'Epic Fantasy ⚔️', icon: TrendingUp }
            ] as const).map(tab => {
              return (
                <button
                  key={tab.id}
                  onClick={() => setSelectedStyle(tab.id)}
                  className={`text-[11px] font-extrabold font-mono uppercase px-4 py-2.5 rounded-xl transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer
                    ${selectedStyle === tab.id 
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-950' 
                      : 'text-slate-400 hover:text-white hover:bg-slate-900'}`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Visual Grid list layout */}
          {filteredArt.length === 0 ? (
            <div className="py-24 text-center rounded-3xl bg-slate-900 border border-slate-850 space-y-4 max-w-sm mx-auto">
              <div className="text-4xl text-slate-500">🌌</div>
              <div className="space-y-1.5">
                <h3 className="text-xs font-extrabold text-white uppercase tracking-widest">No Drops Found</h3>
                <p className="text-xs text-slate-400 max-w-xs mx-auto leading-normal">
                  Try typing basic styles like "vaporwave" or search by artist name inside the directory filtering box!
                </p>
              </div>
              <button 
                onClick={() => { setSelectedStyle('all'); setSearchQuery(''); }}
                className="text-xs bg-slate-950 text-indigo-300 font-mono font-bold py-2 px-4 rounded-xl border border-slate-800 transition"
              >
                Reset Exploration Hub
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredArt.map(art => (
                <div 
                  key={art.id}
                  className="bg-slate-900 border border-slate-850 rounded-2xl flex flex-col justify-between overflow-hidden shadow-lg transition-all hover:scale-[1.01] hover:border-slate-800"
                >
                  
                  {/* Creator Header */}
                  <div className="p-3 bg-slate-900/60 border-b border-slate-850/80 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-650 p-0.5">
                        <img 
                          src={art.creatorAvatar} 
                          alt={art.creatorName}
                          className="w-[28px] h-[28px] object-cover rounded-full bg-slate-950" 
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-white leading-tight">{art.creatorName}</h4>
                        <span className="text-[9px] text-slate-500 uppercase font-mono tracking-wider font-extrabold leading-none block">
                          {art.creatorTier}
                        </span>
                      </div>
                    </div>

                    <span className="text-[9px] text-slate-500 font-mono">{art.createdAt}</span>
                  </div>

                  {/* Character visual panel */}
                  <div className="aspect-square relative w-full bg-slate-950 group overflow-hidden border-b border-slate-850">
                    <img 
                      src={art.imageUrl} 
                      alt={art.prompt}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      referrerPolicy="no-referrer"
                    />

                    {/* Tags overlays */}
                    <div className="absolute top-3 right-3 flex flex-col gap-1 z-10 transition-opacity">
                      <span className="bg-slate-950/80 border border-slate-800 text-indigo-305 text-indigo-300 font-mono text-[8px] font-bold uppercase tracking-wider px-2 py-0.5 rounded">
                        #{art.styleCategory}
                      </span>
                    </div>

                    {/* Visual hover quick remix button list */}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity p-4 flex flex-col justify-end">
                      <div className="flex gap-2">
                        <button 
                          onClick={() => handleRemixClick(art.prompt)}
                          className="bg-indigo-600 hover:bg-indigo-550 text-white font-mono text-[9px] font-extrabold uppercase tracking-widest px-3 py-2 rounded-xl flex items-center gap-1.5 transition shadow"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          Remix Code
                        </button>
                        
                        <button 
                          onClick={() => {
                            showToast(`📋 Prompt blueprint successfully secured! Ready to roll!`);
                            navigator.clipboard.writeText(art.prompt);
                          }}
                          className="bg-slate-900 hover:bg-slate-805 text-slate-300 border border-slate-700/60 font-mono text-[9px] font-bold uppercase tracking-wide px-3 py-2 rounded-xl transition"
                        >
                          Copy Seed
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Caption visual fields */}
                  <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                    <p className="text-xs text-slate-300 italic font-sans font-semibold leading-normal">
                      "{art.prompt}"
                    </p>

                    <div className="flex flex-wrap gap-1 pt-1">
                      {art.tags.map((tag, i) => (
                        <span key={i} className="text-[8px] font-mono font-bold text-slate-400 bg-slate-950/50 px-1.5 py-0.5 rounded border border-slate-900">
                          {tag}
                        </span>
                      ))}
                    </div>

                    {/* Social Interaction Bar */}
                    <div className="pt-3 border-t border-slate-850 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <button 
                          onClick={() => handleLikeClick(art.id)}
                          className={`flex items-center gap-1 text-[11px] font-mono font-bold transition-all active:scale-125
                            ${art.hasLiked ? 'text-red-500' : 'text-slate-400 hover:text-slate-200'}`}
                        >
                          <Heart className={`w-4 h-4 ${art.hasLiked ? 'fill-red-500 text-red-500' : ''}`} />
                          <span>{art.likesCount}</span>
                        </button>
                        
                        <div className="flex items-center gap-1 text-[11px] font-mono text-slate-400">
                          <MessageCircle className="w-4 h-4 text-slate-550" />
                          <span>{art.commentsCount}</span>
                        </div>
                      </div>

                      <button 
                        onClick={() => handleRemixClick(art.prompt)}
                        className="text-[10px] text-indigo-400 hover:text-indigo-300 font-mono font-extrabold flex items-center gap-0.5 uppercase tracking-wide"
                      >
                        Remix Prompt <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>

                  </div>

                </div>
              ))}
            </div>
          )}

        </div>
      </section>

      {/* Creators Leaderboard section */}
      <section id="guilds-leaderboard" className="py-24 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8">
        <div className="bg-slate-900 border border-slate-850 rounded-3xl p-8 bg-[linear-gradient(to_bottom_right,rgba(10,14,28,0.4),rgba(2,6,23,0.4))] relative overflow-hidden">
          <div className="absolute top-0 right-0 w-[400px] h-[400px] bg-indigo-500/5 blur-[100px] rounded-full pointer-events-none" />
          
          <div className="flex flex-col lg:flex-row items-center gap-12 lg:justify-between">
            <div className="space-y-4 max-w-lg">
              <div className="inline-flex items-center gap-1.5 bg-indigo-500/10 border border-indigo-500/20 text-xs text-indigo-300 font-mono py-1 px-3 rounded-full">
                <Award className="w-3.5 h-3.5 text-indigo-400" /> COMMUNITY SPOTLIGHTS
              </div>
              <h2 className="text-3xl font-extrabold text-white tracking-tight">Top Creator Guilds</h2>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Connect and subscribe with verified high-performance visual designers in the galx.ai networks! Explore their premium prompt blueprints to enrich your libraries.
              </p>

              <div className="grid grid-cols-3 gap-3 pt-2 text-center">
                <div className="p-3 bg-slate-950 border border-slate-900 rounded-xl">
                  <span className="text-xl text-white font-bold block">384K+</span>
                  <span className="text-[8px] text-slate-500 font-mono uppercase tracking-widest block mt-0.5">Avatars Crafted</span>
                </div>
                <div className="p-3 bg-slate-950 border border-slate-900 rounded-xl">
                  <span className="text-xl text-indigo-400 font-bold block">12.5M</span>
                  <span className="text-[8px] text-slate-500 font-mono uppercase tracking-widest block mt-0.5">Social Likes</span>
                </div>
                <div className="p-3 bg-slate-950 border border-slate-900 rounded-xl">
                  <span className="text-xl text-amber-405 text-amber-400 font-bold block">92.4K</span>
                  <span className="text-[8px] text-slate-500 font-mono uppercase tracking-widest block mt-0.5">Prompt Remixes</span>
                </div>
              </div>
            </div>

            {/* Trending creators layout */}
            <div className="w-full lg:w-[485px] bg-slate-950 border border-slate-900 rounded-2xl p-5 space-y-4">
              <span className="text-slate-200 text-xs font-extrabold font-mono uppercase tracking-wider block border-b border-slate-900 pb-3">
                🔥 Verified Popular Stylists
              </span>

              <div className="space-y-3.5">
                {[
                  { name: '@neon_dreamer', specialty: 'Cyberpunk & Sci-Fi Visors', creations: 1420, followers: '14.2K', avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=150&h=150&fit=crop' },
                  { name: '@clay_sculptor', specialty: '3D Soft Pastel Vinyl Toys', creations: 841, followers: '9.4K', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?q=80&w=150&h=150&fit=crop' },
                  { name: '@retro_shutter', specialty: '1980s Anime Manga Dithers', creations: 2011, followers: '22.8K', avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?q=80&w=150&h=150&fit=crop' },
                  { name: '@watercolor_mystic', specialty: 'Ethereal Forest Mythicals', creations: 642, followers: '5.1K', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?q=80&w=150&h=150&fit=crop' }
                ].map((user, index) => (
                  <div key={user.name} className="flex items-center justify-between bg-slate-900/50 p-2.5 rounded-xl border border-slate-900 hover:border-slate-800 transition">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-mono font-bold text-slate-500 w-4 block">#{index + 1}</span>
                      <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-650 p-0.5">
                        <img 
                          src={user.avatar} 
                          alt={user.name}
                          className="w-full h-full object-cover rounded-full bg-slate-950" 
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <div className="text-left">
                        <strong className="text-xs font-extrabold text-white block">{user.name}</strong>
                        <span className="text-[10px] text-indigo-305 text-indigo-400 block">{user.specialty}</span>
                      </div>
                    </div>

                    <div className="text-right font-mono text-[10px] text-slate-400">
                      <span className="block font-bold mt-0.5 text-slate-100">{user.followers} refs</span>
                      <span className="block text-slate-600 text-[8px] uppercase">{user.creations} posts</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </div>
      </section>



      {/* Social Accordion Support FAQ section */}
      <section id="help-faq" className="py-24 max-w-4xl mx-auto w-full px-4 sm:px-6">
        <div className="space-y-8">
          <div className="text-center space-y-2">
            <span className="text-xs font-bold font-mono text-indigo-400 uppercase tracking-widest">CREATOR CO-OP GUIDANCE</span>
            <h2 className="text-3xl font-bold text-white">Frequently Shared Qs</h2>
            <p className="text-xs sm:text-sm text-slate-400">Everything you need to know about styling presets, credits, and community guidelines.</p>
          </div>

          <div className="space-y-4">
            
            <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 space-y-2">
              <h4 className="font-bold text-white text-sm flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-indigo-400 shrink-0" /> How do I share my generated avatars?
              </h4>
              <p className="text-xs text-slate-400 leading-normal pl-6">
                Under the <strong>Style Portfolio</strong> tab in your Private Dashboard, select any created avatar from your portfolio grid, click "Share to galx.ai Feed", and it will immediately pin itself to the community showroom explore grid for other artists to admire!
              </p>
            </div>

            <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 space-y-2">
              <h4 className="font-bold text-white text-sm flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-indigo-400 shrink-0" /> What does the prompt "Remix" feature accomplish?
              </h4>
              <p className="text-xs text-slate-400 leading-normal pl-6">
                Clicking the "Remix" button on any artwork copies its exact style configuration prompt directly onto your local synthesis machine. When you enter the editor studio, the seed is already mounted and ready to mold.
              </p>
            </div>

            <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 space-y-2">
              <h4 className="font-bold text-white text-sm flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-indigo-400 shrink-0" /> How do I obtain more creation credits?
              </h4>
              <p className="text-xs text-slate-400 leading-normal pl-6">
                This community application operates entirely as a sandbox mockup workspace. Every creator receives an initial complimentary balance inside their local memory ledger completely for free!
              </p>
            </div>

          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-950 border-t border-slate-900 py-12 text-center text-xs text-slate-600 font-mono mt-auto relative z-10">
        <p className="max-w-[420px] mx-auto text-[10px]">
          © 2026 galx.ai • Immersive Creative Networks. All aesthetic style presets cached within secure local sandbox memory ledgers.
        </p>
      </footer>

    </div>
  );
};
