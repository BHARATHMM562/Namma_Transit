import {
  StopScheduleItem,
  TrainDepartureOption,
  GTFSTripUpdate,
  LineId,
} from '../types';
import { gtfsRealtimeService } from './gtfsRealtimeService';
import { gtfsStaticService } from './gtfsStaticService';

export interface HybridScheduleResult {
  isLiveRT: boolean;
  feedStatus: 'connected' | 'degraded' | 'offline_fallback';
  statusBadgeText: string;
  delaySeconds: number;
  delayMinutes: number;
  adjustedDepartureTimestamp: number;
  adjustedArrivalTimestamp: number;
  stops: StopScheduleItem[];
}

/**
 * HYBRID GTFS MATCHER
 * 
 * Matches live GTFS-RT TripUpdates to Static timetable baselines by trip_id and stop_id.
 * Seamlessly layers predicted delays onto baseline schedules or falls back to static data.
 */
class GTFSHybridMatcher {
  /**
   * Applies real-time trip delay to a static schedule
   */
  public matchTripToStaticSchedule(
    tripId: string,
    baselineDepartureMs: number,
    baselineArrivalMs: number,
    stops: StopScheduleItem[]
  ): HybridScheduleResult {
    const feedState = gtfsRealtimeService.getFeedState();
    const isLive = feedState.status === 'connected';

    let delaySeconds = 0;

    if (isLive) {
      const tripUpdate = gtfsRealtimeService.getTripUpdate(tripId);
      if (tripUpdate) {
        delaySeconds = tripUpdate.delaySeconds || 0;
      }
    }

    const delayMinutes = Math.round(delaySeconds / 60);
    const adjustedDepartureTimestamp = baselineDepartureMs + delaySeconds * 1000;
    const adjustedArrivalTimestamp = baselineArrivalMs + delaySeconds * 1000;

    // Layer delays onto each stop in the itinerary
    const adjustedStops: StopScheduleItem[] = stops.map((stop) => {
      const stopDelayMs = delaySeconds * 1000;
      const baseArr = stop.baselineArrivalTimestamp || stop.arrivalTimestamp;
      const baseDep = stop.baselineDepartureTimestamp || stop.departureTimestamp;

      const finalArr = baseArr + stopDelayMs;
      const finalDep = baseDep + stopDelayMs;

      return {
        ...stop,
        baselineArrivalTimestamp: baseArr,
        baselineDepartureTimestamp: baseDep,
        arrivalTimestamp: finalArr,
        departureTimestamp: finalDep,
        arrivalTime: this.formatTime12(finalArr),
        departureTime: this.formatTime12(finalDep),
        delaySeconds,
      };
    });

    const statusBadgeText = isLive
      ? delayMinutes > 0
        ? `Delayed by ${delayMinutes}m`
        : delayMinutes < 0
        ? `Early by ${Math.abs(delayMinutes)}m`
        : 'On Time (Live RT)'
      : 'Scheduled Time (Static Baseline)';

    return {
      isLiveRT: isLive,
      feedStatus: feedState.status,
      statusBadgeText,
      delaySeconds,
      delayMinutes,
      adjustedDepartureTimestamp,
      adjustedArrivalTimestamp,
      stops: adjustedStops,
    };
  }

  private formatTime12(ms: number): string {
    const d = new Date(ms);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
  }
}

export const gtfsHybridMatcher = new GTFSHybridMatcher();
