# US07 — Recolha e Ingestão Local de Posições (UC07)

## 1. Descrição
Como **Temporizador Local / Daemon**, o sistema deve recolher a cada 2 segundos o `aircraft.json` do recetor do DEE, validar a integridade dos dados, calcular as variáveis espaciais face à antena e gravar na base de dados SQLite em modo WAL com proteção por Circuit Breaker.

---

## 2. Diagramas
- **SD-04 (Desenho de Sequência):** [sd_04_local_ingestion.puml](file:///C:/Users/vasco/Documents/astra/docs/us07_local_ingestion/sd_04_local_ingestion.puml) | [sd_04_local_ingestion.svg](file:///C:/Users/vasco/Documents/astra/docs/us07_local_ingestion/sd_04_local_ingestion.svg)

---

## 3. Garantias Técnicas
- Modo Write-Ahead Logging (`PRAGMA journal_mode=WAL;`): leitura concorrente ilimitada pela API sem contenção com inserções.
- Proteção da fonte: Circuit Breaker que abre após 5 falhas consecutivas e aplica backoff com jitter.
