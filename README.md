# STAER Radar

Plataforma web e Android para visualizar telemetria ADS-B/Modo S, explorar tráfego global e local, acompanhar meteorologia, consultar voos e analisar a receção da estação DEE/ISEP.

- **Aplicação e API em produção:** <https://astra-staer.vascomagolo.workers.dev/>
- **Healthcheck:** <https://astra-staer.vascomagolo.workers.dev/api/health>
- **Guia da documentação:** [docs/README.md](docs/README.md)
- **Referência da API REST:** [docs/API.md](docs/API.md)
- **Arquitetura:** [docs/architecture/ARQUITETURA_E_SERVICOS.md](docs/architecture/ARQUITETURA_E_SERVICOS.md)
- **Alojamento:** [docs/DEPLOYMENT_SUPABASE_CLOUDFLARE.md](docs/DEPLOYMENT_SUPABASE_CLOUDFLARE.md)
- **Auditoria e plano de melhorias:** [docs/AUDITORIA_E_MELHORIAS.md](docs/AUDITORIA_E_MELHORIAS.md)
- **Relatório técnico:** [PDF (`docs/astra_staer.pdf`)](docs/astra_staer.pdf) · [LaTeX (`docs/relatorio_staer.tex`)](docs/relatorio_staer.tex)

## Funcionalidades

- Radar 2D com tráfego global, regional ou recebido diretamente pela estação DEE/ISEP; ícones de aeronave, rotas, rasto, seleção e seguimento.
- Simulação 3D da aeronave selecionada, com câmaras Perseguição, Cockpit, Órbita e Livre; o Cockpit combina vista exterior, moldura panorâmica, painéis PFD/ND/ECAM-EICAS e comandos visuais. Mapa satélite ou edifícios 3D, terreno e tráfego próximo.
- Radar 3D local em coordenadas ENU, com altitude, vetores de rumo, rasto vertical e seleção de aeronaves.
- Lista de voos, pesquisa por callsign, hex, matrícula, modelo, operador e squawk; filtros de altitude e frota.
- Camadas meteorológicas de vento, temperatura, humidade e precipitação; METAR de aeroportos associados a uma rota.
- Alertas visuais para squawks 7500/7600/7700 e alertas sonoros opcionais para emergências e passagens próximas do ISEP.
- Análise RF da estação DEE/ISEP, com diagramas de alcance e sinal, histórico local até 24 horas e exportação CSV.
- Replay de snapshots do servidor ou de ficheiros JSON locais, com controlos de reprodução e velocidade.

> O Replay aceita dados locais, mas os mapas, imagens e serviços meteorológicos podem continuar a precisar de Internet. Não é um pacote cartográfico offline completo.

## Estrutura do repositório

| Caminho | Conteúdo |
| --- | --- |
| `web/` | SPA React + TypeScript + Vite; Leaflet, MapLibre GL, Three.js e cliente Android Capacitor |
| `worker/` | API de produção Cloudflare Worker e Cron de gravação de snapshots |
| `shared/` | Tipos, cliente de API e cálculos partilhados |
| `server.py` | Backend FastAPI local, incluindo armazenamento SQLite e endpoints para desenvolvimento |
| `supabase/` | Migrações PostgreSQL para snapshots e telemetria |
| `docs/` | Guias, especificação, diagramas e relatório |
| `.github/workflows/` | CI, publicação Cloudflare e criação do APK Android |

## Requisitos

- Node.js 20 ou compatível e npm.
- Python 3 e as dependências FastAPI, Uvicorn, httpx e Pydantic para executar o backend local.
- JDK 17 e Android SDK apenas para compilar o APK localmente.

## Desenvolvimento local

Instala as dependências do frontend e do Worker:

```powershell
npm --prefix web ci
npm --prefix worker ci
```

Para usar o backend FastAPI local, instala também as dependências Python:

```powershell
python -m pip install fastapi uvicorn httpx pydantic
```

Inicia o backend local e o frontend em terminais separados:

```powershell
python server.py
npm run web:dev
```

O Vite abre em `http://localhost:3000` e encaminha `/api` para `http://localhost:8000`. Para testar a API Cloudflare localmente em vez do FastAPI, inicia o Worker em `8000`:

```powershell
npm --prefix worker run dev -- --port 8000
```

Configura os valores locais no `.env` com base em `.env.example`. Nunca publiques chaves secretas. O frontend nativo Capacitor usa a API de produção por omissão.

## Testes e build

```powershell
npm --prefix web test
npm --prefix web run build
```

A CI executa verificação TypeScript, testes Vitest e build de produção. Para compilar a aplicação Android localmente:

```powershell
npm --prefix web run build
Set-Location web
npx cap sync android
Set-Location android
.\gradlew.bat assembleDebug
```

O APK de depuração é criado em `web/android/app/build/outputs/apk/debug/app-debug.apk`. Também pode ser obtido no artefacto `STAER-Radar-Android-APK` do workflow GitHub Actions.

## Alojamento

> O workflow de publicação compila a SPA e implementa Worker, API e assets estáticos no Cloudflare. O Cron do Worker grava snapshots no Supabase a cada minuto (quando `SUPABASE_URL` e `SUPABASE_SECRET_KEY` estão configuradas no runtime). Os passos, segredos e a divergência conhecida entre o nome em `worker/wrangler.toml` (`staer-edge-worker`) e o hostname `astra-staer.vascomagolo.workers.dev` estão no [guia de alojamento](docs/DEPLOYMENT_SUPABASE_CLOUDFLARE.md).
>
> Nota sobre Docker: `Dockerfile.frontend` e `docker-compose.yml` foram atualizados para *multi-stage build* a partir de `web/` e backend FastAPI/SQLite (`docker compose up --build`).

## Limites importantes

- Os valores RF dependem do recetor e do ganho configurado; os gráficos são ferramentas de observação, não uma medição calibrada de materiais do edifício.
- A simulação de cockpit é uma visualização ilustrativa baseada na telemetria disponível; não é um instrumento certificado nem deve ser usada para operação aeronáutica.
- A disponibilidade, latência e termos de uso de fontes externas e tiles dependem dos respetivos fornecedores.
