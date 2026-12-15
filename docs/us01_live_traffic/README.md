# US01 — Tráfego e mapas

## Funcionalidade

O mapa Radar 2D mostra tráfego global, regional ou recebido diretamente pela estação DEE/ISEP. O utilizador pode selecionar uma aeronave, seguir a seleção, ver rota e rasto disponíveis e alternar o tema do mapa. Os dados são atualizados pela API; posições e rumo são interpolados no cliente entre atualizações.

O mapa apresenta a estação e anéis de alcance 25, 50 e 100 NM. Os marcadores são orientados pelo rumo e coloridos por altitude; seleção e squawks de emergência têm prioridade visual. Em tráfego denso, o render limita e distribui marcadores em vez de desenhar toda a lista.

## Vistas 3D

- **Radar 3D:** vista local centrada na estação, limitada a aeronaves próximas, com altitude visual, vetores de rumo, linha de projeção até ao plano do radar e etiquetas para alvos prioritários. A posição é suavizada por animação; as malhas existentes são atualizadas quando possível e recriadas quando muda a sua apresentação.
- **Simulação 3D:** vista MapLibre/Three.js centrada na aeronave selecionada, com modos Perseguição, Cockpit, Órbita e Livre; estilos Satélite 3D e Edifícios 3D; terreno, modelo visual por família/pintura e tráfego próximo. O Cockpit acrescenta moldura panorâmica, overhead, painel largo com PFD/ND dos dois postos, ecrã central e comandos visuais.

O cenário exterior continua a ser o mapa 3D da simulação, não uma fotografia ou cenário de voo pré-renderizado. O cockpit, HUD, displays do copiloto, atitude, motores, comandos e TCAS são elementos de visualização ilustrativos; não são instrumentos certificados nem dados adequados para navegação operacional. Os campos dinâmicos usam telemetria ADS-B quando disponível; campos sem fonte mostram N/D ou valores simulados.

## Diagramas

- [SSD de tráfego](ssd_01_live_traffic.puml)
- [SD de tráfego](sd_01_live_traffic.puml)

## Desempenho e limites

O radar 2D usa culling pelo viewport e mantém até 500 marcadores no desktop ou 220 em ecrãs móveis. A atualização visual dos ícones e tooltips é seletiva. O radar 3D seleciona até 200 aeronaves próximas. O desempenho depende ainda do dispositivo, WebGL e carregamento dos tiles externos.
