import type {
  CarArchetypeId,
  CarSpec,
  DriverGender,
  DriverProfile,
  PermanentTraitId,
  SkillKey,
  TeamDefinition,
  TraitDefinition,
  TraitId,
  VoiceBankId,
} from './types';
import { SeededRng } from './rng';

export const CAR_ARCHETYPES: Record<CarArchetypeId, CarSpec> = {
  standard: {
    id: 'standard',
    name: 'Padrão (Equilibrado)',
    shortLabel: 'PADRÃO',
    topSpeedKmh: 292,
    acceleration: 26.1,
    braking: 36.2,
    grip: 1.01,
    massKg: 1250,
    maxHp: 108,
    defense: 6,
    missiles: 1,
    mines: 3,
    bullets: 430,
    styleMultiplier: 1.0,
  },
  interceptor: {
    id: 'interceptor',
    name: 'Interceptor Leve',
    shortLabel: 'INTERCEPTOR',
    topSpeedKmh: 298,
    acceleration: 27.4,
    braking: 37.2,
    grip: 1.01,
    massKg: 960,
    maxHp: 92,
    defense: 4,
    missiles: 1,
    mines: 2,
    bullets: 370,
    styleMultiplier: 1.04,
  },
  tank: {
    id: 'tank',
    name: 'Tanque Blindado',
    shortLabel: 'TANQUE',
    topSpeedKmh: 289,
    acceleration: 25.2,
    braking: 35.6,
    grip: 1.0,
    massKg: 1750,
    maxHp: 124,
    defense: 8,
    missiles: 1,
    mines: 4,
    bullets: 500,
    styleMultiplier: 0.98,
  },
  showcar: {
    id: 'showcar',
    name: 'Showcar Galáctico',
    shortLabel: 'SHOWCAR',
    topSpeedKmh: 290,
    acceleration: 26.0,
    braking: 36.6,
    grip: 1.01,
    massKg: 1120,
    maxHp: 98,
    defense: 5,
    missiles: 1,
    mines: 3,
    bullets: 430,
    styleMultiplier: 1.24,
  },
};

export const TEAMS: TeamDefinition[] = [
  {
    id: 'bls',
    level: 1,
    name: 'Blessed Slaughter',
    hudName: 'Blessed Slaughter',
    code: 'BLS',
    primaryColor: '#f2efe9',
    accentColor: '#e6b422',
    defaultCars: ['showcar', 'standard'],
    vibe: 'Império da mídia galáctica — morte higienizada em 8K.',
  },
  {
    id: 'bmd',
    level: 2,
    name: 'Blood Meridian',
    hudName: 'Blood Meridian',
    code: 'BMD',
    primaryColor: '#22222a',
    accentColor: '#d91e2a',
    defaultCars: ['tank', 'interceptor'],
    vibe: 'Cartel bélico frio e cruel — pista como campo de testes.',
  },
  {
    id: 'orn',
    level: 3,
    name: 'Orange Nitro',
    hudName: 'Orange Nitro',
    code: 'ORN',
    primaryColor: '#ff6b00',
    accentColor: '#f5f5f5',
    defaultCars: ['showcar'],
    vibe: 'Aristocracia sádica atrás de espetáculo estético.',
  },
  {
    id: 'kfk',
    level: 4,
    name: 'Kafka Logistics',
    hudName: 'Kafka Logistics',
    code: 'KFK',
    primaryColor: '#4a5b6c',
    accentColor: '#00e5ff',
    defaultCars: ['standard'],
    vibe: 'Seguradora burocrática — óbito dá abatimento fiscal.',
  },
  {
    id: 'sop',
    level: 5,
    name: 'Soap & Shrapnel',
    hudName: 'Soap & Shrapnel',
    code: 'SOP',
    primaryColor: '#ff4d94',
    accentColor: '#18181b',
    defaultCars: ['interceptor'],
    vibe: 'Caos punk-niilista obcecado em destruir o topo.',
  },
  {
    id: 'nkd',
    level: 6,
    name: 'Naked Cartel',
    hudName: 'Naked Cartel',
    code: 'NKD',
    primaryColor: '#39ff14',
    accentColor: '#d4ff00',
    defaultCars: ['showcar'],
    vibe: 'Cartel lisérgico de combustível adulterado e apostas.',
  },
  {
    id: 'trw',
    level: 7,
    name: 'Trainwreck Sports',
    hudName: 'Trainwreck Sports',
    code: 'TRW',
    primaryColor: '#e0b828',
    accentColor: '#a6341b',
    defaultCars: ['interceptor'],
    vibe: 'Hooligans barulhentos e sujos vivendo de apostas de bar.',
  },
  {
    id: '7th',
    level: 8,
    name: '7th of the 7th',
    hudName: '7th of the 7th',
    code: '7TH',
    primaryColor: '#254b82',
    accentColor: '#a855f7',
    defaultCars: ['tank'],
    vibe: 'Culto ocultista-heavy metal que trata o asfalto como ritual.',
  },
  {
    id: 'ham',
    level: 9,
    name: 'Ham on Rye Scrapyard',
    hudName: 'Ham on Rye',
    code: 'HAM',
    primaryColor: '#8d5524',
    accentColor: '#d4b483',
    defaultCars: ['tank'],
    vibe: 'Oficina fétida de ressaca, sucata soldada e ódio de classe.',
  },
  {
    id: 'dnt',
    level: 10,
    name: 'Dent Garage',
    hudName: 'Dent Garage',
    code: 'DNT',
    primaryColor: '#6b7280',
    accentColor: '#facc15',
    defaultCars: ['standard'],
    vibe: 'Sarjeta intergaláctica — lataria amassada tentando virar lenda.',
  },
];

export const WILDCARD_TEAMS: TeamDefinition[] = [
  {
    id: 'snc',
    level: 11,
    name: 'Sancho Motors',
    hudName: 'Sancho Motors',
    code: 'SNC',
    primaryColor: '#0d9488',
    accentColor: '#fcd34d',
    defaultCars: ['standard'],
    isWildcard: true,
    vibe: 'Convidado teimoso atacando moinhos de vento.',
  },
  {
    id: 'doe',
    level: 12,
    name: 'John Doe Racing',
    hudName: 'John Doe',
    code: 'DOE',
    primaryColor: '#94a3b8',
    accentColor: '#ef4444',
    defaultCars: ['interceptor'],
    isWildcard: true,
    vibe: 'Corredores anônimos contratados de última hora.',
  },
  {
    id: 'dnc',
    level: 13,
    name: 'Dunce Garage',
    hudName: 'Dunce Garage',
    code: 'DNC',
    primaryColor: '#a16207',
    accentColor: '#38bdf8',
    defaultCars: ['tank'],
    isWildcard: true,
    vibe: 'Iludidos confiando na Roda da Fortuna.',
  },
  {
    id: 'lzr',
    level: 14,
    name: 'Lazarillo Scrap',
    hudName: 'Lazarillo',
    code: 'LZR',
    primaryColor: '#7c2d12',
    accentColor: '#fb923c',
    defaultCars: ['showcar'],
    isWildcard: true,
    vibe: 'Sobreviventes picarescos da periferia orbital.',
  },
];

export const TRAITS: Record<TraitId, TraitDefinition> = {
  Ambicioso: {
    id: 'Ambicioso',
    temporary: false,
    rarity: 'Comum',
    weight: 20,
    bonus: { fama: 8, ataque: 5, velocidade: 3 },
    penalty: { carisma: -5 },
    missilePreference: 0.65,
    ai: {
      aggression: 0.08,
      driftBonus: 0.08,
      brakingRisk: 1.05,
      hazardCaution: 0.0,
      minePreference: 0.9,
      targetStyle: 'leader',
      description: 'Busca ultrapassagens agressivas e foca rivais à frente.',
    },
  },
  Humilde: {
    id: 'Humilde',
    temporary: false,
    rarity: 'Comum',
    weight: 18,
    bonus: { carisma: 8, curvas: 4, estamina: 4 },
    penalty: { ataque: -6 },
    missilePreference: 0.35,
    ai: {
      aggression: -0.09,
      driftBonus: -0.08,
      brakingRisk: 0.96,
      hazardCaution: 0.14,
      minePreference: 0.7,
      targetStyle: 'closest',
      description: 'Pilotagem limpa; só atira em janela muito favorável.',
    },
  },
  Oportunista: {
    id: 'Oportunista',
    temporary: false,
    rarity: 'Incomum',
    weight: 16,
    bonus: { carisma: 5, ataque: 7, curvas: 5, velocidade: 2 },
    penalty: { precisao: -5, estamina: -4 },
    missilePreference: 0.6,
    ai: {
      aggression: 0.07,
      driftBonus: 0.12,
      brakingRisk: 1.03,
      hazardCaution: 0.04,
      minePreference: 1.15,
      targetStyle: 'wounded',
      description: 'Caça alvos já feridos ou derrapando no óleo.',
    },
  },
  Sortudo: {
    id: 'Sortudo',
    temporary: false,
    rarity: 'Incomum',
    weight: 15,
    bonus: { sorte: 20, curvas: 5, sobrevivencia: 4 },
    penalty: { precisao: -3 },
    missilePreference: 0.5,
    ai: {
      aggression: 0.02,
      driftBonus: 0.12,
      brakingRisk: 1.02,
      hazardCaution: 0.04,
      minePreference: 1.0,
      targetStyle: 'closest',
      description: 'Sorte absurda: escapa com HP extra e pode até sobreviver à explosão do carro!',
    },
  },
  Calculista: {
    id: 'Calculista',
    temporary: false,
    rarity: 'Raro',
    weight: 12,
    bonus: { curvas: 6, precisao: 6, estamina: 2 },
    penalty: { velocidade: -3, carisma: -7, fama: -4 },
    missilePreference: 0.55,
    ai: {
      aggression: 0.0,
      driftBonus: -0.18,
      brakingRisk: 0.97,
      hazardCaution: 0.18,
      minePreference: 1.1,
      targetStyle: 'finisher',
      description: 'Traçado cirúrgico; guarda míssil para finalizar feridos.',
    },
  },
  Psicopata: {
    id: 'Psicopata',
    temporary: false,
    rarity: 'Épico',
    weight: 8,
    bonus: { ataque: 12, velocidade: 3, carisma: 5 },
    penalty: { sobrevivencia: -10, precisao: -6 },
    missilePreference: 0.8,
    ai: {
      aggression: 0.22,
      driftBonus: 0.18,
      brakingRisk: 1.1,
      hazardCaution: -0.14,
      minePreference: 1.05,
      targetStyle: 'famous',
      description: 'Cola na traseira, caça famosos e abre fogo sem pensar.',
    },
  },
  Vingativo: {
    id: 'Vingativo',
    temporary: false,
    rarity: 'Raro',
    weight: 6,
    bonus: { ataque: 10, velocidade: 3, fama: 5 },
    penalty: { precisao: -6, sobrevivencia: -8 },
    missilePreference: 0.75,
    ai: {
      aggression: 0.16,
      driftBonus: 0.1,
      brakingRisk: 1.06,
      hazardCaution: -0.06,
      minePreference: 1.0,
      targetStyle: 'revenge',
      description: 'Memoriza quem causou dano nele e busca retaliação direta.',
    },
  },
  Veterano: {
    id: 'Veterano',
    temporary: false,
    rarity: 'Épico',
    weight: 5,
    bonus: { precisao: 6, velocidade: 2, curvas: 4 },
    penalty: { estamina: -8, ataque: -6, sorte: -4 },
    missilePreference: 0.55,
    ai: {
      aggression: 0.04,
      driftBonus: -0.06,
      brakingRisk: 1.01,
      hazardCaution: 0.18,
      minePreference: 1.1,
      targetStyle: 'finisher',
      description: 'Leitura precisa de perigos e frenagem cirúrgica.',
    },
  },
  Destemido: {
    id: 'Destemido',
    temporary: true,
    bonus: { velocidade: 4, estamina: 3, carisma: 5 },
    penalty: { curvas: -6, sobrevivencia: -6 },
    missilePreference: 0.6,
    ai: {
      aggression: 0.09,
      driftBonus: 0.16,
      brakingRisk: 1.11,
      hazardCaution: -0.12,
      minePreference: 0.85,
      targetStyle: 'leader',
      description: 'Freia tarde e disputa curvas no limite absoluto.',
    },
  },
  Medroso: {
    id: 'Medroso',
    temporary: true,
    bonus: { sobrevivencia: 10, estamina: 6 },
    penalty: { velocidade: -6, curvas: -5, ataque: -8 },
    missilePreference: 0.25,
    ai: {
      aggression: -0.14,
      driftBonus: -0.2,
      brakingRisk: 0.88,
      hazardCaution: 0.3,
      minePreference: 1.5,
      targetStyle: 'closest',
      description: 'Evita contato, freia cedo e solta minas defensivas.',
    },
  },
  Showman: {
    id: 'Showman',
    temporary: true,
    bonus: { carisma: 10, fama: 5, velocidade: 5, ataque: 5 },
    penalty: { precisao: -8, sobrevivencia: -8 },
    missilePreference: 0.75,
    ai: {
      aggression: 0.14,
      driftBonus: 0.42,
      brakingRisk: 1.06,
      hazardCaution: -0.08,
      minePreference: 1.0,
      targetStyle: 'famous',
      description: 'Força drifts chamativos e espetáculo armado por audiência.',
    },
  },
};

export const PERMANENT_TRAIT_LIST: PermanentTraitId[] = [
  'Ambicioso',
  'Humilde',
  'Oportunista',
  'Sortudo',
  'Calculista',
  'Psicopata',
  'Vingativo',
  'Veterano',
];

export const FEMALE_FIRST_NAMES_LIST = [
  // Original roster
  'Maria', 'Alice', 'Nina', 'Lia', 'Bia', 'Iris', 'Maya', 'Luna', 'Cora', 'Sofia',
  'Taís', 'Jade', 'Clara', 'Pietra', 'Mila', 'Amara', 'Freya', 'Hana', 'Kira', 'Nora',
  'Yara', 'Olga', 'Helena', 'Lúcia', 'Vânia', 'Lana', 'Eva',
  // International wave
  'Aisha', 'Chloé', 'Zara', 'Mei', 'Nadia', 'Camille', 'Astrid', 'Talia', 'Naomi',
  'Katia', 'Inês', 'Amina', 'Sienna', 'Yuki', 'Roxy', 'Vera', 'Tessa', 'Bianca',
] as const;

export const MALE_FIRST_NAMES_LIST = [
  // Original roster
  'João', 'Danilo', 'Bruno', 'Caio', 'Otávio', 'Davi', 'Theo', 'Gael', 'Noah', 'Vitor',
  'Igor', 'Nando', 'Enzo', 'Hugo', 'Erik', 'Jin', 'Malik', 'Samir', 'Zeca', 'Tadeu',
  'Renan', 'Breno', 'Ciro', 'Diego', 'Levi', 'Mário', 'Caetano', 'Sérgio', 'Túlio', 'Kauan',
  // International wave
  'Mateo', 'Liam', 'Kenji', 'Tariq', 'Soren', 'Dante', 'Viktor', 'Marco', 'Omar', 'Lucas',
  'Bastian', 'Rohan', 'Kael', 'Ivan', 'Hector', 'Tomas', 'Alek', 'Gideon', 'Nico', 'Zane',
] as const;

export const UNISEX_FIRST_NAMES_LIST = [
  'Rafa', 'Duda', 'Akira', 'Alex', 'Sam', 'Kai', 'Robin', 'Morgan',
  'Jordan', 'Riley', 'Sasha', 'Taylor', 'Casey', 'Quinn', 'Skyler', 'Ren',
] as const;

export const FIRST_NAMES: string[] = [
  ...FEMALE_FIRST_NAMES_LIST,
  ...MALE_FIRST_NAMES_LIST,
  ...UNISEX_FIRST_NAMES_LIST,
];

export const FEMALE_FIRST_NAMES = new Set<string>(FEMALE_FIRST_NAMES_LIST);
export const UNISEX_FIRST_NAMES = new Set<string>(UNISEX_FIRST_NAMES_LIST);

const DETUNE_STEPS = [-80, 0, 80] as const;

function hashVoiceSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function inferDriverGender(firstName: string, seedHint: string | number = ''): DriverGender {
  if (UNISEX_FIRST_NAMES.has(firstName)) {
    const h = hashVoiceSeed(`unisex|${firstName}|${seedHint}`);
    return (h & 1) === 0 ? 'F' : 'M';
  }
  return FEMALE_FIRST_NAMES.has(firstName) ? 'F' : 'M';
}

export function assignDriverVoiceProfile(
  firstName: string,
  trait: PermanentTraitId,
  seedHint: string | number
): { gender: DriverGender; voiceBankId: VoiceBankId; voiceDetuneCents: number } {
  const gender = inferDriverGender(firstName, seedHint);
  const hash = hashVoiceSeed(`${firstName}|${trait}|${seedHint}`);

  // Trait affinity: gritty/calm traits lean to bank 2 (m2/f2); fiery/chaotic traits lean to bank 1 (m1/f1)
  let bankIndex: 1 | 2;
  if (trait === 'Veterano' || trait === 'Calculista' || trait === 'Vingativo') {
    bankIndex = 2;
  } else if (trait === 'Psicopata' || trait === 'Ambicioso' || trait === 'Oportunista') {
    bankIndex = 1;
  } else {
    bankIndex = (hash & 1) === 0 ? 1 : 2;
  }

  const voiceBankId: VoiceBankId =
    gender === 'F' ? (bankIndex === 1 ? 'f1' : 'f2') : bankIndex === 1 ? 'm1' : 'm2';
  const voiceDetuneCents = DETUNE_STEPS[(hash >>> 2) % DETUNE_STEPS.length];

  return { gender, voiceBankId, voiceDetuneCents };
}

/**
 * Retro-compatibility helper for older saves whose DriverProfile lacks voice metadata.
 */
export function ensureDriverVoiceProfile(
  driver: DriverProfile
): { gender: DriverGender; voiceBankId: VoiceBankId; voiceDetuneCents: number } {
  if (driver.gender && driver.voiceBankId && typeof driver.voiceDetuneCents === 'number') {
    return {
      gender: driver.gender,
      voiceBankId: driver.voiceBankId,
      voiceDetuneCents: driver.voiceDetuneCents,
    };
  }
  return assignDriverVoiceProfile(driver.firstName, driver.trait, driver.id || driver.name);
}

export const LAST_NAMES = [
  'Silva', 'Santos', 'Rocha', 'Mendes', 'Barros', 'Castro', 'Duarte', 'Valente', 'Navarro', 'Vargas',
  'Nakamura', 'Sato', 'Kim', 'Okafor', 'Volkov', 'Novak', 'Moreau', 'Rossi', 'Muller', 'Storm',
  'Costa', 'Ribeiro', 'Teixeira', 'Nunes', 'Campos', 'Borges', 'Farias', 'Moreira', 'Almeida', 'Lima',
  'Pereira', 'Oliveira', 'Cardoso', 'Azevedo', 'Ferreira', 'Gomes', 'Macedo', 'Siqueira', 'Viana', 'Pinto',
  // International wave
  'Tanaka', 'Kowalski', 'Lefèvre', 'Dubois', 'Lindqvist', 'Al-Mansoor', 'Patel', 'Chen', 'Kovacs', 'Bianchi',
  'Morales', 'Castillo', 'Reyes', 'Olsen', 'Keller', 'Sokolov', 'Haddad', 'Diallo', 'Park', 'Cho',
  'Ramos', 'Vega', 'Cruz', 'Jensen', 'Weber', 'Bauer', 'Mori', 'Serrano', 'Salazar', 'Petrov',
];

export const EARNED_TITLES_CATALOG = {
  legend: [
    'Imortal de Mad Earth', 'Deus do Asfalto', 'O Eterno', 'Mito Galáctico', 'Inalcançável',
    'A Lenda Viva', 'Titã do Death Prix', 'Soberano Absoluto', 'O Escolhido', 'Fênix Suprema',
  ],
  champion: [
    'O Supremo', 'Coroa de Ferro', 'Imbatível', 'Soberano', 'Lenda do Asfalto',
    'Rei da Terra', 'Campeão de Sangue', 'Trono de Sucata', 'Invicto', 'O Único',
    'Imperador do Grid', 'Coroado em Chamas', 'Majestade do Óleo', 'Mestre da Bandeira',
  ],
  survivor: [
    'Osso Duro', 'Imortal', 'Pé-de-Coelho', 'Carcaça Viva', 'Último Suspiro',
    'Inquebrável', 'Cicatriz', 'Barata Atômica', 'Milagre', 'Escapou do Inferno',
    'Sobrevivente Nato', 'Abaixo do Radar', 'Teimoso', 'Casca Grossa',
  ],
  killer: [
    'Abutre', 'Açougueiro', 'Ceifador', 'Mão Pesada', 'Cova Rasa',
    'Chacal', 'Navalha', 'Escorpião', 'Sangue Frio', 'Cão Louco',
    'Matador de Estrelas', 'Carrasco', 'Pólvora Viva', 'Bala Perdida', 'Exterminador',
  ],
  showman: [
    'Faísca', 'Neon', 'Rei da Fumaça', 'Fogo Frio', 'Trovão',
    'Estrela Cadente', 'Holofote', 'Puro Caos', 'Showtime', 'Vórtice',
    'Audiência 8K', 'Ícone Pop', 'Chama Dourada', 'Câmera Lenta',
  ],
  chaos: [
    'Capota', 'Zicado', 'Ferro Velho', 'Sucata', 'Pneu Careca',
    'Bate-Estaca', 'Desastre', 'Lata Amassada', 'Freio Quebrado', 'Olho Torto',
    'Imã de Mina', 'Fumaça Preta', 'Fita Isolante',
  ],
  mechanic: [
    'Mão de Ferro', 'Solda Fria', 'Dr. Sucata', 'Gambiarra Suprema', 'Chave de Ouro',
    'Sopro de Nitro', 'Engenheiro do Caos', 'Alquimista do Óleo', 'Forja Viva', 'Mestre das Peças',
  ],
} as const;

export function formatDriverNames(firstName: string, lastName: string, earnedTitle: string | null) {
  return {
    name: earnedTitle ? `${firstName} "${earnedTitle}" ${lastName}` : `${firstName} ${lastName}`,
    shortName: earnedTitle ? `${firstName} "${earnedTitle}"` : `${firstName} ${lastName}`,
  };
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function getEffectiveSkill(driver: DriverProfile, skill: SkillKey): number {
  let value = driver.skills[skill];
  const perm = TRAITS[driver.trait];
  value += perm.bonus[skill] ?? 0;
  value += perm.penalty[skill] ?? 0;
  if (driver.temporaryTrait) {
    const temp = TRAITS[driver.temporaryTrait];
    value += temp.bonus[skill] ?? 0;
    value += temp.penalty[skill] ?? 0;
  }
  if (skill === 'sorte') {
    value += driver.tempLuckBoost;
  }
  return clamp(Math.round(value), 0, 100);
}

export function getActiveTraits(driver: DriverProfile): TraitDefinition[] {
  const list: TraitDefinition[] = [TRAITS[driver.trait]];
  if (driver.temporaryTrait) {
    list.push(TRAITS[driver.temporaryTrait]);
  }
  return list;
}

export function getMissilePreference(driver: DriverProfile): number {
  return Math.max(...getActiveTraits(driver).map((t) => t.missilePreference));
}

export function buildGridAssignments(gridSize: number): Array<{ team: TeamDefinition; archetype: CarArchetypeId }> {
  const slots: Array<{ team: TeamDefinition; archetype: CarArchetypeId }> = [];

  // 1. Official 12-car base (10 teams: BLS & BMD have 2 cars, rest have 1)
  for (const team of TEAMS) {
    for (const archetype of team.defaultCars) {
      slots.push({ team, archetype });
    }
  }

  if (gridSize <= slots.length) {
    return slots.slice(0, gridSize);
  }

  // 2. For grids 13..20, unlock a 2nd car on challenger teams (levels 3..10)
  const extraArchetypes: CarArchetypeId[] = ['standard', 'interceptor', 'tank', 'showcar'];
  let archIdx = 0;
  for (const team of TEAMS) {
    if (slots.length >= gridSize) break;
    if (team.defaultCars.length < 2) {
      slots.push({ team, archetype: extraArchetypes[archIdx % extraArchetypes.length] });
      archIdx++;
    }
  }

  // 3. Above 20, add wildcard teams (Sancho Motors, John Doe, etc.)
  let wcPass = 0;
  while (slots.length < gridSize) {
    for (const wc of WILDCARD_TEAMS) {
      if (slots.length >= gridSize) break;
      const archetype =
        wcPass === 0 ? wc.defaultCars[0] : extraArchetypes[archIdx++ % extraArchetypes.length];
      slots.push({ team: wc, archetype });
    }
    wcPass++;
  }

  return slots;
}

export function generateDrivers(gridSize: number, rng: SeededRng): DriverProfile[] {
  const assignments = buildGridAssignments(gridSize);
  const usedNames = new Set<string>();
  const usedFirstNames = new Set<string>();
  const usedLastNames = new Set<string>();
  const weightedTraits = PERMANENT_TRAIT_LIST.map((id) => ({
    item: id,
    weight: TRAITS[id].weight ?? 10,
  }));

  return assignments.map((slot, idx) => {
    let first = '';
    let last = '';
    let full = '';
    let guard = 0;
    do {
      first = rng.pick(FIRST_NAMES);
      last = rng.pick(LAST_NAMES);
      full = `${first} ${last}`;
      guard++;
    } while (
      (usedNames.has(full) ||
        (usedFirstNames.size < FIRST_NAMES.length && usedFirstNames.has(first)) ||
        (usedLastNames.size < LAST_NAMES.length && usedLastNames.has(last))) &&
      guard < 160
    );
    usedNames.add(full);
    usedFirstNames.add(first);
    usedLastNames.add(last);

    const trait = rng.weightedPick(weightedTraits);
    const tierBonus = slot.team.level <= 2 ? 7 : slot.team.level <= 5 ? 2 : slot.team.level >= 9 ? -4 : 0;
    const rollSkill = (min: number, max: number) => clamp(rng.int(min, max) + tierBonus, 5, 80);

    const skills: Record<SkillKey, number> = {
      velocidade: rollSkill(18, 66),
      curvas: rollSkill(18, 66),
      precisao: rollSkill(18, 66),
      estamina: rollSkill(18, 66),
      ataque: rollSkill(16, 66),
      sobrevivencia: rollSkill(18, 66),
      carisma: clamp(rng.int(8, 72) + (slot.archetype === 'showcar' ? 8 : 0), 0, 85),
      sorte: rng.int(4, 55), // Fixed at birth ("a vida é modo hard")
      fama: clamp(rng.int(0, 15) + (slot.team.level <= 2 ? 12 : 0), 0, 45),
    };

    const formatted = formatDriverNames(first, last, null);
    const voiceProfile = assignDriverVoiceProfile(first, trait, `drv_${idx + 1}_${last}`);

    return {
      id: `drv_${idx + 1}`,
      firstName: first,
      lastName: last,
      ...voiceProfile,
      name: formatted.name,
      shortName: formatted.shortName,
      earnedTitle: null,
      teamId: slot.team.id,
      teamCode: slot.team.code,
      teamName: slot.team.hudName,
      primaryColor: slot.team.primaryColor,
      accentColor: slot.team.accentColor,
      archetype: slot.archetype,
      trait,
      temporaryTrait: null,
      temporaryTraitRaces: 0,
      rarity: TRAITS[trait].rarity ?? 'Comum',
      skills,
      perks: [],
      seasonsSurvived: trait === 'Veterano' ? rng.int(1, 3) : 0,
      tempLuckBoost: 0,
    };
  });
}

export function generateReplacementDriver(
  id: string,
  team: TeamDefinition,
  archetype: CarArchetypeId,
  existingNames: Set<string>,
  rng: SeededRng
): DriverProfile {
  const weightedTraits = PERMANENT_TRAIT_LIST.map((t) => ({
    item: t,
    weight: TRAITS[t].weight ?? 10,
  }));

  let first = '';
  let last = '';
  let full = '';
  let guard = 0;
  do {
    first = rng.pick(FIRST_NAMES);
    last = rng.pick(LAST_NAMES);
    full = `${first} ${last}`;
    guard++;
  } while (existingNames.has(full) && guard < 200);
  existingNames.add(full);

  const trait = rng.weightedPick(weightedTraits);
  const tierBonus = team.level <= 2 ? 6 : team.level <= 5 ? 1 : team.level >= 9 ? -4 : 0;
  const rollSkill = (min: number, max: number) => clamp(rng.int(min, max) + tierBonus, 5, 76);

  const skills: Record<SkillKey, number> = {
    velocidade: rollSkill(16, 62),
    curvas: rollSkill(16, 62),
    precisao: rollSkill(16, 62),
    estamina: rollSkill(16, 62),
    ataque: rollSkill(14, 62),
    sobrevivencia: rollSkill(16, 62),
    carisma: clamp(rng.int(6, 68) + (archetype === 'showcar' ? 6 : 0), 0, 82),
    sorte: rng.int(4, 55), // Fixed at birth
    fama: clamp(rng.int(0, 10) + (team.level <= 2 ? 8 : 0), 0, 35),
  };

  const formatted = formatDriverNames(first, last, null);
  const voiceProfile = assignDriverVoiceProfile(first, trait, `${id}_${last}`);

  return {
    id,
    firstName: first,
    lastName: last,
    ...voiceProfile,
    name: formatted.name,
    shortName: formatted.shortName,
    earnedTitle: null,
    teamId: team.id,
    teamCode: team.code,
    teamName: team.hudName,
    primaryColor: team.primaryColor,
    accentColor: team.accentColor,
    archetype,
    trait,
    temporaryTrait: null,
    temporaryTraitRaces: 0,
    rarity: TRAITS[trait].rarity ?? 'Comum',
    skills,
    perks: [],
    seasonsSurvived: 0,
    tempLuckBoost: 0,
  };
}
