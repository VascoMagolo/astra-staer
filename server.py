"""
STAER — Servidor de Telemetria Modo S (Python / FastAPI)
Cumprimento estrito do enunciado: recolha, manutenção em BD local e visualização.
"""

import math
import sqlite3
import asyncio
import os
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional, Dict, Any, List

import httpx
from fastapi import FastAPI, Query, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel

# ============================================================================
# CONFIGURAÇÕES DA ESTAÇÃO TERRESTRE RECETORA (DEE / ISEP)
# ============================================================================
STATION_LAT = 41.1785
STATION_LON = -8.6080
STATION_ALT_M = 150.0
DUMP1090_URL = "https://ads-b.jcboliveira.xyz/dump1090/data/aircraft.json"
DUMP1090_RECEIVER_URL = "https://ads-b.jcboliveira.xyz/dump1090/data/receiver.json"
CONTACT_UA = "STAER-FlightRadar/2.0 (+https://github.com/VascoMagolo/astra-staer)"

# Supabase (Configuração opcional em nuvem)
SUPABASE_URL = os.environ.get("SUPABASE_URL")
SUPABASE_KEY = os.environ.get("SUPABASE_SECRET_KEY") or os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or os.environ.get("SUPABASE_KEY")

DATA_DIR = Path(__file__).parent / "data"
DB_PATH = DATA_DIR / "staer_radar.db"
FRONTEND_DIR = Path(__file__).parent / "frontend"

# ============================================================================
# MODELOS MATEMÁTICOS DE RÁDIO E GEODÉSIA
# ============================================================================
def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6371.0  # Raio médio da Terra em km
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lon2 - lon1)

    a = math.sin(delta_phi / 2)**2 + math.cos(phi1) * math.cos(phi2) * math.sin(delta_lambda / 2)**2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return R * c

def slant_range_km(ground_km: float, alt_aircraft_m: float, alt_station_m: float = STATION_ALT_M) -> float:
    delta_h_km = (alt_aircraft_m - alt_station_m) / 1000.0
    return math.sqrt(ground_km**2 + delta_h_km**2)

def calculate_azimuth(lat_rx: float, lon_rx: float, lat_tx: float, lon_tx: float) -> float:
    phi1, phi2 = math.radians(lat_rx), math.radians(lat_tx)
    delta_lambda = math.radians(lon_tx - lon_rx)

    y = math.sin(delta_lambda) * math.cos(phi2)
    x = math.cos(phi1) * math.sin(phi2) - math.sin(phi1) * math.cos(phi2) * math.cos(delta_lambda)
    az = math.degrees(math.atan2(y, x))
    return (az + 360.0) % 360.0

def calculate_elevation(ground_km: float, alt_aircraft_m: float, alt_station_m: float = STATION_ALT_M) -> float:
    delta_h_km = (alt_aircraft_m - alt_station_m) / 1000.0
    if ground_km <= 0.001:
        return 90.0 if delta_h_km >= 0 else -90.0
    return math.degrees(math.atan2(delta_h_km, ground_km))

def calculate_fspl_db(dist_km: float, freq_mhz: float = 1090.0) -> float:
    if dist_km <= 0.001:
        return 0.0
    return 20.0 * math.log10(dist_km) + 20.0 * math.log10(freq_mhz) + 32.44

def calculate_p_norm(rssi_dbfs: float, dist_km: float) -> float:
    if dist_km <= 0.001:
        return rssi_dbfs
    return rssi_dbfs + 20.0 * math.log10(dist_km)

# ============================================================================
# GESTÃO DA BASE DE DADOS LOCAL (SQLITE COM MODO WAL)
# ============================================================================
def init_db():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    # Ativação do modo WAL para leituras concorrentes ultrarrápidas sem lock
    cursor.execute("PRAGMA journal_mode=WAL;")
    cursor.execute("PRAGMA synchronous=NORMAL;")

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS aircraft (
        hex TEXT PRIMARY KEY,
        registration TEXT,
        manufacturer TEXT,
        model TEXT,
        type_code TEXT,
        operator TEXT,
        callsign TEXT,
        first_seen TIMESTAMP NOT NULL,
        last_seen TIMESTAMP NOT NULL
    );
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS positions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        hex TEXT NOT NULL,
        recorded_at TIMESTAMP NOT NULL,
        lat REAL,
        lon REAL,
        altitude_baro INTEGER,
        speed REAL,
        track REAL,
        vertical_rate INTEGER,
        squawk TEXT,
        rssi REAL NOT NULL,
        distance_km REAL,
        azimuth_deg REAL,
        elevation_deg REAL,
        p_norm REAL,
        source TEXT DEFAULT 'rx_dee',
        FOREIGN KEY (hex) REFERENCES aircraft(hex)
    );
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS routes_cache (
        callsign TEXT PRIMARY KEY,
        origin_icao TEXT,
        destination_icao TEXT,
        origin_iata TEXT,
        destination_iata TEXT,
        flight_number TEXT,
        cached_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS aircraft_media (
        hex TEXT PRIMARY KEY,
        image_url TEXT NOT NULL,
        thumbnail_url TEXT,
        photographer TEXT,
        cached_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    """)

    cursor.execute("CREATE INDEX IF NOT EXISTS idx_positions_hex_time ON positions(hex, recorded_at DESC);")
    conn.commit()
    conn.close()

# Inicializa base de dados
init_db()

# ============================================================================
# APLICAÇÃO FASTAPI
# ============================================================================
app = FastAPI(
    title="STAER Telemetry Engine",
    description="Sistema de Telemetria Modo S (STAER) — Processo Unificado / Trabalho 2",
    version="2.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Caches em memória por fonte
latest_telemetry_cache: Dict[str, Any] = {"now": 0, "aircraft": []}
cache_timestamp: float = 0.0
opensky_cache: Dict[str, Any] = {"ts": 0.0, "states": []}
adsbfi_cache: Dict[str, Any] = {}
weather_cache: Dict[str, Any] = {}

async def sync_to_supabase(records: List[Dict[str, Any]], now_utc: str):
    """Sincroniza aeronaves e posições ativas com o Supabase de forma assíncrona."""
    if not SUPABASE_URL or not SUPABASE_KEY:
        return
    try:
        headers = {
            "apikey": SUPABASE_KEY,
            "Authorization": f"Bearer {SUPABASE_KEY}",
            "Content-Type": "application/json",
            "Prefer": "resolution=merge-duplicates"
        }
        async with httpx.AsyncClient(timeout=4.0) as client:
            aircraft_rows = [
                {"hex": r["hex"], "callsign": r["callsign"], "last_seen": now_utc}
                for r in records if r.get("hex")
            ]
            if aircraft_rows:
                await client.post(f"{SUPABASE_URL}/rest/v1/aircraft", headers=headers, json=aircraft_rows)
    except Exception:
        pass

@app.get("/api/health")
async def get_health():
    """Diagnóstico rápido das fontes de telemetria e da base de dados SQLite local."""
    started = time.perf_counter()

    async def probe(url: str, timeout_s: float = 2.0) -> Dict[str, Any]:
        t0 = time.perf_counter()
        try:
            async with httpx.AsyncClient(timeout=timeout_s, headers={"User-Agent": CONTACT_UA}) as client:
                res = await client.get(url)
            return {
                "status": "ok" if res.is_success else "degraded",
                "http_status": res.status_code,
                "latency_ms": round((time.perf_counter() - t0) * 1000),
            }
        except Exception as exc:
            return {
                "status": "unreachable",
                "error": str(exc),
                "latency_ms": round((time.perf_counter() - t0) * 1000),
            }

    adsb_lol, adsb_fi, dump_dee = await asyncio.gather(
        probe(f"https://api.adsb.lol/v2/lat/{STATION_LAT}/lon/{STATION_LON}/dist/50"),
        probe(f"https://opendata.adsb.fi/api/v2/lat/{STATION_LAT}/lon/{STATION_LON}/dist/50"),
        probe(DUMP1090_URL, 1.5),
    )

    sqlite_status: Dict[str, Any] = {"status": "ok", "path": str(DB_PATH)}
    try:
        conn = sqlite3.connect(DB_PATH)
        conn.execute("SELECT 1").fetchone()
        conn.close()
    except Exception as exc:
        sqlite_status = {"status": "error", "error": str(exc)}

    overall_ok = (
        adsb_lol["status"] == "ok"
        or adsb_fi["status"] == "ok"
        or dump_dee["status"] == "ok"
    )
    return JSONResponse(
        status_code=200 if overall_ok else 503,
        headers={"Cache-Control": "no-store"},
        content={
            "status": "healthy" if overall_ok else "degraded",
            "service": "staer-fastapi-local",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "total_check_ms": round((time.perf_counter() - started) * 1000),
            "station": {
                "id": "rx_dee",
                "lat": STATION_LAT,
                "lon": STATION_LON,
                "altitude_m": STATION_ALT_M,
            },
            "sources": {
                "adsb_lol": adsb_lol,
                "adsb_fi": adsb_fi,
                "dump1090_dee": dump_dee,
                "sqlite": sqlite_status,
            },
        },
    )

@app.get("/api/receiver")
def get_receiver_station():
    """Devolve a localização e configuração da antena do DEE / ISEP."""
    return {
        "id": "rx_dee",
        "name": "Estação SSR DEE - ISEP (Porto)",
        "lat": STATION_LAT,
        "lon": STATION_LON,
        "altitude_m": STATION_ALT_M,
        "frequency_mhz": 1090.0,
        "gain_db": 49.6,
        "description": "Antena do Departamento de Engenharia Eletrotécnica"
    }

@app.get("/api/live-traffic")
async def get_live_traffic(
    scope: str = "global",
    lat: Optional[float] = None,
    lon: Optional[float] = None,
    dist: int = 250,
    south: Optional[float] = None,
    north: Optional[float] = None,
    west: Optional[float] = None,
    east: Optional[float] = None,
    zoom: int = 8,
    min_alt: Optional[int] = None,
    max_alt: Optional[int] = None,
    operator: Optional[str] = None,
    min_rssi: Optional[float] = None
):
    """
    Telemetria em tempo real multi-fonte (Global OpenSky + Regional adsb.fi + Antena DEE),
    com enriquecimento direto de modelo/matrícula e persistência em SQLite WAL.
    """
    global latest_telemetry_cache, cache_timestamp, opensky_cache, adsbfi_cache
    now_ts = asyncio.get_event_loop().time()
    scope_clean = scope.lower().strip()
    focus_lat = max(-85.0, min(85.0, lat if lat is not None else STATION_LAT))
    focus_lon = max(-180.0, min(180.0, lon if lon is not None else STATION_LON))
    snap_lat = round(focus_lat * 2) / 2
    snap_lon = round(focus_lon * 2) / 2
    req_dist = max(25, min(250, dist))

    # 1. Estação DEE (TTL 2s)
    if now_ts - cache_timestamp > 2.0 or not latest_telemetry_cache["aircraft"]:
        try:
            async with httpx.AsyncClient(timeout=4.0, headers={"User-Agent": CONTACT_UA}) as client:
                res = await client.get(DUMP1090_URL)
                if res.status_code == 200:
                    raw_data = res.json()
                    raw_aircraft = raw_data.get("aircraft", [])
                    processed = []
                    now_utc = datetime.now(timezone.utc).isoformat()

                    conn = sqlite3.connect(DB_PATH)
                    cursor = conn.cursor()

                    for ac in raw_aircraft:
                        hex_code = ac.get("hex", "").strip().lower()
                        if not hex_code:
                            continue

                        ac_lat = ac.get("lat")
                        ac_lon = ac.get("lon")
                        alt_ft = ac.get("altitude")
                        speed = ac.get("speed")
                        track = ac.get("track")
                        vert_rate = ac.get("vert_rate")
                        squawk = ac.get("squawk")
                        rssi = ac.get("rssi", -30.0)
                        callsign = ac.get("flight", "").strip() or None

                        dist_km = None
                        slant_km = None
                        azimuth = None
                        elevation = None
                        p_norm = None

                        if ac_lat is not None and ac_lon is not None:
                            dist_km = round(haversine_km(STATION_LAT, STATION_LON, ac_lat, ac_lon), 2)
                            alt_m = (alt_ft * 0.3048) if isinstance(alt_ft, (int, float)) else STATION_ALT_M
                            slant_km = round(slant_range_km(dist_km, alt_m, STATION_ALT_M), 2)
                            azimuth = round(calculate_azimuth(STATION_LAT, STATION_LON, ac_lat, ac_lon), 1)
                            elevation = round(calculate_elevation(dist_km, alt_m, STATION_ALT_M), 1)
                            p_norm = round(calculate_p_norm(rssi, dist_km), 2)

                            cursor.execute("""
                            INSERT INTO positions (hex, recorded_at, lat, lon, altitude_baro, speed, track, vertical_rate, squawk, rssi, distance_km, azimuth_deg, elevation_deg, p_norm)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                            """, (hex_code, now_utc, ac_lat, ac_lon, alt_ft if isinstance(alt_ft, int) else None, speed, track, vert_rate, squawk, rssi, slant_km, azimuth, elevation, p_norm))

                        cursor.execute("""
                        INSERT INTO aircraft (hex, callsign, first_seen, last_seen)
                        VALUES (?, ?, ?, ?)
                        ON CONFLICT(hex) DO UPDATE SET
                            callsign = COALESCE(EXCLUDED.callsign, aircraft.callsign),
                            last_seen = EXCLUDED.last_seen
                        """, (hex_code, callsign, now_utc, now_utc))

                        processed.append({
                            "hex": hex_code,
                            "callsign": callsign,
                            "lat": ac_lat,
                            "lon": ac_lon,
                            "altitude": alt_ft,
                            "speed": speed,
                            "track": track,
                            "vert_rate": vert_rate,
                            "squawk": squawk,
                            "rssi": rssi,
                            "distance_km": slant_km,
                            "distance_nm": round(slant_km * 0.539957, 1) if slant_km else None,
                            "azimuth": azimuth,
                            "elevation": elevation,
                            "p_norm": p_norm,
                            "source": "rx_dee"
                        })

                    conn.commit()
                    conn.close()

                    if SUPABASE_URL and SUPABASE_KEY and processed:
                        asyncio.create_task(sync_to_supabase(processed, now_utc))

                    latest_telemetry_cache = {
                        "now": raw_data.get("now", int(datetime.now().timestamp())),
                        "aircraft": processed,
                        "station": {
                            "lat": STATION_LAT,
                            "lon": STATION_LON,
                            "name": "DEE / ISEP (Porto)"
                        }
                    }
                    cache_timestamp = now_ts
        except Exception:
            pass

    # 2. Fontes Regionais e Globais paralelas (adsb.fi + OpenSky)
    async def fetch_adsbfi():
        if scope_clean == "dee":
            return []
        key = f"{snap_lat}:{snap_lon}:{req_dist}"
        cached = adsbfi_cache.get(key)
        if cached and now_ts - cached["ts"] < 4.0:
            return cached["aircraft"]
        try:
            async with httpx.AsyncClient(timeout=4.0, headers={"User-Agent": CONTACT_UA}) as client:
                r = await client.get(f"https://opendata.adsb.fi/api/v2/lat/{snap_lat}/lon/{snap_lon}/dist/{req_dist}")
                if r.status_code == 200:
                    data = r.json().get("aircraft", [])
                    adsbfi_cache[key] = {"ts": now_ts, "aircraft": data}
                    return data
                r2 = await client.get(f"https://api.adsb.lol/v2/lat/{snap_lat}/lon/{snap_lon}/dist/{req_dist}")
                if r2.status_code == 200:
                    data = r2.json().get("ac", [])
                    adsbfi_cache[key] = {"ts": now_ts, "aircraft": data}
                    return data
        except Exception:
            pass
        return cached["aircraft"] if cached else []

    use_bbox = (
        south is not None and north is not None and west is not None and east is not None
        and zoom >= 5 and (north - south) < 45 and (east - west) < 65
    )

    async def fetch_opensky():
        if scope_clean != "global":
            return []
        if use_bbox:
            lamin = round((south - 2.0) * 2) / 2
            lamax = round((north + 2.0) * 2) / 2
            lomin = round((west - 2.0) * 2) / 2
            lomax = round((east + 2.0) * 2) / 2
            bbox_url = f"https://opensky-network.org/api/states/all?lamin={lamin}&lomin={lomin}&lamax={lamax}&lomax={lomax}"
            try:
                async with httpx.AsyncClient(timeout=3.0, headers={"User-Agent": CONTACT_UA}) as client:
                    r = await client.get(bbox_url)
                    if r.status_code == 200:
                        return r.json().get("states", []) or []
            except Exception:
                return []
        if opensky_cache["states"] and now_ts - opensky_cache["ts"] < 15.0:
            return opensky_cache["states"]
        try:
            async with httpx.AsyncClient(timeout=3.5, headers={"User-Agent": CONTACT_UA}) as client:
                r = await client.get("https://opensky-network.org/api/states/all")
                if r.status_code == 200:
                    states = r.json().get("states", []) or []
                    opensky_cache["ts"] = now_ts
                    opensky_cache["states"] = states
                    return states
        except Exception:
            pass
        return opensky_cache["states"]

    adsbfi_list, opensky_states = await asyncio.gather(fetch_adsbfi(), fetch_opensky())

    merged: Dict[str, Dict[str, Any]] = {}
    active_sources: List[str] = []

    if opensky_states:
        active_sources.append("opensky")
        for st in opensky_states:
            hex_c = (st[0] or "").strip().lower()
            s_lon, s_lat = st[5], st[6]
            if not hex_c or not isinstance(s_lat, (int, float)) or not isinstance(s_lon, (int, float)):
                continue
            alt_m = st[7] if isinstance(st[7], (int, float)) else (st[13] if isinstance(st[13], (int, float)) else None)
            vel = st[9]
            vr = st[11]
            merged[hex_c] = {
                "hex": hex_c,
                "callsign": str(st[1]).strip() or None if st[1] else None,
                "lat": s_lat,
                "lon": s_lon,
                "altitude": round(alt_m * 3.28084) if alt_m is not None else None,
                "speed": round(vel * 1.94384) if isinstance(vel, (int, float)) else None,
                "track": round(st[10], 1) if isinstance(st[10], (int, float)) else None,
                "vert_rate": round(vr * 196.85) if isinstance(vr, (int, float)) else None,
                "squawk": st[14] or None,
                "rssi": -30.0,
                "distance_km": None,
                "distance_nm": None,
                "azimuth": None,
                "elevation": None,
                "p_norm": None,
                "origin_country": st[2] or None,
                "source": "opensky"
            }

    if adsbfi_list:
        active_sources.append("adsb_fi")
        for ac in adsbfi_list:
            hex_c = (ac.get("hex") or "").strip().lower()
            a_lat, a_lon = ac.get("lat"), ac.get("lon")
            if not hex_c or not isinstance(a_lat, (int, float)) or not isinstance(a_lon, (int, float)):
                continue
            alt_b = ac.get("alt_baro")
            alt_ft = alt_b if isinstance(alt_b, (int, float)) else (0 if alt_b == "ground" else None)
            existing = merged.get(hex_c, {})
            merged[hex_c] = {
                **existing,
                "hex": hex_c,
                "callsign": (str(ac.get("flight")).strip() or None if ac.get("flight") else None) or existing.get("callsign"),
                "lat": a_lat,
                "lon": a_lon,
                "altitude": alt_ft if alt_ft is not None else existing.get("altitude"),
                "speed": round(ac["gs"]) if isinstance(ac.get("gs"), (int, float)) else existing.get("speed"),
                "track": round(ac["track"], 1) if isinstance(ac.get("track"), (int, float)) else existing.get("track"),
                "vert_rate": ac.get("baro_rate") if isinstance(ac.get("baro_rate"), (int, float)) else existing.get("vert_rate"),
                "squawk": ac.get("squawk") or existing.get("squawk"),
                "rssi": ac.get("rssi") if isinstance(ac.get("rssi"), (int, float)) else existing.get("rssi", -30.0),
                "distance_km": existing.get("distance_km"),
                "distance_nm": existing.get("distance_nm"),
                "azimuth": existing.get("azimuth"),
                "elevation": existing.get("elevation"),
                "p_norm": existing.get("p_norm"),
                "registration": ac.get("r") or existing.get("registration"),
                "type_code": ac.get("t") or existing.get("type_code"),
                "model": ac.get("desc") or existing.get("model"),
                "operator": ac.get("ownOp") or existing.get("operator"),
                "wind_dir": ac.get("wd"),
                "wind_speed_kt": ac.get("ws"),
                "oat_c": ac.get("oat"),
                "mach": ac.get("mach"),
                "source": "adsb_fi"
            }

    if latest_telemetry_cache["aircraft"]:
        active_sources.append("rx_dee")
        for ac in latest_telemetry_cache["aircraft"]:
            hex_c = ac["hex"]
            existing = merged.get(hex_c, {})
            merged[hex_c] = {
                **existing,
                **{k: v for k, v in ac.items() if v is not None},
                "source": "rx_dee"
            }

    results = list(merged.values())
    if min_alt is not None:
        results = [a for a in results if isinstance(a.get("altitude"), (int, float)) and a["altitude"] >= min_alt]
    if max_alt is not None:
        results = [a for a in results if isinstance(a.get("altitude"), (int, float)) and a["altitude"] <= max_alt]
    if min_rssi is not None:
        results = [a for a in results if a.get("rssi") is not None and a["rssi"] >= min_rssi]
    if operator is not None:
        op_u = operator.upper()
        results = [a for a in results if (a.get("callsign") and op_u in a["callsign"].upper()) or (a.get("operator") and op_u in a["operator"].upper())]

    total_before_cap = len(results)
    if len(results) > 500:
        prio = [a for a in results if a.get("source") in ("rx_dee", "adsb_fi")]
        rest = [a for a in results if a.get("source") not in ("rx_dee", "adsb_fi")]
        slots = max(0, 500 - len(prio))
        step = max(1, math.ceil(len(rest) / max(1, slots)))
        results = prio + rest[::step][:slots]

    return {
        "now": latest_telemetry_cache.get("now", int(datetime.now().timestamp())),
        "total": len(results),
        "total_global": total_before_cap,
        "scope": scope_clean,
        "sources": active_sources,
        "aircraft": results,
        "station": latest_telemetry_cache.get("station")
    }

@app.get("/api/aircraft/{hex_code}")
async def get_aircraft_details(hex_code: str, callsign: Optional[str] = None):
    """
    Enriquecimento multi-API com cache-aside:
    Resolve modelo específico, matrícula e rota em adsbdb.com/hexdb.io,
    fotografia real em Planespotters.net (com User-Agent válido) e trajeto histórico.
    """
    hex_clean = hex_code.strip().lower()
    cs_clean = (callsign or "").strip().upper()
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    cursor.execute("SELECT registration, manufacturer, model, type_code, operator, callsign FROM aircraft WHERE hex = ?", (hex_clean,))
    ac_row = cursor.fetchone()
    cursor.execute("SELECT image_url, photographer FROM aircraft_media WHERE hex = ?", (hex_clean,))
    media_row = cursor.fetchone()

    if not cs_clean and ac_row and ac_row[5]:
        cs_clean = str(ac_row[5]).strip().upper()

    cached_meta: Dict[str, Any] = {}
    if ac_row and ac_row[1]:
        cached_meta = {
            "registration": ac_row[0],
            "manufacturer": ac_row[1],
            "model": ac_row[2],
            "type_code": ac_row[3],
            "operator": ac_row[4]
        }

    photo_info = {"image_url": media_row[0], "photographer": media_row[1], "source": "cache"} if media_row else None
    route_info = None
    adsb_photo_fallback = None

    async with httpx.AsyncClient(timeout=4.0, headers={"User-Agent": CONTACT_UA, "Accept": "application/json"}) as client:
        # 1. Metadados do avião
        if not cached_meta.get("model"):
            try:
                res = await client.get(f"https://api.adsbdb.com/v0/aircraft/{hex_clean}")
                if res.status_code == 200:
                    data = res.json().get("response", {}).get("aircraft", {})
                    if data:
                        cached_meta = {
                            "registration": data.get("registration"),
                            "manufacturer": data.get("manufacturer"),
                            "model": data.get("type"),
                            "type_code": data.get("icao_type"),
                            "operator": data.get("registered_owner"),
                            "country": data.get("registered_owner_country_name")
                        }
                        adsb_photo_fallback = data.get("url_photo") or data.get("url_photo_thumbnail")
                        cursor.execute("""
                        INSERT INTO aircraft (hex, registration, manufacturer, model, type_code, operator, first_seen, last_seen)
                        VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                        ON CONFLICT(hex) DO UPDATE SET
                            registration = COALESCE(EXCLUDED.registration, aircraft.registration),
                            manufacturer = COALESCE(EXCLUDED.manufacturer, aircraft.manufacturer),
                            model = COALESCE(EXCLUDED.model, aircraft.model),
                            type_code = COALESCE(EXCLUDED.type_code, aircraft.type_code),
                            operator = COALESCE(EXCLUDED.operator, aircraft.operator)
                        """, (hex_clean, cached_meta["registration"], cached_meta["manufacturer"], cached_meta["model"], cached_meta["type_code"], cached_meta["operator"]))
                        conn.commit()
            except Exception:
                pass

        # 2. Fotografia real correta (Planespotters.net com User-Agent válido)
        if not photo_info:
            try:
                res = await client.get(f"https://api.planespotters.net/pub/photos/hex/{hex_clean}")
                if res.status_code == 200:
                    photos = res.json().get("photos", [])
                    if photos:
                        first_photo = photos[0]
                        img_url = first_photo.get("thumbnail_large", {}).get("src") or first_photo.get("thumbnail", {}).get("src")
                        photographer = first_photo.get("photographer", "Planespotters.net")
                        if img_url:
                            cursor.execute("""
                            INSERT OR REPLACE INTO aircraft_media (hex, image_url, photographer)
                            VALUES (?, ?, ?)
                            """, (hex_clean, img_url, photographer))
                            conn.commit()
                            photo_info = {"image_url": img_url, "photographer": photographer, "source": "Planespotters.net"}
            except Exception:
                pass
            if not photo_info and adsb_photo_fallback:
                photo_info = {"image_url": adsb_photo_fallback, "photographer": "Airport-Data.com", "source": "adsbdb"}

        # 3. Rota Origem -> Destino (adsbdb callsign)
        if cs_clean:
            try:
                r_res = await client.get(f"https://api.adsbdb.com/v0/callsign/{cs_clean}")
                if r_res.status_code == 200:
                    fr = r_res.json().get("response", {}).get("flightroute", {})
                    if fr and (fr.get("origin") or fr.get("destination")):
                        orig = fr.get("origin")
                        dest = fr.get("destination")
                        route_info = {
                            "callsign": fr.get("callsign") or cs_clean,
                            "callsign_iata": fr.get("callsign_iata"),
                            "airline_name": (fr.get("airline") or {}).get("name"),
                            "origin": {
                                "iata": orig.get("iata_code"),
                                "icao": orig.get("icao_code"),
                                "name": orig.get("name"),
                                "municipality": orig.get("municipality"),
                                "country": orig.get("country_name"),
                                "lat": orig.get("latitude"),
                                "lon": orig.get("longitude")
                            } if orig else None,
                            "destination": {
                                "iata": dest.get("iata_code"),
                                "icao": dest.get("icao_code"),
                                "name": dest.get("name"),
                                "municipality": dest.get("municipality"),
                                "country": dest.get("country_name"),
                                "lat": dest.get("latitude"),
                                "lon": dest.get("longitude")
                            } if dest else None
                        }
                        if not cached_meta.get("operator") and route_info.get("airline_name"):
                            cached_meta["operator"] = route_info["airline_name"]
            except Exception:
                pass

    # 4. Histórico de posições (SQLite local ou OpenSky fallback)
    cursor.execute("""
    SELECT lat, lon, altitude_baro, recorded_at
    FROM positions
    WHERE hex = ? AND lat IS NOT NULL AND lon IS NOT NULL
    ORDER BY recorded_at ASC LIMIT 80
    """, (hex_clean,))
    trail = [{"lat": r[0], "lon": r[1], "alt": r[2], "time": r[3]} for r in cursor.fetchall()]
    conn.close()

    if len(trail) < 2:
        try:
            async with httpx.AsyncClient(timeout=1.2, headers={"User-Agent": CONTACT_UA}) as client:
                tr_res = await client.get(f"https://opensky-network.org/api/tracks/all?icao24={hex_clean}&time=0")
                if tr_res.status_code == 200:
                    path = tr_res.json().get("path", [])
                    trail = [
                        {
                            "time": datetime.fromtimestamp(pt[0], tz=timezone.utc).isoformat(),
                            "lat": pt[1],
                            "lon": pt[2],
                            "alt": round(pt[3] * 3.28084) if isinstance(pt[3], (int, float)) else None
                        }
                        for pt in path if isinstance(pt[1], (int, float)) and isinstance(pt[2], (int, float))
                    ]
        except Exception:
            pass

    return {
        "hex": hex_clean,
        "metadata": cached_meta,
        "photo": photo_info,
        "route": route_info,
        "trail": trail
    }


@app.get("/api/weather-grid")
async def get_weather_grid(
    south: float = 36.5,
    north: float = 44.5,
    west: float = -13.5,
    east: float = -3.5
):
    """Grelha meteorológica mundial em tempo real (Vento, Temperatura, Humidade) via Open-Meteo."""
    global weather_cache
    now_ts = asyncio.get_event_loop().time()
    s = math.floor(max(-82.0, min(82.0, south)) * 2) / 2
    n = max(s + 0.5, math.ceil(min(84.0, north) * 2) / 2)
    w = math.floor(max(-180.0, min(179.0, west)) * 2) / 2
    e = max(w + 0.5, math.ceil(min(180.0, east) * 2) / 2)

    key = f"{s}:{n}:{w}:{e}"
    if key in weather_cache and now_ts - weather_cache[key]["ts"] < 300.0:
        return weather_cache[key]["data"]

    rows, cols = 5, 5
    lats, lons = [], []
    for r in range(rows):
        lat_val = s + ((n - s) * r) / (rows - 1)
        for c in range(cols):
            lon_val = w + ((e - w) * c) / (cols - 1)
            lats.append(round(lat_val, 3))
            lons.append(round(lon_val, 3))

    om_url = (
        f"https://api.open-meteo.com/v1/forecast?"
        f"latitude={','.join(map(str, lats))}&longitude={','.join(map(str, lons))}"
        f"&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m&wind_speed_unit=kmh"
    )
    async with httpx.AsyncClient(timeout=8.0, headers={"User-Agent": CONTACT_UA}) as client:
        res = await client.get(om_url)
        if res.status_code != 200:
            raise HTTPException(status_code=502, detail="Falha ao obter dados meteorológicos do Open-Meteo")
        raw = res.json()
        arr = raw if isinstance(raw, list) else [raw]

    points = []
    for idx, item in enumerate(arr):
        curr = item.get("current", {})
        points.append({
            "lat": lats[idx],
            "lon": lons[idx],
            "temp_c": curr.get("temperature_2m", 0),
            "humidity_pct": curr.get("relative_humidity_2m", 0),
            "wind_speed_kmh": curr.get("wind_speed_10m", 0),
            "wind_dir_deg": curr.get("wind_direction_10m", 0)
        })

    payload = {
        "rows": rows,
        "cols": cols,
        "south": s,
        "north": n,
        "west": w,
        "east": e,
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "points": points
    }
    weather_cache[key] = {"ts": now_ts, "data": payload}
    return payload


@app.get("/api/metar")
async def get_metar(ids: str = "LPPR,LPPT"):
    """Boletins METAR ao vivo via AviationWeather.gov (sem API key)."""
    clean = [s.strip().upper() for s in ids.split(",") if s.strip().isalnum()][:6]
    if not clean:
        return []
    try:
        async with httpx.AsyncClient(timeout=4.0, headers={"User-Agent": CONTACT_UA}) as client:
            r = await client.get(f"https://aviationweather.gov/api/data/metar?ids={','.join(clean)}&format=json")
            if r.status_code != 200:
                return []
            raw = r.json()
            if not isinstance(raw, list):
                return []
            return [
                {
                    "airport_icao": m.get("icaoId"),
                    "name": m.get("name"),
                    "metar_raw": m.get("rawOb", ""),
                    "temp_c": m.get("temp"),
                    "dewp_c": m.get("dewp"),
                    "wind_dir": m.get("wdir"),
                    "wind_speed_kt": m.get("wspd"),
                    "qnh_hpa": m.get("altim"),
                    "visib": str(m.get("visib")) if m.get("visib") is not None else None,
                    "observed_at": m.get("reportTime", datetime.now(timezone.utc).isoformat())
                }
                for m in raw
            ]
    except Exception:
        return []


@app.get("/api/rain-radar")
async def get_rain_radar():
    """Obtém URL de tiles de precipitação ao vivo (RainViewer, sem chave)."""
    try:
        async with httpx.AsyncClient(timeout=4.0, headers={"User-Agent": CONTACT_UA}) as client:
            r = await client.get("https://api.rainviewer.com/public/weather-maps.json")
            if r.status_code != 200:
                return None
            data = r.json()
            past = (data.get("radar") or {}).get("past") or []
            if not past or not data.get("host"):
                return None
            latest = past[-1]
            return {
                "tile_url": f"{data['host']}{latest['path']}/256/{{z}}/{{x}}/{{y}}/2/1_1.png",
                "timestamp": latest["time"]
            }
    except Exception:
        return None


@app.get("/api/snapshots")
def get_snapshots(limit: int = 25):
    """Extrai snapshots temporais da base de dados SQLite local para Replay (UC09 / UC10)."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
        SELECT substr(recorded_at, 1, 16) as bucket, MAX(recorded_at) as ts
        FROM positions
        GROUP BY bucket
        ORDER BY bucket DESC
        LIMIT ?
    """, (min(60, max(5, limit)),))
    buckets = cursor.fetchall()

    frames = []
    for bucket, ts in reversed(buckets):
        cursor.execute("""
            SELECT p.hex, a.callsign, p.lat, p.lon, p.altitude_baro, p.speed, p.track,
                   p.vertical_rate, p.squawk, p.rssi, p.distance_km, p.azimuth_deg, p.elevation_deg, p.p_norm,
                   a.model, a.type_code, a.registration
            FROM positions p
            LEFT JOIN aircraft a ON a.hex = p.hex
            WHERE substr(p.recorded_at, 1, 16) = ?
            GROUP BY p.hex
        """, (bucket,))
        rows = cursor.fetchall()
        ac_list = [
            {
                "hex": r[0],
                "callsign": r[1],
                "lat": r[2],
                "lon": r[3],
                "altitude": r[4],
                "speed": r[5],
                "track": r[6],
                "vert_rate": r[7],
                "squawk": r[8],
                "rssi": r[9],
                "distance_km": r[10],
                "distance_nm": round(r[10] * 0.539957, 1) if r[10] else None,
                "azimuth": r[11],
                "elevation": r[12],
                "p_norm": r[13],
                "model": r[14],
                "type_code": r[15],
                "registration": r[16],
                "source": "replay"
            }
            for r in rows
        ]
        frames.append({
            "id": bucket,
            "recorded_at": ts,
            "aircraft_count": len(ac_list),
            "aircraft": ac_list
        })
    conn.close()
    return frames

# Rota para ficheiro estático principal
@app.get("/")
def serve_index():
    return FileResponse(FRONTEND_DIR / "index.html")

# Monta arquivos estáticos do frontend se existirem
if FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")

if __name__ == "__main__":
    import uvicorn
    print("\n" + "="*60)
    print("   STAER 2.0 — FLIGHT RADAR & TELEMETRY SERVER")
    print(f"   Estação DEE / ISEP: ({STATION_LAT}, {STATION_LON})")
    print("   Servidor em execução em: http://localhost:8000")
    print("="*60 + "\n")
    uvicorn.run("server:app", host="0.0.0.0", port=8000, reload=True)
