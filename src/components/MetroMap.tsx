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
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { TrainPosition, LineId, UserLocationState, AppSettings } from '../types';

// Register bundled MapLibre web worker globally to ensure vector tile decoding in Android WebView
if (typeof window !== 'undefined') {
  maplibregl.setWorkerUrl(workerUrl);
}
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

const VECTOR_STYLES = {
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
  light: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
};

// Generates a smooth circular polygon for user accuracy radius
function createGeoJsonCircle(center: [number, number], radiusInMeters: number, points: number = 32): GeoJSON.Feature<GeoJSON.Polygon> {
  const coords: [number, number][] = [];
  const km = radiusInMeters / 1000;
  const distanceX = km / (111.32 * Math.cos((center[1] * Math.PI) / 180));
  const distanceY = km / 110.574;

  for (let i = 0; i < points; i++) {
    const theta = (i / points) * (2 * Math.PI);
    const x = distanceX * Math.cos(theta);
    const y = distanceY * Math.sin(theta);
    coords.push([center[0] + x, center[1] + y]);
  }
  coords.push(coords[0]);

  return {
    type: 'Feature',
    geometry: {
      type: 'Polygon',
      coordinates: [coords],
    },
    properties: {},
  };
}

export const MetroMap: React.FC<MetroMapProps> = ({
  onSelectStation,
  onPlanTripFromStation,
  selectedStationId,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<maplibregl.Map | null>(null);
  const isMapLoadedRef = useRef<boolean>(false);

  // Markers stored by unique ID
  const stationMarkersRef = useRef<{ [key: string]: maplibregl.Marker }>({});
  const stationMarkerMetaRef = useRef<{ [key: string]: string }>({});
  const trainMarkersRef = useRef<{ [key: string]: maplibregl.Marker }>({});
  const markerMetaRef = useRef<{ [key: string]: string }>({});
  const maintMarkersRef = useRef<{ [key: string]: maplibregl.Marker }>({});
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);

  const lastStateSyncTimeRef = useRef<number>(0);
  const pendingLocateCenterRef = useRef<boolean>(false);

  // Direct DOM refs for zero-latency, zero-flicker HUD in-place updates
  const trackedHudStatusRef = useRef<HTMLSpanElement>(null);
  const trackedHudSpeedRef = useRef<HTMLSpanElement>(null);
  const trackedHudTrainIdRef = useRef<HTMLSpanElement>(null);

  const [isZoomedIn, setIsZoomedIn] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [focusedStation, setFocusedStation] = useState<any | null>(null);
  const [selectedLineFilter, setSelectedLineFilter] = useState<LineId | 'all'>('all');
  const [trains, setTrains] = useState<TrainPosition[]>([]);
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [modalTrain, setModalTrain] = useState<TrainPosition | null>(null);
  const [showDetailModal, setShowDetailModal] = useState<boolean>(false);

  const targetTripId = selectedTripId || selectedTrainStore.getSelectedTripId();
  const targetTrainId = selectedTrainStore.getSelectedTrainId();

  const selectedTrain = useMemo(() => {
    if (!targetTripId && !targetTrainId) return null;
    return positionEngine.getInterpolatedTrain(targetTripId || targetTrainId || '');
  }, [targetTripId, targetTrainId, trains]);

  const [allLines, setAllLines] = useState(getAllLines(settingsService.isDark()));
  const [settings, setSettings] = useState<AppSettings>(settingsService.getSettings());
  const [isDark, setIsDark] = useState<boolean>(settingsService.isDark());
  const [maintenanceZones, setMaintenanceZones] = useState<MaintenanceWorkZone[]>(
    liveAlertsService.getActiveMaintenanceZones()
  );
  const [selectedMaintZone, setSelectedMaintZone] = useState<MaintenanceWorkZone | null>(null);

  // User Live Location State
  const [userLocState, setUserLocState] = useState<UserLocationState>(userLocationService.getState());

  const effectiveNearest = useMemo(() => {
    if (userLocState.nearestStation) return userLocState.nearestStation;
    if (userLocState.coords) {
      return userLocationService.calculateNearestStation(userLocState.coords.lat, userLocState.coords.lon);
    }
    return userLocationService.calculateNearestStation(12.9756, 77.5728);
  }, [userLocState.nearestStation, userLocState.coords]);

  // Subscribe to live user location, alerts, line registry, and settings updates
  // (GPS lifecycle is owned by App.tsx so tracking persists across tab switches)
  useEffect(() => {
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

  // Helper to construct GeoJSON FeatureCollection for all metro track corridors
  const buildTrackGeoJson = useCallback((lines: typeof allLines, lineFilter: LineId | 'all', dark: boolean): GeoJSON.FeatureCollection => {
    const features: GeoJSON.Feature[] = [];

    lines.forEach((line) => {
      if (lineFilter !== 'all' && line.id !== lineFilter) {
        return;
      }

      const rawPoints = getLinePolyline(line.id);
      if (rawPoints.length < 2) return;

      // Leaflet was [lat, lon]; GeoJSON / MapLibre requires [lon, lat]
      const coordinates = rawPoints.map(([lat, lon]) => [lon, lat]);
      const activeColor = getLineColor(line.id, dark);
      const isUpcoming = line.status === 'upcoming';

      // 1. Casing Feature (outer halo / border)
      features.push({
        type: 'Feature',
        properties: {
          lineId: line.id,
          layerType: 'casing',
          color: dark ? activeColor : '#ffffff',
          width: dark ? (isUpcoming ? 7 : 8) : (isUpcoming ? 9 : 10),
          opacity: dark ? (isUpcoming ? 0.28 : 0.35) : (isUpcoming ? 0.85 : 0.95),
          isUpcoming,
        },
        geometry: {
          type: 'LineString',
          coordinates,
        },
      });

      // 2. Core Metro Track Line
      features.push({
        type: 'Feature',
        properties: {
          lineId: line.id,
          layerType: 'core',
          color: activeColor,
          width: dark ? (isUpcoming ? 4 : 4.5) : (isUpcoming ? 5 : 6),
          opacity: isUpcoming ? 0.92 : 1,
          isUpcoming,
        },
        geometry: {
          type: 'LineString',
          coordinates,
        },
      });
    });

    return {
      type: 'FeatureCollection',
      features,
    };
  }, []);

  // Helper to construct GeoJSON for Maintenance Work Zones
  const buildMaintGeoJson = useCallback((zones: MaintenanceWorkZone[], lineFilter: LineId | 'all', show: boolean): GeoJSON.FeatureCollection => {
    if (!show) {
      return { type: 'FeatureCollection', features: [] };
    }

    const features: GeoJSON.Feature[] = [];
    zones.forEach((zone) => {
      if (lineFilter !== 'all' && zone.lineId !== lineFilter) {
        return;
      }

      const coords = zone.stations
        .map((id) => STATIONS[id])
        .filter(Boolean)
        .map((s) => [s.lon, s.lat]);

      if (coords.length < 2) return;

      features.push({
        type: 'Feature',
        properties: {
          zoneId: zone.id,
          title: zone.title,
          lineId: zone.lineId,
        },
        geometry: {
          type: 'LineString',
          coordinates: coords,
        },
      });
    });

    return {
      type: 'FeatureCollection',
      features,
    };
  }, []);

  // Sync / Add GPU-accelerated GeoJSON layers into MapLibre style
  const syncMapLayers = useCallback(() => {
    const map = mapInstanceRef.current;
    if (!map || !isMapLoadedRef.current) return;

    const dark = settingsService.isDark();
    const trackData = buildTrackGeoJson(allLines, selectedLineFilter, dark);
    const maintData = buildMaintGeoJson(maintenanceZones, selectedLineFilter, settings.showMaintenanceOverlay);

    // 1. Track Source & Layers
    const trackSource = map.getSource('metro-tracks-source') as maplibregl.GeoJSONSource | undefined;
    if (trackSource) {
      trackSource.setData(trackData);
    } else {
      map.addSource('metro-tracks-source', {
        type: 'geojson',
        data: trackData,
      });

      // Casing Layer (Glow / Border)
      map.addLayer({
        id: 'metro-tracks-casing',
        type: 'line',
        source: 'metro-tracks-source',
        filter: ['==', ['get', 'layerType'], 'casing'],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['get', 'width'],
          'line-opacity': ['get', 'opacity'],
        },
      });

      // Core Track Line Layers (split into solid & dashed for 100% Android WebView/MapLibre compatibility)
      map.addLayer({
        id: 'metro-tracks-core-solid',
        type: 'line',
        source: 'metro-tracks-source',
        filter: ['all', ['==', ['get', 'layerType'], 'core'], ['!', ['get', 'isUpcoming']]],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['get', 'width'],
          'line-opacity': ['get', 'opacity'],
        },
      });

      map.addLayer({
        id: 'metro-tracks-core-dashed',
        type: 'line',
        source: 'metro-tracks-source',
        filter: ['all', ['==', ['get', 'layerType'], 'core'], ['get', 'isUpcoming']],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['get', 'width'],
          'line-opacity': ['get', 'opacity'],
          'line-dasharray': [2.5, 1.5],
        },
      });
    }

    // 2. Maintenance Work Zones Layer
    const maintSource = map.getSource('maint-zones-source') as maplibregl.GeoJSONSource | undefined;
    if (maintSource) {
      maintSource.setData(maintData);
    } else {
      map.addSource('maint-zones-source', {
        type: 'geojson',
        data: maintData,
      });

      map.addLayer({
        id: 'maint-zones-line',
        type: 'line',
        source: 'maint-zones-source',
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#f59e0b',
          'line-width': 7,
          'line-opacity': 0.85,
          'line-dasharray': [2, 2],
        },
      });
    }
  }, [allLines, selectedLineFilter, maintenanceZones, settings.showMaintenanceOverlay, buildTrackGeoJson, buildMaintGeoJson]);

  const syncMapLayersRef = useRef<() => void>(syncMapLayers);
  syncMapLayersRef.current = syncMapLayers;

  // Helper to get clean display name for interchange stations
  const getInterchangeDisplayName = useCallback((stationId: string, originalName: string): string => {
    if (stationId === 'majestic' || stationId === 'kempegowda_majestic') return 'Majestic Interchange';
    if (stationId === 'rv_road') return 'RV Road';
    if (stationId === 'jayadeva_hospital') return 'Jayadeva Hospital';
    if (stationId === 'central_silk_board') return 'Central Silk Board';
    if (stationId === 'mg_road') return 'MG Road';
    if (stationId === 'kr_pura') return 'KR Pura';
    if (stationId === 'nagawara') return 'Nagawara';
    if (stationId === 'hebbal') return 'Hebbal';
    if (stationId === 'yeshwantpur') return 'Yeshwantpur';
    if (stationId === 'cantonment') return 'Cantonment';
    if (stationId === 'kranthiveera_sangolli_rayanna') return 'KSR Railway Station';
    return originalName.split(' (')[0];
  }, []);

  // Dynamically compute all important station IDs (all line termini & interchange stations)
  const { terminiIds, interchangeIds } = useMemo(() => {
    const tIds = new Set<string>();
    const iIds = new Set<string>();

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

    // Count how many lines each station appears in across LINES_CONFIG
    const stationCountAcrossLines: Record<string, number> = {};
    Object.values(LINES_CONFIG).forEach((line) => {
      if (line.stations) {
        new Set(line.stations).forEach((stnId) => {
          stationCountAcrossLines[stnId] = (stationCountAcrossLines[stnId] || 0) + 1;
        });
      }
    });

    const knownInterchanges = new Set([
      'majestic',
      'kempegowda_majestic',
      'rv_road',
      'jayadeva_hospital',
      'central_silk_board',
      'mg_road',
      'kr_pura',
      'nagawara',
      'hebbal',
      'yeshwantpur',
      'cantonment',
      'kranthiveera_sangolli_rayanna',
    ]);

    Object.values(STATIONS).forEach((station) => {
      const isMultiLine = (station.lines && station.lines.length > 1) || ((stationCountAcrossLines[station.id] || 0) > 1);
      if (station.isInterchange || isMultiLine || knownInterchanges.has(station.id)) {
        iIds.add(station.id);
      }
    });

    return { terminiIds: tIds, interchangeIds: iIds };
  }, []);

  // Synchronize Station Markers on MapLibre instance
  const syncStationMarkers = useCallback(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const dark = settingsService.isDark();
    const canvasContainer = map.getCanvasContainer();

    // Determine active stations based on current line filter
    const activeStationIds = new Set<string>();
    Object.values(STATIONS).forEach((station) => {
      if (selectedLineFilter === 'all' || station.lines.includes(selectedLineFilter)) {
        activeStationIds.add(station.id);
      }
    });

    // Remove stations filtered out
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

      // When zoomed out: every intersection station (and termini/selected) shows its name badge.
      // When zoomed in: ALL other station names are also shown!
      const showLabel = isImportant || isZoomedIn || isSelected;
      const primaryLineColor = getLineColor(station.lines[0] || 'purple', dark);
      const cleanName = station.name.split(' (')[0];
      const displayName = isInterchange ? getInterchangeDisplayName(station.id, cleanName) : cleanName;

      const metaKey = `${displayName}_${showLabel}_${isSelected}_${dark}_${primaryLineColor}_${isMajestic}_${isInterchange}_${isTerminus}`;

      const existingMarker = stationMarkersRef.current[station.id];
      const isAttachedToCurrentMap = existingMarker && canvasContainer.contains(existingMarker.getElement());

      if (isAttachedToCurrentMap && stationMarkerMetaRef.current[station.id] === metaKey) {
        return;
      }

      let markerHtml = '';
      const dotBg = dark ? 'bg-slate-900' : 'bg-white';
      const labelCardStyle = dark
        ? 'bg-slate-900/95 text-white border-white/20 shadow-xl'
        : 'bg-white/95 text-slate-900 border-slate-300 shadow-lg';

      if (isMajestic) {
        markerHtml = `
          <div class="relative flex items-center justify-center cursor-pointer group transition-transform hover:scale-110 active:scale-95 station-pin-majestic" id="marker-station-${station.id}">
            <div class="relative w-7 h-7 rounded-full bg-gradient-to-tr from-purple-600 via-amber-500 to-emerald-500 p-[3px] shadow-[0_0_20px_rgba(245,158,11,0.8)]">
              <div class="w-full h-full rounded-full ${dotBg} border-2 border-white flex items-center justify-center">
                <div class="w-2.5 h-2.5 rounded-full bg-amber-400"></div>
              </div>
            </div>
            <div class="absolute top-full mt-1.5 left-1/2 -translate-x-1/2 bg-slate-900/95 backdrop-blur-md text-amber-300 border border-amber-400/60 font-black text-[10.5px] px-2.5 py-0.5 rounded-lg shadow-xl tracking-tight whitespace-nowrap flex items-center gap-1 z-10 pointer-events-auto">
              <span class="text-amber-400 font-bold">★</span>
              <span>Majestic Interchange</span>
            </div>
          </div>
        `;
      } else if (isInterchange) {
        markerHtml = `
          <div class="relative flex items-center justify-center cursor-pointer group transition-transform hover:scale-110 active:scale-95 station-pin-interchange" id="marker-station-${station.id}">
            <div class="relative w-[22px] h-[22px] rounded-full ${dotBg} border-[2.5px] border-white ring-2 ring-amber-500 shadow-[0_0_12px_rgba(245,158,11,0.6)] flex items-center justify-center">
              <div class="w-2 h-2 rounded-full bg-amber-500"></div>
            </div>
            <div class="absolute top-full mt-1.5 left-1/2 -translate-x-1/2 ${labelCardStyle} backdrop-blur-md font-extrabold text-[10px] px-2 py-0.5 rounded-lg shadow-lg border border-amber-500/60 tracking-tight whitespace-nowrap flex items-center gap-1 z-10 pointer-events-auto">
              <span class="text-amber-500 font-bold">⇄</span>
              <span>${displayName}</span>
            </div>
          </div>
        `;
      } else if (isTerminus) {
        markerHtml = `
          <div class="relative flex items-center justify-center cursor-pointer group transition-transform hover:scale-110 active:scale-95" id="marker-station-${station.id}">
            <div class="w-5 h-5 rounded-full ${dotBg} border-[3px] shadow-[0_0_12px_rgba(0,0,0,0.25)] flex items-center justify-center" style="border-color: ${primaryLineColor}">
              <div class="w-2 h-2 rounded-full" style="background-color: ${primaryLineColor}"></div>
            </div>
            <div class="absolute top-full mt-1.5 left-1/2 -translate-x-1/2 ${labelCardStyle} backdrop-blur-md font-bold text-[10px] px-2 py-0.5 rounded-lg shadow-lg border tracking-tight whitespace-nowrap flex items-center gap-1 z-10 pointer-events-auto">
              <span class="w-1.5 h-1.5 rounded-full" style="background-color: ${primaryLineColor}"></span>
              <span>${cleanName}</span>
            </div>
          </div>
        `;
      } else if (isSelected) {
        markerHtml = `
          <div class="relative flex items-center justify-center cursor-pointer group transition-transform scale-110" id="marker-station-${station.id}">
            <div class="relative w-6 h-6 rounded-full bg-[#7E22CE] border-[2.5px] border-white ring-4 ring-[#7E22CE]/50 shadow-[0_0_18px_rgba(126,34,206,0.9)] flex items-center justify-center">
              <div class="w-2 h-2 rounded-full bg-white"></div>
            </div>
            <div class="absolute top-full mt-1.5 left-1/2 -translate-x-1/2 ${labelCardStyle} backdrop-blur-md font-black text-[10px] px-2.5 py-0.5 rounded-lg shadow-xl border border-purple-500/50 tracking-tight whitespace-nowrap z-10 pointer-events-auto">
              ${cleanName}
            </div>
          </div>
        `;
      } else if (showLabel) {
        markerHtml = `
          <div class="relative flex items-center justify-center cursor-pointer group transition-transform hover:scale-110 active:scale-95" id="marker-station-${station.id}">
            <div class="w-4 h-4 rounded-full ${dotBg} border-[2px] shadow-sm flex items-center justify-center" style="border-color: ${primaryLineColor}">
              <div class="w-1.5 h-1.5 rounded-full" style="background-color: ${primaryLineColor}"></div>
            </div>
            <div class="absolute top-full mt-1.5 left-1/2 -translate-x-1/2 ${labelCardStyle} backdrop-blur-md font-semibold text-[9.5px] px-2 py-0.5 rounded-lg shadow-md border tracking-tight whitespace-nowrap transition-all z-10 pointer-events-auto">
              ${cleanName}
            </div>
          </div>
        `;
      } else {
        markerHtml = `
          <div class="relative flex items-center justify-center">
            <div class="w-3.5 h-3.5 rounded-full ${dotBg} border-[2.5px] shadow-sm hover:scale-130 transition-transform cursor-pointer" style="border-color: ${primaryLineColor}" id="marker-station-${station.id}" title="${cleanName}"></div>
          </div>
        `;
      }

      if (isAttachedToCurrentMap) {
        existingMarker.setLngLat([station.lon, station.lat]);
        const el = existingMarker.getElement();
        el.className = `custom-station-pin ${isMajestic ? 'station-pin-majestic' : isInterchange ? 'station-pin-interchange' : ''}`;
        el.innerHTML = markerHtml;
        stationMarkerMetaRef.current[station.id] = metaKey;
      } else {
        if (existingMarker) {
          existingMarker.remove();
        }
        const el = document.createElement('div');
        el.className = `custom-station-pin ${isMajestic ? 'station-pin-majestic' : isInterchange ? 'station-pin-interchange' : ''}`;
        el.innerHTML = markerHtml;
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          onSelectStation(station.id);
        });

        const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat([station.lon, station.lat])
          .addTo(map);

        stationMarkersRef.current[station.id] = marker;
        stationMarkerMetaRef.current[station.id] = metaKey;
      }
    });
  }, [selectedLineFilter, selectedStationId, focusedStation, onSelectStation, isZoomedIn, terminiIds, interchangeIds, getInterchangeDisplayName]);

  const syncStationMarkersRef = useRef<() => void>(syncStationMarkers);
  syncStationMarkersRef.current = syncStationMarkers;

  const syncUserLocationRef = useRef<() => void>(() => {});

  const activeStyleUrlRef = useRef<string>(
    settingsService.isDark() ? VECTOR_STYLES.dark : VECTOR_STYLES.light
  );
  const mapMountCountRef = useRef<number>(0);

  // Initialize MapLibre GL Map (Runs STRICTLY ONCE on mount — Trigger 1 Fix)
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    mapMountCountRef.current += 1;
    console.log(`[MetroMap] MOUNT - Initializing MapLibre WebGL instance once (mount count: ${mapMountCountRef.current})`);

    const initialIsDark = settingsService.isDark();
    const initialStyleUrl = initialIsDark ? VECTOR_STYLES.dark : VECTOR_STYLES.light;
    activeStyleUrlRef.current = initialStyleUrl;

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: initialStyleUrl,
      center: [77.5946, 12.9716], // Bangalore Center [lng, lat]
      zoom: 12,
      minZoom: 10,
      maxZoom: 18,
      maxBounds: [
        [77.20, 12.65], // Southwest coordinates [lng, lat]
        [77.95, 13.30], // Northeast coordinates [lng, lat]
      ],
      attributionControl: false,
    });

    map.on('zoom', () => {
      const zoom = map.getZoom();
      const zoomedIn = zoom >= 12.8;
      setIsZoomedIn((prev) => (prev !== zoomedIn ? zoomedIn : prev));
    });

    map.on('dragstart', () => {
      pendingLocateCenterRef.current = false;
      userLocationService.toggleFollowMode(false);
    });

    map.on('load', () => {
      isMapLoadedRef.current = true;
      syncMapLayersRef.current();
      syncStationMarkersRef.current();
    });

    map.on('style.load', () => {
      syncMapLayersRef.current();
      syncStationMarkersRef.current();
      syncUserLocationRef.current();
    });

    // Concise, development-safe diagnostic logging
    map.on('error', (e) => {
      console.error('[MetroMap WebGL Error]', e.error || e);
    });

    map.on('styledata', (e) => {
      if (e.dataType === 'style' || e.dataType === 'source') {
        console.log(`[MetroMap styledata] dataType=${e.dataType}, styleLoaded=${map.isStyleLoaded()}`);
      }
    });

    const canvas = map.getCanvas();
    const handleContextLost = (e: Event) => {
      console.warn('[MetroMap WebGL Context Lost]', e);
    };
    const handleContextRestored = () => {
      console.log('[MetroMap WebGL Context Restored]');
    };
    canvas?.addEventListener('webglcontextlost', handleContextLost);
    canvas?.addEventListener('webglcontextrestored', handleContextRestored);

    // ResizeObserver prevents container height collapse (Trigger 3 Fix)
    const resizeObserver = new ResizeObserver(() => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.resize();
      }
    });
    if (mapContainerRef.current) {
      resizeObserver.observe(mapContainerRef.current);
    }

    mapInstanceRef.current = map;
    if (typeof window !== 'undefined') {
      (window as any).__mapInstance = map;
    }

    return () => {
      if (typeof window !== 'undefined') {
        delete (window as any).__mapInstance;
      }
      console.log(`[MetroMap] UNMOUNT - Cleaning up MapLibre WebGL instance (mount count was: ${mapMountCountRef.current})`);
      isMapLoadedRef.current = false;
      resizeObserver.disconnect();
      canvas?.removeEventListener('webglcontextlost', handleContextLost);
      canvas?.removeEventListener('webglcontextrestored', handleContextRestored);

      // Clean up station markers
      Object.values(stationMarkersRef.current).forEach((m: any) => m?.remove());
      stationMarkersRef.current = {};
      stationMarkerMetaRef.current = {};

      // Clean up train markers
      Object.values(trainMarkersRef.current).forEach((m: any) => m?.remove());
      trainMarkersRef.current = {};
      markerMetaRef.current = {};

      // Clean up maint markers
      Object.values(maintMarkersRef.current).forEach((m: any) => m?.remove());
      maintMarkersRef.current = {};

      map.remove();
      mapInstanceRef.current = null;
    };
  }, []); // Strictly empty dependency array — never recreates canvas during zoom or filter changes

  // Theme Change (Dark Mode / Light Mode) — Trigger 2 Fix: ONLY fires on genuine theme toggles
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const targetStyle = isDark ? VECTOR_STYLES.dark : VECTOR_STYLES.light;
    if (activeStyleUrlRef.current === targetStyle) {
      // PREVENT redundant style reload! Only call map.setStyle on genuine theme toggles
      return;
    }

    console.log(`[MetroMap] Intentional Theme Change -> Calling map.setStyle('${targetStyle}')`);
    activeStyleUrlRef.current = targetStyle;
    map.setStyle(targetStyle);
  }, [isDark]);

  // Sync Layers whenever dependencies change (without touching the Map instance or setStyle)
  useEffect(() => {
    syncMapLayers();
  }, [syncMapLayers]);


  // Sync Maintenance Zone Warning Badge Markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // Clear previous warning markers
    Object.values(maintMarkersRef.current).forEach((m: any) => m.remove());
    maintMarkersRef.current = {};

    if (settings.showMaintenanceOverlay) {
      maintenanceZones.forEach((zone) => {
        if (selectedLineFilter !== 'all' && zone.lineId !== selectedLineFilter) {
          return;
        }

        const coords = zone.stations
          .map((id) => STATIONS[id])
          .filter(Boolean)
          .map((s) => [s.lon, s.lat]);

        if (coords.length < 2) return;

        const midIdx = Math.floor(coords.length / 2);
        const midCoord = coords[midIdx] as [number, number];

        const el = document.createElement('div');
        el.className = 'cursor-pointer group flex items-center justify-center';
        el.innerHTML = `
          <div class="relative w-7 h-7 rounded-xl bg-amber-500/90 text-slate-950 flex items-center justify-center shadow-lg border-2 border-white animate-bounce">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/>
              <line x1="12" y1="9" x2="12" y2="13"/>
              <line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
          </div>
        `;

        el.addEventListener('click', () => {
          setSelectedMaintZone(zone);
        });

        const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat(midCoord)
          .addTo(map);

        maintMarkersRef.current[zone.id] = marker;
      });
    }
  }, [selectedLineFilter, maintenanceZones, settings.showMaintenanceOverlay]);

  // Render & Update Station Markers
  useEffect(() => {
    syncStationMarkers();
  }, [syncStationMarkers]);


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
          mapInstanceRef.current.flyTo({
            center: [activeTrain.lon, activeTrain.lat],
            zoom: Math.max(mapInstanceRef.current.getZoom(), 15),
            duration: 900,
          });
        }
      }
    };

    handleTrainSelection();
    const unsub = selectedTrainStore.subscribe(handleTrainSelection);
    return unsub;
  }, []);

  // Helper to generate Train Marker HTML (with Brown highlight and zero pulsing halo)
  const getTrainMarkerHtml = (
    train: TrainPosition,
    line: any,
    isExactRiderGps: boolean,
    hasActiveRiderSharing: boolean,
    isSelected: boolean,
    isPlanSelected: boolean,
    dark: boolean
  ) => {
    let capsuleStyle = '';
    let capsuleClass = 'w-8 h-8 rounded-full flex items-center justify-center transition-all ';

    if (isSelected) {
      // Solid rich brown styling without pulse/halo
      capsuleClass += 'border-[3px] border-white ring-4 ring-[#8B4513]/90';
      capsuleStyle = 'background-color: #8B4513; color: #ffffff; box-shadow: 0 0 16px rgba(139,69,19,0.7);';
    } else if (isExactRiderGps) {
      capsuleClass += 'border-[2.5px] border-emerald-400 ring-4 ring-emerald-500/40';
      capsuleStyle = dark
        ? 'background-color: rgba(15,23,42,0.95); color: #6ee7b7; box-shadow: 0 0 16px rgba(52,211,153,0.9);'
        : 'background-color: #059669; color: #ffffff; box-shadow: 0 3px 12px rgba(5,150,105,0.4);';
    } else if (!dark) {
      if (train.lineId === 'yellow') {
        capsuleClass += 'border-[2.5px] border-white';
        capsuleStyle = 'background-color: #FFCC00; color: #0f172a; box-shadow: 0 3px 10px rgba(0,0,0,0.3);';
      } else if (train.lineId === 'green') {
        capsuleClass += 'border-[2.5px] border-white';
        capsuleStyle = 'background-color: #047857; color: #ffffff; box-shadow: 0 3px 10px rgba(0,0,0,0.3);';
      } else if (train.lineId === 'purple') {
        capsuleClass += 'border-[2.5px] border-white';
        capsuleStyle = 'background-color: #7E22CE; color: #ffffff; box-shadow: 0 3px 10px rgba(0,0,0,0.3);';
      } else {
        const bgCol = getLineColor(train.lineId, false);
        capsuleClass += 'border-[2.5px] border-white';
        capsuleStyle = `background-color: ${bgCol}; color: #ffffff; box-shadow: 0 3px 10px rgba(0,0,0,0.3);`;
      }
    } else {
      const darkLineColor = getLineColor(train.lineId, true);
      capsuleClass += hasActiveRiderSharing
        ? 'border-2 ring-2 ring-emerald-400/70 bg-slate-900/95 backdrop-blur-md'
        : 'border-2 bg-slate-900/95 backdrop-blur-md';
      capsuleStyle = `border-color: ${darkLineColor}; color: ${darkLineColor}; box-shadow: 0 0 12px ${darkLineColor}66;`;
    }

    return `
      <div class="relative flex items-center justify-center cursor-pointer group transition-transform ${isSelected ? 'scale-125' : 'hover:scale-110 active:scale-95'}" id="train-marker-${train.trainId}">
        ${
          isSelected
            ? `
              <!-- Floating Tracked Train Badge in Distinct Brown (No Pulsing Halo) -->
              <span class="absolute -top-6 z-40 px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-[#8B4513] text-white tracked-train-badge border-2 border-white flex items-center gap-1.5 whitespace-nowrap">
                <span class="w-1.5 h-1.5 rounded-full bg-white"></span>
                ${isPlanSelected ? `TRACKING • ${train.trainId}` : `TRAIN ${train.trainId}`}
              </span>
            `
            : isExactRiderGps
            ? `
              <span class="absolute w-12 h-12 rounded-full bg-emerald-400/25 animate-ping pointer-events-none"></span>
              <span class="absolute w-10 h-10 rounded-full bg-emerald-500/20 animate-pulse pointer-events-none"></span>
              <span class="absolute -top-4 z-30 px-1.5 py-0.2 rounded-full text-[8px] font-black uppercase tracking-wider bg-emerald-400 text-slate-950 shadow-[0_0_10px_rgba(52,211,153,0.8)] border border-white flex items-center gap-1 whitespace-nowrap">
                <span class="w-1.5 h-1.5 rounded-full bg-slate-950 animate-pulse"></span>
                EXACT GPS
              </span>
            `
            : hasActiveRiderSharing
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

  // 60fps Smooth Train Position Interpolation Loop
  useEffect(() => {
    let animationFrameId: number;

    const updateTrainsLoop = (currentTime: number) => {
      if (typeof document !== 'undefined' && document.hidden) {
        return;
      }

      const activeTrains = positionEngine.getActiveTrains();

      // Throttle React state update so React doesn't re-render heavily
      if (currentTime - lastStateSyncTimeRef.current > 4000) {
        lastStateSyncTimeRef.current = currentTime;
        setTrains(activeTrains);
      }

      const storeTripId = selectedTrainStore.getSelectedTripId();
      const storeTrainId = selectedTrainStore.getSelectedTrainId();
      const isPlanTrackingNow = selectedTrainStore.getSource() === 'plan';
      const activeTargetTripId = selectedTripId || storeTripId;
      const activeTargetTrainId = storeTrainId;
      const curSelectedTrip = isPlanTrackingNow ? activeTargetTripId : null;
      const curSelectedTrain = isPlanTrackingNow ? activeTargetTrainId : null;

      // Real-time In-Place HUD Synchronization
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
        const isMapZooming = map.isZooming();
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
          // Green sharing dot is STRICTLY bound to verified rider sharing on this specific trip.
          // GTFS-RT updates must NEVER trigger the green dot or radar indicator.
          const hasActiveRiderSharing = isExactRiderGps;
          const isSelected = Boolean(
            (activeTargetTripId && train.tripId === activeTargetTripId) ||
            (activeTargetTrainId && train.trainId === activeTargetTrainId)
          );
          const isPlanSelected = isSelected && selectedTrainStore.getSource() === 'plan';
          const dark = settingsService.isDark();
          const activeTrainColor = getLineColor(train.lineId, dark);
          const metaKey = `${isSelected}_${isPlanSelected}_${isExactRiderGps}_${hasActiveRiderSharing}_${activeTrainColor}_${settings.theme}_${dark}`;

          const existingMarker = trainMarkersRef.current[train.tripId];

          if (existingMarker) {
            // Update geographic position directly on GPU
            existingMarker.setLngLat([train.lon, train.lat]);

            // During active zoom gestures, skip innerHTML re-renders (Trigger 4 Fix: eliminates DOM marker thrashing)
            if (!isMapZooming && markerMetaRef.current[train.tripId] !== metaKey) {
              const el = existingMarker.getElement();
              el.innerHTML = getTrainMarkerHtml(train, line, isExactRiderGps, hasActiveRiderSharing, isSelected, isPlanSelected, dark);
              markerMetaRef.current[train.tripId] = metaKey;
            }
          } else {
            const el = document.createElement('div');
            el.className = 'custom-train-marker';
            el.innerHTML = getTrainMarkerHtml(train, line, isExactRiderGps, hasActiveRiderSharing, isSelected, isPlanSelected, dark);
            const clickedTripId = train.tripId;
            const clickedTrainId = train.trainId;
            el.addEventListener('click', () => {
              const liveTrain = positionEngine.getInterpolatedTrain(clickedTripId) || train;
              selectedTrainStore.setSelectedTrip(clickedTripId, 'map', clickedTrainId);
              setSelectedTripId(clickedTripId);
              setModalTrain(liveTrain);
              setShowDetailModal(true);
            });

            const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
              .setLngLat([train.lon, train.lat])
              .addTo(map);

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

  // User Location Marker & Accuracy Layer sync (also invoked on style.load after theme switches)
  const syncUserLocation = useCallback(() => {
    const map = mapInstanceRef.current;
    if (!map || !isMapLoadedRef.current) return;

    const coords = userLocState.coords;
    if (!coords) {
      if (userMarkerRef.current) {
        userMarkerRef.current.remove();
        userMarkerRef.current = null;
      }
      const accSource = map.getSource('user-accuracy-source') as maplibregl.GeoJSONSource | undefined;
      if (accSource) {
        accSource.setData({ type: 'FeatureCollection', features: [] });
      }
      return;
    }

    if (pendingLocateCenterRef.current) {
      pendingLocateCenterRef.current = false;
      map.flyTo({ center: [coords.lon, coords.lat], zoom: 15, duration: 900 });
    }

    const accuracyRadius = Math.max(12, Math.min(250, coords.accuracy));
    const circleFeature = createGeoJsonCircle([coords.lon, coords.lat], accuracyRadius);

    // Accuracy Circle GeoJSON Source & Layers
    const accSource = map.getSource('user-accuracy-source') as maplibregl.GeoJSONSource | undefined;
    if (accSource) {
      accSource.setData(circleFeature);
    } else {
      map.addSource('user-accuracy-source', {
        type: 'geojson',
        data: circleFeature,
      });

      map.addLayer({
        id: 'user-accuracy-fill',
        type: 'fill',
        source: 'user-accuracy-source',
        paint: {
          'fill-color': '#06b6d4',
          'fill-opacity': 0.12,
        },
      });

      map.addLayer({
        id: 'user-accuracy-line',
        type: 'line',
        source: 'user-accuracy-source',
        paint: {
          'line-color': '#06b6d4',
          'line-width': 1.5,
          'line-dasharray': [3, 4],
        },
      });
    }

    // User Marker HTML (Clean, high-visibility GPS locator without battery-draining continuous pulse)
    const userIconHtml = `
      <div class="relative flex items-center justify-center cursor-pointer" id="user-location-marker">
        <span class="absolute w-8 h-8 rounded-full bg-cyan-400/20 border border-cyan-400/40 pointer-events-none"></span>
        <div class="relative w-5 h-5 rounded-full bg-cyan-400 border-[2.5px] border-white shadow-[0_0_14px_#22d3ee] flex items-center justify-center">
          <div class="w-1.5 h-1.5 rounded-full bg-slate-950"></div>
        </div>
        ${
          coords.heading !== null
            ? `<div class="absolute -top-3 w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-b-[8px] border-b-cyan-300 shadow-[0_0_8px_#22d3ee]" style="transform: rotate(${coords.heading}deg); transform-origin: 50% 16px;"></div>`
            : ''
        }
      </div>
    `;

    if (!userMarkerRef.current) {
      const el = document.createElement('div');
      el.className = 'custom-user-location-marker';
      el.innerHTML = userIconHtml;
      el.addEventListener('click', () => {
        if (userLocState.nearestStation) {
          onSelectStation(userLocState.nearestStation.stationId);
        }
      });

      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([coords.lon, coords.lat])
        .addTo(map);

      userMarkerRef.current = marker;
    } else {
      userMarkerRef.current.setLngLat([coords.lon, coords.lat]);
      userMarkerRef.current.getElement().innerHTML = userIconHtml;
    }
  }, [userLocState, onSelectStation]);

  syncUserLocationRef.current = syncUserLocation;

  useEffect(() => {
    syncUserLocation();
  }, [syncUserLocation]);

  // Center on Selected Station
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !selectedStationId) return;

    const station = STATIONS[selectedStationId];
    if (station) {
      map.flyTo({
        center: [station.lon, station.lat],
        zoom: Math.max(map.getZoom(), 15),
        duration: 900,
      });
    }
  }, [selectedStationId]);

  // Handle Station Search Select
  const handleSelectSearchStation = (station: any) => {
    setFocusedStation(station);
    setSearchQuery('');
    setIsSearching(false);
    onSelectStation(station.id);

    if (mapInstanceRef.current) {
      mapInstanceRef.current.flyTo({
        center: [station.lon, station.lat],
        zoom: 15.5,
        duration: 900,
      });
    }
  };

  // Frame the selected line in the viewport when user picks a line filter chip
  const handleSelectLineFilter = useCallback((lineId: LineId | 'all') => {
    setSelectedLineFilter(lineId);
    const map = mapInstanceRef.current;
    if (!map || lineId === 'all') return;

    const coords = getLinePolyline(lineId);
    if (coords.length < 2) return;

    const bounds = new maplibregl.LngLatBounds();
    coords.forEach(([lat, lon]) => bounds.extend([lon, lat]));
    map.fitBounds(bounds, {
      padding: { top: 140, bottom: 180, left: 48, right: 48 },
      maxZoom: 13.5,
      duration: 750,
    });
  }, []);

  // Locate User Button Click
  const handleLocateMe = () => {
    userLocationService.toggleFollowMode(true);
    const coords = userLocState.coords;

    if (coords && mapInstanceRef.current) {
      mapInstanceRef.current.flyTo({
        center: [coords.lon, coords.lat],
        zoom: 15.5,
        duration: 900,
      });
    } else {
      pendingLocateCenterRef.current = true;
      userLocationService.startTracking({ highAccuracy: true });
    }
  };

  return (
    <div className="relative w-full h-full min-h-[400px] overflow-hidden bg-[#0e0e0e] select-none">
      {/* MapLibre GL WebGL GPU-accelerated Vector Tile Container (Trigger 3 Fix: solid fallback bg & absolute inset) */}
      <div
        ref={mapContainerRef}
        className="w-full h-full absolute inset-0 z-0 select-none cursor-grab active:cursor-grabbing bg-[#0e0e0e]"
      />

      {/* Floating Station Search Bar */}
      <div className="absolute top-4 left-4 right-4 z-20 max-w-md mx-auto pointer-events-auto">
        <div className="relative">
          <div className={`flex items-center gap-2 backdrop-blur-xl rounded-2xl px-3.5 py-2.5 shadow-2xl border transition-all focus-within:border-purple-500/70 focus-within:ring-2 focus-within:ring-purple-500/30 ${
            isDark
              ? 'bg-slate-900/90 text-white border-white/15'
              : 'bg-white/95 text-slate-900 border-slate-300/90 shadow-xl'
          }`}>
            <Search className="w-4 h-4 text-purple-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsSearching(true);
              }}
              onFocus={() => setIsSearching(true)}
              placeholder="Search 66+ Namma Metro stations..."
              className={`bg-transparent text-sm focus:outline-hidden w-full font-medium ${
                isDark ? 'text-white placeholder-slate-400' : 'text-slate-900 placeholder-slate-500'
              }`}
            />
            {searchQuery && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setIsSearching(false);
                }}
                className="btn-tactile text-slate-400 hover:text-white light:hover:text-slate-900 p-1 rounded-full hover:bg-white/10 light:hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Autocomplete Search Dropdown */}
          {isSearching && searchResults.length > 0 && (
            <div className={`absolute top-full left-0 right-0 mt-2 backdrop-blur-2xl border rounded-2xl shadow-2xl overflow-hidden max-h-60 overflow-y-auto z-30 divide-y animate-material-in ${
              isDark
                ? 'bg-slate-900/95 border-white/15 divide-white/5 text-white'
                : 'bg-white/95 border-slate-200 divide-slate-100 text-slate-900'
            }`}>
              {searchResults.slice(0, 8).map((station) => {
                const primaryLine = LINES_CONFIG[station.lines[0]] || LINES_CONFIG.purple;
                return (
                  <button
                    key={station.id}
                    onClick={() => handleSelectSearchStation(station)}
                    className="w-full px-4 py-3 text-left hover:bg-purple-600/15 flex items-center justify-between transition-colors group cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: primaryLine.color }}
                      />
                      <div>
                        <div className={`text-sm font-bold transition-colors group-hover:text-purple-400 ${
                          isDark ? 'text-white' : 'text-slate-900'
                        }`}>
                          {station.name}
                        </div>
                        <div className={`text-xs font-kannada ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          {station.kannadaName}
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-purple-400 group-hover:translate-x-0.5 transition-all" />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Metro Line Filter Chips */}
        <div className="flex items-center gap-1.5 mt-2.5 overflow-x-auto no-scrollbar py-1">
          <button
            onClick={() => handleSelectLineFilter('all')}
            className={`btn-tactile px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer backdrop-blur-md border ${
              selectedLineFilter === 'all'
                ? isDark
                  ? 'bg-white text-slate-950 border-white shadow-lg'
                  : 'bg-slate-900 text-white border-slate-900 shadow-md'
                : isDark
                ? 'bg-slate-900/80 text-slate-300 hover:text-white border-white/10 hover:bg-slate-800'
                : 'bg-white/90 text-slate-700 hover:text-slate-950 border-slate-300 hover:bg-slate-100 shadow-xs'
            }`}
          >
            All Lines
          </button>
          {allLines.map((line) => {
            const isSelected = selectedLineFilter === line.id;
            const lineColor = getLineColor(line.id, isDark);
            return (
              <button
                key={line.id}
                onClick={() => handleSelectLineFilter(line.id)}
                className={`btn-tactile px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer backdrop-blur-md border flex items-center gap-1.5 ${
                  isSelected
                    ? 'shadow-lg'
                    : isDark
                    ? 'bg-slate-900/80 text-slate-300 hover:text-white border-white/10 hover:bg-slate-800'
                    : 'bg-white/90 text-slate-700 hover:text-slate-950 border-slate-300 hover:bg-slate-100 shadow-xs'
                }`}
                style={
                  isSelected
                    ? {
                        backgroundColor: `${lineColor}33`,
                        borderColor: lineColor,
                        color: isDark ? lineColor : '#000000',
                        boxShadow: `0 0 16px ${lineColor}44`,
                      }
                    : {}
                }
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: lineColor }}
                />
                <span>{line.name.replace(' Line', '')}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Floating Nearest Station Card on Home Page */}
      {!selectedTrain && effectiveNearest && (
        <div
          id="nearest-station-floating-card"
          className={`fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] left-4 right-20 sm:right-auto sm:max-w-md z-20 backdrop-blur-xl rounded-3xl p-3.5 sm:p-4 shadow-2xl border transition-all card-tactile animate-material-in ${
            isDark
              ? 'bg-slate-900/90 text-white border-white/15 hover:border-white/25'
              : 'bg-white/95 text-slate-900 border-slate-300/80 hover:border-slate-400 shadow-xl'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 dark:bg-cyan-500/20 light:bg-cyan-100 border border-cyan-500/30 text-cyan-400 dark:text-cyan-400 light:text-cyan-800 flex items-center justify-center shrink-0 shadow-inner">
                <MapPin className="w-5 h-5 animate-live-pulse" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-black uppercase tracking-wider text-cyan-400 dark:text-cyan-400 light:text-cyan-900 bg-cyan-500/15 dark:bg-cyan-500/15 light:bg-cyan-100 px-2 py-0.5 rounded-full border border-cyan-500/30 light:border-cyan-200">
                    Nearest Station
                  </span>
                  <span className={`text-[10px] font-bold tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {userLocState.coords
                      ? `${effectiveNearest.distanceText} • ${effectiveNearest.walkMinutes} min walk`
                      : 'Central Hub • Tap locate for live GPS'}
                  </span>
                </div>
                <h4 className={`font-extrabold text-sm sm:text-base truncate mt-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {effectiveNearest.stationName}
                </h4>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {onPlanTripFromStation && (
                <button
                  id="btn-plan-from-nearest"
                  onClick={() => onPlanTripFromStation(effectiveNearest.stationId)}
                  className="btn-tactile px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1 shadow-lg shadow-purple-600/30 transition-all cursor-pointer"
                  title="Plan trip starting here"
                >
                  <span>Plan</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                id="btn-view-nearest-station"
                onClick={() => onSelectStation(effectiveNearest.stationId)}
                className={`btn-tactile px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-white/10'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                }`}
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
        className={`btn-tactile fixed z-30 w-13 h-13 rounded-2xl backdrop-blur-xl shadow-2xl border flex items-center justify-center transition-all cursor-pointer ${
          selectedTrain
            ? 'bottom-[calc(11rem+env(safe-area-inset-bottom,0px))] right-4'
            : 'bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] right-4'
        } ${
          userLocState.coords
            ? 'bg-cyan-950/80 dark:bg-cyan-950/80 light:bg-cyan-100 text-cyan-300 dark:text-cyan-300 light:text-cyan-800 border-cyan-500/50 light:border-cyan-300 shadow-[0_0_16px_rgba(6,182,212,0.4)]'
            : isDark
            ? 'bg-slate-900/80 text-slate-200 hover:text-white hover:bg-slate-800/90 border-white/15'
            : 'bg-white/90 text-slate-700 hover:text-slate-950 hover:bg-slate-100 border-slate-300 shadow-lg'
        }`}
        title={userLocState.coords ? `Live Location: Near ${effectiveNearest?.stationName || 'Bangalore'}` : 'Locate Me'}
      >
        {userLocState.status === 'requesting' ? (
          <Locate className="w-6 h-6 animate-spin text-cyan-400" />
        ) : userLocState.coords ? (
          <LocateFixed className="w-6 h-6 text-cyan-400 dark:text-cyan-400 light:text-cyan-700 stroke-[2.4]" />
        ) : (
          <Crosshair className="w-6 h-6 stroke-[2.2]" />
        )}
      </button>

      {/* Floating Highlighted/Tracked Train HUD Bar on Live Map */}
      {selectedTrain && (
        <div
          id="tracked-train-floating-hud"
          className="fixed bottom-22 left-4 right-4 max-w-md mx-auto z-30 pointer-events-auto transition-all duration-300 animate-material-in"
        >
          <div className={`backdrop-blur-xl border-2 border-[#8B4513] rounded-2xl p-3.5 shadow-[0_10px_35px_rgba(139,69,19,0.35)] flex items-center justify-between gap-3 ${
            isDark ? 'bg-slate-900/90 text-white' : 'bg-white/95 text-slate-900 shadow-xl'
          }`}>
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#8B4513] flex items-center justify-center shrink-0 shadow-md">
                <TrainIcon className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-[#8B4513] text-white tracking-wider flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-live-pulse"></span>
                    TRACKING
                  </span>
                  <span ref={trackedHudTrainIdRef} className={`font-extrabold text-sm truncate tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>{selectedTrain.trainId}</span>
                </div>
                <div className={`text-xs truncate mt-0.5 flex items-center gap-1.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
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
                  <span ref={trackedHudSpeedRef} className={`font-mono text-[11px] tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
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
                    mapInstanceRef.current.flyTo({
                      center: [cur.lon, cur.lat],
                      zoom: Math.max(mapInstanceRef.current.getZoom(), 15),
                      duration: 800,
                    });
                  }
                }}
                title="Center on Train"
                className={`btn-tactile p-2 rounded-xl border transition cursor-pointer ${
                  isDark
                    ? 'bg-white/10 hover:bg-white/20 text-white border-white/10'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                }`}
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
                className="btn-tactile px-2.5 py-2 rounded-xl bg-[#8B4513] hover:bg-[#6E360E] text-white text-xs font-bold transition cursor-pointer flex items-center gap-1 shadow-sm"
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
                className={`btn-tactile p-2 rounded-xl transition cursor-pointer ${
                  isDark
                    ? 'bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900'
                }`}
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

            <p className="text-sm text-slate-300 leading-relaxed bg-slate-800/60 p-3.5 rounded-2xl border border-white/5">
              {selectedMaintZone.description}
            </p>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="bg-slate-800/40 border border-white/5 rounded-2xl p-3">
                <div className="text-[11px] text-slate-400 font-medium flex items-center gap-1.5 mb-1">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  Schedule Window
                </div>
                <div className="text-sm font-bold text-amber-300">
                  {selectedMaintZone.scheduleText || 'Active Maintenance Corridor'}
                </div>
              </div>

              <div className="bg-slate-800/40 border border-white/5 rounded-2xl p-3">
                <div className="text-[11px] text-slate-400 font-medium flex items-center gap-1.5 mb-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                  Headway Impact
                </div>
                <div className="text-sm font-bold text-slate-200">
                  {selectedMaintZone.headwayText || 'Adjusted headway in effect'}
                </div>
              </div>
            </div>

            {/* Affected Station Pills */}
            <div className="space-y-1.5 pt-1">
              <div className="text-xs text-slate-400 font-medium">Affected Stations:</div>
              <div className="flex flex-wrap gap-1.5">
                {selectedMaintZone.stations.map((stnId) => {
                  const stn = STATIONS[stnId];
                  return (
                    <span
                      key={stnId}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-800 text-slate-200 border border-white/10"
                    >
                      {stn ? stn.name : stnId}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Close / Acknowledge */}
            <div className="pt-2">
              <button
                onClick={() => setSelectedMaintZone(null)}
                className="w-full py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-all active:scale-98 shadow-lg shadow-amber-500/20 cursor-pointer"
              >
                Understood
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
