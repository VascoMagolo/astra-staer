import { useState, useEffect, useCallback, useRef, useMemo, lazy, Suspense } from 'react';
import {
  Menu,
  Search,
  X,
  Map as MapIcon,
  Box,
  List,
  Radio,
  History,
  Sun,
  Moon,
  AlertTriangle,
  LocateFixed,
  Play,
  Pause,
  Plane,
  Radar,
  Ruler,
  Volume2,
  VolumeX,
  Compass
} from 'lucide-react';
import {
  AircraftTelemetry,
  AircraftEnrichedDetails,
  AircraftMetadata,
  FilterParams,
  TrafficScope,
  WeatherLayerMode,
  WeatherGridResponse,
  WeatherReport,
  ActiveView,
  SnapshotFrame
} from '../../shared/types';
import { staerApi } from '../../shared/api';
import { STATION_COORDINATES, haversineDistanceKm } from '../../shared/radioMath';
import FlightRadarMap, { MapViewport } from './components/FlightRadarMap';
import FlightDrawer from './components/FlightDrawer';
import FlightsTableView from './components/FlightsTableView';
import RfAnalyticsView from './components/RfAnalyticsView';
import ReplayView from './components/ReplayView';
import { THEMES, UiTheme } from './theme';

const ThreeRadarScope = lazy(() => import('./components/ThreeRadarScope'));
const FlightSim3DView = lazy(() => import('./components/FlightSim3DView'));

const WEATHER_OPTIONS: Array<{ id: WeatherLayerMode; label: string }> = [
  { id: 'none', label: 'Limpo' },
  { id: 'wind', label: 'Vento' },
  { id: 'temperature', label: 'Temperatura' },
  { id: 'humidity', label: 'Humidade' },
  { id: 'rain', label: 'Chuva' }
];

const SCOPE_OPTIONS: Array<{ id: TrafficScope; label: string }> = [
  { id: 'global', label: 'Mundo' },
  { id: 'region', label: 'Regional' },
  { id: 'dee', label: 'DEE Porto' }
];

const EMERGENCY_SQUAWKS = new Set(['7700', '7600', '7500']);
const RF_STORAGE_KEY = 'staer_rf_history_v1';

function loadStoredRfSamples(): AircraftTelemetry[] {
  try {
    const raw = localStorage.getItem(RF_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - 24 * 3600 * 1000;
    return parsed
      .filter((item: any) => item && item.ac && typeof item.ts === 'number' && item.ts >= cutoff)
      .map((item: any) => item.ac);
  } catch {
    return [];
  }
}

function playSoftAlertChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [784, 1046].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.06, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.18);
    });
  } catch {}
}
const WIDEBODY_TYPES = new Set([
  'B77W', 'B772', 'B77L', 'B788', 'B789', 'B78X',
  'A359', 'A35K', 'A332', 'A333', 'A339', 'A388',
  'B744', 'B748', 'B763', 'B764', 'A343', 'A346'
]);
type TrafficCategoryFilter = 'all' | 'dee' | 'tap' | 'ryr' | 'heavy';

const QUICK_HUBS: Array<{ code: string; name: string; lat: number; lon: number; zoom: number }> = [
  { code: 'LPPR', name: 'Porto (Estação DEE)', lat: STATION_COORDINATES.lat, lon: STATION_COORDINATES.lon, zoom: 8 },
  { code: 'LPPT', name: 'Lisboa', lat: 38.7742, lon: -9.1342, zoom: 8 },
  { code: 'LEMD', name: 'Madrid', lat: 40.4719, lon: -3.5626, zoom: 7 },
  { code: 'EGLL', name: 'Londres', lat: 51.47, lon: -0.4543, zoom: 7 },
  { code: 'LFPG', name: 'Paris', lat: 49.0097, lon: 2.5479, zoom: 7 },
  { code: 'KJFK', name: 'Nova Iorque', lat: 40.6413, lon: -73.7781, zoom: 7 },
  { code: 'RJTT', name: 'Tóquio', lat: 35.5494, lon: 139.7798, zoom: 7 }
];

export default function App(): JSX.Element {
  const [uiTheme, setUiTheme] = useState<UiTheme>('dark');
  const theme = THEMES[uiTheme];

  const [sidebarExpanded, setSidebarExpanded] = useState<boolean>(false);
  const [showMobileFilters, setShowMobileFilters] = useState<boolean>(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const [activeView, setActiveView] = useState<ActiveView>('radar');
  const [scope, setScope] = useState<TrafficScope>('global');

  const [weatherMode, setWeatherMode] = useState<WeatherLayerMode>('none');
  const [weatherGrid, setWeatherGrid] = useState<WeatherGridResponse | null>(null);
  const [rainTileUrl, setRainTileUrl] = useState<string | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  const [aircraft, setAircraft] = useState<AircraftTelemetry[]>([]);
  const [totalGlobal, setTotalGlobal] = useState<number | null>(null);
  const [visibleCount, setVisibleCount] = useState<number>(0);

  const [selectedHex, setSelectedHex] = useState<string | null>(null);
  const [selectedDetails, setSelectedDetails] = useState<AircraftEnrichedDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);
  const [followSelected, setFollowSelected] = useState<boolean>(false);

  const [userLocation, setUserLocation] = useState<{ lat: number; lon: number } | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchFocused, setSearchFocused] = useState<boolean>(false);
  const [altitudeFilter, setAltitudeFilter] = useState<'all' | 'low' | 'high'>('all');
  const [trafficFilter, setTrafficFilter] = useState<TrafficCategoryFilter>('all');
  const [compareDee, setCompareDee] = useState<boolean>(false);
  const [rulerMode, setRulerMode] = useState<boolean>(false);
  const [soundAlerts, setSoundAlerts] = useState<boolean>(false);
  const [selectedAirport, setSelectedAirport] = useState<{
    code: string;
    icao?: string;
    name?: string;
    municipality?: string;
    country?: string;
    lat: number;
    lon: number;
    metar: WeatherReport | null;
    loading: boolean;
  } | null>(null);
  const [rfHistorySamples, setRfHistorySamples] = useState<AircraftTelemetry[]>(() => loadStoredRfSamples());
  const [isLive, setIsLive] = useState<boolean>(true);

  // Estado de Replay Histórico / Offline (UC09 / UC10)
  const [replayFrames, setReplayFrames] = useState<SnapshotFrame[] | null>(null);
  const [replayLabel, setReplayLabel] = useState<string>('');
  const [replayIdx, setReplayIdx] = useState<number>(0);
  const [replayPlaying, setReplayPlaying] = useState<boolean>(false);
  const [replaySpeed, setReplaySpeed] = useState<number>(1);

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

  const metaCacheRef = useRef<Record<string, AircraftMetadata>>({});
  const reqSeqRef = useRef<number>(0);
  const aircraftGeoCacheRef = useRef<Map<string, { ac: AircraftTelemetry; ts: number }>>(new Map());
  const rfSampleCacheRef = useRef<Map<string, { ac: AircraftTelemetry; ts: number }>>(new Map());
  const lastRfPersistRef = useRef<number>(0);
  const alertedHexesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const initial = loadStoredRfSamples();
    const now = Date.now();
    for (const ac of initial) {
      if (ac.hex && typeof ac.azimuth === 'number') {
        const bin = Math.floor(((ac.azimuth % 360) + 360) % 360 / 15) % 24;
        rfSampleCacheRef.current.set(`${ac.hex}:${bin}`, { ac, ts: now });
      }
    }
  }, []);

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

  // Limpa o cache geográfico ao trocar de modo de cobertura ou filtro de altitude
  useEffect(() => {
    aircraftGeoCacheRef.current.clear();
  }, [scope, altitudeFilter]);

  const zoomBucket = viewport.zoom < 5 ? 3 : viewport.zoom;
  const latBucket = Math.round(viewport.lat / 2) * 2;
  const lonBucket = Math.round(viewport.lon / 2) * 2;

  // 1. Polling ao Vivo (com AbortController + Merge Geográfico para evitar "saltos" ao dar zoom/pan)
  useEffect(() => {
    if (replayFrames) return;
    let isMounted = true;
    let activeController: AbortController | null = null;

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

    const mergeIntoGeoCache = (incoming: AircraftTelemetry[], currentScope: TrafficScope): AircraftTelemetry[] => {
      const hydrated = hydrateAircraftList(incoming);
      if (currentScope === 'dee') return hydrated;
      const now = Date.now();
      const cache = aircraftGeoCacheRef.current;
      for (const ac of hydrated) {
        if (!ac || !ac.hex) continue;
        cache.set(ac.hex, { ac, ts: now });
      }
      // Só expira entradas com > 75s se o feed atual trouxe massa saudável de dados
      const ttlMs = incoming.length >= 10 ? 75000 : 120000;
      for (const [hex, entry] of cache.entries()) {
        if (now - entry.ts > ttlMs) {
          cache.delete(hex);
        }
      }
      return Array.from(cache.values()).map((entry) => entry.ac);
    };

    const fetchTelemetry = async (overrideScope?: TrafficScope) => {
      const targetScope = overrideScope || scope;
      const seq = ++reqSeqRef.current;
      if (activeController) {
        try {
          activeController.abort();
        } catch {}
      }
      const controller = new AbortController();
      activeController = controller;

      try {
        const res = await staerApi.getLiveTraffic(buildFilters(targetScope), controller.signal);
        if (!isMounted || seq !== reqSeqRef.current) return;
        const list = Array.isArray(res?.aircraft) ? res.aircraft : [];
        const merged = mergeIntoGeoCache(list, targetScope);
        setAircraft(merged);
        // Acumula amostras rx_dee (por hex + setor azimutal) para diagrama polar histórico 24h em localStorage
        let rfUpdated = false;
        const nowTs = Date.now();
        const cutoffTs = nowTs - 24 * 3600 * 1000;
        for (const ac of merged) {
          if (ac.source === 'rx_dee' && typeof ac.azimuth === 'number' && typeof ac.distance_km === 'number') {
            const bin = Math.floor(((ac.azimuth % 360) + 360) % 360 / 15) % 24;
            const key = `${ac.hex}:${bin}`;
            const prev = rfSampleCacheRef.current.get(key);
            if (!prev || prev.ts < cutoffTs || ac.distance_km > (prev.ac.distance_km || 0)) {
              rfSampleCacheRef.current.set(key, { ac, ts: nowTs });
              rfUpdated = true;
            }
          }
        }
        if (rfUpdated) {
          for (const [k, v] of rfSampleCacheRef.current.entries()) {
            if (v.ts < cutoffTs) rfSampleCacheRef.current.delete(k);
          }
          if (rfSampleCacheRef.current.size > 1200) {
            const keys = Array.from(rfSampleCacheRef.current.keys()).slice(0, 300);
            keys.forEach((k) => rfSampleCacheRef.current.delete(k));
          }
          const entries = Array.from(rfSampleCacheRef.current.values());
          setRfHistorySamples(entries.map((e) => e.ac));
          if (nowTs - lastRfPersistRef.current >= 15000) {
            lastRfPersistRef.current = nowTs;
            try {
              localStorage.setItem(RF_STORAGE_KEY, JSON.stringify(entries));
            } catch {}
          }
        }
        setTotalGlobal(
          typeof res?.total_global === 'number'
            ? Math.max(res.total_global, merged.length)
            : merged.length
        );
        setIsLive(true);
      } catch (err: any) {
        if (err?.name === 'AbortError' || !isMounted) return;
        setIsLive(false);
      }
    };

    fetchTelemetry();

    const intervalMs = scope === 'global' ? 6000 : 2800;
    const interval = setInterval(() => fetchTelemetry(), intervalMs);
    return () => {
      isMounted = false;
      clearInterval(interval);
      if (activeController) {
        try {
          activeController.abort();
        } catch {}
      }
    };
  }, [replayFrames, altitudeFilter, scope, zoomBucket, latBucket, lonBucket, hydrateAircraftList]);

  // 2. Temporizador do Replay Player
  useEffect(() => {
    if (!replayFrames || !replayPlaying || replayFrames.length <= 1) return;
    const ms = Math.max(250, Math.round(1400 / replaySpeed));
    const timer = setInterval(() => {
      setReplayIdx((prev) => (prev + 1) % replayFrames.length);
    }, ms);
    return () => clearInterval(timer);
  }, [replayFrames, replayPlaying, replaySpeed]);

  // 3. Detalhes Enriquecidos da Aeronave Selecionada
  useEffect(() => {
    if (!selectedHex) {
      setSelectedDetails(null);
      setFollowSelected(false);
      return;
    }

    let cancelled = false;
    setLoadingDetails(true);
    const activeList = replayFrames ? replayFrames[replayIdx]?.aircraft || [] : aircraft;
    const currentAc = activeList.find((a) => a.hex === selectedHex);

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
        if (!cancelled) setLoadingDetails(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedHex]);

  // 4. Meteorologia (Open-Meteo para Vento/Temp/Humidade + RainViewer para Chuva)
  useEffect(() => {
    if (weatherMode === 'none') return;
    let cancelled = false;
    setWeatherLoading(true);

    if (weatherMode === 'rain') {
      staerApi
        .getRainRadar()
        .then((info) => {
          if (!cancelled) {
            setRainTileUrl(info?.tile_url || null);
            setWeatherLoading(false);
          }
        })
        .catch(() => {
          if (!cancelled) setWeatherLoading(false);
        });
    } else {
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
    }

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

  const handleViewportChange = useCallback((vp: MapViewport) => {
    setViewport(vp);
  }, []);

  const handleSelectAirport = useCallback(
    (airport: { code: string; icao?: string; name?: string; municipality?: string; country?: string; lat: number; lon: number }) => {
      const lookupIcao = (airport.icao || airport.code || '').toUpperCase();
      setSelectedAirport({ ...airport, metar: null, loading: Boolean(lookupIcao) });
      if (lookupIcao.length >= 3) {
        staerApi
          .getMetar([lookupIcao])
          .then((list) => {
            const metar = Array.isArray(list) && list.length > 0 ? list[0] : null;
            setSelectedAirport((prev) =>
              prev && (prev.icao || prev.code).toUpperCase() === lookupIcao ? { ...prev, metar, loading: false } : prev
            );
          })
          .catch(() => {
            setSelectedAirport((prev) => (prev ? { ...prev, loading: false } : prev));
          });
      }
    },
    []
  );

  const handleToggleUserGps = () => {
    if (userLocation) {
      setUserLocation(null);
      return;
    }
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
          setUserLocation(coords);
          setFlyToCommand({ lat: coords.lat, lon: coords.lon, zoom: 9, ts: Date.now() });
        },
        () => {}
      );
    }
  };

  const activeSourceList = replayFrames ? replayFrames[replayIdx]?.aircraft || [] : aircraft;

  const filteredAircraft = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeSourceList.filter((ac) => {
      if (!ac || !ac.hex) return false;
      if (trafficFilter === 'dee' && ac.source !== 'rx_dee') return false;
      if (trafficFilter === 'tap' && !(ac.callsign && ac.callsign.toUpperCase().startsWith('TAP'))) return false;
      if (
        trafficFilter === 'ryr' &&
        !(ac.callsign && (ac.callsign.toUpperCase().startsWith('RYR') || ac.callsign.toUpperCase().startsWith('RUK')))
      ) {
        return false;
      }
      if (trafficFilter === 'heavy' && !(ac.type_code && WIDEBODY_TYPES.has(ac.type_code.toUpperCase()))) return false;
      if (!q) return true;
      return (
        (ac.callsign && ac.callsign.toLowerCase().includes(q)) ||
        ac.hex.toLowerCase().includes(q) ||
        (ac.model && ac.model.toLowerCase().includes(q)) ||
        (ac.type_code && ac.type_code.toLowerCase().includes(q)) ||
        (ac.registration && ac.registration.toLowerCase().includes(q)) ||
        (ac.operator && ac.operator.toLowerCase().includes(q)) ||
        (ac.squawk && ac.squawk.includes(q))
      );
    });
  }, [activeSourceList, trafficFilter, searchQuery]);

  const emergencyAircraft = activeSourceList.filter((a) => a.squawk && EMERGENCY_SQUAWKS.has(a.squawk));

  // Alertas de sobrevoo próximo do DEE / ISEP (<= 15 km em voo)
  const isepOverheadAircraft = useMemo(() => {
    const hits: Array<{ ac: AircraftTelemetry; distKm: number }> = [];
    for (const ac of activeSourceList) {
      if (typeof ac.lat !== 'number' || typeof ac.lon !== 'number') continue;
      if (typeof ac.altitude === 'number' && ac.altitude <= 100) continue;
      const distKm =
        typeof ac.distance_km === 'number'
          ? ac.distance_km
          : haversineDistanceKm(STATION_COORDINATES.lat, STATION_COORDINATES.lon, ac.lat, ac.lon);
      if (distKm <= 15) hits.push({ ac, distKm });
    }
    return hits.sort((a, b) => a.distKm - b.distKm);
  }, [activeSourceList]);

  // Alertas sonoros opt-in quando surge SQK de emergência ou passagem a < 5 km do ISEP
  useEffect(() => {
    if (!soundAlerts) return;
    let shouldChime = false;
    for (const em of emergencyAircraft) {
      const k = `sqk:${em.hex}:${em.squawk}`;
      if (!alertedHexesRef.current.has(k)) {
        alertedHexesRef.current.add(k);
        shouldChime = true;
      }
    }
    for (const ov of isepOverheadAircraft) {
      if (ov.distKm <= 5) {
        const k = `isep:${ov.ac.hex}`;
        if (!alertedHexesRef.current.has(k)) {
          alertedHexesRef.current.add(k);
          shouldChime = true;
        }
      }
    }
    if (shouldChime) playSoftAlertChime();
  }, [soundAlerts, emergencyAircraft, isepOverheadAircraft]);

  // Métricas de comparação Antena DEE vs Rede dentro de 200 km do Porto
  const deeComparison = useMemo(() => {
    let deeCount = 0;
    let deeMaxKm = 0;
    let regionalNetCount = 0;
    for (const ac of activeSourceList) {
      if (typeof ac.lat !== 'number' || typeof ac.lon !== 'number') continue;
      const distKm =
        typeof ac.distance_km === 'number'
          ? ac.distance_km
          : haversineDistanceKm(STATION_COORDINATES.lat, STATION_COORDINATES.lon, ac.lat, ac.lon);
      if (ac.source === 'rx_dee') {
        deeCount += 1;
        if (distKm > deeMaxKm) deeMaxKm = distKm;
      }
      if (distKm <= 200) regionalNetCount += 1;
    }
    const pct = regionalNetCount > 0 ? Math.min(100, Math.round((deeCount / regionalNetCount) * 100)) : 0;
    return { deeCount, deeMaxKm: Math.round(deeMaxKm), regionalNetCount, pct };
  }, [activeSourceList]);

  const selectedPlane = activeSourceList.find((a) => a.hex === selectedHex);

  const handleFocusRoute = useCallback(() => {
    const orig = selectedDetails?.route?.origin;
    const dest = selectedDetails?.route?.destination;
    const pts: [number, number][] = [];
    if (selectedPlane && typeof selectedPlane.lat === 'number' && typeof selectedPlane.lon === 'number') {
      pts.push([selectedPlane.lat, selectedPlane.lon]);
    }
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
  }, [selectedPlane, selectedDetails]);

  const navItems: Array<{ id: ActiveView; label: string; icon: JSX.Element }> = [
    { id: 'radar', label: 'Mapa Radar', icon: <MapIcon size={20} /> },
    { id: 'sim3d', label: 'Simulação 3D', icon: <Compass size={20} /> },
    { id: 'radar3d', label: 'Radar 3D', icon: <Box size={20} /> },
    { id: 'flights', label: 'Lista de Voos', icon: <List size={20} /> },
    { id: 'rf', label: 'Análise RF', icon: <Radio size={20} /> },
    { id: 'replay', label: 'Replay / Offline', icon: <History size={20} /> }
  ];

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        backgroundColor: theme.bgApp,
        color: theme.textPrimary,
        overflow: 'hidden'
      }}
    >
      {/* BARRA DE TOPO ESTILO YOUTUBE / GMAIL (RESPONSIVA DESKTOP + MOBILE) */}
      <header
        style={{
          minHeight: isMobileViewport ? 46 : 54,
          flexShrink: 0,
          backgroundColor: theme.bgSurface,
          borderBottom: `1px solid ${theme.border}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          padding: isMobileViewport ? '4px 8px' : '6px 12px',
          gap: isMobileViewport ? 5 : 8,
          zIndex: 1100
        }}
      >
        {/* Esquerda: Hambúrguer + Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: isMobileViewport ? 6 : 10 }}>
          {!isMobileViewport && (
            <button
              onClick={() => setSidebarExpanded((v) => !v)}
              aria-label="Alternar menu lateral"
              style={{
                width: 38,
                height: 38,
                borderRadius: '50%',
                border: 'none',
                backgroundColor: 'transparent',
                color: theme.textPrimary,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <Menu size={20} />
            </button>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div
              style={{
                width: 30,
                height: 30,
                borderRadius: 8,
                backgroundColor: theme.accent,
                color: theme.accentText,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <Plane size={17} />
            </div>
            <span style={{ fontSize: '1.05rem', fontWeight: 700, letterSpacing: '-0.02em', color: theme.textPrimary }}>
              STAER
            </span>
            <span style={{ fontSize: '0.72rem', color: theme.textMuted, fontWeight: 500 }}>Radar</span>
          </div>
        </div>

        {/* Centro: Barra de Pesquisa estilo YouTube / Gmail + Autocomplete */}
        <div style={{ position: 'relative', flex: '1 1 200px', maxWidth: 500 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              backgroundColor: theme.bgInput,
              border: `1px solid ${searchFocused ? theme.accent : theme.border}`,
              borderRadius: 9999,
              height: 38,
              padding: '0 14px',
              gap: 8
            }}
          >
            <Search size={16} color={theme.textMuted} />
            <input
              id="staer-search-input"
              name="search"
              aria-label="Pesquisar voo, modelo, matrícula ou squawk"
              type="text"
              autoComplete="off"
              placeholder="Pesquisar voo, modelo (B738, A320), matrícula ou squawk..."
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchFocused(true);
              }}
              style={{
                flex: 1,
                border: 'none',
                backgroundColor: 'transparent',
                color: theme.textPrimary,
                fontSize: '0.86rem',
                outline: 'none'
              }}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                aria-label="Limpar pesquisa"
                style={{ border: 'none', background: 'transparent', color: theme.textMuted, cursor: 'pointer', display: 'flex' }}
              >
                <X size={15} />
              </button>
            )}
          </div>

          {searchFocused && (
            <div
              style={{
                position: 'absolute',
                top: 44,
                left: 0,
                right: 0,
                backgroundColor: theme.bgSurface,
                border: `1px solid ${theme.border}`,
                borderRadius: 12,
                boxShadow: '0 10px 28px rgba(0,0,0,0.35)',
                zIndex: 2000,
                overflow: 'hidden'
              }}
            >
              {searchQuery.trim() ? (
                filteredAircraft.length > 0 ? (
                  <div style={{ maxHeight: 280, overflowY: 'auto' }}>
                    {filteredAircraft.slice(0, 6).map((ac) => (
                      <button
                        key={ac.hex}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setActiveView('radar');
                          setSelectedHex(ac.hex);
                          setSearchFocused(false);
                          if (typeof ac.lat === 'number' && typeof ac.lon === 'number') {
                            setFlyToCommand({ lat: ac.lat, lon: ac.lon, zoom: 8, ts: Date.now() });
                          }
                        }}
                        style={{
                          width: '100%',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '9px 14px',
                          border: 'none',
                          borderBottom: `1px solid ${theme.border}`,
                          backgroundColor: 'transparent',
                          color: theme.textPrimary,
                          cursor: 'pointer',
                          textAlign: 'left',
                          fontSize: '0.8rem'
                        }}
                      >
                        <div>
                          <strong>{ac.callsign || ac.hex.toUpperCase()}</strong>
                          {ac.type_code && (
                            <span style={{ marginLeft: 6, color: theme.accent, fontFamily: 'monospace', fontSize: '0.72rem' }}>
                              {ac.type_code}
                            </span>
                          )}
                          {ac.registration && (
                            <span style={{ marginLeft: 6, color: theme.textSecondary, fontSize: '0.72rem' }}>
                              ({ac.registration})
                            </span>
                          )}
                        </div>
                        <span style={{ color: theme.textMuted, fontSize: '0.72rem', fontVariantNumeric: 'tabular-nums' }}>
                          {typeof ac.altitude === 'number' ? `${ac.altitude.toLocaleString()} ft` : 'Solo'}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div style={{ padding: '12px 14px', fontSize: '0.78rem', color: theme.textMuted }}>
                    Nenhuma aeronave encontrada para "{searchQuery}"
                  </div>
                )
              ) : (
                <div style={{ padding: 10 }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 600, color: theme.textMuted, padding: '2px 6px 6px' }}>
                    Saltar para Aeroporto / Hub
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {QUICK_HUBS.map((hub) => (
                      <button
                        key={hub.code}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setActiveView('radar');
                          setSearchFocused(false);
                          setFlyToCommand({ lat: hub.lat, lon: hub.lon, zoom: hub.zoom, ts: Date.now() });
                        }}
                        style={{
                          border: `1px solid ${theme.border}`,
                          backgroundColor: theme.bgElevated,
                          color: theme.textPrimary,
                          borderRadius: 9999,
                          padding: '5px 10px',
                          fontSize: '0.74rem',
                          fontWeight: 500,
                          cursor: 'pointer'
                        }}
                      >
                        <strong style={{ color: theme.accent }}>{hub.code}</strong> · {hub.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Direita: Alertas Emergência, Cobertura, Tema Claro/Escuro e Estado */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', maxWidth: '100%' }}>
          {isepOverheadAircraft.length > 0 && (
            <button
              onClick={() => {
                const nearest = isepOverheadAircraft[0].ac;
                setActiveView('radar');
                setSelectedHex(nearest.hex);
                if (typeof nearest.lat === 'number' && typeof nearest.lon === 'number') {
                  setFlyToCommand({ lat: nearest.lat, lon: nearest.lon, zoom: 10, ts: Date.now() });
                }
              }}
              title="Aeronave em aproximação/sobrevoo próximo do ISEP (<= 15 km)"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '5px 10px',
                borderRadius: 9999,
                border: `1px solid ${theme.success}`,
                backgroundColor: 'rgba(52, 168, 83, 0.14)',
                color: theme.success,
                fontSize: '0.73rem',
                fontWeight: 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              <Plane size={13} />
              Sobre ISEP: {isepOverheadAircraft[0].ac.callsign || isepOverheadAircraft[0].ac.hex.toUpperCase()} (
              {isepOverheadAircraft[0].distKm.toFixed(1)} km)
            </button>
          )}

          {emergencyAircraft.length > 0 && (
            <button
              onClick={() => {
                const em = emergencyAircraft[0];
                setActiveView('radar');
                setSelectedHex(em.hex);
                if (typeof em.lat === 'number' && typeof em.lon === 'number') {
                  setFlyToCommand({ lat: em.lat, lon: em.lon, zoom: 7, ts: Date.now() });
                }
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '5px 10px',
                borderRadius: 9999,
                border: `1px solid ${theme.danger}`,
                backgroundColor: 'rgba(234, 67, 53, 0.14)',
                color: theme.danger,
                fontSize: '0.75rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              <AlertTriangle size={14} />
              SQK {emergencyAircraft[0].squawk} ({emergencyAircraft.length})
            </button>
          )}

          {/* Seletor de Cobertura */}
          <div
            style={{
              display: 'flex',
              backgroundColor: theme.bgElevated,
              border: `1px solid ${theme.border}`,
              borderRadius: 8,
              padding: 2,
              gap: 2
            }}
          >
            {SCOPE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => {
                  setScope(opt.id);
                  if (opt.id === 'global' && viewport.zoom > 4) {
                    setFlyToCommand({ lat: 18, lon: 10, zoom: 2, ts: Date.now() });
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
                  border: 'none',
                  borderRadius: 6,
                  padding: '4px 8px',
                  fontSize: '0.73rem',
                  fontWeight: scope === opt.id ? 600 : 500,
                  backgroundColor: scope === opt.id ? theme.accentSoft : 'transparent',
                  color: scope === opt.id ? theme.accent : theme.textSecondary,
                  cursor: 'pointer'
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => setUiTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            aria-label="Alternar tema claro/escuro"
            style={{
              width: 34,
              height: 34,
              borderRadius: '50%',
              border: `1px solid ${theme.border}`,
              backgroundColor: theme.bgElevated,
              color: theme.textPrimary,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            {uiTheme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '5px 10px',
              borderRadius: 9999,
              backgroundColor: theme.bgElevated,
              border: `1px solid ${theme.border}`,
              fontSize: '0.73rem',
              fontWeight: 600,
              color: replayFrames ? theme.warning : isLive ? theme.success : theme.textMuted
            }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                backgroundColor: replayFrames ? theme.warning : isLive ? theme.success : theme.danger
              }}
            />
            {replayFrames ? 'Replay' : isLive ? 'Ao Vivo' : 'Offline'}
          </div>
        </div>
      </header>

      {/* CORPO PRINCIPAL: BARRA LATERAL (DESKTOP) / BARRA HORIZONTAL DESLIZANTE (MOBILE) + ÁREA DE CONTEÚDO */}
      <div style={{ flex: 1, display: 'flex', flexDirection: isMobileViewport ? 'column' : 'row', minHeight: 0, position: 'relative' }}>
        <nav
          style={
            isMobileViewport
              ? {
                  width: '100%',
                  flexShrink: 0,
                  backgroundColor: theme.bgSurface,
                  borderBottom: `1px solid ${theme.border}`,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                  padding: '4px 8px',
                  gap: 4,
                  zIndex: 1050
                }
              : {
                  width: sidebarExpanded ? 210 : 68,
                  flexShrink: 0,
                  backgroundColor: theme.bgSurface,
                  borderRight: `1px solid ${theme.border}`,
                  display: 'flex',
                  flexDirection: 'column',
                  overflowY: 'auto',
                  padding: '10px 8px',
                  gap: 4,
                  zIndex: 1050,
                  transition: 'width 0.16s ease'
                }
          }
        >
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveView(item.id)}
                title={item.label}
                style={
                  isMobileViewport
                    ? {
                        display: 'inline-flex',
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 4,
                        padding: '5px 6px',
                        borderRadius: 8,
                        border: `1px solid ${active ? theme.accent : theme.border}`,
                        backgroundColor: active ? theme.accentSoft : theme.bgElevated,
                        color: active ? theme.accent : theme.textSecondary,
                        fontWeight: active ? 700 : 500,
                        fontSize: '0.68rem',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        cursor: 'pointer'
                      }
                    : {
                        display: 'flex',
                        flexDirection: sidebarExpanded ? 'row' : 'column',
                        alignItems: 'center',
                        justifyContent: sidebarExpanded ? 'flex-start' : 'center',
                        gap: sidebarExpanded ? 12 : 4,
                        padding: sidebarExpanded ? '10px 12px' : '10px 4px',
                        borderRadius: 10,
                        border: 'none',
                        backgroundColor: active ? theme.accentSoft : 'transparent',
                        color: active ? theme.accent : theme.textSecondary,
                        fontWeight: active ? 600 : 500,
                        cursor: 'pointer',
                        textAlign: 'center'
                      }
                }
              >
                {item.icon}
                {!isMobileViewport && (
                  <span style={{ fontSize: sidebarExpanded ? '0.84rem' : '0.62rem', lineHeight: 1.15 }}>
                    {item.label}
                  </span>
                )}
                {isMobileViewport && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* ÁREA CENTRAL */}
        <main style={{ flex: 1, display: 'flex', flexDirection: 'column', position: 'relative', minWidth: 0, minHeight: 0, overflow: 'hidden' }}>
          {activeView === 'radar' && (
            <>
              {/* BARRA DE CHIPS DE FILTRO COMPACTA (SEM CORTES EM DESKTOP OU MOBILE) */}
              <div
                style={{
                  minHeight: isMobileViewport ? 38 : 44,
                  flexShrink: 0,
                  backgroundColor: theme.bgSurface,
                  borderBottom: `1px solid ${theme.border}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: isMobileViewport ? '4px 8px' : '4px 12px',
                  gap: isMobileViewport ? 5 : 8,
                  flexWrap: 'wrap',
                  zIndex: 1010
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', maxWidth: '100%' }}>
                  {isMobileViewport && (
                    <button
                      id="staer-mobile-filters-btn"
                      onClick={() => setShowMobileFilters((v) => !v)}
                      style={{
                        border: `1px solid ${showMobileFilters ? theme.accent : theme.border}`,
                        backgroundColor: showMobileFilters ? theme.accentSoft : theme.bgElevated,
                        color: showMobileFilters ? theme.accent : theme.textPrimary,
                        borderRadius: 8,
                        padding: '4px 9px',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      Filtros {showMobileFilters ? '▴' : '▾'}
                    </button>
                  )}

                  {(!isMobileViewport || showMobileFilters) && (
                    <>
                      <span style={{ fontSize: '0.72rem', fontWeight: 600, color: theme.textMuted, marginRight: 2 }}>
                        Clima{weatherLoading ? '…' : ':'}
                      </span>
                      {WEATHER_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          onClick={() => setWeatherMode(opt.id)}
                          style={{
                            border: `1px solid ${weatherMode === opt.id ? theme.accent : theme.border}`,
                            backgroundColor: weatherMode === opt.id ? theme.accentSoft : theme.bgElevated,
                            color: weatherMode === opt.id ? theme.accent : theme.textPrimary,
                            borderRadius: 8,
                            padding: '4px 8px',
                            fontSize: '0.72rem',
                            fontWeight: weatherMode === opt.id ? 600 : 500,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}

                      <select
                        id="staer-alt-filter"
                        name="altitudeFilter"
                        aria-label="Filtrar por altitude"
                        value={altitudeFilter}
                        onChange={(e) => setAltitudeFilter(e.target.value as 'all' | 'low' | 'high')}
                        style={{
                          border: `1px solid ${altitudeFilter !== 'all' ? theme.accent : theme.border}`,
                          backgroundColor: altitudeFilter !== 'all' ? theme.accentSoft : theme.bgElevated,
                          color: altitudeFilter !== 'all' ? theme.accent : theme.textPrimary,
                          borderRadius: 8,
                          padding: '4px 8px',
                          fontSize: '0.72rem',
                          fontWeight: altitudeFilter !== 'all' ? 600 : 500,
                          cursor: 'pointer',
                          outline: 'none'
                        }}
                      >
                        <option value="all" style={{ backgroundColor: theme.bgSurface, color: theme.textPrimary }}>
                          Altitudes: Todas
                        </option>
                        <option value="low" style={{ backgroundColor: theme.bgSurface, color: theme.textPrimary }}>
                          Baixa (&lt; 10k ft)
                        </option>
                        <option value="high" style={{ backgroundColor: theme.bgSurface, color: theme.textPrimary }}>
                          Cruzeiro (&gt; 10k ft)
                        </option>
                      </select>

                      <select
                        id="staer-fleet-filter"
                        name="trafficFilter"
                        aria-label="Filtrar por frota ou recetor"
                        value={trafficFilter}
                        onChange={(e) => setTrafficFilter(e.target.value as TrafficCategoryFilter)}
                        style={{
                          border: `1px solid ${trafficFilter !== 'all' ? theme.accent : theme.border}`,
                          backgroundColor: trafficFilter !== 'all' ? theme.accentSoft : theme.bgElevated,
                          color: trafficFilter !== 'all' ? theme.accent : theme.textPrimary,
                          borderRadius: 8,
                          padding: '4px 8px',
                          fontSize: '0.72rem',
                          fontWeight: trafficFilter !== 'all' ? 600 : 500,
                          cursor: 'pointer',
                          outline: 'none'
                        }}
                      >
                        <option value="all" style={{ backgroundColor: theme.bgSurface, color: theme.textPrimary }}>
                          Frota: Todas
                        </option>
                        <option value="dee" style={{ backgroundColor: theme.bgSurface, color: theme.textPrimary }}>
                          Só Antena DEE (1090)
                        </option>
                        <option value="tap" style={{ backgroundColor: theme.bgSurface, color: theme.textPrimary }}>
                          TAP Air Portugal
                        </option>
                        <option value="ryr" style={{ backgroundColor: theme.bgSurface, color: theme.textPrimary }}>
                          Ryanair (RYR/RUK)
                        </option>
                        <option value="heavy" style={{ backgroundColor: theme.bgSurface, color: theme.textPrimary }}>
                          Widebody (Long-Haul)
                        </option>
                      </select>
                    </>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', maxWidth: '100%' }}>
                  {(!isMobileViewport || showMobileFilters) && (
                    <>
                      <button
                        onClick={() => {
                          setCompareDee((v) => {
                            const next = !v;
                            if (next) {
                              setFlyToCommand({
                                lat: STATION_COORDINATES.lat,
                                lon: STATION_COORDINATES.lon,
                                zoom: 8,
                                ts: Date.now()
                              });
                            }
                            return next;
                          });
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          border: `1px solid ${compareDee ? theme.success : theme.border}`,
                          backgroundColor: compareDee ? 'rgba(52,168,83,0.14)' : theme.bgElevated,
                          color: compareDee ? theme.success : theme.textPrimary,
                          borderRadius: 8,
                          padding: '4px 8px',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        <Radar size={13} /> Comparar DEE
                      </button>
                      <button
                        onClick={() => setRulerMode((r) => !r)}
                        title="Régua geodésica (2 cliques no mapa)"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          border: `1px solid ${rulerMode ? '#06b6d4' : theme.border}`,
                          backgroundColor: rulerMode ? 'rgba(6,182,212,0.14)' : theme.bgElevated,
                          color: rulerMode ? '#06b6d4' : theme.textPrimary,
                          borderRadius: 8,
                          padding: '4px 8px',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        <Ruler size={13} /> Régua
                      </button>
                      <button
                        onClick={() => setSoundAlerts((s) => !s)}
                        aria-label="Alternar alertas sonoros"
                        title={soundAlerts ? 'Alertas sonoros ativos (SQK / < 5 km ISEP)' : 'Ativar alertas sonoros (SQK / < 5 km ISEP)'}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          border: `1px solid ${soundAlerts ? theme.accent : theme.border}`,
                          backgroundColor: soundAlerts ? theme.accentSoft : theme.bgElevated,
                          color: soundAlerts ? theme.accent : theme.textSecondary,
                          borderRadius: 8,
                          padding: '4px 7px',
                          cursor: 'pointer'
                        }}
                      >
                        {soundAlerts ? <Volume2 size={14} /> : <VolumeX size={14} />}
                      </button>
                    </>
                  )}
                  <button
                    onClick={handleToggleUserGps}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      border: `1px solid ${userLocation ? theme.success : theme.border}`,
                      backgroundColor: userLocation ? 'rgba(52,168,83,0.14)' : theme.bgElevated,
                      color: userLocation ? theme.success : theme.textPrimary,
                      borderRadius: 8,
                      padding: '4px 8px',
                      fontSize: '0.73rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    <LocateFixed size={13} /> GPS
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
                      border: `1px solid ${theme.border}`,
                      backgroundColor: theme.bgElevated,
                      color: theme.textPrimary,
                      borderRadius: 8,
                      padding: '4px 9px',
                      fontSize: '0.73rem',
                      fontWeight: 500,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    Porto DEE
                  </button>

                  <span
                    style={{
                      fontSize: '0.73rem',
                      color: theme.textSecondary,
                      fontVariantNumeric: 'tabular-nums',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    <strong style={{ color: theme.textPrimary }}>
                      {(totalGlobal && totalGlobal > filteredAircraft.length ? totalGlobal : filteredAircraft.length).toLocaleString()}
                    </strong>{' '}
                    voos ({visibleCount} no ecrã)
                  </span>
                </div>
              </div>

              {/* CONTENTOR DO MAPA + DRAWER + LEGENDA + REPLAY */}
              <div style={{ flex: 1, position: 'relative', minHeight: 0 }}>
                <FlightRadarMap
                  aircraft={filteredAircraft}
                  selectedHex={selectedHex}
                  selectedDetails={selectedDetails}
                  weatherMode={weatherMode}
                  weatherGrid={weatherGrid}
                  rainTileUrl={rainTileUrl}
                  theme={uiTheme}
                  userLocation={userLocation}
                  followSelected={followSelected}
                  flyToCommand={flyToCommand}
                  fitBoundsCommand={fitBoundsCommand}
                  enableDeadReckoning={!replayFrames || replayPlaying}
                  compareDee={compareDee}
                  rulerMode={rulerMode}
                  onSelectAircraft={(hex) => setSelectedHex(hex)}
                  onSelectAirport={handleSelectAirport}
                  onViewportChange={handleViewportChange}
                  onVisibleCountChange={setVisibleCount}
                />

                {compareDee && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 14,
                      right: 14,
                      zIndex: 990,
                      backgroundColor: theme.bgSurface,
                      border: `1px solid ${theme.success}`,
                      borderRadius: 10,
                      padding: '9px 12px',
                      boxShadow: theme.shadow,
                      fontSize: '0.74rem',
                      lineHeight: 1.45,
                      fontVariantNumeric: 'tabular-nums'
                    }}
                  >
                    <div style={{ fontWeight: 700, color: theme.success, display: 'flex', alignItems: 'center', gap: 5 }}>
                      <Radar size={13} /> Cobertura Antena DEE vs Rede (200 km)
                    </div>
                    <div style={{ color: theme.textPrimary, marginTop: 3 }}>
                      DEE 1090 MHz: <strong>{deeComparison.deeCount}</strong> voos (máx{' '}
                      <strong>{deeComparison.deeMaxKm} km</strong>)
                    </div>
                    <div style={{ color: theme.textSecondary }}>
                      Rede ADS-B na área: <strong>{deeComparison.regionalNetCount}</strong> voos · Eficiência{' '}
                      <strong style={{ color: theme.accent }}>{deeComparison.pct}%</strong>
                    </div>
                  </div>
                )}

                {selectedAirport && (
                  <div
                    style={{
                      position: 'absolute',
                      top: compareDee ? 94 : 14,
                      right: 14,
                      zIndex: 995,
                      width: 270,
                      backgroundColor: theme.bgSurface,
                      border: `1px solid ${theme.accent}`,
                      borderRadius: 10,
                      padding: '10px 12px',
                      boxShadow: theme.shadow,
                      fontSize: '0.75rem',
                      lineHeight: 1.45
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ color: theme.accent, fontSize: '0.86rem' }}>
                        {selectedAirport.code} {selectedAirport.icao ? `(${selectedAirport.icao})` : ''}
                      </strong>
                      <button
                        onClick={() => setSelectedAirport(null)}
                        aria-label="Fechar aeroporto"
                        style={{ border: 'none', background: 'transparent', color: theme.textMuted, cursor: 'pointer', display: 'flex' }}
                      >
                        <X size={14} />
                      </button>
                    </div>
                    <div style={{ color: theme.textPrimary, fontWeight: 600, marginTop: 2 }}>
                      {selectedAirport.name || selectedAirport.municipality || selectedAirport.code}
                    </div>
                    {selectedAirport.municipality && (
                      <div style={{ color: theme.textSecondary, fontSize: '0.7rem' }}>
                        {selectedAirport.municipality}
                        {selectedAirport.country ? `, ${selectedAirport.country}` : ''}
                      </div>
                    )}
                    <div style={{ marginTop: 8, paddingTop: 8, borderTop: `1px solid ${theme.border}` }}>
                      {selectedAirport.loading ? (
                        <span style={{ color: theme.textMuted }}>A obter METAR ao vivo...</span>
                      ) : selectedAirport.metar ? (
                        <div style={{ fontVariantNumeric: 'tabular-nums' }}>
                          <div>
                            Temp: <strong>{selectedAirport.metar.temp_c ?? '—'}°C</strong> · QNH:{' '}
                            <strong>{selectedAirport.metar.qnh_hpa ?? '—'} hPa</strong>
                          </div>
                          <div>
                            Vento:{' '}
                            <strong>
                              {selectedAirport.metar.wind_dir ?? 'VRB'}° / {selectedAirport.metar.wind_speed_kt ?? 0} kt
                            </strong>
                          </div>
                          {selectedAirport.metar.metar_raw && (
                            <div style={{ marginTop: 4, fontFamily: 'monospace', fontSize: '0.64rem', color: theme.textMuted, wordBreak: 'break-word' }}>
                              {selectedAirport.metar.metar_raw}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span style={{ color: theme.textMuted }}>METAR indisponível para este aeródromo</span>
                      )}
                    </div>
                    {(() => {
                      const nearby = activeSourceList
                        .filter((a) => typeof a.lat === 'number' && typeof a.lon === 'number')
                        .map((a) => ({
                          ac: a,
                          distKm: haversineDistanceKm(selectedAirport.lat, selectedAirport.lon, a.lat!, a.lon!)
                        }))
                        .filter((x) => x.distKm <= 45)
                        .sort((a, b) => a.distKm - b.distKm)
                        .slice(0, 5);
                      if (!nearby.length) return null;
                      return (
                        <div style={{ marginTop: 8, paddingTop: 8, borderTop: `1px solid ${theme.border}` }}>
                          <div style={{ fontSize: '0.68rem', fontWeight: 600, color: theme.textMuted, marginBottom: 4 }}>
                            Tráfego próximo (&lt; 45 km · {nearby.length})
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {nearby.map(({ ac, distKm }) => (
                              <button
                                key={ac.hex}
                                onClick={() => {
                                  setSelectedHex(ac.hex);
                                  setFlyToCommand({ lat: ac.lat!, lon: ac.lon!, zoom: 9, ts: Date.now() });
                                }}
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  padding: '4px 6px',
                                  borderRadius: 6,
                                  border: `1px solid ${theme.border}`,
                                  backgroundColor: theme.bgElevated,
                                  color: theme.textPrimary,
                                  fontSize: '0.7rem',
                                  cursor: 'pointer',
                                  textAlign: 'left'
                                }}
                              >
                                <span>
                                  <strong>{ac.callsign || ac.hex.toUpperCase()}</strong>{' '}
                                  <span style={{ color: theme.textMuted }}>{ac.type_code || ''}</span>
                                </span>
                                <span style={{ color: theme.textSecondary, fontVariantNumeric: 'tabular-nums' }}>
                                  {typeof ac.altitude === 'number' ? `${ac.altitude.toLocaleString()} ft` : 'Solo'} · {distKm.toFixed(0)} km
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {selectedHex && (
                  <FlightDrawer
                    hex={selectedHex}
                    aircraft={selectedPlane}
                    details={selectedDetails}
                    loading={loadingDetails}
                    theme={theme}
                    followSelected={followSelected}
                    userLocation={userLocation}
                    onToggleFollow={() => setFollowSelected((f) => !f)}
                    onClose={() => setSelectedHex(null)}
                    onFocusRoute={handleFocusRoute}
                    onOpenSim3D={() => setActiveView('sim3d')}
                  />
                )}

                {weatherMode !== 'none' && (
                  <div
                    style={{
                      position: 'absolute',
                      bottom: replayFrames ? 82 : 16,
                      right: 54,
                      zIndex: 990,
                      backgroundColor: theme.bgSurface,
                      border: `1px solid ${theme.border}`,
                      borderRadius: 10,
                      padding: '8px 12px',
                      minWidth: 210,
                      boxShadow: theme.shadow
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', fontWeight: 600, marginBottom: 5 }}>
                      <span>
                        {weatherMode === 'wind'
                          ? 'Vento (km/h)'
                          : weatherMode === 'temperature'
                          ? 'Temperatura (°C)'
                          : weatherMode === 'humidity'
                          ? 'Humidade (%)'
                          : 'Precipitação (dBZ)'}
                      </span>
                      <span style={{ color: theme.textMuted }}>
                        {weatherMode === 'rain' ? 'RainViewer' : 'Open-Meteo'}
                      </span>
                    </div>
                    <div
                      style={{
                        height: 6,
                        borderRadius: 9999,
                        background:
                          weatherMode === 'wind'
                            ? 'linear-gradient(90deg, #38bdf8, #22d3ee, #22c55e, #f59e0b, #ef4444)'
                            : weatherMode === 'temperature'
                            ? 'linear-gradient(90deg, #2563eb, #06b6d4, #22c55e, #eab308, #ef4444)'
                            : weatherMode === 'humidity'
                            ? 'linear-gradient(90deg, #f59e0b, #10b981, #0ea5e9, #6366f1)'
                            : 'linear-gradient(90deg, #38bdf8, #22c55e, #facc15, #f97316, #ef4444)'
                      }}
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.64rem', color: theme.textSecondary, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
                      {weatherMode === 'wind' ? (
                        <><span>0</span><span>25</span><span>50</span><span>95+ km/h</span></>
                      ) : weatherMode === 'temperature' ? (
                        <><span>-10°C</span><span>12°C</span><span>22°C</span><span>35°C+</span></>
                      ) : weatherMode === 'humidity' ? (
                        <><span>20%</span><span>50%</span><span>75%</span><span>95%+</span></>
                      ) : (
                        <><span>Fraca</span><span>Moderada</span><span>Forte</span></>
                      )}
                    </div>
                  </div>
                )}

                {/* BARRA DE REPLAY ESTILO YOUTUBE PLAYER */}
                {replayFrames && (
                  <div
                    style={{
                      position: 'absolute',
                      bottom: 14,
                      left: '50%',
                      transform: 'translateX(-50%)',
                      zIndex: 1010,
                      width: 'min(680px, calc(100% - 28px))',
                      backgroundColor: theme.bgSurface,
                      border: `1px solid ${theme.border}`,
                      borderRadius: 12,
                      padding: '10px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      boxShadow: theme.shadow
                    }}
                  >
                    <button
                      onClick={() => setReplayPlaying((p) => !p)}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: '50%',
                        border: 'none',
                        backgroundColor: theme.accent,
                        color: theme.accentText,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer'
                      }}
                    >
                      {replayPlaying ? <Pause size={16} /> : <Play size={16} />}
                    </button>

                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: theme.textSecondary, marginBottom: 4 }}>
                        <span>{replayLabel}</span>
                        <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                          {replayFrames[replayIdx]?.recorded_at
                            ? new Date(replayFrames[replayIdx].recorded_at).toLocaleTimeString()
                            : ''}{' '}
                          ({replayIdx + 1}/{replayFrames.length})
                        </span>
                      </div>
                      <input
                        id="staer-replay-range"
                        name="replayRange"
                        aria-label="Progresso do replay"
                        type="range"
                        min={0}
                        max={Math.max(0, replayFrames.length - 1)}
                        value={replayIdx}
                        onChange={(e) => setReplayIdx(Number(e.target.value))}
                        style={{ width: '100%', accentColor: theme.accent }}
                      />
                    </div>

                    <button
                      onClick={() => setReplaySpeed((s) => (s === 1 ? 5 : s === 5 ? 10 : 1))}
                      style={{
                        border: `1px solid ${theme.border}`,
                        backgroundColor: theme.bgElevated,
                        color: theme.textPrimary,
                        borderRadius: 6,
                        padding: '5px 9px',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      {replaySpeed}x
                    </button>

                    <button
                      onClick={() => {
                        setReplayFrames(null);
                        setReplayPlaying(false);
                      }}
                      style={{
                        border: `1px solid ${theme.danger}`,
                        backgroundColor: 'rgba(234,67,53,0.12)',
                        color: theme.danger,
                        borderRadius: 6,
                        padding: '5px 10px',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      Voltar ao Vivo
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {activeView === 'sim3d' && (
            <div style={{ flex: 1, position: 'relative', minHeight: 0, overflow: 'hidden' }}>
              <Suspense
                fallback={
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: theme.textSecondary }}>
                    A carregar Simulação de Voo 3D (Satélite + Relevo)...
                  </div>
                }
              >
                <FlightSim3DView
                  aircraft={activeSourceList}
                  selectedHex={selectedHex}
                  selectedDetails={selectedDetails}
                  theme={theme}
                  uiTheme={uiTheme}
                  onSelectAircraft={(hex) => setSelectedHex(hex)}
                  onBackToMap={() => setActiveView('radar')}
                />
              </Suspense>
            </div>
          )}

          {activeView === 'radar3d' && (
            <div style={{ flex: 1, position: 'relative', minHeight: 0, overflow: 'hidden' }}>
              <Suspense
                fallback={
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: theme.textSecondary }}>
                    A carregar motor 3D Three.js...
                  </div>
                }
              >
                <ThreeRadarScope
                  aircraft={filteredAircraft}
                  selectedHex={selectedHex}
                  theme={uiTheme}
                  onSelectAircraft={(hex) => setSelectedHex(hex)}
                />
              </Suspense>
              {selectedHex && (
                <FlightDrawer
                  hex={selectedHex}
                  aircraft={selectedPlane}
                  details={selectedDetails}
                  loading={loadingDetails}
                  theme={theme}
                  followSelected={false}
                  userLocation={userLocation}
                  onToggleFollow={() => {}}
                  onClose={() => setSelectedHex(null)}
                  onOpenSim3D={() => setActiveView('sim3d')}
                />
              )}
            </div>
          )}

          {activeView === 'flights' && (
            <FlightsTableView
              aircraft={filteredAircraft}
              selectedHex={selectedHex}
              theme={theme}
              onSelectFlight={(ac) => {
                setSelectedHex(ac.hex);
                setActiveView('radar');
                if (typeof ac.lat === 'number' && typeof ac.lon === 'number') {
                  setFlyToCommand({ lat: ac.lat, lon: ac.lon, zoom: Math.max(viewport.zoom, 7), ts: Date.now() });
                }
              }}
            />
          )}

          {activeView === 'rf' && (
            <RfAnalyticsView
              aircraft={activeSourceList}
              historySamples={rfHistorySamples}
              theme={theme}
              onSelectFlight={(ac) => {
                setSelectedHex(ac.hex);
                setActiveView('radar');
                if (typeof ac.lat === 'number' && typeof ac.lon === 'number') {
                  setFlyToCommand({ lat: ac.lat, lon: ac.lon, zoom: 9, ts: Date.now() });
                }
              }}
              onClearHistory={() => {
                rfSampleCacheRef.current.clear();
                setRfHistorySamples([]);
                try {
                  localStorage.removeItem(RF_STORAGE_KEY);
                } catch {}
              }}
            />
          )}

          {activeView === 'replay' && (
            <ReplayView
              theme={theme}
              onStartReplay={(frames, label) => {
                setReplayFrames(frames);
                setReplayLabel(label);
                setReplayIdx(0);
                setReplayPlaying(true);
                setActiveView('radar');
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}
