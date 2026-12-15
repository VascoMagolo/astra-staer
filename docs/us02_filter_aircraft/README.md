# US02 — Filtrar tráfego

O utilizador pode escolher o âmbito **Mundo**, **Regional** ou **DEE Porto**. No painel de filtros pode limitar a altitude a todos, abaixo de 10 000 ft ou a partir de 10 000 ft, e selecionar todas as aeronaves, tráfego DEE, TAP, Ryanair ou widebody.

Os filtros de âmbito, altitude e viewport são enviados à API quando suportados; a seleção de companhia/tipo é aplicada no cliente. A pesquisa global da interface é descrita em [US04](../us04_search_aircraft/README.md).

Camadas adicionais do mapa: vento, temperatura, humidade ou chuva. Estas são opções de visualização, não filtros de tráfego. A contagem pode diferir da quantidade desenhada devido ao limite de marcadores e à agregação/limitação de tráfego global.

Parâmetros HTTP suportados pelo endpoint de tráfego incluem `scope`, limites geográficos/centro e distância, zoom, `min_alt`, `max_alt`, `operator` e `min_rssi`. A API efetiva está em [worker/src/index.ts](../../worker/src/index.ts).
