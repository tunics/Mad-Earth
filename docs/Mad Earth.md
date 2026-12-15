# MAD EARTH

**Manage a racing team in the Mad Earth Grand Prix, the most brutal reality show in the galaxy.**

A humanidade criou a inteligência artificial e declarou guerra às próprias máquinas. Ao recorrer ao seu arsenal nuclear, perdeu 80% da população. Enquanto isso, os sintéticos partiram em busca de conhecimento e encontraram outras civilizações. Juntos, criaram reality shows para canalizar o ímpeto humano e preservar o que restava da espécie com uma mortalidade sustentável. Com bilhões de espectadores, negociar humanos virou um grande negócio.

O maior espetáculo do universo é o **Mad Earth Grand Prix**, uma competição de corridas armadas onde pilotos humanos são lançados em corridas mortais para divertir seus proprietários alienígenas.

Em **MAD EARTH**, você não joga como um humano. Você é um empresário alienígena responsável por administrar uma equipe de corrida. Compre e venda pilotos, recrute engenheiros, desenvolva veículos cada vez mais mortais e conquiste a audiência do maior reality show já criado.

Cada humano possui habilidades, traços de personalidade e potencial únicos. Alguns podem se tornar lendas admiradas por toda a galáxia. Outros podem render fortunas no mercado de transferências. E alguns serão lembrados apenas por suas mortes espetaculares transmitidas ao vivo para bilhões de espectadores.

A forma como você administra sua equipe também influencia o destino dos seus humanos. Você pode tratá-los como recursos descartáveis em busca de lucro rápido ou investir em treinamento, conforto e segurança para criar verdadeiras celebridades. Em um sistema construído sobre exploração, até mesmo uma vida relativamente boa ainda depende da vontade do seu proprietário.

Gerencie recursos, negocie contratos, atraia patrocinadores e tome decisões difíceis em um mercado onde vidas humanas são apenas mais um ativo.

No Mad Earth Grand Prix, fama vale mais que talento.

Audiência vale mais que vitórias.

E lucro vale mais que vidas.

---

## Regras Oficiais do Mad Earth Grand Prix (Comissão Galáctica)

Estas regras definem a identidade mecânica do jogo e unem narrativa com gameplay:

1. **Pilotagem 100% Humana (Proibição de Controle Direto)**
   - É estritamente proibido interferir diretamente na direção, aceleração ou freios do veículo.
   - O humano pilota sozinho na pista, guiado exclusivamente por seus atributos e por sua personalidade.
   - Não existe controle contínuo de ritmo (`Conservar / Normal / Forçar`) para não diluir a personalidade do piloto nem gerar microgerenciamento artificial.

2. **Link Remoto de Armamento (Camarote Alienígena)**
   - O proprietário alienígena tem permissão oficial para operar o **gatilho remoto das armas** do seu veículo durante a corrida (disparar Metralhadora, lançar Míssil ou soltar Mina no momento que julgar melhor).
   - O jogador pode alternar a qualquer momento entre **Controle Remoto de Armas**, **Fogo Automático (IA)** ou **Modo Espectador** (apenas observar a corrida).

3. **Sem Pit Stop — Sponsor Drops (Estilo Jogos Vorazes)**
   - Não há paradas nos boxes nem kits de reparo durante a corrida: a pista existe para matar, e quem sobrevive até a bandeirada merece o título. *(Eventual reparo só será cogitado se testes de temporada provarem desbalanço extremo.)*
   - Em contrapartida, humanos com alta **Fama, Carisma e Audiência** podem receber **Sponsor Drops** aleatórios enviados via drone/cápsula pelos fãs e patrocinadores galácticos, reabastecendo armamentos (**Míssil**, **Minas** ou **Balas**) no meio da corrida.

4. **Destroços Permanentes na Pista**
   - Quando um humano é eliminado, a carcaça destruída e fumegante do carro permanece fisicamente no asfalto até o fim da prova, tornando-se um obstáculo real que obriga os sobreviventes a desviar nas voltas seguintes.

5. **Intervenções Pontuais de Camarote (Previsto para Fases 2/3)**
   - Em vez de ordens contínuas de ritmo, o dono poderá usar estímulos pontuais limitados por corrida (ex.: *Injeção de Adrenalina / Choque Neural*), que interagem de forma imprevisível com a personalidade do piloto (um *Destemido* acelera no limite; um *Medroso* entra em pânico e pode errar a próxima curva).

---

## Formato do Grid, Equipes e Temporada

- **Grid padrão:** **12 carros** por corrida.
- **Escalabilidade de testes:** a engine suporta grids maiores (**16, 20, 24+ carros**) para testes de caos, mortalidade e performance nas Fases 1 e 2.
- **Estrutura de Equipes (10 Equipes Fixas = 10 Níveis de Dificuldade):**
  - Elenco fixo de **10 equipes controladas por magnatas alienígenas caricatos** (inspirado em *Rock n' Roll Racing* — você escolhe 1 e os outros 9 viram seus rivais). Veja a lista completa em [[Equipes e Aliens]].
  - **Grid oficial de 12 carros:** **2 equipes Tubarões** começam com **2 carros cada** (`4 carros`) e **8 equipes Desafiantes** começam com **1 carro cada** (`8 carros`).
  - Cada equipe registra **Pontos de Equipe**, **Fama da Equipe** e **Audiência Acumulada**.
  - **Mercado de humanos na pós-temporada** — na carreira, quando um piloto morre, a equipe pode escalar um reserva ou mecânico que já esteja no elenco. O mercado reabre na **janela de pós-temporada**. No simulador de temporada, os assentos ficam vazios, o grid encolhe após cada morte e o campeonato termina mais cedo se restar menos de dois pilotos vivos antes da última etapa.
  - Na Fase 3 (Manager), as 10 equipes formam uma **escada de 10 níveis de dificuldade** (do império bilionário de 2 carros até o ralé sem dinheiro tentando crescer do zero e desbloquear um 2º carro).
- **Temporada padrão:** **8 corridas**, com **4 a 6 voltas** por corrida (calibrável no Hub/Laboratório).

---

## Estatísticas do Campeonato

Ao final de cada campeonato, o evento registra:

- quantidade de sobreviventes;
- quantidade de mortos;
- taxa de sobrevivência;
- taxa de mortalidade;
- classificação individual de pilotos e classificação de equipes;
- memorial dos campeões e celebridades mortas em transmissão.

As taxas consideram todos os humanos que participaram do campeonato. A soma da taxa de sobrevivência com a taxa de mortalidade é sempre 100%.

---

## Plataforma e Roadmap de Desenvolvimento

- **Plataforma:** Web (**TypeScript + React + Three.js em câmera 3D Isométrica**).
- **Arquitetura:** Motor de simulação determinístico 100% desacoplado da renderização 3D e da interface.

### Fase 1 — Engine de Corrida 3D, Física e IA
Validar a diversão, a legibilidade e a dinâmica na pista antes de qualquer meta-jogo:
- Pista 3D isométrica gerada por spline autoral (começando pelo circuito *Paris 2077*).
- Carros 3D estilizados com física de curva, frenagem, drift, óleo, sujeira nos pneus e desvios.
- IA orientada por atributos e personalidades (11 traços visíveis no comportamento de pista).
- Combate espacial real (Metralhadora, Míssil, Mina), destroços permanentes e Sponsor Drops de armas.
- Controles de câmera, velocidade (`1x / 2x / 4x / Pause`), Modo Espectador e Modo Camarote (gatilho remoto de armas), além de seletor de tamanho de grid (`12 / 16 / 20 / 24`).

### Fase 2 — Simulador de Temporada e Calibração
Validar a curva de uma temporada inteira usando a engine real:
- Múltiplas pistas 3D com perfis diferentes (rápida, travada, traiçoeira).
- Temporada completa de 8 corridas (assistir ao vivo ou simular rápido).
- Evolução de pilotos, traços temporários, perks de sobrevivência, pontos/fama de equipes, títulos e memorial.
- Calibração fina de mortalidade, frequência de armas, Sponsor Drops e desempenho em grids maiores.

### Fase 3 — Camada Manager Completa
Construir o gerenciamento completo sobre uma engine já afiada:
- Mercado de humanos (compra, venda, leilões, olheiros e valorização por fama).
- Compra, manutenção e upgrades de carros com trade-offs reais.
- Instalações da equipe (conforto vs. exploração) e contratação de engenheiros.
- Patrocinadores alienígenas com metas sádicas, finanças, múltiplos carros por equipe e eventos narrativos (incluindo micro-boosts de Sorte).

---

## Documentação de Referência

- [[Lore e Introdução narrativa do jogo]] — Cânone do universo e roteiro da introdução.
- [[Equipes e Aliens]] — As 10 equipes alienígenas fixas (10 níveis de dificuldade, 2×2 + 8×1 = 12 carros), cores, referências e regras de rivalidade.
- [[Os humanos]] — Atributos, traços permanentes/temporários, comportamento de IA na pista, perks, pontuação e títulos.
- [[Skills do mundo]] — Separação entre Piloto, Carro (com arquétipos iniciais) e sistemas da Fase 3 (Upgrades, Engenheiros, Instalações e Patrocínios).
- [[MOTOR_DE_CORRIDA]] — Especificação técnica da engine Web 3D Isométrica, física, combate espacial, destroços, Sponsor Drops e fórmula de audiência.

Afinal...

**It's only humans after all.**
