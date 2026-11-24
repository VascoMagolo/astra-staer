# US03 — Consultar Detalhe de uma Aeronave (UC03)

## 1. Descrição
Como **Observador**, pretendo selecionar uma aeronave no mapa para abrir o painel lateral com fotografia real, matrícula, modelo, companhia, rota estimada, histórico recente e telemetria completa.

---

## 2. Diagramas
- **SD-02 (Desenho de Sequência):** [sd_02_enrichment.puml](file:///C:/Users/vasco/Documents/astra/docs/us03_aircraft_details/sd_02_enrichment.puml) | [sd_02_enrichment.svg](file:///C:/Users/vasco/Documents/astra/docs/us03_aircraft_details/sd_02_enrichment.svg)

---

## 3. Fontes de Dados
- **adsbdb.com:** Modelo (ex.: `Airbus A320-214`), matrícula (`CS-TNP`) e rota (`LPPR` $\to$ `LPPT`).
- **Planespotters.net:** Fotografia da aeronave real e crédito de autor.
- **Base de Dados Local:** Trajetória recente (últimos 30 pontos) desenhada como rasto no mapa.
