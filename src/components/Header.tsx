import React, { useEffect, useState } from 'react';
import { Train, Search, Radio, WifiOff } from 'lucide-react';
import { crowdsourceStore } from '../services/crowdsourceStore';
import { gtfsRealtimeService } from '../services/gtfsRealtimeService';
import { GTFSRealtimeFeedState } from '../types';

interface HeaderProps {
  onOpenSearch: () => void;
  activeRidersCount?: number;
}

export const Header: React.FC<HeaderProps> = ({ onOpenSearch }) => {
  const activeRide = crowdsourceStore.getActiveRide();
  const [feedState, setFeedState] = useState<GTFSRealtimeFeedState>(gtfsRealtimeService.getFeedState());

  useEffect(() => {
    return gtfsRealtimeService.subscribe(() => {
      setFeedState(gtfsRealtimeService.getFeedState());
    });
  }, []);

  const isLive = feedState.status === 'connected';

  return (
    <header id="main-header" className="sticky top-0 z-30 bg-slate-900/60 backdrop-blur-xl border-b border-white/10 px-4 py-3 flex items-center justify-between shadow-[0_4px_24px_rgba(0,0,0,0.3)] transition-colors duration-200">
      <div className="flex items-center gap-3">
        {/* App Icon Badge */}
        <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white flex items-center justify-center shadow-[0_0_15px_rgba(147,51,234,0.35)] border border-purple-400/30 shrink-0">
          <Train className="w-5 h-5 stroke-[2.4]" />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xl sm:text-2xl font-black tracking-tight text-white drop-shadow-sm">
            Namma Transit
          </span>
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-500/20 dark:bg-purple-500/20 light:bg-purple-100 text-purple-300 dark:text-purple-300 light:text-purple-950 border border-purple-500/30 dark:border-purple-500/30 light:border-purple-300 shadow-xs">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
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
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all ${
            isLive
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : 'bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse'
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
              <WifiOff className="w-3 h-3 text-amber-400" />
              <span className="hidden xs:inline">Scheduled (Static)</span>
              <span className="xs:hidden">Static</span>
            </>
          )}
        </div>

        {activeRide.isRiding && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 animate-pulse shadow-xs">
            <Radio className="w-3.5 h-3.5 text-emerald-400 animate-spin" />
            <span className="hidden xs:inline">Broadcasting</span>
          </div>
        )}

        <button
          id="btn-header-search"
          onClick={onOpenSearch}
          aria-label="Search Metro"
          className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-xl transition-colors active:scale-95 border border-transparent hover:border-white/10"
        >
          <Search className="w-5 h-5 stroke-[2.2]" />
        </button>
      </div>
    </header>
  );
};

