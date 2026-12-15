import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// @ts-ignore
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import * as THREE from 'three';
import { ArrowLeft, Compass, Eye, Globe, Layers, Move, Plane, Radar, ZoomIn, ZoomOut } from 'lucide-react';
import { AircraftEnrichedDetails, AircraftTelemetry } from '../../../shared/types';
import { buildGreatCircleArc } from '../../../shared/radioMath';
import { ThemeTokens, UiTheme } from '../theme';
import { buildDetailedAircraftMesh, BuiltAircraftMesh, resolveAirframeFamily, resolveAirlineLivery } from './aircraft3dModels';
import CockpitPfdOverlay from './CockpitPfdOverlay';

interface Props {
  aircraft: AircraftTelemetry[];
  selectedHex: string | null;
  selectedDetails: AircraftEnrichedDetails | null;
  theme: ThemeTokens;
  uiTheme: UiTheme;
  onSelectAircraft: (hex: string) => void;
  onBackToMap: () => void;
}

type SimCameraMode = 'chase' | 'cockpit' | 'orbit' | 'free';
type SimMapStyle = 'satellite' | 'city3d';

const SATELLITE_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    'esri-imagery': {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 17,
      attribution: 'Esri World Imagery'
    },
    'esri-labels': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'
      ],
      tileSize: 256,
      maxzoom: 16
    }
  },
  layers: [
    {
      id: 'esri-imagery-layer',
      type: 'raster',
      source: 'esri-imagery',
      paint: { 'raster-fade-duration': 0 }
    },
    {
      id: 'esri-labels-layer',
      type: 'raster',
      source: 'esri-labels',
      paint: { 'raster-opacity': 0.85, 'raster-fade-duration': 0 }
    }
  ]
};

// Matrizes e vetores reutilizados para eliminar alocações por frame a 60 FPS
const TMP_PROJ_MAT = new THREE.Matrix4();
const TMP_LOCAL_MAT = new THREE.Matrix4();
const TMP_SCALE_VEC = new THREE.Vector3();
const TMP_VEC3 = new THREE.Vector3();

const SIM_HUB_AIRPORTS: Array<{ code: string; lat: number; lon: number; rwyHdg: number }> = [
  { code: 'LPPR', lat: 41.2481, lon: -8.6814, rwyHdg: 171 },
  { code: 'LPPT', lat: 38.7813, lon: -9.1359, rwyHdg: 28 },
  { code: 'LPFR', lat: 37.0144, lon: -7.9659, rwyHdg: 103 },
  { code: 'LEMD', lat: 40.4719, lon: -3.5626, rwyHdg: 145 },
  { code: 'LEBL', lat: 41.2974, lon: 2.0833, rwyHdg: 65 },
  { code: 'LFPG', lat: 49.0097, lon: 2.5479, rwyHdg: 86 },
  { code: 'EGLL', lat: 51.47, lon: -0.4543, rwyHdg: 90 },
  { code: 'EDDF', lat: 50.0379, lon: 8.5622, rwyHdg: 69 },
  { code: 'EHAM', lat: 52.3105, lon: 4.7683, rwyHdg: 183 },
  { code: 'KJFK', lat: 40.6413, lon: -73.7781, rwyHdg: 44 },
  { code: 'SBGR', lat: -23.4356, lon: -46.4731, rwyHdg: 95 },
  { code: 'RJTT', lat: 35.5494, lon: 139.7798, rwyHdg: 158 }
];

function animateAircraftParts(built: BuiltAircraftMesh, family: string, nowMs: number, deltaSeconds: number) {
  const rotationStep = 21 * deltaSeconds;
  for (const rot of built.rotors) {
    if (family === 'helicopter') rot.rotation.z += rotationStep * (0.25 / 0.35);
    else rot.rotation.y += rotationStep;
  }
  for (const fan of built.fans) {
    fan.rotation.y += rotationStep * (0.38 / 0.35);
  }
  const beaconOn = nowMs % 1100 < 170;
  for (const b of built.beacons) {
    b.visible = beaconOn;
  }
  const strobePhase = nowMs % 1400;
  const strobeOn = strobePhase < 70 || (strobePhase > 150 && strobePhase < 220);
  for (const s of built.strobes) {
    s.visible = strobeOn;
  }
}

function resolveAircraftManufacturer(manufacturer?: string | null, typeCode?: string | null): string | null {
  const name = manufacturer?.trim();
  if (name) {
    const normalizedName = name.toUpperCase();
    if (normalizedName.includes('AIRBUS')) return 'Airbus';
    if (normalizedName.includes('BOEING')) return 'Boeing';
    if (normalizedName.includes('EMBRAER')) return 'Embraer';
    if (normalizedName.includes('ATR')) return 'ATR';
    return name;
  }

  const code = (typeCode || '').toUpperCase().trim();
  if (/^(A[23]|A3[1458]|BCS)/.test(code)) return 'Airbus';
  if (/^(B7|B38|C17)/.test(code)) return 'Boeing';
  if (/^(E135|E145|E17|E19)/.test(code)) return 'Embraer';
  if (/^AT[4-7]/.test(code)) return 'ATR';
  return null;
}

interface Nearby3DAircraft {
  hex: string;
  callsign: string;
  typeCode: string | null;
  lat: number;
  lon: number;
  altM: number;
  altFt: number;
  relAltFt: number;
  speedKt: number;
  track: number;
  vertRate: number;
  distKm: number;
  isTcasAlert: boolean;
  updatedAt: number;
  family: ReturnType<typeof resolveAirframeFamily>['family'];
  livery: ReturnType<typeof resolveAirlineLivery>;
}

export default function FlightSim3DView({
  aircraft,
  selectedHex,
  selectedDetails,
  theme,
  uiTheme,
  onSelectAircraft,
  onBackToMap
}: Props): JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const styleReadyRef = useRef(false);
  const lastValidAcRef = useRef<AircraftTelemetry | null>(null);
  const isUserGestureRef = useRef(false);
  const userGestureTimerRef = useRef<number | null>(null);
  const orbitBearingOffsetRef = useRef<number>(0);
  const orbitPitchRef = useRef<number | null>(null);
  const isRightDraggingRef = useRef<boolean>(false);
  const freePanModeRef = useRef<boolean>(false);
  const mapStyleRef = useRef<SimMapStyle>('satellite');

  const [cameraMode, setCameraMode] = useState<SimCameraMode>('chase');
  const [mapStyle, setMapStyle] = useState<SimMapStyle>('satellite');
  const [simZoom, setSimZoom] = useState<number>(14.6);
  const [showNearbyPanel, setShowNearbyPanel] = useState<boolean>(false);
  const [nearbyList, setNearbyList] = useState<Nearby3DAircraft[]>([]);
  const cameraModeRef = useRef<SimCameraMode>('chase');
  cameraModeRef.current = cameraMode;
  const nearbyTrafficRef = useRef<Nearby3DAircraft[]>([]);
  const nearbyLabelRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const matchedAc =
    aircraft.find((a) => a.hex === selectedHex && typeof a.lat === 'number' && typeof a.lon === 'number') ||
    (selectedHex && lastValidAcRef.current?.hex === selectedHex ? lastValidAcRef.current : null) ||
    aircraft.find((a) => typeof a.lat === 'number' && typeof a.lon === 'number' && (a.speed ?? 0) > 100) ||
    aircraft.find((a) => typeof a.lat === 'number' && typeof a.lon === 'number') ||
    lastValidAcRef.current ||
    null;

  if (matchedAc) {
    lastValidAcRef.current = matchedAc;
  }
  const activeAc = matchedAc;

  const airframeInfo = resolveAirframeFamily(
    selectedDetails?.metadata?.type_code || activeAc?.type_code,
    selectedDetails?.metadata?.model || activeAc?.model
  );
  const manufacturerLabel = resolveAircraftManufacturer(
    selectedDetails?.metadata?.manufacturer,
    selectedDetails?.metadata?.type_code || activeAc?.type_code
  );
  const rawModelLabel = selectedDetails?.metadata?.model?.trim() || activeAc?.model?.trim() || '';
  const modelLabel =
    manufacturerLabel && rawModelLabel.toUpperCase().startsWith(manufacturerLabel.toUpperCase())
      ? rawModelLabel.slice(manufacturerLabel.length).trim()
      : rawModelLabel;
  const aircraftDescription = [manufacturerLabel, modelLabel].filter(Boolean).join(' ') || airframeInfo.label;
  const liveryInfo = resolveAirlineLivery(
    activeAc?.callsign,
    selectedDetails?.metadata?.operator || activeAc?.operator,
    selectedDetails?.route?.airline_name
  );

  const activeSpecRef = useRef({
    family: airframeInfo.family,
    livery: liveryInfo
  });
  activeSpecRef.current = { family: airframeInfo.family, livery: liveryInfo };

  const simStateRef = useRef<{
    lat: number;
    lon: number;
    altM: number;
    track: number;
    speedKt: number;
    vertRate: number;
    bankTargetRad: number;
    smoothedBankRad: number;
    updatedAt: number;
  }>({
    lat: activeAc?.lat ?? 41.1785,
    lon: activeAc?.lon ?? -8.608,
    altM: Math.max(80, (activeAc?.altitude ?? 10000) * 0.3048),
    track: activeAc?.track ?? 0,
    speedKt: activeAc?.speed ?? 0,
    vertRate: activeAc?.vert_rate ?? 0,
    bankTargetRad: 0,
    smoothedBankRad: 0,
    updatedAt: Date.now()
  });

  useEffect(() => {
    if (!activeAc || typeof activeAc.lat !== 'number' || typeof activeAc.lon !== 'number') return;
    const prev = simStateRef.current;
    const now = Date.now();
    const dtSec = Math.max(0.25, (now - prev.updatedAt) / 1000);
    const nextTrack = typeof activeAc.track === 'number' ? activeAc.track : prev.track;
    let deltaTrack = nextTrack - prev.track;
    if (deltaTrack > 180) deltaTrack -= 360;
    if (deltaTrack < -180) deltaTrack += 360;
    const turnRate = dtSec < 12 ? deltaTrack / dtSec : 0;
    const bankTargetRad = Math.max(-0.42, Math.min(0.42, turnRate * 0.045));

    simStateRef.current = {
      lat: activeAc.lat,
      lon: activeAc.lon,
      altM: Math.max(60, (activeAc.altitude ?? 10000) * 0.3048),
      track: nextTrack,
      speedKt: typeof activeAc.speed === 'number' ? activeAc.speed : 0,
      vertRate: typeof activeAc.vert_rate === 'number' ? activeAc.vert_rate : 0,
      bankTargetRad,
      smoothedBankRad: prev.smoothedBankRad,
      updatedAt: now
    };
  }, [activeAc?.hex, activeAc?.lat, activeAc?.lon, activeAc?.altitude, activeAc?.track, activeAc?.speed, activeAc?.vert_rate]);

  useEffect(() => {
    if (!activeAc || typeof activeAc.lat !== 'number' || typeof activeAc.lon !== 'number') {
      nearbyTrafficRef.current = [];
      setNearbyList([]);
      return;
    }
    const baseLat = activeAc.lat;
    const baseLon = activeAc.lon;
    const baseAltFt = typeof activeAc.altitude === 'number' ? activeAc.altitude : 10000;
    const cosLat = Math.max(0.2, Math.cos((baseLat * Math.PI) / 180));
    const now = Date.now();

    const nearby: Nearby3DAircraft[] = [];
    for (const a of aircraft) {
      if (!a || a.hex === activeAc.hex || typeof a.lat !== 'number' || typeof a.lon !== 'number') continue;
      const dLatKm = (a.lat - baseLat) * 111.32;
      const dLonKm = (a.lon - baseLon) * 111.32 * cosLat;
      const distKm = Math.hypot(dLatKm, dLonKm);
      if (distKm > 90) continue;
      const aAltFt = typeof a.altitude === 'number' ? a.altitude : 10000;
      const relAltFt = Math.round(aAltFt - baseAltFt);
      const fam = resolveAirframeFamily(a.type_code, a.model).family;
      const liv = resolveAirlineLivery(a.callsign, a.operator, null);
      nearby.push({
        hex: a.hex,
        callsign: a.callsign || a.hex.toUpperCase(),
        typeCode: a.type_code || null,
        lat: a.lat,
        lon: a.lon,
        altM: Math.max(40, aAltFt * 0.3048),
        altFt: aAltFt,
        relAltFt,
        speedKt: typeof a.speed === 'number' ? a.speed : 0,
        track: typeof a.track === 'number' ? a.track : 0,
        vertRate: typeof a.vert_rate === 'number' ? a.vert_rate : 0,
        distKm,
        isTcasAlert: distKm <= 9.26 && Math.abs(relAltFt) <= 1000,
        updatedAt: now,
        family: fam,
        livery: liv
      });
    }
    nearby.sort((a, b) => a.distKm - b.distKm);
    const maxNearby = typeof window !== 'undefined' && window.innerWidth < 768 ? 6 : 12;
    const topNearby = nearby.slice(0, maxNearby);
    nearbyTrafficRef.current = topNearby;
    setNearbyList(topNearby);
  }, [aircraft, activeAc?.hex, activeAc?.lat, activeAc?.lon, activeAc?.altitude]);

  const routeGeoRef = useRef<{
    flown: [number, number][];
    remain: [number, number][];
    trail: [number, number][];
  }>({ flown: [], remain: [], trail: [] });

  useEffect(() => {
    if (!activeAc || typeof activeAc.lat !== 'number' || typeof activeAc.lon !== 'number') {
      routeGeoRef.current = { flown: [], remain: [], trail: [] };
      return;
    }
    const orig = selectedDetails?.route?.origin;
    const dest = selectedDetails?.route?.destination;
    const flown =
      orig && typeof orig.lat === 'number' && typeof orig.lon === 'number'
        ? buildGreatCircleArc(orig.lat, orig.lon, activeAc.lat, activeAc.lon, 40).map(([lat, lon]) => [lon, lat] as [number, number])
        : [];
    const remain =
      dest && typeof dest.lat === 'number' && typeof dest.lon === 'number'
        ? buildGreatCircleArc(activeAc.lat, activeAc.lon, dest.lat, dest.lon, 40).map(([lat, lon]) => [lon, lat] as [number, number])
        : [];
    const trail = (selectedDetails?.trail || [])
      .filter((t) => typeof t.lat === 'number' && typeof t.lon === 'number')
      .map((t) => [t.lon, t.lat] as [number, number]);
    routeGeoRef.current = { flown, remain, trail };

    const map = mapRef.current;
    if (map && styleReadyRef.current) {
      const sFlown = map.getSource('sim-route-flown') as maplibregl.GeoJSONSource | undefined;
      const sRemain = map.getSource('sim-route-remain') as maplibregl.GeoJSONSource | undefined;
      const sTrail = map.getSource('sim-trail') as maplibregl.GeoJSONSource | undefined;
      sFlown?.setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: flown } });
      sRemain?.setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: remain } });
      sTrail?.setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: trail } });
    }
  }, [activeAc?.lat, activeAc?.lon, selectedDetails]);

  useEffect(() => {
    if (!containerRef.current) return;

    const getInterpolatedPose = () => {
      const st = simStateRef.current;
      const dtSec = Math.min(7, Math.max(0, (Date.now() - st.updatedAt) / 1000));
      let lat = st.lat;
      let lon = st.lon;
      if (st.speedKt > 45) {
        const distKm = st.speedKt * 1.852 * (dtSec / 3600);
        const rad = (st.track * Math.PI) / 180;
        lat += (distKm / 111.32) * Math.cos(rad);
        lon += (distKm / (111.32 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)))) * Math.sin(rad);
      }
      const altM = Math.max(40, st.altM + (st.vertRate * 0.3048 * dtSec) / 60);
      return { lat, lon, altM, track: st.track, vertRate: st.vertRate };
    };

    try {
      maplibregl.setWorkerUrl(maplibreWorkerUrl);
    } catch {}

    const isCompactMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const initPose = getInterpolatedPose();
    const initialZoom = initPose.altM > 5000 ? 14.2 : 15.2;
    setSimZoom(initialZoom);

    const mobileSatelliteStyle: maplibregl.StyleSpecification = isCompactMobile
      ? { ...SATELLITE_STYLE, layers: [SATELLITE_STYLE.layers[0]] }
      : SATELLITE_STYLE;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: mobileSatelliteStyle,
      center: [initPose.lon, initPose.lat],
      zoom: initialZoom,
      minZoom: 6,
      maxZoom: 19,
      pitch: isCompactMobile ? 60 : 64,
      bearing: initPose.track,
      maxPitch: isCompactMobile ? 74 : 84,
      pixelRatio: Math.min(window.devicePixelRatio || 1, isCompactMobile ? 1.1 : 1.5),
      maxTileCacheZoomLevels: 3,
      fadeDuration: 0,
      dragRotate: true,
      pitchWithRotate: true,
      touchPitch: true,
      centerClampedToGround: false,
      attributionControl: false,
      antialias: !isCompactMobile
    } as any);
    mapRef.current = map;
    try {
      map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
      (map as any).setCenterClampedToGround?.(false);
      (map.dragRotate as any)?.enable?.({ around: 'center', movement: 'linear' });
    } catch {}

    const markUserGesture = (graceMs = 220) => {
      isUserGestureRef.current = true;
      if (userGestureTimerRef.current) window.clearTimeout(userGestureTimerRef.current);
      userGestureTimerRef.current = window.setTimeout(() => {
        isUserGestureRef.current = false;
        if (document.visibilityState === 'visible') map.triggerRepaint();
      }, graceMs);
    };

    const syncOrbitFromCamera = () => {
      const p = getInterpolatedPose();
      orbitBearingOffsetRef.current = map.getBearing() - p.track;
      orbitPitchRef.current = map.getPitch();
    };

    const canvas = map.getCanvas();
    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    const onCanvasMouseDown = (e: MouseEvent) => {
      if (e.button === 2 || (e.button === 0 && e.ctrlKey)) {
        isRightDraggingRef.current = true;
        markUserGesture(600);
      }
    };
    const onWindowMouseUp = () => {
      if (isRightDraggingRef.current) {
        syncOrbitFromCamera();
        isRightDraggingRef.current = false;
        markUserGesture(60);
      }
    };
    canvas.addEventListener('contextmenu', onContextMenu);
    canvas.addEventListener('mousedown', onCanvasMouseDown);
    const onCanvasWheel = () => markUserGesture(650);
    canvas.addEventListener('wheel', onCanvasWheel, { passive: true });
    window.addEventListener('mouseup', onWindowMouseUp);

    map.on('zoomstart', () => markUserGesture(420));
    map.on('zoomend', () => {
      setSimZoom(Math.round(map.getZoom() * 10) / 10);
      markUserGesture(120);
    });
    map.on('rotatestart', () => {
      isRightDraggingRef.current = true;
      markUserGesture(500);
    });
    map.on('rotate', (e: any) => {
      if (e?.originalEvent) {
        syncOrbitFromCamera();
        markUserGesture(200);
      }
    });
    map.on('rotateend', () => {
      syncOrbitFromCamera();
      isRightDraggingRef.current = false;
      markUserGesture(80);
    });
    map.on('pitchstart', () => {
      isRightDraggingRef.current = true;
      markUserGesture(500);
    });
    map.on('pitch', (e: any) => {
      if (e?.originalEvent) {
        syncOrbitFromCamera();
        markUserGesture(200);
      }
    });
    map.on('pitchend', () => {
      syncOrbitFromCamera();
      isRightDraggingRef.current = false;
      markUserGesture(80);
    });
    map.on('dragstart', (e: any) => {
      if (e?.originalEvent && e.originalEvent.button === 0 && !e.originalEvent.ctrlKey) {
        if (cameraModeRef.current === 'orbit' || cameraModeRef.current === 'chase') {
          freePanModeRef.current = true;
          setCameraMode('free');
        }
      }
      markUserGesture(350);
    });
    map.on('touchstart', () => markUserGesture(420));

    let threeCamera: THREE.Camera | null = null;
    let threeScene: THREE.Scene | null = null;
    let threeRenderer: THREE.WebGLRenderer | null = null;
    let modelHolder: THREE.Group | null = null;
    let currentBuilt: BuiltAircraftMesh | null = null;
    let currentSpecKey = '';
    const nearbyMeshes = new Map<string, { holder: THREE.Group; built: BuiltAircraftMesh; specKey: string }>();
    let dropLine: THREE.Line;
    let groundRing: THREE.Mesh;
    let contrailLine: THREE.Line;
    const wakeHistory: Array<{ lat: number; lon: number; visualAltM: number }> = [];
    let lastWakeSampleMs = 0;
    let lastWakeHex = '';
    let lastThreeFrameMs = 0;
    let initialMapLoaded = false;
    let primaryMeshReady = false;
    let aircraftBuildTimer = 0;
    let terrainEnableTimer = 0;
    const terrainCache = new Map<string, { elev: number; ts: number }>();
    const renderIntervalMs = isCompactMobile ? 66 : 50;

    const enableTerrain = () => {
      if (!map.getSource('terrain-dem')) {
        map.addSource('terrain-dem', {
          type: 'raster-dem',
          tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
          tileSize: 256,
          maxzoom: 14,
          encoding: 'terrarium'
        });
      }
      try {
        map.setTerrain({ source: 'terrain-dem', exaggeration: 1.35 });
        (map as any).setCenterClampedToGround?.(false);
        terrainCache.clear();
      } catch {}
    };

    map.once('load', () => {
      initialMapLoaded = true;
      if (styleReadyRef.current) {
        terrainEnableTimer = window.setTimeout(() => {
          terrainEnableTimer = 0;
          enableTerrain();
        }, 1200);
      }
    });

    const syncBuiltMesh = () => {
      if (!modelHolder) return;
      const spec = activeSpecRef.current;
      const key = `${spec.family}:${spec.livery.id}:${spec.livery.wordmark}`;
      if (key === currentSpecKey && currentBuilt) return;
      currentSpecKey = key;

      if (currentBuilt) {
        modelHolder.remove(currentBuilt.group);
        currentBuilt.dispose();
      }
      currentBuilt = buildDetailedAircraftMesh(spec.family, spec.livery);
      modelHolder.add(currentBuilt.group);
    };

    const custom3DLayer: maplibregl.CustomLayerInterface = {
      id: 'staer-3d-aircraft',
      type: 'custom',
      renderingMode: '3d',
      onAdd(_map, gl) {
        threeCamera = new THREE.Camera();
        threeScene = new THREE.Scene();

        threeScene.add(new THREE.HemisphereLight(0xe0f2fe, 0x334155, 0.9));
        const sun = new THREE.DirectionalLight(0xfffbeb, 1.65);
        sun.position.set(140, -90, 240);
        threeScene.add(sun);
        const rim = new THREE.DirectionalLight(0x93c5fd, 0.5);
        rim.position.set(-160, 140, 80);
        threeScene.add(rim);

        modelHolder = new THREE.Group();
        threeScene.add(modelHolder);
        aircraftBuildTimer = window.setTimeout(() => {
          aircraftBuildTimer = 0;
          primaryMeshReady = true;
          if (cameraModeRef.current !== 'cockpit') syncBuiltMesh();
          map.triggerRepaint();
        }, 350);

        const lineGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, 0, -1)
        ]);
        dropLine = new THREE.Line(
          lineGeo,
          new THREE.LineBasicMaterial({ color: 0xfbbc04, transparent: true, opacity: 0.78 })
        );
        threeScene.add(dropLine);

        groundRing = new THREE.Mesh(
          new THREE.RingGeometry(2.0, 3.0, 28),
          new THREE.MeshBasicMaterial({ color: 0xfbbc04, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
        );
        threeScene.add(groundRing);

        const contrailGeo = new THREE.BufferGeometry();
        contrailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(28 * 3), 3));
        contrailGeo.setDrawRange(0, 0);
        contrailLine = new THREE.Line(
          contrailGeo,
          new THREE.LineBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.55 })
        );
        threeScene.add(contrailLine);

        threeRenderer = new THREE.WebGLRenderer({
          canvas: _map.getCanvas(),
          context: gl,
          antialias: !isCompactMobile
        });
        threeRenderer.autoClear = false;
      },
      render(_gl, options) {
        if (!threeRenderer || !threeScene || !threeCamera || !modelHolder || !primaryMeshReady) return;
        if (cameraModeRef.current === 'cockpit') return;
        syncBuiltMesh();
        if (!currentBuilt) return;

        const isCameraGestureActive = isUserGestureRef.current || isRightDraggingRef.current;
        modelHolder.visible = true;
        dropLine.visible = true;
        groundRing.visible = true;
        if (contrailLine) contrailLine.visible = true;
        nearbyMeshes.forEach((slot) => {
          slot.holder.visible = !isCameraGestureActive;
        });

        const nowMs = Date.now();
        const deltaSeconds = lastThreeFrameMs
          ? Math.min(0.1, Math.max(0, (nowMs - lastThreeFrameMs) / 1000))
          : 1 / 30;
        lastThreeFrameMs = nowMs;
        if (currentBuilt) {
          animateAircraftParts(currentBuilt, activeSpecRef.current.family, nowMs, deltaSeconds);
        }

        const pose = getInterpolatedPose();
        const currentZoom = map.getZoom();
        const cosLat = Math.max(0.2, Math.cos((pose.lat * Math.PI) / 180));
        const tileMeters = (40075000 * cosLat) / Math.pow(2, currentZoom);
        let terrainElevM = 0;
        const tKey = `${pose.lat.toFixed(2)},${pose.lon.toFixed(2)}`;
        const cachedTerrain = terrainCache.get(tKey);
        if (cachedTerrain && nowMs - cachedTerrain.ts < 800) {
          terrainElevM = cachedTerrain.elev;
        } else {
          try {
            terrainElevM = Math.max(0, (map as any).queryTerrainElevation?.([pose.lon, pose.lat]) || 0);
          } catch {}
          terrainCache.set(tKey, { elev: terrainElevM, ts: nowMs });
        }
        // Elevação visual proporcional à altitude real (100% independente do zoom, sem subir/descer ao fazer zoom)
        const aglRealM = Math.max(15, pose.altM - terrainElevM);
        const visualHoverM = pose.altM <= 15 ? 3 : Math.min(1800, 120 + aglRealM * 0.14);
        const visualAltM = terrainElevM + visualHoverM;
        const origin = maplibregl.MercatorCoordinate.fromLngLat([pose.lon, pose.lat], visualAltM);
        const meterUnit = origin.meterInMercatorCoordinateUnits();

        // Escala proporcional face ao mapa (~37m em zoom próximo 1:1; compacta e legível ao afastar)
        const metersPerPx = tileMeters / 512;
        const realMetersPerUnit = 2.1;
        const maxReadablePx = currentZoom >= 17 ? 145 : currentZoom >= 15.5 ? 110 : 86;
        const minScreenPx = Math.max(44, Math.min(maxReadablePx, 44 + (currentZoom - 9) * 8));
        const maxRealMult = currentZoom >= 17.5 ? 1.18 : currentZoom >= 16.5 ? 1.45 : currentZoom >= 15.5 ? 2.2 : 16;
        const visualMetersPerUnit = Math.max(
          realMetersPerUnit,
          Math.min((minScreenPx / 17.5) * metersPerPx, realMetersPerUnit * maxRealMult)
        );

        const pitchAngle = Math.max(-0.26, Math.min(0.26, (pose.vertRate / 3500) * 0.22));
        simStateRef.current.smoothedBankRad +=
          (simStateRef.current.bankTargetRad - simStateRef.current.smoothedBankRad) * (1 - Math.exp(-5 * deltaSeconds));
        modelHolder.position.set(0, 0, 0);
        modelHolder.scale.set(visualMetersPerUnit, visualMetersPerUnit, visualMetersPerUnit);
        modelHolder.rotation.set(pitchAngle, simStateRef.current.smoothedBankRad, (-pose.track * Math.PI) / 180, 'ZYX');

        const posAttr = dropLine.geometry.getAttribute('position') as THREE.BufferAttribute;
        posAttr.setXYZ(0, 0, 0, 0);
        posAttr.setXYZ(1, 0, 0, -visualHoverM);
        posAttr.needsUpdate = true;
        groundRing.scale.set(visualMetersPerUnit, visualMetersPerUnit, visualMetersPerUnit);
        groundRing.position.set(0, 0, -visualHoverM + 0.5);

        // Rasto / Contrail 3D no ar atrás da aeronave
        const curHex = activeSpecRef.current.livery.wordmark + ':' + pose.track.toFixed(0);
        if (lastWakeHex && lastWakeHex.split(':')[0] !== curHex.split(':')[0]) {
          wakeHistory.length = 0;
        }
        lastWakeHex = curHex;
        if (nowMs - lastWakeSampleMs > 550) {
          lastWakeSampleMs = nowMs;
          wakeHistory.push({ lat: pose.lat, lon: pose.lon, visualAltM });
          if (wakeHistory.length > 26) wakeHistory.shift();
        }
        if (contrailLine) {
          const cMat = contrailLine.material as THREE.LineBasicMaterial;
          cMat.color.setHex(pose.altM > 7600 ? 0xf8fafc : 0x38bdf8);
          cMat.opacity = pose.altM > 7600 ? 0.62 : 0.36;
          const cAttr = contrailLine.geometry.getAttribute('position') as THREE.BufferAttribute;
          let count = 0;
          for (const pt of wakeHistory) {
            if (count >= 26) break;
            const wOrg = maplibregl.MercatorCoordinate.fromLngLat([pt.lon, pt.lat], pt.visualAltM);
            cAttr.setXYZ(count, (wOrg.x - origin.x) / meterUnit, -(wOrg.y - origin.y) / meterUnit, (wOrg.z - origin.z) / meterUnit);
            count++;
          }
          if (count < 28) {
            cAttr.setXYZ(count, 0, 0, 0);
            count++;
          }
          cAttr.needsUpdate = true;
          contrailLine.geometry.setDrawRange(0, count);
        }

        TMP_PROJ_MAT.fromArray(options.defaultProjectionData.mainMatrix as any);
        // Raiz do mundo 3D em metros reais centrada na aeronave principal (elimina perda de precisão float32 em close-up)
        TMP_SCALE_VEC.set(meterUnit, -meterUnit, meterUnit);
        TMP_LOCAL_MAT.makeTranslation(origin.x, origin.y, origin.z).scale(TMP_SCALE_VEC);
        threeCamera.projectionMatrix.copy(TMP_PROJ_MAT).multiply(TMP_LOCAL_MAT);

        // Distribui a construção de malhas pesadas por vários frames para evitar pausas.
        const activeNearby = isCameraGestureActive
          ? []
          : nearbyTrafficRef.current.slice(0, isCompactMobile ? 3 : 6);
        const keepHexes = new Set(
          isCameraGestureActive ? nearbyMeshes.keys() : activeNearby.map((n) => n.hex)
        );
        for (const [hex, slot] of nearbyMeshes.entries()) {
          if (!keepHexes.has(hex)) {
            threeScene.remove(slot.holder);
            slot.built.dispose();
            nearbyMeshes.delete(hex);
          }
        }

        const heightScale = 1;
        const canvasW = canvas.clientWidth || containerRef.current?.clientWidth || 1280;
        const canvasH = canvas.clientHeight || containerRef.current?.clientHeight || 720;
        let modelsBuiltThisFrame = 0;
        const maxModelsPerFrame = 1;

        for (const n of activeNearby) {
          const specKey = `${n.family}:${n.livery.id}:${n.livery.wordmark}`;
          let slot = nearbyMeshes.get(n.hex);
          if (!slot || slot.specKey !== specKey) {
            if (slot) {
              threeScene.remove(slot.holder);
              slot.built.dispose();
              nearbyMeshes.delete(n.hex);
            }
            if (modelsBuiltThisFrame >= maxModelsPerFrame) continue;
            const holder = new THREE.Group();
            const built = buildDetailedAircraftMesh(n.family, n.livery, 'low');
            holder.add(built.group);
            threeScene.add(holder);
            slot = { holder, built, specKey };
            nearbyMeshes.set(n.hex, slot);
            modelsBuiltThisFrame++;
          }

          animateAircraftParts(slot.built, n.family, nowMs, deltaSeconds);

          const nDtSec = Math.min(7, Math.max(0, (nowMs - n.updatedAt) / 1000));
          let nLat = n.lat;
          let nLon = n.lon;
          if (n.speedKt > 45) {
            const distKm = n.speedKt * 1.852 * (nDtSec / 3600);
            const rad = (n.track * Math.PI) / 180;
            nLat += (distKm / 111.32) * Math.cos(rad);
            nLon += (distKm / (111.32 * Math.max(0.2, Math.cos((nLat * Math.PI) / 180)))) * Math.sin(rad);
          }
          const nRealAltM = Math.max(40, n.altM + (n.vertRate * 0.3048 * nDtSec) / 60);
          let nTerrainM = 0;
          const cachedTerr = terrainCache.get(n.hex);
          if (cachedTerr && nowMs - cachedTerr.ts < 5000) {
            nTerrainM = cachedTerr.elev;
          } else {
            try {
              nTerrainM = Math.max(0, (map as any).queryTerrainElevation?.([nLon, nLat]) || 0);
            } catch {}
            terrainCache.set(n.hex, { elev: nTerrainM, ts: nowMs });
          }
          const nVisualAltM = Math.max(
            nTerrainM + 8,
            visualAltM + Math.max(-tileMeters * 0.35, Math.min(tileMeters * 0.45, (nRealAltM - pose.altM) * heightScale))
          );

          const nOrigin = maplibregl.MercatorCoordinate.fromLngLat([nLon, nLat], nVisualAltM);
          const dx = (nOrigin.x - origin.x) / meterUnit;
          const dy = -(nOrigin.y - origin.y) / meterUnit;
          const dz = (nOrigin.z - origin.z) / meterUnit;

          const distM = Math.hypot(dx, dy, dz);
          const nScale = visualMetersPerUnit * (distM > 1400 ? Math.min(2.6, 1 + (distM - 1400) / 7500) : 1);
          const nPitch = Math.max(-0.26, Math.min(0.26, (n.vertRate / 3500) * 0.22));
          slot.holder.position.set(dx, dy, dz);
          slot.holder.scale.set(nScale, nScale, nScale);
          slot.holder.rotation.set(nPitch, 0, (-n.track * Math.PI) / 180, 'ZYX');

          const labelEl = nearbyLabelRefs.current[n.hex];
          if (labelEl && (!isCompactMobile || nowMs - lastLabelUpdateMs >= 70)) {
            TMP_VEC3.set(dx, dy, dz).applyMatrix4(threeCamera.projectionMatrix);
            const inFront = TMP_VEC3.z >= -1 && TMP_VEC3.z <= 1;
            const inFrame = Math.abs(TMP_VEC3.x) <= 0.94 && Math.abs(TMP_VEC3.y) <= 0.9;
            if (inFront && inFrame) {
              const sx = Math.round((0.5 + TMP_VEC3.x * 0.5) * canvasW);
              const sy = Math.round((0.5 - TMP_VEC3.y * 0.5) * canvasH);
              labelEl.style.transform = `translate3d(${sx}px, ${sy - 16}px, 0) translate(-50%, -100%)`;
              labelEl.style.opacity = '1';
              labelEl.style.pointerEvents = 'auto';
            } else {
              labelEl.style.opacity = '0';
              labelEl.style.pointerEvents = 'none';
            }
          }
        }
        if (isCompactMobile && nowMs - lastLabelUpdateMs >= 70) {
          lastLabelUpdateMs = nowMs;
        }

        threeRenderer.resetState();
        threeRenderer.render(threeScene, threeCamera);
        if (!isCameraGestureActive && !repaintTimer) {
          repaintTimer = window.setTimeout(() => {
            repaintTimer = 0;
            if (
              document.visibilityState === 'visible' &&
              !isUserGestureRef.current &&
              !isRightDraggingRef.current
            ) {
              map.triggerRepaint();
            }
          }, renderIntervalMs);
        }
      },
      onRemove() {
        if (repaintTimer) window.clearTimeout(repaintTimer);
        if (aircraftBuildTimer) window.clearTimeout(aircraftBuildTimer);
        repaintTimer = 0;
        aircraftBuildTimer = 0;
        primaryMeshReady = false;
        currentBuilt?.dispose();
        currentBuilt = null;
        for (const slot of nearbyMeshes.values()) slot.built.dispose();
        nearbyMeshes.clear();
        threeRenderer?.dispose();
        threeRenderer = null;
        threeScene = null;
        threeCamera = null;
        modelHolder = null;
        lastThreeFrameMs = 0;
      }
    };

    const install3DLayers = () => {
      styleReadyRef.current = true;

      if (initialMapLoaded) {
        if (terrainEnableTimer) {
          window.clearTimeout(terrainEnableTimer);
          terrainEnableTimer = 0;
        }
        enableTerrain();
      }

      try {
        (map as any).setSky?.(
          uiTheme === 'dark'
            ? { 'sky-color': '#0b1220', 'horizon-color': '#1e293b', 'fog-color': '#111827', 'sky-horizon-blend': 0.55 }
            : { 'sky-color': '#60a5fa', 'horizon-color': '#dbeafe', 'fog-color': '#e0f2fe', 'sky-horizon-blend': 0.5 }
        );
      } catch {}

      try {
        const layers = map.getStyle().layers || [];
        if (layers.some((l) => l.id === 'building') && !map.getLayer('staer-3d-buildings')) {
          const sourceName = (layers.find((l) => l.id === 'building') as any)?.source || 'openmaptiles';
          map.addLayer({
            id: 'staer-3d-buildings',
            source: sourceName,
            'source-layer': 'building',
            type: 'fill-extrusion',
            minzoom: 13,
            paint: {
              'fill-extrusion-color': uiTheme === 'dark' ? '#334155' : '#cbd5e1',
              'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 14],
              'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
              'fill-extrusion-opacity': 0.82
            }
          });
        }
      } catch {}

      if (!map.getSource('sim-route-flown')) {
        map.addSource('sim-route-flown', {
          type: 'geojson',
          data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: routeGeoRef.current.flown } }
        });
        map.addLayer({
          id: 'sim-route-flown-layer',
          type: 'line',
          source: 'sim-route-flown',
          paint: { 'line-color': '#1a73e8', 'line-width': 3, 'line-opacity': 0.85 }
        });
      }

      if (!map.getSource('sim-route-remain')) {
        map.addSource('sim-route-remain', {
          type: 'geojson',
          data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: routeGeoRef.current.remain } }
        });
        map.addLayer({
          id: 'sim-route-remain-layer',
          type: 'line',
          source: 'sim-route-remain',
          paint: { 'line-color': '#fbbc04', 'line-width': 2.5, 'line-dasharray': [4, 4], 'line-opacity': 0.9 }
        });
      }

      if (!map.getSource('sim-trail')) {
        map.addSource('sim-trail', {
          type: 'geojson',
          data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: routeGeoRef.current.trail } }
        });
        map.addLayer({
          id: 'sim-trail-layer',
          type: 'line',
          source: 'sim-trail',
          paint: { 'line-color': '#34a853', 'line-width': 3.2, 'line-opacity': 0.9 }
        });
      }

      if (!map.getSource('sim-airports')) {
        const airportFeatures = SIM_HUB_AIRPORTS.map((ap) => ({
          type: 'Feature' as const,
          properties: { code: ap.code },
          geometry: { type: 'Point' as const, coordinates: [ap.lon, ap.lat] }
        }));
        const runwayFeatures = SIM_HUB_AIRPORTS.map((ap) => {
          const rad = (ap.rwyHdg * Math.PI) / 180;
          const dLat = (8 / 111.32) * Math.cos(rad);
          const dLon = (8 / (111.32 * Math.max(0.2, Math.cos((ap.lat * Math.PI) / 180)))) * Math.sin(rad);
          return {
            type: 'Feature' as const,
            properties: { code: ap.code },
            geometry: {
              type: 'LineString' as const,
              coordinates: [
                [ap.lon - dLon, ap.lat - dLat],
                [ap.lon + dLon, ap.lat + dLat]
              ]
            }
          };
        });
        map.addSource('sim-airports', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: airportFeatures }
        });
        map.addSource('sim-runways', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: runwayFeatures }
        });
        map.addLayer({
          id: 'sim-runways-layer',
          type: 'line',
          source: 'sim-runways',
          paint: { 'line-color': '#38bdf8', 'line-width': 2.5, 'line-dasharray': [3, 3], 'line-opacity': 0.78 }
        });
        map.addLayer({
          id: 'sim-airports-layer',
          type: 'circle',
          source: 'sim-airports',
          paint: { 'circle-radius': 6, 'circle-color': '#0ea5e9', 'circle-stroke-width': 2, 'circle-stroke-color': '#ffffff' }
        });
      }

      if (!map.getLayer('staer-3d-aircraft')) {
        map.addLayer(custom3DLayer);
      }
    };

    map.on('style.load', install3DLayers);

    let rafId = 0;
    let lastCamMs = 0;
    let lastOrbitStepMs = 0;
    let smoothElevM: number | null = null;
    let repaintTimer = 0;
    let lastLabelUpdateMs = 0;
    const camIntervalMs = renderIntervalMs;
    const tickCamera = (now: number) => {
      rafId = requestAnimationFrame(tickCamera);
      const mode = cameraModeRef.current;
      // Vista Livre ou gesto manual do utilizador: câmara totalmente solta sem lutar contra o rato/toque
      if (mode === 'free' || freePanModeRef.current || isUserGestureRef.current || isRightDraggingRef.current) {
        lastOrbitStepMs = now;
        return;
      }
      if (now - lastCamMs < camIntervalMs) return;
      const dtSec = lastOrbitStepMs > 0 ? Math.min(0.1, Math.max(0.01, (now - lastOrbitStepMs) / 1000)) : 0.042;
      lastCamMs = now;
      lastOrbitStepMs = now;

      const pose = getInterpolatedPose();
      let terrainElevM = 0;
      const tKey = `${pose.lat.toFixed(2)},${pose.lon.toFixed(2)}`;
      const cachedTerrain = terrainCache.get(tKey);
      if (cachedTerrain) {
        terrainElevM = cachedTerrain.elev;
      } else {
        try {
          terrainElevM = Math.max(0, (map as any).queryTerrainElevation?.([pose.lon, pose.lat]) || 0);
        } catch {}
      }
      const aglRealM = Math.max(15, pose.altM - terrainElevM);
      const visualHoverM = pose.altM <= 15 ? 3 : Math.min(1800, 120 + aglRealM * 0.14);
      const rawCameraElevM = terrainElevM + visualHoverM * 0.85;
      const damp = 1 - Math.exp(-8 * dtSec);
      smoothElevM = smoothElevM === null ? rawCameraElevM : smoothElevM + (rawCameraElevM - smoothElevM) * damp;
      const cameraElevM = smoothElevM;
      let targetLon = pose.lon;
      let targetLat = pose.lat;

      if (mode === 'orbit') {
        orbitBearingOffsetRef.current = (orbitBearingOffsetRef.current + 14 * dtSec) % 360;
      }

      const bearing = pose.track + orbitBearingOffsetRef.current;
      let pitch = orbitPitchRef.current ?? 64;

      if (mode === 'cockpit') {
        const rad = (pose.track * Math.PI) / 180;
        const aheadKm = 1.6;
        targetLat += (aheadKm / 111.32) * Math.cos(rad);
        targetLon += (aheadKm / (111.32 * Math.max(0.2, Math.cos((pose.lat * Math.PI) / 180)))) * Math.sin(rad);
        pitch = 78;
      }

      // Centra a elevação na aeronave respeitando o ângulo 360° escolhido com Mouse 2
      try {
        map.jumpTo({
          center: [targetLon, targetLat],
          elevation: cameraElevM,
          bearing: mode === 'cockpit' ? pose.track : bearing,
          pitch
        });
      } catch {}
    };
    rafId = requestAnimationFrame(tickCamera);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') map.triggerRepaint();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelAnimationFrame(rafId);
      if (repaintTimer) window.clearTimeout(repaintTimer);
      if (terrainEnableTimer) window.clearTimeout(terrainEnableTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('mousedown', onCanvasMouseDown);
      canvas.removeEventListener('wheel', onCanvasWheel);
      window.removeEventListener('mouseup', onWindowMouseUp);
      if (userGestureTimerRef.current) window.clearTimeout(userGestureTimerRef.current);
      styleReadyRef.current = false;
      try {
        map.remove();
      } catch {}
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mapStyleRef.current === mapStyle) return;
    mapStyleRef.current = mapStyle;
    const map = mapRef.current;
    if (!map) return;
    styleReadyRef.current = false;
    map.setStyle(mapStyle === 'satellite' ? SATELLITE_STYLE : 'https://tiles.openfreemap.org/styles/liberty');
  }, [mapStyle]);

  const handleAdjustZoom = (delta: number) => {
    const map = mapRef.current;
    if (!map) return;
    const next = Math.max(6, Math.min(18.8, map.getZoom() + delta));
    setSimZoom(Math.round(next * 10) / 10);
    isUserGestureRef.current = true;
    if (userGestureTimerRef.current) window.clearTimeout(userGestureTimerRef.current);
    map.easeTo({ zoom: next, duration: 240 });
    userGestureTimerRef.current = window.setTimeout(() => {
      isUserGestureRef.current = false;
    }, 280);
  };

  const rawChoices = aircraft
    .filter((a) => typeof a.lat === 'number' && typeof a.lon === 'number')
    .sort((a, b) => (b.source === 'rx_dee' ? 1 : 0) - (a.source === 'rx_dee' ? 1 : 0) || (b.altitude ?? 0) - (a.altitude ?? 0))
    .slice(0, 60);
  const flightChoices =
    activeAc && !rawChoices.some((f) => f.hex === activeAc.hex) ? [activeAc, ...rawChoices] : rawChoices;

  const origCode = selectedDetails?.route?.origin?.iata || selectedDetails?.route?.origin?.icao || null;
  const destCode = selectedDetails?.route?.destination?.iata || selectedDetails?.route?.destination?.icao || null;
  const altFt = typeof activeAc?.altitude === 'number' ? activeAc.altitude : null;
  const altM = altFt !== null ? Math.round(altFt * 0.3048) : null;
  const spdKt = typeof activeAc?.speed === 'number' ? activeAc.speed : null;
  const photoUrl = selectedDetails?.photo?.image_url || null;

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', backgroundColor: '#0b1220' }}>
      <div ref={containerRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />

      {/* ETIQUETAS 3D FLUTUANTES SOBRE AVIÕES PRÓXIMOS (< 90 KM) EM TEMPO REAL */}
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 12, overflow: 'hidden' }}>
        {nearbyList.map((n) => (
          <button
            key={n.hex}
            ref={(el) => {
              if (el) nearbyLabelRefs.current[n.hex] = el;
              else delete nearbyLabelRefs.current[n.hex];
            }}
            onClick={() => {
              orbitBearingOffsetRef.current = 0;
              orbitPitchRef.current = null;
              freePanModeRef.current = false;
              onSelectAircraft(n.hex);
            }}
            title={`Mudar simulação para ${n.callsign} (${n.distKm.toFixed(1)} km)`}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              opacity: 0,
              pointerEvents: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '3px 7px',
              borderRadius: 6,
              border: `1px solid ${n.isTcasAlert ? '#ea4335' : theme.accent}`,
              backgroundColor: n.isTcasAlert ? 'rgba(153, 27, 27, 0.92)' : 'rgba(15, 23, 42, 0.84)',
              color: '#f8fafc',
              fontSize: '0.66rem',
              fontWeight: 700,
              whiteSpace: 'nowrap',
              cursor: 'pointer',
              boxShadow: '0 2px 8px rgba(0,0,0,0.45)'
            }}
          >
            <span style={{ color: n.isTcasAlert ? '#fde047' : '#38bdf8' }}>{n.isTcasAlert ? '⚠ TCAS' : '✈'}</span>
            <span>{n.callsign}</span>
            <span style={{ color: '#94a3b8', fontWeight: 600 }}>{n.distKm.toFixed(1)}km</span>
            <span style={{ color: n.relAltFt > 250 ? '#34a853' : n.relAltFt < -250 ? '#fbbc04' : '#38bdf8' }}>
              {Math.abs(n.relAltFt) <= 250 ? '=' : n.relAltFt > 0 ? `+${n.relAltFt}ft` : `${n.relAltFt}ft`}
            </span>
          </button>
        ))}
      </div>

      {/* VISTA DO COCKPIT DO PILOTO (JANELAS + PAINEL SUPERIOR + MCP + PFD + EICAS + ND) */}
      {cameraMode === 'cockpit' && activeAc && (
        <CockpitPfdOverlay
          aircraft={activeAc}
          details={selectedDetails}
          nearbyTraffic={nearbyList}
          isCompactMobile={typeof window !== 'undefined' && window.innerWidth < 768}
        />
      )}

      {/* BARRA SUPERIOR RESPONSIVA (DESKTOP + MOBILE) */}
      <div
        style={{
          position: 'absolute',
          top: 10,
          left: 10,
          right: 10,
          zIndex: 20,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 6,
          pointerEvents: 'none'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, pointerEvents: 'auto', flexWrap: 'wrap', maxWidth: '100%' }}>
          <button
            onClick={onBackToMap}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '6px 10px',
              borderRadius: 8,
              border: `1px solid ${theme.border}`,
              backgroundColor: theme.bgSurface,
              color: theme.textPrimary,
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer',
              boxShadow: theme.shadow
            }}
          >
            <ArrowLeft size={14} /> Mapa
          </button>

          <select
            id="staer-sim3d-flight"
            name="sim3dFlight"
            aria-label="Selecionar voo para simulação 3D"
            value={activeAc?.hex || ''}
            onChange={(e) => {
              if (!e.target.value) return;
              orbitBearingOffsetRef.current = 0;
              orbitPitchRef.current = null;
              freePanModeRef.current = false;
              onSelectAircraft(e.target.value);
            }}
            style={{
              padding: '6px 8px',
              borderRadius: 8,
              border: `1px solid ${theme.border}`,
              backgroundColor: theme.bgSurface,
              color: theme.textPrimary,
              fontSize: '0.75rem',
              fontWeight: 600,
              boxShadow: theme.shadow,
              maxWidth: 'calc(100vw - 115px)',
              cursor: 'pointer'
            }}
          >
            {flightChoices.map((f) => (
              <option key={f.hex} value={f.hex}>
                {(f.callsign || f.hex.toUpperCase()) + (f.type_code ? ` · ${f.type_code}` : '')} (
                {typeof f.altitude === 'number' ? `${f.altitude.toLocaleString()} ft` : 'Solo'})
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, pointerEvents: 'auto', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'flex',
              backgroundColor: theme.bgSurface,
              border: `1px solid ${theme.border}`,
              borderRadius: 8,
              padding: 2,
              gap: 2,
              boxShadow: theme.shadow
            }}
          >
            {(
              [
                { id: 'chase', label: 'Perseguição', icon: <Plane size={12} /> },
                { id: 'cockpit', label: 'Cockpit', icon: <Eye size={12} /> },
                { id: 'orbit', label: 'Órbita', icon: <Compass size={12} /> },
                { id: 'free', label: 'Livre', icon: <Move size={12} /> }
              ] as Array<{ id: SimCameraMode; label: string; icon: JSX.Element }>
            ).map((m) => (
              <button
                key={m.id}
                title={
                  m.id === 'chase'
                    ? 'Centrar atrás do avião · Botão Direito (Mouse 2) roda 360°'
                    : m.id === 'orbit'
                    ? 'Órbita 360° contínua · Botão Direito ajusta ângulo'
                    : m.id === 'free'
                    ? 'Câmara livre pelo mapa 3D · Arraste para explorar'
                    : 'Cockpit por família · PFD, ND, ECAM/EICAS e pedestal'
                }
                onClick={() => {
                  freePanModeRef.current = m.id === 'free';
                  if (m.id === 'chase' || m.id === 'cockpit') {
                    orbitBearingOffsetRef.current = 0;
                    orbitPitchRef.current = null;
                  }
                  setCameraMode(m.id);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  border: 'none',
                  borderRadius: 6,
                  padding: '5px 8px',
                  fontSize: '0.72rem',
                  fontWeight: cameraMode === m.id ? 700 : 500,
                  backgroundColor: cameraMode === m.id ? theme.accentSoft : 'transparent',
                  color: cameraMode === m.id ? theme.accent : theme.textSecondary,
                  cursor: 'pointer'
                }}
              >
                {m.icon} {m.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => setMapStyle((s) => (s === 'satellite' ? 'city3d' : 'satellite'))}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '6px 10px',
              borderRadius: 8,
              border: `1px solid ${theme.border}`,
              backgroundColor: theme.bgSurface,
              color: theme.textPrimary,
              fontSize: '0.72rem',
              fontWeight: 600,
              cursor: 'pointer',
              boxShadow: theme.shadow
            }}
          >
            {mapStyle === 'satellite' ? <Globe size={13} color={theme.accent} /> : <Layers size={13} color={theme.accent} />}
            {mapStyle === 'satellite' ? 'Satélite 3D' : 'Edifícios 3D'}
          </button>

          <button
            id="staer-sim3d-nearby-btn"
            onClick={() => setShowNearbyPanel((v) => !v)}
            title="Ver aviões próximos (< 90 km) em tempo real"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '6px 10px',
              borderRadius: 8,
              border: `1px solid ${showNearbyPanel ? theme.accent : theme.border}`,
              backgroundColor: showNearbyPanel ? theme.accentSoft : theme.bgSurface,
              color: showNearbyPanel ? theme.accent : theme.textPrimary,
              fontSize: '0.72rem',
              fontWeight: 600,
              cursor: 'pointer',
              boxShadow: theme.shadow
            }}
          >
            <Radar size={13} color={nearbyList.some((n) => n.isTcasAlert) ? '#ea4335' : theme.accent} />
            Próximos ({nearbyList.length})
            {nearbyList.some((n) => n.isTcasAlert) && (
              <span style={{ color: '#ea4335', fontWeight: 800 }}>· TCAS</span>
            )}
          </button>

          {/* CONTROLOS DIRETOS DE ZOOM CLOSE-UP (PARA PC E TOUCH MOBILE) */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              backgroundColor: theme.bgSurface,
              border: `1px solid ${theme.border}`,
              borderRadius: 8,
              padding: 2,
              gap: 2,
              boxShadow: theme.shadow
            }}
          >
            <button
              onClick={() => handleAdjustZoom(-1)}
              aria-label="Afastar zoom 3D"
              style={{
                width: 28,
                height: 26,
                border: 'none',
                borderRadius: 6,
                backgroundColor: 'transparent',
                color: theme.textPrimary,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <ZoomOut size={14} />
            </button>
            <span style={{ fontSize: '0.68rem', fontWeight: 700, color: theme.textSecondary, padding: '0 4px', fontVariantNumeric: 'tabular-nums' }}>
              z{simZoom.toFixed(1)}
            </span>
            <button
              onClick={() => handleAdjustZoom(1)}
              aria-label="Aproximar zoom 3D"
              style={{
                width: 28,
                height: 26,
                border: 'none',
                borderRadius: 6,
                backgroundColor: 'transparent',
                color: theme.accent,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <ZoomIn size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* LISTA DE TRÁFEGO PRÓXIMO EM TEMPO REAL (< 90 KM) */}
      {showNearbyPanel && (
        <div
          id="staer-sim3d-nearby-panel"
          style={{
            position: 'absolute',
            top: typeof window !== 'undefined' && window.innerWidth < 768 ? 108 : 52,
            right: 10,
            width: 'min(272px, calc(100% - 20px))',
            maxHeight: typeof window !== 'undefined' && window.innerWidth < 768 ? 175 : 230,
            overflowY: 'auto',
            zIndex: 25,
            backgroundColor: theme.bgSurface,
            border: `1px solid ${theme.border}`,
            borderRadius: 10,
            padding: 8,
            boxShadow: theme.shadow
          }}
        >
          <div style={{ fontSize: '0.68rem', fontWeight: 700, color: theme.textMuted, marginBottom: 6 }}>
            Tráfego Próximo (&lt; 90 km) · Clique para seguir
          </div>
          {nearbyList.length === 0 ? (
            <div style={{ fontSize: '0.72rem', color: theme.textSecondary, padding: '6px 2px' }}>
              Sem outros voos registados num raio de 90 km neste momento.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {nearbyList.map((n) => (
                <button
                  key={n.hex}
                  onClick={() => {
                    orbitBearingOffsetRef.current = 0;
                    orbitPitchRef.current = null;
                    freePanModeRef.current = false;
                    setShowNearbyPanel(false);
                    onSelectAircraft(n.hex);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '6px 8px',
                    borderRadius: 8,
                    border: `1px solid ${n.isTcasAlert ? '#ea4335' : theme.border}`,
                    backgroundColor: n.isTcasAlert ? 'rgba(234, 67, 53, 0.14)' : theme.bgElevated,
                    color: theme.textPrimary,
                    fontSize: '0.72rem',
                    cursor: 'pointer',
                    textAlign: 'left'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700 }}>
                      {n.isTcasAlert && <span style={{ color: '#ea4335', marginRight: 4 }}>⚠ TCAS</span>}
                      {n.callsign}
                      {n.typeCode ? ` · ${n.typeCode}` : ''}
                    </div>
                    <div style={{ fontSize: '0.65rem', color: theme.textSecondary }}>
                      {n.altFt.toLocaleString()} ft · {n.speedKt} kt
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                    <div style={{ fontWeight: 700, color: theme.accent }}>{n.distKm.toFixed(1)} km</div>
                    <div
                      style={{
                        fontSize: '0.65rem',
                        fontWeight: 600,
                        color: n.relAltFt > 250 ? theme.success : n.relAltFt < -250 ? theme.warning : theme.textSecondary
                      }}
                    >
                      {Math.abs(n.relAltFt) <= 250 ? 'Mesmo nível' : n.relAltFt > 0 ? `▲ +${n.relAltFt} ft` : `▼ ${n.relAltFt} ft`}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* INSTRUMENTOS DE SIMULAÇÃO + MODELO/FOTO REAL (OCULTO NO COCKPIT PARA DAR LUGAR AO TABLIER COMPLETO) */}
      {activeAc && cameraMode !== 'cockpit' && (
        <div
          id="staer-sim3d-hud"
          style={{
            position: 'absolute',
            bottom: 'calc(76px + env(safe-area-inset-bottom, 0px))',
            left: 10,
            right: 10,
            maxWidth: 'min(760px, calc(100% - 20px))',
            maxHeight: '38%',
            overflowY: 'auto',
            margin: '0 auto',
            zIndex: 20,
            backgroundColor: theme.bgSurface,
            border: `1px solid ${theme.border}`,
            borderRadius: 12,
            padding: '8px 12px',
            boxShadow: theme.shadow,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap'
          }}
        >
          {photoUrl && (
            <img
              src={photoUrl}
              alt={activeAc.callsign || activeAc.hex}
              style={{
                width: 68,
                height: 44,
                objectFit: 'cover',
                borderRadius: 8,
                border: `1px solid ${theme.border}`,
                flexShrink: 0
              }}
            />
          )}

          <div
            style={{
              flex: 1,
              minWidth: 0,
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(98px, 1fr))',
              gap: 8
            }}
          >
            <div>
              <div style={{ fontSize: '0.66rem', color: theme.textMuted, fontWeight: 600 }}>Aeronave · Pintura 3D</div>
              <div style={{ fontSize: '0.88rem', fontWeight: 700, color: theme.textPrimary }}>
                {activeAc.callsign || activeAc.hex.toUpperCase()}
                {activeAc.type_code ? ` · ${activeAc.type_code}` : ''}
              </div>
              <div style={{ fontSize: '0.68rem', color: theme.accent, fontWeight: 600 }}>
                {aircraftDescription} · {liveryInfo.label}
                {origCode && destCode ? ` · ${origCode} → ${destCode}` : ''}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.66rem', color: theme.textMuted, fontWeight: 600 }}>Altitude Real</div>
              <div style={{ fontSize: '0.88rem', fontWeight: 700, color: theme.textPrimary, fontVariantNumeric: 'tabular-nums' }}>
                {altFt !== null ? `${altFt.toLocaleString()} ft` : '—'}
              </div>
              <div style={{ fontSize: '0.68rem', color: theme.textSecondary, fontVariantNumeric: 'tabular-nums' }}>
                {altM !== null ? `${altM.toLocaleString()} m` : '—'}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.66rem', color: theme.textMuted, fontWeight: 600 }}>Velocidade / Rumo</div>
              <div style={{ fontSize: '0.88rem', fontWeight: 700, color: theme.textPrimary, fontVariantNumeric: 'tabular-nums' }}>
                {spdKt !== null ? `${spdKt} kt` : '—'}
              </div>
              <div style={{ fontSize: '0.68rem', color: theme.textSecondary, fontVariantNumeric: 'tabular-nums' }}>
                {spdKt !== null ? `${Math.round(spdKt * 1.852)} km/h` : '—'} ·{' '}
                {typeof activeAc.track === 'number' ? `${activeAc.track}°` : '—'}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.66rem', color: theme.textMuted, fontWeight: 600 }}>Vertical / Ligação</div>
              <div
                style={{
                  fontSize: '0.86rem',
                  fontWeight: 700,
                  color:
                    typeof activeAc.vert_rate === 'number' && activeAc.vert_rate > 250
                      ? theme.success
                      : typeof activeAc.vert_rate === 'number' && activeAc.vert_rate < -250
                      ? theme.warning
                      : theme.accent,
                  fontVariantNumeric: 'tabular-nums'
                }}
              >
                {typeof activeAc.vert_rate === 'number' ? `${activeAc.vert_rate > 0 ? '+' : ''}${activeAc.vert_rate} fpm` : 'Nivelado'}
              </div>
              <div style={{ fontSize: '0.68rem', color: theme.textSecondary, fontVariantNumeric: 'tabular-nums' }}>
                {activeAc.distance_km ? `DEE ${activeAc.distance_km.toFixed(1)} km` : activeAc.source?.toUpperCase() || 'LIVE'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
