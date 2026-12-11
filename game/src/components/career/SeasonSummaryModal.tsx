import React, { useState } from 'react';
import { Award, Crown, Flame, Skull, Sparkles, Trophy, Tv, Users, X } from 'lucide-react';
import type { CareerState, SeasonEndSummary } from '../../sim/careerTypes';
import { HumanPortrait } from '../HumanPortrait';

interface SeasonSummaryModalProps {
  summary: SeasonEndSummary;
  career: CareerState;
  onInspectHuman: (humanId: string) => void;
  onClose: () => void;
}

export const SeasonSummaryModal: React.FC<SeasonSummaryModalProps> = ({
  summary,
  career,
  onInspectHuman,
  onClose,
}) => {
  const [tableTab, setTableTab] = useState<'drivers' | 'teams' | 'fallen'>('drivers');

  const renderHighlightCard = (
    title: string,
    icon: React.ReactNode,
    borderColor: string,
    highlight: SeasonEndSummary['champion']
  ) => {
    const human = highlight ? career.worldHumans[highlight.humanId] : null;
    return (
      <button
        type="button"
        disabled={!highlight}
        onClick={() => highlight && onInspectHuman(highlight.humanId)}
        className={`p-3 rounded-xl bg-zinc-950 border ${borderColor} text-left flex items-center gap-3 hover:bg-zinc-900/90 transition-colors cursor-pointer disabled:cursor-default disabled:opacity-60`}
        title={highlight ? 'Clique para abrir o Dossiê completo deste humano' : undefined}
      >
        {human ? (
          <HumanPortrait
            seed={human.portraitSeed}
            teamPrimary={highlight!.teamColor}
            teamAccent="#ffffff"
            scars={human.scars}
            alive={human.alive}
            hasTitle={Boolean(human.profile.earnedTitle)}
            size={52}
          />
        ) : (
          <div className="w-[52px] h-[52px] rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-600 shrink-0">
            {icon}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="text-[10px] uppercase font-black text-zinc-400 flex items-center gap-1">
            {icon} {title}
          </div>
          {highlight ? (
            <>
              <div className="text-sm font-black text-white truncate mt-0.5">
                {highlight.name}{' '}
                <span className="text-[10px] text-zinc-400">({highlight.teamCode})</span>
              </div>
              <div className="text-xs font-black text-yellow-300">{highlight.valueLabel}</div>
              <div className="text-[10px] text-zinc-400 truncate">{highlight.subLabel}</div>
            </>
          ) : (
            <div className="text-xs text-zinc-500 mt-1">Nenhum destaque</div>
          )}
        </div>
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/82 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 font-mono"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#0c0e17] border-2 border-yellow-400/70 shadow-[0_0_60px_rgba(250,204,21,0.22)] p-4 sm:p-6 space-y-5 text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Ceremony Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-yellow-500/30">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-yellow-400 font-black">
              🏁 CERIMÔNIA DE ENCERRAMENTO • {summary.racesCompleted} ETAPAS DISPUTADAS
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white mt-0.5">
              🏆 RESUMÃO DA TEMPORADA {summary.seasonNumber}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase text-xs cursor-pointer shadow-[0_0_20px_rgba(16,185,129,0.35)]"
            >
              Ir para o Mercado da Pós-Temporada →
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-400 hover:text-white cursor-pointer"
              title="Fechar Resumão"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Carnage & Survival Telemetry Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
          <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
            <div className="text-[10px] text-zinc-500 uppercase">HUMANOS NO GRID</div>
            <div className="text-xl font-black text-white">{summary.totalParticipants}</div>
          </div>
          <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/40">
            <div className="text-[10px] text-emerald-300 uppercase">SOBREVIVENTES</div>
            <div className="text-xl font-black text-emerald-300">
              {summary.survivors}{' '}
              <span className="text-xs font-bold">({summary.survivalRate.toFixed(0)}%)</span>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-red-950/35 border border-red-500/50">
            <div className="text-[10px] text-red-300 uppercase">MORTES NA PISTA</div>
            <div className="text-xl font-black text-red-400">☠ {summary.deaths}</div>
          </div>
          <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/40">
            <div className="text-[10px] text-amber-300 uppercase">VELHICE NATURAL</div>
            <div className="text-xl font-black text-amber-300">🕊 {summary.oldAgeDeaths.length}</div>
          </div>
        </div>

        {/* 6 Highlight Award Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {renderHighlightCard(
            'Campeão de Pilotos',
            <Crown className="w-3.5 h-3.5 text-yellow-400" />,
            'border-yellow-400/70',
            summary.champion
          )}

          {/* Team Champion Card */}
          <div className="p-3 rounded-xl bg-zinc-950 border border-orange-400/70 flex items-center gap-3">
            <div
              className="w-[52px] h-[52px] rounded-lg flex items-center justify-center font-black text-sm text-white shrink-0 border-2"
              style={{
                backgroundColor: `${summary.teamChampion?.primaryColor ?? '#f97316'}35`,
                borderColor: summary.teamChampion?.primaryColor ?? '#f97316',
              }}
            >
              {summary.teamChampion?.code ?? '-'}
            </div>
            <div className="min-w-0">
              <div className="text-[10px] uppercase font-black text-orange-300 flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5" /> Equipe Campeã
              </div>
              {summary.teamChampion ? (
                <>
                  <div className="text-sm font-black text-white truncate mt-0.5">
                    {summary.teamChampion.name}
                  </div>
                  <div className="text-xs font-black text-orange-300">
                    {summary.teamChampion.points} pts • Fama {summary.teamChampion.fame}
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    {summary.teamChampion.wins}V • {summary.teamChampion.kills} kills
                  </div>
                </>
              ) : (
                <div className="text-xs text-zinc-500 mt-1">-</div>
              )}
            </div>
          </div>

          {renderHighlightCard(
            'Maior Matador (Top Killer)',
            <Skull className="w-3.5 h-3.5 text-red-400" />,
            'border-red-500/60',
            summary.topKiller
          )}

          {renderHighlightCard(
            'Maior Fama Acumulada',
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />,
            'border-cyan-400/60',
            summary.topFame
          )}

          {renderHighlightCard(
            'Rei da Audiência',
            <Tv className="w-3.5 h-3.5 text-purple-400" />,
            'border-purple-400/60',
            summary.topAudience
          )}

          {renderHighlightCard(
            'Maior Vencedor',
            <Flame className="w-3.5 h-3.5 text-emerald-400" />,
            'border-emerald-400/60',
            summary.topWinner
          )}
        </div>

        {/* Detailed Standings & Fallen Tabs */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setTableTab('drivers')}
                className={`px-3 py-1.5 rounded-lg border font-bold uppercase text-[11px] flex items-center gap-1.5 cursor-pointer ${
                  tableTab === 'drivers'
                    ? 'bg-orange-500/20 border-orange-400 text-orange-200'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                }`}
              >
                <Users className="w-3.5 h-3.5" /> Pontos por Piloto ({summary.driverStandings.length})
              </button>
              <button
                onClick={() => setTableTab('teams')}
                className={`px-3 py-1.5 rounded-lg border font-bold uppercase text-[11px] flex items-center gap-1.5 cursor-pointer ${
                  tableTab === 'teams'
                    ? 'bg-yellow-500/20 border-yellow-400 text-yellow-200'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                }`}
              >
                <Award className="w-3.5 h-3.5" /> Tabela de Equipes ({summary.teamStandings.length})
              </button>
              <button
                onClick={() => setTableTab('fallen')}
                className={`px-3 py-1.5 rounded-lg border font-bold uppercase text-[11px] flex items-center gap-1.5 cursor-pointer ${
                  tableTab === 'fallen'
                    ? 'bg-red-500/25 border-red-400 text-red-200'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                }`}
              >
                <Skull className="w-3.5 h-3.5" /> Tombados na T{summary.seasonNumber} ({summary.fallenHumanIds.length})
              </button>
            </div>
            <span className="text-[10px] text-zinc-400">
              💡 Clique em qualquer piloto/foto para abrir o Dossiê Completo!
            </span>
          </div>

          {tableTab === 'drivers' && (
            <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-zinc-900/90 text-zinc-400 uppercase text-[10px] border-b border-zinc-800">
                    <th className="py-2 px-2.5">#</th>
                    <th className="py-2 px-2.5">Piloto</th>
                    <th className="py-2 px-2">Eqp</th>
                    <th className="py-2 px-2 text-right">Pts</th>
                    <th className="py-2 px-2 text-right">Corr</th>
                    <th className="py-2 px-2 text-right">Vit</th>
                    <th className="py-2 px-2 text-right">Pód</th>
                    <th className="py-2 px-2 text-right">Melhor</th>
                    <th className="py-2 px-2 text-right">Kills</th>
                    <th className="py-2 px-2 text-right">Fama</th>
                    <th className="py-2 px-2 text-right">Audiência</th>
                    <th className="py-2 px-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-900">
                  {summary.driverStandings.map((d, idx) => {
                    const h = career.worldHumans[d.humanId];
                    const isPlayerDriver = h?.currentTeamId === career.playerTeamId;
                    return (
                      <tr
                        key={d.humanId}
                        onClick={() => onInspectHuman(d.humanId)}
                        className={`hover:bg-zinc-900/80 cursor-pointer ${
                          isPlayerDriver ? 'bg-orange-500/10' : ''
                        }`}
                      >
                        <td className="py-1.5 px-2.5 text-zinc-500 font-bold">{idx + 1}</td>
                        <td className="py-1.5 px-2.5">
                          <div className="flex items-center gap-2">
                            {h && (
                              <HumanPortrait
                                seed={h.portraitSeed}
                                teamPrimary={d.teamColor}
                                teamAccent="#ffffff"
                                scars={h.scars}
                                alive={d.alive}
                                hasTitle={Boolean(h.profile.earnedTitle)}
                                size={28}
                              />
                            )}
                            <span className={d.alive ? 'font-bold text-white' : 'text-zinc-500 line-through'}>
                              {d.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-1.5 px-2 text-zinc-400 font-bold">{d.teamCode}</td>
                        <td className="py-1.5 px-2 text-right font-black text-yellow-300">{d.points}</td>
                        <td className="py-1.5 px-2 text-right text-zinc-300">{d.races}</td>
                        <td className="py-1.5 px-2 text-right text-emerald-300 font-bold">{d.wins}</td>
                        <td className="py-1.5 px-2 text-right text-zinc-200">{d.podiums}</td>
                        <td className="py-1.5 px-2 text-right text-cyan-300">
                          {d.bestPosition ? `${d.bestPosition}º` : '—'}
                        </td>
                        <td className="py-1.5 px-2 text-right text-red-400 font-bold">
                          {d.kills}
                          {d.famousKills > 0 ? ` (${d.famousKills}★)` : ''}
                        </td>
                        <td className="py-1.5 px-2 text-right text-cyan-300 font-bold">{d.fame}</td>
                        <td className="py-1.5 px-2 text-right text-purple-300">
                          {d.audience.toLocaleString('pt-BR')}M
                        </td>
                        <td className="py-1.5 px-2.5 text-right">
                          {d.alive ? (
                            <span className="text-emerald-400 font-bold">VIVO</span>
                          ) : (
                            <span className="text-red-400 font-bold">☠ MORTO</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {tableTab === 'teams' && (
            <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-zinc-900/90 text-zinc-400 uppercase text-[10px] border-b border-zinc-800">
                    <th className="py-2 px-2.5">#</th>
                    <th className="py-2 px-2.5">Equipe</th>
                    <th className="py-2 px-2 text-right">Pontos</th>
                    <th className="py-2 px-2 text-right">Vit</th>
                    <th className="py-2 px-2 text-right">Pódios</th>
                    <th className="py-2 px-2 text-right">Kills</th>
                    <th className="py-2 px-2 text-right">Baixas</th>
                    <th className="py-2 px-2 text-right">Fama</th>
                    <th className="py-2 px-2.5 text-right">Audiência</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-900">
                  {summary.teamStandings.map((t, idx) => (
                    <tr key={t.teamId} className={t.isPlayer ? 'bg-orange-500/15' : ''}>
                      <td className="py-2 px-2.5 font-bold text-zinc-500">{idx + 1}</td>
                      <td className="py-2 px-2.5 font-black text-white flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full inline-block"
                          style={{ backgroundColor: t.primaryColor, border: `1px solid ${t.accentColor}` }}
                        />
                        {t.name} ({t.code}) {t.isPlayer ? '★' : ''}
                      </td>
                      <td className="py-2 px-2 text-right font-black text-yellow-300">{t.points}</td>
                      <td className="py-2 px-2 text-right text-emerald-300 font-bold">{t.wins}</td>
                      <td className="py-2 px-2 text-right text-zinc-200">{t.podiums}</td>
                      <td className="py-2 px-2 text-right text-red-400 font-bold">{t.kills}</td>
                      <td className="py-2 px-2 text-right text-red-300">☠ {t.driversLost}</td>
                      <td className="py-2 px-2 text-right text-cyan-300 font-bold">{t.fame}</td>
                      <td className="py-2 px-2.5 text-right text-purple-300">
                        {t.audience.toLocaleString('pt-BR')}M
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tableTab === 'fallen' && (
            <div className="space-y-2">
              {summary.fallenHumanIds.length === 0 ? (
                <div className="p-6 rounded-xl bg-zinc-950 border border-zinc-800 text-center text-emerald-300">
                  Milagre Galáctico! Nenhum humano morreu nesta temporada!
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {summary.fallenHumanIds.map((hid) => {
                    const h = career.worldHumans[hid];
                    if (!h) return null;
                    return (
                      <button
                        key={hid}
                        onClick={() => onInspectHuman(hid)}
                        className="p-3 rounded-xl bg-[#160b0e] hover:bg-[#1f1015] border border-red-600/50 flex items-center gap-3 text-left cursor-pointer"
                      >
                        <HumanPortrait
                          seed={h.portraitSeed}
                          teamPrimary={h.profile.primaryColor}
                          teamAccent={h.profile.accentColor}
                          scars={h.scars}
                          alive={false}
                          hasTitle={Boolean(h.profile.earnedTitle)}
                          size={48}
                        />
                        <div className="min-w-0">
                          <div className="font-black text-white truncate">
                            {h.profile.name}{' '}
                            <span className="text-[10px] text-zinc-400">({h.profile.teamCode})</span>
                          </div>
                          <div className="text-[10px] text-red-300 truncate">
                            ☠ {h.deathRace ? `Etapa ${h.deathRace}: ` : ''}
                            {h.deathCause ?? 'Combate fatal'}
                          </div>
                          <div className="text-[10px] text-zinc-400">
                            {h.age}a • {h.seasonPoints} pts • {h.seasonKills}K • {h.races} corr. na vida
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
              {summary.oldAgeDeaths.length > 0 && (
                <div className="p-2.5 rounded-lg bg-amber-950/35 border border-amber-500/40 text-amber-200 text-[11px]">
                  🕊 Faleceram de velhice natural: {summary.oldAgeDeaths.join(', ')}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
