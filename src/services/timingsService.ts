import { LINES_CONFIG, getOperationalLines, isLineCurrentlyOperational } from '../config/lines.config';
import { STATIONS } from '../data/gtfsData';
import { LineStatus } from '../types';

export type DayType = 'weekday' | 'saturday' | 'sunday';

export interface DirectionScheduleDetail {
  directionId: 'fwd' | 'bwd';
  directionName: string; // e.g. "Towards Whitefield (Kadugodi)"
  originStationId: string;
  originStationName: string; // e.g. "Challaghatta"
  destinationStationId: string;
  destinationStationName: string; // e.g. "Whitefield (Kadugodi)"
  firstTrainFromOrigin: string; // e.g. "05:00 AM"
  firstTrainInterchange: string; // e.g. "05:32 AM"
  interchangeName: string; // e.g. "Majestic"
  lastTrainFromOrigin: string; // e.g. "11:00 PM (23:00)"
  lastTrainInterchange: string; // e.g. "11:35 PM (23:35)"
}

export interface LineTimingsData {
  lineId: string;
  lineName: string;
  kannadaName: string;
  color: string;
  accentColor: string;
  status: LineStatus;
  startTerminus: string;
  endTerminus: string;
  serviceWindowText: string;
  peakHeadway: string;
  nonPeakHeadway: string;
  nightHeadway: string;
  notes: string;
  directions: [DirectionScheduleDetail, DirectionScheduleDetail];
}

export interface StationDayTimings {
  stationId: string;
  stationName: string;
  dayType: DayType;
  dayName: string;
  isToday: boolean;
  directions: {
    lineId: string;
    lineName: string;
    lineColor: string;
    directionName: string;
    originStationName: string;
    firstTrain: string;
    lastTrain: string;
    peakFrequency: string;
    nonPeakFrequency: string;
  }[];
}

class TimingsService {
  public getCurrentDayType(): DayType {
    const day = new Date().getDay(); // 0 = Sun, 6 = Sat, 1-5 = Mon-Fri
    if (day === 0) return 'sunday';
    if (day === 6) return 'saturday';
    return 'weekday';
  }

  public getCurrentDayName(): string {
    return new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(new Date());
  }

  public getDayLabel(dayType: DayType): string {
    switch (dayType) {
      case 'sunday':
        return 'Sunday & General Holidays';
      case 'saturday':
        return 'Saturday';
      case 'weekday':
        return 'Monday to Friday (Weekdays)';
    }
  }

  /**
   * Helper to format minutes from midnight to 12-hour AM/PM string
   */
  private formatMinsTo12(totalMinutes: number): string {
    const hours24 = Math.floor(totalMinutes / 60) % 24;
    const mins = totalMinutes % 60;
    const period = hours24 >= 12 ? 'PM' : 'AM';
    const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
    return `${String(hours12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
  }

  /**
   * Builds detailed two-way timing data for any line
   */
  public getLineTimings(lineId: string, forcedDay?: DayType): LineTimingsData | null {
    const config = LINES_CONFIG[lineId];
    if (!config) return null;

    const currentDay = forcedDay || this.getCurrentDayType();
    const isSunday = currentDay === 'sunday';
    const isSaturday = currentDay === 'saturday';

    const startStnId = config.termini.startStationId;
    const endStnId = config.termini.endStationId;
    const startStnName = config.termini.startName;
    const endStnName = config.termini.endName;
    const isOperational = config.status === 'operational';

    // Calculate interchange station name
    let interchangeName = 'Majestic';
    let interchangeStnId = 'majestic';

    if (lineId === 'yellow') {
      interchangeName = 'Jayadeva Hospital';
      interchangeStnId = 'jayadeva_hospital';
    } else if (lineId === 'pink') {
      interchangeName = 'Jayadeva Hospital';
      interchangeStnId = 'jayadeva_hospital';
    } else if (lineId === 'pink_underground') {
      interchangeName = 'MG Road';
      interchangeStnId = 'mg_road';
    } else if (lineId === 'blue') {
      interchangeName = 'KR Pura Interchange';
      interchangeStnId = 'kr_pura';
    }

    if (!isOperational) {
      // For upcoming / under-construction lines (e.g. Pink & Blue lines):
      // Do NOT show artificial times. Display Not Operational / Pending GTFS data.
      const dirA: DirectionScheduleDetail = {
        directionId: 'fwd',
        directionName: `Towards ${endStnName}`,
        originStationId: startStnId,
        originStationName: startStnName,
        destinationStationId: endStnId,
        destinationStationName: endStnName,
        firstTrainFromOrigin: 'Not Operational',
        firstTrainInterchange: 'Under Construction',
        interchangeName,
        lastTrainFromOrigin: 'Pending Phase Opening',
        lastTrainInterchange: 'Phase 2 / Phase 3 Project',
      };

      const dirB: DirectionScheduleDetail = {
        directionId: 'bwd',
        directionName: `Towards ${startStnName}`,
        originStationId: endStnId,
        originStationName: endStnName,
        destinationStationId: startStnId,
        destinationStationName: startStnName,
        firstTrainFromOrigin: 'Not Operational',
        firstTrainInterchange: 'Under Construction',
        interchangeName,
        lastTrainFromOrigin: 'Pending Phase Opening',
        lastTrainInterchange: 'Phase 2 / Phase 3 Project',
      };

      return {
        lineId,
        lineName: config.name,
        kannadaName: config.kannadaName,
        color: config.color,
        accentColor: config.accentColor,
        status: config.status,
        startTerminus: startStnName,
        endTerminus: endStnName,
        serviceWindowText: 'Not Operational (Under Construction)',
        peakHeadway: 'Pending GTFS Data',
        nonPeakHeadway: 'Pending GTFS Data',
        nightHeadway: 'Pending GTFS Data',
        notes: '🚧 Line currently under construction. Timetables will automatically activate from GTFS static data once commercial revenue operations commence.',
        directions: [dirA, dirB],
      };
    }

    // Service start & end times aligned with lines.config.ts and gtfsScheduleService (2.0 min/stop)
    let firstOriginFwdMins = 5 * 60; // 05:00 AM
    let firstOriginBwdMins = 5 * 60; // 05:00 AM
    let lastOriginFwdMins = 23 * 60 + 30; // 23:30 PM
    let lastOriginBwdMins = 23 * 60 + 30; // 23:30 PM

    if (lineId === 'pink') {
      const isTodayMonday = !forcedDay && new Date().getDay() === 1;
      firstOriginFwdMins = isSunday ? 7 * 60 : isTodayMonday ? 4 * 60 + 55 : 6 * 60;
      firstOriginBwdMins = isSunday ? 7 * 60 : isTodayMonday ? 5 * 60 : 6 * 60;
      lastOriginFwdMins = 22 * 60 + 50; // 10:50 PM from Kalena Agrahara
      lastOriginBwdMins = 22 * 60 + 54; // 10:54 PM from S.G. Palya
    } else if (isSunday) {
      firstOriginFwdMins = 7 * 60; // 07:00 AM on Sundays
      firstOriginBwdMins = 7 * 60;
    } else if (lineId === 'yellow') {
      firstOriginFwdMins = 5 * 60 + 30; // 05:30 AM on Yellow
      firstOriginBwdMins = 5 * 60 + 30;
      lastOriginFwdMins = 23 * 60; // 23:00 Yellow
      lastOriginBwdMins = 23 * 60;
    }

    const stnList = config.stations;
    const interchangeIdx = stnList.indexOf(interchangeStnId);
    const hopMinutesFwd = interchangeIdx >= 0 ? Math.round(interchangeIdx * 2.0) : 25;
    const hopMinutesBwd = interchangeIdx >= 0 ? Math.round((stnList.length - 1 - interchangeIdx) * 2.0) : 25;

    // First & last train at interchange derived from origin dispatch + hop duration
    const firstInterchangeMinsFwd = firstOriginFwdMins + hopMinutesFwd;
    const firstInterchangeMinsBwd = firstOriginBwdMins + hopMinutesBwd;
    const lastInterchangeMinsFwd = lastOriginFwdMins + hopMinutesFwd;
    const lastInterchangeMinsBwd = lastOriginBwdMins + hopMinutesBwd;

    const formatWith24 = (totalMinutes: number): string => {
      const h24 = Math.floor(totalMinutes / 60) % 24;
      const m = totalMinutes % 60;
      return `${this.formatMinsTo12(totalMinutes)} (${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')})`;
    };

    // Direction 1: Side A (Towards End Terminus, starting from Start Terminus)
    const dirA: DirectionScheduleDetail = {
      directionId: 'fwd',
      directionName: `Towards ${endStnName}`,
      originStationId: startStnId,
      originStationName: startStnName,
      destinationStationId: endStnId,
      destinationStationName: endStnName,
      firstTrainFromOrigin: this.formatMinsTo12(firstOriginFwdMins),
      firstTrainInterchange: this.formatMinsTo12(firstInterchangeMinsFwd),
      interchangeName,
      lastTrainFromOrigin: formatWith24(lastOriginFwdMins),
      lastTrainInterchange: formatWith24(lastInterchangeMinsFwd),
    };

    // Direction 2: Side B (Towards Start Terminus, starting from End Terminus)
    const dirB: DirectionScheduleDetail = {
      directionId: 'bwd',
      directionName: `Towards ${startStnName}`,
      originStationId: endStnId,
      originStationName: endStnName,
      destinationStationId: startStnId,
      destinationStationName: startStnName,
      firstTrainFromOrigin: this.formatMinsTo12(firstOriginBwdMins),
      firstTrainInterchange: this.formatMinsTo12(firstInterchangeMinsBwd),
      interchangeName,
      lastTrainFromOrigin: formatWith24(lastOriginBwdMins),
      lastTrainInterchange: formatWith24(lastInterchangeMinsBwd),
    };

    // Headways based on official BMRCL timetable data
    let peakHeadway = isSunday
      ? lineId === 'pink' ? '10 mins' : '8 - 10 mins'
      : lineId === 'pink'
      ? '8 mins'
      : isSaturday
      ? '6 - 7 mins'
      : lineId === 'purple'
      ? '3.5 - 4.5 mins'
      : lineId === 'green'
      ? '4.5 mins'
      : '6 mins';
    let nonPeakHeadway = isSunday
      ? lineId === 'pink' ? '10 mins' : '8 - 10 mins'
      : lineId === 'pink'
      ? '10 mins'
      : isSaturday
      ? '8 - 10 mins'
      : lineId === 'purple'
      ? '8 - 10 mins'
      : lineId === 'green'
      ? '8.5 - 10 mins'
      : '10 mins';
    let nightHeadway = lineId === 'pink'
      ? '10 mins (20:00–22:54)'
      : lineId === 'yellow'
      ? '15 mins (22:00–23:00)'
      : '15 mins (22:01–23:30)';

    const serviceWindowText = `${this.formatMinsTo12(firstOriginFwdMins)} - ${this.formatMinsTo12(lastOriginBwdMins)}`;

    let notes = '';
    if (isSunday) {
      notes = lineId === 'pink'
        ? '⚠️ Sunday service starts at 07:00 AM with 10-minute frequency across all 6 elevated stations (Kalena Agrahara ⇄ S.G. Palya).'
        : '⚠️ Sunday revenue service starts at 07:00 AM (2 hours later than weekdays). Final connecting trains depart Majestic at 11:35 PM.';
    } else if (lineId === 'pink') {
      notes = 'Phase 1 elevated stretch (Kalena Agrahara ⇄ S.G. Palya) is operational with Yellow Line interchange at Jayadeva Hospital. Mondays start early at 04:55 AM (Kalena Agrahara) / 05:00 AM (S.G. Palya).';
    } else if (lineId === 'purple') {
      notes = 'Short-loop shuttle trips operate between Garudacharpalya / Baiyappanahalli and Majestic during morning & evening peak rush hours.';
    } else if (lineId === 'green') {
      notes = 'Short-loop trips operate between Yeshwantpur and Silk Institute during peak morning & evening hours.';
    } else if (lineId === 'yellow') {
      notes = 'Direct connectivity between RV Road, Silk Board, and Electronic City tech cluster.';
    }

    return {
      lineId,
      lineName: config.name,
      kannadaName: config.kannadaName,
      color: config.color,
      accentColor: config.accentColor,
      status: config.status,
      startTerminus: startStnName,
      endTerminus: endStnName,
      serviceWindowText,
      peakHeadway,
      nonPeakHeadway,
      nightHeadway,
      notes,
      directions: [dirA, dirB],
    };
  }

  /**
   * Retrieves timings for all operational lines
   */
  public getAllOperationalLinesTimings(forcedDay?: DayType): LineTimingsData[] {
    const opLines = getOperationalLines();
    const result: LineTimingsData[] = [];
    for (const l of opLines) {
      const data = this.getLineTimings(l.id, forcedDay);
      if (data) result.push(data);
    }
    return result;
  }

  /**
   * Retrieves timings for all lines in the system (including Pink and Blue lines)
   */
  public getAllLinesTimings(forcedDay?: DayType): LineTimingsData[] {
    const allLineIds = Object.keys(LINES_CONFIG);
    const result: LineTimingsData[] = [];
    for (const lineId of allLineIds) {
      const data = this.getLineTimings(lineId, forcedDay);
      if (data) result.push(data);
    }
    return result;
  }

  /**
   * Computes station-specific first and last train timings based on the day for all lines at that station
   */
  public getStationDayTimings(stationId: string, forcedDay?: DayType): StationDayTimings {
    const stn = STATIONS[stationId] || STATIONS.majestic;
    const dayType = forcedDay || this.getCurrentDayType();
    const dayName = this.getCurrentDayName();
    const isToday = !forcedDay || forcedDay === this.getCurrentDayType();

    const isSunday = dayType === 'sunday';
    const directions: StationDayTimings['directions'] = [];

    for (const lineId of stn.lines) {
      const cfg = LINES_CONFIG[lineId];
      if (!cfg || !isLineCurrentlyOperational(cfg)) continue;

      const lineStations = cfg.stations;
      const stnIdx = lineStations.indexOf(stationId);
      const totalStns = lineStations.length;
      const offsetMinutesFromStart = stnIdx >= 0 ? Math.round(stnIdx * 2.0) : 0;
      const offsetMinutesFromEnd = stnIdx >= 0 ? Math.round((totalStns - 1 - stnIdx) * 2.0) : 0;

      // Base start/end hours aligned with gtfsScheduleService
      const baseStartHour = lineId === 'pink'
        ? isSunday ? 7 : 6
        : isSunday ? 7 : lineId === 'yellow' ? 5.5 : 5;
      const baseEndHour = lineId === 'pink'
        ? 22 + 50 / 60
        : lineId === 'yellow' ? 23 : 23.5;

      const formatCalculatedTime = (baseH: number, offsetM: number): string => {
        const totalMinutes = Math.round(baseH * 60 + offsetM);
        const hours24 = Math.floor(totalMinutes / 60) % 24;
        const mins = totalMinutes % 60;
        const period = hours24 >= 12 ? 'PM' : 'AM';
        const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
        return `${String(hours12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
      };

      // Direction 1: Toward End Station (Starting from Start Station)
      const firstTrainDir1 = formatCalculatedTime(baseStartHour, offsetMinutesFromStart);
      const lastTrainDir1 = formatCalculatedTime(baseEndHour, offsetMinutesFromStart);

      // Direction 2: Toward Start Station (Starting from End Station)
      const firstTrainDir2 = formatCalculatedTime(baseStartHour, offsetMinutesFromEnd);
      const lastTrainDir2 = formatCalculatedTime(baseEndHour, offsetMinutesFromEnd);

      const peakFreq = isSunday
        ? lineId === 'pink' ? '10m' : '8 - 10m'
        : lineId === 'pink' ? '8m'
        : lineId === 'purple' ? '3.5 - 4.5m'
        : lineId === 'green' ? '4.5m' : '6m';
      const nonPeakFreq = isSunday ? '10m' : lineId === 'pink' ? '10m' : lineId === 'purple' ? '8 - 10m' : lineId === 'green' ? '8.5 - 10m' : '10m';

      directions.push({
        lineId,
        lineName: cfg.name,
        lineColor: cfg.color,
        directionName: `Towards ${cfg.termini.endName}`,
        originStationName: cfg.termini.startName,
        firstTrain: firstTrainDir1,
        lastTrain: lastTrainDir1,
        peakFrequency: peakFreq,
        nonPeakFrequency: nonPeakFreq,
      });

      directions.push({
        lineId,
        lineName: cfg.name,
        lineColor: cfg.color,
        directionName: `Towards ${cfg.termini.startName}`,
        originStationName: cfg.termini.endName,
        firstTrain: firstTrainDir2,
        lastTrain: lastTrainDir2,
        peakFrequency: peakFreq,
        nonPeakFrequency: nonPeakFreq,
      });
    }

    return {
      stationId,
      stationName: stn.name,
      dayType,
      dayName,
      isToday,
      directions,
    };
  }
}

export const timingsService = new TimingsService();
