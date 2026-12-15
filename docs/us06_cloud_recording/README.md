# US06 — Snapshots na cloud

O Cron do Cloudflare Worker está configurado para executar a cada minuto. Tenta ler o `aircraft.json` do recetor DEE e, se `SUPABASE_URL` e `SUPABASE_SECRET_KEY` estiverem disponíveis, insere o payload em `snapshots` e atualiza os registos de aeronaves.

O armazenamento é Supabase PostgreSQL/JSONB; não é Cloudflare R2. A aplicação consulta os registos através de `GET /api/snapshots`, com limite máximo de 60 snapshots por pedido.

Uma indisponibilidade da fonte, credenciais em falta ou erro no Supabase pode deixar uma lacuna. A implementação atual não oferece fila durável, retries com backoff nem garantia de entrega. Ver [configuração do alojamento](../DEPLOYMENT_SUPABASE_CLOUDFLARE.md).

## Diagrama

- [SSD de gravação](ssd_02_record_snapshot.puml)
- [SD de gravação](sd_03_snapshot_recording.puml)
