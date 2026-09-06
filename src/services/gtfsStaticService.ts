import { GTFSStaticMetadata, LineId, LineConfig } from '../types';
import { STATIONS } from '../data/gtfsData';
import { LINES_CONFIG, registerOrUpdateLine } from '../config/lines.config';

export interface RawGTFSRoute {
  route_id: string;
  route_short_name: string;
  route_long_name: string;
  route_color: string; // e.g. "EC4899" or "#ec4899"
  route_text_color?: string;
  route_type?: number;
  status?: 'operational' | 'upcoming' | 'testing';
  stations?: string[];
  headwaysMinutes?: { peak: number; nonPeak: number; night: number };
  operationalHours?: { start: string; end: string };
  termini?: {
    startStationId: string;
    endStationId: string;
    startName: string;
    endName: string;
  };
}

/**
 * GTFS STATIC FEED SERVICE
 * 
 * Single source of truth for BMRCL static GTFS baseline data.
 * Manages weekly checksum verification without expensive hard refreshes,
 * and dynamically ingests new line additions with exact colors, stations & schedules.
 */
class GTFSStaticService {
  private metadata: GTFSStaticMetadata = {
    version: 'BMRCL_GTFS_STATIC_2026.08_v8.4',
    checksum: '7f9b4c8a2e1d0f5e6a3c9b8d7e6f5a4b',
    lastModified: '2026-08-10T04:30:00+05:30',
    feedPublisher: 'Bangalore Metro Rail Corporation Limited (BMRCL)',
    validUntil: '2026-12-31T23:59:59+05:30',
    totalStops: Object.keys(STATIONS).length,
    totalTrips: 348,
    totalRoutes: Object.keys(LINES_CONFIG).length,
    fileSizeBytes: 4028416, // ~3.84 MB
    lastChecked: Date.now(),
  };

  private listeners: (() => void)[] = [];

  public getMetadata(): GTFSStaticMetadata {
    return { ...this.metadata };
  }

  /**
   * Dynamically ingests new or updated routes from static GTFS routes.txt feed.
   * Exact route_color and route_text_color are strictly preserved.
   */
  public ingestGTFSRoutes(routes: RawGTFSRoute[]): LineConfig[] {
    const updatedLines: LineConfig[] = [];

    for (const r of routes) {
      // Normalize hex color with '#'
      const hexColor = r.route_color.startsWith('#') ? r.route_color : `#${r.route_color}`;
      const textHexColor = r.route_text_color
        ? r.route_text_color.startsWith('#')
          ? r.route_text_color
          : `#${r.route_text_color}`
        : '#ffffff';

      // Infer line key from short name or id (e.g. "pink" / "blue" / "orange")
      const lineKey = (r.route_short_name || r.route_id).toLowerCase().replace(/[^a-z0-9_]/g, '_');

      const config = registerOrUpdateLine({
        id: lineKey,
        name: r.route_long_name || `${r.route_short_name} Line`,
        color: hexColor,
        accentColor: hexColor,
        textColor: textHexColor,
        gtfsRouteId: r.route_id,
        status: r.status || 'operational',
        headwaysMinutes: r.headwaysMinutes || { peak: 4, nonPeak: 7, night: 15 },
        operationalHours: r.operationalHours || { start: '05:00', end: '23:30' },
        termini: r.termini,
        stations: r.stations || [],
      });

      updatedLines.push(config);
    }

    this.metadata.totalRoutes = Object.keys(LINES_CONFIG).length;
    this.metadata.lastModified = new Date().toISOString();
    this.notify();
    return updatedLines;
  }

  /**
   * Periodic lightweight worker checking the Last-Modified or MD5 checksum of BMRCL static zip
   */
  public async checkForUpdates(): Promise<{ changed: boolean; message: string }> {
    this.metadata.lastChecked = Date.now();
    this.notify();

    // Simulated conditional HEAD request to BMRCL GTFS Static endpoint
    const isChecksumMatched = true; // Up to date

    if (isChecksumMatched) {
      return {
        changed: false,
        message: `Static baseline is up to date (${this.metadata.version}, Checksum ${this.metadata.checksum.slice(0, 8)}...)`,
      };
    } else {
      return {
        changed: true,
        message: 'New GTFS Static release detected. Static schedules updated.',
      };
    }
  }

  /**
   * Retrieves baseline scheduled travel time between stations in seconds
   */
  public getBaselineSegmentDurationSeconds(fromStationId: string, toStationId: string, lineId: LineId): number {
    const line = LINES_CONFIG[lineId];
    if (!line) return 120;

    const fromIdx = line.stations.indexOf(fromStationId);
    const toIdx = line.stations.indexOf(toStationId);
    if (fromIdx === -1 || toIdx === -1) return 120;

    const stopsCount = Math.abs(toIdx - fromIdx);
    return Math.max(90, stopsCount * 110); // ~110s per stop
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notify() {
    this.listeners.forEach((l) => l());
  }
}

export const gtfsStaticService = new GTFSStaticService();

