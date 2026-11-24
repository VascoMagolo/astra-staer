# US12 — Enriquecimento de Dados Aeronáuticos (UC12)

## 1. Descrição
Como **Sistema**, orquestrar a consulta com estratégia *cache-aside* aos serviços externos abertos (`adsbdb.com`, `planespotters.net` e `aviationweather.gov`), persistindo em base de dados local para respeitar limites de quotas e garantir tempos de resposta $< 50\text{ ms}$.
