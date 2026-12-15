# Diagramas UML

Os ficheiros `.puml` são as fontes editáveis. Os `.svg` correspondentes são exports que devem ser regenerados após alterações. Os diagramas representam vistas simplificadas; consulte [arquitetura e serviços](architecture/ARQUITETURA_E_SERVICOS.md) para detalhes de implementação.

| Tema | Fonte PlantUML | Exportação |
| --- | --- | --- |
| Casos de uso | [use_cases.puml](use_cases/use_cases.puml) | [SVG](use_cases/use_cases.svg) |
| Modelo de domínio | [domain_model.puml](domain_model/domain_model.puml) | [SVG](domain_model/domain_model.svg) |
| Arquitetura | [system_architecture.puml](architecture/system_architecture.puml) | [SVG](architecture/system_architecture.svg) |
| Implantação | [deployment_diagram.puml](architecture/deployment_diagram.puml) | [SVG](architecture/deployment_diagram.svg) |
| Classes (modelo de desenho) | [design_class_diagram.puml](architecture/design_class_diagram.puml) | [SVG](architecture/design_class_diagram.svg) |
| Tráfego ao vivo | [SSD](us01_live_traffic/ssd_01_live_traffic.puml) · [SD](us01_live_traffic/sd_01_live_traffic.puml) | SVG no mesmo diretório |
| Detalhe/enriquecimento | [SD](us03_aircraft_details/sd_02_enrichment.puml) | SVG no mesmo diretório |
| Snapshots | [SSD](us06_cloud_recording/ssd_02_record_snapshot.puml) · [SD](us06_cloud_recording/sd_03_snapshot_recording.puml) | SVG no mesmo diretório |
| Backend local | [SD](us07_local_ingestion/sd_04_local_ingestion.puml) | SVG no mesmo diretório |
| Análise RF | [SSD](us08_radio_coverage/ssd_03_radio_coverage.puml) · [SD](us08_radio_coverage/sd_05_radio_analysis.puml) | SVG no mesmo diretório |
| Replay | [SSD](us10_offline_demo/ssd_04_offline_demo.puml) | SVG no mesmo diretório |

## Regenerar SVG

Com Java instalado, a partir da raiz:

```powershell
$diagrams = Get-ChildItem docs -Recurse -Filter *.puml | ForEach-Object { $_.FullName }
java -jar plantuml.jar -tsvg $diagrams
```

Confirma no diff que foram atualizados apenas os SVG correspondentes às fontes editadas. PlantUML não gera automaticamente um relatório PDF LaTeX; esse relatório tem um processo de compilação separado.
