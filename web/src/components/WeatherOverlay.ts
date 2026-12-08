import L from 'leaflet';
import { WeatherGridResponse, WeatherLayerMode } from '../../../shared/types';

interface WindParticle {
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function interpolateColor(stops: Array<[number, [number, number, number]]>, value: number): [number, number, number] {
  if (value <= stops[0][0]) return stops[0][1];
  for (let i = 0; i < stops.length - 1; i++) {
    const [v1, c1] = stops[i];
    const [v2, c2] = stops[i + 1];
    if (value <= v2) {
      const t = (value - v1) / Math.max(0.0001, v2 - v1);
      return [
        Math.round(lerp(c1[0], c2[0], t)),
        Math.round(lerp(c1[1], c2[1], t)),
        Math.round(lerp(c1[2], c2[2], t))
      ];
    }
  }
  return stops[stops.length - 1][1];
}

const TEMP_STOPS: Array<[number, [number, number, number]]> = [
  [-10, [37, 99, 235]],
  [0, [6, 182, 212]],
  [12, [34, 197, 94]],
  [22, [234, 179, 8]],
  [35, [239, 68, 68]]
];

const HUMIDITY_STOPS: Array<[number, [number, number, number]]> = [
  [20, [245, 158, 11]],
  [45, [16, 185, 129]],
  [70, [14, 165, 233]],
  [95, [99, 102, 241]]
];

const WIND_STOPS: Array<[number, [number, number, number]]> = [
  [0, [30, 58, 138]],
  [20, [14, 165, 233]],
  [45, [16, 185, 129]],
  [75, [245, 158, 11]],
  [110, [239, 68, 68]]
];

export class WeatherCanvasController {
  private map: L.Map;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private mode: WeatherLayerMode = 'none';
  private grid: WeatherGridResponse | null = null;
  private animId: number | null = null;
  private particles: WindParticle[] = [];
  private reducedMotion: boolean;

  constructor(map: L.Map) {
    this.map = map;
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.canvas = document.createElement('canvas');
    this.canvas.style.position = 'absolute';
    this.canvas.style.top = '0';
    this.canvas.style.left = '0';
    this.canvas.style.pointerEvents = 'none';
    this.canvas.style.zIndex = '250';

    const container = map.getContainer();
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;

    this.resizeCanvas();
    this.map.on('moveend zoomend resize', this.handleMapChange);
    this.map.on('move', this.handleMapMove);
  }

  private resizeCanvas = () => {
    const size = this.map.getSize();
    if (this.canvas.width !== size.x || this.canvas.height !== size.y) {
      this.canvas.width = size.x;
      this.canvas.height = size.y;
    }
  };

  private handleMapMove = () => {
    if (this.mode === 'wind') {
      // Limpa partículas durante movimento rápido para evitar rasto distorcido
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    } else if (this.mode !== 'none') {
      this.renderStaticField();
    }
  };

  private handleMapChange = () => {
    this.resizeCanvas();
    if (this.mode === 'none') {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      return;
    }
    if (this.mode === 'wind') {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.initParticles();
    } else {
      this.renderStaticField();
    }
  };

  public update(mode: WeatherLayerMode, grid: WeatherGridResponse | null) {
    this.mode = mode;
    this.grid = grid;
    this.stopAnimation();
    this.resizeCanvas();
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    if (mode === 'none' || !grid || !grid.points.length) {
      return;
    }

    if (mode === 'wind') {
      if (this.reducedMotion) {
        this.renderWindVectorsStatic();
      } else {
        this.initParticles();
        this.startWindAnimation();
      }
    } else {
      this.renderStaticField();
    }
  }

  /** Interpolação bilinear rápida na grelha Open-Meteo (lat, lon) */
  private sampleGrid(lat: number, lon: number) {
    if (!this.grid || this.grid.points.length === 0) return null;
    const { rows, cols, south, north, west, east, points } = this.grid;

    const rFloat = ((lat - south) / Math.max(0.0001, north - south)) * (rows - 1);
    const cFloat = ((lon - west) / Math.max(0.0001, east - west)) * (cols - 1);

    const r0 = Math.max(0, Math.min(rows - 2, Math.floor(rFloat)));
    const c0 = Math.max(0, Math.min(cols - 2, Math.floor(cFloat)));
    const rt = Math.max(0, Math.min(1, rFloat - r0));
    const ct = Math.max(0, Math.min(1, cFloat - c0));

    const p00 = points[r0 * cols + c0];
    const p01 = points[r0 * cols + (c0 + 1)];
    const p10 = points[(r0 + 1) * cols + c0];
    const p11 = points[(r0 + 1) * cols + (c0 + 1)];
    if (!p00 || !p01 || !p10 || !p11) return null;

    const bilerp = (k: 'temp_c' | 'humidity_pct' | 'wind_speed_kmh') =>
      lerp(lerp(p00[k], p01[k], ct), lerp(p10[k], p11[k], ct), rt);

    // Interpolação vetorial do vento para evitar salto angular 359° -> 0°
    const toVec = (pt: typeof p00) => {
      const rad = (pt.wind_dir_deg * Math.PI) / 180;
      return {
        vx: -pt.wind_speed_kmh * Math.sin(rad),
        vy: pt.wind_speed_kmh * Math.cos(rad)
      };
    };
    const v00 = toVec(p00);
    const v01 = toVec(p01);
    const v10 = toVec(p10);
    const v11 = toVec(p11);

    return {
      temp_c: bilerp('temp_c'),
      humidity_pct: bilerp('humidity_pct'),
      wind_speed_kmh: bilerp('wind_speed_kmh'),
      vx: lerp(lerp(v00.vx, v01.vx, ct), lerp(v10.vx, v11.vx, ct), rt),
      vy: lerp(lerp(v00.vy, v01.vy, ct), lerp(v10.vy, v11.vy, ct), rt)
    };
  }

  private renderStaticField() {
    if (!this.grid) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.ctx.clearRect(0, 0, w, h);

    // Renderiza campo contínuo suave por blocos de 10px para manter 60fps
    const step = 10;
    const stops = this.mode === 'temperature' ? TEMP_STOPS : HUMIDITY_STOPS;

    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const latLng = this.map.containerPointToLatLng(L.point(x + step / 2, y + step / 2));
        const val = this.sampleGrid(latLng.lat, latLng.lng);
        if (!val) continue;

        const metric = this.mode === 'temperature' ? val.temp_c : val.humidity_pct;
        const [r, g, b] = interpolateColor(stops, metric);
        this.ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.24)`;
        this.ctx.fillRect(x, y, step, step);
      }
    }

    // Desenha etiquetas discretas nos nós internos da grelha
    this.ctx.font = '600 10px Satoshi, system-ui, sans-serif';
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';

    for (let r = 1; r < this.grid.rows - 1; r++) {
      for (let c = 1; c < this.grid.cols - 1; c++) {
        const pt = this.grid.points[r * this.grid.cols + c];
        if (!pt) continue;
        const cp = this.map.latLngToContainerPoint([pt.lat, pt.lon]);
        if (cp.x < 40 || cp.x > w - 40 || cp.y < 75 || cp.y > h - 75) continue;

        const text = this.mode === 'temperature' ? `${Math.round(pt.temp_c)}°C` : `${Math.round(pt.humidity_pct)}%`;
        const rx = cp.x - 19;
        const ry = cp.y - 9;
        const rw = 38;
        const rh = 18;
        const rad = 5;
        this.ctx.fillStyle = 'rgba(9, 12, 21, 0.72)';
        this.ctx.beginPath();
        this.ctx.moveTo(rx + rad, ry);
        this.ctx.lineTo(rx + rw - rad, ry);
        this.ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rad);
        this.ctx.lineTo(rx + rw, ry + rh - rad);
        this.ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rad, ry + rh);
        this.ctx.lineTo(rx + rad, ry + rh);
        this.ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rad);
        this.ctx.lineTo(rx, ry + rad);
        this.ctx.quadraticCurveTo(rx, ry, rx + rad, ry);
        this.ctx.closePath();
        this.ctx.fill();

        this.ctx.fillStyle = '#f4f4f6';
        this.ctx.fillText(text, cp.x, cp.y);
      }
    }
  }

  private renderWindVectorsStatic() {
    if (!this.grid) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.ctx.clearRect(0, 0, w, h);

    for (const pt of this.grid.points) {
      const cp = this.map.latLngToContainerPoint([pt.lat, pt.lon]);
      if (cp.x < 30 || cp.x > w - 30 || cp.y < 75 || cp.y > h - 75) continue;

      const rad = (pt.wind_dir_deg * Math.PI) / 180;
      const dx = -Math.sin(rad) * 16;
      const dy = Math.cos(rad) * 16;
      const [r, g, b] = interpolateColor(WIND_STOPS, pt.wind_speed_kmh);

      this.ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
      this.ctx.lineWidth = 2;
      this.ctx.beginPath();
      this.ctx.moveTo(cp.x - dx * 0.5, cp.y - dy * 0.5);
      this.ctx.lineTo(cp.x + dx * 0.5, cp.y + dy * 0.5);
      this.ctx.stroke();

      this.ctx.fillStyle = '#f4f4f6';
      this.ctx.font = '600 9px Satoshi, system-ui, sans-serif';
      this.ctx.fillText(`${Math.round(pt.wind_speed_kmh)}`, cp.x, cp.y + 13);
    }
  }

  private initParticles() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.particles = Array.from({ length: 240 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      age: Math.floor(Math.random() * 60),
      maxAge: 45 + Math.floor(Math.random() * 55)
    }));
  }

  private startWindAnimation() {
    const tick = () => {
      if (this.mode !== 'wind' || !this.grid) return;
      const w = this.canvas.width;
      const h = this.canvas.height;

      // Desvanece suavemente o rasto anterior sem apagar o mapa abaixo
      this.ctx.globalCompositeOperation = 'destination-in';
      this.ctx.fillStyle = 'rgba(0, 0, 0, 0.88)';
      this.ctx.fillRect(0, 0, w, h);
      this.ctx.globalCompositeOperation = 'source-over';

      this.ctx.lineWidth = 1.6;
      for (const p of this.particles) {
        if (p.age >= p.maxAge || p.x < 0 || p.x > w || p.y < 0 || p.y > h) {
          p.x = Math.random() * w;
          p.y = Math.random() * h;
          p.age = 0;
        }

        const latLng = this.map.containerPointToLatLng(L.point(p.x, p.y));
        const val = this.sampleGrid(latLng.lat, latLng.lng);
        if (!val) {
          p.age++;
          continue;
        }

        const speedScale = 0.08;
        const nextX = p.x + val.vx * speedScale;
        const nextY = p.y + val.vy * speedScale;

        const [r, g, b] = interpolateColor(WIND_STOPS, val.wind_speed_kmh);
        this.ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.82)`;
        this.ctx.beginPath();
        this.ctx.moveTo(p.x, p.y);
        this.ctx.lineTo(nextX, nextY);
        this.ctx.stroke();

        p.x = nextX;
        p.y = nextY;
        p.age++;
      }

      this.animId = requestAnimationFrame(tick);
    };

    this.animId = requestAnimationFrame(tick);
  }

  private stopAnimation() {
    if (this.animId !== null) {
      cancelAnimationFrame(this.animId);
      this.animId = null;
    }
  }

  public destroy() {
    this.stopAnimation();
    this.map.off('moveend zoomend resize', this.handleMapChange);
    this.map.off('move', this.handleMapMove);
    if (this.canvas.parentElement) {
      this.canvas.parentElement.removeChild(this.canvas);
    }
  }
}
