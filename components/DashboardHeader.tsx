import React from 'react';
import { Sparkles, Menu, X, Plus } from 'lucide-react';
import { SubscriptionTier } from '../types';

interface DashboardHeaderProps {
  isMobileMenuOpen: boolean;
  setIsMobileMenuOpen: (isOpen: boolean) => void;
  dashboardTab: string;
  onTabChange: (tabId: 'overview' | 'feed' | 'forge' | 'library' | 'sequencer' | 'billing') => void;
  creditsRemaining: number;
  creditsLimit: number;
  tier: SubscriptionTier;
  selectedModel: string;
  onSelectModel: (model: string) => void;
  onGoHome: () => void;
}

export const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  isMobileMenuOpen,
  setIsMobileMenuOpen,
  dashboardTab,
  onTabChange,
  creditsRemaining,
  creditsLimit,
  tier,
  selectedModel,
  onSelectModel,
  onGoHome,
}) => {
  return (
    <header className="border-b border-slate-900 bg-slate-950/95 sticky top-0 z-40 shadow-sm flex items-center justify-between px-4 sm:px-6 h-18 shrink-0">
      
      {/* Left header segment */}
      <div className="flex items-center gap-3">
        {/* Mobile menu trigger */}
        <button 
          type="button"
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          className="md:hidden p-2 hover:bg-slate-900 rounded-lg text-slate-400 hover:text-white transition-colors"
        >
          {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
        
        <button
          type="button"
          onClick={onGoHome}
          aria-label="Go to homepage"
          className="flex items-center gap-2 cursor-pointer select-none animate-fade-in"
        >
          <div className="w-8 h-8 rounded-lg bg-slate-900 border border-[#00e59b]/35 flex items-center justify-center shadow shadow-emerald-950/20 hover:border-[#00e59b] transition-all">
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-[#00e59b]">
              <path d="M19.3 2.5h-5.2l-.4.4-2.8 5.3H7.3v3.6h5.8l-5.3 10v1.7h5.2l.4-.4 2.8-5.3h3.6v-3.6h-5.8l5.3-10V2.5z"/>
            </svg>
          </div>
          <span className="font-display font-black text-lg tracking-tight text-white flex items-center">
            galx<span className="text-[#00e59b] font-bold">/</span>art
          </span>
        </button>
      </div>

      {/* Right header segment indicators block */}
      <div className="flex items-center gap-4">
        
        {/* Submit button to switch tab directly to forge */}
        <button
          onClick={() => onTabChange('forge')}
          className="da-btn-green text-[11px] font-extrabold uppercase tracking-wider px-3.5 py-1.5 rounded-full shadow transition hover:-translate-y-0.5 flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 stroke-[3px] text-black" /> Submit
        </button>

        {/* Server Connection Status */}
        <div className="hidden sm:flex items-center gap-1.5 bg-slate-900 px-3 py-1.5 border border-slate-850 rounded-full text-[10px] font-mono text-[#00e59b]">
          <span className="w-2 h-2 rounded-full bg-[#00e59b] animate-pulse inline-block" />
          <span>Studio Engine: Active & Secured</span>
        </div>

        {/* Connected Model Select */}
        <div className="hidden lg:flex items-center gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-850">
          <button 
            type="button"
            onClick={() => onSelectModel('google/nano-banana-2')}
            className={`text-[9px] font-mono font-bold px-2.5 py-1 rounded transition uppercase cursor-pointer
              ${selectedModel === 'google/nano-banana-2' ? 'bg-[#00e59b] text-black shadow' : 'text-slate-400 hover:text-slate-200'}`}
          >
            Standard
          </button>
          <button 
            type="button"
            onClick={() => onSelectModel('google/nano-banana-2-hd')}
            disabled={tier === 'free'}
            className={`text-[9px] font-mono font-bold px-2.5 py-1 rounded transition uppercase flex items-center gap-0.5 cursor-pointer
              ${selectedModel === 'google/nano-banana-2-hd' ? 'bg-[#00e59b] text-black shadow' : 'text-slate-400 hover:text-slate-200 disabled:opacity-30'}`}
          >
            💎 HD
          </button>
        </div>

        {/* Credits remaining quick link pill */}
        <div 
          onClick={() => onTabChange('billing')}
          className="group flex items-center gap-2 bg-slate-900 hover:bg-slate-850 border border-slate-800 rounded-full pl-3 pr-1.5 py-1 cursor-pointer transition active:scale-95 text-xs font-mono font-semibold text-slate-200"
        >
          <span className="text-[#00e59b]">⚡ {creditsRemaining}</span>
          <span className="text-[10px] text-slate-500 font-normal">/ {creditsLimit} cr</span>
          <div className={`text-[9px] font-bold tracking-wide uppercase px-2 py-0.5 rounded-full
            ${tier === 'studio' ? 'bg-[#00e59b]/25 text-[#00e59b]' : ''}
            ${tier === 'creator' ? 'bg-[#00e59b]/20 text-[#00e59b]' : ''}
            ${tier === 'free' ? 'bg-slate-950 text-slate-400' : ''}`}>
            {tier === 'free' ? 'Free' : tier === 'creator' ? 'Creator' : 'Studio'}
          </div>
        </div>

      </div>

    </header>
  );
};
