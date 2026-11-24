-- ============================================================================
-- ESQUEMA DE BASE DE DADOS DO STAER (SISTEMA DE TELEMETRIA MODO S)
-- Suporte Dual: SQLite 3 (WAL Mode) & PostgreSQL 16 (TimescaleDB / PostGIS)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. TABELA DE AERONAVES (Cadastros únicos por endereço ICAO de 24 bits)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS aircraft (
    hex VARCHAR(10) PRIMARY KEY,               -- Endereço ICAO 24-bit em hexadecimal (ex: '48455b')
    registration VARCHAR(20),                  -- Matrícula oficial (ex: 'CS-TNP')
    manufacturer VARCHAR(100),                 -- Fabricante (ex: 'Airbus', 'Boeing')
    model VARCHAR(100),                        -- Modelo (ex: 'A320-214')
    type_code VARCHAR(10),                     -- Código ICAO do modelo (ex: 'A320')
    operator VARCHAR(100),                     -- Operador / Companhia aérea (ex: 'TAP Air Portugal')
    operator_icao VARCHAR(10),                 -- Código ICAO da companhia (ex: 'TAP')
    first_seen TIMESTAMP NOT NULL,             -- Primeiro carimbo temporal registado
    last_seen TIMESTAMP NOT NULL               -- Último carimbo temporal de receção
);

CREATE INDEX IF NOT EXISTS idx_aircraft_reg ON aircraft(registration);
CREATE INDEX IF NOT EXISTS idx_aircraft_operator ON aircraft(operator_icao);

-- ----------------------------------------------------------------------------
-- 2. TABELA DE POSIÇÕES E TELEMETRIA DE VOO
-- (Hipertabela de séries temporais para PostgreSQL/TimescaleDB ou tabela indexada em SQLite)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS positions (
    id BIGSERIAL,                              -- Em SQLite usar INTEGER PRIMARY KEY AUTOINCREMENT
    hex VARCHAR(10) NOT NULL REFERENCES aircraft(hex) ON DELETE CASCADE,
    recorded_at TIMESTAMP NOT NULL,            -- Instante exato da telemetria
    lat DOUBLE PRECISION,                      -- Latitude em graus decimais WGS84
    lon DOUBLE PRECISION,                      -- Longitude em graus decimais WGS84
    altitude_baro INTEGER,                     -- Altitude barométrica (pés)
    altitude_geom INTEGER,                     -- Altitude geométrica (pés)
    speed DOUBLE PRECISION,                    -- Velocidade solo (Ground Speed em nós - kt)
    track DOUBLE PRECISION,                    -- Rumo verdadeiro (Track em graus: 0-360°)
    vertical_rate INTEGER,                     -- Taxa de subida/descida (ft/min)
    squawk VARCHAR(10),                        -- Código transponder SSR (ex: '7000', '7700')
    rssi DOUBLE PRECISION NOT NULL,            -- Intensidade de sinal recebido (dBFS no dump1090)
    distance_km DOUBLE PRECISION,              -- Distância oblíqua 3D calculada face à antena DEE (km)
    azimuth_deg DOUBLE PRECISION,              -- Azimute geodésico face à antena DEE (0-360°)
    elevation_deg DOUBLE PRECISION,            -- Ângulo de elevação acima do horizonte (graus)
    p_norm DOUBLE PRECISION,                   -- Potência normalizada: RSSI + 20*log10(distance_km)
    source VARCHAR(20) DEFAULT 'rx_dee',       -- Origem: 'rx_dee' (DEE local), 'opensky', 'replay'
    PRIMARY KEY (recorded_at, hex, id)
);

CREATE INDEX IF NOT EXISTS idx_positions_hex_time ON positions(hex, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_positions_time ON positions(recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_positions_source ON positions(source);

-- ----------------------------------------------------------------------------
-- 3. CACHE DE ROTAS POR CALLSIGN (adsbdb / OpenFlights)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS routes_cache (
    callsign VARCHAR(12) PRIMARY KEY,
    origin_icao VARCHAR(4),                    -- Aeroporto de Partida (ex: 'LPPR' - Porto)
    destination_icao VARCHAR(4),               -- Aeroporto de Chegada (ex: 'LPPT' - Lisboa)
    origin_iata VARCHAR(3),                    -- Código IATA (ex: 'OPO')
    destination_iata VARCHAR(3),               -- Código IATA (ex: 'LIS')
    flight_number VARCHAR(10),                 -- Número do voo comercial (ex: 'TP1923')
    cached_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 4. CACHE DE MULTIMÉDIA E FOTOGRAFIAS (Planespotters.net)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS aircraft_media (
    hex VARCHAR(10) PRIMARY KEY,
    image_url TEXT NOT NULL,                   -- URL da fotografia em alta resolução
    thumbnail_url TEXT,                        -- URL da miniatura
    photographer VARCHAR(100),                 -- Nome do autor da fotografia (atribuição obrigatória)
    source VARCHAR(50) DEFAULT 'planespotters.net',
    cached_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 5. CACHE DE METEOROLOGIA AERONÁUTICA (AviationWeather.gov)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS weather_reports (
    airport_icao VARCHAR(4) PRIMARY KEY,
    metar_raw TEXT NOT NULL,                   -- Texto puro do METAR
    temp_c DOUBLE PRECISION,
    wind_dir INTEGER,
    wind_speed_kt INTEGER,
    qnh_hpa INTEGER,                           -- Pressão atmosférica para correção barométrica
    observed_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 6. CONFIGURAÇÃO DA ESTAÇÃO TERRESTRE RECETORA (DEE / ISEP)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS receiver_station (
    id VARCHAR(20) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    lat DOUBLE PRECISION NOT NULL,
    lon DOUBLE PRECISION NOT NULL,
    altitude_m DOUBLE PRECISION NOT NULL,
    gain_db DOUBLE PRECISION,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Inserção das coordenadas padrão da antena do DEE/ISEP (Politécnico do Porto)
INSERT INTO receiver_station (id, name, lat, lon, altitude_m, gain_db)
VALUES ('rx_dee', 'Estação SSR DEE - ISEP', 41.1785, -8.6080, 150.0, 49.6)
ON CONFLICT (id) DO UPDATE 
SET lat = EXCLUDED.lat, lon = EXCLUDED.lon, altitude_m = EXCLUDED.altitude_m;
