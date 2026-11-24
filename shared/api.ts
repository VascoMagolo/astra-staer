/**
 * STAER — Cliente de API em TypeScript (.ts)
 * Consome os endpoints do backend Python (FastAPI).
 */

import { LiveTrafficResponse, AircraftEnrichedDetails, ReceiverStation, FilterParams } from './types';

export class StaerApiClient {
  private baseUrl: string;

  constructor(baseUrl?: string) {
    if (baseUrl !== undefined) {
      this.baseUrl = baseUrl.replace(/\/$/, '');
    } else {
      // No browser usa o próprio host relativo (Cloudflare Worker ou servidor web).
      // Em ambientes sem window (como Node ou mobile) usa http://localhost:8000
      this.baseUrl = typeof window !== 'undefined' ? '' : 'http://localhost:8000';
    }
  }

  /**
   * Obtém a telemetria ao vivo com filtros de altitude, operador e RSSI
   */
  async getLiveTraffic(filters?: FilterParams): Promise<LiveTrafficResponse> {
    const params = new URLSearchParams();
    if (filters?.min_alt !== undefined) params.append('min_alt', filters.min_alt.toString());
    if (filters?.max_alt !== undefined) params.append('max_alt', filters.max_alt.toString());
    if (filters?.operator) params.append('operator', filters.operator);
    if (filters?.min_rssi !== undefined) params.append('min_rssi', filters.min_rssi.toString());

    const queryString = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${this.baseUrl}/api/live-traffic${queryString}`);

    if (!res.ok) {
      throw new Error(`Falha ao obter telemetria: HTTP ${res.status}`);
    }
    return res.json();
  }

  /**
   * Obtém detalhe enriquecido de uma aeronave (modelo, fotos, rota, histórico)
   */
  async getAircraftDetails(hex: string): Promise<AircraftEnrichedDetails> {
    const res = await fetch(`${this.baseUrl}/api/aircraft/${hex.toLowerCase()}`);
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
}

export const staerApi = new StaerApiClient();
