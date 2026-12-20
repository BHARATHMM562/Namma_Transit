import React, { useEffect, useState } from 'react';
import {
  MapPin,
  ArrowRight,
  Accessibility,
  Bus,
  WifiOff,
  LocateFixed,
  Clock,
  CreditCard,
  BriefcaseMedical,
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
            <h2 className={`text-xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {feedState.status === 'connected' ? 'Live Platform Arrivals' : 'Scheduled Platform Arrivals'}
            </h2>
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black tracking-wider uppercase border shadow-xs ${
                !isOperational
                  ? isDark ? 'bg-slate-800 text-slate-400 border-white/10' : 'bg-slate-100 text-slate-600 border-slate-300'
                  : feedState.status === 'connected'
                  ? 'bg-emerald-500/20 dark:bg-emerald-500/20 light:bg-emerald-100 text-emerald-400 dark:text-emerald-300 light:text-emerald-950 border-emerald-500/30'
                  : 'bg-amber-500/20 dark:bg-amber-500/20 light:bg-amber-100 text-amber-400 dark:text-amber-300 light:text-amber-950 border-amber-500/40'
              }`}
            >
              {!isOperational ? (
                <span>NOT OPERATIONAL</span>
              ) : feedState.status === 'connected' ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-live-pulse"></span>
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
            <div className={`p-6 text-center rounded-2xl border text-xs space-y-1.5 ${
              isDark ? 'bg-slate-900/60 border-white/10 text-slate-400' : 'bg-white border-slate-200 text-slate-600 shadow-sm'
            }`}>
              <div className={`font-bold text-sm ${isDark ? 'text-white' : 'text-slate-900'}`}>No Active Train Service</div>
              <p className="max-w-md mx-auto">
                This station is located on a corridor currently under construction. Live train tracking and route planning will activate automatically once commercial revenue operations commence.
              </p>
            </div>
          ) : (
            <>
              {/* Offline Fallback Notice */}
              {feedState.status === 'offline_fallback' && (
                <div className={`mb-3 p-3 rounded-2xl border text-xs flex items-center gap-2 ${
                  isDark
                    ? 'bg-amber-950/30 border-amber-500/30 text-amber-200'
                    : 'bg-amber-50 border-amber-300 text-amber-950 font-medium shadow-xs'
                }`}>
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
                  className={`card-tactile relative backdrop-blur-lg rounded-2xl p-4 sm:p-5 shadow-xl border overflow-hidden transition-all ${
                    isDark
                      ? 'bg-slate-900/50 border-white/10 hover:border-white/20 hover:bg-slate-900/60'
                      : 'bg-white border-slate-200/90 hover:border-slate-300 shadow-sm'
                  }`}
                >
                  {/* Left Colored Stripe */}
                  <div
                    className="absolute left-0 top-0 bottom-0 w-2 shadow-[0_0_12px_rgba(255,255,255,0.3)]"
                    style={{ backgroundColor: lineColor }}
                  />

                  <div className="pl-3">
                    {/* Direction label with Delay indicator */}
                    <div className={`text-[11px] font-bold uppercase tracking-wider flex items-center justify-between gap-1.5 mb-1.5 ${
                      isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}>
                      <div className="flex items-center gap-1.5">
                        <span>{platform.arrow}</span>
                        <span>{platform.direction}</span>
                      </div>

                      {platform.isLiveRT ? (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.2 rounded-full border ${
                            isDelayed
                              ? 'bg-amber-500/20 text-amber-300 dark:text-amber-300 light:text-amber-950 border-amber-500/40'
                              : 'bg-emerald-500/20 text-emerald-300 dark:text-emerald-300 light:text-emerald-950 border-emerald-500/30'
                          }`}
                        >
                          {platform.delayStatusText}
                        </span>
                      ) : (
                        <span className={`text-[10px] font-bold px-2 py-0.2 rounded-full border ${
                          isDark ? 'bg-slate-800 text-slate-400 border-white/10' : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}>
                          Static Baseline
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between">
                      {/* Platform Title */}
                      <div className={`text-lg font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        Platform {platform.platformNumber}
                      </div>

                      {/* Arrival Badge */}
                      <div className="flex flex-col items-end">
                        <div
                          className={`px-3 py-1 rounded-xl text-xs font-bold font-mono tracking-tight shadow-md backdrop-blur-md border tabular-nums ${
                            isArriving ? 'animate-pulse' : ''
                          }`}
                          style={{
                            backgroundColor: !platform.isLiveRT
                              ? isDark ? 'rgba(30, 41, 59, 0.8)' : '#f1f5f9'
                              : `${lineColor}25`,
                            color: !platform.isLiveRT ? (isDark ? '#cbd5e1' : '#0f172a') : (isDark ? lineColor : '#000000'),
                            borderColor: !platform.isLiveRT
                              ? isDark ? 'rgba(255, 255, 255, 0.1)' : '#cbd5e1'
                              : `${lineColor}50`,
                          }}
                        >
                          {platform.statusBadge}
                        </div>
                        <span className={`text-[11px] mt-1 font-medium tabular-nums ${
                          isDark ? 'text-slate-400' : 'text-slate-600'
                        }`}>
                          {platform.subsequentArrivalMinutes > 0
                            ? `Next: ${platform.subsequentArrivalMinutes} mins`
                            : 'No active service'}
                        </span>
                      </div>
                    </div>

                    {/* Horizontal Progress Bar */}
                    <div className={`mt-3.5 w-full h-1.5 rounded-full overflow-hidden border ${
                      isDark ? 'bg-slate-800/80 border-white/5' : 'bg-slate-200 border-slate-300/60'
                    }`}>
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
            <div className={`backdrop-blur-lg rounded-3xl p-5 shadow-xl border space-y-3.5 ${
              isDark ? 'bg-slate-900/50 border-white/10' : 'bg-white border-slate-200 shadow-sm'
            }`}>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-5 h-5 text-purple-400" />
                  <h2 className={`text-base sm:text-lg font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    First & Last Train Timings
                  </h2>
                </div>
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 dark:text-purple-300 light:text-purple-950 border border-purple-500/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-live-pulse" />
                  <span>Today: {stnTimings.dayName}</span>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {stnTimings.directions.map((dir, idx) => (
                  <div
                    key={`${dir.lineId}_${idx}`}
                    className={`p-3.5 rounded-2xl border relative overflow-hidden ${
                      isDark ? 'bg-slate-950/60 border-white/10' : 'bg-slate-50 border-slate-200/90 shadow-xs'
                    }`}
                  >
                    <div
                      className="absolute left-0 top-0 bottom-0 w-1.5"
                      style={{ backgroundColor: dir.lineColor }}
                    />
                    <div className="pl-1.5">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className={`font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>{dir.directionName}</span>
                        <span
                          className="text-[9px] font-black uppercase px-2 py-0.2 rounded text-white"
                          style={{ backgroundColor: dir.lineColor }}
                        >
                          {dir.lineName}
                        </span>
                      </div>
                      <div className={`grid grid-cols-2 gap-2 pt-2 border-t text-xs ${
                        isDark ? 'border-white/10' : 'border-slate-200'
                      }`}>
                        <div>
                          <div className={`text-[10px] font-bold uppercase ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>First Train</div>
                          <div className={`font-extrabold text-sm mt-0.5 tabular-nums ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>{dir.firstTrain}</div>
                        </div>
                        <div>
                          <div className={`text-[10px] font-bold uppercase ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Last Train</div>
                          <div className={`font-extrabold text-sm mt-0.5 tabular-nums ${isDark ? 'text-purple-400' : 'text-purple-800'}`}>{dir.lastTrain}</div>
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
          <h2 className={`text-lg font-bold tracking-tight mb-3.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
            Station Facilities
          </h2>

          <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
            {station.facilities.map((facility) => {
              let icon: React.ReactNode;
              let title = '';
              let subtitle = '';

              switch (facility) {
                case 'parking':
                  icon = <span className="font-black text-lg">P</span>;
                  title = 'Parking';
                  subtitle = '2 & 4 Wheelers';
                  break;
                case 'lift':
                  icon = <Accessibility className="w-6 h-6 stroke-[2.2]" />;
                  title = 'Lift / Elevator';
                  subtitle = 'All Platforms';
                  break;
                case 'restrooms':
                  icon = (
                    <svg className="w-6 h-6 stroke-[2.2]" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <path d="M7 21v-4a2 2 0 0 1 2-2h0a2 2 0 0 1 2 2v4" />
                      <path d="M17 21v-4a2 2 0 0 0-2-2h0a2 2 0 0 0-2 2v4" />
                      <circle cx="9" cy="5" r="2" />
                      <circle cx="15" cy="5" r="2" />
                    </svg>
                  );
                  title = 'Restrooms';
                  subtitle = 'Concourse Level';
                  break;
                case 'feederBus':
                  icon = <Bus className="w-6 h-6 stroke-[2.2]" />;
                  title = 'BMTC Feeder';
                  subtitle = 'Bay 1 & 2';
                  break;
                case 'atm':
                  icon = <CreditCard className="w-6 h-6 stroke-[2.2]" />;
                  title = 'ATM';
                  subtitle = 'Concourse Level';
                  break;
                case 'firstAid':
                  icon = <BriefcaseMedical className="w-6 h-6 stroke-[2.2]" />;
                  title = 'First Aid';
                  subtitle = 'Station Control';
                  break;
                case 'wheelchair':
                  icon = <Accessibility className="w-6 h-6 stroke-[2.2]" />;
                  title = 'Wheelchair';
                  subtitle = 'Step-free Access';
                  break;
              }

              return (
                <div
                  key={facility}
                  className={`card-tactile backdrop-blur-lg rounded-2xl p-4 border shadow-lg flex flex-col items-center justify-center text-center transition-all ${
                    isDark ? 'bg-slate-900/50 border-white/10 hover:border-white/20' : 'bg-white border-slate-200 hover:border-slate-300 shadow-sm'
                  }`}
                >
                  <div className="w-12 h-12 rounded-2xl bg-purple-500/20 text-purple-300 dark:text-purple-300 light:text-purple-900 border border-purple-500/30 flex items-center justify-center mb-2 shadow-inner">
                    {icon}
                  </div>
                  <span className={`text-xs font-bold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>{title}</span>
                  <span className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{subtitle}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
