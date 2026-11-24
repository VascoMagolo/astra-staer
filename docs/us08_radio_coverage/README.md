# US08 — Analisar Cobertura Rádio e Perdas Construtivas (UC08)

## 1. Descrição
Como **Analista de Rádio**, pretendo processar o histórico de telemetria registado pela antena do DEE para calcular o alcance máximo, o diagrama polar de sinal e a atenuação relativa $\Delta L$, identificando as zonas cegas causadas pelos elementos construtivos do edifício.

---

## 2. Diagramas
- **SSD-03 (Sequência de Sistema):** [ssd_03_radio_coverage.puml](file:///C:/Users/vasco/Documents/astra/docs/us08_radio_coverage/ssd_03_radio_coverage.puml) | [ssd_03_radio_coverage.svg](file:///C:/Users/vasco/Documents/astra/docs/us08_radio_coverage/ssd_03_radio_coverage.svg)
- **SD-05 (Sequência de Desenho):** [sd_05_radio_analysis.puml](file:///C:/Users/vasco/Documents/astra/docs/us08_radio_coverage/sd_05_radio_analysis.puml) | [sd_05_radio_analysis.svg](file:///C:/Users/vasco/Documents/astra/docs/us08_radio_coverage/sd_05_radio_analysis.svg)

---

## 3. Modelo Matemático Eletromagnético (1090 MHz)
1. **Distância Oblíqua 3D (Slant Range):**
   $$d = \sqrt{(R \cdot \Delta\sigma)^2 + \left(\frac{h_{\text{Tx}} - h_{\text{Rx}}}{1000}\right)^2}$$
2. **Perda em Espaço Livre (FSPL):**
   $$\text{FSPL (dB)} = 20\log_{10}(d_{\text{km}}) + 93.18$$
3. **Potência Normalizada:**
   $$P_{\text{norm}} = \text{RSSI} + 20\log_{10}(d_{\text{km}})$$
4. **Atenuação Relativa Construtiva ($\Delta L$):**
   $$\Delta L_{\text{setor}} = P_{\text{norm, ref}} - P_{\text{norm, setor}}$$
   - Atenuação de betão armado estrutural: $18\text{ dB}$ a $28\text{ dB}$.
   - Atenuação de vidro duplo térmico: $25\text{ dB}$ a $35\text{ dB}$.
