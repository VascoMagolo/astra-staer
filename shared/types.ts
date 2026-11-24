/**
 * STAER — Sistema de Telemetria Modo S
 * Modelos e Interfaces Partilhadas em TypeScript (.ts)
 */

export interface ReceiverStation {
  id: string;
  name: string;
  lat: number;
  lon: number;
  altitude_m: number;
  frequency_mhz: number;
  gain_db?: number;
  description?: string;
}

export interface AircraftPosition {
  id?: number;
  hex: string;
  recorded_at: string;
  lat: number | null;
  lon: number | null;
  altitude_baro: number | null;
  altitude_geom?: number | null;
  speed: number | null;
  track: number | null;
  vertical_rate: number | null;
  squawk: string | null;
  rssi: number;
  distance_km: number | null;
  distance_nm: number | null;
  azimuth_deg: number | null;
  elevation_deg: number | null;
  p_norm: number | null;
  source?: string;
}

export interface AircraftMetadata {
  registration?: string;
  manufacturer?: string;
  model?: string;
  type_code?: string;
  operator?: string;
  operator_icao?: string;
  callsign?: string;
}

export interface AircraftPhoto {
  image_url: string;
  thumbnail_url?: string;
  photographer: string;
  source?: string;
}

export interface AircraftTrailPoint {
  lat: number;
  lon: number;
  alt: number | null;
  time: string;
}

export interface AircraftEnrichedDetails {
  hex: string;
  metadata: AircraftMetadata;
  photo: AircraftPhoto | null;
  trail: AircraftTrailPoint[];
}

export interface LiveTrafficResponse {
  now: number;
  total: number;
  aircraft: AircraftTelemetry[];
  station?: {
    lat: number;
    lon: number;
    name: string;
  };
}

export interface AircraftTelemetry {
  hex: string;
  callsign: string | null;
  lat: number | null;
  lon: number | null;
  altitude: number | null;
  speed: number | null;
  track: number | null;
  vert_rate: number | null;
  squawk: string | null;
  rssi: number;
  distance_km: number | null;
  distance_nm: number | null;
  azimuth: number | null;
  elevation: number | null;
  p_norm: number | null;
}

export interface FilterParams {
  min_alt?: number;
  max_alt?: number;
  operator?: string;
  min_rssi?: number;
  search_query?: string;
}

export interface WeatherReport {
  airport_icao: string;
  metar_raw: string;
  temp_c?: number;
  wind_dir?: number;
  wind_speed_kt?: number;
  qnh_hpa?: number;
  observed_at: string;
}
