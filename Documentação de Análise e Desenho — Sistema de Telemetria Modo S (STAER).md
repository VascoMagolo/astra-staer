# STAER — Especificação de análise e desenho

**Estado:** documentação da implementação atual.
**Âmbito:** visualização de tráfego ADS-B/Modo S, exploração de voos, análise observacional da receção DEE/ISEP e gravação/reprodução de snapshots.

Esta especificação descreve o código existente. Não trata metas antigas, protótipos ou ideias futuras como funcionalidades entregues. Ver também o [README do projeto](README.md), a [arquitetura](docs/architecture/ARQUITETURA_E_SERVICOS.md) e o [índice de documentação](docs/README.md).

## 1. Visão do produto

O STAER disponibiliza uma aplicação React para explorar telemetria de aeronaves em mapa 2D e vistas 3D. A aplicação agrega tráfego global/comunitário e dados recebidos diretamente pela estação DEE/ISEP, permite pesquisar e filtrar aeronaves, consulta metadados e meteorologia quando disponíveis, e oferece Replay de snapshots.

### Dentro do âmbito atual

- Website responsivo e pacote Android através de Capacitor.
- API Cloudflare Worker em produção e backend FastAPI/SQLite para execução local.
- Vistas Radar 2D, Radar 3D, Simulação 3D, Lista de Voos, Análise RF e Replay.
- Cache e composição de fontes externas, gravação agendada opcional em Supabase.

### Fora do âmbito / limitações

- Não é um sistema de controlo de tráfego aéreo, navegação ou despacho operacional.
- A simulação de cockpit, modelos, avisos TCAS e indicação RF são visuais/informativos, não certificados nem instrumentos de medição calibrados.
- Replay local não inclui tiles nem recursos externos; não garante uma experiência integral sem Internet.
- A vista RF atual não é um pipeline científico com amostragem estatística, intervalos de confiança ou identificação causal de materiais de construção.
- Disponibilidade, cobertura e termos das APIs externas não são garantidos pelo STAER.

## 2. Glossário

| Termo | Significado |
| --- | --- |
| ADS-B / Modo S | Mensagens de vigilância transmitidas pelo transponder; os feeds podem conter posições e estado de voo |
| `hex` | Identificador hexadecimal do alvo; endereços temporários podem ter prefixo `~` |
| `callsign` | Identificação de voo que pode ser transmitida ou enriquecida |
| `rx_dee` | Amostra recebida pela estação DEE/ISEP |
| RSSI | Indicador de intensidade recebido; a fonte DEE expressa-o em dBFS |
| `P_norm` | Valor indicativo `RSSI + 20 log10(d_km)` usado na comparação por distância |
| FSPL | Perda em espaço livre teórica em função de distância e frequência |
| Squawk | Código SSR de quatro algarismos; 7500, 7600 e 7700 têm significado de emergência |
| Snapshot | Payload de aeronaves guardado num instante |
| Replay | Apresentação sequencial de snapshots |
| ENU | Referencial local Este-Norte-Cima usado pelo Radar 3D |
| Dead reckoning | Estimativa temporária de posição entre atualizações recebidas |

## 3. Funcionalidades implementadas

| ID | Funcionalidade | Comportamento |
| --- | --- | --- |
| US01 | Visualizar tráfego | Radar 2D, Radar 3D local, simulação 3D, lista de voos e seleção de alvo |
| US02 | Filtrar | Âmbitos Mundo/Regional/DEE, altitude e categorias de frota; camadas de tempo são opções visuais |
| US03 | Consultar detalhe | Telemetria, enriquecimento disponível, foto/crédito, rota, trilho e METAR de aeroporto |
| US04 | Pesquisar | Callsign, hex, modelo/tipo, matrícula, operador e squawk nos dados carregados |
| US05 | Localização | Marcador GPS do observador e recentragem após permissão |
| US06 | Gravar histórico cloud | Cron Worker a cada minuto, com inserção em Supabase quando configurado |
| US07 | Executar localmente | FastAPI em `server.py`, API local e armazenamento SQLite |
| US08 | Análise RF | Diagramas por setor, histórico local até 24 h e exportação CSV |
| US09 | Obter snapshots | Endpoint do histórico cloud/local ou importação de ficheiro JSON |
| US10 | Replay | Navegação entre frames, play/pausa e velocidades 1×/5×/10× |
| US11 | Alertas | Destaque de squawks e alertas sonoros opcionais |
| US12 | Enriquecimento | Consulta de metadados, fotos, rotas e trilhos através do Worker |

### 3.1 Mapa Radar 2D

O mapa Leaflet apresenta cartografia Esri, a estação e anéis de 25/50/100 NM. Os marcadores seguem rumo e altitude, suportam seleção e tooltips; quando existe detalhe de rota, desenha rota e rasto. A vista permite seguimento, medição geodésica em dois cliques, geolocalização do observador e camadas de vento, temperatura, humidade e precipitação.

Para controlar densidade, o render usa viewport com margem, prioriza alvo selecionado/emergências/DEE, limita os marcadores a 500 no desktop ou 220 em ecrãs móveis e reduz etiquetas sobrepostas. A estimativa de posição entre atualizações é uma projeção visual limitada, não telemetria recebida.

### 3.2 Radar 3D local

Three.js converte coordenadas geográficas para um plano ENU local ao recetor, mantém alvos próximos (até 200) e representa altitude, rumo, vetor de direção, etiqueta de alvo prioritário e linha vertical até ao plano do radar. A animação suaviza o movimento entre respostas. Malhas sem alterações visuais são mantidas; objetos alterados ou removidos são libertados.

### 3.3 Simulação 3D

MapLibre GL apresenta mapa satélite ou estilo urbano, terreno e edifícios quando a fonte os disponibiliza. Uma camada Three.js posiciona o modelo ilustrativo de aeronave e elementos de rasto. Os modos de câmara são Perseguição, Cockpit, Órbita e Livre. Cockpit mostra uma sobreposição panorâmica original com estrutura de janelas, overhead, glareshield e ecrãs PFD/ND dos dois postos, painel de sistemas e comandos visuais; o tráfego próximo pode ser selecionado e receber indicação visual TCAS. O segundo posto replica os mesmos dados da aeronave, não são sensores independentes.

Velocidade, rumo, altitude e taxa vertical refletem os campos recebidos quando disponíveis. Atitude é estimada; motor, piloto automático e comandos são simulações/indisponíveis. A indicação SIM deve permanecer clara. O mapa 3D mantém-se como cenário exterior — o cockpit não é uma fotografia nem um ambiente de voo renderizado à parte.

### 3.4 Análise RF

A vista utiliza contactos `rx_dee` que tenham distância, azimute e RSSI. Agrega o alcance em 24 sectores de 15°, compara amostras atuais com uma envolvente local de até 24 horas, apresenta RSSI/distância e referência FSPL, estima `P_norm` e sinaliza setores abaixo da média. Exporta amostras DEE atuais em CSV.

A comparação por setor é exploratória e sensível ao ganho do recetor, altitude, amostragem, geometria e propagação. Um desvio visual não prova que uma parede ou outro material o causou.

### 3.5 Replay

O utilizador pode pedir snapshots ao endpoint `/api/snapshots` ou importar JSON local compatível com `aircraft.json` ou frames `{ aircraft: [...] }`. A reprodução permite escolher frame e velocidade. A telemetria importada pode ser local, mas o mapa base, tiles e recursos remotos ainda podem gerar pedidos de rede.

## 4. Atores e casos de uso

| Ator | Objetivo |
| --- | --- |
| Observador | Ver, filtrar, pesquisar e selecionar tráfego |
| Analista | Consultar métricas RF e exportar amostras CSV |
| Apresentador | Demonstrar dados gravados em Replay |
| Cron do Worker | Obter e gravar snapshots periodicamente |
| Fontes de dados | Fornecer tráfego, metadados, meteorologia e mapas |

O diagrama atualizado está em [docs/use_cases/use_cases.puml](docs/use_cases/use_cases.puml).

### Cenários principais

**Tráfego ao vivo:** o cliente obtém `/api/live-traffic`, filtra os dados conforme o âmbito e a vista, atualiza os marcadores e interpola movimento entre respostas. Se uma fonte estiver indisponível, a cobertura pode ficar incompleta.

**Detalhe:** ao selecionar um alvo, o cliente chama `/api/aircraft/:hex`; os dados opcionais são apresentados quando disponíveis. O aeroporto de uma rota pode ser selecionado para pedir METAR.

**Snapshot:** o Cron tenta obter o payload DEE uma vez por minuto e inseri-lo no Supabase. Se houver erro ou configuração insuficiente, pode não ser criado um registo para esse instante.

**Replay:** o utilizador carrega snapshots do servidor ou um JSON local; a UI avança entre frames sem voltar a pedir tráfego ao vivo. A cartografia continua a depender dos fornecedores de tiles configurados.

## 5. Modelo de domínio e invariantes

Os conceitos principais são aeronave, observação de telemetria, origem da amostra, estação, voo/rota, aeroporto, fotografia, boletim METAR e snapshot. Os tipos partilhados encontram-se em [shared/types.ts](shared/types.ts); o diagrama conceptual em [docs/domain_model/domain_model.puml](docs/domain_model/domain_model.puml).

- Campos de posição, altitude, velocidade, rumo, RSSI e metadados podem estar ausentes.
- A origem distingue `rx_dee`, `adsb_fi`, `opensky` e `replay` quando é fornecida.
- Só amostras da origem `rx_dee` devem ser interpretadas como receção direta da estação.
- RSSI em dBFS não é dBm. Comparações entre sessões exigem configuração de recetor/ganho compatível.
- Dados de rota e fotografia são estimativas de fornecedores externos, não dados operacionais certificados.
- Histórico de snapshots no Supabase, histórico SQLite local e amostras RF no `localStorage` são armazenamentos separados.

## 6. Arquitetura e integrações

### 6.1 Componentes

| Componente | Papel |
| --- | --- |
| React + TypeScript | SPA e interface móvel |
| Leaflet | Mapa Radar 2D |
| MapLibre GL + Three.js | Simulação 3D com mapa e modelo de aeronave |
| Three.js | Radar 3D local |
| Cloudflare Worker | API/SPA cloud, cache de borda e Cron |
| Supabase PostgreSQL | Snapshots e tabelas de telemetria/metadados |
| FastAPI + SQLite | Execução local em `server.py` |
| Capacitor | Empacotamento Android da aplicação web |

Não fazem parte da arquitetura runtime descrita: Cloudflare Pages, R2, D1, Redis, TimescaleDB, cliente React Native separado ou serviço de streaming WebSocket.

### 6.2 Fontes externas

- **Tráfego:** dump1090 DEE, adsb.fi e OpenSky, conforme âmbito e disponibilidade.
- **Metadados e rota:** adsbdb, hexdb e dados de trilho OpenSky.
- **Fotografia:** Planespotters quando disponível.
- **Meteorologia:** Open-Meteo, RainViewer e AviationWeather.gov; o Worker também contempla fonte/fallback METAR adicional.
- **Cartografia e terreno:** Esri, OpenFreeMap e tiles de elevação configurados na simulação.

As fontes podem mudar termos, formato, quotas e disponibilidade. A lista exata de fornecedores e fallbacks pode evoluir; o código do Worker é a fonte de verdade.

### 6.3 Endpoints

| Endpoint | Função |
| --- | --- |
| `GET /api/health` | Diagnóstico |
| `GET /api/receiver` | Metadados da estação |
| `GET /api/live-traffic` | Tráfego e filtros (inclui `scope`, limites geográficos, zoom, `min_alt`, `max_alt`, `operator`, `min_rssi`) |
| `GET /api/aircraft/:hex?callsign=...` | Detalhe enriquecido |
| `GET /api/weather-grid?south=...&north=...&west=...&east=...` | Grelha meteorológica |
| `GET /api/metar?ids=...` | Relatórios METAR |
| `GET /api/rain-radar` | Configuração do tile radar de chuva |
| `GET /api/snapshots?limit=...` | Frames para Replay |

Contrato no cliente: [shared/api.ts](shared/api.ts). Implementação cloud: [worker/src/index.ts](worker/src/index.ts). Implementação local: [server.py](server.py).

## 7. Dados, configuração e execução

### Cloud

O Worker serve os assets compilados da SPA e a API. `worker/wrangler.toml` define o endpoint dump1090, coordenadas da estação e Cron de um minuto. O segredo de Supabase deve ser configurado no runtime do Worker. A migração PostgreSQL está em [supabase/migrations/20261124_init_staer.sql](supabase/migrations/20261124_init_staer.sql).

### Local

O Vite corre em `localhost:3000` e encaminha `/api` para `localhost:8000`. Pode-se usar `python server.py` ou executar o Worker com `--port 8000`. `server.py` utiliza SQLite local.

```powershell
npm --prefix web ci
npm --prefix worker ci
python server.py
npm run web:dev
```

### Android

`web/android/` contém o projeto Android Capacitor. O cliente nativo usa por omissão a API Worker em produção. Build e artefacto são descritos no [README principal](README.md) e no workflow `build-android-apk.yml`.

## 8. Requisitos atuais e validação

| Requisito | Critério observável | Verificação |
| --- | --- | --- |
| Tráfego | Modos, marcadores, seleção e informação disponível | Testes manuais e verificação do endpoint |
| Interação | Pesquisa, filtros, detalhe e GPS autorizado | Teste no browser/dispositivo |
| Visualização 3D | Radar local e simulação com modos de câmara | Teste WebGL em desktop e mobile |
| Meteorologia | Alternar camadas e consultar METAR quando disponível | Teste com API acessível |
| RF | Agregação por setor, histórico local e CSV | Verificar origem `rx_dee` e conteúdo exportado |
| Replay | Carregar frames da API ou JSON, mover frame e alterar velocidade | Testar JSON de exemplo e endpoint |
| Persistência cloud | Inserção periódica no Supabase quando configurado | Conferir logs do Worker e tabela `snapshots` |
| Build | TypeScript, unit tests e bundle | `npm --prefix web test` e `npm --prefix web run build` |

A CI em `.github/workflows/ci.yml` executa verificação TypeScript, Vitest e build. Métricas como FPS, cobertura de tráfego, latência ou quota só devem ser publicadas quando medidas num ambiente definido; não são garantidas por esta especificação.

## 9. Rastreabilidade da documentação

- Guias de comportamento: [docs/README.md](docs/README.md).
- Arquitetura, dependências e API: [docs/architecture/ARQUITETURA_E_SERVICOS.md](docs/architecture/ARQUITETURA_E_SERVICOS.md).
- Diagramas editáveis: [docs/README_DIAGRAMAS.md](docs/README_DIAGRAMAS.md).
- Configuração de alojamento: [docs/DEPLOYMENT_SUPABASE_CLOUDFLARE.md](docs/DEPLOYMENT_SUPABASE_CLOUDFLARE.md).
- Relatório visual: [docs/relatorio_staer.tex](docs/relatorio_staer.tex) e PDF exportado.
