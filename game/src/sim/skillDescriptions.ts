import type { SkillKey } from './types';

export type AnySkillKey = SkillKey | 'mecanica';

export interface SkillTooltipInfo {
  key: AnySkillKey;
  shortLabel: string;
  name: string;
  accentClass: string;
  summary: string;
  effects: string[];
  trainable: boolean;
}

export const SKILL_TOOLTIPS: Record<AnySkillKey, SkillTooltipInfo> = {
  velocidade: {
    key: 'velocidade',
    shortLabel: 'VEL',
    name: 'Velocidade',
    accentClass: 'text-orange-300',
    summary: 'Define o teto de velocidade em retas e o ritmo na classificação de largada.',
    effects: [
      'Aumenta a velocidade máxima efetiva do carro (até +14% na escala 0→100).',
      'Peso principal (45%) na classificação para definir a posição no grid de largada.',
      'Maior peso individual (20%) no cálculo do PP do humano.',
    ],
    trainable: true,
  },
  curvas: {
    key: 'curvas',
    shortLabel: 'CUR',
    name: 'Curvas',
    accentClass: 'text-cyan-300',
    summary: 'Aumenta a aderência em curvas rápidas e o controle de contra-esterço no drift.',
    effects: [
      'Eleva o grip efetivo em curvas (até +16%), permitindo contornar curvas muito mais rápido.',
      'Melhora a estabilidade do contra-esterço em derrapagens controladas.',
      'Peso de 35% na classificação de largada — brilha em circuitos travados como SP Scrap Ring.',
    ],
    trainable: true,
  },
  precisao: {
    key: 'precisao',
    shortLabel: 'PRE',
    name: 'Precisão',
    accentClass: 'text-sky-300',
    summary: 'Melhora frenagem tardia, trava de míssil, dispersão dos tiros e leitura de pista.',
    effects: [
      'Aumenta a potência de frenagem (+20%) e reduz a dispersão dos disparos da metralhadora.',
      'Acelera quase em 2× a velocidade de trava de mira (Lock) para disparar Mísseis.',
      'Amplia a distância de detecção de destroços, minas e poças de óleo + 20% da classificação.',
    ],
    trainable: true,
  },
  estamina: {
    key: 'estamina',
    shortLabel: 'EST',
    name: 'Estamina',
    accentClass: 'text-emerald-300',
    summary: 'Segura a queda de ritmo e grip nas voltas finais da corrida.',
    effects: [
      'Reduz drasticamente a fadiga nas voltas finais (de -22% de perda de ritmo no 0 para apenas -4% no 100!).',
      'Mantém velocidade e aderência fortes na hora decisiva da última volta.',
      'Combina muito bem com Cabine Ergonômica e Ração Padrão/Premium.',
    ],
    trainable: true,
  },
  ataque: {
    key: 'ataque',
    shortLabel: 'ATK',
    name: 'Ataque',
    accentClass: 'text-red-400',
    summary: 'Aumenta o dano causado por tiros e mísseis e a agressividade em combate.',
    effects: [
      'Aumenta o dano real da metralhadora (até +45%) e dos mísseis teleguiados (até +29%).',
      'Aumenta a frequência de ataque da IA quando alinha rivais na mira.',
      'Ajuda a farmar Kills (+1 pt / +3 pts em famosos) e bônus de patrocinadores bélicos.',
    ],
    trainable: true,
  },
  sobrevivencia: {
    key: 'sobrevivencia',
    shortLabel: 'SOB',
    name: 'Sobrevivência',
    accentClass: 'text-lime-300',
    summary: 'Mantém seu humano vivo: desvia de mísseis, evita rodar no óleo e antecipa perigos.',
    effects: [
      'Aumenta a chance de esquivar de mísseis por milímetros (de 10% até 30%!).',
      'Aumenta a chance de segurar o carro ao pisar em poça de óleo sem rodar.',
      'Maior fator de antecipação nos sensores para desviar de minas e destroços na pista.',
    ],
    trainable: true,
  },
  carisma: {
    key: 'carisma',
    shortLabel: 'CAR',
    name: 'Carisma',
    accentClass: 'text-purple-300',
    summary: 'Atrai audiência alienígena, acelera Sponsor Drops e faz a Fama crescer mais rápido.',
    effects: [
      'Eleva a audiência inicial e o ganho de audiência em cada ação chamativa na pista.',
      'Acelera o enchimento da barra de Hype para receber o raro Sponsor Drop aéreo.',
      'Mais audiência gera mais Cota de TV (₵) e mais Fama orgânica para o piloto e a equipe!',
    ],
    trainable: true,
  },
  sorte: {
    key: 'sorte',
    shortLabel: 'SOR*',
    name: 'Sorte (Atributo Nato Fixo)',
    accentClass: 'text-yellow-300',
    summary: 'Atributo de nascimento — NÃO sobe com XP! Só muda via Consumíveis (1 corrida) ou Perks.',
    effects: [
      'Chance de tiro de raspão (-28% de dano) e Salvamento Milagroso com 9–25 HP + 2s de escudo de ricochete!',
      'Ejeção Milagrosa: mesmo se o carro explodir, o piloto pode sair vivo dos destroços (enorme bônus no traço Sortudo!).',
      'Use Trevo de 4 Folhas ou Visita da Família no Alojamento para dar micro-boost na próxima etapa.',
    ],
    trainable: false,
  },
  fama: {
    key: 'fama',
    shortLabel: 'FAM',
    name: 'Fama (Crescimento Orgânico)',
    accentClass: 'text-cyan-300',
    summary: 'Sobe sozinha conforme o piloto gera audiência, vence corridas e mata rivais.',
    effects: [
      'Multiplica a audiência inicial na corrida e valoriza o passe do piloto no Mercado/Leilão.',
      'Pilotos com Fama >= 50 viram alvos valiosos (matá-los vale +3 pts de Kill Famoso!).',
      'Não pode ser comprada com XP — é conquistada no asfalto!',
    ],
    trainable: false,
  },
  mecanica: {
    key: 'mecanica',
    shortLabel: 'MEC',
    name: 'Mecânica (Oficina & Tiers)',
    accentClass: 'text-amber-300',
    summary: 'Evolui automaticamente quando o humano trabalha como Mecânico (+2/etapa, +3/reconstrução).',
    effects: [
      'Desbloqueia Tiers de Upgrades na Oficina: Tier 1 (0–39), Tier 2 (40–69) e Tier 3 (70+).',
      'Reduz as penalidades (trade-offs) dos upgrades instalados nos carros em até 55%!',
      'Ter 2+ mecânicos dedicados dá -20% no custo de reparo e +10% extra na redução de trade-offs.',
    ],
    trainable: false,
  },
};
