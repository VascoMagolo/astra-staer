# Modelo de domínio

O modelo conceptual encontra-se em [domain_model.puml](domain_model.puml) e na sua exportação [SVG](domain_model.svg). Representa os conceitos de produto; não implica que todos sejam tabelas persistentes.

## Conceitos principais

- **Aeronave:** identificada no feed pelo hex; chamadas e metadados são opcionais.
- **Observação/telemetria:** posição, tempo, altitude, velocidade, rumo, squawk, RSSI e campos derivados quando disponíveis.
- **Origem de dados:** por exemplo `rx_dee`, `adsb_fi`, `opensky` ou `replay`.
- **Estação recetora:** ponto DEE/ISEP usado como referência para distância, azimute, elevação e análise RF.
- **Voo/rota:** callsign e waypoints de origem/destino que podem não estar disponíveis.
- **Fotografia e METAR:** recursos associados a aeronave ou aeroporto, dependentes das fontes externas.
- **Snapshot:** payload de telemetria gravado; na cloud é persistido em `snapshots` no Supabase.
- **Análise RF:** agregação de observações diretas da estação mostrada no cliente; parte do histórico é local ao browser.

## Regras

- Campos de telemetria e enriquecimento podem faltar.
- RSSI é reportado em dBFS e não equivale a dBm.
- A análise da antena DEE deve usar apenas registos identificados como `rx_dee`.
- O histórico de Replay e o histórico local do gráfico RF são armazenamentos distintos.
- Um resultado derivado/visual não transforma uma indicação de sombra em prova de atenuação física.
