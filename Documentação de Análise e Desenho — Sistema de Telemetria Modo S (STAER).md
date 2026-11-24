# Documentação de Análise e Desenho — Sistema de Telemetria Modo S (STAER)

Nov 16, 2026 · @Vasco de Sousa Magolo

Documentação de requisitos, análise e desenho do STAER ao estilo do Processo Unificado (Larman): visão, glossário, FURPS+, casos de uso, modelo de domínio, diagramas de sequência de sistema e de desenho, e rastreabilidade para o plano de implementação.

## 1. Visão

**Problema.** O recetor Modo S do DEE publica o estado das aeronaves em JSON bruto, difícil de explorar e de relacionar com a cobertura da própria antena.

**Objetivo.** Recolher, enriquecer, guardar e visualizar o tráfego aéreo num site público e numa app Android ao estilo do Flightradar24, e usar o histórico para medir a cobertura rádio da antena e relacioná-la com elementos construtivos do edifício.

**Âmbito.** Dentro: ingestão, base de dados local, enriquecimento, API, site, app Android, gravação na cloud, análise rádio e modo replay. Fora: contas de utilizador, pagamentos, previsão de trajetórias, uso operacional em controlo de tráfego aéreo e cobertura global.

| Parte interessada | Interesse |
| :-- | :-- |
| Alunos (equipa) | Cumprir o enunciado, entregar relatório e demo a tempo e a custo zero |
| Professor (jcboliveira) | Avaliar o trabalho; dono do servidor do recetor, por isso não quer sobrecarga na fonte |
| Observador | Ver tráfego com dados atuais, fiáveis e fáceis de filtrar |
| Operadores das fontes externas | Respeito pelos limites de pedidos e pelas atribuições |

## 2. Glossário

| Termo | Definição |
| :-- | :-- |
| ADS-B | Difusão automática da posição e identificação da aeronave, a 1090 MHz, sem interrogação |
| Aeroporto | Local de partida ou chegada, identificado por código ICAO (4 letras) e IATA (3 letras) |
| Atenuação relativa (ΔL) | Diferença, em dB, entre a potência normalizada (percentil 90) do setor de referência e a de um setor; mede o enfraquecimento extra numa direção |
| Azimute | Ângulo, de 0° a 360° a partir do norte, da direção da antena para a aeronave |
| Callsign | Identificação do voo transmitida pela aeronave (por exemplo, TAP123); serve para obter a rota |
| Cron Trigger | Mecanismo da Cloudflare que executa um Worker de forma agendada (mínimo de 1 minuto) |
| D1 | Base de dados SQL da Cloudflare; no projeto serve de cache de rotas e fotos |
| dBFS | Decibéis relativos ao fundo de escala do conversor do recetor; unidade do `rssi` do dump1090 (não é dBm) |
| Distância oblíqua | Distância tridimensional entre a antena e a aeronave |
| dump1090 | Software que descodifica mensagens de 1090 MHz recebidas por um recetor SDR e publica o estado das aeronaves em JSON |
| Elevação | Ângulo acima do horizonte da antena a que se vê a aeronave |
| Enriquecimento | Acrescentar a uma aeronave ou voo dados que o Modo S não transmite: matrícula, tipo, operador, rota e foto |
| FSPL | Perda de propagação em espaço livre, em dB, função da distância e da frequência |
| Hex (ICAO24) | Endereço único de 24 bits da aeronave, em hexadecimal; identificador principal no sistema. Um prefixo `~` indica endereço não-ICAO |
| Horizonte rádio | Distância máxima de visibilidade rádio entre duas alturas, com curvatura da Terra e refração (k = 4/3) |
| Mapa base | Camada de fundo do mapa (costa, estradas, nomes), vinda da OpenFreeMap ou de MBTiles |
| Matrícula | Registo oficial da aeronave (por exemplo, CS-TNP) |
| MBTiles | Formato SQLite para guardar mapas (tiles) e usá-los offline |
| METAR / TAF | Observação meteorológica atual e previsão de um aeroporto |
| Modo S | Modo do radar secundário de vigilância com endereço individual de 24 bits por aeronave e interrogação seletiva |
| NM | Milha náutica (1,852 km) |
| Potência normalizada (P\_norm) | `RSSI + 20·log10(d_km)`; aproximadamente constante numa direção sem obstruções |
| R2 | Armazenamento de objetos da Cloudflare; guarda os snapshots gravados |
| Recetor (antena, estação de terra) | Equipamento do DEE que recebe as mensagens a 1090 MHz; a sua posição é a referência de todos os cálculos |
| Replay | Modo que reproduz dados gravados com os carimbos temporais originais |
| RSSI | Potência do sinal recebido; no dump1090 é uma média recente em dBFS |
| Setor | Intervalo de azimute (5° a 10°) usado para agregar estatísticas de cobertura |
| Snapshot | Cópia do `aircraft.json` num instante |
| Squawk | Código de 4 dígitos do transponder; 7500, 7600 e 7700 sinalizam interferência ilícita, falha de rádio e emergência |
| SSR | Radar secundário de vigilância; interroga transponders e recebe as respostas |
| Viewshed | Mapa das zonas visíveis a partir de um ponto, calculado com terreno e edifícios |
| Worker | Função serverless da Cloudflare; no projeto serve a API fina e o gravador |
| Zona cega | Setor com alcance ou potência claramente inferiores ao esperado |

## 3. Requisitos (FURPS+)

Prioridade: M = obrigatório, S = desejável, C = opcional. Os critérios são metas de projeto a verificar nos testes.

| ID | Categoria | Requisito | Critério de aceitação | Prio. |
| :-- | :-- | :-- | :-- | :-- |
| F-01 | Funcionalidade | Recolher periodicamente o `aircraft.json` do recetor | Período configurável de 1 a 5 s; falhas não interrompem o processo | M |
| F-02 | Funcionalidade | Guardar aeronaves e posições numa base de dados local | SQLite em WAL; leituras não bloqueiam inserções | M |
| F-03 | Funcionalidade | Enriquecer aeronaves e voos (matrícula, tipo, operador, rota, foto) | Taxa de resolução de cada campo medida e reportada | M |
| F-04 | Funcionalidade | Mostrar as aeronaves num mapa em tempo real no site | Ícone rodado pelo rumo; atualização a cada 5 s | M |
| F-05 | Funcionalidade | Filtrar por altitude, destino/origem/aproximação a aeroporto, companhia, tipo, RSSI, área e em voo/no solo | Filtros aplicados no servidor; resultado coerente com a seleção | M |
| F-06 | Funcionalidade | Mostrar o detalhe de uma aeronave | Foto, matrícula, tipo, operador, rota, telemetria e trilho recente | S |
| F-07 | Funcionalidade | Pesquisar por callsign, matrícula ou hex | Resultado em menos de 1 s | S |
| F-08 | Funcionalidade | Disponibilizar uma app Android com mapa, filtros e detalhe | APK instalável, testada em emulador e em dispositivo real | M |
| F-09 | Funcionalidade | Calcular distância, azimute, elevação e atenuação relativa por setor e gerar os gráficos do relatório | Polares de alcance e de ΔL e RSSI vs distância, com incertezas | M |
| F-10 | Funcionalidade | Gravar snapshots periódicos na cloud | Um snapshot por minuto no R2 | M |
| F-11 | Funcionalidade | Reproduzir dados gravados em modo replay | Demo completa sem rede | M |
| F-12 | Funcionalidade | Alertar squawk 7500, 7600 e 7700 | Alerta visível em até 10 s | C |
| F-13 | Funcionalidade | Integrar fontes comunitárias adicionais | Origem guardada em cada posição | C |
| U-01 | Usabilidade | Interface responsiva com tema escuro | Utilizável em computador e em ecrãs de 360 px de largura | M |
| U-02 | Usabilidade | Chegar ao detalhe de uma aeronave com poucos passos | No máximo 2 toques ou cliques a partir do mapa | S |
| U-03 | Usabilidade | Avisar quando os dados estão desatualizados | Mensagem “dados de há X min” quando a idade passa de 60 s | M |
| U-04 | Usabilidade | Mostrar as atribuições exigidas pelas fontes | Visíveis no mapa e no painel de detalhe | M |
| U-05 | Usabilidade | Texto da interface em português europeu | Todos os textos visíveis | S |
| R-01 | Fiabilidade | Recuperar de falhas da fonte sem intervenção | Backoff exponencial com jitter e teto de 30 s | M |
| R-02 | Fiabilidade | Manter a gravação contínua | 24 h de gravação local sem intervenção; pelo menos 99 % dos minutos com snapshot na cloud em 48 h | M |
| R-03 | Fiabilidade | Funcionar sem Internet na demo | Replay e mapa local sem pedidos externos | M |
| R-04 | Fiabilidade | Tolerar dados incompletos | `alt_baro` igual a “ground”, hex com `~` e campos em falta não causam erros | M |
| P-01 | Desempenho | Responder depressa nos endpoints principais | p95 abaixo de 50 ms em modo local | M |
| P-02 | Desempenho | Mostrar dados recentes | Idade máxima de 10 s entre receção e ecrã (cache de 2–5 s mais pedido de 5 s) | S |
| P-03 | Desempenho | Respeitar os limites do plano gratuito da Cloudflare | Até 100 000 pedidos por dia e 10 ms de CPU por pedido | M |
| P-04 | Desempenho | Manter o mapa fluido | 300 aeronaves a pelo menos 30 imagens por segundo | S |
| P-05 | Desempenho | Suportar a inserção em lote | 100 aeronaves a cada 2 s sem bloquear leituras | M |
| S-01 | Suportabilidade | Código Python limpo | PEP 8, `ruff` e `mypy` sem erros | M |
| S-02 | Suportabilidade | Configuração sem segredos no código | Variáveis de ambiente e `config.py`; sem segredos no repositório | M |
| S-03 | Suportabilidade | API documentada | Especificação OpenAPI em `/docs` | M |
| S-04 | Suportabilidade | Testes dos cálculos e dos filtros | Testes unitários dos cálculos geométricos e dos filtros | S |
| S-05 | Suportabilidade | Instalação reprodutível | README e ficheiro de dependências; arranque em máquina limpa | M |
| C-01 | Restrição de desenho | O programa recolhe, trata e visualiza dados em Python | Servidor local em Python (FastAPI) | M |
| C-02 | Restrição de desenho | A app é nativa para Android e o site é web; PWA não conta | App em Kotlin | M |
| C-03 | Restrição de desenho | Custo zero | Só planos gratuitos | M |
| I-01 | Implementação | SQLite em WAL no núcleo local e Worker fino na Cloudflare | Conforme o plano de implementação | M |
| IF-01 | Interface | Consumir `aircraft.json` e `receiver.json` do dump1090 | JSON, com todos os campos tratados como opcionais | M |
| IF-02 | Interface | Consumir adsbdb, Planespotters e aviationweather.gov | HTTP/JSON, com cache e limites respeitados | S |
| IF-03 | Interface | Expor uma API REST própria em JSON | Contrato OpenAPI partilhado por site e app | M |
| PH-01 | Físico | O recetor é do DEE e não está sob controlo da equipa | Posição e ganho confirmados por escrito | M |
| L-01 | Legal | Cumprir os termos das fontes (uso não comercial, atribuição, limites de pedidos) | Verificados antes do uso | M |
| L-02 | Legal | Mostrar a atribuição do OpenStreetMap/OpenFreeMap e do fotógrafo | Visível na interface | M |
| L-03 | Legal | Autorização do professor para o uso público e a frequência de pedidos à fonte | Confirmada na Fase 0 | M |

## 4. Atores e casos de uso

### 4.1 Atores

| Ator | Tipo | Objetivo |
| :-- | :-- | :-- |
| Observador | Primário | Ver e explorar o tráfego no site ou na app |
| Analista de rádio | Primário | Medir a cobertura da antena e produzir figuras para o relatório (um aluno) |
| Apresentador | Primário | Demonstrar o sistema sem rede na defesa |
| Temporizador | Sistema (iniciador) | Dispara a gravação de snapshots (Cron Trigger) e a recolha periódica do ingestor local |
| Recetor dump1090 | Externo de apoio | Fornece `aircraft.json` e `receiver.json` |
| Serviços de enriquecimento | Externo de apoio | adsbdb, Planespotters e aviationweather.gov |
| Fornecedor de mapa | Externo de apoio | OpenFreeMap ou MBTiles local |

### 4.2 Lista de casos de uso

| ID | Caso de uso | Ator primário | Resumo | Relação |
| :-- | :-- | :-- | :-- | :-- |
| UC01 | Visualizar tráfego em tempo real | Observador | Ver no mapa as aeronaves atuais |  |
| UC02 | Filtrar aeronaves | Observador | Restringir o mapa por altitude, aeroporto, companhia, RSSI, área e estado | extende UC01 |
| UC03 | Consultar detalhe de uma aeronave | Observador | Ver foto, rota, tipo, operador e telemetria | extende UC01; inclui UC12 |
| UC04 | Pesquisar aeronave | Observador | Encontrar uma aeronave por callsign, matrícula ou hex | extende UC01 |
| UC05 | Usar a posição do telemóvel como observador | Observador | Na app, ver distância e direção a cada aeronave | extende UC01 |
| UC06 | Gravar snapshots na cloud | Temporizador | Guardar um snapshot por minuto no R2 |  |
| UC07 | Recolher e guardar posições localmente | Temporizador | O ingestor valida e grava no SQLite |  |
| UC08 | Analisar cobertura rádio | Analista de rádio | Calcular alcance e ΔL por setor e gerar gráficos | inclui UC09 |
| UC09 | Importar snapshots do R2 | Analista de rádio | Trazer os snapshots gravados para o SQLite local |  |
| UC10 | Executar demonstração offline | Apresentador | Reproduzir dados gravados sem rede |  |
| UC11 | Receber alerta de emergência | Observador | Ser avisado de squawk 7500, 7600 ou 7700 (opcional) | extende UC01 |
| UC12 | Enriquecer aeronave | Sistema | Obter matrícula, tipo, operador, rota e foto, com cache |  |

### 4.3 Diagrama de casos de uso

Os casos de uso e os respetivos atores estão representados abaixo.

&#91;embedded content: casos de uso · 12 casos de uso, 7 atores\]

O recetor também alimenta UC01 através do Worker (ver SD-01); essa ligação não está desenhada para evitar cruzamentos.

### 4.4 Casos de uso detalhados

Formato completo para os casos de uso principais. Os restantes (UC04, UC05, UC07, UC09, UC11 e UC12) são variantes ou passos simples e ficam resumidos na lista da secção 4.2.

**UC01 — Visualizar tráfego em tempo real**

**Ator primário:** Observador. **Apoio:** recetor dump1090 (através da API) e fornecedor de mapa.

**Interesses:** o Observador quer posições atuais e fiáveis; o professor quer que o servidor do recetor não seja sobrecarregado.

**Pré-condições:** o site está acessível por HTTPS (ou em `localhost` no modo local).

**Garantia de sucesso:** o mapa mostra as aeronaves da última atualização e a idade dos dados.

**Cenário principal:**

1. O Observador abre o site.
2. O Sistema carrega o mapa base e as camadas da antena e dos anéis de alcance.
3. O Sistema pede o tráfego atual à API.
4. A API devolve as aeronaves, a partir da cache ou da fonte.
5. O Sistema desenha cada aeronave com ícone rodado pelo rumo e cor por altitude.
6. Enquanto o separador está visível, o Sistema repete os passos 3 a 5 a cada 5 s e interpola as posições entre pedidos.

**Extensões:**

- 2a. O mapa base não está disponível: o Sistema usa o MBTiles local ou o modo sem mapa base.
- 4a. A fonte está indisponível: a API devolve o último snapshot e o Sistema mostra “dados de há X min”.
- 4b. A quota diária foi esgotada: o Sistema abranda os pedidos e avisa o Observador.
- 6a. O separador fica oculto: o Sistema suspende os pedidos.

**Requisitos relacionados:** F-04, U-03, U-04, P-02, P-03, R-03.

**UC02 — Filtrar aeronaves** (extende UC01)

**Ator primário:** Observador. **Pré-condições:** UC01 em curso.

**Cenário principal:**

1. O Observador abre o painel de filtros.
2. O Observador define um ou mais critérios: altitude, aeroporto de destino, origem ou aproximação, companhia, tipo, RSSI mínimo, área no mapa, em voo ou no solo.
3. O Sistema pede o tráfego à API com os critérios.
4. A API aplica os filtros no servidor e devolve só as aeronaves que os cumprem.
5. O Sistema atualiza o mapa e mostra o número de aeronaves.

**Extensões:**

- 2a. O Observador limpa os filtros: o Sistema volta ao tráfego completo.
- 4a. Nenhuma aeronave cumpre os critérios: o Sistema mostra “sem resultados”.
- 4b. O destino é desconhecido: a aeronave só entra no filtro de aproximação se for inferida por proximidade a um aeroporto, e fica marcada como “inferido”.

**Requisitos relacionados:** F-05.

**UC03 — Consultar detalhe de uma aeronave** (extende UC01, inclui UC12)

**Ator primário:** Observador. **Apoio:** serviços de enriquecimento.

**Pré-condições:** o mapa mostra pelo menos uma aeronave.

**Garantia de sucesso:** o painel mostra a telemetria atual e todos os dados de enriquecimento disponíveis, com a fonte de cada um.

**Cenário principal:**

1. O Observador seleciona uma aeronave no mapa.
2. O Sistema pede o detalhe da aeronave pelo hex.
3. A API consulta a cache de enriquecimento.
4. Se faltar algum dado, a API consulta o adsbdb (aeronave e rota por callsign) e o Planespotters (foto) e guarda o resultado na cache.
5. O Sistema mostra o painel com foto e crédito do fotógrafo, matrícula, tipo, operador, rota, telemetria e trilho recente.

**Extensões:**

- 4a. Um serviço está indisponível ou não tem resultado: o Sistema mostra os dados básicos (hex, callsign, telemetria) e marca os restantes como “desconhecido”.
- 4b. O limite de pedidos do adsbdb foi atingido: a API usa só a cache.
- 5a. Não há foto: o Sistema mostra um ícone genérico.

**Requisitos relacionados:** F-03, F-06, U-02, U-04, IF-02, L-01, L-02.

**UC06 — Gravar snapshots na cloud**

**Ator primário:** Temporizador (Cron Trigger). **Apoio:** recetor dump1090.

**Interesses:** o Analista quer dias de dados contínuos; o professor quer poucos pedidos à fonte.

**Garantia de sucesso:** existe no R2 um objeto por minuto, com chave pela data e hora UTC.

**Cenário principal:**

1. O Cron Trigger dispara a cada minuto.
2. O Worker pede o `aircraft.json` ao recetor.
3. O Worker escreve o JSON, tal como veio, no R2.
4. O Worker termina.

**Extensões:**

- 2a. A fonte está indisponível ou excede o tempo: o Worker regista a falha e termina sem objeto (fica uma lacuna no histórico).
- 3a. A escrita falha: o Worker tenta uma vez; se voltar a falhar, fica uma lacuna.

**Requisitos relacionados:** F-10, R-02, P-03.

**UC08 — Analisar cobertura rádio**

**Ator primário:** Analista de rádio. **Pré-condições:** existem snapshots de vários dias e as coordenadas da antena estão confirmadas.

**Interesses:** o Analista quer resultados reprodutíveis e com incerteza indicada; o professor quer que as zonas cegas sejam ligadas a elementos construtivos.

**Garantia de sucesso:** ficam guardados a tabela de resultados e os gráficos, com o número de amostras de cada setor e os parâmetros usados.

**Cenário principal:**

1. O Analista indica o período e os parâmetros (tamanho do setor, bandas de altitude, mínimo de amostras).
2. O Sistema importa os snapshots em falta (UC09), com `source = rx_dee`.
3. O Sistema calcula, para cada posição, distância oblíqua, azimute, elevação e potência normalizada.
4. O Sistema agrega por setor e banda e calcula o alcance máximo, o percentil 90 e a atenuação relativa com intervalo de confiança.
5. O Sistema compara o alcance de cada setor com o horizonte rádio teórico.
6. O Sistema gera os gráficos (polares de alcance e de atenuação, RSSI vs distância, mapa de setores) e a tabela.
7. O Analista exporta as figuras para o relatório.

**Extensões:**

- 2a. Não há acesso ao R2: o Sistema usa os dados já importados.
- 3a. Uma posição não tem latitude, longitude ou altitude: é descartada e contada.
- 4a. Um setor tem menos amostras do que o mínimo: fica marcado como “dados insuficientes”.
- 4b. O ganho do recetor mudou no período: o Analista divide o período e analisa as partes em separado.

**Requisitos relacionados:** F-09, S-04, PH-01.

**UC10 — Executar demonstração offline**

**Ator primário:** Apresentador.

**Pré-condições:** existe um ficheiro de replay com dados já enriquecidos e o MBTiles local.

**Garantia de sucesso:** a demonstração decorre sem nenhum pedido a serviços externos.

**Cenário principal:**

1. O Apresentador arranca o servidor local com `--replay` e o ficheiro de gravação.
2. O Sistema carrega o ficheiro.
3. O Sistema reproduz os snapshots respeitando os carimbos temporais.
4. O Apresentador abre o site em `localhost` ou a app em modo local.
5. O Observador usa o sistema como em UC01 a UC04.

**Extensões:**

- 1a. O ficheiro de replay não existe: o Sistema termina com uma mensagem de erro clara.
- 4a. O MBTiles não existe: o Sistema usa o modo sem mapa base.

**Requisitos relacionados:** F-11, R-03.

## 5. Modelo de domínio

Modelo conceptual: os conceitos do mundo real relevantes para o sistema, sem classes de software. Os valores de distância, azimute e elevação de uma posição são derivados, calculados face ao recetor.

### 5.1 Conceitos e atributos

| Conceito | Atributos | Descrição |
| :-- | :-- | :-- |
| Aeronave | hex (identificador), matrícula, tipo, fabricante, primeira vez vista, última vez vista | Aeronave física, identificada pelo endereço de 24 bits |
| Posição | instante, latitude, longitude, altitude barométrica, altitude geométrica, velocidade, rumo, taxa vertical, squawk, rssi, idade da posição | Observação do estado de uma aeronave num instante |
| Snapshot | instante, número de aeronaves | Cópia do `aircraft.json` num instante; agrupa posições |
| Fonte de dados | nome, tipo (própria ou comunitária), termos de uso | Origem de um snapshot |
| Recetor | latitude, longitude, altitude, ganho | Estação de terra do DEE; é a fonte própria e a referência de todos os cálculos |
| Voo | callsign, origem, destino, origem da informação (API ou inferido) | Operação de uma aeronave identificada por um callsign |
| Companhia | nome, código ICAO, código IATA | Operador de um voo |
| Aeroporto | código ICAO, código IATA, nome, latitude, longitude | Origem, destino ou ponto de aproximação de um voo |
| Meteorologia | instante, texto METAR | Observação meteorológica de um aeroporto |
| Fotografia | URL, fotógrafo, fonte | Imagem de uma aeronave, com crédito |
| Filtro | altitude mínima e máxima, destino, origem, companhia, tipo, RSSI mínimo, área, estado | Critérios aplicados pelo Observador ao tráfego |
| Gravação | início, fim, número de snapshots | Conjunto de snapshots usado para replay ou análise |
| Análise de cobertura | período, tamanho do setor, bandas de altitude, mínimo de amostras, data de execução | Execução da análise rádio |
| Setor de cobertura | azimute inicial e final, banda de altitude, número de amostras, alcance máximo, P90 de P\_norm, atenuação relativa | Resultado agregado de uma direção |
| Alerta de emergência | tipo (7500, 7600 ou 7700), instante | Aeronave a transmitir um squawk de emergência (opcional) |

### 5.2 Associações

| Conceito | Associação | Conceito | Multiplicidade |
| :-- | :-- | :-- | :-- |
| Aeronave | tem | Posição | 1 para 0..\* |
| Snapshot | contém | Posição | 1 para 1..\* |
| Snapshot | obtido de | Fonte de dados | \* para 1 |
| Recetor | é uma | Fonte de dados | especialização (a fonte própria) |
| Aeronave | realiza | Voo | 1 para 0..\* |
| Voo | operado por | Companhia | \* para 0..1 |
| Voo | origem em | Aeroporto | \* para 0..1 |
| Voo | destino em | Aeroporto | \* para 0..1 |
| Aeronave | tem | Fotografia | 1 para 0..\* |
| Aeroporto | tem | Meteorologia | 1 para 0..\* |
| Gravação | agrupa | Snapshot | 1 para 1..\* |
| Análise de cobertura | usa | Gravação | \* para 1 |
| Análise de cobertura | refere-se a | Recetor | \* para 1 |
| Análise de cobertura | produz | Setor de cobertura | 1 para 1..\* |
| Alerta de emergência | baseia-se em | Posição | \* para 1 |
| Filtro | seleciona | Aeroporto | \* para 0..1 |
| Filtro | seleciona | Companhia | \* para 0..1 |

### 5.3 Regras do domínio

- O hex identifica uma aeronave e é único. Um hex com prefixo `~` marca um endereço não-ICAO e não entra no enriquecimento.
- Uma posição só tem distância, azimute e elevação se houver coordenadas do recetor e da aeronave.
- O RSSI está em dBFS, por isso só se compara entre posições do mesmo recetor e com o mesmo ganho.
- Uma posição pertence a exatamente um snapshot e a exatamente uma fonte.
- Só as posições do recetor do DEE (`source = rx_dee`) entram na análise de cobertura.
- O destino de um voo pode ser informado (API) ou inferido (proximidade a um aeroporto), e a interface distingue os dois.

### 5.4 Diagrama do modelo de domínio

O diagrama mostra os conceitos e as associações; os atributos estão na tabela 5.1.

&#91;embedded content: modelo de domínio · 15 conceitos, 16 associações, 1 generalização\]

A posição liga a aeronave ao snapshot; a análise de cobertura agrega as posições do recetor em setores.

## 6. Diagramas de sequência de sistema e contratos

O sistema é tratado como uma caixa preta: cada diagrama mostra só a interação entre os atores e o Sistema no cenário principal de um caso de uso. Os eventos de sistema são as operações que o Sistema tem de suportar.

### 6.1 Eventos de sistema

| Operação | Parâmetros | Devolve | Caso de uso |
| :-- | :-- | :-- | :-- |
| `abrirMapa()` | modo (online ou local) | configuração do mapa: antena, anéis de alcance, estilo | UC01 |
| `obterTráfego(filtros)` | altitude, destino, origem, companhia, tipo, RSSI mínimo, área e estado, todos opcionais | aeronaves com posição e telemetria, e a idade dos dados | UC01, UC02 |
| `obterDetalhe(hex)` | hex | detalhe enriquecido: foto, matrícula, tipo, operador, rota e trilho | UC03 |
| `pesquisar(texto)` | callsign, matrícula ou hex | lista de aeronaves | UC04 |
| `gravarSnapshot()` | nenhum (disparada pelo Temporizador) | confirmação ou falha | UC06 |
| `registarPosições()` | nenhum (disparada pelo Temporizador local) | número de posições guardadas | UC07 |
| `importarSnapshots(período)` | período | número de snapshots importados | UC09 |
| `calcularCobertura(parâmetros)` | período, tamanho do setor, bandas de altitude, mínimo de amostras | resultados por setor | UC08 |
| `exportarFiguras(formato)` | formato (PNG ou PDF) | ficheiros | UC08 |
| `iniciarReplay(ficheiro)` | caminho do ficheiro de gravação | confirmação | UC10 |

### 6.2 SSD-01 — Visualizar, filtrar e consultar tráfego (UC01, UC02, UC03)

O Observador abre o mapa, recebe o tráfego, filtra e pede o detalhe de uma aeronave; o tráfego repete-se enquanto o separador está visível.

&#91;embedded content: SSD-01 · 3 operações, 1 ciclo repetido e 2 fluxos opcionais\]

O pedido de tráfego repete-se enquanto o separador está visível; o detalhe só é pedido quando o Observador seleciona uma aeronave.

### 6.3 SSD-02 — Gravar snapshot (UC06)

O Temporizador dispara a gravação e o Sistema guarda o snapshot ou regista a falha.

&#91;embedded content: SSD-02 · 1 operação, 2 desfechos\]

### 6.4 SSD-03 — Analisar cobertura rádio (UC08)

O Analista importa os snapshots, calcula a cobertura e exporta as figuras.

&#91;embedded content: SSD-03 · 3 operações em sequência\]

### 6.5 SSD-04 — Demonstração offline (UC10)

O Apresentador inicia o replay e o Observador usa o mapa sem rede.

&#91;embedded content: SSD-04 · 1 preparação e 2 operações do Observador\]

### 6.6 Contratos de operação

| Operação | Pré-condições | Pós-condições |
| :-- | :-- | :-- |
| `obterTráfego(filtros)` | O recetor ou uma gravação está configurado; os filtros são válidos | É devolvida a lista de aeronaves que cumprem os filtros, com a idade dos dados; a lista é vazia se nenhuma cumprir; o estado do sistema não se altera |
| `obterDetalhe(hex)` | O hex existe no tráfego atual ou na base de dados | A informação de enriquecimento obtida fica na cache; é devolvido o detalhe com a fonte de cada campo; os campos indisponíveis ficam “desconhecido” |
| `gravarSnapshot()` | O Cron Trigger disparou e o R2 está acessível | É criado um objeto no R2, com chave pela data e hora UTC, com o JSON recebido; se a fonte falhar, nenhum objeto é criado e a falha é registada |
| `importarSnapshots(período)` | Há acesso ao R2 | Os snapshots em falta passam a posições com `source = rx_dee`; os já importados não se duplicam |
| `calcularCobertura(parâmetros)` | Existem posições `rx_dee` no período e as coordenadas do recetor estão definidas | É criada uma análise com um setor de cobertura por setor e banda; setores com menos amostras do que o mínimo ficam “dados insuficientes”; posições sem coordenadas ou altitude são descartadas e contadas |

## 7. Arquitetura e diagramas de desenho

### 7.1 Componentes e implantação

| Componente | Tecnologia | Responsabilidade |
| :-- | :-- | :-- |
| Ingestor local | Python, `asyncio`, `httpx` | Recolhe o `aircraft.json`, valida, deduplica e grava |
| Base de dados local | SQLite em WAL | `aircraft`, `positions`, `routes_cache`, `aircraft_media`, `receiver` |
| Servidor local | FastAPI, Uvicorn | API REST, frontend web, tiles MBTiles e modo replay |
| Site web | MapLibre GL JS | Mapa, filtros, detalhe e pesquisa |
| App Android | Kotlin, Compose, MapLibre Native, Room | Casos de uso do Observador, com o GPS do telemóvel |
| Cloudflare Pages | Ficheiros estáticos | Serve o site |
| Cloudflare Worker | JavaScript | API fina com cache de 2–5 s e gravador por cron |
| Cloudflare R2 | Armazenamento de objetos | Um snapshot por minuto |
| Cloudflare D1 | SQL | Cache de rotas e fotos |
| Pipeline de análise | Python | Importação, geometria, agregação por setor e gráficos |
| Recetor dump1090 | Servidor do professor | Fonte do `aircraft.json` |
| Serviços externos | adsbdb, Planespotters, aviationweather.gov, OpenFreeMap | Rotas, fotos, meteorologia e mapa base |

O diagrama mostra onde corre cada componente e como comunicam.

&#91;embedded content: implantação · 4 zonas, 12 nós\]

### 7.2 Diagramas de sequência de desenho

Os diagramas mostram a colaboração interna entre componentes, ao contrário dos SSD, que veem o Sistema como caixa preta.

**SD-01 — Tráfego em direto através do Worker (UC01)**

O cliente pede o tráfego ao Worker, que serve da cache ou vai buscar à fonte.

&#91;embedded content: SD-01 · 4 participantes, cache válida ou expirada\]

**SD-02 — Detalhe de aeronave com cache (UC03, UC12)**

O Worker consulta a cache no D1 e só pergunta aos serviços externos se faltar um dado.

&#91;embedded content: SD-02 · 5 participantes, 1 fluxo opcional\]

**SD-03 — Gravação na cloud (UC06)**

O Cron Trigger aciona o Worker, que grava o snapshot no R2.

&#91;embedded content: SD-03 · 4 participantes, 2 desfechos\]

**SD-04 — Ingestão local (UC07)**

O ingestor recolhe, valida e grava, com backoff quando a fonte falha.

&#91;embedded content: SD-04 · 4 participantes, 2 desfechos\]

**SD-05 — Pipeline de análise de cobertura (UC08, UC09)**

A análise importa do R2, calcula a geometria, agrega por setor e gera os gráficos.

&#91;embedded content: SD-05 · 4 participantes, 1 fluxo opcional\]

### 7.3 Diagrama de classes de desenho

Classes principais do núcleo local em Python e as suas dependências.

&#91;embedded content: classes de desenho · 9 classes, o Repositório em destaque\]

### 7.4 Decisões de desenho

- **Adaptador de fonte.** Cada fonte (dump1090 e, mais tarde, as comunitárias) tem um adaptador que converte para o modelo interno; acrescentar uma fonte não altera o resto.
- **Repositório.** O acesso ao SQLite fica atrás de funções de repositório, para a API e a análise não espalharem SQL.
- **Cache-aside no enriquecimento.** Consulta-se primeiro a cache e só depois o serviço externo; o resultado, incluindo as respostas negativas, é guardado.
- **Backoff exponencial com jitter** nas falhas da fonte, com teto de 30 s.
- **Filtros no servidor.** Os clientes são finos e partilham o contrato OpenAPI.
- **Worker fino.** Sem parsing pesado, por causa do limite de CPU por pedido do plano gratuito.

## 8. Rastreabilidade

| Requisitos | Casos de uso | Fase do plano | Verificação |
| :-- | :-- | :-- | :-- |
| F-01, F-02, R-01, R-04, P-05 | UC07 | 1 | 24 h de gravação; testes com JSON incompleto e fonte em baixo |
| F-10, R-02 | UC06 | 1 e 8 | Contagem dos objetos no R2 ao fim de 48 h |
| F-03, IF-02 | UC03, UC12 | 2 | Taxa de resolução de cada campo |
| F-05, F-07, P-01, S-03 | UC02, UC04 | 2 | Testes dos filtros; p95 abaixo de 50 ms; OpenAPI em `/docs` |
| F-04, F-06, U-01 a U-04, P-02, P-04 | UC01, UC03 | 3 e 8 | Teste em computador e telemóvel; medição da idade dos dados |
| F-11, R-03 | UC10 | 4 | Demo completa sem rede |
| F-08, C-02 | UC01 a UC05 | 5 | APK em emulador e em dispositivo real |
| F-09, S-04, PH-01 | UC08, UC09 | 6 | Testes da geometria; gráficos com N por setor |
| P-03, C-03, L-01 a L-03 | UC01, UC06 | 0 e 8 | Consumo da quota; termos verificados; autorização escrita |
| S-01, S-02, S-05, C-01, I-01 | todos | todas | `ruff` e `mypy`; instalação em máquina limpa |
| F-12, F-13 (opcionais) | UC11 | 9 | Só se sobrar tempo |
