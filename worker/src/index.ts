/**
 * STAER — Cloudflare Worker Edge Gateway & Ingestion Engine
 * - API Global de Telemetria (OpenSky Global + adsb.fi Regional + Estação DEE/ISEP)
 * - Enriquecimento Multi-API em /api/aircraft/:hex (Planespotters + adsbdb + hexdb + OpenSky Tracks)
 * - Grelha Meteorológica em Tempo Real em /api/weather-grid (Open-Meteo: Vento, Temperatura, Humidade)
 * - Cron Trigger de 1 minuto para snapshots no Supabase (PostgreSQL JSONB) - Zero R2, Zero Cartão
 */

import { createClient } from '@supabase/supabase-js';
import {
  CONTACT_UA,
  haversineKm,
  calculateAzimuth,
  calculateElevation,
  parseRawMetar,
  sanitizeAltFt,
  fetchWithTimeout
} from './geo';
import { handleHealthCheck } from './health';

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

// Funções geodésicas e helpers HTTP importados de ./geo.ts

async function fetchJsonWithEdgeCache(
  cacheKeyUrl: string,
  targetUrl: string,
  ttlSeconds: number,
  ctx: ExecutionContext,
  timeoutMs: number = 3000
): Promise<any | null> {
  const cache = caches.default;
  const cacheReq = new Request(cacheKeyUrl, { method: 'GET' });
  const cached = await cache.match(cacheReq);
  if (cached) {
    return await cached.json();
  }

  try {
    const res = await fetchWithTimeout(targetUrl, timeoutMs);
    if (!res.ok) return null;
    const text = await res.text();
    const toCache = new Response(text, {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': `public, max-age=${ttlSeconds}, s-maxage=${ttlSeconds}`
      }
    });
    ctx.waitUntil(cache.put(cacheReq, toCache));
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Content-Type': 'application/json'
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    // 0. DIAGNÓSTICO & HEALTHCHECK
    if (url.pathname === '/api/health') {
      return handleHealthCheck(env, corsHeaders);
    }

    // 1. ESTAÇÃO RECETORA DEE / ISEP
    if (url.pathname === '/api/receiver') {
      return new Response(
        JSON.stringify({
          id: 'rx_dee',
          name: 'Estação SSR DEE - ISEP (Porto)',
          lat: Number(env.STATION_LAT),
          lon: Number(env.STATION_LON),
          altitude_m: Number(env.STATION_ALT_M),
          frequency_mhz: 1090.0,
          gain_db: 49.6
        }),
        { headers: corsHeaders }
      );
    }

    // 2. TELEMETRIA AO VIVO (GLOBAL OPENSKY + REGIONAL ADSB.FI + DEE DUMP1090)
    if (url.pathname === '/api/live-traffic') {
      const scope = (url.searchParams.get('scope') || 'global').toLowerCase();
      const stationLat = Number(env.STATION_LAT);
      const stationLon = Number(env.STATION_LON);
      const stationAltM = Number(env.STATION_ALT_M);

      const reqLat = parseFloat(url.searchParams.get('lat') || String(stationLat));
      const reqLon = parseFloat(url.searchParams.get('lon') || String(stationLon));
      const focusLat = isNaN(reqLat) ? stationLat : Math.max(-85, Math.min(85, reqLat));
      const focusLon = isNaN(reqLon) ? stationLon : Math.max(-180, Math.min(180, reqLon));
      const reqDist = Math.min(250, Math.max(25, parseInt(url.searchParams.get('dist') || '250', 10) || 250));

      // Arredonda coordenadas de foco para 0.5° para maximizar cache de borda
      const snapLat = Math.round(focusLat * 2) / 2;
      const snapLon = Math.round(focusLon * 2) / 2;

      const minAlt = url.searchParams.get('min_alt') ? Number(url.searchParams.get('min_alt')) : null;
      const maxAlt = url.searchParams.get('max_alt') ? Number(url.searchParams.get('max_alt')) : null;
      const minRssi = url.searchParams.get('min_rssi') ? Number(url.searchParams.get('min_rssi')) : null;
      const operatorFilter = url.searchParams.get('operator')?.trim().toUpperCase() || null;

      // Bounds opcionais para payload leve e ultra-rápido
      const zoom = parseInt(url.searchParams.get('zoom') || '8', 10) || 8;
      const pSouth = url.searchParams.get('south') ? parseFloat(url.searchParams.get('south')!) : null;
      const pNorth = url.searchParams.get('north') ? parseFloat(url.searchParams.get('north')!) : null;
      const pWest = url.searchParams.get('west') ? parseFloat(url.searchParams.get('west')!) : null;
      const pEast = url.searchParams.get('east') ? parseFloat(url.searchParams.get('east')!) : null;
      const hasBounds =
        pSouth !== null && pNorth !== null && pWest !== null && pEast !== null &&
        !isNaN(pSouth) && !isNaN(pNorth) && !isNaN(pWest) && !isNaN(pEast);

      const useOpenSkyBbox = hasBounds && zoom >= 5 && (pNorth! - pSouth!) < 45 && (pEast! - pWest!) < 65;
      const lamin = useOpenSkyBbox ? Math.round((pSouth! - 2) * 2) / 2 : -85;
      const lamax = useOpenSkyBbox ? Math.round((pNorth! + 2) * 2) / 2 : 85;
      const lomin = useOpenSkyBbox ? Math.round((pWest! - 2) * 2) / 2 : -180;
      const lomax = useOpenSkyBbox ? Math.round((pEast! + 2) * 2) / 2 : 180;

      try {
        const fetchDee = fetchJsonWithEdgeCache(
          `https://cache.staer.local/dee-dump1090`,
          env.DUMP1090_URL,
          2,
          ctx,
          2500
        );

        // Mantém fallback stale em Cache API (para nunca devolver 0 aviões se adsb.fi/adsb.lol falharem num poll)
        const compactAdsbList = (rawList: any[], maxItems: number, srcTag: string = 'adsb_lol') => {
          const out: any[] = [];
          for (const ac of rawList) {
            if (!ac || !ac.hex || typeof ac.lat !== 'number' || typeof ac.lon !== 'number') continue;
            const fl = ac.flight ? String(ac.flight).trim() : '';
            if (
              ac.t === 'TWR' ||
              ac.t === 'GND' ||
              ac.t === 'GRND' ||
              ac.r === 'TWR' ||
              ac.category === 'C1' ||
              ac.category === 'C2' ||
              /^FM\d+/i.test(fl)
            ) {
              continue;
            }
            out.push({
              hex: String(ac.hex).trim().toLowerCase(),
              flight: fl || null,
              lat: ac.lat,
              lon: ac.lon,
              alt_baro: ac.alt_baro ?? null,
              gs: typeof ac.gs === 'number' ? Math.round(ac.gs) : null,
              track: typeof ac.track === 'number' ? Math.round(ac.track * 10) / 10 : null,
              baro_rate: typeof ac.baro_rate === 'number' ? ac.baro_rate : null,
              squawk: ac.squawk || null,
              rssi: typeof ac.rssi === 'number' ? ac.rssi : null,
              r: ac.r || null,
              t: ac.t || null,
              desc: ac.desc || null,
              ownOp: ac.ownOp || null,
              wd: typeof ac.wd === 'number' ? ac.wd : null,
              ws: typeof ac.ws === 'number' ? ac.ws : null,
              oat: typeof ac.oat === 'number' ? ac.oat : null,
              mach: typeof ac.mach === 'number' ? ac.mach : null,
              src: srcTag
            });
            if (out.length >= maxItems) break;
          }
          return out;
        };

        const cache = caches.default;

        const fetchRegionalAdsb = async (): Promise<{ list: any[]; tag: string } | null> => {
          if (scope === 'dee') return null;
          const staleReq = new Request(`https://cache.staer.local/reg-stale-v2/${snapLat}/${snapLon}/${reqDist}`);
          const freshReq = new Request(`https://cache.staer.local/reg-fresh-v2/${snapLat}/${snapLon}/${reqDist}`);
          const freshHit = await cache.match(freshReq);
          if (freshHit) {
            return (await freshHit.json()) as { list: any[]; tag: string };
          }

          let list: any[] | null = null;
          let tag = 'adsb_lol';

          // adsb.lol primeiro (adsb.fi devolve 403 a partir da edge Cloudflare)
          try {
            const res = await fetchWithTimeout(
              `https://api.adsb.lol/v2/lat/${snapLat}/lon/${snapLon}/dist/${reqDist}`,
              2600
            );
            if (res.ok) {
              const j: any = await res.json();
              if (j && Array.isArray(j.ac) && j.ac.length > 0) {
                list = compactAdsbList(j.ac, 450, 'adsb_lol');
                tag = 'adsb_lol';
              }
            }
          } catch {}

          if (!list) {
            try {
              const res = await fetchWithTimeout(
                `https://opendata.adsb.fi/api/v2/lat/${snapLat}/lon/${snapLon}/dist/${reqDist}`,
                1800
              );
              if (res.ok) {
                const j: any = await res.json();
                if (j && Array.isArray(j.aircraft) && j.aircraft.length > 0) {
                  list = compactAdsbList(j.aircraft, 450, 'adsb_fi');
                  tag = 'adsb_fi';
                }
              }
            } catch {}
          }

          if (list && list.length > 0) {
            const payload = { list, tag };
            const body = JSON.stringify(payload);
            ctx.waitUntil(
              Promise.all([
                cache.put(
                  freshReq,
                  new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=8' } })
                ),
                cache.put(
                  staleReq,
                  new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=600' } })
                )
              ])
            );
            return payload;
          }

          const staleHit = await cache.match(staleReq);
          if (staleHit) {
            return (await staleHit.json()) as { list: any[]; tag: string };
          }

          // Fallback regional: reutiliza o bundle global quente filtrando pelo raio pedido
          try {
            const globalStale = await cache.match(new Request('https://cache.staer.local/global-hub-bundle-v7-stale'));
            if (globalStale) {
              const parsed: any = await globalStale.json();
              const maxKm = reqDist * 1.852;
              const allGlobal = Object.values(parsed?.byHub || {}).flat() as any[];
              const nearby = allGlobal.filter(
                (ac) => ac && typeof ac.lat === 'number' && typeof ac.lon === 'number' &&
                  haversineKm(snapLat, snapLon, ac.lat, ac.lon) <= maxKm
              );
              if (nearby.length > 0) {
                return { list: nearby.slice(0, 450), tag: 'adsb_lol' };
              }
            }
          } catch {}
          return null;
        };

        // A2. OpenSky Global / Viewport (cobertura mundial contínua além dos hubs adsb.lol)
        const fetchOpenSky = async (): Promise<any[]> => {
          if (scope !== 'global') return [];
          const osKey = useOpenSkyBbox
            ? `os-bbox-v1-${lamin}-${lomin}-${lamax}-${lomax}`
            : 'os-global-v1';
          const osFreshReq = new Request(`https://cache.staer.local/${osKey}`);
          const osStaleReq = new Request(`https://cache.staer.local/${osKey}-stale`);
          const freshHit = await cache.match(osFreshReq);
          if (freshHit) {
            const parsed: any = await freshHit.json();
            return Array.isArray(parsed?.list) ? parsed.list : [];
          }

          const targetUrl = useOpenSkyBbox
            ? `https://opensky-network.org/api/states/all?lamin=${lamin}&lomin=${lomin}&lamax=${lamax}&lomax=${lomax}`
            : 'https://opensky-network.org/api/states/all';

          try {
            const res = await fetchWithTimeout(targetUrl, 1800);
            if (res.ok) {
              const j: any = await res.json();
              const states = Array.isArray(j?.states) ? j.states : [];
              const maxKeep = useOpenSkyBbox ? 900 : 1800;
              const step = Math.max(1, Math.ceil(states.length / maxKeep));
              const list: any[] = [];
              for (let i = 0; i < states.length && list.length < maxKeep; i += step) {
                const s = states[i];
                if (!Array.isArray(s) || !s[0] || typeof s[5] !== 'number' || typeof s[6] !== 'number') continue;
                const onGround = Boolean(s[8]);
                const rawAltM = typeof s[7] === 'number' ? s[7] : (typeof s[13] === 'number' ? s[13] : null);
                const altFt = onGround ? 0 : (rawAltM !== null ? Math.round(rawAltM * 3.28084) : null);
                const speedKt = typeof s[9] === 'number' ? Math.round(s[9] * 1.94384) : null;
                list.push({
                  hex: String(s[0]).trim().toLowerCase(),
                  callsign: s[1] ? String(s[1]).trim() || null : null,
                  lat: Math.round(s[6] * 10000) / 10000,
                  lon: Math.round(s[5] * 10000) / 10000,
                  altitude: sanitizeAltFt(altFt, speedKt),
                  speed: speedKt,
                  track: typeof s[10] === 'number' ? Math.round(s[10] * 10) / 10 : null,
                  vert_rate: typeof s[11] === 'number' ? Math.round(s[11] * 196.8504) : null,
                  squawk: s[14] ? String(s[14]).trim() : null,
                  rssi: -30.0,
                  source: 'opensky'
                });
              }
              if (list.length > 0) {
                const body = JSON.stringify({ list });
                ctx.waitUntil(
                  Promise.all([
                    cache.put(
                      osFreshReq,
                      new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=45' } })
                    ),
                    cache.put(
                      osStaleReq,
                      new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=900' } })
                    )
                  ])
                );
                return list;
              }
            }
          } catch {}

          const staleHit = await cache.match(osStaleReq);
          if (staleHit) {
            const parsed: any = await staleHit.json();
            return Array.isArray(parsed?.list) ? parsed.list : [];
          }
          return [];
        };

        // Bundle único compacto de hubs globais (~110 KB, 1 read em cache -> <1.5ms CPU no Worker gratuito)
        const fetchGlobalHubs = async () => {
          if (scope !== 'global') return [];
          const bundleFreshReq = new Request(`https://cache.staer.local/global-hub-bundle-v7`);
          const bundleStaleReq = new Request(`https://cache.staer.local/global-hub-bundle-v7-stale`);
          const freshHit = await cache.match(bundleFreshReq);
          if (freshHit) {
            const parsed: any = await freshHit.json();
            return Array.isArray(parsed?.list) ? parsed.list : [];
          }

          let prevByHub: Record<string, any[]> = {};
          let prevCursor = 0;
          const staleHit = await cache.match(bundleStaleReq);
          if (staleHit) {
            try {
              const staleParsed: any = await staleHit.json();
              if (staleParsed?.byHub && typeof staleParsed.byHub === 'object') {
                prevByHub = staleParsed.byHub;
              }
              if (typeof staleParsed?.cursor === 'number') {
                prevCursor = staleParsed.cursor;
              }
            } catch {}
          }

          const hubs = [
            { lat: 40.4, lon: -3.7, id: 'iberia', max: 120 },
            { lat: 49.8, lon: 4.0, id: 'eu_cen', max: 150 },
            { lat: 50.0, lon: 21.0, id: 'eu_east', max: 110 },
            { lat: 45.5, lon: -63.0, id: 'na_atl', max: 50 },
            { lat: 40.7, lon: -74.0, id: 'use', max: 100 },
            { lat: 34.0, lon: -118.2, id: 'usw', max: 80 },
            { lat: -23.5, lon: -46.6, id: 'sa', max: 80 },
            { lat: -26.2, lon: 28.0, id: 'af_south', max: 60 },
            { lat: 25.2, lon: 55.3, id: 'me', max: 80 },
            { lat: 22.5, lon: 77.0, id: 'india', max: 60 },
            { lat: 1.35, lon: 103.8, id: 'sea', max: 80 },
            { lat: 35.6, lon: 139.7, id: 'asia', max: 100 },
            { lat: -33.8, lon: 151.2, id: 'aus', max: 70 }
          ];

          const fetchSingleHub = async (h: { lat: number; lon: number; id: string; max: number }) => {
            try {
              const res = await fetchWithTimeout(
                `https://api.adsb.lol/v2/lat/${h.lat}/lon/${h.lon}/dist/250`,
                2200
              );
              if (res.ok) {
                const j: any = await res.json();
                if (j && Array.isArray(j.ac) && j.ac.length > 0) {
                  nextByHub[h.id] = compactAdsbList(j.ac, h.max, 'adsb_lol');
                  return;
                }
              }
            } catch {}
            // Fallback rápido para opendata.adsb.fi caso adsb.lol falhe num hub (ex.: Japão / Austrália)
            try {
              const res2 = await fetchWithTimeout(
                `https://opendata.adsb.fi/api/v2/lat/${h.lat}/lon/${h.lon}/dist/250`,
                2200
              );
              if (res2.ok) {
                const j2: any = await res2.json();
                if (j2 && Array.isArray(j2.aircraft) && j2.aircraft.length > 0) {
                  nextByHub[h.id] = compactAdsbList(j2.aircraft, h.max, 'adsb_fi');
                }
              }
            } catch {}
          };

          const nextByHub: Record<string, any[]> = { ...prevByHub };
          // Evita rajadas 429 em api.adsb.lol: preenche no máximo 2 hubs por ciclo priorizando os em falta (Europa/Atlântico primeiro)
          const missingHubs = hubs.filter((h) => !Array.isArray(nextByHub[h.id]) || nextByHub[h.id].length === 0);
          const toFetch =
            missingHubs.length > 0
              ? missingHubs.slice(0, 2)
              : [hubs[prevCursor % hubs.length], hubs[(prevCursor + 1) % hubs.length]];
          const nextCursor = missingHubs.length > 0 ? prevCursor : (prevCursor + 2) % hubs.length;

          if (toFetch[0]) await fetchSingleHub(toFetch[0]);
          if (toFetch[1]) {
            await new Promise((resolve) => setTimeout(resolve, 180));
            await fetchSingleHub(toFetch[1]);
          }

          const remainingMissing = hubs.filter((h) => !Array.isArray(nextByHub[h.id]) || nextByHub[h.id].length === 0).length;
          const freshTtl = remainingMissing > 0 ? 6 : 40;

          const list = Object.values(nextByHub).flat();
          if (list.length > 0) {
            const freshBody = JSON.stringify({ list });
            const staleBody = JSON.stringify({ byHub: nextByHub, cursor: nextCursor });
            ctx.waitUntil(
              Promise.all([
                cache.put(
                  bundleFreshReq,
                  new Response(freshBody, { headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${freshTtl}` } })
                ),
                cache.put(
                  bundleStaleReq,
                  new Response(staleBody, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=1800' } })
                )
              ])
            );
          }
          return list;
        };

        const [deeData, regionalRes, globalHubList, openSkyList] = await Promise.all([
          fetchDee,
          fetchRegionalAdsb(),
          fetchGlobalHubs(),
          fetchOpenSky()
        ]);

        const merged = new Map<string, any>();
        const activeSources: string[] = [];

        // A. OpenSky Global (base mundial contínua: Europa, Atlântico, Ásia, Américas, África)
        if (openSkyList.length > 0) {
          activeSources.push('opensky');
          for (const ac of openSkyList) {
            if (!ac?.hex || typeof ac.lat !== 'number' || typeof ac.lon !== 'number') continue;
            merged.set(ac.hex, ac);
          }
        }

        // B. adsb.fi / adsb.lol Regional & Hubs Globais já compactados
        const combinedAdsb = [
          ...(globalHubList || []),
          ...(regionalRes && Array.isArray(regionalRes.list) ? regionalRes.list : [])
        ];
        if (combinedAdsb.length > 0) {
          activeSources.push(regionalRes?.tag || 'adsb_lol_global');
          for (const ac of combinedAdsb) {
            const hex = ac.hex;
            const lat = ac.lat;
            const lon = ac.lon;
            if (!hex || typeof lat !== 'number' || typeof lon !== 'number') continue;

            const speedKt = typeof ac.gs === 'number' ? Math.round(ac.gs) : null;
            const altBaro = sanitizeAltFt(ac.alt_baro, speedKt);
            const existing = merged.get(hex);

            merged.set(hex, {
              ...(existing || {}),
              hex,
              callsign: (ac.flight ? String(ac.flight).trim() : null) || existing?.callsign || null,
              lat,
              lon,
              altitude: altBaro ?? existing?.altitude ?? null,
              speed: speedKt ?? existing?.speed ?? null,
              track: typeof ac.track === 'number' ? Math.round(ac.track * 10) / 10 : (existing?.track ?? null),
              vert_rate: typeof ac.baro_rate === 'number' ? ac.baro_rate : (existing?.vert_rate ?? null),
              squawk: ac.squawk || existing?.squawk || null,
              rssi: typeof ac.rssi === 'number' ? ac.rssi : (existing?.rssi ?? -30.0),
              distance_km: existing?.distance_km ?? null,
              distance_nm: existing?.distance_nm ?? null,
              azimuth: existing?.azimuth ?? null,
              elevation: existing?.elevation ?? null,
              p_norm: existing?.p_norm ?? null,
              registration: ac.r || existing?.registration || null,
              type_code: ac.t || existing?.type_code || null,
              model: ac.desc || existing?.model || null,
              operator: ac.ownOp || existing?.operator || null,
              wind_dir: typeof ac.wd === 'number' ? ac.wd : null,
              wind_speed_kt: typeof ac.ws === 'number' ? ac.ws : null,
              oat_c: typeof ac.oat === 'number' ? ac.oat : null,
              mach: typeof ac.mach === 'number' ? ac.mach : null,
              source: ac.src || 'adsb_lol'
            });
          }
        }

        // C. Estação Terrestre DEE / ISEP (Prioridade Máxima Rádio 1090 MHz)
        if (deeData && Array.isArray(deeData.aircraft)) {
          activeSources.push('rx_dee');
          for (const ac of deeData.aircraft) {
            const hex = (ac.hex || '').trim().toLowerCase();
            if (!hex) continue;
            const lat = ac.lat;
            const lon = ac.lon;
            const speedKt = typeof ac.speed === 'number' ? Math.round(ac.speed) : null;
            const altFt = sanitizeAltFt(ac.altitude, speedKt);
            const existing = merged.get(hex);

            let distKm: number | null = null;
            let azimuth: number | null = null;
            let elevation: number | null = null;
            let pNorm: number | null = null;
            const rssi = typeof ac.rssi === 'number' ? ac.rssi : -30.0;

            if (typeof lat === 'number' && typeof lon === 'number') {
              distKm = Math.round(haversineKm(stationLat, stationLon, lat, lon) * 100) / 100;
              const altM = altFt !== null ? altFt * 0.3048 : stationAltM;
              azimuth = Math.round(calculateAzimuth(stationLat, stationLon, lat, lon) * 10) / 10;
              elevation = Math.round(calculateElevation(distKm, altM, stationAltM) * 10) / 10;
              pNorm = distKm > 0.001 ? Math.round((rssi + 20 * Math.log10(distKm)) * 100) / 100 : rssi;
            }

            merged.set(hex, {
              ...(existing || {}),
              hex,
              callsign: (ac.flight ? String(ac.flight).trim() : null) || existing?.callsign || null,
              lat: typeof lat === 'number' ? lat : (existing?.lat ?? null),
              lon: typeof lon === 'number' ? lon : (existing?.lon ?? null),
              altitude: altFt ?? existing?.altitude ?? null,
              speed: typeof ac.speed === 'number' ? Math.round(ac.speed) : (existing?.speed ?? null),
              track: typeof ac.track === 'number' ? Math.round(ac.track * 10) / 10 : (existing?.track ?? null),
              vert_rate: typeof ac.vert_rate === 'number' ? ac.vert_rate : (existing?.vert_rate ?? null),
              squawk: ac.squawk || existing?.squawk || null,
              rssi,
              distance_km: distKm,
              distance_nm: distKm !== null ? Math.round(distKm * 0.539957 * 10) / 10 : null,
              azimuth,
              elevation,
              p_norm: pNorm,
              source: 'rx_dee'
            });
          }
        }

        let results = Array.from(merged.values());

        if (minAlt !== null) {
          results = results.filter((a) => typeof a.altitude === 'number' && a.altitude >= minAlt);
        }
        if (maxAlt !== null) {
          results = results.filter((a) => typeof a.altitude === 'number' && a.altitude <= maxAlt);
        }
        if (minRssi !== null) {
          results = results.filter((a) => typeof a.rssi === 'number' && a.rssi >= minRssi);
        }
        if (operatorFilter) {
          results = results.filter(
            (a) =>
              (a.callsign && a.callsign.toUpperCase().includes(operatorFilter)) ||
              (a.operator && a.operator.toUpperCase().includes(operatorFilter))
          );
        }

        const totalBeforeCap = results.length;

        // Prioriza sempre os voos dentro do viewport atual + DEE e limita o total global excedente de forma determinística
        if (results.length > 2400) {
          const inViewport = (a: any) =>
            hasBounds &&
            typeof a.lat === 'number' &&
            typeof a.lon === 'number' &&
            a.lat >= pSouth! - 3 &&
            a.lat <= pNorth! + 3 &&
            a.lon >= pWest! - 5 &&
            a.lon <= pEast! + 5;
          const priority = results.filter((a) => a.source === 'rx_dee' || inViewport(a));
          const rest = results.filter((a) => a.source !== 'rx_dee' && !inViewport(a));
          const slots = Math.max(0, 2400 - priority.length);
          const step = Math.max(1, Math.ceil(rest.length / Math.max(1, slots)));
          results = [...priority, ...rest.filter((_, i) => i % step === 0).slice(0, slots)];
        }

        const payload = {
          now: deeData?.now || Math.floor(Date.now() / 1000),
          total: results.length,
          total_global: totalBeforeCap,
          scope,
          sources: activeSources,
          aircraft: results,
          station: {
            lat: stationLat,
            lon: stationLon,
            name: 'DEE / ISEP (Porto)'
          }
        };

        return new Response(JSON.stringify(payload), {
          headers: {
            ...corsHeaders,
            'Cache-Control': 'public, max-age=2, s-maxage=2'
          }
        });
      } catch (err: any) {
        return new Response(
          JSON.stringify({ error: 'Erro ao contactar fontes Modo S', details: err.message }),
          { status: 502, headers: corsHeaders }
        );
      }
    }

    // 3. DETALHE ENRIQUECIDO DE AERONAVE (FOTOS REAIS + MODELO + ROTA + TRAJETO)
    if (url.pathname.startsWith('/api/aircraft/')) {
      const hex = url.pathname.replace('/api/aircraft/', '').trim().toLowerCase();
      const callsign = url.searchParams.get('callsign')?.trim().toUpperCase() || '';

      if (!hex || !/^[0-9a-f]{4,8}$/.test(hex)) {
        return new Response(JSON.stringify({ error: 'Código ICAO hex inválido' }), {
          status: 400,
          headers: corsHeaders
        });
      }

      const cacheKey = `https://cache.staer.local/aircraft-v2/${hex}/${callsign || 'nocall'}`;
      const cache = caches.default;
      const cacheReq = new Request(cacheKey, { method: 'GET' });
      const cached = await cache.match(cacheReq);
      if (cached) {
        return cached;
      }

      const [psRes, adsbAcRes, adsbRouteRes, openskyTrackRes] = await Promise.allSettled([
        fetchWithTimeout(`https://api.planespotters.net/pub/photos/hex/${hex}`, 2400),
        fetchWithTimeout(`https://api.adsbdb.com/v0/aircraft/${hex}`, 2400),
        callsign
          ? fetchWithTimeout(`https://api.adsbdb.com/v0/callsign/${encodeURIComponent(callsign)}`, 2400)
          : Promise.resolve(null),
        fetchWithTimeout(`https://opensky-network.org/api/tracks/all?icao24=${hex}&time=0`, 1200)
      ]);

      let metadata: any = {};
      let photo: any = null;
      let route: any = null;
      let trail: any[] = [];

      // A. Metadados do avião (adsbdb)
      let adsbPhotoFallback: string | null = null;
      if (adsbAcRes.status === 'fulfilled' && adsbAcRes.value && adsbAcRes.value.ok) {
        try {
          const json: any = await adsbAcRes.value.json();
          const ac = json?.response?.aircraft;
          if (ac) {
            metadata = {
              registration: ac.registration || null,
              manufacturer: ac.manufacturer || null,
              model: ac.type || null,
              type_code: ac.icao_type || null,
              operator: ac.registered_owner || null,
              operator_icao: ac.registered_owner_operator_flag_code || null,
              country: ac.registered_owner_country_name || null
            };
            adsbPhotoFallback = ac.url_photo || ac.url_photo_thumbnail || null;
          }
        } catch {}
      }

      // Fallback metadata em hexdb.io se adsbdb falhar
      if (!metadata.model) {
        try {
          const hRes = await fetch(`https://hexdb.io/api/v1/aircraft/${hex}`, {
            headers: { 'User-Agent': CONTACT_UA }
          });
          if (hRes.ok) {
            const hJson: any = await hRes.json();
            metadata = {
              registration: hJson.Registration || metadata.registration || null,
              manufacturer: hJson.Manufacturer || metadata.manufacturer || null,
              model: hJson.Type || metadata.model || null,
              type_code: hJson.ICAOTypeCode || metadata.type_code || null,
              operator: hJson.RegisteredOwners || metadata.operator || null,
              operator_icao: hJson.OperatorFlagCode || metadata.operator_icao || null
            };
          }
        } catch {}
      }

      // B. Fotografia real correta (Planespotters.net -> fallback adsbdb)
      if (psRes.status === 'fulfilled' && psRes.value && psRes.value.ok) {
        try {
          const psJson: any = await psRes.value.json();
          const photos = psJson?.photos || [];
          if (photos.length > 0) {
            const p = photos[0];
            const imgUrl = p.thumbnail_large?.src || p.thumbnail?.src;
            if (imgUrl) {
              photo = {
                image_url: imgUrl,
                thumbnail_url: p.thumbnail?.src || imgUrl,
                photographer: p.photographer || 'Planespotters.net',
                source: 'Planespotters.net',
                link: p.link || undefined
              };
            }
          }
        } catch {}
      }
      if (!photo && adsbPhotoFallback) {
        photo = {
          image_url: adsbPhotoFallback,
          thumbnail_url: adsbPhotoFallback,
          photographer: 'Airport-Data.com',
          source: 'adsbdb'
        };
      }

      // C. Rota Origem -> Destino (adsbdb callsign)
      if (adsbRouteRes.status === 'fulfilled' && adsbRouteRes.value && adsbRouteRes.value.ok) {
        try {
          const rJson: any = await adsbRouteRes.value.json();
          const fr = rJson?.response?.flightroute;
          if (fr && (fr.origin || fr.destination)) {
            route = {
              callsign: fr.callsign || callsign,
              callsign_iata: fr.callsign_iata || null,
              airline_name: fr.airline?.name || null,
              origin: fr.origin
                ? {
                    iata: fr.origin.iata_code || null,
                    icao: fr.origin.icao_code || null,
                    name: fr.origin.name || null,
                    municipality: fr.origin.municipality || null,
                    country: fr.origin.country_name || null,
                    lat: fr.origin.latitude,
                    lon: fr.origin.longitude
                  }
                : null,
              destination: fr.destination
                ? {
                    iata: fr.destination.iata_code || null,
                    icao: fr.destination.icao_code || null,
                    name: fr.destination.name || null,
                    municipality: fr.destination.municipality || null,
                    country: fr.destination.country_name || null,
                    lat: fr.destination.latitude,
                    lon: fr.destination.longitude
                  }
                : null
            };
            if (!metadata.operator && fr.airline?.name) {
              metadata.operator = fr.airline.name;
            }
          }
        } catch {}
      }

      // D. Trajeto histórico recente (OpenSky Tracks API)
      if (openskyTrackRes.status === 'fulfilled' && openskyTrackRes.value && openskyTrackRes.value.ok) {
        try {
          const tJson: any = await openskyTrackRes.value.json();
          if (Array.isArray(tJson?.path)) {
            trail = tJson.path
              .filter((pt: any) => typeof pt[1] === 'number' && typeof pt[2] === 'number')
              .map((pt: any) => ({
                time: new Date((pt[0] || 0) * 1000).toISOString(),
                lat: pt[1],
                lon: pt[2],
                alt: typeof pt[3] === 'number' ? Math.round(pt[3] * 3.28084) : null
              }));
          }
        } catch {}
      }

      const finalResponse = new Response(
        JSON.stringify({ hex, metadata, photo, route, trail }),
        {
          headers: {
            ...corsHeaders,
            'Cache-Control': 'public, max-age=60, s-maxage=60'
          }
        }
      );

      ctx.waitUntil(cache.put(cacheReq, finalResponse.clone()));
      return finalResponse;
    }

    // 4. GRELHA METEOROLÓGICA MUNDIAL (OPEN-METEO: VENTO, TEMPERATURA, HUMIDADE)
    if (url.pathname === '/api/weather-grid') {
      const rawS = parseFloat(url.searchParams.get('south') || '36.5');
      const rawN = parseFloat(url.searchParams.get('north') || '44.5');
      const rawW = parseFloat(url.searchParams.get('west') || '-13.5');
      const rawE = parseFloat(url.searchParams.get('east') || '-3.5');

      const south = Math.max(-82, Math.min(82, isNaN(rawS) ? 36.5 : rawS));
      const north = Math.max(south + 0.5, Math.min(84, isNaN(rawN) ? 44.5 : rawN));
      const west = Math.max(-180, Math.min(179, isNaN(rawW) ? -13.5 : rawW));
      const east = Math.max(west + 0.5, Math.min(180, isNaN(rawE) ? -3.5 : rawE));

      // Arredonda PARA FORA a 0.5° para cobrir 100% do ecrã sem cortes nas margens
      const floorHalf = (v: number) => Math.floor(v * 2) / 2;
      const ceilHalf = (v: number) => Math.ceil(v * 2) / 2;
      const s = floorHalf(south);
      const n = Math.max(s + 0.5, ceilHalf(north));
      const w = floorHalf(west);
      const e = Math.max(w + 0.5, ceilHalf(east));

      const rows = 5;
      const cols = 5;
      const lats: number[] = [];
      const lons: number[] = [];

      for (let r = 0; r < rows; r++) {
        const lat = s + ((n - s) * r) / (rows - 1);
        for (let c = 0; c < cols; c++) {
          const lon = w + ((e - w) * c) / (cols - 1);
          lats.push(Number(lat.toFixed(3)));
          lons.push(Number(lon.toFixed(3)));
        }
      }

      const omUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lats.join(',')}&longitude=${lons.join(',')}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m&wind_speed_unit=kmh`;
      const data = await fetchJsonWithEdgeCache(
        `https://cache.staer.local/om-grid5/${s}/${n}/${w}/${e}`,
        omUrl,
        300,
        ctx,
        4500
      );

      if (!data) {
        return new Response(JSON.stringify({ error: 'Falha ao contactar Open-Meteo' }), {
          status: 502,
          headers: corsHeaders
        });
      }

      const arr = Array.isArray(data) ? data : [data];
      const points = arr.map((item: any, idx: number) => ({
        lat: lats[idx],
        lon: lons[idx],
        temp_c: item?.current?.temperature_2m ?? 0,
        humidity_pct: item?.current?.relative_humidity_2m ?? 0,
        wind_speed_kmh: item?.current?.wind_speed_10m ?? 0,
        wind_dir_deg: item?.current?.wind_direction_10m ?? 0
      }));

      return new Response(
        JSON.stringify({
          rows,
          cols,
          south: s,
          north: n,
          west: w,
          east: e,
          fetched_at: new Date().toISOString(),
          points
        }),
        {
          headers: {
            ...corsHeaders,
            'Cache-Control': 'public, max-age=300, s-maxage=300'
          }
        }
      );
    }

    // 5. BOLETINS METEOROLÓGICOS METAR (AVIATIONWEATHER.GOV - SEM CHAVE)
    if (url.pathname === '/api/metar') {
      const ids = (url.searchParams.get('ids') || 'LPPR,LPPT')
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => /^[A-Z0-9]{3,4}$/.test(s))
        .slice(0, 6);

      if (!ids.length) {
        return new Response(JSON.stringify([]), { headers: corsHeaders });
      }

      const target = `https://aviationweather.gov/api/data/metar?ids=${ids.join(',')}&format=json`;
      const raw = await fetchJsonWithEdgeCache(
        `https://cache.staer.local/metar/${ids.join('-')}`,
        target,
        300,
        ctx,
        3000
      );

      let reports = Array.isArray(raw)
        ? raw.map((m: any) => ({
            airport_icao: m.icaoId,
            name: m.name || null,
            metar_raw: m.rawOb || '',
            temp_c: typeof m.temp === 'number' ? m.temp : null,
            dewp_c: typeof m.dewp === 'number' ? m.dewp : null,
            wind_dir: typeof m.wdir === 'number' ? m.wdir : null,
            wind_speed_kt: typeof m.wspd === 'number' ? m.wspd : null,
            qnh_hpa: typeof m.altim === 'number' ? m.altim : null,
            visib: m.visib ? String(m.visib) : null,
            observed_at: m.reportTime || new Date().toISOString()
          }))
        : [];

      // Fallback para VATSIM METAR se AviationWeather falhar ou não devolver todos
      if (reports.length === 0) {
        const vatsimResults = await Promise.all(
          ids.map(async (icao) => {
            try {
              const r = await fetchWithTimeout(`https://metar.vatsim.net/metar.php?id=${icao}`, 2500);
              if (!r.ok) return null;
              const txt = await r.text();
              return parseRawMetar(icao, txt);
            } catch {
              return null;
            }
          })
        );
        reports = vatsimResults.filter(Boolean) as any[];
      }

      return new Response(JSON.stringify(reports), {
        headers: { ...corsHeaders, 'Cache-Control': 'public, max-age=300, s-maxage=300' }
      });
    }

    // 6. RADAR DE CHUVA / PRECIPITAÇÃO AO VIVO (RAINVIEWER - SEM CHAVE)
    if (url.pathname === '/api/rain-radar') {
      const data = await fetchJsonWithEdgeCache(
        `https://cache.staer.local/rainviewer-maps`,
        `https://api.rainviewer.com/public/weather-maps.json`,
        180,
        ctx,
        2500
      );

      const past = data?.radar?.past;
      const latest = Array.isArray(past) && past.length > 0 ? past[past.length - 1] : null;
      if (!data?.host || !latest?.path) {
        return new Response(JSON.stringify(null), { status: 502, headers: corsHeaders });
      }

      return new Response(
        JSON.stringify({
          tile_url: `${data.host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`,
          timestamp: latest.time
        }),
        { headers: { ...corsHeaders, 'Cache-Control': 'public, max-age=180, s-maxage=180' } }
      );
    }

    // 7. HISTÓRICO DE SNAPSHOTS PARA REPLAY (UC09 / UC10)
    if (url.pathname === '/api/snapshots') {
      const limit = Math.min(60, Math.max(5, parseInt(url.searchParams.get('limit') || '25', 10) || 25));
      const secretKey = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY;
      if (!env.SUPABASE_URL || !secretKey) {
        return new Response(JSON.stringify([]), { headers: corsHeaders });
      }

      try {
        const supabase = createClient(env.SUPABASE_URL, secretKey);
        const { data, error } = await supabase
          .from('snapshots')
          .select('id, recorded_at, aircraft_count, raw_payload')
          .order('recorded_at', { ascending: false })
          .limit(limit);

        if (error || !Array.isArray(data)) {
          return new Response(JSON.stringify([]), { headers: corsHeaders });
        }

        const stationLat = Number(env.STATION_LAT);
        const stationLon = Number(env.STATION_LON);
        const stationAltM = Number(env.STATION_ALT_M);

        const frames = data.reverse().map((row: any) => {
          const list = Array.isArray(row?.raw_payload?.aircraft) ? row.raw_payload.aircraft : [];
          const normalized = list
            .filter((ac: any) => ac && ac.hex)
            .map((ac: any) => {
              const hex = String(ac.hex).trim().toLowerCase();
              const lat = typeof ac.lat === 'number' ? ac.lat : null;
              const lon = typeof ac.lon === 'number' ? ac.lon : null;
              const speedKt = typeof ac.speed === 'number' ? Math.round(ac.speed) : null;
            const altFt = sanitizeAltFt(ac.altitude, speedKt);
              let distKm: number | null = null;
              let azimuth: number | null = null;
              let pNorm: number | null = null;
              const rssi = typeof ac.rssi === 'number' ? ac.rssi : -30.0;
              if (lat !== null && lon !== null) {
                distKm = Math.round(haversineKm(stationLat, stationLon, lat, lon) * 100) / 100;
                azimuth = Math.round(calculateAzimuth(stationLat, stationLon, lat, lon) * 10) / 10;
                pNorm = distKm > 0.001 ? Math.round((rssi + 20 * Math.log10(distKm)) * 100) / 100 : rssi;
              }
              return {
                hex,
                callsign: ac.flight ? String(ac.flight).trim() || null : null,
                lat,
                lon,
                altitude: altFt,
                speed: typeof ac.speed === 'number' ? Math.round(ac.speed) : null,
                track: typeof ac.track === 'number' ? Math.round(ac.track * 10) / 10 : null,
                vert_rate: typeof ac.vert_rate === 'number' ? ac.vert_rate : null,
                squawk: ac.squawk || null,
                rssi,
                distance_km: distKm,
                distance_nm: distKm !== null ? Math.round(distKm * 0.539957 * 10) / 10 : null,
                azimuth,
                elevation: lat !== null && lon !== null && distKm !== null ? Math.round(calculateElevation(distKm, (altFt ?? 0) * 0.3048, stationAltM) * 10) / 10 : null,
                p_norm: pNorm,
                source: 'replay'
              };
            });

          return {
            id: row.id,
            recorded_at: row.recorded_at,
            aircraft_count: normalized.length,
            aircraft: normalized
          };
        });

        return new Response(JSON.stringify(frames), { headers: corsHeaders });
      } catch {
        return new Response(JSON.stringify([]), { headers: corsHeaders });
      }
    }

    if (url.pathname.startsWith('/api/')) {
      return new Response(JSON.stringify({ error: 'Endpoint da API STAER não encontrado', path: url.pathname }), {
        status: 404,
        headers: corsHeaders
      });
    }

    // Ficheiros Estáticos do Frontend (React SPA) com proteção de cache e MIME
    if (env.ASSETS) {
      const assetRes = await env.ASSETS.fetch(request);
      const cType = assetRes.headers.get('content-type') || '';

      // Evita que pedidos a ficheiros /assets/*.js antigos devolvam index.html com status 200 (MIME error)
      if (url.pathname.startsWith('/assets/') && cType.includes('text/html')) {
        return new Response('Asset not found', { status: 404, headers: { 'Content-Type': 'text/plain' } });
      }

      const outHeaders = new Headers(assetRes.headers);
      outHeaders.set('X-Content-Type-Options', 'nosniff');
      outHeaders.set('X-Frame-Options', 'DENY');
      outHeaders.set('Referrer-Policy', 'strict-origin-when-cross-origin');
      outHeaders.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
      outHeaders.set(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self' 'unsafe-inline' blob:; worker-src 'self' blob:; child-src 'self' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src * data: blob:; connect-src *; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
      );
      if (url.pathname.startsWith('/assets/')) {
        outHeaders.set('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (cType.includes('text/html') || url.pathname === '/' || url.pathname.endsWith('.html')) {
        outHeaders.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      }
      return new Response(assetRes.body, {
        status: assetRes.status,
        statusText: assetRes.statusText,
        headers: outHeaders
      });
    }

    return new Response(JSON.stringify({ message: 'STAER Cloudflare Worker Operacional', status: 'online' }), {
      headers: corsHeaders
    });
  },

  /**
   * TAREFA AGENDADA (CRON TRIGGER A CADA 1 MINUTO — UC06)
   * Persiste snapshots no Supabase (PostgreSQL JSONB) - Zero R2, Zero Cartão
   */
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    const now = new Date();
    try {
      const res = await fetch(env.DUMP1090_URL, {
        headers: { 'User-Agent': CONTACT_UA }
      });

      if (!res.ok) {
        console.error(`[CRON ERROR] Dump1090 HTTP ${res.status}`);
        return;
      }

      const rawData: any = await res.json();
      const secretKey = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
      if (env.SUPABASE_URL && secretKey) {
        const supabase = createClient(env.SUPABASE_URL, secretKey);
        const aircraftList = rawData.aircraft || [];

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
      }
    } catch (err: any) {
      console.error(`[CRON EXCEPTION] Falha ao processar snapshot: ${err.message}`);
    }
  }
};
