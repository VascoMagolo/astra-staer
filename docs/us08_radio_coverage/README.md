# US08 — Análise RF da estação DEE/ISEP

A vista **Análise RF** apresenta os contactos de origem `rx_dee` que têm distância, azimute e RSSI disponíveis. Inclui:

- alcance atual e diagrama polar dividido em 24 setores de 15°;
- envelope acumulado do histórico local mantido pelo browser (até 24 horas);
- sinal RSSI em dBFS por distância, com curva teórica FSPL de referência a 1090 MHz;
- potência normalizada `P_norm = RSSI + 20 log10(d)` e indicação heurística de setores com valor abaixo da média;
- exportação CSV das amostras DEE atuais.

O histórico do polar é guardado em `localStorage` deste browser, não numa análise científica centralizada. Os valores são observacionais e dependem do ganho, equipamento, altitude, tráfego e condições de receção. A indicação `ΔL` apresentada é uma comparação heurística entre setores; não comprova, por si só, atenuação causada por um material de construção. Não há nesta vista pipeline de análise com intervalos de confiança nem exportação de gráficos para PDF.

## Modelo de referência

Para distância em km e frequência em MHz:

`FSPL(dB) = 20 log10(d) + 20 log10(f) + 32.44`

`P_norm(dB) = RSSI(dBFS) + 20 log10(d_km)`

O RSSI em dBFS não é uma potência absoluta em dBm. Comparações são válidas apenas com o mesmo recetor e ganho compatível.

## Diagramas

- [SSD de cobertura](ssd_03_radio_coverage.puml)
- [SD de análise](sd_05_radio_analysis.puml)
