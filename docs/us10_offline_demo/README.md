# US10 — Replay e dados locais

O Replay permite carregar snapshots disponíveis no servidor ou importar JSON local e percorrer os frames no mapa. A barra de reprodução disponibiliza play/pausa, escolha do frame e velocidades 1×, 5× e 10×.

Um JSON local permite reproduzir telemetria sem consultar o endpoint de tráfego ao vivo. Isto não garante uma demonstração integralmente sem Internet: tiles/cartografia, fotografias e outras camadas externas podem continuar a ser carregados da rede. Não existe dependência documentada de MBTiles no produto atual.

Para uma demonstração previsível, prepara antecipadamente um JSON de snapshots válido e testa-o no dispositivo alvo. Desativa camadas meteorológicas e evita funções que exijam APIs externas se a ligação estiver indisponível.

## Diagrama

- [SSD de Replay](ssd_04_offline_demo.puml)
