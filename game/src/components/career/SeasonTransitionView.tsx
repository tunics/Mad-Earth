import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Flame,
  Skull,
  Sparkles,
  Trophy,
  Wrench,
} from 'lucide-react';
import { BALANCE_CONFIG } from '../../sim/balanceConfig';
import { NPC_ALIENS } from '../../sim/aliensData';
import {
  getMalnutritionMeta,
  getPlayerTeam,
  getTeamHumans,
} from '../../sim/careerEngine';
import type { CareerState } from '../../sim/careerTypes';
import { musicEngine } from '../../audio/musicEngine';
import { AlienPortrait } from '../AlienPortrait';
import { TitlePickerCard } from './TitlePickerCard';

interface SeasonTransitionViewProps {
  career: CareerState;
  onPickTitle: (humanId: string, title: string) => void;
  onOpenSeasonSummary: () => void;
  onContinueToOffseason: () => void;
}

export const SeasonTransitionView: React.FC<SeasonTransitionViewProps> = ({
  career,
  onPickTitle,
  onOpenSeasonSummary,
  onContinueToOffseason,
}) => {
  const player = getPlayerTeam(career);
  const playerPendingTitles = career.pendingTitleChoices.filter(
    (p) => career.worldHumans[p.driverId]?.currentTeamId === player.teamId
  );
  const log = career.lastOffseasonLog;
  const endedSeason = log?.seasonEnded ?? Math.max(1, career.seasonNumber - 1);
  const nextSeason = career.seasonNumber;
  const myLiving = getTeamHumans(career, player.teamId, true);
  const malnourishedMine = myLiving.filter((h) => (h.malnutritionStage ?? 0) > 0);
  const mafia = NPC_ALIENS.mafiaBoss;
  const debtLimit = Math.abs(BALANCE_CONFIG.economy.bankruptcyDebtLimit);
  const inDebt = player.cash < 0;
  const debtDanger = player.cash <= BALANCE_CONFIG.economy.mafiaDangerThreshold;

  return (
    <div className="max-w-4xl mx-auto my-4 space-y-5 font-mono">
      {/* Cinematic Time-Passage Hero */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#170e1d] via-[#101322] to-[#0a131a] border-2 border-orange-500/60 p-6 sm:p-8 shadow-[0_0_50px_rgba(249,115,22,0.18)]">
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="px-3 py-1 rounded-full bg-orange-500/20 border border-orange-400/60 text-orange-300 text-[11px] font-black uppercase tracking-widest flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5" /> VIRADA DE ANO GALÁCTICA
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-3xl sm:text-5xl font-black tracking-tight">
            <span className="text-zinc-500">TEMPORADA {endedSeason}</span>
            <ArrowRight className="w-8 h-8 sm:w-10 sm:h-10 text-orange-400 animate-pulse" />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-300 via-yellow-300 to-emerald-300">
              TEMPORADA {nextSeason}
            </span>
          </div>

          <p className="text-xs sm:text-sm text-zinc-300 max-w-2xl leading-relaxed">
            O tempo passou nas pistas radioativas. Humanos envelheceram, carcaças foram soldadas para o novo campeonato e a safra de reposição desembarcou nas docas de leilão.
          </p>

          {log && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1 text-xs">
              <span className="px-3 py-1 rounded-lg bg-zinc-950/80 border border-yellow-500/40 text-yellow-200">
                🏆 Campeão T{endedSeason}: <strong>{log.championName ?? 'Nenhum'}</strong>
              </span>
              <span className="px-3 py-1 rounded-lg bg-zinc-950/80 border border-orange-500/40 text-orange-200">
                🏁 Equipe Campeã: <strong>{log.teamChampionName ?? '-'}</strong>
              </span>
              {typeof log.playerConstructorRank === 'number' && (
                <span
                  className={`px-3 py-1 rounded-lg border font-bold ${
                    (log.playerConstructorPrize ?? 0) > 0
                      ? 'bg-emerald-950/60 border-emerald-500/60 text-emerald-300'
                      : 'bg-red-950/50 border-red-500/50 text-red-300'
                  }`}
                >
                  💰 Construtores ({log.playerConstructorRank}º lugar):{' '}
                  <strong>+₵{(log.playerConstructorPrize ?? 0).toLocaleString('pt-BR')}</strong>
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* End-of-Season Champion / 10x Legend / 3-Season Underdog Survivor Title Chooser! */}
      {playerPendingTitles.length > 0 && (
        <TitlePickerCard profile={career.worldHumans[playerPendingTitles[0].driverId]?.profile}
          pending={playerPendingTitles[0]}
          usedTitles={career.usedTitles}
          onPickTitle={onPickTitle}
        />
      )}

      {/* Year-Turn Chronicle Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        {/* Card 1: Aging & Natural / Malnutrition Mortality */}
        <div className="p-4 rounded-xl bg-[#0d0f17] border border-zinc-800 space-y-2.5">
          <div className="font-black text-amber-300 uppercase flex items-center gap-2">
            <Skull className="w-4 h-4" /> Passagem do Tempo & Saúde
          </div>
          <div className="text-zinc-300 space-y-1.5 text-[11px]">
            <div>🎂 Todos os humanos vivos do universo envelheceram <strong>+1 ano</strong>.</div>
            <div>
              🔧 Carcaças intactas tiveram a integridade estrutural restaurada para <strong>100%</strong>.
            </div>
            <div>
              📉 Fama das equipes reajustada pelo elenco famoso + <strong>Publicidade &amp; Marketing</strong> (base -{BALANCE_CONFIG.economy.teamFameDecayOffseason} Fama/ano).
            </div>
          </div>

          {log && log.oldAgeDeaths.length > 0 && (
            <div className="p-2.5 rounded-lg bg-amber-950/35 border border-amber-500/40 text-amber-200 text-[11px]">
              <div className="font-black uppercase text-[10px] mb-1">🕊 Mortes por Velhice Natural:</div>
              {log.oldAgeDeaths.join(', ')}
            </div>
          )}

          {log && log.malnutritionDeaths.length > 0 && (
            <div className="p-2.5 rounded-lg bg-red-950/55 border border-red-500/60 text-red-200 text-[11px]">
              <div className="font-black uppercase text-[10px] mb-1">
                ⚰️ Foram pra Horizontal (Inanição / Ração Lixo):
              </div>
              {log.malnutritionDeaths.join(', ')}
            </div>
          )}

          {malnourishedMine.length > 0 && (
            <div className="p-2.5 rounded-lg bg-orange-950/45 border border-orange-500/50 text-orange-200 text-[11px] space-y-1">
              <div className="font-black uppercase text-[10px]">
                ⚠️ Alerta Nutricional no Seu Elenco:
              </div>
              {malnourishedMine.map((h) => {
                const meta = getMalnutritionMeta(h.malnutritionStage);
                return (
                  <div key={h.id} className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white">{h.profile.name}</span>
                    <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${meta?.colorClass ?? ''}`}>
                      {meta?.shortBadge}
                    </span>
                  </div>
                );
              })}
              <div className="text-[10px] text-zinc-300">
                Troque para Ração Padrão ou Premium na aba Sede & Cortes para recuperar!
              </div>
            </div>
          )}
        </div>

        {/* Card 2: Exact-Death New Crop & Rare Phenomenon */}
        <div className="p-4 rounded-xl bg-[#0d0f17] border border-cyan-500/40 space-y-2.5">
          <div className="font-black text-cyan-300 uppercase flex items-center gap-2">
            <Sparkles className="w-4 h-4" /> Nova Safra Galáctica (T{nextSeason})
          </div>
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800">
              <div className="text-[10px] text-zinc-500">MORTES EM T{endedSeason}</div>
              <div className="text-xl font-black text-red-400">{log?.deathsTotal ?? 0}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800">
              <div className="text-[10px] text-zinc-500">NOVOS HUMANOS</div>
              <div className="text-xl font-black text-emerald-400">{log?.newRookiesCount ?? 4}</div>
            </div>
          </div>

          {log?.rareHumanName && (
            <div className="p-3 rounded-lg bg-gradient-to-r from-amber-950/60 to-purple-950/50 border border-yellow-400/60 space-y-1">
              <div className="text-[10px] font-black uppercase text-yellow-300 flex items-center gap-1">
                <Flame className="w-3.5 h-3.5" /> Fenômeno Raro no Martelo (Fase 1):
              </div>
              <div className="text-sm font-black text-white">
                {log.rareHumanName}{' '}
                <span className="text-yellow-300">• PP {log.rareHumanPP}</span>
              </div>
              <div className="text-[10px] text-zinc-300">
                Calibrado acima da média do grid ativo (<strong>PP {log.avgActiveGridPP}</strong>). Leilão ao vivo de 25s — mas só dá lance quem realmente tiver interesse!
              </div>
            </div>
          )}

          <div className="text-[11px] text-zinc-400 flex items-start gap-1.5">
            <Wrench className="w-3.5 h-3.5 text-zinc-500 shrink-0 mt-0.5" />
            <span>
              A safra também inclui <strong>pilotinhos vagabundos baratos (₵350–₵550)</strong> no Mercado Direto como válvula de escape pra equipes apertadas.
            </span>
          </div>
        </div>
      </div>

      {/* Rival Bankruptcies (if any) */}
      {log && log.bankruptcies.length > 0 && (
        <div className="p-4 rounded-xl bg-purple-950/35 border border-purple-500/50 text-xs space-y-1">
          <div className="font-black text-purple-300 uppercase">🏛️ Terremoto Financeiro nas Rivais:</div>
          {log.bankruptcies.map((b, i) => (
            <div key={i} className="text-zinc-200">
              {b}
            </div>
          ))}
        </div>
      )}

      {/* Alien Mafia Loan Shark Warning if Player is in Debt */}
      {inDebt && (
        <div
          className={`p-4 rounded-xl border-2 flex flex-col sm:flex-row items-start sm:items-center gap-3.5 ${
            debtDanger
              ? 'bg-red-950/60 border-red-500 shadow-[0_0_25px_rgba(239,68,68,0.28)]'
              : 'bg-amber-950/40 border-amber-500/60'
          }`}
        >
          <AlienPortrait
            seed={mafia.portraitSeed}
            skinColor={mafia.skinColor}
            accentColor={mafia.accentColor}
            mood={debtDanger ? 'furious' : 'smug'}
            mafiaHat
            size={64}
          />
          <div className="space-y-1 flex-1">
            <div className="text-[10px] font-black uppercase tracking-widest text-red-400 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" /> {mafia.name} — {mafia.title}
            </div>
            <div className="text-xs text-white font-bold">
              Dívida atual: <span className="text-red-300">-₵{Math.abs(player.cash).toLocaleString('pt-BR')}</span> / Limite Fatal:{' '}
              <span className="text-red-400">-₵{debtLimit.toLocaleString('pt-BR')}</span>
            </div>
            <p className="text-[11px] text-zinc-300 italic">
              &quot;{debtDanger ? mafia.lines[1] : mafia.lines[0]}&quot;
            </p>
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <button
          onClick={() => {
            musicEngine.playMenuBlip();
            onOpenSeasonSummary();
          }}
          className="px-4 py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-yellow-500/50 text-yellow-200 font-black uppercase text-xs flex items-center gap-2 cursor-pointer"
        >
          <Trophy className="w-4 h-4 text-yellow-400" /> Reabrir Resumão da T{endedSeason}
        </button>

        <button
          onClick={() => {
            musicEngine.playMenuConfirm();
            onContinueToOffseason();
          }}
          className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white font-black uppercase text-xs sm:text-sm flex items-center gap-2 shadow-[0_0_25px_rgba(249,115,22,0.4)] cursor-pointer"
        >
          ENTRAR NA JANELA DE COMPRAS & LEILÃO (T{nextSeason}) <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
