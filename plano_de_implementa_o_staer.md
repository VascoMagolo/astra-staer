# Plano de Implementação de Engenharia: Sistema de Telemetria Modo S (STAER)

Este documento define o planeamento detalhado de implementação do sistema de recolha, enriquecimento, visualização e análise rádio-elétrica de tráfego aéreo Modo S/ADS-B. A gestão assenta no modelo **Kanban** com controlo de fluxo estrito e numa arquitetura **Híbrida Dual-Engine**:
1. **Núcleo Local Autónomo (Python Standalone):** Cumprimento estrito e irrefutável do enunciado da UC — recolha, enriquecimento, base de dados local (`SQLite`) e servidor web nativo em Python (`FastAPI`), operando a 100% sem ligação à Internet.
2. **Camada de Borda e Alta Disponibilidade (Zero-Downtime):** Extensão de nível de produção com computação de borda (`Cloudflare Workers`), persistência em nuvem (`Supabase`), snapshots em `KV` e cliente multiplataforma (`Web Desktop & Mobile PWA`).

---

## 1. Metodologia Kanban e Controlo de Engenharia

O desenvolvimento segue um fluxo contínuo orientado à eliminação de estrangulamentos e fiabilidade máxima.

### 1.1 Quadro Kanban e Políticas de Limite de Trabalho (WIP)

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                   QUADRO KANBAN                                        │
├─────────────┬─────────────┬──────────────────┬─────────────────┬───────────┬───────────┤
│   BACKLOG   │    READY    │   IN PROGRESS    │  CODE REVIEW /  │  STAGING  │   DONE    │
│             │             │    (WIP: 2)      │  TEST (WIP: 2)  │  (WIP: 1) │           │
├─────────────┼─────────────┼──────────────────┼─────────────────┼───────────┼───────────┤
│ • US-Audit  │ • CF-Tunnel │ • Ingestor com   │ • Worker Edge   │ • PWA     │ • Schema  │
│ • PolarPlot │   Config    │   Circuit Breaker│   Failover      │   Test    │   SQL DB  │
└─────────────┴─────────────┴──────────────────┴─────────────────┴───────────┴───────────┘
```

* **Políticas Estritas:**
  * $\text{WIP} \le 2$ nas colunas ativas de desenvolvimento e revisão para manter foco exclusivo.
  * Nenhuma tarefa transita para *Done* sem verificação dos critérios de aceitação e testes de contingência.
* **Métricas Estatísticas a Recolher para o Relatório:**
  * **Lead Time:** Tempo decorrido desde a adição do requisito até à colocação em produção na Cloudflare.
  * **Cycle Time:** Tempo decorrido entre o início do desenvolvimento técnico e a validação do componente.
  * **Cumulative Flow Diagram (CFD):** Registo temporal para validação de estabilidade do processo no relatório final.

---

## 2. Arquitetura do Sistema (Híbrida: Local-First & Cloud-Resilient)

A infraestrutura foi desenhada sob o princípio **Dual-Engine** para conjugar o cumprimento estrito dos requisitos académicos da UC (execução local autónoma em Python) com uma arquitetura de resiliência global de grau empresarial (Zero-Downtime):

1. **Motor Local Autónomo (Python Standalone):** Cumpre na íntegra o enunciado ("programa em Python que recolhe, trate e visualize" com "base de dados local"). Funciona a 100% sem ligação à Internet (suportando a defesa presencial e modo *offline*).
2. **Camada de Borda e Nuvem (Cloudflare + Supabase):** Garante alta disponibilidade pública, proteção perante quebras do servidor fonte (`ads-b.jcboliveira.xyz`) e acesso universal via PWA.

```
                  ┌────────────────────────────────────────────────────────┐
                  │          CLIENTE: Web Desktop & Mobile PWA             │
                  └──────────────────────────┬─────────────────────────────┘
                                             │
             ┌───────────────────────────────┴───────────────────────────────┐
             │                                                               │
  [ CAMINHO LOCAL / OFFLINE ]                                    [ CAMINHO GLOBAL DE BORDA ]
  (Cumprimento Estrito da UC)                                    (Alta Disponibilidade / 24/7)
             │                                                               │
             ▼ (http://localhost:8000)                                       ▼ (HTTPS / TLS 1.3)
┌──────────────────────────────────────────────┐               ┌──────────────────────────────────┐
│ SERVIDOR NATIVO PYTHON (FastAPI / Uvicorn)   │               │        CLOUDFLARE EDGE WAF       │
│ • Servidor Web da Aplicação (HTML/JS/PWA)    │               │  • DDoS Shield & Bot Management  │
│ • API Local REST: /api/live-traffic          │               │  • Edge Cache (TTL 2s)           │
│ • Módulo de Análise Rádio (FSPL & Azimute)   │               └─────────────────┬────────────────┘
└──────────────────────▲───────────────────────┘                                 │
                       │                                                         ▼
                       │                               ┌──────────────────────────────────────────────────┐
                       │                               │ CLOUDFLARE WORKERS (API Gateway & Failover)      │
                       │                               │ 1. Consulta Edge Cache                           │
                       │                               │ 2. Em Cache MISS ──► Supabase REST API           │
                       │                               │ 3. Em falha do Supabase ──► Cloudflare KV        │
                       │                               │ 4. Fallback Final ──► Synthetic Replay Stream    │
                       │                               └─────────────────────────┬────────────────────────┘
                       │                                                         │
                       │                                                         ▼
┌──────────────────────┴───────────────────────┐               ┌──────────────────────────────────┐
│ PERSISTÊNCIA LOCAL (SQLite 3 / WAL Mode)     │               │    SUPABASE (PostgreSQL 15)      │
│ • Base de dados local em disco               │               │ • Réplica em nuvem               │
│ • Histórico de telemetria e cache ICAO       │◄──────────────┤ • Índices temporais e PostGIS    │
└──────────────────────▲───────────────────────┘ (Sync Opcional)└──────────────────────────────────┘
                       │
┌──────────────────────┴──────────────────────────────────────────────────────────────────────────┐
│ AMBIENTE PRIVADO DE INGESTÃO (Motor Python Desacoplado)                                         │
│                                                                                                 │
│  [ Poller Dump1090 ] ──► [ Circuit Breaker ] ──► [ In-Memory Buffer ] ──► [ Local DB Pusher ]   │
│          │                                                                                      │
│          ▼ (HTTP GET)                                                                           │
│  [ ads-b.jcboliveira.xyz ]                                                                      │
│    ├─► data/aircraft.json (Telemetria aeronaves)                                                │
│    └─► data/receiver.json (Coordenadas da Antena Receptora)                                     │
└─────────────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Matriz Sequencial de Implementação

| Fase | Título | Âmbito e Entregáveis Técnicos | Critério de Aceitação (DoD) |
| :--- | :--- | :--- | :--- |
| **0** | **Setup Local & Infraestrutura** | Esquema SQL local (SQLite com WAL) e espelho em Supabase/Cloudflare. | BD local operacional; esquema relacional pronto; `cloudflared` configurado. |
| **1** | **Ingestor Resiliente & Antena** | Daemon Python (Circuit Breaker) e módulo de extração/configuração da Antena. | Ingestão estável a $2\text{ s}$; extração de `receiver.json` ou fallback configurado. |
| **2** | **Servidor Web Nativo & Enriquecimento** | Servidor Python (FastAPI/Uvicorn), base ICAO local e Worker Gateway de borda. | Endpoints `/api/live-traffic` e `/api/receiver` em $< 50\text{ ms}$; dados enriquecidos. |
| **3** | **App Web & Mobile PWA** | Interface Leaflet.js servida diretamente pelo FastAPI (local) e via Edge (nuvem). | PWA funcional offline/local e online; filtros reativos e rotação vetorial SVG. |
| **4** | **Análise Rádio-Elétrica** | Métricas de distância 3D/azimute face à antena, modelo FSPL e perdas materiais. | Gráficos de RSSI teórico vs. medido e diagrama polar de azimute gerados. |
| **5** | **Modo Standalone & Replay** | Execução 100% offline em Python com `replay.py` e testes de contingência (*Chaos*). | Demonstração académica garantida sem rede externa ou dependências cloud. |
| **6** | **Documentação Técnica** | Redação do relatório curricular e preparação dos ensaios de defesa. | Relatório PDF finalizado com métricas Kanban, arquitetura e discussão rádio. |

---

## 4. Detalhamento Operacional por Fase

### Fase 0: Persistência Local e Infraestrutura de Borda
1. **Base de Dados Local (SQLite 3 - Core Primário):**
   * Criação do esquema relacional em `data/staer_radar.db`.
   * Tabela `aircraft`: `(hex PRIMARY KEY, registration, manufacturer, model, operator, callsign, first_seen, last_seen)`.
   * Tabela `aircraft_positions`: `(id INTEGER PRIMARY KEY AUTOINCREMENT, hex, lat, lon, altitude_baro, altitude_geom, speed, track, rssi, distance_km, azimuth_deg, recorded_at)`.
   * Ativação de modo Write-Ahead Logging (`PRAGMA journal_mode=WAL;`) para permitir leituras concorrentes ultrarrápidas pelo servidor web sem bloquear as inserções do ingestor.
2. **Provisionamento Supabase & Cloudflare (Espelho de Produção):**
   * Espelho das tabelas em PostgreSQL 15 com PostGIS.
   * Criação de tarefa `pg_cron` para expurgo automático de dados com mais de 48 horas.
   * Criação do *Namespace* Cloudflare KV (`AIRCRAFT_KV`) e túnel `cloudflared` para redundância externa.

---

### Fase 1: Ingestão de Dados em Python e Georreferenciação da Antena
1. **Coletor e Circuit Breaker:**
   * Script Python assíncrono consumindo periodicamente `https://ads-b.jcboliveira.xyz/dump1090/data/aircraft.json`.
   * Implementação do padrão *Circuit Breaker* (`pybreaker`): abre o circuito após 5 falhas consecutivas, retendo novos pedidos durante 30 segundos com *exponential backoff* e *jitter*.
2. **Parametrização da Antena Recetora (Ground Station):**
   * Leitura automática de `https://ads-b.jcboliveira.xyz/dump1090/data/receiver.json` para obtenção dinâmica da latitude, longitude e altitude da estação recetora.
   * Implementação de salvaguarda em `config.py` com as coordenadas de referência do polo universitário/DEE (ex.: $41.1785^\circ\text{ N}, -8.6080^\circ\text{ W}$, altitude $150\text{ m}$), garantindo que os cálculos de distância, azimute e rádio funcionam mesmo se o servidor omitir as coordenadas da antena por privacidade.
3. **Buffer de Memória e Bulk Upsert Local:**
   * Validação de integridade e separação de pacotes parciais vs. pacotes com telemetria completa.
   * Inserção em lote na base de dados SQLite local e replicação assíncrona opcional para a nuvem.

---

### Fase 2: Servidor Web Nativo em Python e Enriquecimento de Dados
1. **Servidor Web Nativo em Python (FastAPI / Uvicorn):**
   * Implementação do servidor local em Python (`server.py`), servindo diretamente:
     * Endpoint `/api/live-traffic`: JSON unificado de aeronaves ativas, telemetria tratada e rotação.
     * Endpoint `/api/receiver`: Coordenadas e metadados da antena de receção SSR.
     * Ficheiros estáticos da aplicação web / PWA (`/static`).
   * Garante conformidade estrita e absoluta com a exigência: *"programa em Python que recolhe, trate e visualize"*.
2. **Enriquecimento Modo S:**
   * Ingestão de base estática de registos ICAO em memória/SQLite (mapeamento rápido por `hex`).
   * Resolução de Fabricante, Modelo detalhado (ex.: Airbus A320-214), Companhia Aérea e Matrícula.
   * Integração de base de rotas/aeroportos a partir do *callsign* (OpenFlights / OurAirports).
3. **API Gateway de Borda (Cloudflare Worker - Opcional para Produção):**
   * Proxy e cache na rede de borda servindo o endpoint público para acesso remoto seguro.

---

### Fase 3: Aplicação Multiplataforma (Fases 2 e 3 do Enunciado)
1. **Progressive Web App (PWA):**
   * Configuração do `manifest.json` com propriedades `display: standalone` e ícones para suporte em ecrã total em Android, iOS e Desktop.
   * Implementação de `service-worker.js` com estratégia *Network First, fallback to Cache*.
2. **Mapeamento Interativo (Leaflet.js + OpenStreetMap):**
   * Servido tanto pelo FastAPI local (`http://localhost:8000`) como pela Cloudflare.
   * Marcador de destaque para a **Antena Recetora** com anéis de alcance (*Range Rings*: 25 NM, 50 NM, 100 NM).
   * Marcadores vetoriais SVG de aeronaves com rotação dinâmica orientada pelo rumo (`track`).
   * Painel de filtros reativos:
     * Por patamar de altitude: Baixa altitude / aproximação ($< 10\,000\text{ ft}$) vs. Cruzeiro ($> 10\,000\text{ ft}$).
     * Por aeroporto de destino ou companhia aérea.
     * Por intensidade de sinal RSSI (identificação de contactos marginais).

---

### Fase 4: Análise Rádio-Elétrica para o Relatório
1. **Geometria de Propagação Face à Antena Recetora:**
   * Dados da Antena Recetora: $(\phi_{\text{Rx}}, \lambda_{\text{Rx}}, h_{\text{Rx}})$; Dados da Aeronave: $(\phi_{\text{Tx}}, \lambda_{\text{Tx}}, h_{\text{Tx}})$.
   * Cálculo da distância em grande círculo (Fórmula de Haversine):
     $$\Delta\sigma = 2\arcsin\sqrt{\sin^2\left(\frac{\Delta\phi}{2}\right) + \cos(\phi_{\text{Rx}})\cos(\phi_{\text{Tx}})\sin^2\left(\frac{\Delta\lambda}{2}\right)}$$
   * Distância tridimensional oblíqua (*Slant Range* $d$ em km):
     $$d = \sqrt{(R \cdot \Delta\sigma)^2 + \left(\frac{h_{\text{Tx}} - h_{\text{Rx}}}{1000}\right)^2}$$
   * Cálculo do Azimute ($\theta$ em graus):
     $$\theta = \operatorname{atan2}\left(\sin(\Delta\lambda)\cos(\phi_{\text{Tx}}), \cos(\phi_{\text{Rx}})\sin(\phi_{\text{Tx}}) - \sin(\phi_{\text{Rx}})\cos(\phi_{\text{Tx}})\cos(\Delta\lambda)\right) \pmod{360^\circ}$$
2. **Balanço de Enlace e Atenuação Teórica (FSPL):**
   * A transmissão opera em $f = 1090\text{ MHz}$ ($\lambda \approx 27.5\text{ cm}$).
   * A atenuação de propagação em espaço livre para a distância $d$ (em km) é dada por:
     $$\text{FSPL (dB)} = 20\log_{10}(d) + 20\log_{10}(1090) + 32.44 = 20\log_{10}(d) + 93.18$$
3. **Quantificação Experimental de Perdas por Obstáculos ($L_{\text{material}}$):**
   * Potência teórica esperada na antena:
     $$\text{RSSI}_{\text{teórico}} = P_{\text{Tx}} + G_{\text{Tx}} + G_{\text{Rx}} - \text{FSPL}$$
   * As perdas por obstáculos e pormenores construtivos do edifício envolvente à antena são calculadas por:
     $$L_{\text{material}} = \text{RSSI}_{\text{teórico}} - \text{RSSI}_{\text{medido}}$$
   * Tabela de referência para discussão no relatório:
     * Vidro simples: $1.5\text{ dB}$ a $2.5\text{ dB}$
     * Vidro duplo com isolamento térmico metálico (*Low-E*): $25\text{ dB}$ a $35\text{ dB}$
     * Parede de tijolo cerâmico ($15\text{ cm}$): $4\text{ dB}$ a $7\text{ dB}$
     * Betão armado estrutural com armadura de aço: $18\text{ dB}$ a $28\text{ dB}$
4. **Mapeamento Polar de Cobertura e Ângulos Mortos:**
   * Geração de diagrama polar relacionando a força do sinal (`rssi`) com o azimute ($\theta$) da aeronave face à antena.
   * Identificação e documentação dos ângulos mortos e atenuações severas provocadas pelos elementos construtivos do edifício do recetor.

---

### Fase 5: Modo Demonstração Standalone e Resiliência
1. **Modo Standalone 100% Offline (`replay.py`):**
   * Ferramenta de gravação local para serializar 30 minutos de tráfego aéreo real denso para um ficheiro local `data/traffic_snapshot.json`.
   * Modo `--replay` acoplado ao servidor local FastAPI, simulando a passagem do tempo com rigor de carimbo temporal.
   * **Garantia de Defesa:** O projeto pode ser integralmente demonstrado na discussão sem necessidade de rede Wi-Fi ou acesso à internet.
2. **Testes de Resiliência (*Chaos Testing*):**
   * Simulação forçada de quebra da API externa (`ads-b.jcboliveira.xyz`) durante a execução da app.
   * Verificação de transição suave para os dados em cache local e persistência em nuvem.

---

### Fase 6: Estruturação do Relatório Académico
1. **Secção 1: Enquadramento e Fundamentos de Telecomunicações:**
   * Princípios do radar secundário SSR Modo S e ADS-B a $1090\text{ MHz}$.
2. **Secção 2: Metodologia e Gestão de Engenharia:**
   * Apresentação do modelo Kanban, políticas de WIP e gráficos de fluxo.
3. **Secção 3: Arquitetura do Sistema e Fiabilidade:**
   * Diagrama da solução: Arquitetura Dual-Engine (Motor Nativo Python/SQLite local e Extensão Cloudflare/Supabase).
   * Justificação das escolhas tecnológicas para garantia de alta disponibilidade e conformidade académica.
4. **Secção 4: Resultados, Mapeamento e Análise Rádio-Elétrica:**
   * Capturas de ecrã da aplicação em funcionamento (desktop e mobile).
   * Parametrização da antena da estação de terra (DEE/ISEP).
   * Gráficos comparativos de RSSI prático vs. teórico (FSPL), diagramas polares de azimute e identificação dos materiais de atenuação construtiva.
5. **Secção 5: Conclusões e Trabalho Futuro.**

---

## 5. Matriz Definition of Done (DoD)

Para que qualquer etapa transite para **Done**, deve validar cumulativamente:

* [ ] Execução e visualização 100% operacionais em modo local/offline exclusivamente via Python (`localhost:8000`), sem qualquer dependência de conectividade externa.
* [ ] Coordenadas da antena recetora integradas e validadas para cálculo de distância geodésica 3D, azimute e FSPL.
* [ ] Código Python em conformidade com as normas PEP 8 e validado sem erros de linting (`ruff`).
* [ ] Tipagem estática verificada sem inconsistências (`mypy`).
* [ ] Zero credenciais ou segredos presentes no controlo de versões (utilização estrita de variáveis de ambiente).
* [ ] Zero portas de entrada públicas abertas na infraestrutura interna (tráfego 100% tunelado).
* [ ] Comportamento de tolerância a falhas testado e documentado contra quebra intencional da API fonte.
* [ ] Interface testada e validada em ecrã tátil móvel (PWA) e navegador de computador.
* [ ] Evidências experimentais (gráficos de sinal e capturas) devidamente guardadas para integração no relatório.