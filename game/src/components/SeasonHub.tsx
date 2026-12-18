import {titleForm} from '../sim/titleForms';
import { VoiceLab } from './VoiceLab';
import React, { useState } from 'react';
import {
  Award,
  Calendar,
  Crown,
  FastForward,
  FlaskConical,
  Play,
  Shuffle,
  Skull,
  Sparkles,
  Trophy,
  Tv,
  Users,
  Zap,
} from 'lucide-react';
import {
  autoAssignPendingTitles,
  createSeason,
  simulateNextSeasonRaceHeadless,
  sortSeasonDrivers,
  sortSeasonTeams,
  type SeasonDriverRecord,
  type SeasonState,
} from '../sim/seasonEngine';
import { getEffectiveSkill } from '../sim/data';
import { getArchetypeLabel } from '../renderer/RaceScene';

interface SeasonHubProps {
  season: SeasonState;
  simulatingLabel: string | null;
  onStartLiveStage: () => void;
  onSimulateOneStage: () => void;
  onSimulateFullSeason: () => void;
  onPickTitle: (driverId: string, title: string) => void;
  onAutoAssignTitles: () => void;
  onNewSeason: (gridSize: number, lapsPerRace: number, seed: number) => void;
  onOpenQuickRace: () => void;
  onBackToTitle?: () => void;
}

type HubTab = 'calendar' | 'standings' | 'memorial' | 'lab';

interface LabResult {
  seasonsRun: number;
  gridSize: number;
  lapsPerRace: number;
  avgRacesCompleted: number;
  reachedFinalePct: number;
  avgFinaleGrid: number;
  avgFinalSurvivors: number;
  avgDeaths: number;
  avgMortalityPct: number;
  avgDropsPerSeason: number;
  causes: { gun: number; missile: number; mine: number; wreck: number };
  archSurvPct: { standard: number; interceptor: number; tank: number; showcar: number };
  teamChampCounts: Array<{ code: string; name: string; titles: number }>;
}

const GRID_CHOICES = [12, 16, 20, 24] as const;
const LAP_CHOICES = [4, 6, 8] as const;

export const SeasonHub: React.FC<SeasonHubProps> = ({
  season,
  simulatingLabel,
  onStartLiveStage,
  onSimulateOneStage,
  onSimulateFullSeason,
  onPickTitle,
  onAutoAssignTitles,
  onNewSeason,
  onOpenQuickRace,
  onBackToTitle,
}) => {
  const [tab, setTab] = useState<HubTab>('calendar');
  const [driverFilter, setDriverFilter] = useState<'all' | 'alive' | 'dead'>('all');
  const [inspectedDriverId, setInspectedDriverId] = useState<string | null>(null);

  // Batch Calibration Lab state
  const [labGrid, setLabGrid] = useState<number>(12);
  const [labLaps, setLabLaps] = useState<number>(4);
  const [labSeasons, setLabSeasons] = useState<number>(5);
  const [labRunning, setLabRunning] = useState<boolean>(false);
  const [labProgress, setLabProgress] = useState<string>('');
  const [labResult, setLabResult] = useState<LabResult | null>(null);

  const livingDrivers = season.drivers.filter((d) => d.alive);
  const deadDrivers = season.drivers.filter((d) => !d.alive);
  const totalHumans = season.drivers.length;
  const survivalPct = totalHumans ? ((livingDrivers.length / totalHumans) * 100).toFixed(1) : '100.0';
  const mortalityPct = totalHumans ? ((deadDrivers.length / totalHumans) * 100).toFixed(1) : '0.0';

  const nextRace = !season.completed ? season.races[season.currentRaceIndex] : null;
  const sortedDrivers = sortSeasonDrivers(season.drivers, false);
  const filteredDrivers = sortedDrivers.filter((d) => {
    if (driverFilter === 'alive') return d.alive;
    if (driverFilter === 'dead') return !d.alive;
    return true;
  });
  const sortedTeams = sortSeasonTeams(season.teams);
  const inspectedDriver: SeasonDriverRecord | null =
    season.drivers.find((d) => d.profile.id === inspectedDriverId) ?? sortedDrivers[0] ?? null;

  const badgeColor = (code: string, primary: string, accent: string) =>
    code === 'BMD' || code === '7TH' ? accent : primary;

  const handleRunLab = async () => {
    if (labRunning) return;
    setLabRunning(true);
    setLabResult(null);

    let sumRacesCompleted = 0;
    let reachedFinaleCount = 0;
    let sumFinaleGrid = 0;
    let sumFinalSurv = 0;
    let sumDeaths = 0;
    let sumDrops = 0;
    const causes = { gun: 0, missile: 0, mine: 0, wreck: 0 };
    const archTot = { standard: 0, interceptor: 0, tank: 0, showcar: 0 };
    const archAlive = { standard: 0, interceptor: 0, tank: 0, showcar: 0 };
    const teamWins = new Map<string, { code: string; name: string; titles: number }>();

    for (let sIdx = 0; sIdx < labSeasons; sIdx++) {
      let s = createSeason({
        seed: 9000 + sIdx * 1009 + labGrid * 31,
        gridSize: labGrid,
        lapsPerRace: labLaps,
        totalRaces: 8,
      });

      for (let rIdx = 0; rIdx < 8; rIdx++) {
        if (s.completed) break;
        setLabProgress(`Temporada ${sIdx + 1}/${labSeasons} — Etapa ${rIdx + 1}/8 (${s.races[rIdx].trackName})...`);
        await new Promise((res) => setTimeout(res, 12));
        s = simulateNextSeasonRaceHeadless(s);
        s = autoAssignPendingTitles(s);
      }

      const awards = s.awards!;
      sumRacesCompleted += awards.racesCompleted;
      const r8 = s.races[7];
      if (r8 && r8.status === 'completed') {
        reachedFinaleCount += 1;
        sumFinaleGrid += r8.startedGridSize ?? 0;
      }
      sumDeaths += awards.deaths;
      sumFinalSurv += awards.survivors;
      sumDrops += s.races.reduce((acc, r) => acc + (r.dropsSpawned ?? 0), 0);

      for (const d of s.drivers) {
        archTot[d.profile.archetype]++;
        if (d.alive) {
          archAlive[d.profile.archetype]++;
        } else {
          const c = d.deathCause ?? '';
          if (c.includes('metralhadora')) causes.gun++;
          else if (c.includes('míssil')) causes.missile++;
          else if (c.includes('mina')) causes.mine++;
          else causes.wreck++;
        }
      }

      if (awards.teamChampion) {
        const tc = awards.teamChampion;
        const prev = teamWins.get(tc.code) ?? { code: tc.code, name: tc.hudName, titles: 0 };
        prev.titles += 1;
        teamWins.set(tc.code, prev);
      }
    }

    const totDeathCauses = causes.gun + causes.missile + causes.mine + causes.wreck || 1;
    setLabResult({
      seasonsRun: labSeasons,
      gridSize: labGrid,
      lapsPerRace: labLaps,
      avgRacesCompleted: sumRacesCompleted / labSeasons,
      reachedFinalePct: (reachedFinaleCount / labSeasons) * 100,
      avgFinaleGrid: reachedFinaleCount > 0 ? sumFinaleGrid / reachedFinaleCount : 0,
      avgFinalSurvivors: sumFinalSurv / labSeasons,
      avgDeaths: sumDeaths / labSeasons,
      avgMortalityPct: (sumDeaths / Math.max(1, labSeasons * labGrid)) * 100,
      avgDropsPerSeason: sumDrops / labSeasons,
      causes: {
        gun: (causes.gun / totDeathCauses) * 100,
        missile: (causes.missile / totDeathCauses) * 100,
        mine: (causes.mine / totDeathCauses) * 100,
        wreck: (causes.wreck / totDeathCauses) * 100,
      },
      archSurvPct: {
        standard: (archAlive.standard / Math.max(1, archTot.standard)) * 100,
        interceptor: (archAlive.interceptor / Math.max(1, archTot.interceptor)) * 100,
        tank: (archAlive.tank / Math.max(1, archTot.tank)) * 100,
        showcar: (archAlive.showcar / Math.max(1, archTot.showcar)) * 100,
      },
      teamChampCounts: Array.from(teamWins.values()).sort((a, b) => b.titles - a.titles),
    });
    setLabProgress('');
    setLabRunning(false);
  };

  return (
    <div className="w-screen h-screen bg-[#090a0f] text-zinc-100 flex flex-col overflow-hidden">
      {/* TOP BAR */}
      <header className="px-4 py-3 bg-[#0d0f17] border-b border-orange-500/35 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-2.5 h-2.5 rounded-full bg-orange-500 shadow-[0_0_10px_#ff6b00]" />
          <div>
            <div className="text-base font-black tracking-wider text-white leading-none">
              MAD EARTH GRAND PRIX <span className="text-orange-500">//</span> TEMPORADA
            </div>
            <div className="text-[10px] font-mono text-zinc-400 tracking-widest uppercase mt-0.5">
              FASE 2 • 8 ETAPAS • GRID DECRESCENTE (MODO SIMULADOR) • DESEMPATE: KILLS &gt; AUDIÊNCIA
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          {onBackToTitle && (
            <button
              onClick={onBackToTitle}
              className="px-3 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-orange-300 font-bold cursor-pointer"
            >
              ← Menu Principal
            </button>
          )}
          <VoiceLab/>
          <button
            onClick={onOpenQuickRace}
            className="px-3 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 cursor-pointer"
          >
            Corrida Avulsa 3D
          </button>

          <select
            aria-label="Grid da temporada"
            value={season.config.gridSize}
            onChange={(e) =>
              onNewSeason(Number(e.target.value), season.config.lapsPerRace, Math.floor(1000 + Math.random() * 90000))
            }
            className="h-[32px] px-2 rounded bg-zinc-900 border border-zinc-700 text-zinc-200 cursor-pointer"
          >
            {GRID_CHOICES.map((g) => (
              <option key={g} value={g}>
                Grid {g}
              </option>
            ))}
          </select>

          <button
            onClick={() => {
              const idx = (LAP_CHOICES.indexOf(season.config.lapsPerRace as 4 | 6 | 8) + 1) % LAP_CHOICES.length;
              onNewSeason(season.config.gridSize, LAP_CHOICES[idx], Math.floor(1000 + Math.random() * 90000));
            }}
            className="h-[32px] px-2.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold cursor-pointer"
            title="Mudar voltas por etapa e iniciar nova temporada"
          >
            {season.config.lapsPerRace}V/etapa
          </button>

          <button
            onClick={() =>
              onNewSeason(
                season.config.gridSize,
                season.config.lapsPerRace,
                Math.floor(1000 + Math.random() * 90000)
              )
            }
            className="h-[32px] px-3 rounded bg-orange-600 hover:bg-orange-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" /> Nova Temporada
          </button>
        </div>
      </header>

      {/* SEASON KPI STRIP + TABS */}
      <div className="px-4 py-2.5 bg-[#0b0c12] border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1.5 font-mono text-xs">
          {(
            [
              { id: 'calendar', label: 'Calendário & Etapa', icon: Calendar },
              { id: 'standings', label: 'Pilotos & Equipes', icon: Users },
              { id: 'memorial', label: `Memorial (${deadDrivers.length})`, icon: Skull },
              { id: 'lab', label: 'Laboratório', icon: FlaskConical },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 rounded flex items-center gap-1.5 font-bold uppercase text-[11px] border cursor-pointer transition-colors ${
                  tab === item.id
                    ? 'bg-orange-500/20 border-orange-500 text-orange-300'
                    : 'bg-zinc-900/70 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
          <span className="px-2 py-1 rounded bg-zinc-900 border border-zinc-800 text-zinc-300">
            Etapas: <strong className="text-orange-300">{season.races.filter((r) => r.status === 'completed').length}/8</strong>
          </span>
          <span className="px-2 py-1 rounded bg-zinc-900 border border-zinc-800 text-emerald-400">
            Grid Vivo: <strong>{livingDrivers.length}/{totalHumans} ({survivalPct}%)</strong>
          </span>
          <span className="px-2 py-1 rounded bg-zinc-900 border border-zinc-800 text-red-400">
            Mortos: <strong>{deadDrivers.length} ({mortalityPct}%)</strong>
          </span>
          <span className="px-2 py-1 rounded bg-zinc-900 border border-purple-500/30 text-purple-300">
            Títulos únicos: <strong>{season.usedTitles.length}</strong>
          </span>
        </div>
      </div>

      {/* PENDING EARNED TITLE UNLOCK BAR */}
      {season.pendingTitleChoices.length > 0 && (
        <div className="px-4 py-2.5 bg-gradient-to-r from-yellow-950/70 via-amber-950/60 to-zinc-950 border-b border-yellow-500/50 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-mono">
              <Crown className="w-4 h-4 text-yellow-400 shrink-0" />
              <span className="text-yellow-300 font-black uppercase">
                TÍTULO ÚNICO MERECIDO ({season.pendingTitleChoices.length}):
              </span>
              <span className="text-white font-bold">
                {season.pendingTitleChoices[0].driverName} ({season.pendingTitleChoices[0].teamCode})
              </span>
              <span className="text-zinc-300">
                — {season.pendingTitleChoices[0].reason} [{season.pendingTitleChoices[0].categoryLabel}]
              </span>
            </div>
            <button
              onClick={onAutoAssignTitles}
              className="px-2.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[10px] font-mono text-zinc-300 cursor-pointer"
            >
              Sortear Todos
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            <span className="text-[10px] font-mono text-yellow-200/80 mr-1">ESCOLHA O EPÍTETO:</span>
            {season.pendingTitleChoices[0].options.map((title) => (
              <button
                key={title}
                onClick={() => onPickTitle(season.pendingTitleChoices[0].driverId, title)}
                className="px-2.5 py-1 rounded bg-yellow-500/20 hover:bg-yellow-400 hover:text-black border border-yellow-400/70 text-yellow-200 font-mono font-bold text-xs cursor-pointer transition-colors"
              >
                &quot;{titleForm(title,season.drivers.find(d=>d.profile.id===season.pendingTitleChoices[0].driverId)?.profile)}&quot;
              </button>
            ))}
          </div>
        </div>
      )}

      {/* MAIN SCROLLABLE CONTENT */}
      <main className="flex-1 overflow-y-auto p-4">
        {/* ================= TAB 1: CALENDAR & NEXT RACE ================= */}
        {tab === 'calendar' && (
          <div className="max-w-6xl mx-auto space-y-4">
            {/* Hero Next Stage OR Final Season Awards */}
            {nextRace ? (
              <div className="p-5 rounded-xl bg-gradient-to-br from-[#16111a] via-[#10131e] to-[#0d161b] border border-orange-500/45 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-mono uppercase tracking-widest text-orange-400 flex items-center gap-2">
                    <Tv className="w-3.5 h-3.5" /> PRÓXIMA TRANSMISSÃO • ETAPA {nextRace.raceNumber} DE {season.config.totalRaces}
                  </div>
                  <h2 className="text-3xl font-black text-white mt-1 tracking-tight">
                    {nextRace.trackName}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs font-mono text-zinc-300">
                    <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-cyan-300">
                      {nextRace.profileTag}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700">
                      {nextRace.laps} voltas
                    </span>
                    <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700">
                      {livingDrivers.length} pilotos prontos no grid
                    </span>
                    <span className="text-zinc-500">Seed #{nextRace.raceSeed}</span>
                  </div>
                </div>

                {simulatingLabel ? (
                  <div className="px-5 py-3 rounded-lg bg-orange-500/20 border border-orange-400 text-orange-200 font-mono text-xs font-bold animate-pulse">
                    ⚡ {simulatingLabel}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={onStartLiveStage}
                      className="px-5 py-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-mono font-black text-xs uppercase flex items-center gap-2 shadow-[0_0_24px_rgba(255,107,0,0.45)] cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" /> Assistir / Jogar 3D ao Vivo
                    </button>
                    <button
                      onClick={onSimulateOneStage}
                      className="px-4 py-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-600 font-mono font-bold text-xs uppercase flex items-center gap-1.5 cursor-pointer"
                    >
                      <Zap className="w-4 h-4 text-yellow-400" /> Simular Etapa
                    </button>
                    <button
                      onClick={onSimulateFullSeason}
                      className="px-4 py-3 rounded-lg bg-cyan-600/25 hover:bg-cyan-600/40 text-cyan-200 border border-cyan-500/60 font-mono font-bold text-xs uppercase flex items-center gap-1.5 cursor-pointer"
                    >
                      <FastForward className="w-4 h-4" /> Simular Temporada Inteira
                    </button>
                  </div>
                )}
              </div>
            ) : (
              season.awards && (
                <div className="p-5 rounded-xl bg-gradient-to-br from-[#1f160c] via-[#13111c] to-[#0f1722] border border-yellow-500/60 shadow-2xl space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-mono uppercase tracking-widest text-yellow-400">
                        {season.endReason === 'extinction'
                          ? `EXTINÇÃO TOTAL NA ETAPA ${season.awards.racesCompleted}/8 — NENHUM HUMANO SOBREVIVEU`
                          : season.endReason === 'last_survivor'
                            ? `ENCERRADA NA ETAPA ${season.awards.racesCompleted}/8 — ÚLTIMO HUMANO DE PÉ`
                            : 'TEMPORADA CONCLUÍDA (8/8 ETAPAS) — MERCADO DE HUMANOS LIBERADO'}
                      </div>
                      <h2 className="text-2xl font-black text-white mt-0.5">
                        PREMIAÇÃO OFICIAL DO MAD EARTH GRAND PRIX
                      </h2>
                    </div>
                    <div className="text-right font-mono text-xs">
                      <div className="text-emerald-400 font-bold">
                        Sobreviventes Finais: {season.awards.survivors}/{season.awards.totalHumans} ({season.awards.survivalRate.toFixed(1)}%)
                      </div>
                      <div className="text-red-400">
                        Mortalidade: {season.awards.deaths}/{season.awards.totalHumans} ({season.awards.mortalityRate.toFixed(1)}%) • Etapas: {season.awards.racesCompleted}/8
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                    <div className="p-3 rounded-lg bg-zinc-950/90 border border-yellow-500/60">
                      <div className="text-[10px] font-mono text-yellow-400 uppercase flex items-center gap-1">
                        <Trophy className="w-3.5 h-3.5" /> Campeão (Vivo)
                      </div>
                      <div className="text-sm font-black text-white mt-1">
                        {season.awards.championshipChampion?.profile.name ?? 'Nenhum sobrevivente'}
                      </div>
                      <div className="text-[11px] font-mono text-zinc-400 mt-0.5">
                        {season.awards.championshipChampion
                          ? `${season.awards.championshipChampion.profile.teamCode} • ${season.awards.championshipChampion.championshipPoints} pts • ${season.awards.championshipChampion.wins}V`
                          : '-'}
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-zinc-950/90 border border-orange-500/50">
                      <div className="text-[10px] font-mono text-orange-400 uppercase flex items-center gap-1">
                        <Crown className="w-3.5 h-3.5" /> Equipe Campeã
                      </div>
                      <div className="text-sm font-black text-white mt-1">
                        {season.awards.teamChampion?.name ?? '-'}
                      </div>
                      <div className="text-[11px] font-mono text-zinc-400 mt-0.5">
                        {season.awards.teamChampion
                          ? `${season.awards.teamChampion.points} pts • ${season.awards.teamChampion.driversLost} humano(s) mortos`
                          : '-'}
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-zinc-950/90 border border-emerald-500/40">
                      <div className="text-[10px] font-mono text-emerald-400 uppercase flex items-center gap-1">
                        <Award className="w-3.5 h-3.5" /> Campeão Esportivo
                      </div>
                      <div className="text-sm font-black text-white mt-1">
                        {season.awards.sportChampion?.profile.name ?? '-'}
                      </div>
                      <div className="text-[11px] font-mono text-zinc-400 mt-0.5">
                        {season.awards.sportChampion
                          ? `${season.awards.sportChampion.wins}V / ${season.awards.sportChampion.podiums}P • ${season.awards.sportChampion.alive ? 'VIVO' : '☠ MEMORIAL'}`
                          : '-'}
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-zinc-950/90 border border-cyan-500/40">
                      <div className="text-[10px] font-mono text-cyan-400 uppercase flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" /> Campeão Audiência
                      </div>
                      <div className="text-sm font-black text-white mt-1">
                        {season.awards.audienceChampion?.profile.name ?? '-'}
                      </div>
                      <div className="text-[11px] font-mono text-cyan-300 mt-0.5">
                        {season.awards.audienceChampion
                          ? `${season.awards.audienceChampion.totalAudience.toLocaleString('pt-BR')}M • ${season.awards.audienceChampion.alive ? 'VIVO' : '☠'}`
                          : '-'}
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-zinc-950/90 border border-red-500/50">
                      <div className="text-[10px] font-mono text-red-400 uppercase flex items-center gap-1">
                        <Skull className="w-3.5 h-3.5" /> Maior Assassino
                      </div>
                      <div className="text-sm font-black text-white mt-1">
                        {season.awards.topKiller?.profile.name ?? '-'}
                      </div>
                      <div className="text-[11px] font-mono text-red-300 mt-0.5">
                        {season.awards.topKiller
                          ? `${season.awards.topKiller.kills} kills (${season.awards.topKiller.famousKills} fam.)`
                          : '-'}
                      </div>
                    </div>
                  </div>
                </div>
              )
            )}

            {/* 8-Stage Calendar Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {season.races.map((r, idx) => {
                const isCurrent = !season.completed && idx === season.currentRaceIndex;
                return (
                  <div
                    key={r.raceNumber}
                    className={`p-3.5 rounded-lg border flex flex-col justify-between ${
                      r.status === 'completed'
                        ? 'bg-zinc-900/80 border-zinc-800'
                        : isCurrent
                          ? 'bg-orange-950/25 border-orange-500/70 shadow-[0_0_20px_rgba(255,107,0,0.15)]'
                          : 'bg-zinc-950/60 border-zinc-800/60 opacity-75'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className={isCurrent ? 'text-orange-400 font-bold' : 'text-zinc-500'}>
                          ETAPA {r.raceNumber}/8
                        </span>
                        <span className="text-zinc-400">{r.laps} voltas</span>
                      </div>
                      <div className="text-sm font-black text-white mt-1">{r.trackName}</div>
                      <div className="text-[10px] font-mono text-cyan-400/90 mt-0.5">{r.profileTag}</div>
                    </div>

                    <div className="mt-3 pt-2 border-t border-zinc-800/80 text-[11px] font-mono">
                      {r.status === 'completed' ? (
                        <div className="space-y-0.5">
                          <div className="text-yellow-300 font-bold truncate">
                            🏆 {r.winnerName} ({r.winnerTeamCode})
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-zinc-400">
                            <span className="text-emerald-400">
                              {r.startedGridSize ?? '?'} → {r.survivors ?? 0} vivos
                            </span>
                            <span className="text-red-400">☠ {r.deaths}</span>
                            {r.dropsSpawned ? <span className="text-cyan-400">🎁</span> : <span className="text-cyan-300">{r.totalAudience}M</span>}
                          </div>
                        </div>
                      ) : r.status === 'cancelled' ? (
                        <span className="text-red-500/80 font-bold">⛔ CANCELADA (grid esgotado)</span>
                      ) : isCurrent ? (
                        <span className="text-orange-300 font-bold">▶ PRÓXIMA ({livingDrivers.length} carros)</span>
                      ) : (
                        <span className="text-zinc-600">Aguardando...</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= TAB 2: DRIVERS & TEAMS STANDINGS ================= */}
        {tab === 'standings' && (
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Drivers Table */}
            <div className="lg:col-span-8 bg-[#0d0f17] border border-zinc-800 rounded-xl overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 bg-zinc-950 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-mono font-bold uppercase text-zinc-200">
                  CAMPEONATO DE PILOTOS ({filteredDrivers.length})
                </div>
                <div className="flex items-center gap-1 text-[10px] font-mono">
                  {(['all', 'alive', 'dead'] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setDriverFilter(f)}
                      className={`px-2 py-1 rounded uppercase cursor-pointer ${
                        driverFilter === f
                          ? 'bg-orange-500 text-black font-bold'
                          : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {f === 'all' ? 'Todos' : f === 'alive' ? 'Vivos' : 'Mortos'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-mono">
                  <thead>
                    <tr className="text-[10px] uppercase text-zinc-500 border-b border-zinc-800 bg-zinc-950/40">
                      <th className="py-2 pl-3 pr-2">#</th>
                      <th className="py-2 pr-2">Eqp</th>
                      <th className="py-2 pr-2">Piloto</th>
                      <th className="py-2 pr-2">Traço / Carro</th>
                      <th className="py-2 pr-2 text-right">Pts</th>
                      <th className="py-2 pr-2 text-right">Kills</th>
                      <th className="py-2 pr-2 text-right">Aud</th>
                      <th className="py-2 pr-2 text-right">V/P</th>
                      <th className="py-2 pr-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/50">
                    {filteredDrivers.map((d, idx) => {
                      const col = badgeColor(d.profile.teamCode, d.profile.primaryColor, d.profile.accentColor);
                      const isInspected = inspectedDriver?.profile.id === d.profile.id;
                      return (
                        <tr
                          key={d.profile.id}
                          onClick={() => setInspectedDriverId(d.profile.id)}
                          className={`cursor-pointer transition-colors ${
                            isInspected
                              ? 'bg-cyan-500/15'
                              : d.alive
                                ? 'hover:bg-zinc-900/70'
                                : 'bg-red-950/15 text-zinc-500 hover:bg-red-950/25'
                          }`}
                        >
                          <td className="py-2 pl-3 pr-2 text-zinc-400 font-bold">{String(idx + 1).padStart(2, '0')}</td>
                          <td className="py-2 pr-2">
                            <span
                              className="px-1.5 py-0.5 rounded text-[10px] font-bold"
                              style={{ backgroundColor: `${col}22`, color: col, border: `1px solid ${col}66` }}
                            >
                              {d.profile.teamCode}
                            </span>
                          </td>
                          <td className="py-2 pr-2 font-sans font-semibold text-zinc-100">
                            <div className="flex items-center gap-1.5">
                              <span>{d.profile.name}</span>
                              {d.profile.earnedTitle && (
                                <span className="text-[9px] font-mono px-1 rounded bg-yellow-500/20 text-yellow-300 border border-yellow-500/40">
                                  LENDA
                                </span>
                              )}
                              {d.originalStarter && (
                                <span className="text-[9px] font-mono text-zinc-500" title="Original da Corrida 1">
                                  C1
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 pr-2 text-[11px] text-zinc-400">
                            <span className="text-orange-300">{d.profile.trait}</span>
                            {d.profile.temporaryTrait && (
                              <span className="text-purple-300"> +{d.profile.temporaryTrait}</span>
                            )}{' '}
                            • {getArchetypeLabel(d.profile.archetype)}
                          </td>
                          <td className="py-2 pr-2 text-right font-black text-yellow-300">{d.championshipPoints}</td>
                          <td className="py-2 pr-2 text-right font-bold text-red-400">{d.kills}</td>
                          <td className="py-2 pr-2 text-right text-cyan-300">{d.totalAudience}M</td>
                          <td className="py-2 pr-2 text-right text-zinc-300">
                            {d.wins}/{d.podiums}
                          </td>
                          <td className="py-2 pr-3 text-right">
                            {d.alive ? (
                              <span className="text-emerald-400 font-bold">VIVO ({d.races}c)</span>
                            ) : (
                              <span className="text-red-400">☠ E{d.deathRace}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Right Column: Team Championship + Selected Driver Dossier */}
            <div className="lg:col-span-4 space-y-4">
              {/* Teams Table */}
              <div className="bg-[#0d0f17] border border-zinc-800 rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-zinc-950 border-b border-zinc-800 text-xs font-mono font-bold uppercase text-orange-300">
                  CAMPEONATO DE EQUIPES ALIENÍGENAS
                </div>
                <div className="divide-y divide-zinc-800/60 text-xs font-mono">
                  {sortedTeams.map((t, idx) => {
                    const col = badgeColor(t.code, t.primaryColor, t.accentColor);
                    return (
                      <div key={t.teamId} className="px-3.5 py-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-4 text-zinc-500 font-bold">{idx + 1}</span>
                          <span className="w-1.5 h-6 rounded-full" style={{ backgroundColor: col }} />
                          <div className="min-w-0">
                            <div className="font-sans font-bold text-zinc-100 truncate">
                              {t.hudName}{' '}
                              <span className="text-[10px] font-mono text-zinc-500">
                                (Nv.{t.level} • {t.carSlots}x)
                              </span>
                            </div>
                            <div className="text-[10px] text-zinc-400">
                              Fama {t.teamFame} • ☠ {t.driversLost} humano(s) perdidos
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-black text-yellow-300">{t.points} pts</div>
                          <div className="text-[10px] text-red-400">{t.kills} kills</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Inspected Driver Career Dossier */}
              {inspectedDriver && (
                <div className="bg-[#0d0f17] border border-cyan-500/35 rounded-xl p-4 space-y-3">
                  <div>
                    <div className="text-[10px] font-mono uppercase text-cyan-400">DOSSIÊ DO HUMANO</div>
                    <h3 className="text-base font-black text-white mt-0.5">
                      {inspectedDriver.profile.name}
                    </h3>
                    <div className="text-xs font-mono text-zinc-400">
                      {inspectedDriver.profile.teamName} • {inspectedDriver.profile.trait} ({inspectedDriver.profile.rarity})
                      {inspectedDriver.profile.temporaryTrait
                        ? ` + ${inspectedDriver.profile.temporaryTrait} (${inspectedDriver.profile.temporaryTraitRaces}c)`
                        : ''}
                    </div>
                  </div>

                  {inspectedDriver.profile.perks.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {inspectedDriver.profile.perks.map((p) => (
                        <span
                          key={p}
                          className="px-2 py-0.5 rounded bg-yellow-500/20 border border-yellow-500/40 text-yellow-300 font-mono text-[10px]"
                        >
                          ★ {p}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px] bg-zinc-950 p-2.5 rounded border border-zinc-800">
                    <div>VEL <strong className="text-white">{getEffectiveSkill(inspectedDriver.profile, 'velocidade')}</strong></div>
                    <div>CUR <strong className="text-white">{getEffectiveSkill(inspectedDriver.profile, 'curvas')}</strong></div>
                    <div>PRE <strong className="text-white">{getEffectiveSkill(inspectedDriver.profile, 'precisao')}</strong></div>
                    <div>ATK <strong className="text-red-300">{getEffectiveSkill(inspectedDriver.profile, 'ataque')}</strong></div>
                    <div>SOB <strong className="text-emerald-300">{getEffectiveSkill(inspectedDriver.profile, 'sobrevivencia')}</strong></div>
                    <div>EST <strong className="text-white">{getEffectiveSkill(inspectedDriver.profile, 'estamina')}</strong></div>
                    <div>CAR <strong className="text-purple-300">{getEffectiveSkill(inspectedDriver.profile, 'carisma')}</strong></div>
                    <div>SOR* <strong className="text-yellow-300">{getEffectiveSkill(inspectedDriver.profile, 'sorte')}</strong></div>
                    <div>FAM <strong className="text-cyan-300">{inspectedDriver.profile.skills.fama}</strong></div>
                  </div>

                  <div className="space-y-1 max-h-40 overflow-y-auto text-[11px] font-mono text-zinc-300">
                    {inspectedDriver.history.map((line, i) => (
                      <div key={i} className="px-2 py-1 rounded bg-zinc-900/70 border-l-2 border-zinc-700">
                        {line}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= TAB 3: MEMORIAL OF THE DEAD ================= */}
        {tab === 'memorial' && (
          <div className="max-w-6xl mx-auto">
            {deadDrivers.length === 0 ? (
              <div className="p-10 text-center rounded-xl bg-zinc-950 border border-zinc-800 font-mono text-sm text-zinc-500">
                Nenhum humano morreu ainda nesta temporada. Inicie ou simule uma etapa!
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {[...deadDrivers]
                  .sort((a, b) => b.totalAudience - a.totalAudience)
                  .map((d) => (
                    <div
                      key={d.profile.id}
                      className={`p-4 rounded-xl bg-[#120d10] border ${
                        d.profile.earnedTitle ? 'border-yellow-500/60' : 'border-red-900/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[10px] font-mono text-red-400 uppercase">
                            ☠ MORTO NA ETAPA {d.deathRace} • {d.profile.teamCode}
                          </div>
                          <h3 className="text-base font-black text-white mt-0.5">{d.profile.name}</h3>
                          <div className="text-[11px] font-mono text-zinc-400">
                            {d.profile.trait} • {getArchetypeLabel(d.profile.archetype)}
                          </div>
                        </div>
                        <Skull className="w-5 h-5 text-red-500/70 shrink-0" />
                      </div>
                      <div className="mt-2.5 text-xs font-mono text-red-300/90 bg-red-950/35 px-2.5 py-1.5 rounded border border-red-900/40">
                        Causa: {d.deathCause ?? 'Combate na pista'}
                      </div>
                      <div className="mt-2.5 flex items-center justify-between text-[11px] font-mono text-zinc-400">
                        <span>{d.races} corrida(s) • {d.wins}V</span>
                        <span className="text-red-400 font-bold">{d.kills} kills</span>
                        <span className="text-cyan-300 font-bold">{d.totalAudience}M aud.</span>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 4: BATCH CALIBRATION LAB ================= */}
        {tab === 'lab' && (
          <div className="max-w-4xl mx-auto space-y-4">
            <div className="p-5 rounded-xl bg-[#0d0f17] border border-cyan-500/40 space-y-4">
              <div>
                <div className="text-xs font-mono uppercase text-cyan-400 flex items-center gap-1.5">
                  <FlaskConical className="w-4 h-4" /> LABORATÓRIO DE CALIBRAÇÃO DE TEMPORADAS (FÍSICA REAL)
                </div>
                <p className="text-xs text-zinc-400 mt-1">
                  Simula temporadas completas de 8 etapas nos 4 circuitos usando exatamente a mesma física 2D e combate do jogo para medir sobrevivência, letalidade, arquétipos e grids maiores (12 a 24 carros).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
                <label className="flex items-center gap-2">
                  <span className="text-zinc-400">Grid:</span>
                  <select
                    value={labGrid}
                    onChange={(e) => setLabGrid(Number(e.target.value))}
                    className="px-2.5 py-1.5 rounded bg-zinc-900 border border-zinc-700 text-zinc-100"
                  >
                    {GRID_CHOICES.map((g) => (
                      <option key={g} value={g}>
                        {g} carros
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex items-center gap-2">
                  <span className="text-zinc-400">Voltas:</span>
                  <select
                    value={labLaps}
                    onChange={(e) => setLabLaps(Number(e.target.value))}
                    className="px-2.5 py-1.5 rounded bg-zinc-900 border border-zinc-700 text-zinc-100"
                  >
                    {LAP_CHOICES.map((l) => (
                      <option key={l} value={l}>
                        {l} voltas/etapa
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex items-center gap-2">
                  <span className="text-zinc-400">Temporadas:</span>
                  <select
                    value={labSeasons}
                    onChange={(e) => setLabSeasons(Number(e.target.value))}
                    className="px-2.5 py-1.5 rounded bg-zinc-900 border border-zinc-700 text-zinc-100"
                  >
                    {[1, 3, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} temporada(s) ({n * 8} corridas)
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  onClick={handleRunLab}
                  disabled={labRunning}
                  className="px-4 py-2 rounded bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-black font-black uppercase cursor-pointer"
                >
                  {labRunning ? 'Simulando...' : 'Rodar Experimento'}
                </button>
              </div>

              {labProgress && (
                <div className="px-3 py-2 rounded bg-cyan-950/40 border border-cyan-500/40 font-mono text-xs text-cyan-200 animate-pulse">
                  ⚙️ {labProgress}
                </div>
              )}
            </div>

            {labResult && (
              <div className="p-5 rounded-xl bg-[#0d0f17] border border-zinc-800 space-y-4 font-mono text-xs">
                <div className="text-sm font-black text-white">
                  RESULTADO MÉDIO ({labResult.seasonsRun} temporada(s) • Grid {labResult.gridSize} • {labResult.lapsPerRace}V)
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="p-3 rounded bg-zinc-950 border border-zinc-800">
                    <div className="text-[10px] text-zinc-500 uppercase">Chegaram à Etapa 8</div>
                    <div className="text-xl font-black text-emerald-400 mt-1">
                      {labResult.reachedFinalePct.toFixed(0)}%{' '}
                      <span className="text-xs font-normal text-zinc-400">
                        ({labResult.avgRacesCompleted.toFixed(1)}/8 etapas)
                      </span>
                    </div>
                  </div>
                  <div className="p-3 rounded bg-zinc-950 border border-zinc-800">
                    <div className="text-[10px] text-zinc-500 uppercase">Grid na Etapa 8 / Fim</div>
                    <div className="text-xl font-black text-yellow-300 mt-1">
                      {labResult.avgFinaleGrid.toFixed(1)} → {labResult.avgFinalSurvivors.toFixed(1)}{' '}
                      <span className="text-xs font-normal text-zinc-400">vivos</span>
                    </div>
                  </div>
                  <div className="p-3 rounded bg-zinc-950 border border-zinc-800">
                    <div className="text-[10px] text-zinc-500 uppercase">Mortalidade Total</div>
                    <div className="text-xl font-black text-red-400 mt-1">
                      {labResult.avgDeaths.toFixed(1)}/{labResult.gridSize}{' '}
                      <span className="text-xs font-normal">({labResult.avgMortalityPct.toFixed(1)}%)</span>
                    </div>
                  </div>
                  <div className="p-3 rounded bg-zinc-950 border border-zinc-800">
                    <div className="text-[10px] text-zinc-500 uppercase">Sponsor Drops / Temp.</div>
                    <div className="text-xl font-black text-cyan-300 mt-1">
                      {labResult.avgDropsPerSeason.toFixed(1)} / temp.
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-3 rounded bg-zinc-950 border border-zinc-800 space-y-1.5">
                    <div className="text-[10px] text-zinc-400 uppercase font-bold">Causas de Morte</div>
                    <div>🔫 Metralhadora: <strong className="text-yellow-300">{labResult.causes.gun.toFixed(1)}%</strong></div>
                    <div>🚀 Míssil: <strong className="text-red-400">{labResult.causes.missile.toFixed(1)}%</strong></div>
                    <div>💣 Mina (c/ área): <strong className="text-orange-400">{labResult.causes.mine.toFixed(1)}%</strong></div>
                    <div>💥 Destroço/Muro: <strong className="text-zinc-300">{labResult.causes.wreck.toFixed(1)}%</strong></div>
                  </div>

                  <div className="p-3 rounded bg-zinc-950 border border-zinc-800 space-y-1.5">
                    <div className="text-[10px] text-zinc-400 uppercase font-bold">Sobrevivência por Carro</div>
                    <div>Padrão: <strong className="text-emerald-300">{labResult.archSurvPct.standard.toFixed(0)}%</strong></div>
                    <div>Interceptor: <strong className="text-amber-300">{labResult.archSurvPct.interceptor.toFixed(0)}%</strong></div>
                    <div>Tanque: <strong className="text-cyan-300">{labResult.archSurvPct.tank.toFixed(0)}%</strong></div>
                    <div>Showcar: <strong className="text-purple-300">{labResult.archSurvPct.showcar.toFixed(0)}%</strong></div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
