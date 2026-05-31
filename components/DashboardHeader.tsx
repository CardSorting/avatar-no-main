import React from 'react';
import { Sparkles, Menu, X } from 'lucide-react';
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
        
        <div 
          onClick={() => onTabChange('overview')}
          className="flex items-center gap-2 cursor-pointer select-none"
        >
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-550 to-purple-600 flex items-center justify-center shadow shadow-indigo-950">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <span className="font-display font-black text-lg tracking-tight text-white flex items-center">
            galx<span className="text-indigo-400 font-bold">.ai</span>
          </span>
        </div>
      </div>

      {/* Right header segment indicators block */}
      <div className="flex items-center gap-4">
        
        {/* Server Connection Status */}
        <div className="hidden sm:flex items-center gap-1.5 bg-slate-900 px-3 py-1.5 border border-slate-850 rounded-full text-[10px] font-mono text-emerald-400">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse inline-block" />
          <span>Studio Engine: Active & Secured</span>
        </div>

        {/* Connected Model Select */}
        <div className="hidden lg:flex items-center gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-850">
          <button 
            type="button"
            onClick={() => onSelectModel('gemini-2.5-flash-image')}
            className={`text-[9px] font-mono font-bold px-2.5 py-1 rounded transition uppercase cursor-pointer
              ${selectedModel === 'gemini-2.5-flash-image' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
          >
            Standard
          </button>
          <button 
            type="button"
            onClick={() => onSelectModel('gemini-3.1-flash-image')}
            disabled={tier === 'free'}
            className={`text-[9px] font-mono font-bold px-2.5 py-1 rounded transition uppercase flex items-center gap-0.5 cursor-pointer
              ${selectedModel === 'gemini-3.1-flash-image' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200 disabled:opacity-30'}`}
          >
            💎 HD
          </button>
        </div>

        {/* Credits remaining quick link pill */}
        <div 
          onClick={() => onTabChange('billing')}
          className="group flex items-center gap-2 bg-slate-900 hover:bg-slate-850 border border-slate-800 rounded-full pl-3 pr-1.5 py-1 cursor-pointer transition active:scale-95 text-xs font-mono font-semibold text-slate-200"
        >
          <span className="text-indigo-400">⚡ {creditsRemaining}</span>
          <span className="text-[10px] text-slate-500 font-normal">/ {creditsLimit} cr</span>
          <div className={`text-[9px] font-bold tracking-wide uppercase px-2 py-0.5 rounded-full
            ${tier === 'studio' ? 'bg-purple-500/20 text-purple-300' : ''}
            ${tier === 'creator' ? 'bg-indigo-500/20 text-indigo-300' : ''}
            ${tier === 'free' ? 'bg-slate-950 text-slate-400' : ''}`}>
            {tier === 'free' ? 'Free' : tier === 'creator' ? 'Creator' : 'Studio'}
          </div>
        </div>

      </div>

    </header>
  );
};
