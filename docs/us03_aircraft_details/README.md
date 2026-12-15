# US03 — Detalhe de aeronave, rota e aeroporto

Ao selecionar uma aeronave, a aplicação pede `GET /api/aircraft/:hex` e apresenta os dados que conseguir obter: telemetria, matrícula, modelo, fabricante/operador, fotografia e crédito, rota e pontos de trilho disponíveis. Campos sem fonte ou sem correspondência podem ficar vazios.

Quando existem coordenadas de origem/destino, o mapa desenha os segmentos de rota e permite selecionar o aeroporto para consultar o respetivo METAR. A rota e os metadados são enriquecidos no Worker com dados disponíveis de adsbdb, hexdb, Planespotters e OpenSky Tracks, com cache de borda.

Os dados de rota/foto dependem dos fornecedores externos e podem não existir ou estar desatualizados. A rota não é uma autorização nem um plano operacional de voo.

## Diagrama

- [SD de enriquecimento](sd_02_enrichment.puml)
