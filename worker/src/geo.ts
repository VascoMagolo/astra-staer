/**
 * STAER — Funções Geodésicas, Parsing METAR e Normalização de Telemetria
 */

export const CONTACT_UA = 'STAER-FlightRadar/2.0 (+https://github.com/VascoMagolo/astra-staer)';

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371.0;
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function calculateAzimuth(latRx: number, lonRx: number, latTx: number, lonTx: number): number {
  const phi1 = latRx * (Math.PI / 180);
  const phi2 = latTx * (Math.PI / 180);
  const deltaLon = (lonTx - lonRx) * (Math.PI / 180);
  const y = Math.sin(deltaLon) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLon);
  return (Math.atan2(y, x) * (180 / Math.PI) + 360.0) % 360.0;
}

export function calculateElevation(groundKm: number, altAircraftM: number, altStationM: number): number {
  const deltaHKm = (altAircraftM - altStationM) / 1000.0;
  if (groundKm <= 0.001) return deltaHKm >= 0 ? 90.0 : -90.0;
  return Math.atan2(deltaHKm, groundKm) * (180 / Math.PI);
}

export function parseRawMetar(icao: string, rawLine: string) {
  const raw = rawLine.trim();
  if (!raw) return null;
  let windDir: number | null = null;
  let windKt: number | null = null;
  const wMatch = raw.match(/\b(\d{3}|VRB)(\d{2,3})(?:G\d{2,3})?KT\b/);
  if (wMatch) {
    windDir = wMatch[1] === 'VRB' ? null : parseInt(wMatch[1], 10);
    windKt = parseInt(wMatch[2], 10);
  }
  let tempC: number | null = null;
  let dewpC: number | null = null;
  const tMatch = raw.match(/\b(M?\d{2})\/(M?\d{2})\b/);
  if (tMatch) {
    tempC = parseInt(tMatch[1].replace('M', '-'), 10);
    dewpC = parseInt(tMatch[2].replace('M', '-'), 10);
  }
  let qnhHpa: number | null = null;
  const qMatch = raw.match(/\bQ(\d{4})\b/);
  if (qMatch) {
    qnhHpa = parseInt(qMatch[1], 10);
  } else {
    const aMatch = raw.match(/\bA(\d{4})\b/);
    if (aMatch) qnhHpa = Math.round((parseInt(aMatch[1], 10) / 100) * 33.8639);
  }
  return {
    airport_icao: icao.toUpperCase(),
    name: null,
    metar_raw: raw,
    temp_c: tempC,
    dewp_c: dewpC,
    wind_dir: windDir,
    wind_speed_kt: windKt,
    qnh_hpa: qnhHpa,
    visib: raw.includes('CAVOK') ? '10 km+' : null,
    observed_at: new Date().toISOString()
  };
}

export function sanitizeAltFt(alt: unknown, speed: unknown): number | null {
  if (alt === 'ground') return 0;
  if (typeof alt !== 'number' || Number.isNaN(alt)) return null;
  if (alt < 0 && alt > -600 && (typeof speed !== 'number' || speed < 150)) return 0;
  return Math.round(alt);
}

export async function fetchWithTimeout(targetUrl: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(targetUrl, {
      headers: { 'User-Agent': CONTACT_UA, Accept: 'application/json' },
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
  }
}
