import React from 'react';
import { Trophy, Skull, Tv, RotateCcw, Shuffle, Sparkles } from 'lucide-react';
import type { PostRaceSummaryRow, RaceState } from '../sim/types';
import { getArchetypeLabel } from '../renderer/RaceScene';

interface PostRaceModalProps {
  state: RaceState;
  seasonStageLabel?: string;
  onCommitSeasonStage?: () => void;
  onRestartSameSeed: () => void;
  onRestartNewSeed: () => void;
  onClose: () => void;
}

export const PostRaceModal: React.FC<PostRaceModalProps> = ({
  state,
  seasonStageLabel,
  onCommitSeasonStage,
  onRestartSameSeed,
  onRestartNewSeed,
  onClose,
}) => {
  const rows: PostRaceSummaryRow[] = state.summary ?? [];
  const total = rows.length;
  const aliveCount = rows.filter((r) => r.alive).length;
  const deadCount = total - aliveCount;
  const survivalPct = total ? ((aliveCount / total) * 100).toFixed(1) : '0.0';
  const mortalityPct = total ? ((deadCount / total) * 100).toFixed(1) : '0.0';

  const topAudience = [...rows].sort((a, b) => b.audience - a.audience)[0];
  const topKiller = [...rows].sort(
    (a, b) => b.kills - a.kills || b.famousKills - a.famousKills || b.audience - a.audience
  )[0];
  const winner = rows.find((r) => r.alive) ?? rows[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col bg-[#0e1017] border border-orange-500/50 shadow-[0_0_50px_rgba(255,107,0,0.22)] rounded-lg overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#1a1014] via-[#12131c] to-[#111824] border-b border-zinc-800 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono tracking-widest text-orange-400 uppercase">
              <Tv className="w-3.5 h-3.5" />
              RELATÓRIO OFICIAL DE TRANSMISSÃO // {state.track.name}
            </div>
            <h2 className="text-2xl font-black tracking-tight text-white mt-0.5">
              FIM DA CORRIDA — IT&apos;S ONLY HUMANS AFTER ALL
            </h2>
          </div>
          <button
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-mono uppercase bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded border border-zinc-700 cursor-pointer"
          >
            Inspecionar Pista
          </button>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 bg-[#0a0b10] border-b border-zinc-800/80">
          <div className="p-3 rounded bg-zinc-900/90 border border-zinc-800">
            <div className="text-[10px] font-mono uppercase text-zinc-400">Sobrevivência / Mortalidade</div>
            <div className="text-lg font-black text-emerald-400 mt-1">
              {aliveCount} vivos <span className="text-zinc-500 font-normal">({survivalPct}%)</span>
            </div>
            <div className="text-xs font-mono text-red-400">
              {deadCount} mortos ({mortalityPct}%)
            </div>
          </div>

          <div className="p-3 rounded bg-zinc-900/90 border border-yellow-500/30">
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-yellow-400">
              <Trophy className="w-3 h-3" /> Vencedor da Prova
            </div>
            <div className="text-sm font-bold text-white mt-1 truncate">
              {winner ? `${winner.driverName}` : 'Nenhum'}
            </div>
            <div className="text-xs font-mono text-zinc-400">
              {winner ? `${winner.teamCode} • ${winner.championshipPoints} pts camp.` : '-'}
            </div>
          </div>

          <div className="p-3 rounded bg-zinc-900/90 border border-cyan-500/30">
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-cyan-400">
              <Sparkles className="w-3 h-3" /> Campeão de Audiência
            </div>
            <div className="text-sm font-bold text-white mt-1 truncate">
              {topAudience?.driverName ?? '-'}
            </div>
            <div className="text-xs font-mono text-cyan-300">
              {topAudience ? `${topAudience.audience.toLocaleString('pt-BR')}M viewers` : '-'}
            </div>
          </div>

          <div className="p-3 rounded bg-zinc-900/90 border border-red-500/30">
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-red-400">
              <Skull className="w-3 h-3" /> Maior Assassino
            </div>
            <div className="text-sm font-bold text-white mt-1 truncate">
              {topKiller && topKiller.kills > 0 ? topKiller.driverName : 'Sem eliminações'}
            </div>
            <div className="text-xs font-mono text-red-300">
              {topKiller && topKiller.kills > 0
                ? `${topKiller.kills} kill(s)${topKiller.famousKills ? ` (${topKiller.famousKills} famoso)` : ''}`
                : 'Desempate: Kills > Aud > Vit'}
            </div>
          </div>
        </div>

        {/* Standings Table */}
        <div className="flex-1 overflow-auto p-4">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="text-zinc-400 border-b border-zinc-800 uppercase text-[10px]">
                <th className="py-2 pr-2">#</th>
                <th className="py-2 pr-2">Equipe</th>
                <th className="py-2 pr-2">Piloto</th>
                <th className="py-2 pr-2">Carro / Traço</th>
                <th className="py-2 pr-2">Status</th>
                <th className="py-2 pr-2 text-right">Kills</th>
                <th className="py-2 pr-2 text-right">Audiência</th>
                <th className="py-2 pr-2 text-right">Pts Camp</th>
                <th className="py-2 pr-2 text-right">XP</th>
                <th className="py-2">Pós-Corrida</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60">
              {rows.map((row) => (
                <tr
                  key={row.racerId}
                  className={
                    row.alive
                      ? 'hover:bg-zinc-900/60'
                      : row.ejectedAlive
                        ? 'bg-amber-950/25 hover:bg-amber-950/35'
                        : 'bg-red-950/15 text-zinc-500'
                  }
                >
                  <td className="py-2 pr-2 font-bold text-zinc-300">{String(row.position).padStart(2, '0')}</td>
                  <td className="py-2 pr-2">
                    <span
                      className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold"
                      style={{
                        backgroundColor: `${row.primaryColor}22`,
                        border: `1px solid ${row.primaryColor}88`,
                        color: row.primaryColor,
                      }}
                    >
                      {row.teamCode}
                    </span>
                  </td>
                  <td className="py-2 pr-2 font-sans font-semibold text-zinc-100">
                    {row.driverName}
                  </td>
                  <td className="py-2 pr-2 text-zinc-400">
                    {getArchetypeLabel(row.archetype)} • <span className="text-zinc-300">{row.trait}</span>
                  </td>
                  <td className="py-2 pr-2">
                    {row.alive ? (
                      <span className="text-emerald-400 font-bold">
                        VIVO ({row.hp}/{row.maxHp})
                      </span>
                    ) : row.ejectedAlive ? (
                      <span className="text-amber-300 font-black" title={row.ejectionMessage ?? ''}>
                        🍀 EJETOU VIVO!
                      </span>
                    ) : (
                      <span className="text-red-400" title={row.deathCause ?? ''}>
                        ☠ MORTO
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-2 text-right text-red-400 font-bold">{row.kills}</td>
                  <td className="py-2 pr-2 text-right text-cyan-300">{row.audience}M</td>
                  <td className="py-2 pr-2 text-right text-yellow-300 font-bold">
                    +{row.championshipPoints}
                  </td>
                  <td className="py-2 pr-2 text-right text-emerald-300">+{row.evolutionPoints}</td>
                  <td className="py-2 text-[11px]">
                    {!row.alive && !row.ejectedAlive ? (
                      <span className="text-red-400/80 truncate block max-w-[200px]">
                        {row.deathCause}
                      </span>
                    ) : row.ejectedAlive ? (
                      <span className="text-amber-300 text-[10px] leading-snug block max-w-[240px]">
                        🍀 {row.ejectionMessage ?? 'Carro explodiu, mas sobreviveu!'}
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {row.nextTemporaryTrait && (
                          <span className="px-1.5 py-0.5 rounded bg-purple-500/20 border border-purple-500/40 text-purple-300 text-[10px]">
                            +{row.nextTemporaryTrait} (2c)
                          </span>
                        )}
                        {row.newPerks.map((perk) => (
                          <span
                            key={perk}
                            className="px-1.5 py-0.5 rounded bg-yellow-500/20 border border-yellow-500/40 text-yellow-300 text-[10px]"
                          >
                            ★ {perk}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3 bg-[#0a0b10] border-t border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div className="text-[11px] font-mono text-zinc-500">
            Seed #{state.config.seed} • Grid {state.config.gridSize} carros • Destroços na pista: {state.wrecks.length} • Desempate oficial: Kills &gt; Audiência &gt; Vitórias &gt; Pódios
          </div>
          <div className="flex items-center gap-2">
            {onCommitSeasonStage ? (
              <button
                onClick={onCommitSeasonStage}
                className="flex items-center gap-1.5 px-5 py-2 text-xs font-mono font-black uppercase rounded bg-orange-600 hover:bg-orange-500 text-white shadow-[0_0_24px_rgba(255,107,0,0.5)] cursor-pointer"
              >
                <Trophy className="w-3.5 h-3.5" /> Concluir {seasonStageLabel ?? 'Etapa'} e Voltar ao Hub
              </button>
            ) : (
              <>
                <button
                  onClick={onRestartSameSeed}
                  className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono font-bold uppercase rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Rejogar Seed
                </button>
                <button
                  onClick={onRestartNewSeed}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-mono font-bold uppercase rounded bg-orange-600 hover:bg-orange-500 text-white shadow-[0_0_20px_rgba(255,107,0,0.4)] cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" /> Nova Corrida (Seed Aleatória)
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
