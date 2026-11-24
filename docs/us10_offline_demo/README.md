# US10 — Executar Demonstração Offline (UC10)

## 1. Descrição
Como **Apresentador**, pretendo executar toda a demonstração do sistema (mapa, filtros, pesquisa, 3D e telemetria) de forma 100% autónoma a partir de um ficheiro de gravação local (`traffic_snapshot.json`), sem necessidade de rede Wi-Fi ou ligação à Internet na defesa presencial.

---

## 2. Diagramas
- **SSD-04 (Sequência de Sistema):** [ssd_04_offline_demo.puml](file:///C:/Users/vasco/Documents/astra/docs/us10_offline_demo/ssd_04_offline_demo.puml) | [ssd_04_offline_demo.svg](file:///C:/Users/vasco/Documents/astra/docs/us10_offline_demo/ssd_04_offline_demo.svg)

---

## 3. Critérios de Aceitação
- O servidor local FastAPI arranca e reproduz o ficheiro com rigor de carimbos temporais.
- A aplicação web e a app funcionam sem qualquer erro de ligação à Internet.
