# US07 — Execução local e armazenamento SQLite

O backend opcional [server.py](../../server.py) expõe a API FastAPI em `localhost:8000` e usa SQLite para cache/histórico local. O Vite encaminha `/api` para essa porta por omissão. O serviço local é uma alternativa de desenvolvimento; não é o backend de produção Cloudflare.

Para o iniciar:

```powershell
python server.py
npm run web:dev
```

O repositório também contém configuração de SQLite para a execução local. Não se deve confundir esse armazenamento com a gravação cloud agendada, que usa Supabase. Esta documentação não pressupõe um daemon independente com Circuit Breaker nem promete persistência contínua quando o servidor local está parado.

## Diagrama

- [SD de processamento local](sd_04_local_ingestion.puml)
