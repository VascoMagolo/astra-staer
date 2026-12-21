# Arquitetura e serviços

## Visão geral

O STAER tem um cliente web React/TypeScript e dois caminhos de execução para a API:

1. **Cloud:** Cloudflare Worker serve a SPA, disponibiliza a API REST, agrega fontes externas e executa o Cron de snapshots; o Supabase PostgreSQL guarda o histórico.
2. **Local:** `server.py` disponibiliza uma API FastAPI em `localhost:8000`, consulta fontes de tráfego e mantém cache/histórico SQLite para desenvolvimento e operação local.

O frontend escolhe a API relativa ao host no browser. O cliente Capacitor aponta por omissão para o Worker publicado.

```text
Browser / Android Capacitor
           │ HTTPS / JSON
           ▼
Cloudflare Worker ───────► fontes de tráfego e enriquecimento
      │                    OpenSky, adsb.fi, dump1090, APIs meteo
      └── Cron (1 min) ───► Supabase PostgreSQL (snapshots)

Browser ── /api via Vite ─► FastAPI local ─► SQLite e fontes externas
```

## Componentes

| Componente | Implementação | Responsabilidade |
| --- | --- | --- |
| `web/` | React 18, TypeScript, Vite | Interface, estado, pesquisa, filtros e visualizações |
| Mapa de radar | Leaflet | Cartografia 2D, marcadores, rotas, rasto, anéis DEE e ferramentas do mapa |
| Radar local 3D | Three.js | Tráfego próximo da estação, altitude e interpolação dos alvos |
| Simulação 3D | MapLibre GL + camada custom Three.js | Mapa/terreno, modelo de aeronave, câmaras e tráfego próximo |
| `shared/` | TypeScript | Tipos, cliente HTTP e cálculos partilhados |
| `worker/` | Cloudflare Workers (`index.ts`, `geo.ts`, `health.ts`) | API de produção, cache de borda, headers de segurança, assets e gravação agendada |
| Supabase | PostgreSQL + migrações SQL | Snapshots e tabelas de telemetria/metadados |
| `server.py` | FastAPI + SQLite | Execução local e API compatível com o cliente web (inclui `/api/health`) |
| `web/android/` | Capacitor (`appId: pt.isep.staer.radar`) | Empacota a aplicação web para Android |

O projeto não usa Cloudflare Pages, D1, R2, Redis ou TimescaleDB na implementação descrita aqui. O Worker serve os assets estáticos e o Supabase substitui o armazenamento de snapshots em R2.

## Visualizações e funcionalidades

### Mapa Radar 2D

- Âmbitos de tráfego **Mundo**, **Regional** e **DEE Porto**.
- Cartografia Esri escura/clara, referência da estação e anéis de 25, 50 e 100 NM.
- Marcadores coloridos pela altitude e orientados pelo rumo; seleção, etiquetas prioritárias, rotas e rasto da aeronave selecionada.
- Culling por viewport e limite de marcadores (500 no desktop, 220 em ecrãs móveis); dead reckoning interpola a posição entre atualizações.
- Régua geodésica entre dois pontos, GPS do observador e overlays de meteorologia.

### Radar 3D local

Mostra aeronaves num raio local limitado, converte latitude/longitude para coordenadas ENU relativas ao recetor e representa altitude, rumo, vetor de direção, etiqueta de alvos prioritários e linha vertical até ao plano do radar. A posição é interpolada com `requestAnimationFrame`. O código reutiliza os objetos Three.js quando a apresentação do alvo não mudou.

### Simulação de voo 3D

MapLibre GL apresenta cartografia satélite ou estilo urbano com edifícios 3D e terreno. Uma camada Three.js desenha o modelo correspondente à família e pintura estimadas da aeronave. Há câmaras Perseguição, Cockpit, Órbita e Livre, HUD/PFD simulado, rasto, tráfego próximo com etiquetas e avisos TCAS. A vista Cockpit sobrepõe uma moldura panorâmica com pilares e reflexo do para-brisas, painel superior, glareshield/MCP, ecrãs dos dois pilotos (PFD/ND), painel central e comandos de voo estilizados. Velocidade, rumo e altitude vêm da telemetria disponível; atitude, comandos e parâmetros de motor estão identificados como simulados ou estimados. Trata-se de visualização ilustrativa, não de um simulador certificado.

## Dados e processamento

- O Worker obtém tráfego global da OpenSky, tráfego regional de `adsb.fi` e contactos da estação DEE através de `dump1090`; o âmbito selecionado determina as fontes e filtros.
- A API limita e ordena resultados, inclui origem (`opensky`, `adsb_fi`, `rx_dee`) e pode servir dados em cache.
- Os detalhes da aeronave combinam dados disponíveis de adsbdb, hexdb, Planespotters e OpenSky Tracks.
- Meteorologia: grelha Open-Meteo para vento/temperatura/humidade, RainViewer para precipitação, e METAR de AviationWeather.gov com fallback disponível no Worker.
- A API local FastAPI é uma alternativa de execução e utiliza SQLite; não é um serviço Cloudflare nem a base de dados de produção.

## API HTTP

O contrato completo (parâmetros, validações, exemplos JSON e paridade entre Worker e FastAPI) encontra-se em [docs/API.md](../API.md). O código-fonte de referência está em [shared/api.ts](../../shared/api.ts), [worker/src/index.ts](../../worker/src/index.ts), [worker/src/health.ts](../../worker/src/health.ts) e [server.py](../../server.py).

| Método e rota | Uso |
| --- | --- |
| `GET /api/health` | Diagnóstico dos serviços/fontes (Worker e FastAPI local) |
| `GET /api/receiver` | Coordenadas e metadados da estação |
| `GET /api/live-traffic` | Telemetria; parâmetros incluem `scope`, centro/distância, limites do viewport, zoom, `min_alt`, `max_alt`, `operator` e `min_rssi` |
| `GET /api/aircraft/:hex` | Metadados, fotografia, rota e trilho; `callsign` opcional |
| `GET /api/weather-grid` | Grelha meteorológica para limites geográficos |
| `GET /api/metar?ids=...` | METAR dos identificadores ICAO pedidos |
| `GET /api/rain-radar` | URL e timestamp da camada RainViewer |
| `GET /api/snapshots?limit=...` | Snapshots Supabase/SQLite para Replay |

## Armazenamento e agendamento

O Worker dispara um Cron a cada minuto. Quando a configuração Supabase está disponível, lê o JSON do recetor DEE, insere um snapshot em `snapshots` e atualiza os registos de aeronaves. A migração PostgreSQL encontra-se em [supabase/migrations/20261124_init_staer.sql](../../supabase/migrations/20261124_init_staer.sql).

Na execução local, `server.py` usa SQLite. A API também oferece `/api/snapshots` para o Replay. O histórico do gráfico RF do cliente é guardado separadamente no `localStorage` do browser, com janela de retenção de 24 horas.

## Desempenho

- O mapa 2D restringe marcadores ao viewport e aplica um limite de densidade; durante animações de zoom, adia as alterações de marcadores.
- O radar 3D retém malhas inalteradas e atualiza os seus alvos, evitando reconstrução completa em cada resposta de tráfego.
- Os ícones/ tooltips Leaflet são regenerados apenas quando mudam os dados visuais que os compõem.
- O Worker usa cache de borda para reduzir pedidos e trabalho repetido a fontes externas.
- O mapa usa tiles/terreno externos; disponibilidade e latência desses fornecedores podem afetar a experiência visual mesmo quando a API de tráfego está operacional.

## Segurança

O Cloudflare Worker adiciona às respostas de assets estáticos os headers:

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=(self)`
- `Content-Security-Policy` restritiva a `'self'` para scripts/base/objects com exceções controladas para WebWorkers `blob:`, Google Fonts e tiles/imagens externas.

As tabelas da migração [20261124_init_staer.sql](../../supabase/migrations/20261124_init_staer.sql) ativam Row Level Security (RLS). Recomendações adicionais (rate limiting, `allowMixedContent` no Capacitor e limpeza de `worker/.wrangler/`) constam em [AUDITORIA_E_MELHORIAS.md](../AUDITORIA_E_MELHORIAS.md).

## Executar localmente

```powershell
npm --prefix web ci
npm --prefix worker ci
python server.py
npm run web:dev
```

Por omissão, o Vite encaminha `/api` para `localhost:8000`. Para testar o Worker local, usa `npm --prefix worker run dev -- --port 8000`. Os passos de configuração e publicação estão no [guia de alojamento](../DEPLOYMENT_SUPABASE_CLOUDFLARE.md).
