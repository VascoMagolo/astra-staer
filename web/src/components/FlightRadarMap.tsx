import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { AircraftTelemetry } from '../../../shared/types';
import { STATION_COORDINATES } from '../../../shared/radioMath';

interface Props {
  aircraft: AircraftTelemetry[];
  selectedHex: string | null;
  onSelectAircraft: (hex: string) => void;
}

export default function FlightRadarMap({ aircraft, selectedHex, onSelectAircraft }: Props): JSX.Element {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<{ [hex: string]: L.Marker }>({});

  // 1. Inicialização segura do Leaflet (tolerante a React 18 StrictMode e re-renders)
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapRef.current) return;

    // Se o elemento DOM já tinha um mapa Leaflet acoplado, limpa o _leaflet_id
    // @ts-ignore
    if (mapContainerRef.current._leaflet_id) {
      // @ts-ignore
      delete mapContainerRef.current._leaflet_id;
    }

    const map = L.map(mapContainerRef.current, {
      center: [STATION_COORDINATES.lat, STATION_COORDINATES.lon],
      zoom: 9,
      zoomControl: false,
      attributionControl: false
    });

    // Cartografia Escura Esri World Dark Gray (Sem marca de água, sem chave)
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 16,
      attribution: 'Esri, HERE, Garmin, &copy; OpenStreetMap contributors'
    }).addTo(map);

    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 16,
      opacity: 0.85
    }).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    // Marcador da Antena do DEE / ISEP
    const antennaIcon = L.divIcon({
      className: 'antenna-marker',
      html: `<div style="background: #38bdf8; width: 14px; height: 14px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 0 15px #38bdf8;"></div>`,
      iconSize: [14, 14],
      iconAnchor: [7, 7]
    });
    L.marker([STATION_COORDINATES.lat, STATION_COORDINATES.lon], { icon: antennaIcon })
      .bindTooltip('<b>Estação Terrestre SSR (DEE / ISEP)</b><br>1090 MHz', { direction: 'top' })
      .addTo(map);

    // Anéis de Alcance Náutico (25 NM, 50 NM, 100 NM)
    const nmToMeters = 1852;
    [25, 50, 100].forEach((nm) => {
      L.circle([STATION_COORDINATES.lat, STATION_COORDINATES.lon], {
        radius: nm * nmToMeters,
        color: '#0284c7',
        weight: 1,
        dashArray: '4, 8',
        fill: false,
        opacity: 0.5
      }).addTo(map);
    });

    mapRef.current = map;

    // Forçar recálculo de dimensões do mapa após montagem
    const timer = setTimeout(() => {
      try {
        map.invalidateSize();
      } catch (_) {}
    }, 150);

    return () => {
      clearTimeout(timer);
      Object.values(markersRef.current).forEach((marker) => {
        try { marker.remove(); } catch (_) {}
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

  // 2. Atualização reativa de marcadores com validação rigorosa de coordenadas
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const currentHexes = new Set<string>();

    (aircraft || []).forEach((ac) => {
      // VALIDAÇÃO CRÍTICA: ignora se lat/lon forem null, undefined, NaN ou não-numéricos
      if (
        !ac ||
        !ac.hex ||
        typeof ac.lat !== 'number' ||
        typeof ac.lon !== 'number' ||
        isNaN(ac.lat) ||
        isNaN(ac.lon)
      ) {
        return;
      }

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

      const iconHtml = `
        <div style="display:flex; flex-direction:column; align-items:center; transform: rotate(${rot}deg);">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="${color}" style="filter: drop-shadow(0 2px 4px rgba(0,0,0,0.8)); cursor: pointer;">
            <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>
          </svg>
          <div style="transform: rotate(-${rot}deg); background: rgba(15,23,42,0.85); color: #fff; font-size: 8px; font-weight:700; padding:1px 3px; border-radius:3px; margin-top:2px; white-space:nowrap;">
            ${ac.callsign || ac.hex.toUpperCase()}
          </div>
        </div>
      `;

      const customIcon = L.divIcon({
        className: 'plane-icon',
        html: iconHtml,
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });

      try {
        if (markersRef.current[ac.hex]) {
          markersRef.current[ac.hex].setLatLng([ac.lat, ac.lon]);
          markersRef.current[ac.hex].setIcon(customIcon);
        } else {
          const marker = L.marker([ac.lat, ac.lon], { icon: customIcon }).addTo(map);
          marker.on('click', () => onSelectAircraft(ac.hex));
          markersRef.current[ac.hex] = marker;
        }
      } catch (err) {
        console.warn('Erro ao atualizar marcador:', ac.hex, err);
      }
    });

    // Remove aeronaves que saíram de alcance
    Object.keys(markersRef.current).forEach((hex) => {
      if (!currentHexes.has(hex)) {
        try {
          markersRef.current[hex].remove();
        } catch (_) {}
        delete markersRef.current[hex];
      }
    });
  }, [aircraft, selectedHex, onSelectAircraft]);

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
