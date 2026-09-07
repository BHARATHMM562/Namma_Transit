import { UserLocationState, UserLocationCoords, NearestStationInfo } from '../types';
import { STATIONS } from '../data/gtfsData';
import { getOperationalLines } from '../config/lines.config';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';


// Haversine formula to compute great-circle distance between two coordinates in meters
export function computeDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // Earth radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}

// Format meters into human-readable text
export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${meters} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

// Estimate walking time in minutes based on distance
export function estimateWalkMinutes(meters: number): number {
  return Math.max(1, Math.round(meters / 80));
}

class UserLocationService {
  private state: UserLocationState = {
    coords: null,
    status: 'prompt',
    error: null,
    nearestStation: null,
    isNearStation: false,
    isRidingTrain: false,
    isFollowing: false,
    lastUpdated: Date.now(),
  };

  private watchId: number | string | null = null;
  private listeners: Set<() => void> = new Set();
  private wasTrackingBeforePause: boolean = false;
  private isHighAccuracyActive: boolean = false;

  constructor() {
    // Note: Do not auto-start high-power GPS in constructor; wait until active screen requests it.
  }

  public getState(): UserLocationState {
    return { ...this.state };
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  /**
   * Start live location tracking.
   * Defaults to power-efficient balanced accuracy (network/wifi) to prevent phone heating.
   * High-accuracy GPS satellite receiver is activated only when explicitly requested.
   */
  public async startTracking(options: { highAccuracy?: boolean } = {}): Promise<void> {
    const highAccuracy = Boolean(options.highAccuracy);
    this.isHighAccuracyActive = highAccuracy;
    this.wasTrackingBeforePause = true;

    this.state.status = 'requesting';
    this.state.error = null;
    this.notify();

    if (this.watchId !== null) {
      this.stopTracking(false);
    }

    if (Capacitor.isNativePlatform()) {
      try {
        const permStatus = await Geolocation.requestPermissions();
        if (permStatus.location === 'denied') {
          this.state.status = 'denied';
          this.state.error = 'Location permission was denied. Please allow location in Android settings.';
          this.notify();
          return;
        }

        this.watchId = await Geolocation.watchPosition(
          {
            enableHighAccuracy: highAccuracy,
            timeout: 15000,
            maximumAge: highAccuracy ? 3000 : 10000,
          },
          (position, err) => {
            if (err || !position) {
              this.state.status = 'unavailable';
              this.state.error = err ? err.message : 'Unable to acquire GPS signal';
              this.notify();
              return;
            }

            const coords: UserLocationCoords = {
              lat: position.coords.latitude,
              lon: position.coords.longitude,
              accuracy: Math.round(position.coords.accuracy),
              heading: position.coords.heading ?? null,
              speedKmph: position.coords.speed !== null ? Math.round(position.coords.speed * 3.6) : null,
              timestamp: position.timestamp,
            };

            this.updateCoordinates(coords, 'tracking');
          }
        );
      } catch (err: any) {
        this.state.status = 'unavailable';
        this.state.error = err?.message || 'Failed to start GPS tracker';
        this.notify();
      }
      return;
    }

    // Web Fallback
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this.state.status = 'unavailable';
      this.state.error = 'Geolocation is not supported by your browser';
      this.notify();
      return;
    }

    this.watchId = navigator.geolocation.watchPosition(
      (position) => {
        const coords: UserLocationCoords = {
          lat: position.coords.latitude,
          lon: position.coords.longitude,
          accuracy: Math.round(position.coords.accuracy),
          heading: position.coords.heading ?? null,
          speedKmph: position.coords.speed !== null ? Math.round(position.coords.speed * 3.6) : null,
          timestamp: position.timestamp,
        };

        this.updateCoordinates(coords, 'tracking');
      },
      (error) => {
        console.warn('Geolocation error:', error.message);
        if (error.code === error.PERMISSION_DENIED) {
          this.state.status = 'denied';
          this.state.error = 'Location permission was denied. Please allow location access in your browser.';
        } else {
          this.state.status = 'unavailable';
          this.state.error = error.message || 'Unable to retrieve location';
        }
        this.notify();
      },
      {
        enableHighAccuracy: highAccuracy,
        timeout: 15000,
        maximumAge: highAccuracy ? 3000 : 10000,
      }
    );
  }

  /**
   * Stop GPS watching and release hardware radio.
   */
  public stopTracking(resetResumeFlag: boolean = true): void {
    if (resetResumeFlag) {
      this.wasTrackingBeforePause = false;
    }
    if (this.watchId !== null) {
      if (Capacitor.isNativePlatform()) {
        Geolocation.clearWatch({ id: String(this.watchId) }).catch(() => {});
      } else if (typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(Number(this.watchId));
      }
      this.watchId = null;
    }
    this.state.status = 'prompt';
    this.notify();
  }

  /**
   * Pause tracking when app is minimized/backgrounded to eliminate battery drain and device heat.
   */
  public pauseTracking(): void {
    if (this.watchId !== null) {
      this.stopTracking(false); // preserves wasTrackingBeforePause
    }
  }

  /**
   * Resume tracking when app returns to foreground if it was active before.
   */
  public resumeTracking(): void {
    if (this.wasTrackingBeforePause && this.watchId === null) {
      this.startTracking({ highAccuracy: this.isHighAccuracyActive });
    }
  }

  /**
   * Toggle auto-following on the map
   */
  public toggleFollowMode(follow?: boolean): void {
    this.state.isFollowing = follow !== undefined ? follow : !this.state.isFollowing;
    this.notify();
  }


  /**
   * Test/Debugging coordinate injector for unit and integration testing
   */
  public testInjectCoordinates(coords: UserLocationCoords, status: UserLocationState['status'] = 'tracking'): void {
    this.updateCoordinates(coords, status);
  }

  /**
   * Internal method to update coordinates, compute nearest station and update states
   */
  private updateCoordinates(coords: UserLocationCoords, status: UserLocationState['status']) {
    const nearest = this.calculateNearestStation(coords.lat, coords.lon);

    this.state.coords = coords;
    this.state.status = status;
    this.state.nearestStation = nearest;
    this.state.isNearStation = nearest ? nearest.isInsideStation : false;
    this.state.isRidingTrain = coords.speedKmph !== null && coords.speedKmph > 20;
    this.state.lastUpdated = Date.now();

    this.notify();
  }


  /**
   * Finds the closest BMRCL station with currently active operational service to the given coordinates
   */
  public calculateNearestStation(lat: number, lon: number): NearestStationInfo | null {
    let closestStationId: string | null = null;
    let minDistance = Infinity;

    // Filter candidate stations to ONLY those with currently active operational service
    const operationalLineIds = new Set(getOperationalLines().map((l) => l.id));

    for (const [stationId, station] of Object.entries(STATIONS)) {
      // Exclude stations where none of the lines are currently operational
      const hasActiveLine = station.lines.some((lineId) => operationalLineIds.has(lineId));
      if (!hasActiveLine) {
        continue;
      }

      const dist = computeDistanceMeters(lat, lon, station.lat, station.lon);
      if (dist < minDistance) {
        minDistance = dist;
        closestStationId = stationId;
      }
    }

    if (!closestStationId) return null;

    const station = STATIONS[closestStationId];
    return {
      stationId: station.id,
      stationName: station.name,
      kannadaName: station.kannadaName,
      distanceMeters: minDistance,
      distanceText: formatDistance(minDistance),
      walkMinutes: estimateWalkMinutes(minDistance),
      lines: station.lines,
      isInsideStation: minDistance <= 120,
    };
  }

  /**
   * Calculate distance from user to any specific station
   */
  public getDistanceToStation(stationId: string): { distanceMeters: number; distanceText: string; walkMinutes: number } | null {
    if (!this.state.coords) return null;
    const station = STATIONS[stationId];
    if (!station) return null;

    const dist = computeDistanceMeters(this.state.coords.lat, this.state.coords.lon, station.lat, station.lon);
    return {
      distanceMeters: dist,
      distanceText: formatDistance(dist),
      walkMinutes: estimateWalkMinutes(dist),
    };
  }
}

export const userLocationService = new UserLocationService();
