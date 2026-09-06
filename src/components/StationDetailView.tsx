import React, { useEffect, useState } from 'react';
import {
  MapPin,
  Radio,
  ArrowRight,
  Accessibility,
  Car,
  Bus,
  HeartHandshake,
  Share2,
  WifiOff,
  LocateFixed,
  Footprints,
  Clock,
} from 'lucide-react';
import { STATIONS } from '../data/gtfsData';
import { LINES_CONFIG, getLineColor, isStationOperational } from '../config/lines.config';
import { positionEngine } from '../services/positionEngine';
import { gtfsRealtimeService } from '../services/gtfsRealtimeService';
import { userLocationService } from '../services/userLocationService';
import { settingsService } from '../services/settingsService';
import { timingsService } from '../services/timingsService';
import { GlassStationSelect } from './GlassStationSelect';
import { GTFSRealtimeFeedState, UserLocationState } from '../types';

interface StationDetailViewProps {
  stationId: string;
  onSelectStation: (stationId: string) => void;
  onPlanTripFromStation: (stationId: string) => void;
}

export const StationDetailView: React.FC<StationDetailViewProps> = ({
  stationId,
  onSelectStation,
  onPlanTripFromStation,
}) => {
  const [currentStationId, setCurrentStationId] = useState(stationId || 'majestic');
  const [arrivals, setArrivals] = useState(positionEngine.getStationArrivals(currentStationId));
  const [feedState, setFeedState] = useState<GTFSRealtimeFeedState>(gtfsRealtimeService.getFeedState());
  const [userLocState, setUserLocState] = useState<UserLocationState>(userLocationService.getState());
  const [isDark, setIsDark] = useState<boolean>(settingsService.isDark());
  const [, setTick] = useState(0);

  useEffect(() => {
    setCurrentStationId(stationId);
  }, [stationId]);

  // Update arrivals countdown every 3 seconds & listen to GTFS-RT and User Location streams
  useEffect(() => {
    const unsubRT = gtfsRealtimeService.subscribe(() => {
      setFeedState(gtfsRealtimeService.getFeedState());
      setArrivals(positionEngine.getStationArrivals(currentStationId));
    });

    const unsubLoc = userLocationService.subscribe(() => {
      setUserLocState(userLocationService.getState());
    });

    const unsubSettings = settingsService.subscribe(() => {
      setIsDark(settingsService.isDark());
    });

    const interval = setInterval(() => {
      setArrivals(positionEngine.getStationArrivals(currentStationId));
      setTick((t) => t + 1);
    }, 3000);

    return () => {
      unsubRT();
      unsubLoc();
      unsubSettings();
      clearInterval(interval);
    };
  }, [currentStationId]);

  const station = STATIONS[currentStationId] || STATIONS.majestic;
  const isMajestic = station.id === 'majestic';
  const isOperational = isStationOperational(station.id);

  return (
    <div id="station-detail-view" className="w-full pb-24 min-h-screen">
      {/* Station Selector Dropdown Strip with Frosted Glass */}
      <div className={`relative z-30 backdrop-blur-xl border-b px-4 py-2.5 flex items-center justify-between shadow-lg gap-3 ${
        isDark ? 'bg-slate-900/60 border-white/10' : 'bg-white/90 border-slate-200 shadow-sm'
      }`}>
        <div className="flex-1 max-w-sm">
          <GlassStationSelect
            id="select-station-picker"
            value={currentStationId}
            onChange={(newId) => {
              setCurrentStationId(newId);
              onSelectStation(newId);
            }}
            variant="compact"
          />
        </div>

        {isOperational ? (
          <button
            id="btn-plan-from-station"
            onClick={() => onPlanTripFromStation(station.id)}
            className={`px-3.5 py-2 rounded-xl border font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm active:scale-95 shrink-0 cursor-pointer ${
              isDark
                ? 'bg-purple-600/30 hover:bg-purple-600/50 text-purple-200 border-purple-500/40'
                : 'bg-purple-600 hover:bg-purple-500 text-white font-black border-purple-600 shadow-md shadow-purple-600/20'
            }`}
          >
            <span>Plan From Here</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <div className={`px-3.5 py-2 rounded-xl border font-bold text-xs flex items-center gap-1.5 shrink-0 ${
            isDark ? 'bg-slate-800/80 border-white/10 text-slate-400' : 'bg-slate-100 border-slate-300 text-slate-600'
          }`}>
            <span>Not Operational</span>
          </div>
        )}
      </div>


      {/* Hero Station Banner */}
      <div className="relative w-full h-56 sm:h-64 bg-slate-950 overflow-hidden border-b border-white/10">
        {/* Background Image / Architectural Overlay */}
        <div
          className="absolute inset-0 bg-cover bg-center opacity-60"
          style={{
            backgroundImage: isMajestic
              ? `url('https://images.unsplash.com/photo-1596176530529-78163a4f7af2?q=80&w=1200&auto=format&fit=crop')`
              : `url('https://images.unsplash.com/photo-1570125909232-eb263c188f7e?q=80&w=1200&auto=format&fit=crop')`,
          }}
        />
        {/* Deep Dark Frosted Gradient Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#020617] via-slate-950/70 to-slate-900/40 backdrop-blur-[2px]" />

        {/* Station Details overlay */}
        <div className="absolute bottom-0 left-0 right-0 p-5 text-white">
          {/* Line badges */}
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            {station.lines.map((lineId) => {
              const line = LINES_CONFIG[lineId];
              const isDark = settingsService.isDark();
              const lineColor = getLineColor(lineId, isDark);
              return (
                <span
                  key={lineId}
                  className="px-3 py-1 rounded-full text-[10px] font-black tracking-wider uppercase shadow-lg text-white border border-white/30 backdrop-blur-md"
                  style={{ backgroundColor: lineColor }}
                >
                  {line?.name.toUpperCase() || lineId}
                </span>
              );
            })}
          </div>


          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white drop-shadow-md">
            {station.name}
          </h1>

          <div className="flex items-center gap-1.5 text-slate-300 text-xs sm:text-sm font-medium mt-1">
            <MapPin className="w-4 h-4 text-purple-400 shrink-0" />
            <span>
              {station.isInterchange ? 'Majestic Interchange' : `${station.lines[0]?.toUpperCase()} LINE`}
            </span>
            <span className="mx-1.5 opacity-40">•</span>
            <span className="font-kannada text-slate-300">{station.kannadaName}</span>
          </div>

          {/* User Live Distance & Walk Time Badge */}
          {(() => {
            const userDist = userLocationService.getDistanceToStation(currentStationId);
            if (!userDist) return null;
            return (
              <div className="inline-flex items-center gap-1.5 mt-2.5 px-3 py-1 rounded-full bg-cyan-950/60 text-cyan-300 border border-cyan-500/40 text-xs font-bold backdrop-blur-md shadow-lg">
                <LocateFixed className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                <span>
                  {userDist.distanceMeters <= 120
                    ? 'You are currently at this station'
                    : `${userDist.distanceText} from your live location (${userDist.walkMinutes} min walk)`}
                </span>
              </div>
            );
          })()}

          {!isOperational && (
            <div className="inline-flex items-center gap-1.5 mt-2 ml-2 px-3 py-1 rounded-full bg-pink-950/70 text-pink-200 border border-pink-500/40 text-xs font-bold backdrop-blur-md shadow-lg">
              <span>🚧 Under Construction (No Active Trains)</span>
            </div>
          )}
        </div>
      </div>


      {/* Main Content Area */}
      <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
        {/* Section: Live Arrivals */}
        <div>
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-xl font-bold tracking-tight text-white">
              {feedState.status === 'connected' ? 'Live Platform Arrivals' : 'Scheduled Platform Arrivals'}
            </h2>
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black tracking-wider uppercase border shadow-xs ${
                !isOperational
                  ? 'bg-slate-800 text-slate-400 border-white/10'
                  : feedState.status === 'connected'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
              }`}
            >
              {!isOperational ? (
                <span>NOT OPERATIONAL</span>
              ) : feedState.status === 'connected' ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
                  <span>LIVE GTFS-RT</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                  <span>SCHEDULED</span>
                </>
              )}
            </div>
          </div>

          {!isOperational ? (
            <div className="p-6 text-center rounded-2xl bg-slate-900/60 border border-white/10 text-slate-400 text-xs space-y-1.5">
              <div className="font-bold text-white text-sm">No Active Train Service</div>
              <p className="max-w-md mx-auto">
                This station is located on a corridor currently under construction. Live train tracking and route planning will activate automatically once commercial revenue operations commence.
              </p>
            </div>
          ) : (
            <>
              {/* Offline Fallback Notice */}
              {feedState.status === 'offline_fallback' && (
                <div className="mb-3 p-3 rounded-2xl bg-amber-950/30 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2">
                  <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>GTFS-RT disconnected — displaying static baseline schedule without active delays.</span>
                </div>
              )}

          {/* Platform Arrival Cards with Frosted Glass */}
          <div className="space-y-3">
            {arrivals.map((platform) => {
              const isDark = settingsService.isDark();
              const lineColor = getLineColor(platform.lineId, isDark);
              const line = LINES_CONFIG[platform.lineId] || LINES_CONFIG.purple;
              const isArriving = platform.statusBadge === 'Arriving';
              const isDelayed = platform.delaySeconds > 0;

              return (
                <div
                  key={`${platform.platformNumber}_${platform.direction}`}
                  id={`platform-card-${platform.platformNumber}`}
                  className="relative bg-slate-900/50 backdrop-blur-lg rounded-2xl p-4 sm:p-5 shadow-xl border border-white/10 overflow-hidden transition-all hover:border-white/20 hover:bg-slate-900/60"
                >
                  {/* Left Colored Stripe */}
                  <div
                    className="absolute left-0 top-0 bottom-0 w-2 shadow-[0_0_12px_rgba(255,255,255,0.3)]"
                    style={{ backgroundColor: lineColor }}
                  />


                  <div className="pl-3">
                    {/* Direction label with Delay indicator */}
                    <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between gap-1.5 mb-1.5">
                      <div className="flex items-center gap-1.5">
                        <span>{platform.arrow}</span>
                        <span>{platform.direction}</span>
                      </div>

                      {platform.isLiveRT ? (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.2 rounded-full border ${
                            isDelayed
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                              : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                          }`}
                        >
                          {platform.delayStatusText}
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold px-2 py-0.2 rounded-full bg-slate-800 text-slate-400 border border-white/10">
                          Static Baseline
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between">
                      {/* Platform Title */}
                      <div className="text-lg font-extrabold text-white">
                        Platform {platform.platformNumber}
                      </div>

                      {/* Arrival Badge */}
                      <div className="flex flex-col items-end">
                        <div
                          className={`px-3 py-1 rounded-xl text-xs font-bold font-mono tracking-tight shadow-md backdrop-blur-md border ${
                            isArriving ? 'animate-pulse' : ''
                          }`}
                          style={{
                            backgroundColor: !platform.isLiveRT
                              ? 'rgba(30, 41, 59, 0.8)'
                              : `${lineColor}25`,
                            color: !platform.isLiveRT ? '#cbd5e1' : lineColor,
                            borderColor: !platform.isLiveRT
                              ? 'rgba(255, 255, 255, 0.1)'
                              : `${lineColor}50`,
                          }}
                        >
                          {platform.statusBadge}
                        </div>
                        <span className="text-[11px] text-slate-400 mt-1 font-medium">
                          {platform.subsequentArrivalMinutes > 0
                            ? `Next: ${platform.subsequentArrivalMinutes} mins`
                            : 'No active service'}
                        </span>
                      </div>

                    </div>


                    {/* Horizontal Progress Bar */}
                    <div className="mt-3.5 w-full bg-slate-800/80 h-1.5 rounded-full overflow-hidden border border-white/5">
                      <div
                        className="h-full rounded-full transition-all duration-1000 shadow-xs"
                        style={{
                          backgroundColor: lineColor,
                          width: `${platform.progressPercent}%`,
                        }}
                      />
                    </div>

                  </div>
                </div>
              );
            })}
          </div>
            </>
          )}
        </div>

        {/* Section: Dynamic Operating Timings (Day-Aware) */}
        {(() => {
          const stnTimings = timingsService.getStationDayTimings(currentStationId);
          return (
            <div className="bg-slate-900/50 backdrop-blur-lg rounded-3xl p-5 shadow-xl border border-white/10 space-y-3.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-5 h-5 text-purple-400" />
                  <h2 className="text-base sm:text-lg font-black text-white">
                    First & Last Train Timings
                  </h2>
                </div>
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Today: {stnTimings.dayName}</span>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {stnTimings.directions.map((dir, idx) => (
                  <div
                    key={`${dir.lineId}_${idx}`}
                    className="p-3.5 bg-slate-950/60 rounded-2xl border border-white/10 relative overflow-hidden"
                  >
                    <div
                      className="absolute left-0 top-0 bottom-0 w-1.5"
                      style={{ backgroundColor: dir.lineColor }}
                    />
                    <div className="pl-1.5">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-extrabold text-white">{dir.directionName}</span>
                        <span
                          className="text-[9px] font-black uppercase px-2 py-0.2 rounded text-white"
                          style={{ backgroundColor: dir.lineColor }}
                        >
                          {dir.lineName}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 text-xs">
                        <div>
                          <div className="text-[10px] font-bold text-slate-400 uppercase">First Train</div>
                          <div className="font-extrabold text-emerald-400 text-sm mt-0.5">{dir.firstTrain}</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold text-slate-400 uppercase">Last Train</div>
                          <div className="font-extrabold text-purple-300 text-sm mt-0.5">{dir.lastTrain}</div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {/* Section: Station Facilities */}
        <div>
          <h2 className="text-lg font-bold tracking-tight text-white mb-3.5">
            Station Facilities
          </h2>

          <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
            {/* Parking */}
            <div className="bg-slate-900/50 backdrop-blur-lg rounded-2xl p-4 border border-white/10 shadow-lg flex flex-col items-center justify-center text-center hover:border-white/20 transition-colors">
              <div className="w-12 h-12 rounded-2xl bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center justify-center font-black text-lg mb-2 shadow-inner">
                P
              </div>
              <span className="text-xs font-bold text-slate-200">Parking</span>
              <span className="text-[10px] text-slate-400">2 & 4 Wheelers</span>
            </div>

            {/* Lift */}
            <div className="bg-slate-900/50 backdrop-blur-lg rounded-2xl p-4 border border-white/10 shadow-lg flex flex-col items-center justify-center text-center hover:border-white/20 transition-colors">
              <div className="w-12 h-12 rounded-2xl bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center justify-center mb-2 shadow-inner">
                <Accessibility className="w-6 h-6 stroke-[2.2]" />
              </div>
              <span className="text-xs font-bold text-slate-200">Lift / Elevator</span>
              <span className="text-[10px] text-slate-400">All Platforms</span>
            </div>

            {/* Restrooms */}
            <div className="bg-slate-900/50 backdrop-blur-lg rounded-2xl p-4 border border-white/10 shadow-lg flex flex-col items-center justify-center text-center hover:border-white/20 transition-colors">
              <div className="w-12 h-12 rounded-2xl bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center justify-center mb-2 shadow-inner">
                <svg className="w-6 h-6 stroke-[2.2]" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  <path d="M7 21v-4a2 2 0 0 1 2-2h0a2 2 0 0 1 2 2v4" />
                  <path d="M17 21v-4a2 2 0 0 0-2-2h0a2 2 0 0 0-2 2v4" />
                  <circle cx="9" cy="5" r="2" />
                  <circle cx="15" cy="5" r="2" />
                </svg>
              </div>
              <span className="text-xs font-bold text-slate-200">Restrooms</span>
              <span className="text-[10px] text-slate-400">Concourse Level</span>
            </div>

            {/* Feeder Bus */}
            <div className="bg-slate-900/50 backdrop-blur-lg rounded-2xl p-4 border border-white/10 shadow-lg flex flex-col items-center justify-center text-center hover:border-white/20 transition-colors">
              <div className="w-12 h-12 rounded-2xl bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center justify-center mb-2 shadow-inner">
                <Bus className="w-6 h-6 stroke-[2.2]" />
              </div>
              <span className="text-xs font-bold text-slate-200">BMTC Feeder</span>
              <span className="text-[10px] text-slate-400">Bay 1 & 2</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
