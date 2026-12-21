# Referência da API REST — STAER

Esta referência documenta os endpoints servidos pelo **Cloudflare Worker** (`worker/src/index.ts`, `worker/src/health.ts`) e pelo **servidor local FastAPI** (`server.py`), alinhados com o cliente [shared/api.ts](../shared/api.ts).

- **URL de produção:** `https://astra-staer.vascomagolo.workers.dev`
- **URL local (FastAPI ou Wrangler):** `http://localhost:8000` (o proxy Vite encaminha `/api/*`)
- **CORS:** `Access-Control-Allow-Origin: *`, métodos `GET, OPTIONS`.
- **Erros:** endpoints `/api/*` desconhecidos devolvem `404` com `{ "error": "Endpoint da API STAER não encontrado", "path": "..." }` no Worker.

---

## Tabela de paridade

| Método e rota | Worker (`worker/src/`) | FastAPI (`server.py`) | Cache de borda (Worker) |
| --- | :---: | :---: | --- |
| `GET /api/health` | Sim | Sim | `no-store` |
| `GET /api/receiver` | Sim | Sim | — |
| `GET /api/live-traffic` | Sim | Sim | `max-age=2, s-maxage=2` (além de caches internas por fonte) |
| `GET /api/aircraft/:hex` | Sim | Sim | Cache API (`aircraft-v2/:hex/:callsign`) |
| `GET /api/weather-grid` | Sim | Sim | `max-age=300, s-maxage=300` |
| `GET /api/metar` | Sim | Sim | Cache API 300 s |
| `GET /api/rain-radar` | Sim | Sim | `max-age=180, s-maxage=180` |
| `GET /api/snapshots` | Sim (Supabase) | Sim (SQLite) | — |

---

## Endpoints

### `GET /api/health`

Diagnóstico em paralelo da conectividade com `adsb.lol`, `adsb.fi`, `dump1090` (DEE/ISEP) e a base de dados (Supabase no Worker; SQLite em `server.py`).

- **Status HTTP:** `200` quando `adsb_lol`, `adsb_fi` ou `dump1090_dee` respondem `ok`; `503` caso todos falhem (`"status": "degraded"`).
- **Resposta do Cloudflare Worker (fontes):** `sources.adsb_lol`, `sources.adsb_fi`, `sources.dump1090_dee` e `sources.supabase`.
- **Resposta do FastAPI local (fontes):** `sources.adsb_lol`, `sources.adsb_fi`, `sources.dump1090_dee` e `sources.sqlite`.

> **Nota:** `adsb.fi` devolve HTTP `403` quando consultado a partir dos IPs de borda Cloudflare; por isso `health.ts` inclui também `adsb.lol`.

---

### `GET /api/receiver`

Devolve as coordenadas e metadados da estação SSR DEE/ISEP.

```json
{
  "id": "rx_dee",
  "name": "Estação SSR DEE - ISEP (Porto)",
  "lat": 41.1785,
  "lon": -8.608,
  "altitude_m": 150,
  "frequency_mhz": 1090,
  "gain_db": 49.6
}
```

---

### `GET /api/live-traffic`

Agrega telemetria ao vivo a partir de `dump1090` (DEE), `adsb.lol`/`adsb.fi` e OpenSky Network conforme o âmbito pedido.

| Query param | Tipo / valores | Omissão | Descrição |
| --- | --- | --- | --- |
| `scope` | `global` \| `regional` \| `dee` | `global` | Âmbito de fontes consultadas |
| `lat`, `lon` | número | estação DEE | Centro de foco (limitado a `[-85, 85]` / `[-180, 180]`, arredondado a `0.5°` para cache) |
| `dist` | inteiro `25..250` | `250` | Raio em milhas náuticas para consulta regional |
| `south`, `north`, `west`, `east` | número | — | Limites do *viewport* para payload reduzido e *bounding box* OpenSky |
| `zoom` | inteiro | `8` | Nível de zoom (ativa *bbox* OpenSky quando `zoom >= 5` e área limitada) |
| `min_alt`, `max_alt` | número (ft) | — | Filtro de altitude |
| `min_rssi` | número (dBFS) | — | Filtro mínimo de intensidade de sinal |
| `operator` | string | — | Filtro por operador/callsign (convertido para maiúsculas) |

---

### `GET /api/aircraft/:hex`

Devolve detalhes enriquecidos (metadados, fotografia Planespotters, rota adsbdb e trilho recente OpenSky Tracks).

| Parâmetro | Local | Validação / Descrição |
| --- | --- | --- |
| `hex` | path | Obrigatório; regex `^[0-9a-f]{4,8}$` (devolve `400` se inválido) |
| `callsign` | query | Opcional; melhora a pesquisa de rota em `api.adsbdb.com/v0/callsign/:callsign` |

---

### `GET /api/weather-grid`

Obtém uma grelha `5×5` da API Open-Meteo (temperatura a 2 m, humidade relativa, velocidade em `km/h` e direção do vento a 10 m).

| Query param | Omissão | Descrição |
| --- | --- | --- |
| `south`, `north`, `west`, `east` | `36.5, 44.5, -13.5, -3.5` | Limites geográficos, arredondados para fora a `0.5°` para cobrir o ecrã e reutilizar cache |

Devolve `{ rows: 5, cols: 5, south, north, west, east, fetched_at, points: [{ lat, lon, temp_c, humidity_pct, wind_speed_kmh, wind_dir_deg }] }` (ou `502` se Open-Meteo falhar).

---

### `GET /api/metar`

Devolve boletins METAR descodificados a partir de `aviationweather.gov` (com *fallback* de parsing em `worker/src/geo.ts`).

| Query param | Omissão | Validação |
| --- | --- | --- |
| `ids` | `LPPR,LPPT` | Lista separada por vírgulas; regex `^[A-Z0-9]{3,4}$`, máximo **6** aeroportos por pedido |

---

### `GET /api/rain-radar`

Consulta `api.rainviewer.com/public/weather-maps.json` e devolve o URL dos *tiles* de precipitação mais recentes:

```json
{
  "tile_url": "https://tilecache.rainviewer.com/v2/radar/.../256/{z}/{x}/{y}/2/1_1.png",
  "timestamp": 1700000000
}
```

Devolve `502` com `null` se a resposta upstream não contiver `host` ou frames recentes.

---

### `GET /api/snapshots`

Devolve snapshots históricos normalizados para o modo **Replay**.

| Query param | Intervalo | Omissão | Descrição |
| --- | --- | --- | --- |
| `limit` | `5..60` | `25` | Número máximo de snapshots devolvidos (ordenados cronologicamente para reprodução) |

- **No Cloudflare Worker:** lê da tabela `snapshots` do Supabase; se as credenciais não estiverem configuradas ou ocorrer erro, devolve `[]`.
- **No FastAPI (`server.py`):** lê da base de dados SQLite local (`data/staer_radar.db`).
