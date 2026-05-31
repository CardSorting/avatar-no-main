/**
 * [LAYER: INFRASTRUCTURE]
 */
import React from 'react';
import { 
  LayoutDashboard, 
  Compass, 
  Image as ImageIcon, 
  Layers, 
  CreditCard, 
  LogOut, 
  X,
  Sparkles
} from 'lucide-react';

interface DashboardSidebarProps {
  workspaceName: string;
  email: string;
  planName: string;
  dashboardTab: 'overview' | 'feed' | 'forge' | 'library' | 'sequencer' | 'billing' | 'developers';
  onTabChange: (tabId: 'overview' | 'feed' | 'forge' | 'library' | 'sequencer' | 'billing' | 'developers') => void;
  onLogout: () => void;
  isMobileMenuOpen: boolean;
  setIsMobileMenuOpen: (isOpen: boolean) => void;
}

const NAVIGATION_ITEMS = [
  { id: 'overview', name: 'Dashboard Hub', icon: LayoutDashboard },
  { id: 'feed', name: 'Community Showroom', icon: Compass },
  { id: 'forge', name: 'AI Avatar Creator', icon: Sparkles },
  { id: 'library', name: 'My Style Portfolio', icon: ImageIcon },
  { id: 'sequencer', name: 'Magic Trait Editor', icon: Layers },
  { id: 'billing', name: 'Plan & Credit Shop', icon: CreditCard }
] as const;

export const DashboardSidebar: React.FC<DashboardSidebarProps> = ({
  workspaceName,
  email,
  planName,
  dashboardTab,
  onTabChange,
  onLogout,
  isMobileMenuOpen,
  setIsMobileMenuOpen,
}) => {
  return (
    <>
      {/* desktop persistent sidebar */}
      <aside className="w-64 bg-slate-900 border-r border-slate-850 flex-col justify-between shrink-0 hidden md:flex pt-6 pb-4">
        
        <div className="space-y-6">
          {/* Identity Profile Badge */}
          <div className="px-4">
            <div className="bg-slate-950 border border-slate-850 rounded-2xl p-4 flex gap-3 items-center">
              <div className="w-10 h-10 rounded-full bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center font-display text-white font-black text-sm uppercase">
                {workspaceName.slice(0, 2)}
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="text-xs font-bold text-white truncate leading-none">{workspaceName}</h4>
                <p className="text-[9px] text-slate-400 mt-1 truncate max-w-[130px]">{email}</p>
                <span className="text-[9px] font-mono uppercase mt-2 inline-block bg-indigo-950/40 text-indigo-305 text-indigo-300 px-1.5 py-0.5 rounded border border-indigo-905/60 border-indigo-900/60 leading-none">
                  {planName}
                </span>
              </div>
            </div>
          </div>

          {/* Navigation links */}
          <nav className="space-y-1 px-2.5">
            {NAVIGATION_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = dashboardTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold tracking-wide transition uppercase font-mono cursor-pointer
                    ${isActive 
                      ? 'bg-indigo-900/30 border-l-2 border-indigo-500 text-indigo-305 text-indigo-300' 
                      : 'text-slate-400 hover:bg-slate-950 hover:text-white'}`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-indigo-400' : 'text-slate-500'}`} />
                  <span>{item.name}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom logout control segment */}
        <div className="px-4 border-t border-slate-800/80 pt-4">
          <button 
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-between px-3 py-2.5 text-xs text-slate-500 hover:text-red-400 font-sans font-bold tracking-wider transition rounded-lg hover:bg-red-950/20 cursor-pointer"
          >
            <span>SIGN OUT & EXIT</span>
            <LogOut className="w-4 h-4" />
          </button>
        </div>

      </aside>

      {/* Slide-over Mobile sidebar drawer */}
      {isMobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex">
          <div className="w-64 bg-slate-900 border-r border-slate-850 h-full flex flex-col justify-between p-6">
            
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-4">
                <span className="font-mono text-[10px] text-slate-500 font-extrabold uppercase">MENU NAVIGATION</span>
                <button 
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)} 
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="bg-slate-950 p-4 rounded-xl border border-slate-850 gap-3 flex items-center">
                <div className="w-9 h-9 rounded-full bg-indigo-600/10 flex items-center justify-center font-display text-white font-black text-xs uppercase border border-indigo-500/30">
                  {workspaceName.slice(0, 2)}
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-white truncate leading-none">{workspaceName}</h4>
                  <p className="text-[9px] text-slate-400 truncate mt-1 leading-none font-mono">{email}</p>
                </div>
              </div>

              <nav className="space-y-1">
                {NAVIGATION_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = dashboardTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onTabChange(item.id);
                        setIsMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-xs font-mono font-bold tracking-wide transition uppercase cursor-pointer
                        ${isActive 
                          ? 'bg-indigo-900/30 text-indigo-300 border-l-2 border-indigo-500' 
                          : 'text-slate-400 hover:bg-slate-950'}`}
                    >
                      <Icon className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>{item.name}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div>
              <button 
                type="button"
                onClick={onLogout}
                className="w-full text-center text-xs font-mono font-bold text-red-400 hover:text-red-300 border border-red-500/20 hover:border-red-500/40 py-2.5 rounded-lg bg-red-950/10 cursor-pointer"
              >
                Disconnect Session
              </button>
            </div>

          </div>
          
          {/* Tapping gray space closes sidebar */}
          <div className="flex-1" onClick={() => setIsMobileMenuOpen(false)} />
        </div>
      )}
    </>
  );
};
