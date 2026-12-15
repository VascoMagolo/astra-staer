# US09 — Carregar snapshots para Replay

A vista Replay pode carregar snapshots publicados pelo endpoint `GET /api/snapshots?limit=...`. O Worker lê os registos Supabase e converte o payload para frames de aeronaves.

Também é possível importar um ficheiro JSON local compatível com `aircraft.json` ou com uma lista de frames que contenham `aircraft`. A importação prepara os dados para reprodução no browser; não importa os ficheiros para SQLite/Supabase nem executa análise retrospetiva automaticamente.

Os snapshots cloud dependem da configuração e da disponibilidade de Supabase descritas em [US06](../us06_cloud_recording/README.md).
