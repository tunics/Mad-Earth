import type { CarArchetypeId, TraitRarity } from './types';

export type RationLevelId = 'cheap' | 'standard' | 'premium';
export type FacilityKey = 'training' | 'marketing' | 'aesthetics' | 'giftshop';
export type UpgradeKey =
  | 'bullets'
  | 'armor'
  | 'style'
  | 'engine'
  | 'chassis'
  | 'ordnance'
  | 'ergonomics';

export interface UpgradeSpec {
  key: UpgradeKey;
  name: string;
  shortDesc: string;
  tradeoffDesc: string;
  availableAtOpening: boolean; // Available before Race 1 if cash remains
  maxLevel: number;
  tierRequiredByLevel: number[]; // Tier 1, 2, 3 (unlocked by chief mechanic skill)
  costs: number[];
  // Per-level effects (before mechanic tradeoff reduction)
  bulletsPerLevel?: number;
  maxHpPerLevel?: number;
  defensePerLevel?: number;
  stylePerLevel?: number;
  topSpeedKmhPerLevel?: number;
  accelPerLevel?: number;
  gripPerLevel?: number;
  minesPerLevel?: number;
  missilesAtMax?: number;
  staminaDrainFactorPerLevel?: number;
  // Per-level trade-off penalties (reduced by high-skill mechanic!)
  speedPenaltyPerLevel?: number;
  accelPenaltyPerLevel?: number;
  gripPenaltyPerLevel?: number;
  defensePenaltyPerLevel?: number;
  ammoRestockExtraPerLevel?: number;
}

export interface ConsumableSpec {
  id: 'four_leaf_clover' | 'family_visit' | 'alien_energy' | 'spotlight_interview';
  name: string;
  description: string;
  cost: number;
  luckBoost?: number;
  staminaBoost?: number;
  audienceMultiplier?: number;
  curesFear?: boolean;
}

/**
 * CENTRALIZED DATA-DRIVEN BALANCE CONFIGURATION (Phase 3 Manager)
 * Adjust ANY economic, aging, auction, chassis-degradation, upgrade, or AI knob right here!
 */
export const BALANCE_CONFIG = {
  currencySymbol: '₵',
  defaultRacesPerSeason: 8,
  defaultLapsPerRace: 4,

  // 10-Level Difficulty Ladder (1 = Blessed Slaughter Easy Empire -> 10 = Dent Garage Hardcore)
  // Economy is anchored in Fame (no arbitrary hidden passives!).
  startingCashByLevel: {
    1: 13000,
    2: 11200,
    3: 6800,
    4: 5500,
    5: 4600,
    6: 3900,
    7: 3300,
    8: 2900,
    9: 2450,
    10: 1950,
  } as Record<number, number>,

  startingFameByLevel: {
    1: 78,
    2: 66,
    3: 48,
    4: 38,
    5: 30,
    6: 24,
    7: 18,
    8: 13,
    9: 8,
    10: 2,
  } as Record<number, number>,

  startingSlotsByLevel: {
    1: 2,
    2: 2,
    3: 1,
    4: 1,
    5: 1,
    6: 1,
    7: 1,
    8: 1,
    9: 1,
    10: 1,
  } as Record<number, 1 | 2>,

  starterMechanicSkillByLevel: {
    1: 48,
    2: 44,
    3: 36,
    4: 32,
    5: 28,
    6: 25,
    7: 22,
    8: 20,
    9: 17,
    10: 14,
  } as Record<number, number>,

  // Market & Auction (Exact death replacement + 1 Rare Phenomenon + Cheap Vagabonds!)
  market: {
    extraHumansBuffer: 0, // Offseason spawns exact deaths (with minOffseasonNewHumans floor)
    minOffseasonNewHumans: 4,
    openingPoolMin: 16,
    auctionTopCount: 1, // Phase 1 highlights the 1 Rare Phenomenon!
    auctionDurationSec: 25,
    auctionAntiSnipeSec: 8,
    auctionAiTickIntervalMs: 1350,
    rareOffsetMinPP: 10,
    rareOffsetMaxPP: 18,
    vagabondMinPP: 10,
    vagabondMaxPP: 20,
    vagabondPriceMin: 350,
    vagabondPriceMax: 550,
    sellMultiplier: 0.7, // -30% shady market discount on direct resale!
    baseHumanPrice: 200,
    ppPriceMultiplier: 17,
    ppExponentialFactor: 1.75, // Vagabonds (PP 10-20) ~₵350-₵550; PP 40 ~₵2.2k; PP 50 ~₵3.5k-₵4.8k; PP 70+ ~₵7.5k-₵13k+
    famePriceMultiplier: 36,
    titlePriceBonus: 750,
    perkPriceBonus: 280,
    traitRarityMultipliers: {
      Comum: 1.0,
      Incomum: 1.12,
      Raro: 1.28,
      Épico: 1.48,
    } as Record<TraitRarity, number>,
    minHumanPrice: 350,
    auctionMinIncrement: 100,
    auctionBigIncrement: 350,
  },

  // Aging & Natural Old-Age Mortality
  aging: {
    minSpawnAge: 18,
    maxSpawnAge: 62,
    oldAgeStart: 80,
    maxNaturalAge: 110,
    // Probability of dying of old age at age 80 -> scales quadratically to 100% at age 110
    oldAgeBaseChance: 0.04,
  },

  // Cars, Slots & Structural Chassis Degradation per Explosion
  cars: {
    basePrices: {
      standard: 1200,
      interceptor: 1550,
      showcar: 1750,
      tank: 2050,
    } as Record<CarArchetypeId, number>,
    carSellMultiplier: 0.55,
    secondSlotUnlockCost: 6800,
    repairCostPerHp: 13, // e.g., repairing 50 HP = ₵650
    rebuildCostRatio: 0.4, // 40% of car base price to salvage an exploded chassis
    // Permanent max recoverable HP cap after 0, 1, 2, 3, 4, 5, 6+ explosions in a season
    explosionRecoveryCaps: [1.0, 0.8, 0.6, 0.45, 0.3, 0.2, 0.1] as readonly number[],
    // When a human acts as BOTH driver and mechanic, max repair per step is penalized
    dualRoleRepairEfficiency: 0.72,
    legendaryLowHpStartThreshold: 0.31, // Finishing alive after starting <= 30% HP unlocks unique title!
  },

  // Mechanic auto-evolution, Upgrade Tiers & Multi-Mechanic Synergy
  mechanics: {
    tierThresholds: [0, 40, 70] as readonly [number, number, number], // Tier 1, 2, 3
    xpPerRaceWorked: 2,
    xpPerRebuildBonus: 3,
    maxTradeoffReduction: 0.55, // At 100 Mecanica, cuts upgrade penalties by 55%
    extraMechanicRepairDiscount: 0.2, // Each extra dedicated mechanic cuts repair cost by 20% (max 40%)
    maxRepairDiscount: 0.4,
    extraMechanicTradeoffBonus: 0.1, // +10% extra trade-off reduction per helper mechanic
    salaryPerRaceBase: 75,
    salaryPerMechanicSkill: 2.5,
  },

  // Upgrades (always with real trade-offs!)
  upgrades: {
    bullets: {
      key: 'bullets',
      name: 'Cofre Extra de Balas',
      shortDesc: '+50 balas por nível (calibrado)',
      tradeoffDesc: '+₵70 recarga/corrida e -0,4 aceleração',
      availableAtOpening: true,
      maxLevel: 3,
      tierRequiredByLevel: [1, 1, 2],
      costs: [450, 850, 1450],
      bulletsPerLevel: 50,
      accelPenaltyPerLevel: 0.4,
      ammoRestockExtraPerLevel: 70,
    },
    armor: {
      key: 'armor',
      name: 'Placas de Blindagem',
      shortDesc: '+12 HP máx e +1,2 Defesa por nível',
      tradeoffDesc: '-4 km/h velocidade máx por nível',
      availableAtOpening: true,
      maxLevel: 3,
      tierRequiredByLevel: [1, 2, 3],
      costs: [600, 1200, 2100],
      maxHpPerLevel: 12,
      defensePerLevel: 1.2,
      speedPenaltyPerLevel: 4,
    },
    style: {
      key: 'style',
      name: 'Kit Estético 8K & Neon',
      shortDesc: '+12% Audiência e mais Sponsor Drops',
      tradeoffDesc: '-0,025 grip em curva por nível',
      availableAtOpening: true,
      maxLevel: 3,
      tierRequiredByLevel: [1, 2, 3],
      costs: [500, 1050, 1900],
      stylePerLevel: 0.12,
      gripPenaltyPerLevel: 0.025,
    },
    engine: {
      key: 'engine',
      name: 'Turbo Sobrecarregado',
      shortDesc: '+7 km/h vel. máx e +1,0 aceleração',
      tradeoffDesc: '-0,6 Defesa estrutural por nível',
      availableAtOpening: false,
      maxLevel: 3,
      tierRequiredByLevel: [1, 2, 3],
      costs: [800, 1550, 2600],
      topSpeedKmhPerLevel: 7,
      accelPerLevel: 1.0,
      defensePenaltyPerLevel: 0.6,
    },
    chassis: {
      key: 'chassis',
      name: 'Suspensão & Pneus de Pista',
      shortDesc: '+0,045 grip em curvas por nível',
      tradeoffDesc: '-2 km/h velocidade final por nível',
      availableAtOpening: false,
      maxLevel: 3,
      tierRequiredByLevel: [1, 2, 3],
      costs: [750, 1450, 2400],
      gripPerLevel: 0.045,
      speedPenaltyPerLevel: 2,
    },
    ordnance: {
      key: 'ordnance',
      name: 'Rack Pesado de Explosivos',
      shortDesc: '+1 Mina/nv (+1 Míssil no Nv 3)',
      tradeoffDesc: '-0,9 aceleração e +₵110 recarga/corrida',
      availableAtOpening: false,
      maxLevel: 3,
      tierRequiredByLevel: [2, 2, 3],
      costs: [1100, 1950, 3200],
      minesPerLevel: 1,
      missilesAtMax: 1,
      accelPenaltyPerLevel: 0.9,
      ammoRestockExtraPerLevel: 110,
    },
    ergonomics: {
      key: 'ergonomics',
      name: 'Cabine Ergonômica',
      shortDesc: '-14% fadiga de Estamina por nível',
      tradeoffDesc: '-2 km/h velocidade por peso extra',
      availableAtOpening: false,
      maxLevel: 3,
      tierRequiredByLevel: [2, 3, 3],
      costs: [700, 1300, 2100],
      staminaDrainFactorPerLevel: 0.14,
      speedPenaltyPerLevel: 2,
    },
  } as Record<UpgradeKey, UpgradeSpec>,

  // Per-race Economy (TV Quota driven by Team Fame + Audience; Fixed costs — calibrated for Hardcore Dent Garage!)
  economy: {
    tvQuotaBase: 270,
    tvQuotaPerTeamFame: 13,
    tvQuotaPerAudienceM: 0.11,
    ammoRestockBasePerCar: 160,
    sponsorPayoutScale: 1.0,
    seasonChampionPrizeCash: 2800,
    teamChampionPrizeCash: 6500, // 1st place in Constructor Standings below
    // End-of-season Constructor Standings Prize Pool (1st -> 10th; bottom 2 get ₵0!)
    constructorStandingsPrizes: [6500, 4800, 3500, 2400, 1600, 1000, 500, 200, 0, 0] as readonly number[],
    teamFameGainFromAudienceDivisor: 1250,
    teamFameGainPerWin: 3,
    teamFameGainPerPodium: 2,
    teamFameGainPerKill: 1,
    teamFameDecayOffseason: 5,
    teamFameBottom3ExtraDecay: 3,
    // Dynamic Fame Rules (Pilot <-> Team link, transfer impact, bad-race erosion & Marketing shield!)
    fame: {
      driverAudienceDivisor: 420,
      driverWinGain: 4,
      driverKillGain: 2,
      driverFamousKillBonus: 2,
      teamBuyPilotFameRatio: 0.1, // Buying a famous driver gives +10% of their Fame to team (1x/season)
      teamSellPilotFameRatio: 0.15, // Selling/releasing a famous driver costs -15% of their Fame!
      teamOutsideTop5Loss: 1, // 6th-8th -> -1 Fame/race (shielded by Marketing Nv 1+!)
      teamOutsideTop8Loss: 2, // 9th+ -> -2 Fame/race (shielded by Marketing Nv 2+!)
      teamCarExplodedLoss: 1, // Each exploded car costs -1 Team Fame
      marketingShieldPerLevel: [0, 1, 2, 3] as readonly number[],
      driverMildDryDecay: 4, // 1-2 seasons without win
      driverHeavyDryDecay: 10, // 3+ seasons without win
      driverBenchDecay: 8, // Year off-track (mechanic/reserve/free agent)
    },
    // Rare Titles 2.0 Thresholds & Permanent Legend Fame Floors
    titles: {
      legendChampionships: 10, // 10x Champion -> Legendary Title + Fame locked at 100 forever!
      killerCareerKills: 10,
      killerFamousKills: 6,
      killerSingleRaceTriple: 3,
      survivorSeasonsMin: 3,
      survivorRacesMin: 24, // 3 full seasons without ever finishing Top 5 in championship!
      survivorNearDeathsMin: 20,
      showmanCountMin: 20,
      showmanAudienceMin: 50000, // 50B accumulated audience
      chaosLuckySavesMin: 8,
      chaosNearDeathsMin: 12,
      mechanicSkillMin: 85,
      mechanicRebuildsMin: 6,
      fameFloorByCategory: {
        legend: 100,
        champion1: 50,
        champion2: 65,
        champion3Plus: 80,
        killer: 40,
        showman: 40,
        survivor: 35,
        chaos: 30,
        mechanic: 25,
      },
      priceBonusByCategory: {
        legend: 3500,
        champion: 1400,
        killer: 1000,
        showman: 950,
        survivor: 850,
        chaos: 750,
        mechanic: 800,
      },
    },
    // Alien Mafia Loan Shark thresholds!
    bankruptcyDebtLimit: -10000, // Closing/starting offseason at <= -₵10.000 -> Mafia comes to collect!
    mafiaWarnThreshold: -2500,
    mafiaDangerThreshold: -6000,
    aiBankruptcyDebtLimit: -3500,
  },

  // HQ / Housing Downgrade (Demolition costs upfront cash, ZERO refund, reduces future per-race upkeep!)
  downgrade: {
    demolitionFeeRatio: 0.2,
  },

  // Progressive 3-Season Malnutrition Curve for Cheap Industrial Rations ("Lixo")
  malnutrition: {
    cheapRaceGain: 1,
    standardRaceRecovery: 1,
    premiumRaceRecovery: 2,
    stage1Threshold: 6, // ~1 season on cheap rations -> Desnutrido
    stage2Threshold: 14, // ~2 seasons -> Debilitado (15% year-end death risk)
    stage3Threshold: 21, // ~3 seasons -> Inanição Crítica (85% year-end death, 35%/race collapse!)
    stage1SkillPenalty: 4,
    stage2SkillPenalty: 10,
    stage3SkillPenalty: 18,
    stage1StaminaMult: 1.15,
    stage2StaminaMult: 1.35,
    stage3StaminaMult: 1.6,
    stage2YearEndDeathChance: 0.15,
    stage3YearEndDeathChance: 0.85,
    stage3RaceCollapseChance: 0.35,
  },

  // Rations (adjustable per race in Office)
  rations: {
    cheap: {
      id: 'cheap' as RationLevelId,
      name: 'Ração Industrial (Lixo)',
      costPerHuman: 50,
      staminaDrainMultiplier: 1.15,
      fearChanceMod: 0.12,
      desc: 'Baratíssima, mas causa Desnutrição (1T), Debilidade (2T) e Inanição letal (3T)!',
    },
    standard: {
      id: 'standard' as RationLevelId,
      name: 'Ração Padrão da Liga',
      costPerHuman: 135,
      staminaDrainMultiplier: 1.0,
      fearChanceMod: 0.0,
      desc: 'Nutrição básica sintética sem penalidades.',
    },
    premium: {
      id: 'premium' as RationLevelId,
      name: 'Dieta Terráquea Premium',
      costPerHuman: 290,
      staminaDrainMultiplier: 0.85,
      fearChanceMod: -0.15,
      desc: 'Comida real! Menos fadiga e moral blindada.',
    },
  },

  // Housing Upgrades (permanent comfort vs exploitation + HUMAN ROSTER SLOTS!)
  housing: [
    {
      level: 1 as const,
      name: 'Jaula Metálica',
      humanSlots: 3,
      upgradeCost: 0,
      upkeepPerRace: 55,
      fearReduction: 0,
      resaleBonus: 0,
      desc: 'Máx. 3 humanos na equipe. Custo mínimo no ferro frio.',
    },
    {
      level: 2 as const,
      name: 'Beliche Simples',
      humanSlots: 4,
      upgradeCost: 1650,
      upkeepPerRace: 165,
      fearReduction: 0.15,
      resaleBonus: 0.08,
      desc: 'Máx. 4 humanos • reduz trauma e valoriza revenda (+8%).',
    },
    {
      level: 3 as const,
      name: 'Dormitório Terráqueo',
      humanSlots: 5,
      upgradeCost: 4000,
      upkeepPerRace: 330,
      fearReduction: 0.35,
      resaleBonus: 0.18,
      desc: 'Máx. 5 humanos • camas reais e +18% no valor de revenda.',
    },
    {
      level: 4 as const,
      name: 'Suíte VIP Holográfica',
      humanSlots: 6,
      upgradeCost: 7800,
      upkeepPerRace: 580,
      fearReduction: 0.6,
      resaleBonus: 0.3,
      desc: 'Máx. 6 humanos • luxo de astros (+30% revenda, quase sem trauma).',
    },
  ],

  // Pre-race single-use Consumables (Luck micro-boosts & morale!)
  consumables: [
    {
      id: 'four_leaf_clover',
      name: 'Trevo de 4 Folhas Contrabandeado',
      description: '+3 Sorte na próxima corrida.',
      cost: 280,
      luckBoost: 3,
    },
    {
      id: 'family_visit',
      name: 'Autorizar Visita da Família',
      description: '+4 Sorte na próxima corrida e cura traço Medroso.',
      cost: 520,
      luckBoost: 4,
      curesFear: true,
    },
    {
      id: 'alien_energy',
      name: 'Energético Alienígena Duplo',
      description: '+8 Estamina efetiva (menos fadiga) na próxima corrida.',
      cost: 340,
      staminaBoost: 8,
    },
    {
      id: 'spotlight_interview',
      name: 'Entrevista no Holofote 8K',
      description: '+25% de Audiência gerada na próxima corrida.',
      cost: 460,
      audienceMultiplier: 1.25,
    },
  ] as readonly ConsumableSpec[],

  // Extra HQ Facilities (Phase 3C: Training, Marketing, Aesthetics, Gift Shop)
  facilities: {
    training: {
      key: 'training' as FacilityKey,
      name: 'Centro de Treinamento',
      shortDesc: 'Treina Reservas (+1/+2/+3 skill/corrida) e +1 XP extra no Nv 3',
      costs: [2600, 5200, 8800],
      upkeepPerRace: [0, 140, 290, 480],
      reserveSkillGain: [0, 1, 2, 3],
    },
    marketing: {
      key: 'marketing' as FacilityKey,
      name: 'Publicidade & Marketing',
      shortDesc: '+15%/+30%/+45% ganho de Fama da Equipe e mais Sponsor Drops',
      costs: [2400, 4800, 8200],
      upkeepPerRace: [0, 120, 250, 420],
      fameGainMultiplier: [1.0, 1.15, 1.3, 1.45],
    },
    aesthetics: {
      key: 'aesthetics' as FacilityKey,
      name: 'Estética Automotiva',
      shortDesc: '+10%/+20%/+30% Estilo/Audiência nos carros na pista',
      costs: [2200, 4500, 7800],
      upkeepPerRace: [0, 110, 230, 390],
      carStyleBonus: [0, 0.1, 0.2, 0.3],
    },
    giftshop: {
      key: 'giftshop' as FacilityKey,
      name: 'Loja de Gifts & Merch',
      shortDesc: 'Receita passiva por etapa baseada na Fama (₵5/₵10/₵16 × Fama)',
      costs: [3200, 6400, 10800],
      upkeepPerRace: [0, 120, 260, 440],
      incomePerFame: [0, 5, 10, 16],
    },
  },

  // Lap-1 Galactic Betting (bet on ANY pilot before weapons unlock!)
  betting: {
    stakeOptions: [100, 250, 500, 1000] as readonly number[],
    minOdds: 1.8,
    maxOdds: 9.5,
  },

  // Failed Franchise Buyout Auction (+1 Satellite Team max!)
  franchiseBuyout: {
    baseStartingBid: 6500,
    bidIncrement: 750,
    dividendRate: 0.35, // Parent holding earns 35% of satellite team's net TV+sponsor revenue
  },

  // AI Economic Behavior for the 9 Rival Alien Owners
  ai: {
    bidMaxCashFraction: 0.65,
    upgradeCashReserve: 2400,
    repairTriggerRatio: 0.85,
    buySecondSlotThreshold: 10200,
    bankruptcyNewOwnerCash: 2600,
    // Tier-scaled starting capital injected when a new Backup Alien owner takes over a bankrupt franchise!
    bankruptcyInjectionByLevel: {
      1: 8500,
      2: 7500,
      3: 6200,
      4: 5200,
      5: 4500,
      6: 4000,
      7: 3500,
      8: 3200,
      9: 2800,
      10: 2500,
    } as Record<number, number>,
  },
} as const;
