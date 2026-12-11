import { describe, expect, it } from 'vitest';
import {
  STATION_COORDINATES,
  buildGreatCircleArc,
  calculateAzimuthDeg,
  calculateFsplDb,
  calculateNormalizedPower,
  feetToMeters,
  haversineDistanceKm,
  kmToNauticalMiles,
  slantRangeKm
} from '../../../shared/radioMath';

describe('shared/radioMath', () => {
  it('calculates zero distance for identical coordinates', () => {
    const d = haversineDistanceKm(
      STATION_COORDINATES.lat,
      STATION_COORDINATES.lon,
      STATION_COORDINATES.lat,
      STATION_COORDINATES.lon
    );
    expect(d).toBeCloseTo(0, 6);
  });

  it('calculates Porto (ISEP) to Lisbon distance accurately (~275-282 km)', () => {
    const d = haversineDistanceKm(STATION_COORDINATES.lat, STATION_COORDINATES.lon, 38.7742, -9.1342);
    expect(d).toBeGreaterThan(265);
    expect(d).toBeLessThan(285);
  });

  it('calculates cardinal azimuths correctly', () => {
    expect(calculateAzimuthDeg(0, 0, 10, 0)).toBeCloseTo(0, 1);
    expect(calculateAzimuthDeg(0, 0, 0, 10)).toBeCloseTo(90, 1);
    expect(calculateAzimuthDeg(0, 0, -10, 0)).toBeCloseTo(180, 1);
    expect(calculateAzimuthDeg(0, 0, 0, -10)).toBeCloseTo(270, 1);
  });

  it('computes 3D slant range greater than or equal to ground distance', () => {
    const groundKm = 100;
    const slant = slantRangeKm(groundKm, 10150, 150);
    expect(slant).toBeCloseTo(Math.sqrt(100 * 100 + 10 * 10), 4);
  });

  it('computes 1090 MHz FSPL and normalized power', () => {
    expect(calculateFsplDb(0)).toBe(0);
    expect(calculateFsplDb(1, 1090)).toBeCloseTo(20 * Math.log10(1090) + 32.44, 3);
    expect(calculateNormalizedPower(-25, 10)).toBeCloseTo(-5, 4);
    expect(calculateNormalizedPower(-25, 0)).toBe(-25);
  });

  it('converts feet to meters and km to nautical miles', () => {
    expect(feetToMeters(10000)).toBeCloseTo(3048, 2);
    expect(kmToNauticalMiles(1.852)).toBeCloseTo(1, 2);
  });

  it('builds great circle arc with expected endpoint continuity', () => {
    const arc = buildGreatCircleArc(41.18, -8.61, 35.55, 139.78, 24);
    expect(arc).toHaveLength(25);
    expect(arc[0][0]).toBeCloseTo(41.18, 2);
    expect(arc[arc.length - 1][0]).toBeCloseTo(35.55, 2);
  });
});
