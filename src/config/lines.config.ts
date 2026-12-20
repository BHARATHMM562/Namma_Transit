import { LineConfig, LineId } from '../types';

/**
 * NAMMA METRO CENTRAL LINES REGISTRY (lines.config.ts)
 * 
 * Single source of truth for all metro lines in the system.
 * To add a new line or update operational status, edit ONLY this registry.
 * Upcoming lines with status: 'upcoming' are excluded from active live tracker
 * until flipped to 'operational'.
 */
export const THEME_PALETTES = {
  dark: {
    purple: '#b000ff',
    green: '#31ff00',
    yellow: '#fbff00',
    blue: '#00f6ff',
    pink: '#ec4899',
    pink_underground: '#ec4899',
    red: '#fc0000',
    orange: '#f97316',
  },
  light: {
    purple: '#7E22CE', // Rich deep royal metro purple (high contrast on light maps)
    green: '#047857',  // Rich emerald metro green (bold against light roads and parks)
    yellow: '#FFCC00', // Pure, radiant transit yellow (100% yellow, NOT orange)
    blue: '#0284C7',   // Vibrant deep transit cyan-blue
    pink: '#DB2777',   // Rich vibrant magenta-pink
    pink_underground: '#DB2777',
    red: '#DC2626',    // Bold transit crimson red
    orange: '#EA580C', // Rich vibrant transit orange
  },
};

/**
 * Gets active line color based on whether Dark or Light mode is active
 */
export function getLineColor(lineId: string, isDark: boolean = true): string {
  const palette = isDark ? THEME_PALETTES.dark : THEME_PALETTES.light;
  const config = LINES_CONFIG[lineId as LineId];
  return (palette as any)[lineId] || config?.color || (isDark ? '#b000ff' : '#bdaad7');
}

export const LINES_CONFIG: Record<string, LineConfig> = {
  purple: {
    id: 'purple',
    name: 'Purple Line',
    kannadaName: 'ನೇರಳೆ ಮಾರ್ಗ',
    color: '#b000ff',
    accentColor: '#b000ff',
    textColor: '#ffffff',
    gtfsRouteId: 'BMRCL_P1',
    status: 'operational',
    serviceStartDate: '2011-10-20',
    headwaysMinutes: {
      peak: 3.5,
      nonPeak: 6,
      night: 12,
    },
    operationalHours: {
      start: '05:00',
      end: '23:30',
    },
    termini: {
      startStationId: 'challaghatta',
      endStationId: 'whitefield',
      startName: 'Challaghatta',
      endName: 'Whitefield (Kadugodi)',
    },
    shortTurnTermini: [
      {
        stationId: 'mysuru_road',
        name: 'Mysuru Road',
        direction: 'Westbound short-turn',
      },
      {
        stationId: 'baiyappanahalli',
        name: 'Baiyappanahalli',
        direction: 'Eastbound short-turn',
      },
    ],
    stations: [
      'challaghatta',
      'kengeri',
      'kengeri_bus_terminal',
      'pattanagere',
      'jnanabharathi',
      'rajarajeshwari_nagar',
      'nayandahalli',
      'mysuru_road',
      'deepanjali_nagar',
      'attiguppe',
      'vijayanagar',
      'hosahalli',
      'magadi_road',
      'kranthiveera_sangolli_rayanna',
      'majestic', // Interchange
      'sir_m_visveshwaraya',
      'dr_br_ambedkar_vidhana_soudha',
      'cubbon_park',
      'mg_road',
      'trinity',
      'halasuru',
      'indiranagar',
      'swami_vivekananda_road',
      'baiyappanahalli',
      'benniganahalli',
      'kr_pura',
      'singayyanapalya',
      'garudacharpalya',
      'hoodi',
      'seetharampalya',
      'kundalahalli',
      'nallurhalli',
      'sri_sathya_sai_hospital',
      'pattandur_agrahara',
      'kadugodi_tree_park',
      'hopefarm_channasandra',
      'whitefield',
    ],
  },

  green: {
    id: 'green',
    name: 'Green Line',
    kannadaName: 'ಹಸಿರು ಮಾರ್ಗ',
    color: '#31ff00',
    accentColor: '#31ff00',
    textColor: '#ffffff',
    gtfsRouteId: 'BMRCL_G1',
    status: 'operational',
    serviceStartDate: '2014-03-01',
    headwaysMinutes: {
      peak: 4,
      nonPeak: 7,
      night: 15,
    },
    operationalHours: {
      start: '05:00',
      end: '23:30',
    },
    termini: {
      startStationId: 'madavara',
      endStationId: 'silk_institute',
      startName: 'Madavara (BIEC)',
      endName: 'Silk Institute',
    },
    shortTurnTermini: [
      {
        stationId: 'yeshwantpur',
        name: 'Yeshwantpur',
        direction: 'Northbound short-turn',
      },
      {
        stationId: 'yelachenahalli',
        name: 'Yelachenahalli',
        direction: 'Southbound short-turn',
      },
    ],
    stations: [
      'madavara',
      'chikkabidarakallu',
      'manjunath_nagar',
      'nagasandra',
      'dasarahalli',
      'jalahalli',
      'peenya_industry',
      'peenya',
      'goraguntepalya',
      'yeshwantpur',
      'sandal_soap_factory',
      'mahalakshmi',
      'rajajinagar',
      'kuvempu_road',
      'srirampura',
      'sampige_road',
      'majestic', // Interchange
      'chickpete',
      'krishna_rajendra_market',
      'national_college',
      'lalbagh',
      'south_end_circle',
      'jayanagar',
      'rv_road', // Future Yellow Line interchange
      'banashankari',
      'jaya_prakash_nagar',
      'yelachenahalli',
      'konanakunte_cross',
      'doddakallasandra',
      'vajrahalli',
      'thalaghattapura',
      'silk_institute',
    ],
  },

  yellow: {
    id: 'yellow',
    name: 'Yellow Line',
    kannadaName: 'ಹಳದಿ ಮಾರ್ಗ',
    color: '#fbff00',
    accentColor: '#fbff00',
    textColor: '#ffffff',
    gtfsRouteId: 'BMRCL_Y1',
    status: 'operational',
    serviceStartDate: '2025-01-01',
    headwaysMinutes: {
      peak: 6,
      nonPeak: 10,
      night: 15,
    },
    operationalHours: {
      start: '05:30',
      end: '23:00',
    },
    termini: {
      startStationId: 'rv_road',
      endStationId: 'bommasandra',
      startName: 'Rashtreeya Vidyalaya Road',
      endName: 'Bommasandra',
    },
    shortTurnTermini: [
      {
        stationId: 'electronic_city',
        name: 'Electronic City',
        direction: 'Southbound tech corridor short-turn',
      },
    ],
    stations: [
      'rv_road',
      'ragigudda',
      'jayadeva_hospital',
      'btm_layout',
      'central_silk_board',
      'bommanahalli',
      'hongasandra',
      'kudlu_gate',
      'singasandra',
      'hosa_road',
      'beratena_agrahara',
      'electronic_city',
      'konappana_agrahara',
      'huskur_road',
      'hebbagodi',
      'bommasandra',
    ],
  },

  pink: {
    id: 'pink',
    name: 'Pink Line',
    kannadaName: 'ಗುಲಾಬಿ ಮಾರ್ಗ',
    color: '#ec4899',
    accentColor: '#ec4899',
    textColor: '#ffffff',
    gtfsRouteId: 'BMRCL_P2',
    status: 'operational', // Phase 1 elevated stretch opened Nov 14, 2026 (7.5 km, 6 stations)
    serviceStartDate: '2026-11-14',
    headwaysMinutes: { peak: 8, nonPeak: 10, night: 10 },
    operationalHours: { start: '06:00', end: '22:54' },
    termini: {
      startStationId: 'kalena_agrahara',
      endStationId: 'swagath_road_cross',
      startName: 'Kalena Agrahara',
      endName: 'S.G. Palya (Tavarekere)',
    },
    stations: [
      'kalena_agrahara',
      'hulimavu',
      'iim_bangalore',
      'jp_nagar_4th_phase',
      'jayadeva_hospital',
      'swagath_road_cross',
    ],
  },

  pink_underground: {
    id: 'pink_underground',
    name: 'Pink Line (Underground)',
    kannadaName: 'ಗುಲಾಬಿ ಮಾರ್ಗ (ಭೂಗತ)',
    color: '#ec4899',
    accentColor: '#ec4899',
    textColor: '#ffffff',
    gtfsRouteId: 'BMRCL_P2_UG',
    status: 'upcoming', // Underground section targeted for mid-2027
    serviceStartDate: '2027-06-30',
    headwaysMinutes: { peak: 4.5, nonPeak: 8, night: 15 },
    operationalHours: { start: '05:00', end: '23:00' },
    termini: {
      startStationId: 'swagath_road_cross',
      endStationId: 'nagawara',
      startName: 'S.G. Palya (Tavarekere)',
      endName: 'Nagawara',
    },
    stations: [
      'swagath_road_cross',
      'dairy_circle',
      'lakkasandra',
      'langford_town',
      'national_military_school',
      'mg_road',
      'shivajinagar',
      'cantonment',
      'pottery_town',
      'tannery_road',
      'venkateshpura',
      'kadugondanahalli',
      'nagawara',
    ],
  },

  blue: {
    id: 'blue',
    name: 'Blue Line (Airport Metro)',
    kannadaName: 'ನೀಲಿ ಮಾರ್ಗ',
    color: '#00f6ff',
    accentColor: '#00f6ff',
    textColor: '#ffffff',
    gtfsRouteId: 'BMRCL_B1',
    status: 'upcoming', // Airport line (Service starts mid 2027 per GTFS schedule)
    serviceStartDate: '2027-06-30',
    headwaysMinutes: { peak: 5, nonPeak: 8, night: 15 },
    operationalHours: { start: '04:00', end: '23:30' },
    termini: {
      startStationId: 'central_silk_board',
      endStationId: 'kia_terminals',
      startName: 'Central Silk Board',
      endName: 'KIA Terminals (Airport)',
    },
    stations: [
      'central_silk_board',
      'harlur',
      'agara',
      'ibbalur',
      'bellandur',
      'kadubeesanahalli',
      'kodibeesanahalli',
      'marathahalli',
      'isro',
      'doddanekundi',
      'drdo_sports_complex',
      'saraswathi_nagara',
      'kr_pura',
      'kasturi_nagara',
      'ramamurthy_nagara',
      'hrbr_layout',
      'kalyan_nagara',
      'hennur_cross',
      'nagawara',
      'veeranna_palya',
      'kempapura',
      'hebbal',
      'kodigehalli',
      'jakkur_cross',
      'yelahanka',
      'bagalur_cross',
      'bettahalsoor',
      'doddajala',
      'airport_city',
      'kia_terminals',
    ],
  },
};

const lineListeners: Set<() => void> = new Set();

/**
 * Generic GTFS operational status check:
 * Returns true if line's GTFS calendar service date window [serviceStartDate, serviceEndDate] is active for given date.
 */
export function isLineCurrentlyOperational(line: LineConfig, date: Date = new Date()): boolean {
  if (!line) return false;
  if (line.status === 'suspended') return false;

  if (line.serviceStartDate) {
    const start = new Date(line.serviceStartDate);
    if (date < start) return false;
  } else if (line.status === 'upcoming') {
    return false;
  }

  if (line.serviceEndDate) {
    const end = new Date(line.serviceEndDate);
    if (date > end) return false;
  }

  return true;
}

/** Helper to get only operational lines for live services */
export function getOperationalLines(isDark: boolean = true, date: Date = new Date()): LineConfig[] {
  return Object.values(LINES_CONFIG)
    .filter(line => isLineCurrentlyOperational(line, date))
    .map(line => ({
      ...line,
      color: getLineColor(line.id, isDark),
    }));
}

/** Helper to get all registered lines (operational + upcoming) */
export function getAllLines(isDark: boolean = true, date: Date = new Date()): LineConfig[] {
  return Object.values(LINES_CONFIG).map(line => {
    const isOp = isLineCurrentlyOperational(line, date);
    return {
      ...line,
      status: isOp ? 'operational' : 'upcoming',
      color: getLineColor(line.id, isDark),
    };
  });
}

/** Helper to get line configuration by id safely */
export function getLineConfig(lineId: LineId | string, isDark: boolean = true): LineConfig {
  const base = LINES_CONFIG[lineId as LineId];
  const color = getLineColor(lineId, isDark);
  if (base) {
    return {
      ...base,
      color,
      accentColor: color,
    };
  }
  return {
    id: lineId as LineId,
    name: `${lineId.charAt(0).toUpperCase() + lineId.slice(1)} Line`,
    kannadaName: 'ಮಾರ್ಗ',
    color,
    accentColor: color,
    textColor: isDark ? '#ffffff' : '#0f172a',
    gtfsRouteId: `BMRCL_${lineId.toUpperCase()}`,
    status: 'operational',
    headwaysMinutes: { peak: 4, nonPeak: 8, night: 15 },
    operationalHours: { start: '05:00', end: '23:30' },
    termini: { startStationId: '', endStationId: '', startName: 'Terminal A', endName: 'Terminal B' },
    stations: [],
  };
}

/**
 * Checks if a station currently has operational trains running through it.
 * Returns true if at least one of its lines has status === 'operational'.
 * Stations exclusively on upcoming/under-construction lines (Pink & Blue) return false.
 */
export function isStationOperational(stationId: string): boolean {
  const opLines = getOperationalLines();
  return opLines.some((line) => line.stations.includes(stationId));
}

/**
 * Returns a list of all station IDs where trains are currently active/running.
 */
export function getOperationalStationIds(): string[] {
  const opLines = getOperationalLines();
  const set = new Set<string>();
  opLines.forEach((line) => {
    line.stations.forEach((stnId) => set.add(stnId));
  });
  return Array.from(set);
}

/**
 * Dynamically registers a newly fetched line or updates existing line details (color, stations, headways).
 * Automatically notifies all subscribers (Map, Route Planner, Live Tracker).
 */
export function registerOrUpdateLine(config: Partial<LineConfig> & { id: string; name: string; color: string }): LineConfig {
  const normalizedColor = config.color.startsWith('#') ? config.color : `#${config.color}`;
  const existing = LINES_CONFIG[config.id as LineId];

  const updatedConfig: LineConfig = {
    id: config.id as LineId,
    name: config.name,
    kannadaName: config.kannadaName || existing?.kannadaName || `${config.name} (ಕನ್ನಡ)`,
    color: normalizedColor,
    accentColor: config.accentColor || normalizedColor,
    textColor: config.textColor || '#ffffff',
    gtfsRouteId: config.gtfsRouteId || existing?.gtfsRouteId || `BMRCL_${config.id.toUpperCase()}`,
    status: config.status || 'operational',
    headwaysMinutes: config.headwaysMinutes || existing?.headwaysMinutes || { peak: 4, nonPeak: 7, night: 15 },
    operationalHours: config.operationalHours || existing?.operationalHours || { start: '05:00', end: '23:30' },
    termini: config.termini || existing?.termini || {
      startStationId: config.stations?.[0] || 'start_stn',
      endStationId: config.stations?.[config.stations.length - 1] || 'end_stn',
      startName: config.stations?.[0] || 'Start Terminal',
      endName: config.stations?.[config.stations.length - 1] || 'End Terminal',
    },
    shortTurnTermini: config.shortTurnTermini || existing?.shortTurnTermini,
    stations: config.stations || existing?.stations || [],
    serviceStartDate: config.serviceStartDate || existing?.serviceStartDate,
    serviceEndDate: config.serviceEndDate || existing?.serviceEndDate,
  };

  LINES_CONFIG[config.id as LineId] = updatedConfig;
  notifyLineChanges();
  return updatedConfig;
}

export function subscribeToLineChanges(listener: () => void): () => void {
  lineListeners.add(listener);
  return () => {
    lineListeners.delete(listener);
  };
}

function notifyLineChanges() {
  lineListeners.forEach((fn) => {
    try {
      fn();
    } catch (e) {
      console.error(e);
    }
  });
}


