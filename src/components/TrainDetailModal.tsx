import React, { useState, useEffect } from 'react';
import { X, Train, Radio, Users, AlertTriangle, ShieldCheck, Lock } from 'lucide-react';
import { TrainPosition } from '../types';
import { LINES_CONFIG, getLineColor } from '../config/lines.config';
import { STATIONS } from '../data/gtfsData';
import { crowdsourceStore } from '../services/crowdsourceStore';
import { useTheme } from '../context/ThemeContext';
import { userLocationService, computeDistanceMeters } from '../services/userLocationService';

interface TrainDetailModalProps {
  train: TrainPosition | null;
  onClose: () => void;
  onSelectStation: (stationId: string) => void;
}

export const TrainDetailModal: React.FC<TrainDetailModalProps> = ({ train, onClose, onSelectStation }) => {
  const [activeRide, setActiveRide] = useState(crowdsourceStore.getActiveRide());
  const { isDark } = useTheme();

  useEffect(() => {
    return crowdsourceStore.subscribe(() => {
      setActiveRide(crowdsourceStore.getActiveRide());
    });
  }, []);

  if (!train) return null;

  const line = LINES_CONFIG[train.lineId] || LINES_CONFIG.purple;
  const lineColor = getLineColor(train.lineId, isDark);
  const curStation = STATIONS[train.currentStationId];
  const nextStation = STATIONS[train.nextStationId];
  const isMyTrain = activeRide.isRiding && activeRide.tripId === train.tripId;

  // Real GPS proximity check (must be within 500m of train's live location)
  const locState = userLocationService.getState();
  const proximityMeters = locState.coords
    ? computeDistanceMeters(locState.coords.lat, locState.coords.lon, train.lat, train.lon)
    : null;
  const isNearTrain = proximityMeters !== null && proximityMeters <= 500;

  const handleToggleRiding = () => {
    if (isMyTrain) {
      crowdsourceStore.stopRiding();
    } else {
      if (!isNearTrain && !locState.isRidingTrain) {
        return; // Guard against distant spoofing
      }
      crowdsourceStore.startRiding(train.tripId, train.lineId, false);
    }
  };

  return (
    <div
      id="train-detail-modal-backdrop"
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        id="train-detail-modal"
        className={`w-full max-w-lg backdrop-blur-2xl rounded-t-3xl sm:rounded-3xl shadow-[0_16px_50px_rgba(0,0,0,0.5)] border overflow-hidden animate-material-in max-h-[85vh] flex flex-col ${
          isDark
            ? 'bg-slate-900/95 border-white/15 text-white'
            : 'bg-white/95 border-slate-200 text-slate-900'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Strip with Line Color */}
        <div
          className="p-5 text-white flex items-center justify-between relative border-b border-white/15"
          style={{ backgroundColor: `${lineColor}dd` }}
        >

          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-white border border-white/30 shadow-md">
              <Train className="w-6 h-6 stroke-[2.2]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-sm tracking-wider bg-black/40 px-2 py-0.5 rounded-md border border-white/20">
                  {train.trainId}
                </span>
                <span className="text-xs uppercase tracking-wider font-semibold opacity-90">
                  {line.name}
                </span>
              </div>
              <h2 className="text-xl font-bold tracking-tight mt-0.5 text-white">
                {train.headsign}
              </h2>
            </div>
          </div>

          <button
            id="btn-close-train-modal"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors active:scale-95 border border-white/20"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Short-Turn Alert Banner if applicable */}
        {train.isShortTurn && (
          <div className="bg-amber-500/20 backdrop-blur-md border-b border-amber-500/30 px-4 py-3 flex items-start gap-3 text-amber-200">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs">
              <span className="font-bold text-amber-300">Short-Turning Service:</span> This train terminates early at{' '}
              <span className="font-semibold underline text-white">{train.headsign.replace('To ', '')}</span>. Passengers traveling beyond this station should wait for the next service.
            </div>
          </div>
        )}

        <div className="p-5 space-y-5 overflow-y-auto">
          {/* Tracking Source Status */}
          <div
            className={`p-3.5 rounded-2xl border flex items-center justify-between transition-all ${
              train.isRiderVerifiedExact && train.crowdsourcedRiderCount > 0
                ? 'bg-emerald-950/40 border-emerald-500/50 shadow-[0_0_15px_rgba(16,185,129,0.2)]'
                : train.source === 'gtfs_rt' || train.source === 'live'
                ? 'bg-slate-800/70 border-emerald-500/30'
                : 'bg-slate-800/70 border-white/10'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-3.5 h-3.5 rounded-full shrink-0 ${
                  train.isRiderVerifiedExact && train.crowdsourcedRiderCount > 0
                    ? 'bg-emerald-400 animate-ping shadow-[0_0_8px_#34d399]'
                    : train.source === 'gtfs_rt' || train.source === 'live'
                    ? 'bg-emerald-400 animate-ping'
                    : 'bg-purple-400'
                }`}
              />
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-white flex items-center gap-1.5 flex-wrap">
                  {train.isRiderVerifiedExact && train.crowdsourcedRiderCount > 0 ? (
                    <>
                      <span>Exact Location (Passenger GPS)</span>
                      <span className="px-1.5 py-0.5 text-[9px] bg-emerald-400 text-slate-950 border border-white rounded font-black tracking-wider uppercase">
                        Exact GPS
                      </span>
                    </>
                  ) : train.source === 'gtfs_rt' || train.source === 'live' ? (
                    <>
                      <span>Live Telemetry Active</span>
                      <span className="px-1.5 py-0.5 text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded font-semibold">
                        Live RT
                      </span>
                    </>
                  ) : (
                    <>
                      <span>Schedule Estimate</span>
                      <span className="px-1.5 py-0.5 text-[10px] bg-purple-500/20 text-purple-300 border border-purple-500/30 rounded font-semibold">
                        Interpolated
                      </span>
                    </>
                  )}
                </div>
                <div className="text-[11px] text-slate-400 truncate mt-0.5">
                  {train.isRiderVerifiedExact && train.crowdsourcedRiderCount > 0
                    ? `Position calibrated from ${train.crowdsourcedRiderCount} passenger${
                        train.crowdsourcedRiderCount > 1 ? 's' : ''
                      } on board this rake`
                    : train.source === 'gtfs_rt' || train.source === 'live'
                    ? 'Live tracking corroborated with GTFS real-time stream'
                    : 'Interpolated along line polyline via GTFS timetable'}
                </div>
              </div>
            </div>

            <div className="text-right shrink-0 pl-2">
              <div className="text-sm font-black text-white">{train.speedKmph} km/h</div>
              <div className="text-[10px] text-slate-400">Current Speed</div>
            </div>
          </div>


          {/* Current & Next Station Segment */}
          <div className="border border-white/10 rounded-2xl p-4 bg-slate-800/50 backdrop-blur-md shadow-lg">
            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
              Route Progression
            </div>
            
            <div className="relative flex items-center justify-between">
              {/* Progress Line */}
              <div className="absolute left-6 right-6 top-4 h-1 bg-slate-700/80 -z-0 rounded-full overflow-hidden">
                <div
                  className="h-full transition-all duration-300 shadow-xs"
                  style={{
                    backgroundColor: line.color,
                    width: `${Math.min(100, Math.max(15, train.progressFraction * 100))}%`,
                  }}
                />
              </div>

              {/* Current Station */}
              <button
                onClick={() => onSelectStation(train.currentStationId)}
                className="flex flex-col items-start text-left z-10 group cursor-pointer"
              >
                <div
                  className="w-8 h-8 rounded-full border-2 bg-slate-900 flex items-center justify-center shadow-lg"
                  style={{ borderColor: line.color }}
                >
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: line.color }} />
                </div>
                <span className="text-xs font-bold text-white mt-2 group-hover:text-purple-300">
                  {curStation?.name || 'Current Station'}
                </span>
                <span className="text-[10px] text-slate-400">
                  {train.status === 'at_station' ? 'At Platform' : 'Departed'}
                </span>
              </button>

              {/* Next Station */}
              <button
                onClick={() => onSelectStation(train.nextStationId)}
                className="flex flex-col items-end text-right z-10 group cursor-pointer"
              >
                <div
                  className="w-8 h-8 rounded-full border-2 border-white/30 bg-slate-900 flex items-center justify-center shadow-lg"
                >
                  <div className="w-3 h-3 rounded-full bg-white/40" />
                </div>
                <span className="text-xs font-bold text-white mt-2 group-hover:text-purple-300">
                  {nextStation?.name || 'Next Station'}
                </span>
                <span className="text-[10px] text-emerald-400 font-semibold">
                  {train.status === 'approaching' ? 'Arriving now' : 'Next stop'}
                </span>
              </button>
            </div>
          </div>

          {/* Crowd & Info metrics */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 bg-slate-800/50 backdrop-blur-md rounded-2xl border border-white/10">
              <div className="flex items-center gap-2 text-slate-400 text-xs mb-1">
                <Users className="w-4 h-4 text-purple-400" />
                <span>Passenger Load</span>
              </div>
              <div className="text-sm font-bold capitalize text-white flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    train.occupancy === 'low'
                      ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                      : train.occupancy === 'moderate'
                      ? 'bg-blue-400 shadow-[0_0_8px_rgba(96,165,250,0.8)]'
                      : 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]'
                  }`}
                />
                {train.occupancy} Load
              </div>
            </div>

            <div className="p-3.5 bg-slate-800/50 backdrop-blur-md rounded-2xl border border-white/10">
              <div className="flex items-center gap-2 text-slate-400 text-xs mb-1">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Snap-To-Track</span>
              </div>
              <div className="text-sm font-bold text-white">
                100% Calibrated
              </div>
            </div>
          </div>

          {/* Opt-in "I'm on this train" Button */}
          <div className="pt-2">
            <button
              id="btn-opt-in-ride"
              onClick={handleToggleRiding}
              disabled={!isMyTrain && !isNearTrain && !locState.isRidingTrain}
              className={`w-full py-3.5 px-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-2.5 transition-all shadow-lg border ${
                isMyTrain
                  ? 'bg-emerald-600/40 text-emerald-200 hover:bg-emerald-600/60 border-emerald-400/50 shadow-emerald-950/50 cursor-pointer active:scale-98'
                  : isNearTrain || locState.isRidingTrain
                  ? 'bg-purple-600/40 text-purple-200 hover:bg-purple-600/60 border-purple-400/50 shadow-purple-950/50 cursor-pointer active:scale-98'
                  : 'bg-slate-800/60 text-slate-400 border-white/10 opacity-70 cursor-not-allowed'
              }`}
            >
              {isMyTrain ? (
                <Radio className="w-4 h-4 animate-spin text-emerald-400" />
              ) : isNearTrain || locState.isRidingTrain ? (
                <Radio className="w-4 h-4 text-purple-300" />
              ) : (
                <Lock className="w-4 h-4 text-slate-400" />
              )}
              <span>
                {isMyTrain
                  ? "I'm on this train (Sharing Location - Tap to Stop)"
                  : isNearTrain || locState.isRidingTrain
                  ? "I'm on this train (Share Live GPS)"
                  : "I'm on this train (Must be on-board)"}
              </span>
            </button>
            <p className="text-[11px] text-center text-slate-400 mt-2">
              {isMyTrain
                ? 'Your device is actively contributing live GPS telemetry to power exact train positions for commuters.'
                : isNearTrain || locState.isRidingTrain
                ? 'You are near this train! Opt-in to broadcast real-time GPS telemetry to help commuters.'
                : proximityMeters !== null
                ? `Location sharing requires being on-board or within 500m of this train (You are ${proximityMeters >= 1000 ? (proximityMeters / 1000).toFixed(1) + ' km' : Math.round(proximityMeters) + 'm'} away).`
                : 'Enable GPS location on your device to share live train movement when riding.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
