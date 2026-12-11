# STAER — Sistema de Telemetria Modo S (Flight Radar)

Plataforma full-stack de monitorização aeronáutica em tempo real (ADS-B / Modo S) com radar global 2D/3D, simulação 3D interativa de aeronaves em tempo real (Three.js + MapLibre GL), camadas meteorológicas (vento, temperatura e humidade), analítica RF (alcance rádio, linha de vista, distribuição por classe) e modo de Replay histórico offline/online.

- **Produção (Cloudflare Workers):** [https://astra-staer.vascomagolo.workers.dev/](https://astra-staer.vascomagolo.workers.dev/)
- **Healthcheck / Diagnóstico:** `GET /api/health`
- **Relatório Técnico & Capturas:** [`docs/relatorio_staer.pdf`](docs/relatorio_staer.pdf) ([LaTeX](docs/relatorio_staer.tex))

---

## Arquitetura do Repositório

| Diretoria | Função |
| --- | --- |
| `web/` | Aplicação React + TypeScript + Vite (MapLibre GL, Leaflet, Three.js, Capacitor Android) |
| `worker/` | Backend Cloudflare Worker (`src/index.ts`, cache global ADS-B, enriquecimento de frotas/rotas, persistência Supabase, cron) |
| `shared/` | Utilitários partilhados entre frontend e Worker (`radioMath.ts`, `api.ts`, `types.ts`) |
| `supabase/` | Migrações SQL PostgreSQL + PostGIS com Row Level Security (RLS) ativada |
| `data/` | Esquema base, dados de referência e snapshots locais |
| `server.py` | Servidor local FastAPI/Python para desenvolvimento e modo offline |
| `docs/` | Relatório académico em LaTeX/PDF e capturas de ecrã desktop/mobile |
| `.github/workflows/` | Pipelines CI (`ci.yml`), deploy Cloudflare (`deploy.yml`) e build APK Android (`build-android-apk.yml`) |

---

## Arranque Local

### 1. Instalar dependências
```bash
npm --prefix web install
npm --prefix worker install
```

### 2. Frontend Web (Vite)
```bash
npm run web:dev
```
Em desenvolvimento, o Vite faz proxy de `/api/*` para `http://127.0.0.1:8000` (pode arrancar `python server.py` ou `npm run worker:dev`).

### 3. Backend Cloudflare Worker (local)
```bash
npm run worker:dev
```

### 4. Testes e Validação
```bash
# Testes unitários (Vitest)
npm --prefix web test

# Verificação de tipos TypeScript e build de produção
npm --prefix web run build
```

---

## Aplicação Android Nativa (`.apk`)

O cliente móvel é empacotado como aplicação Android nativa através do **Capacitor** em `web/android/` (`appId: pt.staer.radar`), ligando-se diretamente à API de produção em `https://astra-staer.vascomagolo.workers.dev`.

### Build automática via GitHub Actions
Cada push para `main` em `web/**` ou `shared/**` gera o artefacto `STAER-Radar-Android-APK` no workflow **Build Android APK (STAER Radar)** (`.github/workflows/build-android-apk.yml`).

### Build local (requer Android SDK + JDK 17)
```bash
npm --prefix web run build
cd web
npx cap sync android
cd android
./gradlew assembleDebug
```
O APK gerado fica em `web/android/app/build/outputs/apk/debug/app-debug.apk`.
