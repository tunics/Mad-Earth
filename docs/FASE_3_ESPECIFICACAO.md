# Especificação Técnica & Arquitetura — Fase 3 (Manager Completo)

Este documento é a **fonte única da verdade** para o desenvolvimento da **Fase 3** na branch `feat/fase-3-manager`. Ele traduz todas as decisões da [[Jornada do jogador]] e de [[Patrocinadores]] em contratos de dados, arquitetura modular e um arquivo central de balanceamento (`src/sim/balanceConfig.ts`).

---

## 1. Princípios de Arquitetura (Boas Práticas)

1. **Separação estrita `sim/` vs. `components/`:**
   - Toda regra de economia, leilão, IA rival, degradação de carcaça, patrocínios, envelhecimento e persistência vive em TypeScript puro dentro de `game/src/sim/` (100% testável em lote *headless*, sem React/Three.js).
2. **Configuração Data-Driven (`src/sim/balanceConfig.ts`):**
   - **Zero números mágicos espalhados.** Todos os preços, faixas de orçamento, custos de reparo, multiplicadores de Fama → Cota de TV, tabelas de degradação por explosão, salários, custos de ração/munição e agressividade da IA rival ficam em `balanceConfig.ts`, prontos para calibragem rápida no **Laboratório**.
3. **Persistência & Compatibilidade de Save (`src/sim/saveStorage.ts`):**
   - Save versionado (`saveVersion: 1`) gravado automaticamente no `localStorage` a cada marco (fim de corrida, compra, pós-temporada) + botões de **Exportar JSON** e **Importar JSON**.
4. **Áudio Plug-and-Play (`src/audio/musicEngine.ts`):**
   - Gera 3 faixas procedurais iniciais (*80's Heavy Metal*, *Blues Rasgadão* e *Stoner Rock / Doom Metal*) no Web Audio + sons `"piu piu"` de menu.
   - Se o usuário colocar `heavy-metal-80s.mp3`, `blues-rasgado.mp3` ou `stoner-doom.mp3` (ou `.ogg`) em `game/public/music/`, o player detecta e reproduz os arquivos reais automaticamente.

---

## 2. Contratos de Dados Principais (`src/sim/careerTypes.ts`)

### A) `WorldHumanRecord` (Registro Histórico Eterno)
Armazenado em `career.worldHumans: Record<string, WorldHumanRecord>` — **nunca apagado**.
- `profile: DriverProfile` *(inclui `skills` com a nova skill `mecanica: number` de `0..100`, `portraitSeed`, `genderFreeAppearance`)*
- `age: number` *(nasce entre `18` e `68`, `+1` por temporada; chance de velhice natural a partir dos `80`, limite `110`)*
- `pp: number` *(Pontos de Performance `0..99`, estilo Gran Turismo — separado de `Fama`)*
- `scars: number` *(incrementado ao sobreviver `<= 15 HP`; refletido no retrato SVG)*
- `status: 'active' | 'free_agent' | 'dead'`
- `currentTeamId: string | null`
- `role: 'driver' | 'mechanic' | 'reserve' | 'driver_mechanic' | null`
- `assignedCarId: string | null`
- `alive: boolean`, `deathSeason: number | null`, `deathRace: number | null`, `deathCause: string | null`
- `pendingXp: number` *(XP acumulado aguardando alocação manual do jogador)*
- `activeConsumables: ConsumableId[]` *(limpos após a próxima corrida)*
- `careerStats`: corridas, vitórias, pódios, kills, kills famosos, audiência total, temporadas vencidas (`championshipSeasons: number[]`), `teamsRacedFor: string[]`, `carsDriven: string[]`
- `rivalFlags`: `exPlayerDriver: boolean`, `killedPlayerDriverNames: string[]`
- `history: string[]` *(log cronológico eterno: `"T1: Comprado pela DNT por ₵650"`, `"T2: Vendido para BMD"`, `"T2: Campeão!"`, etc.)*

### B) `GarageCar` (Carro Persistente com Degradação de Carcaça)
- `id: string`, `teamId: string`, `archetype: CarArchetypeId`, `customLabel: string`
- `currentHp: number`, `maxHp: number` *(calculado por arquétipo + upgrades)*
- `explosionsThisSeason: number` *(0, 1, 2, 3, 4, 5, 6+)*
- `hpCapRatio: number` *(derivado de `BALANCE.explosionRecoveryCaps[explosionsThisSeason]`: `1.0 → 0.80 → 0.60 → 0.45 → 0.30 → 0.20 → 0.10`)*
- `needsRebuild: boolean` *(`true` após explodir a `0 HP` até ser reconstruído na Oficina)*
- `upgrades`: níveis de `bullets`, `armor`, `style`, `engine`, `chassis`, `ordnance`, `ergonomics`
- **Integração com `raceEngine.ts`:**
  - `RaceConfig` passa a aceitar `carOverrides` por piloto (`startingHp`, `specMods` aplicados por upgrades com trade-offs e redução de penalidade pela `Mecânica` do mecânico, `rationMod` e `consumableMods`).

### C) `CareerTeamState` (Jogador e as 9 Equipes Rivais)
- `teamId: string`, `level: 1..10`, `name: string`, `hudName: string`, `code: string`, `primaryColor: string`, `accentColor: string`
- `isPlayer: boolean`, `customizable: boolean` *(somente `DNT` Nível 10)*
- `ownerAlienId: string` *(pode ser trocado por 1 dos **10 Aliens Sobressalentes** em caso de falência rival!)*
- `parentTeamId: string | null` *(reservado para a mecânica de compra de +1 franquia falida na Fase 3C)*
- `cash: number`, `fame: number`, `carSlots: 1 | 2`
- `housingLevel: 1 | 2 | 3 | 4` *(Jaula → Beliche → Dormitório → Suíte VIP)*
- `rationLevel: 'cheap' | 'standard' | 'premium'`
- `sponsor: ActiveSponsorContract | null` *(marca, corridas restantes, cláusula sorteada/escolhida para a próxima etapa)*
- `cars: GarageCar[]`
- `records`: temporadas, vitórias, títulos, mortes sofridas, melhor piloto histórico, histórico de donos (`ownerHistory`)

### D) `SponsorContract` (Roguelike — 11 Marcas de [[Patrocinadores]])
- Catálogo tipado com as 11 marcas (`Molly`, `IFode`, `Almost Correct`, `SmolksGarden`, `Americontas`, `Little Tiger`, `McDrogas`, `Avestruz Senior`, `Deforeston`, `FaceStonks`, `Opaque AI`).
- Antes de cada corrida, `drawSponsorClauses(brandId, seed)` sorteia **3 cláusulas** únicas do pool da marca; ao fim da corrida, `evaluateSponsorClause(clause, teamRows, raceContext)` calcula o prêmio exato.

---

## 3. Mapa de Parâmetros Centralizados (`src/sim/balanceConfig.ts`)

Todos os valores abaixo ficam em um único objeto exportado `BALANCE_CONFIG`:

| Grupo | Parâmetros Controláveis |
|---|---|
| **Dificuldade (10 Equipes)** | `startingCashByLevel[1..10]`, `startingFameByLevel[1..10]`, `startingSlotsByLevel[1..10]` |
| **Mercado & Leilão** | `marketExtraHumans (+5)`, `auctionTopCount (3)`, `sellPriceMultiplier (0.70)`, `ppPriceWeight`, `famePriceWeight`, `traitRarityMultipliers`, `ageMin (18)`, `ageOldStart (80)`, `ageMax (110)` |
| **Carros & Carcaça** | `carBasePrices` (`standard`, `interceptor`, `tank`, `showcar`), `secondSlotUnlockCost`, `repairCostPerHp`, `rebuildCostRatio (0.40)`, `explosionRecoveryCaps: [1.0, 0.80, 0.60, 0.45, 0.30, 0.20, 0.10]`, `dualRoleRepairEfficiency (0.75)` |
| **Upgrades & Mecânico** | `upgradeTiers` (custos, bônus e trade-offs de cada peça nos Tiers 1/2/3), `mechanicTierThresholds ([0, 40, 70])`, `mechanicXpPerRace`, `mechanicTradeoffReduction` |
| **Economia por Corrida** | `tvQuotaBase`, `tvQuotaPerTeamFame`, `tvQuotaPerAudienceM`, `ammoRestockBaseCost`, `ammoRestockPerUpgradeLevel`, `rationCosts` & `rationStaminaMods` (`cheap`, `standard`, `premium`) |
| **Alojamento & Consumíveis** | `housingUpgradeCosts[1..4]`, `housingUpkeepPerRace[1..4]`, `housingFearReduction[1..4]`, `consumableCatalog` (preços e bônus de 1 corrida) |
| **Patrocinadores** | Multiplicador global `sponsorPayoutScale` + tabela das 11 marcas (fama mínima, luvas, duração, multa e valores das cláusulas) |
| **IA das 9 Rivais** | `aiBidMaxRatio`, `aiUpgradeThreshold`, `aiRepairThreshold`, `aiBuySecondCarCashThreshold`, `bankruptcyRescueCash` |

---

## 4. Plano de Implementação em 3 Fatias Testáveis (`feat/fase-3-manager`)

Cada fatia terá build verificado, simulação *headless* multi-temporada, QA visual no navegador e seu próprio commit limpo na branch `feat/fase-3-manager`:

### 🧱 Fase 3A — Core da Carreira, Economia, Retratos & Patrocínios Roguelike
- `src/sim/balanceConfig.ts` + `src/sim/careerTypes.ts` + `src/sim/saveStorage.ts`
- `src/sim/sponsors.ts` (as 11 marcas satíricas + 66 cláusulas Roguelike avaliáveis)
- `src/sim/careerEngine.ts` (banco `worldHumans`, PP, idade/velhice, mercado + mini-leilão Top 3, compra/venda `-30%`, loja de carros + mecânico inicial, IA econômica das 9 rivais + 10 Aliens Sobressalentes, pós-temporada e Game Over)
- `src/components/HumanPortrait.tsx` & `src/components/AlienPortrait.tsx` (retratos procedurais SVG únicos com cicatrizes, moldura dourada e variação livre sem trava de gênero)
- `src/audio/musicEngine.ts` (3 estilos musicais procedurais + override automático via `public/music/` + SFX `"piu piu"`)
- Fluxo de telas: **Tela Inicial** → **Intro curta baseada na [[Lore e Introdução narrativa do jogo]] (com opção de pular)** → **Seleção das 10 Equipes (3 recomendadas + DNT editável)** → **Abertura (Mercado/Leilão + Loja de Carros + Patrocínio Roguelike)** → **Corrida 3D integrada** → **Pós-corrida (XP manual + Provocações dos Rivais + Pagamento + Memorial)** → **Pós-Temporada Infinita**.
- Geração dos **11 logos estilo GTA** para as marcas em `game/public/sponsors/` (integrados na tela de Patrocínios!).

### 🔧 Fase 3B — Sede da Equipe Completa (Oficina, Alojamento & Escritório)
- **HP persistente do carro** e **Degradação de Carcaça por Explosão** (`100% → 80% → 60% → 45% → 30% → 20% → 10%`) conectados direto ao `raceEngine.ts` + Título Único ao terminar largando com `<= 30% HP`.
- **Oficina:** conserto opcional, reconstrução de carcaça, upgrades com *trade-offs* nos **Tiers 1/2/3**, evolução automática do **Mecânico** e troca livre **Piloto ↔ Mecânico ↔ Dupla Função**.
- **Alojamento:** 4 níveis de estrutura + lojinha de **Consumíveis de 1 corrida** (*Trevo*, *Visita da Família*, *Energético*, *Entrevista*).
- **Escritório:** controle de **Rações** (`cheap / standard / premium`), custo de recarga de munição, gestão/rescisão de patrocínio com multa, estatísticas históricas da franquia e dossiê completo de todos os humanos do universo (`worldHumans`).
- **Laboratório Econômico:** estender o Laboratório para rodar 5–10 temporadas seguidas em carreira *headless* validando curva de caixa, falências, leilões e viabilidade do Nível 1 ao Nível 10.

### 🎭 Fase 3C — Drama, Expansão de Império & Extras
- **Leilão de Aquisição de Equipe Falida** (comprar até `+1` equipe-satélite quando uma rival quebra!).
- **Apostas na Volta 1** (apostar em qualquer piloto do grid durante a volta limpa!).
- **Intervenções Pontuais de Camarote** (*Adrenalina / Choque Neural* com reação pela personalidade do piloto).
- **Estruturas extras da Sede** (*Centro de Treinamento*, *Marketing*, *Estética Automotiva*, *Loja de Gifts*).
- **Mini-TV de Melhores Momentos / Replay em câmera lenta** (bônus visual).
