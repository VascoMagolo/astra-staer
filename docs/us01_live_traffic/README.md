# US01 — Visualizar Tráfego em Tempo Real (UC01)

## 1. Descrição
Como **Observador**, pretendo visualizar as aeronaves em trânsito no mapa em tempo real (2D e 3D) com atualização periódica e rotação dinâmica pelo rumo, para acompanhar o estado do espaço aéreo em torno da estação de receção.

---

## 2. Diagramas
- **SSD-01 (Sequência de Sistema):** [ssd_01_live_traffic.puml](file:///C:/Users/vasco/Documents/astra/docs/us01_live_traffic/ssd_01_live_traffic.puml) | [ssd_01_live_traffic.svg](file:///C:/Users/vasco/Documents/astra/docs/us01_live_traffic/ssd_01_live_traffic.svg)
- **SD-01 (Sequência de Desenho):** [sd_01_live_traffic.puml](file:///C:/Users/vasco/Documents/astra/docs/us01_live_traffic/sd_01_live_traffic.puml) | [sd_01_live_traffic.svg](file:///C:/Users/vasco/Documents/astra/docs/us01_live_traffic/sd_01_live_traffic.svg)

---

## 3. Critérios de Aceitação
- [x] O mapa renderiza o globo/cartografia real com a antena do DEE/ISEP como referência central.
- [x] São desenhados anéis concêntricos de alcance náutico (25 NM, 50 NM, 100 NM).
- [x] Cada aeronave possui ícone rotacionado pelo rumo verdadeiro (`track`) e cor proporcional à altitude.
- [x] Interpolação suave a 60 FPS no frontend Three.js entre períodos de polling (2 a 5 segundos).
- [x] Indicador de idade dos dados com aviso visual se a latência exceder 60 segundos.
