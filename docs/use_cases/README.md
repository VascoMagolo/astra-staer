# Casos de uso

O catálogo abaixo descreve a aplicação entregue, não funcionalidades planeadas. O diagrama editável está em [use_cases.puml](use_cases.puml).

## Atores

- **Observador:** explora o tráfego e as visualizações.
- **Analista:** consulta a vista RF e exporta amostras CSV.
- **Apresentador:** usa o Replay de snapshots.
- **Cron do Worker:** grava snapshots periodicamente quando a fonte e Supabase estão configurados.
- **Fontes externas:** dump1090 DEE, OpenSky, adsb.fi, serviços de metadados, meteorologia e mapas.

## Casos

| ID | Caso | Implementação |
| --- | --- | --- |
| UC01 | Ver tráfego ao vivo | Mapa Radar 2D, Radar 3D local, simulação 3D e lista de voos |
| UC02 | Filtrar tráfego | Âmbitos Mundo/Regional/DEE, altitude e categorias de frota |
| UC03 | Consultar aeronave e rota | Painel, fotografia/metadados disponíveis, rota, rasto e METAR |
| UC04 | Pesquisar | Callsign, hex, matrícula, modelo/tipo, operador e squawk |
| UC05 | Usar localização | Mostrar posição GPS permitida e centrar o mapa |
| UC06 | Gravar snapshot | Cron de 1 minuto para Supabase |
| UC07 | Executar localmente | API FastAPI com armazenamento/cache SQLite |
| UC08 | Analisar RF | Gráficos no cliente, histórico local até 24 h e exportação CSV |
| UC09 | Obter snapshots | API cloud ou JSON local preparado para Replay |
| UC10 | Reproduzir tráfego | Controlo de frames e velocidades de Replay |
| UC11 | Alertar | Destaque visual de squawks e alertas sonoros opcionais |
| UC12 | Enriquecer dados | Fontes externas e cache do Worker |

O Replay de JSON local não desativa todos os pedidos de rede: cartografia, imagens ou camadas externas podem continuar a depender da Internet.
