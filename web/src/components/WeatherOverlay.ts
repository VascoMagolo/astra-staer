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
  [0, [56, 189, 248]],
  [20, [34, 211, 238]],
  [40, [34, 197, 94]],
  [65, [245, 158, 11]],
  [95, [239, 68, 68]]
];

export class WeatherCanvasController {
  private map: L.Map;
  private pane: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private mode: WeatherLayerMode = 'none';
  private grid: WeatherGridResponse | null = null;
  private animId: number | null = null;
  private particles: WindParticle[] = [];
  private reducedMotion: boolean;
  private offscreenCanvas: HTMLCanvasElement;
  private windLabelCanvas: HTMLCanvasElement;

  constructor(map: L.Map) {
    this.map = map;
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Pane próprio dentro do mapPane com zIndex 350:
    // Fica ACIMA das tiles do mapa (200) e ABAIXO das rotas (400) e aviões (600)!
    let pane = map.getPane('weatherPane');
    if (!pane) {
      pane = map.createPane('weatherPane');
    }
    pane.style.zIndex = '350';
    pane.style.pointerEvents = 'none';
    this.pane = pane;

    this.canvas = document.createElement('canvas');
    this.canvas.style.position = 'absolute';
    this.canvas.style.top = '0';
    this.canvas.style.left = '0';
    this.canvas.style.pointerEvents = 'none';
    this.pane.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;

    this.offscreenCanvas = document.createElement('canvas');
    this.windLabelCanvas = document.createElement('canvas');

    this.syncCanvasPositionAndSize();
    this.map.on('movestart zoomstart', this.handleMoveStart);
    this.map.on('moveend zoomend viewreset resize', this.handleMapChange);
  }

  private syncCanvasPositionAndSize = () => {
    const size = this.map.getSize();
    if (this.canvas.width !== size.x || this.canvas.height !== size.y) {
      this.canvas.width = size.x;
      this.canvas.height = size.y;
    }
    const topLeft = this.map.containerPointToLayerPoint([0, 0]);
    L.DomUtil.setPosition(this.canvas, topLeft);
  };

  private handleMoveStart = () => {
    if (this.mode === 'wind') {
      this.stopAnimation();
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  };

  private handleMapChange = () => {
    this.syncCanvasPositionAndSize();
    if (this.mode === 'none' || !this.grid || !this.grid.points.length) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      return;
    }
    if (this.mode === 'wind') {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      if (this.reducedMotion) {
        this.renderWindVectorsStatic();
      } else {
        this.buildWindLabelCache();
        this.initParticles();
        this.startWindAnimation();
      }
    } else {
      this.renderStaticField();
    }
  };

  public update(mode: WeatherLayerMode, grid: WeatherGridResponse | null) {
    this.mode = mode;
    this.grid = grid;
    this.stopAnimation();
    this.syncCanvasPositionAndSize();
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    if (mode === 'none' || !grid || !grid.points.length) {
      return;
    }

    if (mode === 'wind') {
      if (this.reducedMotion) {
        this.renderWindVectorsStatic();
      } else {
        this.buildWindLabelCache();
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

  /** Renderização térmica/humidade ultra-rápida via textura offscreen GPU-interpolada */
  private renderStaticField() {
    if (!this.grid) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.ctx.clearRect(0, 0, w, h);

    const { south, north, west, east } = this.grid;
    const texSize = 72;
    this.offscreenCanvas.width = texSize;
    this.offscreenCanvas.height = texSize;
    const octx = this.offscreenCanvas.getContext('2d')!;
    const img = octx.createImageData(texSize, texSize);
    const stops = this.mode === 'temperature' ? TEMP_STOPS : HUMIDITY_STOPS;

    for (let py = 0; py < texSize; py++) {
      // Norte no topo (py=0), Sul em baixo (py=texSize-1)
      const lat = north - (py / (texSize - 1)) * (north - south);
      for (let px = 0; px < texSize; px++) {
        const lon = west + (px / (texSize - 1)) * (east - west);
        const val = this.sampleGrid(lat, lon);
        if (!val) continue;
        const metric = this.mode === 'temperature' ? val.temp_c : val.humidity_pct;
        const [r, g, b] = interpolateColor(stops, metric);
        const idx = (py * texSize + px) * 4;
        img.data[idx] = r;
        img.data[idx + 1] = g;
        img.data[idx + 2] = b;
        img.data[idx + 3] = 105; // ~0.41 opacidade bem visível sobre o mapa escuro
      }
    }
    octx.putImageData(img, 0, 0);

    const nw = this.map.latLngToContainerPoint([north, west]);
    const se = this.map.latLngToContainerPoint([south, east]);
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.drawImage(this.offscreenCanvas, nw.x, nw.y, se.x - nw.x, se.y - nw.y);

    this.drawGridLabels(this.mode === 'temperature' ? 'temp' : 'humidity');
  }

  private drawGridLabels(kind: 'temp' | 'humidity' | 'wind') {
    if (!this.grid) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.ctx.font = '600 11px Satoshi, system-ui, sans-serif';
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';

    for (const pt of this.grid.points) {
      const cp = this.map.latLngToContainerPoint([pt.lat, pt.lon]);
      if (cp.x < 45 || cp.x > w - 45 || cp.y < 85 || cp.y > h - 75) continue;

      const text =
        kind === 'temp'
          ? `${Math.round(pt.temp_c)}°C`
          : kind === 'humidity'
          ? `${Math.round(pt.humidity_pct)}%`
          : `${Math.round(pt.wind_speed_kmh)} km/h`;

      const rw = kind === 'wind' ? 54 : 40;
      const rh = 19;
      const rx = cp.x - rw / 2;
      const ry = cp.y - rh / 2;
      const rad = 6;

      this.ctx.fillStyle = 'rgba(9, 12, 21, 0.78)';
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

      this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      this.ctx.lineWidth = 1;
      this.ctx.stroke();

      this.ctx.fillStyle = '#f4f4f6';
      this.ctx.fillText(text, cp.x, cp.y);
    }
  }

  private renderWindVectorsStatic() {
    if (!this.grid) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.ctx.clearRect(0, 0, w, h);

    for (const pt of this.grid.points) {
      const cp = this.map.latLngToContainerPoint([pt.lat, pt.lon]);
      if (cp.x < 30 || cp.x > w - 30 || cp.y < 85 || cp.y > h - 75) continue;

      const rad = (pt.wind_dir_deg * Math.PI) / 180;
      const dx = -Math.sin(rad) * 18;
      const dy = Math.cos(rad) * 18;
      const [r, g, b] = interpolateColor(WIND_STOPS, pt.wind_speed_kmh);

      this.ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
      this.ctx.lineWidth = 2.4;
      this.ctx.beginPath();
      this.ctx.moveTo(cp.x - dx * 0.5, cp.y - dy * 0.5);
      this.ctx.lineTo(cp.x + dx * 0.5, cp.y + dy * 0.5);
      this.ctx.stroke();
    }
    this.drawGridLabels('wind');
  }

  private buildWindLabelCache() {
    if (!this.grid) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.windLabelCanvas.width = w;
    this.windLabelCanvas.height = h;
    const lctx = this.windLabelCanvas.getContext('2d')!;
    lctx.clearRect(0, 0, w, h);
    lctx.font = '600 10px Inter, system-ui, sans-serif';
    lctx.textAlign = 'center';
    lctx.textBaseline = 'middle';

    for (const pt of this.grid.points) {
      const cp = this.map.latLngToContainerPoint([pt.lat, pt.lon]);
      if (cp.x < 45 || cp.x > w - 45 || cp.y < 85 || cp.y > h - 75) continue;

      const rad = (pt.wind_dir_deg * Math.PI) / 180;
      const ux = -Math.sin(rad);
      const uy = Math.cos(rad);
      const [r, g, b] = interpolateColor(WIND_STOPS, pt.wind_speed_kmh);

      lctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
      lctx.lineWidth = 2;
      lctx.beginPath();
      lctx.moveTo(cp.x - ux * 9, cp.y - uy * 9 - 10);
      lctx.lineTo(cp.x + ux * 9, cp.y + uy * 9 - 10);
      lctx.stroke();

      lctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      lctx.beginPath();
      lctx.arc(cp.x + ux * 9, cp.y + uy * 9 - 10, 2.5, 0, Math.PI * 2);
      lctx.fill();

      const label = `${Math.round(pt.wind_speed_kmh)} km/h`;
      lctx.fillStyle = 'rgba(15, 15, 15, 0.78)';
      lctx.fillRect(cp.x - 24, cp.y + 3, 48, 16);
      lctx.fillStyle = '#f1f3f4';
      lctx.fillText(label, cp.x, cp.y + 11);
    }
  }

  private initParticles() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const count = typeof window !== 'undefined' && window.innerWidth < 768 ? 110 : 220;
    this.particles = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      age: Math.floor(Math.random() * 60),
      maxAge: 50 + Math.floor(Math.random() * 55)
    }));
  }

  private startWindAnimation() {
    let lastDrawMs = 0;
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const minFrameMs = isMobile ? 32 : 16;
    const tick = (now: number) => {
      if (this.mode !== 'wind' || !this.grid) return;
      if (now - lastDrawMs < minFrameMs) {
        this.animId = requestAnimationFrame(tick);
        return;
      }
      lastDrawMs = now;
      const w = this.canvas.width;
      const h = this.canvas.height;

      this.ctx.globalCompositeOperation = 'destination-in';
      this.ctx.fillStyle = 'rgba(0, 0, 0, 0.84)';
      this.ctx.fillRect(0, 0, w, h);
      this.ctx.globalCompositeOperation = 'source-over';

      this.ctx.lineWidth = 1.8;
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

        const speedScale = 0.085;
        const nextX = p.x + val.vx * speedScale;
        const nextY = p.y + val.vy * speedScale;

        const [r, g, b] = interpolateColor(WIND_STOPS, val.wind_speed_kmh);
        this.ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.88)`;
        this.ctx.beginPath();
        this.ctx.moveTo(p.x, p.y);
        this.ctx.lineTo(nextX, nextY);
        this.ctx.stroke();

        p.x = nextX;
        p.y = nextY;
        p.age++;
      }

      this.ctx.drawImage(this.windLabelCanvas, 0, 0);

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
    this.map.off('movestart zoomstart', this.handleMoveStart);
    this.map.off('moveend zoomend viewreset resize', this.handleMapChange);
    if (this.canvas.parentElement) {
      this.canvas.parentElement.removeChild(this.canvas);
    }
  }
}
