/**
 * STAER — Sistema de Telemetria Modo S
 * Modelos e Interfaces Partilhadas em TypeScript (.ts)
 */

export type TrafficScope = 'global' | 'region' | 'dee';
export type WeatherLayerMode = 'none' | 'wind' | 'temperature' | 'humidity' | 'rain';
export type ActiveView = 'radar' | 'sim3d' | 'radar3d' | 'flights' | 'rf' | 'replay';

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
  registration?: string | null;
  manufacturer?: string | null;
  model?: string | null;
  type_code?: string | null;
  operator?: string | null;
  operator_icao?: string | null;
  callsign?: string | null;
  country?: string | null;
}

export interface AirportWaypoint {
  iata?: string | null;
  icao?: string | null;
  name?: string | null;
  municipality?: string | null;
  country?: string | null;
  lat: number;
  lon: number;
}

export interface FlightRouteInfo {
  callsign?: string | null;
  callsign_iata?: string | null;
  airline_name?: string | null;
  origin?: AirportWaypoint | null;
  destination?: AirportWaypoint | null;
}

export interface AircraftPhoto {
  image_url: string;
  thumbnail_url?: string;
  photographer: string;
  source?: string;
  link?: string;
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
  route?: FlightRouteInfo | null;
  trail: AircraftTrailPoint[];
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
  registration?: string | null;
  type_code?: string | null;
  model?: string | null;
  operator?: string | null;
  origin_country?: string | null;
  source?: 'rx_dee' | 'adsb_lol' | 'adsb_fi' | 'opensky' | string;
  wind_dir?: number | null;
  wind_speed_kt?: number | null;
  oat_c?: number | null;
  mach?: number | null;
}

export interface LiveTrafficResponse {
  now: number;
  total: number;
  total_global?: number;
  scope?: TrafficScope;
  sources?: string[];
  aircraft: AircraftTelemetry[];
  station?: {
    lat: number;
    lon: number;
    name: string;
  };
}

export interface FilterParams {
  scope?: TrafficScope;
  lat?: number;
  lon?: number;
  dist?: number;
  south?: number;
  north?: number;
  west?: number;
  east?: number;
  zoom?: number;
  min_alt?: number;
  max_alt?: number;
  operator?: string;
  min_rssi?: number;
  search_query?: string;
}

export interface WeatherGridPoint {
  lat: number;
  lon: number;
  temp_c: number;
  humidity_pct: number;
  wind_speed_kmh: number;
  wind_dir_deg: number;
}

export interface WeatherGridResponse {
  rows: number;
  cols: number;
  south: number;
  north: number;
  west: number;
  east: number;
  fetched_at: string;
  points: WeatherGridPoint[];
}

export interface WeatherReport {
  airport_icao: string;
  name?: string | null;
  metar_raw: string;
  temp_c?: number | null;
  dewp_c?: number | null;
  wind_dir?: number | null;
  wind_speed_kt?: number | null;
  qnh_hpa?: number | null;
  visib?: string | null;
  observed_at: string;
}

export interface RainRadarInfo {
  tile_url: string;
  timestamp: number;
}

export interface SnapshotFrame {
  id: string | number;
  recorded_at: string;
  aircraft_count: number;
  aircraft: AircraftTelemetry[];
}
