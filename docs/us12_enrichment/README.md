# US12 — Enriquecimento

`GET /api/aircraft/:hex` reúne os campos de telemetria básica e os metadados disponíveis, fotografia, rota e trilho recente. No Worker, as integrações incluem adsbdb, hexdb, Planespotters e OpenSky Tracks; respostas são mantidas em cache de borda.

Os campos são opcionais: hex temporário, callsign ausente, indisponibilidade do fornecedor ou falta de correspondência podem resultar em dados incompletos. O detalhe de aeroporto usa também METAR através de `GET /api/metar`; as camadas meteorológicas usam endpoints próprios.

O cliente não deve assumir cobertura, quota, latência ou precisão garantida pelos serviços externos. As atribuições de imagem devem ser preservadas quando apresentadas.
