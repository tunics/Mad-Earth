import React from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Coins,
  Receipt,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { BALANCE_CONFIG } from '../../sim/balanceConfig';
import { computeCashflowForecast, getPlayerTeam } from '../../sim/careerEngine';
import type { CareerState } from '../../sim/careerTypes';

interface FinanceLedgerModalProps {
  career: CareerState;
  onClose: () => void;
}

const fmtSigned = (val: number) => `${val >= 0 ? '+' : '-'}₵${Math.abs(val).toLocaleString('pt-BR')}`;
const fmtMoney = (val: number) => `${val < 0 ? '-' : ''}₵${Math.abs(val).toLocaleString('pt-BR')}`;

export const FinanceLedgerModal: React.FC<FinanceLedgerModalProps> = ({ career, onClose }) => {
  const player = getPlayerTeam(career);
  const f = computeCashflowForecast(career);
  const history = career.financeHistory ?? [];

  const statusMeta =
    f.status === 'green'
      ? {
          title: 'OPERAÇÃO NO VERDE (SUPERÁVIT ESTRUTURAL)',
          desc: 'Sua receita fixa garantida cobre todos os custos fixos E ainda deixa folga para reparos médios de pista — mesmo sem contar patrocínio!',
          bannerClass: 'bg-emerald-950/50 border-emerald-500/70 text-emerald-200',
          badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50',
          icon: <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />,
        }
      : f.status === 'yellow'
        ? {
            title: 'ATENÇÃO: DEPENDE DE PATROCÍNIO OU POUCO DANO',
            desc: 'Na visão conservadora (com reparo médio), o caixa queima sem patrocínio — mas cumprindo a cláusula da etapa ou gerando audiência você fecha no verde!',
            bannerClass: 'bg-amber-950/45 border-amber-500/65 text-amber-200',
            badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-400/50',
            icon: <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />,
          }
        : {
            title: 'ALERTA VERMELHO: QUEIMA DE CAIXA POR ETAPA!',
            desc: 'Mesmo contando patrocínio estimado, seus custos fixos + desgaste estão altos demais! Corte ração, reduza estruturas da sede ou suba a Fama.',
            bannerClass: 'bg-red-950/60 border-red-500/80 text-red-200',
            badgeClass: 'bg-red-500/20 text-red-300 border-red-400/60',
            icon: <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />,
          };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] bg-[#0b0d14] border-2 border-emerald-500/55 rounded-2xl shadow-[0_0_50px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden font-mono text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-[#101820] via-[#0e131d] to-[#14111c] border-b border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Receipt className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="text-base font-black text-white uppercase tracking-wide">
                EXTRATO &amp; PREVISÃO DE FLUXO DE CAIXA — {player.code}
              </h2>
              <div className="text-[10px] text-zinc-400">
                Temporada {career.seasonNumber} • Fama {player.fame} • {f.runnableCarsCount} carro(s) pronto(s) no grid
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-[9px] text-zinc-400 uppercase">CAIXA ATUAL</div>
              <div className={`text-lg font-black ${player.cash >= 0 ? 'text-emerald-300' : 'text-red-400'}`}>
                {fmtMoney(player.cash)}
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 cursor-pointer"
              aria-label="Fechar extrato"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Status Diagnosis Banner */}
          <div className={`p-3.5 rounded-xl border flex items-start gap-3 ${statusMeta.bannerClass}`}>
            {statusMeta.icon}
            <div className="flex-1 space-y-0.5">
              <div className="font-black text-xs uppercase flex flex-wrap items-center gap-2">
                <span>{statusMeta.title}</span>
                {f.runwayRacesToMafia !== null && (
                  <span className={`px-2 py-0.5 rounded border text-[10px] ${statusMeta.badgeClass}`}>
                    Fôlego conservador até Máfia (-₵{Math.abs(BALANCE_CONFIG.economy.bankruptcyDebtLimit).toLocaleString('pt-BR')}): ~{f.runwayRacesToMafia} etapa(s)
                  </span>
                )}
              </div>
              <div className="text-[11px] opacity-90 leading-snug">{statusMeta.desc}</div>
            </div>
          </div>

          {/* 3 Projection Scenario Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1">
              <div className="text-[10px] text-zinc-400 uppercase font-bold">
                1. Base Fixa (Sem Reparos)
              </div>
              <div
                className={`text-xl font-black ${
                  f.conservativeNetNoRepairs >= 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {fmtSigned(f.conservativeNetNoRepairs)} / etapa
              </div>
              <div className="text-[10px] text-zinc-500">
                Receita garantida ({fmtMoney(f.totalConservativeIncome)}) − Custos fixos ({fmtMoney(f.totalFixedCosts)})
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-950 border border-amber-500/40 space-y-1">
              <div className="text-[10px] text-amber-300 uppercase font-bold">
                2. Conservador (+35% Reparo)
              </div>
              <div
                className={`text-xl font-black ${
                  f.conservativeNetWithWear >= 0 ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                {fmtSigned(f.conservativeNetWithWear)} / etapa
              </div>
              <div className="text-[10px] text-zinc-500">
                Já descontando ~{fmtMoney(f.estimatedWearRepairPerRace)} de dano médio na lataria (sem patrocínio)
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-950 border border-cyan-500/40 space-y-1">
              <div className="text-[10px] text-cyan-300 uppercase font-bold flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> 3. Cumprindo Patrocínio
              </div>
              <div
                className={`text-xl font-black ${
                  f.optimisticWithSponsorNet >= 0 ? 'text-cyan-300' : 'text-red-400'
                }`}
              >
                {fmtSigned(f.optimisticWithSponsorNet)} / etapa
              </div>
              <div className="text-[10px] text-zinc-500 truncate">
                {f.selectedSponsorClauseTitle
                  ? `Inclui ${f.selectedSponsorBrandName}: ${f.selectedSponsorClauseTitle} (~${fmtMoney(f.selectedSponsorEstimatedReward)}) + aud.`
                  : 'Sem patrocinador ativo — assine um para alavancar o caixa!'}
              </div>
            </div>
          </div>

          {/* Detailed Income vs Expense Columns */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Left: Guaranteed & Potential Incomes */}
            <div className="p-3.5 rounded-xl bg-[#0e111a] border border-emerald-500/35 space-y-2">
              <div className="font-black text-emerald-300 uppercase flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <ArrowUpRight className="w-4 h-4" /> ENTRADAS POR ETAPA
                </span>
                <span>{fmtMoney(f.totalConservativeIncome)} fixo</span>
              </div>

              <div className="space-y-1.5 text-[11px]">
                <div className="flex justify-between px-2.5 py-1.5 rounded bg-zinc-950 border border-zinc-800/80">
                  <span className="text-zinc-300">📺 Cota de TV Base (Fama {player.fame})</span>
                  <span className="text-emerald-400 font-bold">+{fmtMoney(f.tvQuotaBase)}</span>
                </div>
                <div className="flex justify-between px-2.5 py-1.5 rounded bg-zinc-950 border border-zinc-800/80">
                  <span className="text-zinc-300">🎁 Loja de Gifts &amp; Merch</span>
                  <span className={f.giftShopIncome > 0 ? 'text-emerald-400 font-bold' : 'text-zinc-500'}>
                    +{fmtMoney(f.giftShopIncome)}
                  </span>
                </div>
                {f.satelliteConservativeIncome > 0 && (
                  <div className="flex justify-between px-2.5 py-1.5 rounded bg-zinc-950 border border-purple-500/35">
                    <span className="text-purple-200">🏛️ Dividendos Base da Filial (35%)</span>
                    <span className="text-emerald-400 font-bold">+{fmtMoney(f.satelliteConservativeIncome)}</span>
                  </div>
                )}

                <div className="pt-1.5 border-t border-zinc-800/80 space-y-1">
                  <div className="text-[9px] text-cyan-300 uppercase font-bold">
                    Variáveis (NÃO contadas na base conservadora):
                  </div>
                  <div className="flex justify-between px-2 py-1 rounded bg-zinc-950/60 text-cyan-200/85">
                    <span>📡 Bônus TV por Audiência na Pista (est.)</span>
                    <span>~+{fmtMoney(f.estimatedAudienceTvBonus)}</span>
                  </div>
                  <div className="flex justify-between px-2 py-1 rounded bg-zinc-950/60 text-cyan-200/85">
                    <span className="truncate pr-2">
                      🤝 Cláusula: {f.selectedSponsorClauseTitle ?? 'Nenhuma'}
                    </span>
                    <span>~+{fmtMoney(f.selectedSponsorEstimatedReward)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Mandatory Fixed Outflows + Workshop Exposure */}
            <div className="p-3.5 rounded-xl bg-[#0e111a] border border-red-500/35 space-y-2">
              <div className="font-black text-red-300 uppercase flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <ArrowDownRight className="w-4 h-4" /> SAÍDAS POR ETAPA
                </span>
                <span>-{fmtMoney(f.totalFixedCosts)} fixo</span>
              </div>

              <div className="space-y-1.5 text-[11px]">
                <div className="flex justify-between px-2.5 py-1.5 rounded bg-zinc-950 border border-zinc-800/80">
                  <span className="text-zinc-300">🥫 Rações ({player.rationLevel})</span>
                  <span className="text-red-300 font-bold">-{fmtMoney(f.rationsCost)}</span>
                </div>
                <div className="flex justify-between px-2.5 py-1.5 rounded bg-zinc-950 border border-zinc-800/80">
                  <span className="text-zinc-300">🔫 Reposição de Munição / Armas</span>
                  <span className="text-red-300 font-bold">-{fmtMoney(f.ammoCost)}</span>
                </div>
                <div className="flex justify-between px-2.5 py-1.5 rounded bg-zinc-950 border border-zinc-800/80">
                  <span className="text-zinc-300">🔧 Salário dos Mecânicos</span>
                  <span className="text-red-300 font-bold">-{fmtMoney(f.mechanicSalaryCost)}</span>
                </div>
                <div className="flex justify-between px-2.5 py-1.5 rounded bg-zinc-950 border border-zinc-800/80">
                  <span className="text-zinc-300">🛏️ Manutenção Alojamento (Nv {player.housingLevel})</span>
                  <span className="text-red-300 font-bold">-{fmtMoney(f.housingUpkeepCost)}</span>
                </div>
                <div className="flex justify-between px-2.5 py-1.5 rounded bg-zinc-950 border border-zinc-800/80">
                  <span className="text-zinc-300">🏗️ Manutenção Estruturas da Sede</span>
                  <span className={f.facilitiesUpkeepCost > 0 ? 'text-red-300 font-bold' : 'text-zinc-500'}>
                    -{fmtMoney(f.facilitiesUpkeepCost)}
                  </span>
                </div>

                <div className="pt-1.5 border-t border-zinc-800/80 space-y-1">
                  <div className="text-[9px] text-amber-300 uppercase font-bold flex items-center gap-1">
                    <Wrench className="w-3 h-3" /> Reserva de Oficina (Variável):
                  </div>
                  <div className="flex justify-between px-2 py-1 rounded bg-amber-950/25 text-amber-200">
                    <span>🔨 Desgaste médio estimado (~35% HP/corrida)</span>
                    <span>~-{fmtMoney(f.estimatedWearRepairPerRace)}</span>
                  </div>
                  {f.pendingGarageRepairsCost > 0 && (
                    <div className="flex justify-between px-2 py-1 rounded bg-red-950/40 text-red-200 font-bold">
                      <span>⚠️ Reparo/Reconstrução pendente AGORA na garagem</span>
                      <span>-{fmtMoney(f.pendingGarageRepairsCost)}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Transaction Ledger History */}
          <div className="p-3.5 rounded-xl bg-[#0e111a] border border-zinc-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="font-black text-white uppercase flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-yellow-400" /> EXTRATO RECENTE ({history.length} lançamentos)
              </div>
              <span className="text-[10px] text-zinc-500">Últimas corridas, patrocínios, prêmios e oficina</span>
            </div>

            {history.length === 0 ? (
              <div className="py-5 text-center text-zinc-500 text-[11px]">
                Nenhum lançamento registrado ainda — corra etapas ou assine patrocínios para preencher o extrato!
              </div>
            ) : (
              <div className="max-h-56 overflow-y-auto divide-y divide-zinc-800/70 rounded-lg border border-zinc-800/80 bg-zinc-950">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="px-3 py-2 flex items-center justify-between gap-3 text-[11px] hover:bg-zinc-900/50"
                  >
                    <div className="min-w-0">
                      <div className="text-zinc-200 font-bold truncate">{item.label}</div>
                      <div className="text-[9px] text-zinc-500">
                        T{item.season}
                        {item.raceNumber ? ` • Etapa ${item.raceNumber}` : ' • Administrativo'}
                        {item.income > 0 && item.expense > 0 && (
                          <span className="ml-2">
                            (Entrou +{fmtMoney(item.income)} / Saiu -{fmtMoney(item.expense)})
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`font-black ${item.net >= 0 ? 'text-emerald-400' : 'text-red-400'}`}
                      >
                        {fmtSigned(item.net)}
                      </div>
                      <div className="text-[9px] text-zinc-500">Saldo {fmtMoney(item.cashAfter)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
