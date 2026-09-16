export type LineId = 'purple' | 'green' | 'yellow' | 'pink' | 'blue' | 'orange' | (string & {});


export type LineStatus = 'operational' | 'upcoming' | 'testing' | 'suspended';

export interface StationConfig {
  id: string;
  name: string;
  kannadaName: string;
  lat: number;
  lon: number;
  lines: LineId[];
  isInterchange?: boolean;
  facilities: ('parking' | 'lift' | 'restrooms' | 'atm' | 'firstAid' | 'feederBus' | 'wheelchair')[];
  platforms: {
    platformNumber: number;
    direction: string; // e.g. "TO WHITEFIELD"
    lineId: LineId;
    arrow: '→' | '←' | '↑' | '↓' | '↗' | '↘';
    destinationStationId: string;
  }[];
}

export interface LineConfig {
  id: LineId;
  name: string; // e.g. "Purple Line"
  kannadaName: string;
  color: string; // Hex color
  accentColor: string;
  textColor: string;
  gtfsRouteId: string;
  status: LineStatus;
  headwaysMinutes: {
    peak: number; // 3-4 mins
    nonPeak: number; // 6-8 mins
    night: number; // 10-15 mins
  };
  operationalHours: {
    start: string; // "05:00"
    end: string; // "23:30"
  };
  termini: {
    startStationId: string;
    endStationId: string;
    startName: string;
    endName: string;
  };
  shortTurnTermini?: {
    stationId: string;
    name: string;
    direction: string;
  }[];
  stations: string[]; // Ordered station IDs
  serviceStartDate?: string; // e.g. "2011-10-20" or "2026-12-31" from GTFS calendar.txt
  serviceEndDate?: string; // e.g. "2099-12-31" from GTFS calendar.txt
}

export interface MetroLineRegistry {
  [key: string]: LineConfig;
}

export interface TrainPosition {
  tripId: string;
  trainId: string;
  lineId: LineId;
  headsign: string;
  isShortTurn: boolean;
  lat: number;
  lon: number;
  bearing: number; // 0-360 degrees
  speedKmph: number;
  currentStationId: string;
  nextStationId: string;
  status: 'in_transit' | 'at_station' | 'approaching';
  progressFraction: number; // 0 to 1 between current and next station
  source: 'gtfs_rt' | 'rider_gps' | 'live' | 'estimated';
  crowdsourcedRiderCount: number;
  isRiderVerifiedExact?: boolean; // True when verified by passenger GPS on board
  lastUpdated: number;
  occupancy: 'low' | 'moderate' | 'crowded' | 'full';
}


export interface CrowdsourceReport {
  userId: string;
  tripId: string;
  lineId: LineId;
  lat: number;
  lon: number;
  accuracyMeters: number;
  timestamp: number;
  speedKmph?: number;
}

export interface StopScheduleItem {
  stationId: string;
  stationName: string;
  kannadaName?: string;
  arrivalTime: string; // e.g. "01:15 PM"
  departureTime: string; // e.g. "01:16 PM"
  arrivalTimestamp: number;
  departureTimestamp: number;
  baselineArrivalTimestamp?: number;
  baselineDepartureTimestamp?: number;
  delaySeconds?: number;
  lineId: LineId;
  platformNumber?: number;
  isOrigin?: boolean;
  isDestination?: boolean;
  isTransfer?: boolean;
  transferDetails?: {
    toLineId: LineId;
    walkMinutes: number;
    toPlatformNumber?: number;
  };
}

export interface TransferScheduleDetail {
  interchangeStationId: string;
  interchangeStationName: string;
  arrivalAtInterchange: string;
  departureFromInterchange: string;
  connectingTrainId: string;
  connectingLineId: LineId;
  connectingPlatform: number;
  walkMinutes: number;
  waitMinutes: number;
}

export interface TrainDepartureOption {
  trainId: string;
  tripId: string;
  lineId: LineId;
  lineName: string;
  lineColor: string;
  direction: string;
  platformNumber: number;
  platformDirection: string;
  departureTimestamp: number;
  departureTimeString: string; // e.g. "01:15 PM"
  departureInMinutes: number; // e.g. 2
  arrivalTimestamp: number;
  arrivalTimeString: string; // e.g. "01:39 PM"
  baselineDepartureTimestamp?: number;
  baselineArrivalTimestamp?: number;
  delaySeconds?: number;
  delayMinutes?: number;
  isLiveRT?: boolean;
  totalJourneyMinutes: number; // e.g. 24
  occupancy: 'low' | 'moderate' | 'crowded' | 'full';
  status: 'arriving_now' | 'on_time' | 'scheduled' | 'delayed';
  stopsSchedule: StopScheduleItem[];
  transferDetails?: TransferScheduleDetail[];
}

export interface RouteOption {
  id: string;
  durationMinutes: number;
  fare: number;
  stopsCount: number;
  isFastest: boolean;
  firstTrainDepartureMinutes: number;
  trainDepartures: TrainDepartureOption[];
  segments: {
    lineId: LineId;
    fromStationId: string;
    toStationId: string;
    stops: number;
    color: string;
    lineName: string;
  }[];
  transfers: {
    stationId: string;
    stationName: string;
    fromLineId: LineId;
    toLineId: LineId;
    walkTimeMinutes: number;
  }[];
}

export type UpdateSourceType =
  | 'bmrcl_press'
  | 'bmrcl_twitter'
  | 'gtfs_service_alerts'
  | 'news_media'
  | 'app_detected';

export interface UpdateSourceInfo {
  id: string;
  name: string;
  type: UpdateSourceType;
  url?: string;
  publisher?: string;
  publishedAt?: number;
}

export type UpdateCategory =
  | 'service_impact'
  | 'timings_extensions'
  | 'infrastructure_expansion'
  | 'ticketing_fares'
  | 'station_amenities';

export type ImportanceLevel = 'critical' | 'high' | 'standard' | 'informational';

export interface UnifiedUpdate {
  id: string;
  title: string;
  fullDetail: string;
  sources: UpdateSourceInfo[];
  announcedDate: string; // YYYY-MM-DD
  announcedTime: string; // e.g. "09:30 AM"
  announcedTimestamp: number;
  effectiveDate: string; // YYYY-MM-DD
  effectiveEndDate?: string; // YYYY-MM-DD
  effectiveStartEpoch: number;
  effectiveEndEpoch: number;
  activeWindowStart?: number; // Exact resolved start datetime epoch (ms)
  activeWindowEnd?: number; // Exact resolved end datetime epoch (ms) with midnight rollover
  isExtendedService?: boolean; // True if this announcement represents an ad-hoc revenue extension
  category: UpdateCategory;
  categoryLabel: string;
  importanceLevel: ImportanceLevel;
  lineId?: LineId;
  affectedStationIds?: string[];
  scheduleText?: string;
  headwayText?: string;
  isServiceImpacting?: boolean;
  serviceImpact?: 'headway_adjusted' | 'section_closure' | 'single_line_working' | 'none';
}

export interface NetworkAlert {
  id: string;
  lineId?: LineId;
  type: 'maintenance' | 'delay' | 'special_timings' | 'information';
  category: string; // e.g. "WEEKEND MAINTENANCE"
  title: string;
  description: string;
  timeAgo: string;
  timestamp: number;
  startEpoch?: number; // Start timestamp (ms)
  expiresAt?: number; // Expiration timestamp (ms) - mark disappears when expired
  affectedStationIds?: string[]; // e.g. ['mg_road', 'trinity', 'halasuru', 'indiranagar']
  scheduleText?: string; // e.g. "This Sunday • 6:00 AM – 12:00 PM"
  headwayText?: string; // e.g. "10-minute intervals between trains"
  severity: 'info' | 'warning' | 'alert';
  isServiceImpacting?: boolean; // True only if train movement/schedules are actively affected
  serviceImpact?: 'headway_adjusted' | 'section_closure' | 'single_line_working' | 'none';
  sources?: UpdateSourceInfo[];
  announcedDate?: string;
  announcedTime?: string;
  effectiveDate?: string;
  effectiveEndDate?: string;
  effectiveStartEpoch?: number;
  effectiveEndEpoch?: number;
  activeWindowStart?: number;
  activeWindowEnd?: number;
  isExtendedService?: boolean;
  updateCategory?: UpdateCategory;
}


/** GTFS Static Metadata & Checksum Tracking */
export interface GTFSStaticMetadata {
  version: string;
  checksum: string; // MD5 checksum e.g. "d41d8cd98f00b204e9800998ecf8427e"
  lastModified: string;
  feedPublisher: string;
  validUntil: string;
  totalStops: number;
  totalTrips: number;
  totalRoutes: number;
  fileSizeBytes: number;
  lastChecked: number;
}

/** GTFS Realtime: Stop Time Update */
export interface GTFSStopTimeUpdate {
  stopId: string;
  stopSequence?: number;
  arrivalDelaySeconds?: number;
  departureDelaySeconds?: number;
  scheduleRelationship: 'SCHEDULED' | 'SKIPPED' | 'NO_DATA';
}

/** GTFS Realtime: Trip Update */
export interface GTFSTripUpdate {
  tripId: string;
  routeId: string;
  vehicleId?: string;
  timestamp: number;
  delaySeconds: number; // Positive = delayed, negative = early, 0 = on-time
  stopTimeUpdates: GTFSStopTimeUpdate[];
}

/** GTFS Realtime: Vehicle Position */
export interface GTFSVehiclePosition {
  tripId: string;
  vehicleId: string;
  routeId: string;
  lat: number;
  lon: number;
  bearing: number;
  speedKmph: number;
  currentStatus: 'IN_TRANSIT_TO' | 'STOPPED_AT' | 'INCOMING_AT';
  currentStopId: string;
  currentStopSequence: number;
  occupancy: 'low' | 'moderate' | 'crowded' | 'full';
  timestamp: number;
}

/** GTFS Realtime Feed State & Health Monitor */
export interface GTFSRealtimeFeedState {
  status: 'connected' | 'degraded' | 'offline_fallback';
  provider: 'IUDX (India Urban Data Exchange)' | 'BMRCL Direct GTFS-RT';
  lastPollTimestamp: number;
  nextPollCountdownSeconds: number;
  pollIntervalSeconds: number;
  latencyMs: number;
  activeTripsCount: number;
  activeVehiclesCount: number;
  isSimulatedDowntime: boolean;
  fallbackReason?: string;
}

/** User Live GPS Coordinates */
export interface UserLocationCoords {
  lat: number;
  lon: number;
  accuracy: number; // in meters
  heading: number | null; // degrees (0-360)
  speedKmph: number | null; // km/h
  timestamp: number;
}

/** Nearest Metro Station Calculation */
export interface NearestStationInfo {
  stationId: string;
  stationName: string;
  kannadaName: string;
  distanceMeters: number;
  distanceText: string; // e.g. "320 m" or "1.4 km"
  walkMinutes: number;
  lines: LineId[];
  isInsideStation: boolean; // within 100m
}

/** Theme Modes */
export type ThemeMode = 'system' | 'dark' | 'light';

/** User App Preferences & UI Toggles */
export interface AppSettings {
  theme: ThemeMode;
  showMaintenanceOverlay: boolean;
  showCrowdsourceRadar: boolean;
  showDelayBadges: boolean;
  showKannadaSubtitles: boolean;
  enableMicroAnimations: boolean;
  frequentStationIds: string[];
  cartoApiKey?: string;
}

/** User Location Tracking Full State */
export interface UserLocationState {
  coords: UserLocationCoords | null;
  status: 'prompt' | 'requesting' | 'tracking' | 'denied' | 'unavailable';
  error: string | null;
  nearestStation: NearestStationInfo | null;
  isNearStation: boolean;
  isRidingTrain: boolean;
  isFollowing: boolean;
  lastUpdated: number;
}



