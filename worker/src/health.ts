import { createClient } from '@supabase/supabase-js';
import { fetchWithTimeout } from './geo';

export interface HealthEnv {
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

export async function handleHealthCheck(env: HealthEnv, corsHeaders: Record<string, string>): Promise<Response> {
  const startedAt = Date.now();
  const stationLat = Number(env.STATION_LAT);
  const stationLon = Number(env.STATION_LON);

  const supabaseUrl = env.SUPABASE_URL;
  const supabaseReadKey =
    env.SUPABASE_PUBLISHABLE_KEY ||
    env.SUPABASE_ANON_KEY ||
    env.SUPABASE_SECRET_KEY ||
    env.SUPABASE_SERVICE_ROLE_KEY;

  const [adsbCheck, adsbLolCheck, dumpCheck, supabaseCheck] = await Promise.all([
    (async () => {
      const t0 = Date.now();
      try {
        const res = await fetchWithTimeout(
          `https://opendata.adsb.fi/api/v2/lat/${stationLat}/lon/${stationLon}/dist/50`,
          2200
        );
        return {
          status: res.ok ? 'ok' : 'degraded',
          http_status: res.status,
          latency_ms: Date.now() - t0
        };
      } catch (err: any) {
        return {
          status: 'unreachable',
          error: err?.name === 'AbortError' ? 'timeout' : String(err?.message || 'error'),
          latency_ms: Date.now() - t0
        };
      }
    })(),
    (async () => {
      const t0 = Date.now();
      try {
        const res = await fetchWithTimeout(
          `https://api.adsb.lol/v2/lat/${stationLat}/lon/${stationLon}/dist/50`,
          2200
        );
        return {
          status: res.ok ? 'ok' : 'degraded',
          http_status: res.status,
          latency_ms: Date.now() - t0
        };
      } catch (err: any) {
        return {
          status: 'unreachable',
          error: err?.name === 'AbortError' ? 'timeout' : String(err?.message || 'error'),
          latency_ms: Date.now() - t0
        };
      }
    })(),
    (async () => {
      const t0 = Date.now();
      if (!env.DUMP1090_URL) return { status: 'unconfigured', latency_ms: 0 };
      try {
        const res = await fetchWithTimeout(env.DUMP1090_URL, 1500);
        return {
          status: res.ok ? 'ok' : 'degraded',
          http_status: res.status,
          latency_ms: Date.now() - t0
        };
      } catch (err: any) {
        return {
          status: 'unreachable',
          error: err?.name === 'AbortError' ? 'timeout' : String(err?.message || 'error'),
          latency_ms: Date.now() - t0
        };
      }
    })(),
    (async () => {
      const t0 = Date.now();
      if (!supabaseUrl || !supabaseReadKey) {
        return { status: 'unconfigured', latency_ms: 0 };
      }
      try {
        const sb = createClient(supabaseUrl, supabaseReadKey);
        const { data, error } = await sb
          .from('snapshots')
          .select('recorded_at, aircraft_count')
          .order('recorded_at', { ascending: false })
          .limit(1);
        if (error) {
          return { status: 'error', error: error.message, latency_ms: Date.now() - t0 };
        }
        const latest = Array.isArray(data) && data.length > 0 ? data[0] : null;
        return {
          status: 'ok',
          latest_snapshot_at: latest?.recorded_at || null,
          latest_aircraft_count: latest?.aircraft_count ?? null,
          latency_ms: Date.now() - t0
        };
      } catch (err: any) {
        return {
          status: 'error',
          error: String(err?.message || 'error'),
          latency_ms: Date.now() - t0
        };
      }
    })()
  ]);

  const overallOk =
    adsbLolCheck.status === 'ok' || adsbCheck.status === 'ok' || dumpCheck.status === 'ok';

  return new Response(
    JSON.stringify({
      status: overallOk ? 'healthy' : 'degraded',
      service: 'staer-worker',
      timestamp: new Date().toISOString(),
      total_check_ms: Date.now() - startedAt,
      station: {
        id: 'rx_dee',
        lat: stationLat,
        lon: stationLon,
        altitude_m: Number(env.STATION_ALT_M)
      },
      sources: {
        adsb_lol: adsbLolCheck,
        adsb_fi: adsbCheck,
        dump1090_dee: dumpCheck,
        supabase: supabaseCheck
      }
    }),
    {
      status: overallOk ? 200 : 503,
      headers: {
        ...corsHeaders,
        'Cache-Control': 'no-store'
      }
    }
  );
}
