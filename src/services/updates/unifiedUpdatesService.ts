import { UnifiedUpdate, UpdateCategory } from '../../types';
import { RawUpdateItem, UpdateFetcher } from './types';
import { BMRCLPressSource } from './sources/bmrclPressSource';
import { BMRCLTwitterSource } from './sources/bmrclTwitterSource';
import { GTFSAlertsSource } from './sources/gtfsAlertsSource';
import { NewsMediaSource } from './sources/newsMediaSource';
import { AppDetectedSource } from './sources/appDetectedSource';
import { deduplicateAndNormalizeUpdates } from './deduplicationEngine';

const STORAGE_KEY = 'namma_metro_unified_updates_v2';
const POLLING_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const RETENTION_WINDOW_MS = 15 * 24 * 3600 * 1000; // 15 days

class UnifiedUpdatesService {
  private sources: UpdateFetcher[] = [
    new BMRCLPressSource(),
    new BMRCLTwitterSource(),
    new GTFSAlertsSource(),
    new NewsMediaSource(),
    new AppDetectedSource(),
  ];

  private updates: UnifiedUpdate[] = [];
  private listeners: Set<() => void> = new Set();
  private pollingTimer: number | null = null;
  private isFetching: boolean = false;
  private lastFetchTime: number = 0;

  constructor() {
    this.loadCachedUpdates();
    this.startPolling();
  }

  private loadCachedUpdates() {
    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        const cached = localStorage.getItem(STORAGE_KEY);
        if (cached) {
          this.updates = JSON.parse(cached);
        }
      }
    } catch {
      // Ignore
    }

    const now = Date.now();
    // Re-ingest fresh updates if empty or stale
    const isStale =
      this.updates.length === 0 || this.updates.every((u) => now - u.announcedTimestamp > 24 * 3600 * 1000);

    if (isStale) {
      this.fetchAllSources();
    } else {
      this.purgeExpiredUpdates();
    }
  }

  private saveUpdates() {
    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.updates));
      }
    } catch {
      // Ignore
    }
    this.notify();
  }

  private purgeExpiredUpdates() {
    const now = Date.now();
    const beforeCount = this.updates.length;
    this.updates = this.updates.filter((u) => now - u.announcedTimestamp <= RETENTION_WINDOW_MS);
    if (this.updates.length !== beforeCount) {
      this.saveUpdates();
    }
  }

  public async fetchAllSources(): Promise<UnifiedUpdate[]> {
    if (this.isFetching) return this.updates;
    this.isFetching = true;

    try {
      const allRawItems: RawUpdateItem[] = [];

      // Pluggable parallel fetch across all active source modules
      const results = await Promise.allSettled(this.sources.map((s) => s.fetchUpdates()));
      for (const res of results) {
        if (res.status === 'fulfilled') {
          allRawItems.push(...res.value);
        }
      }

      // Deduplicate and normalize
      const normalized = deduplicateAndNormalizeUpdates(allRawItems);

      // Merge with existing updates (preserving ad-hoc published items)
      const existingMap = new Map<string, UnifiedUpdate>();
      for (const item of normalized) {
        existingMap.set(item.id, item);
      }
      for (const item of this.updates) {
        if (!existingMap.has(item.id)) {
          existingMap.set(item.id, item);
        }
      }

      this.updates = Array.from(existingMap.values());
      this.purgeExpiredUpdates();
      this.updates.sort((a, b) => b.announcedTimestamp - a.announcedTimestamp);
      this.lastFetchTime = Date.now();
      this.saveUpdates();
    } catch (e) {
      console.error('[UnifiedUpdatesService] Error fetching sources:', e);
    } finally {
      this.isFetching = false;
    }

    return this.updates;
  }

  public startPolling() {
    if (this.pollingTimer !== null) return;
    const intervalFn = typeof window !== 'undefined' ? window.setInterval : setInterval;
    this.pollingTimer = intervalFn(() => {
      this.fetchAllSources();
    }, POLLING_INTERVAL_MS) as unknown as number;
  }

  public stopPolling() {
    if (this.pollingTimer !== null) {
      const clearFn = typeof window !== 'undefined' ? window.clearInterval : clearInterval;
      clearFn(this.pollingTimer as unknown as NodeJS.Timeout);
      this.pollingTimer = null;
    }
  }

  /**
   * Retrieves all verified updates from the trailing 15-day rolling window,
   * sorted strictly from newest to oldest by announced date/time.
   */
  public get15DayUpdates(): UnifiedUpdate[] {
    const now = Date.now();
    return this.updates
      .filter((u) => now - u.announcedTimestamp <= RETENTION_WINDOW_MS)
      .sort((a, b) => b.announcedTimestamp - a.announcedTimestamp);
  }

  /**
   * Importance-Based Resurfacing:
   * Returns announcements whose effectiveDate or effective date window covers today.
   * e.g., an announcement made 4 days ago with effectiveDate = today is resurfaced prominently!
   */
  public getTodayResurfacedUpdates(referenceDate: Date = new Date()): UnifiedUpdate[] {
    const refDateStr = referenceDate.toISOString().split('T')[0];
    const refTimestamp = referenceDate.getTime();

    return this.get15DayUpdates().filter((u) => {
      // 1. Direct date string match
      if (u.effectiveDate === refDateStr) {
        return true;
      }
      // 2. Window match
      if (refTimestamp >= u.effectiveStartEpoch && refTimestamp <= u.effectiveEndEpoch) {
        return true;
      }
      return false;
    });
  }

  /**
   * Filters updates by category and optional line or search query
   */
  public getFilteredUpdates(options: {
    category?: UpdateCategory | 'all';
    lineId?: string | 'all';
    searchQuery?: string;
    todayOnly?: boolean;
    referenceDate?: Date;
  }): UnifiedUpdate[] {
    const all = options.todayOnly ? this.getTodayResurfacedUpdates(options.referenceDate) : this.get15DayUpdates();

    return all.filter((update) => {
      // Category filter
      if (options.category && options.category !== 'all' && update.category !== options.category) {
        return false;
      }

      // Line filter
      if (options.lineId && options.lineId !== 'all') {
        if (options.lineId === 'network' && update.lineId) return false;
        if (options.lineId !== 'network' && update.lineId !== options.lineId) return false;
      }

      // Search query
      if (options.searchQuery && options.searchQuery.trim()) {
        const q = options.searchQuery.toLowerCase().trim();
        const matchTitle = update.title.toLowerCase().includes(q);
        const matchDetail = update.fullDetail.toLowerCase().includes(q);
        const matchCategory = update.categoryLabel.toLowerCase().includes(q);
        const matchSources = update.sources.some((s) => s.name.toLowerCase().includes(q));
        const matchStations = update.affectedStationIds?.some((id) => id.toLowerCase().includes(q));

        if (!matchTitle && !matchDetail && !matchCategory && !matchSources && !matchStations) {
          return false;
        }
      }

      return true;
    });
  }

  /**
   * Checks if an extended-service announcement is currently active for the given station/line
   * during the resolved active window [activeWindowStart, activeWindowEnd].
   */
  public getActiveServiceExtension(
    stationId?: string,
    lineId?: string,
    currentTimeMs: number = Date.now()
  ): UnifiedUpdate | null {
    const allUpdates = this.get15DayUpdates();

    const activeExt = allUpdates.find((u) => {
      if (!u.isExtendedService || !u.activeWindowStart || !u.activeWindowEnd) {
        return false;
      }
      // Check if current time falls strictly within the resolved active window
      if (currentTimeMs < u.activeWindowStart || currentTimeMs > u.activeWindowEnd) {
        return false;
      }

      // Check line scope if specified
      if (lineId && u.lineId && u.lineId !== lineId) {
        return false;
      }

      // Check station scope if specified
      if (stationId && u.affectedStationIds && u.affectedStationIds.length > 0) {
        if (!u.affectedStationIds.includes(stationId)) {
          return false;
        }
      }

      return true;
    });

    return activeExt || null;
  }

  public publishAdHocUpdate(update: UnifiedUpdate) {
    this.updates = this.updates.filter((u) => u.id !== update.id);
    this.updates.unshift(update);
    this.saveUpdates();
  }

  public getLastFetchTime(): number {
    return this.lastFetchTime;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch (e) {
        console.error(e);
      }
    });
  }
}

export const unifiedUpdatesService = new UnifiedUpdatesService();
