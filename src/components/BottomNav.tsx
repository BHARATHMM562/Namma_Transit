import React from 'react';
import { Map as MapIcon, Route, Bell, MoreHorizontal } from 'lucide-react';

export type TabType = 'map' | 'plan' | 'status' | 'updates' | 'station' | 'more';

interface BottomNavProps {
  activeTab: TabType;
  onChangeTab: (tab: TabType) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onChangeTab }) => {
  return (
    <nav id="bottom-navigation-bar" className="fixed bottom-0 left-0 right-0 z-40 bg-slate-900/70 backdrop-blur-2xl border-t border-white/10 px-2 py-2 flex items-center justify-around shadow-[0_-8px_32px_rgba(0,0,0,0.5)] safe-area-bottom">
      {/* Map Tab */}
      <button
        id="nav-tab-map"
        onClick={() => onChangeTab('map')}
        className={`flex flex-col items-center justify-center transition-all duration-200 cursor-pointer ${
          activeTab === 'map' ? 'text-[var(--c-purple)] font-bold' : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        <div
          className={`flex items-center justify-center w-11 h-7.5 rounded-full transition-all duration-200 ${
            activeTab === 'map'
              ? 'bg-[var(--c-purple)]/25 text-[var(--c-purple)] border border-[var(--c-purple)]/40 shadow-[0_0_12px_rgba(176,0,255,0.3)]'
              : 'text-slate-400 hover:bg-white/5'
          }`}
        >
          <MapIcon className="w-4.5 h-4.5 stroke-[2.2]" />
        </div>
        <span className="text-[10px] mt-1 font-medium">
          Map
        </span>
      </button>

      {/* Plan Tab */}
      <button
        id="nav-tab-plan"
        onClick={() => onChangeTab('plan')}
        className={`flex flex-col items-center justify-center transition-all duration-200 cursor-pointer ${
          activeTab === 'plan' ? 'text-[var(--c-purple)] font-bold' : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        <div
          className={`flex items-center justify-center w-11 h-7.5 rounded-full transition-all duration-200 ${
            activeTab === 'plan'
              ? 'bg-[var(--c-purple)]/25 text-[var(--c-purple)] border border-[var(--c-purple)]/40 shadow-[0_0_12px_rgba(176,0,255,0.3)]'
              : 'text-slate-400 hover:bg-white/5'
          }`}
        >
          <Route className="w-4.5 h-4.5 stroke-[2.2]" />
        </div>
        <span className="text-[10px] mt-1 font-medium">
          Plan
        </span>
      </button>

      {/* Updates Tab */}
      <button
        id="nav-tab-updates"
        onClick={() => onChangeTab('updates')}
        className={`flex flex-col items-center justify-center transition-all duration-200 cursor-pointer ${
          activeTab === 'updates' ? 'text-[var(--c-purple)] font-bold' : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        <div
          className={`flex items-center justify-center w-11 h-7.5 rounded-full transition-all duration-200 ${
            activeTab === 'updates'
              ? 'bg-[var(--c-purple)]/25 text-[var(--c-purple)] border border-[var(--c-purple)]/40 shadow-[0_0_12px_rgba(176,0,255,0.3)]'
              : 'text-slate-400 hover:bg-white/5'
          }`}
        >
          <Bell className="w-4.5 h-4.5 stroke-[2.2]" />
        </div>
        <span className="text-[10px] mt-1 font-medium">
          Updates
        </span>
      </button>

      {/* More Tab */}
      <button
        id="nav-tab-more"
        onClick={() => onChangeTab('more')}
        className={`flex flex-col items-center justify-center transition-all duration-200 cursor-pointer ${
          activeTab === 'more' || activeTab === 'status' ? 'text-[var(--c-purple)] font-bold' : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        <div
          className={`flex items-center justify-center w-11 h-7.5 rounded-full transition-all duration-200 ${
            activeTab === 'more' || activeTab === 'status'
              ? 'bg-[var(--c-purple)]/25 text-[var(--c-purple)] border border-[var(--c-purple)]/40 shadow-[0_0_12px_rgba(176,0,255,0.3)]'
              : 'text-slate-400 hover:bg-white/5'
          }`}
        >
          <MoreHorizontal className="w-4.5 h-4.5 stroke-[2.2]" />
        </div>
        <span className="text-[10px] mt-1 font-medium">
          More
        </span>
      </button>
    </nav>
  );
};
