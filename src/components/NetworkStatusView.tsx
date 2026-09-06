import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Wrench,
  Calendar,
  Train,
  Clock,
  Radio,
  RefreshCw,
  X,
  Info,
  Database,
  Activity,
  Wifi,
  WifiOff,
  Layers,
  FileCheck,
  Zap,
} from 'lucide-react';
import { liveAlertsService } from '../services/liveAlertsService';
import { crowdsourceStore } from '../services/crowdsourceStore';
import { gtfsStaticService } from '../services/gtfsStaticService';
import { gtfsRealtimeService } from '../services/gtfsRealtimeService';
import { settingsService } from '../services/settingsService';
import { getOperationalLines, getAllLines, subscribeToLineChanges } from '../config/lines.config';
import { NetworkAlert, LineId, GTFSStaticMetadata, GTFSRealtimeFeedState } from '../types';

export const NetworkStatusView: React.FC = () => {
  const [announcements, setAnnouncements] = useState<NetworkAlert[]>(liveAlertsService.getAlerts());
  const [staticMeta, setStaticMeta] = useState<GTFSStaticMetadata>(gtfsStaticService.getMetadata());
  const [feedState, setFeedState] = useState<GTFSRealtimeFeedState>(gtfsRealtimeService.getFeedState());
  const [networkLines, setNetworkLines] = useState(getAllLines(settingsService.isDark()));
  const [isCheckingStatic, setIsCheckingStatic] = useState(false);
  const [staticCheckMessage, setStaticCheckMessage] = useState<string | null>(null);

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeRiders, setActiveRiders] = useState<number>(crowdsourceStore.getTotalActiveRidersCount());
  const [isBroadcasting, setIsBroadcasting] = useState<boolean>(crowdsourceStore.isUserBroadcastingOnTrain());


  useEffect(() => {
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
    const unsubSettings = settingsService.subscribe(() => {
      setNetworkLines(getAllLines(settingsService.isDark()));
    });

    return () => {
      unsubAlerts();
      unsubStatic();
      unsubRT();
      unsubCrowd();
      unsubLines();
      unsubSettings();
    };
  }, []);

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

  return (
    <div id="network-status-view" className="w-full pb-24 min-h-screen">
      <div className="max-w-2xl mx-auto px-4 py-6 space-y-6">
        {/* Title, Subtitle, & Live Refresh */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white flex items-center gap-2.5">
              <span>Network Status</span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Live Sync
              </span>
            </h1>
            <p className="text-sm text-slate-400 mt-1 font-medium">
              Real-time operational updates across all active BMRCL corridors.
            </p>
          </div>

          <button
            id="btn-refresh-status"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="p-2.5 rounded-2xl bg-slate-800/60 hover:bg-slate-700/70 text-slate-300 hover:text-white border border-white/10 shadow-lg backdrop-blur-xl transition-all cursor-pointer"
            title="Refresh Live Status"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-purple-400' : ''}`} />
          </button>
        </div>

        {/* Live Network Lines Status Cards */}
        <div className="space-y-3.5">
          {networkLines.map((line) => {
            const hasDelay = announcements.some((a) => a.lineId === line.id && a.type === 'delay');
            const hasMaint = announcements.some((a) => a.lineId === line.id && a.type === 'maintenance');
            const isUpcoming = line.status === 'upcoming';

            return (
              <div
                key={line.id}
                id={`status-card-${line.id}`}
                className={`relative rounded-2xl p-4 sm:p-5 shadow-xl border overflow-hidden flex items-center justify-between transition-all ${
                  isUpcoming
                    ? 'bg-slate-900/30 backdrop-blur-md border-white/5 opacity-80'
                    : 'bg-slate-900/50 backdrop-blur-lg border-white/10 hover:border-white/20'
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
                      <h2 className="text-lg font-bold text-white">{line.name}</h2>
                      {isUpcoming ? (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider bg-slate-800 text-slate-400 border border-white/10 shadow-xs">
                          NOT OPERATIONAL • UPCOMING
                        </span>
                      ) : (
                        <>
                          {hasDelay && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-xs">
                              REGULATED
                            </span>
                          )}
                          {hasMaint && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-xs">
                              MAINTENANCE
                            </span>
                          )}
                        </>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold mt-0.5">
                      {isUpcoming ? (
                        <span className="text-slate-400">
                          {line.serviceStartDate
                            ? `Opening target: ${new Date(line.serviceStartDate).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })} • Phase 2/3`
                            : 'Under construction • Commercial trials pending'}
                        </span>
                      ) : hasDelay ? (
                        <>
                          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                          <span className="text-amber-400">Headway adjustment active</span>
                        </>
                      ) : hasMaint ? (
                        <>
                          <Wrench className="w-4 h-4 text-amber-400 shrink-0" />
                          <span className="text-amber-300">Scheduled maintenance sector</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span className="text-emerald-400">Operational • Regular headway ({line.headwaysMinutes.peak} min peak)</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="text-right hidden sm:block">
                  <div className="text-xs font-bold text-slate-200">
                    {isUpcoming ? 'Phase 2/3 Project' : `${line.headwaysMinutes.peak} min Headway`}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {line.termini.startName} ⇄ {line.termini.endName}
                  </div>
                </div>
              </div>
            );
          })}
        </div>


        {/* GTFS DATA PIPELINE & HYBRID ENGINE MONITOR CARD */}
        <div
          id="gtfs-pipeline-card"
          className="bg-slate-900/70 backdrop-blur-xl border border-white/15 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 relative overflow-hidden"
        >

          <div className="flex items-start justify-between flex-wrap gap-2">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 flex items-center justify-center shadow-inner">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-base text-white">
                    GTFS Hybrid Data Pipeline
                  </h3>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                      feedState.status === 'connected'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    }`}
                  >
                    {feedState.status === 'connected' ? 'Live RT Stream Active' : 'Static Baseline Fallback'}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Static schedule baseline layered with real-time IUDX telemetry & trip delays
                </p>
              </div>
            </div>

            {/* Downtime Simulation Switch Button */}
            <button
              id="btn-toggle-gtfs-downtime"
              onClick={handleToggleDowntime}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all border flex items-center gap-1.5 active:scale-95 shadow-sm ${
                feedState.isSimulatedDowntime
                  ? 'bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-200 border-emerald-500/40'
                  : 'bg-amber-600/30 hover:bg-amber-600/50 text-amber-200 border-amber-500/40'
              }`}
            >
              {feedState.isSimulatedDowntime ? (
                <>
                  <Zap className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Restore Live Feed</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                  <span>Simulate RT Downtime</span>
                </>
              )}
            </button>
          </div>

          {/* 2-Column Metrics: GTFS Static Baseline & GTFS Realtime Stream */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
            {/* Left: GTFS Static Baseline */}
            <div className="bg-slate-950/60 rounded-2xl p-4 border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-bold text-xs text-slate-200">
                  <FileCheck className="w-4 h-4 text-purple-400" />
                  <span>1. GTFS Static Baseline</span>
                </div>
                <button
                  onClick={handleCheckStaticUpdates}
                  disabled={isCheckingStatic}
                  className="text-[10px] font-bold text-purple-300 hover:text-purple-200 flex items-center gap-1 bg-purple-500/20 px-2 py-0.5 rounded-md border border-purple-500/30 transition-all cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${isCheckingStatic ? 'animate-spin' : ''}`} />
                  <span>Check Checksum</span>
                </button>
              </div>

              <div className="text-[11px] space-y-1.5 text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-400 font-medium">Release Version:</span>
                  <span className="font-mono text-white">{staticMeta.version}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-medium">MD5 Checksum:</span>
                  <span className="font-mono text-purple-300">{staticMeta.checksum.slice(0, 14)}...</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-medium">Dataset Scope:</span>
                  <span className="font-bold text-slate-200">{staticMeta.totalStops} Stops • {staticMeta.totalTrips} Trips</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-medium">Validation Strategy:</span>
                  <span className="text-emerald-400 font-semibold">Weekly Checksum (Zero Hard Refreshes)</span>
                </div>
              </div>

              {staticCheckMessage && (
                <div className="mt-2 p-2 rounded-xl bg-purple-950/60 border border-purple-500/40 text-[10px] text-purple-200">
                  {staticCheckMessage}
                </div>
              )}
            </div>

            {/* Right: GTFS Realtime Stream */}
            <div className="bg-slate-950/60 rounded-2xl p-4 border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-bold text-xs text-slate-200">
                  <Activity className="w-4 h-4 text-emerald-400" />
                  <span>2. GTFS Realtime (IUDX Stream)</span>
                </div>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                    feedState.status === 'connected'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  }`}
                >
                  {feedState.status === 'connected' ? 'Connected' : 'Offline / Fallback'}
                </span>
              </div>

              <div className="text-[11px] space-y-1.5 text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-400 font-medium">Data Provider:</span>
                  <span className="text-white font-bold">{feedState.provider}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-medium">Stream Interval:</span>
                  <span className="text-emerald-300 font-mono font-bold">15s Poller (Sync in {feedState.nextPollCountdownSeconds}s)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-medium">Stream Latency:</span>
                  <span className="font-mono text-slate-200">{feedState.latencyMs} ms</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-medium">Active Realtime Trains:</span>
                  <span className="font-mono text-white font-bold">{feedState.activeVehiclesCount} Live Vehicles</span>
                </div>
              </div>
            </div>
          </div>

          {/* Hybrid Matcher Pipeline Explanatory Banner */}
          <div className="bg-purple-950/20 border border-purple-500/30 rounded-2xl p-3 flex items-center justify-between flex-wrap gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-300">
              <Layers className="w-4 h-4 text-purple-400 shrink-0" />
              <span>
                <span className="font-bold text-white">Hybrid Match Logic:</span> Correlating <code className="font-mono text-purple-300">trip_id</code> and <code className="font-mono text-purple-300">stop_id</code> to apply delays (<code className="font-mono text-amber-300">+delay_seconds</code>) to static baseline timetables.
              </span>
            </div>
          </div>
        </div>

        {/* Crowdsourced Sensor Mesh summary widget */}
        <div className="bg-slate-900/70 backdrop-blur-xl border border-white/15 text-white rounded-3xl p-5 shadow-2xl relative overflow-hidden">
          <div className="absolute -right-8 -bottom-8 w-36 h-36 bg-purple-500/20 rounded-full blur-2xl pointer-events-none" />
          <div className="relative z-10 flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3.5">
              <div
                className={`w-11 h-11 rounded-2xl border flex items-center justify-center shadow-inner ${
                  isBroadcasting
                    ? 'bg-emerald-500/20 border-emerald-500/30 text-emerald-400'
                    : 'bg-slate-800/80 border-white/10 text-slate-400'
                }`}
              >
                <Radio className={`w-5 h-5 ${isBroadcasting ? 'animate-pulse' : ''}`} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-sm text-white">Live Crowdsource Mesh</h3>
                  <span className="text-[10px] font-bold text-slate-400">
                    ({activeRiders} on-train)
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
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
                  : 'bg-slate-800 text-slate-400 border-white/10'
              }`}
            >
              {isBroadcasting ? 'Broadcasting Live' : 'Standby (Not on Train)'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};




