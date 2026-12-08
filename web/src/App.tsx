import { useState, useEffect, useCallback, useRef } from 'react';
import {
  AircraftTelemetry,
  AircraftEnrichedDetails,
  AircraftMetadata,
  FilterParams,
  TrafficScope,
  WeatherLayerMode,
  WeatherGridResponse
} from '../../shared/types';
import { staerApi } from '../../shared/api';
import { STATION_COORDINATES } from '../../shared/radioMath';
import FlightRadarMap, { MapViewport } from './components/FlightRadarMap';
import ThreeRadarScope from './components/ThreeRadarScope';
import FlightDrawer from './components/FlightDrawer';
import FlightListPanel from './components/FlightListPanel';

const WEATHER_OPTIONS: Array<{ id: WeatherLayerMode; label: string }> = [
  { id: 'none', label: 'Limpo' },
  { id: 'wind', label: 'Vento' },
  { id: 'temperature', label: 'Temp' },
  { id: 'humidity', label: 'Humidade' }
];

const SCOPE_OPTIONS: Array<{ id: TrafficScope; label: string }> = [
  { id: 'global', label: 'Mundo' },
  { id: 'region', label: 'Regional 250NM' },
  { id: 'dee', label: 'DEE Porto' }
];

export default function App(): JSX.Element {
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [scope, setScope] = useState<TrafficScope>('global');
  const [weatherMode, setWeatherMode] = useState<WeatherLayerMode>('none');
  const [weatherGrid, setWeatherGrid] = useState<WeatherGridResponse | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  const [aircraft, setAircraft] = useState<AircraftTelemetry[]>([]);
  const [totalGlobal, setTotalGlobal] = useState<number | null>(null);
  const [visibleCount, setVisibleCount] = useState<number>(0);
  const [selectedHex, setSelectedHex] = useState<string | null>(null);
  const [selectedDetails, setSelectedDetails] = useState<AircraftEnrichedDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);
  const [showListPanel, setShowListPanel] = useState<boolean>(false);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [altitudeFilter, setAltitudeFilter] = useState<'all' | 'low' | 'high'>('all');
  const [isLive, setIsLive] = useState<boolean>(true);

  const [viewport, setViewport] = useState<MapViewport>({
    lat: STATION_COORDINATES.lat,
    lon: STATION_COORDINATES.lon,
    south: 37.5,
    north: 44.5,
    west: -13.0,
    east: -4.0,
    zoom: 8
  });

  const [flyToCommand, setFlyToCommand] = useState<{ lat: number; lon: number; zoom: number; ts: number } | null>(null);
  const [fitBoundsCommand, setFitBoundsCommand] = useState<{
    bounds: [[number, number], [number, number]];
    ts: number;
  } | null>(null);

  // Cache local de modelos específicos já resolvidos
  const metaCacheRef = useRef<Record<string, AircraftMetadata>>({});
  const lastTrafficCenterRef = useRef<{ lat: number; lon: number }>({
    lat: STATION_COORDINATES.lat,
    lon: STATION_COORDINATES.lon
  });

  const hydrateAircraftList = useCallback((list: AircraftTelemetry[]) => {
    return list.map((ac) => {
      const cached = metaCacheRef.current[ac.hex];
      return cached
        ? {
            ...ac,
            model: ac.model || cached.model || null,
            type_code: ac.type_code || cached.type_code || null,
            registration: ac.registration || cached.registration || null,
            operator: ac.operator || cached.operator || null
          }
        : ac;
    });
  }, []);

  // 1. Arranque instantâneo (Regional+DEE em <300ms) + Polling contínuo de Telemetria
  useEffect(() => {
    let isMounted = true;

    const buildFilters = (overrideScope?: TrafficScope): FilterParams => {
      const filters: FilterParams = {
        scope: overrideScope || scope,
        lat: viewport.lat,
        lon: viewport.lon,
        dist: 250,
        south: viewport.south,
        north: viewport.north,
        west: viewport.west,
        east: viewport.east,
        zoom: viewport.zoom
      };
      if (altitudeFilter === 'low') filters.max_alt = 10000;
      if (altitudeFilter === 'high') filters.min_alt = 10000;
      return filters;
    };

    const fetchTelemetry = async (overrideScope?: TrafficScope) => {
      try {
        const res = await staerApi.getLiveTraffic(buildFilters(overrideScope));
        if (isMounted) {
          const list = Array.isArray(res?.aircraft) ? res.aircraft : [];
          setAircraft(hydrateAircraftList(list));
          setTotalGlobal(typeof res?.total_global === 'number' ? res.total_global : list.length);
          setIsLive(true);
        }
      } catch {
        if (isMounted) {
          setIsLive(false);
        }
      }
    };

    // Se ainda não temos aeronaves e estamos em modo global, mostra imediatamente a camada rápida (region)
    if (aircraft.length === 0 && scope === 'global') {
      fetchTelemetry('region').then(() => {
        if (isMounted) fetchTelemetry('global');
      });
    } else {
      fetchTelemetry();
    }

    const intervalMs = scope === 'global' ? 6000 : 2800;
    const interval = setInterval(() => fetchTelemetry(), intervalMs);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [altitudeFilter, scope, viewport.zoom, Math.round(viewport.lat), Math.round(viewport.lon), hydrateAircraftList]);

  // 2. Carregamento automático de detalhes, fotografia real e rota ao selecionar uma aeronave
  useEffect(() => {
    if (!selectedHex) {
      setSelectedDetails(null);
      return;
    }

    let cancelled = false;
    setLoadingDetails(true);
    const currentAc = aircraft.find((a) => a.hex === selectedHex);

    staerApi
      .getAircraftDetails(selectedHex, currentAc?.callsign)
      .then((details) => {
        if (cancelled) return;
        setSelectedDetails(details);
        setLoadingDetails(false);

        if (details?.metadata) {
          metaCacheRef.current[selectedHex] = details.metadata;
          setAircraft((prev) =>
            prev.map((a) =>
              a.hex === selectedHex
                ? {
                    ...a,
                    model: a.model || details.metadata.model || null,
                    type_code: a.type_code || details.metadata.type_code || null,
                    registration: a.registration || details.metadata.registration || null,
                    operator: a.operator || details.metadata.operator || null
                  }
                : a
            )
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadingDetails(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedHex]);

  // 3. Carregamento da Grelha Meteorológica (Vento, Temperatura, Humidade) para o viewport
  useEffect(() => {
    if (weatherMode === 'none') return;
    let cancelled = false;
    setWeatherLoading(true);

    staerApi
      .getWeatherGrid(viewport.south, viewport.north, viewport.west, viewport.east)
      .then((grid) => {
        if (!cancelled) {
          setWeatherGrid(grid);
          setWeatherLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setWeatherLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    weatherMode,
    Math.round(viewport.south),
    Math.round(viewport.north),
    Math.round(viewport.west),
    Math.round(viewport.east)
  ]);

  const handleSelectAircraft = useCallback((hex: string) => {
    setSelectedHex(hex);
  }, []);

  const handleViewportChange = useCallback((vp: MapViewport) => {
    lastTrafficCenterRef.current = { lat: vp.lat, lon: vp.lon };
    setViewport(vp);
  }, []);

  const handleFocusRoute = useCallback(() => {
    const ac = aircraft.find((a) => a.hex === selectedHex);
    const orig = selectedDetails?.route?.origin;
    const dest = selectedDetails?.route?.destination;
    const pts: [number, number][] = [];
    if (ac && typeof ac.lat === 'number' && typeof ac.lon === 'number') pts.push([ac.lat, ac.lon]);
    if (orig && typeof orig.lat === 'number' && typeof orig.lon === 'number') pts.push([orig.lat, orig.lon]);
    if (dest && typeof dest.lat === 'number' && typeof dest.lon === 'number') pts.push([dest.lat, dest.lon]);
    if (pts.length >= 2) {
      const lats = pts.map((p) => p[0]);
      const lons = pts.map((p) => p[1]);
      setFitBoundsCommand({
        bounds: [
          [Math.min(...lats), Math.min(...lons)],
          [Math.max(...lats), Math.max(...lons)]
        ],
        ts: Date.now()
      });
    }
  }, [aircraft, selectedHex, selectedDetails]);

  const filteredAircraft = (aircraft || []).filter((ac) => {
    if (!ac || !ac.hex) return false;
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (ac.callsign && ac.callsign.toLowerCase().includes(q)) ||
      ac.hex.toLowerCase().includes(q) ||
      (ac.model && ac.model.toLowerCase().includes(q)) ||
      (ac.type_code && ac.type_code.toLowerCase().includes(q)) ||
      (ac.registration && ac.registration.toLowerCase().includes(q)) ||
      (ac.operator && ac.operator.toLowerCase().includes(q))
    );
  });

  const selectedPlane = aircraft.find((a) => a && a.hex === selectedHex);

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden', backgroundColor: '#090c15' }}>
      {/* TOPBAR SÓBRIA (LINEAR/APPLE GLASS) */}
      <header
        style={{
          position: 'absolute',
          top: 14,
          left: 14,
          right: 14,
          height: 52,
          zIndex: 1000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'rgba(13, 17, 28, 0.84)',
          backdropFilter: 'blur(16px) saturate(110%)',
          WebkitBackdropFilter: 'blur(16px) saturate(110%)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: 14,
          padding: '0 14px',
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.35)',
          gap: 10
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <span style={{ fontSize: '0.95rem', fontWeight: 700, letterSpacing: '-0.025em', color: '#f4f4f6' }}>
            STAER
          </span>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: '0.72rem',
              fontWeight: 500,
              color: '#9da3ae',
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              padding: '2px 8px',
              borderRadius: 9999,
              whiteSpace: 'nowrap'
            }}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                backgroundColor: isLive ? '#22c55e' : '#eab308'
              }}
            />
            {isLive ? '1090 MHz + Global' : 'Offline'}
          </div>

          {/* Seletor de Cobertura (Mundo Todo / Regional / DEE) */}
          <div
            style={{
              display: 'flex',
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: 9,
              padding: 2,
              gap: 2
            }}
          >
            {SCOPE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => {
                  setScope(opt.id);
                  if (opt.id === 'global' && viewport.zoom > 5) {
                    setFlyToCommand({ lat: 35, lon: -10, zoom: 3, ts: Date.now() });
                  } else if (opt.id === 'dee') {
                    setFlyToCommand({
                      lat: STATION_COORDINATES.lat,
                      lon: STATION_COORDINATES.lon,
                      zoom: 9,
                      ts: Date.now()
                    });
                  }
                }}
                style={{
                  background: scope === opt.id ? 'rgba(56, 189, 248, 0.16)' : 'transparent',
                  color: scope === opt.id ? '#38bdf8' : '#9da3ae',
                  fontWeight: scope === opt.id ? 600 : 500,
                  border: 'none',
                  padding: '3px 9px',
                  height: 26,
                  borderRadius: 6,
                  fontSize: '0.74rem',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap'
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <input
            type="text"
            placeholder="Filtrar voo, modelo B738, matrícula..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              color: '#f4f4f6',
              fontSize: '0.8rem',
              height: 32,
              width: 220,
              padding: '0 12px',
              borderRadius: 10,
              outline: 'none'
            }}
          />

          <div
            style={{
              display: 'flex',
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: 10,
              padding: 2,
              gap: 2
            }}
          >
            <button
              onClick={() => setViewMode('2d')}
              style={{
                background: viewMode === '2d' ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
                color: viewMode === '2d' ? '#f4f4f6' : '#9da3ae',
                fontWeight: viewMode === '2d' ? 600 : 500,
                border: 'none',
                padding: '4px 12px',
                height: 28,
                borderRadius: 6,
                fontSize: '0.78rem',
                cursor: 'pointer'
              }}
            >
              Mapa 2D
            </button>
            <button
              onClick={() => setViewMode('3d')}
              style={{
                background: viewMode === '3d' ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
                color: viewMode === '3d' ? '#f4f4f6' : '#9da3ae',
                fontWeight: viewMode === '3d' ? 600 : 500,
                border: 'none',
                padding: '4px 12px',
                height: 28,
                borderRadius: 6,
                fontSize: '0.78rem',
                cursor: 'pointer'
              }}
            >
              Radar 3D
            </button>
          </div>
        </div>
      </header>

      {/* BARRA DE METEOROLOGIA E ATALHOS DE NAVEGAÇÃO (CANTO SUPERIOR DIREITO) */}
      {viewMode === '2d' && (
        <div
          style={{
            position: 'absolute',
            top: 76,
            right: 14,
            zIndex: 995,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 3,
              background: 'rgba(13, 17, 28, 0.84)',
              backdropFilter: 'blur(16px) saturate(110%)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: 10,
              padding: 3,
              boxShadow: '0 4px 16px rgba(0,0,0,0.3)'
            }}
          >
            <span style={{ fontSize: '0.7rem', color: '#6b7280', padding: '0 6px', fontWeight: 600 }}>
              Clima{weatherLoading ? '…' : ':'}
            </span>
            {WEATHER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => setWeatherMode(opt.id)}
                style={{
                  background: weatherMode === opt.id ? 'rgba(56, 189, 248, 0.18)' : 'transparent',
                  color: weatherMode === opt.id ? '#38bdf8' : '#9da3ae',
                  fontWeight: weatherMode === opt.id ? 600 : 500,
                  border: 'none',
                  padding: '4px 9px',
                  borderRadius: 6,
                  fontSize: '0.74rem',
                  cursor: 'pointer'
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => setShowListPanel((v) => !v)}
            style={{
              background: showListPanel ? 'rgba(56, 189, 248, 0.18)' : 'rgba(13, 17, 28, 0.84)',
              backdropFilter: 'blur(16px)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              color: showListPanel ? '#38bdf8' : '#f4f4f6',
              borderRadius: 10,
              padding: '6px 12px',
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            Lista de Voos
          </button>

          <button
            onClick={() =>
              setFlyToCommand({
                lat: STATION_COORDINATES.lat,
                lon: STATION_COORDINATES.lon,
                zoom: 9,
                ts: Date.now()
              })
            }
            style={{
              background: 'rgba(13, 17, 28, 0.84)',
              backdropFilter: 'blur(16px)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              color: '#9da3ae',
              borderRadius: 10,
              padding: '6px 10px',
              fontSize: '0.75rem',
              fontWeight: 500,
              cursor: 'pointer'
            }}
          >
            Porto DEE
          </button>
        </div>
      )}

      {/* LEGENDA METEOROLÓGICA FLUTUANTE */}
      {viewMode === '2d' && weatherMode !== 'none' && (
        <div
          style={{
            position: 'absolute',
            bottom: 64,
            right: 14,
            zIndex: 990,
            background: 'rgba(13, 17, 28, 0.88)',
            backdropFilter: 'blur(16px)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: 10,
            padding: '8px 12px',
            minWidth: 200
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: '#f4f4f6', fontWeight: 600, marginBottom: 5 }}>
            <span>
              {weatherMode === 'wind'
                ? 'Vento (10m · km/h)'
                : weatherMode === 'temperature'
                ? 'Temperatura (°C)'
                : 'Humidade Relativa (%)'}
            </span>
            <span style={{ color: '#6b7280', fontWeight: 500 }}>Open-Meteo</span>
          </div>
          <div
            style={{
              height: 6,
              borderRadius: 9999,
              background:
                weatherMode === 'wind'
                  ? 'linear-gradient(90deg, #1e3a8a, #0ea5e9, #10b981, #f59e0b, #ef4444)'
                  : weatherMode === 'temperature'
                  ? 'linear-gradient(90deg, #2563eb, #06b6d4, #22c55e, #eab308, #ef4444)'
                  : 'linear-gradient(90deg, #f59e0b, #10b981, #0ea5e9, #6366f1)'
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.65rem', color: '#9da3ae', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
            {weatherMode === 'wind' ? (
              <>
                <span>0</span>
                <span>25</span>
                <span>50</span>
                <span>100+ km/h</span>
              </>
            ) : weatherMode === 'temperature' ? (
              <>
                <span>-10°C</span>
                <span>12°C</span>
                <span>22°C</span>
                <span>35°C+</span>
              </>
            ) : (
              <>
                <span>20%</span>
                <span>50%</span>
                <span>75%</span>
                <span>95%+</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* VISTA CARTOGRÁFICA 2D OU RADAR 3D THREE.JS */}
      {viewMode === '2d' ? (
        <FlightRadarMap
          aircraft={filteredAircraft}
          selectedHex={selectedHex}
          selectedDetails={selectedDetails}
          weatherMode={weatherMode}
          weatherGrid={weatherGrid}
          flyToCommand={flyToCommand}
          fitBoundsCommand={fitBoundsCommand}
          onSelectAircraft={handleSelectAircraft}
          onViewportChange={handleViewportChange}
          onVisibleCountChange={setVisibleCount}
        />
      ) : (
        <ThreeRadarScope aircraft={filteredAircraft} />
      )}

      {/* PAINEL LATERAL DE DETALHES DE VOO + ROTA + FOTO REAL */}
      {selectedHex && (
        <FlightDrawer
          hex={selectedHex}
          aircraft={selectedPlane}
          details={selectedDetails}
          loading={loadingDetails}
          onClose={() => setSelectedHex(null)}
          onFocusRoute={handleFocusRoute}
        />
      )}

      {/* LISTA LATERAL DE VOOS E MODELOS DE AVIÃO */}
      {showListPanel && (
        <FlightListPanel
          aircraft={filteredAircraft}
          selectedHex={selectedHex}
          onSelectFlight={(ac) => {
            setSelectedHex(ac.hex);
            if (typeof ac.lat === 'number' && typeof ac.lon === 'number') {
              setFlyToCommand({ lat: ac.lat, lon: ac.lon, zoom: Math.max(viewport.zoom, 7), ts: Date.now() });
            }
          }}
          onClose={() => setShowListPanel(false)}
        />
      )}

      {/* FLOATING HUD INFERIOR */}
      <footer
        style={{
          position: 'absolute',
          bottom: 16,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 1000,
          height: 38,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          background: 'rgba(13, 17, 28, 0.84)',
          backdropFilter: 'blur(16px) saturate(110%)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: 9999,
          padding: '0 16px',
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.35)',
          fontSize: '0.78rem',
          color: '#9da3ae',
          whiteSpace: 'nowrap'
        }}
      >
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>
          Em contacto:{' '}
          <strong style={{ color: '#f4f4f6', fontWeight: 600 }}>
            {(totalGlobal && totalGlobal > filteredAircraft.length ? totalGlobal : filteredAircraft.length).toLocaleString()}
          </strong>
          {viewMode === '2d' && (
            <span style={{ color: '#6b7280' }}> ({visibleCount} no ecrã)</span>
          )}
        </span>
        <div style={{ width: 1, height: 14, backgroundColor: 'rgba(255, 255, 255, 0.08)' }} />
        <button
          onClick={() => setAltitudeFilter('all')}
          style={{
            background: altitudeFilter === 'all' ? 'rgba(255, 255, 255, 0.12)' : 'transparent',
            color: altitudeFilter === 'all' ? '#f4f4f6' : '#9da3ae',
            fontWeight: altitudeFilter === 'all' ? 600 : 500,
            border: 'none',
            padding: '3px 8px',
            borderRadius: 9999,
            fontSize: '0.74rem',
            cursor: 'pointer'
          }}
        >
          Todos
        </button>
        <button
          onClick={() => setAltitudeFilter('low')}
          style={{
            background: altitudeFilter === 'low' ? 'rgba(255, 255, 255, 0.12)' : 'transparent',
            color: altitudeFilter === 'low' ? '#f4f4f6' : '#9da3ae',
            fontWeight: altitudeFilter === 'low' ? 600 : 500,
            border: 'none',
            padding: '3px 8px',
            borderRadius: 9999,
            fontSize: '0.74rem',
            cursor: 'pointer'
          }}
        >
          &lt; 10k ft
        </button>
        <button
          onClick={() => setAltitudeFilter('high')}
          style={{
            background: altitudeFilter === 'high' ? 'rgba(255, 255, 255, 0.12)' : 'transparent',
            color: altitudeFilter === 'high' ? '#f4f4f6' : '#9da3ae',
            fontWeight: altitudeFilter === 'high' ? 600 : 500,
            border: 'none',
            padding: '3px 8px',
            borderRadius: 9999,
            fontSize: '0.74rem',
            cursor: 'pointer'
          }}
        >
          &gt; 10k ft
        </button>
      </footer>
    </div>
  );
}
