# Auditoria Técnica e Plano de Melhorias — STAER

> Levantamento baseado no estado real do repositório no commit `d8d4490` (21/12/2026).

## 1. O que já está implementado e validado

- **Cliente web (`web/`):** React 18 + TypeScript + Vite com Leaflet (radar 2D), Three.js (radar 3D ENU + aeronaves 3D) e MapLibre GL (simulação 3D), *code splitting* (`manualChunks` + `React.lazy` para vistas 3D), `ErrorBoundary` na raiz (`web/src/main.tsx`), e hook `useWeatherLayer.ts` extraído de `App.tsx`.
- **Simulação 3D & Cockpit (`web/src/components/`):** 4 câmaras (**Perseguição**, **Cockpit**, **Órbita**, **Livre**), altitude estabilizada face ao zoom, cache de elevação de terreno, e `CockpitPfdOverlay.tsx` + `CockpitPfdOverlay.css` com marcações explícitas **`SIM`** para valores simulados/estimados.
- **Worker Cloudflare (`worker/src/`):** módulos separados `geo.ts` e `health.ts`, endpoint `GET /api/health`, headers de segurança (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy`) aplicados às respostas estáticas e Cron a cada minuto para Supabase.
- **Qualidade e CI:** 7 testes unitários Vitest (`web/src/__tests__/radioMath.test.ts`), workflow `.github/workflows/ci.yml` **a passar** (`tsc --noEmit`, `vitest run`, `vite build`).
- **Mobile Android:** empacotamento nativo via Capacitor (`web/android/`, `appId: pt.isep.staer.radar`) e workflow `.github/workflows/build-android-apk.yml`.
- **Documentação:** `README.md`, `docs/README.md`, `docs/API.md`, `docs/DEPLOYMENT_SUPABASE_CLOUDFLARE.md`, `docs/architecture/ARQUITETURA_E_SERVICOS.md`, guias `US01`–`US12`, 14 diagramas PlantUML + SVG/PNG, `docs/relatorio_staer.tex` e `docs/astra_staer.pdf`.

---

## 2. Problemas críticos e dívida técnica encontrada

| Prioridade | Problema | Local / evidência | Correção recomendada |
| :---: | --- | --- | --- |
| **Resolvido** | **82 ficheiros de cache/tmp do Wrangler no Git** | `worker/.wrangler/` removido do índice Git e adicionado ao `.gitignore`. | Manter `.wrangler/` fora de commits futuros. |
| **Resolvido** | **Deploy GitHub Actions a falhar** | `.github/workflows/deploy.yml` alterado para `workflow_dispatch` apenas (evita duplicar o Cloudflare Workers Builds / deploy direto). | Executar manualmente apenas quando necessário. |
| **Resolvido** | **Build APK falhou em `1b6c6a0`** | `Build Android APK (STAER Radar)` voltou a passar em `3d08795` e `b5ba557` (`STAER-Radar-Android-APK`, 4,06 MB). | Testar APK em dispositivo Android físico antes da entrega. |
| **Resolvido** | **Supabase sem credenciais runtime no Worker de produção** | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` e `SUPABASE_SECRET_KEY` configurados no Worker `astra-staer`, `keep_vars = true` ativado e `GRANT`s adicionados em `20261124_init_staer.sql` (`GET /api/health` devolve `"supabase": { "status": "ok" }`). | — |
| **Resolvido** | **`adsb.fi` bloqueia IPs da Cloudflare (HTTP 403)** | `worker/src/health.ts` e `server.py` passam a testar também `adsb.lol` além de `adsb.fi` e `dump1090`. | Rever se `adsb.fi` continua necessário nas chamadas do Worker. |
| **Resolvido** | **`Dockerfile.frontend` e `docker-compose.yml` desatualizados** | `Dockerfile.frontend` reescrito como *multi-stage build* a partir de `web/` (`npm ci && npm run build` → Nginx com headers de segurança); `docker-compose.yml` simplificado para SQLite/FastAPI (sem TimescaleDB/Redis não usados). | Validar `docker compose up --build` num ambiente com Docker. |
| **Baixa** | **Artefactos binários pesados na raiz/docs** | `plantuml.jar` (11,4 MB — ignorado pelo `.gitignore` mas presente localmente), `docs/astra_staer.pdf` (5,5 MB), `docs/images/report_03_sim3d_perseguicao.png` (2,3 MB), `data/staer_radar.db` (132 KB local) | Comprimir screenshots PNG (ex.: `oxipng`/`pngquant` ou WebP se não usar LaTeX direto) e manter apenas um nome de PDF consistente entre `relatorio_staer.tex` e `docs/astra_staer.pdf`. |
| **Resolvido** | **Fonte `Satoshi` não carregada em `ErrorBoundary`** | `web/src/components/ErrorBoundary.tsx` atualizado para `var(--font-sans)`. | — |

---

## 3. Otimizações recomendadas

1. **Modularizar os 3 ficheiros mais pesados:**
   - `web/src/App.tsx` (**72,4 KB / 1 758 linhas**): extrair `useLiveTraffic`, `useAircraftDetails` e `useReplayPlayer` para `web/src/hooks/` e separar a barra superior/pesquisa em componente próprio (`TopNavBar.tsx`).
   - `web/src/components/FlightSim3DView.tsx` (**62,1 KB / 1 583 linhas**): separar a camada custom Three.js (`sim3dLayer.ts`) e estilos do mapa da lógica de UI/estado React.
   - `worker/src/index.ts` (**41,4 KB / 1 041 linhas**): dividir por domínio (`routes/liveTraffic.ts`, `routes/aircraft.ts`, `routes/weather.ts`, `routes/snapshots.ts` e `cron.ts`).
2. **Desempenho do bundle e CSS:**
   - `web/src/components/CockpitPfdOverlay.tsx` (23,8 KB) + `CockpitPfdOverlay.css` (20,5 KB / 1 071 linhas): auditar seletores não usados e garantir que a animação contínua em `cockpit` pausa quando o separador está em *background* (`document.visibilityState`).
   - Reduzir peso de `docs/images/report_03_sim3d_perseguicao.png` (2,3 MB) e recompilar `docs/astra_staer.pdf` para diminuir o clone do repositório.
3. **Alinhar esquemas SQL e versões:**
   - `data/schema.sql` (SQLite/PostgreSQL genérico) e `supabase/migrations/20261124_init_staer.sql` (Supabase com PostGIS, `snapshots` JSONB e RLS) divergem em estrutura; documentar claramente ou gerar um a partir do outro.
   - `worker/package.json` usa `wrangler: ^3.72.0` enquanto a raiz usa `^3.114.17` (e há aviso de `wrangler@4` disponível); alinhar a mesma versão em ambos.
4. **Hardening de segurança no Worker e Android:**
   - `web/capacitor.config.ts` atualizado para `allowMixedContent: false`.
   - Adicionar *rate limiting* simples no Worker (ex.: Cloudflare Rate Limiting binding) em rotas que fazem *fan-out* para APIs externas (`/api/live-traffic`, `/api/aircraft/:hex`, `/api/weather-grid`).
   - Substituir `'unsafe-inline'` em `script-src` da CSP quando possível (atualmente seguro para Vite/inline boot, mas idealmente apertar em evolução futura).
   - `GET /api/health` adicionado também em `server.py` para paridade total entre Worker e backend local.

---

## 4. Testes e funcionalidades que vale a pena adicionar

### Testes automatizados
- **Worker (`web/src/__tests__/workerGeo.test.ts`):** testes unitários adicionados para `haversineKm`, `calculateAzimuth`, `calculateElevation`, `parseRawMetar` e `sanitizeAltFt` em `worker/src/geo.ts`. Falta cobrir validação `400` de `/api/aircraft/:hex` e limites de `/api/metar` / `/api/snapshots`.
- **Frontend (`web/src/__tests__/`):** testar importação/validação de JSON de Replay, formatação/exportação CSV de amostras RF e lógica de filtros de tráfego.
- **Python (`tests/test_server.py` com Pytest):** validar cálculos RF e normalização de payloads `dump1090` em `server.py`.

### Funcionalidades de alto valor
1. **Exportação GeoJSON / KML para tráfego filtrado e Replay** (o trilho individual da aeronave em `FlightDrawer.tsx` já suporta GeoJSON e KML; a Análise RF já exporta CSV).
2. **Geofencing configurável** em torno do ISEP (ou ponto escolhido pelo utilizador) com alerta visual/sonoro quando uma aeronave entra na zona.
3. **Cache de *tiles* locais (Android / Replay)** para demonstração completamente offline da área do Porto.
4. **Gráficos RF avançados:** sobrepor perfil teórico de linha de vista (DTM/terreno) ao diagrama polar e calcular média/desvio por setor azimutal.
5. **Painel de estado de fontes na UI** consumindo `GET /api/health` (ex.: indicador discreto de estado `dump1090`, `adsb.lol`, `OpenSky` e `Supabase`).
6. **Workflow de release Android assinado** (`assembleRelease` com keystore em GitHub Secrets) para distribuição fora de depuração.
