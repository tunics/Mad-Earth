# Mecânicas dos Pilotos Humanos

Documento de referência para geração, evolução, traços de personalidade e comportamento de IA dos pilotos humanos nas Fases 1, 2 e 3.

---

## Atributos do Piloto

Cada atributo efetivo vai de **0 a 100**, combinando:

```text
atributo efetivo = clamp(atributo base + perfil permanente + perfil temporário + perks + micro-boosts, 0, 100)
```

### Categorias e Regras de Evolução

| Atributo | Categoria | Faixa Inicial | Evolui com XP? | Função Principal na Corrida / Mundo |
|---|---|---:|:---:|---|
| **Velocidade** | Corrida | 5–65 | Sim | Ritmo em retas e saída de curva |
| **Curvas** | Corrida | 5–65 | Sim | Limite de velocidade em curvas e controle de aderência |
| **Precisão** | Corrida | 5–65 | Sim | Manter o traçado ideal, menos erros de frenagem e melhor mira das armas |
| **Estamina** | Corrida | 5–65 | Sim | Reduz a perda gradual de atributos por fadiga ao longo das voltas |
| **Ataque** | Combate | 5–65 | Sim | Aumenta o dano das armas e o ímpeto ofensivo da IA |
| **Sobrevivência** | Combate | 5–65 | Sim | Percepção e reflexo para desviar de óleo, minas, destroços e tiros |
| **Carisma** | Economia | 0–70 | Sim | Atrai audiência, investidores e aumenta chance de *Sponsor Drops* |
| **Sorte** | Nato | 0–55 | **Não** | Chance de resistir a golpe letal com 1 HP e segurar derrapagens críticas |
| **Fama** | Dinâmico | 0–15 | **Não** | Seguidores galácticos; sobe organicamente por audiência, vitórias e kills |

### Regras Especiais de `Sorte` e `Fama`

- **`Sorte` é fixa de nascimento ("a vida é modo hard"):** o jogador nunca pode gastar pontos de evolução em Sorte. Ela só muda através de:
  - traços de personalidade (ex.: *Sortudo*, *Veterano*);
  - perks permanentes de sobrevivência (ex.: *A Sorte Estava do Meu Lado*);
  - **micro-boosts leves na Fase 3 (Manager):** pequenos eventos narrativos ou gestos permitidos pelo dono alienígena (ex.: um fã entrega um trevo de quatro folhas; o dono permite visita da família e o humano ganha um beijo de boa sorte antes da corrida — bônus leves/temporários de `+2` a `+5`).
- **`Fama` é orgânica:** não recebe pontos manuais de evolução. Sobe automaticamente conforme a audiência acumulada, vitórias, eliminações e sobrevivência dramática. Um humano é considerado **Piloto Famoso** quando atinge `Fama >= 35` ou `Audiência acumulada >= 700`.

### Campos Preparados para Fases 2 e 3 (Schema do Humano)

Mesmo que ainda não tenham interface completa na Fase 1, todo piloto já nasce com estrutura preparada para:
- `teamId` (equipe alienígena à qual pertence);
- `earnedTitle` (título/epíteto conquistado — nasce vazio `null`);
- `seasonsSurvived` (contador para aquisição natural de *Veterano* em temporadas contínuas);
- `perks` (lista de cicatrizes/perks permanentes adquiridos);
- `tempLuckBoost` (micro-boosts de sorte de eventos da Fase 3);
- `marketValue` (valor estimado de compra/venda na Fase 3).

---

## Nomes e Sistema de Títulos Merecidos

### Regra de Nascimento (Apenas 2 Nomes)
- Todo humano nasce apenas com **Nome + Sobrenome** (ex.: *Pietra Moreira*, *Nando Castro*, *Luna Nakamura*).
- **Nenhum novato nasce com apelido.** No *Mad Earth Grand Prix*, humanos começam como peças descartáveis sem fama — **um apelido/título precisa ser merecido na pista**.

### Conquista e Unicidade de Títulos (Fases 2 e 3)
Quando um piloto atinge um marco relevante na temporada ou carreira, o jogador pode **escolher um Título** entre opções da categoria desbloqueada (ex.: *Pietra "Osso Duro" Moreira*):
- **Regra de Unicidade:** cada título escolhido é **único no universo do save** — enquanto uma lenda estiver viva (ou imortalizada no Memorial), nenhum outro humano pode usar aquele mesmo título.
- **Valorização & Memorial:** um humano com título ganha destaque visual no grid, maior valor de mercado e registro eterno no Memorial caso morra em transmissão.

### Categorias e Catálogo Inicial de Títulos

| Categoria | Gatilho de Merecimento | Exemplos de Títulos Escolhíveis |
|---|---|---|
| **Glória / Campeão** | Vencer campeonato ou acumular 3+ vitórias | *O Supremo*, *Coroa de Ferro*, *Imbatível*, *Soberano*, *Lenda do Asfalto*, *Rei da Terra*, *Campeão de Sangue*, *A Estrela*, *Mito*, *Invicto*, *O Único*, *Trono de Sucata* |
| **Sobrevivente** | Sobreviver a 5+ corridas, sobreviver com `<= 15 HP` ou 2+ *Salvamentos por Sorte* | *Osso Duro*, *Imortal*, *Pé-de-Coelho*, *Carcaça Viva*, *Último Suspiro*, *Inquebrável*, *Cicatriz*, *O Resto*, *Barata Atômica*, *Sobrevivente*, *Milagre*, *Escapou do Inferno* |
| **Carnificina** | Maior Assassino, 3+ kills ou 2+ kills famosos | *Abutre*, *Açougueiro*, *Ceifador*, *Mão Pesada*, *Cova Rasa*, *Chacal*, *Navalha*, *Escorpião*, *Sangue Frio*, *Cão Louco*, *Bala Perdida*, *Matador de Estrelas* |
| **Espetáculo / Mídia** | Campeão de Audiência, virar *Showman* 2× ou bater recorde de drift | *Faísca*, *Neon*, *Rei da Fumaça*, *Fogo Frio*, *Trovao*, *Estrela Cadente*, *Holofote*, *Câmera Viva*, *Puro Caos*, *Showtime*, *Vórtice*, *Chiclete* |
| **Caos / Ironia da Pista** | Sobreviver após rodar 3+ vezes no óleo, bater em destroços ou sofrer múltiplos hits | *Capota*, *Zicado*, *Ferro Velho*, *Sucata*, *Pneu Careca*, *Bate-Estaca*, *Desastre*, *Azarado*, *Lata Amassada*, *Freio Quebrado*, *Graxa*, *Olho Torto* |

---

## Pontuação e Evolução

### Pontos de Evolução (XP do Piloto)

Usados para melhorar apenas os **7 atributos treináveis** quando o piloto sobrevive à corrida (limite máximo de **10 pontos por corrida**):

| Evento | Pontos de Evolução |
|---|---:|
| 1º Lugar | +5 |
| 2º Lugar | +3 |
| 3º Lugar | +2 |
| Sobreviveu à corrida | +1 |
| Sobreviveu com `<= 15 HP` | +2 adicionais |
| Assassinato (kill) | +1 por piloto eliminado |
| Assassinato de piloto famoso | +1 adicional *(total +2 pelo kill)* |

### Pontos do Campeonato (Piloto e Equipe)

Determinam tanto a classificação individual quanto a **Classificação de Equipes** da temporada:

| Evento | Pontos do Campeonato |
|---|---:|
| 1º Lugar | +10 |
| 2º Lugar | +6 |
| 3º Lugar | +4 |
| Sobreviveu à corrida | +2 |
| Assassinato (kill) | +1 |
| Assassinato de piloto famoso | +2 adicionais *(total +3 pelo kill)* |

- **Pontos de Equipe:** todos os pontos de campeonato e audiência obtidos por um piloto também somam para sua equipe. Se o humano morrer, os pontos e a fama da equipe **permanecem** na tabela.
- **Desempates do Campeonato:** 1) Kills, 2) Audiência acumulada, 3) Vitórias, 4) Pódios. *(No Mad Earth Grand Prix, sangue e espetáculo desempatam antes de troféu.)*
- **Bônus do Campeão:** o campeão vivo da temporada recebe `+200` de audiência como celebração final (valor moderado para não apagar o Campeão de Audiência).

### Títulos do Evento

- **Campeão do Campeonato:** sobrevivente com mais pontos de campeonato ao fim da temporada.
- **Equipe Campeã:** franquia alienígena com mais pontos de equipe somados na temporada.
- **Campeão Esportivo:** mais vitórias (desempate por pódios e kills); pode estar morto e permanece no memorial.
- **Campeão de Audiência:** maior audiência acumulada (vivo ou morto).
- **Maior Assassino:** mais kills (desempate por kills famosos e dano causado).

---

## Perks de Sobrevivência (Cicatrizes Permanentes)

Adquiridos automaticamente (uma única vez por piloto) ao realizar feitos marcantes durante uma corrida. Ficam exibidos no card do piloto como marca de carreira.

### A Sorte Estava do Meu Lado
- **Gatilho:** sobreviver à corrida após sofrer um *Salvamento por Sorte* ou cruzar a linha com `<= 15 HP` tendo sofrido pelo menos 2 ataques/danos.
- **Bônus permanente:** `+3 Sorte`, `+4 Sobrevivência`, `+4 Carisma`.

### Instinto Selvagem
- **Gatilho:** desviar com sucesso de pelo menos `3` perigos (poças de óleo, minas ou destroços) na mesma corrida sem sofrer dano ambiental.
- **Bônus permanente:** `+5 Sobrevivência`, `+4 Precisão`, `+5 Fama`.

---

## Traços de Personalidade

Cada piloto possui simultaneamente:
- **1 perfil permanente** (definido no nascimento — ou evoluído em casos especiais de carreira como *Veterano*);
- **até 1 perfil temporário** (adquirido por acontecimentos da corrida, com duração de **2 corridas**; um novo perfil temporário substitui ou renova o atual).

Os modificadores do perfil permanente e do temporário se acumulam.

### Raridade dos Perfis Permanentes

A raridade representa frequência de nascimento e valor narrativo/de mercado (não concede bônus oculto extra):

| Perfil | Raridade | Chance de Nascimento |
|---|---|---:|
| Ambicioso | Comum | 20% |
| Humilde | Comum | 18% |
| Oportunista | Incomum | 16% |
| Sortudo | Incomum | 15% |
| Calculista | Raro | 12% |
| Psicopata | Épico | 8% |
| Vingativo | Raro | 6% |
| Veterano | Épico | 5% *(reduzido/substituído por aquisição natural em temporadas contínuas)* |

### Aquisição de Perfis Temporários

Aplicados ao final de uma corrida para as **2 corridas seguintes**. Em caso de múltiplos gatilhos na mesma prova, a prioridade é: **1) Showman → 2) Medroso → 3) Destemido**.

| Perfil | Gatilho |
|---|---|
| **Showman** | Eliminar um piloto famoso ou gerar audiência de destaque na corrida *(limiar calibrável na Fase 2; referência base: 900)* |
| **Medroso** | Sobreviver com `<= 15 HP` ou ter sido salvo pela *Sorte* na corrida |
| **Destemido** | Vencer a corrida |

---

## Tabela Consolidada dos 11 Traços (Atributos + IA na Pista)

> Esta tabela é a fonte única da verdade para a engine 3D (Fase 1) e para o simulador de temporada (Fase 2).

| Traço | Tipo | Bônus | Penalidades | Pref. Míssil | Tendência de IA na Pista |
|---|---|---|---|---:|---|
| **Ambicioso** | Perm. | `+10 Fama`, `+5 Ataque` | `-6 Carisma` | 65% | Disputa ultrapassagens agressivas; prioriza atacar quem está à sua frente no ranking |
| **Humilde** | Perm. | `+8 Carisma`, `+5 Fama` | `-7 Ataque` | 35% | Pilotagem limpa e estável; evita combate desnecessário, só atira em janela muito favorável |
| **Oportunista** | Perm. | `+5 Carisma`, `+8 Ataque`, `+5 Curvas` | `-7 Precisão`, `-5 Estamina` | 60% | Prioriza alvos já feridos (`< 50% HP`) ou derrapando em óleo/desviando de destroços |
| **Sortudo** | Perm. | `+15 Sorte`, `+4 Curvas` | `-6 Precisão` | 50% | Assume linhas arriscadas em curvas e entre destroços confiando no reflexo/sorte |
| **Calculista** | Perm. | `+6 Curvas`, `+6 Precisão`, `+2 Estamina` | `-3 Velocidade`, `-7 Carisma`, `-4 Fama` | 55% | Traçado cirúrgico (baixo drift); guarda o míssil para finalizar alvo `<= 40 HP` ou líder nas voltas finais |
| **Psicopata** | Perm. | `+12 Ataque`, `+5 Velocidade`, `+5 Carisma` | `-10 Sobrevivência`, `-6 Precisão` | 80% | Altíssima agressividade; cola na traseira de rivais, caça famosos e dispara metralhadora/míssil assim que tem linha de tiro |
| **Vingativo** | Perm. | `+10 Ataque`, `+5 Velocidade`, `+5 Fama` | `-6 Precisão`, `-8 Sobrevivência` | 75% | Memoriza o último rival que lhe causou dano e prioriza retaliação direta contra ele |
| **Veterano** | Perm. | `+10 Precisão`, `+6 Velocidade`, `+6 Curvas` | `-8 Estamina`, `-5 Sorte` | 55% | Frenagem tardia e leitura excelente de perigos; controla bem o carro mesmo com pneus sujos |
| **Destemido** | Temp. | `+4 Velocidade`, `+3 Estamina`, `+5 Carisma` | `-6 Curvas`, `-6 Sobrevivência` | 60% | Freia mais tarde, aceita mais risco perto de perigos/destroços e força ultrapassagens por fora |
| **Medroso** | Temp. | `+10 Sobrevivência`, `+6 Estamina` | `-6 Velocidade`, `-5 Curvas`, `-8 Ataque` | 25% | Freia mais cedo perto de óleo, minas e destroços; evita contato lateral e prefere soltar minas defensivas |
| **Showman** | Temp. | `+10 Carisma`, `+5 Fama`, `+5 Velocidade`, `+5 Ataque` | `-8 Precisão`, `-8 Sobrevivência` | 75% | Força drift chamativo nas curvas (perde tempo mas gera audiência), prefere espetáculo com armas e mira pilotos famosos |

*(Quando um piloto possui perfil permanente e temporário ativos ao mesmo tempo, a preferência de míssil usa o maior valor entre os dois, e os comportamentos de IA se somam nos pesos de decisão.)*
