/**
 * SETTINGS & PREFERENCES SERVICE
 * 
 * Manages user preferences:
 * - Theme Mode: 'system' (auto phone OS dark/light detection), 'dark', 'light'
 * - UI Element Toggles: Track Maintenance overlay, Crowdsource radar waves, Delay badges, Kannada subtitles
 * - Frequent Stations list for instant quick-planning
 */

import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';

export type ThemeMode = 'system' | 'dark' | 'light';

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

const SETTINGS_STORAGE_KEY = 'namma_transit_app_settings_v1';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  showMaintenanceOverlay: true,
  showCrowdsourceRadar: true,
  showDelayBadges: true,
  showKannadaSubtitles: true,
  enableMicroAnimations: true,
  frequentStationIds: ['indiranagar', 'majestic', 'whitefield', 'mg_road'],
  cartoApiKey: '',
};

class SettingsService {
  private settings: AppSettings = { ...DEFAULT_SETTINGS };
  private listeners: Set<() => void> = new Set();
  private mediaQueryList: MediaQueryList | null = null;
  private isInitialized = false;

  constructor() {
    this.loadSettings();
    if (typeof window !== 'undefined') {
      this.initThemeListener();
    }
  }

  public init() {
    if (this.isInitialized) return;
    this.isInitialized = true;
    this.applyTheme(this.settings.theme);
  }

  private loadSettings() {
    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        const stored = localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          this.settings = {
            ...DEFAULT_SETTINGS,
            ...parsed,
            // Ensure frequentStationIds is always an array
            frequentStationIds: Array.isArray(parsed.frequentStationIds) && parsed.frequentStationIds.length > 0
              ? parsed.frequentStationIds
              : DEFAULT_SETTINGS.frequentStationIds,
          };
        }
      }
    } catch {
      this.settings = { ...DEFAULT_SETTINGS };
    }
  }

  private saveSettings() {
    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
      }
    } catch {
      // Ignore storage write errors
    }
    this.notify();
  }

  private initThemeListener() {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    this.mediaQueryList = window.matchMedia('(prefers-color-scheme: dark)');
    this.mediaQueryList.addEventListener('change', () => {
      if (this.settings.theme === 'system') {
        this.applyTheme('system');
      }
    });
  }

  /**
   * Applies the theme ('system', 'dark', 'light') to document.documentElement
   */
  public applyTheme(mode: ThemeMode) {
    if (typeof document === 'undefined') return;

    let isDark = true; // default dark for rich neon transit feel
    if (mode === 'light') {
      isDark = false;
    } else if (mode === 'dark') {
      isDark = true;
    } else {
      // System Default: query browser/OS preference
      if (typeof window !== 'undefined' && window.matchMedia) {
        isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      }
    }

    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      root.classList.remove('light');
      root.setAttribute('data-theme', 'dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.add('light');
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
      root.style.colorScheme = 'light';
    }

    if (Capacitor.isNativePlatform()) {
      StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light }).catch(() => {});
      StatusBar.setBackgroundColor({ color: isDark ? '#020617' : '#f8fafc' }).catch(() => {});
    }
  }

  public isDark(): boolean {
    if (this.settings.theme === 'light') return false;
    if (this.settings.theme === 'dark') return true;
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return true;
  }

  public getSettings(): AppSettings {
    return { ...this.settings, frequentStationIds: [...this.settings.frequentStationIds] };
  }


  public updateSettings(partial: Partial<AppSettings>) {
    Object.assign(this.settings, partial);
    if (partial.theme) {
      this.applyTheme(partial.theme);
    }
    this.saveSettings();
  }

  public setTheme(theme: ThemeMode) {
    this.settings.theme = theme;
    this.applyTheme(theme);
    this.saveSettings();
  }

  public setSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
    this.settings[key] = value;
    if (key === 'theme') {
      this.applyTheme(value as ThemeMode);
    }
    this.saveSettings();
  }


  public toggleSetting(key: 'showMaintenanceOverlay' | 'showCrowdsourceRadar' | 'showDelayBadges' | 'showKannadaSubtitles' | 'enableMicroAnimations') {
    this.settings[key] = !this.settings[key];
    this.saveSettings();
  }

  /** Frequent Stations Management */
  public addFrequentStation(stationId: string) {
    if (!this.settings.frequentStationIds.includes(stationId)) {
      this.settings.frequentStationIds.push(stationId);
      this.saveSettings();
    }
  }

  public removeFrequentStation(stationId: string) {
    this.settings.frequentStationIds = this.settings.frequentStationIds.filter((id) => id !== stationId);
    this.saveSettings();
  }

  public setFrequentStations(stationIds: string[]) {
    this.settings.frequentStationIds = [...stationIds];
    this.saveSettings();
  }

  public isFrequentStation(stationId: string): boolean {
    return this.settings.frequentStationIds.includes(stationId);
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

export const settingsService = new SettingsService();
