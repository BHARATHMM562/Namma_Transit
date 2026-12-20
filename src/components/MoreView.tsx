import React, { useState, useEffect } from 'react';
import {
  Clock,
  Database,
  Sun,
  Moon,
  Laptop,
  Plus,
  Trash2,
  MapPin,
  Search,
  X,
  ChevronRight,
  ShieldCheck,
  Sparkles,
  Activity,
  AlertTriangle,
  Calendar,
  Info,
  ArrowLeftRight,
  RefreshCw,
  Zap,
  WifiOff,
  FileCheck,
  Layers,
  Train,
  CheckCircle2,
  Wrench,
  Radio,
  Heart,
  Coffee,
  ExternalLink,
} from 'lucide-react';

import { LINES_CONFIG, getAllLines, subscribeToLineChanges, getLineColor, getOperationalLines, isStationOperational } from '../config/lines.config';
import { STATIONS } from '../data/gtfsData';
import { userLocationService } from '../services/userLocationService';
import { settingsService } from '../services/settingsService';
import { timingsService, DayType, LineTimingsData } from '../services/timingsService';
import { liveAlertsService } from '../services/liveAlertsService';
import { gtfsStaticService } from '../services/gtfsStaticService';
import { gtfsRealtimeService } from '../services/gtfsRealtimeService';
import { crowdsourceStore } from '../services/crowdsourceStore';
import { UserLocationState, AppSettings, ThemeMode, NetworkAlert, GTFSStaticMetadata, GTFSRealtimeFeedState } from '../types';
import { useTheme } from '../context/ThemeContext';

interface MoreViewProps {
  initialTab?: 'settings' | 'options' | 'timings' | 'gtfs' | 'network-status';
  onPlanTrip?: (originStationId: string, destStationId?: string) => void;
  onSelectStation?: (stationId: string) => void;
}

export const MoreView: React.FC<MoreViewProps> = ({ initialTab = 'settings', onPlanTrip, onSelectStation }) => {
  const [activeTab, setActiveTab] = useState<'settings' | 'options' | 'timings' | 'gtfs' | 'network-status'>(initialTab);
  const { isDark, tokens, setTheme: setAppTheme, themeMode, settings } = useTheme();
  const [userLocState, setUserLocState] = useState<UserLocationState>(userLocationService.getState());

  // Day filter for Operating Timings ('auto' | 'weekday' | 'saturday' | 'sunday')
  const [selectedDayFilter, setSelectedDayFilter] = useState<'auto' | DayType>('auto');
  const [corridorLineFilter, setCorridorLineFilter] = useState<'all' | 'operational' | 'upcoming'>('all');
  const [stationTimingId, setStationTimingId] = useState<string>('majestic');

  // Network Status & Live Alerts State
  const [announcements, setAnnouncements] = useState<NetworkAlert[]>(liveAlertsService.getAlerts());
  const [staticMeta, setStaticMeta] = useState<GTFSStaticMetadata>(gtfsStaticService.getMetadata());
  const [feedState, setFeedState] = useState<GTFSRealtimeFeedState>(gtfsRealtimeService.getFeedState());
  const [networkLines, setNetworkLines] = useState(() => getAllLines(settingsService.isDark()));
  const [isCheckingStatic, setIsCheckingStatic] = useState(false);
  const [staticCheckMessage, setStaticCheckMessage] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeRiders, setActiveRiders] = useState<number>(crowdsourceStore.getTotalActiveRidersCount());
  const [isBroadcasting, setIsBroadcasting] = useState<boolean>(crowdsourceStore.isUserBroadcastingOnTrain());

  // Add Frequent Station Modal
  const [isAddStationOpen, setIsAddStationOpen] = useState(false);
  const [stationSearchQuery, setStationSearchQuery] = useState('');

  // Defer heavy networkLines calculation so it never blocks theme switches
  useEffect(() => {
    if (activeTab === 'network-status') {
      setNetworkLines(getAllLines(isDark));
    }
  }, [isDark, activeTab]);

  useEffect(() => {
    const unsubLoc = userLocationService.subscribe(() => {
      setUserLocState(userLocationService.getState());
    });
    const unsubAlerts = liveAlertsService.subscribe(() => {
      setAnnouncements(liveAlertsService.getAlerts());
    });
    const unsubStatic = gtfsStaticService.subscribe(() => {
      setStaticMeta(gtfsStaticService.getMetadata());
    });
    const unsubRT = gtfsRealtimeService.subscribe(() => {
      setFeedState(gtfsRealtimeService.getFeedState());
    });
    const unsubCrowd = crowdsourceStore.subscribe(() => {
      setActiveRiders(crowdsourceStore.getTotalActiveRidersCount());
      setIsBroadcasting(crowdsourceStore.isUserBroadcastingOnTrain());
    });
    const unsubLines = subscribeToLineChanges(() => {
      setNetworkLines(getAllLines(settingsService.isDark()));
    });

    return () => {
      unsubLoc();
      unsubAlerts();
      unsubStatic();
      unsubRT();
      unsubCrowd();
      unsubLines();
    };
  }, []);

  const handleSetTheme = (theme: ThemeMode) => {
    setAppTheme(theme);
  };

  const handleRemoveFrequentStation = (stationId: string) => {
    settingsService.removeFrequentStation(stationId);
  };

  const handleAddFrequentStation = (stationId: string) => {
    settingsService.addFrequentStation(stationId);
    setIsAddStationOpen(false);
    setStationSearchQuery('');
  };

  const handleCheckStaticUpdates = async () => {
    setIsCheckingStatic(true);
    const result = await gtfsStaticService.checkForUpdates();
    setStaticCheckMessage(result.message);
    setTimeout(() => {
      setIsCheckingStatic(false);
    }, 800);
    setTimeout(() => {
      setStaticCheckMessage(null);
    }, 5000);
  };

  const handleToggleDowntime = () => {
    gtfsRealtimeService.toggleSimulatedDowntime();
  };

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await liveAlertsService.fetchLiveAnnouncements();
    setTimeout(() => {
      setIsRefreshing(false);
    }, 600);
  };

  // Filter stations for the Add Station picker (only active stations where trains run)
  const filteredAvailableStations = Object.values(STATIONS).filter((stn) => {
    if (!isStationOperational(stn.id)) return false;
    if (settings.frequentStationIds.includes(stn.id)) return false;
    const query = stationSearchQuery.toLowerCase().trim();
    if (!query) return true;
    return (
      stn.name.toLowerCase().includes(query) ||
      stn.kannadaName.toLowerCase().includes(query) ||
      stn.lines.some((l) => l.toLowerCase().includes(query))
    );
  });

  const currentDayType = timingsService.getCurrentDayType();
  const currentDayName = timingsService.getCurrentDayName();
  const effectiveDayType = selectedDayFilter === 'auto' ? currentDayType : selectedDayFilter;
  const isSunday = effectiveDayType === 'sunday';

  const allLinesTimings = timingsService.getAllLinesTimings(effectiveDayType);
  const filteredCorridorTimings = allLinesTimings.filter((l) => {
    if (corridorLineFilter === 'operational') return l.status === 'operational';
    if (corridorLineFilter === 'upcoming') return l.status === 'upcoming';
    return true;
  });

  const stationDayTimings = timingsService.getStationDayTimings(stationTimingId, effectiveDayType);

  const isMainView = activeTab === 'settings' || activeTab === 'options' || (activeTab as string) === 'main';

  return (
    <div id="more-settings-view" className="w-full pb-28 min-h-screen">
      <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
        {/* Header Title */}
        {isMainView && (
          <div className="space-y-1">
            <h1 className={`text-2xl sm:text-3xl font-black tracking-tight ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}>
              Settings & Transit Tools
            </h1>
            <p className={`text-xs sm:text-sm ${
              isDark ? 'text-slate-400' : 'text-slate-600'
            }`}>
              Customize display theme, station shortcuts, view two-way timetables, and monitor live telemetry.
            </p>
          </div>
        )}

        {/* ===================== UNIFIED VIEW: PREFERENCES & TRANSIT TOOLS ===================== */}
        {isMainView && (
          <div className="space-y-6">
            {/* Theme Selector */}
            <div className={`backdrop-blur-lg rounded-3xl p-5 shadow-xl border space-y-3 ${
              isDark ? 'bg-slate-900/50 border-white/10' : 'bg-white/90 border-slate-200 shadow-sm'
            }`}>
              <h2 className={`text-sm font-black uppercase tracking-wider flex items-center gap-2 ${
                isDark ? 'text-slate-400' : 'text-slate-700'
              }`}>
                <Sun className="w-4 h-4 text-amber-400" />
                <span>Display Theme</span>
              </h2>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { id: 'dark', label: 'Dark Mode', icon: Moon },
                  { id: 'light', label: 'Light Mode', icon: Sun },
                  { id: 'system', label: 'System Auto', icon: Laptop },
                ].map((t) => {
                  const Icon = t.icon;
                  const isSelected = themeMode === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => handleSetTheme(t.id as ThemeMode)}
                      className={`btn-tactile p-3 rounded-2xl flex flex-col items-center gap-2 text-xs border cursor-pointer ${
                        isSelected
                          ? isDark
                            ? 'bg-purple-600/35 border-purple-400/50 text-white font-extrabold shadow-md shadow-purple-600/20'
                            : 'bg-purple-100 border-purple-400 text-purple-950 font-black shadow-md'
                          : isDark
                          ? 'bg-slate-800/60 border-white/5 text-slate-400 hover:bg-slate-800 hover:text-white font-medium'
                          : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50 hover:text-black font-bold shadow-xs'
                      }`}
                    >
                      <Icon className={`w-5 h-5 ${
                        isSelected
                          ? isDark
                            ? 'text-purple-300'
                            : 'text-purple-700 stroke-[2.5]'
                          : isDark
                          ? 'text-slate-400'
                          : 'text-slate-700'
                      }`} />
                      <span className={isSelected && !isDark ? 'text-purple-950 font-black' : ''}>{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Frequent Stations Manager */}
            <div className={`backdrop-blur-lg rounded-3xl p-5 shadow-xl border space-y-4 ${
              isDark ? 'bg-slate-900/50 border-white/10' : 'bg-white/90 border-slate-200 shadow-sm'
            }`}>
              <div className="flex items-center justify-between">
                <div>
                  <h2 className={`text-sm font-black uppercase tracking-wider flex items-center gap-2 ${
                    isDark ? 'text-slate-400' : 'text-slate-700'
                  }`}>
                    <MapPin className="w-4 h-4 text-purple-500" />
                    <span>Frequent Stations Shortcuts</span>
                  </h2>
                  <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Pinned stations for instant 1-tap route planning
                  </p>
                </div>
                <button
                  id="btn-add-frequent-station"
                  onClick={() => setIsAddStationOpen(true)}
                  className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-md active:scale-95 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Station</span>
                </button>
              </div>

              {settings.frequentStationIds.length === 0 ? (
                <div className={`p-6 text-center text-xs border border-dashed rounded-2xl ${
                  isDark ? 'text-slate-400 border-white/10' : 'text-slate-500 border-slate-300'
                }`}>
                  No frequent stations added yet. Tap "Add Station" to pin your daily commute stops.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {settings.frequentStationIds.map((stnId) => {
                    const stn = STATIONS[stnId];
                    if (!stn) return null;
                    const primaryLineId = stn.lines[0] || 'purple';
                    const isDarkTheme = settingsService.isDark();
                    const lineColor = getLineColor(primaryLineId, isDarkTheme);

                    return (
                      <div
                        key={stn.id}
                        className={`backdrop-blur-md rounded-2xl p-3 border flex items-center justify-between gap-2 shadow-xs group ${
                          isDark ? 'bg-slate-800/80 border-white/10' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: lineColor, boxShadow: `0 0 8px ${lineColor}` }}
                          />
                          <div className="truncate min-w-0">
                            <div className={`font-extrabold text-xs truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                              {stn.name}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate font-kannada">
                              {stn.kannadaName}
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={() => handleRemoveFrequentStation(stn.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition-colors cursor-pointer shrink-0"
                          title="Remove from Frequent Stations"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Transit Tools & Schedules */}
            <div className="space-y-3">
              <h2 className={`text-sm font-black uppercase tracking-wider px-1 flex items-center gap-2 ${
                isDark ? 'text-slate-400' : 'text-slate-700'
              }`}>
                <Clock className="w-4 h-4 text-purple-500" />
                <span>Transit Tools & Diagnostics</span>
              </h2>

              {/* Menu List */}
              <div className={`backdrop-blur-lg rounded-3xl shadow-xl border divide-y overflow-hidden ${
                isDark
                  ? 'bg-slate-900/50 border-white/10 divide-white/10 text-white'
                  : 'bg-white/90 border-slate-200 divide-slate-200 text-slate-900 shadow-sm'
              }`}>
                {/* 1. Timings */}
                <button
                  id="btn-open-timings"
                  onClick={() => setActiveTab('timings')}
                  className={`w-full p-4.5 flex items-center justify-between transition-colors text-left group cursor-pointer btn-tactile ${
                    isDark ? 'hover:bg-white/5' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <div className={`w-10 h-10 rounded-2xl border flex items-center justify-center shadow-inner ${
                      isDark
                        ? 'bg-purple-500/20 border-purple-500/30 text-purple-300'
                        : 'bg-purple-100 border-purple-300 text-purple-700'
                    }`}>
                      <Clock className="w-5 h-5 stroke-[2.2]" />
                    </div>
                    <div>
                      <div className={`font-bold text-sm flex items-center gap-2 ${
                        isDark ? 'text-white group-hover:text-purple-300' : 'text-slate-900 group-hover:text-purple-700'
                      }`}>
                        <span>First & Last Train Timings</span>
                        <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.2 rounded-full border ${
                          isDark
                            ? 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                            : 'bg-purple-100 text-purple-800 border-purple-300'
                        }`}>
                          Today: {currentDayName}
                        </span>
                      </div>
                      <div className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                        Two-way corridor schedules, exact station departures, and frequencies
                      </div>
                    </div>
                  </div>
                  <ChevronRight className={`w-5 h-5 transition-transform group-hover:translate-x-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
                </button>

                {/* 2. Live Network Line Status */}
                <button
                  id="btn-open-network-status"
                  onClick={() => setActiveTab('network-status')}
                  className={`w-full p-4.5 flex items-center justify-between transition-colors text-left group cursor-pointer btn-tactile ${
                    isDark ? 'hover:bg-white/5' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <div className={`w-10 h-10 rounded-2xl border flex items-center justify-center shadow-inner ${
                      isDark
                        ? 'bg-emerald-500/20 border-emerald-500/30 text-emerald-300'
                        : 'bg-emerald-100 border-emerald-300 text-emerald-700'
                    }`}>
                      <Activity className="w-5 h-5 stroke-[2.2]" />
                    </div>
                    <div>
                      <div className={`font-bold text-sm flex items-center gap-2 ${
                        isDark ? 'text-white group-hover:text-emerald-300' : 'text-slate-900 group-hover:text-emerald-700'
                      }`}>
                        <span>Live Network Line Status</span>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.2 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                          isDark
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        }`}>
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          Live Sync
                        </span>
                      </div>
                      <div className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                        Corridor operational health, delay badges, and maintenance sectors
                      </div>
                    </div>
                  </div>
                  <ChevronRight className={`w-5 h-5 transition-transform group-hover:translate-x-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
                </button>

                {/* 3. GTFS Static Data & Hybrid Pipeline */}
                <button
                  id="btn-open-gtfs-registry"
                  onClick={() => setActiveTab('gtfs')}
                  className={`w-full p-4.5 flex items-center justify-between transition-colors text-left group cursor-pointer btn-tactile ${
                    isDark ? 'hover:bg-white/5' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <div className={`w-10 h-10 rounded-2xl border flex items-center justify-center shadow-inner ${
                      isDark
                        ? 'bg-blue-500/20 border-blue-500/30 text-blue-300'
                        : 'bg-blue-100 border-blue-300 text-blue-700'
                    }`}>
                      <Database className="w-5 h-5 stroke-[2.2]" />
                    </div>
                    <div>
                      <div className={`font-bold text-sm flex items-center gap-2 ${
                        isDark ? 'text-white group-hover:text-blue-300' : 'text-slate-900 group-hover:text-blue-700'
                      }`}>
                        <span>GTFS Static Data & Hybrid Pipeline</span>
                        <span className={`text-[10px] font-bold px-2 py-0.2 rounded-md border ${
                          isDark
                            ? 'bg-blue-500/20 text-blue-300 border-blue-500/30'
                            : 'bg-blue-100 text-blue-800 border-blue-300'
                        }`}>
                          lines.config.ts
                        </span>
                      </div>
                      <div className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                        Central lines registry, static feed tables & IUDX real-time telemetry engine
                      </div>
                    </div>
                  </div>
                  <ChevronRight className={`w-5 h-5 transition-transform group-hover:translate-x-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
                </button>
              </div>
            </div>

            {/* Crowdsourced Sensor Mesh widget */}
            <div className={`backdrop-blur-xl border rounded-3xl p-5 shadow-2xl relative overflow-hidden ${
              isDark
                ? 'bg-slate-900/70 border-white/15 text-white'
                : 'bg-white/95 border-slate-200 text-slate-900 shadow-md'
            }`}>
              <div className="absolute -right-8 -bottom-8 w-36 h-36 bg-purple-500/20 rounded-full blur-2xl pointer-events-none" />
              <div className="relative z-10 flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-3.5">
                  <div
                    className={`w-11 h-11 rounded-2xl border flex items-center justify-center shadow-inner ${
                      isBroadcasting
                        ? 'bg-emerald-500/20 border-emerald-500/30 text-emerald-400'
                        : isDark
                        ? 'bg-slate-800/80 border-white/10 text-slate-400'
                        : 'bg-slate-100 border-slate-300 text-slate-500'
                    }`}
                  >
                    <Radio className={`w-5 h-5 ${isBroadcasting ? 'animate-pulse' : ''}`} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className={`font-bold text-sm ${isDark ? 'text-white' : 'text-slate-900'}`}>Live Crowdsource Mesh</h3>
                      <span className={`text-[10px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                        ({activeRiders} on-train)
                      </span>
                    </div>
                    <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {isBroadcasting
                        ? `${activeRiders} verified rider currently broadcasting live telemetry on-board`
                        : '0 riders on-train • Broadcaster requires being on board a moving metro train'}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-[11px] font-bold border shadow-xs ${
                    isBroadcasting
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : isDark
                      ? 'bg-slate-800 text-slate-400 border-white/10'
                      : 'bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                >
                  {isBroadcasting ? 'Broadcasting Live' : 'Standby (Not on Train)'}
                </span>
              </div>
            </div>

            {/* Support Independent Development & Community Tips */}
            <div
              id="support-development-card"
              className={`backdrop-blur-xl border rounded-3xl p-5 sm:p-6 shadow-2xl relative overflow-hidden space-y-4 ${
                isDark
                  ? 'bg-slate-900/70 border-white/15 text-white'
                  : 'bg-white/95 border-slate-200 text-slate-900 shadow-md'
              }`}
            >
              <div className="absolute -right-8 -top-8 w-40 h-40 bg-purple-500/15 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute -left-8 -bottom-8 w-40 h-40 bg-amber-500/15 rounded-full blur-3xl pointer-events-none" />

              {/* Header */}
              <div className="relative z-10 flex items-start justify-between flex-wrap gap-2">
                <div className="flex items-center gap-3">
                  <div className={`w-11 h-11 rounded-2xl border flex items-center justify-center shadow-inner shrink-0 ${
                    isDark
                      ? 'bg-gradient-to-br from-pink-500/20 to-purple-500/20 border-pink-500/30 text-pink-300'
                      : 'bg-pink-100 border-pink-300 text-pink-600'
                  }`}>
                    <Heart className="w-5 h-5 fill-current animate-pulse" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className={`font-black text-base ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        Support Namma Transit
                      </h3>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                        isDark
                          ? 'bg-pink-500/20 text-pink-300 border-pink-500/40'
                          : 'bg-pink-100 text-pink-900 border-pink-300'
                      }`}>
                        Community Supported
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Contribution Links Grid */}
              <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {/* 1. Bondin Support */}
                <a
                  id="link-support-bondin"
                  href="https://bondin.io/bharathmm/support"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`p-4 rounded-2xl border transition-all duration-200 flex items-center justify-between group active:scale-[0.98] ${
                    isDark
                      ? 'bg-gradient-to-r from-purple-950/40 via-purple-900/30 to-indigo-950/40 hover:from-purple-900/60 hover:to-indigo-900/60 border-purple-500/40 hover:border-purple-400 text-white shadow-lg shadow-purple-950/30'
                      : 'bg-purple-50/90 hover:bg-purple-100/90 border-purple-300 hover:border-purple-400 text-slate-900 shadow-sm'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center border shadow-xs ${
                      isDark
                        ? 'bg-purple-600/30 border-purple-400/40 text-purple-300 group-hover:scale-110'
                        : 'bg-purple-600 text-white border-purple-600 group-hover:scale-110'
                    } transition-transform`}>
                      <Heart className="w-5 h-5" />
                    </div>
                    <div>
                      <div className={`font-black text-sm flex items-center gap-1.5 ${
                        isDark ? 'text-white group-hover:text-purple-200' : 'text-purple-950 group-hover:text-purple-900'
                      }`}>
                        <span>Support via Bondin</span>
                      </div>
                    </div>
                  </div>
                  <ExternalLink className={`w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${
                    isDark ? 'text-purple-300' : 'text-purple-700'
                  }`} />
                </a>

                {/* 2. Buy Me a Coffee */}
                <a
                  id="link-support-buymeacoffee"
                  href="https://buymeacoffee.com/bharathmm"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`p-4 rounded-2xl border transition-all duration-200 flex items-center justify-between group active:scale-[0.98] ${
                    isDark
                      ? 'bg-gradient-to-r from-amber-950/40 via-amber-900/30 to-orange-950/40 hover:from-amber-900/60 hover:to-orange-900/60 border-amber-500/40 hover:border-amber-400 text-white shadow-lg shadow-amber-950/30'
                      : 'bg-amber-50/90 hover:bg-amber-100/90 border-amber-300 hover:border-amber-400 text-slate-900 shadow-sm'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center border shadow-xs ${
                      isDark
                        ? 'bg-amber-500/30 border-amber-400/40 text-amber-300 group-hover:scale-110'
                        : 'bg-amber-500 text-slate-950 border-amber-500 group-hover:scale-110'
                    } transition-transform`}>
                      <Coffee className="w-5 h-5 font-bold" />
                    </div>
                    <div>
                      <div className={`font-black text-sm flex items-center gap-1.5 ${
                        isDark ? 'text-white group-hover:text-amber-200' : 'text-amber-950 group-hover:text-amber-900'
                      }`}>
                        <span>Buy Me a Coffee</span>
                      </div>
                    </div>
                  </div>
                  <ExternalLink className={`w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${
                    isDark ? 'text-amber-300' : 'text-amber-800'
                  }`} />
                </a>
              </div>
            </div>

            {/* App Footer */}
            <div className={`text-center py-3 space-y-1 text-xs ${
              isDark ? 'text-slate-500' : 'text-slate-400'
            }`}>
              <div className="font-bold">Namma Transit • Bengaluru Metro Companion</div>
              <div className="text-[11px]">Real-time crowdsourced & GTFS hybrid transit telemetry • 100% Ad-Free</div>
            </div>
          </div>
        )}

        {/* ===================== SUB-VIEW: LIVE NETWORK LINE STATUS ===================== */}
        {activeTab === 'network-status' && (
          <div className="space-y-4">
            <button
              onClick={() => setActiveTab('options')}
              className={`text-xs font-bold flex items-center gap-1 mb-1 cursor-pointer transition-colors ${
                isDark ? 'text-purple-400 hover:text-purple-300' : 'text-purple-700 hover:text-purple-900'
              }`}
            >
              ← Back to More & Tools
            </button>

            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h2 className={`text-lg font-black flex items-center gap-2 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  <Activity className={`w-5 h-5 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
                  <span>Live Network Line Status</span>
                </h2>
                <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Real-time operational health, delay badges, and maintenance sectors
                </p>
              </div>

              <button
                id="btn-refresh-status"
                onClick={handleManualRefresh}
                disabled={isRefreshing}
                className={`p-2.5 rounded-2xl border shadow-lg backdrop-blur-xl transition-all cursor-pointer ${
                  isDark
                    ? 'bg-slate-800/60 hover:bg-slate-700/70 text-slate-300 hover:text-white border-white/10'
                    : 'bg-white/90 hover:bg-slate-100 text-slate-700 hover:text-slate-900 border-slate-300 shadow-sm'
                }`}
                title="Refresh Live Status"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-purple-400' : ''}`} />
              </button>
            </div>

            {/* Live Network Lines Status Cards */}
            <div className="space-y-3">
              {networkLines.map((line) => {
                const hasDelay = announcements.some((a) => a.lineId === line.id && a.type === 'delay');
                const hasMaint = announcements.some((a) => a.lineId === line.id && a.type === 'maintenance');
                const isUpcoming = line.status === 'upcoming';

                return (
                  <div
                    key={line.id}
                    id={`status-card-${line.id}`}
                    className={`relative rounded-2xl p-4 sm:p-5 shadow-xl border overflow-hidden flex items-center justify-between transition-all ${
                      isDark
                        ? isUpcoming
                          ? 'bg-slate-900/30 backdrop-blur-md border-white/5 opacity-80'
                          : 'bg-slate-900/50 backdrop-blur-lg border-white/10 hover:border-white/20'
                        : isUpcoming
                        ? 'bg-slate-50 border-slate-200 opacity-85 shadow-sm'
                        : 'bg-white border-slate-200 hover:border-slate-300 shadow-sm'
                    }`}
                  >
                    <div
                      className="absolute left-0 top-0 bottom-0 w-2 shadow-lg"
                      style={{
                        backgroundColor: isUpcoming ? `${line.color}80` : line.color,
                        boxShadow: isUpcoming ? 'none' : `0 0 14px ${line.color}`,
                      }}
                    />

                    <div className="flex items-center gap-4 pl-3">
                      <div
                        className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-inner border"
                        style={{
                          backgroundColor: `${line.color}25`,
                          borderColor: `${line.color}50`,
                          color: line.accentColor || line.color,
                        }}
                      >
                        <Train className="w-6 h-6 stroke-[2.2]" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className={`text-lg font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>{line.name}</h3>
                          {isUpcoming ? (
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider border shadow-xs ${
                              isDark ? 'bg-slate-800 text-slate-400 border-white/10' : 'bg-slate-100 text-slate-600 border-slate-300'
                            }`}>
                              NOT OPERATIONAL • UPCOMING
                            </span>
                          ) : (
                            <>
                              {hasDelay && (
                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider border shadow-xs ${
                                  isDark ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' : 'bg-amber-100 text-amber-900 border-amber-300'
                                }`}>
                                  REGULATED
                                </span>
                              )}
                              {hasMaint && (
                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider border shadow-xs ${
                                  isDark ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' : 'bg-amber-100 text-amber-900 border-amber-300'
                                }`}>
                                  MAINTENANCE
                                </span>
                              )}
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs font-semibold mt-0.5">
                          {isUpcoming ? (
                            <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
                              {line.serviceStartDate
                                ? `Opening target: ${new Date(line.serviceStartDate).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })} • Phase 2/3`
                                : 'Under construction • Commercial trials pending'}
                            </span>
                          ) : hasDelay ? (
                            <>
                              <AlertTriangle className={`w-4 h-4 shrink-0 ${isDark ? 'text-amber-400' : 'text-amber-600'}`} />
                              <span className={isDark ? 'text-amber-400' : 'text-amber-700'}>Headway adjustment active</span>
                            </>
                          ) : hasMaint ? (
                            <>
                              <Wrench className={`w-4 h-4 shrink-0 ${isDark ? 'text-amber-400' : 'text-amber-600'}`} />
                              <span className={isDark ? 'text-amber-300' : 'text-amber-700'}>Scheduled maintenance sector</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className={`w-4 h-4 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
                              <span className={isDark ? 'text-emerald-400' : 'text-emerald-700'}>Operational • Regular headway ({line.headwaysMinutes.peak} min peak)</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right hidden sm:block">
                      <div className={`text-xs font-bold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                        {isUpcoming ? 'Phase 2/3 Project' : `${line.headwaysMinutes.peak} min Headway`}
                      </div>
                      <div className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                        {line.termini.startName} ⇄ {line.termini.endName}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ===================== SUB-VIEW: FIRST & LAST TRAIN TIMINGS (TWO-WAY BIDIRECTIONAL) ===================== */}
        {activeTab === 'timings' && (
          <div className="space-y-5">
            <button
              onClick={() => setActiveTab('options')}
              className={`text-xs font-bold flex items-center gap-1 mb-1 cursor-pointer transition-colors ${
                isDark ? 'text-purple-400 hover:text-purple-300' : 'text-purple-700 hover:text-purple-900'
              }`}
            >
              ← Back to More & Tools
            </button>

            {/* Interactive Day of the Week Filter */}
            <div className={`backdrop-blur-xl rounded-3xl p-4 sm:p-5 shadow-xl border space-y-3 ${
              isDark ? 'bg-slate-900/60 border-white/10' : 'bg-white/90 border-slate-200 shadow-sm'
            }`}>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Calendar className={`w-4 h-4 ${isDark ? 'text-purple-400' : 'text-purple-700'}`} />
                  <h3 className={`font-black text-sm ${isDark ? 'text-white' : 'text-slate-900'}`}>Select Day Schedule:</h3>
                </div>
                <span className={`text-xs font-medium ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  Current Day: <strong className={isDark ? 'text-white' : 'text-slate-900'}>{currentDayName}</strong>
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  onClick={() => setSelectedDayFilter('auto')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition-all border flex items-center justify-center gap-1.5 cursor-pointer ${
                    selectedDayFilter === 'auto'
                      ? 'bg-purple-600 text-white font-black border-purple-500 shadow-md shadow-purple-600/30'
                      : isDark
                      ? 'bg-slate-800/80 text-slate-300 border-white/10 hover:bg-slate-800 hover:text-white'
                      : 'bg-white text-slate-900 font-bold border-slate-300 hover:bg-slate-50 hover:text-black shadow-xs'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Today ({currentDayName.slice(0, 3)})</span>
                </button>

                <button
                  onClick={() => setSelectedDayFilter('weekday')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition-all border flex items-center justify-center gap-1.5 cursor-pointer ${
                    selectedDayFilter === 'weekday'
                      ? 'bg-purple-600 text-white font-black border-purple-500 shadow-md shadow-purple-600/30'
                      : isDark
                      ? 'bg-slate-800/80 text-slate-300 border-white/10 hover:bg-slate-800 hover:text-white'
                      : 'bg-white text-slate-900 font-bold border-slate-300 hover:bg-slate-50 hover:text-black shadow-xs'
                  }`}
                >
                  <span>Mon - Fri (Weekdays)</span>
                </button>

                <button
                  onClick={() => setSelectedDayFilter('saturday')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition-all border flex items-center justify-center gap-1.5 cursor-pointer ${
                    selectedDayFilter === 'saturday'
                      ? 'bg-purple-600 text-white font-black border-purple-500 shadow-md shadow-purple-600/30'
                      : isDark
                      ? 'bg-slate-800/80 text-slate-300 border-white/10 hover:bg-slate-800 hover:text-white'
                      : 'bg-white text-slate-900 font-bold border-slate-300 hover:bg-slate-50 hover:text-black shadow-xs'
                  }`}
                >
                  <span>Saturday</span>
                </button>

                <button
                  onClick={() => setSelectedDayFilter('sunday')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition-all border flex items-center justify-center gap-1.5 cursor-pointer ${
                    selectedDayFilter === 'sunday'
                      ? 'bg-purple-600 text-white font-black border-purple-500 shadow-md shadow-purple-600/30'
                      : isDark
                      ? 'bg-slate-800/80 text-slate-300 border-white/10 hover:bg-slate-800 hover:text-white'
                      : 'bg-white text-slate-900 font-bold border-slate-300 hover:bg-slate-50 hover:text-black shadow-xs'
                  }`}
                >
                  <span>Sunday & Holidays</span>
                </button>
              </div>

              {/* Day Alert Banner */}
              <div
                className={`p-3.5 rounded-2xl text-xs flex items-start gap-2.5 border ${
                  isSunday
                    ? isDark
                      ? 'bg-amber-950/40 border-amber-500/40 text-amber-200'
                      : 'bg-amber-50 border-amber-300 text-amber-950'
                    : isDark
                    ? 'bg-slate-800/70 border-white/10 text-slate-300'
                    : 'bg-slate-100 border-slate-200 text-slate-800'
                }`}
              >
                <Info className={`w-4 h-4 shrink-0 mt-0.5 ${isSunday ? 'text-amber-500' : 'text-purple-600'}`} />
                <div>
                  <div className={`font-extrabold ${isSunday ? (isDark ? 'text-amber-200' : 'text-amber-950') : (isDark ? 'text-white' : 'text-slate-900')}`}>
                    {timingsService.getDayLabel(effectiveDayType)}
                  </div>
                  <p className="mt-0.5 leading-relaxed font-medium">
                    {isSunday
                      ? '⚠️ On Sundays & General Holidays, commercial revenue operations commence at 07:00 AM across all corridors (2 hours later than weekdays). Final connecting trains at Majestic depart at 11:35 PM.'
                      : 'Standard passenger operations commence at 05:00 AM from starting stations (05:30 AM on Yellow Line). Final guaranteed cross-platform transfer at Majestic departs at 11:35 PM.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Line Filter & Header */}
            <div className="space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h2 className={`text-base font-black flex items-center gap-2 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    <ArrowLeftRight className={`w-4 h-4 ${isDark ? 'text-purple-400' : 'text-purple-600'}`} />
                    <span>Two-Way Corridor First & Last Departures</span>
                  </h2>
                  <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    Exact departure schedules from both starting endpoints for each corridor
                  </p>
                </div>

                <div className={`flex items-center gap-1.5 p-1 rounded-xl border ${
                  isDark ? 'bg-slate-900/80 border-white/10' : 'bg-slate-200/90 border-slate-300'
                }`}>
                  <button
                    onClick={() => setCorridorLineFilter('all')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      corridorLineFilter === 'all'
                        ? 'bg-purple-600 text-white font-black shadow-xs'
                        : isDark
                        ? 'text-slate-400 hover:text-white'
                        : 'text-slate-800 hover:text-black font-extrabold'
                    }`}
                  >
                    All Lines ({allLinesTimings.length})
                  </button>
                  <button
                    onClick={() => setCorridorLineFilter('operational')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      corridorLineFilter === 'operational'
                        ? 'bg-purple-600 text-white font-black shadow-xs'
                        : isDark
                        ? 'text-slate-400 hover:text-white'
                        : 'text-slate-800 hover:text-black font-extrabold'
                    }`}
                  >
                    Operational ({getOperationalLines().length})
                  </button>
                  <button
                    onClick={() => setCorridorLineFilter('upcoming')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      corridorLineFilter === 'upcoming'
                        ? 'bg-purple-600 text-white font-black shadow-xs'
                        : isDark
                        ? 'text-slate-400 hover:text-white'
                        : 'text-slate-800 hover:text-black font-extrabold'
                    }`}
                  >
                    Upcoming ({Object.values(LINES_CONFIG).length - getOperationalLines().length})
                  </button>
                </div>
              </div>

              {/* Line-by-Line Two-Way Operating Schedules */}
              {filteredCorridorTimings.map((lineData) => (
                <div
                  key={lineData.lineId}
                  className={`backdrop-blur-xl rounded-3xl p-5 shadow-xl border space-y-4 overflow-hidden relative ${
                    isDark ? 'bg-slate-900/60 border-white/10' : 'bg-white border-slate-200 shadow-sm'
                  }`}
                >
                  {/* Top Accent Color Bar */}
                  <div
                    className="absolute top-0 left-0 right-0 h-1.5"
                    style={{ backgroundColor: lineData.color }}
                  />

                  {/* Header */}
                  <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-3.5 h-3.5 rounded-full shadow-md"
                        style={{ backgroundColor: lineData.color, boxShadow: `0 0 10px ${lineData.color}` }}
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className={`text-base sm:text-lg font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            {lineData.lineName}
                          </h3>
                          {lineData.status === 'upcoming' && (
                            <span className={`text-[10px] font-bold uppercase px-2 py-0.2 rounded-full border ${
                              isDark
                                ? 'bg-pink-500/20 text-pink-300 border-pink-500/30'
                                : 'bg-pink-100 text-pink-900 border-pink-300'
                            }`}>
                              NOT OPERATIONAL (UPCOMING)
                            </span>
                          )}
                        </div>
                        <div className={`text-xs font-medium ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                          {lineData.startTerminus} ⇄ {lineData.endTerminus} ({lineData.kannadaName})
                        </div>
                      </div>
                    </div>

                    <span className={`px-3 py-1 rounded-full text-xs font-black border ${
                      isDark ? 'bg-white/10 text-white border-white/15' : 'bg-slate-100 text-slate-900 border-slate-300'
                    }`}>
                      {lineData.serviceWindowText}
                    </span>
                  </div>

                  {/* If line is upcoming / not operational */}
                  {lineData.status === 'upcoming' ? (
                    <div className={`p-4 rounded-2xl border space-y-2 ${
                      isDark ? 'bg-slate-950/60 border-white/10' : 'bg-slate-50 border-slate-200'
                    }`}>
                      <div className="flex items-center gap-2">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                          isDark ? 'bg-slate-800 text-slate-300 border-white/15' : 'bg-slate-200 text-slate-700 border-slate-300'
                        }`}>
                          Under Construction
                        </span>
                        <span className={`text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-800'}`}>
                          {lineData.startTerminus} ⇄ {lineData.endTerminus}
                        </span>
                      </div>
                      <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                        Commercial revenue operations have not started on this corridor. Directional departure timetables and stop-by-stop metrics will automatically activate as soon as BMRCL publishes operational GTFS revenue feed data.
                      </p>
                    </div>
                  ) : (
                    /* Operational Lines: Render Both Sides / Directions */
                    <div className="space-y-3 pt-1">
                      {lineData.directions.map((dir, dIdx) => (
                        <div
                          key={dir.directionId}
                          className={`rounded-2xl p-4 border space-y-2.5 relative overflow-hidden ${
                            isDark ? 'bg-slate-950/70 border-white/10' : 'bg-slate-50/90 border-slate-200'
                          }`}
                        >
                          {/* Side Header */}
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase text-white tracking-wider"
                                style={{ backgroundColor: lineData.color }}
                              >
                                Side {dIdx === 0 ? 'A' : 'B'}
                              </span>
                              <span className={`text-sm font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                {dir.directionName}
                              </span>
                            </div>
                            <span className={`text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                              Starting from <strong className={isDark ? 'text-white' : 'text-slate-900'}>{dir.originStationName}</strong>
                            </span>
                          </div>

                          {/* 4 Timing Grid Cards for this Direction */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            {/* 1. First Train from Origin */}
                            <div className={`p-3 rounded-xl border space-y-0.5 ${
                              isDark ? 'bg-slate-900/80 border-white/5' : 'bg-white border-slate-200 shadow-xs'
                            }`}>
                              <div className={`text-[10px] font-extrabold uppercase tracking-wider truncate ${
                                isDark ? 'text-slate-400' : 'text-slate-700'
                              }`}>
                                First from {dir.originStationName}
                              </div>
                              <div className={`text-sm font-black ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                                {dir.firstTrainFromOrigin}
                              </div>
                              <div className={`text-[10px] truncate ${isDark ? 'text-slate-500' : 'text-slate-600 font-medium'}`}>
                                Origin Departure
                              </div>
                            </div>

                            {/* 2. First Train at Interchange */}
                            <div className={`p-3 rounded-xl border space-y-0.5 ${
                              isDark ? 'bg-slate-900/80 border-white/5' : 'bg-white border-slate-200 shadow-xs'
                            }`}>
                              <div className={`text-[10px] font-extrabold uppercase tracking-wider truncate ${
                                isDark ? 'text-slate-400' : 'text-slate-700'
                              }`}>
                                First at {dir.interchangeName}
                              </div>
                              <div className={`text-sm font-black ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                                {dir.firstTrainInterchange}
                              </div>
                              <div className={`text-[10px] truncate ${isDark ? 'text-slate-500' : 'text-slate-600 font-medium'}`}>
                                Interchange Hub
                              </div>
                            </div>

                            {/* 3. Last Train from Origin */}
                            <div className={`p-3 rounded-xl border space-y-0.5 ${
                              isDark ? 'bg-slate-900/80 border-white/5' : 'bg-white border-slate-200 shadow-xs'
                            }`}>
                              <div className={`text-[10px] font-extrabold uppercase tracking-wider truncate ${
                                isDark ? 'text-slate-400' : 'text-slate-700'
                              }`}>
                                Last from {dir.originStationName}
                              </div>
                              <div className={`text-sm font-black ${isDark ? 'text-purple-300' : 'text-purple-900'}`}>
                                {dir.lastTrainFromOrigin}
                              </div>
                              <div className={`text-[10px] truncate ${isDark ? 'text-slate-500' : 'text-slate-600 font-medium'}`}>
                                Final Departure
                              </div>
                            </div>

                            {/* 4. Last Train at Interchange */}
                            <div className={`p-3 rounded-xl border space-y-0.5 ${
                              isDark ? 'bg-slate-900/80 border-white/5' : 'bg-white border-slate-200 shadow-xs'
                            }`}>
                              <div className={`text-[10px] font-extrabold uppercase tracking-wider truncate ${
                                isDark ? 'text-slate-400' : 'text-slate-700'
                              }`}>
                                Last at {dir.interchangeName}
                              </div>
                              <div className={`text-sm font-black ${isDark ? 'text-purple-300' : 'text-purple-900'}`}>
                                {dir.lastTrainInterchange}
                              </div>
                              <div className={`text-[10px] truncate ${isDark ? 'text-slate-500' : 'text-slate-600 font-medium'}`}>
                                Connecting Departure
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Frequencies Strip */}
                  <div className={`p-3 rounded-2xl border flex items-center justify-between flex-wrap gap-2 text-xs ${
                    isDark ? 'bg-slate-800/50 border-white/10' : 'bg-slate-100 border-slate-200'
                  }`}>
                    <div className="flex items-center gap-4 flex-wrap">
                      <div>
                        <span className={`text-[10px] uppercase font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Peak Rush: </span>
                        <span className={`font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>{lineData.peakHeadway}</span>
                      </div>
                      <div>
                        <span className={`text-[10px] uppercase font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Regular: </span>
                        <span className={`font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>{lineData.nonPeakHeadway}</span>
                      </div>
                      <div>
                        <span className={`text-[10px] uppercase font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Night: </span>
                        <span className={`font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>{lineData.nightHeadway}</span>
                      </div>
                    </div>
                    {lineData.notes && (
                      <div className={`text-[11px] italic ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                        {lineData.notes}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Station Timing Estimator Tool */}
            <div className={`backdrop-blur-xl rounded-3xl p-5 shadow-xl border space-y-4 ${
              isDark ? 'bg-slate-900/60 border-white/10' : 'bg-white/90 border-slate-200 shadow-sm'
            }`}>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className={`text-base font-black flex items-center gap-2 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    <MapPin className={`w-4 h-4 ${isDark ? 'text-cyan-400' : 'text-cyan-600'}`} />
                    <span>Station-Specific First & Last Departures</span>
                  </h3>
                  <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    Select any station to check computed departures for {timingsService.getDayLabel(effectiveDayType)}
                  </p>
                </div>

                <select
                  value={stationTimingId}
                  onChange={(e) => setStationTimingId(e.target.value)}
                  className={`text-xs font-bold px-3 py-2 rounded-xl border outline-none cursor-pointer ${
                    isDark
                      ? 'bg-slate-800 text-white border-white/15'
                      : 'bg-white text-slate-900 border-slate-300 shadow-xs'
                  }`}
                >
                  {Object.values(STATIONS)
                    .filter((stn) => isStationOperational(stn.id))
                    .map((stn) => (
                      <option key={stn.id} value={stn.id}>
                        {stn.name}
                      </option>
                    ))}
                </select>
              </div>

              {/* Station Direction Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {stationDayTimings.directions.map((dir, idx) => (
                  <div
                    key={`${dir.lineId}_${idx}`}
                    className={`p-4 rounded-2xl border space-y-2 relative overflow-hidden ${
                      isDark ? 'bg-slate-950/60 border-white/10' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div
                      className="absolute left-0 top-0 bottom-0 w-1.5"
                      style={{ backgroundColor: dir.lineColor }}
                    />
                    <div className="pl-1.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className={`text-xs font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>{dir.directionName}</span>
                          <div className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Starting from {dir.originStationName}</div>
                        </div>
                        <span
                          className="text-[10px] font-extrabold uppercase px-2 py-0.2 rounded-md text-white border border-white/20"
                          style={{ backgroundColor: dir.lineColor }}
                        >
                          {dir.lineName}
                        </span>
                      </div>

                      <div className={`grid grid-cols-2 gap-2 mt-2 pt-2 border-t text-xs ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
                        <div>
                          <div className={`text-[10px] font-bold uppercase ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>First Train</div>
                          <div className={`font-extrabold text-sm mt-0.5 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>{dir.firstTrain}</div>
                        </div>
                        <div>
                          <div className={`text-[10px] font-bold uppercase ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Last Train</div>
                          <div className={`font-extrabold text-sm mt-0.5 ${isDark ? 'text-purple-300' : 'text-purple-800'}`}>{dir.lastTrain}</div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ===================== SUB-VIEW: GTFS STATIC DATA & HYBRID PIPELINE ===================== */}
        {activeTab === 'gtfs' && (
          <div className="space-y-5">
            <button
              onClick={() => setActiveTab('options')}
              className={`text-xs font-bold flex items-center gap-1 mb-2 cursor-pointer transition-colors ${
                isDark ? 'text-purple-400 hover:text-purple-300' : 'text-purple-700 hover:text-purple-900'
              }`}
            >
              ← Back to More & Tools
            </button>

            {/* Compliance Header */}
            <div className={`backdrop-blur-lg rounded-3xl p-5 shadow-xl border space-y-4 ${
              isDark ? 'bg-slate-900/50 border-white/10' : 'bg-white border-slate-200 shadow-sm'
            }`}>
              <div className={`flex items-center gap-2 text-xs font-bold p-3 rounded-2xl border ${
                isDark
                  ? 'text-emerald-300 bg-emerald-500/20 border-emerald-500/30'
                  : 'text-emerald-900 bg-emerald-50 border-emerald-300'
              }`}>
                <ShieldCheck className={`w-5 h-5 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
                <span>Single Central Registry Compliance: PASSED (lines.config.ts)</span>
              </div>

              <h2 className={`text-lg font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>GTFS Static Tables Ingested</h2>

              <div className="space-y-2.5 text-xs">
                <div className={`p-3 backdrop-blur-md rounded-xl border font-mono ${
                  isDark ? 'bg-slate-800/60 border-white/10' : 'bg-slate-50 border-slate-200'
                }`}>
                  <div className={`font-bold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>routes.txt</div>
                  <div className={`text-[11px] mt-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {Object.values(LINES_CONFIG).length} registered lines ({getOperationalLines().length} operational, {Object.values(LINES_CONFIG).length - getOperationalLines().length} upcoming)
                  </div>
                </div>

                <div className={`p-3 backdrop-blur-md rounded-xl border font-mono ${
                  isDark ? 'bg-slate-800/60 border-white/10' : 'bg-slate-50 border-slate-200'
                }`}>
                  <div className={`font-bold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>stops.txt</div>
                  <div className={`text-[11px] mt-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {Object.keys(STATIONS).length} stations with lat/lon, Kannada names & platform geometry
                  </div>
                </div>

                <div className={`p-3 backdrop-blur-md rounded-xl border font-mono ${
                  isDark ? 'bg-slate-800/60 border-white/10' : 'bg-slate-50 border-slate-200'
                }`}>
                  <div className={`font-bold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>trips.txt & stop_times.txt</div>
                  <div className={`text-[11px] mt-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    Full routes & short-turn trips (e.g. terminating at Mysuru Rd & Yeshwantpur)
                  </div>
                </div>

                <div className={`p-3 backdrop-blur-md rounded-xl border font-mono ${
                  isDark ? 'bg-slate-800/60 border-white/10' : 'bg-slate-50 border-slate-200'
                }`}>
                  <div className={`font-bold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>shapes.txt</div>
                  <div className={`text-[11px] mt-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    Polylines for map animation and snap-to-track interpolation
                  </div>
                </div>
              </div>
            </div>

            {/* GTFS DATA PIPELINE & HYBRID ENGINE MONITOR CARD */}
            <div
              id="gtfs-pipeline-card"
              className={`backdrop-blur-xl border rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 relative overflow-hidden ${
                isDark ? 'bg-slate-900/70 border-white/15' : 'bg-white border-slate-200 shadow-sm'
              }`}
            >
              <div className="flex items-start justify-between flex-wrap gap-2">
                <div className="flex items-center gap-3">
                  <div className={`w-11 h-11 rounded-2xl border flex items-center justify-center shadow-inner ${
                    isDark
                      ? 'bg-indigo-500/20 border-indigo-500/30 text-indigo-300'
                      : 'bg-indigo-100 border-indigo-300 text-indigo-700'
                  }`}>
                    <Database className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className={`font-extrabold text-base ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        GTFS Hybrid Data Pipeline
                      </h3>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                          feedState.status === 'connected'
                            ? isDark
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                              : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                            : isDark
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            : 'bg-amber-100 text-amber-900 border-amber-300'
                        }`}
                      >
                        {feedState.status === 'connected' ? 'Live RT Stream Active' : 'Static Baseline Fallback'}
                      </span>
                    </div>
                    <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      Static schedule baseline layered with real-time IUDX telemetry & trip delays
                    </p>
                  </div>
                </div>

                {/* Downtime Simulation Switch Button */}
                <button
                  id="btn-toggle-gtfs-downtime"
                  onClick={handleToggleDowntime}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all border flex items-center gap-1.5 active:scale-95 shadow-sm cursor-pointer ${
                    feedState.isSimulatedDowntime
                      ? isDark
                        ? 'bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-200 border-emerald-500/40'
                        : 'bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border-emerald-300'
                      : isDark
                      ? 'bg-amber-600/30 hover:bg-amber-600/50 text-amber-200 border-amber-500/40'
                      : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300'
                  }`}
                >
                  {feedState.isSimulatedDowntime ? (
                    <>
                      <Zap className={`w-3.5 h-3.5 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`} />
                      <span>Restore Live Feed</span>
                    </>
                  ) : (
                    <>
                      <WifiOff className={`w-3.5 h-3.5 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
                      <span>Simulate RT Downtime</span>
                    </>
                  )}
                </button>
              </div>

              {/* 2-Column Metrics: GTFS Static Baseline & GTFS Realtime Stream */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
                {/* Left: GTFS Static Baseline */}
                <div className={`rounded-2xl p-4 border space-y-2.5 ${
                  isDark ? 'bg-slate-950/60 border-white/10' : 'bg-slate-50 border-slate-200'
                }`}>
                  <div className="flex items-center justify-between">
                    <div className={`flex items-center gap-1.5 font-bold text-xs ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                      <FileCheck className={`w-4 h-4 ${isDark ? 'text-purple-400' : 'text-purple-600'}`} />
                      <span>1. GTFS Static Baseline</span>
                    </div>
                    <button
                      onClick={handleCheckStaticUpdates}
                      disabled={isCheckingStatic}
                      className={`text-[10px] font-bold flex items-center gap-1 px-2 py-0.5 rounded-md border transition-all cursor-pointer ${
                        isDark
                          ? 'text-purple-300 hover:text-purple-200 bg-purple-500/20 border-purple-500/30'
                          : 'text-purple-800 hover:text-purple-950 bg-purple-100 border-purple-300'
                      }`}
                    >
                      <RefreshCw className={`w-3 h-3 ${isCheckingStatic ? 'animate-spin' : ''}`} />
                      <span>Check Checksum</span>
                    </button>
                  </div>

                  <div className={`text-[11px] space-y-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    <div className="flex justify-between">
                      <span className={`font-medium ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Release Version:</span>
                      <span className={`font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>{staticMeta.version}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className={`font-medium ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>MD5 Checksum:</span>
                      <span className={`font-mono ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>{staticMeta.checksum.slice(0, 14)}...</span>
                    </div>
                    <div className="flex justify-between">
                      <span className={`font-medium ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Dataset Scope:</span>
                      <span className={`font-bold ${isDark ? 'text-slate-200' : 'text-slate-900'}`}>{staticMeta.totalStops} Stops • {staticMeta.totalTrips} Trips</span>
                    </div>
                    <div className="flex justify-between">
                      <span className={`font-medium ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Validation Strategy:</span>
                      <span className={`font-semibold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>Weekly Checksum (Zero Hard Refreshes)</span>
                    </div>
                  </div>

                  {staticCheckMessage && (
                    <div className={`mt-2 p-2 rounded-xl border text-[10px] ${
                      isDark
                        ? 'bg-purple-950/60 border-purple-500/40 text-purple-200'
                        : 'bg-purple-50 border-purple-300 text-purple-900'
                    }`}>
                      {staticCheckMessage}
                    </div>
                  )}
                </div>

                {/* Right: GTFS Realtime Stream */}
                <div className={`rounded-2xl p-4 border space-y-2.5 ${
                  isDark ? 'bg-slate-950/60 border-white/10' : 'bg-slate-50 border-slate-200'
                }`}>
                  <div className="flex items-center justify-between">
                    <div className={`flex items-center gap-1.5 font-bold text-xs ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                      <Activity className={`w-4 h-4 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
                      <span>2. GTFS Realtime (IUDX Stream)</span>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                        feedState.status === 'connected'
                          ? isDark
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                            : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                          : isDark
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                          : 'bg-amber-100 text-amber-900 border-amber-300'
                      }`}
                    >
                      {feedState.status === 'connected' ? 'Connected' : 'Offline / Fallback'}
                    </span>
                  </div>

                  <div className={`text-[11px] space-y-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    <div className="flex justify-between">
                      <span className={`font-medium ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Data Provider:</span>
                      <span className={`font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>{feedState.provider}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className={`font-medium ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Stream Interval:</span>
                      <span className={`font-mono font-bold ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>15s Poller (Sync in {feedState.nextPollCountdownSeconds}s)</span>
                    </div>
                    <div className="flex justify-between">
                      <span className={`font-medium ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Stream Latency:</span>
                      <span className={`font-mono ${isDark ? 'text-slate-200' : 'text-slate-900'}`}>{feedState.latencyMs} ms</span>
                    </div>
                    <div className="flex justify-between">
                      <span className={`font-medium ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Active Realtime Trains:</span>
                      <span className={`font-mono font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>{feedState.activeVehiclesCount} Live Vehicles</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Hybrid Matcher Pipeline Explanatory Banner */}
              <div className={`border rounded-2xl p-3 flex items-center justify-between flex-wrap gap-2 text-xs ${
                isDark ? 'bg-purple-950/20 border-purple-500/30' : 'bg-purple-50 border-purple-200'
              }`}>
                <div className={`flex items-center gap-2 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  <Layers className={`w-4 h-4 shrink-0 ${isDark ? 'text-purple-400' : 'text-purple-600'}`} />
                  <span>
                    <span className={`font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Hybrid Match Logic:</span> Correlating <code className={`font-mono ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>trip_id</code> and <code className={`font-mono ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>stop_id</code> to apply delays (<code className={`font-mono ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>+delay_seconds</code>) to static baseline timetables.
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ===================== MODAL: ADD FREQUENT STATION ===================== */}
      {isAddStationOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
          <div className={`border rounded-3xl max-w-md w-full p-5 shadow-2xl space-y-4 max-h-[85vh] flex flex-col ${
            isDark ? 'bg-slate-900 border-white/15' : 'bg-white border-slate-200'
          }`}>
            <div className="flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <MapPin className={`w-5 h-5 ${isDark ? 'text-cyan-400' : 'text-cyan-600'}`} />
                <h3 className={`text-lg font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Add Frequent Station</h3>
              </div>
              <button
                onClick={() => {
                  setIsAddStationOpen(false);
                  setStationSearchQuery('');
                }}
                className={`p-1.5 rounded-full cursor-pointer ${
                  isDark ? 'text-slate-400 hover:text-white hover:bg-white/10' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Search Input */}
            <div className="relative shrink-0">
              <Search className={`absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
              <input
                type="text"
                value={stationSearchQuery}
                onChange={(e) => setStationSearchQuery(e.target.value)}
                placeholder="Search station name, Kannada, or line..."
                className={`w-full pl-10 pr-4 py-2.5 border rounded-2xl text-xs focus:outline-none focus:border-cyan-400/50 ${
                  isDark
                    ? 'bg-slate-800/80 border-white/10 text-white placeholder-slate-400'
                    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-500'
                }`}
                autoFocus
              />
            </div>

            {/* Station List */}
            <div className={`overflow-y-auto flex-1 space-y-1.5 pr-1 divide-y ${isDark ? 'divide-white/5' : 'divide-slate-100'}`}>
              {filteredAvailableStations.length === 0 ? (
                <div className={`p-6 text-center text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  No matching stations found.
                </div>
              ) : (
                filteredAvailableStations.map((stn) => {
                  const primaryLineId = stn.lines[0] || 'purple';
                  const line = LINES_CONFIG[primaryLineId] || LINES_CONFIG.purple;
                  return (
                    <button
                      key={stn.id}
                      onClick={() => handleAddFrequentStation(stn.id)}
                      className={`w-full pt-2 pb-2 px-3 rounded-xl flex items-center justify-between text-left transition-colors cursor-pointer group ${
                        isDark ? 'hover:bg-white/10' : 'hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: line.color, boxShadow: `0 0 6px ${line.color}` }}
                        />
                        <div>
                          <div className={`text-xs font-bold ${isDark ? 'text-white group-hover:text-cyan-300' : 'text-slate-900 group-hover:text-cyan-700'}`}>
                            {stn.name}
                          </div>
                          <div className={`text-[10px] font-kannada ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            {stn.kannadaName} • {line.name}
                          </div>
                        </div>
                      </div>
                      <Plus className={`w-4 h-4 ${isDark ? 'text-slate-400 group-hover:text-cyan-400' : 'text-slate-500 group-hover:text-cyan-600'}`} />
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
