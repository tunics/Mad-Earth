import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Coins,
  Lock,
  Plus,
  Skull,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { TrainableSkillKey } from '../../sim/types';
import type { CareerState } from '../../sim/careerTypes';
import { getPlayerTeam } from '../../sim/careerEngine';
import { musicEngine } from '../../audio/musicEngine';
import { AlienPortrait } from '../AlienPortrait';
import { HumanPortrait } from '../HumanPortrait';
import { SkillTooltipWrap } from './SkillBadgeTooltip';
import { TitlePickerCard } from './TitlePickerCard';

interface PostRaceCareerViewProps {
  career: CareerState;
  onAllocateXp: (humanId: string, skill: TrainableSkillKey) => void;
  onPickTitle: (humanId: string, title: string) => void;
  onInspectHuman: (humanId: string) => void;
  onProceed: () => void;
}

const TRAINABLE_SKILLS: Array<{ key: TrainableSkillKey; label: string }> = [
  { key: 'velocidade', label: 'VEL' },
  { key: 'curvas', label: 'CUR' },
  { key: 'precisao', label: 'PRE' },
  { key: 'estamina', label: 'EST' },
  { key: 'ataque', label: 'ATK' },
  { key: 'sobrevivencia', label: 'SOB' },
  { key: 'carisma', label: 'CAR' },
];

export const PostRaceCareerView: React.FC<PostRaceCareerViewProps> = ({
  career,
  onAllocateXp,
  onPickTitle,
  onInspectHuman,
  onProceed,
}) => {
  const report = career.lastPostRaceReport;
  const player = getPlayerTeam(career);

  if (!report) {
    return (
      <div className="max-w-3xl mx-auto p-6 text-center font-mono">
        <button
          onClick={onProceed}
          className="px-6 py-3 rounded-lg bg-orange-600 text-white font-black uppercase cursor-pointer"
        >
          Continuar →
        </button>
      </div>
    );
  }

  const playerPendingTitles = career.pendingTitleChoices.filter(
    (p) => career.worldHumans[p.driverId]?.currentTeamId === player.teamId
  );

  const livingRaced = report.playerDriverRows
    .filter((r) => r.alive || r.ejectedAlive)
    .map((r) => ({ row: r, human: career.worldHumans[r.racerId] }))
    .filter((x) => Boolean(x.human));

  const miraculousList = report.miraculousSurvivals ?? [];

  const fallenRaced = report.fallenPlayerHumanIds
    .map((id) => career.worldHumans[id])
    .filter(Boolean);

  return (
    <div className="max-w-6xl mx-auto space-y-4 font-mono">
      {/* Header Banner */}
      <div className="p-4 rounded-xl bg-gradient-to-r from-[#18121e] via-[#101420] to-[#0f171d] border border-orange-500/45 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-widest text-orange-400">
            RELATÓRIO PÓS-CORRIDA • TEMPORADA {career.seasonNumber} • ETAPA {report.raceNumber}/{career.totalRacesPerSeason}
          </div>
          <h2 className="text-2xl font-black text-white mt-0.5">{report.trackName}</h2>
        </div>

        <button
          onClick={() => {
            musicEngine.playMenuConfirm();
            onProceed();
          }}
          className="px-6 py-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase flex items-center gap-2 shadow-[0_0_20px_rgba(16,185,129,0.4)] cursor-pointer"
        >
          {career.seasonCompleted ? 'IR PARA PÓS-TEMPORADA' : 'AVANÇAR PARA SEDE / PRÓXIMA ETAPA'}{' '}
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Earned Unique Title 2.0 Chooser for Player (with Custom Nickname + Promotion Keep-Existing!) */}
      {playerPendingTitles.length > 0 && (
        <TitlePickerCard profile={career.worldHumans[playerPendingTitles[0].driverId]?.profile}
          pending={playerPendingTitles[0]}
          usedTitles={career.usedTitles}
          onPickTitle={onPickTitle}
        />
      )}

      {/* Contract Deliverable Final Outcome Banner (Renewal Offer vs. Dropped/Blocked!) */}
      {report.contractOutcome && report.contractOutcomeMessage && (
        <div
          className={`p-3.5 rounded-xl border-2 text-xs font-bold ${
            report.contractOutcome === 'completed'
              ? 'bg-emerald-950/50 border-emerald-400/80 text-emerald-200'
              : 'bg-red-950/55 border-red-500/80 text-red-200'
          }`}
        >
          {report.contractOutcomeMessage}
        </div>
      )}

      {/* Miraculous Explosion Survival Celebration Banner! */}
      {miraculousList.length > 0 && (
        <div className="space-y-2">
          {miraculousList.map((ms) => (
            <div
              key={ms.humanId}
              className="p-4 rounded-xl bg-gradient-to-r from-amber-950/60 via-yellow-950/40 to-emerald-950/50 border-2 border-amber-400/80 shadow-[0_0_24px_rgba(251,191,36,0.2)] flex flex-wrap items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="text-[11px] font-black uppercase tracking-widest text-amber-300">
                  🍀 MILAGRE NOS DESTROÇOS — PILOTO SOBREVIVEU À EXPLOSÃO!
                </div>
                <div className="text-sm font-black text-white">&quot;{ms.message}&quot;</div>
                <div className="text-[11px] text-amber-200/85">
                  Explosão causada por <strong>{ms.cause}</strong> • Seu piloto <strong>{ms.driverName}</strong> está VIVO (+1 cicatriz, +2 XP)! Basta reconstruir a carcaça do carro na Oficina antes da próxima etapa.
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Rival Alien Taunts (Mocking / Furious!) */}
      {report.taunts.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {report.taunts.map((t, idx) => {
            const alien = career.aliens[t.alienId];
            const furious = t.mood === 'furious';
            return (
              <div
                key={idx}
                className={`p-3.5 rounded-xl border flex items-center gap-3.5 ${
                  furious
                    ? 'bg-red-950/35 border-red-500/60'
                    : 'bg-[#12131f] border-purple-500/45'
                }`}
              >
                <AlienPortrait
                  seed={alien?.portraitSeed ?? 100 + idx}
                  skinColor={alien?.skinColor ?? '#4ade80'}
                  accentColor={t.accentColor}
                  mood={t.mood}
                  size={60}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[10px] uppercase">
                    <span className={furious ? 'text-red-400 font-black' : 'text-purple-300 font-bold'}>
                      {furious ? '🤬 RIVAL PUTÃO' : '😈 PROVOCAÇÃO RIVAL'}
                    </span>
                    <span className="text-zinc-400">
                      {t.alienName} ({t.teamCode})
                    </span>
                  </div>
                  <div className="text-xs text-white mt-1 italic leading-snug">
                    &quot;{t.message}&quot;
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Main 2-column layout: Drivers (XP / Memorial) + Finance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Surviving Drivers Manual XP + Fallen Memorial Tribute */}
        <div className="lg:col-span-7 space-y-3">
          {livingRaced.map(({ row, human }) => (
            <div
              key={human.id}
              className={`p-4 rounded-xl bg-[#0d0f17] border space-y-3 ${
                row.ejectedAlive ? 'border-amber-400/70' : 'border-emerald-500/40'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <HumanPortrait
                    seed={human.portraitSeed}
                    teamPrimary={player.primaryColor}
                    teamAccent={player.accentColor}
                    scars={human.scars}
                    hasTitle={Boolean(human.profile.earnedTitle)}
                    size={64}
                    onClick={() => onInspectHuman(human.id)}
                  />
                  <div>
                    <div className="text-sm font-black text-white">{human.profile.name}</div>
                    {row.ejectedAlive ? (
                      <div className="text-xs text-amber-300 font-black">
                        🍀 EJETOU VIVO DA EXPLOSÃO! (DNF • Carro destruído, piloto salvo!)
                      </div>
                    ) : (
                      <div className="text-xs text-emerald-400 font-bold">
                        {row.position}º lugar • {row.hp}/{row.maxHp} HP • {row.kills} kill(s) • +{row.championshipPoints} pts
                      </div>
                    )}
                    <div className="text-[11px] text-zinc-400 mt-0.5">
                      PP <strong className="text-orange-300">{human.pp}</strong> • Fama{' '}
                      <strong className="text-cyan-300">{human.profile.skills.fama}</strong> • Audiência +{row.audience}M
                      {(row.hp <= 15 || row.ejectedAlive) && <span className="text-red-400 ml-1">• 🩹 Nova cicatriz!</span>}
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-[10px] text-zinc-400 uppercase">XP DISPONÍVEL</div>
                  <div className="text-xl font-black text-yellow-300">{human.pendingXp} pts</div>
                </div>
              </div>

              {/* Manual XP Distribution */}
              <div className="space-y-1.5">
                <div className="text-[10px] text-zinc-400 uppercase flex items-center justify-between">
                  <span>Distribuir XP manualmente (passe o mouse na skill para ver o que melhora):</span>
                  <span className="text-yellow-300/80 flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Sorte ({human.profile.skills.sorte}) fixa
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {TRAINABLE_SKILLS.map(({ key, label }, skIdx) => (
                    <SkillTooltipWrap
                      key={key}
                      skill={key}
                      align={skIdx % 4 >= 2 ? 'right' : 'left'}
                    >
                      <button
                        onClick={() => {
                          musicEngine.playMenuBlip();
                          onAllocateXp(human.id, key);
                        }}
                        disabled={human.pendingXp <= 0 || human.profile.skills[key] >= 100}
                        className="w-full px-2.5 py-1.5 rounded bg-zinc-950 hover:bg-orange-500/20 disabled:opacity-55 border border-zinc-800 hover:border-orange-400 flex items-center justify-between text-xs cursor-pointer disabled:cursor-default"
                      >
                        <span className="text-zinc-400 underline decoration-dotted decoration-zinc-600">
                          {label}
                        </span>
                        <span className="text-white font-black flex items-center gap-1">
                          {human.profile.skills[key]}
                          {human.pendingXp > 0 && <Plus className="w-3 h-3 text-emerald-400" />}
                        </span>
                      </button>
                    </SkillTooltipWrap>
                  ))}
                  <SkillTooltipWrap skill="sorte" align="right" toggleOnClick>
                    <div className="px-2.5 py-1.5 rounded bg-zinc-950/60 border border-zinc-900 flex items-center justify-between text-xs text-zinc-500 cursor-help">
                      <span className="underline decoration-dotted">SOR*</span>
                      <span className="text-yellow-300 font-bold">{human.profile.skills.sorte}</span>
                    </div>
                  </SkillTooltipWrap>
                </div>
              </div>
            </div>
          ))}

          {/* Fallen Player Drivers -> Memorial Tribute */}
          {fallenRaced.map((human) => (
            <div
              key={human.id}
              className="p-4 rounded-xl bg-[#160b0e] border-2 border-red-600/60 space-y-2.5"
            >
              <div className="flex items-center gap-3.5">
                <HumanPortrait
                  seed={human.portraitSeed}
                  teamPrimary={player.primaryColor}
                  teamAccent={player.accentColor}
                  scars={human.scars}
                  alive={false}
                  hasTitle={Boolean(human.profile.earnedTitle)}
                  size={72}
                  onClick={() => onInspectHuman(human.id)}
                />
                <div>
                  <div className="text-[10px] text-red-400 font-black uppercase flex items-center gap-1">
                    <Skull className="w-3.5 h-3.5" /> ENVIADO AO MEMORIAL — MORTO EM TRANSMISSÃO
                  </div>
                  <div className="text-lg font-black text-white">{human.profile.name}</div>
                  <div className="text-xs text-red-300 mt-0.5">
                    Causa: {human.deathCause ?? 'Combate fatal'}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-1">
                    Carreira: {human.races} corridas • {human.wins}V • {human.kills} kills • {human.totalAudience}M aud. • {human.age} anos
                  </div>
                </div>
              </div>
              <div className="text-[11px] text-amber-300 bg-amber-950/35 border border-amber-600/40 rounded p-2">
                🔧 Seu carro explodiu e sofreu degradação estrutural! Na <strong>Oficina</strong> você pode reconstruir a carcaça e colocar um <strong>reserva ou o próprio Mecânico</strong> no volante para continuar pontuando!
              </div>
            </div>
          ))}

          {livingRaced.length === 0 && fallenRaced.length === 0 && (
            <div className="p-5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-400 text-center">
              Sua equipe não teve carros ativos nesta etapa — sem receita de TV ou patrocínio até a pós-temporada.
            </div>
          )}
        </div>

        {/* Right: Financial Ledger */}
        <div className="lg:col-span-5 p-4 rounded-xl bg-[#0d0f17] border border-zinc-800 space-y-3 text-xs">
          <div className="text-sm font-black uppercase text-white flex items-center gap-2">
            <Coins className="w-4 h-4 text-yellow-400" /> BALANÇO FINANCEIRO DA ETAPA
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between px-2.5 py-1.5 rounded bg-zinc-950 border border-zinc-800">
              <span className="text-zinc-300">📺 Cota de TV (Fama {player.fame} + Audiência)</span>
              <span className="text-emerald-400 font-bold">+₵{report.tvQuotaIncome.toLocaleString('pt-BR')}</span>
            </div>

            {report.giftShopIncome > 0 && (
              <div className="flex justify-between px-2.5 py-1.5 rounded bg-zinc-950 border border-cyan-500/35">
                <span className="text-cyan-200">🎁 Loja de Gifts & Merch</span>
                <span className="text-emerald-400 font-bold">+₵{report.giftShopIncome.toLocaleString('pt-BR')}</span>
              </div>
            )}

            {report.satelliteDividendIncome > 0 && (
              <div className="flex justify-between px-2.5 py-1.5 rounded bg-purple-950/35 border border-purple-500/45">
                <span className="text-purple-200">🏛️ Dividendos de Equipe-Filial (35%)</span>
                <span className="text-emerald-400 font-bold">
                  +₵{report.satelliteDividendIncome.toLocaleString('pt-BR')}
                </span>
              </div>
            )}

            {report.betStake > 0 && (
              <div className="p-2.5 rounded bg-zinc-950 border border-amber-500/40 space-y-1">
                <div className="flex justify-between">
                  <span className="text-amber-200 font-bold">🎲 Aposta Galáctica da Volta 1</span>
                  <span className={report.betPayout > 0 ? 'text-emerald-400 font-black' : 'text-red-400 font-bold'}>
                    {report.betPayout > 0
                      ? `+₵${(report.betPayout - report.betStake).toLocaleString('pt-BR')} líq.`
                      : `-₵${report.betStake.toLocaleString('pt-BR')}`}
                  </span>
                </div>
                {report.betSummary && <div className="text-[10px] text-zinc-300">{report.betSummary}</div>}
              </div>
            )}

            <div className="p-2.5 rounded bg-zinc-950 border border-zinc-800 space-y-1">
              <div className="flex justify-between">
                <span className="text-zinc-300 flex items-center gap-1">
                  {report.sponsorClauseSucceeded ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-red-400" />
                  )}
                  {report.sponsorBrandName ?? 'Patrocínio'}: {report.sponsorClauseTitle ?? '-'}
                </span>
                <span className={report.sponsorBonusIncome > 0 ? 'text-emerald-400 font-bold' : 'text-zinc-500'}>
                  +₵{report.sponsorBonusIncome.toLocaleString('pt-BR')}
                </span>
              </div>
              <div className="text-[10px] text-zinc-400">{report.sponsorDetail}</div>
            </div>

            {(report.contractCompletionBonus ?? 0) > 0 && (
              <div className="flex justify-between px-2.5 py-1.5 rounded bg-emerald-950/40 border border-emerald-400/50">
                <span className="text-emerald-200 font-bold">🤝 Bônus Final de Entrega de Contrato</span>
                <span className="text-emerald-300 font-black">
                  +₵{(report.contractCompletionBonus ?? 0).toLocaleString('pt-BR')}
                </span>
              </div>
            )}

            <div className="flex justify-between px-2.5 py-1 rounded bg-zinc-950/60 text-red-300/90">
              <span>🥫 Rações ({player.rationLevel})</span>
              <span>-₵{report.rationsCost.toLocaleString('pt-BR')}</span>
            </div>
            <div className="flex justify-between px-2.5 py-1 rounded bg-zinc-950/60 text-red-300/90">
              <span>🔫 Reposição de Munição / Armas</span>
              <span>-₵{report.ammoCost.toLocaleString('pt-BR')}</span>
            </div>
            <div className="flex justify-between px-2.5 py-1 rounded bg-zinc-950/60 text-red-300/90">
              <span>🔧 Salário do Mecânico</span>
              <span>-₵{report.mechanicSalaryCost.toLocaleString('pt-BR')}</span>
            </div>
            <div className="flex justify-between px-2.5 py-1 rounded bg-zinc-950/60 text-red-300/90">
              <span>🛏️ Manutenção do Alojamento (Nv {player.housingLevel})</span>
              <span>-₵{report.housingUpkeepCost.toLocaleString('pt-BR')}</span>
            </div>
            {report.facilitiesUpkeepCost > 0 && (
              <div className="flex justify-between px-2.5 py-1 rounded bg-zinc-950/60 text-red-300/90">
                <span>🏗️ Manutenção de Estruturas da Sede</span>
                <span>-₵{report.facilitiesUpkeepCost.toLocaleString('pt-BR')}</span>
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-zinc-800 space-y-1">
            {typeof report.teamFameDelta === 'number' && (
              <div className="flex items-center justify-between text-xs pb-1">
                <span className="text-zinc-400">
                  📡 Fama da Equipe ({report.teamFameNote ?? 'Estável'})
                </span>
                <span
                  className={
                    report.teamFameDelta > 0
                      ? 'text-cyan-300 font-black'
                      : report.teamFameDelta < 0
                        ? 'text-red-400 font-black'
                        : 'text-zinc-400 font-bold'
                  }
                >
                  {report.teamFameDelta > 0 ? `+${report.teamFameDelta}` : report.teamFameDelta} → {player.fame}
                </span>
              </div>
            )}
            <div className="flex justify-between text-sm font-black">
              <span className="text-zinc-300">RESULTADO DA ETAPA</span>
              <span className={report.netDelta >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                {report.netDelta >= 0 ? '+' : '-'}₵{Math.abs(report.netDelta).toLocaleString('pt-BR')}
              </span>
            </div>
            <div className="flex justify-between text-sm font-black">
              <span className="text-zinc-400">CAIXA ATUAL</span>
              <span className={report.cashAfter >= 0 ? 'text-yellow-300' : 'text-red-400'}>
                {report.cashAfter < 0 ? '-' : ''}₵{Math.abs(report.cashAfter).toLocaleString('pt-BR')}
              </span>
            </div>
            {report.cashAfter < 0 && (
              <div className="text-[10px] text-amber-300 flex items-center gap-1 pt-1">
                <Sparkles className="w-3 h-3" /> Caixa negativo liberado durante a temporada — recupere até a pós-temporada!
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
