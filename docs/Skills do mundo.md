# Skills do Mundo — Separação Piloto, Carro e Equipe

Para que cada decisão do jogo tenha peso claro e não vire "tudo soma nos mesmos atributos", os sistemas de **MAD EARTH** separam explicitamente o que vem do **Humano**, do **Veículo** e da **Gestão da Equipe**.

---

## 1. O Piloto (Habilidade Humana — Fase 1+)

O piloto define **como o carro é conduzido, como reage ao caos e quanto espetáculo gera**:

- **Corrida:** `Velocidade`, `Curvas`, `Precisão`, `Estamina`
- **Combate:** `Ataque`, `Sobrevivência`, `Sorte` *(fixa de nascimento)*
- **Economia / Mídia:** `Carisma`, `Fama` *(dinâmica)*
- **Psicologia:** `Perfil Permanente` + `Perfil Temporário` + `Perks de Sobrevivência`

Detalhes completos em [[Os humanos]].

---

## 2. O Carro (Hardware Físico — Fase 1+)

O veículo define **os limites mecânicos, a resistência e a capacidade ofensiva** na pista:

| Spec do Carro | Função na Engine 3D / Corrida |
|---|---|
| **Motor** | Define velocidade máxima em reta e taxa de aceleração |
| **Chassi** | Define aderência base (grip), estabilidade em curva e poder de frenagem |
| **Blindagem** | Define a **Vida Máxima (HP)** na corrida e a **Defesa base** (redução de dano por acerto) |
| **Armamento** | Define a carga inicial de **Mísseis**, **Minas** e **Balas** por corrida |
| **Estilo** | Estética/espetáculo do veículo (pintura, neon, câmeras acopladas); multiplica **Audiência** e chance de **Sponsor Drops** |

### Arquétipos de Carro para Testes (Fases 1 e 2)

Antes de construir a oficina e loja da Fase 3, as equipes no grid utilizam **4 arquétipos balanceados por trade-offs** para validar o impacto real do carro na pista 3D:

| Arquétipo | Motor | Chassi | HP / Defesa | Armamento Inicial | Estilo (Audiência) | Identidade na Pista |
|---|---:|---:|---:|---|---:|---|
| **Padrão (Equilibrado)** | 100% | 100% | 100 HP / Def 6 | 1 Míssil, 3 Minas, 30 Balas | 1,00× | Referência neutra de balanceamento |
| **Interceptor Leve** | 110% | 108% | 80 HP / Def 3 | 1 Míssil, 2 Minas, 25 Balas | 1,05× | Muito rápido em reta e curva, mas morre fácil sob foco |
| **Tanque Blindado** | 92% | 92% | 130 HP / Def 10 | 1 Míssil, 4 Minas, 40 Balas | 0,95× | Lento e pesado, mas sobrevive a rajadas e domina combate próximo |
| **Showcar Galáctico** | 98% | 96% | 90 HP / Def 4 | 1 Míssil, 3 Minas, 35 Balas | 1,25× | Carro espalhafatoso; menos blindado, porém gera mais audiência e atrai mais *Sponsor Drops* |

*(Na Fase 1, o visual 3D modular já reflete o arquétipo — ex.: placas extras de blindagem no Tanque, aerofólio/perfil baixo no Interceptor, neon e câmeras no Showcar.)*

---

## 3. Camada de Equipe e Manager (Reservado para Fase 3)

Os sistemas abaixo **não entram na física da Fase 1**, mas o modelo de dados já nasce compatível com eles para a Fase 3:

### Upgrades de Carro (Sempre com Trade-offs)
Em vez de melhorias puramente lineares, peças avançadas cobram um preço:
- **Blindagem Reforçada:** `+HP / +Defesa`, mas `-Velocidade` por peso extra.
- **Kit Show / Câmeras & Neon:** `+Estilo / +Audiência`, mas `-Chassi` ou `-Blindagem`.
- **Rack Extra de Munição:** `+Míssil` ou `+Minas`, mas menor aceleração.
- **Cabine Ergonômica:** reduz a taxa de perda de `Estamina` do piloto durante a prova.

### Engenheiros
- Desbloqueiam projetos de upgrades de maior tier.
- Reduzem as penalidades de trade-off das peças (ex.: blindagem mais leve, motor mais confiável).
- Reduzem o custo de reparo/reposição de veículos destruídos entre corridas.

### Instalações da Equipe (Eixo Conforto vs. Exploração)
A estrutura da base materializa o dilema ético e econômico de [[Mad Earth]]:
- **Alojamento & Conforto:** melhora recuperação física/mental do humano, reduz duração/chance de *Medroso*, aumenta valor de revenda e habilita eventos positivos (como visitas familiares). Custo de manutenção alto.
- **Exploração / Regime Brutal:** custo baixíssimo e bônus de agressividade/lucro imediato, mas aumenta fadiga, trauma e risco de incidentes/fuga.
- **Centro de Treinamento:** aumenta o ganho ou a eficiência dos pontos de evolução dos sobreviventes.
- **Estúdio de Mídia / Broadcast:** aumenta a **Fama da Equipe**, amplifica audiência gerada e melhora a frequência de *Sponsor Drops*.
- **Garagem Expandida:** libera slots adicionais para operar **2+ carros** simultaneamente na temporada.

### Patrocínios Alienígenas
- Pagam receita fixa por corrida + **bônus por metas sádicas** (ex.: eliminar piloto famoso, vencer usando míssil, terminar com `<= 15 HP`, ou até "seguro espetáculo" caso o piloto morra no top 3).
- Aumentam a **Fama da Equipe** e o prestígio da franquia.

### Eventos de Carreira & Micro-boosts de Sorte
- Pequenos acontecimentos entre corridas que trazem humanidade e humor ácido ao gerenciamento:
  - *"Um fã terráqueo contrabandeou um trevo de quatro folhas"* → `+2 Sorte` na próxima corrida.
  - *"Você autorizou visita da família no alojamento; a esposa deu um beijo de boa sorte"* → `+3 Sorte` e moral elevada na próxima corrida.
  - *"Transmissão viralizou a morte do seu ex-piloto"* → `+Fama da Equipe` e bônus financeiro.
