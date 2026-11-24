import { useEffect, useRef } from 'react';
import * as THREE from 'three';
// @ts-ignore
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
import { AircraftTelemetry } from '../../../shared/types';
import { STATION_COORDINATES } from '../../../shared/radioMath';

interface Props {
  aircraft: AircraftTelemetry[];
}

export default function ThreeRadarScope({ aircraft }: Props): JSX.Element {
  const mountRef = useRef<HTMLDivElement>(null);
  const aircraftGroupRef = useRef<THREE.Group>(new THREE.Group());

  useEffect(() => {
    if (!mountRef.current) return;

    const width = mountRef.current.clientWidth || window.innerWidth;
    const height = mountRef.current.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0b0f19, 0.003);

    const camera = new THREE.PerspectiveCamera(55, width / height, 1, 2000);
    camera.position.set(0, 160, 220);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    mountRef.current.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;

    // Luzes
    scene.add(new THREE.AmbientLight(0xffffff, 0.7));
    const dir = new THREE.DirectionalLight(0x38bdf8, 1.2);
    dir.position.set(100, 200, 100);
    scene.add(dir);

    // Grelha Polar e Feixe de Varrimento (1090 MHz)
    const grid = new THREE.PolarGridHelper(200, 16, 8, 64, 0x0284c7, 0x1e293b);
    scene.add(grid);

    const beamGeo = new THREE.ConeGeometry(200, 0.2, 32, 1, false, 0, Math.PI / 6);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.15, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.rotation.x = -Math.PI / 2;
    scene.add(beam);

    scene.add(aircraftGroupRef.current);

    let reqId: number;
    const animate = () => {
      reqId = requestAnimationFrame(animate);
      beam.rotation.z -= 0.02;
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
      try {
        renderer.dispose();
      } catch (_) {}
      if (mountRef.current) {
        mountRef.current.innerHTML = '';
      }
    };
  }, []);

  // Atualização das aeronaves no espaço 3D (ENU) com validação de coordenadas
  useEffect(() => {
    const group = aircraftGroupRef.current;
    group.clear();

    (aircraft || []).forEach((ac) => {
      if (
        !ac ||
        typeof ac.lat !== 'number' ||
        typeof ac.lon !== 'number' ||
        isNaN(ac.lat) ||
        isNaN(ac.lon)
      ) {
        return;
      }

      const dx = (ac.lon - STATION_COORDINATES.lon) * 111.32 * Math.cos(STATION_COORDINATES.lat * (Math.PI / 180)) * 1.5;
      const dz = -(ac.lat - STATION_COORDINATES.lat) * 110.57 * 1.5;
      const dy = (((ac.altitude ?? 10000) || 10000) / 40000) * 40 + 5;

      const acMesh = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.ConeGeometry(1.2, 6, 8),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8 })
      );
      body.rotation.x = Math.PI / 2;
      acMesh.add(body);

      const wings = new THREE.Mesh(
        new THREE.BoxGeometry(8, 0.2, 2),
        new THREE.MeshStandardMaterial({ color: 0x0284c7 })
      );
      acMesh.add(wings);

      acMesh.position.set(dx, dy, dz);
      if (typeof ac.track === 'number' && !isNaN(ac.track)) {
        acMesh.rotation.y = -ac.track * (Math.PI / 180);
      }

      group.add(acMesh);
    });
  }, [aircraft]);

  return (
    <div
      ref={mountRef}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100%',
        height: '100%',
        zIndex: 1,
        backgroundColor: '#0b0f19'
      }}
    />
  );
}
