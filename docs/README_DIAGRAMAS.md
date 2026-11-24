# Diagramas de Engenharia e Modelação UML — STAER
## Sistema de Telemetria Modo S (STAER) — Processo Unificado (Larman)

Todos os diagramas foram gerados em formato vetorial de alta resolução (**SVG**) e mantêm o respetivo ficheiro fonte editável (**PlantUML `.puml`**).

---

## 1. Índice de Diagramas e Ficheiros

| Categoria | Ficheiro Fonte (`.puml`) | Ficheiro Vetorial Exportado (`.svg`) | Descrição e Âmbito |
| :--- | :--- | :--- | :--- |
| **Casos de Uso** | [use_cases.puml](file:///C:/Users/vasco/Documents/astra/docs/use_cases.puml) | [use_cases.svg](file:///C:/Users/vasco/Documents/astra/docs/use_cases.svg) | 12 Casos de Uso (UC01 a UC12) e 7 Atores com relações `<<extend>>` e `<<include>>`. |
| **Modelo de Domínio** | [domain_model.puml](file:///C:/Users/vasco/Documents/astra/docs/domain_model.puml) | [domain_model.svg](file:///C:/Users/vasco/Documents/astra/docs/domain_model.svg) | Modelo conceptual de 15 conceitos, 16 associações, atributos de negócio e regras de domínio. |
| **Arquitetura Global** | [system_architecture.puml](file:///C:/Users/vasco/Documents/astra/docs/system_architecture.puml) | [system_architecture.svg](file:///C:/Users/vasco/Documents/astra/docs/system_architecture.svg) | Arquitetura Dual-Engine: Core Python, Docker, Three.js 3D, BD Dual e Cloudflare Edge. |
| **Diagrama de Implantação** | [deployment_diagram.puml](file:///C:/Users/vasco/Documents/astra/docs/deployment_diagram.puml) | [deployment_diagram.svg](file:///C:/Users/vasco/Documents/astra/docs/deployment_diagram.svg) | Diagrama de nós físicos, contentores Docker, portas de rede, protocolos e volumes. |
| **SSD-01 (Tráfego)** | [ssd_01_live_traffic.puml](file:///C:/Users/vasco/Documents/astra/docs/ssd_01_live_traffic.puml) | [ssd_01_live_traffic.svg](file:///C:/Users/vasco/Documents/astra/docs/ssd_01_live_traffic.svg) | SSD: Visualizar tráfego, filtros reativos e consulta de detalhe (UC01, UC02, UC03). |
| **SSD-02 (Snapshots)** | [ssd_02_record_snapshot.puml](file:///C:/Users/vasco/Documents/astra/docs/ssd_02_record_snapshot.puml) | [ssd_02_record_snapshot.svg](file:///C:/Users/vasco/Documents/astra/docs/ssd_02_record_snapshot.svg) | SSD: Gravação periódica de snapshots com tolerância a falhas (UC06). |
| **SSD-03 (Cobertura)** | [ssd_03_radio_coverage.puml](file:///C:/Users/vasco/Documents/astra/docs/ssd_03_radio_coverage.puml) | [ssd_03_radio_coverage.svg](file:///C:/Users/vasco/Documents/astra/docs/ssd_03_radio_coverage.svg) | SSD: Análise de cobertura rádio, modelo FSPL e exportação de figuras (UC08, UC09). |
| **SSD-04 (Demo Offline)** | [ssd_04_offline_demo.puml](file:///C:/Users/vasco/Documents/astra/docs/ssd_04_offline_demo.puml) | [ssd_04_offline_demo.svg](file:///C:/Users/vasco/Documents/astra/docs/ssd_04_offline_demo.svg) | SSD: Demonstração presencial 100% offline via Replay e MBTiles (UC10). |
| **SD-01 (Tráfego ao Vivo)** | [sd_01_live_traffic.puml](file:///C:/Users/vasco/Documents/astra/docs/sd_01_live_traffic.puml) | [sd_01_live_traffic.svg](file:///C:/Users/vasco/Documents/astra/docs/sd_01_live_traffic.svg) | Diagrama de sequência de desenho: Cache em memória e polling assíncrono. |
| **SD-02 (Enriquecimento)** | [sd_02_enrichment.puml](file:///C:/Users/vasco/Documents/astra/docs/sd_02_enrichment.puml) | [sd_02_enrichment.svg](file:///C:/Users/vasco/Documents/astra/docs/sd_02_enrichment.svg) | Diagrama de sequência de desenho: Cache-aside com adsbdb, Planespotters e METAR. |
| **SD-03 (Gravação Cloud)** | [sd_03_snapshot_recording.puml](file:///C:/Users/vasco/Documents/astra/docs/sd_03_snapshot_recording.puml) | [sd_03_snapshot_recording.svg](file:///C:/Users/vasco/Documents/astra/docs/sd_03_snapshot_recording.svg) | Diagrama de sequência de desenho: Worker Cloudflare, R2 e retries com backoff. |
| **SD-04 (Ingestor Local)** | [sd_04_local_ingestion.puml](file:///C:/Users/vasco/Documents/astra/docs/sd_04_local_ingestion.puml) | [sd_04_local_ingestion.svg](file:///C:/Users/vasco/Documents/astra/docs/sd_04_local_ingestion.svg) | Diagrama de sequência de desenho: Proteção com Circuit Breaker e bulk upsert SQLite WAL. |
| **SD-05 (Análise Rádio)** | [sd_05_radio_analysis.puml](file:///C:/Users/vasco/Documents/astra/docs/sd_05_radio_analysis.puml) | [sd_05_radio_analysis.svg](file:///C:/Users/vasco/Documents/astra/docs/sd_05_radio_analysis.svg) | Diagrama de sequência de desenho: Pipeline geodésico, perdas materiais e gráficos polares. |
| **Classes de Desenho** | [design_class_diagram.puml](file:///C:/Users/vasco/Documents/astra/docs/design_class_diagram.puml) | [design_class_diagram.svg](file:///C:/Users/vasco/Documents/astra/docs/design_class_diagram.svg) | Diagrama de classes Python: Repositórios, Circuit Breaker, modelos Pydantic e WebSocket. |

---

## 2. Como Recompilar ou Exportar os Diagramas para SVG / PNG

O binário `plantuml.jar` encontra-se na raiz do projeto. Para recompilar todos os diagramas automaticamente, basta executar:

```bash
# Exportar todos os ficheiros para formato vetorial SVG
java -jar plantuml.jar -tsvg docs/*.puml

# Exportar em alternativa para imagens raster PNG (alta resolução)
java -jar plantuml.jar -tpng docs/*.puml
```
