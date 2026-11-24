# Guia de Alojamento e Chaves de API: Supabase & Cloudflare
## Sistema de Telemetria Modo S (STAER) — Alojamento na Nuvem a Custo Zero

Este guia detalha o processo passo a passo para alojar a infraestrutura completa do STAER na **Cloudflare** (Frontend em Pages e API de borda/cron em Workers) e no **Supabase** (PostgreSQL gerido com PostGIS), indicando exatamente que chaves de API e credenciais são necessárias.

---

## 1. Que Chaves de API são Necessárias?

| Serviço | Chave / Credencial | Custo | Onde Obter | Para que serve no STAER? |
| :--- | :--- | :--- | :--- | :--- |
| **Supabase** | `SUPABASE_URL` | Gratuito | [supabase.com](https://supabase.com) $\to$ *Project Settings $\to$ API Keys* | URL da instância de PostgreSQL na nuvem. |
| **Supabase** | `SUPABASE_PUBLISHABLE_KEY` (ou `anon`) | Gratuito | [supabase.com](https://supabase.com) $\to$ *Project Settings $\to$ API Keys* | **Chave de publicação (Publishable Key)** pública para o frontend (começa por `sbp_...`). Segura para usar no browser e app. |
| **Supabase** | `SUPABASE_SECRET_KEY` (ou `service_role`) | Gratuito | [supabase.com](https://supabase.com) $\to$ *Project Settings $\to$ API Keys* | **Chave secreta (Secret Key)** de serviço que permite ao Worker e ao Ingestor gravar telemetria sem restrições de RLS (começa por `sbs_...`). |
| **Cloudflare** | `CLOUDFLARE_API_TOKEN` | Gratuito | [dash.cloudflare.com](https://dash.cloudflare.com) $\to$ *My Profile $\to$ API Tokens* | Utilizado pelo `wrangler` para publicar o Worker e o Pages a partir do terminal. |
| **Cloudflare** | Conta / Login Grátis | Gratuito | [dash.cloudflare.com](https://dash.cloudflare.com) | Publicação do Worker e Pages via terminal (`npx wrangler`). **Zero cartão de crédito necessário.** |

### APIs Externas que NÃO Necessitam de Chave (100% Abertas e Gratuitas):
- **adsbdb.com API:** Rotas e modelos por *callsign* — **Sem chave**.
- **Planespotters.net API:** Fotografias de aeronaves — **Sem chave** (requer apenas atribuição de autor).
- **AviationWeather.gov:** Boletins METAR de aeroportos — **Sem chave**.
- **Esri World Dark Gray Basemap:** Cartografia de radar escura — **Sem chave**.
- **dump1090 do DEE (Professor):** `ads-b.jcboliveira.xyz` — **Sem chave**.

---

## 2. Passo 1: Configuração da Base de Dados no Supabase

1. Crie uma conta gratuita em [supabase.com](https://supabase.com) e crie um novo projeto (ex.: `staer-radar`).
2. Escolha a região mais próxima (ex.: `Frankfurt / eu-central-1` ou `London / eu-west-2`).
3. Quando o projeto estiver pronto, clique em **SQL Editor** no menu lateral esquerdo.
4. Abra o ficheiro [supabase/migrations/20261124_init_staer.sql](file:///C:/Users/vasco/Documents/astra/supabase/migrations/20261124_init_staer.sql), copie todo o seu conteúdo e cole no editor do Supabase.
5. Clique em **Run** (Executar). O script irá:
   - Ativar as extensões `postgis` e `uuid-ossp`.
   - Criar as tabelas `aircraft`, `positions`, `routes_cache`, `aircraft_media` e `receiver_station`.
   - Configurar índices espaciais GiST e políticas de segurança Row Level Security (RLS).
6. Vá a **Project Settings $\to$ API Keys** e copie:
   - **Project URL** $\to$ `SUPABASE_URL`
   - **Publishable Key (`sbp_...`)** $\to$ `SUPABASE_PUBLISHABLE_KEY` (chave pública para o cliente/browser)
   - **Secret Key (`sbs_...`)** $\to$ `SUPABASE_SECRET_KEY` (chave secreta para o Worker/servidor)

---

## 3. Passo 2: Alojamento do Backend e Cron no Cloudflare Workers (Zero Cartão)

O Cloudflare Worker ([worker/src/index.ts](file:///C:/Users/vasco/Documents/astra/worker/src/index.ts)) desempenha duas funções críticas:
- **API REST na borda (`/api/live-traffic`):** Serve telemetria com cache de 2 segundos, protegendo o servidor do professor de sobrecarga.
- **Cron Trigger de 1 minuto (UC06):** Descarrega o snapshot do dump1090 e persiste-o diretamente no **Supabase** (na tabela `snapshots` em JSONB), eliminando a necessidade do Cloudflare R2 e sem pedir cartão de crédito!

### Comandos de Publicação:
```bash
cd worker

# 1. Instalar o CLI da Cloudflare (Wrangler)
npm install

# 2. Autenticar na Cloudflare (Apenas login de browser gratuito — SEM CARTÃO)
npx wrangler login

# 3. Configurar as credenciais secretas do Supabase no Worker
npx wrangler secret put SUPABASE_URL
# Cole o seu Project URL do Supabase quando solicitado

npx wrangler secret put SUPABASE_SECRET_KEY
# Cole a sua Secret Key do Supabase quando solicitado

# 4. Publicar o Worker na rede global da Cloudflare
npm run deploy
```

No final, a Cloudflare fornecerá o URL do seu Worker, por exemplo:
`https://staer-edge-worker.<seu-subdominio>.workers.dev`

---

## 4. Passo 3: Alojamento do Website no Cloudflare Pages

O website React + TypeScript compilado em `web/dist/` pode ser alojado globalmente a custo zero no Cloudflare Pages:

```bash
# 1. Garantir que a compilação de produção do React está atualizada
cd web
npm run build

# 2. Publicar a pasta dist diretamente no Cloudflare Pages
npx wrangler pages deploy dist --project-name=staer-flight-radar
```

A Cloudflare irá gerar imediatamente um endereço HTTPS público gratuito (ex.: `https://staer-flight-radar.pages.dev`), acessível em computadores e telemóveis em todo o mundo.

---

## 5. Integração com a Aplicação Móvel Android (APK)

Na aplicação móvel React Native ([mobile/App.tsx](file:///C:/Users/vasco/Documents/astra/mobile/App.tsx)), basta alterar a constante `API_URL` para o endereço do seu Cloudflare Worker alojado:

```typescript
// mobile/App.tsx
const API_URL = 'https://staer-edge-worker.<seu-subdominio>.workers.dev';
```

Desta forma, tanto o website na Cloudflare Pages como o APK instalado no telemóvel Android comunicam com a mesma infraestrutura na nuvem 24/7 com alta disponibilidade e zero custos.
