# Casos de Uso Globais (Use Case Diagram) — STAER

Este módulo reúne o catálogo geral de casos de uso e o diagrama de casos de uso do sistema, definindo a fronteira do sistema STAER, atores humanos e de sistema, e relações `<<extend>>` e `<<include>>`.

---

## 1. Diagramas

- **Fonte PlantUML:** [use_cases.puml](file:///C:/Users/vasco/Documents/astra/docs/use_cases/use_cases.puml)
- **Ficheiro Vetorial SVG:** [use_cases.svg](file:///C:/Users/vasco/Documents/astra/docs/use_cases/use_cases.svg)

---

## 2. Atores

- **Observador (Primário):** Consulta o mapa em tempo real, aplica filtros, consulta detalhes de voo e faz pesquisas.
- **Analista de Rádio (Primário):** Executa a análise de atenuação eletromagnética, alcance e diagramas polares para o relatório.
- **Apresentador (Primário):** Executa a demonstração do sistema em modo 100% offline (Replay) durante a defesa presencial.
- **Temporizador (Sistema):** Dispara a ingestão local periódica e a gravação de snapshots para a Cloud.
- **Recetor dump1090 (Apoio):** Fornece telemetria bruta Modo S (`aircraft.json` e `receiver.json`).
- **Serviços de Enriquecimento (Apoio):** `adsbdb.com`, `planespotters.net`, `aviationweather.gov`.
- **Fornecedor de Cartografia (Apoio):** CartoDB Dark Matter / OpenStreetMap / MBTiles locais.
