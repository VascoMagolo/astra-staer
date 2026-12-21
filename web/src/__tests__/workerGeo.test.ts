import { describe, expect, it } from 'vitest';
import {
  calculateAzimuth,
  calculateElevation,
  haversineKm,
  parseRawMetar,
  sanitizeAltFt
} from '../../../worker/src/geo';

describe('worker/src/geo', () => {
  it('computes haversine distance accurately', () => {
    expect(haversineKm(41.1785, -8.608, 41.1785, -8.608)).toBeCloseTo(0, 6);
    const portoLisbon = haversineKm(41.1785, -8.608, 38.7742, -9.1342);
    expect(portoLisbon).toBeGreaterThan(265);
    expect(portoLisbon).toBeLessThan(285);
  });

  it('computes azimuth and elevation angles', () => {
    expect(calculateAzimuth(0, 0, 5, 0)).toBeCloseTo(0, 1);
    expect(calculateAzimuth(0, 0, 0, 5)).toBeCloseTo(90, 1);
    expect(calculateAzimuth(0, 0, -5, 0)).toBeCloseTo(180, 1);
    expect(calculateAzimuth(0, 0, 0, -5)).toBeCloseTo(270, 1);
    expect(calculateElevation(10, 10150, 150)).toBeCloseTo(45, 1);
    expect(calculateElevation(0, 500, 150)).toBe(90);
  });

  it('parses standard METAR strings with wind, temperature and QNH', () => {
    const metar = parseRawMetar('lppr', 'LPPR 211030Z 27012KT CAVOK 18/11 Q1022');
    expect(metar).not.toBeNull();
    expect(metar?.airport_icao).toBe('LPPR');
    expect(metar?.wind_dir).toBe(270);
    expect(metar?.wind_speed_kt).toBe(12);
    expect(metar?.temp_c).toBe(18);
    expect(metar?.dewp_c).toBe(11);
    expect(metar?.qnh_hpa).toBe(1022);
    expect(metar?.visib).toBe('10 km+');
  });

  it('parses negative temperatures, VRB wind and altimeter A-format QNH', () => {
    const metar = parseRawMetar('KJFK', 'KJFK 211051Z VRB05KT M02/M08 A2992');
    expect(metar?.wind_dir).toBeNull();
    expect(metar?.wind_speed_kt).toBe(5);
    expect(metar?.temp_c).toBe(-2);
    expect(metar?.dewp_c).toBe(-8);
    expect(metar?.qnh_hpa).toBe(1013);
    expect(parseRawMetar('LPPR', '   ')).toBeNull();
  });

  it('sanitizes barometric altitudes including ground and low negative noise', () => {
    expect(sanitizeAltFt('ground', 0)).toBe(0);
    expect(sanitizeAltFt(-120, 40)).toBe(0);
    expect(sanitizeAltFt(-120, 220)).toBe(-120);
    expect(sanitizeAltFt(35000.4, 460)).toBe(35000);
    expect(sanitizeAltFt(null, 200)).toBeNull();
    expect(sanitizeAltFt(NaN, 200)).toBeNull();
  });
});
