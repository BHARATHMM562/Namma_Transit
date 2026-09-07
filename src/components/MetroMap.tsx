import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  Search,
  Crosshair,
  Train as TrainIcon,
  Info,
  Locate,
  LocateFixed,
  MapPin,
  ArrowRight,
  Wrench,
  AlertTriangle,
  Clock,
  X,
} from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { TrainPosition, LineId, UserLocationState, AppSettings } from '../types';
import { LINES_CONFIG, getAllLines, getLineColor, subscribeToLineChanges, isStationOperational } from '../config/lines.config';
import { STATIONS, getLinePolyline } from '../data/gtfsData';
import { positionEngine } from '../services/positionEngine';
import { userLocationService } from '../services/userLocationService';
import { liveAlertsService, MaintenanceWorkZone } from '../services/liveAlertsService';
import { settingsService } from '../services/settingsService';
import { selectedTrainStore } from '../services/selectedTrainStore';
import { TrainDetailModal } from './TrainDetailModal';

export type { MaintenanceWorkZone };

interface MetroMapProps {
  onSelectStation: (stationId: string) => void;
  onPlanTripFromStation?: (stationId: string) => void;
  selectedStationId?: string | null;
}

export const MetroMap: React.FC<MetroMapProps> = ({
  onSelectStation,
  onPlanTripFromStation,
  selectedStationId,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const trackLayersRef = useRef<{ [key: string]: L.Polyline }>({});
  const stationMarkersRef = useRef<{ [key: string]: L.Marker }>({});
  const stationMarkerMetaRef = useRef<{ [key: string]: string }>({});
  const trainMarkersRef = useRef<{ [key: string]: L.Marker }>({});
  const markerMetaRef = useRef<{ [key: string]: string }>({});
  const maintLayersRef = useRef<{ [key: string]: L.Layer }>({});
  const userMarkerRef = useRef<L.Marker | null>(null);
  const userAccuracyCircleRef = useRef<L.Circle | null>(null);
  const lastStateSyncTimeRef = useRef<number>(0);
  const isZoomingRef = useRef<boolean>(false);
  const pendingLocateCenterRef = useRef<boolean>(false);

  // Direct DOM refs for zero-latency, zero-flicker HUD in-place updates
  const trackedHudStatusRef = useRef<HTMLSpanElement>(null);
  const trackedHudSpeedRef = useRef<HTMLSpanElement>(null);
  const trackedHudTrainIdRef = useRef<HTMLSpanElement>(null);

  const [currentZoom, setCurrentZoom] = useState<number>(12);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [focusedStation, setFocusedStation] = useState<any | null>(null);
  const [selectedLineFilter, setSelectedLineFilter] = useState<LineId | 'all'>('all');
  const [trains, setTrains] = useState<TrainPosition[]>([]);
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [modalTrain, setModalTrain] = useState<TrainPosition | null>(null);
  const [showDetailModal, setShowDetailModal] = useState<boolean>(false);
  const selectedTrain = useMemo(() => {
    if (selectedTrainStore.getSource() !== 'plan') {
      return null;
    }
    const tripId = selectedTripId || selectedTrainStore.getSelectedTripId();
    const trainId = selectedTrainStore.getSelectedTrainId();
    if (!tripId && !trainId) return null;
    return positionEngine.getInterpolatedTrain(tripId || trainId || '');
  }, [selectedTripId]);
  const [allLines, setAllLines] = useState(getAllLines(settingsService.isDark()));
  const [settings, setSettings] = useState<AppSettings>(settingsService.getSettings());
  const [isDark, setIsDark] = useState<boolean>(settingsService.isDark());
  const [maintenanceZones, setMaintenanceZones] = useState<MaintenanceWorkZone[]>(
    liveAlertsService.getActiveMaintenanceZones()
  );
  const [selectedMaintZone, setSelectedMaintZone] = useState<MaintenanceWorkZone | null>(null);

  // User Live Location State
  const [userLocState, setUserLocState] = useState<UserLocationState>(userLocationService.getState());

  // Subscribe to live user location, alerts, line registry, and settings updates
  useEffect(() => {
    userLocationService.startTracking();

    const unsubLoc = userLocationService.subscribe(() => {
      setUserLocState(userLocationService.getState());
    });
    const unsubAlerts = liveAlertsService.subscribe(() => {
      setMaintenanceZones(liveAlertsService.getActiveMaintenanceZones());
    });
    const unsubLines = subscribeToLineChanges(() => {
      setAllLines(getAllLines(settingsService.isDark()));
    });
    const unsubSettings = settingsService.subscribe(() => {
      setSettings(settingsService.getSettings());
      setIsDark(settingsService.isDark());
      setAllLines(getAllLines(settingsService.isDark()));
    });

    return () => {
      userLocationService.stopTracking();
      unsubLoc();
      unsubAlerts();
      unsubLines();
      unsubSettings();
    };
  }, []);

  // Filtered station search suggestions
  const searchResults = Object.values(STATIONS).filter(
    (s) =>
      searchQuery.trim().length > 0 &&
      (s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.kannadaName.includes(searchQuery) ||
        s.id.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  // Tile Layer Configuration (OpenStreetMap: 100% free, zero watermarks, full Bengaluru place names)
  const getTileConfig = useCallback((dark: boolean) => {
    return {
      url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      subdomains: 'abc',
      className: dark ? 'dark-map-tiles' : 'light-map-tiles',
    };
  }, []);

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [12.9716, 77.5946], // Bangalore Center
      zoom: 12,
      minZoom: 10,
      maxZoom: 18,
      zoomControl: false,
      zoomAnimation: true,
      fadeAnimation: true,
      markerZoomAnimation: true,
      zoomAnimationThreshold: 4,
    });

    map.on('zoomstart', () => {
      isZoomingRef.current = true;
    });

    map.on('zoomend', () => {
      isZoomingRef.current = false;
      if (mapInstanceRef.current) {
        setCurrentZoom(mapInstanceRef.current.getZoom());
      }
    });

    map.on('dragstart', () => {
      pendingLocateCenterRef.current = false;
      userLocationService.toggleFollowMode(false);
    });

    const isDark = settingsService.isDark();
    const config = getTileConfig(isDark);

    tileLayerRef.current = L.tileLayer(config.url, {
      attribution: config.attribution,
      subdomains: config.subdomains,
      maxZoom: 19,
      className: config.className,
      updateWhenZooming: false, // CRITICAL: Never clear tiles mid-zoom; scale existing tiles
      updateWhenIdle: false, // Keep continuous rendering during panning
      keepBuffer: 12, // Generous tile buffer prevents premature tile eviction during zoom
    }).addTo(map);

    tileLayerRef.current.bringToBack();

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      tileLayerRef.current = null;
    };
  }, []);

  // Update Tile Layer on Theme Change (Light Mode / Dark Mode / System) - In-place update without destroying layer
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const isDark = settingsService.isDark();

    // IN-PLACE CLASS UPDATE: Do NOT destroy the TileLayer instance on theme change!
    // Simply update the container className so existing tiles cross-fade their CSS filter in place.
    if (tileLayerRef.current) {
      const container = tileLayerRef.current.getContainer();
      if (container) {
        if (isDark) {
          L.DomUtil.removeClass(container, 'light-map-tiles');
          L.DomUtil.addClass(container, 'dark-map-tiles');
        } else {
          L.DomUtil.removeClass(container, 'dark-map-tiles');
          L.DomUtil.addClass(container, 'light-map-tiles');
        }
      }
      return;
    }

    const config = getTileConfig(isDark);
    tileLayerRef.current = L.tileLayer(config.url, {
      attribution: config.attribution,
      subdomains: config.subdomains,
      maxZoom: 19,
      className: config.className,
      updateWhenZooming: false,
      updateWhenIdle: false,
      keepBuffer: 12,
    }).addTo(map);

    tileLayerRef.current.bringToBack();
  }, [settings.theme, getTileConfig]);


  // Draw Metro Track Polylines
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // Clear previous track layers
    Object.values(trackLayersRef.current).forEach((l: L.Polyline) => {
      l.remove();
    });
    trackLayersRef.current = {};

    const isDark = settingsService.isDark();

    // Render all lines (operational + upcoming dynamic lines from GTFS data)
    allLines.forEach((line) => {
      if (selectedLineFilter !== 'all' && line.id !== selectedLineFilter) {
        return;
      }

      const points = getLinePolyline(line.id);
      if (points.length < 2) return;

      const activeColor = getLineColor(line.id, isDark);
      const isUpcoming = line.status === 'upcoming';

      // Casing line underneath (white high-contrast halo on light mode, neon glow in dark mode)
      const casing = L.polyline(points, {
        color: isDark ? activeColor : '#ffffff',
        weight: isDark ? (isUpcoming ? 7 : 8) : (isUpcoming ? 9 : 10),
        opacity: isDark ? (isUpcoming ? 0.28 : 0.35) : (isUpcoming ? 0.85 : 0.95),
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(map);

      // Core crisp metro corridor track line
      // For upcoming lines (Pink & Blue), rendered with a sleek dash pattern indicating under construction / upcoming phase
      const track = L.polyline(points, {
        color: activeColor,
        weight: isDark ? (isUpcoming ? 4 : 4.5) : (isUpcoming ? 5 : 6),
        opacity: isUpcoming ? 0.92 : 1,
        dashArray: isUpcoming ? '10, 6' : undefined,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(map);

      trackLayersRef.current[`${line.id}_casing`] = casing;
      trackLayersRef.current[line.id] = track;
    });
  }, [selectedLineFilter, allLines, settings.theme]);

  // Dynamically compute all important station IDs (all line termini & interchange stations)
  const { terminiIds, interchangeIds } = useMemo(() => {
    const tIds = new Set<string>();
    const iIds = new Set<string>();

    // 1. All Termini (start and end stops of all registered lines)
    Object.values(LINES_CONFIG).forEach((line) => {
      if (line.termini?.startStationId) tIds.add(line.termini.startStationId);
      if (line.termini?.endStationId) tIds.add(line.termini.endStationId);
      if (line.stations && line.stations.length > 0) {
        tIds.add(line.stations[0]);
        tIds.add(line.stations[line.stations.length - 1]);
      }
      if (line.shortTurnTermini) {
        line.shortTurnTermini.forEach((st) => tIds.add(st.stationId));
      }
    });

    // 2. All Interchanges (connecting >1 line or marked isInterchange)
    Object.values(STATIONS).forEach((station) => {
      if (station.isInterchange || (station.lines && station.lines.length > 1) || station.id === 'majestic') {
        iIds.add(station.id);
      }
    });

    return { terminiIds: tIds, interchangeIds: iIds };
  }, []);

  // Draw Maintenance Work Zone Overlays on Map
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // Clear previous maintenance layers
    Object.values(maintLayersRef.current).forEach((l: L.Layer) => l.remove());
    maintLayersRef.current = {};

    if (settings.showMaintenanceOverlay) {
      maintenanceZones.forEach((zone) => {
        if (selectedLineFilter !== 'all' && zone.lineId !== selectedLineFilter) {
          return;
        }

        const coords = zone.stations
          .map((id) => STATIONS[id])
          .filter(Boolean)
          .map((s) => [s.lat, s.lon] as [number, number]);

        if (coords.length < 2) return;

        // Striped Amber/Red Hazard Polyline Corridor
        const hazardLine = L.polyline(coords, {
          color: '#f59e0b',
          weight: 7,
          opacity: 0.85,
          dashArray: '10, 10',
          lineCap: 'round',
        }).addTo(map);

        hazardLine.on('click', () => {
          setSelectedMaintZone(zone);
        });

        maintLayersRef.current[zone.id] = hazardLine;

        // Add warning badge icon over the center of the maintenance zone
        const midIdx = Math.floor(coords.length / 2);
        const midCoord = coords[midIdx];
        const warningIcon = L.divIcon({
          className: 'custom-hazard-pin',
          html: `
            <div class="cursor-pointer group flex items-center justify-center -translate-x-1/2 -translate-y-1/2">
              <div class="relative w-7 h-7 rounded-xl bg-amber-500/90 text-slate-950 flex items-center justify-center shadow-lg border-2 border-white animate-bounce">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/>
                  <line x1="12" y1="9" x2="12" y2="13"/>
                  <line x1="12" y1="17" x2="12.01" y2="17"/>
                </svg>
              </div>
            </div>
          `,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        const maintMarker = L.marker(midCoord, { icon: warningIcon, zIndexOffset: 1600 }).addTo(map);
        maintMarker.on('click', () => {
          setSelectedMaintZone(zone);
        });
        maintLayersRef.current[`${zone.id}_marker`] = maintMarker;
      });
    }
  }, [selectedLineFilter, maintenanceZones, settings.showMaintenanceOverlay, settings.theme]);

  // Draw Station Markers (Labels always visible for Termini & Interchanges; Visible on all stations when zoomed in)
  // PERSISTENT POOL: Markers are never destroyed/rebuilt on zoom; only icons update if visual state changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const isDark = settingsService.isDark();
    // When map is zoomed in (zoom >= 13.5), all stations show their labels
    const isZoomedIn = currentZoom >= 13.5;

    // Determine active stations based on current line filter
    const activeStationIds = new Set<string>();
    Object.values(STATIONS).forEach((station) => {
      if (selectedLineFilter === 'all' || station.lines.includes(selectedLineFilter)) {
        activeStationIds.add(station.id);
      }
    });

    // Remove only stations that are filtered out
    Object.keys(stationMarkersRef.current).forEach((id) => {
      if (!activeStationIds.has(id)) {
        stationMarkersRef.current[id].remove();
        delete stationMarkersRef.current[id];
        delete stationMarkerMetaRef.current[id];
      }
    });

    Object.values(STATIONS).forEach((station) => {
      if (!activeStationIds.has(station.id)) {
        return;
      }

      const isMajestic = station.id === 'majestic' || station.id === 'kempegowda_majestic';
      const isInterchange = interchangeIds.has(station.id);
      const isTerminus = terminiIds.has(station.id);
      const isImportant = isMajestic || isInterchange || isTerminus;
      const isSelected = selectedStationId === station.id || focusedStation?.id === station.id;

      // Always show label for important stations (all last stops & interchanges) and selected station.
      // Regular intermediate stations show labels when zoomed in on that station/area.
      const showLabel = isImportant || isZoomedIn || isSelected;

      const primaryLineColor = getLineColor(station.lines[0] || 'purple', isDark);
      const cleanName = station.name.split(' (')[0];

      // Meta key captures all visual dependencies
      const metaKey = `${cleanName}_${showLabel}_${isSelected}_${isDark}_${primaryLineColor}_${isMajestic}_${isInterchange}_${isTerminus}`;
      const zIndex = isMajestic ? 1500 : isInterchange ? 1400 : isTerminus ? 1300 : isSelected ? 1600 : 800;

      const existingMarker = stationMarkersRef.current[station.id];
      if (existingMarker && stationMarkerMetaRef.current[station.id] === metaKey) {
        // Marker visual state has NOT changed: keep marker completely untouched
        return;
      }

      let markerHtml = '';
      let iconSize: [number, number] = [40, 30];
      let iconAnchor: [number, number] = [20, 7];

      const dotBg = isDark ? 'bg-slate-900' : 'bg-white';
      const labelCardStyle = isDark
        ? 'bg-slate-900/90 text-white border-white/20'
        : 'bg-white/95 text-slate-900 border-slate-300 shadow-md';

      if (isMajestic) {
        // Double-ring concentric bullseye marker with frosted Majestic label card
        markerHtml = `
          <div class="flex flex-col items-center cursor-pointer group transition-transform hover:scale-110 active:scale-95" id="marker-station-${station.id}">
            <div class="relative w-8 h-8 rounded-full ${isDark ? 'bg-slate-950/95' : 'bg-white'} border-[3.5px] shadow-[0_0_18px_rgba(126,34,206,0.5)] flex items-center justify-center" style="border-color: ${primaryLineColor}">
              <div class="w-4 h-4 rounded-full ${isDark ? 'bg-white' : 'bg-slate-900'} flex items-center justify-center shadow-xs">
                <div class="w-2 h-2 rounded-full" style="background-color: ${primaryLineColor}"></div>
              </div>
            </div>
            <div class="mt-1 ${labelCardStyle} backdrop-blur-md font-black text-[11px] px-2.5 py-0.5 rounded-lg shadow-xl border tracking-tight whitespace-nowrap flex items-center gap-1">
              <span class="w-1.5 h-1.5 rounded-full" style="background-color: ${primaryLineColor}"></span>
              <span>Majestic Interchange</span>
            </div>
          </div>
        `;
        iconSize = [140, 56];
        iconAnchor = [70, 16];
      } else if (isInterchange) {
        // Interconnected / Interchange Stations (e.g. RV Road, Jayadeva, MG Road, KR Pura, etc.)
        markerHtml = `
          <div class="flex flex-col items-center cursor-pointer group transition-transform hover:scale-110 active:scale-95" id="marker-station-${station.id}">
            <div class="relative w-5.5 h-5.5 rounded-full ${dotBg} border-[2.5px] border-white ring-2 ring-amber-500 shadow-[0_0_12px_rgba(245,158,11,0.6)] flex items-center justify-center">
              <div class="w-2 h-2 rounded-full bg-amber-500"></div>
            </div>
            <div class="mt-1 ${labelCardStyle} backdrop-blur-md font-extrabold text-[10px] px-2 py-0.5 rounded-lg shadow-lg border border-amber-500/50 tracking-tight whitespace-nowrap flex items-center gap-1">
              <span class="text-amber-500">⇄</span>
              <span>${cleanName}</span>
            </div>
          </div>
        `;
        iconSize = [130, 48];
        iconAnchor = [65, 10];
      } else if (isTerminus) {
        // Termini / Last Stops (e.g. Whitefield, Challaghatta, Nagasandra, Silk Institute, Bommasandra, etc.)
        markerHtml = `
          <div class="flex flex-col items-center cursor-pointer group transition-transform hover:scale-110 active:scale-95" id="marker-station-${station.id}">
            <div class="w-5.5 h-5.5 rounded-full ${dotBg} border-[3px] shadow-[0_0_12px_rgba(0,0,0,0.25)] flex items-center justify-center" style="border-color: ${primaryLineColor}">
              <div class="w-2 h-2 rounded-full" style="background-color: ${primaryLineColor}"></div>
            </div>
            <div class="mt-1 ${labelCardStyle} backdrop-blur-md font-bold text-[10px] px-2 py-0.5 rounded-lg shadow-lg border tracking-tight whitespace-nowrap flex items-center gap-1">
              <span class="w-1.5 h-1.5 rounded-full" style="background-color: ${primaryLineColor}"></span>
              <span>${cleanName}</span>
            </div>
          </div>
        `;
        iconSize = [130, 48];
        iconAnchor = [65, 10];
      } else if (isSelected) {
        // Selected Station Highlight
        markerHtml = `
          <div class="flex flex-col items-center cursor-pointer group transition-transform scale-110" id="marker-station-${station.id}">
            <div class="relative w-6 h-6 rounded-full bg-[#7E22CE] border-[2.5px] border-white ring-4 ring-[#7E22CE]/50 shadow-[0_0_18px_rgba(126,34,206,0.9)] flex items-center justify-center animate-pulse">
              <div class="w-2 h-2 rounded-full bg-white"></div>
            </div>
            <div class="mt-1 ${labelCardStyle} backdrop-blur-md font-black text-[10px] px-2.5 py-0.5 rounded-lg shadow-xl border border-purple-500/50 tracking-tight whitespace-nowrap">
              ${cleanName}
            </div>
          </div>
        `;
        iconSize = [130, 52];
        iconAnchor = [65, 12];
      } else if (showLabel) {
        // Regular intermediate station WITH label visible (when map is zoomed in)
        markerHtml = `
          <div class="flex flex-col items-center cursor-pointer group transition-transform hover:scale-110 active:scale-95" id="marker-station-${station.id}">
            <div class="w-4.5 h-4.5 rounded-full ${dotBg} border-[2.5px] shadow-sm flex items-center justify-center" style="border-color: ${primaryLineColor}">
              <div class="w-1.5 h-1.5 rounded-full" style="background-color: ${primaryLineColor}"></div>
            </div>
            <div class="mt-1 ${labelCardStyle} backdrop-blur-md font-semibold text-[9.5px] px-2 py-0.5 rounded-lg shadow-md border tracking-tight whitespace-nowrap transition-all">
              ${cleanName}
            </div>
          </div>
        `;
        iconSize = [120, 44];
        iconAnchor = [60, 8];
      } else {
        // Regular intermediate station WITHOUT label (zoomed out: dot only for clean map aesthetics)
        markerHtml = `
          <div class="w-3.5 h-3.5 rounded-full ${dotBg} border-[2.5px] shadow-sm hover:scale-130 transition-transform cursor-pointer" style="border-color: ${primaryLineColor}" id="marker-station-${station.id}" title="${cleanName}"></div>
        `;
        iconSize = [20, 20];
        iconAnchor = [10, 10];
      }

      const icon = L.divIcon({
        className: 'custom-station-pin',
        html: markerHtml,
        iconSize,
        iconAnchor,
      });

      if (existingMarker) {
        // Only update icon & zIndex on existing marker without removing from map
        existingMarker.setIcon(icon);
        existingMarker.setZIndexOffset(zIndex);
        stationMarkerMetaRef.current[station.id] = metaKey;
      } else {
        const marker = L.marker([station.lat, station.lon], {
          icon,
          zIndexOffset: zIndex,
        }).addTo(map);

        marker.on('click', () => {
          onSelectStation(station.id);
        });

        stationMarkersRef.current[station.id] = marker;
        stationMarkerMetaRef.current[station.id] = metaKey;
      }
    });

  }, [selectedLineFilter, selectedStationId, focusedStation, onSelectStation, settings.theme, currentZoom, terminiIds, interchangeIds]);


  // Subscribe to selected train changes from Plan Nav or external triggers
  useEffect(() => {
    const handleTrainSelection = () => {
      const tripId = selectedTrainStore.getSelectedTripId();
      const trainId = selectedTrainStore.getSelectedTrainId();
      if (tripId || trainId) {
        if (tripId) setSelectedTripId(tripId);
        const activeTrain = positionEngine.getInterpolatedTrain(tripId || trainId || '');
        if (activeTrain && mapInstanceRef.current) {
          if (!tripId) setSelectedTripId(activeTrain.tripId);
          mapInstanceRef.current.flyTo(
            [activeTrain.lat, activeTrain.lon],
            Math.max(mapInstanceRef.current.getZoom(), 15),
            { animate: true, duration: 0.9 }
          );
        }
      }
    };

    // Run immediately on mount in case selection was set prior to tab switch
    handleTrainSelection();

    const unsub = selectedTrainStore.subscribe(handleTrainSelection);
    return unsub;
  }, []);

  // Helper to generate Train Marker HTML
  const getTrainMarkerHtml = (
    train: TrainPosition,
    line: any,
    isExactRiderGps: boolean,
    isLive: boolean,
    isSelected: boolean,
    isPlanSelected: boolean,
    isDark: boolean
  ) => {
    let capsuleStyle = '';
    let capsuleClass = 'w-8 h-8 rounded-full flex items-center justify-center transition-all ';

    if (isSelected) {
      capsuleClass += 'border-[3px] border-white ring-4 ring-[#FF5722]/90';
      capsuleStyle = 'background-color: #FF5722; color: #ffffff; box-shadow: 0 0 24px rgba(255,87,34,1);';
    } else if (isExactRiderGps) {
      capsuleClass += 'border-[2.5px] border-emerald-400 ring-4 ring-emerald-500/40';
      capsuleStyle = isDark
        ? 'background-color: rgba(15,23,42,0.95); color: #6ee7b7; box-shadow: 0 0 16px rgba(52,211,153,0.9);'
        : 'background-color: #059669; color: #ffffff; box-shadow: 0 3px 12px rgba(5,150,105,0.4);';
    } else if (!isDark) {
      // Light Mode: Filled solid circle with line's official color + high-contrast icon
      if (train.lineId === 'yellow') {
        capsuleClass += 'border-[2.5px] border-white';
        // Bold black/slate icon inside radiant yellow badge for 12:1 contrast
        capsuleStyle = 'background-color: #FFCC00; color: #0f172a; box-shadow: 0 3px 10px rgba(0,0,0,0.3);';
      } else if (train.lineId === 'green') {
        capsuleClass += 'border-[2.5px] border-white';
        // Crisp white icon inside rich emerald green badge for 8:1 contrast
        capsuleStyle = 'background-color: #047857; color: #ffffff; box-shadow: 0 3px 10px rgba(0,0,0,0.3);';
      } else if (train.lineId === 'purple') {
        capsuleClass += 'border-[2.5px] border-white';
        // Crisp white icon inside royal purple badge
        capsuleStyle = 'background-color: #7E22CE; color: #ffffff; box-shadow: 0 3px 10px rgba(0,0,0,0.3);';
      } else {
        const bgCol = getLineColor(train.lineId, false);
        capsuleClass += 'border-[2.5px] border-white';
        capsuleStyle = `background-color: ${bgCol}; color: #ffffff; box-shadow: 0 3px 10px rgba(0,0,0,0.3);`;
      }
    } else {
      // Dark Mode: Midnight slate capsule with glowing line-colored border and icon
      capsuleClass += isLive
        ? 'border-2 ring-2 ring-emerald-400/70 bg-slate-900/95 backdrop-blur-md'
        : 'border-2 bg-slate-900/95 backdrop-blur-md';
      capsuleStyle = `border-color: ${line.color}; color: ${line.color}; box-shadow: 0 0 12px ${line.color}66;`;
    }

    return `
      <div class="relative flex items-center justify-center cursor-pointer group transition-transform ${isSelected ? 'scale-125' : 'hover:scale-110 active:scale-95'}" id="train-marker-${train.trainId}">
        ${
          isSelected
            ? `
              <!-- Dedicated Continuous Hardware-Accelerated Breathing Halo in Flame Orange -->
              <div class="tracked-train-halo"></div>
              
              <!-- Floating Tracked Train Badge in Flame Orange -->
              <span class="absolute -top-6 z-40 px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-[#FF5722] text-white tracked-train-badge border-2 border-white flex items-center gap-1.5 whitespace-nowrap">
                <span class="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
                ${isPlanSelected ? `TRACKING • ${train.trainId}` : `TRAIN ${train.trainId}`}
              </span>
            `
            : isExactRiderGps
            ? `
              <!-- Concentric Pulsing Radar Rings for Exact Rider GPS -->
              <span class="absolute w-12 h-12 rounded-full bg-emerald-400/25 animate-ping pointer-events-none"></span>
              <span class="absolute w-10 h-10 rounded-full bg-emerald-500/20 animate-pulse pointer-events-none"></span>
              
              <!-- Floating EXACT GPS Pill Badge -->
              <span class="absolute -top-4 z-30 px-1.5 py-0.2 rounded-full text-[8px] font-black uppercase tracking-wider bg-emerald-400 text-slate-950 shadow-[0_0_10px_rgba(52,211,153,0.8)] border border-white flex items-center gap-1 whitespace-nowrap">
                <span class="w-1.5 h-1.5 rounded-full bg-slate-950 animate-pulse"></span>
                EXACT GPS
              </span>
            `
            : isLive
            ? '<span class="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-500 border border-slate-900 animate-ping"></span><span class="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-500 border border-slate-900"></span>'
            : ''
        }

        <!-- Main Train Capsule with High-Contrast Line Color & Distinct Icon -->
        <div class="${capsuleClass}" style="${capsuleStyle}">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <rect width="16" height="16" x="4" y="3" rx="2"/>
            <path d="M4 11h16"/>
            <path d="M12 3v8"/>
            <path d="m8 19-2 3"/>
            <path d="m18 22-2-3"/>
            <circle cx="8" cy="15" r="1"/>
            <circle cx="16" cy="15" r="1"/>
          </svg>
        </div>
      </div>
    `;
  };

  // Smooth Train Position Interpolation Loop
  useEffect(() => {
    let animationFrameId: number;

    const updateTrainsLoop = (currentTime: number) => {
      // If page or app is hidden, suspend the loop to prevent device heating and battery drain
      if (typeof document !== 'undefined' && document.hidden) {
        return;
      }

      const activeTrains = positionEngine.getActiveTrains();

      // Throttle React state update so React doesn't re-render heavily (DOM markers & HUD update in-place)
      if (currentTime - lastStateSyncTimeRef.current > 4000) {
        lastStateSyncTimeRef.current = currentTime;
        setTrains(activeTrains);
      }

      const isPlanTracking = selectedTrainStore.getSource() === 'plan';
      const curSelectedTrip = isPlanTracking ? (selectedTripId || selectedTrainStore.getSelectedTripId()) : null;
      const curSelectedTrain = isPlanTracking ? selectedTrainStore.getSelectedTrainId() : null;

      // Real-time In-Place HUD Synchronization: update text fields directly with zero latency and zero remount
      if (curSelectedTrip || curSelectedTrain) {
        const tracked = activeTrains.find(
          (t) => (curSelectedTrip && t.tripId === curSelectedTrip) || (curSelectedTrain && t.trainId === curSelectedTrain)
        );
        if (tracked) {
          if (trackedHudTrainIdRef.current && trackedHudTrainIdRef.current.textContent !== tracked.trainId) {
            trackedHudTrainIdRef.current.textContent = tracked.trainId;
          }
          if (trackedHudStatusRef.current) {
            const statusText = tracked.status === 'at_station'
              ? `At ${STATIONS[tracked.currentStationId]?.name || tracked.currentStationId}`
              : tracked.status === 'approaching'
              ? `Approaching ${STATIONS[tracked.nextStationId]?.name || tracked.nextStationId}`
              : `En route to ${STATIONS[tracked.nextStationId]?.name || tracked.nextStationId}`;
            if (trackedHudStatusRef.current.textContent !== statusText) {
              trackedHudStatusRef.current.textContent = statusText;
            }
          }
          if (trackedHudSpeedRef.current) {
            const speedText = `• ${Math.round(tracked.speedKmph || 0)} km/h`;
            if (trackedHudSpeedRef.current.textContent !== speedText) {
              trackedHudSpeedRef.current.textContent = speedText;
            }
          }
        }
      }

      const map = mapInstanceRef.current;
      if (map) {
        const visibleTripIds = new Set<string>();

        activeTrains.forEach((train) => {
          if (selectedLineFilter !== 'all' && train.lineId !== selectedLineFilter) {
            return;
          }

          visibleTripIds.add(train.tripId);
          const line = LINES_CONFIG[train.lineId] || LINES_CONFIG.purple;
          const isExactRiderGps = Boolean(
            train.isRiderVerifiedExact &&
            train.crowdsourcedRiderCount > 0 &&
            settings.showCrowdsourceRadar
          );
          const isLive = train.source === 'live' || isExactRiderGps;
          const isSelected = Boolean(
            (curSelectedTrip && train.tripId === curSelectedTrip) ||
            (curSelectedTrain && train.trainId === curSelectedTrain)
          );
          const isPlanSelected = isSelected && isPlanTracking;
          const isDark = settingsService.isDark();
          const metaKey = `${isSelected}_${isPlanSelected}_${isExactRiderGps}_${isLive}_${line.color}_${settings.theme}_${isDark}`;

          const existingMarker = trainMarkersRef.current[train.tripId];

          if (existingMarker) {
            // ONLY update geographic coordinates: DO NOT rebuild icon or touch DOM during animation/zoom
            existingMarker.setLatLng([train.lat, train.lon]);

            // Only update icon if metadata or selection state actually changed
            if (markerMetaRef.current[train.tripId] !== metaKey) {
              const customIcon = L.divIcon({
                className: 'custom-train-marker',
                html: getTrainMarkerHtml(train, line, isExactRiderGps, isLive, isSelected, isPlanSelected, isDark),
                iconSize: [36, 36],
                iconAnchor: [18, 18],
              });
              existingMarker.setIcon(customIcon);
              existingMarker.setZIndexOffset(isSelected ? 4000 : 1200);
              markerMetaRef.current[train.tripId] = metaKey;
            }
          } else {
            // Create new marker once
            const customIcon = L.divIcon({
              className: 'custom-train-marker',
              html: getTrainMarkerHtml(train, line, isExactRiderGps, isLive, isSelected, isPlanSelected, isDark),
              iconSize: [36, 36],
              iconAnchor: [18, 18],
            });
            const marker = L.marker([train.lat, train.lon], { icon: customIcon, zIndexOffset: isSelected ? 4000 : 1200 }).addTo(map);
            marker.on('click', () => {
              setModalTrain(train);
              setShowDetailModal(true);
            });
            trainMarkersRef.current[train.tripId] = marker;
            markerMetaRef.current[train.tripId] = metaKey;
          }
        });

        // Clean up markers no longer visible
        Object.keys(trainMarkersRef.current).forEach((tripId) => {
          if (!visibleTripIds.has(tripId)) {
            trainMarkersRef.current[tripId].remove();
            delete trainMarkersRef.current[tripId];
            delete markerMetaRef.current[tripId];
          }
        });
      }

      animationFrameId = requestAnimationFrame(updateTrainsLoop);
    };

    animationFrameId = requestAnimationFrame(updateTrainsLoop);

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = requestAnimationFrame(updateTrainsLoop);
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      cancelAnimationFrame(animationFrameId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [selectedLineFilter, selectedTripId, settings.showCrowdsourceRadar, settings.theme]);



  // User Location Leaflet Marker & Accuracy Halo Effect
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const coords = userLocState.coords;
    if (!coords) {
      if (userMarkerRef.current) {
        userMarkerRef.current.remove();
        userMarkerRef.current = null;
      }
      if (userAccuracyCircleRef.current) {
        userAccuracyCircleRef.current.remove();
        userAccuracyCircleRef.current = null;
      }
      return;
    }

    // If user tapped Locate Me while GPS coordinates were resolving, center ONCE now
    if (pendingLocateCenterRef.current) {
      pendingLocateCenterRef.current = false;
      map.flyTo([coords.lat, coords.lon], 15, { duration: 1.2 });
    }

    const accuracyRadius = Math.max(12, Math.min(250, coords.accuracy));

    // Accuracy Circle
    if (!userAccuracyCircleRef.current) {
      userAccuracyCircleRef.current = L.circle([coords.lat, coords.lon], {
        radius: accuracyRadius,
        color: '#06b6d4',
        fillColor: '#06b6d4',
        fillOpacity: 0.12,
        weight: 1.5,
        dashArray: '3, 4',
      }).addTo(map);
    } else {
      userAccuracyCircleRef.current.setLatLng([coords.lat, coords.lon]);
      userAccuracyCircleRef.current.setRadius(accuracyRadius);
    }

    // User Marker HTML with Concentric Pulsing Cyan Aura + Heading Cone
    const userIconHtml = `
      <div class="relative flex items-center justify-center cursor-pointer" id="user-location-pulse-marker">
        <!-- Concentric ambient pulsing halos -->
        <span class="absolute w-10 h-10 rounded-full bg-cyan-400/30 animate-ping"></span>
        <span class="absolute w-14 h-14 rounded-full bg-cyan-500/15 animate-pulse"></span>
        
        <!-- Glowing Cyan Core Bead -->
        <div class="relative w-5 h-5 rounded-full bg-cyan-400 border-[2.5px] border-white shadow-[0_0_18px_#22d3ee] flex items-center justify-center">
          <div class="w-1.5 h-1.5 rounded-full bg-slate-950"></div>
        </div>

        <!-- Directional Heading Pointer if available -->
        ${
          coords.heading !== null
            ? `<div class="absolute -top-3 w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-b-[8px] border-b-cyan-300 shadow-[0_0_8px_#22d3ee]" style="transform: rotate(${coords.heading}deg); transform-origin: 50% 16px;"></div>`
            : ''
        }
      </div>
    `;

    const userIcon = L.divIcon({
      className: 'custom-user-location-marker',
      html: userIconHtml,
      iconSize: [40, 40],
      iconAnchor: [20, 20],
    });

    if (!userMarkerRef.current) {
      userMarkerRef.current = L.marker([coords.lat, coords.lon], {
        icon: userIcon,
        zIndexOffset: 2000,
      }).addTo(map);

      userMarkerRef.current.on('click', () => {
        if (userLocState.nearestStation) {
          onSelectStation(userLocState.nearestStation.stationId);
        }
      });
    } else {
      userMarkerRef.current.setLatLng([coords.lat, coords.lon]);
      userMarkerRef.current.setIcon(userIcon);
    }
  }, [userLocState.coords, onSelectStation]);

  // Recenter / Locate User Map Action (Centers ONCE on live location without locking or auto-following)
  const handleLocateMe = useCallback(() => {
    if (!mapInstanceRef.current) return;

    // Turn off any follow mode so user is free to explore anywhere on map
    userLocationService.toggleFollowMode(false);

    if (userLocState.coords) {
      // Pull to live location exactly ONCE
      mapInstanceRef.current.flyTo([userLocState.coords.lat, userLocState.coords.lon], 15, {
        duration: 1.2,
      });
    } else {
      // If coords not yet ready, set one-time pending center flag and start tracking
      pendingLocateCenterRef.current = true;
      userLocationService.startTracking();
    }
  }, [userLocState.coords]);

  return (
    <div id="metro-map-view" className="relative w-full h-[calc(100vh-125px)] overflow-hidden bg-slate-950">
      {/* Top Floating Frosted Search Bar */}
      <div className="absolute top-4 left-4 right-4 z-30 max-w-2xl mx-auto">
        <div
          className={`relative w-full backdrop-blur-2xl rounded-full flex items-center px-4 py-2.5 gap-3 transition-all ${
            isDark
              ? 'bg-slate-900/85 border border-white/20 shadow-[0_12px_40px_rgba(0,0,0,0.65),inset_0_1px_1px_rgba(255,255,255,0.25)] focus-within:border-purple-400/80 focus-within:shadow-[0_0_24px_rgba(176,0,255,0.35),inset_0_1px_1px_rgba(255,255,255,0.3)]'
              : 'bg-white/92 border border-slate-900/10 shadow-[0_10px_35px_rgba(31,38,135,0.12),inset_0_1px_1px_rgba(255,255,255,0.95)] focus-within:border-purple-500/80 focus-within:shadow-[0_0_20px_rgba(176,0,255,0.25),inset_0_1px_1px_rgba(255,255,255,0.95)]'
          }`}
        >
          <Search className={`w-4.5 h-4.5 stroke-[2.2] shrink-0 ${isDark ? 'text-purple-400' : 'text-purple-600'}`} />
          <input
            id="input-station-search"
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setIsSearching(true);
            }}
            onFocus={() => setIsSearching(true)}
            placeholder="Search station on map..."
            className={`w-full bg-transparent border-none outline-none font-semibold text-sm clean-input shadow-none focus:outline-none focus:ring-0 ${
              isDark ? 'text-white placeholder:text-slate-400' : 'text-slate-900 placeholder:text-slate-400'
            }`}
            style={{ background: 'transparent', border: 'none', boxShadow: 'none' }}
          />
          {searchQuery && (
            <button
              onClick={() => {
                setSearchQuery('');
                setIsSearching(false);
              }}
              className={`p-1 rounded-full transition-colors cursor-pointer ${
                isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Autocomplete Dropdown */}
        {isSearching && searchResults.length > 0 && (
          <div className="absolute top-14 left-0 right-0 glass-dropdown rounded-3xl shadow-[0_30px_90px_rgba(0,0,0,0.95)] border border-white/20 dark:border-white/20 light:border-slate-900/10 overflow-hidden max-h-64 overflow-y-auto divide-y divide-white/10 dark:divide-white/10 light:divide-slate-200 z-50 p-2">
            {searchResults.map((station) => {
              const isOp = isStationOperational(station.id);
              return (
                <button
                  key={station.id}
                  onClick={() => {
                    // Show station on the map instead of switching tabs
                    setSearchQuery('');
                    setIsSearching(false);
                    setFocusedStation(station);
                    if (mapInstanceRef.current) {
                      mapInstanceRef.current.flyTo([station.lat, station.lon], 15, { duration: 1.2 });
                    }
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-left flex items-center justify-between transition-colors group cursor-pointer ${
                    isOp
                      ? isDark ? 'hover:bg-white/10' : 'hover:bg-slate-100'
                      : isDark ? 'bg-slate-950/40 hover:bg-slate-900/60' : 'bg-slate-100/60 hover:bg-slate-200/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 border ${
                      isOp
                        ? isDark ? 'bg-purple-500/20 text-purple-300 border-purple-400/30' : 'bg-purple-100 text-purple-700 border-purple-300'
                        : isDark ? 'bg-slate-800 text-slate-400 border-white/10' : 'bg-slate-200 text-slate-500 border-slate-300'
                    }`}>
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div>
                      <div className={`font-bold text-sm flex items-center gap-2 ${
                        isDark ? 'text-white group-hover:text-purple-300' : 'text-slate-900 group-hover:text-purple-700'
                      }`}>
                        <span>{station.name}</span>
                        {!isOp && (
                          <span className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded border ${
                            isDark ? 'bg-slate-800 text-slate-400 border-white/10' : 'bg-slate-200 text-slate-600 border-slate-300'
                          }`}>
                            Not Operational
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 dark:text-slate-400 light:text-slate-500 font-kannada">{station.kannadaName}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {station.lines.map((l) => (
                      <span
                        key={l}
                        className="px-2 py-0.5 text-[10px] font-bold rounded text-white uppercase border border-white/20 shadow-xs"
                        style={{
                          backgroundColor: getLineColor(l, isDark),
                          opacity: LINES_CONFIG[l]?.status === 'operational' ? 1 : 0.5,
                        }}
                      >
                        {l}
                      </span>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Line Filter Chips Bar */}
      <div className="absolute top-20 left-4 right-4 z-20 flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
        <button
          onClick={() => setSelectedLineFilter('all')}
          style={{
            backgroundColor:
              selectedLineFilter === 'all'
                ? isDark
                  ? 'rgba(176, 0, 255, 0.4)'
                  : '#b000ff'
                : isDark
                ? 'rgba(15, 23, 42, 0.85)'
                : 'rgba(255, 255, 255, 0.92)',
            borderColor:
              selectedLineFilter === 'all'
                ? isDark
                  ? 'rgba(176, 0, 255, 0.8)'
                  : '#b000ff'
                : isDark
                ? 'rgba(255, 255, 255, 0.15)'
                : 'rgba(15, 23, 42, 0.12)',
            color: selectedLineFilter === 'all' ? '#ffffff' : isDark ? '#ffffff' : '#0f172a',
            boxShadow:
              selectedLineFilter === 'all'
                ? '0 0 16px rgba(176, 0, 255, 0.4)'
                : isDark
                ? '0 4px 20px rgba(0, 0, 0, 0.4), inset 0 1px 1px 0 rgba(255, 255, 255, 0.2)'
                : '0 4px 16px rgba(31, 38, 135, 0.08), inset 0 1px 1px 0 rgba(255, 255, 255, 0.95)',
          }}
          className="px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap shadow-md backdrop-blur-2xl transition-all cursor-pointer border flex items-center gap-1.5"
        >
          All Lines ({trains.length} Trains)
        </button>

        {allLines.map((line) => {
          const lineTrains = trains.filter((t) => t.lineId === line.id);
          const isSelected = selectedLineFilter === line.id;
          const dynamicColor = getLineColor(line.id, isDark);
          const isUpcoming = line.status === 'upcoming';

          return (
            <button
              key={line.id}
              onClick={() => setSelectedLineFilter(line.id as any)}
              style={{
                backgroundColor: isSelected
                  ? isDark
                    ? `${dynamicColor}35`
                    : `${dynamicColor}45`
                  : isDark
                  ? 'rgba(15, 23, 42, 0.85)'
                  : 'rgba(255, 255, 255, 0.92)',
                borderColor: isSelected
                  ? dynamicColor
                  : isDark
                  ? `${dynamicColor}60`
                  : `${dynamicColor}90`,
                color: isSelected
                  ? isDark
                    ? '#ffffff'
                    : '#0f172a'
                  : isDark
                  ? '#ffffff'
                  : '#0f172a',
                boxShadow: isSelected
                  ? `0 0 16px ${dynamicColor}50`
                  : isDark
                  ? '0 4px 20px rgba(0, 0, 0, 0.4), inset 0 1px 1px 0 rgba(255, 255, 255, 0.2)'
                  : '0 4px 16px rgba(31, 38, 135, 0.08), inset 0 1px 1px 0 rgba(255, 255, 255, 0.95)',
              }}
              className="px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap shadow-md backdrop-blur-2xl flex items-center gap-1.5 transition-all cursor-pointer border"
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{
                  backgroundColor: dynamicColor,
                  boxShadow: `0 0 8px ${dynamicColor}`,
                }}
              />
              <span>
                {line.name} {isUpcoming ? '(Upcoming)' : `(${lineTrains.length})`}
              </span>
            </button>
          );
        })}
      </div>


      {/* Floating Active Maintenance Alert Pill */}
      {settings.showMaintenanceOverlay && maintenanceZones.length > 0 && (

        <div className="absolute top-32 left-4 right-4 z-20 flex justify-center pointer-events-none">
          <button
            id="btn-maint-alert-pill"
            onClick={() => {
              const zone = maintenanceZones[0];
              setSelectedMaintZone(zone);
              if (mapInstanceRef.current && zone.badgePosition) {
                mapInstanceRef.current.flyTo(zone.badgePosition, 14, { duration: 1.2 });
              }
            }}
            className="pointer-events-auto max-w-lg w-full bg-amber-950/85 backdrop-blur-xl border border-amber-500/50 rounded-2xl px-3.5 py-2 shadow-2xl flex items-center justify-between gap-2.5 text-xs text-amber-200 transition-all hover:bg-amber-900/90 active:scale-98 cursor-pointer group"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping shrink-0" />
              <div className="flex items-center gap-1.5 truncate">
                <Wrench className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="font-extrabold text-white truncate">{maintenanceZones[0].title}:</span>
                <span className="text-amber-300 font-medium truncate">
                  {maintenanceZones[0].scheduleText} ({maintenanceZones[0].headwayText})
                </span>
              </div>
            </div>
            <span className="shrink-0 font-bold text-[10px] uppercase tracking-wider bg-amber-500/20 px-2 py-0.5 rounded-lg border border-amber-500/40 text-amber-300 group-hover:bg-amber-500 group-hover:text-slate-950 transition-colors">
              View Zone
            </span>
          </button>
        </div>
      )}


      {/* Leaflet Map Canvas Container */}
      <div ref={mapContainerRef} id="leaflet-map-canvas" className="w-full h-full z-10" />

      {/* Floating Station Spotlight Card (when searched and located on map) */}
      {focusedStation && (
        <div
          id="station-spotlight-card"
          className="absolute bottom-6 left-4 right-20 sm:right-auto sm:max-w-md z-30 bg-slate-900/95 backdrop-blur-2xl rounded-3xl p-4 shadow-[0_16px_50px_rgba(0,0,0,0.7)] border border-purple-500/50 animate-in slide-in-from-bottom-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-purple-500/20 border border-purple-500/40 text-purple-300 flex items-center justify-center shrink-0 shadow-inner">
                <MapPin className="w-5 h-5 animate-bounce" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-black uppercase tracking-wider text-purple-300 bg-purple-500/25 px-2 py-0.2 rounded-full border border-purple-400/40">
                    Station on Map
                  </span>
                  <span className="text-[10px] font-bold text-slate-400">
                    {focusedStation.kannadaName}
                  </span>
                </div>
                <h4 className="font-black text-base text-white truncate mt-0.5">
                  {focusedStation.name}
                </h4>
                <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                  {focusedStation.lines.map((l: string) => (
                    <span
                      key={l}
                      className="px-2 py-0.5 text-[10px] font-bold rounded-md text-white uppercase border border-white/20"
                      style={{ backgroundColor: getLineColor(l, settingsService.isDark()) }}
                    >
                      {LINES_CONFIG[l]?.name || `${l} Line`}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Dismiss Spotlight */}
            <button
              onClick={() => setFocusedStation(null)}
              className="p-1.5 rounded-full bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Action Buttons: Plan Trip & Open Full Station Page */}
          <div className="flex items-center gap-2 mt-3.5 pt-3 border-t border-white/10">
            {onPlanTripFromStation && isStationOperational(focusedStation.id) ? (
              <button
                id="btn-spotlight-plan"
                onClick={() => onPlanTripFromStation(focusedStation.id)}
                className="flex-1 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-lg shadow-purple-600/30 transition-all cursor-pointer"
              >
                <span>Plan Trip</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <div className="flex-1 py-2 px-3 rounded-xl bg-slate-800/80 border border-white/10 text-slate-400 text-xs font-bold flex items-center justify-center gap-1.5">
                <span>Not Operational (Under Construction)</span>
              </div>
            )}
            <button
              id="btn-spotlight-details"
              onClick={() => onSelectStation(focusedStation.id)}
              className="py-2 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-white/15 transition-colors cursor-pointer whitespace-nowrap"
            >
              Full Details
            </button>
          </div>
        </div>
      )}

      {/* Floating Nearest Station Card (shown when no station is currently spotlighted) */}
      {!focusedStation && userLocState.nearestStation && (
        <div
          id="nearest-station-floating-card"
          className="absolute bottom-6 left-4 right-20 sm:right-auto sm:max-w-md z-20 bg-slate-900/85 backdrop-blur-xl rounded-3xl p-3.5 sm:p-4 shadow-2xl border border-white/15 transition-all hover:border-white/25"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 border border-cyan-500/30 text-cyan-300 flex items-center justify-center shrink-0 shadow-inner">
                <MapPin className="w-5 h-5 animate-bounce" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-black uppercase tracking-wider text-cyan-400 bg-cyan-500/15 px-2 py-0.2 rounded-full border border-cyan-500/30">
                    Nearest Station
                  </span>
                  <span className="text-[10px] font-bold text-slate-400">
                    {userLocState.nearestStation.distanceText} • {userLocState.nearestStation.walkMinutes} min walk
                  </span>
                </div>
                <h4 className="font-extrabold text-sm sm:text-base text-white truncate mt-0.5">
                  {userLocState.nearestStation.stationName}
                </h4>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {onPlanTripFromStation && (
                <button
                  id="btn-plan-from-nearest"
                  onClick={() => onPlanTripFromStation(userLocState.nearestStation!.stationId)}
                  className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1 shadow-lg shadow-purple-600/30 transition-all cursor-pointer"
                  title="Plan trip starting here"
                >
                  <span>Plan</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                id="btn-view-nearest-station"
                onClick={() => onSelectStation(userLocState.nearestStation!.stationId)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-white/10 transition-colors cursor-pointer"
              >
                View
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Recenter / Locate User Button */}
      <button
        id="btn-locate-user"
        onClick={handleLocateMe}
        aria-label="Locate User"
        className={`absolute bottom-6 right-4 z-20 w-13 h-13 rounded-2xl backdrop-blur-xl shadow-2xl border flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
          userLocState.coords
            ? 'bg-cyan-950/80 text-cyan-300 border-cyan-500/50 shadow-[0_0_16px_rgba(6,182,212,0.4)]'
            : 'bg-slate-900/80 text-slate-200 hover:text-white hover:bg-slate-800/90 border-white/15'
        }`}
        title={userLocState.coords ? `Live Location: Near ${userLocState.nearestStation?.stationName || 'Bangalore'}` : 'Locate Me'}
      >
        {userLocState.status === 'requesting' ? (
          <Locate className="w-6 h-6 animate-spin text-cyan-400" />
        ) : userLocState.coords ? (
          <LocateFixed className="w-6 h-6 text-cyan-400 stroke-[2.4]" />
        ) : (
          <Crosshair className="w-6 h-6 stroke-[2.2]" />
        )}
      </button>

      {/* Floating Highlighted/Tracked Train HUD Bar on Live Map */}
      {selectedTrain && (
        <div
          id="tracked-train-floating-hud"
          className="fixed bottom-22 left-4 right-4 max-w-md mx-auto z-30 pointer-events-auto transition-all duration-300"
        >
          <div className="bg-slate-900/90 backdrop-blur-xl border-2 border-[#FF5722] rounded-2xl p-3.5 shadow-[0_10px_35px_rgba(255,87,34,0.35)] text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#FF5722] flex items-center justify-center shrink-0 shadow-md">
                <TrainIcon className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-[#FF5722] text-white tracking-wider flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
                    TRACKING
                  </span>
                  <span ref={trackedHudTrainIdRef} className="font-extrabold text-sm truncate">{selectedTrain.trainId}</span>
                </div>
                <div className="text-xs text-slate-300 truncate mt-0.5 flex items-center gap-1.5">
                  <span
                    className="inline-block w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: LINES_CONFIG[selectedTrain.lineId]?.color || '#a855f7' }}
                  />
                  <span ref={trackedHudStatusRef}>
                    {selectedTrain.status === 'at_station'
                      ? `At ${STATIONS[selectedTrain.currentStationId]?.name || selectedTrain.currentStationId}`
                      : selectedTrain.status === 'approaching'
                      ? `Approaching ${STATIONS[selectedTrain.nextStationId]?.name || selectedTrain.nextStationId}`
                      : `En route to ${STATIONS[selectedTrain.nextStationId]?.name || selectedTrain.nextStationId}`}
                  </span>
                  <span ref={trackedHudSpeedRef} className="text-slate-400 font-mono text-[11px]">
                    • {Math.round(selectedTrain.speedKmph || 0)} km/h
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => {
                  const cur = positionEngine.getInterpolatedTrain(selectedTrain.tripId || selectedTrain.trainId) || selectedTrain;
                  if (mapInstanceRef.current && cur) {
                    mapInstanceRef.current.flyTo(
                      [cur.lat, cur.lon],
                      Math.max(mapInstanceRef.current.getZoom(), 15),
                      { animate: true, duration: 0.8 }
                    );
                  }
                }}
                title="Center on Train"
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition active:scale-95 cursor-pointer"
              >
                <Crosshair className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  const cur = positionEngine.getInterpolatedTrain(selectedTrain.tripId || selectedTrain.trainId) || selectedTrain;
                  setModalTrain(cur);
                  setShowDetailModal(true);
                }}
                title="View Full Train Details"
                className="px-2.5 py-2 rounded-xl bg-[#FF5722] hover:bg-[#F4511E] text-white text-xs font-bold transition active:scale-95 cursor-pointer flex items-center gap-1"
              >
                <Info className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Details</span>
              </button>
              <button
                onClick={() => {
                  selectedTrainStore.clearSelection();
                  setSelectedTripId(null);
                  setShowDetailModal(false);
                }}
                title="Stop Tracking"
                className="p-2 rounded-xl bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white transition active:scale-95 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Train Quick Banner Modal */}
      {(modalTrain || selectedTrain) && showDetailModal && (
        <TrainDetailModal
          train={modalTrain || selectedTrain!}
          onClose={() => {
            setShowDetailModal(false);
            setModalTrain(null);
          }}
          onSelectStation={(stnId) => {
            setShowDetailModal(false);
            setModalTrain(null);
            onSelectStation(stnId);
          }}
        />
      )}

      {/* Maintenance Work Zone Modal */}
      {selectedMaintZone && (
        <div
          id="maint-zone-modal"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setSelectedMaintZone(null)}
        >
          <div
            className="bg-slate-900/95 border border-amber-500/40 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-4 relative text-white"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Close Button */}
            <button
              onClick={() => setSelectedMaintZone(null)}
              className="absolute top-4 right-4 p-2 rounded-full bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shrink-0 shadow-inner">
                <Wrench className="w-6 h-6 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/40">
                    Active Track Advisory
                  </span>
                  {(() => {
                    const lineCfg = LINES_CONFIG[selectedMaintZone.lineId] || { name: 'Metro Line' };
                    const lineColor = getLineColor(selectedMaintZone.lineId, settingsService.isDark());
                    return (
                      <span
                        className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border"
                        style={{
                          backgroundColor: `${lineColor}25`,
                          borderColor: `${lineColor}50`,
                          color: lineColor,
                        }}
                      >
                        {lineCfg.name}
                      </span>
                    );
                  })()}
                </div>
                <h3 className="text-lg font-extrabold text-white mt-1">
                  {selectedMaintZone.title}
                </h3>
              </div>
            </div>

            {/* Impact Details Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="bg-slate-950/70 p-3.5 rounded-2xl border border-white/10 space-y-1">
                <div className="flex items-center gap-1.5 text-xs text-slate-400 font-bold">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  <span>Scheduled Timing</span>
                </div>
                <div className="text-xs font-extrabold text-white">
                  {selectedMaintZone.scheduleText}
                </div>
              </div>

              <div className="bg-slate-950/70 p-3.5 rounded-2xl border border-white/10 space-y-1">
                <div className="flex items-center gap-1.5 text-xs text-slate-400 font-bold">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                  <span>Expected Headway</span>
                </div>
                <div className="text-xs font-extrabold text-amber-300">
                  {selectedMaintZone.headwayText}
                </div>
              </div>
            </div>

            {/* Description */}
            <div className="bg-amber-950/30 border border-amber-500/30 rounded-2xl p-3.5 text-xs text-amber-200 leading-relaxed">
              {selectedMaintZone.description}
            </div>

            {/* Affected Stations List */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Affected Corridor Segment
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {selectedMaintZone.stations.map((stnId, idx) => (
                  <React.Fragment key={stnId}>
                    <button
                      onClick={() => {
                        setSelectedMaintZone(null);
                        onSelectStation(stnId);
                      }}
                      className="px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 border border-white/10 transition-colors cursor-pointer"
                    >
                      {STATIONS[stnId]?.name.split(' (')[0] || stnId}
                    </button>
                    {idx < selectedMaintZone.stations.length - 1 && (
                      <span className="text-slate-500 font-bold">⇄</span>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                onClick={() => setSelectedMaintZone(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                Dismiss
              </button>
              {onPlanTripFromStation && (
                <button
                  onClick={() => {
                    const stn = selectedMaintZone.stations[0];
                    setSelectedMaintZone(null);
                    onPlanTripFromStation(stn);
                  }}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-purple-600/30 transition-all cursor-pointer"
                >
                  <span>Plan Route</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};


