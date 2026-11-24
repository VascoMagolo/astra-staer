# Modelo de Domínio Conceptual (Domain Model) — STAER

Este módulo contém o modelo de domínio do sistema segundo os princípios do Processo Unificado (Larman), representando as entidades do mundo real, associações, multiplicidades, atributos conceituais e regras de negócio essenciais à telemetria Modo S.

---

## 1. Diagramas

- **Fonte PlantUML:** [domain_model.puml](file:///C:/Users/vasco/Documents/astra/docs/domain_model/domain_model.puml)
- **Ficheiro Vetorial SVG:** [domain_model.svg](file:///C:/Users/vasco/Documents/astra/docs/domain_model/domain_model.svg)

---

## 2. Entidades Principais

1. **Aeronave (`Aircraft`):** Identificada unicamente pelo endereço de 24 bits ICAO em hexadecimal (`hex`).
2. **Posição (`Position`):** Telemetria instantânea registada (`lat`, `lon`, altitude barométrica e geométrica, velocidade de solo, rumo, taxa vertical, squawk e RSSI em dBFS). Possui atributos derivados calculados face ao recetor: distância oblíqua 3D, azimute e elevação.
3. **Snapshot:** Fotografia instantânea do conjunto de aeronaves visíveis num determinado instante no recetor.
4. **Fonte de Dados (`DataSource`):** Origem do snapshot. Possui como especialização o **Recetor (`Receiver`)**, que representa a estação terrestre própria do DEE/ISEP.
5. **Voo (`Flight`):** Operação identificada por um *callsign* (ex.: `TAP1923`), ligando aeroportos de origem e destino e uma companhia aérea.
6. **Análise de Cobertura (`CoverageAnalysis`):** Processamento estocástico de um conjunto de dados do recetor do DEE, gerando **Setores de Cobertura** com atenuação relativa $\Delta L$, alcance máximo e percentil 90 de potência normalizada.

---

## 3. Regras de Domínio e Invariantes

- **Regra 1:** Apenas posições originadas pela antena própria do DEE (`source = rx_dee`) podem ser utilizadas na Análise de Cobertura Rádio e cálculo de perdas construtivas.
- **Regra 2:** O RSSI é fornecido em dBFS pelo `dump1090`, pelo que comparações diretas de potência só são válidas para o mesmo recetor e patamar de ganho configurado.
- **Regra 3:** Endereços com prefixo `~` representam identificadores temporários/não-ICAO e não são elegíveis para enriquecimento em bases de dados mundiais.
