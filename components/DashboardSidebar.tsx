/**
 * [LAYER: INFRASTRUCTURE]
 */
import React from 'react';
import { 
  LayoutDashboard, 
  Image as ImageIcon, 
  CreditCard, 
  LogOut, 
  X,
  Sparkles
} from 'lucide-react';

interface DashboardSidebarProps {
  workspaceName: string;
  email: string;
  planName: string;
  dashboardTab: 'overview' | 'forge' | 'collections' | 'billing';
  collectionsBadgeCount?: number;
  onTabChange: (tabId: 'overview' | 'forge' | 'collections' | 'billing') => void;
  onLogout: () => void;
  isMobileMenuOpen: boolean;
  setIsMobileMenuOpen: (isOpen: boolean) => void;
}

const NAVIGATION_ITEMS = [
  { id: 'overview', name: 'Home', icon: LayoutDashboard },
  { id: 'forge', name: 'Create Avatar', icon: Sparkles },
  { id: 'collections', name: 'Collections', icon: ImageIcon },
  { id: 'billing', name: 'Plans', icon: CreditCard }
] as const;

export const DashboardSidebar: React.FC<DashboardSidebarProps> = ({
  workspaceName,
  email,
  planName,
  dashboardTab,
  collectionsBadgeCount = 0,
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
              <div className="w-10 h-10 rounded-full bg-[#00e59b]/10 border border-[#00e59b]/25 flex items-center justify-center font-display text-white font-black text-sm uppercase">
                {workspaceName.slice(0, 2)}
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="text-xs font-bold text-white truncate leading-none">{workspaceName}</h4>
                <p className="text-[9px] text-slate-400 mt-1 truncate max-w-[130px]">{email}</p>
                <span className="text-[9px] font-mono uppercase mt-2 inline-block bg-[#00e59b]/5 text-[#00e59b] px-1.5 py-0.5 rounded border border-[#00e59b]/25 leading-none">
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
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition cursor-pointer
                    ${isActive 
                      ? 'bg-[#00e59b]/10 border-l-2 border-[#00e59b] text-[#00e59b]' 
                      : 'text-slate-400 hover:bg-slate-950 hover:text-white'}`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#00e59b]' : 'text-slate-500'}`} />
                  <span className="flex-1 text-left">{item.name}</span>
                  {item.id === 'collections' && collectionsBadgeCount > 0 && (
                    <span className="text-[9px] font-mono font-bold min-w-[1.25rem] text-center px-1.5 py-0.5 rounded-full bg-[#00e59b]/15 text-[#00e59b] border border-[#00e59b]/25">
                      {collectionsBadgeCount}
                    </span>
                  )}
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
            <span>Sign out</span>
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
                <span className="text-xs text-slate-500 font-bold">Menu</span>
                <button 
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)} 
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="bg-slate-950 p-4 rounded-xl border border-slate-850 gap-3 flex items-center">
                <div className="w-9 h-9 rounded-full bg-[#00e59b]/10 flex items-center justify-center font-display text-white font-black text-xs uppercase border border-[#00e59b]/25">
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
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-semibold transition cursor-pointer
                        ${isActive 
                          ? 'bg-[#00e59b]/10 text-[#00e59b] border-l-2 border-[#00e59b]' 
                          : 'text-slate-400 hover:bg-slate-950'}`}
                    >
                      <Icon className="w-4 h-4 text-slate-500 shrink-0" />
                      <span className="flex-1 text-left">{item.name}</span>
                      {item.id === 'collections' && collectionsBadgeCount > 0 && (
                        <span className="text-[9px] font-mono font-bold min-w-[1.25rem] text-center px-1.5 py-0.5 rounded-full bg-[#00e59b]/15 text-[#00e59b] border border-[#00e59b]/25">
                          {collectionsBadgeCount}
                        </span>
                      )}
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
                Sign out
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
