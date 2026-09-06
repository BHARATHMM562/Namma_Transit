import { UpdateSourceInfo, UpdateSourceType, UpdateCategory, ImportanceLevel, LineId } from '../../types';

export interface RawUpdateItem {
  id: string;
  source: UpdateSourceInfo;
  title: string;
  detail: string;
  announcedTimestamp: number;
  announcedDate: string; // YYYY-MM-DD
  announcedTime: string; // e.g. "09:30 AM"
  effectiveDate: string; // YYYY-MM-DD
  effectiveEndDate?: string; // YYYY-MM-DD
  category: UpdateCategory;
  importanceLevel: ImportanceLevel;
  lineId?: LineId;
  affectedStationIds?: string[];
  scheduleText?: string;
  headwayText?: string;
  isServiceImpacting?: boolean;
  serviceImpact?: 'headway_adjusted' | 'section_closure' | 'single_line_working' | 'none';
}

export interface UpdateFetcher {
  sourceType: UpdateSourceType;
  sourceName: string;
  fetchUpdates(): Promise<RawUpdateItem[]>;
}

export interface UpdateCategoryMeta {
  id: UpdateCategory | 'all';
  label: string;
  shortLabel: string;
  description: string;
  iconName: string;
  color: string;
}

/**
 * Derived 5-Category Taxonomy based on historical BMRCL announcement data analysis
 */
export const UPDATE_CATEGORIES: UpdateCategoryMeta[] = [
  {
    id: 'all',
    label: 'All Announcements',
    shortLabel: 'All',
    description: 'Complete verified stream across all 5 official & news sources',
    iconName: 'Sparkles',
    color: '#a855f7',
  },
  {
    id: 'service_impact',
    label: 'Service Impacts & Delays',
    shortLabel: 'Delays & Track',
    description: 'Track works, speed regulations, interval adjustments & signal calibrations',
    iconName: 'AlertTriangle',
    color: '#f59e0b',
  },
  {
    id: 'timings_extensions',
    label: 'Timings & Extensions',
    shortLabel: 'Special Timings',
    description: 'Late-night cricket match extensions, holiday specials & extended revenue hours',
    iconName: 'Clock',
    color: '#3b82f6',
  },
  {
    id: 'infrastructure_expansion',
    label: 'Infrastructure & Lines',
    shortLabel: 'New Corridors',
    description: 'CBTC driverless trials, Phase 2/3 tunneling milestones & viaduct power energization',
    iconName: 'Train',
    color: '#10b981',
  },
  {
    id: 'ticketing_fares',
    label: 'Ticketing & Smart Cards',
    shortLabel: 'Tickets & NCMC',
    description: 'WhatsApp QR ticketing, NCMC card contact-less gates, fare rules & student passes',
    iconName: 'CreditCard',
    color: '#ec4899',
  },
  {
    id: 'station_amenities',
    label: 'Station Facilities & Feeder',
    shortLabel: 'Station Facilities',
    description: 'Escalator overhauls, BMTC feeder bus synchronization, parking facilities & accessibility',
    iconName: 'Building2',
    color: '#06b6d4',
  },
];
