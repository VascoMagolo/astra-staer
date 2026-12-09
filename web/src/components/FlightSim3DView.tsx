import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// @ts-ignore
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import * as THREE from 'three';
import { ArrowLeft, Compass, Eye, Globe, Layers, Plane } from 'lucide-react';
import { AircraftEnrichedDetails, AircraftTelemetry } from '../../../shared/types';
import { buildGreatCircleArc } from '../../../shared/radioMath';
import { ThemeTokens, UiTheme } from '../theme';

interface Props {
  aircraft: AircraftTelemetry[];
  selectedHex: string | null;
  selectedDetails: AircraftEnrichedDetails | null;
  theme: ThemeTokens;
  uiTheme: UiTheme;
  onSelectAircraft: (hex: string) => void;
  onBackToMap: () => void;
}

type SimCameraMode = 'chase' | 'cockpit' | 'orbit';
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
    { id: 'esri-imagery-layer', type: 'raster', source: 'esri-imagery' },
    { id: 'esri-labels-layer', type: 'raster', source: 'esri-labels', paint: { 'raster-opacity': 0.85 } }
  ]
};

function buildJetModel(): THREE.Group {
  const jet = new THREE.Group();

  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.25, roughness: 0.35 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x1a73e8, metalness: 0.2, roughness: 0.4 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.3 });
  const wingMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.3, roughness: 0.4 });

  // Fuselagem alinhada ao longo do eixo +Y (Norte em coordenadas locais MapLibre)
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.05, 13, 16), whiteMat);
  jet.add(fuselage);

  // Nariz cónico (+Y)
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3.6, 16), whiteMat);
  nose.position.set(0, 8.3, 0);
  jet.add(nose);

  // Vidro do cockpit
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.4, 0.85), darkMat);
  cockpit.position.set(0, 7.2, 0.72);
  jet.add(cockpit);

  // Cone de cauda (-Y)
  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.05, 3.4, 16), whiteMat);
  tailCone.rotation.z = Math.PI;
  tailCone.position.set(0, -8.2, 0.15);
  jet.add(tailCone);

  // Asas principais em flecha (eixo X)
  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.5, 0.28), wingMat);
  leftWing.position.set(-4.3, 0.2, -0.1);
  leftWing.rotation.z = 0.28;
  jet.add(leftWing);

  const rightWing = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.5, 0.28), wingMat);
  rightWing.position.set(4.3, 0.2, -0.1);
  rightWing.rotation.z = -0.28;
  jet.add(rightWing);

  // Motores sob as asas
  [-3.1, 3.1].forEach((xPos) => {
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.48, 2.5, 12), darkMat);
    engine.position.set(xPos, 0.6, -0.65);
    jet.add(engine);
  });

  // Estabilizador horizontal
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.35, 0.2), wingMat);
  hStab.position.set(0, -7.2, 0.35);
  jet.add(hStab);

  // Estabilizador vertical (eixo +Z = altitude)
  const vStab = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.3, 3.1), accentMat);
  vStab.position.set(0, -7.1, 1.8);
  vStab.rotation.x = -0.24;
  jet.add(vStab);

  // Luzes de navegação (Bombordo vermelho / Estibordo verde)
  const portLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff3b30 })
  );
  portLight.position.set(-8.2, -0.9, 0.05);
  jet.add(portLight);

  const stbdLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x34c759 })
  );
  stbdLight.position.set(8.2, -0.9, 0.05);
  jet.add(stbdLight);

  return jet;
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
  const styleInitializedRef = useRef(false);

  const [cameraMode, setCameraMode] = useState<SimCameraMode>('chase');
  const [mapStyle, setMapStyle] = useState<SimMapStyle>('satellite');
  const cameraModeRef = useRef<SimCameraMode>('chase');
  cameraModeRef.current = cameraMode;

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

  // Estado live para interpolação suave 60 FPS do modelo e da câmara
  const simStateRef = useRef<{
    lat: number;
    lon: number;
    altM: number;
    track: number;
    speedKt: number;
    vertRate: number;
    updatedAt: number;
  }>({
    lat: activeAc?.lat ?? 41.1785,
    lon: activeAc?.lon ?? -8.608,
    altM: Math.max(80, (activeAc?.altitude ?? 10000) * 0.3048),
    track: activeAc?.track ?? 0,
    speedKt: activeAc?.speed ?? 0,
    vertRate: activeAc?.vert_rate ?? 0,
    updatedAt: Date.now()
  });

  useEffect(() => {
    if (!activeAc || typeof activeAc.lat !== 'number' || typeof activeAc.lon !== 'number') return;
    simStateRef.current = {
      lat: activeAc.lat,
      lon: activeAc.lon,
      altM: Math.max(60, (activeAc.altitude ?? 10000) * 0.3048),
      track: typeof activeAc.track === 'number' ? activeAc.track : simStateRef.current.track,
      speedKt: typeof activeAc.speed === 'number' ? activeAc.speed : 0,
      vertRate: typeof activeAc.vert_rate === 'number' ? activeAc.vert_rate : 0,
      updatedAt: Date.now()
    };
  }, [activeAc?.hex, activeAc?.lat, activeAc?.lon, activeAc?.altitude, activeAc?.track, activeAc?.speed, activeAc?.vert_rate]);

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
      sFlown?.setData({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: flown }
      });
      sRemain?.setData({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: remain }
      });
      sTrail?.setData({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: trail }
      });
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

    const initPose = getInterpolatedPose();
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: SATELLITE_STYLE,
      center: [initPose.lon, initPose.lat],
      zoom: initPose.altM > 5000 ? 11.2 : 13.0,
      pitch: 68,
      bearing: initPose.track,
      maxPitch: 85,
      antialias: true
    } as any);
    mapRef.current = map;

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');

    // Cena Three.js dentro do CustomLayerInterface do MapLibre v6
    let threeCamera: THREE.Camera;
    let threeScene: THREE.Scene;
    let threeRenderer: THREE.WebGLRenderer;
    let jetMesh: THREE.Group;
    let dropLine: THREE.Line;
    let groundRing: THREE.Mesh;

    const custom3DLayer: maplibregl.CustomLayerInterface = {
      id: 'staer-3d-aircraft',
      type: 'custom',
      renderingMode: '3d',
      onAdd(_map, gl) {
        threeCamera = new THREE.Camera();
        threeScene = new THREE.Scene();

        threeScene.add(new THREE.AmbientLight(0xffffff, 0.95));
        const sun = new THREE.DirectionalLight(0xfffbeb, 1.35);
        sun.position.set(120, -80, 220);
        threeScene.add(sun);

        jetMesh = buildJetModel();
        threeScene.add(jetMesh);

        const lineGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, 0, -1)
        ]);
        dropLine = new THREE.Line(
          lineGeo,
          new THREE.LineBasicMaterial({ color: 0xfbbc04, transparent: true, opacity: 0.8 })
        );
        threeScene.add(dropLine);

        groundRing = new THREE.Mesh(
          new THREE.RingGeometry(2.0, 3.0, 28),
          new THREE.MeshBasicMaterial({ color: 0xfbbc04, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
        );
        threeScene.add(groundRing);

        threeRenderer = new THREE.WebGLRenderer({
          canvas: _map.getCanvas(),
          context: gl,
          antialias: true
        });
        threeRenderer.autoClear = false;
      },
      render(_gl, options) {
        if (!threeRenderer || !threeScene || !threeCamera || !jetMesh) return;
        const isCockpit = cameraModeRef.current === 'cockpit';
        jetMesh.visible = !isCockpit;
        dropLine.visible = !isCockpit;
        groundRing.visible = !isCockpit;

        const pose = getInterpolatedPose();
        const origin = maplibregl.MercatorCoordinate.fromLngLat([pose.lon, pose.lat], pose.altM);
        const meterUnit = origin.meterInMercatorCoordinateUnits();
        // Escala proporcional e realista face às pistas, relevo e mapa ao redor
        const currentZoom = map.getZoom();
        const visualMetersPerModelUnit = Math.max(1.5, Math.min(20, 320 / Math.pow(2, currentZoom - 8)));
        const modelScale = meterUnit * visualMetersPerModelUnit;

        const pitchAngle = Math.max(-0.26, Math.min(0.26, (pose.vertRate / 3500) * 0.22));
        jetMesh.rotation.set(pitchAngle, 0, (-pose.track * Math.PI) / 180, 'ZYX');

        // Atualiza linha vertical até ao solo real (0 m em coordenadas locais)
        const groundDropLocalUnits = -pose.altM / visualMetersPerModelUnit;
        const posAttr = dropLine.geometry.getAttribute('position') as THREE.BufferAttribute;
        posAttr.setXYZ(0, 0, 0, 0);
        posAttr.setXYZ(1, 0, 0, groundDropLocalUnits);
        posAttr.needsUpdate = true;
        groundRing.position.set(0, 0, groundDropLocalUnits + 0.05);

        const m = new THREE.Matrix4().fromArray(options.defaultProjectionData.mainMatrix as any);
        const l = new THREE.Matrix4()
          .makeTranslation(origin.x, origin.y, origin.z)
          .scale(new THREE.Vector3(modelScale, -modelScale, modelScale));

        threeCamera.projectionMatrix = m.multiply(l);
        threeRenderer.resetState();
        threeRenderer.render(threeScene, threeCamera);
        map.triggerRepaint();
      }
    };

    const install3DLayers = () => {
      styleReadyRef.current = true;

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
      } catch {}

      try {
        (map as any).setSky?.(
          uiTheme === 'dark'
            ? {
                'sky-color': '#0b1220',
                'horizon-color': '#1e293b',
                'fog-color': '#111827',
                'sky-horizon-blend': 0.55
              }
            : {
                'sky-color': '#60a5fa',
                'horizon-color': '#dbeafe',
                'fog-color': '#e0f2fe',
                'sky-horizon-blend': 0.5
              }
        );
      } catch {}

      // Garante edifícios 3D visíveis se o estilo vetorial OpenFreeMap tiver layer 'building'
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
              'fill-extrusion-opacity': 0.8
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

      if (!map.getLayer('staer-3d-aircraft')) {
        map.addLayer(custom3DLayer);
      }
    };

    map.on('style.load', install3DLayers);

    let rafId = 0;
    const tickCamera = () => {
      rafId = requestAnimationFrame(tickCamera);
      const mode = cameraModeRef.current;
      if (mode === 'orbit') return;

      const pose = getInterpolatedPose();
      let targetLon = pose.lon;
      let targetLat = pose.lat;
      let pitch = 68;
      let zoom = pose.altM > 6500 ? 11.1 : pose.altM > 2000 ? 12.1 : 13.4;

      if (mode === 'cockpit') {
        const rad = (pose.track * Math.PI) / 180;
        const aheadKm = 1.6;
        targetLat += (aheadKm / 111.32) * Math.cos(rad);
        targetLon += (aheadKm / (111.32 * Math.max(0.2, Math.cos((pose.lat * Math.PI) / 180)))) * Math.sin(rad);
        pitch = 80;
        zoom = pose.altM > 6500 ? 11.6 : 13.8;
      }

      try {
        map.jumpTo({
          center: [targetLon, targetLat],
          elevation: pose.altM,
          bearing: pose.track,
          pitch,
          zoom
        });
      } catch {}
    };
    rafId = requestAnimationFrame(tickCamera);

    return () => {
      cancelAnimationFrame(rafId);
      styleReadyRef.current = false;
      try {
        map.remove();
      } catch {}
      mapRef.current = null;
    };
  }, []);

  // Alterna entre Satélite 3D (Esri) e Mapa Urbano 3D (OpenFreeMap Liberty)
  useEffect(() => {
    if (!styleInitializedRef.current) {
      styleInitializedRef.current = true;
      return;
    }
    const map = mapRef.current;
    if (!map) return;
    styleReadyRef.current = false;
    map.setStyle(mapStyle === 'satellite' ? SATELLITE_STYLE : 'https://tiles.openfreemap.org/styles/liberty');
  }, [mapStyle]);

  const flightChoices = aircraft
    .filter((a) => typeof a.lat === 'number' && typeof a.lon === 'number')
    .sort((a, b) => (b.source === 'rx_dee' ? 1 : 0) - (a.source === 'rx_dee' ? 1 : 0) || (b.altitude ?? 0) - (a.altitude ?? 0))
    .slice(0, 60);

  const origCode = selectedDetails?.route?.origin?.iata || selectedDetails?.route?.origin?.icao || null;
  const destCode = selectedDetails?.route?.destination?.iata || selectedDetails?.route?.destination?.icao || null;
  const altFt = typeof activeAc?.altitude === 'number' ? activeAc.altitude : null;
  const altM = altFt !== null ? Math.round(altFt * 0.3048) : null;
  const spdKt = typeof activeAc?.speed === 'number' ? activeAc.speed : null;

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', backgroundColor: '#0b1220' }}>
      <div ref={containerRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />

      {/* BARRA SUPERIOR DO SIMULADOR 3D */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          left: 12,
          right: 12,
          zIndex: 20,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
          pointerEvents: 'none'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, pointerEvents: 'auto', flexWrap: 'wrap' }}>
          <button
            onClick={onBackToMap}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '7px 12px',
              borderRadius: 8,
              border: `1px solid ${theme.border}`,
              backgroundColor: theme.bgSurface,
              color: theme.textPrimary,
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
              boxShadow: theme.shadow
            }}
          >
            <ArrowLeft size={14} /> Voltar ao Mapa
          </button>

          <select
            id="staer-sim3d-flight"
            name="sim3dFlight"
            aria-label="Selecionar voo para simulação 3D"
            value={activeAc?.hex || ''}
            onChange={(e) => e.target.value && onSelectAircraft(e.target.value)}
            style={{
              padding: '7px 10px',
              borderRadius: 8,
              border: `1px solid ${theme.border}`,
              backgroundColor: theme.bgSurface,
              color: theme.textPrimary,
              fontSize: '0.78rem',
              fontWeight: 600,
              boxShadow: theme.shadow,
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
              padding: 3,
              gap: 3,
              boxShadow: theme.shadow
            }}
          >
            {(
              [
                { id: 'chase', label: 'Perseguição', icon: <Plane size={13} /> },
                { id: 'cockpit', label: 'Cockpit', icon: <Eye size={13} /> },
                { id: 'orbit', label: 'Órbita Livre', icon: <Compass size={13} /> }
              ] as Array<{ id: SimCameraMode; label: string; icon: JSX.Element }>
            ).map((m) => (
              <button
                key={m.id}
                onClick={() => setCameraMode(m.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  border: 'none',
                  borderRadius: 6,
                  padding: '5px 10px',
                  fontSize: '0.74rem',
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
              gap: 6,
              padding: '7px 12px',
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
            {mapStyle === 'satellite' ? <Globe size={14} color={theme.accent} /> : <Layers size={14} color={theme.accent} />}
            {mapStyle === 'satellite' ? 'Satélite 3D (Esri)' : 'Edifícios 3D (Mapa)'}
          </button>
        </div>
      </div>

      {/* INSTRUMENTOS DE SIMULAÇÃO INFERIORES (COM FOLGA SEGURA PARA NÃO CORTAR) */}
      {activeAc && (
        <div
          style={{
            position: 'absolute',
            bottom: 20,
            left: 14,
            right: 60,
            maxWidth: 740,
            margin: '0 auto',
            zIndex: 20,
            backgroundColor: theme.bgSurface,
            border: `1px solid ${theme.border}`,
            borderRadius: 12,
            padding: '10px 14px',
            boxShadow: theme.shadow,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
            gap: 8
          }}
        >
          <div>
            <div style={{ fontSize: '0.68rem', color: theme.textMuted, fontWeight: 600 }}>Aeronave / Rota</div>
            <div style={{ fontSize: '0.96rem', fontWeight: 700, color: theme.textPrimary }}>
              {activeAc.callsign || activeAc.hex.toUpperCase()}
              {activeAc.type_code ? ` · ${activeAc.type_code}` : ''}
            </div>
            <div style={{ fontSize: '0.72rem', color: theme.accent, fontWeight: 600 }}>
              {origCode && destCode ? `${origCode} → ${destCode}` : activeAc.registration || activeAc.hex.toUpperCase()}
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.68rem', color: theme.textMuted, fontWeight: 600 }}>Altitude Real</div>
            <div style={{ fontSize: '0.96rem', fontWeight: 700, color: theme.textPrimary, fontVariantNumeric: 'tabular-nums' }}>
              {altFt !== null ? `${altFt.toLocaleString()} ft` : '—'}
            </div>
            <div style={{ fontSize: '0.7rem', color: theme.textSecondary, fontVariantNumeric: 'tabular-nums' }}>
              {altM !== null ? `${altM.toLocaleString()} m` : '—'}
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.68rem', color: theme.textMuted, fontWeight: 600 }}>Velocidade / Rumo</div>
            <div style={{ fontSize: '0.96rem', fontWeight: 700, color: theme.textPrimary, fontVariantNumeric: 'tabular-nums' }}>
              {spdKt !== null ? `${spdKt} kt` : '—'}
            </div>
            <div style={{ fontSize: '0.7rem', color: theme.textSecondary, fontVariantNumeric: 'tabular-nums' }}>
              {spdKt !== null ? `${Math.round(spdKt * 1.852)} km/h` : '—'} ·{' '}
              {typeof activeAc.track === 'number' ? `${activeAc.track}°` : '—'}
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.68rem', color: theme.textMuted, fontWeight: 600 }}>Vertical / Ligação</div>
            <div
              style={{
                fontSize: '0.92rem',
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
            <div style={{ fontSize: '0.7rem', color: theme.textSecondary, fontVariantNumeric: 'tabular-nums' }}>
              {activeAc.distance_km ? `DEE ${activeAc.distance_km.toFixed(1)} km (${activeAc.rssi} dB)` : activeAc.source?.toUpperCase() || 'LIVE'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
