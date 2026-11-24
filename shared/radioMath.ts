/**
 * STAER — Biblioteca Geodésica e Eletromagnética em TypeScript (.ts)
 * Cálculos matemáticos de Haversine, Distância Oblíqua 3D, Azimute e FSPL.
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
