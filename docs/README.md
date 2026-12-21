# Documentação do STAER

Este índice descreve a implementação atual. Os diagramas UML são modelos de apoio; quando houver diferenças, prevalece o comportamento observado no código e nos endpoints.

## Guias

- [Arquitetura e serviços](architecture/ARQUITETURA_E_SERVICOS.md) — componentes reais, fluxo de dados e API.
- [Referência da API REST](API.md) — todos os endpoints, parâmetros, cache, exemplos e paridade Worker vs FastAPI.
- [Alojamento Cloudflare e Supabase](DEPLOYMENT_SUPABASE_CLOUDFLARE.md) — configuração, segredos, migração e publicação.
- [Auditoria e melhorias](AUDITORIA_E_MELHORIAS.md) — estado atual, problemas conhecidos, otimizações e roadmap.
- [Diagramas UML](README_DIAGRAMAS.md) — fontes PlantUML, SVG e instruções de atualização.
- [Especificação de análise e desenho](../Documentação%20de%20Análise%20e%20Desenho%20—%20Sistema%20de%20Telemetria%20Modo%20S%20%28STAER%29.md) — âmbito, casos de uso, modelo de domínio e rastreabilidade.
- [Relatório técnico PDF (`astra_staer.pdf`)](astra_staer.pdf) · [Fonte LaTeX (`relatorio_staer.tex`)](relatorio_staer.tex) — requisitos, arquitetura, explicação do código, testes, análise RF, Android, conclusões, limites, capturas e apêndice com os 14 diagramas UML. Todas as imagens do relatório ficam reunidas em `images/`; as figuras UML são geradas a partir das fontes PlantUML.

Para atualizar as imagens UML e gerar o PDF, a partir da pasta `docs/` e com PlantUML e LaTeX instalados:

```powershell
$umlSources = @(Get-ChildItem -Recurse -Filter *.puml | ForEach-Object { $_.FullName })
$umlOutput = Join-Path (Get-Location) 'images'
plantuml --format png --output-dir $umlOutput $umlSources
pdflatex -interaction=nonstopmode relatorio_staer.tex
pdflatex -interaction=nonstopmode relatorio_staer.tex
```

São necessárias normalmente duas execuções de LaTeX para atualizar o índice e as referências cruzadas. O comando gera `relatorio_staer.pdf`, que pode substituir [astra_staer.pdf](astra_staer.pdf) caso pretendas publicar a versão recompilada.

## Funcionalidades documentadas

| Área | Guia |
| --- | --- |
| Tráfego e mapas 2D/3D | [US01](us01_live_traffic/README.md) |
| Filtros e âmbitos de tráfego | [US02](us02_filter_aircraft/README.md) |
| Detalhes, rotas e meteorologia de aeroportos | [US03](us03_aircraft_details/README.md) |
| Pesquisa | [US04](us04_search_aircraft/README.md) |
| Localização GPS | [US05](us05_user_position/README.md) |
| Gravação de snapshots | [US06](us06_cloud_recording/README.md) |
| Backend local | [US07](us07_local_ingestion/README.md) |
| Análise RF | [US08](us08_radio_coverage/README.md) |
| Obtenção de snapshots para Replay | [US09](us09_import_snapshots/README.md) |
| Replay com JSON local | [US10](us10_offline_demo/README.md) |
| Alertas | [US11](us11_emergency_alerts/README.md) |
| Enriquecimento de dados | [US12](us12_enrichment/README.md) |

## Diagramas

- [Casos de uso](use_cases/use_cases.puml) · [SVG](use_cases/use_cases.svg)
- [Modelo de domínio](domain_model/domain_model.puml) · [SVG](domain_model/domain_model.svg)
- [Arquitetura](architecture/system_architecture.puml) · [SVG](architecture/system_architecture.svg)
- [Implantação](architecture/deployment_diagram.puml) · [SVG](architecture/deployment_diagram.svg)
- Os diagramas de sequência e classes estão indexados em [README_DIAGRAMAS.md](README_DIAGRAMAS.md).

Os ficheiros SVG são derivados das fontes `.puml`. Depois de editar um diagrama, regenera o SVG correspondente com PlantUML para manter fonte e exportação sincronizadas.
