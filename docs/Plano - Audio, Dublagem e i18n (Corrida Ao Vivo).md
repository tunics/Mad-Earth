# MAD EARTH — Plano Mestre: Áudio, Dublagem, Rádio, SFX, Música e i18n (Corrida Ao Vivo)

> **Documento autossuficiente (standalone).** Pode ser colado em qualquer outra IA (ChatGPT, Claude, Gemini AI Studio, ElevenLabs, Suno/Udio) sem depender de histórico de chat.
>
> **Escopo fechado desta etapa:** Somente **Corrida Ao Vivo 3D** (começando pela pista de **Paris — Neon Ruins**). Telas de Manager/Garagem/Leilão ficam para depois.

---

## 0. Contexto do Projeto (para colar em outras IAs)

- **Jogo:** *MAD EARTH — Human Death Prix* (simulador/manager isométrico 3D de corridas mortais satíricas, humor ácido pós-apocalíptico onde alienígenas e sintéticos assistem humanos se explodindo em transmissões 8K).
- **Stack:** React + TypeScript + Three.js (`game/src/`), rodando no navegador (Web Audio API).
- **O que já existe no código:**
  - `game/src/audio/soundEngine.ts`: sintetizador Web Audio simples (sem mixer, sem spatialização, sem pooling).
  - `game/src/audio/musicEngine.ts`: já detecta e toca arquivos `.mp3`/`.ogg` em `game/public/music/` com fallback procedural.
  - `game/scripts/generate-voice-samples.mjs`: **pipeline Gemini TTS já testado e funcionando** via `GEMINI_API_KEY` em `game/.env` (usando `gemini-3.8-flash-tts`, `temperature: 0.35`, voz **`Algenib`** já aprovada para narração grave/rouca/seca sem risadas).
  - `game/src/sim/data.ts`: 10 equipes oficiais + 4 wildcards, 60 primeiros nomes (`FIRST_NAMES`), 40 sobrenomes (`LAST_NAMES`), 11 traços de personalidade (8 permanentes + 3 temporários) e 90 títulos merecidos em 7 categorias (`EARNED_TITLES_CATALOG`).
  - `game/src/sim/types.ts`: eventos de corrida (`kill`, `famous_kill`, `missile`, `mine`, `lucky_save`, `drop`, `oil`, `wreck_hit`, `camarote`, `race`) e estados completos do carro/piloto (`hp`, `nearDeath`, `ejectedAlive`, `driftTime`, `lap`, `finished`, `lastAttackerId`).

---

## 1. Arquitetura de Idiomas (i18n) — Bilíngue Agora, Escalável Depois

Objetivo: suportar **PT-BR** e **EN** desde o início, permitindo adicionar ES, FR, JA, etc., apenas criando uma pasta e um arquivo JSON — **zero texto ou caminho de áudio hardcoded no código**.

### 1.1 Estrutura de Pastas

```text
game/
  src/
    i18n/
      index.ts                 # Helper t(key, vars), getLocale(), setLocale()
      locales/
        pt-BR.json             # HUD de corrida, legendas de rádio/narração, eventos
        en.json                # Tradução em inglês
    audio/
      audioMixer.ts            # Master + Buses + Ducking (Web Audio API)
      voiceDirector.ts         # Fila de prioridade, cooldowns, diálogos N↔C e P1↔P2
      sfxEngine.ts             # Motores (pool 1+3), armas, explosões, torcida, zoom-out
      musicEngine.ts           # Playlist de 3 faixas por pista + crossfade + ducking
      voiceManifest.ts         # Tipagem dos catálogos de falas (narrator + radio)
  public/
    audio/
      sfx/                     # Independente de idioma (.ogg + fallback .mp3)
        engines/               # Loops de motor por arquétipo + leito de pelotão
        weapons/               # Metralhadora, míssil, mina, impacto, ricochete
        explosions/            # Explosão pequena, grande, destroço
        ambience/              # Torcida largada, vento/cidade, sirene armas liberadas
        radio/                 # Beeps de abertura/fechamento de rádio (squelch) + estática
      music/
        paris/                 # 3 faixas coesas do estilo de Paris
          paris_01.ogg
          paris_02.ogg
          paris_03.ogg
      voice/
        pt-BR/
          narrator/            # Falas do Narrador Sintético (N)
          commentator/         # Falas do Comentarista Alien (C)
          teams/               # 14 clipes curtos com nomes das equipes (opcional)
          titles/              # Clipes curtos dos títulos merecidos (opcional)
          radio/               # Falas dos pilotos por banco de voz (m1, m2, f1, f2)
        en/
          narrator/
          commentator/
          teams/
          titles/
          radio/
```

### 1.2 Regra de Fallback e Legendas
- Todo clipe de voz é referenciado por **ID lógico** (ex.: `kill_champ_01`), nunca por caminho fixo.
- O resolver busca `./audio/voice/${locale}/${group}/${id}.ogg` (e `.mp3`). Se o áudio ainda não foi gravado para aquele idioma, o jogo **exibe a legenda/banner do texto traduzido** sem quebrar nem travar.
- **Ajuste necessário no `DriverProfile` (`types.ts` / `data.ts`):** adicionar `gender: 'M' | 'F'` e `voiceBankId: 'm1' | 'm2' | 'f1' | 'f2'` + `voiceDetuneCents: number` (`-90` a `+90`) gerados deterministicamente a partir do `FIRST_NAMES` e `seed` do piloto. Assim, a *Pietra* sempre terá voz feminina consistente durante toda a carreira dela!

---

## 2. Narrador & Comentarista (Cabine de Transmissão)

### 2.1 Fichas Vocais e Processamento Web Audio

| Papel | Arquétipo / Persona | Voz Base (Gemini TTS) | Direção de Atuação | Filtro Web Audio ao Vivo |
|---|---|---|---|---|
| **Narrador Principal (N)** | Sintético (robô apresentador de reality show) | **Puck** ou **Fenrir** (testar ambos; `temp: 0.45`) | Energético, expansivo, sarcástico, afiado, ritmo de locutor esportivo arcade (*Rock n' Roll Racing* + reality show ácido). | Leve toque robótico **sem perder clareza**: `Highpass 180Hz` + micro-ring/comb ou delay curtíssimo (`8ms`, wet `12%`) + compressor firme. |
| **Comentarista (C)** | Alienígena cansado | **Algenib** (**já aprovado** no teste anterior; `temp: 0.35`) | Voz muito grave, rouca, seca, apática, sem ânimo, estilo narrador de filme de terror — porém com comentários empáticos/tristes em contraste cômico com a carnificina. Sem risadas. | Quase limpo (`Low-shelf +2dB @ 120Hz` + sutil reverb de cabine seca `8%`), preservando a rouquidão natural. |

### 2.2 Análise: Nomes de Pilotos vs. Sobrenomes vs. Títulos (Vale gravar?)

Vamos aos números reais do `game/src/sim/data.ts`:
- `FIRST_NAMES`: **60 nomes** × `LAST_NAMES`: **40 sobrenomes** = **2.400 combinações** → **Inviável** gravar combinações completas.
- **E colar áudio (splicing) tipo `[Nome] + "acabou de explodir"`?**
  - Em português, splicing cru no meio de frase sofre com **prosódia** (tom cai/sobe errado) e **gênero** (`o` João / `a` Maria).
  - **PORÉM**, temos duas vantagens enormes no *MAD EARTH*:
    1. O Narrador é um **Sintético** — uma leve pausa de anúncio de transmissão (`"Atenção... [NOME/TÍTULO]... fora de combate!"`) soa como estilo de cabine esportiva/robótica, não como bug!
    2. No lore (`Os humanos.md`), **novatos sem título são descartáveis** — só quem conquista um **Título Merecido** vira celebridade!

**Recomendação em 3 Camadas (melhor custo-benefício):**
1. **Camada 1 — MVP Obrigatório (100% natural, zero emenda):**
   - Frases completas baseadas em **papel/contexto** (*"o líder"*, *"o campeão"*, *"o novato"*, *"o lanterna"*, *"o showman"*).
   - Exemplo:
     - **N:** *"Enquanto o campeonato está de pé, o campeão já foi pra horizontal! Menos um na disputa."*
     - **C:** *"Pelo que eu tô vendo, a família vai economizar na cremação."*
2. **Camada 2 — Alta Personalidade, Poucos Clipes (14 clipes):**
   - Gravar os **14 nomes de Equipes** (10 oficiais + 4 wildcards, ex.: *Blessed Slaughter*, *Blood Meridian*, *Dent Garage*) como chamadas isoladas para **largada, liderança de zebra e tabela final**.
3. **Camada 3 — Prestígio dos Títulos Merecidos (Expansão Pós-MVP):**
   - Em vez de 60 nomes + 40 sobrenomes, gravar apenas os **Títulos Merecidos** (são 80 de corrida em `EARNED_TITLES_CATALOG`, ou um lote inicial dos 30 mais comuns) em formato de **anúncio curto independente**: *"Atenção na pista: [O AÇOUGUEIRO]!"* seguido de uma frase de reação do Comentarista.
   - **Resultado de game design:** o jogador *sente* a diferença sonora quando um piloto ganha título — antes ele era "um humano qualquer"; agora o Narrador chama pelo título!

### 2.3 Matriz de Gatilhos Dinâmicos (Narrador + Comentarista)

| Categoria | Gatilho no `RaceEngine` / `CareerState` | Prioridade | Exemplo de Dinâmica (N → C) | Qtd. Variações (MVP) |
|---|---|---:|---|---:|
| **Largada — Pista/Clima** | `elapsed === 0` + `trackId` + `skyMood` (Paris pôr do sol / noite neon / crepúsculo sangrento) | P0 | N: *"Começou mais uma corrida em Paris, aquele clima gostoso de sequidão e ventos radioativos!"* → C: *"Espero que nenhum piloto pegue um resfriado hoje."* | 4 (Paris) |
| **Largada — Jogador Falido** | `playerTeam.cash < 500` ou `car.hpCapRatio < 0.7` ou ração barata (`malnutritionStage >= 1`) | P1 | N: *"A Dent Garage entrou no grid com fita isolante e fé — o saldo bancário deles chora!"* → C: *"Eu emprestaria uns créditos... mas sei que o carro não passa da curva dois."* | 4 |
| **Armas Liberadas (Volta 2)** | `weaponsUnlocked` transita `false → true` | P0 | N: *"Volta dois! Travas de segurança desligadas — agora o entretenimento começa de verdade!"* → C: *"Lá se vai a paz que durou trinta segundos."* | 3 |
| **Kill / Explosão (Replay)** | Evento `kill` (prioridade máxima quando abre câmera de replay!) | P0 | N: *"BOOM! Virou sucata em 8K!"* → C: *"Pelo menos o seguro da Kafka não cobre isso... que alívio pro orçamento."* | 8 |
| **Kill de Piloto Famoso / Campeão** | Evento `famous_kill` ou vítima com `earnedTitle` / `championshipSeasons.length > 0` | P0 | N: *"Enquanto o campeonato está de pé, o campeão já foi pra horizontal!"* → C: *"A família vai economizar na cremação."* | 6 |
| **Zebra no Topo** | Equipe `level >= 8` (ex.: Dent Garage, Ham on Rye, 7th, Wildcards) assume P1 após Volta 1 | P1 | N: *"Inacreditável! Uma lata-velha de fundo de tabela está liderando em Paris! Alguém checa se o motor é ilegal!"* → C: *"Deixa eles sonharem... dura pouco mesmo."* | 5 |
| **Salvamento por Sorte / Ejeção** | Evento `lucky_save` ou `ejectedAlive === true` | P1 | N: *"Sobreviveu com 1 de lataria! Esse humano tem pacto com o além!"* → C: *"Coitado... vai ter que correr de novo semana que vem."* | 4 |
| **Caos Ambiental (Óleo / Destroço)** | Evento `oil` ou `wreck_hit` em série | P2 | N: *"Rodou bonito no óleo! Quase virou balé!"* → C: *"Que tontura... só de olhar me deu enjoo."* | 4 |
| **Sponsor Drop** | Evento `drop` | P2 | N: *"Caiu encomenda do patrocinador direto do céu!"* → C: *"Presente em forma de munição... tão carinhoso."* | 3 |
| **Última Volta** | Líder entra em `lap === totalLaps` | P0 | N: *"ÚLTIMA VOLTA! Quem ainda respira, pisa fundo!"* → C: *"Falta pouco pra acabar o sofrimento."* | 3 |
| **Bandeirada + Resumo de Equipes** | `race.finished === true` (checa vencedor, total de mortos e mudança na tabela de equipes) | P0 | N: *"Fim de prova! [EQUIPE] leva o ouro e sobe na tabela — apenas [X] sobreviveram!"* → C: *"Vou acender uma vela pelos outros... se eu achar um isqueiro."* | 5 |

**Total MVP Cabine (PT-BR):** ~**49 pares/falas** (~90 clipes curtos de 2–5s = ~5 minutos de áudio total no Gemini TTS — custa centavos!).

### 2.4 Regras do `VoiceDirector` (Anti-Spam e Naturalidade)
- **Fila de 1 slot + Prioridade (`P0 > P1 > P2`):** um evento `P0` (ex.: Replay de Kill ou Bandeirada) descarta eventos `P2` na fila, mas **nunca corta no meio da frase** uma fala já tocando (exceto se o jogador fechar a corrida).
- **Cooldown Global da Cabine:** mínimo **8 a 12 segundos** entre intervenções da cabine (exceto `P0` de Largada, Armas Liberadas, Kill em Replay e Bandeirada).
- **Ritmo de Diálogo N → C:** o Comentarista entra `0.35s` a `0.55s` após o término da fala do Narrador. Em ~35% dos eventos `P2`, o Narrador fala sozinho (evita ficar mecânico demais).
- **Exclusividade Cabine vs. Rádio:** se a Cabine está falando, o Rádio dos Pilotos espera na fila (expira se passar de 4s, pois o momento já passou). Se um Piloto está no rádio e entra um `P0` da Cabine, o rádio termina em até 1.5s ou sofre fade rápido.

---

## 3. Rádio dos Pilotos (Cruzado com os 11 Traços + Gênero + Farpas)

### 3.1 Estratégia de Vozes: Gênero + Variação de Pitch (Sem Virar "Esquilo")

Você perguntou se vale gravar 1 voz de homem e 1 de mulher e variar o pitch no Web Audio. **A resposta técnica:**
- Variar o pitch (`playbackRate` / `detune`) no navegador em mais de **±1.5 semitons (±150 cents)** já deforma o formante e começa a parecer desenho animado ou monstro.
- **Solução ideal e enxuta — Matriz 4 × 3 = 12 identidades vocais:**
  - Gravar **4 bancos vocais base** no Gemini TTS (cada banco com personalidade própria):
    - **`m1` (Masculino Jovem / Agitado):** ex. voz *Puck* ou *Orus*
    - **`m2` (Masculino Grave / Casca-Grossa):** ex. voz *Fenrir* ou *Charon*
    - **`f1` (Feminino Ágil / Sarcástica):** ex. voz *Kore* ou *Zephyr*
    - **`f2` (Feminino Firme / Fria):** ex. voz *Aoede* ou *Leda*
  - Para cada piloto, sortear deterministicamente:
    - Micro-detune seguro: **`-80`, `0`, ou `+80` cents** (quase imperceptível como efeito, mas claramente outra pessoa!).
    - **Filtro de Rádio em Tempo Real (Web Audio):** `Bandpass 350Hz–3100Hz` + leve saturação (`WaveShaper` suave) + **beep de abertura (`squelch_in.ogg`)** e **fechamento (`squelch_out.ogg`)** + chiado baixinho atrás. O filtro de rádio *unifica* a estética e mascara qualquer micro-variação de pitch!
  - **Economia no MVP:** você NÃO precisa gravar todas as falas de todos os traços nos 4 bancos de uma vez!
    - **Falas Genéricas (Reações de Corrida — ~12 frases):** gravar nos **4 bancos** (`m1, m2, f1, f2`).
    - **Falas de Traço (~2 frases por traço):** gravar nos **2 bancos que mais combinam** (1 masculino + 1 feminino, ex.: `Psicopata` em `m1` + `f1`; `Veterano` em `m2` + `f2`).

### 3.2 Cruzamento Completo: Os 11 Traços de Personalidade no Rádio

| Traço | Tipo | Personalidade no Rádio | Gatilhos Principais | Exemplos de Falas (PT-BR) |
|---|---|---|---|---|
| **Ambicioso** | Perm. | Arrogante, competitivo, quer holofote e 1º lugar | Ultrapassagem, assumir P1, ser atingido por alguém abaixo | *"Sai da frente, figurante! O pódio tem meu nome!"* / *"Chefe, pode ir preparando meu bônus!"* |
| **Humilde** | Perm. | Educado, nervoso, grato por estar vivo | Largada, sobreviver com HP baixo, cruzar chegada | *"Só quero voltar inteiro pra oficina, chefe..."* / *"Desculpa aí, amigo, não queria te acertar!"* |
| **Oportunista** | Perm. | Esperto, malandro, urubu de carro ferido | Atacar alvo `< 50% HP`, pegar Sponsor Drop, fazer kill | *"Aquele ali tá fumaçando... é meu!"* / *"Valeu pelo drop, otários!"* |
| **Sortudo** | Perm. | Despreocupado, incrédulo, leve | `lucky_save`, desviar de mina/óleo, míssil passar perto | *"Nem eu sei como desviei dessa!"* / *"Hoje eu acordei benzido, chefe!"* |
| **Calculista** | Perm. | Frio, técnico, preciso, sem emoção | Lock de míssil, kill limpo, final de corrida | *"Alvo abaixo de 40%. Finalizando."* / *"Traçado limpo. Probabilidade de sobrevivência: aceitável."* |
| **Psicopata** | Perm. | Insano, rindo do caos, viciado em pólvora | Armas liberadas, rajada longa, kill, dano alto | *"Hahaha! É chuva de chumbo, bebê!"* / *"Explode, explode, EXPLODE!"* |
| **Vingativo** | Perm. | Rancoroso, jurado de morte contra quem bateu nele | Levar tiro (`lastAttackerId`), matar quem o atingiu | *"Anotado a placa! Tu tá morto!"* / *"Lembra daquela bala na volta dois? Toma o troco!"* |
| **Veterano** | Perm. | Cínico, cansado, voz da experiência | Largada, óleo/destroço, HP baixo, bandeirada | *"Já vi novato demais virar churrasco nessa curva..."* / *"Calma, garoto, respira e freia."* |
| **Destemido** | Temp. | Eufórico, imprudente, confiante demais | Drift forte, ultrapassagem por fora, míssil perto | *"Passou rasgando! Manda outro que eu seguro!"* / *"Freio é coisa de covarde!"* |
| **Medroso** | Temp. | Pânico puro, rezando, implorando ajuda | Levar tiro, HP `< 35%`, soltar mina defensiva | *"Socorro meu pai do céu, eu vou morrer!"* / *"Tá uma chuva de bala aqui chefe, manda ajuda!"* |
| **Showman** | Temp. | Estrela pop, fala pras câmeras 8K | `SHOW DRIFT`, kill famoso, ganhar audiência | *"Câmera em mim! Mais uma pra conta, a mãe tá voando!"* / *"Isso vai dar replay em 8K!"* |

### 3.3 Gatilhos Gerais de Rádio (Qualquer Piloto do Jogador)
1. **Largada / Clima:** *"Hoje acordei com dor de cabeça, só espero não perder a cabeça nessa corrida!"*
2. **Míssil passou raspando (Near-Miss):** detectar míssil inimigo que passa a `< 6m` sem acertar → *"Tu viu? Passou um míssil rasgando aqui do lado..."*
3. **Sob Fogo Pesado:** sofrer `>= 25` de dano em 3 segundos → *"Tá uma chuva de bala aqui chefe, manda ajuda por favor!"*
4. **HP Crítico (`<= 20%`):** *"O carro tá caindo aos pedaços!"*
5. **Kill confirmado:** *"Mais um pra conta!"*
6. **Sobreviveu por um triz (Bandeirada com `<= 20% HP`):** *"Hoje eu quase fui de base, nem sei como terminei vivo!"*

### 3.4 Dinâmica de Farpas entre 2 Pilotos da Equipe (Banter P1 ↔ P2)

Só dispara quando o jogador tem **2 pilotos vivos** na corrida e ambos estão em distância/contexto compatível:

| Gatilho | Turno 1 | Pausa | Turno 2 | Turno 3 (Opcional) |
|---|---|---:|---|---|
| **P2 ultrapassa P1 ou está à frente com minas** | **P2:** *"Ih alá, o queridinho da chefia ficando pra trás, só toma cuidado com as minhas minas!"* | 0.4s | **P1:** *"Calma que o seu tá guardado!"* | — |
| **Fogo amigo / tiro de raspão entre colegas** | **P1:** *"Se ficar na frente vai tomar bala!"* | 0.35s | **P2:** *"Tá valendo fogo amigo agora é?"* | **P1:** *"Sempre valeu!"* |
| **Colega faz kill perto do outro** | **P1:** *"Viu aquela explosão? Aprende aí!"* | 0.4s | **P2:** *"Sorte de principiante, foca na curva!"* | — |
| **Um está quase morrendo e o outro inteiro** | **P1 (ferido):** *"Cobre minha traseira, tô sem blindagem!"* | 0.4s | **P2:** *"Se vira, eu não sou babá não!"* *(ou se Humilde: "Tô chegando, aguenta firme!")* | — |

**Regra de ouro técnica:** antes de disparar o Turno 2 ou Turno 3, o `VoiceDirector` checa `racer.alive === true`. Se o piloto explodiu no meio da resposta, o rádio solta **estática curta (`radio_cut_dead.ogg`)** — detalhe cinematográfico absurdo!

---

## 4. Sound FX Espacial & Mixer Anti-Cacofonia

O segredo para 12–24 carros não virarem ruído branco é **pooling rigoroso + hierarquia de buses + ducking automático**.

### 4.1 Hierarquia de Buses (Web Audio API)

```text
                        ┌─────────────────────────────┐
                        │        MASTER BUS           │ (DynamicsCompressor limiter)
                        └──────────────▲──────────────┘
       ┌───────────────┬───────────────┼───────────────┬───────────────┐
       │               │               │               │               │
  [VOICE BUS]    [REPLAY/BOOM]    [COMBAT BUS]    [ENGINE BUS]    [MUSIC BUS]
  Narrador 100%  Explosões 100%   Player: 100%    Foco: 100%      Base: 28-35%
  Comentar. 100% Replay FX 100%   Rivais: 35%     +3 Viz: 30%     Duck → 12%
  Rádio: 85%     (sempre claros)  +LowPass 1.4kHz ou Overview Bed  quando voz fala
```

- **Auto-Ducking:** sempre que o `VOICE BUS` está ativo (Narrador, Comentarista ou Rádio), o `MUSIC BUS` cai suavemente (`0.25s`) para ~40% do seu volume e o `ENGINE BUS` cai para ~65%. Quando a fala acaba, volta em `0.45s`.

### 4.2 Regras por Modo de Câmera e Evento

1. **Motores (A3b, [detalhes de implementação e validação](A3b-Motores-Procedurais.md))**
   - **Câmera de acompanhamento (`follow`)**
     - **Carro focado** com síntese procedural do Engine Lab em AudioWorklet, seis marchas sonoras, RPM, carga, pressão e preparação por modelo. O som de pneu continua separado. O sintetizador anterior atende navegadores sem suporte e usa loops opcionais se disponíveis.
     - **Até três vizinhos dentro de 58 m** com fontes leves, atenuação, estéreo e filtro de agudos.
   - **Câmera Aberta (`overview` / Zoom Out):**
     - Crossfade (`0.5s`) desligando os slots individuais e ligando **1 único leito ambiente de pelotão** (`engine_pack_bed.ogg`: ronco misturado de vários carros acelerando e reduzindo), cujo pitch/volume acompanha suavemente a velocidade média dos carros vivos. **Zero maçaroca!**
2. **Armas e Combate (`CombatBus`):**
   - **Pilotos do jogador (ou carro focado):** 100% seco, nítido, sem abafamento.
   - **Rivais (máx. 2–3 fontes simultâneas, rate-limit de 120ms):** 30–40% volume + `LowPass 1300–1600Hz` + `Delay` curto (`90ms`, feedback `18%`, wet `25%`) dando sensação real de **tiroteio distante com eco entre prédios de Paris**.
3. **Explosões e Câmera de Replay (`Replay/Boom Bus`):**
   - **Explosão de carro (`kill`):** **SEMPRE audível**, independente da câmera (se longe, usa variação com sub-grave + eco de cidade; se perto ou em replay, impacto cheio em 100%).
   - **Câmera de Replay:** foca 100% nos sons da cena do replay (tiros/míssil/explosão) e abaixa o resto da pista em 70%.
4. **Ambiente de Pista (`AmbienceBus`):**
   - **Torcida na Linha de Largada:** toca `crowd_passby.ogg` com fade-in/out suave **somente** quando em câmera `follow` e o carro cruza a zona das arquibancadas principais (`distance < 60` ou `distance > trackLength - 60`), com cooldown de 1 volta.
5. **Fallback de Morte do Piloto do Jogador:**
   - Quando o piloto do jogador morre (`!playerRacer.alive`), após a explosão + corte de estática no rádio, o foco de SFX **migra automaticamente** para o próximo piloto vivo do jogador (se houver) ou para o líder / carro atualmente seguido pela câmera (ou leito `overview`), sem silêncio brusco nem som travado.

### 4.3 Checklist de Arquivos SFX (Para Gerar/Baixar)

| Arquivo (`public/audio/sfx/...`) | Formato | Uso | Como obter grátis |
|---|---|---|---|
| `engines/engine_standard_loop.ogg` | Mono, loop perfeito 2–4s | Devil Berlinda / Padrão | ElevenLabs SFX ou Freesound (CC0) |
| `engines/engine_interceptor_loop.ogg` | Mono, loop 2–4s (agudo/turbo) | Shark Cheveras | ElevenLabs SFX / Freesound |
| `engines/engine_tank_loop.ogg` | Mono, loop 2–4s (diesel I6 grave) | Muricoca | ElevenLabs SFX / Freesound |
| `engines/engine_showcar_loop.ogg` | Mono, loop 2–4s (esportivo) | SP Sem Piedade / Mira X9 | ElevenLabs SFX / Freesound |
| `engines/engine_pack_bed.ogg` | Estéreo, loop 8–12s | Leito de motores no Zoom Out | Freesound ("race cars distant passby") |
| `engines/tire_screech_loop.ogg` | Mono, loop 2s | Drift / frenagem forte | Freesound / Procedural |
| `weapons/gun_burst_01..03.ogg` | Mono, 0.3–0.5s (3 variações) | Metralhadora (evita efeito metralhadora robótica) | ElevenLabs SFX / Freesound |
| `weapons/missile_launch.ogg` | Mono, 0.6s | Disparo de míssil | ElevenLabs SFX |
| `weapons/mine_drop.ogg` | Mono, 0.3s | Soltar mina (clank metálico + bip) | Procedural / ElevenLabs SFX |
| `weapons/bullet_hit_metal_01..02.ogg` | Mono, 0.2s | Impacto na lataria | Freesound |
| `explosions/explosion_small.ogg` | Mono, 0.9s | Mina / impacto de míssil | ElevenLabs SFX |
| `explosions/explosion_car_big_01..02.ogg` | Estéreo, 1.8s | Carro explodindo (sempre audível) | ElevenLabs SFX |
| `ambience/crowd_passby.ogg` | Estéreo, 3.5s | Torcida passando na largada (só `follow`) | Freesound |
| `ambience/weapons_unlocked_siren.ogg` | Estéreo, 1.5s | Sirene de liberação de armas (Volta 2) | Procedural / ElevenLabs SFX |
| `radio/squelch_in.ogg` & `squelch_out.ogg` | Mono, 0.15s | Abertura e fechamento de rádio | Procedural / Freesound |
| `radio/radio_cut_dead.ogg` | Mono, 0.5s | Estática quando piloto explode falando | Procedural |

**Padrão técnico:** `.ogg` (Opus/Vorbis, 96–128 kbps) para tamanho minúsculo no navegador, 44.1 kHz, normalizado em **-14 LUFS** (vozes em **-12 LUFS**).

---

## 5. Música Dinâmica por Pista

### 5.1 Veredito: 1 Faixa vs. 3 Faixas por Pista
**Vá de 3 faixas coesas por pista** (mesmo estilo/instrumentação, climas diferentes). Uma única faixa em loop de 2–3 minutos enjoa rápido se o jogador correr várias vezes na mesma pista ou jogar temporadas longas.

### 5.2 Como Funciona o `MusicEngine` Evoluído
Cada pista tem um `trackMusicSetId` (ex.: `'paris'`) com 3 faixas (`paris_01`, `paris_02`, `paris_03`):
- **Modo Dinâmico por Fase da Corrida (Recomendado):**
  - **Faixa 1 (`paris_01` — Tensão / Largada):** toca na Volta 1 (antes das armas liberarem). Batida firme, synth grave, crescendo.
  - **Faixa 2 (`paris_02` — Caos / Combate):** crossfade de `1.5s` quando as armas liberam (Volta 2 em diante). Mais agressiva, guitarra/synth pesado.
  - **Faixa 3 (`paris_03` — Clímax / Volta Final):** crossfade de `1.0s` na Última Volta (BPM mais rápido / adrenalina máxima).
- **Fallback automático:** se o jogador só colocou 1 faixa na pasta da pista, ela toca em loop contínuo sem erro; se colocou 3 mas preferir modo aleatório/playlist, basta alternar.

### 5.3 Brief Pronto para Suno / Udio — Pista de Paris (Neon Ruins)

Cole direto no Suno/Udio (modo **Instrumental**, sem vocal!):
- **Faixa 1 (`paris_01` — Volta 1 / Largada):**
  > `Instrumental dark cyberpunk electro-rock, gritty French electro bassline, industrial drums, tense racing buildup, neon dystopian Paris vibe, 128 BPM, driving groove, no vocals, seamless energy`
- **Faixa 2 (`paris_02` — Combate / Armas Liberadas):**
  > `Instrumental aggressive industrial cyber-metal and French electro synthwave, distorted fuzz guitar riffs, punchy heavy drums, chaotic combat racing soundtrack, Mad Max meets Justice, 142 BPM, high adrenaline, no vocals`
- **Faixa 3 (`paris_03` — Volta Final / Clímax):**
  > `Instrumental frantic speed cyber-punk industrial rock, blazing distorted synth lead, double-time heavy drums, final lap racing climax, explosive dark neon energy, 158 BPM, no vocals`

---

## 6. Orçamento Fechado de Falas (MVP) & Guia de Produção Externa

### 6.0 Fluxo de Produção (Ordem Certa)
1. **Gerar os roteiros em JSON (PT-BR + EN)** — usando os prompts abaixo em qualquer IA de texto.
2. **Revisar o texto antes de dublar** — ajustar gírias, ritmo e humor (editar texto é grátis; regravar depois gasta tempo).
3. **Rodar o script Gemini TTS em lote** — gera todos os `.wav` automaticamente a partir do JSON.
4. **Converter para `.ogg` Opus (64k)** — reduz o peso em ~15× e já cai pronto em `game/public/audio/voice/{locale}/`.

### 6.0.1 Meta Fechada de Falas (Orçamento MVP — Paris Ao Vivo)

Calibrada para corridas de 3–5 voltas sem ficar repetitivo nem explodir a produção:

| Bloco | Categoria | Qtd. Cenas / Frases | Vozes Gravadas | Total Clipes (1 idioma) |
|---|---|---:|---|---:|
| **Cabine (N + C)** | Largada Paris (4), Falido (4), Armas Lib. (3), Kill Replay (8), Kill Famoso (5), Zebra (5), Sorte/Ejeção (4), Óleo/Caos (4), Drop (3), Última Volta (3), Final/Tabela (5) | **48 cenas** (~88 falas) | N + C | **~88** |
| **Cabine (Camada 2)** | Nomes das 14 Equipes (anúncio curto) | **14 nomes** | Só N | **14** |
| **Rádio — Genéricas** | 6 situações × 3 variações *(Largada, Míssil raspando, Chuva de bala, HP crítico, Kill, Sobreviveu no limite)* | **18 frases** | 4 bancos (`m1, m2, f1, f2`) | **72** |
| **Rádio — 11 Traços** | 11 traços × **3 variações** cada *(cada piloto ganha 21 falas possíveis somando com genéricas)* | **33 frases** | 2 bancos (1M + 1F por traço) | **66** |
| **Rádio — Farpas P1↔P2** | **10 diálogos** (2–3 turnos): Mina/Ultrapassagem (3), Fogo amigo (3), Kill/Placar (2), Cobertura ferido (2) | **10 cenas** (~24 falas) | 2 bancos (1M + 1F por turno) | **~48** |
| **TOTAL MVP (PT-BR)** | — | **123 itens** | — | **~288 clipes** (~12 min) |
| **TOTAL BILÍNGUE (PT+EN)** | — | **246 itens** | — | **~576 clipes** (~24 min) |

> **Peso final no jogo (`.ogg` Opus 64k):** ~**5,5 MB por idioma** (carregado sob demanda). No Gemini Flash TTS, 24 minutos de áudio custam apenas alguns centavos dos seus créditos GCP.

Você já tem o pipeline de **Gemini TTS** pronto em `game/scripts/generate-voice-samples.mjs` (com créditos GCP ativos) e pode gerar **todo o lote de falas** sem gastar tokens do Antigravity!

### 6.1 Passo a Passo para Gerar Roteiros em Outra IA (ChatGPT / Claude / Gemini Web)

Copie e cole este prompt em qualquer IA de texto para ela gerar os roteiros já no formato JSON do jogo:

```text
Você é roteirista de "MAD EARTH — Human Death Prix", um jogo de corrida mortal satírico pós-apocalíptico onde alienígenas e sintéticos transmitem humanos se explodindo em 8K.
Tom: humor ácido, sarcástico, estilo Rock n' Roll Racing + reality show distópico (sem palavrões pesados demais, mas afiado e engraçado).

Preciso que gere falas curtas (máximo 12 a 18 palavras cada, 2 a 4 segundos faladas) em PT-BR e EN no formato JSON abaixo.

PERSONAGENS:
- "N" (Narrador Sintético): energético, expansivo, sarcástico, locutor de arena.
- "C" (Comentarista Alien): apático, cansado, voz grave/rouca, sensível e trágico em contraste cômico com a violência.

FORMATO DE SAÍDA (JSON válido):
[
  {
    "id": "start_paris_01",
    "trigger": "race_start_paris",
    "lines": [
      { "speaker": "N", "pt": "...", "en": "..." },
      { "speaker": "C", "pt": "...", "en": "..." }
    ]
  }
]

Gere:
- 4 diálogos de largada em Paris (clima seco, radiação, ruínas neon)
- 4 diálogos tirando sarro da equipe do jogador falida/sem dinheiro
- 6 diálogos de kill/explosão em replay
- 5 diálogos de zebra (equipe fraca de fundo de tabela liderando)
- 4 diálogos de salvamento milagroso / piloto ejetado vivo
- 3 diálogos de última volta
- 4 diálogos de encerramento / tabela de equipes
```

E um segundo prompt pronto para o **Rádio dos Pilotos**:

```text
Você é roteirista de rádio de corrida do jogo "MAD EARTH — Human Death Prix".
Gere falas CURTÍSSIMAS (1 a 3 segundos, 6 a 14 palavras) em PT-BR e EN para pilotos humanos no rádio durante corridas mortais.

Inclua:
1) 2 falas únicas para CADA um dos 11 traços:
   Ambicioso, Humilde, Oportunista, Sortudo, Calculista, Psicopata, Vingativo, Veterano, Destemido, Medroso, Showman.
2) 10 falas genéricas (2 largada, 2 míssil passou perto, 2 chuva de bala, 2 kill, 2 quase morreu na chegada).
3) 6 mini-diálogos (2 a 3 turnos) de farpas entre 2 pilotos da mesma equipe (P1 e P2) sobre minas, ultrapassagem e fogo amigo.

Formato JSON:
{
  "traits": { "Psicopata": [{ "id": "radio_trait_psico_01", "trigger": "combat", "pt": "...", "en": "..." }] },
  "generic": [{ "id": "radio_gen_missile_01", "trigger": "near_miss", "pt": "...", "en": "..." }],
  "banter": [{ "id": "radio_banter_01", "trigger": "teammate_mine", "turns": [{ "slot": "P2", "pt": "...", "en": "..." }, { "slot": "P1", "pt": "...", "en": "..." }] }]
}
```

### 6.2 Dicas Ouro do Gemini TTS (Lições Já Testadas no Projeto)
1. **Use `temperature: 0.35` a `0.45`** — trava a consistência do timbre e evita mudanças aleatórias de voz ou risadas indesejadas.
2. **Frases curtas (1 por arquivo)** — arquivos de 2–5s nunca sofrem "deriva" de voz e podem ser tocados sob demanda na hora exata do evento.
3. **Vozes recomendadas no Gemini TTS:**
   - **Comentarista Alien (C):** `Algenib` (`temp: 0.35`, direção: *"voz masculina muito grave, rouca, cansada, apática e calma, sem risadas"*).
   - **Narrador Sintético (N):** `Puck` ou `Fenrir` (`temp: 0.45`, direção: *"locutor esportivo energético, expansivo, sarcástico, ritmo rápido de corrida arcade"*).
   - **Pilotos Rádio:** `m1 = Orus` (jovem agitado), `m2 = Charon` (casca-grossa), `f1 = Kore` (ágil/afiada), `f2 = Aoede` (firme/fria).
4. **Conversão para Web (WAV → OGG super leve):** depois de gerar os `.wav` no script, converter em lote com `ffmpeg` (reduz ~15x o tamanho mantendo qualidade):
   ```powershell
   Get-ChildItem -Recurse -Filter *.wav | ForEach-Object {
     $out = [System.IO.Path]::ChangeExtension($_.FullName, ".ogg")
     ffmpeg -y -i $_.FullName -c:a libopus -b:a 64k -vbr on $out
   }
   ```
   *(Para voz mono em rádio/narração, `64k Opus .ogg` fica cristalino e cada frase pesa ~25 KB!)*

---

## 7. Roadmap Técnico de Implementação (Fases Enxutas)

Quando for implementar no código (`game/src/`), executar em **5 passos pequenos e independentes**:

| Fase | Objetivo | Arquivos Tocados / Criados | Critério de Pronto |
|---|---|---|---|
| **A1** | **Base i18n + Gênero/Voz nos Pilotos** | `src/i18n/index.ts`, `locales/pt-BR.json`, `locales/en.json`, `sim/types.ts`, `sim/data.ts` | Seletor PT-BR/EN funcionando no HUD da corrida; todo piloto nasce com `gender`, `voiceBankId` e `voiceDetuneCents`. |
| **A2** | **AudioMixer + MusicEngine (3 faixas/pista)** | `src/audio/audioMixer.ts`, `src/audio/musicEngine.ts` | Buses com ducking automático funcionando; Paris troca música suavemente entre Volta 1, Armas Liberadas e Volta Final (com fallback procedural). |
| **A3** | **SFX Espacial Anti-Cacofonia** | `src/audio/sfxEngine.ts`, integração em `RaceScene.ts` / `App.tsx` | Pool de motores `1 + 3` em `follow`, leito único em `overview`, armas rivais abafadas com eco, explosões/replays sempre 100%, torcida na largada e fallback limpo na morte. |
| **A3b** | **Motores procedurais e garagem** | [Montagens e testes](A3b-Motores-Procedurais.md) | Cinco modelos, quatro níveis, migração de saves e voz procedural no foco. Calibrar a mixagem durante A4 e A5. |
| **A3c** | **Efeitos de pista e mixagem** | [Mixer e validação](A3c-Mixagem.md) | Ganhos individuais no Sandbox, sirene de ambiente, eventos de combate, aderência, colisões e passagens. |
| **A4** | **VoiceDirector (Narrador + Comentarista)** | `src/audio/voiceDirector.ts`, `src/audio/voiceManifest.ts`, `scripts/generate-race-voices.mjs` | Cabine narra largada, falência, zebra, armas, kills em replay, última volta e final; legenda sincronizada na tela + filtro sintético no Narrador. |
| **A5** | **Rádio dos Pilotos + Farpas P1↔P2** | `src/audio/voiceDirector.ts` (extensão) + mini-badge de rádio no HUD da corrida | Falas reativas por traço/gênero com filtro de rádio + squelch, diálogos P1↔P2 entre companheiros e corte de estática se morrer falando. |
