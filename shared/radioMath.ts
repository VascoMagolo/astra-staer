/**
 * STAER — Biblioteca Geodésica e Eletromagnética em TypeScript (.ts)
 * Cálculos matemáticos de Haversine, Distância Oblíqua 3D, Azimute, FSPL e Arcos Ortodrómicos.
 */

export const STATION_COORDINATES = {
  lat: 41.1785,
  lon: -8.6080,
  altitude_m: 150.0,
  name: "Estação SSR DEE - ISEP"
};

/**
 * Distância de grande círculo (Haversine) entre dois pontos geodésicos em km
 */
export function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371.0; // Raio médio da Terra em km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Interpolação esférica (Grande Círculo / Ortodrómica) para desenhar rotas aéreas curvas no mapa
 */
export function buildGreatCircleArc(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  segments: number = 48
): [number, number][] {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;

  const p1 = toRad(lat1);
  const l1 = toRad(lon1);
  const p2 = toRad(lat2);
  const l2 = toRad(lon2);

  const x1 = Math.cos(p1) * Math.cos(l1);
  const y1 = Math.cos(p1) * Math.sin(l1);
  const z1 = Math.sin(p1);

  const x2 = Math.cos(p2) * Math.cos(l2);
  const y2 = Math.cos(p2) * Math.sin(l2);
  const z2 = Math.sin(p2);

  const dot = Math.max(-1, Math.min(1, x1 * x2 + y1 * y2 + z1 * z2));
  const omega = Math.acos(dot);

  if (omega < 0.0001) {
    return [
      [lat1, lon1],
      [lat2, lon2]
    ];
  }

  const sinOmega = Math.sin(omega);
  const points: [number, number][] = [];

  for (let i = 0; i <= segments; i++) {
    const f = i / segments;
    const a = Math.sin((1 - f) * omega) / sinOmega;
    const b = Math.sin(f * omega) / sinOmega;

    const x = a * x1 + b * x2;
    const y = a * y1 + b * y2;
    const z = a * z1 + b * z2;

    const lat = toDeg(Math.atan2(z, Math.sqrt(x * x + y * y)));
    let lon = toDeg(Math.atan2(y, x));
    if (points.length > 0) {
      const prevLon = points[points.length - 1][1];
      while (lon - prevLon > 180) lon -= 360;
      while (lon - prevLon < -180) lon += 360;
    }
    points.push([lat, lon]);
  }

  return points;
}

/**
 * Distância tridimensional oblíqua (Slant Range) em km
 */
export function slantRangeKm(
  groundDistanceKm: number,
  aircraftAltM: number,
  stationAltM: number = STATION_COORDINATES.altitude_m
): number {
  const deltaHKm = (aircraftAltM - stationAltM) / 1000.0;
  return Math.sqrt(groundDistanceKm * groundDistanceKm + deltaHKm * deltaHKm);
}

/**
 * Cálculo do Azimute verdadeiro (0° a 360°) da Antena para a Aeronave
 */
export function calculateAzimuthDeg(latRx: number, lonRx: number, latTx: number, lonTx: number): number {
  const phi1 = latRx * (Math.PI / 180);
  const phi2 = latTx * (Math.PI / 180);
  const deltaLon = (lonTx - lonRx) * (Math.PI / 180);

  const y = Math.sin(deltaLon) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLon);
  const az = Math.atan2(y, x) * (180 / Math.PI);
  return (az + 360.0) % 360.0;
}

/**
 * Perda de propagação em espaço livre (FSPL) a 1090 MHz em dB
 */
export function calculateFsplDb(distKm: number, freqMhz: number = 1090.0): number {
  if (distKm <= 0.001) return 0.0;
  return 20.0 * Math.log10(distKm) + 20.0 * Math.log10(freqMhz) + 32.44;
}

/**
 * Potência Normalizada P_norm = RSSI + 20*log10(d_km)
 */
export function calculateNormalizedPower(rssiDb: number, distKm: number): number {
  if (distKm <= 0.001) return rssiDb;
  return rssiDb + 20.0 * Math.log10(distKm);
}

/**
 * Converte Pés (ft) para Metros (m)
 */
export function feetToMeters(feet: number): number {
  return feet * 0.3048;
}

/**
 * Converte Quilómetros (km) para Milhas Náuticas (NM)
 */
export function kmToNauticalMiles(km: number): number {
  return km * 0.539957;
}
