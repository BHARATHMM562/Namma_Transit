import React, { useEffect, useState } from 'react';
import { Train, Search, Radio, WifiOff } from 'lucide-react';
import { crowdsourceStore } from '../services/crowdsourceStore';
import { gtfsRealtimeService } from '../services/gtfsRealtimeService';
import { GTFSRealtimeFeedState } from '../types';
import { useTheme } from '../context/ThemeContext';

interface HeaderProps {
  onOpenSearch: () => void;
  activeRidersCount?: number;
}

export const Header: React.FC<HeaderProps> = ({ onOpenSearch }) => {
  const activeRide = crowdsourceStore.getActiveRide();
  const [feedState, setFeedState] = useState<GTFSRealtimeFeedState>(gtfsRealtimeService.getFeedState());
  const { isDark } = useTheme();

  useEffect(() => {
    return gtfsRealtimeService.subscribe(() => {
      setFeedState(gtfsRealtimeService.getFeedState());
    });
  }, []);

  const isLive = feedState.status === 'connected';

  return (
    <header
      id="main-header"
      className={`sticky top-0 z-30 backdrop-blur-xl border-b px-4 py-2.5 flex items-center justify-between pt-[max(env(safe-area-inset-top,0px),10px)] ${
        isDark
          ? 'bg-slate-900/70 border-white/10 shadow-[0_4px_20px_rgba(0,0,0,0.25)]'
          : 'bg-white/85 border-slate-200/80 shadow-[0_4px_16px_rgba(15,23,42,0.06)]'
      }`}
    >
      <div className="flex items-center gap-3">
        {/* App Icon Badge */}
        <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white flex items-center justify-center shadow-[0_0_15px_rgba(147,51,234,0.35)] border border-purple-400/30 shrink-0">
          <Train className="w-5 h-5 stroke-[2.4]" />
        </div>

        <div className="flex items-center gap-2">
          <span className={`text-xl sm:text-2xl font-black tracking-tight drop-shadow-xs ${
            isDark ? 'text-white' : 'text-slate-900'
          }`}>
            Namma Transit
          </span>
          <span className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border shadow-xs ${
            isDark
              ? 'bg-purple-500/20 text-purple-300 border-purple-500/30'
              : 'bg-purple-100 text-purple-950 border-purple-300'
          }`}>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-live-pulse"></span>
            Live Bangalore
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {/* GTFS-RT Live vs Scheduled Fallback Feed Badge */}
        <div
          title={
            isLive
              ? 'GTFS-RT: Connected to IUDX Live Stream (15s poll)'
              : 'GTFS-RT: Disconnected — Operating on Static GTFS baseline timetable'
          }
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
            isLive
              ? isDark
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : 'bg-emerald-100/90 text-emerald-900 border-emerald-300'
              : isDark
              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse'
              : 'bg-amber-100/90 text-amber-900 border-amber-300 animate-pulse'
          }`}
        >
          {isLive ? (
            <>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span className="hidden xs:inline">GTFS-RT Live</span>
              <span className="xs:hidden">RT</span>
            </>
          ) : (
            <>
              <WifiOff className={`w-3 h-3 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
              <span className="hidden xs:inline">Scheduled (Static)</span>
              <span className="xs:hidden">Static</span>
            </>
          )}
        </div>

        {activeRide.isRiding && (
          <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border animate-pulse shadow-xs ${
            isDark
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
              : 'bg-emerald-100 text-emerald-950 border-emerald-300'
          }`}>
            <Radio className="w-3.5 h-3.5 text-emerald-400 animate-spin" />
            <span className="hidden xs:inline">Broadcasting</span>
          </div>
        )}

        <button
          id="btn-header-search"
          onClick={onOpenSearch}
          aria-label="Search Metro"
          className={`btn-tactile min-h-[44px] min-w-[44px] flex items-center justify-center p-2 rounded-xl transition-all border border-transparent cursor-pointer ${
            isDark
              ? 'text-slate-300 hover:text-white hover:bg-white/10 hover:border-white/10'
              : 'text-slate-700 hover:text-slate-950 hover:bg-slate-200/70 hover:border-slate-300'
          }`}
        >
          <Search className="w-5 h-5 stroke-[2.2]" />
        </button>
      </div>
    </header>
  );
};

