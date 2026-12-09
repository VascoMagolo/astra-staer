import { useEffect, useRef } from 'react';
import * as THREE from 'three';
// @ts-ignore
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
import { AircraftTelemetry } from '../../../shared/types';
import { STATION_COORDINATES } from '../../../shared/radioMath';
import { UiTheme } from '../theme';

interface Props {
  aircraft: AircraftTelemetry[];
  selectedHex: string | null;
  theme: UiTheme;
  onSelectAircraft?: (hex: string) => void;
}

export default function ThreeRadarScope({ aircraft, selectedHex, theme, onSelectAircraft }: Props): JSX.Element {
  const mountRef = useRef<HTMLDivElement>(null);
  const aircraftGroupRef = useRef<THREE.Group>(new THREE.Group());
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const onSelectRef = useRef(onSelectAircraft);
  onSelectRef.current = onSelectAircraft;

  useEffect(() => {
    if (!mountRef.current) return;

    const width = mountRef.current.clientWidth || window.innerWidth;
    const height = mountRef.current.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(52, width / height, 1, 2000);
    camera.position.set(0, 150, 220);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    mountRef.current.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;

    scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const dir = new THREE.DirectionalLight(0x8ab4f8, 1.1);
    dir.position.set(100, 220, 100);
    scene.add(dir);

    // Grelha Polar + Farol da Antena DEE no centro (0,0,0)
    const grid = new THREE.PolarGridHelper(220, 16, 8, 64, 0x1a73e8, 0x2e3036);
    scene.add(grid);

    const towerBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 2.2, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0x34a853, emissive: 0x1e8e3e, emissiveIntensity: 0.4 })
    );
    towerBeacon.position.set(0, 3, 0);
    scene.add(towerBeacon);

    const beamGeo = new THREE.ConeGeometry(220, 0.2, 32, 1, false, 0, Math.PI / 7);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0x1a73e8, transparent: true, opacity: 0.14, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.rotation.x = -Math.PI / 2;
    scene.add(beam);

    // Pista LPPR (Francisco Sá Carneiro 17/35) em coordenadas ENU relativas ao DEE/ISEP
    const cosLat = Math.cos(STATION_COORDINATES.lat * (Math.PI / 180));
    const rwyX = (-8.6814 - STATION_COORDINATES.lon) * 111.32 * cosLat * 1.1;
    const rwyZ = -(41.2481 - STATION_COORDINATES.lat) * 110.57 * 1.1;
    const rwyMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 4.2),
      new THREE.MeshBasicMaterial({ color: 0xfbbc04, side: THREE.DoubleSide })
    );
    rwyMesh.rotation.x = -Math.PI / 2;
    rwyMesh.rotation.z = (170 * Math.PI) / 180;
    rwyMesh.position.set(rwyX, 0.25, rwyZ);
    scene.add(rwyMesh);

    scene.add(aircraftGroupRef.current);

    // Raycaster para selecionar aeronaves clicando diretamente no 3D
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handlePointerDown = (ev: MouseEvent) => {
      if (!mountRef.current || !cameraRef.current) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, cameraRef.current);
      const hits = raycaster.intersectObjects(aircraftGroupRef.current.children, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && !obj.userData?.hex) obj = obj.parent;
        if (obj?.userData?.hex) {
          onSelectRef.current?.(obj.userData.hex);
        }
      }
    };
    renderer.domElement.addEventListener('click', handlePointerDown);

    let reqId: number;
    const animate = () => {
      reqId = requestAnimationFrame(animate);
      beam.rotation.z -= 0.015;
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!mountRef.current) return;
      const w = mountRef.current.clientWidth;
      const h = mountRef.current.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(reqId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('click', handlePointerDown);
      try {
        renderer.dispose();
      } catch (_) {}
      if (mountRef.current) mountRef.current.innerHTML = '';
    };
  }, []);

  // Fundo adaptado ao Tema Claro / Escuro
  useEffect(() => {
    if (!sceneRef.current) return;
    const bgHex = theme === 'light' ? 0xe8eaed : 0x0f0f0f;
    sceneRef.current.background = new THREE.Color(bgHex);
    sceneRef.current.fog = new THREE.FogExp2(bgHex, 0.0022);
  }, [theme]);

  // Atualização de Aeronaves + Linhas Verticais ao Solo (Drop-lines)
  useEffect(() => {
    const group = aircraftGroupRef.current;
    group.clear();

    // Limita às ~180 aeronaves mais próximas da antena DEE para nitidez em 3D
    const localList = (aircraft || [])
      .filter((ac) => ac && typeof ac.lat === 'number' && typeof ac.lon === 'number')
      .slice(0, 200);

    const makeTextSprite = (label: string, bg: string) => {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 64;
      const ctx2 = canvas.getContext('2d');
      if (ctx2) {
        ctx2.fillStyle = bg;
        ctx2.fillRect(8, 8, 240, 48);
        ctx2.font = 'bold 24px monospace';
        ctx2.fillStyle = '#ffffff';
        ctx2.textAlign = 'center';
        ctx2.textBaseline = 'middle';
        ctx2.fillText(label, 128, 33);
      }
      const tex = new THREE.CanvasTexture(canvas);
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
      const sp = new THREE.Sprite(mat);
      sp.scale.set(20, 5, 1);
      return sp;
    };

    localList.forEach((ac) => {
      const dx = (ac.lon! - STATION_COORDINATES.lon) * 111.32 * Math.cos(STATION_COORDINATES.lat * (Math.PI / 180)) * 1.1;
      const dz = -(ac.lat! - STATION_COORDINATES.lat) * 110.57 * 1.1;
      const dy = (((ac.altitude ?? 10000) || 10000) / 40000) * 42 + 4;

      if (Math.hypot(dx, dz) > 350) return;

      const isSelected = ac.hex === selectedHex;
      const isEmergency = Boolean(ac.squawk && ['7700', '7600', '7500'].includes(ac.squawk));
      const color = isEmergency ? 0xea4335 : isSelected ? 0xfbbc04 : (ac.altitude ?? 0) < 10000 ? 0x34a853 : 0x1a73e8;

      const acMesh = new THREE.Group();
      acMesh.userData = { hex: ac.hex };

      const body = new THREE.Mesh(
        new THREE.ConeGeometry(1.3, 6, 8),
        new THREE.MeshStandardMaterial({ color })
      );
      body.rotation.x = Math.PI / 2;
      acMesh.add(body);

      const wings = new THREE.Mesh(
        new THREE.BoxGeometry(8.5, 0.25, 2),
        new THREE.MeshStandardMaterial({ color })
      );
      acMesh.add(wings);

      acMesh.position.set(dx, dy, dz);
      if (typeof ac.track === 'number') {
        acMesh.rotation.y = -ac.track * (Math.PI / 180);
      }
      group.add(acMesh);

      // Vetor de rumo/velocidade à frente da aeronave no espaço 3D
      if (typeof ac.track === 'number' && typeof ac.speed === 'number' && ac.speed > 50) {
        const rad = (ac.track * Math.PI) / 180;
        const vecLen = Math.min(22, Math.max(6, ac.speed / 28));
        const vecGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(dx, dy, dz),
          new THREE.Vector3(dx + Math.sin(rad) * vecLen, dy, dz - Math.cos(rad) * vecLen)
        ]);
        group.add(
          new THREE.Line(
            vecGeo,
            new THREE.LineBasicMaterial({ color, transparent: true, opacity: isSelected ? 0.95 : 0.48 })
          )
        );
      }

      // Etiqueta 3D para avião selecionado, emergência ou contactos diretos DEE
      if (isSelected || isEmergency || ac.source === 'rx_dee') {
        const altFl = typeof ac.altitude === 'number' ? `FL${Math.round(ac.altitude / 100)}` : '';
        const sp = makeTextSprite(
          `${ac.callsign || ac.hex.toUpperCase()} ${altFl}`.trim(),
          isEmergency ? 'rgba(234,67,53,0.9)' : isSelected ? 'rgba(245,158,11,0.9)' : 'rgba(26,115,232,0.82)'
        );
        sp.position.set(dx, dy + 6, dz);
        group.add(sp);
      }

      // Linha vertical de projeção no plano de radar (mostra altitude real no espaço 3D)
      const dropGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(dx, 0, dz),
        new THREE.Vector3(dx, dy, dz)
      ]);
      const dropLine = new THREE.Line(
        dropGeo,
        new THREE.LineBasicMaterial({ color, transparent: true, opacity: isSelected ? 0.85 : 0.32 })
      );
      group.add(dropLine);
    });
  }, [aircraft, selectedHex]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div ref={mountRef} style={{ width: '100%', height: '100%' }} />
      <div
        style={{
          position: 'absolute',
          top: 14,
          left: 14,
          backgroundColor: theme === 'light' ? 'rgba(255,255,255,0.9)' : 'rgba(24,25,28,0.9)',
          color: theme === 'light' ? '#202124' : '#f1f3f4',
          border: `1px solid ${theme === 'light' ? '#dadce0' : '#2e3036'}`,
          borderRadius: 8,
          padding: '8px 12px',
          fontSize: '0.76rem',
          pointerEvents: 'none'
        }}
      >
        <strong>Torre Radar 3D (ENU · DEE/ISEP)</strong> · Clique num avião 3D para inspecionar · Arraste para orbitar
      </div>
    </div>
  );
}
