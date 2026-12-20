import React from 'react';
import { Map as MapIcon, Route, Bell, MoreHorizontal } from 'lucide-react';

export type TabType = 'map' | 'plan' | 'status' | 'updates' | 'station' | 'more';

interface BottomNavProps {
  activeTab: TabType;
  onChangeTab: (tab: TabType) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onChangeTab }) => {
  const tabs: { id: TabType; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'map', label: 'Map', icon: MapIcon },
    { id: 'plan', label: 'Plan', icon: Route },
    { id: 'updates', label: 'Updates', icon: Bell },
    { id: 'more', label: 'More', icon: MoreHorizontal },
  ];

  return (
    <nav
      id="bottom-navigation-bar"
      className="fixed bottom-0 left-0 right-0 z-40 bg-slate-900/80 dark:bg-slate-900/80 light:bg-white/90 backdrop-blur-2xl border-t border-white/10 dark:border-white/10 light:border-slate-200/80 px-3 pt-1.5 pb-[max(env(safe-area-inset-bottom,0px),8px)] flex items-center justify-around shadow-[0_-8px_32px_rgba(0,0,0,0.4)]"
    >
      {tabs.map((tab) => {
        const IconComponent = tab.icon;
        const isActive = tab.id === 'more' 
          ? activeTab === 'more' || activeTab === 'status'
          : activeTab === tab.id;

        return (
          <button
            key={tab.id}
            id={`nav-tab-${tab.id}`}
            onClick={() => onChangeTab(tab.id)}
            className="btn-tactile flex-1 flex flex-col items-center justify-center min-h-[48px] py-1 cursor-pointer select-none group"
            aria-selected={isActive}
            role="tab"
          >
            {/* Material 3 Active Pill Indicator */}
            <div
              className={`relative flex items-center justify-center w-14 h-8 rounded-full transition-all duration-200 ease-out ${
                isActive
                  ? 'bg-purple-500/25 dark:bg-purple-500/25 light:bg-purple-100 text-purple-400 dark:text-[var(--c-purple)] light:text-purple-900 shadow-[0_0_12px_rgba(176,0,255,0.25)]'
                  : 'text-slate-400 dark:text-slate-400 light:text-slate-600 hover:text-slate-200 light:hover:text-slate-900 hover:bg-white/5 light:hover:bg-slate-100/60'
              }`}
            >
              <IconComponent className={`w-5 h-5 stroke-[2.2] transition-transform duration-200 ${isActive ? 'scale-105' : 'scale-100'}`} />
            </div>
            <span
              className={`text-[11px] mt-1 tracking-tight transition-all duration-150 ${
                isActive
                  ? 'font-bold text-purple-300 dark:text-[var(--c-purple)] light:text-purple-950 scale-100'
                  : 'font-medium text-slate-400 dark:text-slate-400 light:text-slate-600'
              }`}
            >
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};
