import React, { useState, useEffect, useMemo } from 'react';
import {
  Train,
  Clock,
  MapPin,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Calendar,
  Layers,
  ArrowRight,
  AlertCircle,
  WifiOff,
  LocateFixed,
  Plus,
} from 'lucide-react';

import { STATIONS } from '../data/gtfsData';
import { LINES_CONFIG, getLineColor, isStationOperational } from '../config/lines.config';
import { findRoutes } from '../services/routingEngine';
import { gtfsRealtimeService } from '../services/gtfsRealtimeService';
import { userLocationService } from '../services/userLocationService';
import { unifiedUpdatesService } from '../services/updates/unifiedUpdatesService';
import { selectedTrainStore } from '../services/selectedTrainStore';
import { GlassStationSelect } from './GlassStationSelect';
import { RouteOption, TrainDepartureOption, GTFSRealtimeFeedState, UserLocationState, AppSettings } from '../types';
import { settingsService } from '../services/settingsService';

interface RoutePlannerViewProps {
  initialOriginStationId?: string;
  initialDestStationId?: string;
  onSelectStation: (stationId: string) => void;
  onNavigateToSettings?: () => void;
  onSwitchToMap?: () => void;
  onStationChange?: (originId: string, destId: string) => void;
}

export const RoutePlannerView: React.FC<RoutePlannerViewProps> = ({
  initialOriginStationId = 'majestic',
  initialDestStationId = 'indiranagar',
  onSelectStation,
  onNavigateToSettings,
  onSwitchToMap,
  onStationChange,
}) => {
  const validOrigin = isStationOperational(initialOriginStationId) ? initialOriginStationId : 'majestic';
  const validDest = isStationOperational(initialDestStationId) && initialDestStationId !== validOrigin ? initialDestStationId : (validOrigin === 'indiranagar' ? 'majestic' : 'indiranagar');

  const [originId, setOriginId] = useState<string>(validOrigin);
  const [destinationId, setDestinationId] = useState<string>(validDest);

  const changeOrigin = (newOrigin: string) => {
    if (!newOrigin || newOrigin === originId) return;
    setOriginId(newOrigin);
    try {
      localStorage.setItem('namma_planned_origin', newOrigin);
    } catch {}
    onStationChange?.(newOrigin, destinationId);
  };

  const changeDestination = (newDest: string) => {
    if (!newDest || newDest === destinationId) return;
    setDestinationId(newDest);
    try {
      localStorage.setItem('namma_planned_dest', newDest);
    } catch {}
    onStationChange?.(originId, newDest);
  };

  const changeBothStations = (newOrigin: string, newDest: string) => {
    setOriginId(newOrigin);
    setDestinationId(newDest);
    try {
      localStorage.setItem('namma_planned_origin', newOrigin);
      localStorage.setItem('namma_planned_dest', newDest);
    } catch {}
    onStationChange?.(newOrigin, newDest);
  };
  
  // Departure time management
  const [departureOffsetMinutes, setDepartureOffsetMinutes] = useState<number>(0);
  const [isLiveMode, setIsLiveMode] = useState<boolean>(true);
  const [currentTimeMs, setCurrentTimeMs] = useState<number>(Date.now());
  const [feedState, setFeedState] = useState<GTFSRealtimeFeedState>(gtfsRealtimeService.getFeedState());
  const [userLocState, setUserLocState] = useState<UserLocationState>(userLocationService.getState());
  const [settings, setSettings] = useState<AppSettings>(settingsService.getSettings());
  const [isDark, setIsDark] = useState<boolean>(settingsService.isDark());

  // Active calculated routes
  const [routes, setRoutes] = useState<RouteOption[]>(() =>
    findRoutes(validOrigin, validDest, Date.now())
  );
  const [selectedRouteIndex, setSelectedRouteIndex] = useState<number>(0);

  // Sync state with persistent selectedTrainStore so selection survives tab shifts
  const [storeSelectedTripId, setStoreSelectedTripId] = useState<string | null>(() =>
    selectedTrainStore.getSelectedTripId()
  );
  const [storeSelectedTrainId, setStoreSelectedTrainId] = useState<string | null>(() =>
    selectedTrainStore.getSelectedTrainId()
  );

  const [selectedTrainIndex, setSelectedTrainIndex] = useState<number>(() => {
    const initialRoutes = findRoutes(validOrigin, validDest, Date.now());
    const tripId = selectedTrainStore.getSelectedTripId();
    const trainId = selectedTrainStore.getSelectedTrainId();
    if (initialRoutes[0]?.trainDepartures && (tripId || trainId)) {
      const idx = initialRoutes[0].trainDepartures.findIndex(
        (t) => (tripId && t.tripId === tripId) || (trainId && t.trainId === trainId)
      );
      if (idx !== -1) return idx;
    }
    return 0;
  });

  const [expandedRouteId, setExpandedRouteId] = useState<string | null>(null);
  const [showFullTimeline, setShowFullTimeline] = useState<boolean>(false);
  const [showScheduleTable, setShowScheduleTable] = useState<boolean>(false);

  // Subscribe to persistent selected train changes
  useEffect(() => {
    const unsubTrain = selectedTrainStore.subscribe(() => {
      setStoreSelectedTripId(selectedTrainStore.getSelectedTripId());
      setStoreSelectedTrainId(selectedTrainStore.getSelectedTrainId());
    });
    return unsubTrain;
  }, []);

  // Subscribe to live user location and settings updates
  useEffect(() => {
    const unsubLoc = userLocationService.subscribe(() => {
      setUserLocState(userLocationService.getState());
    });
    const unsubSettings = settingsService.subscribe(() => {
      setSettings(settingsService.getSettings());
      setIsDark(settingsService.isDark());
    });

    return () => {
      unsubLoc();
      unsubSettings();
    };
  }, []);

  // Sync props if initialOriginStationId or initialDestStationId change externally
  useEffect(() => {
    if (initialOriginStationId && isStationOperational(initialOriginStationId) && initialOriginStationId !== originId) {
      setOriginId(initialOriginStationId);
    }
    if (initialDestStationId && isStationOperational(initialDestStationId) && initialDestStationId !== destinationId) {
      setDestinationId(initialDestStationId);
    }
  }, [initialOriginStationId, initialDestStationId]);

  // Subscribe to GTFS Realtime Stream State
  useEffect(() => {
    return gtfsRealtimeService.subscribe(() => {
      setFeedState(gtfsRealtimeService.getFeedState());
      if (isLiveMode) {
        setRoutes(findRoutes(originId, destinationId, Date.now()));
      }
    });
  }, [originId, destinationId, isLiveMode]);

  // Periodic clock update every 15 seconds to keep timestamps fresh without pathfinding churn
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTimeMs(Date.now());
    }, 15000);

    return () => clearInterval(timer);
  }, []);

  // Recalculate routes whenever origin, destination, or departure offset changes
  useEffect(() => {
    const baseTime = isLiveMode ? Date.now() : Date.now() + departureOffsetMinutes * 60 * 1000;
    const computed = findRoutes(originId, destinationId, baseTime);
    setRoutes(computed);
    setSelectedRouteIndex(0);

    const tripId = selectedTrainStore.getSelectedTripId();
    const trainId = selectedTrainStore.getSelectedTrainId();
    if (computed[0]?.trainDepartures && (tripId || trainId)) {
      const idx = computed[0].trainDepartures.findIndex(
        (t) => (tripId && t.tripId === tripId) || (trainId && t.trainId === trainId)
      );
      if (idx !== -1) {
        setSelectedTrainIndex(idx);
        return;
      }
    }
    setSelectedTrainIndex(0);
  }, [originId, destinationId, departureOffsetMinutes, isLiveMode]);

  const activeRoute = routes[selectedRouteIndex] || routes[0];

  // Match selected train from persistent store, fallback to selectedTrainIndex
  const matchedTrainIndex = useMemo(() => {
    if (!activeRoute?.trainDepartures || activeRoute.trainDepartures.length === 0) return -1;
    if (!storeSelectedTripId && !storeSelectedTrainId) return -1;
    return activeRoute.trainDepartures.findIndex(
      (t) =>
        (storeSelectedTripId && t.tripId === storeSelectedTripId) ||
        (storeSelectedTrainId && t.trainId === storeSelectedTrainId)
    );
  }, [activeRoute, storeSelectedTripId, storeSelectedTrainId]);

  const effectiveTrainIndex = matchedTrainIndex !== -1 ? matchedTrainIndex : selectedTrainIndex;
  const activeTrain: TrainDepartureOption | undefined =
    activeRoute?.trainDepartures?.[effectiveTrainIndex] || activeRoute?.trainDepartures?.[0];

  const handleSwap = () => {
    const tempOrigin = destinationId;
    const tempDest = originId;
    changeBothStations(tempOrigin, tempDest);
  };

  const originStation = STATIONS[originId] || STATIONS.majestic;
  const destStation = STATIONS[destinationId] || STATIONS.indiranagar;

  return (
    <div id="route-planner-view" className="w-full pb-28 min-h-screen">
      <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
        {/* Main Input Frosted Glass Card */}
        <div className={`backdrop-blur-xl rounded-3xl p-5 shadow-2xl border space-y-4 relative z-30 transition-colors ${
          isDark
            ? 'bg-slate-900/60 border-white/10 shadow-black/40'
            : 'bg-white/90 border-slate-200/90 shadow-slate-200/50 shadow-xl'
        }`}>
          {/* Preset Buttons & Quick Shortcuts */}
          <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1 no-scrollbar">
            <div className="flex items-center gap-2">
              {userLocState.nearestStation && (
                <button
                  id="btn-preset-nearest"
                  onClick={() => {
                    const nearestId = userLocState.nearestStation!.stationId;
                    const nextDest = destinationId === nearestId
                      ? (nearestId === 'indiranagar' ? 'majestic' : 'indiranagar')
                      : destinationId;
                    changeBothStations(nearestId, nextDest);
                  }}
                  className="btn-tactile px-3.5 py-1.5 rounded-xl bg-cyan-600/30 hover:bg-cyan-600/50 border border-cyan-500/40 text-cyan-200 dark:text-cyan-200 light:text-cyan-950 font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs shrink-0 cursor-pointer"
                >
                  <LocateFixed className="w-3.5 h-3.5 text-cyan-400 dark:text-cyan-400 light:text-cyan-700 animate-live-pulse" />
                  <span className="tabular-nums">Nearest: {userLocState.nearestStation.stationName.split(' (')[0]} ({userLocState.nearestStation.distanceText})</span>
                </button>
              )}

              {/* Dynamic Frequent Stations Quick-Select Chips */}
              {settings.frequentStationIds.map((stnId) => {
                const stn = STATIONS[stnId];
                if (!stn) return null;
                const primaryLineId = stn.lines[0] || 'purple';
                const isDark = settingsService.isDark();
                const lineColor = getLineColor(primaryLineId, isDark);

                const isOrigin = originId === stn.id;
                const isDest = destinationId === stn.id;

                return (
                  <button
                    key={stn.id}
                    id={`btn-preset-${stn.id}`}
                    onClick={() => {
                      if (originId !== stn.id) {
                        changeOrigin(stn.id);
                      } else {
                        changeDestination(stn.id === 'indiranagar' ? 'majestic' : 'indiranagar');
                      }
                    }}
                    className={`btn-tactile px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all border shadow-xs shrink-0 cursor-pointer ${
                      isOrigin
                        ? 'bg-[var(--c-green)]/25 border-[var(--c-green)]/50 text-[var(--c-green)] dark:text-[var(--c-green)] light:text-emerald-950'
                        : isDest
                        ? 'bg-[var(--c-purple)]/25 border-[var(--c-purple)]/50 text-[var(--c-purple)] dark:text-[var(--c-purple)] light:text-purple-950'
                        : isDark
                        ? 'bg-slate-800/80 hover:bg-slate-700/80 border-white/10 text-slate-200'
                        : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: lineColor, boxShadow: `0 0 6px ${lineColor}` }}
                    />
                    <span>{stn.name}</span>
                  </button>
                );
              })}

              {/* Add / Manage Frequent Stations Button */}
              <button
                id="btn-manage-frequent-stations"
                onClick={onNavigateToSettings}
                className={`btn-tactile px-3 py-1.5 rounded-xl border border-dashed font-bold text-xs flex items-center gap-1 transition-all shadow-xs shrink-0 cursor-pointer ${
                  isDark
                    ? 'bg-purple-500/15 hover:bg-purple-500/30 border-purple-400/40 text-purple-300'
                    : 'bg-purple-100 hover:bg-purple-200 border-purple-300 text-purple-950 font-black'
                }`}
                title="Add or remove frequent stations in Settings"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add / Manage</span>
              </button>
            </div>
          </div>

          {/* Origin and Destination Input Box with Swap Button */}
          <div className="relative space-y-3">
            {/* Origin Input (Emerald Ring) */}
            <div className={`relative backdrop-blur-md rounded-2xl px-4 py-3 flex items-center gap-3 border transition-colors focus-within:ring-2 focus-within:ring-purple-500/40 z-20 hover:z-40 focus-within:z-40 ${
              isDark
                ? 'bg-slate-800/80 border-white/15'
                : 'bg-slate-50 border-slate-300/80 shadow-xs'
            }`}>
              <div className="flex-1">
                <GlassStationSelect
                  id="select-origin-station"
                  label="Origin Station (Boarding Point)"
                  value={originId}
                  onChange={(newId) => changeOrigin(newId)}
                  icon={
                    <div className="w-4 h-4 rounded-full border-2 border-emerald-400 flex items-center justify-center shrink-0">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    </div>
                  }
                />
              </div>

              {userLocState.nearestStation && (
                <button
                  type="button"
                  id="btn-use-current-location"
                  onClick={() => changeOrigin(userLocState.nearestStation!.stationId)}
                  title={`Use my live nearest station (${userLocState.nearestStation.stationName})`}
                  className="btn-tactile p-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 dark:text-cyan-300 light:text-cyan-800 border border-cyan-500/30 light:border-cyan-300 transition-colors shrink-0 flex items-center gap-1 cursor-pointer mt-3"
                >
                  <LocateFixed className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Interchange Swap Button */}
            <div className="flex justify-center -my-2 relative z-30">
              <button
                type="button"
                id="btn-swap-stations"
                onClick={handleSwap}
                className="btn-tactile p-2.5 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-600/30 border border-purple-400/40 transition-transform duration-300 hover:rotate-180 cursor-pointer"
                title="Swap origin and destination stations"
              >
                <ArrowRight className="w-4 h-4 rotate-90 sm:rotate-0" />
              </button>
            </div>

            {/* Destination Input (Purple Ring) */}
            <div className={`relative backdrop-blur-md rounded-2xl px-4 py-3 flex items-center gap-3 border transition-colors focus-within:ring-2 focus-within:ring-purple-500/40 z-10 hover:z-40 focus-within:z-40 ${
              isDark
                ? 'bg-slate-800/80 border-white/15'
                : 'bg-slate-50 border-slate-300/80 shadow-xs'
            }`}>
              <div className="flex-1">
                <GlassStationSelect
                  id="select-destination-station"
                  label="Destination Station"
                  value={destinationId}
                  onChange={(newId) => changeDestination(newId)}
                  icon={
                    <div className="w-4 h-4 rounded-full border-2 border-purple-400 flex items-center justify-center shrink-0">
                      <div className="w-1.5 h-1.5 rounded-full bg-purple-400" />
                    </div>
                  }
                />
              </div>
            </div>
          </div>

          {/* Departure Time Mode Bar */}
          <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
            <div className="flex items-center gap-2">
              <Clock className={`w-4 h-4 ${isDark ? 'text-purple-400' : 'text-purple-700'}`} />
              <span className={`text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-800'}`}>
                {isLiveMode ? 'Planning for immediate departure' : `Departure offset: +${departureOffsetMinutes} minutes`}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                id="btn-depart-now"
                onClick={() => {
                  setIsLiveMode(true);
                  setDepartureOffsetMinutes(0);
                }}
                className={`px-3 py-1 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 border cursor-pointer ${
                  isLiveMode && departureOffsetMinutes === 0
                    ? isDark
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-xs'
                      : 'bg-emerald-100 text-emerald-950 font-black border-emerald-300 shadow-sm'
                    : isDark
                    ? 'bg-slate-800/80 text-slate-400 border-white/10 hover:text-white'
                    : 'bg-white text-slate-800 border-slate-300 hover:text-black font-bold shadow-xs'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Leave Now (Live)</span>
              </button>

              <button
                onClick={() => {
                  setIsLiveMode(false);
                  setDepartureOffsetMinutes(10);
                }}
                className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                  !isLiveMode && departureOffsetMinutes === 10
                    ? isDark
                      ? 'bg-purple-600/35 text-white border-purple-400 shadow-sm'
                      : 'bg-purple-100 border-purple-400 text-black font-black shadow-sm'
                    : isDark
                    ? 'bg-slate-800/80 text-slate-400 border-white/10 hover:text-white'
                    : 'bg-white text-slate-800 border-slate-300 hover:text-black font-bold shadow-xs'
                }`}
              >
                +10m
              </button>

              <button
                onClick={() => {
                  setIsLiveMode(false);
                  setDepartureOffsetMinutes(20);
                }}
                className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                  !isLiveMode && departureOffsetMinutes === 20
                    ? isDark
                      ? 'bg-purple-600/35 text-white border-purple-400 shadow-sm'
                      : 'bg-purple-100 border-purple-400 text-black font-black shadow-sm'
                    : isDark
                    ? 'bg-slate-800/80 text-slate-400 border-white/10 hover:text-white'
                    : 'bg-white text-slate-800 border-slate-300 hover:text-black font-bold shadow-xs'
                }`}
              >
                +20m
              </button>

              <button
                onClick={() => {
                  setIsLiveMode(false);
                  setDepartureOffsetMinutes(30);
                }}
                className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                  !isLiveMode && departureOffsetMinutes === 30
                    ? isDark
                      ? 'bg-purple-600/35 text-white border-purple-400 shadow-sm'
                      : 'bg-purple-100 border-purple-400 text-black font-black shadow-sm'
                    : isDark
                    ? 'bg-slate-800/80 text-slate-400 border-white/10 hover:text-white'
                    : 'bg-white text-slate-800 border-slate-300 hover:text-black font-bold shadow-xs'
                }`}
              >
                +30m
              </button>

              <button
                onClick={() => {
                  setIsLiveMode(false);
                  setDepartureOffsetMinutes(60);
                }}
                className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                  !isLiveMode && departureOffsetMinutes === 60
                    ? isDark
                      ? 'bg-purple-600/35 text-white border-purple-400 shadow-sm'
                      : 'bg-purple-100 border-purple-400 text-black font-black shadow-sm'
                    : isDark
                    ? 'bg-slate-800/80 text-slate-400 border-white/10 hover:text-white'
                    : 'bg-white text-slate-800 border-slate-300 hover:text-black font-bold shadow-xs'
                }`}
              >
                +1h
              </button>
            </div>
          </div>
        </div>

        {/* SECTION: Upcoming Trains Timing Carousel & Boarding Calculator */}
        {(() => {
          const hasDepartures = Boolean(activeRoute && activeRoute.trainDepartures && activeRoute.trainDepartures.length > 0);
          const firstSegLineId = activeRoute?.segments?.[0]?.lineId;
          const activeExtension = !hasDepartures ? unifiedUpdatesService.getActiveServiceExtension(originId, firstSegLineId, currentTimeMs) : null;

          if (!hasDepartures) {
            if (activeExtension) {
              return (
                <div
                  id="extended-service-active-card"
                  className="relative z-10 bg-gradient-to-br from-amber-950/60 via-slate-900/90 to-purple-950/60 backdrop-blur-2xl rounded-3xl p-5 sm:p-6 border border-amber-500/40 shadow-2xl space-y-4 animate-in fade-in"
                >
                  <div className="flex items-start justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center justify-center shrink-0">
                        <Sparkles className="w-5 h-5 text-amber-400 animate-pulse" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
                            EXTENDED SERVICE ACTIVE
                          </span>
                        </div>
                        <h3 className="text-base sm:text-lg font-black text-white mt-1">
                          {activeExtension.title}
                        </h3>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed font-normal">
                    {activeExtension.fullDetail}
                  </p>

                  {/* Schedule Callout */}
                  {activeExtension.scheduleText && (
                    <div className="p-3 bg-slate-950/70 rounded-2xl border border-amber-500/30 flex items-center justify-between text-xs text-amber-200">
                      <div className="flex items-center gap-2 font-semibold">
                        <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>{activeExtension.scheduleText}</span>
                      </div>
                    </div>
                  )}

                  <div className="pt-2 border-t border-white/10 flex items-center justify-between flex-wrap gap-2 text-xs">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">Official Sources:</span>
                      {activeExtension.sources.map((s) => (
                        <span
                          key={s.name}
                          className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-white/10 text-slate-300 border border-white/10"
                        >
                          {s.name}
                        </span>
                      ))}
                    </div>
                    <span className="text-[11px] text-slate-400 font-medium italic">
                      Ad-hoc revenue operations active
                    </span>
                  </div>
                </div>
              );
            }

            const nowDate = new Date(currentTimeMs);
            // Before 07:00 AM, the next service start is today; otherwise it's tomorrow
            const nextServiceDate = nowDate.getHours() < 7
              ? nowDate
              : new Date(currentTimeMs + 24 * 3600 * 1000);
            const isNextServiceSunday = nextServiceDate.getDay() === 0;
            const resumeTimeStr = isNextServiceSunday ? '07:00 AM' : '05:00 AM';
            const previewTimeStr = isNextServiceSunday ? '06:00 AM' : '04:00 AM';

            return (
              <div
                id="no-scheduled-trains-card"
                className="relative z-10 bg-slate-900/60 backdrop-blur-xl rounded-3xl p-6 border border-white/10 shadow-xl text-center space-y-2.5 animate-in fade-in"
              >
                <div className="w-12 h-12 rounded-2xl bg-purple-500/15 border border-purple-500/30 text-purple-300 flex items-center justify-center mx-auto shadow-inner">
                  <Clock className="w-6 h-6 text-purple-400" />
                </div>
                <h3 className="text-base font-extrabold text-white">
                  No More Scheduled Trains Today
                </h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                  Regular GTFS commercial revenue operations have concluded for the day at{' '}
                  <span className="text-white font-bold">{originStation.name}</span>. Scheduled passenger services resume at <span className="text-white font-semibold">{resumeTimeStr}</span> (first morning trains visible from <span className="text-purple-300 font-semibold">{previewTimeStr}</span>).
                </p>
              </div>
            );
          }

          return (
            <div className="space-y-4 relative z-10">
              {/* Realtime Stream Status & Platform Header */}
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className={`text-xl font-extrabold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      Upcoming Trains at {originStation.name}
                    </h2>
                    {/* Live Feed Status Pill */}
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                        feedState.status === 'connected'
                          ? 'bg-emerald-500/15 dark:bg-emerald-500/15 light:bg-emerald-100 text-emerald-400 dark:text-emerald-300 light:text-emerald-950 border-emerald-500/30'
                          : 'bg-amber-500/20 dark:bg-amber-500/20 light:bg-amber-100 text-amber-400 dark:text-amber-300 light:text-amber-950 border-amber-500/40'
                      }`}
                    >
                      {feedState.status === 'connected' ? (
                        <>
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-live-pulse" />
                          <span className="tabular-nums">Live GTFS-RT ({feedState.nextPollCountdownSeconds}s)</span>
                        </>
                      ) : (
                        <>
                          <WifiOff className="w-3 h-3 text-amber-400" />
                          <span>Static Schedule Fallback</span>
                        </>
                      )}
                    </span>
                  </div>
                  <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    Select a train to preview boarding time, trip duration, and exact destination ETA
                  </p>
                </div>

                {activeTrain && (
                  <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                    isDark
                      ? 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                      : 'bg-purple-100 text-purple-950 font-black border-purple-300'
                  }`}>
                    <Train className={`w-3.5 h-3.5 ${isDark ? 'text-purple-400' : 'text-purple-700'}`} />
                    <span>Platform {activeTrain.platformNumber}</span>
                  </div>
                )}
              </div>

              {/* Offline Fallback Notice Banner */}
              {feedState.status === 'offline_fallback' && (
                <div className={`border rounded-2xl p-3.5 flex items-start gap-3 text-xs ${
                  isDark
                    ? 'bg-amber-950/40 border-amber-500/40 text-amber-200'
                    : 'bg-amber-50 border-amber-300 text-amber-950 font-medium shadow-xs'
                }`}>
                  <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Operating on GTFS Static Baseline:</span> Real-time GTFS-RT feed is disconnected. Displaying official scheduled timetables. Live delays are not reflected.
                  </div>
                </div>
              )}

              {/* Horizontal Train Departure Cards Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {activeRoute.trainDepartures.map((train, tIdx) => {
                  const isSelected =
                    (storeSelectedTripId && train.tripId === storeSelectedTripId) ||
                    (storeSelectedTrainId && train.trainId === storeSelectedTrainId) ||
                    (matchedTrainIndex === -1 && effectiveTrainIndex === tIdx);
                  const isArrivingNow = train.status === 'arriving_now' || train.departureInMinutes <= 1;
                  const isDelayed = train.delayMinutes && train.delayMinutes > 0;

                  return (
                    <div
                      key={train.tripId}
                      id={`train-card-${tIdx}`}
                      onClick={() => {
                        setSelectedTrainIndex(tIdx);
                        selectedTrainStore.setSelectedTrip(train.tripId, 'plan', train.trainId);
                      }}
                      className={`card-tactile relative rounded-2xl p-4 transition-all cursor-pointer border backdrop-blur-md overflow-hidden ${
                        isSelected
                          ? isDark
                            ? 'bg-gradient-to-br from-[#8B4513]/20 via-slate-900/90 to-slate-900/90 border-[#8B4513] shadow-xl shadow-[#8B4513]/25 ring-2 ring-[#8B4513]'
                            : 'bg-amber-50/90 border-[#8B4513] shadow-md ring-2 ring-[#8B4513]'
                          : isDark
                          ? 'bg-slate-900/50 border-white/10 hover:border-white/20 hover:bg-slate-900/70'
                          : 'bg-white border-slate-200/90 hover:border-amber-300 shadow-sm'
                      }`}
                    >
                      {/* Top colored accent line */}
                      <div
                        className="absolute top-0 left-0 right-0 h-1.5"
                        style={{ backgroundColor: train.lineColor }}
                      />

                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`font-mono font-black text-xs px-2 py-0.5 rounded-md border tabular-nums ${
                            isDark
                              ? 'bg-black/40 text-white border-white/15'
                              : 'bg-slate-100 text-slate-900 border-slate-300'
                          }`}>
                            {train.trainId}
                          </span>
                          <span
                            className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full text-white"
                            style={{ backgroundColor: train.lineColor }}
                          >
                            {train.lineName}
                          </span>
                          {isSelected && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-[#8B4513] text-white shadow-xs">
                              <span className="w-1 h-1 rounded-full bg-white animate-live-pulse"></span>
                              Highlighted
                            </span>
                          )}
                        </div>

                        {/* Countdown badge */}
                        <span
                          className={`text-[11px] font-black px-2 py-0.5 rounded-full border uppercase tracking-wider tabular-nums ${
                            isArrivingNow
                              ? 'bg-emerald-500/20 text-emerald-300 dark:text-emerald-300 light:text-emerald-950 border-emerald-500/40 animate-pulse'
                              : 'bg-purple-500/20 text-purple-300 dark:text-purple-300 light:text-purple-950 border-purple-500/30'
                          }`}
                        >
                          {isArrivingNow ? 'Arriving' : `in ${train.departureInMinutes}m`}
                        </span>
                      </div>

                      {/* Departure & Arrival Time Details with Delay Tag */}
                      <div className="space-y-1.5 my-2">
                        <div className="flex items-baseline justify-between">
                          <div className="flex items-center gap-1.5">
                            <span className={`text-[11px] font-bold uppercase ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Departs</span>
                            {isDelayed ? (
                              <span className="text-[10px] font-bold text-amber-300 dark:text-amber-300 light:text-amber-950 px-1.5 py-0.2 rounded bg-amber-500/20 border border-amber-500/30 tabular-nums">
                                +{train.delayMinutes}m delay
                              </span>
                            ) : train.isLiveRT ? (
                              <span className="text-[10px] font-bold text-emerald-300 dark:text-emerald-300 light:text-emerald-950 px-1.5 py-0.2 rounded bg-emerald-500/20 border border-emerald-500/30">
                                On Time
                              </span>
                            ) : (
                              <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded border ${
                                isDark
                                  ? 'text-slate-400 bg-slate-800 border-white/10'
                                  : 'text-slate-600 bg-slate-100 border-slate-200'
                              }`}>
                                Scheduled
                              </span>
                            )}
                          </div>
                          <span className={`text-base font-extrabold font-mono tabular-nums ${
                            isDark ? 'text-white' : 'text-slate-900'
                          }`}>
                            {train.departureTimeString}
                          </span>
                        </div>

                        <div className="flex items-baseline justify-between">
                          <span className={`text-[11px] font-bold uppercase ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Arrives Dest</span>
                          <span className={`text-base font-extrabold font-mono tabular-nums ${
                            isDark ? 'text-emerald-300' : 'text-emerald-700'
                          }`}>
                            {train.arrivalTimeString}
                          </span>
                        </div>
                      </div>

                      {/* Bottom strip: Duration & Crowd */}
                      <div className={`pt-2 border-t flex items-center justify-between text-[11px] font-bold ${
                        isDark ? 'border-white/10 text-slate-400' : 'border-slate-200 text-slate-600'
                      }`}>
                        <div className={`flex items-center gap-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                          <Clock className="w-3.5 h-3.5 text-purple-400" />
                          <span className="tabular-nums">{train.totalJourneyMinutes} min trip</span>
                        </div>

                        <div className="flex items-center gap-1">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              train.occupancy === 'low'
                                ? 'bg-emerald-400'
                                : train.occupancy === 'moderate'
                                ? 'bg-amber-400'
                                : 'bg-rose-400'
                            }`}
                          />
                          <span className="capitalize">{train.occupancy}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* HERO TRIP PREVIEW CARD: If user boards this train */}
              {activeTrain && (
                <div
                  id="selected-train-itinerary-banner"
                  className={`backdrop-blur-2xl rounded-3xl p-5 sm:p-6 border shadow-2xl space-y-4 animate-material-in ${
                    isDark
                      ? 'bg-gradient-to-br from-purple-950/40 via-slate-900/90 to-slate-900/90 border-purple-500/30'
                      : 'bg-gradient-to-br from-purple-50/90 via-white to-white border-purple-200/90 shadow-xl'
                  }`}
                >
                  <div className="flex items-start justify-between flex-wrap gap-3">
                    <div>
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-purple-500/20 text-purple-300 dark:text-purple-300 light:text-purple-950 border border-purple-500/40">
                          Selected Train Journey
                        </span>
                        <span className={`font-mono text-xs font-bold px-2 py-0.5 rounded-md border tabular-nums ${
                          isDark
                            ? 'text-slate-300 bg-slate-800/80 border-white/10'
                            : 'text-slate-800 bg-slate-100 border-slate-300'
                        }`}>
                          Train {activeTrain.trainId}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#8B4513] text-white flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-live-pulse"></span>
                          Highlighted on Map
                        </span>
                      </div>
                      <h3 className={`text-lg sm:text-xl font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        Board at {originStation.name} ➔ Reach {destStation.name}
                      </h3>
                    </div>

                    <div className="flex items-center gap-3">
                      {onSwitchToMap && (
                        <button
                          id="btn-track-selected-train-on-map"
                          onClick={() => {
                            selectedTrainStore.setSelectedTrip(activeTrain.tripId, 'plan', activeTrain.trainId);
                            onSwitchToMap();
                          }}
                          className="btn-tactile flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#8B4513] hover:bg-[#6E360E] text-white text-xs font-black uppercase tracking-wider transition-all shadow-md shadow-[#8B4513]/30 cursor-pointer"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Track on Map</span>
                        </button>
                      )}
                      <div className="text-right">
                        <div className={`text-2xl font-black tabular-nums ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                          ₹{activeRoute.fare}
                        </div>
                        <div className={`text-[10px] font-semibold tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          ₹{Math.round(activeRoute.fare * 0.95)} Smart Card
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 3 Metric High-Impact Callout Box */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                    {/* 1. Boarding Time */}
                    <div className={`backdrop-blur-md rounded-2xl p-3.5 border flex items-center gap-3 ${
                      isDark
                        ? 'bg-slate-800/70 border-white/10 text-white'
                        : 'bg-slate-50 border-slate-200/90 text-slate-900 shadow-xs'
                    }`}>
                      <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-300 dark:text-purple-300 light:text-purple-900 border border-purple-500/30 flex items-center justify-center shrink-0">
                        <Train className="w-5 h-5" />
                      </div>
                      <div>
                        <div className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          Boarding Time
                        </div>
                        <div className={`text-lg font-black font-mono tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          {activeTrain.departureTimeString}
                        </div>
                        <div className="text-[11px] text-purple-400 dark:text-purple-300 light:text-purple-800 font-semibold">
                          Platform {activeTrain.platformNumber}
                        </div>
                      </div>
                    </div>

                    {/* 2. Total Journey Duration */}
                    <div className={`backdrop-blur-md rounded-2xl p-3.5 border flex items-center gap-3 ${
                      isDark
                        ? 'bg-slate-800/70 border-white/10 text-white'
                        : 'bg-slate-50 border-slate-200/90 text-slate-900 shadow-xs'
                    }`}>
                      <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 dark:text-amber-300 light:text-amber-800 border border-amber-500/30 flex items-center justify-center shrink-0">
                        <Clock className="w-5 h-5" />
                      </div>
                      <div>
                        <div className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          Journey Duration
                        </div>
                        <div className={`text-lg font-black font-mono tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          {activeTrain.totalJourneyMinutes} mins
                        </div>
                        <div className={`text-[11px] font-semibold ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                          {activeRoute.stopsCount} Total Stops
                        </div>
                      </div>
                    </div>

                    {/* 3. Destination Exact Arrival Time */}
                    <div className={`backdrop-blur-md rounded-2xl p-3.5 border flex items-center gap-3 ${
                      isDark
                        ? 'bg-slate-800/70 border-white/10 text-white'
                        : 'bg-slate-50 border-slate-200/90 text-slate-900 shadow-xs'
                    }`}>
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 dark:text-emerald-300 light:text-emerald-800 border border-emerald-500/30 flex items-center justify-center shrink-0">
                        <MapPin className="w-5 h-5" />
                      </div>
                      <div>
                        <div className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          Reaches Destination
                        </div>
                        <div className={`text-lg font-black font-mono tabular-nums ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                          {activeTrain.arrivalTimeString}
                        </div>
                        <div className={`text-[11px] font-semibold ${isDark ? 'text-emerald-400' : 'text-emerald-800'}`}>
                          Exact Arrival ETA
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Transfer Alert if interchange is required */}
                  {activeTrain.transferDetails && activeTrain.transferDetails.length > 0 && (
                    <div className="bg-amber-950/30 rounded-2xl p-3.5 border border-amber-500/30 flex items-start gap-3">
                      <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
                        <Layers className="w-4 h-4" />
                      </div>
                      <div className="text-xs space-y-1">
                        <div className="font-extrabold text-amber-300">
                          Transfer Required at {activeTrain.transferDetails[0].interchangeStationName}
                        </div>
                        <div className="text-slate-300 leading-relaxed">
                          Arrive at {activeTrain.transferDetails[0].arrivalAtInterchange} ➔ Transfer to{' '}
                          <span className="font-bold text-white">
                            {LINES_CONFIG[activeTrain.transferDetails[0].connectingLineId]?.name}
                          </span>{' '}
                          (Platform {activeTrain.transferDetails[0].connectingPlatform}, ~{activeTrain.transferDetails[0].walkMinutes} min walk) ➔ Next train departs at{' '}
                          <span className="font-bold text-white font-mono">
                            {activeTrain.transferDetails[0].departureFromInterchange}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Toggle Buttons: Full Station-by-Station Itinerary & Departures Matrix */}
                  <div className={`flex items-center justify-between pt-2 border-t flex-wrap gap-2 ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
                    <button
                      id="btn-toggle-timeline"
                      onClick={() => setShowFullTimeline(!showFullTimeline)}
                      className={`btn-tactile px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all border shadow-xs cursor-pointer ${
                        isDark
                          ? 'bg-slate-800/80 hover:bg-slate-700/80 text-white border-white/15'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                      }`}
                    >
                      <span>{showFullTimeline ? 'Hide Stop Schedule' : 'View Stop-by-Stop Timestamps'}</span>
                      {showFullTimeline ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>

                    <button
                      id="btn-toggle-matrix"
                      onClick={() => setShowScheduleTable(!showScheduleTable)}
                      className={`btn-tactile px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all border shadow-xs cursor-pointer ${
                        isDark
                          ? 'bg-purple-600/30 hover:bg-purple-600/50 text-purple-200 border-purple-500/40'
                          : 'bg-purple-100 hover:bg-purple-200 text-purple-950 font-black border-purple-300'
                      }`}
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{showScheduleTable ? 'Hide Timetable Matrix' : 'Full Timetable Matrix'}</span>
                    </button>
                  </div>

                  {/* TIMETABLE COMPARISON MATRIX */}
                  {showScheduleTable && (
                    <div className={`mt-4 pt-4 border-t space-y-3 animate-material-in ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
                      <div className={`font-extrabold text-xs uppercase tracking-wider flex items-center gap-2 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        <Calendar className="w-4 h-4 text-purple-400" />
                        <span>Upcoming Departure & Arrival Timetable Matrix</span>
                      </div>

                      <div className={`overflow-x-auto rounded-2xl border ${
                        isDark ? 'border-white/10 bg-slate-950/60' : 'border-slate-200 bg-white shadow-xs'
                      }`}>
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className={`font-bold border-b uppercase text-[10px] tracking-wider ${
                              isDark ? 'bg-slate-900/80 text-slate-400 border-white/10' : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}>
                              <th className="py-2.5 px-3">Train</th>
                              <th className="py-2.5 px-3">Departs {originStation.name}</th>
                              <th className="py-2.5 px-3">Duration</th>
                              <th className="py-2.5 px-3">Arrives {destStation.name}</th>
                              <th className="py-2.5 px-3">Platform</th>
                              <th className="py-2.5 px-3">Occupancy</th>
                              <th className="py-2.5 px-3 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className={`divide-y font-medium ${
                            isDark ? 'divide-white/5 text-slate-200' : 'divide-slate-200 text-slate-800'
                          }`}>
                            {activeRoute.trainDepartures.map((train, idx) => {
                              const isSelected =
                                (storeSelectedTripId && train.tripId === storeSelectedTripId) ||
                                (storeSelectedTrainId && train.trainId === storeSelectedTrainId) ||
                                (matchedTrainIndex === -1 && effectiveTrainIndex === idx);
                              return (
                                <tr
                                  key={`table_${train.tripId}`}
                                  className={`transition-colors ${
                                    isSelected
                                      ? isDark
                                        ? 'bg-[#8B4513]/15 font-bold text-white border-l-4 border-[#8B4513]'
                                        : 'bg-amber-100/70 font-bold text-slate-950 border-l-4 border-[#8B4513]'
                                      : isDark
                                      ? 'hover:bg-slate-800/40'
                                      : 'hover:bg-slate-50'
                                  }`}
                                >
                                  <td className={`py-2.5 px-3 font-mono ${isDark ? 'text-purple-300' : 'text-purple-800 font-bold'}`}>
                                    <div className="flex items-center gap-1.5">
                                      <span>{train.trainId}</span>
                                      {isSelected && (
                                        <span className="w-1.5 h-1.5 rounded-full bg-[#8B4513] animate-live-pulse" />
                                      )}
                                    </div>
                                  </td>
                                  <td className={`py-2.5 px-3 font-mono font-bold tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>{train.departureTimeString}</td>
                                  <td className={`py-2.5 px-3 tabular-nums ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{train.totalJourneyMinutes} mins</td>
                                  <td className={`py-2.5 px-3 font-mono font-bold tabular-nums ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>{train.arrivalTimeString}</td>
                                  <td className={`py-2.5 px-3 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Plat {train.platformNumber}</td>
                                  <td className="py-2.5 px-3 capitalize">
                                    <span
                                      className={`inline-block w-2 h-2 rounded-full mr-1.5 ${
                                        train.occupancy === 'low'
                                          ? 'bg-emerald-400'
                                          : train.occupancy === 'moderate'
                                          ? 'bg-amber-400'
                                          : 'bg-rose-400'
                                      }`}
                                    />
                                    {train.occupancy}
                                  </td>
                                  <td className="py-2.5 px-3 text-right">
                                    <div className="flex items-center justify-end gap-1.5">
                                      <button
                                        id={`btn-select-train-${idx}`}
                                        onClick={() => {
                                          setSelectedTrainIndex(idx);
                                          selectedTrainStore.setSelectedTrip(train.tripId, 'plan', train.trainId);
                                        }}
                                        className={`btn-tactile px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1 ${
                                          isSelected
                                            ? 'bg-[#8B4513] text-white shadow-xs'
                                            : isDark
                                            ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
                                        }`}
                                      >
                                        {isSelected ? (
                                          <>
                                            <span className="w-1.5 h-1.5 rounded-full bg-white animate-live-pulse"></span>
                                            Active
                                          </>
                                        ) : (
                                          'Highlight'
                                        )}
                                      </button>
                                      {isSelected && onSwitchToMap && (
                                        <button
                                          onClick={() => {
                                            selectedTrainStore.setSelectedTrip(train.tripId, 'plan', train.trainId);
                                            onSwitchToMap();
                                          }}
                                          title="Track on Map"
                                          className="btn-tactile px-2 py-1 rounded-lg bg-[#8B4513]/20 hover:bg-[#8B4513]/30 text-[#8B4513] border border-[#8B4513]/40 text-[10px] font-black uppercase transition-all cursor-pointer flex items-center gap-0.5"
                                        >
                                          <MapPin className="w-3 h-3" />
                                          Map
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* DETAILED MINUTE-BY-MINUTE STOP SCHEDULE TIMELINE */}
                  {showFullTimeline && activeTrain.stopsSchedule && (
                    <div className={`mt-4 pt-4 border-t space-y-3 animate-material-in ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
                      <div className="flex items-center justify-between">
                        <div className={`font-extrabold text-xs uppercase tracking-wider ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          Minute-by-Minute Stop Schedule ({activeTrain.stopsSchedule.length} Stations)
                        </div>
                        <span className="text-[11px] font-bold text-purple-400 dark:text-purple-300 light:text-purple-800 font-mono tabular-nums">
                          {activeTrain.departureTimeString} ➔ {activeTrain.arrivalTimeString}
                        </span>
                      </div>

                      <div className="relative pl-6 space-y-4 before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-0.5 before:bg-gradient-to-b before:from-purple-500 before:via-indigo-500 before:to-emerald-500">
                        {activeTrain.stopsSchedule.map((stop, sIdx) => {
                          const isOrigin = stop.isOrigin;
                          const isDest = stop.isDestination;
                          const isTransfer = stop.isTransfer;
                          const line = LINES_CONFIG[stop.lineId] || LINES_CONFIG.purple;

                          return (
                            <div key={`${stop.stationId}_${sIdx}`} className="relative group">
                              {/* Dot marker */}
                              <div
                                className={`w-3.5 h-3.5 rounded-full absolute -left-[23px] top-1 border-2 transition-transform group-hover:scale-125 ${
                                  isOrigin
                                    ? 'bg-purple-500 border-white ring-4 ring-purple-500/30'
                                    : isDest
                                    ? 'bg-emerald-400 border-white ring-4 ring-emerald-500/30'
                                    : isTransfer
                                    ? 'bg-amber-400 border-white ring-4 ring-amber-500/30'
                                    : 'bg-slate-800 border-white/40'
                                }`}
                                style={{ borderColor: isOrigin || isDest || isTransfer ? '#fff' : line.color }}
                              />

                              <div className={`flex items-start justify-between flex-wrap gap-1 p-2.5 rounded-xl border transition-colors ${
                                isDark
                                  ? 'bg-slate-950/40 border-white/5 hover:border-white/15'
                                  : 'bg-slate-50 border-slate-200/90 hover:border-slate-300 shadow-xs'
                              }`}>
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className={`text-xs font-extrabold ${
                                      isOrigin || isDest
                                        ? isDark ? 'text-white' : 'text-slate-950 font-black'
                                        : isDark ? 'text-slate-200' : 'text-slate-800'
                                    }`}>
                                      {stop.stationName}
                                    </span>
                                    {stop.kannadaName && (
                                      <span className={`text-[10px] font-kannada opacity-80 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                        {stop.kannadaName}
                                      </span>
                                    )}
                                    {isOrigin && (
                                      <span className="px-1.5 py-0.2 rounded text-[9px] font-black uppercase bg-purple-500/30 text-purple-300 dark:text-purple-300 light:text-purple-950 border border-purple-500/40">
                                        Board Here
                                      </span>
                                    )}
                                    {isDest && (
                                      <span className="px-1.5 py-0.2 rounded text-[9px] font-black uppercase bg-emerald-500/30 text-emerald-300 dark:text-emerald-300 light:text-emerald-950 border border-emerald-500/40">
                                        Destination
                                      </span>
                                    )}
                                    {isTransfer && (
                                      <span className="px-1.5 py-0.2 rounded text-[9px] font-black uppercase bg-amber-500/30 text-amber-300 dark:text-amber-300 light:text-amber-950 border border-amber-500/40">
                                        Interchange
                                      </span>
                                    )}
                                  </div>

                                  <div className={`text-[10px] mt-0.5 flex items-center gap-2 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                    <span>Platform {stop.platformNumber || 1}</span>
                                    <span>•</span>
                                    <span style={{ color: line.color }} className="font-bold">
                                      {line.name}
                                    </span>
                                  </div>
                                </div>

                                {/* Timestamp badge */}
                                <div className="text-right">
                                  <span className={`font-mono text-xs font-extrabold tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                    {isOrigin ? stop.departureTime : stop.arrivalTime}
                                  </span>
                                  {!isOrigin && !isDest && (
                                    <div className={`text-[10px] font-mono tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                      Dep {stop.departureTime}
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Interchange walking callout inside timeline */}
                              {isTransfer && stop.transferDetails && (
                                <div className={`mt-2 ml-2 p-2.5 rounded-xl border text-[11px] flex items-center gap-2 ${
                                  isDark
                                    ? 'bg-amber-950/40 border-amber-500/30 text-amber-200'
                                    : 'bg-amber-50 border-amber-300 text-amber-950 font-medium'
                                }`}>
                                  <Layers className="w-4 h-4 text-amber-500 shrink-0" />
                                  <div>
                                    <span className="font-bold">Switch to {LINES_CONFIG[stop.transferDetails.toLineId]?.name}:</span>{' '}
                                    Platform {stop.transferDetails.toPlatformNumber || 1} (~{stop.transferDetails.walkMinutes} min walk)
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* SECTION: Suggested Routes Selection */}
        {routes.length > 1 && (
          <div>
            <h2 className={`text-lg font-bold tracking-tight mb-3 flex items-center gap-2 ${isDark ? 'text-white' : 'text-slate-900'}`}>
              <span>Alternative Routes</span>
              <span className={`text-xs font-normal ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>({routes.length} Available)</span>
            </h2>

            <div className="space-y-3">
              {routes.map((route, index) => {
                const isSelected = selectedRouteIndex === index;
                const isDirect = route.transfers.length === 0;

                return (
                  <div
                    key={route.id}
                    id={`route-card-${index}`}
                    onClick={() => {
                      setSelectedRouteIndex(index);
                      setSelectedTrainIndex(0);
                    }}
                    className={`card-tactile rounded-3xl p-5 shadow-xl transition-all cursor-pointer border backdrop-blur-lg ${
                      isSelected
                        ? isDark
                          ? 'bg-slate-900/90 border-purple-500/80 ring-1 ring-purple-500/40 shadow-purple-950/40'
                          : 'bg-purple-50/80 border-purple-400 ring-2 ring-purple-300 shadow-md'
                        : isDark
                        ? 'bg-slate-900/50 border-white/10 hover:border-white/20 hover:bg-slate-900/70'
                        : 'bg-white border-slate-200 hover:border-slate-300 shadow-sm'
                    }`}
                  >
                    {/* Duration, Tag & Fare */}
                    <div className="flex items-start justify-between">
                      <div className="flex items-baseline gap-2">
                        <span className={`text-2xl font-black tracking-tight tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          {route.durationMinutes}
                        </span>
                        <span className={`text-xs font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>min</span>

                        {route.isFastest && (
                          <span className="ml-2 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 dark:text-emerald-300 light:text-emerald-950 border border-emerald-500/40 shadow-xs">
                            Fastest
                          </span>
                        )}

                        {isSelected && (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-purple-500/20 text-purple-300 dark:text-purple-300 light:text-purple-950 border border-purple-500/40">
                            Active
                          </span>
                        )}
                      </div>

                      <div className={`text-xl font-black tracking-tight tabular-nums ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                        ₹{route.fare}
                      </div>
                    </div>

                    {/* Route Line Segments Bar */}
                    <div className="my-3 flex items-center gap-2 flex-wrap">
                      {route.segments.map((seg, sIdx) => {
                        const segLine = LINES_CONFIG[seg.lineId] || LINES_CONFIG.purple;
                        return (
                          <React.Fragment key={`${seg.lineId}_${sIdx}`}>
                            {sIdx > 0 && (
                              <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                                isDark ? 'bg-slate-800 border-white/30' : 'bg-slate-200 border-slate-400'
                              }`}>
                                <div className={`w-1.5 h-1.5 rounded-full ${isDark ? 'bg-white' : 'bg-slate-700'}`} />
                              </div>
                            )}

                            <span
                              className="px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider text-white shadow-md border border-white/20"
                              style={{ backgroundColor: segLine.color }}
                            >
                              {segLine.name.toUpperCase()}
                            </span>

                            <div className={`h-0.5 w-8 relative flex items-center justify-center ${isDark ? 'bg-white/20' : 'bg-slate-300'}`}>
                              <div className={`w-1.5 h-1.5 rounded-full ${isDark ? 'bg-white/40' : 'bg-slate-400'}`} />
                            </div>
                          </React.Fragment>
                        );
                      })}
                    </div>

                    {/* Sub-details row */}
                    <div className={`flex items-center justify-between text-xs font-semibold pt-2.5 border-t ${
                      isDark ? 'border-white/10 text-slate-400' : 'border-slate-200 text-slate-600'
                    }`}>
                      <div className={`flex items-center gap-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                        <Train className="w-3.5 h-3.5 text-purple-400" />
                        <span>{isDirect ? 'Direct Line' : `${route.transfers.length} Interchange`}</span>
                      </div>

                      <div className={`${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{route.stopsCount} Stops</div>

                      <div className={`font-bold tabular-nums ${isDark ? 'text-purple-300' : 'text-purple-800'}`}>
                        Next train in {route.firstTrainDepartureMinutes}m
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
