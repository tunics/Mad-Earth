import type { FacilityKey, UpgradeKey } from './balanceConfig';
import type { AlienExecutive, CareerState, CareerTeamState } from './careerTypes';

export interface AiTeamDoctrine {
  id: string;
  label: string;
  tagline: string;
  badgeColor: string;
  /** Minimum cash cushion this owner tries to keep before discretionary spending */
  cashFloor: number;
  /** Cash threshold below which crisis downsizing/cheap-ration mode activates */
  crisisFloor: number;
  /** Min PP upgrade required to replace an existing living starter driver */
  pilotChurnMinDeltaPP: number;
  /** Multiplier on perceived market value when bidding in Live Auctions */
  auctionAggression: number;
  /** Preferred max housing level (e.g., SOP stays gritty in Nv 2, BLS wants VIP Nv 4) */
  maxHousingTarget: 1 | 2 | 3 | 4;
  /** Cash level at which this team pampers humans with Premium rations */
  preferPremiumCash: number;
  /** Whether this team readily puts drivers/reserves up for Phase 3 Auction */
  sellsSurplusDrivers: boolean;
  /** Whether this team favors hiring a 2nd dedicated mechanic / hunting Tier 3 mechanic */
  mechanicPriority: number;
  /** Preferred car upgrade installation sequence */
  upgradeOrder: UpgradeKey[];
  /** Relative appeal weights for each investment category in the Score Budget Planner */
  weights: {
    carUpgrade: number;
    giftshop: number;
    marketing: number;
    aesthetics: number;
    training: number;
    housing: number;
    secondSlot: number;
    pilotSwap: number;
    mechanicHunt: number;
    reserveHire: number;
  };
}

/**
 * 10 UNIQUE FRANCHISE MANAGEMENT DOCTRINES
 * Grounded directly in each franchise's lore & Alien CEO personality!
 */
export const TEAM_DOCTRINES: Record<string, AiTeamDoctrine> = {
  bls: {
    id: 'bls',
    label: 'Império 8K',
    tagline: 'Luxo corporativo, Sede maximizada, astros famosos e 2 carros de vitrine.',
    badgeColor: '#e6b422',
    cashFloor: 6000,
    crisisFloor: 2000,
    pilotChurnMinDeltaPP: 5,
    auctionAggression: 1.22,
    maxHousingTarget: 4,
    preferPremiumCash: 10500,
    sellsSurplusDrivers: true,
    mechanicPriority: 1.25,
    upgradeOrder: ['style', 'chassis', 'engine', 'armor', 'ergonomics', 'bullets', 'ordnance'],
    weights: {
      carUpgrade: 1.2,
      giftshop: 1.35,
      marketing: 1.3,
      aesthetics: 1.45,
      training: 1.05,
      housing: 1.25,
      secondSlot: 1.35,
      pilotSwap: 1.25,
      mechanicHunt: 1.25,
      reserveHire: 1.15,
    },
  },
  bmd: {
    id: 'bmd',
    label: 'Máquina Bélica',
    tagline: 'Poder de fogo, Mecânico Tier 3, Treinamento pesado e pilotos assassinos.',
    badgeColor: '#dc2626',
    cashFloor: 4500,
    crisisFloor: 1500,
    pilotChurnMinDeltaPP: 6,
    auctionAggression: 1.18,
    maxHousingTarget: 3,
    preferPremiumCash: 12000,
    sellsSurplusDrivers: true,
    mechanicPriority: 1.45,
    upgradeOrder: ['armor', 'ordnance', 'bullets', 'engine', 'chassis', 'ergonomics', 'style'],
    weights: {
      carUpgrade: 1.45,
      giftshop: 1.15,
      marketing: 0.9,
      aesthetics: 0.75,
      training: 1.4,
      housing: 1.0,
      secondSlot: 1.35,
      pilotSwap: 1.15,
      mechanicHunt: 1.45,
      reserveHire: 1.25,
    },
  },
  orn: {
    id: 'orn',
    label: 'Aristocrata Compulsivo',
    tagline: 'Troca piloto como roupa, torra quase todo o caixa em Showcars, Estética e leilões!',
    badgeColor: '#ff6b00',
    cashFloor: 2500,
    crisisFloor: 900,
    pilotChurnMinDeltaPP: 4,
    auctionAggression: 1.28,
    maxHousingTarget: 4,
    preferPremiumCash: 8500,
    sellsSurplusDrivers: true,
    mechanicPriority: 1.2,
    upgradeOrder: ['style', 'engine', 'chassis', 'bullets', 'armor', 'ergonomics', 'ordnance'],
    weights: {
      carUpgrade: 1.35,
      giftshop: 1.25,
      marketing: 1.35,
      aesthetics: 1.5,
      training: 1.0,
      housing: 1.2,
      secondSlot: 1.3,
      pilotSwap: 1.6,
      mechanicHunt: 1.2,
      reserveHire: 1.05,
    },
  },
  kfk: {
    id: 'kfk',
    label: 'Planilha Conservadora',
    tagline: 'Segura colchão gigante de ₵10.500+, prioriza ROI (Gift Shop) e raramente troca elenco.',
    badgeColor: '#00e5ff',
    cashFloor: 10500,
    crisisFloor: 3500,
    pilotChurnMinDeltaPP: 12,
    auctionAggression: 0.82,
    maxHousingTarget: 3,
    preferPremiumCash: 19000,
    sellsSurplusDrivers: false,
    mechanicPriority: 1.3,
    upgradeOrder: ['armor', 'ergonomics', 'chassis', 'engine', 'bullets', 'style', 'ordnance'],
    weights: {
      carUpgrade: 1.1,
      giftshop: 1.6,
      marketing: 1.1,
      aesthetics: 0.85,
      training: 1.25,
      housing: 0.9,
      secondSlot: 1.1,
      pilotSwap: 0.55,
      mechanicHunt: 1.2,
      reserveHire: 1.0,
    },
  },
  sop: {
    id: 'sop',
    label: 'Caos no Limite',
    tagline: 'Zero luxo! Vive no fio da navalha torrando tudo em velocidade, explosivos e anarquia.',
    badgeColor: '#ff4d94',
    cashFloor: 1000,
    crisisFloor: 400,
    pilotChurnMinDeltaPP: 5,
    auctionAggression: 1.14,
    maxHousingTarget: 2,
    preferPremiumCash: 18000,
    sellsSurplusDrivers: true,
    mechanicPriority: 0.95,
    upgradeOrder: ['engine', 'ordnance', 'bullets', 'chassis', 'armor', 'style', 'ergonomics'],
    weights: {
      carUpgrade: 1.55,
      giftshop: 0.95,
      marketing: 0.85,
      aesthetics: 0.65,
      training: 1.15,
      housing: 0.55,
      secondSlot: 1.15,
      pilotSwap: 1.25,
      mechanicHunt: 0.95,
      reserveHire: 0.8,
    },
  },
  nkd: {
    id: 'nkd',
    label: 'Apostador All-In',
    tagline: 'Lances agressivos em leilões por Sortudos/Oportunistas; vende piloto quando aperta.',
    badgeColor: '#39ff14',
    cashFloor: 1500,
    crisisFloor: 500,
    pilotChurnMinDeltaPP: 5,
    auctionAggression: 1.32,
    maxHousingTarget: 3,
    preferPremiumCash: 12000,
    sellsSurplusDrivers: true,
    mechanicPriority: 1.0,
    upgradeOrder: ['engine', 'style', 'ordnance', 'chassis', 'bullets', 'armor', 'ergonomics'],
    weights: {
      carUpgrade: 1.25,
      giftshop: 1.25,
      marketing: 1.3,
      aesthetics: 1.2,
      training: 0.9,
      housing: 0.9,
      secondSlot: 1.15,
      pilotSwap: 1.45,
      mechanicHunt: 1.0,
      reserveHire: 0.95,
    },
  },
  trw: {
    id: 'trw',
    label: 'Hooligan Impulsivo',
    tagline: 'Caixa curto, compra armas no impulso e sobrevive na porrada com vagabundos se apertar.',
    badgeColor: '#e0b828',
    cashFloor: 900,
    crisisFloor: 350,
    pilotChurnMinDeltaPP: 7,
    auctionAggression: 1.05,
    maxHousingTarget: 2,
    preferPremiumCash: 16000,
    sellsSurplusDrivers: true,
    mechanicPriority: 0.9,
    upgradeOrder: ['bullets', 'engine', 'armor', 'ordnance', 'chassis', 'style', 'ergonomics'],
    weights: {
      carUpgrade: 1.4,
      giftshop: 1.0,
      marketing: 0.85,
      aesthetics: 0.6,
      training: 1.05,
      housing: 0.65,
      secondSlot: 1.05,
      pilotSwap: 1.05,
      mechanicHunt: 0.9,
      reserveHire: 0.75,
    },
  },
  '7th': {
    id: '7th',
    label: 'Culto Devoto (Leal)',
    tagline: 'Quase nunca demite piloto vivo; investe em Tanques, Blindagem e Treino dos iniciados.',
    badgeColor: '#a855f7',
    cashFloor: 3500,
    crisisFloor: 1100,
    pilotChurnMinDeltaPP: 14,
    auctionAggression: 0.95,
    maxHousingTarget: 3,
    preferPremiumCash: 13000,
    sellsSurplusDrivers: false,
    mechanicPriority: 1.15,
    upgradeOrder: ['armor', 'ergonomics', 'ordnance', 'chassis', 'bullets', 'engine', 'style'],
    weights: {
      carUpgrade: 1.35,
      giftshop: 1.1,
      marketing: 0.95,
      aesthetics: 0.9,
      training: 1.4,
      housing: 1.0,
      secondSlot: 1.05,
      pilotSwap: 0.35,
      mechanicHunt: 1.15,
      reserveHire: 1.2,
    },
  },
  ham: {
    id: 'ham',
    label: 'Sucateiro Sobrevivente',
    tagline: 'Sempre no limite! Garimpa pechinchas, remenda sucata e só expande se engrenar de vez.',
    badgeColor: '#d4b483',
    cashFloor: 600,
    crisisFloor: 250,
    pilotChurnMinDeltaPP: 8,
    auctionAggression: 0.9,
    maxHousingTarget: 2,
    preferPremiumCash: 17000,
    sellsSurplusDrivers: true,
    mechanicPriority: 0.9,
    upgradeOrder: ['armor', 'bullets', 'chassis', 'engine', 'ergonomics', 'ordnance', 'style'],
    weights: {
      carUpgrade: 1.35,
      giftshop: 1.1,
      marketing: 0.9,
      aesthetics: 0.55,
      training: 0.9,
      housing: 0.6,
      secondSlot: 0.95,
      pilotSwap: 0.9,
      mechanicHunt: 0.95,
      reserveHire: 0.75,
    },
  },
  dnt: {
    id: 'dnt',
    label: 'Azarão Guerreiro',
    tagline: 'Sobrevivência na sarjeta intergaláctica — cada crédito conta pra escapar dos agiotas.',
    badgeColor: '#facc15',
    cashFloor: 500,
    crisisFloor: 200,
    pilotChurnMinDeltaPP: 8,
    auctionAggression: 0.88,
    maxHousingTarget: 2,
    preferPremiumCash: 15000,
    sellsSurplusDrivers: true,
    mechanicPriority: 0.95,
    upgradeOrder: ['armor', 'chassis', 'bullets', 'engine', 'ergonomics', 'style', 'ordnance'],
    weights: {
      carUpgrade: 1.35,
      giftshop: 1.15,
      marketing: 1.0,
      aesthetics: 0.75,
      training: 0.95,
      housing: 0.7,
      secondSlot: 1.0,
      pilotSwap: 0.9,
      mechanicHunt: 1.0,
      reserveHire: 0.85,
    },
  },
};

const PERSONALITY_TO_TEMPLATE: Record<AlienExecutive['personality'], string> = {
  media: 'bls',
  warlord: 'bmd',
  sadist: 'orn',
  bureaucrat: 'kfk',
  punk: 'sop',
  gambler: 'nkd',
  scrapper: 'trw',
  occult: '7th',
  underdog: 'dnt',
};

/**
 * Resolves the active management doctrine for a team:
 * - If the original franchise owner is still in charge -> uses the canonical franchise doctrine.
 * - If a Backup Alien took over after bankruptcy -> inherits the new owner's personality doctrine!
 */
export function getEffectiveTeamDoctrine(career: CareerState, team: CareerTeamState): AiTeamDoctrine {
  const alien = career.aliens[team.ownerAlienId];
  if (alien?.isBackup) {
    const templateId = PERSONALITY_TO_TEMPLATE[alien.personality] ?? team.teamId;
    const base = TEAM_DOCTRINES[templateId] ?? TEAM_DOCTRINES.dnt;
    return {
      ...base,
      label: `${base.label} (Novo Dono)`,
    };
  }
  return TEAM_DOCTRINES[team.teamId] ?? TEAM_DOCTRINES.dnt;
}

export function getDoctrineFacilityWeight(doctrine: AiTeamDoctrine, key: FacilityKey): number {
  return doctrine.weights[key];
}
