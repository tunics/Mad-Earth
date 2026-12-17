# A3b • Motores procedurais na corrida ao vivo

**A3b implementada localmente em 17/12/2026 na branch `feat/fase-4-visual-corrida`.**

## Como testar

Abra `game/jogar.bat` após o build. Entre em **Sandbox & Lab → Corrida Avulsa 3D** e clique num piloto da classificação. O painel mostra modelo, marcha e RPM. No grid avulso de 12, compare NKD (SP), ORN (Mira) e HAM (Muricoca). Clique em Geral ou arraste a câmera para ouvir o pelotão. Desligar só a música facilita ouvir as reduções e os alívios.

| Showcar | Motor de fábrica | Máxima base | Aderência | Preço |
|---|---|---:|---:|---:|
| SP Sem Piedade | I6 turbo | 287 km/h | 1,025 | ₵1.750 |
| Mira X9 | Rotativo aspirado | 293 km/h | 0,995 | ₵1.750 |

Os dois partem do arquétipo Showcar. Os ajustes de ±3 km/h e ∓0,015 de aderência são provisórios para comparar reta e curva. O catch-up e a lógica de atribuição de pilotos foram preservados. As medidas prévias nas seções 1 e 2 registram a base anterior à diferenciação.

A loja vende modelos e pacotes. `game/src/sim/carCatalog.ts` resolve as peças sonoras e a ficha do modelo. Os encaixes 3D seguem os níveis de 0 a 3. O adaptador de presets v1 é uma função de desenvolvimento. A loja de peças individuais e a importação pela interface ainda não estão disponíveis.

### Verificações realizadas

- No diretório `game`, execute `node scripts/test-motors.cjs` para validar compra, migração, IA, bônus único, 20 montagens, processamento em 44,1 e 48 kHz e equivalência dos resultados com e sem telemetria. As comparações usam Paris e Atacama, sementes 42, 123 e 2026, grids de 12 e 24 carros.
- O build de produção passou com `npm run build -- --configLoader runner`. O carregador padrão do Vite tentou ler um diretório pai sem permissão neste ambiente.
- No navegador, foram testados compra dos dois Showcars na concessionária inicial, corrida em Paris, foco nos cinco modelos, pausa, mudo dos efeitos, 2× e 4×, arraste da câmera e reinício. A audição conjunta com música, armas e vozes ainda requer calibração. Falta medir desempenho em computadores mais lentos.
- Comparação direta em memória do núcleo do Lab com o módulo do jogo usando controles e ruído idênticos. As 48.000 amostras por preset e taxa coincidiram nos seis presets em 44,1 e 48 kHz. O sinal final depende dos comandos, filtros e volumes da corrida.

## Referência do plano original

Complemento da seção 4 do [plano de áudio](<Plano - Audio, Dublagem e i18n (Corrida Ao Vivo).md>). Base analisada em [Mad Earth 6a0f02e](https://github.com/tunics/Mad-Earth/tree/6a0f02eb5adaeb9379147ff9e752d8af3d82b032) e [Engine Lab 9612b1c](https://github.com/tunics/ChatGpt/blob/9612b1c74b27de22f1dfc350950e82ff2cd11e7f/MadEarth-Engine-Lab.html).

**Objetivo de escuta.** Reconhecer o carro ao trocar de câmera, ouvir o piloto aliviar antes da curva e perceber a preparação instalada ao retomar a aceleração. O primeiro teste em pista será uma Muricoca seguida em Paris. A primeira comparação de upgrades será um Devil Berlinda aspirado contra o mesmo carro com compressor.

## 1. O que existe e onde intervir

Os caminhos de código abaixo partem de `game/src/`.

| Camada | Situação observada | Decisão proposta |
|---|---|---|
| Base física | `sim/data.ts` define quatro arquétipos com máximas nominais de 289 a 298 km/h. | Preservar massa, grip, aceleração, dano, munição e ritmo da prova. |
| Garagem | `GarageCar` em `sim/careerTypes.ts` guarda ID, arquétipo, condição e sete melhorias de 0 a 3. Falta modelo persistente. | Gravar o modelo na unidade comprada, inclusive nas equipes da IA. Troca de piloto ou reconstrução preserva o modelo. |
| Carreira | `createGarageCar`, `computeCarOverride` e `buildCareerRaceConfig` em `sim/careerEngine.ts` cuidam da criação, dos bônus e da inscrição. | Manter o cálculo dos bônus em um único lugar. Enviar a configuração do carro inscrito junto à inscrição. |
| Grid | `sim/raceEngine.ts` classifica os pilotos, aplica `carOverrides` e cria `RacerState.car`. | Resolver a identidade antes da classificação. Usar a ficha final já calculada como referência de velocidade. |
| Carro 3D | `renderer/assets/CarKitLoader.ts` decide modelo e peças. Os dois showcar podem depender da equipe e do número da vaga. O nível de motor já troca capô, escapamentos e emissores. | O carregador recebe a montagem pronta. Tirar dele a escolha do modelo. Manter encaixes e particularidades do caminhão. |
| Áudio | `audio/sfxEngine.ts` estima quatro marchas pela velocidade. O projeto não traz os loops individuais de motor. Hoje entram os osciladores. | Substituir primeiro a fonte do carro seguido. Preservar roteamento, rivais, pneus, ambiente e combate. |
| Imagem | `renderer/RaceScene.ts` produz labaredas com sorteios e fumaça diesel sob carga. | Sincronizar estouros e labaredas por evento. Conservar a fumaça diesel como efeito próprio. |

**Divergências encontradas na análise inicial.** O plano original agrupa Mira X9 com o Interceptor. O código o trata como showcar junto com SP Sem Piedade. O plano pede 45 m para vizinhos e o código usa 58 m. Conservar 58 m no primeiro teste para comparar só a mudança de motor. Atualizar também `game/public/audio/sfx/README.txt` quando a síntese passar a ser a fonte principal.

## 2. O que a telemetria de Paris mostrou

Três corridas rápidas completas em memória com `createRaceController`, pista `paris-2077`, 24 carros, 3 voltas, sementes 42, 123 e 2026, passo de 1/60 s. Duração simulada de 143,87 s, 141,25 s e 140,27 s. Amostras por carro vivo que ainda não terminou. Medições de telemetria, sem renderização nem reprodução de áudio.

| Arquétipo | Máxima da ficha base | Pico observado |
|---|---:|---:|
| Padrão | 292 km/h | 285,7 km/h |
| Interceptor | 298 km/h | 292,4 km/h |
| Tanque | 289 km/h | 275,4 km/h |
| Showcar | 290 km/h | 281,6 km/h |

- O Tanque passou **46,3%** das amostras acima dos 142 km/h do diesel do Lab, medidos por `speedMps × 3,6`. Manter o corte de 3.000 rpm e adaptar o escalonamento à ficha do caminhão. Copiar a velocidade máxima da demonstração faria o motor saturar boa parte da volta.
- Nos 72 participantes somados, o acelerador cruzou de mais de 42% para menos de 27% em um passo **13.043 vezes**. Em 6.799 delas, o cruzamento anterior do mesmo carro tinha ocorrido há menos de 250 ms. São candidatos a alívio, não disparos de válvula.
- Ensaio com suavização exponencial de 100 ms e rearme somente acima de 42% deu **3.701** alívios, dos quais **164** tão próximos. Usar como ponto de partida e exigir pressão acumulada. Conferir de ouvido se a resposta segue ágil.
- Em um ensaio separado, projetar a velocidade no eixo do carro e reaproveitar os limiares do Lab com acelerador filtrado gerou 5.831 trocas virtuais. Aumentar o bloqueio e mudar a regra de redução elevou o total para 7.295. Descartar essa segunda calibração por enquanto. Medir também inversões de marcha em sequência e tempo no limitador antes de escolher a curva final.

### Teste adicional de catch-up e vácuo

Repeti as três sementes em Paris e Atacama com as mesmas opções, observando a velocidade longitudinal no momento em que a IA gera seus comandos. O Interceptor chegou a **328,0 km/h em Atacama** com ficha de 298 km/h. Houve 4.145 amostras acima da máxima nominal entre 393.938 amostras com velocidade longitudinal positiva nessa pista. Em Paris foram zero em 509.462. Paris sozinha não testa o limite superior.

Em Atacama um Showcar passou de 287,82 a 288,71 km/h em um passo. O multiplicador combinado caiu de 1,113 para 1,012. Dividir a velocidade pelo multiplicador faria a entrada do áudio saltar de 258,59 para 285,23 km/h em 1/60 s. Isso é uma comparação calculada sobre a telemetria, sem som integrado. Manter uma referência fixa por inscrição.

## 3. Montagem modular mínima

**Identidade.** O arquétipo define o equilíbrio do jogo. O modelo define a carroceria e o motor de fábrica. A unidade da garagem guarda o que foi instalado. A inscrição congela essas decisões para aquela prova. O piloto fornece os comandos da IA.

1. Criar um catálogo puro em `sim/carCatalog.ts`, sem Three.js, React ou Web Audio. Cada `CarModelId` aponta para arquétipo compatível, perfil de fábrica e receita dos quatro níveis. Centralizar as sete chaves já existentes de `UpgradeKey` para evitar divergência com `CarVisualUpgrades`.
2. Atribuir `modelId` em `createGarageCar`. Na migração em `sim/saveStorage.ts`, preservar IDs válidos e preencher faltantes por regra estável de equipe e ID da unidade. Manter preferências existentes e garantir representação dos dois showcar. Nunca consumir o gerador aleatório da corrida. Validar carregamento local e importação de JSON duas vezes.
3. Na corrida rápida e na temporada, respeitar modelo explícito compatível. Caso falte, resolver pela inscrição original antes de ordenar o grid. Os níveis de vitrine hoje inventados pelo carregador podem mudar visual e timbre, com efeitos físicos restritos aos bônus reais de cada modo. Não conceder potência gratuita.
4. Expor uma montagem somente para leitura por participante, por exemplo `racer.build`, com identidade, níveis, perfil do motor e origem dos níveis. Manter `racer.car` como ficha física final. Fazer som e imagem lerem a mesma montagem mesmo se o GLB demorar ou falhar.
5. Persistir modelo e níveis atuais. Definir já os encaixes e IDs de peças, com substituições opcionais vazias. Derivar a montagem em vez de duplicar a lista de peças geradas no save. RPM, pressão, marcha, filtros e buffers vivem só na prova.

### Compra por modelo e estratégia por arquétipo

| Arquétipo | Escolha na loja | Preço inicial por unidade |
|---|---|---:|
| Padrão | Devil Berlinda | ₵1.200 |
| Interceptor | Shark Cheveras | ₵1.550 |
| Showcar | SP Sem Piedade ou Mira X9, com seleção explícita | ₵1.750 |
| Tanque | Muricoca | ₵2.050 |

- **Jogador.** Usar o mesmo catálogo em `OpeningAndMarketView.tsx` e `CareerHub.tsx`. Mostrar modelo, arquétipo, motor e ficha. Encaminhar `modelId` até `buyGarageCar` via `App.tsx`. Derivar arquétipo e preço do catálogo. Validar ID, caixa e vaga antes de debitar. Preservar o mecânico gratuito da primeira compra. Exibir o modelo na garagem, extrato e inscrição.
- **IA.** Manter preferência de equipe por arquétipo, restrições de caixa e compra emergencial. Só depois escolher um modelo compatível por regra estável de equipe e unidade. Dois modelos Showcar não devem dobrar a frequência de compra da categoria. Preço, venda, reparo, patrocínio e apostas continuam por arquétipo nesta etapa.
- **Saves antigos.** Uma unidade Showcar sem modelo persistido não tem histórico confiável da carroceria. Atribuir uma vez pela regra estável e permitir uma escolha gratuita entre SP e Mira para essa unidade legada do jogador. Guardar a decisão no mesmo ID, sem refazer compra ou perder melhorias.
- **Afinidade dos pilotos.** Hoje `optimizeAiRoster` reserva o mecânico e ordena os pilotos por PP e fama, preenchendo os carros na ordem da lista. Planejar separadamente a afinidade por arquétipo. Primeiro manter os titulares e comparar as duas distribuições possíveis quando houver dois carros. Exemplos de critérios a testar são curvas e precisão no Interceptor, ataque e sobrevivência no Tanque, carisma e perfil Showman no Showcar e versatilidade no Padrão. Empates preservam a ordem atual. Medir mudanças em temporadas antes de ativar. Nenhum bônus físico novo nesta fase.

### Peças e níveis atuais

Cada peça terá ID, encaixe, compatibilidade e efeitos visuais e sonoros opcionais. Começar com bloco, sobrealimentação, admissão, comando, escape, válvula e anti-lag. As outras seis categorias de melhoria mantêm seus níveis e regras. Expandir seus encaixes quando forem necessárias peças avulsas.

**Ordem de resolução.** Aplicar a configuração de fábrica, a receita completa do nível e depois as substituições explícitas compatíveis. Validar o conjunto final, inclusive turbo exigido para flutter ou anti-lag. Um escape comprado separadamente no futuro deve sobreviver à troca de nível se continuar compatível. Se ficar incompatível, informar antes da compra e evitar perda silenciosa da peça.

**Exemplo.** No Devil N3, a receita seleciona compressor mecânico, capô e escape correspondentes. O áudio recebe o perfil V8 Super e o renderizador recebe os encaixes. A física recebe o bônus N3 uma única vez. Quando peças passarem a dar desempenho, migrar os efeitos da categoria correspondente para as peças e retirar o bônus equivalente do pacote.

### Direção sonora para a primeira audição

São propostas de preparação fictícia a partir dos seis presets do Lab. A distribuição pode mudar depois do teste cego.

| Modelo | Base sugerida | Corte | Evolução audível |
|---|---|---:|---|
| Devil Berlinda | V8 aspirado | 6.500 rpm | Grave irregular, escape mais aberto e V8 Super no nível 3 |
| Shark Cheveras | I4 turbo | 8.000 rpm | Turbina pequena responsiva, depois mais pressão e alívio marcado |
| Muricoca | I6 diesel turbo | 3.000 rpm | Batida grave, troca mais lenta e assobio sob carga, sem pipoco de gasolina |
| SP Sem Piedade | I6 turbo | 8.000 rpm | Seis em linha mais liso, biturbo no topo e anti-lag dosado |
| Mira X9 | Rotativo 2R | 9.000 rpm | Giro agudo contínuo e flutter apenas nas preparações com turbo |

**Receita inicial do Devil.** N0 usa o V8 aspirado do Lab como referência. N1 muda admissão e resposta do escape. N2 abre o escape e acentua o comando. N3 traz o compressor mecânico do V8 Super. Comparar com volumes percebidos próximos. Se o nível 3 só parecer melhor por estar mais alto, recalibrar.

**Economia.** Manter o ID `engine`, os custos de 800 / 1.550 / 2.600 e os efeitos por nível de +7 km/h, +1,0 m/s² e −0,6 de defesa antes do desconto do mecânico. Propor “Preparação de motor” no lugar de “Turbo Sobrecarregado” quando os perfis entrarem, com tradução nos dois idiomas. O ganho físico continua vindo de `computeCarOverride`. Evitar reaplicar força, arrasto ou a penalidade no sintetizador.

## 4. Levar o som aprovado para a corrida

### Preservar a assinatura do Lab

Extrair `Motor.set` e `Motor.run` para um módulo local testável. Conservar pulsos de combustão, ressonâncias, atraso do escape, irregularidade do V8, diesel, rotativo, admissão, comando, turbinas, compressor, válvula e transientes. Separar o cálculo de pressão e os disparos de `step()` da demonstração de velocidade, teclado, painel, gravação e exportação. Não depender do GitHub em tempo de execução.

Converter o JSON v1 do Lab em um perfil tipado de desenvolvimento. A ordem atual é base, turbo, válvula, escape, compressor, comando, admissão e anti-lag. Validar os oito campos e `fx`. Traduzir índices para nomes ao importar. Assim o Lab continua servindo de bancada para timbres novos. Usar os valores iniciais do Lab de 32% de volume e 120% de efeitos como referência de escuta, recalibrando o nível dentro do mixer.

### Velocidade de pista e velocidade virtual do motor

**Uma única física.** A velocidade de pista continua comandando posição, HUD, IA, colisões e classificação. A velocidade virtual é uma conversão para o câmbio sonoro, calculada a partir do movimento observado. Não acumula aceleração própria e nunca retorna à física. O acelerador controla carga, timbre e pressão.

Em `driverAI.ts`, a recuperação pode acrescentar 24%, o líder isolado pode perder 10,5%, o vácuo acrescenta 10% e a adrenalina 14% ao multiplicador combinado. `physics2d.ts` usa esse valor na máxima, aceleração e assistência de aderência. São ajustes de cálculo, sem garantia de ganho idêntico na velocidade atingida. Conservar as regras. Nunca usar esse multiplicador diretamente no RPM, na pressão ou como gatilho de troca.

1. Fixar a referência de pista na largada com `racer.car.topSpeedKmh` após os upgrades. Não recalcular a escala com danos, fadiga, vácuo ou posição no pelotão.
2. Em marcha à frente, dividir a velocidade longitudinal em km/h pela referência de pista. O resultado é a fração de velocidade usada pelo câmbio. Em ré e durante rodopios, usar tratamento próprio.
3. Como hipótese de teste, manter a fração linear até 90%. Acima disso, para excesso `x = fração − 0,90`, testar `0,90 + 0,10 × x / (0,10 + x)`, com teto normal em 0,98. Aplicar a compressão só no alto da última marcha. Comparar com um simples alongamento da sexta. Reservar o corte para transientes intencionais.
4. Multiplicar a fração tratada pela máxima do perfil do Lab caso o adaptador precise de km/h virtuais. Na Muricoca, 144,5 km/h na pista equivalem a 71 km/h na escala diesel. Usar essa mesma escala nas marchas. O caminho simplificado usa diretamente a fração tratada, sem converter duas vezes.

**Critério de escuta.** Entrada ou saída do vácuo com a mesma velocidade, marcha e carga mantém o tom. Se o carro realmente acelerar, o giro sobe com ele. Nenhum assobio de turbo deve surgir em motor aspirado por causa do catch-up.

### Alimentar o som com a IA

- Em `App.tsx`, avançar a telemetria leve dos participantes após cada `ctrl.step` da corrida ao vivo. Chave por corrida e ID do participante, independente do slot de áudio. Consumir os eventos breves uma vez e interpolar parâmetros contínuos. Hoje o SFX é atualizado a cada 50 ms, intervalo que pode esconder uma troca curta. Manter tiros e outros efeitos no fluxo atual.
- Calcular a velocidade longitudinal com `vx × sen(heading) + vz × cos(heading)`. Separar ré, derrapagem e rodopio. Usar `throttleInput`, `brakeInput`, `handbrake`, `slipAngle`, `reverseTimer` e `spinTimer`. Preservar o som de pneu existente. Evitar reduções em cascata quando o carro atravessar a pista de lado.
- Simular seis marchas sonoras com limites iniciais de 22%, 37%, 54%, 71%, 86% e 100% da escala virtual. Usar marcha lenta e corte próprios do perfil, inércia de RPM, queda de carga nas trocas e limiares distintos de subida e redução. Ensaiar os 195 ms de troca do Lab e 340 ms no diesel. Nunca acelerar o som para compensar o modo 4×.
- Gerar alívio apenas com turbo pressurizado. Controlar repetições e descartar eventos antigos ao mudar câmera. Compartilhar o evento de estouro elegível com os emissores do escapamento em `RaceScene`. Nenhum efeito deve depender do botão de som para aparecer.

### Integrar ao mixer

Usar o `AudioContext` atual com `AudioWorklet` e saída pelo canal `engines`. Carregar uma vez por contexto, com caminho compatível com a base relativa do Vite. Evitar alocações no processamento por amostra. Se o módulo não carregar, continuar com o som anterior. Garantir uma única fonte principal por slot, sem duplicar o ganho nem abafar o turbo com o filtro do sintetizador antigo.

| Situação | Comportamento esperado |
|---|---|
| Acompanhamento | Uma voz completa no foco. Até três vizinhos com filtro, posição estéreo e até 30% cada. Começar com as vozes leves atuais e só sofisticar após medir o custo. |
| Mudança de foco | Fazer transição curta entre fontes. Entrar na marcha e rotação atuais. Não herdar pressão nem estouros do ocupante anterior. |
| Visão geral | Um ambiente de pelotão seguindo a média. Suspender o processamento pesado de fontes inaudíveis. |
| Replay a 0,35× | Manter o ambiente atenuado e a explosão em destaque. Respeitar a redução automática do mixer sem aplicá-la duas vezes. |
| Pausa, morte, chegada e saída | Suavizar a interrupção, preservar a prioridade de companheiro ou líder e limpar estados ao reiniciar. Testar retorno de aba e silêncio dos efeitos. |

## 5. Ordem de entrega e critérios de aprovação

| Etapa | Escopo de um incremento | Como aprovar |
|---|---|---|
| 1. Referência | Guardar puxadas e configurações dos seis presets. Registrar resultados das três sementes e custo atual de renderização. | Comparação repetível de áudio, desempenho e classificação. |
| 2a. Identidade e compras | Catálogo, lojas, IA, migração e inscrição. | Comprar SP e Mira separadamente nas duas lojas. Conferir débito, vagas, mecânico e persistência após troca de piloto, classificação, reconstrução e recarga. Comparar compras da IA por arquétipo antes e depois. |
| 2b. Peças | Resolver os pacotes atuais em peças por modelo. | Conferir cinco modelos × quatro níveis, combinações inválidas, repetição da migração e ausência de bônus duplicado. |
| 3. Bancada | Portar síntese e adaptador JSON. Testar o processador isolado no mixer com opção de voltar à versão anterior. | Comparar Lab e jogo com os mesmos parâmetros, em 44,1 e 48 kHz, sem cliques ou distorção. |
| 4. Primeiros testes | Muricoca em Paris e Interceptor em Atacama. | Ouvir largada, reta, curva, redução e retomada. Conferir recuperação, líder isolado, vácuo e adrenalina. Sem salto artificial de giro nem corte sustentado acima da máxima nominal. |
| 5. Upgrades | Devil N0/N3 na mesma sequência de telemetria, depois cinco modelos × quatro níveis. Integrar eventos de escapamento. | Identificar mudança de preparação pelo ouvido. Verificar que capô, saídas e timbre correspondem e que nenhum bônus entrou duas vezes. |
| 6. Grid e acabamento | 12 e 24 carros, câmeras, morte, replay, pausa, 1×/2×/4×, música, armas e voz de teste. | Sem cortes ou vozes órfãs em três corridas seguidas. Medir custo por quadro e falhas de áudio. Conferir o fallback e o build servido por `jogar.bat`. |

**Regressão obrigatória.** Repetir as sementes com e sem som, inclusive com mudança de foco. Comparar classificação, tempos, mortes, HP e munição na mesma entrada. Manter o processamento de áudio fora de `simulateRaceHeadless` e da sequência aleatória do jogo. Rodar a checagem TypeScript e o build de produção.

**Deixar para a garagem futura.** Compra individual de peças, troca de bloco entre modelos, desgaste específico de motor, relações de câmbio com impacto físico e rebalanceamento da IA. Liberar primeiro a corrida ao vivo de Paris e retomar A4 e A5 com espaço para a cabine e o rádio.
