/**
 * STAER — Cloudflare Worker Edge Gateway & Ingestion Engine
 * - Serve API de telemetria com cache de borda (TTL 2s)
 * - Executa gravação agendada de snapshots no Supabase a cada minuto (UC06)
 * - Sincroniza posições e aeronaves com a base de dados Supabase (PostgreSQL/PostGIS) - ZERO CARTÃO DE CRÉDITO
 */

import { createClient } from '@supabase/supabase-js';

export interface Env {
  ASSETS?: {
    fetch: (request: Request) => Promise<Response>;
  };
  DUMP1090_URL: string;
  STATION_LAT: number;
  STATION_LON: number;
  STATION_ALT_M: number;
  SUPABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  SUPABASE_ANON_KEY?: string;
}

// Funções de Cálculo Eletromagnético e Geodésico
function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371.0;
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function calculateAzimuth(latRx: number, lonRx: number, latTx: number, lonTx: number): number {
  const phi1 = latRx * (Math.PI / 180);
  const phi2 = latTx * (Math.PI / 180);
  const deltaLon = (lonTx - lonRx) * (Math.PI / 180);
  const y = Math.sin(deltaLon) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLon);
  return (Math.atan2(y, x) * (180 / Math.PI) + 360.0) % 360.0;
}

export default {
  /**
   * 1. ROTAS HTTP (API REST na Borda com Cache de 2 segundos)
   */
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // Cabeçalhos CORS
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Content-Type': 'application/json'
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    // Endpoint: Coordenadas da Antena do DEE
    if (url.pathname === '/api/receiver') {
      return new Response(
        JSON.stringify({
          id: 'rx_dee',
          name: 'Estação SSR DEE - ISEP (Porto)',
          lat: env.STATION_LAT,
          lon: env.STATION_LON,
          altitude_m: env.STATION_ALT_M,
          frequency_mhz: 1090.0,
          gain_db: 49.6
        }),
        { headers: corsHeaders }
      );
    }

    // Endpoint: Telemetria em Tempo Real com Edge Cache
    if (url.pathname === '/api/live-traffic') {
      const cache = caches.default;
      const cacheKey = new Request(url.toString(), request);
      let response = await cache.match(cacheKey);

      if (!response) {
        try {
          const dumpRes = await fetch(env.DUMP1090_URL, {
            headers: { 'User-Agent': 'STAER-Cloudflare-Worker/2.0' }
          });

          if (!dumpRes.ok) {
            throw new Error(`Dump1090 retornou status ${dumpRes.status}`);
          }

          const rawData: any = await dumpRes.json();
          const rawList = rawData.aircraft || [];
          const nowUtc = new Date().toISOString();

          const processed = rawList.map((ac: any) => {
            const hex = (ac.hex || '').trim().toLowerCase();
            const lat = ac.lat;
            const lon = ac.lon;
            const altFt = ac.altitude;
            let distKm: number | null = null;
            let azimuth: number | null = null;
            let pNorm: number | null = null;

            if (lat !== undefined && lon !== undefined) {
              distKm = Math.round(haversineKm(env.STATION_LAT, env.STATION_LON, lat, lon) * 100) / 100;
              azimuth = Math.round(calculateAzimuth(env.STATION_LAT, env.STATION_LON, lat, lon) * 10) / 10;
              const rssi = ac.rssi ?? -30.0;
              pNorm = distKm > 0 ? Math.round((rssi + 20 * Math.log10(distKm)) * 100) / 100 : rssi;
            }

            return {
              hex,
              callsign: ac.flight ? ac.flight.trim() : null,
              lat,
              lon,
              altitude: altFt,
              speed: ac.speed,
              track: ac.track,
              vert_rate: ac.vert_rate,
              squawk: ac.squawk,
              rssi: ac.rssi ?? -30.0,
              distance_km: distKm,
              distance_nm: distKm ? Math.round(distKm * 0.539957 * 10) / 10 : null,
              azimuth,
              p_norm: pNorm
            };
          });

          const payload = {
            now: rawData.now || Math.floor(Date.now() / 1000),
            total: processed.length,
            aircraft: processed,
            station: {
              lat: env.STATION_LAT,
              lon: env.STATION_LON,
              name: 'DEE / ISEP (Porto)'
            }
          };

          response = new Response(JSON.stringify(payload), {
            headers: {
              ...corsHeaders,
              'Cache-Control': 'public, max-age=2, s-maxage=2'
            }
          });

          // Regista na cache de borda por 2 segundos
          ctx.waitUntil(cache.put(cacheKey, response.clone()));
        } catch (err: any) {
          return new Response(
            JSON.stringify({ error: 'Erro ao contactar fonte Modo S', details: err.message }),
            { status: 502, headers: corsHeaders }
          );
        }
      }

      return response;
    }

    if (url.pathname.startsWith('/api/')) {
      return new Response(JSON.stringify({ error: 'Endpoint da API STAER não encontrado', path: url.pathname }), {
        status: 404,
        headers: corsHeaders
      });
    }

    // Se NÃO for uma rota de API (/api/*), serve os ficheiros estáticos do Frontend (React SPA)
    if (env.ASSETS) {
      return await env.ASSETS.fetch(request);
    }

    return new Response(JSON.stringify({ message: 'STAER Cloudflare Worker Operacional', status: 'online' }), {
      headers: corsHeaders
    });
  },

  /**
   * 2. TAREFA AGENDADA (CRON TRIGGER A CADA 1 MINUTO — UC06)
   * Grava snapshots no Cloudflare R2 e persiste posições no Supabase
   */
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    const now = new Date();
    const pad = (n: number) => n.toString().padStart(2, '0');
    const key = `snapshots/${now.getUTCFullYear()}/${pad(now.getUTCMonth() + 1)}/${pad(now.getUTCDate())}/${pad(now.getUTCHours())}-${pad(now.getUTCMinutes())}.json`;

    try {
      // 1. Descarrega payload do dump1090 da bancada
      const res = await fetch(env.DUMP1090_URL, {
        headers: { 'User-Agent': 'STAER-Cron-Recorder/2.0' }
      });

      if (!res.ok) {
        console.error(`[CRON ERROR] Dump1090 HTTP ${res.status}`);
        return;
      }

      const jsonText = await res.text();
      const rawData = JSON.parse(jsonText);

      // 2. Persiste snapshot e posições no Supabase (Zero R2, 100% gratuito sem cartão)
      const secretKey = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
      if (env.SUPABASE_URL && secretKey) {
        const supabase = createClient(env.SUPABASE_URL, secretKey);
        const aircraftList = rawData.aircraft || [];

        // Guarda o snapshot bruto como JSONB na tabela 'snapshots' do Supabase
        await supabase.from('snapshots').insert({
          recorded_at: now.toISOString(),
          aircraft_count: aircraftList.length,
          raw_payload: rawData
        });

        const aircraftRows = aircraftList
          .filter((a: any) => a.hex)
          .map((a: any) => ({
            hex: a.hex.trim().toLowerCase(),
            callsign: a.flight ? a.flight.trim() : null,
            last_seen: now.toISOString()
          }));

        if (aircraftRows.length > 0) {
          await supabase.from('aircraft').upsert(aircraftRows, { onConflict: 'hex' });
        }
        console.log(`[SUPABASE CRON] Snapshot gravado no PostgreSQL: ${aircraftList.length} aeronaves.`);
      }
    } catch (err: any) {
      console.error(`[CRON EXCEPTION] Falha ao processar snapshot: ${err.message}`);
    }
  }
};
