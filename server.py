"""
STAER — Servidor de Telemetria Modo S (Python / FastAPI)
Cumprimento estrito do enunciado: recolha, manutenção em BD local e visualização.
"""

import math
import sqlite3
import asyncio
import os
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

# Cache em memória para telemetria (TTL 2 segundos)
latest_telemetry_cache: Dict[str, Any] = {"now": 0, "aircraft": []}
cache_timestamp: float = 0.0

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
    min_alt: Optional[int] = None,
    max_alt: Optional[int] = None,
    operator: Optional[str] = None,
    min_rssi: Optional[float] = None
):
    """
    Recolhe o aircraft.json do dump1090 da bancada, normaliza os dados,
    calcula as grandezas espaciais face à antena do DEE e persiste em SQLite WAL.
    """
    global latest_telemetry_cache, cache_timestamp
    now_ts = asyncio.get_event_loop().time()

    # Atualiza se a cache tiver mais de 2 segundos
    if now_ts - cache_timestamp > 2.0 or not latest_telemetry_cache["aircraft"]:
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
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

                        lat = ac.get("lat")
                        lon = ac.get("lon")
                        alt_ft = ac.get("altitude")
                        speed = ac.get("speed")
                        track = ac.get("track")
                        vert_rate = ac.get("vert_rate")
                        squawk = ac.get("squawk")
                        rssi = ac.get("rssi", -30.0)
                        callsign = ac.get("flight", "").strip() or None

                        # Cálculos derivados face à antena recetora do DEE
                        dist_km = None
                        slant_km = None
                        azimuth = None
                        elevation = None
                        p_norm = None

                        if lat is not None and lon is not None:
                            dist_km = round(haversine_km(STATION_LAT, STATION_LON, lat, lon), 2)
                            alt_m = (alt_ft * 0.3048) if isinstance(alt_ft, (int, float)) else STATION_ALT_M
                            slant_km = round(slant_range_km(dist_km, alt_m, STATION_ALT_M), 2)
                            azimuth = round(calculate_azimuth(STATION_LAT, STATION_LON, lat, lon), 1)
                            elevation = round(calculate_elevation(dist_km, alt_m, STATION_ALT_M), 1)
                            p_norm = round(calculate_p_norm(rssi, dist_km), 2)

                            # Registo rápido no SQLite (WAL mode)
                            cursor.execute("""
                            INSERT INTO positions (hex, recorded_at, lat, lon, altitude_baro, speed, track, vertical_rate, squawk, rssi, distance_km, azimuth_deg, elevation_deg, p_norm)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                            """, (hex_code, now_utc, lat, lon, alt_ft if isinstance(alt_ft, int) else None, speed, track, vert_rate, squawk, rssi, slant_km, azimuth, elevation, p_norm))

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
                            "lat": lat,
                            "lon": lon,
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
                            "p_norm": p_norm
                        })

                    conn.commit()
                    conn.close()

                    # Sincronização assíncrona opcional com o Supabase (Cloud)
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
        except Exception as e:
            # Em caso de falha transitória na fonte, devolve a cache existente
            pass

    # Filtragem no servidor
    results = latest_telemetry_cache["aircraft"]
    if min_alt is not None:
        results = [a for a in results if isinstance(a.get("altitude"), (int, float)) and a["altitude"] >= min_alt]
    if max_alt is not None:
        results = [a for a in results if isinstance(a.get("altitude"), (int, float)) and a["altitude"] <= max_alt]
    if min_rssi is not None:
        results = [a for a in results if a.get("rssi") is not None and a["rssi"] >= min_rssi]
    if operator is not None:
        results = [a for a in results if a.get("callsign") and operator.upper() in a["callsign"].upper()]

    return {
        "now": latest_telemetry_cache.get("now", int(datetime.now().timestamp())),
        "total": len(results),
        "aircraft": results,
        "station": latest_telemetry_cache.get("station")
    }

@app.get("/api/aircraft/{hex_code}")
async def get_aircraft_details(hex_code: str):
    """
    Enriquecimento multi-API com cache-aside:
    Resolve modelo, fabricante e rota em adsbdb.com e fotografia em Planespotters.net.
    """
    hex_clean = hex_code.strip().lower()
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    # 1. Verifica cache local
    cursor.execute("SELECT registration, manufacturer, model, type_code, operator, callsign FROM aircraft WHERE hex = ?", (hex_clean,))
    ac_row = cursor.fetchone()
    cursor.execute("SELECT image_url, photographer FROM aircraft_media WHERE hex = ?", (hex_clean,))
    media_row = cursor.fetchone()

    cached_meta = {}
    photo_info = None
    if media_row:
        photo_info = {"image_url": media_row[0], "photographer": media_row[1]}

    # 2. Se faltar modelo ou fabricante, consulta adsbdb.com
    if not ac_row or not ac_row[1]:
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                res = await client.get(f"https://api.adsbdb.com/v0/aircraft/{hex_clean}")
                if res.status_code == 200:
                    data = res.json().get("response", {}).get("aircraft", {})
                    if data:
                        reg = data.get("registration")
                        manuf = data.get("manufacturer")
                        model = data.get("type")
                        tcode = data.get("icao_type")
                        op = data.get("registered_owner")

                        cursor.execute("""
                        UPDATE aircraft SET registration = ?, manufacturer = ?, model = ?, type_code = ?, operator = ?
                        WHERE hex = ?
                        """, (reg, manuf, model, tcode, op, hex_clean))
                        conn.commit()
                        cached_meta = {
                            "registration": reg,
                            "manufacturer": manuf,
                            "model": model,
                            "type_code": tcode,
                            "operator": op
                        }
        except Exception:
            pass

    # 3. Se faltar fotografia, consulta Planespotters.net
    if not photo_info:
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                res = await client.get(f"https://api.planespotters.net/pub/photos/hex/{hex_clean}")
                if res.status_code == 200:
                    photos = res.json().get("photos", [])
                    if photos:
                        first_photo = photos[0]
                        img_url = first_photo.get("thumbnail_large", {}).get("src")
                        photographer = first_photo.get("photographer", "Planespotters.net")

                        cursor.execute("""
                        INSERT OR REPLACE INTO aircraft_media (hex, image_url, photographer)
                        VALUES (?, ?, ?)
                        """, (hex_clean, img_url, photographer))
                        conn.commit()
                        photo_info = {"image_url": img_url, "photographer": photographer}
        except Exception:
            pass

    # 4. Histórico recente de posições para desenhar o rasto
    cursor.execute("""
    SELECT lat, lon, altitude_baro, recorded_at
    FROM positions
    WHERE hex = ? AND lat IS NOT NULL AND lon IS NOT NULL
    ORDER BY recorded_at DESC LIMIT 30
    """, (hex_clean,))
    trail = [{"lat": r[0], "lon": r[1], "alt": r[2], "time": r[3]} for r in cursor.fetchall()]

    conn.close()

    return {
        "hex": hex_clean,
        "metadata": cached_meta or (
            {"registration": ac_row[0], "manufacturer": ac_row[1], "model": ac_row[2], "type_code": ac_row[3], "operator": ac_row[4]} if ac_row else {}
        ),
        "photo": photo_info,
        "trail": trail
    }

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
