import React, { createContext, useContext, useEffect, useLayoutEffect, useState, useMemo } from 'react';
import { settingsService, AppSettings, ThemeMode } from '../services/settingsService';
import { LINES_CONFIG, getLineColor } from '../config/lines.config';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';

export interface ThemeTokens {
  isDark: boolean;
  themeMode: ThemeMode;
  bgCanvas: string;
  bgPanel: string;
  bgCard: string;
  bgInput: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  borderColor: string;
  lineColors: Record<string, string>;
  cardBgClass: string;
  titleColorClass: string;
  subtitleColorClass: string;
  bodyTextColorClass: string;
  borderClass: string;
}

const PRECOMPUTED_DARK_TOKENS: ThemeTokens = {
  isDark: true,
  themeMode: 'dark',
  bgCanvas: '#030712',
  bgPanel: 'rgba(15, 23, 42, 0.65)',
  bgCard: 'rgba(15, 23, 42, 0.55)',
  bgInput: 'rgba(15, 23, 42, 0.6)',
  textPrimary: '#f8fafc',
  textSecondary: '#cbd5e1',
  textMuted: '#94a3b8',
  borderColor: 'rgba(255, 255, 255, 0.12)',
  lineColors: {
    purple: '#b000ff',
    green: '#31ff00',
    yellow: '#fbff00',
    pink: '#ec4899',
    blue: '#00f6ff',
    orange: '#fbff00',
  },
  cardBgClass: 'bg-slate-900/50 border-white/10 text-white',
  titleColorClass: 'text-white',
  subtitleColorClass: 'text-slate-400',
  bodyTextColorClass: 'text-slate-300',
  borderClass: 'border-white/10',
};

const PRECOMPUTED_LIGHT_TOKENS: ThemeTokens = {
  isDark: false,
  themeMode: 'light',
  bgCanvas: '#f8fafc',
  bgPanel: 'rgba(255, 255, 255, 0.88)',
  bgCard: 'rgba(255, 255, 255, 0.92)',
  bgInput: 'rgba(255, 255, 255, 0.95)',
  textPrimary: '#0f172a',
  textSecondary: '#334155',
  textMuted: '#64748b',
  borderColor: 'rgba(15, 23, 42, 0.12)',
  lineColors: {
    purple: '#7E22CE',
    green: '#047857',
    yellow: '#B45309',
    pink: '#DB2777',
    blue: '#0284C7',
    orange: '#C2410C',
  },
  cardBgClass: 'bg-white/90 border-slate-200 text-slate-900 shadow-sm',
  titleColorClass: 'text-slate-900',
  subtitleColorClass: 'text-slate-600',
  bodyTextColorClass: 'text-slate-700',
  borderClass: 'border-slate-200',
};

interface ThemeContextType {
  themeMode: ThemeMode;
  isDark: boolean;
  tokens: ThemeTokens;
  setTheme: (theme: ThemeMode) => void;
  settings: AppSettings;
}

const ThemeContext = createContext<ThemeContextType>({
  themeMode: 'dark',
  isDark: true,
  tokens: PRECOMPUTED_DARK_TOKENS,
  setTheme: () => {},
  settings: settingsService.getSettings(),
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<AppSettings>(() => settingsService.getSettings());
  const [isDark, setIsDark] = useState<boolean>(() => settingsService.isDark());

  useEffect(() => {
    const unsub = settingsService.subscribe(() => {
      setSettings(settingsService.getSettings());
      setIsDark(settingsService.isDark());
    });
    return unsub;
  }, []);

  // Synchronize document.documentElement classes, attributes, colorScheme, and native status bar
  // synchronously with React DOM commit phase to guarantee 0 intermediate mismatch frames
  useLayoutEffect(() => {
    if (typeof document === 'undefined') return;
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
  }, [isDark, settings.theme]);

  useEffect(() => {
    // Synchronize browser theme-color meta tag
    const metaThemeColor = document.querySelector('meta[name="theme-color"]:not([media])') || document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', isDark ? '#020617' : '#f8fafc');
    }
  }, [isDark]);

  const tokens = useMemo(() => {
    const baseTokens = isDark ? PRECOMPUTED_DARK_TOKENS : PRECOMPUTED_LIGHT_TOKENS;
    // Precompute line color map for active lines
    const lineColors: Record<string, string> = {};
    Object.keys(LINES_CONFIG).forEach((lineId) => {
      lineColors[lineId] = getLineColor(lineId, isDark);
    });

    return {
      ...baseTokens,
      themeMode: settings.theme,
      isDark,
      lineColors: { ...baseTokens.lineColors, ...lineColors },
    };
  }, [isDark, settings.theme]);

  const handleSetTheme = (newTheme: ThemeMode) => {
    settingsService.updateSettings({ theme: newTheme });
    const newSettings = settingsService.getSettings();
    const newIsDark = settingsService.isDark();
    setSettings(newSettings);
    setIsDark(newIsDark);
  };

  const value = useMemo(
    () => ({
      themeMode: settings.theme,
      isDark,
      tokens,
      setTheme: handleSetTheme,
      settings,
    }),
    [settings, isDark, tokens]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => useContext(ThemeContext);
