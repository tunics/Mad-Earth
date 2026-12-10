import type { PostRaceSummaryRow } from './types';
import type { SponsorBrand, SponsorClause } from './careerTypes';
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
  startingBulletsPerDriver: Record<string, number>;
  rng: SeededRng;
}

export interface ClauseEvaluationResult {
  succeeded: boolean;
  payout: number;
  detail: string;
}

export const SPONSOR_BRANDS: SponsorBrand[] = [
  // ==================== TIER 1 (Fama 0-10) ====================
  {
    id: 'molly',
    name: 'Molly',
    segment: 'Empresa de Maria Mole',
    slogan: 'Porque o que vc quer tá mole',
    tier: 1,
    minFame: 0,
    durationRaces: 3,
    signingBonus: 400,
    cancelFeePerRace: 250,
    identityTag: 'Sobrevivência & Chegar Vivo',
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
      },
      {
        id: 'molly_2',
        brandId: 'molly',
        title: 'Consistência Mole',
        description: 'Terminar vivo mantendo >= 50% do HP (+₵1.300).',
        riskTag: 'TÁTICA',
      },
      {
        id: 'molly_3',
        brandId: 'molly',
        title: 'Mole, Mas Vivo',
        description: 'Cruzar a linha vivo com <= 25 HP (+₵1.800).',
        riskTag: 'ARRISCADA',
      },
      {
        id: 'molly_4',
        brandId: 'molly',
        title: 'Sobremesa no Top 8',
        description: 'Terminar vivo entre os 8 primeiros (+₵1.100).',
        riskTag: 'SEGURA',
      },
      {
        id: 'molly_5',
        brandId: 'molly',
        title: 'Esquiva Macia',
        description: 'Desviar de 3+ perigos na corrida e chegar vivo (+₵1.250).',
        riskTag: 'TÁTICA',
      },
      {
        id: 'molly_6',
        brandId: 'molly',
        title: 'Entrega Sem Susto',
        description: 'Terminar vivo tomando <= 25 impactos de tiro/explosão (+₵1.200).',
        riskTag: 'TÁTICA',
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
    signingBonus: 450,
    cancelFeePerRace: 300,
    identityTag: 'Seguro Sádico, Caos & Minas',
    primaryColor: '#ef4444',
    accentColor: '#ffffff',
    logoPath: './sponsors/ifode.jpg',
    clauses: [
      {
        id: 'ifode_1',
        brandId: 'ifode',
        title: 'Entrega Mortal',
        description: 'Se um piloto seu MORRER após a V1: +₵1.500 (se viver: +₵500).',
        riskTag: 'SEGURA',
      },
      {
        id: 'ifode_2',
        brandId: 'ifode',
        title: 'Gorjeta Explosiva',
        description: '+₵450 por mina solta na pista + ₵600 por kill.',
        riskTag: 'TÁTICA',
      },
      {
        id: 'ifode_3',
        brandId: 'ifode',
        title: 'Frete Relâmpago',
        description: 'Terminar vivo no Top 5 (+₵1.400).',
        riskTag: 'TÁTICA',
      },
      {
        id: 'ifode_4',
        brandId: 'ifode',
        title: 'Entrega Aérea',
        description: 'Receber Sponsor Drop (+₵2.500) OU disparar 250+ balas (+₵850).',
        riskTag: 'ARRISCADA',
      },
      {
        id: 'ifode_5',
        brandId: 'ifode',
        title: 'Alguém se Fodeu',
        description: '+₵300 por cada morte total ocorrida no grid nesta corrida.',
        riskTag: 'SEGURA',
      },
      {
        id: 'ifode_6',
        brandId: 'ifode',
        title: 'Entregador Guerreiro',
        description: 'Sofrer 45+ impactos e ainda cruzar a linha vivo (+₵1.350).',
        riskTag: 'ARRISCADA',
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
    signingBonus: 550,
    cancelFeePerRace: 300,
    identityTag: 'Custo Baixo & Carro Castigado',
    primaryColor: '#f59e0b',
    accentColor: '#18181b',
    logoPath: './sponsors/almost_correct.jpg',
    clauses: [
      {
        id: 'almost_1',
        brandId: 'almost_correct',
        title: 'Fábrica Feliz',
        description: 'Correr usando Ração Industrial Barata e terminar vivo (+₵1.350).',
        riskTag: 'TÁTICA',
      },
      {
        id: 'almost_2',
        brandId: 'almost_correct',
        title: 'Quase Lá',
        description: 'Terminar em 2º, 3º ou 4º lugar (+₵1.600).',
        riskTag: 'ARRISCADA',
      },
      {
        id: 'almost_3',
        brandId: 'almost_correct',
        title: 'Just Shoot It',
        description: 'Disparar 300+ balas de metralhadora na corrida (+₵1.200).',
        riskTag: 'SEGURA',
      },
      {
        id: 'almost_4',
        brandId: 'almost_correct',
        title: 'Sola Gasta',
        description: 'Largar com carro avariado (< 80% HP) e cruzar vivo (+₵1.750).',
        riskTag: 'ARRISCADA',
      },
      {
        id: 'almost_5',
        brandId: 'almost_correct',
        title: 'Linha de Produção',
        description: 'Terminar vivo no Top 6 (+₵1.200).',
        riskTag: 'SEGURA',
      },
      {
        id: 'almost_6',
        brandId: 'almost_correct',
        title: 'Equipe Econômica',
        description: 'Sem mortes na equipe e usando <= 1 mina (+₵1.150).',
        riskTag: 'TÁTICA',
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
    cancelFeePerRace: 350,
    identityTag: 'Fumaça, Drift & Fumegando',
    primaryColor: '#b91c1c',
    accentColor: '#f5f5f4',
    logoPath: './sponsors/smolksgarden.jpg',
    clauses: [
      {
        id: 'smolks_1',
        brandId: 'smolksgarden',
        title: 'Chaminé na Curva',
        description: 'Acumular 6s+ de drift na corrida (+₵1.400).',
        riskTag: 'TÁTICA',
      },
      {
        id: 'smolks_2',
        brandId: 'smolksgarden',
        title: 'Motor Fumegando',
        description: 'Cruzar a linha vivo com < 40% HP (+₵1.850).',
        riskTag: 'ARRISCADA',
      },
      {
        id: 'smolks_3',
        brandId: 'smolksgarden',
        title: 'Pulmão de Ferro',
        description: 'Ativar Salvamento por Sorte vivo (+₵2.400) OU chegar vivo (+₵600).',
        riskTag: 'SEGURA',
      },
      {
        id: 'smolks_4',
        brandId: 'smolksgarden',
        title: 'Queima de Pneu',
        description: '3s+ de drift e terminar no Top 6 (+₵1.500).',
        riskTag: 'TÁTICA',
      },
      {
        id: 'smolks_5',
        brandId: 'smolksgarden',
        title: 'Cortina de Fumaça',
        description: 'Soltar 2+ minas e terminar vivo (+₵1.300).',
        riskTag: 'SEGURA',
      },
      {
        id: 'smolks_6',
        brandId: 'smolksgarden',
        title: 'Fumaça no Holofote',
        description: 'Gerar 2.200M+ de audiência na etapa (+₵1.500).',
        riskTag: 'ARRISCADA',
      },
    ],
  },

  // ==================== TIER 2 (Fama 35-45) ====================
  {
    id: 'americontas',
    name: 'Americontas',
    segment: 'Empresa Contábil',
    slogan: 'Fazemos os números trabalharem a seu favor',
    tier: 2,
    minFame: 35,
    durationRaces: 4,
    signingBonus: 2200,
    cancelFeePerRace: 900,
    identityTag: 'Luvas Enormes & Contabilidade Criativa',
    primaryColor: '#dc2626',
    accentColor: '#fde047',
    logoPath: './sponsors/americontas.jpg',
    clauses: [
      {
        id: 'ameri_1',
        brandId: 'americontas',
        title: 'Balanço Trimestral',
        description: 'Terminar no Top 3 (+₵2.600; fora do Top 3: ₵0).',
        riskTag: 'ARRISCADA',
      },
      {
        id: 'ameri_2',
        brandId: 'americontas',
        title: 'Abatimento por Sinistro',
        description: 'Piloto morrer com 1+ kill ou 1.000M+ audiência (+₵2.800).',
        riskTag: 'ARRISCADA',
      },
      {
        id: 'ameri_3',
        brandId: 'americontas',
        title: 'Inconsistência Contábil',
        description: 'Terminar no Top 6 sorteia bônus "criativo" de ₵600, ₵1.800 ou ₵3.200!',
        riskTag: 'TÁTICA',
      },
      {
        id: 'ameri_4',
        brandId: 'americontas',
        title: 'Receita Bruta',
        description: 'Causar 85+ de dano total na corrida (+₵1.900).',
        riskTag: 'TÁTICA',
      },
      {
        id: 'ameri_5',
        brandId: 'americontas',
        title: 'Dividendos Sangrentos',
        description: '+₵950 por cada kill causado pela equipe.',
        riskTag: 'SEGURA',
      },
      {
        id: 'ameri_6',
        brandId: 'americontas',
        title: 'Auditoria Limpa',
        description: 'Terminar vivo no Top 7 (+₵1.700).',
        riskTag: 'SEGURA',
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
    signingBonus: 1100,
    cancelFeePerRace: 650,
    identityTag: 'Jackpots Tudo-ou-Nada & Caos',
    primaryColor: '#f97316',
    accentColor: '#facc15',
    logoPath: './sponsors/little_tiger.jpg',
    clauses: [
      {
        id: 'tiger_1',
        brandId: 'little_tiger',
        title: 'Horário Pagante (Jackpot)',
        description: 'Vencer em 1º lugar: +₵5.200 (senão ₵0!).',
        riskTag: 'ARRISCADA',
      },
      {
        id: 'tiger_2',
        brandId: 'little_tiger',
        title: 'Carta da Sorte',
        description: 'Ativar Salvamento por Sorte vivo (+₵4.500) OU Top 5 (+₵900).',
        riskTag: 'TÁTICA',
      },
      {
        id: 'tiger_3',
        brandId: 'little_tiger',
        title: 'Banca do Caos',
        description: '+₵450 por cada morte total na corrida (se você chegar vivo!).',
        riskTag: 'SEGURA',
      },
      {
        id: 'tiger_4',
        brandId: 'little_tiger',
        title: 'All-In na Audiência',
        description: 'Bater 3.400M+ de audiência na etapa: +₵3.200 (senão ₵0!).',
        riskTag: 'ARRISCADA',
      },
      {
        id: 'tiger_5',
        brandId: 'little_tiger',
        title: 'Dobradinha da Casa',
        description: 'Fazer 2+ kills na mesma corrida (+₵4.200).',
        riskTag: 'ARRISCADA',
      },
      {
        id: 'tiger_6',
        brandId: 'little_tiger',
        title: 'Roleta de Minas',
        description: '+₵550 por cada mina lançada se chegar vivo.',
        riskTag: 'SEGURA',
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
    signingBonus: 1400,
    cancelFeePerRace: 700,
    identityTag: 'Cobaias, Dano Pesado & Mísseis',
    primaryColor: '#eab308',
    accentColor: '#dc2626',
    logoPath: './sponsors/mcdrogas.jpg',
    clauses: [
      {
        id: 'mc_1',
        brandId: 'mcdrogas',
        title: 'Teste de Laboratório',
        description: 'Usar Consumível pré-corrida e chegar no Top 5 (+₵2.600).',
        riskTag: 'TÁTICA',
      },
      {
        id: 'mc_2',
        brandId: 'mcdrogas',
        title: 'Dose Letal',
        description: '+₵1.200 por cada kill causado pela equipe.',
        riskTag: 'SEGURA',
      },
      {
        id: 'mc_3',
        brandId: 'mcdrogas',
        title: 'Mutação Agressiva',
        description: 'Causar 110+ de dano total na etapa (+₵2.400).',
        riskTag: 'TÁTICA',
      },
      {
        id: 'mc_4',
        brandId: 'mcdrogas',
        title: 'Cobaia Blindada',
        description: 'Sofrer 65+ impactos e ainda cruzar a linha vivo (+₵2.500).',
        riskTag: 'ARRISCADA',
      },
      {
        id: 'mc_5',
        brandId: 'mcdrogas',
        title: 'Coquetel de Míssil',
        description: 'Disparar Míssil e fazer 1+ kill na corrida (+₵2.700).',
        riskTag: 'TÁTICA',
      },
      {
        id: 'mc_6',
        brandId: 'mcdrogas',
        title: 'Batimento Crítico',
        description: 'Cruzar a linha vivo com <= 20 HP (+₵3.000).',
        riskTag: 'ARRISCADA',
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
    signingBonus: 1500,
    cancelFeePerRace: 800,
    identityTag: 'Pirâmide de Kills & Rebanho',
    primaryColor: '#d97706',
    accentColor: '#fde68a',
    logoPath: './sponsors/avestruz_senior.jpg',
    clauses: [
      {
        id: 'ave_1',
        brandId: 'avestruz_senior',
        title: 'Esquema Piramidal',
        description: '1 kill = +₵900 | 2 kills = +₵2.800 | 3+ kills = +₵5.500!',
        riskTag: 'ARRISCADA',
      },
      {
        id: 'ave_2',
        brandId: 'avestruz_senior',
        title: 'Rebanho Inteiro',
        description: '2 carros vivos (+₵3.200) OU 1 carro no Top 4 (+₵2.000).',
        riskTag: 'TÁTICA',
      },
      {
        id: 'ave_3',
        brandId: 'avestruz_senior',
        title: 'Bico no Pódio',
        description: 'Terminar no Top 3 (+₵2.700).',
        riskTag: 'TÁTICA',
      },
      {
        id: 'ave_4',
        brandId: 'avestruz_senior',
        title: 'Caça ao Faraó',
        description: 'Eliminar um Piloto Famoso (+₵3.600).',
        riskTag: 'ARRISCADA',
      },
      {
        id: 'ave_5',
        brandId: 'avestruz_senior',
        title: 'Ovos de Chumbo',
        description: 'Gastar >= 85% das balas da metralhadora e chegar vivo (+₵2.200).',
        riskTag: 'SEGURA',
      },
      {
        id: 'ave_6',
        brandId: 'avestruz_senior',
        title: 'Monumento Sangrento',
        description: '2.600M+ de audiência + pelo menos 1 kill (+₵2.600).',
        riskTag: 'TÁTICA',
      },
    ],
  },

  // ==================== TIER 3 (Fama 70-85) ====================
  {
    id: 'deforeston',
    name: 'Deforeston',
    segment: 'TI e Logística',
    slogan: 'Salve os data centers',
    tier: 3,
    minFame: 70,
    durationRaces: 8,
    signingBonus: 2800,
    cancelFeePerRace: 1400,
    identityTag: 'SLA de Vitórias & Logística Prime',
    primaryColor: '#0284c7',
    accentColor: '#fb923c',
    logoPath: './sponsors/deforeston.jpg',
    clauses: [
      {
        id: 'def_1',
        brandId: 'deforeston',
        title: 'SLA 99,9%',
        description: 'Terminar no Top 3 (+₵3.000).',
        riskTag: 'TÁTICA',
      },
      {
        id: 'def_2',
        brandId: 'deforeston',
        title: 'Entrega Prime',
        description: 'Vencer a corrida em 1º lugar (+₵4.400).',
        riskTag: 'ARRISCADA',
      },
      {
        id: 'def_3',
        brandId: 'deforeston',
        title: 'Servidor Estável',
        description: 'Top 5 mantendo > 60% HP (+₵2.800).',
        riskTag: 'SEGURA',
      },
      {
        id: 'def_4',
        brandId: 'deforeston',
        title: 'Drone da Nuvem',
        description: 'Receber Sponsor Drop (+₵3.800) OU desviar de 4+ perigos vivo (+₵2.100).',
        riskTag: 'TÁTICA',
      },
      {
        id: 'def_5',
        brandId: 'deforeston',
        title: 'Data Center Quente',
        description: 'Causar 130+ de dano e terminar no Top 4 (+₵3.300).',
        riskTag: 'ARRISCADA',
      },
      {
        id: 'def_6',
        brandId: 'deforeston',
        title: 'Otimização de Frota',
        description: '+₵1.000 por kill + ₵1.400 se toda a equipe sobreviver.',
        riskTag: 'SEGURA',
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
    durationRaces: 8,
    signingBonus: 3000,
    cancelFeePerRace: 1500,
    identityTag: 'Mega-Audiência & Showman',
    primaryColor: '#2563eb',
    accentColor: '#38bdf8',
    logoPath: './sponsors/facestonks.svg',
    clauses: [
      {
        id: 'face_1',
        brandId: 'facestonks',
        title: 'Trend Mundial',
        description: 'Bater 4.800M+ de audiência na etapa (+₵4.200).',
        riskTag: 'ARRISCADA',
      },
      {
        id: 'face_2',
        brandId: 'facestonks',
        title: 'Criador de Conteúdo',
        description: 'Ativar traço Showman ao final da corrida (+₵3.400).',
        riskTag: 'TÁTICA',
      },
      {
        id: 'face_3',
        brandId: 'facestonks',
        title: 'Cancelamento ao Vivo',
        description: 'Eliminar um Piloto Famoso (+₵4.000).',
        riskTag: 'ARRISCADA',
      },
      {
        id: 'face_4',
        brandId: 'facestonks',
        title: 'Engajamento Máximo',
        description: '7s+ de drift e 3.600M+ de audiência (+₵3.600).',
        riskTag: 'TÁTICA',
      },
      {
        id: 'face_5',
        brandId: 'facestonks',
        title: 'Cotação em Tempo Real',
        description: '+₵0,55 por cada 1M de audiência gerada pela equipe (máx. ₵4.200)!',
        riskTag: 'SEGURA',
      },
      {
        id: 'face_6',
        brandId: 'facestonks',
        title: 'Close no Pódio',
        description: 'Top 3 usando Showcar ou upgrade de Estética (+₵3.800).',
        riskTag: 'TÁTICA',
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
    signingBonus: 2600,
    cancelFeePerRace: 1600,
    identityTag: 'Domínio Supremo & Caixa-Preta',
    primaryColor: '#10b981',
    accentColor: '#e2e8f0',
    logoPath: './sponsors/opaque_ai.jpg',
    clauses: [
      {
        id: 'opaque_1',
        brandId: 'opaque_ai',
        title: 'Alinhamento Supremo',
        description: 'Vencer em 1º lugar fazendo 1+ kill (+₵5.500!).',
        riskTag: 'ARRISCADA',
      },
      {
        id: 'opaque_2',
        brandId: 'opaque_ai',
        title: 'Treinamento Multimodal',
        description: 'Usar Míssil + Mina + 250+ Balas e chegar vivo (+₵3.800).',
        riskTag: 'TÁTICA',
      },
      {
        id: 'opaque_3',
        brandId: 'opaque_ai',
        title: 'Zero Alucinação',
        description: 'Desviar de 4+ perigos vivo e terminar no Top 4 (+₵4.800).',
        riskTag: 'TÁTICA',
      },
      {
        id: 'opaque_4',
        brandId: 'opaque_ai',
        title: 'Estado da Arte',
        description: 'Liderar a corrida em audiência OU em dano causado (+₵5.600).',
        riskTag: 'ARRISCADA',
      },
      {
        id: 'opaque_5',
        brandId: 'opaque_ai',
        title: 'Scaling Law',
        description: '+₵1.800 por kill (+₵2.000 extra se fizer 2+ kills!).',
        riskTag: 'SEGURA',
      },
      {
        id: 'opaque_6',
        brandId: 'opaque_ai',
        title: 'Caixa-Preta (Black Box)',
        description: 'Top 5 aplica bônus misterioso de 1,5× a 2,5× sobre a Cota de TV!',
        riskTag: 'TÁTICA',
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
 * Draws 3 distinct Roguelike clauses from the brand's deck for the upcoming race,
 * preferring one from each risk tier when available.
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
  const dead = rows.filter((r) => !r.alive);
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

  const pay = (raw: number, msg: string): ClauseEvaluationResult => ({
    succeeded: raw > 0,
    payout: Math.round(raw * scale),
    detail: msg,
  });

  switch (clauseId) {
    // ---- MOLLY ----
    case 'molly_1':
      return anyAlive
        ? pay(900 + totalKills * 250, `Sobreviveu (+₵900) + ${totalKills} kill(s).`)
        : pay(0, 'Nenhum piloto chegou vivo.');
    case 'molly_2':
      return living.some((r) => r.hp >= r.maxHp * 0.5)
        ? pay(1300, 'Terminou com >= 50% de HP!')
        : pay(0, 'Não manteve 50% de HP.');
    case 'molly_3':
      return living.some((r) => r.hp <= 25)
        ? pay(1800, 'Sobreviveu por um triz (<= 25 HP)!')
        : pay(0, 'Não fechou com <= 25 HP vivo.');
    case 'molly_4':
      return bestPos <= 8
        ? pay(1100, `Fechou em ${bestPos}º (Top 8)!`)
        : pay(0, 'Ficou fora do Top 8.');
    case 'molly_5':
      return anyAlive && totalEvaded >= 3
        ? pay(1250, `Desviou de ${totalEvaded} perigos vivo!`)
        : pay(0, `Precisava 3+ desvios vivo (fez ${totalEvaded}).`);
    case 'molly_6':
      return anyAlive && minHitsAlive <= 25
        ? pay(1200, `Sobreviveu tomando apenas ${minHitsAlive} impactos!`)
        : pay(0, `Sofreu ${minHitsAlive} impactos (limite: 25) ou morreu.`);

    // ---- IFODE ----
    case 'ifode_1':
      if (dead.some((r) => (r.deathLap ?? 1) >= 2)) {
        return pay(1500, 'Piloto morreu em combate — seguro Entrega Mortal pago!');
      }
      return anyAlive ? pay(500, 'Piloto sobreviveu (taxa mínima +₵500).') : pay(0, 'Sem entrega válida.');
    case 'ifode_2': {
      const amt = totalMines * 450 + totalKills * 600;
      return amt > 0
        ? pay(amt, `${totalMines} mina(s) + ${totalKills} kill(s).`)
        : pay(0, 'Nenhuma mina solta nem kill.');
    }
    case 'ifode_3':
      return bestPos <= 5 ? pay(1400, `Top 5 (${bestPos}º lugar)!`) : pay(0, 'Fora do Top 5.');
    case 'ifode_4':
      if (totalDrops > 0) return pay(2500, 'Sponsor Drop recebido em pista!');
      return totalBullets >= 250
        ? pay(850, `Chuva de ${totalBullets} balas (+₵850).`)
        : pay(0, `Sem Drop e apenas ${totalBullets} balas.`);
    case 'ifode_5':
      return ctx.totalRaceDeaths > 0
        ? pay(ctx.totalRaceDeaths * 300, `${ctx.totalRaceDeaths} morte(s) no grid!`)
        : pay(0, 'Ninguém morreu na corrida.');
    case 'ifode_6':
      return anyAlive && maxHitsAlive >= 45
        ? pay(1350, `Aguentou ${maxHitsAlive} impactos e chegou vivo!`)
        : pay(0, `Aguentou ${maxHitsAlive}/45 impactos vivo.`);

    // ---- ALMOST CORRECT ----
    case 'almost_1':
      return anyAlive && ctx.rationLevel === 'cheap'
        ? pay(1350, 'Lucrou usando Ração Industrial Barata!')
        : pay(0, 'Precisava correr com Ração Barata e sobreviver.');
    case 'almost_2':
      return living.some((r) => r.position >= 2 && r.position <= 4)
        ? pay(1600, `Quase lá! Chegou em ${bestPos}º lugar.`)
        : pay(0, 'Não fechou em 2º, 3º ou 4º.');
    case 'almost_3':
      return totalBullets >= 300
        ? pay(1200, `${totalBullets} balas disparadas!`)
        : pay(0, `Disparou ${totalBullets}/300 balas.`);
    case 'almost_4':
      return anyAlive && ctx.minStartingHpRatio < 0.8
        ? pay(1750, 'Largou avariado (<80% HP) e chegou vivo!')
        : pay(0, 'Não largou avariado ou morreu.');
    case 'almost_5':
      return bestPos <= 6 ? pay(1200, `Chegou em ${bestPos}º (Top 6)!`) : pay(0, 'Fora do Top 6.');
    case 'almost_6':
      return allAlive && totalMines <= 1
        ? pay(1150, 'Sem mortes e economia máxima de minas!')
        : pay(0, 'Teve morte ou gastou 2+ minas.');

    // ---- SMOLKSGARDEN ----
    case 'smolks_1':
      return totalDrift >= 6
        ? pay(1400, `Fez ${totalDrift.toFixed(1)}s de drift!`)
        : pay(0, `Apenas ${totalDrift.toFixed(1)}s de drift (meta: 6s).`);
    case 'smolks_2':
      return living.some((r) => r.hp < r.maxHp * 0.4)
        ? pay(1850, 'Cruzou fumegando com < 40% HP!')
        : pay(0, 'Não cruzou vivo abaixo de 40% HP.');
    case 'smolks_3':
      if (anyAlive && totalLuckySaves > 0) return pay(2400, 'Salvamento por Sorte + chegada vivo!');
      return anyAlive ? pay(600, 'Chegou vivo (base +₵600).') : pay(0, 'Morreu na pista.');
    case 'smolks_4':
      return bestPos <= 6 && totalDrift >= 3
        ? pay(1500, `${totalDrift.toFixed(1)}s de drift + ${bestPos}º lugar!`)
        : pay(0, 'Faltou drift (3s) ou Top 6.');
    case 'smolks_5':
      return anyAlive && totalMines >= 2
        ? pay(1300, `Soltou ${totalMines} minas e sobreviveu!`)
        : pay(0, 'Faltou 2+ minas vivo.');
    case 'smolks_6':
      return ctx.teamAudience >= 2200
        ? pay(1500, `${ctx.teamAudience}M de audiência gerada!`)
        : pay(0, `Audiência ${ctx.teamAudience}M / 2.200M.`);

    // ---- AMERICONTAS ----
    case 'ameri_1':
      return bestPos <= 3 ? pay(2600, `Pódio (${bestPos}º) — Balanço Positivo!`) : pay(0, 'Fora do Top 3.');
    case 'ameri_2':
      return dead.some((r) => r.kills >= 1 || r.audience >= 1000)
        ? pay(2800, 'Sinistro lucrativo abatido no imposto!')
        : pay(0, 'Nenhuma morte elegível para abatimento.');
    case 'ameri_3': {
      if (bestPos > 6) return pay(0, 'Fora do Top 6.');
      const roll = ctx.rng.pick([600, 1800, 3200]);
      return pay(roll, `Contabilidade criativa auditou +₵${roll}!`);
    }
    case 'ameri_4':
      return totalDamage >= 85
        ? pay(1900, `${totalDamage} de dano bruto causado!`)
        : pay(0, `Dano ${totalDamage}/85.`);
    case 'ameri_5':
      return totalKills > 0
        ? pay(totalKills * 950, `${totalKills} kill(s) faturados!`)
        : pay(0, 'Nenhum kill registrado.');
    case 'ameri_6':
      return bestPos <= 7 ? pay(1700, `Auditoria limpa no Top 7 (${bestPos}º)!`) : pay(0, 'Fora do Top 7.');

    // ---- LITTLE TIGER ----
    case 'tiger_1':
      return bestPos === 1
        ? pay(5200, 'HORÁRIO PAGANTE! 1º lugar = Jackpot!')
        : pay(0, 'Não venceu — a banca levou tudo.');
    case 'tiger_2':
      if (anyAlive && totalLuckySaves > 0) return pay(4500, 'Carta da Sorte ativada!');
      return bestPos <= 5 ? pay(900, `Top 5 garantiu prêmio menor (+₵900).`) : pay(0, 'Sem sorte nem Top 5.');
    case 'tiger_3':
      return anyAlive && ctx.totalRaceDeaths > 0
        ? pay(ctx.totalRaceDeaths * 450, `Chegou vivo em meio a ${ctx.totalRaceDeaths} morte(s)!`)
        : pay(0, 'Morreu ou não houve mortes no grid.');
    case 'tiger_4':
      return ctx.teamAudience >= 3400
        ? pay(3200, `All-In vencido: ${ctx.teamAudience}M de audiência!`)
        : pay(0, `Audiência ${ctx.teamAudience}M / 3.400M.`);
    case 'tiger_5':
      return totalKills >= 2
        ? pay(4200, `Dobradinha da Casa (${totalKills} kills)!`)
        : pay(0, `Fez ${totalKills}/2 kills.`);
    case 'tiger_6':
      return anyAlive && totalMines > 0
        ? pay(totalMines * 550, `${totalMines} mina(s) na pista e vivo!`)
        : pay(0, 'Morreu ou não usou minas.');

    // ---- MCDROGAS ----
    case 'mc_1':
      return ctx.usedConsumable && bestPos <= 5
        ? pay(2600, `Teste de laboratório aprovado em ${bestPos}º!`)
        : pay(0, 'Precisava usar consumível e fechar no Top 5.');
    case 'mc_2':
      return totalKills > 0
        ? pay(totalKills * 1200, `Dose letal: ${totalKills} kill(s)!`)
        : pay(0, 'Nenhum kill.');
    case 'mc_3':
      return totalDamage >= 110
        ? pay(2400, `${totalDamage} de dano mutante!`)
        : pay(0, `Dano ${totalDamage}/110.`);
    case 'mc_4':
      return anyAlive && maxHitsAlive >= 65
        ? pay(2500, `Cobaia aguentou ${maxHitsAlive} impactos!`)
        : pay(0, `Aguentou ${maxHitsAlive}/65 impactos vivo.`);
    case 'mc_5':
      return totalMissiles >= 1 && totalKills >= 1
        ? pay(2700, 'Míssil disparado + kill confirmado!')
        : pay(0, 'Precisava disparar míssil e conseguir kill.');
    case 'mc_6':
      return living.some((r) => r.hp <= 20)
        ? pay(3000, 'Sobreviveu em batimento crítico (<= 20 HP)!')
        : pay(0, 'Não terminou vivo com <= 20 HP.');

    // ---- AVESTRUZ SENIOR ----
    case 'ave_1': {
      if (totalKills >= 3) return pay(5500, `Topo da Pirâmide: ${totalKills} kills!`);
      if (totalKills === 2) return pay(2800, 'Pirâmide Nível 2: 2 kills!');
      if (totalKills === 1) return pay(900, 'Base da Pirâmide: 1 kill.');
      return pay(0, 'Nenhum kill para a pirâmide.');
    }
    case 'ave_2':
      if (rows.length >= 2 && allAlive) return pay(3200, 'Os 2 carros do rebanho sobreviveram!');
      return bestPos <= 4 ? pay(2000, `Chegou em ${bestPos}º (Top 4)!`) : pay(0, 'Fora do Top 4.');
    case 'ave_3':
      return bestPos <= 3 ? pay(2700, `Pódio (${bestPos}º lugar)!`) : pay(0, 'Fora do Top 3.');
    case 'ave_4':
      return totalFamousKills >= 1
        ? pay(3600, `${totalFamousKills} piloto(s) famoso(s) eliminado(s)!`)
        : pay(0, 'Nenhum piloto famoso eliminado.');
    case 'ave_5': {
      const drained = living.some((r) => {
        const startBul = ctx.startingBulletsPerDriver[r.racerId] ?? 420;
        return r.bulletsUsed >= startBul * 0.85;
      });
      return drained
        ? pay(2200, 'Esvaziou >= 85% do pente vivo!')
        : pay(0, 'Sobrou bala demais ou morreu.');
    }
    case 'ave_6':
      return ctx.teamAudience >= 2600 && totalKills >= 1
        ? pay(2600, `${ctx.teamAudience}M aud. + ${totalKills} kill(s)!`)
        : pay(0, 'Faltou 2.600M audiência ou 1 kill.');

    // ---- DEFORESTON ----
    case 'def_1':
      return bestPos <= 3 ? pay(3000, `SLA cumprido: ${bestPos}º lugar!`) : pay(0, 'Fora do Top 3.');
    case 'def_2':
      return bestPos === 1 ? pay(4400, 'Entrega Prime em 1º lugar!') : pay(0, 'Não venceu a corrida.');
    case 'def_3':
      return bestPos <= 5 && living.some((r) => r.hp > r.maxHp * 0.6)
        ? pay(2800, 'Servidor estável: Top 5 com > 60% HP!')
        : pay(0, 'Não manteve > 60% HP no Top 5.');
    case 'def_4':
      if (totalDrops > 0) return pay(3800, 'Drone da Nuvem entregue!');
      return anyAlive && totalEvaded >= 4
        ? pay(2100, `Desviou de ${totalEvaded} perigos vivo!`)
        : pay(0, 'Sem Drop e menos de 4 desvios.');
    case 'def_5':
      return totalDamage >= 130 && bestPos <= 4
        ? pay(3300, `${totalDamage} de dano + ${bestPos}º lugar!`)
        : pay(0, 'Precisava 130+ dano e Top 4.');
    case 'def_6': {
      const amt = totalKills * 1000 + (allAlive ? 1400 : 0);
      return amt > 0
        ? pay(amt, `${totalKills} kill(s) ${allAlive ? '+ frota 100% viva' : ''}`)
        : pay(0, 'Sem kills e sofreu baixa.');
    }

    // ---- FACESTONKS ----
    case 'face_1':
      return ctx.teamAudience >= 4800
        ? pay(4200, `Trend Mundial: ${ctx.teamAudience}M de audiência!`)
        : pay(0, `Audiência ${ctx.teamAudience}M / 4.800M.`);
    case 'face_2':
      return rows.some((r) => r.nextTemporaryTrait === 'Showman')
        ? pay(3400, 'Piloto viralizou como Showman!')
        : pay(0, 'Não ativou Showman.');
    case 'face_3':
      return totalFamousKills >= 1
        ? pay(4000, 'Cancelou um Piloto Famoso ao vivo!')
        : pay(0, 'Nenhum piloto famoso eliminado.');
    case 'face_4':
      return totalDrift >= 7 && ctx.teamAudience >= 3600
        ? pay(3600, `${totalDrift.toFixed(1)}s drift + ${ctx.teamAudience}M aud.!`)
        : pay(0, 'Precisava 7s+ drift e 3.600M audiência.');
    case 'face_5':
      return pay(
        Math.min(4200, Math.round(ctx.teamAudience * 0.55)),
        `Cotação ao vivo: ${ctx.teamAudience}M × ₵0,55 (teto ₵4.200).`
      );
    case 'face_6':
      return bestPos <= 3 && ctx.hasStyleUpgradeOrShowcar
        ? pay(3800, 'Close no Pódio com Showcar/Estética!')
        : pay(0, 'Precisava Top 3 com Showcar ou Estética.');

    // ---- OPAQUE AI ----
    case 'opaque_1':
      return bestPos === 1 && totalKills >= 1
        ? pay(5500, 'ALINHAMENTO SUPREMO: Vitória + Kill!')
        : pay(0, 'Precisava 1º lugar com 1+ kill.');
    case 'opaque_2':
      return anyAlive && totalMissiles >= 1 && totalMines >= 1 && totalBullets >= 250
        ? pay(3800, 'Treinamento Multimodal completo vivo!')
        : pay(0, 'Precisava usar Míssil + Mina + 250 balas vivo.');
    case 'opaque_3':
      return bestPos <= 4 && totalEvaded >= 4
        ? pay(4800, `Zero Alucinação: ${totalEvaded} desvios + ${bestPos}º lugar!`)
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
      if (totalKills === 0) return pay(0, 'Nenhum kill.');
      const bonus = totalKills >= 2 ? 2000 : 0;
      return pay(totalKills * 1800 + bonus, `Scaling Law: ${totalKills} kill(s)!`);
    }
    case 'opaque_6': {
      if (bestPos > 5) return pay(0, 'Fora do Top 5.');
      const mult = ctx.rng.pick([1.5, 1.85, 2.2, 2.5]);
      return pay(Math.round(ctx.tvQuotaIncome * mult), `Black Box sorteou ${mult}× sobre a Cota de TV!`);
    }

    default:
      return pay(0, 'Cláusula desconhecida.');
  }
}
