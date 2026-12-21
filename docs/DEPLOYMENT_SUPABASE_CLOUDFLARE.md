# Alojamento: Cloudflare Workers e Supabase

Este guia descreve a topologia configurada no repositório: um Cloudflare Worker serve a aplicação SPA, a API REST e o Cron; o Supabase PostgreSQL armazena snapshots. Não é necessário configurar Cloudflare Pages, R2 ou D1.

## Pré-requisitos

- Repositório GitHub e uma conta Cloudflare com Workers ativado.
- Projeto Supabase PostgreSQL.
- Node.js 20 para executar os comandos localmente.

## 1. Preparar o Supabase

1. Cria um projeto Supabase.
2. No SQL Editor, executa a migração [20261124_init_staer.sql](../supabase/migrations/20261124_init_staer.sql).
3. Obtém o URL do projeto e a chave secreta de servidor em **Project Settings → API**.
4. Nunca coloques a chave secreta em código, frontend, screenshots ou repositório.

A migração cria tabelas para `aircraft`, `positions`, `routes_cache`, `aircraft_media`, `receiver_station` e `snapshots`, com políticas RLS. A gravação agendada utiliza `snapshots` e atualiza `aircraft`.

## 2. Configurar o Worker

O nome, entry point, assets SPA, URL do dump1090, coordenadas da estação e Cron estão declarados em [worker/wrangler.toml](../worker/wrangler.toml) (`name = "staer-edge-worker"`). O Cron está configurado para cada minuto.

> **Atenção ao nome do Worker:** o hostname público atualmente ativo é `https://astra-staer.vascomagolo.workers.dev/`, enquanto `worker/wrangler.toml` define `name = "staer-edge-worker"`. Garante que os segredos do Supabase são aplicados ao Worker que efetivamente serve o tráfego de produção (e considera alinhar `name` no `wrangler.toml` com `astra-staer` ou usar `--name astra-staer` no deploy manual).

No dashboard Cloudflare, abre as definições do Worker de produção e configura como **runtime secrets/variables**:

| Nome | Tipo | Obrigatório para |
| --- | --- | --- |
| `SUPABASE_URL` | Variable | Leitura/gravação de snapshots no Supabase |
| `SUPABASE_SECRET_KEY` | Secret | Escrita agendada e acesso de servidor |
| `SUPABASE_PUBLISHABLE_KEY` | Variable | Fallback de leitura do endpoint de snapshots; não substitui a chave secreta para escrita |

O Worker também aceita nomes legados (`SUPABASE_SERVICE_ROLE_KEY` e `SUPABASE_ANON_KEY`), mas recomenda-se usar os nomes atuais. A chave secreta deve ser configurada como secret, não como variável pública.

## 3. Configurar Cloudflare Workers Builds

Se ligares o repositório diretamente ao Cloudflare Workers Builds, configura:

- **Root directory:** raiz do repositório.
- **Build command:** `npm run build`.
- **Deploy command:** `npm run deploy`.

O comando `npx wrangler deploy` executado na raiz não encontra a configuração do Worker, que está em `worker/wrangler.toml`. O script `npm run deploy` já encaminha o deploy para a pasta `worker/`, onde o Wrangler encontra essa configuração e publica também os assets gerados em `web/dist`.

## 4. Configurar GitHub Actions

Em **Settings → Secrets and variables → Actions**, cria:

- `CLOUDFLARE_API_TOKEN`: token com permissões para publicar Workers na conta.
- `CLOUDFLARE_ACCOUNT_ID`: identificador da conta Cloudflare.

O workflow [.github/workflows/deploy.yml](../.github/workflows/deploy.yml) compila a aplicação e executa `wrangler deploy` em pushes para `main`/`master`, ou manualmente via `workflow_dispatch`. Os segredos do Supabase devem existir também na configuração runtime do Worker; fornecê-los ao processo de CI, por si só, não cria bindings persistentes no Worker.

## 5. Publicar manualmente

Na raiz do repositório:

```powershell
npm --prefix web ci
npm --prefix worker ci
npm --prefix web run build
npm --prefix worker run deploy
```

Para deploy manual, autentica o Wrangler com `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` no ambiente ou usa `npx wrangler login`. Não publiques `.env` nem credenciais no terminal partilhado.

Após publicação, testa:

```text
https://<nome-do-worker>.<subdominio>.workers.dev/api/health
https://<nome-do-worker>.<subdominio>.workers.dev/api/receiver
```

O hostname de produção configurado atualmente está indicado no [README principal](../README.md).

## 6. Verificar snapshots

- Confirma que `SUPABASE_URL` e `SUPABASE_SECRET_KEY` estão configuradas no runtime do Worker.
- Confirma que o Cron está ativo e que o endpoint do dump1090 está acessível a partir do Worker.
- Confirma a chegada de registos na tabela `snapshots` e a atualização de `aircraft`.
- A aplicação carrega snapshots por `GET /api/snapshots?limit=...`.

Se a integração Supabase não estiver configurada, o Worker pode continuar a servir a SPA e outras rotas, mas não consegue gravar o histórico na cloud. A falha de uma fonte externa pode deixar intervalos sem snapshots; o código atual não promete retries duráveis nem preenchimento retroativo.

## 7. Android

O APK é uma WebView Capacitor da aplicação React, não um cliente React Native separado. O cliente nativo aponta para o Worker publicado por omissão. O workflow [.github/workflows/build-android-apk.yml](../.github/workflows/build-android-apk.yml) produz o artefacto `STAER-Radar-Android-APK`; a compilação local e os requisitos constam no [README](../README.md).

## Segurança e operação

- Nunca exponhas `SUPABASE_SECRET_KEY` nem `CLOUDFLARE_API_TOKEN`.
- A chave publishable/anon é pública por natureza, mas não tem permissões de escrita privilegiadas.
- Mantém as políticas RLS e permissões do projeto Supabase alinhadas com a migração.
- Fontes de tráfego, meteorologia e mapas são serviços externos sujeitos a disponibilidade, quotas e termos próprios.
- A política de retenção e o custo/limite do plano Supabase devem ser verificados no dashboard; não assumas retenção ilimitada ou custo zero.
