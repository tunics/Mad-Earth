# Motor de Corrida — Especificação Web 3D Isométrica

Este documento substitui os cálculos do simulador legado em texto (arquivado em `_archive`) e define a arquitetura, a física espacial e as regras de combate em tempo real para a nova engine Web de **MAD EARTH** (Fases 1 e 2).

> **Princípio de calibração:** os valores numéricos abaixo servem como **ponto de partida**. Como a nova engine simula posição real em pista 3D (alcance de armas, linha de tiro, desvios e destroços físicos), todos os parâmetros serão recalibrados na **Fase 2** com simulações de temporada completa e testes de grids maiores.

---

## 1. Arquitetura Técnica

- **Stack:** `Vite + React + TypeScript + Tailwind CSS + Three.js`
- **Câmera:** 3D Isométrica (ortográfica/teleobjetiva estilizada) com:
  - visão geral do circuito,
  - zoom suave e pan livre,
  - modo **Seguir Piloto**,
  - destaque visual rápido em eliminações e *Sponsor Drops*.
- **Separação estrita de camadas:**
  1. `src/sim/` (**Núcleo determinístico em TypeScript puro**): física de pista, IA, armas, colisões, Sponsor Drops, audiência, pontuação e campeonato. Roda em passo fixo (`60 Hz`), suporta `seed` reproduzível, aceleração (`1x / 2x / 4x`) e execução *headless* (sem gráfico) para simular centenas de temporadas na Fase 2.
  2. `src/renderer/` (**Cena Three.js**): extrusão da pista 3D por spline, iluminação noturna/dieselpunk, carros 3D modulares por arquétipo, rastro de mísseis, traçantes, explosões, marcas de pneu, fumaça de dano, carcaças fumegantes e feixe de luz dos *Sponsor Drops*.
  3. `src/ui/` (**HUD de Transmissão Alienígena em React**): placar ao vivo, vida/munição, medidor de audiência, ticker de eventos/mortes, painel do Camarote (Link de Armas) e controles de teste (tamanho do grid, seed, velocidade).

---

## 2. Sistema de Pistas por Spline 3D

Em vez de extrair traçados de imagens PNG em tempo de execução, cada circuito é definido por um arquivo de dados autoral (JSON):

- **Pontos de controle da spline fechada** `(x, y, z)` — desenhados à mão com identidade (o primeiro circuito será **Paris 2077**, inspirado no layout original arquivado em `_archive`).
- **Largura da pista** e zonas de acostamento/sujeira.
- **Curvatura e limites de velocidade calculados matematicamente** a partir da própria geometria da spline (com lookahead físico de frenagem $v = \sqrt{v_{\text{alvo}}^2 + 2 a_{\text{freio}} d}$).
- **Perigos iniciais do circuito:** poças de óleo e trechos estreitos/traiçoeiros.
- **Geração automática da geometria 3D:** o código gera o asfalto, zebras, faixas de sujeira, muros, linha de largada, postes de luz e estruturas arruinadas ao redor da pista.

---

## 3. Tradução de Atributos → Física 3D em Tempo Real

Cada carro na pista combina **Piloto** ([[Os humanos]]) + **Carro** ([[Skills do mundo]]):

| Sistema na Pista | Fontes de Atributo | Efeito Prático no 3D |
|---|---|---|
| **Velocidade Máxima e Aceleração** | `Velocidade (Piloto)` + `Motor (Carro)` | Define ritmo nas retas e retomada na saída das curvas |
| **Velocidade em Curva e Grip** | `Curvas (Piloto)` + `Chassi (Carro)` | Define velocidade segura antes de derrapar e capacidade de frenagem |
| **Constância e Traçado** | `Precisão (Piloto)` | Reduz desvios involuntários do traçado ideal e melhora o ponto de frenagem |
| **Fadiga ao Longo das Voltas** | `Estamina (Piloto)` | Reduz a perda gradual de desempenho (de até `-32%` com Estamina 0 para até `-5%` com Estamina 100) |
| **Drift (Controlado vs. Involuntário)** | `Traço (ex.: Showman)` + excesso de velocidade + sujeira/óleo nos pneus | Drift controlado gera faíscas/fumaça e **bônus de audiência**; excesso ou óleo causa perda de controle / rodada (`spin`) |
| **Desvio de Obstáculos** | `Sobrevivência (Piloto)` + `Precisão` | Distância de detecção e rapidez de manobra lateral para evitar óleo, minas e **destroços permanentes** |
| **Fator de Dano no Desempenho** | `HP atual / HP máximo` | Carro fumegando perde desempenho gradualmente (até ~60% do ritmo com 1 HP) |
| **Recuperação de Spin / Sorte** | `Sorte (Piloto)` + `Sobrevivência` | Reduz severidade de rodadas no óleo e concede **Salvamento por Sorte** (`4%` a `48%`) ao sofrer golpe letal, sobrevivendo com **1 HP** |

*(Observação: **não há controle contínuo de ritmo** pelo jogador. A personalidade do piloto define o nível de risco, drift, agressividade e frenagem na pista.)*

---

## 4. Combate Espacial em Tempo Real

Na engine 3D, todas as armas existem fisicamente no circuito — é preciso posicionamento e linha de tiro reais:

- **Trava de Largada (Volta 1 Limpa):** todas as armas ficam **travadas durante a Volta 1** (para disputa limpa de posição e espalhamento natural do pelotão). No instante em que o líder cruza para a **Volta 2**, a Comissão Galáctica dispara o alerta e **libera as armas** para todos (IA e Modo Camarote).

### Metralhadora (Base calibrada: 350–500 balas conforme arquétipo)
- **Ativação:** cone frontal de alcance curto/médio quando há rival à frente.
- **Disparo:** rajada sequencial de alta cadência (~18 tiros/s) com traçantes visíveis e alta pressão psicológica na tela.
- **Acerto e dano:** dano bruto leve por projétil (~`2–4,5` bruto, mitigado por 100% da `Blindagem` do alvo) calibrado em 50 corridas para duelos longos e consumo realista da munição ao longo de 6 voltas.

### Míssil (Base: 1 unidade)
- **Ativação:** trava em um alvo à frente dentro de alcance médio/longo (tempo de lock-on influenciado por `Precisão`).
- **Disparo:** projétil teleguiado 3D com rastro luminoso/fumaça e onda de choque física + estilhaços em área (`8m`).
- **Acerto e dano:** dano bruto base calibrado (escalado por `Ataque`), **ignorando 50% da defesa base do carro** — letal em rivais já desgastados sem causar 1-shot gratuito em carros inteiros.

### Mina (Base: 2–4 unidades conforme arquétipo)
- **Ativação:** solta fisicamente atrás do carro no asfalto com indicador luminoso pulsante.
- **Detonação:** armada após `0,22s` (imune ao dono por `2,2s`), com detecção exata pela área retangular (OBB) do chassi + **explosão em área (`7,5m` de raio)** causando dano por queda de distância, impulso físico e rodada.

### Óleo e Perigos de Pista
- Poças de óleo fixas na pista (e sujeira fora do asfalto) contaminam os pneus, reduzem aderência temporariamente e podem induzir derrapagem ou rodada (`spin`).

### Companheiros de Equipe e Fogo Amigo
- Carros pertencentes à mesma equipe (ex.: os 2 carros da `Blessed Slaughter` ou `Blood Meridian`, conforme [[Equipes e Aliens]]) **não travam mira nem disparam intencionalmente entre si**.
- Danos colaterais acidentais (como passar por cima de uma mina deixada na pista ou bater no destroço de um colega) continuam válidos — *acidentes acontecem*.

### Escala do Grid em Testes (`12 / 16 / 20 / 24`)
- No grid padrão (`12`), entram as 10 equipes oficiais (`2×2 + 8×1`).
- Em grids maiores para testes de caos/performance nas Fases 1 e 2, a engine libera um 2º carro para as equipes desafiantes (até `20` carros) e adiciona equipes *Wildcard* acima de `20`.

---

## 5. Destroços Permanentes

- Quando o HP de um piloto chega a `0` (e falha o *Salvamento por Sorte*):
  1. Dispara explosão 3D, registro de kill/audiência e alerta na transmissão.
  2. O carro desacelera em inércia curta e se transforma em **carcaça queimada e fumegante permanente** até o fim da corrida.
- **Colisão com destroço:** carros vivos tentam contornar usando `Sobrevivência`; se falharem, sofrem impacto com perda forte de velocidade e dano estrutural moderado (`10–20` bruto).
- **Regra anti-bloqueio:** se múltiplos destroços ocorrerem no mesmo setor da pista, um leve ajuste lateral garante uma passagem estreita mínima para nunca travar o fluxo da corrida.

---

## 6. Sponsor Drops (Estilo Jogos Vorazes — Sem Kit Reparo)

Não há Pit Stop nem itens de cura por padrão — o circuito é letal.

- **Raridade rígida:** no máximo **1 Sponsor Drop na corrida inteira** (com chance real de ser **0** na prova).
- **Quem recebe:** apenas a partir da **segunda metade da corrida**, entre pilotos vivos com munição em falta, sorteado de forma rara e ponderada por **`Fama` + `Sorte` + `Carisma`** multiplicado pelo `Estilo` do carro.
- **Entrega:** quando acionado, um **drone/cápsula alienígena desce em feixe de luz direto sobre o carro** com aviso no HUD da transmissão.
- **Conteúdo (somente armamento):**
  - prioriza reabastecer o que está zerado ou baixo:
    - `+1 Míssil`;
    - `+2 Minas`;
    - `+150 Balas` de metralhadora.

---

## 7. Modos de Interação do Jogador (Camarote vs. Espectador)

Respeitando a **Proibição de Direção Remota** da Comissão Galáctica:

1. **Modo Espectador (IA Total):**
   - Todos os carros (12, 16, 20 ou 24+) são pilotados e armados 100% por IA de acordo com seus atributos e traços.
   - O jogador controla câmera, piloto em foco e velocidade (`1x / 2x / 4x / Pause`).
2. **Modo Camarote (Link Remoto de Armas):**
   - O jogador escolhe 1 equipe/carro para acompanhar como proprietário alienígena.
   - O humano **pilota 100% sozinho** conforme seus atributos e traços.
   - O jogador controla o gatilho das armas via botões/atalhos (`[1] Metralhadora`, `[2] Míssil`, `[3] Mina`) quando houver alvo/oportunidade — podendo ligar ou desligar o **Fogo Automático (IA)** a qualquer instante.
3. **Intervenções Pontuais (Previsto para Fases 2/3):**
   - 1 a 2 cargas por corrida de estímulo de camarote (ex.: *Adrenalina / Choque Neural*), gerando reações distintas conforme a personalidade do humano.

---

## 8. Audiência ao Vivo e Evolução de Fama

A audiência sobe **em tempo real durante a corrida** (visível no HUD) e fecha no pós-corrida:

- **Fatores positivos:** `Carisma`, `Fama`, `Estilo do carro`, tempo em **drift chamativo**, ultrapassagens, dano causado, **uso de armas** (especialmente míssil e minas), **kill**, **kill de piloto famoso**, sobreviver com `<= 15 HP`, **Salvamento por Sorte**, vencer a corrida — e até **morrer de forma explosiva** gera pico de audiência póstuma!
- A `Fama` do piloto (e a `Fama da Equipe`) cresce organicamente ao fim da corrida com base na audiência gerada, vitórias e kills.

---

## 9. Critérios de Aceite das Fases

### Checklist da Fase 1 (Engine 3D + Corrida Jogável)
- [x] Projeto Web `Vite + React + TypeScript + Three.js` rodando fluido a 60 FPS no navegador (`game/`).
- [x] Circuito 3D isométrico **Paris 2077** gerado por spline com iluminação dieselpunk, zebras, muros, poças de óleo e cenário.
- [x] Grid configurável (`12 / 16 / 20 / 24` carros) com os 4 arquétipos visuais em 3D.
- [x] Física convincente: frenagem preditiva, curvas, ultrapassagens, drift, óleo, desvio de obstáculos e recuperação de rodada.
- [x] Personalidades legíveis na pista (diferença visível entre *Showman*, *Psicopata*, *Calculista*, *Medroso*, *Vingativo*, etc.).
- [x] Metralhadora, Míssil teleguiado, Minas, **Destroços Permanentes** e **Sponsor Drops** funcionando em tempo real.
- [x] HUD de transmissão + câmera livre/follow + `1x/2x/4x/Pause` + alternância **Modo Espectador / Modo Camarote (Link de Armas)**.

### Checklist da Fase 2 (Temporada Completa + Calibração)
- [x] 4 circuitos 3D temáticos com perfis distintos (**Paris 2077**, **Atacama Refinery**, **Neo-Tokyo Floodway**, **SP Scrap Ring**).
- [x] Temporada completa de 8 corridas com assistência/Camarote 3D ao vivo ou simulação rápida (por etapa ou temporada inteira).
- [x] Evolução de XP (respeitando `Sorte` fixa e `Fama` dinâmica), traços temporários (2 corridas), perks de sobrevivência, pontos/fama de equipes, **Títulos Únicos escolhidos pelo jogador**, **sem reposição no meio da temporada** (grid encolhendo até o final; compra só na pós-temporada) e Memorial.
- [x] Painel **Laboratório** de calibração/simulação em lote *headless* (corridas isoladas ou temporadas completas) para ajustar mortalidade, sobreviventes finais e performance com grids maiores.

### Checklist da Fase 3 (Manager Completo — 3A, 3B e 3C)
- [x] **Fase 3A:** Carreira completa com 10 níveis de dificuldade (`BLS` → `Dent Garage` editável), mercado/leilão Top 3 com escassez (`mortes + 2`), precificação exponencial por `PP`, idade (`18..110`), retratos SVG procedurais, 11 patrocinadores satíricos estilo GTA com logos + 66 cláusulas Roguelike, provocações de donos rivais e arquivo eterno `worldHumans`.
- [x] **Fase 3B:** Sede completa (Oficina com slider de reparo parcial, degradação de carcaça por explosão `100%→10%`, upgrades Tiers 1/2/3 com trade-offs, trava anti-exploit de função e bônus de 2º mecânico; Alojamento com slots de humanos e consumíveis de Sorte; Escritório de Rações/Patrocínios; Espionagem de Rivais + Jornal Galáctico).
- [x] **Fase 3C:** Estruturas extras da Sede (*Centro de Treinamento*, *Publicidade & Marketing*, *Estética Automotiva*, *Loja de Gifts*), Apostas na Volta 1 (pré-corrida e ao vivo no 3D), **Camarote 2.0** (`[4] Adrenalina` e `[5] Choque Neural` com reações por traço), **TV Replay 8K** em câmera lenta (`0.35x`) e **Leilão de Aquisição de Equipe Falida** (Holding máx. +1 filial com 35% de dividendos e pacto de não-agressão).
