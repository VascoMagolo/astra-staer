# Índice de Engenharia e Documentação — STAER
## Sistema de Telemetria Modo S (STAER) — Processo Unificado (Larman)

Este diretório contém a documentação técnica de análise, desenho e especificação de requisitos do sistema de telemetria aérea Modo S/ADS-B, estruturada por módulos, casos de uso e modelos de engenharia.

---

## 1. Estrutura de Pastas e Rastreabilidade

```
docs/
├── domain_model/               # Modelo de Domínio Conceptual (Larman)
│   ├── domain_model.puml
│   ├── domain_model.svg
│   └── README.md
├── use_cases/                  # Diagrama Global de Casos de Uso (12 UCs, 7 Atores)
│   ├── use_cases.puml
│   ├── use_cases.svg
│   └── README.md
├── architecture/               # Arquitetura Global, Implantação e Classes
│   ├── system_architecture.puml & .svg
│   ├── deployment_diagram.puml & .svg
│   ├── design_class_diagram.puml & .svg
│   └── ARQUITETURA_E_SERVICOS.md
├── us01_live_traffic/          # UC01: Visualizar tráfego em tempo real (SSD-01, SD-01)
├── us02_filter_aircraft/       # UC02: Filtrar aeronaves (altitude, aeroporto, etc.)
├── us03_aircraft_details/      # UC03: Consultar detalhe enriquecido (SD-02)
├── us04_search_aircraft/       # UC04: Pesquisa por hex, callsign e matrícula
├── us05_user_position/         # UC05: Referência de posição móvel (GPS do Observador)
├── us06_cloud_recording/       # UC06: Gravação periódica de snapshots na Cloud (SSD-02, SD-03)
├── us07_local_ingestion/       # UC07: Ingestor local com Circuit Breaker e SQLite WAL (SD-04)
├── us08_radio_coverage/        # UC08: Análise de cobertura rádio, FSPL e atenuação (SSD-03, SD-05)
├── us09_import_snapshots/      # UC09: Importação de snapshots para a base de dados local
├── us10_offline_demo/          # UC10: Demonstração presencial 100% offline (Replay, SSD-04)
├── us11_emergency_alerts/      # UC11: Deteção e alerta de squawk de emergência (7500/7600/7700)
└── us12_enrichment/            # UC12: Orquestrador multi-API com cache-aside
```

---

## 2. Mapa Rápido de Diagramas Exportados

| Domínio | Especificação | Diagrama PUML | Diagrama SVG |
| :--- | :--- | :--- | :--- |
| **Geral** | Casos de Uso | [use_cases.puml](file:///C:/Users/vasco/Documents/astra/docs/use_cases/use_cases.puml) | [use_cases.svg](file:///C:/Users/vasco/Documents/astra/docs/use_cases/use_cases.svg) |
| **Domínio** | Modelo Conceptual | [domain_model.puml](file:///C:/Users/vasco/Documents/astra/docs/domain_model/domain_model.puml) | [domain_model.svg](file:///C:/Users/vasco/Documents/astra/docs/domain_model/domain_model.svg) |
| **Arquitetura** | Arquitetura Dual | [system_architecture.puml](file:///C:/Users/vasco/Documents/astra/docs/architecture/system_architecture.puml) | [system_architecture.svg](file:///C:/Users/vasco/Documents/astra/docs/architecture/system_architecture.svg) |
| **Arquitetura** | Implantação | [deployment_diagram.puml](file:///C:/Users/vasco/Documents/astra/docs/architecture/deployment_diagram.puml) | [deployment_diagram.svg](file:///C:/Users/vasco/Documents/astra/docs/architecture/deployment_diagram.svg) |
| **Arquitetura** | Classes Python | [design_class_diagram.puml](file:///C:/Users/vasco/Documents/astra/docs/architecture/design_class_diagram.puml) | [design_class_diagram.svg](file:///C:/Users/vasco/Documents/astra/docs/architecture/design_class_diagram.svg) |
| **US01** | Tráfego ao Vivo | [ssd_01.puml](file:///C:/Users/vasco/Documents/astra/docs/us01_live_traffic/ssd_01_live_traffic.puml) | [ssd_01.svg](file:///C:/Users/vasco/Documents/astra/docs/us01_live_traffic/ssd_01_live_traffic.svg) |
| **US01** | Desenho Sequência | [sd_01.puml](file:///C:/Users/vasco/Documents/astra/docs/us01_live_traffic/sd_01_live_traffic.puml) | [sd_01.svg](file:///C:/Users/vasco/Documents/astra/docs/us01_live_traffic/sd_01_live_traffic.svg) |
| **US03** | Enriquecimento | [sd_02.puml](file:///C:/Users/vasco/Documents/astra/docs/us03_aircraft_details/sd_02_enrichment.puml) | [sd_02.svg](file:///C:/Users/vasco/Documents/astra/docs/us03_aircraft_details/sd_02_enrichment.svg) |
| **US06** | Gravação Cloud | [ssd_02.puml](file:///C:/Users/vasco/Documents/astra/docs/us06_cloud_recording/ssd_02_record_snapshot.puml) | [ssd_02.svg](file:///C:/Users/vasco/Documents/astra/docs/us06_cloud_recording/ssd_02_record_snapshot.svg) |
| **US07** | Ingestor Local | [sd_04.puml](file:///C:/Users/vasco/Documents/astra/docs/us07_local_ingestion/sd_04_local_ingestion.puml) | [sd_04.svg](file:///C:/Users/vasco/Documents/astra/docs/us07_local_ingestion/sd_04_local_ingestion.svg) |
| **US08** | Análise Rádio | [ssd_03.puml](file:///C:/Users/vasco/Documents/astra/docs/us08_radio_coverage/ssd_03_radio_coverage.puml) | [ssd_03.svg](file:///C:/Users/vasco/Documents/astra/docs/us08_radio_coverage/ssd_03_radio_coverage.svg) |
| **US08** | Pipeline Rádio | [sd_05.puml](file:///C:/Users/vasco/Documents/astra/docs/us08_radio_coverage/sd_05_radio_analysis.puml) | [sd_05.svg](file:///C:/Users/vasco/Documents/astra/docs/us08_radio_coverage/sd_05_radio_analysis.svg) |
| **US10** | Replay Offline | [ssd_04.puml](file:///C:/Users/vasco/Documents/astra/docs/us10_offline_demo/ssd_04_offline_demo.puml) | [ssd_04.svg](file:///C:/Users/vasco/Documents/astra/docs/us10_offline_demo/ssd_04_offline_demo.svg) |
