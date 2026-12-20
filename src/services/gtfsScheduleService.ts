import { LineId, TrainPosition } from '../types';
import { LINES_CONFIG, getOperationalLines } from '../config/lines.config';
import { STATIONS, getLinePolyline } from '../data/gtfsData';
import { getScheduledHeadway } from '../config/timetableFrequencies.config';

export interface GTFSTripStop {
  stationId: string;
  stationName: string;
  kannadaName: string;
  stopSequence: number;
  arrivalTimeMs: number;
  departureTimeMs: number;
  arrivalMinutesFromMidnight: number;
  departureMinutesFromMidnight: number;
  platformNumber: number;
  isOrigin: boolean;
  isDestination: boolean;
}

export interface GTFSScheduledTrip {
  tripId: string;
  trainId: string;
  lineId: LineId;
  lineName: string;
  lineColor: string;
  direction: 'forward' | 'backward';
  isShortTurn: boolean;
  headsign: string;
  originStationId: string;
  destinationStationId: string;
  departureTimeMs: number; // Trip start at origin
  arrivalTimeMs: number;   // Trip completion at terminus
  departureTimeString: string;
  arrivalTimeString: string;
  totalDurationMinutes: number;
  stops: GTFSTripStop[];
}

export interface GTFSUpcomingDeparture {
  trip: GTFSScheduledTrip;
  stop: GTFSTripStop;
  destinationStop: GTFSTripStop;
  departureInMinutes: number;
  journeyMinutes: number;
  occupancy: 'low' | 'moderate' | 'crowded';
}

/**
 * Calculates bearing angle in degrees from point 1 to point 2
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
 * CENTRAL GTFS SCHEDULE SERVICE
 * 
 * Single source of truth for:
 * 1. Map Train Rendering (zero trains shown unless actively in-progress per GTFS)
 * 2. Plan Nav Upcoming Trains (strictly real scheduled trips; first train only within 1h)
 * 3. Full Timetable Matrix (synchronized directly with Upcoming Trains)
 */
class GTFSScheduleService {
  private tripCache: Map<string, GTFSScheduledTrip[]> = new Map();

  /**
   * Generates or retrieves the complete GTFS static timetable trips for a specific date
   */
  public getTripsForDate(date: Date): GTFSScheduledTrip[] {
    const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const cached = this.tripCache.get(dateKey);
    if (cached) return cached;

    const trips: GTFSScheduledTrip[] = [];
    const operationalLines = getOperationalLines(true, date);
    const isSunday = date.getDay() === 0;

    const year = date.getFullYear();
    const month = date.getMonth();
    const day = date.getDate();
    const midnightMs = new Date(year, month, day, 0, 0, 0, 0).getTime();

    for (const line of operationalLines) {
      const stationCount = line.stations.length;
      if (stationCount < 2) continue;

      // Determine first & last dispatch from origin terminals
      const dayOfWeek = date.getDay();
      const isMonday = dayOfWeek === 1;
      let firstDispatchFwdMins = 300; // 05:00 AM
      let firstDispatchBwdMins = 300; // 05:00 AM
      let lastDispatchFwdMins = 1410; // 23:30 PM
      let lastDispatchBwdMins = 1410; // 23:30 PM

      if (line.id === 'pink') {
        // Pink Line Phase 1 (Elevated):
        // Mon: 04:55 AM (Kalena Agrahara) / 05:00 AM (S.G. Palya); Tue-Sat: 06:00 AM; Sun: 07:00 AM
        // Last: 10:50 PM (Kalena Agrahara) / 10:54 PM (S.G. Palya)
        firstDispatchFwdMins = isSunday ? 420 : isMonday ? 295 : 360;
        firstDispatchBwdMins = isSunday ? 420 : isMonday ? 300 : 360;
        lastDispatchFwdMins = 1370;
        lastDispatchBwdMins = 1374;
      } else if (isSunday) {
        firstDispatchFwdMins = 420; // 07:00 AM
        firstDispatchBwdMins = 420;
      } else if (line.id === 'yellow') {
        firstDispatchFwdMins = 330; // 05:30 AM
        firstDispatchBwdMins = 330;
        lastDispatchFwdMins = 1380; // 23:00 PM
        lastDispatchBwdMins = 1380;
      }

      // Forward Direction: stations[0] -> stations[stations.length - 1]
      const fwdDestStation = STATIONS[line.stations[stationCount - 1]];
      const fwdDestName = fwdDestStation ? fwdDestStation.name : 'Terminal';
      this.generateDirectionTrips(
        trips,
        line.id,
        line.name,
        line.color,
        'forward',
        line.stations,
        `To ${fwdDestName}`,
        firstDispatchFwdMins,
        lastDispatchFwdMins,
        date,
        midnightMs,
        'fwd'
      );

      // Backward Direction: stations[stations.length - 1] -> stations[0]
      const bwdDestStation = STATIONS[line.stations[0]];
      const bwdDestName = bwdDestStation ? bwdDestStation.name : 'Terminal';
      const reversedStations = [...line.stations].reverse();
      this.generateDirectionTrips(
        trips,
        line.id,
        line.name,
        line.color,
        'backward',
        reversedStations,
        `To ${bwdDestName}`,
        firstDispatchBwdMins,
        lastDispatchBwdMins,
        date,
        midnightMs,
        'bwd'
      );
    }

    this.tripCache.set(dateKey, trips);
    return trips;
  }

  private generateDirectionTrips(
    targetTrips: GTFSScheduledTrip[],
    lineId: LineId,
    lineName: string,
    lineColor: string,
    direction: 'forward' | 'backward',
    stations: string[],
    headsign: string,
    firstDispatchMins: number,
    lastDispatchMins: number,
    date: Date,
    midnightMs: number,
    dirCode: 'fwd' | 'bwd'
  ) {
    const prefix = lineId.length >= 2 ? lineId.substring(0, 2).toUpperCase() : 'TR';
    let curDispatchMins = firstDispatchMins;
    let tripSeq = 1;

    // Standard BMRCL hop metrics: ~106s transit between stations + 14s dwell time
    const transitSec = 106;
    const dwellSec = 14;

    while (curDispatchMins <= lastDispatchMins) {
      // Grounded strictly in official BMRCL timetable frequency bands
      const headway = getScheduledHeadway(lineId, curDispatchMins, date, direction);

      const tripId = `${lineId}_${dirCode}_${tripSeq}`;
      const trainNumber = (direction === 'forward' ? 100 : 200) + (tripSeq % 90) * 2;
      const trainId = `${prefix}-${trainNumber}`;

      const stops: GTFSTripStop[] = [];
      let currentMs = midnightMs + curDispatchMins * 60 * 1000;

      for (let sIdx = 0; sIdx < stations.length; sIdx++) {
        const stnId = stations[sIdx];
        const stn = STATIONS[stnId];
        const isOrigin = sIdx === 0;
        const isDest = sIdx === stations.length - 1;

        const arrivalMs = isOrigin ? currentMs : currentMs + transitSec * 1000;
        const departureMs = isDest ? arrivalMs : arrivalMs + dwellSec * 1000;

        const arrMins = Math.round((arrivalMs - midnightMs) / 60000);
        const depMins = Math.round((departureMs - midnightMs) / 60000);

        stops.push({
          stationId: stnId,
          stationName: stn?.name || stnId,
          kannadaName: stn?.kannadaName || '',
          stopSequence: sIdx + 1,
          arrivalTimeMs: arrivalMs,
          departureTimeMs: departureMs,
          arrivalMinutesFromMidnight: arrMins,
          departureMinutesFromMidnight: depMins,
          platformNumber: direction === 'forward' ? 1 : 2,
          isOrigin,
          isDestination: isDest,
        });

        currentMs = departureMs;
      }

      const tripDepartureMs = stops[0].arrivalTimeMs;
      const tripArrivalMs = stops[stops.length - 1].arrivalTimeMs;
      const totalDurationMinutes = Math.round((tripArrivalMs - tripDepartureMs) / 60000);

      targetTrips.push({
        tripId,
        trainId,
        lineId,
        lineName,
        lineColor,
        direction,
        isShortTurn: false,
        headsign,
        originStationId: stations[0],
        destinationStationId: stations[stations.length - 1],
        departureTimeMs: tripDepartureMs,
        arrivalTimeMs: tripArrivalMs,
        departureTimeString: this.formatTime12(tripDepartureMs),
        arrivalTimeString: this.formatTime12(tripArrivalMs),
        totalDurationMinutes,
        stops,
      });

      curDispatchMins += headway;
      tripSeq++;
    }
  }

  /**
   * Returns trips across relevant service days (today, and yesterday if early morning < 04:00 AM)
   */
  public getCandidateTrips(targetDate: Date = new Date()): GTFSScheduledTrip[] {
    const trips = [...this.getTripsForDate(targetDate)];

    // If early morning (before 04:00 AM), yesterday's last night trips may still be completing
    if (targetDate.getHours() < 4) {
      const yesterday = new Date(targetDate.getTime() - 24 * 3600 * 1000);
      trips.push(...this.getTripsForDate(yesterday));
    }

    return trips;
  }

  /**
   * Checks if a trip is actively in-progress right now at currentTimeMs
   */
  public isTripActive(trip: GTFSScheduledTrip, currentTimeMs: number): boolean {
    return currentTimeMs >= trip.departureTimeMs && currentTimeMs <= trip.arrivalTimeMs;
  }

  /**
   * Returns all trips actively running on the track at currentTimeMs.
   * If service has concluded or not yet started, returns strictly empty array [].
   */
  public getActiveTrips(currentTimeMs: number = Date.now()): GTFSScheduledTrip[] {
    const candidateTrips = this.getCandidateTrips(new Date(currentTimeMs));
    return candidateTrips.filter((trip) => this.isTripActive(trip, currentTimeMs));
  }

  /**
   * Computes exact real-time geographic positions for all currently active GTFS trips.
   * ZERO trains returned if outside GTFS active operating window.
   */
  public getActiveTrainPositions(currentTimeMs: number = Date.now()): TrainPosition[] {
    const activeTrips = this.getActiveTrips(currentTimeMs);
    const positions: TrainPosition[] = [];

    for (const trip of activeTrips) {
      // Lightweight validation check per prompt instructions
      if (!this.isTripActive(trip, currentTimeMs)) {
        console.warn(`[GTFS-Strict Violation] Refusing to render inactive trip: ${trip.tripId}`);
        continue;
      }

      const stops = trip.stops;
      if (stops.length < 2) continue;

      let matchedLat: number | null = null;
      let matchedLon: number | null = null;
      let speedKmph = 42;
      let status: 'in_transit' | 'at_station' | 'approaching' = 'in_transit';
      let currentStationId = stops[0].stationId;
      let nextStationId = stops[1].stationId;
      let progressFraction = 0;
      let bearing = 0;

      // Find current position between stops
      for (let i = 0; i < stops.length - 1; i++) {
        const curStop = stops[i];
        const nextStop = stops[i + 1];

        const curStn = STATIONS[curStop.stationId];
        const nextStn = STATIONS[nextStop.stationId];
        if (!curStn || !nextStn) continue;

        // 1. Is the train dwelling at curStop?
        if (currentTimeMs >= curStop.arrivalTimeMs && currentTimeMs <= curStop.departureTimeMs) {
          matchedLat = curStn.lat;
          matchedLon = curStn.lon;
          speedKmph = 0;
          status = 'at_station';
          currentStationId = curStop.stationId;
          nextStationId = nextStop.stationId;
          progressFraction = 0;
          bearing = calculateBearing(curStn.lat, curStn.lon, nextStn.lat, nextStn.lon);
          break;
        }

        // 2. Is the train traveling between curStop and nextStop?
        if (currentTimeMs > curStop.departureTimeMs && currentTimeMs < nextStop.arrivalTimeMs) {
          const segDuration = nextStop.arrivalTimeMs - curStop.departureTimeMs;
          const elapsed = currentTimeMs - curStop.departureTimeMs;
          const progress = Math.max(0, Math.min(1, elapsed / Math.max(1, segDuration)));

          matchedLat = curStn.lat + (nextStn.lat - curStn.lat) * progress;
          matchedLon = curStn.lon + (nextStn.lon - curStn.lon) * progress;
          speedKmph = Math.round(20 + Math.sin(progress * Math.PI) * 38);
          status = progress > 0.72 ? 'approaching' : 'in_transit';
          currentStationId = curStop.stationId;
          nextStationId = nextStop.stationId;
          progressFraction = progress;
          bearing = calculateBearing(curStn.lat, curStn.lon, nextStn.lat, nextStn.lon);
          break;
        }
      }

      // Check if dwelling at final destination terminal
      const finalStop = stops[stops.length - 1];
      const finalStn = STATIONS[finalStop.stationId];
      if (matchedLat === null && finalStn && currentTimeMs >= finalStop.arrivalTimeMs) {
        matchedLat = finalStn.lat;
        matchedLon = finalStn.lon;
        speedKmph = 0;
        status = 'at_station';
        currentStationId = finalStop.stationId;
        nextStationId = finalStop.stationId;
        progressFraction = 1;
      }

      if (matchedLat !== null && matchedLon !== null) {
        positions.push({
          tripId: trip.tripId,
          trainId: trip.trainId,
          lineId: trip.lineId,
          headsign: trip.headsign,
          isShortTurn: trip.isShortTurn,
          lat: matchedLat,
          lon: matchedLon,
          bearing,
          speedKmph,
          currentStationId,
          nextStationId,
          status,
          progressFraction,
          source: 'estimated',
          crowdsourcedRiderCount: 0,
          isRiderVerifiedExact: false,
          lastUpdated: currentTimeMs,
          occupancy: 'moderate',
        });
      }
    }

    return positions;
  }

  /**
   * Evaluates upcoming trips for a specific station and route.
   * Enforces Section 4: First morning train only appears within 1 hour before departure.
   * If service has ended for today, returns [] to allow Plan Nav to show "No More Trains Today".
   */
  public getUpcomingDeparturesForStation(
    stationId: string,
    targetStationId: string,
    lineId: LineId,
    currentTimeMs: number = Date.now(),
    limit: number = 8
  ): GTFSUpcomingDeparture[] {
    const lineConfig = LINES_CONFIG[lineId];
    if (!lineConfig) return [];

    const fromIdx = lineConfig.stations.indexOf(stationId);
    const toIdx = lineConfig.stations.indexOf(targetStationId);
    if (fromIdx === -1 || toIdx === -1) return [];

    const isForward = toIdx >= fromIdx;
    const direction = isForward ? 'forward' : 'backward';

    const candidateTrips = this.getCandidateTrips(new Date(currentTimeMs))
      .filter((t) => t.lineId === lineId && t.direction === direction);

    // Find trips that call at this station in the future
    const matching: GTFSUpcomingDeparture[] = [];

    const occupancies: ('low' | 'moderate' | 'crowded')[] = ['low', 'moderate', 'crowded', 'moderate', 'low'];

    for (let tIdx = 0; tIdx < candidateTrips.length; tIdx++) {
      const trip = candidateTrips[tIdx];
      const stop = trip.stops.find((s) => s.stationId === stationId);
      const destStop = trip.stops.find((s) => s.stationId === targetStationId);
      if (!stop || !destStop) continue;

      // Ensure stop occurs before destStop in sequence
      if (stop.stopSequence >= destStop.stopSequence) continue;

      if (stop.departureTimeMs >= currentTimeMs) {
        const departureInMinutes = Math.max(0, Math.round((stop.departureTimeMs - currentTimeMs) / 60000));
        const journeyMinutes = Math.max(1, Math.round((destStop.arrivalTimeMs - stop.departureTimeMs) / 60000));
        const occupancy = occupancies[tIdx % occupancies.length];

        matching.push({
          trip,
          stop,
          destinationStop: destStop,
          departureInMinutes,
          journeyMinutes,
          occupancy,
        });
      }
    }

    // Sort by departure time ascending
    matching.sort((a, b) => a.stop.departureTimeMs - b.stop.departureTimeMs);

    if (matching.length === 0) {
      return [];
    }

    // Filter out trips that belong to the next morning service until within the 1-hour window:
    // 1. If the earliest train is > 60 minutes away, no morning trains can appear yet.
    // 2. In the night, when the last train is running, do NOT append morning trains (in 300m+) behind the last train.
    // Every upcoming train shown must be within a reasonable upcoming window (or <= 60 mins if gap occurs).
    const validUpcoming: GTFSUpcomingDeparture[] = [];
    for (let i = 0; i < matching.length; i++) {
      const dep = matching[i];
      if (i === 0) {
        if (dep.departureInMinutes > 60) {
          // Earliest train of the day is over 1 hour away: suppress completely
          return [];
        }
        validUpcoming.push(dep);
      } else {
        const prev = validUpcoming[validUpcoming.length - 1];
        // Gap check: if there is a multi-hour service gap (e.g. 12:37 AM to 06:17 AM),
        // that means tonight's service has ended with `prev` as the final train!
        // Do NOT mix tomorrow morning's trips into tonight's last trains!
        const gapMinutes = Math.round((dep.stop.departureTimeMs - prev.stop.departureTimeMs) / 60000);
        if (gapMinutes > 60) {
          // Night service concludes here with the last train. Do not append morning trains!
          break;
        }
        validUpcoming.push(dep);
      }
    }

    return validUpcoming.slice(0, limit);
  }

  /**
   * Evaluates the official BMRCL scheduled headway for a line at a given time
   */
  public getScheduledHeadway(
    lineId: LineId,
    dispatchMinutes: number,
    date: Date = new Date(),
    direction: 'forward' | 'backward' = 'forward'
  ): number {
    return getScheduledHeadway(lineId, dispatchMinutes, date, direction);
  }

  /**
   * Formats timestamp into 12-hour AM/PM string
   */
  public formatTime12(dateOrMs: number | Date): string {
    const date = typeof dateOrMs === 'number' ? new Date(dateOrMs) : dateOrMs;
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
  }
}

export const gtfsScheduleService = new GTFSScheduleService();
