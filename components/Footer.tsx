/**
 * [LAYER: INFRASTRUCTURE]
 */
import React, { useState } from 'react';
import Link from 'next/link';
import { 
  Sparkles, 
  Send, 
  Check, 
  Globe, 
  Activity, 
  Layers, 
  BookOpen, 
  Terminal, 
  ArrowRight,
  Zap,
  ShieldCheck
} from 'lucide-react';
import { SubscriptionTier } from '../types';

interface FooterProps {
  variant?: 'public' | 'dashboard';
  onStartOnboarding?: (selectedTier: SubscriptionTier, targetTab?: 'overview' | 'forge') => void;
  onQuickAccess?: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  variant = 'public',
  onStartOnboarding,
  onQuickAccess
}) => {
  const [email, setEmail] = useState('');
  const [subscribeStatus, setSubscribeStatus] = useState<'idle' | 'loading' | 'success'>('idle');
  const [language, setLanguage] = useState('en');

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || subscribeStatus === 'success') return;
    setSubscribeStatus('loading');
    setTimeout(() => {
      setSubscribeStatus('success');
      setEmail('');
    }, 1200);
  };

  // Compact layout for the Dashboard view
  if (variant === 'dashboard') {
    return (
      <footer className="border-t border-slate-900 bg-slate-950 py-5 px-6 font-mono text-[10px] text-slate-500 relative z-10 shrink-0">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 flex-wrap">
            <span className="flex items-center gap-1.5 text-emerald-400 bg-emerald-950/20 px-2 py-0.5 rounded border border-emerald-900/30">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
              </span>
              ACTIVE CREATOR NODE
            </span>
            <span>•</span>
            <span>Ledger: <strong className="text-slate-400">IndexedDB Secure Ledger</strong></span>
            <span>•</span>
            <span>SLA: <strong className="text-slate-400">2.4s Render</strong></span>
          </div>

          <div className="flex items-center gap-6">
            <Link href="/" className="hover:text-[#00e59b] transition-colors">Public Hub</Link>
            <Link href="/discovery" className="hover:text-[#00e59b] transition-colors">Showroom</Link>
            <span>© 2026 galx.ai • Sandbox Workspace</span>
          </div>
        </div>
      </footer>
    );
  }

  // Full, rich footer for landing page and discovery page
  return (
    <footer className="bg-slate-950 border-t border-slate-900 pt-16 pb-8 relative z-10 font-sans overflow-hidden">
      {/* Background visual elements */}
      <div className="absolute -bottom-24 left-1/3 w-[600px] h-[300px] bg-emerald-950/5 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-slate-800 to-transparent" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12 relative">
        
        {/* Row 1: Ready to Make Avatar / Action Banner */}
        {onStartOnboarding && (
          <div className="relative group rounded-3xl border border-slate-900 bg-slate-900/20 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 backdrop-blur-sm overflow-hidden hover:border-slate-850 transition duration-300">
            <div className="absolute top-0 right-0 w-[300px] h-full bg-gradient-to-l from-[#00e59b]/5 to-transparent blur-xl pointer-events-none" />
            <div className="space-y-2 max-w-xl text-left">
              <span className="inline-flex items-center gap-1 bg-[#00e59b]/10 border border-[#00e59b]/20 px-2.5 py-0.5 rounded-full text-[9px] font-mono font-bold tracking-wider text-[#00e59b] uppercase">
                <Sparkles className="w-3 h-3" /> Unconstrained Imagination
              </span>
              <h3 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                Ready to forge your visual identity?
              </h3>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Describe your fantasy avatar, select from hundreds of bespoke traits, adjust lighting, and generate high-fidelity personas in seconds.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 self-start lg:self-auto">
              {onQuickAccess && (
                <button
                  onClick={onQuickAccess}
                  className="text-xs font-bold text-slate-300 hover:text-white bg-slate-950 hover:bg-slate-900 border border-slate-800 px-5 py-3 rounded-xl transition duration-200 active:scale-98 text-center"
                >
                  Launch Instant Demo
                </button>
              )}
              <button
                onClick={() => onStartOnboarding('free', 'forge')}
                className="da-btn-green text-xs font-bold text-black px-6 py-3 rounded-xl transition duration-200 active:scale-98 flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-950/20"
              >
                Start Creating Free <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Row 2: Grid of Links, Brand and Newsletter */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-12 text-left">
          
          {/* Brand Info (3 Cols) */}
          <div className="lg:col-span-3 space-y-4">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-slate-900 border border-[#00e59b]/35 flex items-center justify-center">
                <svg viewBox="0 0 24 24" className="w-[18px] h-[18px] fill-[#00e59b]">
                  <path d="M19.3 2.5h-5.2l-.4.4-2.8 5.3H7.3v3.6h5.8l-5.3 10v1.7h5.2l.4-.4 2.8-5.3h3.6v-3.6h-5.8l5.3-10V2.5z"/>
                </svg>
              </div>
              <span className="font-bold text-lg tracking-tight text-white">
                galx<span className="text-[#00e59b]">/</span>art
              </span>
            </Link>
            <p className="text-xs text-slate-450 text-slate-400 leading-relaxed max-w-sm">
              The creative frontier for AI-powered avatars and digital characters. Securely forge, customize, and trade design presets with a vibrant community.
            </p>
            {/* Social Icons */}
            <div className="flex items-center gap-3 pt-2">
              <a 
                href="https://github.com" 
                target="_blank" 
                rel="noreferrer" 
                aria-label="GitHub Repository"
                className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-white hover:border-slate-700 transition"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
                  <path d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.17 6.839 9.49.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.464-1.11-1.464-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.577.688.479C19.138 20.167 22 16.418 22 12c0-5.523-4.477-10-10-10z" />
                </svg>
              </a>
              <a 
                href="https://twitter.com" 
                target="_blank" 
                rel="noreferrer" 
                aria-label="Twitter Feed"
                className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-[#00e59b] hover:border-slate-700 transition"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </a>
              <a 
                href="https://discord.com" 
                target="_blank" 
                rel="noreferrer" 
                aria-label="Discord Server"
                className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-[#00e59b] hover:border-slate-700 transition"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
                  <path d="M20.317 4.37a19.791 19.791 0 00-4.885-1.515.074.074 0 00-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 00-5.487 0 12.64 12.64 0 00-.617-1.25.077.077 0 00-.079-.037A19.736 19.736 0 003.677 4.37a.07.07 0 00-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 00.031.057 19.9 19.9 0 005.993 3.03.078.078 0 00.084-.028 14.09 14.09 0 001.226-1.994.076.076 0 00-.041-.106 13.107 13.107 0 01-1.873-.894.077.077 0 01-.008-.128c.126-.093.252-.19.372-.287a.075.075 0 01.077-.011c3.92 1.793 8.18 1.793 12.061 0a.073.073 0 01.078.009c.12.099.246.195.373.289a.077.077 0 01-.006.127 12.299 12.299 0 01-1.873.894.077.077 0 00-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 00.084.028 19.839 19.839 0 006.002-3.03.077.077 0 00.032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 00-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.156-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.156 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.156-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.156 2.418z" />
                </svg>
              </a>
              <a 
                href="https://youtube.com" 
                target="_blank" 
                rel="noreferrer" 
                aria-label="YouTube Channel"
                className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-red-400 hover:border-slate-700 transition"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
                  <path d="M23.498 6.163a3.003 3.003 0 00-2.11-2.11C19.518 3.5 12 3.5 12 3.5s-7.518 0-9.388.553a3.003 3.003 0 00-2.11 2.11C0 8.033 0 12 0 12s0 3.967.502 5.837a3.003 3.003 0 002.11 2.11c1.87.553 9.388.553 9.388.553s7.518 0 9.388-.553a3.002 3.002 0 002.11-2.11C24 15.967 24 12 24 12s0-3.967-.502-5.837zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                </svg>
              </a>
            </div>
          </div>

          {/* Links Columns (6 Cols total, 3 x 2 cols) */}
          <div className="lg:col-span-6 grid grid-cols-2 sm:grid-cols-3 gap-6">
            {/* Col 1 */}
            <div className="space-y-3.5">
              <h4 className="text-[11px] font-extrabold uppercase tracking-widest text-slate-500 font-mono">Create & Tools</h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <Link href="/onboarding" className="text-slate-350 text-slate-300 hover:text-[#00e59b] transition block">
                    Avatar Forge
                    <span className="text-[9px] text-slate-500 font-mono block">Prompt descriptor studio</span>
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard/sequencer" className="text-slate-350 text-slate-300 hover:text-[#00e59b] transition block">
                    Trait Sequencer
                    <span className="text-[9px] text-slate-500 font-mono block">Custom filters & assets</span>
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard/library" className="text-slate-350 text-slate-300 hover:text-[#00e59b] transition block">
                    Asset Library
                    <span className="text-[9px] text-slate-500 font-mono block">Local ledger safe</span>
                  </Link>
                </li>
              </ul>
            </div>

            {/* Col 2 */}
            <div className="space-y-3.5">
              <h4 className="text-[11px] font-extrabold uppercase tracking-widest text-slate-500 font-mono">Community</h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <Link href="/discovery" className="text-slate-350 text-slate-300 hover:text-[#00e59b] transition block">
                    Showroom Gallery
                    <span className="text-[9px] text-slate-500 font-mono block">Discover creators</span>
                  </Link>
                </li>
                <li>
                  <Link href="/discovery?sort=daily" className="text-slate-350 text-slate-300 hover:text-[#00e59b] transition block">
                    Daily Deviations
                    <span className="text-[9px] text-slate-500 font-mono block">Curated design drops</span>
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard/billing" className="text-slate-350 text-slate-300 hover:text-[#00e59b] transition block">
                    Subscription Plans
                    <span className="text-[9px] text-slate-500 font-mono block">Tiers & credit limits</span>
                  </Link>
                </li>
              </ul>
            </div>

            {/* Col 3 */}
            <div className="col-span-2 sm:col-span-1 space-y-3.5">
              <h4 className="text-[11px] font-extrabold uppercase tracking-widest text-slate-500 font-mono">Platform Status</h4>
              <ul className="space-y-2 text-xs">
                <li className="flex items-center gap-2">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  <span className="text-slate-300">AI Nodes Operational</span>
                </li>
                <li className="flex items-center gap-1.5 text-slate-400">
                  <Activity className="w-3.5 h-3.5 text-slate-500" />
                  <span>SLA 2.4s avg render</span>
                </li>
                <li className="flex items-center gap-1.5 text-slate-400">
                  <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />
                  <span>Database Online</span>
                </li>
              </ul>
            </div>
          </div>

          {/* Newsletter Column (3 Cols) */}
          <div className="lg:col-span-3 space-y-4">
            <h4 className="text-[11px] font-extrabold uppercase tracking-widest text-slate-500 font-mono">Stay Inspired</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Get the latest generative prompts, artist spotlights, and platform guides directly in your inbox.
            </p>
            
            <form onSubmit={handleSubscribe} className="space-y-2">
              <div className="relative flex items-center bg-slate-900 border border-slate-800 rounded-xl p-1 focus-within:border-emerald-500/50 transition">
                <input 
                  type="email" 
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter email address" 
                  className="bg-transparent border-0 text-xs text-slate-200 placeholder-slate-600 pl-3 pr-8 py-2 w-full outline-none"
                  required
                  disabled={subscribeStatus === 'success'}
                />
                <button
                  type="submit"
                  disabled={subscribeStatus !== 'idle'}
                  className="absolute right-1 w-8 h-8 rounded-lg bg-emerald-950 hover:bg-emerald-900 border border-emerald-900/30 flex items-center justify-center text-[#00e59b] transition active:scale-90 disabled:opacity-50"
                  aria-label="Subscribe"
                >
                  {subscribeStatus === 'loading' ? (
                    <div className="w-3.5 h-3.5 border-2 border-[#00e59b] border-t-transparent rounded-full animate-spin" />
                  ) : subscribeStatus === 'success' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400 animate-bounce" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {subscribeStatus === 'success' && (
                <div className="text-[10px] text-emerald-400 font-mono flex items-center gap-1.5 animate-fade-in">
                  <span>✨ Welcome to the guild! Inbox linked.</span>
                </div>
              )}
            </form>
          </div>

        </div>

        {/* Row 3: Bottom Copyright, Language, System Stats */}
        <div className="border-t border-slate-900 pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-400">galx.ai</span>
            <span>© 2026 • Made for global creators</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6">
            {/* Language Picker Mock */}
            <div className="flex items-center gap-1 text-[11px] text-slate-450 hover:text-slate-350 transition cursor-pointer">
              <Globe className="w-3.5 h-3.5 text-slate-550" />
              <select 
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="bg-transparent border-none text-[11px] font-semibold text-slate-400 outline-none cursor-pointer"
                aria-label="Select language"
              >
                <option value="en">English (US)</option>
                <option value="es">Español</option>
                <option value="ja">日本語</option>
              </select>
            </div>
            
            <Link href="/" className="hover:text-white transition">Privacy Policy</Link>
            <Link href="/" className="hover:text-white transition">Terms of Service</Link>
          </div>
        </div>

      </div>
    </footer>
  );
};
