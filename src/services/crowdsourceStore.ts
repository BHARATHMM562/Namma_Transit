import { CrowdsourceReport, LineId } from '../types';
import { userLocationService, computeDistanceMeters } from './userLocationService';

/**
 * NAMMA METRO CROWDSOURCED REALTIME LOCATION HUB
 * Handles opt-in rider location broadcasts, live GPS telemetry, noise filtering, and local persistence.
 * 
 * STRICT RULE: Only reports from users who are ACTUALLY ON A TRAIN (in-motion or opted-in on-board)
 * are counted towards active on-train crowdsourcing.
 */

const STORAGE_KEY = 'namma_metro_active_ride';

export interface ActiveUserRide {
  isRiding: boolean;
  tripId: string | null;
  lineId: LineId | null;
  joinedAt: number | null;
  simulatedGps: boolean;
}

class CrowdsourceStore {
  private reports: CrowdsourceReport[] = [];
  private activeRide: ActiveUserRide = {
    isRiding: false,
    tripId: null,
    lineId: null,
    joinedAt: null,
    simulatedGps: false,
  };
  private listeners: Set<() => void> = new Set();
  private watchId: number | null = null;

  constructor() {
    this.loadActiveRide();

    // Listen to user location state to automatically sync on-train broadcast state
    if (typeof window !== 'undefined') {
      userLocationService.subscribe(() => {
        this.syncWithUserLocation();
      });
    }
  }

  private loadActiveRide() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: ActiveUserRide = JSON.parse(saved);
        const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
        if (parsed.joinedAt && Date.now() - parsed.joinedAt < TWO_HOURS_MS && parsed.isRiding) {
          this.activeRide = parsed;
        } else {
          this.activeRide = {
            isRiding: false,
            tripId: null,
            lineId: null,
            joinedAt: null,
            simulatedGps: false,
          };
          localStorage.removeItem(STORAGE_KEY);
        }
      }
    } catch {
      // Ignore
    }
  }

  private saveActiveRide() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.activeRide));
    } catch {
      // Ignore
    }
    this.notify();
  }

  /**
   * Syncs user's real location with crowdsource reporting:
   * Only broadcasts if user is actually on a train (isRidingTrain === true or activeRide.isRiding === true)
   */
  private syncWithUserLocation() {
    const locState = userLocationService.getState();
    const coords = locState.coords;

    if (locState.isRidingTrain && coords) {
      // User is verified to be traveling on a metro train
      this.submitReport({
        userId: 'my_device',
        tripId: this.activeRide.tripId || 'purple_eb_live',
        lineId: this.activeRide.lineId || 'purple',
        lat: coords.lat,
        lon: coords.lon,
        accuracyMeters: coords.accuracy,
        timestamp: Date.now(),
        speedKmph: coords.speedKmph || 38,
      });
    } else if (!this.activeRide.isRiding) {
      // User is not on a train: remove user broadcast report
      this.reports = this.reports.filter((r) => r.userId !== 'my_device');
      this.notify();
    }
  }

  public getActiveRide(): ActiveUserRide {
    const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
    if (this.activeRide.isRiding && this.activeRide.joinedAt && Date.now() - this.activeRide.joinedAt >= TWO_HOURS_MS) {
      this.activeRide = {
        isRiding: false,
        tripId: null,
        lineId: null,
        joinedAt: null,
        simulatedGps: false,
      };
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore
      }
    }
    return { ...this.activeRide };
  }

  public startRiding(tripId: string, lineId: LineId, simulatedGps: boolean = false) {
    this.activeRide = {
      isRiding: true,
      tripId,
      lineId,
      joinedAt: Date.now(),
      simulatedGps,
    };
    this.saveActiveRide();

    if (!simulatedGps && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      this.startRealGpsTracking(tripId, lineId);
    } else {
      const locState = userLocationService.getState();
      if (locState.coords) {
        this.submitReport({
          userId: 'my_device',
          tripId,
          lineId,
          lat: locState.coords.lat,
          lon: locState.coords.lon,
          accuracyMeters: locState.coords.accuracy,
          timestamp: Date.now(),
          speedKmph: locState.coords.speedKmph || 35,
        });
      }
    }
  }

  private startRealGpsTracking(tripId: string, lineId: LineId) {
    if (this.watchId !== null && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(this.watchId);
    }

    try {
      this.watchId = navigator.geolocation.watchPosition(
        (position) => {
          this.submitReport({
            userId: 'my_device',
            tripId,
            lineId,
            lat: position.coords.latitude,
            lon: position.coords.longitude,
            accuracyMeters: Math.round(position.coords.accuracy || 15),
            timestamp: Date.now(),
            speedKmph: position.coords.speed ? Math.round(position.coords.speed * 3.6) : 38,
          });
        },
        (error) => {
          console.warn('Crowdsource GPS notice:', error.message);
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 3000,
        }
      );
    } catch {
      // Fallback
    }
  }

  public stopRiding() {
    if (this.watchId !== null && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(this.watchId);
      this.watchId = null;
    }
    this.reports = this.reports.filter((r) => r.userId !== 'my_device');
    this.activeRide = {
      isRiding: false,
      tripId: null,
      lineId: null,
      joinedAt: null,
      simulatedGps: false,
    };
    this.saveActiveRide();
  }

  public submitReport(report: CrowdsourceReport) {
    // Keep reports within last 2 minutes
    const cutoff = Date.now() - 120 * 1000;
    this.reports = this.reports.filter((r) => r.timestamp > cutoff && r.userId !== report.userId);
    this.reports.push(report);
    this.notify();
  }

  public getRecentReportsForTrip(tripId: string, maxAgeMs: number = 60000): CrowdsourceReport[] {
    const cutoff = Date.now() - maxAgeMs;
    return this.reports.filter((r) => r.tripId === tripId && r.timestamp > cutoff);
  }

  public getAllActiveReports(maxAgeMs: number = 60000): CrowdsourceReport[] {
    const cutoff = Date.now() - maxAgeMs;
    return this.reports.filter((r) => r.timestamp > cutoff);
  }

  /**
   * Returns strict count of real users who are currently broadcasting ON A TRAIN.
   * If the user is at home or not on a train, this returns 0.
   */
  public getTotalActiveRidersCount(): number {
    const cutoff = Date.now() - 60000;
    const locState = userLocationService.getState();
    const isUserOnTrain = locState.isRidingTrain || this.activeRide.isRiding;

    const validReports = this.reports.filter((r) => r.timestamp > cutoff);
    const uniqueUsers = new Set(validReports.map((r) => r.userId));

    if (isUserOnTrain) {
      uniqueUsers.add('my_device');
    } else {
      uniqueUsers.delete('my_device');
    }

    return uniqueUsers.size;
  }

  public isUserBroadcastingOnTrain(): boolean {
    const locState = userLocationService.getState();
    return locState.isRidingTrain || this.activeRide.isRiding;
  }

  /**
   * Checks if user's real GPS is within maxMeters (default 500m) of the train's location.
   */
  public isUserNearTrain(trainLat: number, trainLon: number, maxMeters: number = 500): { isNear: boolean; distanceMeters: number | null } {
    const locState = userLocationService.getState();
    if (!locState.coords) {
      return { isNear: false, distanceMeters: null };
    }
    const dist = computeDistanceMeters(locState.coords.lat, locState.coords.lon, trainLat, trainLon);
    return { isNear: dist <= maxMeters, distanceMeters: dist };
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }
}

export const crowdsourceStore = new CrowdsourceStore();
