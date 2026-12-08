import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AircraftTelemetry,
  AircraftEnrichedDetails,
  WeatherGridResponse,
  WeatherLayerMode
} from '../../../shared/types';
import { STATION_COORDINATES, buildGreatCircleArc } from '../../../shared/radioMath';
import { WeatherCanvasController } from './WeatherOverlay';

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
  flyToCommand: { lat: number; lon: number; zoom: number; ts: number } | null;
  fitBoundsCommand: { bounds: [[number, number], [number, number]]; ts: number } | null;
  onSelectAircraft: (hex: string) => void;
  onViewportChange: (viewport: MapViewport) => void;
  onVisibleCountChange?: (count: number) => void;
}

const MAX_RENDERED_MARKERS = 420;

export default function FlightRadarMap({
  aircraft,
  selectedHex,
  selectedDetails,
  weatherMode,
  weatherGrid,
  flyToCommand,
  fitBoundsCommand,
  onSelectAircraft,
  onViewportChange,
  onVisibleCountChange
}: Props): JSX.Element {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<{ [hex: string]: L.Marker }>({});
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const weatherCtrlRef = useRef<WeatherCanvasController | null>(null);
  const liveTrailRef = useRef<{ [hex: string]: [number, number][] }>({});
  const [viewportTick, setViewportTick] = useState(0);

  // Refs para callbacks estáveis
  const onSelectRef = useRef(onSelectAircraft);
  onSelectRef.current = onSelectAircraft;
  const onViewportRef = useRef(onViewportChange);
  onViewportRef.current = onViewportChange;

  // 1. Inicialização do mapa Leaflet + camada meteorológica + camada de rotas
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
      worldCopyJump: true,
      zoomControl: false,
      attributionControl: false
    });

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 16,
        attribution: 'Esri, HERE, Garmin, &copy; OpenStreetMap contributors'
      }
    ).addTo(map);

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 16,
        opacity: 0.85
      }
    ).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    // Estação Terrestre DEE / ISEP + anéis de cobertura rádio
    const antennaIcon = L.divIcon({
      className: 'antenna-marker',
      html: `<div style="background: #38bdf8; width: 12px; height: 12px; border-radius: 50%; border: 2px solid #fff; box-shadow: 0 0 12px rgba(56,189,248,0.8);"></div>`,
      iconSize: [12, 12],
      iconAnchor: [6, 6]
    });
    L.marker([STATION_COORDINATES.lat, STATION_COORDINATES.lon], { icon: antennaIcon })
      .bindTooltip('<b>Estação Terrestre SSR (DEE / ISEP)</b><br>Porto · 1090 MHz', { direction: 'top' })
      .addTo(map);

    const nmToMeters = 1852;
    [25, 50, 100].forEach((nm) => {
      L.circle([STATION_COORDINATES.lat, STATION_COORDINATES.lon], {
        radius: nm * nmToMeters,
        color: '#0284c7',
        weight: 1,
        dashArray: '4, 8',
        fill: false,
        opacity: 0.45
      }).addTo(map);
    });

    routeLayerRef.current = L.layerGroup().addTo(map);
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

    map.on('moveend zoomend', emitViewport);

    const timer = setTimeout(() => {
      try {
        map.invalidateSize();
        emitViewport();
      } catch (_) {}
    }, 150);

    return () => {
      clearTimeout(timer);
      map.off('moveend zoomend', emitViewport);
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

  // 2. Sincronização de comandos de navegação (voar para ponto / focar rota)
  useEffect(() => {
    if (!mapRef.current || !flyToCommand) return;
    mapRef.current.flyTo([flyToCommand.lat, flyToCommand.lon], flyToCommand.zoom, { duration: 0.9 });
  }, [flyToCommand]);

  useEffect(() => {
    if (!mapRef.current || !fitBoundsCommand) return;
    mapRef.current.fitBounds(fitBoundsCommand.bounds, { padding: [70, 70], maxZoom: 9 });
  }, [fitBoundsCommand]);

  // 3. Sincronização da camada meteorológica (Vento, Temperatura, Humidade)
  useEffect(() => {
    weatherCtrlRef.current?.update(weatherMode, weatherGrid);
  }, [weatherMode, weatherGrid]);

  // 4. Registo de rasto ao vivo + Renderização otimizada de aeronaves no viewport
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // Atualiza memória de rasto da aeronave selecionada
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

    // Filtra apenas aeronaves dentro da área visível (+ aeronave selecionada)
    const inView: AircraftTelemetry[] = [];
    let selectedAc: AircraftTelemetry | null = null;

    for (const ac of aircraft) {
      if (!ac || !ac.hex || typeof ac.lat !== 'number' || typeof ac.lon !== 'number' || isNaN(ac.lat) || isNaN(ac.lon)) {
        continue;
      }
      if (ac.hex === selectedHex) {
        selectedAc = ac;
      }
      if (paddedBounds.contains([ac.lat, ac.lon])) {
        inView.push(ac);
      }
    }

    // Limita marcadores em zoom muito afastado para garantir 60 FPS no modo Global
    let renderList = inView;
    if (inView.length > MAX_RENDERED_MARKERS) {
      const priority = inView.filter((a) => a.hex === selectedHex || a.source === 'rx_dee' || a.source === 'adsb_fi');
      const rest = inView.filter((a) => a.hex !== selectedHex && a.source !== 'rx_dee' && a.source !== 'adsb_fi');
      const remainingSlots = Math.max(0, MAX_RENDERED_MARKERS - priority.length);
      const step = Math.max(1, Math.ceil(rest.length / Math.max(1, remainingSlots)));
      const sampled = rest.filter((_, i) => i % step === 0).slice(0, remainingSlots);
      renderList = [...priority, ...sampled];
    } else if (selectedAc && !renderList.some((a) => a.hex === selectedAc!.hex)) {
      renderList = [...renderList, selectedAc];
    }

    onVisibleCountChange?.(inView.length);

    const currentHexes = new Set<string>();
    const showLabels = zoom >= 6;

    renderList.forEach((ac) => {
      const acLat = ac.lat;
      const acLon = ac.lon;
      if (typeof acLat !== 'number' || typeof acLon !== 'number') return;
      currentHexes.add(ac.hex);
      const isSelected = ac.hex === selectedHex;
      const rot = typeof ac.track === 'number' && !isNaN(ac.track) ? ac.track : 0;
      const alt = typeof ac.altitude === 'number' && !isNaN(ac.altitude) ? ac.altitude : 0;
      const color = isSelected
        ? '#f59e0b'
        : alt < 10000
        ? '#22c55e'
        : alt < 25000
        ? '#06b6d4'
        : '#3b82f6';

      const size = isSelected ? 28 : zoom < 5 ? 18 : 24;
      const labelTitle = ac.callsign || ac.hex.toUpperCase();
      const typeTag = ac.type_code ? ` · ${ac.type_code}` : '';

      const iconHtml = `
        <div style="display:flex; flex-direction:column; align-items:center;">
          <div style="transform: rotate(${rot}deg); line-height:0;">
            <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}" style="filter: drop-shadow(0 1px 3px rgba(0,0,0,0.85)); cursor: pointer;">
              <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>
            </svg>
          </div>
          ${
            showLabels || isSelected
              ? `<div style="background: ${
                  isSelected ? 'rgba(245, 158, 11, 0.92)' : 'rgba(13, 17, 28, 0.85)'
                }; color: ${
                  isSelected ? '#090c15' : '#f4f4f6'
                }; border: 1px solid rgba(255,255,255,0.12); font-size: 9px; font-weight: 600; font-family: monospace; padding: 1px 4px; border-radius: 4px; margin-top: 2px; white-space: nowrap;">
                  ${labelTitle}<span style="opacity:0.75">${typeTag}</span>
                </div>`
              : ''
          }
        </div>
      `;

      const customIcon = L.divIcon({
        className: 'plane-icon',
        html: iconHtml,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2]
      });

      const modelText = ac.model || (ac.type_code ? `Tipo ${ac.type_code}` : 'Modelo ao selecionar');
      const regText = ac.registration ? ` (${ac.registration})` : '';
      const altText = typeof ac.altitude === 'number' ? `${ac.altitude.toLocaleString()} ft` : '—';
      const spdText = typeof ac.speed === 'number' ? `${ac.speed} kt` : '—';
      const tooltipHtml = `
        <div style="font-family: Satoshi, system-ui, sans-serif; font-size: 11px; line-height: 1.4;">
          <div style="font-weight: 700; color: #f4f4f6;">${labelTitle}${regText}</div>
          <div style="color: #38bdf8; font-weight: 500;">${modelText}</div>
          <div style="color: #9da3ae; font-variant-numeric: tabular-nums;">${altText} · ${spdText}</div>
        </div>
      `;

      try {
        if (markersRef.current[ac.hex]) {
          const marker = markersRef.current[ac.hex];
          marker.setLatLng([acLat, acLon]);
          marker.setIcon(customIcon);
          marker.setZIndexOffset(isSelected ? 1000 : 0);
          marker.setTooltipContent(tooltipHtml);
        } else {
          const marker = L.marker([acLat, acLon], {
            icon: customIcon,
            zIndexOffset: isSelected ? 1000 : 0
          }).addTo(map);
          marker.bindTooltip(tooltipHtml, {
            direction: 'top',
            offset: [0, -10],
            opacity: 0.96
          });
          marker.on('click', () => onSelectRef.current(ac.hex));
          markersRef.current[ac.hex] = marker;
        }
      } catch (err) {
        console.warn('Erro ao atualizar marcador:', ac.hex, err);
      }
    });

    Object.keys(markersRef.current).forEach((hex) => {
      if (!currentHexes.has(hex)) {
        try {
          markersRef.current[hex].remove();
        } catch (_) {}
        delete markersRef.current[hex];
      }
    });
  }, [aircraft, selectedHex, viewportTick, onVisibleCountChange]);

  // 5. Desenho da ROTA COMPLETA e TRAJETO REAL ao clicar numa aeronave
  useEffect(() => {
    const group = routeLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (!selectedHex) return;
    const ac = aircraft.find((a) => a.hex === selectedHex);
    if (!ac || typeof ac.lat !== 'number' || typeof ac.lon !== 'number') return;

    const acLat = ac.lat;
    const acLon = ac.lon;

    // A. Rota Prevista (Origem -> Aeronave -> Destino) via Grande Círculo
    const origin = selectedDetails?.route?.origin;
    const dest = selectedDetails?.route?.destination;

    if (origin && typeof origin.lat === 'number' && typeof origin.lon === 'number') {
      const arcFlown = buildGreatCircleArc(origin.lat, origin.lon, acLat, acLon, 40);
      L.polyline(arcFlown, {
        color: '#38bdf8',
        weight: 2.5,
        opacity: 0.85
      }).addTo(group);

      const origCode = origin.iata || origin.icao || 'ORIG';
      const origIcon = L.divIcon({
        className: 'airport-marker',
        html: `<div style="background:#090c15; border:2px solid #38bdf8; color:#f4f4f6; padding:2px 6px; border-radius:6px; font-size:10px; font-weight:700; white-space:nowrap; box-shadow:0 4px 12px rgba(0,0,0,0.6);">${origCode}</div>`,
        iconSize: [44, 20],
        iconAnchor: [22, 10]
      });
      L.marker([origin.lat, origin.lon], { icon: origIcon })
        .bindTooltip(`<b>Origem: ${origin.name || origCode}</b><br>${origin.municipality || ''}, ${origin.country || ''}`)
        .addTo(group);
    }

    if (dest && typeof dest.lat === 'number' && typeof dest.lon === 'number') {
      const arcRemain = buildGreatCircleArc(acLat, acLon, dest.lat, dest.lon, 40);
      L.polyline(arcRemain, {
        color: '#f59e0b',
        weight: 2.2,
        dashArray: '6, 8',
        opacity: 0.9
      }).addTo(group);

      const destCode = dest.iata || dest.icao || 'DEST';
      const destIcon = L.divIcon({
        className: 'airport-marker',
        html: `<div style="background:#090c15; border:2px solid #f59e0b; color:#f4f4f6; padding:2px 6px; border-radius:6px; font-size:10px; font-weight:700; white-space:nowrap; box-shadow:0 4px 12px rgba(0,0,0,0.6);">${destCode}</div>`,
        iconSize: [44, 20],
        iconAnchor: [22, 10]
      });
      L.marker([dest.lat, dest.lon], { icon: destIcon })
        .bindTooltip(`<b>Destino: ${dest.name || destCode}</b><br>${dest.municipality || ''}, ${dest.country || ''}`)
        .addTo(group);
    }

    // B. Trajeto Real Percorrido (Backend Trail + Sessão Local)
    const backendPts: [number, number][] = (selectedDetails?.trail || [])
      .filter((t) => typeof t.lat === 'number' && typeof t.lon === 'number')
      .map((t) => [t.lat, t.lon]);
    const livePts = liveTrailRef.current[selectedHex] || [];
    const combinedTrail = [...backendPts, ...livePts];

    if (combinedTrail.length >= 2) {
      L.polyline(combinedTrail, {
        color: '#22c55e',
        weight: 3,
        opacity: 0.9
      }).addTo(group);
    } else if (!dest && typeof ac.track === 'number') {
      // Caso não haja rota publicada nem rasto longo, desenha projeção de rumo (vetor futuro)
      const rad = (ac.track * Math.PI) / 180;
      const projLat = acLat + Math.cos(rad) * 0.65;
      const projLon = acLon + (Math.sin(rad) * 0.65) / Math.max(0.2, Math.cos((acLat * Math.PI) / 180));
      L.polyline(
        [
          [acLat, acLon],
          [projLat, projLon]
        ],
        {
          color: '#f59e0b',
          weight: 2,
          dashArray: '5, 7',
          opacity: 0.75
        }
      ).addTo(group);
    }
  }, [selectedHex, selectedDetails, aircraft]);

  return (
    <div
      ref={mapContainerRef}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100%',
        height: '100%',
        zIndex: 1,
        backgroundColor: '#090c15'
      }}
    />
  );
}
