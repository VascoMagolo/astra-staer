import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AircraftTelemetry,
  AircraftEnrichedDetails,
  WeatherGridResponse,
  WeatherLayerMode
} from '../../../shared/types';
import { STATION_COORDINATES, buildGreatCircleArc, haversineDistanceKm, calculateAzimuthDeg } from '../../../shared/radioMath';
import { WeatherCanvasController } from './WeatherOverlay';
import { UiTheme } from '../theme';

export interface MapViewport {
  lat: number;
  lon: number;
  south: number;
  north: number;
  west: number;
  east: number;
  zoom: number;
}

interface Props {
  aircraft: AircraftTelemetry[];
  selectedHex: string | null;
  selectedDetails: AircraftEnrichedDetails | null;
  weatherMode: WeatherLayerMode;
  weatherGrid: WeatherGridResponse | null;
  rainTileUrl: string | null;
  theme: UiTheme;
  userLocation: { lat: number; lon: number } | null;
  followSelected: boolean;
  flyToCommand: { lat: number; lon: number; zoom: number; ts: number } | null;
  fitBoundsCommand: { bounds: [[number, number], [number, number]]; ts: number } | null;
  enableDeadReckoning?: boolean;
  compareDee?: boolean;
  rulerMode?: boolean;
  onSelectAircraft: (hex: string) => void;
  onSelectAirport?: (airport: {
    code: string;
    icao?: string;
    name?: string;
    municipality?: string;
    country?: string;
    lat: number;
    lon: number;
  }) => void;
  onViewportChange: (viewport: MapViewport) => void;
  onVisibleCountChange?: (count: number) => void;
}

const MAX_RENDERED_MARKERS = 500;
const EMERGENCY_SQUAWKS = new Set(['7700', '7600', '7500']);

function hexScore(hex: string): number {
  let h = 2166136261;
  for (let i = 0; i < hex.length; i++) {
    h ^= hex.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export default function FlightRadarMap({
  aircraft,
  selectedHex,
  selectedDetails,
  weatherMode,
  weatherGrid,
  rainTileUrl,
  theme,
  userLocation,
  followSelected,
  flyToCommand,
  fitBoundsCommand,
  enableDeadReckoning = true,
  compareDee = false,
  rulerMode = false,
  onSelectAircraft,
  onSelectAirport,
  onViewportChange,
  onVisibleCountChange
}: Props): JSX.Element {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseTileRef = useRef<L.TileLayer | null>(null);
  const refTileRef = useRef<L.TileLayer | null>(null);
  const rainTileRef = useRef<L.TileLayer | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const markersRef = useRef<{ [hex: string]: L.Marker }>({});
  const lastIconKeyRef = useRef<{ [hex: string]: string }>({});
  const markerStateRef = useRef<{
    [hex: string]: { lat: number; lon: number; zIndex: number; tooltipHtml: string; tooltipKey: string };
  }>({});
  const drOriginRef = useRef<{
    [hex: string]: { lat: number; lon: number; speedKt: number; trackDeg: number; ts: number };
  }>({});
  const deeRangeCircleRef = useRef<L.Circle | null>(null);
  const rulerLayerRef = useRef<L.LayerGroup | null>(null);
  const rulerPtsRef = useRef<[number, number][]>([]);
  const isAnimatingZoomRef = useRef(false);
  const selectedHexRef = useRef(selectedHex);
  selectedHexRef.current = selectedHex;
  const onSelectAirportRef = useRef(onSelectAirport);
  onSelectAirportRef.current = onSelectAirport;
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const weatherCtrlRef = useRef<WeatherCanvasController | null>(null);
  const liveTrailRef = useRef<{ [hex: string]: [number, number][] }>({});
  const [viewportTick, setViewportTick] = useState(0);

  const onSelectRef = useRef(onSelectAircraft);
  onSelectRef.current = onSelectAircraft;
  const onViewportRef = useRef(onViewportChange);
  onViewportRef.current = onViewportChange;

  // 1. Inicialização do mapa Leaflet
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    // @ts-ignore
    if (mapContainerRef.current._leaflet_id) {
      // @ts-ignore
      delete mapContainerRef.current._leaflet_id;
    }

    const map = L.map(mapContainerRef.current, {
      center: [STATION_COORDINATES.lat, STATION_COORDINATES.lon],
      zoom: 8,
      minZoom: 2,
      maxZoom: 16,
      worldCopyJump: false,
      maxBounds: [
        [-85, -180],
        [85, 180]
      ],
      maxBoundsViscosity: 0.9,
      zoomControl: false,
      attributionControl: false
    });

    const baseLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 16, updateWhenIdle: true, updateWhenZooming: false }
    ).addTo(map);

    const refLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 16, opacity: 0.85, updateWhenIdle: true, updateWhenZooming: false }
    ).addTo(map);

    baseTileRef.current = baseLayer;
    refTileRef.current = refLayer;

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    // Estação DEE / ISEP
    const antennaIcon = L.divIcon({
      className: 'antenna-marker',
      html: `<div style="background:#1a73e8; width:12px; height:12px; border-radius:50%; border:2px solid #fff; box-shadow:0 2px 6px rgba(0,0,0,0.6);"></div>`,
      iconSize: [12, 12],
      iconAnchor: [6, 6]
    });
    L.marker([STATION_COORDINATES.lat, STATION_COORDINATES.lon], {
      icon: antennaIcon,
      title: 'Estação Terrestre SSR DEE / ISEP',
      alt: 'Estação Terrestre SSR DEE / ISEP'
    })
      .bindTooltip('<b>Estação Terrestre SSR (DEE / ISEP)</b><br>Porto · 1090 MHz', { direction: 'top' })
      .addTo(map);

    const nmToMeters = 1852;
    [25, 50, 100].forEach((nm) => {
      L.circle([STATION_COORDINATES.lat, STATION_COORDINATES.lon], {
        radius: nm * nmToMeters,
        color: '#1a73e8',
        weight: 1,
        dashArray: '4, 8',
        fill: false,
        opacity: 0.4
      }).addTo(map);
    });

    routeLayerRef.current = L.layerGroup().addTo(map);
    rulerLayerRef.current = L.layerGroup().addTo(map);
    weatherCtrlRef.current = new WeatherCanvasController(map);
    mapRef.current = map;

    const emitViewport = () => {
      const b = map.getBounds();
      const c = map.getCenter();
      onViewportRef.current({
        lat: c.lat,
        lon: c.lng,
        south: b.getSouth(),
        north: b.getNorth(),
        west: b.getWest(),
        east: b.getEast(),
        zoom: map.getZoom()
      });
      setViewportTick((t) => t + 1);
    };

    const handleZoomStart = () => {
      isAnimatingZoomRef.current = true;
    };

    const handleZoomEnd = () => {
      isAnimatingZoomRef.current = false;
      emitViewport();
    };

    map.on('zoomstart', handleZoomStart);
    map.on('zoomend', handleZoomEnd);
    map.on('moveend', emitViewport);

    const timer = setTimeout(() => {
      try {
        map.invalidateSize();
        emitViewport();
      } catch (_) {}
    }, 120);

    return () => {
      clearTimeout(timer);
      map.off('zoomstart', handleZoomStart);
      map.off('zoomend', handleZoomEnd);
      map.off('moveend', emitViewport);
      weatherCtrlRef.current?.destroy();
      weatherCtrlRef.current = null;
      Object.values(markersRef.current).forEach((marker) => {
        try {
          marker.remove();
        } catch (_) {}
      });
      markersRef.current = {};
      try {
        map.remove();
      } catch (_) {}
      mapRef.current = null;
      if (mapContainerRef.current) {
        // @ts-ignore
        delete mapContainerRef.current._leaflet_id;
      }
    };
  }, []);

  // 2. Alternância automática de Cartografia (Dark / Light) estilo Google Maps / YouTube
  useEffect(() => {
    if (!baseTileRef.current || !refTileRef.current) return;
    if (theme === 'light') {
      baseTileRef.current.setUrl(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}'
      );
      refTileRef.current.setUrl(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}'
      );
    } else {
      baseTileRef.current.setUrl(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
      );
      refTileRef.current.setUrl(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}'
      );
    }
  }, [theme]);

  // 3. Camada de Radar de Chuva (RainViewer) quando weatherMode === 'rain'
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (rainTileRef.current) {
      rainTileRef.current.remove();
      rainTileRef.current = null;
    }

    if (weatherMode === 'rain' && rainTileUrl) {
      rainTileRef.current = L.tileLayer(rainTileUrl, {
        maxNativeZoom: 7,
        maxZoom: 16,
        opacity: 0.65,
        zIndex: 350
      }).addTo(map);
    }
  }, [weatherMode, rainTileUrl]);

  // 4. Localização GPS do Utilizador (US05)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }
    if (userLocation) {
      const icon = L.divIcon({
        className: 'user-gps-marker',
        html: `<div style="background:#34a853; width:14px; height:14px; border-radius:50%; border:2.5px solid #fff; box-shadow:0 0 0 4px rgba(52,168,83,0.28);"></div>`,
        iconSize: [14, 14],
        iconAnchor: [7, 7]
      });
      userMarkerRef.current = L.marker([userLocation.lat, userLocation.lon], { icon })
        .bindTooltip('A Minha Localização (GPS)', { direction: 'top' })
        .addTo(map);
    }
  }, [userLocation]);

  // 5. Comandos de Navegação
  useEffect(() => {
    if (!mapRef.current || !flyToCommand) return;
    mapRef.current.flyTo([flyToCommand.lat, flyToCommand.lon], flyToCommand.zoom, { duration: 0.75 });
  }, [flyToCommand]);

  useEffect(() => {
    if (!mapRef.current || !fitBoundsCommand) return;
    mapRef.current.fitBounds(fitBoundsCommand.bounds, {
      paddingTopLeft: [selectedHexRef.current ? 405 : 60, 60],
      paddingBottomRight: [60, 60],
      maxZoom: 9
    });
  }, [fitBoundsCommand]);

  // 6. Camada Open-Meteo (Vento, Temperatura, Humidade)
  useEffect(() => {
    weatherCtrlRef.current?.update(weatherMode === 'rain' ? 'none' : weatherMode, weatherGrid);
  }, [weatherMode, weatherGrid]);

  // 7. Follow Selected Aircraft
  useEffect(() => {
    if (!followSelected || !selectedHex || !mapRef.current) return;
    const ac = aircraft.find((a) => a.hex === selectedHex);
    if (ac && typeof ac.lat === 'number' && typeof ac.lon === 'number') {
      mapRef.current.panTo([ac.lat, ac.lon], { animate: true, duration: 0.6 });
    }
  }, [followSelected, selectedHex, aircraft]);

  // 8. Marcadores de Aeronaves com Otimização de Viewport e Emergência 7700
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    // Evita interromper a animação CSS de zoom do Leaflet (.leaflet-zoom-anim); após zoomend o viewportTick reexecuta
    if (isAnimatingZoomRef.current || (map as any)._animatingZoom) return;

    if (selectedHex) {
      const selAc = aircraft.find((a) => a.hex === selectedHex);
      if (selAc && typeof selAc.lat === 'number' && typeof selAc.lon === 'number') {
        const hist = liveTrailRef.current[selectedHex] || [];
        const last = hist[hist.length - 1];
        if (!last || Math.abs(last[0] - selAc.lat) > 0.0005 || Math.abs(last[1] - selAc.lon) > 0.0005) {
          hist.push([selAc.lat, selAc.lon]);
          if (hist.length > 120) hist.shift();
          liveTrailRef.current[selectedHex] = hist;
        }
      }
    }

    const paddedBounds = map.getBounds().pad(0.25);
    const zoom = map.getZoom();

    const inView: AircraftTelemetry[] = [];
    let selectedAc: AircraftTelemetry | null = null;

    for (const ac of aircraft) {
      if (!ac || !ac.hex || typeof ac.lat !== 'number' || typeof ac.lon !== 'number' || isNaN(ac.lat) || isNaN(ac.lon)) {
        continue;
      }
      if (ac.hex === selectedHex) selectedAc = ac;
      if (paddedBounds.contains([ac.lat, ac.lon])) inView.push(ac);
    }

    const markerCap = typeof window !== 'undefined' && window.innerWidth < 768 ? 220 : MAX_RENDERED_MARKERS;
    let renderList = inView;
    if (inView.length > markerCap) {
      const priority = inView.filter(
        (a) =>
          a.hex === selectedHex ||
          (a.squawk && EMERGENCY_SQUAWKS.has(a.squawk)) ||
          a.source === 'rx_dee'
      );
      const rest = inView.filter(
        (a) =>
          a.hex !== selectedHex &&
          !(a.squawk && EMERGENCY_SQUAWKS.has(a.squawk)) &&
          a.source !== 'rx_dee'
      );
      const slots = Math.max(0, markerCap - priority.length);
      const sortedRest = [...rest].sort((a, b) => hexScore(a.hex) - hexScore(b.hex));
      if (zoom < 5 && slots > 0) {
        // Garante que regiões mais distantes (Japão, Austrália, Médio Oriente, Brasil, EUA) aparecem sempre na vista global
        const cellCounts = new Map<string, number>();
        const spread: AircraftTelemetry[] = [];
        const overflow: AircraftTelemetry[] = [];
        for (const ac of sortedRest) {
          const cellKey = `${Math.floor((ac.lat ?? 0) / 5)}:${Math.floor((ac.lon ?? 0) / 5)}`;
          const count = cellCounts.get(cellKey) || 0;
          if (count < 8) {
            cellCounts.set(cellKey, count + 1);
            spread.push(ac);
          } else {
            overflow.push(ac);
          }
        }
        renderList = [...priority, ...[...spread, ...overflow].slice(0, slots)];
      } else {
        renderList = [...priority, ...sortedRest.slice(0, slots)];
      }
    } else if (selectedAc && !renderList.some((a) => a.hex === selectedAc!.hex)) {
      renderList = [...renderList, selectedAc];
    }

    onVisibleCountChange?.(inView.length);

    const currentHexes = new Set<string>();
    const showLabels = zoom >= 7;
    const labelBg = theme === 'light' ? '#ffffff' : '#202124';
    const labelFg = theme === 'light' ? '#202124' : '#f1f3f4';
    const labelBorder = theme === 'light' ? '#dadce0' : '#3c4043';

    // Prioriza seleção, emergência e antena DEE no culling de etiquetas sobrepostas
    const orderedForLabels = [...renderList].sort((a, b) => {
      const score = (x: AircraftTelemetry) =>
        x.hex === selectedHex ? 3 : x.squawk && EMERGENCY_SQUAWKS.has(x.squawk) ? 2 : x.source === 'rx_dee' ? 1 : 0;
      return score(b) - score(a);
    });
    const occupiedLabelCells = new Set<string>();

    orderedForLabels.forEach((ac) => {
      const acLat = ac.lat;
      const acLon = ac.lon;
      if (typeof acLat !== 'number' || typeof acLon !== 'number') return;
      currentHexes.add(ac.hex);

      const isSelected = ac.hex === selectedHex;
      const isEmergency = Boolean(ac.squawk && EMERGENCY_SQUAWKS.has(ac.squawk));
      let renderLabel = false;
      if (isSelected || isEmergency) {
        renderLabel = true;
        try {
          const pt = map.latLngToContainerPoint([acLat, acLon]);
          occupiedLabelCells.add(`${Math.floor(pt.x / 94)}:${Math.floor(pt.y / 28)}`);
        } catch {}
      } else if (showLabels) {
        try {
          const pt = map.latLngToContainerPoint([acLat, acLon]);
          const cell = `${Math.floor(pt.x / 94)}:${Math.floor(pt.y / 28)}`;
          if (!occupiedLabelCells.has(cell)) {
            renderLabel = true;
            occupiedLabelCells.add(cell);
          }
        } catch {
          renderLabel = true;
        }
      }
      const rawRot = typeof ac.track === 'number' && !isNaN(ac.track) ? ac.track : 0;
      const rot = Math.round(rawRot / 3) * 3; // Estabiliza rotação (3°) para evitar recriação DOM constante
      const alt = typeof ac.altitude === 'number' && !isNaN(ac.altitude) ? ac.altitude : 0;

      const color = isEmergency
        ? '#ea4335'
        : isSelected
        ? '#fbbc04'
        : alt < 10000
        ? '#34a853'
        : alt < 25000
        ? '#00acc1'
        : '#1a73e8';

      const size = isSelected || isEmergency ? 28 : zoom < 5 ? 18 : 23;
      const labelTitle = ac.callsign || ac.hex.toUpperCase();
      const typeTag = ac.type_code ? ` · ${ac.type_code}` : '';
      const targetZ = isEmergency ? 1200 : isSelected ? 1000 : 0;
      const prev = markerStateRef.current[ac.hex];
      const isComparedOther = compareDee && ac.source !== 'rx_dee' && !isSelected && !isEmergency;
      const iconKey = JSON.stringify([
        rot,
        size,
        color,
        isEmergency,
        isSelected,
        isComparedOther,
        compareDee && ac.source === 'rx_dee',
        renderLabel,
        labelBg,
        labelFg,
        labelBorder,
        labelTitle,
        typeTag,
        ac.squawk
      ]);
      const needsNewIcon = !markersRef.current[ac.hex] || lastIconKeyRef.current[ac.hex] !== iconKey;
      let customIcon: L.DivIcon | undefined;
      if (needsNewIcon) {
        const iconHtml = `
        <div style="display:flex; flex-direction:column; align-items:center; position:relative; ${
          isComparedOther ? 'opacity:0.55;' : ''
        }">
          ${
            isEmergency
              ? `<div style="position:absolute; width:${size + 10}px; height:${size + 10}px; top:-5px; border-radius:50%; border:2px solid #ea4335; animation: emergency-ring 1.6s infinite;"></div>`
              : compareDee && ac.source === 'rx_dee'
              ? `<div style="position:absolute; width:${size + 8}px; height:${size + 8}px; top:-4px; border-radius:50%; border:2px solid #34a853;"></div>`
              : ''
          }
          <div style="transform: rotate(${rot}deg); line-height:0;">
            <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}" style="filter: drop-shadow(0 1px 2px rgba(0,0,0,0.65)); cursor: pointer;">
              <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>
            </svg>
          </div>
          ${
            renderLabel
              ? `<div style="background: ${
                  isEmergency ? '#ea4335' : isSelected ? '#fbbc04' : labelBg
                }; color: ${
                  isEmergency ? '#fff' : isSelected ? '#0f0f0f' : labelFg
                }; border: 1px solid ${
                  isEmergency ? '#ea4335' : isSelected ? '#fbbc04' : labelBorder
                }; font-size: 8.5px; font-weight: 600; font-family: monospace; padding: 1px 4px; border-radius: 4px; margin-top: 2px; white-space: nowrap; box-shadow: 0 1px 3px rgba(0,0,0,0.25);">
                  ${isEmergency ? `SQK ${ac.squawk} · ` : ''}${labelTitle}<span style="opacity:0.75">${typeTag}</span>
                </div>`
              : ''
          }
        </div>
      `;

        customIcon = L.divIcon({
          className: 'plane-icon',
          html: iconHtml,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2]
        });
      }

      const tooltipKey = JSON.stringify([
        labelTitle,
        ac.registration,
        isEmergency,
        ac.model,
        ac.type_code,
        ac.altitude,
        ac.speed
      ]);
      const tooltipHtml =
        prev?.tooltipKey === tooltipKey
          ? prev.tooltipHtml
          : `
        <div style="font-family: Inter, system-ui, sans-serif; font-size: 11px; line-height: 1.4;">
          <div style="font-weight: 700;">${labelTitle}${ac.registration ? ` (${ac.registration})` : ''}${isEmergency ? ' · EMERGÊNCIA' : ''}</div>
          <div style="color: #8ab4f8; font-weight: 500;">${ac.model || (ac.type_code ? `Tipo ${ac.type_code}` : 'Clique para detalhes')}</div>
          <div style="opacity: 0.8; font-variant-numeric: tabular-nums;">${typeof ac.altitude === 'number' ? `${ac.altitude.toLocaleString()} ft` : '—'} · ${typeof ac.speed === 'number' ? `${ac.speed} kt` : '—'}</div>
        </div>
      `;

      try {
        const shouldDr =
          typeof ac.speed === 'number' &&
          ac.speed > 45 &&
          typeof ac.track === 'number' &&
          !isNaN(ac.track) &&
          alt > 100;

        if (markersRef.current[ac.hex]) {
          const marker = markersRef.current[ac.hex];
          if (!prev || prev.lat !== acLat || prev.lon !== acLon) {
            marker.setLatLng([acLat, acLon]);
            if (shouldDr) {
              drOriginRef.current[ac.hex] = { lat: acLat, lon: acLon, speedKt: ac.speed!, trackDeg: ac.track!, ts: Date.now() };
            } else {
              delete drOriginRef.current[ac.hex];
            }
          } else if (shouldDr && !drOriginRef.current[ac.hex]) {
            drOriginRef.current[ac.hex] = { lat: acLat, lon: acLon, speedKt: ac.speed!, trackDeg: ac.track!, ts: Date.now() };
          }
          if (customIcon) {
            marker.setIcon(customIcon);
            lastIconKeyRef.current[ac.hex] = iconKey;
          }
          if (!prev || prev.zIndex !== targetZ) {
            marker.setZIndexOffset(targetZ);
          }
          if (!prev || prev.tooltipKey !== tooltipKey) {
            marker.setTooltipContent(tooltipHtml);
          }
          markerStateRef.current[ac.hex] = { lat: acLat, lon: acLon, zIndex: targetZ, tooltipHtml, tooltipKey };
        } else {
          const marker = L.marker([acLat, acLon], {
            icon: customIcon!,
            zIndexOffset: targetZ,
            title: labelTitle || ac.hex.toUpperCase(),
            alt: labelTitle || ac.hex.toUpperCase()
          }).addTo(map);
          marker.bindTooltip(tooltipHtml, { direction: 'top', offset: [0, -10], opacity: 0.96 });
          marker.on('click', () => onSelectRef.current(ac.hex));
          markersRef.current[ac.hex] = marker;
          lastIconKeyRef.current[ac.hex] = iconKey;
          markerStateRef.current[ac.hex] = { lat: acLat, lon: acLon, zIndex: targetZ, tooltipHtml, tooltipKey };
          if (shouldDr) {
            drOriginRef.current[ac.hex] = { lat: acLat, lon: acLon, speedKt: ac.speed!, trackDeg: ac.track!, ts: Date.now() };
          }
        }
      } catch {}
    });

    Object.keys(markersRef.current).forEach((hex) => {
      if (!currentHexes.has(hex)) {
        try {
          markersRef.current[hex].remove();
        } catch (_) {}
        delete markersRef.current[hex];
        delete lastIconKeyRef.current[hex];
        delete markerStateRef.current[hex];
        delete drOriginRef.current[hex];
      }
    });
  }, [aircraft, selectedHex, viewportTick, theme, compareDee, onVisibleCountChange]);

  // 8b. Interpolação Dead Reckoning (~1s) entre polls sem tocar no zoomanim
  useEffect(() => {
    if (!enableDeadReckoning) return;
    const timer = setInterval(() => {
      const map = mapRef.current;
      if (!map || isAnimatingZoomRef.current || (map as any)._animatingZoom || document.hidden) return;
      const now = Date.now();
      for (const [hex, origin] of Object.entries(drOriginRef.current)) {
        const marker = markersRef.current[hex];
        if (!marker) continue;
        const elapsedSec = Math.min(7, (now - origin.ts) / 1000);
        if (elapsedSec < 0.8) continue;
        const distKm = origin.speedKt * 1.852 * (elapsedSec / 3600);
        const rad = (origin.trackDeg * Math.PI) / 180;
        const dLat = (distKm / 111.32) * Math.cos(rad);
        const cosLat = Math.max(0.2, Math.cos((origin.lat * Math.PI) / 180));
        const dLon = (distKm / (111.32 * cosLat)) * Math.sin(rad);
        try {
          marker.setLatLng([origin.lat + dLat, origin.lon + dLon]);
        } catch {}
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [enableDeadReckoning]);

  // 8c. Anel dinâmico de alcance máximo da antena DEE quando Comparar DEE está ativo
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (deeRangeCircleRef.current) {
      deeRangeCircleRef.current.remove();
      deeRangeCircleRef.current = null;
    }
    if (!compareDee) return;
    let maxKm = 0;
    for (const ac of aircraft) {
      if (ac.source !== 'rx_dee') continue;
      const distKm =
        typeof ac.distance_km === 'number'
          ? ac.distance_km
          : typeof ac.lat === 'number' && typeof ac.lon === 'number'
          ? haversineDistanceKm(STATION_COORDINATES.lat, STATION_COORDINATES.lon, ac.lat, ac.lon)
          : 0;
      if (distKm > maxKm) maxKm = distKm;
    }
    if (maxKm > 1) {
      deeRangeCircleRef.current = L.circle([STATION_COORDINATES.lat, STATION_COORDINATES.lon], {
        radius: maxKm * 1000,
        color: '#34a853',
        weight: 2,
        dashArray: '6, 6',
        fillColor: '#34a853',
        fillOpacity: 0.05
      }).addTo(map);
    }
  }, [compareDee, aircraft]);

  // 8d. Régua Geodésica ponto-a-ponto no mapa
  useEffect(() => {
    const map = mapRef.current;
    const layer = rulerLayerRef.current;
    if (!map || !layer) return;

    if (!rulerMode) {
      layer.clearLayers();
      rulerPtsRef.current = [];
      map.getContainer().style.cursor = '';
      return;
    }

    map.getContainer().style.cursor = 'crosshair';
    const redrawRuler = () => {
      layer.clearLayers();
      const pts = rulerPtsRef.current;
      pts.forEach((p, idx) => {
        L.circleMarker(p, {
          radius: 5,
          color: '#06b6d4',
          fillColor: idx === 0 ? '#06b6d4' : '#fbbc04',
          fillOpacity: 1,
          weight: 2
        }).addTo(layer);
      });
      if (pts.length === 2) {
        const [p1, p2] = pts;
        const arc = buildGreatCircleArc(p1[0], p1[1], p2[0], p2[1], 32);
        L.polyline(arc, { color: '#06b6d4', weight: 2.5, dashArray: '6, 6' }).addTo(layer);
        const distKm = haversineDistanceKm(p1[0], p1[1], p2[0], p2[1]);
        const distNm = distKm * 0.539957;
        const az = Math.round(calculateAzimuthDeg(p1[0], p1[1], p2[0], p2[1]));
        const mid: [number, number] = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
        const labelIcon = L.divIcon({
          className: 'ruler-badge',
          html: `<div style="background:#0f172a; border:1px solid #06b6d4; color:#f8fafc; padding:3px 7px; border-radius:6px; font-size:10.5px; font-weight:700; white-space:nowrap; box-shadow:0 2px 8px rgba(0,0,0,0.45);">${distKm.toFixed(1)} km · ${distNm.toFixed(1)} NM · ${az}°</div>`,
          iconSize: [140, 22],
          iconAnchor: [70, 11]
        });
        L.marker(mid, { icon: labelIcon, interactive: false, zIndexOffset: 950 }).addTo(layer);
      }
    };

    const handleMapClick = (e: L.LeafletMouseEvent) => {
      const nextPt: [number, number] = [e.latlng.lat, e.latlng.lng];
      if (rulerPtsRef.current.length >= 2) {
        rulerPtsRef.current = [nextPt];
      } else {
        rulerPtsRef.current = [...rulerPtsRef.current, nextPt];
      }
      redrawRuler();
    };

    map.on('click', handleMapClick);
    return () => {
      map.off('click', handleMapClick);
      map.getContainer().style.cursor = '';
    };
  }, [rulerMode]);

  // 9. Desenho da Rota Completa + Trajeto Real ao Selecionar Avião
  useEffect(() => {
    const group = routeLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (!selectedHex) return;
    const ac = aircraft.find((a) => a.hex === selectedHex);
    if (!ac || typeof ac.lat !== 'number' || typeof ac.lon !== 'number') return;

    const acLat = ac.lat;
    const acLon = ac.lon;

    const origin = selectedDetails?.route?.origin;
    const dest = selectedDetails?.route?.destination;

    if (origin && typeof origin.lat === 'number' && typeof origin.lon === 'number') {
      const arcFlown = buildGreatCircleArc(origin.lat, origin.lon, acLat, acLon, 40);
      L.polyline(arcFlown, { color: '#1a73e8', weight: 2.5, opacity: 0.85 }).addTo(group);

      const origCode = origin.iata || origin.icao || 'ORIG';
      const origIcon = L.divIcon({
        className: 'airport-marker',
        html: `<div style="background:#202124; border:2px solid #8ab4f8; color:#f1f3f4; padding:2px 6px; border-radius:6px; font-size:10px; font-weight:700; white-space:nowrap; box-shadow:0 2px 6px rgba(0,0,0,0.4); cursor:pointer;">${origCode}</div>`,
        iconSize: [44, 20],
        iconAnchor: [22, 10]
      });
      const origMarker = L.marker([origin.lat, origin.lon], { icon: origIcon, zIndexOffset: 900 })
        .bindTooltip(`<b>Origem: ${origin.name || origCode}</b><br>${origin.municipality || ''}, ${origin.country || ''}<br><span style="color:#8ab4f8">Clique para METAR ao vivo</span>`)
        .addTo(group);
      origMarker.on('click', () =>
        onSelectAirportRef.current?.({
          code: origCode,
          icao: origin.icao || undefined,
          name: origin.name || undefined,
          municipality: origin.municipality || undefined,
          country: origin.country || undefined,
          lat: origin.lat!,
          lon: origin.lon!
        })
      );
    }

    if (dest && typeof dest.lat === 'number' && typeof dest.lon === 'number') {
      const arcRemain = buildGreatCircleArc(acLat, acLon, dest.lat, dest.lon, 40);
      L.polyline(arcRemain, { color: '#fbbc04', weight: 2.3, dashArray: '6, 8', opacity: 0.9 }).addTo(group);

      const destCode = dest.iata || dest.icao || 'DEST';
      const destIcon = L.divIcon({
        className: 'airport-marker',
        html: `<div style="background:#202124; border:2px solid #fbbc04; color:#f1f3f4; padding:2px 6px; border-radius:6px; font-size:10px; font-weight:700; white-space:nowrap; box-shadow:0 2px 6px rgba(0,0,0,0.4); cursor:pointer;">${destCode}</div>`,
        iconSize: [44, 20],
        iconAnchor: [22, 10]
      });
      const destMarker = L.marker([dest.lat, dest.lon], { icon: destIcon, zIndexOffset: 900 })
        .bindTooltip(`<b>Destino: ${dest.name || destCode}</b><br>${dest.municipality || ''}, ${dest.country || ''}<br><span style="color:#fbbc04">Clique para METAR ao vivo</span>`)
        .addTo(group);
      destMarker.on('click', () =>
        onSelectAirportRef.current?.({
          code: destCode,
          icao: dest.icao || undefined,
          name: dest.name || undefined,
          municipality: dest.municipality || undefined,
          country: dest.country || undefined,
          lat: dest.lat!,
          lon: dest.lon!
        })
      );
    }

    const backendPts: [number, number][] = (selectedDetails?.trail || [])
      .filter((t) => typeof t.lat === 'number' && typeof t.lon === 'number')
      .map((t) => [t.lat, t.lon]);
    const livePts = liveTrailRef.current[selectedHex] || [];
    const combinedTrail = [...backendPts, ...livePts];

    if (combinedTrail.length >= 2) {
      L.polyline(combinedTrail, { color: '#34a853', weight: 3, opacity: 0.92 }).addTo(group);
    } else if (!dest && typeof ac.track === 'number') {
      const rad = (ac.track * Math.PI) / 180;
      const projLat = acLat + Math.cos(rad) * 0.65;
      const projLon = acLon + (Math.sin(rad) * 0.65) / Math.max(0.2, Math.cos((acLat * Math.PI) / 180));
      L.polyline(
        [
          [acLat, acLon],
          [projLat, projLon]
        ],
        { color: '#fbbc04', weight: 2, dashArray: '5, 7', opacity: 0.75 }
      ).addTo(group);
    }
  }, [selectedHex, selectedDetails, aircraft]);

  return (
    <div
      ref={mapContainerRef}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        zIndex: 1,
        backgroundColor: theme === 'light' ? '#e8eaed' : '#0f0f0f'
      }}
    />
  );
}
