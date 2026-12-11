/**
 * STAER — Cliente de API em TypeScript (.ts)
 * Consome os endpoints do backend Python (FastAPI) ou Cloudflare Worker.
 */

import {
  LiveTrafficResponse,
  AircraftEnrichedDetails,
  ReceiverStation,
  FilterParams,
  WeatherGridResponse,
  WeatherReport,
  RainRadarInfo,
  SnapshotFrame
} from './types';

export class StaerApiClient {
  private baseUrl: string;

  constructor(baseUrl?: string) {
    if (baseUrl !== undefined) {
      this.baseUrl = baseUrl.replace(/\/$/, '');
    } else if (
      typeof window !== 'undefined' &&
      (window.location.protocol === 'capacitor:' || Boolean((window as any).Capacitor?.isNativePlatform?.()))
    ) {
      // Em app Android/iOS nativa (Capacitor) aponta para o Worker em produção
      this.baseUrl = 'https://astra-staer.vascomagolo.workers.dev';
    } else {
      // No browser usa o próprio host relativo (Cloudflare Worker ou proxy Vite).
      // Em ambientes sem window (como Node ou mobile) usa http://localhost:8000
      this.baseUrl = typeof window !== 'undefined' ? '' : 'http://localhost:8000';
    }
  }

  /**
   * Obtém a telemetria ao vivo (Global OpenSky + Regional adsb.fi + Antena DEE)
   */
  async getLiveTraffic(filters?: FilterParams, signal?: AbortSignal): Promise<LiveTrafficResponse> {
    const params = new URLSearchParams();
    if (filters?.scope) params.append('scope', filters.scope);
    if (filters?.lat !== undefined) params.append('lat', filters.lat.toFixed(4));
    if (filters?.lon !== undefined) params.append('lon', filters.lon.toFixed(4));
    if (filters?.dist !== undefined) params.append('dist', filters.dist.toString());
    if (filters?.south !== undefined) params.append('south', filters.south.toFixed(2));
    if (filters?.north !== undefined) params.append('north', filters.north.toFixed(2));
    if (filters?.west !== undefined) params.append('west', filters.west.toFixed(2));
    if (filters?.east !== undefined) params.append('east', filters.east.toFixed(2));
    if (filters?.zoom !== undefined) params.append('zoom', filters.zoom.toString());
    if (filters?.min_alt !== undefined) params.append('min_alt', filters.min_alt.toString());
    if (filters?.max_alt !== undefined) params.append('max_alt', filters.max_alt.toString());
    if (filters?.operator) params.append('operator', filters.operator);
    if (filters?.min_rssi !== undefined) params.append('min_rssi', filters.min_rssi.toString());

    const queryString = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${this.baseUrl}/api/live-traffic${queryString}`, signal ? { signal } : undefined);

    if (!res.ok) {
      throw new Error(`Falha ao obter telemetria: HTTP ${res.status}`);
    }
    return res.json();
  }

  /**
   * Obtém detalhe enriquecido de uma aeronave (modelo específico, matrícula, foto real, rota, rasto)
   */
  async getAircraftDetails(hex: string, callsign?: string | null): Promise<AircraftEnrichedDetails> {
    const params = new URLSearchParams();
    if (callsign && callsign.trim()) {
      params.append('callsign', callsign.trim());
    }
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${this.baseUrl}/api/aircraft/${hex.toLowerCase()}${qs}`);
    if (!res.ok) {
      throw new Error(`Falha ao obter detalhe da aeronave ${hex}: HTTP ${res.status}`);
    }
    return res.json();
  }

  /**
   * Obtém dados da estação recetora do DEE / ISEP
   */
  async getReceiverStation(): Promise<ReceiverStation> {
    const res = await fetch(`${this.baseUrl}/api/receiver`);
    if (!res.ok) {
      throw new Error(`Falha ao obter dados da estação: HTTP ${res.status}`);
    }
    return res.json();
  }

  /**
   * Obtém grelha meteorológica (Vento, Temperatura, Humidade) para o viewport do mapa
   */
  async getWeatherGrid(south: number, north: number, west: number, east: number): Promise<WeatherGridResponse> {
    const params = new URLSearchParams({
      south: south.toFixed(3),
      north: north.toFixed(3),
      west: west.toFixed(3),
      east: east.toFixed(3)
    });
    const res = await fetch(`${this.baseUrl}/api/weather-grid?${params.toString()}`);
    if (!res.ok) {
      throw new Error(`Falha ao obter meteorologia: HTTP ${res.status}`);
    }
    return res.json();
  }

  /**
   * Obtém boletins METAR ao vivo de aeroportos (AviationWeather.gov)
   */
  async getMetar(icaos: string[]): Promise<WeatherReport[]> {
    const clean = icaos.map((s) => s.trim().toUpperCase()).filter(Boolean);
    if (!clean.length) return [];
    const res = await fetch(`${this.baseUrl}/api/metar?ids=${encodeURIComponent(clean.join(','))}`);
    if (!res.ok) return [];
    return res.json();
  }

  /**
   * Obtém URL de tiles do radar de chuva ao vivo (RainViewer)
   */
  async getRainRadar(): Promise<RainRadarInfo | null> {
    const res = await fetch(`${this.baseUrl}/api/rain-radar`);
    if (!res.ok) return null;
    return res.json();
  }

  /**
   * Obtém snapshots históricos gravados para Replay (UC09 / UC10)
   */
  async getSnapshots(limit: number = 30): Promise<SnapshotFrame[]> {
    const res = await fetch(`${this.baseUrl}/api/snapshots?limit=${limit}`);
    if (!res.ok) return [];
    return res.json();
  }
}

export const staerApi = new StaerApiClient();
