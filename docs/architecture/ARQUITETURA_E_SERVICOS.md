# Arquitetura de Sistemas, Serviços, APIs, Base de Dados, Docker e Three.js
## Sistema de Telemetria Modo S (STAER) — Engenharia de Telecomunicações e Informática

Este documento consolida a análise detalhada e a especificação técnica para os requisitos do **Trabalho 2 de STAER**, integrando as diretrizes do enunciado académico e o modelo de engenharia do Processo Unificado (Larman).

---

## 1. Levantamento e Análise Comparativa de APIs Aeronáuticas

O recetor de bancada do DEE (`dump1090`) disponibiliza apenas o estado bruto de rádio Modo S/ADS-B (`aircraft.json` e `receiver.json`). Para transformar telemetria bruta numa plataforma ao nível do *Flightradar24*, é necessário **enriquecimento multi-fonte** respeitando a restrição estrita de **custo zero (C-03)** e fiabilidade operacional.

### 1.1 Matriz de APIs e Fontes de Dados

| Serviço / API | Dados Fornecidos | Autenticação / Quota | Latência / Fiabilidade | Conformidade Custo Zero & Termos |
| :--- | :--- | :--- | :--- | :--- |
| **dump1090 DEE** *(Fonte Primária)* | Hex ICAO, altitude (baro/geom), velocidade, rumo, taxa vertical, squawk, RSSI (dBFS). | Aberto na rede do polo / proxy HTTPS. Polling a cada 2–5s. | $< 30\text{ ms}$ (rede local/proxy). | Obrigatório pelo enunciado da UC. |
| **adsbdb.com API** *(Enriquecimento Principal)* | Matrícula, modelo (ex: A320-214), fabricante, operador (TAP), rota por *callsign* (origem/destino ICAO e IATA). | 100% Gratuito. Sem API Key. Rate limit generoso (~10 req/s). | $\sim 100\text{ ms}$ HTTP REST. | Excelente para cache-aside local. |
| **Planespotters.net API** *(Fotografias)* | Fotografias reais da aeronave exata (por hex ICAO ou matrícula), link HD e créditos do fotógrafo. | Gratuito para fins académicos/não-comerciais. Sem chave. Endpoint `/pub/photos/hex/{hex}`. | $\sim 200\text{ ms}$. Exige atribuição visível na UI. | Cumpre requisito L-02 e U-04. |
| **AviationWeather.gov** *(Meteorologia)* | Boletins METAR e TAF dos aeroportos de origem/destino (vento, visibilidade, QNH barométrico). | Gratuito, API pública da NOAA/NWS dos EUA. Endpoint `/api/data/metar?ids={icao}&format=json`. | $\sim 80\text{ ms}$. | Permite corrigir altitude barométrica para geométrica. |
| **OpenSky Network REST API** *(Rede Comunitária)* | Telemetria ADS-B global e base de metadados de registo de aeronaves (OpenSky Database). | Gratuito para uso académico (400 req/dia anónimo, 4000 req/dia registado). | $\sim 300\text{ ms}$. | Ideal como fonte comunitária secundária (F-13) e fallback. |
| **OurAirports.com Open Dataset** *(Aeródromos)* | Base de dados de 70.000+ aeroportos mundiais (coordenadas de pistas, elevação, códigos ICAO/IATA). | Open Data (Domínio Público / CC0). Download em SQLite/CSV para consulta 100% local. | $0\text{ ms}$ (embutido na BD local). | Garante funcionamento da inferência de aproximação em modo offline. |
| **OpenFreeMap / Protomaps / OSM** *(Cartografia)* | Tiles vetoriais e raster de alta performance para o mapa base sem restrições nem marcas de água pagas. | Gratuito, open-source, sem necessidade de cartão de crédito nem tokens Mapbox. | CDNs ultrarrápidos ou MBTiles local. | Cumpre requisito de demonstração offline (R-03 / UC10). |

---

## 2. Arquitetura de Microsserviços e Contentorização com Docker

Para garantir portabilidade total, reprodutibilidade de ensaios e separação de responsabilidades, o ecossistema STAER é desenhado em microsserviços contentorizados através de `docker-compose`.

```
                             ┌──────────────────────────────────────┐
                             │       DOCKER COMPOSE NETWORK         │
                             │            (staer-net)               │
                             └──────────────────┬───────────────────┘
                                                │
         ┌────────────────────────┬─────────────┴───────────────┬────────────────────────┐
         │                        │                             │                        │
         ▼ (Port 8000)            ▼ (Port 80)                   ▼ (Port 5432)            ▼ (Port 6379)
┌──────────────────┐    ┌──────────────────┐          ┌──────────────────┐    ┌──────────────────┐
│  staer-backend   │    │  staer-frontend  │          │  staer-database  │    │   staer-cache    │
│  FastAPI 0.115+  │    │  Three.js 3D &   │          │  PostgreSQL 16   │    │   Redis 7 Alpine │
│  Python 3.14     │    │  MapLibre UI     │          │  TimescaleDB     │    │  (Pub/Sub & Fast │
│  (Ingestor + WS) │    │  (Nginx Alpine)  │          │  PostGIS         │    │   Telemetry TTL) │
└────────┬─────────┘    └────────┬─────────┘          └────────┬─────────┘    └──────────────────┘
         │                       │                             │
         └───────────┬───────────┘                             │
                     ▼                                         ▼
         ┌───────────────────────┐                    ┌──────────────────┐
         │ Volume: ./data        │                    │ Volume:          │
         │ - staer_radar.db      │                    │ pgdata_telemetry │
         │ - mbtiles/            │                    └──────────────────┘
         │ - snapshots/          │
         └───────────────────────┘
```

### 2.1 Descrição dos Serviços

1. **`staer-backend` (Motor Principal em Python):**
   - **Ingestor Daemon:** Loop assíncrono (`asyncio` + `httpx`) que recolhe `aircraft.json` a cada 2 segundos.
   - **Circuit Breaker:** Protege o servidor do professor contra sobrecarga. Se ocorrerem 5 erros consecutivos, abre o circuito e aplica backoff exponencial com *jitter*.
   - **Streaming Engine:** Servidor WebSocket nativo emitindo pacotes de telemetria a 60 FPS para interpolação suave no frontend Three.js.
   - **Módulo Eletromagnético & Rádio:** Executa os cálculos de Haversine, Slant Range 3D, Azimute, FSPL e atenuação construtiva $\Delta L$.

2. **`staer-frontend` (Visualizador 3D & Interface de Controlo):**
   - Servidor Nginx servindo a SPA com suporte a WebGL 2.0 / Three.js e MapLibre GL.
   - Permite alternar instantaneamente entre vista cartográfica 2D e vista tridimensional em Radar 3D (estilo Torre de Controlo).
   - Suporta modo PWA com Service Workers para instalação em telemóvel Android.

3. **`staer-database` (Persistência Analítica Escalável):**
   - PostgreSQL 16 com extensões **TimescaleDB** (para hipertabelas de telemetria de alta frequência) e **PostGIS** (para consultas espaciais de cones de visibilidade e aproximação a aeroportos).
   - *Nota de Engenharia:* Mantém-se compatibilidade total com o repositório **SQLite 3 em modo WAL** para que o sistema possa ser executado em modo *Zero-Dependency Standalone* sem Docker durante a defesa presencial.

4. **`staer-cache` (Redis 7 - Opcional):**
   - Cache em memória ultrarrápida (TTL de 2 segundos) para garantir respostas $< 5\text{ ms}$ em p95 e distribuição de eventos por Pub/Sub entre ingestor e múltiplos clientes conectados.

---

## 3. Estratégia de Base de Dados Dual: SQLite WAL vs. PostgreSQL/TimescaleDB

O sistema adota o padrão **Repository Pattern** (`AircraftRepositoryInterface`), permitindo chavear de forma transparente entre duas implementações:

### 3.1 Modo Local / Standalone (SQLite 3 com WAL)
- **Objetivo:** Cumprimento do enunciado académico com dependência zero de serviços externos.
- **Configuração:** `PRAGMA journal_mode=WAL;` e `PRAGMA synchronous=NORMAL;`.
- **Vantagem:** Leituras concorrentes pelo FastAPI nunca bloqueiam as escritas do ingestor assíncrono.
- **Ficheiro:** `data/staer_radar.db` (armazenado em disco local, portável numa pen drive).

### 3.2 Modo Dockerizado / Análise Pesada (PostgreSQL + TimescaleDB + PostGIS)
- **Hipertabela de Posições:** Particionamento temporal automático de `positions` por intervalos de 1 dia com compressão colunar nativa após 24 horas.
- **Indexação Espacial R-Tree:** Índice GiST em coordenadas geográficas `geom` para queries ultraeficientes como: *"Encontrar todas as aeronaves que cruzaram o setor $45^\circ-55^\circ$ nos últimos 7 dias"*.
- **Agregações Contínuas:** Vistas materializadas automáticas calculando o percentil 90 ($P_{90}$) de potência normalizada e alcance máximo por hora.

---

## 4. Visualização 3D e Animações com Three.js

A utilização do Three.js transforma a telemetria Modo S numa experiência tridimensional de elevado impacto visual, permitindo avaliar a altitude real, os cones de cobertura da antena e a perda por obstáculos físicos.

### 4.1 Sistema de Coordenadas Tridimensional Local (ENU — East, North, Up)

Para posicionar os aviões no espaço 3D do Three.js em torno da antena recetora do DEE:
1. **Origem do Mundo 3D $(0, 0, 0)$:** Posição geodésica da Antena do DEE $(\phi_{\text{Rx}}, \lambda_{\text{Rx}}, h_{\text{Rx}})$.
2. **Conversão Geodésica para Plano Tangente Local (ENU):**
   $$\Delta x = R \cdot (\lambda_{\text{Tx}} - \lambda_{\text{Rx}}) \cdot \cos\left(\frac{\phi_{\text{Tx}} + \phi_{\text{Rx}}}{2}\right) \cdot \frac{\pi}{180}$$
   $$\Delta z = - R \cdot (\phi_{\text{Tx}} - \phi_{\text{Rx}}) \cdot \frac{\pi}{180}$$
   $$\Delta y = \frac{h_{\text{Tx}} - h_{\text{Rx}}}{\text{escala}}$$
   *(onde $R = 6371\text{ km}$, $\Delta x$ é Este, $-\Delta z$ é Norte e $\Delta y$ é Altitude).*

### 4.2 Recursos Visuais e Animações Implementados

1. **Interpolação Suave a 60 FPS (Hermite / Spherical Slerp):**
   - O radar recebe mensagens a cada 2–5 segundos. O motor Three.js calcula um vetor de velocidade $(\vec{v})$ e interpola suavemente a posição e o rumo (`track`) em cada quadro do `requestAnimationFrame`, eliminando qualquer efeito de salto ("engasgo").
2. **Orientação Tridimensional da Aeronave:**
   - **Yaw (Guinada):** Orientado diretamente pelo rumo (`track` em graus).
   - **Pitch (Arfagem):** Calculado dinamicamente com base na taxa vertical de subida/descida ($\text{vertical\_rate}$ em ft/min):
     $$\text{pitch} = \arctan\left(\frac{\text{vertical\_rate}}{\text{ground\_speed}}\right)$$
   - **Roll (Rolamento):** Inclinado dinamicamente quando a aeronave está em curva ($\Delta\text{heading} / \Delta t$).
3. **Fitas de Rasto e Trajetória (Ribbon Trail com Shader de Gradiente):**
   - Criação de uma fita de geometria dinâmica (`THREE.BufferGeometry`) que desenha os últimos 50 pontos da aeronave.
   - Cor codificada dinamicamente:
     - **Modo Altitude:** Do verde/azul ($< 3000\text{ ft}$) ao magenta ($> 30\,000\text{ ft}$).
     - **Modo RSSI:** Do vermelho fraco ($-25\text{ dBFS}$) ao verde forte ($-3\text{ dBFS}$).
4. **Cúpula de Cobertura Eletromagnética e Zonas Cegas:**
   - Cúpula semitransparente em Three.js simulando o alcance teórico de linha de vista (*Line of Sight* / horizonte rádio).
   - Representação visual em 3D dos setores atenuados pelas paredes de betão armado do edifício do DEE.

---

## 5. Modelo Matemático de Cobertura Rádio e Perdas Construtivas

Conforme exigido pelo enunciado ("realçando a existência de pormenores construtivos capazes de atenuar ou bloquear os sinais radio elétricos"):

1. **Atenuação em Espaço Livre (FSPL a 1090 MHz):**
   $$\text{FSPL (dB)} = 20\log_{10}(d_{\text{km}}) + 20\log_{10}(1090) + 32.44 = 20\log_{10}(d_{\text{km}}) + 93.18$$
2. **Potência Normalizada:**
   $$P_{\text{norm}} = \text{RSSI (dBFS)} + 20\log_{10}(d_{\text{km}})$$
   *(Numa direção desobstruída e no mesmo ganho, $P_{\text{norm}}$ mantém-se constante).*
3. **Atenuação Relativa de Setor ($\Delta L$):**
   $$\Delta L_{\text{setor}} = P_{\text{norm, referência}} - P_{\text{norm, setor}}$$
   - Se um setor apontar para uma parede de betão armado ou pilar de aço, $\Delta L$ situar-se-á entre **$18\text{ dB}$ e $28\text{ dB}$**, resultando numa **zona cega** claramente identificada no relatório.
