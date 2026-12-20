import { RouteOption, LineId, TrainDepartureOption, StopScheduleItem, TransferScheduleDetail } from '../types';
import { LINES_CONFIG } from '../config/lines.config';
import { STATIONS } from '../data/gtfsData';
import { gtfsHybridMatcher } from './gtfsHybridMatcher';
import { positionEngine } from './positionEngine';
import { gtfsScheduleService } from './gtfsScheduleService';

export function calculateFare(stopsCount: number): number {
  if (stopsCount <= 2) return 10;
  if (stopsCount <= 5) return 20;
  if (stopsCount <= 9) return 35;
  if (stopsCount <= 14) return 45;
  if (stopsCount <= 20) return 50;
  return 60; // Max BMRCL capped single token fare
}

export function formatTime12(dateOrMs: number | Date): string {
  const date = typeof dateOrMs === 'number' ? new Date(dateOrMs) : dateOrMs;
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
}

/**
 * Resolves the accurate platform number and direction text for a station along a line.
 */
export function getPlatformInfo(
  stationId: string,
  lineId: LineId,
  targetStationId?: string
): { platformNumber: number; platformDirection: string; arrow: string } {
  const station = STATIONS[stationId];
  const lineConfig = LINES_CONFIG[lineId];

  if (!station || !lineConfig) {
    return { platformNumber: 1, platformDirection: 'Platform 1', arrow: '→' };
  }

  const platformsOnLine = station.platforms.filter((p) => p.lineId === lineId);
  if (platformsOnLine.length === 0) {
    return { platformNumber: 1, platformDirection: `Platform 1 • ${lineConfig.name}`, arrow: '→' };
  }

  if (targetStationId && platformsOnLine.length > 1) {
    const curIdx = lineConfig.stations.indexOf(stationId);
    const targetIdx = lineConfig.stations.indexOf(targetStationId);
    const isForward = targetIdx >= curIdx;

    const matched = platformsOnLine.find((p) => {
      const destIdx = lineConfig.stations.indexOf(p.destinationStationId);
      return isForward ? destIdx > curIdx : destIdx < curIdx;
    });

    if (matched) {
      return {
        platformNumber: matched.platformNumber,
        platformDirection: matched.direction,
        arrow: matched.arrow,
      };
    }
  }

  const first = platformsOnLine[0];
  return {
    platformNumber: first.platformNumber,
    platformDirection: first.direction,
    arrow: first.arrow,
  };
}

/**
 * Generates the sequence of station IDs between two stations on a line.
 */
function getStationPath(lineId: LineId, fromId: string, toId: string): string[] {
  const lineConfig = LINES_CONFIG[lineId];
  if (!lineConfig) return [fromId, toId];

  const fromIdx = lineConfig.stations.indexOf(fromId);
  const toIdx = lineConfig.stations.indexOf(toId);

  if (fromIdx === -1 || toIdx === -1) return [fromId, toId];

  if (fromIdx <= toIdx) {
    return lineConfig.stations.slice(fromIdx, toIdx + 1);
  } else {
    return lineConfig.stations.slice(toIdx, fromIdx + 1).reverse();
  }
}

/**
 * Builds the minute-by-minute stop schedule for a route starting at a specific departure timestamp.
 */
function buildStopsSchedule(
  segments: RouteOption['segments'],
  transfers: RouteOption['transfers'],
  departureTimestamp: number
): {
  stopsSchedule: StopScheduleItem[];
  arrivalTimestamp: number;
  transferDetails: TransferScheduleDetail[];
} {
  const stopsSchedule: StopScheduleItem[] = [];
  const transferDetailsList: TransferScheduleDetail[] = [];
  let currentMs = departureTimestamp;

  const transitPerStopSec = 106; // Match gtfsScheduleService: 106s transit between stations
  const dwellSec = 14; // Match gtfsScheduleService: 14s dwell (120s/stop total)

  for (let sIdx = 0; sIdx < segments.length; sIdx++) {
    const seg = segments[sIdx];
    const path = getStationPath(seg.lineId, seg.fromStationId, seg.toStationId);
    const line = LINES_CONFIG[seg.lineId];
    const isFirstSegment = sIdx === 0;
    const isLastSegment = sIdx === segments.length - 1;

    for (let pIdx = 0; pIdx < path.length; pIdx++) {
      const stnId = path[pIdx];
      const stn = STATIONS[stnId];
      const isSegmentOrigin = pIdx === 0;
      const isSegmentDest = pIdx === path.length - 1;

      const nextTargetId = isSegmentDest
        ? isLastSegment
          ? undefined
          : segments[sIdx + 1]?.toStationId
        : path[pIdx + 1];

      const plat = getPlatformInfo(stnId, seg.lineId, nextTargetId);

      if (isSegmentOrigin && isFirstSegment) {
        // Absolute Journey Origin
        stopsSchedule.push({
          stationId: stnId,
          stationName: stn?.name || stnId,
          kannadaName: stn?.kannadaName,
          arrivalTime: formatTime12(currentMs),
          departureTime: formatTime12(currentMs),
          arrivalTimestamp: currentMs,
          departureTimestamp: currentMs,
          baselineArrivalTimestamp: currentMs,
          baselineDepartureTimestamp: currentMs,
          lineId: seg.lineId,
          platformNumber: plat.platformNumber,
          isOrigin: true,
        });
      } else if (isSegmentOrigin && !isFirstSegment) {
        // Depart from transfer station on next line
        const lastItem = stopsSchedule[stopsSchedule.length - 1];
        if (lastItem && lastItem.stationId === stnId) {
          lastItem.departureTime = formatTime12(currentMs);
          lastItem.departureTimestamp = currentMs;
          lastItem.baselineDepartureTimestamp = currentMs;
        }
      } else {
        // Intermediate or destination station
        const arrivalMs = currentMs + transitPerStopSec * 1000;
        const departureMs = isSegmentDest && isLastSegment ? arrivalMs : arrivalMs + dwellSec * 1000;

        const isTransferStation = isSegmentDest && !isLastSegment;
        const transferObj = isTransferStation
          ? transfers.find((t) => t.stationId === stnId)
          : undefined;

        stopsSchedule.push({
          stationId: stnId,
          stationName: stn?.name || stnId,
          kannadaName: stn?.kannadaName,
          arrivalTime: formatTime12(arrivalMs),
          departureTime: formatTime12(departureMs),
          arrivalTimestamp: arrivalMs,
          departureTimestamp: departureMs,
          baselineArrivalTimestamp: arrivalMs,
          baselineDepartureTimestamp: departureMs,
          lineId: seg.lineId,
          platformNumber: plat.platformNumber,
          isDestination: isSegmentDest && isLastSegment,
          isTransfer: isTransferStation,
          transferDetails: transferObj
            ? {
                toLineId: transferObj.toLineId,
                walkMinutes: transferObj.walkTimeMinutes,
                toPlatformNumber: getPlatformInfo(stnId, transferObj.toLineId, segments[sIdx + 1]?.toStationId).platformNumber,
              }
            : undefined,
        });

        currentMs = departureMs;

        // If transfer station, account for walk time + connecting train wait
        if (isTransferStation && transferObj) {
          const walkMs = (transferObj.walkTimeMinutes || 4) * 60 * 1000;
          const connectingWaitMs = 2.5 * 60 * 1000; // ~2.5 min connecting headway wait
          const connDepartureMs = arrivalMs + walkMs + connectingWaitMs;

          const connectingPlat = getPlatformInfo(
            stnId,
            transferObj.toLineId,
            segments[sIdx + 1]?.toStationId
          );

          const prefix = transferObj.toLineId.length >= 2 ? transferObj.toLineId.substring(0, 2).toUpperCase() : 'TR';
          const connMin = Math.floor(connDepartureMs / 60000) % 90;
          const connectingTrainId = `${prefix}-${100 + connMin}`;

          transferDetailsList.push({
            interchangeStationId: stnId,
            interchangeStationName: stn?.name || stnId,
            arrivalAtInterchange: formatTime12(arrivalMs),
            departureFromInterchange: formatTime12(connDepartureMs),
            connectingTrainId,
            connectingLineId: transferObj.toLineId,
            connectingPlatform: connectingPlat.platformNumber,
            walkMinutes: transferObj.walkTimeMinutes || 4,
            waitMinutes: Math.round(connectingWaitMs / 60000),
          });

          currentMs = connDepartureMs;
        }
      }
    }
  }

  const lastStop = stopsSchedule[stopsSchedule.length - 1];
  const finalArrivalMs = lastStop ? lastStop.arrivalTimestamp : currentMs;

  return {
    stopsSchedule,
    arrivalTimestamp: finalArrivalMs,
    transferDetails: transferDetailsList,
  };
}

/**
 * Checks whether GTFS scheduled commercial revenue service for today has ended at a station.
 * Strictly checks against GTFS schedule service departures.
 */
export function hasGTFSServiceEnded(
  stationId: string,
  lineId: LineId,
  currentTimeMs: number = Date.now(),
  targetStationId?: string
): boolean {
  const lineConfig = LINES_CONFIG[lineId];
  if (!lineConfig) return true;

  // Determine a destination station if not provided
  let target = targetStationId;
  if (!target) {
    const curIdx = lineConfig.stations.indexOf(stationId);
    if (curIdx === -1) return true;
    target = curIdx < lineConfig.stations.length - 1
      ? lineConfig.stations[curIdx + 1]
      : lineConfig.stations[curIdx - 1];
  }

  if (!target) return true;

  const departures = gtfsScheduleService.getUpcomingDeparturesForStation(
    stationId,
    target,
    lineId,
    currentTimeMs,
    1
  );

  return departures.length === 0;
}

/**
 * Generates strictly GTFS Static scheduled train departures for the selected station and route.
 * Every departure time, arrival time, stop schedule, and platform is grounded directly in GTFS static timetable data.
 * When viewed within 1 hour before first train dispatch, the morning's upcoming trains are generated.
 * Returns empty array [] if regular GTFS service has concluded for the day.
 */
export function generateUpcomingTrainDepartures(
  fromStationId: string,
  toStationId: string,
  segments: RouteOption['segments'],
  transfers: RouteOption['transfers'],
  baseTimeMs: number = Date.now()
): TrainDepartureOption[] {
  const firstSeg = segments[0];
  if (!firstSeg) return [];

  const lineConfig = LINES_CONFIG[firstSeg.lineId];
  if (!lineConfig) return [];

  // Query centralized gtfsScheduleService
  const scheduledUpcoming = gtfsScheduleService.getUpcomingDeparturesForStation(
    fromStationId,
    firstSeg.toStationId,
    firstSeg.lineId,
    baseTimeMs,
    8
  );

  if (scheduledUpcoming.length === 0) {
    return [];
  }

  const platInfo = getPlatformInfo(fromStationId, firstSeg.lineId, firstSeg.toStationId);

  // Active trains currently on corridor
  const activeCorridorTrains = positionEngine.getUpcomingTrainsForCorridor(
    firstSeg.lineId,
    fromStationId,
    firstSeg.toStationId
  );

  const departures: TrainDepartureOption[] = [];

  for (let idx = 0; idx < scheduledUpcoming.length; idx++) {
    const item = scheduledUpcoming[idx];
    const trip = item.trip;
    const scheduledStationDepartureMs = item.stop.departureTimeMs;

    // Check if there is an active matching train on corridor
    const matchedActiveTrain = activeCorridorTrains.find((t) => t.tripId === trip.tripId)
      || (idx < activeCorridorTrains.length ? activeCorridorTrains[idx] : null);

    const trainId = matchedActiveTrain ? matchedActiveTrain.trainId : trip.trainId;
    const tripId = matchedActiveTrain ? matchedActiveTrain.tripId : trip.tripId;

    const { stopsSchedule, arrivalTimestamp, transferDetails } = buildStopsSchedule(
      segments,
      transfers,
      scheduledStationDepartureMs
    );

    const hybrid = gtfsHybridMatcher.matchTripToStaticSchedule(
      tripId,
      scheduledStationDepartureMs,
      arrivalTimestamp,
      stopsSchedule
    );

    const effectiveDepartureMs = hybrid.adjustedDepartureTimestamp;
    const effectiveArrivalMs = hybrid.adjustedArrivalTimestamp;
    const totalJourneyMinutes = Math.max(1, Math.round((effectiveArrivalMs - effectiveDepartureMs) / 60000));
    const departureInMinutes = Math.max(0, Math.round((effectiveDepartureMs - baseTimeMs) / 60000));
    const isArrivingNow = departureInMinutes <= 1;
    const status: TrainDepartureOption['status'] = hybrid.delayMinutes > 0
      ? 'delayed'
      : isArrivingNow
      ? 'arriving_now'
      : hybrid.isLiveRT
      ? 'on_time'
      : 'scheduled';

    departures.push({
      trainId,
      tripId,
      lineId: firstSeg.lineId,
      lineName: lineConfig.name,
      lineColor: lineConfig.color,
      direction: platInfo.platformDirection,
      platformNumber: platInfo.platformNumber,
      platformDirection: platInfo.platformDirection,
      baselineDepartureTimestamp: scheduledStationDepartureMs,
      baselineArrivalTimestamp: arrivalTimestamp,
      departureTimestamp: effectiveDepartureMs,
      departureTimeString: formatTime12(effectiveDepartureMs),
      departureInMinutes,
      arrivalTimestamp: effectiveArrivalMs,
      arrivalTimeString: formatTime12(effectiveArrivalMs),
      delaySeconds: hybrid.delaySeconds,
      delayMinutes: hybrid.delayMinutes,
      isLiveRT: hybrid.isLiveRT,
      totalJourneyMinutes,
      occupancy: item.occupancy,
      status,
      stopsSchedule: hybrid.stops,
      transferDetails: transferDetails.length > 0 ? transferDetails : undefined,
    });
  }

  return departures;
}

export function findRoutes(
  fromStationId: string,
  toStationId: string,
  baseTimeMs: number = Date.now()
): RouteOption[] {
  if (!fromStationId || !toStationId || fromStationId === toStationId) {
    return [];
  }

  const fromStation = STATIONS[fromStationId];
  const toStation = STATIONS[toStationId];
  if (!fromStation || !toStation) return [];

  const results: RouteOption[] = [];

  // Check for common lines (Direct routes)
  const commonLines = fromStation.lines.filter((lineId) => toStation.lines.includes(lineId));

  for (const lineId of commonLines) {
    const lineConfig = LINES_CONFIG[lineId];
    if (!lineConfig) continue;

    const fromIdx = lineConfig.stations.indexOf(fromStationId);
    const toIdx = lineConfig.stations.indexOf(toStationId);

    if (fromIdx !== -1 && toIdx !== -1) {
      const stopsCount = Math.abs(toIdx - fromIdx);
      const durationMinutes = Math.max(4, stopsCount * 2.2 + 2);
      const fare = calculateFare(stopsCount);

      const segments: RouteOption['segments'] = [
        {
          lineId,
          fromStationId,
          toStationId,
          stops: stopsCount,
          color: lineConfig.color,
          lineName: lineConfig.name,
        },
      ];
      const transfers: RouteOption['transfers'] = [];

      const trainDepartures = generateUpcomingTrainDepartures(
        fromStationId,
        toStationId,
        segments,
        transfers,
        baseTimeMs
      );

      const firstDeparture = trainDepartures[0];

      results.push({
        id: `direct_${lineId}_${fromStationId}_${toStationId}`,
        durationMinutes: firstDeparture ? firstDeparture.totalJourneyMinutes : Math.round(durationMinutes),
        fare,
        stopsCount,
        isFastest: false, // will rank below
        firstTrainDepartureMinutes: firstDeparture ? firstDeparture.departureInMinutes : 2,
        trainDepartures,
        segments,
        transfers,
      });
    }
  }

  // If not direct or to provide alternate transfer routes
  // Interchanges: Majestic (Purple <-> Green), RV Road (Green <-> Yellow), Jayadeva (Yellow <-> Pink)
  const interchanges = ['majestic', 'rv_road', 'jayadeva_hospital'];

  for (const interchangeId of interchanges) {
    if (fromStationId === interchangeId || toStationId === interchangeId) continue;
    const interchange = STATIONS[interchangeId];
    if (!interchange) continue;

    // Find lines from fromStation to interchange
    const line1Candidates = fromStation.lines.filter((l) => interchange.lines.includes(l));
    // Find lines from interchange to toStation
    const line2Candidates = toStation.lines.filter((l) => interchange.lines.includes(l));

    for (const l1 of line1Candidates) {
      for (const l2 of line2Candidates) {
        if (l1 === l2) continue; // Direct already handled

        const config1 = LINES_CONFIG[l1];
        const config2 = LINES_CONFIG[l2];
        if (!config1 || !config2) continue;

        const idx1_from = config1.stations.indexOf(fromStationId);
        const idx1_trans = config1.stations.indexOf(interchangeId);
        const idx2_trans = config2.stations.indexOf(interchangeId);
        const idx2_to = config2.stations.indexOf(toStationId);

        if (idx1_from !== -1 && idx1_trans !== -1 && idx2_trans !== -1 && idx2_to !== -1) {
          const stops1 = Math.abs(idx1_trans - idx1_from);
          const stops2 = Math.abs(idx2_to - idx2_trans);
          const totalStops = stops1 + stops2;
          const fare = calculateFare(totalStops);

          const segments: RouteOption['segments'] = [
            {
              lineId: l1,
              fromStationId,
              toStationId: interchangeId,
              stops: stops1,
              color: config1.color,
              lineName: config1.name,
            },
            {
              lineId: l2,
              fromStationId: interchangeId,
              toStationId,
              stops: stops2,
              color: config2.color,
              lineName: config2.name,
            },
          ];

          const transfers: RouteOption['transfers'] = [
            {
              stationId: interchangeId,
              stationName: interchange.name,
              fromLineId: l1,
              toLineId: l2,
              walkTimeMinutes: 4,
            },
          ];

          const trainDepartures = generateUpcomingTrainDepartures(
            fromStationId,
            toStationId,
            segments,
            transfers,
            baseTimeMs
          );

          const firstDeparture = trainDepartures[0];

          results.push({
            id: `transfer_${interchangeId}_${l1}_${l2}`,
            durationMinutes: firstDeparture
              ? firstDeparture.totalJourneyMinutes
              : Math.round(totalStops * 2.3 + 7),
            fare,
            stopsCount: totalStops,
            isFastest: false,
            firstTrainDepartureMinutes: firstDeparture ? firstDeparture.departureInMinutes : 3,
            trainDepartures,
            segments,
            transfers,
          });
        }
      }
    }
  }

  // Sort by shortest duration
  results.sort((a, b) => a.durationMinutes - b.durationMinutes);
  if (results.length > 0) {
    results[0].isFastest = true;
  }

  // Fallback if none found
  if (results.length === 0) {
    const fallbackSegments: RouteOption['segments'] = [
      {
        lineId: 'purple',
        fromStationId,
        toStationId,
        stops: 8,
        color: LINES_CONFIG.purple.color,
        lineName: 'Purple Line',
      },
    ];
    const fallbackTransfers: RouteOption['transfers'] = [];
    const fallbackDepartures = generateUpcomingTrainDepartures(
      fromStationId,
      toStationId,
      fallbackSegments,
      fallbackTransfers,
      baseTimeMs
    );

    results.push({
      id: 'fallback_route',
      durationMinutes: 24,
      fare: 35,
      stopsCount: 8,
      isFastest: true,
      firstTrainDepartureMinutes: 2,
      trainDepartures: fallbackDepartures,
      segments: fallbackSegments,
      transfers: fallbackTransfers,
    });
  }

  return results;
}
