import { TrainPosition, LineId } from '../types';
import { LINES_CONFIG, getOperationalLines, isLineCurrentlyOperational } from '../config/lines.config';
import { STATIONS, getLinePolyline, registerOrUpdateStation } from '../data/gtfsData';

import { crowdsourceStore } from './crowdsourceStore';
import { userLocationService, computeDistanceMeters } from './userLocationService';
import { gtfsRealtimeService } from './gtfsRealtimeService';
import { gtfsHybridMatcher } from './gtfsHybridMatcher';
import { liveAlertsService } from './liveAlertsService';
import { gtfsScheduleService } from './gtfsScheduleService';
import { getScheduledHeadway } from '../config/timetableFrequencies.config';

export interface ActiveTripSpec {
  tripId: string;
  trainId: string;
  lineId: LineId;
  direction: 'forward' | 'backward';
  isShortTurn: boolean;
  headsign: string;
  startStationIndex: number;
  endStationIndex: number;
  offsetSeconds: number; // Staggered departure offset
  speedMultiplier: number;
}

/**
 * Checks whether Namma Metro commercial revenue operations are currently active.
 * Strictly checks whether GTFS static data has any active trip in-progress right now.
 */
export function isNetworkOperationalAt(date: Date = new Date()): boolean {
  return gtfsScheduleService.getActiveTrips(date.getTime()).length > 0;
}


/**
 * Dynamically builds the complete active fleet of trains running across Namma Metro network.
 * Spaced across every line according to official peak/non-peak headways (3.5 - 6 mins).
 */
function generateActiveFleetSpecs(date: Date = new Date()): ActiveTripSpec[] {
  const specs: ActiveTripSpec[] = [];
  const operationalLines = getOperationalLines(true, date);

  operationalLines.forEach((line) => {
    const stationCount = line.stations.length;
    if (stationCount < 2) return;

    // Average stop duration ~90s (60s run + 30s dwell)
    const headwaySeconds = Math.round(line.headwaysMinutes.peak * 60);
    const tripTotalSeconds = (stationCount - 1) * 90;
    // Number of active rakes needed per direction to maintain headway
    const trainsPerDirection = Math.max(3, Math.min(10, Math.ceil(tripTotalSeconds / headwaySeconds)));

    // Forward Direction (e.g. Challaghatta -> Whitefield, Madavara -> Silk Institute, RV Road -> Bommasandra)
    const forwardDestStation = STATIONS[line.stations[stationCount - 1]];
    const forwardDestName = forwardDestStation ? forwardDestStation.name : 'Terminal';

    for (let i = 0; i < trainsPerDirection; i++) {
      const isShortTurn = i === 2 && line.shortTurnTermini && line.shortTurnTermini.length > 0;
      let endIdx = stationCount - 1;
      let headsign = `To ${forwardDestName}`;

      if (isShortTurn && line.shortTurnTermini) {
        const shortTurn = line.shortTurnTermini[0];
        const shortTurnIdx = line.stations.indexOf(shortTurn.stationId);
        if (shortTurnIdx > 0) {
          endIdx = shortTurnIdx;
          headsign = `To ${shortTurn.name} [Short-turn]`;
        }
      }

      const trainNumber = 101 + i * 2;
      const prefix = line.id.length >= 2 ? line.id.substring(0, 2).toUpperCase() : 'TR';

      specs.push({
        tripId: `${line.id}_fwd_${i + 1}`,
        trainId: `${prefix}-${trainNumber}`,
        lineId: line.id,
        direction: 'forward',
        isShortTurn,
        headsign,
        startStationIndex: 0,
        endStationIndex: endIdx,
        offsetSeconds: i * headwaySeconds,
        speedMultiplier: 0.98 + (i % 3) * 0.02,
      });
    }

    // Backward Direction (e.g. Whitefield -> Challaghatta, Silk Institute -> Madavara, Bommasandra -> RV Road)
    const backwardDestStation = STATIONS[line.stations[0]];
    const backwardDestName = backwardDestStation ? backwardDestStation.name : 'Terminal';

    for (let i = 0; i < trainsPerDirection; i++) {
      const isShortTurn = i === 1 && line.shortTurnTermini && line.shortTurnTermini.length > 1;
      let endIdx = 0;
      let headsign = `To ${backwardDestName}`;

      if (isShortTurn && line.shortTurnTermini) {
        const shortTurn = line.shortTurnTermini[1] || line.shortTurnTermini[0];
        const shortTurnIdx = line.stations.indexOf(shortTurn.stationId);
        if (shortTurnIdx > 0) {
          endIdx = shortTurnIdx;
          headsign = `To ${shortTurn.name} [Short-turn]`;
        }
      }

      const trainNumber = 202 + i * 2;
      const prefix = line.id.length >= 2 ? line.id.substring(0, 2).toUpperCase() : 'TR';


      specs.push({
        tripId: `${line.id}_bwd_${i + 1}`,
        trainId: `${prefix}-${trainNumber}`,
        lineId: line.id,
        direction: 'backward',
        isShortTurn,
        headsign,
        startStationIndex: stationCount - 1,
        endStationIndex: endIdx,
        offsetSeconds: Math.floor(i * headwaySeconds + headwaySeconds / 2),
        speedMultiplier: 0.99 + (i % 2) * 0.02,
      });
    }
  });

  return specs;
}

const FLEET_SPECS: ActiveTripSpec[] = generateActiveFleetSpecs();

/**
 * Calculates distance in meters between two lat/lon points using Haversine formula
 */
export function calculateDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // Earth radius in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Calculate bearing angle in degrees from point 1 to point 2
 */
function calculateBearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos((lat2 * Math.PI) / 180);
  const x =
    Math.cos((lat1 * Math.PI) / 180) * Math.sin((lat2 * Math.PI) / 180) -
    Math.sin((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.cos(dLon);
  const brng = (Math.atan2(y, x) * 180) / Math.PI;
  return (brng + 360) % 360;
}

/**
 * Snaps a raw coordinate to the closest point along a polyline
 */
export function snapToPolyline(
  lat: number,
  lon: number,
  polyline: [number, number][]
): { lat: number; lon: number; segmentIndex: number; distance: number } {
  if (polyline.length === 0) return { lat, lon, segmentIndex: 0, distance: 0 };
  if (polyline.length === 1) return { lat: polyline[0][0], lon: polyline[0][1], segmentIndex: 0, distance: 0 };

  let minDistance = Infinity;
  let bestPoint: [number, number] = polyline[0];
  let bestIndex = 0;

  for (let i = 0; i < polyline.length - 1; i++) {
    const p1 = polyline[i];
    const p2 = polyline[i + 1];

    // Project point onto line segment
    const dx = p2[1] - p1[1];
    const dy = p2[0] - p1[0];
    const lenSq = dx * dx + dy * dy;

    let u = lenSq > 0 ? ((lon - p1[1]) * dx + (lat - p1[0]) * dy) / lenSq : 0;
    u = Math.max(0, Math.min(1, u));

    const projLat = p1[0] + u * dy;
    const projLon = p1[1] + u * dx;
    const dist = calculateDistanceMeters(lat, lon, projLat, projLon);

    if (dist < minDistance) {
      minDistance = dist;
      bestPoint = [projLat, projLon];
      bestIndex = i;
    }
  }

  return {
    lat: bestPoint[0],
    lon: bestPoint[1],
    segmentIndex: bestIndex,
    distance: minDistance,
  };
}

class PositionEngine {
  private simulatedTimeOffset: number = 0;
  private smoothingMap: Map<string, {
    renderedLat: number;
    renderedLon: number;
    lastRenderTime: number;
    targetLat: number;
    targetLon: number;
    lastFetchTime: number;
    speedKmph: number;
  }> = new Map();

  public setTimeOffset(offsetMs: number) {
    this.simulatedTimeOffset = offsetMs;
  }

  /**
   * Unified accessor to get the current millisecond-interpolated state for a specific train.
   * Consumed by both the Leaflet marker rendering loop and the tracking HUD popup.
   */
  public getInterpolatedTrain(tripIdOrTrainId: string, customDateOrMs?: Date | number): TrainPosition | null {
    if (!tripIdOrTrainId) return null;
    const activeTrains = this.getActiveTrains(customDateOrMs);
    return (
      activeTrains.find((t) => t.tripId === tripIdOrTrainId || t.trainId === tripIdOrTrainId) || null
    );
  }

  /**
   * Compute live blended train positions for ALL active trips across Bangalore Metro.
   * Strictly GTFS-driven: zero trains returned if no trips are actively running per GTFS static data.
   * Continuously interpolates on every frame between discrete GTFS-RT / GPS fetches.
   */
  public getActiveTrains(customDateOrMs?: Date | number): TrainPosition[] {
    const currentTimeMs = customDateOrMs
      ? (typeof customDateOrMs === 'number' ? customDateOrMs : customDateOrMs.getTime())
      : Date.now() + this.simulatedTimeOffset;

    // 1. Fetch strictly GTFS-verified active train positions from shared central service
    const basePositions = gtfsScheduleService.getActiveTrainPositions(currentTimeMs);
    if (basePositions.length === 0) {
      this.smoothingMap.clear();
      return [];
    }

    const polylineMap: Record<string, [number, number][]> = {};
    const activeRide = crowdsourceStore.getActiveRide();

    // 2. Enhance active trains with verified live GTFS-RT and crowdsourced rider GPS if in range
    return basePositions.map((train) => {
      let speedKmph = train.speedKmph || 40;
      let source = train.source;
      let isRiderVerifiedExact = false;
      let riderCount = 0;

      if (!polylineMap[train.lineId]) {
        polylineMap[train.lineId] = getLinePolyline(train.lineId);
      }
      const polyline = polylineMap[train.lineId];

      // Check crowdsourced reports strictly for THIS trip
      const recentReports = crowdsourceStore.getRecentReportsForTrip(train.tripId, 120000);
      riderCount = recentReports.length;

      // Only count active ride if the user has opted-in, is currently riding, and matches THIS specific trip
      if (
        activeRide &&
        activeRide.isRiding &&
        activeRide.tripId === train.tripId &&
        activeRide.lineId === train.lineId
      ) {
        const userState = userLocationService.getState();
        if (userState.coords) {
          const dist = computeDistanceMeters(
            userState.coords.lat,
            userState.coords.lon,
            train.lat,
            train.lon
          );
          if (dist < 1500) {
            riderCount = Math.max(1, riderCount);
          }
        }
      }

      // Check GTFS-RT vehicle position feed
      const rtVehicle = gtfsRealtimeService.getVehiclePosition(train.tripId);
      let targetLat = train.lat;
      let targetLon = train.lon;
      let hasLiveFetch = false;

      if (recentReports.length > 0) {
        source = 'rider_gps';
        isRiderVerifiedExact = true;
        hasLiveFetch = true;
        let sumLat = 0;
        let sumLon = 0;
        let sumSpeed = 0;
        for (const report of recentReports) {
          const snapped = snapToPolyline(report.lat, report.lon, polyline);
          sumLat += snapped.lat;
          sumLon += snapped.lon;
          if (report.speedKmph) sumSpeed += report.speedKmph;
        }
        targetLat = sumLat / recentReports.length;
        targetLon = sumLon / recentReports.length;
        if (sumSpeed > 0) speedKmph = Math.round(sumSpeed / recentReports.length);
      } else if (
        activeRide &&
        activeRide.isRiding &&
        activeRide.tripId === train.tripId &&
        riderCount > 0
      ) {
        source = 'rider_gps';
        isRiderVerifiedExact = true;
        hasLiveFetch = true;
        const userState = userLocationService.getState();
        if (userState.coords) {
          const snapped = snapToPolyline(userState.coords.lat, userState.coords.lon, polyline);
          targetLat = snapped.lat;
          targetLon = snapped.lon;
          if (userState.coords.speedKmph) speedKmph = userState.coords.speedKmph;
        }
      } else if (rtVehicle) {
        source = 'gtfs_rt';
        isRiderVerifiedExact = false;
        hasLiveFetch = true;
        const snapped = snapToPolyline(rtVehicle.lat, rtVehicle.lon, polyline);
        targetLat = snapped.lat;
        targetLon = snapped.lon;
        if (rtVehicle.speedKmph) speedKmph = rtVehicle.speedKmph;
      } else {
        source = 'estimated';
        isRiderVerifiedExact = false;
      }

      // Continuous dead-reckoning and smoothing between fetches:
      // Decouple rendering from fetching so markers never freeze for 10-15s and teleport.
      let finalLat = targetLat;
      let finalLon = targetLon;
      let status = train.status;

      let smoothing = this.smoothingMap.get(train.tripId);
      if (hasLiveFetch) {
        if (!smoothing) {
          smoothing = {
            renderedLat: targetLat,
            renderedLon: targetLon,
            lastRenderTime: currentTimeMs,
            targetLat,
            targetLon,
            lastFetchTime: currentTimeMs,
            speedKmph,
          };
          this.smoothingMap.set(train.tripId, smoothing);
          finalLat = targetLat;
          finalLon = targetLon;
        } else {
          // Check if target changed (new fetch arrived)
          if (smoothing.targetLat !== targetLat || smoothing.targetLon !== targetLon) {
            smoothing.targetLat = targetLat;
            smoothing.targetLon = targetLon;
            smoothing.lastFetchTime = currentTimeMs;
            smoothing.speedKmph = speedKmph;
          }

          // Smoothly interpolate between renderedLat and targetLat over the fetch window (12-15s)
          const timeSinceFetch = Math.max(0, currentTimeMs - smoothing.lastFetchTime);
          const dt = Math.max(0, Math.min(1000, currentTimeMs - smoothing.lastRenderTime));
          const blendAlpha = Math.min(1, dt / 1200); // 1.2s smooth easing toward fresh target

          smoothing.renderedLat += (smoothing.targetLat - smoothing.renderedLat) * blendAlpha;
          smoothing.renderedLon += (smoothing.targetLon - smoothing.renderedLon) * blendAlpha;

          // If fetch window has elapsed and train is en route, advance smoothly along track polyline
          if (timeSinceFetch > 2000 && speedKmph > 0) {
            const nextStn = STATIONS[train.nextStationId];
            if (nextStn) {
              const bearing = calculateBearing(smoothing.renderedLat, smoothing.renderedLon, nextStn.lat, nextStn.lon);
              const speedMetersPerSec = (speedKmph * 1000) / 3600;
              const moveDistMeters = (speedMetersPerSec * dt) / 1000;
              const R = 6371e3;
              const dLat = (moveDistMeters * Math.cos((bearing * Math.PI) / 180)) / R;
              const dLon = (moveDistMeters * Math.sin((bearing * Math.PI) / 180)) / (R * Math.cos((smoothing.renderedLat * Math.PI) / 180));
              smoothing.renderedLat += (dLat * 180) / Math.PI;
              smoothing.renderedLon += (dLon * 180) / Math.PI;
            }
          }

          smoothing.lastRenderTime = currentTimeMs;
          finalLat = smoothing.renderedLat;
          finalLon = smoothing.renderedLon;
        }
      } else {
        // Pure schedule-based position: already advances smoothly every frame via gtfsScheduleService
        this.smoothingMap.delete(train.tripId);
        finalLat = train.lat;
        finalLon = train.lon;
      }

      // Re-evaluate live station proximity & status from interpolated geographic position
      const curStn = STATIONS[train.currentStationId];
      const nextStn = STATIONS[train.nextStationId];
      if (curStn && nextStn) {
        const distToNext = calculateDistanceMeters(finalLat, finalLon, nextStn.lat, nextStn.lon);
        const distToCur = calculateDistanceMeters(finalLat, finalLon, curStn.lat, curStn.lon);

        if (distToCur < 45 && train.progressFraction < 0.2) {
          status = 'at_station';
        } else if (distToNext < 45) {
          status = 'at_station';
        } else if (distToNext < 380 || train.progressFraction > 0.70) {
          status = 'approaching';
        } else {
          status = 'in_transit';
        }
      }

      return {
        ...train,
        lat: finalLat,
        lon: finalLon,
        speedKmph: Math.round(speedKmph),
        speedKmH: Math.round(speedKmph),
        status,
        source,
        crowdsourcedRiderCount: riderCount,
        isRiderVerifiedExact,
        lastUpdated: currentTimeMs,
      };
    });
  }

  /**
   * Returns active trains currently moving along a corridor upstream of fromStationId
   * sorted by their proximity/arrival sequence towards the station.
   */
  public getUpcomingTrainsForCorridor(
    lineId: LineId,
    fromStationId: string,
    toStationId: string
  ): TrainPosition[] {
    const line = LINES_CONFIG[lineId];
    if (!line || !line.stations) return [];

    const stationList = line.stations;
    const stationIdx = stationList.indexOf(fromStationId);
    const destIdx = stationList.indexOf(toStationId);
    if (stationIdx === -1) return [];

    const isForward = destIdx >= stationIdx;
    const activeTrains = this.getActiveTrains();

    const candidates = activeTrains.filter((train) => {
      if (train.lineId !== lineId) return false;
      const curIdx = stationList.indexOf(train.currentStationId);
      const nextIdx = stationList.indexOf(train.nextStationId);
      const trainIsForward = nextIdx > curIdx || (nextIdx === curIdx && isForward);
      if (trainIsForward !== isForward) return false;

      if (isForward) {
        return curIdx <= stationIdx;
      } else {
        return curIdx >= stationIdx;
      }
    });

    candidates.sort((a, b) => {
      const curIdxA = stationList.indexOf(a.currentStationId);
      const curIdxB = stationList.indexOf(b.currentStationId);
      const distA = isForward ? stationIdx - curIdxA : curIdxA - stationIdx;
      const distB = isForward ? stationIdx - curIdxB : curIdxB - stationIdx;
      return distA - distB;
    });

    if (candidates.length === 0) {
      // If none are upstream (e.g. station is terminal), return all active trains on this line
      const lineTrains = activeTrains.filter((t) => t.lineId === lineId);
      return lineTrains;
    }

    return candidates;
  }

  /**
   * Compute dynamic live platform arrivals for a specific station based on actual active trains!
   * Integrates GTFS-RT delays and falls back to static timetable when stream is disconnected.
   */
  public getStationArrivals(stationId: string): {
    platformNumber: number;
    direction: string;
    lineId: LineId;
    arrow: string;
    destinationName: string;
    nextArrivalMinutes: number;
    subsequentArrivalMinutes: number;
    statusBadge: 'Arriving' | '0 mins' | '1 min' | '2 mins' | '3 mins' | '4 mins' | '5 mins' | '6+ mins' | 'Scheduled';

    progressPercent: number;
    delaySeconds: number;
    isLiveRT: boolean;
    delayStatusText: string;
  }[] {
    const station = STATIONS[stationId];
    if (!station) return [];

    const activeTrains = this.getActiveTrains();
    const feedState = gtfsRealtimeService.getFeedState();
    const isLive = feedState.status === 'connected';

    return station.platforms.map((platform) => {
      const line = LINES_CONFIG[platform.lineId];
      const stationList = line ? line.stations : [];
      const stationIdx = stationList.indexOf(stationId);
      const destIdx = stationList.indexOf(platform.destinationStationId);
      const isForward = destIdx > stationIdx;
      const isOperational = line?.status === 'operational';

      // Filter active trains heading towards this destination on this line
      const candidateTrains = isOperational
        ? activeTrains.filter((train) => {
            if (train.lineId !== platform.lineId) return false;
            const curIdx = stationList.indexOf(train.currentStationId);
            const nextIdx = stationList.indexOf(train.nextStationId);
            const trainIsForward = nextIdx > curIdx || (nextIdx === curIdx && isForward);

            if (trainIsForward !== isForward) return false;

            // Is train currently upstream of (or arriving at) this station?
            if (isForward) {
              return curIdx <= stationIdx;
            } else {
              return curIdx >= stationIdx;
            }
          })
        : [];

      // Calculate ETAs for candidate trains, factoring in GTFS-RT delay
      const etas = candidateTrains.map((train) => {
        const curIdx = stationList.indexOf(train.currentStationId);
        const stopsAway = Math.abs(stationIdx - curIdx);
        let estimatedMinutes = Math.max(0, Math.round(stopsAway * 1.5 - (train.progressFraction * 0.8)));

        // Factor in GTFS-RT TripUpdate delay
        if (isLive) {
          const tripUpdate = gtfsRealtimeService.getTripUpdate(train.tripId);
          if (tripUpdate && tripUpdate.delaySeconds) {
            estimatedMinutes += Math.round(tripUpdate.delaySeconds / 60);
          }
        }

        return Math.max(0, estimatedMinutes);
      });

      etas.sort((a, b) => a - b);

      const now = new Date(Date.now() + this.simulatedTimeOffset);
      const curMins = now.getHours() * 60 + now.getMinutes();
      const headway = getScheduledHeadway(platform.lineId, curMins, now, isForward ? 'forward' : 'backward');
      let nextArrivalMinutes = 0;
      let subsequentArrivalMinutes = 0;
      let delaySeconds = 0;
      let delayStatusText = 'On Time';
      let statusBadge: 'Arriving' | '0 mins' | '1 min' | '2 mins' | '3 mins' | '4 mins' | '5 mins' | '6+ mins' | 'Scheduled' = '0 mins';
      let progressPercent = 0;

      if (!isOperational) {
        // Non-operational line (e.g. Pink Line Phase 2 under construction)
        nextArrivalMinutes = 0;
        subsequentArrivalMinutes = 0;
        statusBadge = '0 mins';
        delayStatusText = 'Under Construction';
        progressPercent = 0;
      } else if (!isNetworkOperationalAt(new Date(Date.now() + this.simulatedTimeOffset)) || etas.length === 0) {
        // Operational line outside revenue operating hours (e.g. overnight)
        nextArrivalMinutes = 0;
        subsequentArrivalMinutes = 0;
        statusBadge = '0 mins';
        delayStatusText = !isNetworkOperationalAt(new Date(Date.now() + this.simulatedTimeOffset))
          ? 'Closed (Overnight)'
          : 'No Active Trains';
        progressPercent = 0;
      } else {
        nextArrivalMinutes = etas[0];
        subsequentArrivalMinutes = etas.length > 1 ? etas[1] : nextArrivalMinutes + Math.round(headway);

        // Check delay on leading candidate train
        if (isLive && candidateTrains.length > 0) {
          const leadingTrain = candidateTrains[0];
          const update = gtfsRealtimeService.getTripUpdate(leadingTrain.tripId);
          if (update) delaySeconds = update.delaySeconds;
        }

        const delayMinutes = Math.round(delaySeconds / 60);
        delayStatusText = isLive
          ? delayMinutes > 0
            ? `+${delayMinutes}m delay`
            : delayMinutes < 0
            ? `${delayMinutes}m early`
            : 'On Time'
          : 'Scheduled (Static)';

        if (!isLive) {
          statusBadge = 'Scheduled';
        } else if (nextArrivalMinutes <= 0) {
          statusBadge = 'Arriving';
        } else if (nextArrivalMinutes === 1) {
          statusBadge = '1 min';
        } else if (nextArrivalMinutes === 2) {
          statusBadge = '2 mins';
        } else if (nextArrivalMinutes === 3) {
          statusBadge = '3 mins';
        } else if (nextArrivalMinutes === 4) {
          statusBadge = '4 mins';
        } else if (nextArrivalMinutes === 5) {
          statusBadge = '5 mins';
        } else {
          statusBadge = '6+ mins';
        }

        progressPercent =
          nextArrivalMinutes === 0
            ? 100
            : Math.min(95, Math.max(15, Math.round(((headway - nextArrivalMinutes) / headway) * 100)));
      }

      const destStation = STATIONS[platform.destinationStationId];

      return {
        platformNumber: platform.platformNumber,
        direction: platform.direction,
        lineId: platform.lineId,
        arrow: platform.arrow,
        destinationName: destStation ? destStation.name : platform.direction,
        nextArrivalMinutes,
        subsequentArrivalMinutes,
        statusBadge,
        progressPercent,
        delaySeconds,
        isLiveRT: isLive,
        delayStatusText,
      };
    });
  }

}

export const positionEngine = new PositionEngine();


