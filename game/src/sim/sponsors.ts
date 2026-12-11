import type { CarArchetypeId, PostRaceSummaryRow } from './types';
import type { SponsorBrand, SponsorClause, SponsorContractProgress } from './careerTypes';
import type { RationLevelId } from './balanceConfig';
import { BALANCE_CONFIG } from './balanceConfig';
import type { SeededRng } from './rng';

export interface ClauseEvaluationContext {
  teamRows: PostRaceSummaryRow[];
  allRows: PostRaceSummaryRow[];
  totalRaceDeaths: number;
  teamAudience: number;
  tvQuotaIncome: number;
  rationLevel: RationLevelId;
  usedConsumable: boolean;
  minStartingHpRatio: number; // Lowest starting HP ratio among team's cars in this race
  hasStyleUpgradeOrShowcar: boolean;
  hasDualRoleOrLowPP?: boolean; // Any driver is driver_mechanic or PP <= 25
  startingBulletsPerDriver: Record<string, number>;
  rng: SeededRng;
}

export interface ClauseEvaluationResult {
  succeeded: boolean;
  payout: number;
  detail: string;
}

export interface ContractGoalStatus {
  met: boolean;
  currentLabel: string;
  pct: number; // 0..100
}

export interface AiSponsorDecisionContext {
  teamId: string;
  teamFame: number;
  teamCash: number;
  cashFloor: number;
  carCount: number;
  archetypes: CarArchetypeId[];
  avgPP: number;
  avgAttack: number;
  hasShowcarOrAesthetics: boolean;
  hasDualRoleOrLowPP: boolean;
  rationLevel: RationLevelId;
  hasConsumable: boolean;
  minStartingHpRatio: number;
  riskAppetite: number; // ~0.7 conservative .. 1.35 gambler/aggressive
  blockedBrandId?: string | null;
  renewalBrandId?: string | null;
}

export function createEmptyContractProgress(): SponsorContractProgress {
  return {
    clausesSucceeded: 0,
    racesAlive: 0,
    totalKills: 0,
    totalDamage: 0,
    totalDrift: 0,
    totalAudience: 0,
    totalGridDeaths: 0,
    totalMinesAndKills: 0,
    top6Finishes: 0,
    top4Finishes: 0,
    podiums: 0,
    wins: 0,
    luckyOrEjectCount: 0,
    showmanCount: 0,
    twoCarsAliveRaces: 0,
    usedPremiumRation: false,
  };
}

export const SPONSOR_BRANDS: SponsorBrand[] = [
  // ==================== TIER 1 (Fama 0-10) — Paridade ~₵1.150-₵1.350/etapa ====================
  {
    id: 'molly',
    name: 'Molly',
    segment: 'Empresa de Maria Mole',
    slogan: 'Porque o que vc quer tá mole',
    tier: 1,
    minFame: 0,
    durationRaces: 3,
    signingBonus: 500,
    cancelFeePerRace: 250,
    contractGoalTitle: 'Chegar Mole, Mas Vivo',
    contractGoalDescription: 'Terminar vivo (ou ejetado vivo) em pelo menos 2 das 3 etapas.',
    contractCompletionBonus: 600,
    identityTag: 'Sobrevivência & Chegar Inteiro',
    primaryColor: '#22c55e',
    accentColor: '#fef08a',
    logoPath: './sponsors/molly.jpg',
    clauses: [
      {
        id: 'molly_1',
        brandId: 'molly',
        title: 'Chegar Inteiro',
        description: 'Terminar vivo (+₵900) + ₵250 por cada kill da equipe.',
        riskTag: 'SEGURA',
        estimatedReward: 1050,
      },
      {
        id: 'molly_4',
        brandId: 'molly',
        title: 'Sobremesa no Top 8',
        description: 'Terminar vivo entre os 8 primeiros (+₵1.100).',
        riskTag: 'SEGURA',
        estimatedReward: 1100,
      },
      {
        id: 'molly_7',
        brandId: 'molly',
        title: 'Embalagem Econômica',
        description: 'Terminar vivo sem disparar míssil (+₵1.050).',
        riskTag: 'SEGURA',
        estimatedReward: 1050,
      },
      {
        id: 'molly_2',
        brandId: 'molly',
        title: 'Consistência Mole',
        description: 'Terminar vivo mantendo >= 50% do HP (+₵1.400).',
        riskTag: 'TÁTICA',
        estimatedReward: 1400,
      },
      {
        id: 'molly_5',
        brandId: 'molly',
        title: 'Esquiva Macia',
        description: 'Desviar de 3+ perigos na corrida e chegar vivo (+₵1.400).',
        riskTag: 'TÁTICA',
        estimatedReward: 1400,
      },
      {
        id: 'molly_6',
        brandId: 'molly',
        title: 'Entrega Sem Susto',
        description: 'Terminar vivo tomando <= 25 impactos de tiro/explosão (+₵1.400).',
        riskTag: 'TÁTICA',
        estimatedReward: 1400,
      },
      {
        id: 'molly_3',
        brandId: 'molly',
        title: 'Mole, Mas Vivo',
        description: 'Cruzar vivo com <= 25 HP ou sobreviver via Ejeção Milagrosa (+₵2.050).',
        riskTag: 'ARRISCADA',
        estimatedReward: 2050,
      },
      {
        id: 'molly_8',
        brandId: 'molly',
        title: 'Doce Pódio',
        description: 'Terminar vivo no Top 4 da etapa (+₵2.100).',
        riskTag: 'ARRISCADA',
        estimatedReward: 2100,
      },
      {
        id: 'molly_9',
        brandId: 'molly',
        title: 'Bandeja Inteira',
        description: 'Terminar vivo mantendo >= 80% do HP (+₵2.200).',
        riskTag: 'ARRISCADA',
        estimatedReward: 2200,
      },
    ],
  },
  {
    id: 'ifode',
    name: 'IFode',
    segment: 'Aplicativo de Delivery',
    slogan: 'Você pede. Alguém se fode',
    tier: 1,
    minFame: 0,
    durationRaces: 3,
    signingBonus: 500,
    cancelFeePerRace: 250,
    contractGoalTitle: 'Caos na Entrega',
    contractGoalDescription: 'Somar 3+ mortes no grid OU 3+ minas/kills da equipe nas 3 etapas.',
    contractCompletionBonus: 600,
    identityTag: 'Seguro Sádico, Caos & Combate',
    primaryColor: '#ef4444',
    accentColor: '#ffffff',
    logoPath: './sponsors/ifode.jpg',
    clauses: [
      {
        id: 'ifode_1',
        brandId: 'ifode',
        title: 'Entrega Mortal',
        description: 'Se um piloto seu MORRER após a V1: +₵1.600 (se viver: +₵650).',
        riskTag: 'SEGURA',
        estimatedReward: 1000,
      },
      {
        id: 'ifode_5',
        brandId: 'ifode',
        title: 'Alguém se Fodeu',
        description: '+₵350 por cada morte total ocorrida no grid nesta corrida.',
        riskTag: 'SEGURA',
        estimatedReward: 1050,
      },
      {
        id: 'ifode_7',
        brandId: 'ifode',
        title: 'Taxa de Serviço',
        description: 'Disparar 150+ balas e soltar 1+ mina na pista (+₵1.050).',
        riskTag: 'SEGURA',
        estimatedReward: 1050,
      },
      {
        id: 'ifode_2',
        brandId: 'ifode',
        title: 'Gorjeta Explosiva',
        description: 'Fazer 1+ kill (+₵1.400) + ₵350 extra se também soltou mina!',
        riskTag: 'TÁTICA',
        estimatedReward: 1650,
      },
      {
        id: 'ifode_3',
        brandId: 'ifode',
        title: 'Frete Relâmpago',
        description: 'Terminar vivo no Top 5 (+₵1.500).',
        riskTag: 'TÁTICA',
        estimatedReward: 1500,
      },
      {
        id: 'ifode_8',
        brandId: 'ifode',
        title: 'Motoqueiro Fantasma',
        description: 'Causar 65+ de dano total em combate na etapa (+₵1.450).',
        riskTag: 'TÁTICA',
        estimatedReward: 1450,
      },
      {
        id: 'ifode_4',
        brandId: 'ifode',
        title: 'Entrega Aérea',
        description: 'Receber Sponsor Drop (+₵2.600) OU causar 95+ dano (+₵1.600).',
        riskTag: 'ARRISCADA',
        estimatedReward: 2100,
      },
      {
        id: 'ifode_6',
        brandId: 'ifode',
        title: 'Entregador Guerreiro',
        description: 'Sofrer 45+ impactos e ainda cruzar a linha vivo (+₵1.950).',
        riskTag: 'ARRISCADA',
        estimatedReward: 1950,
      },
      {
        id: 'ifode_9',
        brandId: 'ifode',
        title: 'Avaliação 1 Estrela',
        description: 'Fazer 1+ kill e terminar vivo no Top 6 (+₵2.150).',
        riskTag: 'ARRISCADA',
        estimatedReward: 2150,
      },
    ],
  },
  {
    id: 'almost_correct',
    name: 'Almost Correct',
    segment: 'Empresa de Calçado',
    slogan: 'Just use it',
    tier: 1,
    minFame: 0,
    durationRaces: 4,
    signingBonus: 600,
    cancelFeePerRace: 300,
    contractGoalTitle: 'Operação Enxuta',
    contractGoalDescription: 'Cumprir 2+ das 4 cláusulas sem usar Ração Premium no contrato.',
    contractCompletionBonus: 750,
    identityTag: 'Custo Baixo, Ração & Carro Castigado',
    primaryColor: '#f59e0b',
    accentColor: '#18181b',
    logoPath: './sponsors/almost_correct.jpg',
    clauses: [
      {
        id: 'almost_3',
        brandId: 'almost_correct',
        title: 'Just Shoot It',
        description: 'Disparar 260+ balas de metralhadora na corrida (+₵1.100).',
        riskTag: 'SEGURA',
        estimatedReward: 1100,
      },
      {
        id: 'almost_5',
        brandId: 'almost_correct',
        title: 'Linha de Produção',
        description: 'Terminar vivo no Top 6 (+₵1.200).',
        riskTag: 'SEGURA',
        estimatedReward: 1200,
      },
      {
        id: 'almost_7',
        brandId: 'almost_correct',
        title: 'Sem Garantia',
        description: 'Chegar vivo sem usar Consumível pré-corrida (+₵1.050).',
        riskTag: 'SEGURA',
        estimatedReward: 1050,
      },
      {
        id: 'almost_1',
        brandId: 'almost_correct',
        title: 'Fábrica Feliz',
        description: 'Correr usando Ração Industrial Barata e terminar vivo (+₵1.450).',
        riskTag: 'TÁTICA',
        estimatedReward: 1450,
      },
      {
        id: 'almost_6',
        brandId: 'almost_correct',
        title: 'Equipe Econômica',
        description: 'Sem mortes na equipe e usando <= 1 mina (+₵1.350).',
        riskTag: 'TÁTICA',
        estimatedReward: 1350,
      },
      {
        id: 'almost_8',
        brandId: 'almost_correct',
        title: 'Tênis Furado',
        description: 'Terminar vivo com carro abaixo de 65% HP (+₵1.500).',
        riskTag: 'TÁTICA',
        estimatedReward: 1500,
      },
      {
        id: 'almost_2',
        brandId: 'almost_correct',
        title: 'Quase Lá',
        description: 'Terminar exatamente em 2º, 3º ou 4º lugar (+₵1.950).',
        riskTag: 'ARRISCADA',
        estimatedReward: 1950,
      },
      {
        id: 'almost_4',
        brandId: 'almost_correct',
        title: 'Sola Gasta',
        description: 'Largar avariado (< 80% HP) e cruzar a linha vivo (+₵2.100).',
        riskTag: 'ARRISCADA',
        estimatedReward: 2100,
      },
      {
        id: 'almost_9',
        brandId: 'almost_correct',
        title: 'Trabalho Escravo',
        description: 'Correr com Piloto+Mecânico ou humano PP <= 25 e fechar no Top 7 (+₵2.200).',
        riskTag: 'ARRISCADA',
        estimatedReward: 2200,
      },
    ],
  },
  {
    id: 'smolksgarden',
    name: 'SmolksGarden',
    segment: 'Empresa Tabagista',
    slogan: 'Lançando fumaça no ar',
    tier: 1,
    minFame: 10,
    durationRaces: 4,
    signingBonus: 650,
    cancelFeePerRace: 320,
    contractGoalTitle: 'Nuvem de Fumaça',
    contractGoalDescription: 'Acumular 14s+ de drift OU 6.500M+ de audiência nas 4 etapas.',
    contractCompletionBonus: 800,
    identityTag: 'Fumaça, Drift & Motor Fumegando',
    primaryColor: '#b91c1c',
    accentColor: '#f5f5f4',
    logoPath: './sponsors/smolksgarden.jpg',
    clauses: [
      {
        id: 'smolks_3',
        brandId: 'smolksgarden',
        title: 'Pulmão de Ferro',
        description: 'Ativar Salvamento/Ejeção (+₵2.300) OU chegar vivo (+₵750).',
        riskTag: 'SEGURA',
        estimatedReward: 1050,
      },
      {
        id: 'smolks_5',
        brandId: 'smolksgarden',
        title: 'Cortina de Fumaça',
        description: 'Soltar 2+ minas e terminar vivo (+₵1.150).',
        riskTag: 'SEGURA',
        estimatedReward: 1150,
      },
      {
        id: 'smolks_7',
        brandId: 'smolksgarden',
        title: 'Cinzeiro Cheio',
        description: 'Gerar 1.300M+ de audiência na etapa (+₵1.100).',
        riskTag: 'SEGURA',
        estimatedReward: 1100,
      },
      {
        id: 'smolks_1',
        brandId: 'smolksgarden',
        title: 'Chaminé na Curva',
        description: 'Acumular 5,5s+ de drift na corrida (+₵1.450).',
        riskTag: 'TÁTICA',
        estimatedReward: 1450,
      },
      {
        id: 'smolks_4',
        brandId: 'smolksgarden',
        title: 'Queima de Pneu',
        description: 'Fazer 3s+ de drift e terminar no Top 6 (+₵1.550).',
        riskTag: 'TÁTICA',
        estimatedReward: 1550,
      },
      {
        id: 'smolks_8',
        brandId: 'smolksgarden',
        title: 'Fumo Passivo',
        description: 'Causar 70+ de dano e fazer 2s+ de drift (+₵1.550).',
        riskTag: 'TÁTICA',
        estimatedReward: 1550,
      },
      {
        id: 'smolks_2',
        brandId: 'smolksgarden',
        title: 'Motor Fumegando',
        description: 'Cruzar a linha vivo com < 40% HP (+₵2.050).',
        riskTag: 'ARRISCADA',
        estimatedReward: 2050,
      },
      {
        id: 'smolks_6',
        brandId: 'smolksgarden',
        title: 'Fumaça no Holofote',
        description: 'Gerar 2.400M+ de audiência na etapa (+₵2.000).',
        riskTag: 'ARRISCADA',
        estimatedReward: 2000,
      },
      {
        id: 'smolks_9',
        brandId: 'smolksgarden',
        title: 'Baforada Mortal',
        description: 'Fazer 1+ kill e acumular 4s+ de drift (+₵2.300).',
        riskTag: 'ARRISCADA',
        estimatedReward: 2300,
      },
    ],
  },

  // ==================== TIER 2 (Fama 35-45) — Paridade ~₵2.000-₵2.350/etapa ====================
  {
    id: 'americontas',
    name: 'Americontas',
    segment: 'Empresa Contábil',
    slogan: 'Fazemos os números trabalharem a seu favor',
    tier: 2,
    minFame: 35,
    durationRaces: 4,
    signingBonus: 1750,
    cancelFeePerRace: 750,
    contractGoalTitle: 'Balanço Positivo',
    contractGoalDescription: 'Cumprir 2+ cláusulas e fechar no Top 6 em pelo menos 2 das 4 etapas.',
    contractCompletionBonus: 1300,
    identityTag: 'Previsibilidade & Contabilidade Criativa',
    primaryColor: '#dc2626',
    accentColor: '#fde047',
    logoPath: './sponsors/americontas.jpg',
    clauses: [
      {
        id: 'ameri_6',
        brandId: 'americontas',
        title: 'Auditoria Limpa',
        description: 'Terminar vivo no Top 7 (+₵1.700).',
        riskTag: 'SEGURA',
        estimatedReward: 1700,
      },
      {
        id: 'ameri_5',
        brandId: 'americontas',
        title: 'Dividendos Sangrentos',
        description: '+₵600 se chegar vivo + ₵900 por cada kill da equipe.',
        riskTag: 'SEGURA',
        estimatedReward: 1650,
      },
      {
        id: 'ameri_7',
        brandId: 'americontas',
        title: 'Nota Fiscal Fria',
        description: 'Disparar 300+ balas e cruzar a linha vivo (+₵1.650).',
        riskTag: 'SEGURA',
        estimatedReward: 1650,
      },
      {
        id: 'ameri_3',
        brandId: 'americontas',
        title: 'Inconsistência Contábil',
        description: 'Terminar no Top 6 sorteia bônus "criativo" de ₵900, ₵2.200 ou ₵3.400!',
        riskTag: 'TÁTICA',
        estimatedReward: 2350,
      },
      {
        id: 'ameri_4',
        brandId: 'americontas',
        title: 'Receita Bruta',
        description: 'Causar 100+ de dano total na corrida (+₵2.400).',
        riskTag: 'TÁTICA',
        estimatedReward: 2400,
      },
      {
        id: 'ameri_8',
        brandId: 'americontas',
        title: 'Isenção de Frota',
        description: 'Terminar vivo com >= 55% HP no Top 6 (+₵2.500).',
        riskTag: 'TÁTICA',
        estimatedReward: 2500,
      },
      {
        id: 'ameri_1',
        brandId: 'americontas',
        title: 'Balanço Trimestral',
        description: 'Terminar vivo no Top 3 (+₵3.300; fora do Top 3: ₵0).',
        riskTag: 'ARRISCADA',
        estimatedReward: 3300,
      },
      {
        id: 'ameri_2',
        brandId: 'americontas',
        title: 'Abatimento por Sinistro',
        description: 'Piloto morrer com 1+ kill ou 1.200M+ audiência (+₵3.400).',
        riskTag: 'ARRISCADA',
        estimatedReward: 3400,
      },
      {
        id: 'ameri_9',
        brandId: 'americontas',
        title: 'Lucro Recorde',
        description: 'Terminar no Top 2 OU colocar 2 carros vivos no Top 6 (+₵3.900).',
        riskTag: 'ARRISCADA',
        estimatedReward: 3900,
      },
    ],
  },
  {
    id: 'little_tiger',
    name: 'Little Tiger',
    segment: 'Empresa de Apostas',
    slogan: 'Seu dinheiro suado. Nosso dinheiro lavado.',
    tier: 2,
    minFame: 35,
    durationRaces: 3,
    signingBonus: 1250,
    cancelFeePerRace: 650,
    contractGoalTitle: 'Fazer a Banca Girar',
    contractGoalDescription: 'Conquistar 1 Pódio OU 2+ kills OU 1 Salvamento/Ejeção nas 3 corridas.',
    contractCompletionBonus: 1250,
    identityTag: 'Jackpots Tudo-ou-Nada & Caos',
    primaryColor: '#f97316',
    accentColor: '#facc15',
    logoPath: './sponsors/little_tiger.jpg',
    clauses: [
      {
        id: 'tiger_3',
        brandId: 'little_tiger',
        title: 'Banca do Caos',
        description: '+₵550 por cada morte total na corrida (se você chegar vivo!).',
        riskTag: 'SEGURA',
        estimatedReward: 1650,
      },
      {
        id: 'tiger_6',
        brandId: 'little_tiger',
        title: 'Roleta de Minas',
        description: '+₵550 por cada mina lançada se chegar vivo (teto ₵2.200).',
        riskTag: 'SEGURA',
        estimatedReward: 1500,
      },
      {
        id: 'tiger_7',
        brandId: 'little_tiger',
        title: 'Aposta de Bar',
        description: 'Chegar vivo no Top 8 sorteia prêmio de ₵1.100, ₵1.700 ou ₵2.400!',
        riskTag: 'SEGURA',
        estimatedReward: 1750,
      },
      {
        id: 'tiger_2',
        brandId: 'little_tiger',
        title: 'Carta da Sorte',
        description: 'Ativar Salvamento/Ejeção (+₵4.400) OU Top 5 (+₵1.500).',
        riskTag: 'TÁTICA',
        estimatedReward: 2400,
      },
      {
        id: 'tiger_8',
        brandId: 'little_tiger',
        title: 'Zebra no Grid',
        description: 'Ganhar 3+ posições em relação à largada e chegar vivo (+₵2.600).',
        riskTag: 'TÁTICA',
        estimatedReward: 2600,
      },
      {
        id: 'tiger_9',
        brandId: 'little_tiger',
        title: 'Múltipla Combinada',
        description: 'Fechar no Top 5 vivo e causar 80+ de dano (+₵2.700).',
        riskTag: 'TÁTICA',
        estimatedReward: 2700,
      },
      {
        id: 'tiger_1',
        brandId: 'little_tiger',
        title: 'Horário Pagante (Jackpot)',
        description: 'Vencer em 1º lugar: +₵5.000 (senão ₵0!).',
        riskTag: 'ARRISCADA',
        estimatedReward: 5000,
      },
      {
        id: 'tiger_4',
        brandId: 'little_tiger',
        title: 'All-In na Audiência',
        description: 'Bater 3.500M+ de audiência na etapa: +₵3.600 (senão ₵0!).',
        riskTag: 'ARRISCADA',
        estimatedReward: 3600,
      },
      {
        id: 'tiger_5',
        brandId: 'little_tiger',
        title: 'Dobradinha da Casa',
        description: 'Fazer 2+ kills na mesma corrida (+₵4.300).',
        riskTag: 'ARRISCADA',
        estimatedReward: 4300,
      },
    ],
  },
  {
    id: 'mcdrogas',
    name: 'McDrogas',
    segment: 'Manipulação Genética',
    slogan: 'O que os olhos não vê o coração não sente',
    tier: 2,
    minFame: 40,
    durationRaces: 4,
    signingBonus: 1600,
    cancelFeePerRace: 750,
    contractGoalTitle: 'Ensaio Clínico Aprovado',
    contractGoalDescription: 'Causar 320+ de dano total OU fazer 3+ kills nas 4 etapas.',
    contractCompletionBonus: 1400,
    identityTag: 'Cobaias, Consumíveis & Dano Pesado',
    primaryColor: '#eab308',
    accentColor: '#dc2626',
    logoPath: './sponsors/mcdrogas.jpg',
    clauses: [
      {
        id: 'mc_2',
        brandId: 'mcdrogas',
        title: 'Dose Letal',
        description: '+₵1.200 por cada kill + ₵500 se disparar míssil.',
        riskTag: 'SEGURA',
        estimatedReward: 1700,
      },
      {
        id: 'mc_7',
        brandId: 'mcdrogas',
        title: 'Cobaias em Campo',
        description: 'Causar 70+ de dano e cruzar vivo (+₵1.700).',
        riskTag: 'SEGURA',
        estimatedReward: 1700,
      },
      {
        id: 'mc_8',
        brandId: 'mcdrogas',
        title: 'Seringa de Pista',
        description: 'Usar Consumível pré-corrida e chegar vivo (+₵1.850).',
        riskTag: 'SEGURA',
        estimatedReward: 1850,
      },
      {
        id: 'mc_1',
        brandId: 'mcdrogas',
        title: 'Teste de Laboratório',
        description: 'Usar Consumível pré-corrida e fechar no Top 5 (+₵2.800).',
        riskTag: 'TÁTICA',
        estimatedReward: 2800,
      },
      {
        id: 'mc_3',
        brandId: 'mcdrogas',
        title: 'Mutação Agressiva',
        description: 'Causar 120+ de dano total na etapa (+₵2.600).',
        riskTag: 'TÁTICA',
        estimatedReward: 2600,
      },
      {
        id: 'mc_5',
        brandId: 'mcdrogas',
        title: 'Coquetel de Míssil',
        description: 'Disparar Míssil e fazer 1+ kill na corrida (+₵2.800).',
        riskTag: 'TÁTICA',
        estimatedReward: 2800,
      },
      {
        id: 'mc_4',
        brandId: 'mcdrogas',
        title: 'Cobaia Blindada',
        description: 'Sofrer 65+ impactos e ainda cruzar a linha vivo (+₵3.400).',
        riskTag: 'ARRISCADA',
        estimatedReward: 3400,
      },
      {
        id: 'mc_6',
        brandId: 'mcdrogas',
        title: 'Batimento Crítico',
        description: 'Cruzar vivo com <= 20 HP ou sobreviver via Ejeção Milagrosa (+₵3.600).',
        riskTag: 'ARRISCADA',
        estimatedReward: 3600,
      },
      {
        id: 'mc_9',
        brandId: 'mcdrogas',
        title: 'Overdose Bélica',
        description: 'Causar 170+ de dano e fazer 1+ kill na etapa (+₵4.100).',
        riskTag: 'ARRISCADA',
        estimatedReward: 4100,
      },
    ],
  },
  {
    id: 'avestruz_senior',
    name: 'Avestruz Senior',
    segment: 'Investimentos Agropecuários',
    slogan: 'Mais que um investimento, um monumento egípcio.',
    tier: 2,
    minFame: 45,
    durationRaces: 4,
    signingBonus: 1650,
    cancelFeePerRace: 800,
    contractGoalTitle: 'Ergam o Monumento',
    contractGoalDescription: 'Somar 3+ kills OU 8.500M+ audiência OU 2 etapas com 2 carros vivos.',
    contractCompletionBonus: 1450,
    identityTag: 'Pirâmide de Kills & Rebanho',
    primaryColor: '#d97706',
    accentColor: '#fde68a',
    logoPath: './sponsors/avestruz_senior.jpg',
    clauses: [
      {
        id: 'ave_5',
        brandId: 'avestruz_senior',
        title: 'Ovos de Chumbo',
        description: 'Gastar >= 75% das balas da metralhadora e chegar vivo (+₵1.800).',
        riskTag: 'SEGURA',
        estimatedReward: 1800,
      },
      {
        id: 'ave_7',
        brandId: 'avestruz_senior',
        title: 'Ração do Rebanho',
        description: 'Correr com Ração Padrão/Premium e fechar no Top 7 (+₵1.750).',
        riskTag: 'SEGURA',
        estimatedReward: 1750,
      },
      {
        id: 'ave_8',
        brandId: 'avestruz_senior',
        title: 'Pena no Asfalto',
        description: 'Gerar 1.900M+ de audiência chegando vivo (+₵1.750).',
        riskTag: 'SEGURA',
        estimatedReward: 1750,
      },
      {
        id: 'ave_2',
        brandId: 'avestruz_senior',
        title: 'Rebanho Inteiro',
        description: '2 carros vivos (+₵3.100) OU 1 carro no Top 4 (+₵2.300).',
        riskTag: 'TÁTICA',
        estimatedReward: 2650,
      },
      {
        id: 'ave_3',
        brandId: 'avestruz_senior',
        title: 'Bico no Pódio',
        description: 'Terminar vivo no Top 3 (+₵2.700).',
        riskTag: 'TÁTICA',
        estimatedReward: 2700,
      },
      {
        id: 'ave_6',
        brandId: 'avestruz_senior',
        title: 'Monumento Sangrento',
        description: '2.600M+ de audiência + pelo menos 1 kill (+₵2.800).',
        riskTag: 'TÁTICA',
        estimatedReward: 2800,
      },
      {
        id: 'ave_1',
        brandId: 'avestruz_senior',
        title: 'Esquema Piramidal',
        description: '1 kill = +₵1.000 | 2 kills = +₵3.100 | 3+ kills = +₵5.500!',
        riskTag: 'ARRISCADA',
        estimatedReward: 3400,
      },
      {
        id: 'ave_4',
        brandId: 'avestruz_senior',
        title: 'Caça ao Faraó',
        description: 'Eliminar um Piloto Famoso (+₵3.900).',
        riskTag: 'ARRISCADA',
        estimatedReward: 3900,
      },
      {
        id: 'ave_9',
        brandId: 'avestruz_senior',
        title: 'Pasto Vazio',
        description: 'Fazer 1+ kill e terminar vivo no Top 3 (+₵4.000).',
        riskTag: 'ARRISCADA',
        estimatedReward: 4000,
      },
    ],
  },

  // ==================== TIER 3 (Fama 70-85) — Paridade ~₵3.300-₵3.800/etapa ====================
  {
    id: 'deforeston',
    name: 'Deforeston',
    segment: 'TI e Logística',
    slogan: 'Salve os data centers',
    tier: 3,
    minFame: 70,
    durationRaces: 6,
    signingBonus: 3000,
    cancelFeePerRace: 1100,
    contractGoalTitle: 'SLA Prime',
    contractGoalDescription: 'Fechar no Top 4 em 4+ das 6 etapas OU conquistar 1 Vitória.',
    contractCompletionBonus: 2200,
    identityTag: 'Consistência Prime, Frota & Pódios',
    primaryColor: '#0284c7',
    accentColor: '#fb923c',
    logoPath: './sponsors/deforeston.jpg',
    clauses: [
      {
        id: 'def_3',
        brandId: 'deforeston',
        title: 'Servidor Estável',
        description: 'Top 5 mantendo > 55% HP (+₵2.800).',
        riskTag: 'SEGURA',
        estimatedReward: 2800,
      },
      {
        id: 'def_6',
        brandId: 'deforeston',
        title: 'Otimização de Frota',
        description: '+₵950 por kill + ₵1.500 se toda a equipe sobreviver.',
        riskTag: 'SEGURA',
        estimatedReward: 2650,
      },
      {
        id: 'def_7',
        brandId: 'deforeston',
        title: 'Logística de Munição',
        description: 'Disparar 320+ balas e cruzar vivo no Top 6 (+₵2.700).',
        riskTag: 'SEGURA',
        estimatedReward: 2700,
      },
      {
        id: 'def_1',
        brandId: 'deforeston',
        title: 'SLA 99,9%',
        description: 'Terminar vivo no Top 3 (+₵3.600).',
        riskTag: 'TÁTICA',
        estimatedReward: 3600,
      },
      {
        id: 'def_4',
        brandId: 'deforeston',
        title: 'Drone da Nuvem',
        description: 'Receber Sponsor Drop (+₵4.400) OU desviar de 4+ perigos no Top 5 (+₵3.400).',
        riskTag: 'TÁTICA',
        estimatedReward: 3600,
      },
      {
        id: 'def_8',
        brandId: 'deforeston',
        title: 'Entrega Dupla',
        description: '2 carros vivos no Top 6 (+₵4.200) OU 1 carro no Top 3 (+₵3.200).',
        riskTag: 'TÁTICA',
        estimatedReward: 3800,
      },
      {
        id: 'def_2',
        brandId: 'deforeston',
        title: 'Entrega Prime',
        description: 'Vencer a corrida em 1º lugar (+₵5.200).',
        riskTag: 'ARRISCADA',
        estimatedReward: 5200,
      },
      {
        id: 'def_5',
        brandId: 'deforeston',
        title: 'Data Center Quente',
        description: 'Causar 135+ de dano e terminar no Top 4 (+₵4.800).',
        riskTag: 'ARRISCADA',
        estimatedReward: 4800,
      },
      {
        id: 'def_9',
        brandId: 'deforeston',
        title: 'Uptime 100%',
        description: 'Terminar no Top 2 mantendo >= 70% HP (+₵5.400).',
        riskTag: 'ARRISCADA',
        estimatedReward: 5400,
      },
    ],
  },
  {
    id: 'facestonks',
    name: 'FaceStonks',
    segment: 'Rede Social',
    slogan: 'Sua privacidade não tem preço. Tem cotação.',
    tier: 3,
    minFame: 75,
    durationRaces: 6,
    signingBonus: 3100,
    cancelFeePerRace: 1150,
    contractGoalTitle: 'Algoritmo em Alta',
    contractGoalDescription: 'Acumular 20.000M+ de audiência nas 6 corridas OU ativar 2× Showman.',
    contractCompletionBonus: 2300,
    identityTag: 'Mega-Audiência, Showcar & Showman',
    primaryColor: '#2563eb',
    accentColor: '#38bdf8',
    logoPath: './sponsors/facestonks.svg',
    clauses: [
      {
        id: 'face_5',
        brandId: 'facestonks',
        title: 'Cotação em Tempo Real',
        description: '+₵0,45 por cada 1M de audiência gerada (teto ₵3.100)!',
        riskTag: 'SEGURA',
        estimatedReward: 2800,
      },
      {
        id: 'face_7',
        brandId: 'facestonks',
        title: 'Stories do Grid',
        description: 'Gerar 3.000M+ de audiência chegando vivo (+₵2.800).',
        riskTag: 'SEGURA',
        estimatedReward: 2800,
      },
      {
        id: 'face_8',
        brandId: 'facestonks',
        title: 'Corte de Drift',
        description: 'Acumular 4,5s+ de drift e chegar vivo (+₵2.750).',
        riskTag: 'SEGURA',
        estimatedReward: 2750,
      },
      {
        id: 'face_2',
        brandId: 'facestonks',
        title: 'Criador de Conteúdo',
        description: 'Ativar traço Showman ao final da corrida (+₵4.100).',
        riskTag: 'TÁTICA',
        estimatedReward: 4100,
      },
      {
        id: 'face_4',
        brandId: 'facestonks',
        title: 'Engajamento Máximo',
        description: '7s+ de drift e 3.600M+ de audiência (+₵4.000).',
        riskTag: 'TÁTICA',
        estimatedReward: 4000,
      },
      {
        id: 'face_6',
        brandId: 'facestonks',
        title: 'Close no Pódio',
        description: 'Top 3 usando Showcar ou upgrade de Estética (+₵4.100).',
        riskTag: 'TÁTICA',
        estimatedReward: 4100,
      },
      {
        id: 'face_1',
        brandId: 'facestonks',
        title: 'Trend Mundial',
        description: 'Bater 5.200M+ de audiência na etapa (+₵5.000).',
        riskTag: 'ARRISCADA',
        estimatedReward: 5000,
      },
      {
        id: 'face_3',
        brandId: 'facestonks',
        title: 'Cancelamento ao Vivo',
        description: 'Eliminar um Piloto Famoso (+₵4.900).',
        riskTag: 'ARRISCADA',
        estimatedReward: 4900,
      },
      {
        id: 'face_9',
        brandId: 'facestonks',
        title: 'Viral Explosivo',
        description: 'Terminar no Top 2 e gerar 4.200M+ de audiência (+₵5.600).',
        riskTag: 'ARRISCADA',
        estimatedReward: 5600,
      },
    ],
  },
  {
    id: 'opaque_ai',
    name: 'Opaque AI',
    segment: 'Inteligência Artificial',
    slogan: 'Sua criatividade. Nossa inovação.',
    tier: 3,
    minFame: 85,
    durationRaces: 4,
    signingBonus: 2200,
    cancelFeePerRace: 1300,
    contractGoalTitle: 'Domínio Supremo',
    contractGoalDescription: 'Conquistar 1 Vitória + 2+ kills OU cumprir 3 das 4 cláusulas.',
    contractCompletionBonus: 2100,
    identityTag: 'Contrato Curto, Caixa-Preta & Domínio',
    primaryColor: '#10b981',
    accentColor: '#e2e8f0',
    logoPath: './sponsors/opaque_ai.jpg',
    clauses: [
      {
        id: 'opaque_5',
        brandId: 'opaque_ai',
        title: 'Scaling Law',
        description: '+₵1.300 se Top 5 vivo + ₵1.100 por kill (teto ₵3.500).',
        riskTag: 'SEGURA',
        estimatedReward: 2800,
      },
      {
        id: 'opaque_7',
        brandId: 'opaque_ai',
        title: 'Treino em Lote',
        description: 'Usar Míssil + 250+ balas e chegar vivo (+₵2.800).',
        riskTag: 'SEGURA',
        estimatedReward: 2800,
      },
      {
        id: 'opaque_8',
        brandId: 'opaque_ai',
        title: 'Inferência Rápida',
        description: 'Causar 115+ de dano chegando vivo (+₵2.900).',
        riskTag: 'SEGURA',
        estimatedReward: 2900,
      },
      {
        id: 'opaque_2',
        brandId: 'opaque_ai',
        title: 'Treinamento Multimodal',
        description: 'Usar Míssil + Mina + 250+ Balas e fechar no Top 6 (+₵3.900).',
        riskTag: 'TÁTICA',
        estimatedReward: 3900,
      },
      {
        id: 'opaque_3',
        brandId: 'opaque_ai',
        title: 'Zero Alucinação',
        description: 'Desviar de 4+ perigos vivo e terminar no Top 4 (+₵4.400).',
        riskTag: 'TÁTICA',
        estimatedReward: 4400,
      },
      {
        id: 'opaque_6',
        brandId: 'opaque_ai',
        title: 'Caixa-Preta (Black Box)',
        description: 'Top 5 aplica bônus misterioso de 1,25× a 2,0× sobre a Cota de TV (teto ₵5.200)!',
        riskTag: 'TÁTICA',
        estimatedReward: 4100,
      },
      {
        id: 'opaque_1',
        brandId: 'opaque_ai',
        title: 'Alinhamento Supremo',
        description: 'Vencer em 1º lugar fazendo 1+ kill (+₵5.800!).',
        riskTag: 'ARRISCADA',
        estimatedReward: 5800,
      },
      {
        id: 'opaque_4',
        brandId: 'opaque_ai',
        title: 'Estado da Arte',
        description: 'Liderar a corrida em Audiência OU em Dano causado (+₵5.600).',
        riskTag: 'ARRISCADA',
        estimatedReward: 5600,
      },
      {
        id: 'opaque_9',
        brandId: 'opaque_ai',
        title: 'Singularidade',
        description: 'Fazer 2+ kills e terminar no Top 3 (+₵6.200!).',
        riskTag: 'ARRISCADA',
        estimatedReward: 6200,
      },
    ],
  },
];

export function getSponsorBrandById(brandId: string): SponsorBrand | undefined {
  return SPONSOR_BRANDS.find((b) => b.id === brandId);
}

export function getSponsorClauseById(clauseId: string): SponsorClause | undefined {
  for (const b of SPONSOR_BRANDS) {
    const found = b.clauses.find((c) => c.id === clauseId);
    if (found) return found;
  }
  return undefined;
}

export function getUnlockedSponsors(teamFame: number): SponsorBrand[] {
  return SPONSOR_BRANDS.filter((b) => teamFame >= b.minFame);
}

/**
 * Draws 3 distinct Roguelike clauses from the brand's 9-clause deck (1 SEGURA, 1 TÁTICA, 1 ARRISCADA).
 */
export function drawSponsorClauses(brandId: string, rng: SeededRng): string[] {
  const brand = getSponsorBrandById(brandId);
  if (!brand) return [];
  const safe = brand.clauses.filter((c) => c.riskTag === 'SEGURA');
  const tactical = brand.clauses.filter((c) => c.riskTag === 'TÁTICA');
  const risky = brand.clauses.filter((c) => c.riskTag === 'ARRISCADA');

  const picked: SponsorClause[] = [];
  if (safe.length > 0) picked.push(rng.pick(safe));
  if (tactical.length > 0) picked.push(rng.pick(tactical));
  if (risky.length > 0) picked.push(rng.pick(risky));

  const remaining = rng.shuffle(brand.clauses.filter((c) => !picked.some((p) => p.id === c.id)));
  while (picked.length < 3 && remaining.length > 0) {
    picked.push(remaining.shift()!);
  }
  return picked.slice(0, 3).map((c) => c.id);
}

/**
 * Updates cumulative Contract Deliverable progress after a race.
 */
export function accumulateContractProgress(
  prev: SponsorContractProgress | undefined,
  ctx: {
    teamRows: PostRaceSummaryRow[];
    totalRaceDeaths: number;
    teamAudience: number;
    rationLevel: RationLevelId;
    clauseSucceeded: boolean;
  }
): SponsorContractProgress {
  const p: SponsorContractProgress = prev ? { ...prev } : createEmptyContractProgress();
  const rows = ctx.teamRows;
  if (rows.length === 0) return p;

  const living = rows.filter((r) => r.alive);
  const survivedOrEjected = rows.some((r) => r.alive || r.ejectedAlive);
  const bestPos = living.length > 0 ? Math.min(...living.map((r) => r.position)) : 99;
  const kills = rows.reduce((a, r) => a + r.kills, 0);
  const mines = rows.reduce((a, r) => a + r.minesUsed, 0);
  const dmg = rows.reduce((a, r) => a + r.damageDealt, 0);
  const drift = rows.reduce((a, r) => a + r.driftTime, 0);
  const lucky = rows.reduce((a, r) => a + r.luckySaves + (r.ejectedAlive ? 1 : 0), 0);
  const showman = rows.filter((r) => r.nextTemporaryTrait === 'Showman').length;

  if (ctx.clauseSucceeded) p.clausesSucceeded += 1;
  if (survivedOrEjected) p.racesAlive += 1;
  p.totalKills += kills;
  p.totalDamage += Math.round(dmg);
  p.totalDrift += drift;
  p.totalAudience += Math.round(ctx.teamAudience);
  p.totalGridDeaths += ctx.totalRaceDeaths;
  p.totalMinesAndKills += mines + kills;
  if (bestPos <= 6) p.top6Finishes += 1;
  if (bestPos <= 4) p.top4Finishes += 1;
  if (bestPos <= 3) p.podiums += 1;
  if (bestPos === 1) p.wins += 1;
  p.luckyOrEjectCount += lucky;
  p.showmanCount += showman;
  if (rows.length >= 2 && living.length >= 2) p.twoCarsAliveRaces += 1;
  if (ctx.rationLevel === 'premium') p.usedPremiumRation = true;

  return p;
}

/**
 * Evaluates whether the Contract Deliverable ("Meta do Contrato") is currently met + progress % for UI!
 */
export function evaluateSponsorContractGoal(
  brandId: string,
  progress?: SponsorContractProgress
): ContractGoalStatus {
  const p = progress ?? createEmptyContractProgress();
  const clampPct = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

  switch (brandId) {
    case 'molly': {
      const met = p.racesAlive >= 2;
      return { met, currentLabel: `${p.racesAlive}/2 etapas vivo`, pct: clampPct((p.racesAlive / 2) * 100) };
    }
    case 'ifode': {
      const met = p.totalGridDeaths >= 3 || p.totalMinesAndKills >= 3;
      const best = Math.max(p.totalGridDeaths, p.totalMinesAndKills);
      return {
        met,
        currentLabel: `${p.totalGridDeaths}/3 mortes no grid • ${p.totalMinesAndKills}/3 minas+kills`,
        pct: clampPct((best / 3) * 100),
      };
    }
    case 'almost_correct': {
      const met = p.clausesSucceeded >= 2 && !p.usedPremiumRation;
      return {
        met,
        currentLabel: p.usedPremiumRation
          ? `Violou regra (usou Ração Premium!)`
          : `${p.clausesSucceeded}/2 cláusulas (sem Ração Premium)`,
        pct: p.usedPremiumRation ? 0 : clampPct((p.clausesSucceeded / 2) * 100),
      };
    }
    case 'smolksgarden': {
      const met = p.totalDrift >= 14 || p.totalAudience >= 6500;
      const pct = Math.max((p.totalDrift / 14) * 100, (p.totalAudience / 6500) * 100);
      return {
        met,
        currentLabel: `${p.totalDrift.toFixed(1)}/14s drift • ${p.totalAudience.toLocaleString('pt-BR')}/6.500M aud.`,
        pct: clampPct(pct),
      };
    }
    case 'americontas': {
      const met = p.clausesSucceeded >= 2 && p.top6Finishes >= 2;
      const pct = ((Math.min(2, p.clausesSucceeded) + Math.min(2, p.top6Finishes)) / 4) * 100;
      return {
        met,
        currentLabel: `${p.clausesSucceeded}/2 cláusulas • ${p.top6Finishes}/2 Top 6`,
        pct: clampPct(pct),
      };
    }
    case 'little_tiger': {
      const met = p.podiums >= 1 || p.totalKills >= 2 || p.luckyOrEjectCount >= 1;
      const pct = met ? 100 : (p.totalKills / 2) * 100;
      return {
        met,
        currentLabel: `${p.podiums}/1 pódio • ${p.totalKills}/2 kills • ${p.luckyOrEjectCount}/1 sorte`,
        pct: clampPct(pct),
      };
    }
    case 'mcdrogas': {
      const met = p.totalDamage >= 320 || p.totalKills >= 3;
      const pct = Math.max((p.totalDamage / 320) * 100, (p.totalKills / 3) * 100);
      return {
        met,
        currentLabel: `${p.totalDamage}/320 dano • ${p.totalKills}/3 kills`,
        pct: clampPct(pct),
      };
    }
    case 'avestruz_senior': {
      const met = p.totalKills >= 3 || p.totalAudience >= 8500 || p.twoCarsAliveRaces >= 2;
      const pct = Math.max(
        (p.totalKills / 3) * 100,
        (p.totalAudience / 8500) * 100,
        (p.twoCarsAliveRaces / 2) * 100
      );
      return {
        met,
        currentLabel: `${p.totalKills}/3 kills • ${p.totalAudience.toLocaleString('pt-BR')}/8.500M aud. • ${p.twoCarsAliveRaces}/2 duplas`,
        pct: clampPct(pct),
      };
    }
    case 'deforeston': {
      const met = p.top4Finishes >= 4 || p.wins >= 1;
      const pct = p.wins >= 1 ? 100 : (p.top4Finishes / 4) * 100;
      return {
        met,
        currentLabel: `${p.top4Finishes}/4 Top 4 • ${p.wins}/1 vitória`,
        pct: clampPct(pct),
      };
    }
    case 'facestonks': {
      const met = p.totalAudience >= 20000 || p.showmanCount >= 2;
      const pct = Math.max((p.totalAudience / 20000) * 100, (p.showmanCount / 2) * 100);
      return {
        met,
        currentLabel: `${p.totalAudience.toLocaleString('pt-BR')}/20.000M aud. • ${p.showmanCount}/2 Showman`,
        pct: clampPct(pct),
      };
    }
    case 'opaque_ai': {
      const met = (p.wins >= 1 && p.totalKills >= 2) || p.clausesSucceeded >= 3;
      const pct = Math.max(
        ((Math.min(1, p.wins) + Math.min(2, p.totalKills)) / 3) * 100,
        (p.clausesSucceeded / 3) * 100
      );
      return {
        met,
        currentLabel: `${p.clausesSucceeded}/3 cláusulas • ${p.wins}/1V & ${p.totalKills}/2K`,
        pct: clampPct(pct),
      };
    }
    default:
      return { met: p.clausesSucceeded >= 1, currentLabel: `${p.clausesSucceeded} cláusula(s)`, pct: p.clausesSucceeded > 0 ? 100 : 0 };
  }
}

/**
 * SMART AI SPONSOR BRAND PICKER — evaluates ALL unlocked brands by Tier + Team Style + Renewal Loyalty + Cooldown!
 */
export function pickBestAiSponsorBrand(ctx: AiSponsorDecisionContext): SponsorBrand | null {
  const allUnlocked = getUnlockedSponsors(ctx.teamFame);
  if (allUnlocked.length === 0) return null;

  // Respect mandatory cooldown after failed deliverable (unless literally only 1 brand exists)
  const pool =
    allUnlocked.length > 1 && ctx.blockedBrandId
      ? allUnlocked.filter((b) => b.id !== ctx.blockedBrandId)
      : allUnlocked;

  const hasTank = ctx.archetypes.includes('tank');
  const hasShowcar = ctx.archetypes.includes('showcar');
  const hasInterceptor = ctx.archetypes.includes('interceptor');
  const isCashTight = ctx.teamCash < ctx.cashFloor;

  let bestBrand = pool[0];
  let bestScore = -Infinity;

  for (const b of pool) {
    // Base tier value (higher tier pays much more per race!)
    let score = b.tier === 3 ? 340 : b.tier === 2 ? 220 : 115;

    // Loyalty Renewal +20% signing bonus incentive!
    if (ctx.renewalBrandId === b.id) {
      score += b.tier * 22;
    }

    // Playstyle & Doctrine synergies per brand!
    switch (b.id) {
      case 'molly':
        if (ctx.avgPP < 30 || hasTank) score += 26;
        if (ctx.riskAppetite <= 0.95) score += 18;
        break;
      case 'ifode':
        if (hasInterceptor || ctx.avgAttack >= 38) score += 24;
        if (ctx.riskAppetite >= 1.1) score += 20;
        break;
      case 'almost_correct':
        if (ctx.rationLevel === 'cheap' || isCashTight) score += 32;
        if (ctx.hasDualRoleOrLowPP) score += 16;
        break;
      case 'smolksgarden':
        if (hasShowcar || ctx.hasShowcarOrAesthetics) score += 36;
        break;
      case 'americontas':
        if (isCashTight || ctx.riskAppetite <= 1.0) score += 34;
        if (ctx.avgPP >= 34) score += 16;
        break;
      case 'little_tiger':
        if (ctx.riskAppetite >= 1.15 || ctx.teamId === 'nkd' || ctx.teamId === 'trw') score += 36;
        if (ctx.avgPP >= 50) score += 18;
        break;
      case 'mcdrogas':
        if (hasTank || ctx.avgAttack >= 38 || ctx.hasConsumable) score += 42;
        if (ctx.teamId === 'bmd' || ctx.teamId === 'ham' || ctx.teamId === '7th') score += 22;
        break;
      case 'avestruz_senior':
        if (ctx.carCount >= 2 || ctx.teamId === 'sop') score += 44;
        if (ctx.avgAttack >= 40) score += 18;
        break;
      case 'deforeston':
        if (ctx.carCount >= 2 && ctx.avgPP >= 46) score += 36;
        if (ctx.teamId === 'kfk' || ctx.riskAppetite <= 0.98) score += 24;
        break;
      case 'facestonks':
        if (hasShowcar || ctx.hasShowcarOrAesthetics) score += 44;
        if (ctx.teamId === 'bls' || ctx.teamId === 'orn' || ctx.teamId === 'nkd') score += 20;
        break;
      case 'opaque_ai':
        if (ctx.carCount >= 2 && ctx.avgPP >= 48) score += 50;
        if (ctx.avgAttack >= 40 || ctx.teamId === 'bmd' || ctx.teamId === '7th' || ctx.teamFame >= 92) score += 22;
        break;
    }

    if (score > bestScore) {
      bestScore = score;
      bestBrand = b;
    }
  }

  return bestBrand;
}

/**
 * SMART AI CLAUSE PICKER — computes Estimated Expected Value (Prob × Reward) of all 3 offered Roguelike clauses!
 */
export function pickBestAiSponsorClause(
  offeredClauseIds: string[],
  ctx: AiSponsorDecisionContext
): string | null {
  if (offeredClauseIds.length === 0) return null;

  const isTopContender = ctx.avgPP >= 52 || (ctx.carCount >= 2 && ctx.avgPP >= 44);
  const isMidPack = ctx.avgPP >= 34;
  const surviveProb = ctx.carCount >= 2 ? 0.92 : ctx.archetypes.includes('tank') ? 0.88 : ctx.archetypes.includes('interceptor') ? 0.72 : 0.8;
  const top3Prob = isTopContender ? (ctx.carCount >= 2 ? 0.72 : 0.52) : isMidPack ? 0.25 : 0.08;
  const winProb = isTopContender ? (ctx.carCount >= 2 ? 0.42 : 0.26) : isMidPack ? 0.08 : 0.02;
  const top5Prob = isTopContender ? 0.85 : isMidPack ? 0.55 : 0.22;
  const top6Prob = isTopContender ? 0.9 : isMidPack ? 0.68 : 0.34;
  const killProb = ctx.carCount >= 2 ? (ctx.avgAttack >= 45 ? 0.52 : 0.36) : ctx.avgAttack >= 45 ? 0.32 : 0.18;
  const estAudience =
    (ctx.teamFame * 24 + ctx.avgPP * 18) * (ctx.hasShowcarOrAesthetics ? 1.35 : 1.0) * (ctx.carCount >= 2 ? 1.65 : 1.0);

  const estimateProb = (cid: string): number => {
    switch (cid) {
      // Exact pre-race guaranteed conditions!
      case 'almost_1':
        return ctx.rationLevel === 'cheap' ? surviveProb * 0.95 : 0.0;
      case 'almost_4':
        return ctx.minStartingHpRatio < 0.8 ? surviveProb * 0.9 : 0.0;
      case 'almost_7':
        return !ctx.hasConsumable ? surviveProb * 0.95 : 0.0;
      case 'almost_9':
        return ctx.hasDualRoleOrLowPP ? top6Prob * 0.9 : 0.0;
      case 'mc_8':
        return ctx.hasConsumable ? surviveProb * 0.95 : 0.0;
      case 'mc_1':
        return ctx.hasConsumable ? top5Prob * 0.95 : 0.0;
      case 'ave_7':
        return ctx.rationLevel !== 'cheap' ? top6Prob * 0.95 : 0.0;
      case 'face_6':
        return ctx.hasShowcarOrAesthetics ? top3Prob * 0.95 : 0.0;

      // High-reliability safe/tactical clauses
      case 'molly_1':
      case 'ifode_5':
      case 'face_5':
      case 'tiger_3':
      case 'tiger_7':
        return 0.88;
      case 'molly_4':
      case 'ameri_6':
        return Math.min(0.92, top6Prob + 0.12);
      case 'molly_2':
        return surviveProb * (ctx.archetypes.includes('tank') ? 0.82 : 0.55);
      case 'molly_5':
      case 'molly_6':
      case 'molly_7':
        return surviveProb * 0.65;
      case 'molly_8':
        return top5Prob * 0.82;
      case 'molly_9':
        return ctx.archetypes.includes('tank') ? 0.45 : 0.22;
      case 'molly_3':
      case 'mc_6':
        return 0.16;

      case 'ifode_1':
        return 0.85;
      case 'ifode_7':
      case 'almost_3':
      case 'ameri_7':
      case 'def_7':
      case 'opaque_7':
        return surviveProb * 0.72;
      case 'ifode_3':
        return top5Prob;
      case 'ifode_8':
      case 'mc_7':
        return surviveProb * (ctx.avgAttack >= 38 ? 0.68 : 0.45);
      case 'ifode_2':
      case 'ifode_9':
      case 'mc_5':
        return killProb * 0.75;
      case 'ifode_4':
      case 'ifode_6':
        return 0.35;

      case 'almost_5':
        return top6Prob;
      case 'almost_6':
        return surviveProb * 0.62;
      case 'almost_8':
        return surviveProb * 0.52;
      case 'almost_2':
        return top3Prob * 0.75;

      case 'smolks_3':
        return surviveProb * 0.85;
      case 'smolks_5':
      case 'tiger_6':
        return surviveProb * 0.65;
      case 'smolks_7':
        return estAudience >= 1200 ? 0.82 : 0.48;
      case 'smolks_1':
      case 'face_8':
        return ctx.hasShowcarOrAesthetics ? 0.72 : 0.45;
      case 'smolks_4':
        return top6Prob * (ctx.hasShowcarOrAesthetics ? 0.82 : 0.55);
      case 'smolks_8':
        return 0.52;
      case 'smolks_2':
        return 0.28;
      case 'smolks_6':
        return estAudience >= 2300 ? 0.68 : 0.25;
      case 'smolks_9':
        return killProb * 0.55;

      case 'ameri_5':
      case 'mc_2':
      case 'def_6':
      case 'opaque_5':
        return Math.min(0.88, surviveProb * 0.65 + killProb * 0.45);
      case 'ameri_3':
        return top6Prob * 0.92;
      case 'ameri_4':
      case 'mc_3':
      case 'opaque_8':
        return ctx.carCount >= 2 ? 0.72 : ctx.avgAttack >= 42 ? 0.55 : 0.32;
      case 'ameri_8':
      case 'def_3':
        return top5Prob * (ctx.archetypes.includes('tank') ? 0.8 : 0.58);
      case 'ameri_1':
      case 'ave_3':
      case 'def_1':
        return top3Prob;
      case 'ameri_2':
        return (1 - surviveProb) * 0.6;
      case 'ameri_9':
      case 'def_8':
        return ctx.carCount >= 2 ? top6Prob * 0.85 : top3Prob * 0.8;

      case 'tiger_2':
        return top5Prob * 0.85;
      case 'tiger_8':
        return isMidPack ? 0.42 : 0.28;
      case 'tiger_9':
        return top5Prob * 0.65;
      case 'tiger_1':
      case 'def_2':
        return winProb;
      case 'tiger_4':
        return estAudience >= 3400 ? 0.68 : 0.22;
      case 'tiger_5':
      case 'opaque_9':
        return killProb * 0.32;

      case 'mc_4':
        return ctx.archetypes.includes('tank') ? 0.42 : 0.22;
      case 'mc_9':
      case 'def_5':
        return top5Prob * (ctx.carCount >= 2 ? 0.58 : 0.3);

      case 'ave_5':
        return surviveProb * 0.55;
      case 'ave_8':
        return estAudience >= 1850 ? 0.78 : 0.4;
      case 'ave_2':
        return ctx.carCount >= 2 ? surviveProb * 0.85 : top5Prob * 0.75;
      case 'ave_6':
        return (estAudience >= 2500 ? 0.75 : 0.35) * killProb;
      case 'ave_1':
        return killProb * 0.72;
      case 'ave_4':
      case 'face_3':
        return killProb * 0.42;
      case 'ave_9':
        return top3Prob * killProb;

      case 'def_4':
      case 'opaque_3':
        return top5Prob * 0.62;
      case 'def_9':
        return top3Prob * (ctx.archetypes.includes('tank') ? 0.65 : 0.4);

      case 'face_7':
        return estAudience >= 2900 ? 0.82 : 0.42;
      case 'face_2':
        return ctx.hasShowcarOrAesthetics && isTopContender ? 0.48 : 0.22;
      case 'face_4':
        return ctx.hasShowcarOrAesthetics && estAudience >= 3500 ? 0.62 : 0.25;
      case 'face_1':
        return estAudience >= 5000 ? 0.62 : 0.18;
      case 'face_9':
        return top3Prob * (estAudience >= 4100 ? 0.78 : 0.3);

      case 'opaque_2':
        return top6Prob * 0.55;
      case 'opaque_6':
        return top5Prob * 0.95;
      case 'opaque_1':
        return winProb * Math.max(0.35, killProb);
      case 'opaque_4':
        return isTopContender ? 0.45 : 0.12;

      default:
        return 0.45;
    }
  };

  let bestId = offeredClauseIds[0];
  let bestEv = -Infinity;

  for (const cid of offeredClauseIds) {
    const clause = getSponsorClauseById(cid);
    if (!clause) continue;
    const prob = estimateProb(cid);
    const riskMult =
      clause.riskTag === 'ARRISCADA'
        ? ctx.riskAppetite
        : clause.riskTag === 'SEGURA'
          ? 2.0 - Math.min(1.3, ctx.riskAppetite)
          : 1.05;
    const ev = prob * clause.estimatedReward * riskMult;
    if (ev > bestEv) {
      bestEv = ev;
      bestId = cid;
    }
  }

  return bestId;
}

export function evaluateSponsorClause(
  clauseId: string,
  ctx: ClauseEvaluationContext
): ClauseEvaluationResult {
  const scale = BALANCE_CONFIG.economy.sponsorPayoutScale;
  const rows = ctx.teamRows;
  if (rows.length === 0) {
    return { succeeded: false, payout: 0, detail: 'Nenhum piloto da equipe largou nesta etapa.' };
  }

  const living = rows.filter((r) => r.alive);
  const dead = rows.filter((r) => !r.alive && !r.ejectedAlive);
  const anyEjected = rows.some((r) => Boolean(r.ejectedAlive));
  const anyAlive = living.length > 0;
  const allAlive = living.length === rows.length;
  const bestPos = living.length > 0 ? Math.min(...living.map((r) => r.position)) : 99;
  const totalKills = rows.reduce((a, r) => a + r.kills, 0);
  const totalFamousKills = rows.reduce((a, r) => a + r.famousKills, 0);
  const totalDamage = rows.reduce((a, r) => a + r.damageDealt, 0);
  const totalDrift = rows.reduce((a, r) => a + r.driftTime, 0);
  const totalEvaded = rows.reduce((a, r) => a + r.evadedHazards, 0);
  const totalMines = rows.reduce((a, r) => a + r.minesUsed, 0);
  const totalMissiles = rows.reduce((a, r) => a + r.missilesUsed, 0);
  const totalBullets = rows.reduce((a, r) => a + r.bulletsUsed, 0);
  const totalDrops = rows.reduce((a, r) => a + r.dropsReceived, 0);
  const totalLuckySaves = rows.reduce((a, r) => a + r.luckySaves, 0);
  const maxHitsAlive = living.length > 0 ? Math.max(...living.map((r) => r.hadHitTaken)) : 0;
  const minHitsAlive = living.length > 0 ? Math.min(...living.map((r) => r.hadHitTaken)) : 999;
  const bestGridGain = living.reduce(
    (best, r) => Math.max(best, (r.gridSlot ?? r.position) - r.position),
    -99
  );

  const pay = (raw: number, msg: string): ClauseEvaluationResult => ({
    succeeded: raw > 0,
    payout: Math.round(raw * scale),
    detail: msg,
  });

  switch (clauseId) {
    // ==================== MOLLY (9) ====================
    case 'molly_1':
      return anyAlive
        ? pay(900 + totalKills * 250, `Sobreviveu (+₵900) + ${totalKills} kill(s).`)
        : pay(0, 'Nenhum piloto chegou vivo.');
    case 'molly_2':
      return living.some((r) => r.hp >= r.maxHp * 0.5)
        ? pay(1400, 'Terminou com >= 50% de HP!')
        : pay(0, 'Não manteve 50% de HP.');
    case 'molly_3':
      return living.some((r) => r.hp <= 25) || anyEjected
        ? pay(2050, anyEjected ? 'Sobreviveu por Ejeção Milagrosa!' : 'Sobreviveu por um triz (<= 25 HP)!')
        : pay(0, 'Não fechou com <= 25 HP vivo nem ejetou.');
    case 'molly_4':
      return bestPos <= 8 ? pay(1100, `Fechou em ${bestPos}º (Top 8)!`) : pay(0, 'Ficou fora do Top 8.');
    case 'molly_5':
      return anyAlive && totalEvaded >= 3
        ? pay(1400, `Desviou de ${totalEvaded} perigos vivo!`)
        : pay(0, `Precisava 3+ desvios vivo (fez ${totalEvaded}).`);
    case 'molly_6':
      return anyAlive && minHitsAlive <= 25
        ? pay(1400, `Sobreviveu tomando apenas ${minHitsAlive} impactos!`)
        : pay(0, `Sofreu ${minHitsAlive} impactos (limite: 25) ou morreu.`);
    case 'molly_7':
      return anyAlive && totalMissiles === 0
        ? pay(1050, 'Chegou vivo sem gastar míssil!')
        : pay(0, 'Disparou míssil ou não sobreviveu.');
    case 'molly_8':
      return bestPos <= 4 ? pay(2100, `Doce Pódio: fechou em ${bestPos}º lugar!`) : pay(0, 'Fora do Top 4.');
    case 'molly_9':
      return living.some((r) => r.hp >= r.maxHp * 0.8)
        ? pay(2200, 'Bandeja inteira: terminou com >= 80% HP!')
        : pay(0, 'Não terminou com >= 80% HP.');

    // ==================== IFODE (9) ====================
    case 'ifode_1':
      if (dead.some((r) => (r.deathLap ?? 1) >= 2)) {
        return pay(1600, 'Piloto morreu em combate — seguro Entrega Mortal pago!');
      }
      return anyAlive || anyEjected ? pay(650, 'Piloto sobreviveu (taxa mínima +₵650).') : pay(0, 'Sem entrega válida.');
    case 'ifode_2':
      return totalKills >= 1
        ? pay(1400 + (totalMines >= 1 ? 350 : 0), `${totalKills} kill(s)${totalMines >= 1 ? ` + ${totalMines} mina(s)!` : '!'}`)
        : pay(0, 'Precisava fazer 1+ kill para a gorjeta.');
    case 'ifode_3':
      return bestPos <= 5 ? pay(1500, `Top 5 (${bestPos}º lugar)!`) : pay(0, 'Fora do Top 5.');
    case 'ifode_4':
      if (totalDrops > 0) return pay(2600, 'Sponsor Drop recebido em pista!');
      return totalDamage >= 95
        ? pay(1600, `Causou ${Math.round(totalDamage)} de dano pesado (+₵1.600)!`)
        : pay(0, `Sem Drop e apenas ${Math.round(totalDamage)}/95 dano.`);
    case 'ifode_5':
      return ctx.totalRaceDeaths > 0
        ? pay(ctx.totalRaceDeaths * 350, `${ctx.totalRaceDeaths} morte(s) no grid!`)
        : pay(0, 'Ninguém morreu na corrida.');
    case 'ifode_6':
      return anyAlive && maxHitsAlive >= 45
        ? pay(1950, `Aguentou ${maxHitsAlive} impactos e chegou vivo!`)
        : pay(0, `Aguentou ${maxHitsAlive}/45 impactos vivo.`);
    case 'ifode_7':
      return totalBullets >= 150 && totalMines >= 1
        ? pay(1050, `${totalBullets} balas + ${totalMines} mina(s) na pista!`)
        : pay(0, `Precisava 150+ balas e 1+ mina.`);
    case 'ifode_8':
      return totalDamage >= 65
        ? pay(1450, `Causou ${Math.round(totalDamage)} de dano em combate!`)
        : pay(0, `Dano ${Math.round(totalDamage)}/65.`);
    case 'ifode_9':
      return bestPos <= 6 && totalKills >= 1
        ? pay(2150, `${totalKills} kill(s) e ${bestPos}º lugar vivo!`)
        : pay(0, 'Precisava 1+ kill e terminar vivo no Top 6.');

    // ==================== ALMOST CORRECT (9) ====================
    case 'almost_1':
      return anyAlive && ctx.rationLevel === 'cheap'
        ? pay(1450, 'Lucrou usando Ração Industrial Barata!')
        : pay(0, 'Precisava correr com Ração Barata e sobreviver.');
    case 'almost_2':
      return living.some((r) => r.position >= 2 && r.position <= 4)
        ? pay(1950, `Quase lá! Chegou em ${bestPos}º lugar.`)
        : pay(0, 'Não fechou em 2º, 3º ou 4º.');
    case 'almost_3':
      return totalBullets >= 260
        ? pay(1100, `${totalBullets} balas disparadas!`)
        : pay(0, `Disparou ${totalBullets}/260 balas.`);
    case 'almost_4':
      return anyAlive && ctx.minStartingHpRatio < 0.8
        ? pay(2100, 'Largou avariado (<80% HP) e chegou vivo!')
        : pay(0, 'Não largou avariado ou morreu.');
    case 'almost_5':
      return bestPos <= 6 ? pay(1200, `Chegou em ${bestPos}º (Top 6)!`) : pay(0, 'Fora do Top 6.');
    case 'almost_6':
      return allAlive && totalMines <= 1
        ? pay(1350, 'Sem mortes e economia máxima de minas!')
        : pay(0, 'Teve morte ou gastou 2+ minas.');
    case 'almost_7':
      return anyAlive && !ctx.usedConsumable
        ? pay(1050, 'Chegou vivo sem gastar consumível!')
        : pay(0, 'Usou consumível ou morreu.');
    case 'almost_8':
      return living.some((r) => r.hp < r.maxHp * 0.65)
        ? pay(1500, 'Cruzou vivo com a lataria abaixo de 65% HP!')
        : pay(0, 'Terminou inteiro demais ou morreu.');
    case 'almost_9':
      return bestPos <= 7 && Boolean(ctx.hasDualRoleOrLowPP)
        ? pay(2200, `Mão de obra barata entregou ${bestPos}º lugar!`)
        : pay(0, 'Precisava Piloto+Mecânico ou PP <= 25 no Top 7.');

    // ==================== SMOLKSGARDEN (9) ====================
    case 'smolks_1':
      return totalDrift >= 5.5
        ? pay(1450, `Fez ${totalDrift.toFixed(1)}s de drift!`)
        : pay(0, `Apenas ${totalDrift.toFixed(1)}s de drift (meta: 5,5s).`);
    case 'smolks_2':
      return living.some((r) => r.hp < r.maxHp * 0.4)
        ? pay(2050, 'Cruzou fumegando com < 40% HP!')
        : pay(0, 'Não cruzou vivo abaixo de 40% HP.');
    case 'smolks_3':
      if ((anyAlive && totalLuckySaves > 0) || anyEjected) {
        return pay(2300, 'Pulmão de Ferro: sobreviveu por pura sorte!');
      }
      return anyAlive ? pay(750, 'Chegou vivo (base +₵750).') : pay(0, 'Morreu na pista.');
    case 'smolks_4':
      return bestPos <= 6 && totalDrift >= 3
        ? pay(1550, `${totalDrift.toFixed(1)}s de drift + ${bestPos}º lugar!`)
        : pay(0, 'Faltou drift (3s) ou Top 6.');
    case 'smolks_5':
      return anyAlive && totalMines >= 2
        ? pay(1150, `Soltou ${totalMines} minas e sobreviveu!`)
        : pay(0, 'Faltou 2+ minas vivo.');
    case 'smolks_6':
      return ctx.teamAudience >= 2400
        ? pay(2000, `${ctx.teamAudience}M de audiência gerada!`)
        : pay(0, `Audiência ${ctx.teamAudience}M / 2.400M.`);
    case 'smolks_7':
      return ctx.teamAudience >= 1300
        ? pay(1100, `Cinzeiro cheio: ${ctx.teamAudience}M de audiência!`)
        : pay(0, `Audiência ${ctx.teamAudience}M / 1.300M.`);
    case 'smolks_8':
      return totalDamage >= 70 && totalDrift >= 2
        ? pay(1550, `${Math.round(totalDamage)} dano + ${totalDrift.toFixed(1)}s drift!`)
        : pay(0, 'Precisava 70+ dano e 2s+ drift.');
    case 'smolks_9':
      return totalKills >= 1 && totalDrift >= 4
        ? pay(2300, `Baforada mortal: ${totalKills} kill(s) + ${totalDrift.toFixed(1)}s drift!`)
        : pay(0, 'Precisava 1+ kill e 4s+ drift.');

    // ==================== AMERICONTAS (9) ====================
    case 'ameri_1':
      return bestPos <= 3 ? pay(3300, `Pódio (${bestPos}º) — Balanço Positivo!`) : pay(0, 'Fora do Top 3.');
    case 'ameri_2':
      return dead.some((r) => r.kills >= 1 || r.audience >= 1200)
        ? pay(3400, 'Sinistro lucrativo abatido no imposto!')
        : pay(0, 'Nenhuma morte elegível para abatimento.');
    case 'ameri_3': {
      if (bestPos > 6) return pay(0, 'Fora do Top 6.');
      const roll = ctx.rng.pick([900, 2200, 3400]);
      return pay(roll, `Contabilidade criativa auditou +₵${roll}!`);
    }
    case 'ameri_4':
      return totalDamage >= 100
        ? pay(2400, `${Math.round(totalDamage)} de dano bruto causado!`)
        : pay(0, `Dano ${Math.round(totalDamage)}/100.`);
    case 'ameri_5': {
      const amt = (anyAlive ? 600 : 0) + totalKills * 900;
      return amt > 0
        ? pay(amt, `${anyAlive ? 'Vivo (+₵600) + ' : ''}${totalKills} kill(s) faturados!`)
        : pay(0, 'Nenhum piloto vivo nem kills.');
    }
    case 'ameri_6':
      return bestPos <= 7 ? pay(1700, `Auditoria limpa no Top 7 (${bestPos}º)!`) : pay(0, 'Fora do Top 7.');
    case 'ameri_7':
      return anyAlive && totalBullets >= 300
        ? pay(1650, `Nota fria: ${totalBullets} balas vivo!`)
        : pay(0, `Disparou ${totalBullets}/300 balas ou morreu.`);
    case 'ameri_8':
      return bestPos <= 6 && living.some((r) => r.hp >= r.maxHp * 0.55)
        ? pay(2500, `Isenção aprovada: ${bestPos}º com >= 55% HP!`)
        : pay(0, 'Precisava Top 6 com >= 55% HP.');
    case 'ameri_9':
      return bestPos <= 2 || (living.length >= 2 && living.every((r) => r.position <= 6))
        ? pay(3900, 'Lucro recorde entregue à diretoria!')
        : pay(0, 'Precisava Top 2 ou 2 carros no Top 6.');

    // ==================== LITTLE TIGER (9) ====================
    case 'tiger_1':
      return bestPos === 1
        ? pay(5000, 'HORÁRIO PAGANTE! 1º lugar = Jackpot!')
        : pay(0, 'Não venceu — a banca levou tudo.');
    case 'tiger_2':
      if ((anyAlive && totalLuckySaves > 0) || anyEjected) return pay(4400, 'Carta da Sorte ativada!');
      return bestPos <= 5 ? pay(1500, `Top 5 garantiu prêmio menor (+₵1.500).`) : pay(0, 'Sem sorte nem Top 5.');
    case 'tiger_3':
      return anyAlive && ctx.totalRaceDeaths > 0
        ? pay(ctx.totalRaceDeaths * 550, `Chegou vivo em meio a ${ctx.totalRaceDeaths} morte(s)!`)
        : pay(0, 'Morreu ou não houve mortes no grid.');
    case 'tiger_4':
      return ctx.teamAudience >= 3500
        ? pay(3600, `All-In vencido: ${ctx.teamAudience}M de audiência!`)
        : pay(0, `Audiência ${ctx.teamAudience}M / 3.500M.`);
    case 'tiger_5':
      return totalKills >= 2
        ? pay(4300, `Dobradinha da Casa (${totalKills} kills)!`)
        : pay(0, `Fez ${totalKills}/2 kills.`);
    case 'tiger_6':
      return anyAlive && totalMines > 0
        ? pay(Math.min(2200, totalMines * 550), `${totalMines} mina(s) na pista e vivo!`)
        : pay(0, 'Morreu ou não usou minas.');
    case 'tiger_7': {
      if (bestPos > 8) return pay(0, 'Fora do Top 8.');
      const roll = ctx.rng.pick([1100, 1700, 2400]);
      return pay(roll, `Aposta de Bar bateu: +₵${roll}!`);
    }
    case 'tiger_8':
      return anyAlive && bestGridGain >= 3
        ? pay(2600, `Zebra linda: ganhou +${bestGridGain} posições na pista!`)
        : pay(0, `Ganhou ${Math.max(0, bestGridGain)}/3 posições.`);
    case 'tiger_9':
      return bestPos <= 5 && totalDamage >= 80
        ? pay(2700, `Múltipla batida: ${bestPos}º + ${Math.round(totalDamage)} dano!`)
        : pay(0, 'Precisava Top 5 e 80+ dano.');

    // ==================== MCDROGAS (9) ====================
    case 'mc_1':
      return ctx.usedConsumable && bestPos <= 5
        ? pay(2800, `Teste de laboratório aprovado em ${bestPos}º!`)
        : pay(0, 'Precisava usar consumível e fechar no Top 5.');
    case 'mc_2': {
      const amt = totalKills * 1200 + (totalMissiles > 0 ? 500 : 0);
      return amt > 0
        ? pay(amt, `${totalKills} kill(s)${totalMissiles > 0 ? ' + míssil disparado!' : '!'}`)
        : pay(0, 'Nenhum kill nem míssil.');
    }
    case 'mc_3':
      return totalDamage >= 120
        ? pay(2600, `${Math.round(totalDamage)} de dano mutante!`)
        : pay(0, `Dano ${Math.round(totalDamage)}/120.`);
    case 'mc_4':
      return anyAlive && maxHitsAlive >= 65
        ? pay(3400, `Cobaia aguentou ${maxHitsAlive} impactos!`)
        : pay(0, `Aguentou ${maxHitsAlive}/65 impactos vivo.`);
    case 'mc_5':
      return totalMissiles >= 1 && totalKills >= 1
        ? pay(2800, 'Míssil disparado + kill confirmado!')
        : pay(0, 'Precisava disparar míssil e conseguir kill.');
    case 'mc_6':
      return living.some((r) => r.hp <= 20) || anyEjected
        ? pay(3600, anyEjected ? 'Sobreviveu via Ejeção Milagrosa!' : 'Sobreviveu em batimento crítico (<= 20 HP)!')
        : pay(0, 'Não terminou vivo com <= 20 HP.');
    case 'mc_7':
      return anyAlive && totalDamage >= 70
        ? pay(1700, `Cobaia entregou ${Math.round(totalDamage)} de dano vivo!`)
        : pay(0, `Dano ${Math.round(totalDamage)}/70 ou morreu.`);
    case 'mc_8':
      return anyAlive && ctx.usedConsumable
        ? pay(1850, 'Seringa testada em pista com sobrevivência!')
        : pay(0, 'Precisava usar consumível e chegar vivo.');
    case 'mc_9':
      return totalDamage >= 170 && totalKills >= 1
        ? pay(4100, `Overdose bélica: ${Math.round(totalDamage)} dano + ${totalKills} kill(s)!`)
        : pay(0, 'Precisava 170+ dano e 1+ kill.');

    // ==================== AVESTRUZ SENIOR (9) ====================
    case 'ave_1': {
      if (totalKills >= 3) return pay(5500, `Topo da Pirâmide: ${totalKills} kills!`);
      if (totalKills === 2) return pay(3100, 'Pirâmide Nível 2: 2 kills!');
      if (totalKills === 1) return pay(1000, 'Base da Pirâmide: 1 kill.');
      return pay(0, 'Nenhum kill para a pirâmide.');
    }
    case 'ave_2':
      if (rows.length >= 2 && allAlive) return pay(3100, 'Os 2 carros do rebanho sobreviveram!');
      return bestPos <= 4 ? pay(2300, `Chegou em ${bestPos}º (Top 4)!`) : pay(0, 'Fora do Top 4.');
    case 'ave_3':
      return bestPos <= 3 ? pay(2700, `Pódio (${bestPos}º lugar)!`) : pay(0, 'Fora do Top 3.');
    case 'ave_4':
      return totalFamousKills >= 1
        ? pay(3900, `${totalFamousKills} piloto(s) famoso(s) eliminado(s)!`)
        : pay(0, 'Nenhum piloto famoso eliminado.');
    case 'ave_5': {
      const drained = living.some((r) => {
        const startBul = ctx.startingBulletsPerDriver[r.racerId] ?? 420;
        return r.bulletsUsed >= startBul * 0.75;
      });
      return drained ? pay(1800, 'Esvaziou >= 75% do pente vivo!') : pay(0, 'Sobrou bala demais ou morreu.');
    }
    case 'ave_6':
      return ctx.teamAudience >= 2600 && totalKills >= 1
        ? pay(2800, `${ctx.teamAudience}M aud. + ${totalKills} kill(s)!`)
        : pay(0, 'Faltou 2.600M audiência ou 1 kill.');
    case 'ave_7':
      return bestPos <= 7 && ctx.rationLevel !== 'cheap'
        ? pay(1750, `Rebanho bem nutrido fechou em ${bestPos}º!`)
        : pay(0, 'Usou Ração Barata ou ficou fora do Top 7.');
    case 'ave_8':
      return anyAlive && ctx.teamAudience >= 1900
        ? pay(1750, `Pena no asfalto: ${ctx.teamAudience}M de audiência vivo!`)
        : pay(0, `Audiência ${ctx.teamAudience}M / 1.900M ou morreu.`);
    case 'ave_9':
      return bestPos <= 3 && totalKills >= 1
        ? pay(4000, `Pasto vazio: ${bestPos}º lugar + ${totalKills} kill(s)!`)
        : pay(0, 'Precisava Top 3 e 1+ kill.');

    // ==================== DEFORESTON (9) ====================
    case 'def_1':
      return bestPos <= 3 ? pay(3600, `SLA cumprido: ${bestPos}º lugar!`) : pay(0, 'Fora do Top 3.');
    case 'def_2':
      return bestPos === 1 ? pay(5200, 'Entrega Prime em 1º lugar!') : pay(0, 'Não venceu a corrida.');
    case 'def_3':
      return bestPos <= 5 && living.some((r) => r.hp > r.maxHp * 0.55)
        ? pay(2800, 'Servidor estável: Top 5 com > 55% HP!')
        : pay(0, 'Não manteve > 55% HP no Top 5.');
    case 'def_4':
      if (totalDrops > 0) return pay(4400, 'Drone da Nuvem entregue!');
      return bestPos <= 5 && totalEvaded >= 4
        ? pay(3400, `Desviou de ${totalEvaded} perigos no Top 5!`)
        : pay(0, 'Sem Drop e faltou Top 5 com 4+ desvios.');
    case 'def_5':
      return totalDamage >= 135 && bestPos <= 4
        ? pay(4800, `${Math.round(totalDamage)} de dano + ${bestPos}º lugar!`)
        : pay(0, 'Precisava 135+ dano e Top 4.');
    case 'def_6': {
      const amt = totalKills * 950 + (allAlive ? 1500 : 0);
      return amt > 0
        ? pay(amt, `${totalKills} kill(s) ${allAlive ? '+ frota 100% viva' : ''}`)
        : pay(0, 'Sem kills e sofreu baixa.');
    }
    case 'def_7':
      return bestPos <= 6 && totalBullets >= 320
        ? pay(2700, `Logística: ${totalBullets} balas no Top 6!`)
        : pay(0, `Precisava 320+ balas no Top 6.`);
    case 'def_8':
      if (living.length >= 2 && living.every((r) => r.position <= 6)) {
        return pay(4200, 'Entrega Dupla: 2 carros vivos no Top 6!');
      }
      return bestPos <= 3 ? pay(3200, `1 carro garantiu Top 3 (${bestPos}º)!`) : pay(0, 'Sem entrega dupla nem Top 3.');
    case 'def_9':
      return bestPos <= 2 && living.some((r) => r.position <= 2 && r.hp >= r.maxHp * 0.7)
        ? pay(5400, `Uptime 100%: ${bestPos}º lugar com >= 70% HP!`)
        : pay(0, 'Precisava Top 2 com >= 70% HP.');

    // ==================== FACESTONKS (9) ====================
    case 'face_1':
      return ctx.teamAudience >= 5200
        ? pay(5000, `Trend Mundial: ${ctx.teamAudience}M de audiência!`)
        : pay(0, `Audiência ${ctx.teamAudience}M / 5.200M.`);
    case 'face_2':
      return rows.some((r) => r.nextTemporaryTrait === 'Showman')
        ? pay(4100, 'Piloto viralizou como Showman!')
        : pay(0, 'Não ativou Showman.');
    case 'face_3':
      return totalFamousKills >= 1
        ? pay(4900, 'Cancelou um Piloto Famoso ao vivo!')
        : pay(0, 'Nenhum piloto famoso eliminado.');
    case 'face_4':
      return totalDrift >= 7 && ctx.teamAudience >= 3600
        ? pay(4000, `${totalDrift.toFixed(1)}s drift + ${ctx.teamAudience}M aud.!`)
        : pay(0, 'Precisava 7s+ drift e 3.600M audiência.');
    case 'face_5':
      return pay(
        Math.min(3100, Math.round(ctx.teamAudience * 0.45)),
        `Cotação ao vivo: ${ctx.teamAudience}M × ₵0,45 (teto ₵3.100).`
      );
    case 'face_6':
      return bestPos <= 3 && ctx.hasStyleUpgradeOrShowcar
        ? pay(4100, 'Close no Pódio com Showcar/Estética!')
        : pay(0, 'Precisava Top 3 com Showcar ou Estética.');
    case 'face_7':
      return anyAlive && ctx.teamAudience >= 3000
        ? pay(2800, `Stories do Grid: ${ctx.teamAudience}M aud. vivo!`)
        : pay(0, `Audiência ${ctx.teamAudience}M / 3.000M ou morreu.`);
    case 'face_8':
      return anyAlive && totalDrift >= 4.5
        ? pay(2750, `Corte viral: ${totalDrift.toFixed(1)}s de drift vivo!`)
        : pay(0, `Apenas ${totalDrift.toFixed(1)}/4,5s drift ou morreu.`);
    case 'face_9':
      return bestPos <= 2 && ctx.teamAudience >= 4200
        ? pay(5600, `Viral Explosivo: ${bestPos}º + ${ctx.teamAudience}M aud.!`)
        : pay(0, 'Precisava Top 2 e 4.200M+ audiência.');

    // ==================== OPAQUE AI (9) ====================
    case 'opaque_1':
      return bestPos === 1 && totalKills >= 1
        ? pay(5800, 'ALINHAMENTO SUPREMO: Vitória + Kill!')
        : pay(0, 'Precisava 1º lugar com 1+ kill.');
    case 'opaque_2':
      return bestPos <= 6 && totalMissiles >= 1 && totalMines >= 1 && totalBullets >= 250
        ? pay(3900, 'Treinamento Multimodal completo no Top 6!')
        : pay(0, 'Precisava Míssil + Mina + 250 balas no Top 6.');
    case 'opaque_3':
      return bestPos <= 4 && totalEvaded >= 4
        ? pay(4400, `Zero Alucinação: ${totalEvaded} desvios + ${bestPos}º lugar!`)
        : pay(0, 'Precisava 4+ desvios e Top 4.');
    case 'opaque_4': {
      const maxAud = Math.max(...ctx.allRows.map((r) => r.audience));
      const maxDmg = Math.max(...ctx.allRows.map((r) => r.damageDealt));
      const ledAud = rows.some((r) => r.audience >= maxAud && maxAud > 0);
      const ledDmg = rows.some((r) => r.damageDealt >= maxDmg && maxDmg > 0);
      return ledAud || ledDmg
        ? pay(5600, ledAud ? 'Liderou a corrida em Audiência!' : 'Liderou a corrida em Dano!')
        : pay(0, 'Não liderou audiência nem dano.');
    }
    case 'opaque_5': {
      const amt = Math.min(3500, (bestPos <= 5 ? 1300 : 0) + totalKills * 1100);
      return amt > 0
        ? pay(amt, `Scaling Law: ${bestPos <= 5 ? 'Top 5 + ' : ''}${totalKills} kill(s)!`)
        : pay(0, 'Fora do Top 5 e sem kills.');
    }
    case 'opaque_6': {
      if (bestPos > 5) return pay(0, 'Fora do Top 5.');
      const mult = ctx.rng.pick([1.25, 1.5, 1.75, 2.0]);
      const amt = Math.min(5200, Math.round(ctx.tvQuotaIncome * mult));
      return pay(amt, `Black Box sorteou ${mult}× sobre a Cota de TV (+₵${amt})!`);
    }
    case 'opaque_7':
      return anyAlive && totalMissiles >= 1 && totalBullets >= 250
        ? pay(2800, 'Treino em Lote: míssil + 250+ balas vivo!')
        : pay(0, 'Precisava Míssil + 250+ balas vivo.');
    case 'opaque_8':
      return anyAlive && totalDamage >= 115
        ? pay(2900, `Inferência Rápida: ${Math.round(totalDamage)} de dano vivo!`)
        : pay(0, `Dano ${Math.round(totalDamage)}/115 ou morreu.`);
    case 'opaque_9':
      return bestPos <= 3 && totalKills >= 2
        ? pay(6200, `SINGULARIDADE: ${bestPos}º lugar + ${totalKills} kills!`)
        : pay(0, 'Precisava Top 3 e 2+ kills.');

    default:
      return pay(0, 'Cláusula desconhecida.');
  }
}
