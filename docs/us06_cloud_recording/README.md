# US06 — Gravar Snapshots na Cloud (UC06)

## 1. Descrição
Como **Temporizador (Cron)**, o sistema deve guardar periodicamente um snapshot do estado do espaço aéreo no Supabase (tabela `snapshots` em JSONB) ou em disco local, sem necessidade de Cloudflare R2 ou cartão de crédito, com tolerância a falhas e registo de lacunas.

---

## 2. Diagramas
- **SSD-02 (Sequência de Sistema):** [ssd_02_record_snapshot.puml](file:///C:/Users/vasco/Documents/astra/docs/us06_cloud_recording/ssd_02_record_snapshot.puml) | [ssd_02_record_snapshot.svg](file:///C:/Users/vasco/Documents/astra/docs/us06_cloud_recording/ssd_02_record_snapshot.svg)
- **SD-03 (Desenho de Sequência):** [sd_03_snapshot_recording.puml](file:///C:/Users/vasco/Documents/astra/docs/us06_cloud_recording/sd_03_snapshot_recording.puml) | [sd_03_snapshot_recording.svg](file:///C:/Users/vasco/Documents/astra/docs/us06_cloud_recording/sd_03_snapshot_recording.svg)

---

## 3. Estratégia de Resiliência
- Chave de snapshot estruturada por UTC: `YYYY/MM/DD/HH-mm.json`.
- Tentativas de *retry* com backoff exponencial perante falhas temporárias de rede.
