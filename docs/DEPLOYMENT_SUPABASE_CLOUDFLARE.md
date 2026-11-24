# Guia de Alojamento e Chaves de API: Supabase & Cloudflare Workers
## Sistema de Telemetria Modo S (STAER) — Alojamento Direto via GitHub (Zero Cartão de Crédito)

Este guia detalha o processo completo para alojar a infraestrutura do STAER diretamente a partir do **GitHub** para a **Cloudflare Workers** (Frontend React SPA + API REST + Cron Trigger num único Worker) e **Supabase** (Base de dados PostgreSQL 15 gerida com PostGIS).

> [!IMPORTANT]
> **Zero Custos e Zero Cartão de Crédito:**
> - O frontend e a API são servidos conjuntamente pelo **Cloudflare Worker** através do sistema nativo de **Workers Static Assets** (sem necessidade de Cloudflare Pages).
> - Os snapshots de telemetria a cada minuto (UC06) são gravados diretamente no **Supabase (PostgreSQL JSONB)**, eliminando a dependência do Cloudflare R2 (o qual exigiria introduzir cartão de crédito).
> - Toda a publicação é automática via **GitHub Actions** em cada `git push`.

---

## 1. Tabela Resumo de Chaves e Credenciais Necessárias

| Serviço | Nome do Segredo / Variável | Custo | Onde Obter no Dashboard | Finalidade no STAER |
| :--- | :--- | :--- | :--- | :--- |
| **Supabase** | `SUPABASE_URL` | Grátis | [supabase.com](https://supabase.com) $\to$ *Project Settings $\to$ API Keys* | URL do seu projeto PostgreSQL na nuvem (ex.: `https://xyz.supabase.co`). |
| **Supabase** | `SUPABASE_PUBLISHABLE_KEY` | Grátis | [supabase.com](https://supabase.com) $\to$ *Project Settings $\to$ API Keys* | **Chave de publicação (Publishable Key)** (começa por `sbp_...`). Chave pública segura para consumo no frontend e na app móvel. |
| **Supabase** | `SUPABASE_SECRET_KEY` | Grátis | [supabase.com](https://supabase.com) $\to$ *Project Settings $\to$ API Keys* | **Chave secreta (Secret Key)** (começa por `sbs_...`). Usada no Worker para gravar snapshots e telemetria ignorando RLS. |
| **Cloudflare** | `CLOUDFLARE_API_TOKEN` | Grátis | [dash.cloudflare.com](https://dash.cloudflare.com) $\to$ *My Profile $\to$ API Tokens* | Token com permissão `Edit Cloudflare Workers` para o GitHub Actions publicar o código. |
| **Cloudflare** | `CLOUDFLARE_ACCOUNT_ID` | Grátis | [dash.cloudflare.com](https://dash.cloudflare.com) $\to$ *Workers & Pages (menu lateral direito)* | ID numérico/hexadecimal da sua conta Cloudflare. |

### APIs Externas (100% Abertas — Zero Chaves Necessárias):
- **adsbdb.com:** Enriquecimento de rotas aéreas e modelos ICAO — **Sem chave**.
- **Planespotters.net:** Fotografias reais de aeronaves — **Sem chave** (requer atribuição).
- **AviationWeather.gov:** Boletins meteorológicos METAR dos aeroportos (LPPR, LPPT) — **Sem chave**.
- **Esri World Dark Gray Basemap:** Cartografia militar/radar escura de alta velocidade — **Sem chave** e sem marca de água.
- **dump1090 do DEE (Professor):** `https://ads-b.jcboliveira.xyz/dump1090/data/aircraft.json` — **Sem chave**.

---

## 2. Passo 1: Inicializar o Supabase (PostgreSQL + PostGIS)

1. Aceda a [supabase.com](https://supabase.com) e crie um novo projeto gratuito (ex.: `staer-radar`).
2. Vá a **SQL Editor** no menu esquerdo do painel do Supabase.
3. Abra o ficheiro de migração [supabase/migrations/20261124_init_staer.sql](file:///C:/Users/vasco/Documents/astra/supabase/migrations/20261124_init_staer.sql), copie todo o seu código SQL e cole no editor.
4. Clique em **Run**. O script cria:
   - Extensão `postgis` e `uuid-ossp`.
   - Tabelas `aircraft`, `positions`, `routes_cache`, `aircraft_media`, `receiver_station` e `snapshots` (com coluna `raw_payload JSONB`).
   - Índices espaciais GiST e políticas de leitura pública (RLS).
5. Vá a **Project Settings $\to$ API Keys** e aponte os 3 valores:
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY` (`sbp_...`)
   - `SUPABASE_SECRET_KEY` (`sbs_...`)

---

## 3. Passo 2: Obter as Credenciais da Cloudflare

1. Aceda a [dash.cloudflare.com](https://dash.cloudflare.com).
2. Obter o **Account ID**:
   - Vá a **Compute (Workers & Pages)**.
   - Na barra lateral direita, copie o **Account ID**.
3. Obter o **API Token**:
   - Clique no ícone do seu perfil (canto superior direito) $\to$ **My Profile** $\to$ **API Tokens**.
   - Clique em **Create Token**.
   - Selecione o template **Edit Cloudflare Workers** $\to$ clique em **Use template**.
   - Em *Account Resources*, selecione a sua conta.
   - Clique em **Continue to summary** $\to$ **Create Token**.
   - Copie o token gerado (`CLOUDFLARE_API_TOKEN`).

---

## 4. Passo 3: Configurar os Segredos no GitHub (Alojamento Direto)

Para que o GitHub construa e aloje o projeto automaticamente em cada `git push`:

1. No seu repositório GitHub (`https://github.com/VascoMagolo/astra-staer`):
2. Clique em **Settings** $\to$ **Secrets and variables** $\to$ **Actions**.
3. Clique em **New repository secret** e adicione os seguintes 5 segredos:
   - `CLOUDFLARE_API_TOKEN`: O token de API gerado no Passo 2.
   - `CLOUDFLARE_ACCOUNT_ID`: O seu Account ID da Cloudflare.
   - `SUPABASE_URL`: O URL do seu Supabase (`https://xyz.supabase.co`).
   - `SUPABASE_SECRET_KEY`: A sua chave secreta do Supabase (`sbs_...`).
   - `SUPABASE_PUBLISHABLE_KEY`: A sua chave pública do Supabase (`sbp_...`).

---

## 5. Passo 4: Como Funciona o Alojamento com Cloudflare Workers

O STAER utiliza a funcionalidade de **Workers Static Assets** da Cloudflare:
- [worker/wrangler.toml](file:///C:/Users/vasco/Documents/astra/worker/wrangler.toml) define:
  ```toml
  name = "staer-edge-worker"
  main = "src/index.ts"
  compatibility_date = "2024-09-01"

  [assets]
  directory = "../web/dist"
  binding = "ASSETS"
  not_found_handling = "single-page-application"

  [triggers]
  crons = ["* * * * *"]
  ```
- **Rotas de API (`/api/live-traffic`, `/api/receiver`):** O Worker processa os dados da antena do DEE em tempo real e aplica cache de 2 segundos.
- **Frontend SPA (`/`, `/assets/*`):** O Worker entrega diretamente o website React compilado.
- **Cron de 1 minuto:** A cada minuto, o Worker faz fetch ao dump1090 e grava o snapshot na base de dados Supabase (`snapshots`).

---

## 6. Passo 5: Enviar para o GitHub e Ativar o Host

Basta executar no terminal:

```bash
# 1. Adicionar as alterações
git add .

# 2. Criar commit de publicação
git commit -m "feat: unified cloudflare worker with static assets and github actions"

# 3. Enviar para o GitHub
git push origin main
```

Assim que o push terminar:
1. Vá ao separador **Actions** no seu repositório GitHub.
2. Verá o workflow **Deploy STAER to Cloudflare Worker** a executar:
   - Compila o frontend React (`npm run build`).
   - Instala as dependências do Worker.
   - Executa `wrangler deploy` e publica tanto o Frontend como a API na Cloudflare!
3. O Worker fica imediatamente disponível no seu domínio gratuito:
   `https://staer-edge-worker.<seu-subdominio>.workers.dev`

---

## 7. Integração com a Aplicação Móvel Android (APK)

No ficheiro [mobile/App.tsx](file:///C:/Users/vasco/Documents/astra/mobile/App.tsx), basta atualizar o URL base da API para o endereço do Worker na Cloudflare:

```typescript
const API_URL = 'https://staer-edge-worker.<seu-subdominio>.workers.dev';
```

Desta forma, o website e o APK comunicam em tempo real com o mesmo Worker na borda da Cloudflare e gravam na mesma base de dados Supabase.
