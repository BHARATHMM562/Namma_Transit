import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { BottomNav, TabType } from './components/BottomNav';
import { MetroMap } from './components/MetroMap';
import { StationDetailView } from './components/StationDetailView';
import { UpdatesView } from './components/UpdatesView';
import { RoutePlannerView } from './components/RoutePlannerView';
import { MoreView } from './components/MoreView';
import { SearchModal } from './components/SearchModal';
import { settingsService } from './services/settingsService';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';

import { isStationOperational } from './config/lines.config';
import { ThemeProvider } from './context/ThemeContext';
import { gtfsRealtimeService } from './services/gtfsRealtimeService';
import { liveAlertsService } from './services/liveAlertsService';
import { userLocationService } from './services/userLocationService';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabType>('map');
  const [selectedStationId, setSelectedStationId] = useState<string>('majestic');
  
  const [plannedOriginId, setPlannedOriginId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('namma_planned_origin');
      if (saved && isStationOperational(saved)) return saved;
    } catch (e) {}
    return 'majestic';
  });

  const [plannedDestId, setPlannedDestId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('namma_planned_dest');
      const origin = localStorage.getItem('namma_planned_origin') || 'majestic';
      if (saved && isStationOperational(saved) && saved !== origin) return saved;
    } catch (e) {}
    return 'indiranagar';
  });
  
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);

  // Centralized Application Lifecycle: Pause background GPS, radio polling, and timers when app is hidden or minimized
  useEffect(() => {
    const handleBackground = () => {
      gtfsRealtimeService.pauseStreaming();
      liveAlertsService.pausePolling();
      userLocationService.pauseTracking();
    };

    const handleForeground = () => {
      gtfsRealtimeService.resumeStreaming();
      liveAlertsService.resumePolling();
      userLocationService.resumeTracking();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        handleBackground();
      } else {
        handleForeground();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    let capAppStateSub: Promise<any> | null = null;
    if (Capacitor.isNativePlatform()) {
      capAppStateSub = CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          handleForeground();
        } else {
          handleBackground();
        }
      });
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (capAppStateSub) {
        capAppStateSub.then((sub) => sub.remove()).catch(() => {});
      }
    };
  }, []);

  // One-time initialization: settings, native splash/status bar, and live GPS tracking
  useEffect(() => {
    settingsService.init();
    userLocationService.startTracking();

    if (Capacitor.isNativePlatform()) {
      const isDark = settingsService.isDark();
      StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light }).catch(() => {});
      StatusBar.setBackgroundColor({ color: isDark ? '#020617' : '#f8fafc' }).catch(() => {});
      SplashScreen.hide().catch(() => {});
    }

    return () => {
      userLocationService.stopTracking();
    };
  }, []);

  // Android Hardware Back-Button Handling (re-binds cleanly when nav state changes)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const backListener = CapApp.addListener('backButton', () => {
      if (isSearchModalOpen) {
        setIsSearchModalOpen(false);
      } else if (activeTab !== 'map') {
        setActiveTab('map');
      } else {
        CapApp.exitApp();
      }
    });

    return () => {
      backListener.then((sub) => sub.remove()).catch(() => {});
    };
  }, [isSearchModalOpen, activeTab]);

  const handleSelectStation = (stationId: string) => {
    setSelectedStationId(stationId);
    setActiveTab('station');
  };

  const handleUpdatePlannedStations = (originId: string, destId: string) => {
    setPlannedOriginId(originId);
    setPlannedDestId(destId);
    try {
      localStorage.setItem('namma_planned_origin', originId);
      localStorage.setItem('namma_planned_dest', destId);
    } catch (e) {}
  };

  const handlePlanTripFromStation = (originStationId: string, destStationId?: string) => {
    const dest = destStationId || (originStationId === 'indiranagar' ? 'whitefield' : 'indiranagar');
    handleUpdatePlannedStations(originStationId, dest);
    setActiveTab('plan');
  };

  return (
    <ThemeProvider>
      <div className={`app-root min-h-screen bg-[var(--glass-canvas-bg)] text-[var(--text-primary)] flex flex-col font-sans selection:bg-purple-500/30 selection:text-purple-200 relative overflow-x-hidden ${activeTab === 'map' ? 'h-[100dvh] max-h-[100dvh] overflow-hidden' : ''}`}>
        {/* Dynamic 5-Color Glass Refraction Light Orbs */}
        <div
          className="ambient-glow fixed top-[-15%] left-[-10%] w-[600px] h-[600px] rounded-full blur-[140px] pointer-events-none -z-0 opacity-20"
          style={{ backgroundColor: 'var(--c-purple)' }}
        />
        <div
          className="ambient-glow fixed bottom-[-15%] right-[-10%] w-[600px] h-[600px] rounded-full blur-[140px] pointer-events-none -z-0 opacity-20"
          style={{ backgroundColor: 'var(--c-cyan)' }}
        />
        <div
          className="ambient-glow fixed top-[35%] right-[5%] w-[450px] h-[450px] rounded-full blur-[120px] pointer-events-none -z-0 opacity-15"
          style={{ backgroundColor: 'var(--c-green)' }}
        />
        <div
          className="ambient-glow fixed bottom-[30%] left-[5%] w-[400px] h-[400px] rounded-full blur-[130px] pointer-events-none -z-0 opacity-15"
          style={{ backgroundColor: 'var(--c-yellow)' }}
        />
        <div
          className="ambient-glow fixed top-[10%] right-[30%] w-[350px] h-[350px] rounded-full blur-[120px] pointer-events-none -z-0 opacity-15"
          style={{ backgroundColor: 'var(--c-red)' }}
        />

        {/* Top Main Navigation Header */}
        <Header
          onOpenSearch={() => setIsSearchModalOpen(true)}
        />

        {/* Main View Area based on Active Tab (Trigger 3 Fix: guaranteed height prevents canvas collapse) */}
        <main className={`flex-1 w-full relative z-10 ${activeTab === 'map' ? 'h-full min-h-0 overflow-hidden' : ''}`}>
          {activeTab === 'map' && (
            <MetroMap
              onSelectStation={handleSelectStation}
              onPlanTripFromStation={handlePlanTripFromStation}
              selectedStationId={selectedStationId}
            />
          )}

          {activeTab === 'station' && (
            <StationDetailView
              stationId={selectedStationId}
              onSelectStation={(stnId) => setSelectedStationId(stnId)}
              onPlanTripFromStation={handlePlanTripFromStation}
            />
          )}

          {activeTab === 'plan' && (
            <RoutePlannerView
              initialOriginStationId={plannedOriginId}
              initialDestStationId={plannedDestId}
              onStationChange={handleUpdatePlannedStations}
              onSelectStation={handleSelectStation}
              onNavigateToSettings={() => setActiveTab('more')}
              onSwitchToMap={() => setActiveTab('map')}
            />
          )}

          {activeTab === 'status' && (
            <MoreView
              initialTab="network-status"
              onPlanTrip={handlePlanTripFromStation}
              onSelectStation={handleSelectStation}
            />
          )}

          {activeTab === 'updates' && (
            <UpdatesView
              onSelectStation={handleSelectStation}
            />
          )}

          {activeTab === 'more' && (
            <MoreView
              onPlanTrip={handlePlanTripFromStation}
              onSelectStation={handleSelectStation}
            />
          )}
        </main>

        {/* Persistent Bottom Navigation matching screenshots */}
        <BottomNav
          activeTab={activeTab}
          onChangeTab={(tab) => {
            setActiveTab(tab);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />

        {/* Search Modal */}
        <SearchModal
          isOpen={isSearchModalOpen}
          onClose={() => setIsSearchModalOpen(false)}
          onSelectStation={handleSelectStation}
        />
      </div>
    </ThemeProvider>
  );
}

