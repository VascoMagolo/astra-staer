# US02 — Filtrar Aeronaves (UC02)

## 1. Descrição
Como **Observador**, pretendo filtrar as aeronaves apresentadas no mapa por patamares de altitude (ex.: $< 10\,000\text{ ft}$ ou $> 10\,000\text{ ft}$), companhia aérea, intensidade de sinal RSSI ou área geográfica, para isolar tráfego de interesse e em aproximação aos aeródromos.

---

## 2. Regras e Operação
- Os filtros são aplicados dinamicamente tanto no cliente (reatividade imediata) como no servidor FastAPI através de *query parameters* (`min_alt`, `max_alt`, `operator`, `min_rssi`).
- A contagem total de aeronaves correspondentes é atualizada em tempo real no HUD.
