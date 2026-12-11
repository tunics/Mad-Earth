import React, { useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bed,
  Briefcase,
  Crown,
  Download,
  Eye,
  FastForward,
  Flag,
  HelpCircle,
  Home,
  Lock,
  Music,
  Newspaper,
  Play,
  Receipt,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  BALANCE_CONFIG,
  type ConsumableSpec,
  type FacilityKey,
  type RationLevelId,
  type UpgradeKey,
} from '../../sim/balanceConfig';
import { CAR_ARCHETYPES } from '../../sim/data';
import {
  SPONSOR_BRANDS,
  evaluateSponsorContractGoal,
  getSponsorBrandById,
  getSponsorClauseById,
} from '../../sim/sponsors';
import { NPC_ALIENS } from '../../sim/aliensData';
import { getEffectiveTeamDoctrine } from '../../sim/aiDoctrines';
import {
  canPlayerSignSponsorBrand,
  computeBetOddsForGrid,
  computeCashflowForecast,
  getCarRepairCost,
  getEffectiveSponsorSigningBonus,
  getFacilityDowngradeCost,
  getHousingDowngradeCost,
  getMalnutritionMeta,
  getMechanicTier,
  getPlayerTeam,
  getTeamChiefMechanic,
  getTeamHumans,
  getTeamHumanSlotLimit,
  sortCareerHumansBySeason,
  sortCareerTeamsBySeason,
} from '../../sim/careerEngine';
import type { CareerState, HumanRole, WorldHumanRecord } from '../../sim/careerTypes';
import type { CarArchetypeId, TrainableSkillKey } from '../../sim/types';
import { exportCareerJson } from '../../sim/saveStorage';
import { MUSIC_TRACKS, musicEngine, type MusicTrackId } from '../../audio/musicEngine';
import { AlienPortrait } from '../AlienPortrait';
import { HumanPortrait } from '../HumanPortrait';
import { FinanceLedgerModal } from './FinanceLedgerModal';
import { HumanDossierModal } from './HumanDossierModal';
import { OpeningAndMarketView } from './OpeningAndMarketView';
import { PostRaceCareerView } from './PostRaceCareerView';
import { SeasonSummaryModal } from './SeasonSummaryModal';
import { SeasonTransitionView } from './SeasonTransitionView';

interface CareerHubProps {
  career: CareerState;
  simulatingLabel: string | null;
  onStartLiveStage: () => void;
  onSimulateStage: () => void;
  onSimulateRestOfSeason: () => void;
  onBid: (increment: number) => void;
  onTickAiAuction: () => { didBid: boolean; allAiPassed: boolean };
  onCloseAuctionLot: () => void;
  onFastForwardAuctionLot: () => void;
  onStartPlayerAuction: (humanId: string, askMultiplier: 0.8 | 1.0 | 1.2) => void;
  onAdvanceAuctionStage: () => void;
  onSkipAuction: () => void;
  onBuyHuman: (humanId: string) => void;
  onSellHuman: (humanId: string) => void;
  onBuyCar: (archetype: CarArchetypeId) => void;
  onSellCar: (carId: string) => void;
  onUnlockSecondSlot: () => void;
  onBuyUpgrade: (carId: string, key: UpgradeKey) => void;
  onRepairCar: (carId: string, targetHp?: number) => void;
  onAssignRole: (humanId: string, role: HumanRole, carId: string | null) => void;
  onUpgradeHousing: () => void;
  onDowngradeHousing: () => void;
  onUpgradeFacility: (key: FacilityKey) => void;
  onDowngradeFacility: (key: FacilityKey) => void;
  onSetRation: (level: RationLevelId) => void;
  onBuyConsumable: (humanId: string, cid: ConsumableSpec['id']) => void;
  onSignSponsor: (brandId: string) => void;
  onCancelSponsor: () => void;
  onSelectClause: (clauseId: string) => void;
  onPlaceBet: (racerId: string, betKind: 'win' | 'podium', stake: number) => void;
  onClearBet: () => void;
  onBidFranchise: () => void;
  onPassFranchise: () => void;
  onAdvanceSeasonTransition: () => void;
  onSurrenderMafia: () => void;
  onFinalizeSeasonStart: () => void;
  onAllocateXp: (humanId: string, skill: TrainableSkillKey) => void;
  onPickTitle: (humanId: string, title: string) => void;
  onProceedPostRace: () => void;
  onBackToTitle: () => void;
}

type InSeasonTab = 'race' | 'workshop' | 'hq' | 'universe' | 'spy';
type WorldFilter = 'all' | 'alive' | 'ex_mine' | 'rivals' | 'memorial';

const SKIP_DAMAGE_WARN_KEY = 'mad_earth_skip_damage_warn_v1';

const ALL_UPGRADES: UpgradeKey[] = [
  'bullets',
  'armor',
  'style',
  'engine',
  'chassis',
  'ordnance',
  'ergonomics',
];

export const CareerHub: React.FC<CareerHubProps> = (props) => {
  const { career, simulatingLabel } = props;
  const [tab, setTab] = useState<InSeasonTab>('race');
  const [worldFilter, setWorldFilter] = useState<WorldFilter>('all');
  const [inspectedWorldHumanId, setInspectedWorldHumanId] = useState<string | null>(null);
  const [spyTeamId, setSpyTeamId] = useState<string>(
    career.teams.find((t) => !t.isPlayer)?.teamId ?? career.teams[0].teamId
  );
  const [showRulesHelp, setShowRulesHelp] = useState<boolean>(false);
  const [repairSliders, setRepairSliders] = useState<Record<string, number>>({});
  const [damageWarnPending, setDamageWarnPending] = useState<'live' | 'sim' | null>(null);
  const [dontShowDamageWarnAgain, setDontShowDamageWarnAgain] = useState<boolean>(false);
  const [betRacerId, setBetRacerId] = useState<string>('');
  const [betKind, setBetKind] = useState<'win' | 'podium'>('podium');
  const [betStake, setBetStake] = useState<number>(250);
  const [dossierHumanId, setDossierHumanId] = useState<string | null>(null);
  const [showFinanceLedger, setShowFinanceLedger] = useState<boolean>(false);
  const [dismissedSummarySeason, setDismissedSummarySeason] = useState<number | null>(null);
  const [musicOn, setMusicOn] = useState<boolean>(musicEngine.isPlaying());
  const [trackId, setTrackId] = useState<MusicTrackId>(musicEngine.getTrackId());

  const player = getPlayerTeam(career);
  const cashForecast = computeCashflowForecast(career);
  const playerAlien = career.aliens[player.ownerAlienId];
  const myHumans = getTeamHumans(career, player.teamId, true);
  const humanSlotLimit = getTeamHumanSlotLimit(player);
  const mech = getTeamChiefMechanic(career, player.teamId);
  const nextRace = !career.seasonCompleted ? career.races[career.currentRaceIndex] : null;

  const readyPlayerDrivers = myHumans.filter(
    (h) =>
      (h.role === 'driver' || h.role === 'driver_mechanic') &&
      player.cars.some((c) => c.id === h.assignedCarId && !c.needsRebuild)
  );

  // Cars about to race that are damaged below their repairable cap!
  const damagedStartingCars = readyPlayerDrivers
    .map((h) => player.cars.find((c) => c.id === h.assignedCarId))
    .filter((c): c is NonNullable<typeof c> => {
      if (!c) return false;
      const rep = getCarRepairCost(c, mech.isDualRole, mech.repairDiscount);
      return c.currentHp < rep.maxTargetHp && c.currentHp / Math.max(1, c.maxHp) < 0.96;
    });

  const requestStartStage = (kind: 'live' | 'sim') => {
    let skipWarn = false;
    try {
      skipWarn = localStorage.getItem(SKIP_DAMAGE_WARN_KEY) === '1';
    } catch {
      skipWarn = false;
    }
    if (career.hqUnlocked && damagedStartingCars.length > 0 && !skipWarn) {
      setDamageWarnPending(kind);
      return;
    }
    if (kind === 'live') {
      musicEngine.playMenuConfirm();
      props.onStartLiveStage();
    } else {
      musicEngine.playMenuBlip();
      props.onSimulateStage();
    }
  };

  const confirmDamagedLaunch = () => {
    if (dontShowDamageWarnAgain) {
      try {
        localStorage.setItem(SKIP_DAMAGE_WARN_KEY, '1');
      } catch {
        // ignore
      }
    }
    const action = damageWarnPending;
    setDamageWarnPending(null);
    if (action === 'live') {
      musicEngine.playMenuConfirm();
      props.onStartLiveStage();
    } else if (action === 'sim') {
      musicEngine.playMenuBlip();
      props.onSimulateStage();
    }
  };

  const handleExportSave = () => {
    const json = exportCareerJson(career);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mad-earth-${player.code.toLowerCase()}-T${career.seasonNumber}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCycleMusic = () => {
    musicEngine.playMenuBlip();
    musicEngine.nextTrack();
    setTrackId(musicEngine.getTrackId());
    if (!musicEngine.isPlaying()) {
      void musicEngine.play(musicEngine.getTrackId());
      setMusicOn(true);
    }
  };

  const handleToggleMusic = () => {
    if (musicEngine.isPlaying()) {
      musicEngine.stop();
      setMusicOn(false);
    } else {
      void musicEngine.play(trackId);
      setMusicOn(true);
    }
  };

  const currentTrackMeta = MUSIC_TRACKS.find((t) => t.id === trackId) ?? MUSIC_TRACKS[0];

  // Filter eternal human registry
  const allWorldHumans = Object.values(career.worldHumans);
  const filteredWorldHumans = allWorldHumans
    .filter((h) => {
      if (worldFilter === 'alive') return h.alive;
      if (worldFilter === 'ex_mine') return h.exPlayerDriver;
      if (worldFilter === 'rivals') return h.killedPlayerDrivers.length > 0;
      if (worldFilter === 'memorial') return !h.alive;
      return true;
    })
    .sort((a, b) => b.totalAudience - a.totalAudience || b.pp - a.pp);

  const inspectedWorldHuman: WorldHumanRecord | null =
    (inspectedWorldHumanId ? career.worldHumans[inspectedWorldHumanId] : null) ??
    filteredWorldHumans[0] ??
    null;

  return (
    <div className="w-screen h-screen bg-[#090a0f] text-zinc-100 flex flex-col overflow-hidden">
      {/* PERSISTENT CAREER HEADER */}
      <header className="px-4 py-2.5 bg-[#0d0f17] border-b border-orange-500/35 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <AlienPortrait
            seed={playerAlien?.portraitSeed ?? 101}
            skinColor={playerAlien?.skinColor}
            accentColor={player.accentColor}
            size={42}
          />
          <div>
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: player.primaryColor, border: `1px solid ${player.accentColor}` }}
              />
              <span className="text-sm font-black text-white tracking-wide">
                {player.name} ({player.code})
              </span>
              <span className="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[10px] font-mono text-orange-300">
                TEMPORADA {career.seasonNumber}
              </span>
            </div>
            <div className="text-[10px] font-mono text-zinc-400">
              Nível {player.level} • {player.allTimeChampionships} título(s) • Save automático ativo
            </div>
          </div>
        </div>

        {/* KPIs + Audio + Save */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <button
            onClick={() => {
              musicEngine.playMenuBlip();
              setShowFinanceLedger(true);
            }}
            title="Clique para abrir Extrato & Previsão de Fluxo de Caixa (Conservador vs. Patrocínio)"
            className={`px-3 py-1.5 rounded-lg border font-black flex items-center gap-2 transition-all cursor-pointer ${
              player.cash >= 0
                ? 'bg-emerald-950/45 hover:bg-emerald-900/50 border-emerald-500/55 hover:border-emerald-400 text-emerald-300'
                : 'bg-red-950/55 hover:bg-red-900/55 border-red-500/70 hover:border-red-400 text-red-300'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                cashForecast.status === 'green'
                  ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]'
                  : cashForecast.status === 'yellow'
                    ? 'bg-amber-400 shadow-[0_0_6px_#fbbf24]'
                    : 'bg-red-500 animate-pulse shadow-[0_0_6px_#ef4444]'
              }`}
            />
            <span>
              {player.cash < 0 ? '-' : ''}₵{Math.abs(player.cash).toLocaleString('pt-BR')}
            </span>
            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-black/40 border border-white/15 text-zinc-200 flex items-center gap-1">
              <Receipt className="w-3 h-3 text-emerald-300" /> Extrato
            </span>
          </button>

          <div className="px-2.5 py-1.5 rounded-lg bg-cyan-950/35 border border-cyan-500/40 text-cyan-300 font-bold">
            FAMA {player.fame}
          </div>

          <button
            onClick={handleCycleMusic}
            className="px-2.5 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[11px] text-zinc-300 flex items-center gap-1 cursor-pointer"
            title="Trocar faixa (Heavy Metal 80s / Blues / Stoner Doom)"
          >
            <Music className="w-3.5 h-3.5 text-orange-400" /> {currentTrackMeta.genre}
          </button>

          <button
            onClick={handleToggleMusic}
            className="p-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 cursor-pointer"
          >
            {musicOn ? <Volume2 className="w-3.5 h-3.5 text-orange-400" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={handleExportSave}
            className="px-2.5 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 flex items-center gap-1 cursor-pointer"
            title="Exportar save em .json"
          >
            <Download className="w-3.5 h-3.5 text-yellow-400" /> JSON
          </button>

          <button
            onClick={() => {
              musicEngine.playMenuBlip();
              props.onBackToTitle();
            }}
            className="px-2.5 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 flex items-center gap-1 cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" /> Menu
          </button>
        </div>
      </header>

      {/* IN-SEASON TAB BAR (only during pre_race) */}
      {career.phase === 'pre_race' && (
        <div className="px-4 py-2 bg-[#0b0c12] border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 shrink-0 font-mono text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'race', label: `Próxima Etapa (E${(nextRace?.raceNumber ?? 8)}/8)`, icon: Flag, locked: false },
                { id: 'workshop', label: 'Sede: Oficina', icon: Wrench, locked: !career.hqUnlocked },
                { id: 'hq', label: 'Sede: Alojamento & Escritório', icon: Briefcase, locked: !career.hqUnlocked },
                { id: 'universe', label: `Tabela & Arquivo (${allWorldHumans.length})`, icon: Users, locked: false },
                { id: 'spy', label: 'Espionagem (Rivais)', icon: Eye, locked: false },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    if (item.locked) return;
                    musicEngine.playMenuBlip();
                    setTab(item.id);
                  }}
                  disabled={item.locked}
                  className={`px-3 py-1.5 rounded flex items-center gap-1.5 font-bold uppercase text-[11px] border cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    tab === item.id
                      ? 'bg-orange-500/20 border-orange-500 text-orange-300'
                      : 'bg-zinc-900/70 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {item.locked ? <Lock className="w-3.5 h-3.5" /> : <Icon className="w-3.5 h-3.5" />}
                  {item.label}
                </button>
              );
            })}
          </div>

          {!career.hqUnlocked && (
            <span className="text-[11px] text-amber-300/90">
              🔒 A Sede (Oficina, Alojamento & Escritório) desbloqueia logo após a 1ª corrida!
            </span>
          )}
        </div>
      )}

      {/* MAIN BODY */}
      <main className="flex-1 overflow-y-auto p-4">
        {/* === CINEMATIC SEASON TRANSITION (TIME PASSAGE T{X} -> T{X+1}) === */}
        {career.phase === 'season_transition' && (
          <SeasonTransitionView
            career={career}
            onPickTitle={props.onPickTitle}
            onOpenSeasonSummary={() => setDismissedSummarySeason(null)}
            onContinueToOffseason={props.onAdvanceSeasonTransition}
          />
        )}

        {/* === OPENING SETUP OR OFFSEASON === */}
        {(career.phase === 'opening_setup' || career.phase === 'offseason') && (
          <OpeningAndMarketView
            career={career}
            onBid={props.onBid}
            onTickAiAuction={props.onTickAiAuction}
            onCloseAuctionLot={props.onCloseAuctionLot}
            onFastForwardAuctionLot={props.onFastForwardAuctionLot}
            onStartPlayerAuction={props.onStartPlayerAuction}
            onAdvanceAuctionStage={props.onAdvanceAuctionStage}
            onSkipAuction={props.onSkipAuction}
            onBuyHuman={props.onBuyHuman}
            onSellHuman={props.onSellHuman}
            onBuyCar={props.onBuyCar}
            onSellCar={props.onSellCar}
            onUnlockSecondSlot={props.onUnlockSecondSlot}
            onBuyUpgrade={props.onBuyUpgrade}
            onRepairCar={props.onRepairCar}
            onAssignRole={props.onAssignRole}
            onUpgradeHousing={props.onUpgradeHousing}
            onDowngradeHousing={props.onDowngradeHousing}
            onUpgradeFacility={props.onUpgradeFacility}
            onDowngradeFacility={props.onDowngradeFacility}
            onSetRation={props.onSetRation}
            onSignSponsor={props.onSignSponsor}
            onCancelSponsor={props.onCancelSponsor}
            onBidFranchise={props.onBidFranchise}
            onPassFranchise={props.onPassFranchise}
            onSurrenderMafia={props.onSurrenderMafia}
            onInspectHuman={(id) => setDossierHumanId(id)}
            onOpenSeasonSummary={() => setDismissedSummarySeason(null)}
            onFinalizeSeasonStart={props.onFinalizeSeasonStart}
          />
        )}

        {/* === POST-RACE === */}
        {career.phase === 'post_race' && (
          <PostRaceCareerView
            career={career}
            onAllocateXp={props.onAllocateXp}
            onPickTitle={props.onPickTitle}
            onInspectHuman={(id) => setDossierHumanId(id)}
            onProceed={props.onProceedPostRace}
          />
        )}

        {/* === GAME OVER — ALIEN MAFIA LOAN SHARK COLLECTION === */}
        {career.phase === 'game_over' && (
          <div className="max-w-2xl mx-auto my-8 p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#1e090f] via-[#130a12] to-[#0a090d] border-2 border-red-600/80 text-center space-y-5 font-mono shadow-[0_0_55px_rgba(220,38,38,0.28)]">
            <div className="flex flex-col items-center gap-3">
              <AlienPortrait
                seed={NPC_ALIENS.mafiaBoss.portraitSeed}
                skinColor={NPC_ALIENS.mafiaBoss.skinColor}
                accentColor={NPC_ALIENS.mafiaBoss.accentColor}
                mood="furious"
                mafiaHat
                size={112}
              />
              <div className="px-3 py-1 rounded-full bg-red-600/25 border border-red-500 text-[10px] font-black uppercase tracking-widest text-red-300">
                🎩 {NPC_ALIENS.mafiaBoss.name} — {NPC_ALIENS.mafiaBoss.title}
              </div>
            </div>

            <h2 className="text-2xl sm:text-3xl font-black text-white leading-tight">
              {career.gameOverReason === 'mafia_debt'
                ? `OS AGIOTAS VIERAM TE BUSCAR — ${player.name} FOI PRO ESPAÇO!`
                : `FALÊNCIA TOTAL — ${player.name} TEVE A GARAGEM TOMADA!`}
            </h2>

            <div className="p-4 rounded-xl bg-black/55 border border-red-500/40 text-xs text-red-100 italic leading-relaxed">
              &quot;{NPC_ALIENS.mafiaBoss.lines[2]}&quot;
            </div>

            <p className="text-xs text-zinc-300 leading-relaxed">
              {career.gameOverReason === 'mafia_debt'
                ? `Sua dívida com o Sindicato Agiota atingiu ${player.cash < 0 ? '-' : ''}₵${Math.abs(player.cash).toLocaleString('pt-BR')} (estourando o teto fatal de -₵${Math.abs(BALANCE_CONFIG.economy.bankruptcyDebtLimit).toLocaleString('pt-BR')}). Dois capangas tentaculares de terno risca-de-giz apareceram com um pé-de-cabra a plasma e levaram você para "renegociar" num asteroide sem oxigênio.`
                : `Você encerrou a Pós-Temporada sem recursos para colocar ao menos 1 humano vivo e 1 carro pronto na Temporada ${career.seasonNumber}. A Família Zorgone confiscou suas chaves, vendeu sua sucata e passou o ponto adiante.`}
            </p>

            <div className="grid grid-cols-3 gap-3 text-xs pt-2">
              <div className="p-3 rounded bg-zinc-950 border border-zinc-800">
                <div className="text-zinc-500">TEMPORADAS</div>
                <div className="text-xl font-black text-white">{career.seasonNumber - 1}</div>
              </div>
              <div className="p-3 rounded bg-zinc-950 border border-zinc-800">
                <div className="text-zinc-500">VITÓRIAS</div>
                <div className="text-xl font-black text-yellow-300">{player.allTimeWins}</div>
              </div>
              <div className="p-3 rounded bg-zinc-950 border border-zinc-800">
                <div className="text-zinc-500">HUMANOS MORTOS</div>
                <div className="text-xl font-black text-red-400">{player.allTimeDriversLost}</div>
              </div>
            </div>
            <button
              onClick={props.onBackToTitle}
              className="px-6 py-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-black uppercase text-xs cursor-pointer"
            >
              VOLTAR À TELA INICIAL
            </button>
          </div>
        )}

        {/* === IN-SEASON: TAB 1 — NEXT STAGE & ROGUELIKE CLAUSES === */}
        {career.phase === 'pre_race' && tab === 'race' && nextRace && (
          <div className="max-w-6xl mx-auto space-y-4 font-mono">
            {/* Hero Next Race */}
            <div className="p-5 rounded-xl bg-gradient-to-br from-[#16111a] via-[#10131e] to-[#0d161b] border border-orange-500/45 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
              <div>
                <div className="text-xs uppercase tracking-widest text-orange-400">
                  TEMPORADA {career.seasonNumber} • ETAPA {nextRace.raceNumber} DE {career.totalRacesPerSeason}
                </div>
                <h2 className="text-3xl font-black text-white mt-1">{nextRace.trackName}</h2>
                <div className="flex flex-wrap gap-2 mt-2 text-xs text-zinc-300">
                  <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-cyan-300">
                    {nextRace.profileTag}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700">
                    {nextRace.laps} voltas
                  </span>
                  <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-emerald-300">
                    Seus carros prontos: {readyPlayerDrivers.length}
                  </span>
                </div>
              </div>

              {simulatingLabel ? (
                <div className="px-5 py-3 rounded-lg bg-orange-500/20 border border-orange-400 text-orange-200 text-xs font-bold animate-pulse">
                  ⚡ {simulatingLabel}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => requestStartStage('live')}
                    className="px-5 py-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-black text-xs uppercase flex items-center gap-2 shadow-[0_0_24px_rgba(255,107,0,0.45)] cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" /> Assistir / Jogar 3D ao Vivo
                  </button>
                  <button
                    onClick={() => requestStartStage('sim')}
                    className="px-4 py-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-600 font-bold text-xs uppercase flex items-center gap-1.5 cursor-pointer"
                  >
                    <Zap className="w-4 h-4 text-yellow-400" /> Simular Etapa
                  </button>
                  <button
                    onClick={() => setShowRulesHelp((v) => !v)}
                    className="p-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-cyan-300 cursor-pointer"
                    title="Como funcionam Pontos, Fama e Cota de TV?"
                  >
                    <HelpCircle className="w-4 h-4" />
                  </button>
                  {player.cash < 0 && (
              <div
                className={`p-3 rounded-xl border flex items-center gap-3 text-xs ${
                  player.cash <= BALANCE_CONFIG.economy.mafiaDangerThreshold
                    ? 'bg-red-950/60 border-red-500 text-red-100'
                    : 'bg-amber-950/35 border-amber-500/50 text-amber-200'
                }`}
              >
                <AlienPortrait
                  seed={NPC_ALIENS.mafiaBoss.portraitSeed}
                  skinColor={NPC_ALIENS.mafiaBoss.skinColor}
                  accentColor={NPC_ALIENS.mafiaBoss.accentColor}
                  mood={player.cash <= BALANCE_CONFIG.economy.mafiaDangerThreshold ? 'furious' : 'smug'}
                  mafiaHat
                  size={44}
                />
                <div className="flex-1">
                  <div className="font-black uppercase text-[10px] text-red-300">
                    🎩 {NPC_ALIENS.mafiaBoss.name} — Dívida com a Máfia: -₵{Math.abs(player.cash).toLocaleString('pt-BR')} / -₵{Math.abs(BALANCE_CONFIG.economy.bankruptcyDebtLimit).toLocaleString('pt-BR')}
                  </div>
                  <div className="text-[11px] text-zinc-200 italic">
                    &quot;{player.cash <= BALANCE_CONFIG.economy.mafiaDangerThreshold ? NPC_ALIENS.mafiaBoss.lines[1] : NPC_ALIENS.mafiaBoss.lines[0]}&quot;
                  </div>
                </div>
              </div>
            )}

            {readyPlayerDrivers.length === 0 && (
                    <button
                      onClick={props.onSimulateRestOfSeason}
                      className="px-4 py-3 rounded-lg bg-cyan-600/25 hover:bg-cyan-600/40 text-cyan-200 border border-cyan-500/60 font-bold text-xs uppercase flex items-center gap-1.5 cursor-pointer"
                    >
                      <FastForward className="w-4 h-4" /> Simular até Pós-Temporada
                    </button>
                  )}
                </div>
              )}
            </div>

            {player.cash < 0 && (
              <div
                className={`p-3 rounded-xl border flex items-center gap-3 text-xs ${
                  player.cash <= BALANCE_CONFIG.economy.mafiaDangerThreshold
                    ? 'bg-red-950/60 border-red-500 text-red-100'
                    : 'bg-amber-950/35 border-amber-500/50 text-amber-200'
                }`}
              >
                <AlienPortrait
                  seed={NPC_ALIENS.mafiaBoss.portraitSeed}
                  skinColor={NPC_ALIENS.mafiaBoss.skinColor}
                  accentColor={NPC_ALIENS.mafiaBoss.accentColor}
                  mood={player.cash <= BALANCE_CONFIG.economy.mafiaDangerThreshold ? 'furious' : 'smug'}
                  mafiaHat
                  size={44}
                />
                <div className="flex-1">
                  <div className="font-black uppercase text-[10px] text-red-300">
                    🎩 {NPC_ALIENS.mafiaBoss.name} — Dívida com a Máfia: -₵{Math.abs(player.cash).toLocaleString('pt-BR')} / -₵{Math.abs(BALANCE_CONFIG.economy.bankruptcyDebtLimit).toLocaleString('pt-BR')}
                  </div>
                  <div className="text-[11px] text-zinc-200 italic">
                    &quot;{player.cash <= BALANCE_CONFIG.economy.mafiaDangerThreshold ? NPC_ALIENS.mafiaBoss.lines[1] : NPC_ALIENS.mafiaBoss.lines[0]}&quot;
                  </div>
                </div>
              </div>
            )}

            {readyPlayerDrivers.length === 0 && (
              <div className="p-3.5 rounded-lg bg-red-950/40 border border-red-500/60 text-red-200 text-xs flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                  Você está sem piloto/carro pronto para largar! {myHumans.length > 0 && career.hqUnlocked ? 'Vá na Oficina para reconstruir a carcaça ou colocar seu Mecânico/Reserva no volante!' : 'Você pode assistir/simular o restante da temporada até abrir o mercado de pós-temporada.'}
                </span>
                {myHumans.length > 0 && career.hqUnlocked && (
                  <button
                    onClick={() => setTab('workshop')}
                    className="px-3 py-1.5 rounded bg-orange-600 text-white font-bold shrink-0 cursor-pointer"
                  >
                    Ir pra Oficina →
                  </button>
                )}
              </div>
            )}

            {/* ROGUELIKE SPONSOR CLAUSE PICKER FOR THIS RACE */}
            {player.sponsor ? (
              (() => {
                const brand = getSponsorBrandById(player.sponsor!.brandId);
                const goalStatus = brand
                  ? evaluateSponsorContractGoal(brand.id, player.sponsor!.progress)
                  : null;
                return (
                  <div className="p-4 rounded-xl bg-[#0e111b] border border-cyan-500/45 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        {brand && (
                          <img
                            src={brand.logoPath}
                            alt={brand.name}
                            className="w-12 h-12 rounded-lg object-cover border border-zinc-700"
                          />
                        )}
                        <div>
                          <div className="text-xs font-black uppercase text-cyan-300">
                            CLÁUSULA ROGUELIKE DA ETAPA — {brand?.name} ({player.sponsor!.racesRemaining}/{player.sponsor!.totalRaces} corridas restantes)
                          </div>
                          <div className="text-[11px] text-zinc-400 italic">
                            &quot;{brand?.slogan}&quot; — Escolha 1 das 3 metas sorteadas (deck de {brand?.clauses.length ?? 9} cartas) para {nextRace.trackName}:
                          </div>
                        </div>
                      </div>
                    </div>

                    {brand && goalStatus && (
                      <div className="p-2.5 rounded-lg bg-zinc-950/90 border border-zinc-800 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                          <span className="font-bold text-zinc-200">
                            🎯 META DO CONTRATO ({brand.contractGoalTitle}):{' '}
                            <span className="text-zinc-400 font-normal">{brand.contractGoalDescription}</span>
                          </span>
                          <span
                            className={`font-black ${
                              goalStatus.met ? 'text-emerald-400' : 'text-amber-300'
                            }`}
                          >
                            {goalStatus.met ? '✓ CUMPRIDA!' : goalStatus.currentLabel} • Bônus +₵{brand.contractCompletionBonus.toLocaleString('pt-BR')}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              goalStatus.met ? 'bg-emerald-400' : 'bg-cyan-400'
                            }`}
                            style={{ width: `${goalStatus.pct}%` }}
                          />
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {player.sponsor!.offeredClauseIds.map((cid) => {
                        const clause = getSponsorClauseById(cid);
                        if (!clause) return null;
                        const selected = player.sponsor!.selectedClauseId === cid;
                        return (
                          <button
                            key={cid}
                            onClick={() => {
                              musicEngine.playMenuBlip();
                              props.onSelectClause(cid);
                            }}
                            className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                              selected
                                ? 'bg-cyan-950/40 border-cyan-400 ring-2 ring-cyan-400/35'
                                : 'bg-zinc-950 border-zinc-800 hover:border-zinc-600'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                                  clause.riskTag === 'SEGURA'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : clause.riskTag === 'TÁTICA'
                                      ? 'bg-amber-500/20 text-amber-300'
                                      : 'bg-red-500/25 text-red-300'
                                }`}
                              >
                                {clause.riskTag}
                              </span>
                              {selected && <span className="text-[10px] text-cyan-300 font-bold">✓ ESCOLHIDA</span>}
                            </div>
                            <div className="text-sm font-black text-white mt-1.5">{clause.title}</div>
                            <div className="text-[11px] text-zinc-300 mt-1 leading-snug">{clause.description}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-500/50 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-amber-200">
                  🤝 Seu contrato de patrocínio encerrou! Assine uma nova marca para ganhar Luvas e cláusulas Roguelike.
                </span>
                {career.hqUnlocked && (
                  <button
                    onClick={() => setTab('hq')}
                    className="px-3.5 py-2 rounded-lg bg-amber-500 text-black font-black uppercase cursor-pointer"
                  >
                    Escolher Novo Patrocinador →
                  </button>
                )}
              </div>
            )}

            {/* Phase 3C — Lap-1 Galactic Betting Strip */}
            {(() => {
              const gridOdds = computeBetOddsForGrid(career);
              const selectedOdd =
                gridOdds.find((o) => o.racerId === betRacerId) ?? gridOdds[0] ?? null;
              const activeOddVal = selectedOdd
                ? betKind === 'win'
                  ? selectedOdd.winOdds
                  : selectedOdd.podiumOdds
                : 2.0;

              return (
                <div className="p-3.5 rounded-xl bg-[#110e19] border border-amber-500/40 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-black uppercase text-amber-300">
                      🎲 BANCA DE APOSTAS GALÁCTICAS (PRÉ-CORRIDA OU AO VIVO NA VOLTA 1!)
                    </div>
                    <span className="text-[10px] text-zinc-400">
                      Aposte em qualquer humano do grid antes das armas liberarem na Volta 2.
                    </span>
                  </div>

                  {career.pendingBet ? (
                    <div className="p-2.5 rounded-lg bg-emerald-950/40 border border-emerald-500/50 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-emerald-200">
                        ✅ Aposta confirmada: <strong>{career.pendingBet.racerName}</strong> ({career.pendingBet.teamCode}) —{' '}
                        <strong>{career.pendingBet.betKind === 'win' ? 'Vitória (1º)' : 'Pódio (Top 3)'}</strong> • Odd{' '}
                        <strong className="text-yellow-300">{career.pendingBet.odds}x</strong> • Valor{' '}
                        <strong>₵{career.pendingBet.stake}</strong> → Retorno potencial{' '}
                        <strong className="text-emerald-300">
                          ₵{Math.round(career.pendingBet.stake * career.pendingBet.odds).toLocaleString('pt-BR')}
                        </strong>
                      </div>
                      <button
                        onClick={() => {
                          musicEngine.playMenuBlip();
                          props.onClearBet();
                        }}
                        className="px-2.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[10px] font-bold cursor-pointer"
                      >
                        Cancelar (Reembolso)
                      </button>
                    </div>
                  ) : gridOdds.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={selectedOdd?.racerId ?? ''}
                        onChange={(e) => setBetRacerId(e.target.value)}
                        className="px-2.5 py-1.5 rounded bg-zinc-950 border border-zinc-700 text-white text-xs cursor-pointer"
                      >
                        {gridOdds.map((o) => (
                          <option key={o.racerId} value={o.racerId}>
                            {o.racerName} ({o.teamCode}) • PP {o.pp} • Vit {o.winOdds}x / Pódio {o.podiumOdds}x
                          </option>
                        ))}
                      </select>

                      <div className="flex rounded overflow-hidden border border-zinc-700">
                        <button
                          onClick={() => setBetKind('podium')}
                          className={`px-2.5 py-1.5 text-[11px] font-bold cursor-pointer ${
                            betKind === 'podium' ? 'bg-amber-500 text-black' : 'bg-zinc-900 text-zinc-400'
                          }`}
                        >
                          Pódio ({selectedOdd?.podiumOdds}x)
                        </button>
                        <button
                          onClick={() => setBetKind('win')}
                          className={`px-2.5 py-1.5 text-[11px] font-bold cursor-pointer ${
                            betKind === 'win' ? 'bg-amber-500 text-black' : 'bg-zinc-900 text-zinc-400'
                          }`}
                        >
                          Vitória ({selectedOdd?.winOdds}x)
                        </button>
                      </div>

                      <div className="flex gap-1">
                        {BALANCE_CONFIG.betting.stakeOptions.map((st) => (
                          <button
                            key={st}
                            onClick={() => setBetStake(st)}
                            className={`px-2 py-1.5 rounded border text-[10px] font-bold cursor-pointer ${
                              betStake === st
                                ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                                : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                            }`}
                          >
                            ₵{st}
                          </button>
                        ))}
                      </div>

                      <button
                        onClick={() => {
                          if (!selectedOdd) return;
                          musicEngine.playCashRegister();
                          props.onPlaceBet(selectedOdd.racerId, betKind, betStake);
                        }}
                        disabled={!selectedOdd || player.cash < betStake}
                        className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-black font-black uppercase text-[11px] cursor-pointer"
                      >
                        Apostar ₵{betStake} → ₵{Math.round(betStake * activeOddVal)}
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })()}

            {/* Collapsible Points & Fame Formula Explainer (#9) */}
            {showRulesHelp && (
              <div className="p-4 rounded-xl bg-cyan-950/25 border border-cyan-500/45 text-[11px] text-zinc-200 space-y-1.5">
                <div className="text-cyan-300 font-black uppercase">
                  ℹ️ COMO FUNCIONAM PONTOS DO CAMPEONATO, FAMA E COTA DE TV
                </div>
                <div>
                  • <strong>Pontos do Campeonato (por corrida):</strong> 1º = <strong>+10</strong> • 2º = <strong>+6</strong> • 3º = <strong>+4</strong> • Sobreviveu = <strong>+2</strong> • Kill = <strong>+1</strong> • Kill de Piloto Famoso = <strong>+3</strong>! <em>(Não depende da Fama — pódio e matar famosos dão picos grandes!)</em>
                </div>
                <div>
                  • <strong>Fama do Piloto:</strong> sobe organicamente com <code>floor(Audiência / 240) + Kills×2 + (Vitória ? 3 : 0)</code>.
                </div>
                <div>
                  • <strong>Fama da Equipe:</strong> sobe com <code>floor(AudiênciaEquipe / {BALANCE_CONFIG.economy.teamFameGainFromAudienceDivisor}) + Kills×{BALANCE_CONFIG.economy.teamFameGainPerKill} + (Vitória ? {BALANCE_CONFIG.economy.teamFameGainPerWin} : 0)</code> (cai {BALANCE_CONFIG.economy.teamFameDecayOffseason} por pós-temporada; turbinada por Publicidade &amp; Marketing!).
                </div>
                <div>
                  • <strong>Cota de TV (₵):</strong> <code>₵{BALANCE_CONFIG.economy.tvQuotaBase} + FamaEquipe × ₵{BALANCE_CONFIG.economy.tvQuotaPerTeamFame} + Audiência × ₵{BALANCE_CONFIG.economy.tvQuotaPerAudienceM.toFixed(2)}</code>.
                </div>
              </div>
            )}

            {/* Galactic News Strip (#8b) */}
            {career.leagueNews && career.leagueNews.length > 0 && (
              <div className="p-3 rounded-xl bg-[#0c0e16] border border-zinc-800 flex flex-col gap-1 text-[11px]">
                <div className="text-[10px] font-black uppercase text-orange-400 flex items-center gap-1.5">
                  <Newspaper className="w-3.5 h-3.5" /> JORNAL GALÁCTICO — MOVIMENTAÇÕES DA LIGA
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-1 text-zinc-300">
                  {career.leagueNews.slice(0, 4).map((headline, idx) => (
                    <div key={idx} className="truncate bg-zinc-950/70 px-2 py-1 rounded border border-zinc-900">
                      {headline}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Player Lineup Preview + 8-Stage Calendar */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {career.races.map((r, idx) => {
                const isCur = idx === career.currentRaceIndex;
                return (
                  <div
                    key={r.raceNumber}
                    className={`p-3 rounded-lg border text-xs ${
                      r.status === 'completed'
                        ? 'bg-zinc-900/80 border-zinc-800'
                        : isCur
                          ? 'bg-orange-950/25 border-orange-500/70'
                          : 'bg-zinc-950/60 border-zinc-800/60 opacity-70'
                    }`}
                  >
                    <div className="flex justify-between text-[10px] text-zinc-400">
                      <span className={isCur ? 'text-orange-400 font-bold' : ''}>ETAPA {r.raceNumber}/8</span>
                      <span>{r.laps}V</span>
                    </div>
                    <div className="font-black text-white mt-0.5">{r.trackName}</div>
                    <div className="mt-2 pt-1.5 border-t border-zinc-800 text-[10px]">
                      {r.status === 'completed' ? (
                        <div className="flex justify-between">
                          <span className="text-yellow-300 truncate">🏆 {r.winnerName}</span>
                          <span className="text-red-400 shrink-0 ml-1">☠ {r.deaths}</span>
                        </div>
                      ) : r.status === 'cancelled' ? (
                        <span className="text-red-500">⛔ Cancelada</span>
                      ) : isCur ? (
                        <span className="text-orange-300 font-bold">▶ PRÓXIMA</span>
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

        {/* === IN-SEASON: TAB 2 — HQ WORKSHOP (REPAIRS SLIDER, DEGRADATION, UPGRADES, SEPARATED ROLES) === */}
        {career.phase === 'pre_race' && tab === 'workshop' && career.hqUnlocked && (
          <div className="max-w-6xl mx-auto space-y-4 font-mono text-xs">
            <div className="p-4 rounded-xl bg-[#0d0f17] border border-orange-500/35 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-black text-white">🔧 OFICINA DA EQUIPE</div>
                <div className="text-[11px] text-zinc-400">
                  Mecânico-Chefe:{' '}
                  <strong className="text-orange-300">
                    {mech.human
                      ? `${mech.human.profile.name} (MEC ${mech.skill} • Tier ${mech.tier}${mech.isDualRole ? ' • EMERGÊNCIA: sem upgrades, -28% reparo' : ''})`
                      : 'Nenhum! Aloque um humano dedicado na Bancada de Mecânicos.'}
                  </strong>
                </div>
                {mech.dedicatedMechanics.length >= 2 && (
                  <div className="text-[10px] text-emerald-400 mt-0.5">
                    ★ Bônus de {mech.dedicatedMechanics.length} Mecânicos Dedicados: -{Math.round(mech.repairDiscount * 100)}% no custo de reparo e +{Math.round(mech.extraTradeoffBonus * 100)}% redução de trade-offs!
                  </div>
                )}
              </div>
              <div className="text-[11px] text-zinc-400 text-right">
                <div>🔒 Trocar função ou usar a Oficina trava o humano até o fim da próxima corrida.</div>
                <div>Use o slider para escolher exatamente quantos HP consertar!</div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Cars & Partial Repair Slider & Upgrades */}
              <div className="lg:col-span-7 space-y-4">
                {player.cars.map((car) => {
                  const fullRep = getCarRepairCost(car, mech.isDualRole, mech.repairDiscount);
                  const sliderTarget =
                    repairSliders[car.id] !== undefined
                      ? Math.max(car.currentHp, Math.min(fullRep.maxTargetHp, repairSliders[car.id]))
                      : fullRep.maxTargetHp;
                  const partialRep = getCarRepairCost(car, mech.isDualRole, mech.repairDiscount, sliderTarget);
                  const hpPct = Math.round((car.currentHp / Math.max(1, car.maxHp)) * 100);
                  const capPct = Math.round(car.hpCapRatio * 100);
                  const canPartialRepair = !car.needsRebuild && car.currentHp < fullRep.maxTargetHp;

                  return (
                    <div key={car.id} className="p-4 rounded-xl bg-[#0d0f17] border border-zinc-800 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-black text-white">{car.label}</div>
                          <div className="text-[11px] text-zinc-400">
                            HP Atual:{' '}
                            <strong className={car.needsRebuild ? 'text-red-400' : hpPct < 60 ? 'text-amber-400' : 'text-emerald-400'}>
                              {car.currentHp}/{car.maxHp} ({hpPct}%)
                            </strong>{' '}
                            • Explosões: <strong className="text-red-400">{car.explosionsThisSeason}</strong> • Teto Carcaça: <strong className="text-cyan-300">{capPct}%</strong>
                          </div>
                        </div>

                        {car.needsRebuild && (
                          <button
                            onClick={() => {
                              musicEngine.playCashRegister();
                              props.onRepairCar(car.id);
                            }}
                            disabled={!mech.human}
                            className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-black cursor-pointer"
                          >
                            {mech.human
                              ? `Reconstruir Carcaça → ${fullRep.targetHp} HP (₵${fullRep.cost})`
                              : 'Precisa de Mecânico'}
                          </button>
                        )}
                      </div>

                      {/* HP + Structural Cap visual bar */}
                      <div className="h-2.5 bg-zinc-900 rounded-full overflow-hidden relative border border-zinc-800">
                        <div
                          className="h-full bg-zinc-700/60 absolute left-0 top-0"
                          style={{ width: `${capPct}%` }}
                          title={`Teto estrutural: ${capPct}%`}
                        />
                        <div
                          className={`h-full relative ${hpPct < 35 ? 'bg-red-500' : hpPct < 70 ? 'bg-amber-400' : 'bg-emerald-500'}`}
                          style={{ width: `${hpPct}%` }}
                        />
                      </div>

                      {/* Partial Repair Slider (#3) */}
                      {canPartialRepair && (
                        <div className="p-3 rounded-lg bg-zinc-950 border border-cyan-500/35 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="text-cyan-300 font-bold">
                              🎚️ Reparo Parcial: {car.currentHp} → <strong>{partialRep.targetHp} HP</strong> (máx {fullRep.maxTargetHp} HP)
                            </span>
                            <span className="text-emerald-400 font-black">
                              Custo: ₵{partialRep.cost.toLocaleString('pt-BR')}
                              {mech.repairDiscount > 0 && ` (-${Math.round(mech.repairDiscount * 100)}%)`}
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <input
                              type="range"
                              min={car.currentHp}
                              max={fullRep.maxTargetHp}
                              value={sliderTarget}
                              onChange={(e) =>
                                setRepairSliders((prev) => ({ ...prev, [car.id]: Number(e.target.value) }))
                              }
                              className="flex-1 accent-cyan-400 cursor-pointer"
                            />
                            <button
                              onClick={() => {
                                musicEngine.playCashRegister();
                                props.onRepairCar(car.id, partialRep.targetHp);
                              }}
                              disabled={!mech.human || partialRep.targetHp <= car.currentHp}
                              className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-black shrink-0 cursor-pointer"
                            >
                              Consertar (+{partialRep.targetHp - car.currentHp} HP)
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {ALL_UPGRADES.map((uKey) => {
                          const spec = BALANCE_CONFIG.upgrades[uKey];
                          const lvl = car.upgrades[uKey] ?? 0;
                          const maxed = lvl >= spec.maxLevel;
                          const reqTier = !maxed ? spec.tierRequiredByLevel[lvl] : 1;
                          const cost = !maxed ? spec.costs[lvl] : 0;
                          const locked = !maxed && (!mech.canInstallUpgrades || mech.tier < reqTier);
                          return (
                            <div key={uKey} className="p-2.5 rounded bg-zinc-950 border border-zinc-800 flex flex-col justify-between gap-2">
                              <div>
                                <div className="flex justify-between">
                                  <span className="font-bold text-white">{spec.name}</span>
                                  <span className="text-orange-400">Nv {lvl}/{spec.maxLevel}</span>
                                </div>
                                <div className="text-[10px] text-emerald-400 mt-0.5">{spec.shortDesc}</div>
                                <div className="text-[10px] text-amber-400/90">{spec.tradeoffDesc}</div>
                              </div>
                              <button
                                onClick={() => {
                                  musicEngine.playCashRegister();
                                  props.onBuyUpgrade(car.id, uKey);
                                }}
                                disabled={maxed || locked || player.cash < cost}
                                className="w-full py-1.5 rounded bg-orange-600 hover:bg-orange-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-bold text-[11px] cursor-pointer"
                              >
                                {maxed
                                  ? 'MÁXIMO'
                                  : !mech.canInstallUpgrades
                                    ? 'Precisa Mecânico Dedicado'
                                    : locked
                                      ? `Requer Mecânico Tier ${reqTier}`
                                      : `Instalar (₵${cost})`}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {/* Quick Buy Car into Empty Unlocked Slot inside Workshop */}
                {player.cars.length < player.carSlots && (
                  <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-500/45 space-y-2.5">
                    <div className="text-xs font-black uppercase text-emerald-300">
                      🛒 VAGA LIVRE NA GARAGEM ({player.cars.length}/{player.carSlots}) — COMPRAR CARRO AGORA
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(['standard', 'interceptor', 'showcar', 'tank'] as CarArchetypeId[]).map((arch) => {
                        const spec = CAR_ARCHETYPES[arch];
                        const price = BALANCE_CONFIG.cars.basePrices[arch];
                        return (
                          <button
                            key={arch}
                            onClick={() => {
                              musicEngine.playCashRegister();
                              props.onBuyCar(arch);
                            }}
                            disabled={player.cash < price}
                            className="p-2.5 rounded-lg bg-zinc-950 hover:bg-zinc-900 disabled:opacity-40 border border-zinc-700 hover:border-emerald-400 text-left cursor-pointer"
                          >
                            <div className="font-black text-white text-[11px]">{spec.shortLabel}</div>
                            <div className="text-[10px] text-emerald-400 font-bold">
                              ₵{price.toLocaleString('pt-BR')}
                            </div>
                            <div className="text-[9px] text-zinc-400 mt-0.5">
                              {spec.topSpeedKmh}km/h • {spec.maxHp}HP
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* CLEARLY SEPARATED PILOTS vs MECHANICS vs RESERVES (#5, #7, #10) */}
              <div className="lg:col-span-5 space-y-3">
                {(
                  [
                    {
                      title: '🏎️ BOX — PILOTOS TITULARES',
                      hint: 'Ganham XP de pista e correm nos carros',
                      color: 'border-emerald-500/40',
                      list: myHumans.filter((h) => h.role === 'driver' || h.role === 'driver_mechanic'),
                    },
                    {
                      title: '🔧 BANCADA — MECÂNICOS DEDICADOS',
                      hint: 'Evoluem Mecânica (+2/etapa), destravam Tiers 1/2/3 e 2+ dão -20% reparo',
                      color: 'border-orange-500/40',
                      list: myHumans.filter((h) => h.role === 'mechanic'),
                    },
                    {
                      title: '🪑 BANCO — RESERVAS',
                      hint: 'Prontos para entrar se alguém morrer (não ganham XP parados)',
                      color: 'border-zinc-700',
                      list: myHumans.filter((h) => h.role === 'reserve' || h.role === null),
                    },
                  ] as const
                ).map((group) => (
                  <div key={group.title} className={`p-3.5 rounded-xl bg-[#0d0f17] border ${group.color} space-y-2.5`}>
                    <div>
                      <div className="text-xs font-black text-white flex justify-between">
                        <span>{group.title} ({group.list.length})</span>
                        <span className="text-[10px] text-zinc-500">Elenco {myHumans.length}/{humanSlotLimit}</span>
                      </div>
                      <div className="text-[10px] text-zinc-400">{group.hint}</div>
                    </div>

                    {group.list.length === 0 ? (
                      <div className="text-[10px] text-zinc-600 italic py-1">Nenhum humano nesta função.</div>
                    ) : (
                      group.list.map((h) => (
                        <div key={h.id} className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <HumanPortrait
                                seed={h.portraitSeed}
                                teamPrimary={player.primaryColor}
                                teamAccent={player.accentColor}
                                scars={h.scars}
                                hasTitle={Boolean(h.profile.earnedTitle)}
                                size={42}
                                onClick={() => setDossierHumanId(h.id)}
                              />
                              <div className="min-w-0">
                                <div className="font-black text-white truncate">{h.profile.name}</div>
                                <div className="text-[10px] text-zinc-400">
                                  PP <strong className="text-orange-300">{h.pp}</strong> • MEC{' '}
                                  <strong className="text-cyan-300">
                                    {h.mecanica} (Tier {getMechanicTier(h.mecanica)})
                                  </strong>{' '}
                                  • {h.age}a
                                </div>
                              </div>
                            </div>
                            {h.roleLockedUntilNextRace && (
                              <span
                                className="px-1.5 py-0.5 rounded bg-red-950/70 border border-red-600/60 text-red-300 text-[9px] font-bold shrink-0 flex items-center gap-0.5"
                                title="Travado nesta função até a próxima corrida acabar (anti-exploit)"
                              >
                                <Lock className="w-2.5 h-2.5" /> TRAVADO
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-1.5 text-[10px]">
                            {player.cars.map((c, idx) => (
                              <button
                                key={c.id}
                                disabled={h.roleLockedUntilNextRace}
                                onClick={() => {
                                  musicEngine.playMenuBlip();
                                  props.onAssignRole(h.id, 'driver', c.id);
                                }}
                                className={`px-2 py-1 rounded border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                  h.role === 'driver' && h.assignedCarId === c.id
                                    ? 'bg-emerald-600 border-emerald-400 text-white font-bold'
                                    : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                                }`}
                              >
                                Piloto C{idx + 1}
                              </button>
                            ))}
                            <button
                              disabled={h.roleLockedUntilNextRace}
                              onClick={() => {
                                musicEngine.playMenuBlip();
                                props.onAssignRole(h.id, 'mechanic', null);
                              }}
                              className={`px-2 py-1 rounded border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                h.role === 'mechanic'
                                  ? 'bg-orange-600 border-orange-400 text-white font-bold'
                                  : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                              }`}
                            >
                              Mecânico
                            </button>
                            {player.cars[0] && (
                              <button
                                disabled={h.roleLockedUntilNextRace}
                                onClick={() => {
                                  musicEngine.playMenuBlip();
                                  props.onAssignRole(h.id, 'driver_mechanic', player.cars[0].id);
                                }}
                                className={`px-2 py-1 rounded border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                  h.role === 'driver_mechanic'
                                    ? 'bg-amber-600 border-amber-400 text-white font-bold'
                                    : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                                }`}
                              >
                                Piloto+Mec (Emerg.)
                              </button>
                            )}
                            <button
                              disabled={h.roleLockedUntilNextRace}
                              onClick={() => {
                                musicEngine.playMenuBlip();
                                props.onAssignRole(h.id, 'reserve', null);
                              }}
                              className={`px-2 py-1 rounded border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                h.role === 'reserve'
                                  ? 'bg-zinc-700 border-zinc-500 text-white font-bold'
                                  : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                              }`}
                            >
                              Reserva
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* === IN-SEASON: TAB 3 — HQ HOUSING, CONSUMABLES, OFFICE & SPONSORS === */}
        {career.phase === 'pre_race' && tab === 'hq' && career.hqUnlocked && (
          <div className="max-w-6xl mx-auto space-y-4 font-mono text-xs">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Housing & Pre-Race Consumables */}
              <div className="p-4 rounded-xl bg-[#0d0f17] border border-zinc-800 space-y-3">
                <div className="text-sm font-black text-white flex items-center gap-2">
                  <Bed className="w-4 h-4 text-cyan-400" /> ALOJAMENTO & CONSUMÍVEIS (SORTE / MORAL)
                </div>

                {(() => {
                  const curH = BALANCE_CONFIG.housing.find((h) => h.level === player.housingLevel) ?? BALANCE_CONFIG.housing[0];
                  const nextH = BALANCE_CONFIG.housing.find((h) => h.level === player.housingLevel + 1);
                  const prevH = BALANCE_CONFIG.housing.find((h) => h.level === player.housingLevel - 1);
                  const demoFee = getHousingDowngradeCost(player.housingLevel);
                  const fitsLower = prevH ? myHumans.length <= prevH.humanSlots : false;
                  return (
                    <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-white">
                            Nível {curH.level}/4: {curH.name} ({myHumans.length}/{curH.humanSlots} humanos)
                          </div>
                          <div className="text-[10px] text-zinc-400">{curH.desc}</div>
                          <div className="text-[10px] text-amber-300 mt-0.5">Manutenção: ₵{curH.upkeepPerRace}/corrida</div>
                        </div>
                        {nextH ? (
                          <button
                            onClick={() => {
                              musicEngine.playCashRegister();
                              props.onUpgradeHousing();
                            }}
                            disabled={player.cash < nextH.upgradeCost}
                            className="px-3 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white font-bold shrink-0 cursor-pointer"
                          >
                            Melhorar → {nextH.name} (₵{nextH.upgradeCost})
                          </button>
                        ) : (
                          <span className="text-emerald-400 font-bold">MÁXIMO</span>
                        )}
                      </div>
                      {prevH && (
                        <button
                          onClick={() => {
                            musicEngine.playMenuBlip();
                            props.onDowngradeHousing();
                          }}
                          disabled={!fitsLower || player.cash < demoFee}
                          title={
                            !fitsLower
                              ? `Elenco excede ${prevH.humanSlots} vagas do Nv ${prevH.level}`
                              : player.cash < demoFee
                                ? `Demolição exige ₵${demoFee} à vista`
                                : `Reduz manutenção em ₵${curH.upkeepPerRace - prevH.upkeepPerRace}/corrida`
                          }
                          className="w-full py-1.5 rounded bg-red-950/60 hover:bg-red-900 border border-red-500/50 disabled:opacity-40 text-red-200 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> Demolir → {prevH.name} (Taxa ₵{demoFee} à vista • economiza ₵{curH.upkeepPerRace - prevH.upkeepPerRace}/et.)
                        </button>
                      )}
                    </div>
                  );
                })()}

                {/* Consumables per living human */}
                <div className="space-y-2">
                  <div className="text-[10px] text-zinc-400 uppercase font-bold">
                    Consumíveis para a Próxima Corrida (micro-boosts temporários):
                  </div>
                  {myHumans.map((h) => (
                    <div key={h.id} className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <HumanPortrait
                            seed={h.portraitSeed}
                            teamPrimary={player.primaryColor}
                            teamAccent={player.accentColor}
                            scars={h.scars}
                            hasTitle={Boolean(h.profile.earnedTitle)}
                            size={30}
                            onClick={() => setDossierHumanId(h.id)}
                          />
                          <span className="font-bold text-white truncate">{h.profile.name}</span>
                          {(() => {
                            const m = getMalnutritionMeta(h.malnutritionStage ?? 0);
                            return m ? (
                              <span className={`px-1.5 py-0.2 rounded border text-[9px] font-bold shrink-0 ${m.colorClass}`} title={m.desc}>
                                {m.shortBadge}
                              </span>
                            ) : null;
                          })()}
                        </div>
                        <span className="text-[10px] text-yellow-300 shrink-0">
                          Sorte*: {h.profile.skills.sorte} {h.profile.tempLuckBoost > 0 ? `(+${h.profile.tempLuckBoost} boost)` : ''}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {BALANCE_CONFIG.consumables.map((c) => {
                          const owned = h.activeConsumables.includes(c.id);
                          return (
                            <button
                              key={c.id}
                              onClick={() => {
                                musicEngine.playCashRegister();
                                props.onBuyConsumable(h.id, c.id);
                              }}
                              disabled={owned || player.cash < c.cost}
                              className={`p-2 rounded border text-left text-[10px] cursor-pointer ${
                                owned
                                  ? 'bg-emerald-950/40 border-emerald-500/60 text-emerald-300'
                                  : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-700 text-zinc-200 disabled:opacity-40'
                              }`}
                            >
                              <div className="font-bold flex justify-between">
                                <span className="truncate">{c.name}</span>
                                <span>{owned ? '✓' : `₵${c.cost}`}</span>
                              </div>
                              <div className="text-zinc-400 mt-0.5">{c.description}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Office: Rations, Fixed Costs & Sponsors */}
              <div className="p-4 rounded-xl bg-[#0d0f17] border border-zinc-800 space-y-4">
                <div className="text-sm font-black text-white flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-orange-400" /> ESCRITÓRIO: RAÇÕES, CUSTOS & PATROCÍNIO
                </div>

                {/* Ration Level Selector */}
                <div className="space-y-1.5">
                  <div className="text-[10px] text-zinc-400 uppercase font-bold">
                    Nível de Ração dos Humanos (por corrida):
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(['cheap', 'standard', 'premium'] as RationLevelId[]).map((rId) => {
                      const r = BALANCE_CONFIG.rations[rId];
                      const active = player.rationLevel === rId;
                      return (
                        <button
                          key={rId}
                          onClick={() => {
                            musicEngine.playMenuBlip();
                            props.onSetRation(rId);
                          }}
                          className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                            active
                              ? 'bg-orange-500/20 border-orange-400 text-white'
                              : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          <div className="font-bold text-[11px]">{r.name}</div>
                          <div className="text-emerald-400 font-bold text-[11px] mt-0.5">
                            ₵{r.costPerHuman}/humano
                          </div>
                          <div className="text-[10px] text-zinc-400 mt-1">{r.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sponsor Negotiation inside Office */}
                <div className="space-y-2 pt-2 border-t border-zinc-800">
                  <div className="text-[10px] text-zinc-400 uppercase font-bold">Contrato de Patrocínio:</div>
                  {player.sponsor ? (
                    (() => {
                      const brand = getSponsorBrandById(player.sponsor!.brandId);
                      const fee = brand ? brand.cancelFeePerRace * player.sponsor!.racesRemaining : 0;
                      const goalStatus = brand
                        ? evaluateSponsorContractGoal(brand.id, player.sponsor!.progress)
                        : null;
                      return (
                        <div className="p-3 rounded-lg bg-zinc-950 border border-emerald-500/40 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              {brand && <img src={brand.logoPath} alt={brand.name} className="w-11 h-11 rounded object-cover" />}
                              <div>
                                <div className="font-black text-white">{brand?.name}</div>
                                <div className="text-[10px] text-zinc-400">
                                  Restam {player.sponsor!.racesRemaining}/{player.sponsor!.totalRaces} corridas
                                </div>
                              </div>
                            </div>
                            <button
                              onClick={() => {
                                musicEngine.playCashRegister();
                                props.onCancelSponsor();
                              }}
                              className="px-2.5 py-1.5 rounded bg-red-950 hover:bg-red-900 border border-red-600/60 text-red-200 text-[10px] font-bold cursor-pointer"
                            >
                              Rescindir (Multa ₵{fee})
                            </button>
                          </div>
                          {brand && goalStatus && (
                            <div className="text-[10px] pt-1.5 border-t border-zinc-800 space-y-1">
                              <div className="flex justify-between gap-2">
                                <span className="text-zinc-300">🎯 {brand.contractGoalTitle}</span>
                                <span className={goalStatus.met ? 'text-emerald-400 font-bold' : 'text-amber-300'}>
                                  {goalStatus.met ? '✓ Cumprida!' : goalStatus.currentLabel}
                                </span>
                              </div>
                              <div className="w-full h-1.5 rounded-full bg-zinc-900 overflow-hidden">
                                <div
                                  className={`h-full ${goalStatus.met ? 'bg-emerald-400' : 'bg-cyan-400'}`}
                                  style={{ width: `${goalStatus.pct}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto">
                      {[...SPONSOR_BRANDS]
                        .filter((b) => player.fame >= b.minFame)
                        .sort((a, b) => b.tier - a.tier || b.signingBonus - a.signingBonus)
                        .map((b, idx) => {
                          const canSign = canPlayerSignSponsorBrand(player, b.id);
                          const { bonus, isRenewal } = getEffectiveSponsorSigningBonus(player, b.id);
                          const isBlocked = !canSign && player.blockedSponsorBrandId === b.id;
                          return (
                            <button
                              key={b.id}
                              disabled={!canSign}
                              onClick={() => {
                                musicEngine.playCashRegister();
                                props.onSignSponsor(b.id);
                              }}
                              className={`p-2.5 rounded-lg border flex items-center gap-2.5 text-left ${
                                isBlocked
                                  ? 'bg-red-950/20 border-red-900/50 opacity-55 cursor-not-allowed'
                                  : isRenewal
                                    ? 'bg-amber-950/30 border-amber-400/70 hover:bg-amber-950/50 cursor-pointer'
                                    : idx === 0
                                      ? 'bg-emerald-950/30 border-emerald-500/60 hover:bg-emerald-950/50 cursor-pointer'
                                      : 'bg-zinc-950 hover:bg-zinc-900 border-zinc-700 cursor-pointer'
                              }`}
                            >
                              <img src={b.logoPath} alt={b.name} className="w-10 h-10 rounded object-cover shrink-0" />
                              <div className="min-w-0">
                                <div className="font-black text-white truncate">
                                  {b.name}{' '}
                                  <span className="text-[9px] text-yellow-300">T{b.tier}</span>
                                  {isRenewal && (
                                    <span className="text-[9px] text-amber-300 ml-1">★ RENOVAR +20%</span>
                                  )}
                                  {isBlocked && (
                                    <span className="text-[9px] text-red-400 ml-1">🚫 BLOQUEADA</span>
                                  )}
                                </div>
                                <div className="text-[10px] text-emerald-400">
                                  +₵{bonus} • {b.durationRaces} corr. • Entrega +₵{b.contractCompletionBonus}
                                </div>
                                <div className="text-[9px] text-zinc-400 truncate">
                                  🎯 {b.contractGoalTitle}: {b.contractGoalDescription}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                    </div>
                  )}
                </div>

                {/* Franchise All-time Stats */}
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-zinc-800 text-center">
                  <div className="p-2 rounded bg-zinc-950 border border-zinc-800">
                    <div className="text-[9px] text-zinc-500">CORRIDAS</div>
                    <div className="text-base font-black text-white">{player.allTimeRaces}</div>
                  </div>
                  <div className="p-2 rounded bg-zinc-950 border border-zinc-800">
                    <div className="text-[9px] text-zinc-500">VITÓRIAS</div>
                    <div className="text-base font-black text-yellow-300">{player.allTimeWins}</div>
                  </div>
                  <div className="p-2 rounded bg-zinc-950 border border-zinc-800">
                    <div className="text-[9px] text-zinc-500">BAIXAS</div>
                    <div className="text-base font-black text-red-400">{player.allTimeDriversLost}</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Phase 3C — Extra HQ Facilities (Training, Marketing, Aesthetics, Gift Shop) */}
            <div className="p-4 rounded-xl bg-[#0d0f17] border border-purple-500/40 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-black text-white uppercase flex items-center gap-2">
                  🏗️ ESTRUTURAS EXTRAS DA SEDE (IMPÉRIO GALÁCTICO)
                </div>
                <span className="text-[10px] text-zinc-400">
                  Evolução permanente da franquia (Nv 0 → 3) • aumenta receita, Fama e treino dos Reservas!
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
                {/* 2nd Car Garage Slot Expansion (purchasable anytime alongside HQ structures!) */}
                <div className="p-3 rounded-xl bg-zinc-950 border border-emerald-500/45 flex flex-col justify-between gap-2.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-black text-white text-xs">🏎️ Expansão de Garagem</span>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[10px] font-bold">
                        {player.carSlots}/2 Carros
                      </span>
                    </div>
                    <div className="text-[10px] text-emerald-300 leading-snug">
                      Libera permanentemente o 2º Slot de Carro no grid (compre o 2º carro na Oficina ou Pós-Temporada!).
                    </div>
                    <div className="text-[10px] text-amber-300/90">Manutenção: ₵0/etapa</div>
                  </div>

                  <button
                    onClick={() => {
                      musicEngine.playCashRegister();
                      props.onUnlockSecondSlot();
                    }}
                    disabled={player.carSlots >= 2 || player.cash < BALANCE_CONFIG.cars.secondSlotUnlockCost}
                    className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-black uppercase text-[10px] cursor-pointer"
                  >
                    {player.carSlots >= 2
                      ? '✓ 2 SLOTS LIBERADOS'
                      : `Liberar 2º Slot (₵${BALANCE_CONFIG.cars.secondSlotUnlockCost.toLocaleString('pt-BR')})`}
                  </button>
                </div>

                {(['training', 'marketing', 'aesthetics', 'giftshop'] as FacilityKey[]).map((fKey) => {
                  const spec = BALANCE_CONFIG.facilities[fKey];
                  const curLvl = player.facilities?.[fKey] ?? 0;
                  const maxed = curLvl >= 3;
                  const nextCost = !maxed ? ((spec.costs as readonly number[])[curLvl] ?? 0) : 0;
                  const curUpkeep = (spec.upkeepPerRace as readonly number[])[curLvl] ?? 0;
                  const nextUpkeep = !maxed ? ((spec.upkeepPerRace as readonly number[])[curLvl + 1] ?? curUpkeep) : curUpkeep;
                  return (
                    <div
                      key={fKey}
                      className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-black text-white text-xs">{spec.name}</span>
                          <span className="px-1.5 py-0.5 rounded bg-purple-500/20 border border-purple-400/40 text-purple-300 text-[10px] font-bold">
                            Nv {curLvl}/3
                          </span>
                        </div>
                        <div className="text-[10px] text-emerald-300 leading-snug">{spec.shortDesc}</div>
                        <div className="text-[10px] text-amber-300/90">
                          Manutenção: ₵{curUpkeep}/etapa {!maxed && `→ ₵${nextUpkeep}`}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <button
                          onClick={() => {
                            musicEngine.playCashRegister();
                            props.onUpgradeFacility(fKey);
                          }}
                          disabled={maxed || player.cash < nextCost}
                          className="w-full py-2 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-black uppercase text-[10px] cursor-pointer"
                        >
                          {maxed
                            ? '✓ NÍVEL MÁXIMO'
                            : `Construir Nv ${curLvl + 1} (₵${nextCost.toLocaleString('pt-BR')})`}
                        </button>
                        {curLvl > 0 && (() => {
                          const demoFee = getFacilityDowngradeCost(fKey, curLvl);
                          const prevUpkeep = (spec.upkeepPerRace as readonly number[])[curLvl - 1] ?? 0;
                          return (
                            <button
                              onClick={() => {
                                musicEngine.playMenuBlip();
                                props.onDowngradeFacility(fKey);
                              }}
                              disabled={player.cash < demoFee}
                              title={`Taxa de demolição ₵${demoFee} à vista (economiza ₵${curUpkeep - prevUpkeep}/etapa)`}
                              className="w-full py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900 border border-red-500/50 disabled:opacity-40 text-red-200 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" /> Demolir → Nv {curLvl - 1} (₵{demoFee} • -₵{curUpkeep - prevUpkeep}/et.)
                            </button>
                          );
                        })()}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* === IN-SEASON: TAB 4 — STANDINGS, MEMORIAL & ETERNAL HUMAN REGISTRY === */}
        {career.phase === 'pre_race' && tab === 'universe' && (
          <div className="max-w-7xl mx-auto space-y-4 font-mono text-xs">
            {/* Season Teams & Drivers Standings */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-[#0d0f17] border border-zinc-800 space-y-2">
                <div className="font-black uppercase text-white flex items-center gap-1.5">
                  <Trophy className="w-4 h-4 text-yellow-400" /> CLASSIFICAÇÃO DE EQUIPES (T{career.seasonNumber})
                </div>
                <div className="space-y-1 max-h-64 overflow-y-auto">
                  {sortCareerTeamsBySeason(career.teams).map((t, idx) => (
                    <div
                      key={t.teamId}
                      className={`px-2.5 py-1.5 rounded flex items-center justify-between ${
                        t.isPlayer ? 'bg-orange-500/20 border border-orange-500/50' : 'bg-zinc-950 border border-zinc-900'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-zinc-500 w-4">{idx + 1}.</span>
                        <span className="font-bold text-white truncate">
                          {t.hudName} ({t.code})
                        </span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0 text-[11px]">
                        <span className="text-cyan-300">FAM {t.fame}</span>
                        <span className="text-red-400">{t.seasonKills}K</span>
                        <span className="text-yellow-300 font-black">{t.seasonPoints} pts</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#0d0f17] border border-zinc-800 space-y-2">
                <div className="font-black uppercase text-white flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-orange-400" /> CLASSIFICAÇÃO DE PILOTOS (T{career.seasonNumber})
                </div>
                <div className="space-y-1 max-h-64 overflow-y-auto">
                  {sortCareerHumansBySeason(
                    allWorldHumans.filter((h) => h.seasonRaces > 0 || h.currentTeamId === player.teamId)
                  )
                    .slice(0, 18)
                    .map((h, idx) => (
                      <button
                        key={h.id}
                        onClick={() => setInspectedWorldHumanId(h.id)}
                        className="w-full px-2.5 py-1.5 rounded bg-zinc-950 hover:bg-zinc-900 border border-zinc-900 flex items-center justify-between text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-zinc-500 w-4">{idx + 1}.</span>
                          <HumanPortrait
                            seed={h.portraitSeed}
                            teamPrimary={h.profile.primaryColor}
                            teamAccent={h.profile.accentColor}
                            scars={h.scars}
                            alive={h.alive}
                            hasTitle={Boolean(h.profile.earnedTitle)}
                            size={24}
                            onClick={(e) => {
                              e.stopPropagation();
                              setDossierHumanId(h.id);
                            }}
                          />
                          <span className={h.alive ? 'text-white font-bold truncate' : 'text-zinc-500 line-through truncate'}>
                            {h.profile.name}
                          </span>
                          <span className="text-[10px] text-zinc-500">({h.profile.teamCode})</span>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0 text-[11px]">
                          <span className="text-red-400">{h.seasonKills}K</span>
                          <span className="text-yellow-300 font-black">{h.seasonPoints} pts</span>
                        </div>
                      </button>
                    ))}
                </div>
              </div>
            </div>

            {/* ETERNAL WORLD HUMANS ARCHIVE + MEMORIAL */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 p-4 rounded-xl bg-[#0d0f17] border border-zinc-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black uppercase text-white flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-cyan-400" /> ARQUIVO ETERNO DE HUMANOS ({filteredWorldHumans.length})
                  </span>
                  <div className="flex flex-wrap gap-1 text-[10px]">
                    {(
                      [
                        ['all', 'Todos'],
                        ['alive', 'Vivos'],
                        ['ex_mine', 'Ex-Meus'],
                        ['rivals', 'Rivais Algozes'],
                        ['memorial', 'Memorial ☠'],
                      ] as const
                    ).map(([id, lbl]) => (
                      <button
                        key={id}
                        onClick={() => setWorldFilter(id)}
                        className={`px-2 py-1 rounded uppercase cursor-pointer ${
                          worldFilter === id ? 'bg-orange-500 text-black font-bold' : 'bg-zinc-900 text-zinc-400'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-80 overflow-y-auto">
                  {filteredWorldHumans.map((h) => (
                    <button
                      key={h.id}
                      onClick={() => setInspectedWorldHumanId(h.id)}
                      className={`p-2.5 rounded-lg border flex items-center gap-2.5 text-left cursor-pointer ${
                        inspectedWorldHuman?.id === h.id
                          ? 'bg-zinc-800 border-cyan-400'
                          : 'bg-zinc-950 border-zinc-800 hover:border-zinc-600'
                      }`}
                    >
                      <HumanPortrait
                        seed={h.portraitSeed}
                        teamPrimary={h.profile.primaryColor}
                        teamAccent={h.profile.accentColor}
                        scars={h.scars}
                        alive={h.alive}
                        hasTitle={Boolean(h.profile.earnedTitle)}
                        size={44}
                        onClick={(e) => {
                          e.stopPropagation();
                          setDossierHumanId(h.id);
                        }}
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{h.profile.name}</div>
                        <div className="text-[10px] text-zinc-400">
                          {h.alive ? h.profile.teamCode : `☠ T${h.deathSeason}`} • {h.age}a • PP {h.pp} • FAM {h.profile.skills.fama}
                        </div>
                        <div className="text-[10px] text-amber-300 truncate">
                          {h.killedPlayerDrivers.length > 0
                            ? `⚔ Matou: ${h.killedPlayerDrivers[0]}`
                            : h.exPlayerDriver
                              ? '★ Passou pela sua equipe'
                              : `${h.races} corr. • ${h.wins}V • ${h.kills}K`}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Eternal Human Biography Card */}
              <div className="lg:col-span-5 p-4 rounded-xl bg-[#0d0f17] border border-cyan-500/40 space-y-3">
                {inspectedWorldHuman ? (
                  <>
                    <div className="flex items-center gap-3">
                      <HumanPortrait
                        seed={inspectedWorldHuman.portraitSeed}
                        teamPrimary={inspectedWorldHuman.profile.primaryColor}
                        teamAccent={inspectedWorldHuman.profile.accentColor}
                        scars={inspectedWorldHuman.scars}
                        alive={inspectedWorldHuman.alive}
                        hasTitle={Boolean(inspectedWorldHuman.profile.earnedTitle)}
                        size={68}
                        onClick={() => setDossierHumanId(inspectedWorldHuman.id)}
                      />
                      <div>
                        <div className="text-base font-black text-white">{inspectedWorldHuman.profile.name}</div>
                        <div className="text-[11px] text-zinc-400">
                          {inspectedWorldHuman.age} anos • PP <strong className="text-orange-300">{inspectedWorldHuman.pp}</strong> • MEC <strong>{inspectedWorldHuman.mecanica}</strong> • {inspectedWorldHuman.profile.trait}
                        </div>
                        <div className="text-[11px] text-cyan-300 mt-0.5">
                          Equipes: {inspectedWorldHuman.teamsRacedFor.join(' → ') || 'Agente Livre'}
                        </div>
                        {inspectedWorldHuman.championshipSeasons.length > 0 && (
                          <div className="text-[11px] text-yellow-300 font-bold flex items-center gap-1 mt-0.5">
                            <Award className="w-3.5 h-3.5" /> Campeão: T{inspectedWorldHuman.championshipSeasons.join(', T')}
                          </div>
                        )}
                      </div>
                    </div>

                    {inspectedWorldHuman.deathCause && (
                      <div className="p-2 rounded bg-red-950/50 border border-red-700/50 text-red-300 text-[11px]">
                        ☠ T{inspectedWorldHuman.deathSeason} {inspectedWorldHuman.deathRace ? `E${inspectedWorldHuman.deathRace}` : ''}: {inspectedWorldHuman.deathCause}
                      </div>
                    )}

                    <div className="grid grid-cols-4 gap-1.5 text-center text-[10px]">
                      <div className="p-1.5 rounded bg-zinc-950 border border-zinc-800">
                        <div className="text-zinc-500">CORR</div>
                        <div className="text-white font-bold">{inspectedWorldHuman.races}</div>
                      </div>
                      <div className="p-1.5 rounded bg-zinc-950 border border-zinc-800">
                        <div className="text-zinc-500">VIT</div>
                        <div className="text-yellow-300 font-bold">{inspectedWorldHuman.wins}</div>
                      </div>
                      <div className="p-1.5 rounded bg-zinc-950 border border-zinc-800">
                        <div className="text-zinc-500">KILLS</div>
                        <div className="text-red-400 font-bold">{inspectedWorldHuman.kills}</div>
                      </div>
                      <div className="p-1.5 rounded bg-zinc-950 border border-zinc-800">
                        <div className="text-zinc-500">AUD</div>
                        <div className="text-cyan-300 font-bold">{inspectedWorldHuman.totalAudience}M</div>
                      </div>
                    </div>

                    <div className="space-y-1 max-h-44 overflow-y-auto text-[10px] text-zinc-300">
                      <div className="text-zinc-500 uppercase font-bold">Histórico Completo de Carreira:</div>
                      {inspectedWorldHuman.history.map((line, i) => (
                        <div key={i} className="px-2 py-1 rounded bg-zinc-950 border-l-2 border-zinc-700">
                          {line}
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="text-zinc-500 text-center py-8">Selecione um humano para ver o histórico eterno.</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* === IN-SEASON: TAB 5 — RIVAL SPYING & GALACTIC NEWS (#8b) === */}
        {career.phase === 'pre_race' && tab === 'spy' && (
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 font-mono text-xs">
            {/* Left: Select any of the 10 teams to spy on */}
            <div className="lg:col-span-4 space-y-2">
              <div className="text-sm font-black text-white uppercase flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-cyan-400" /> BISBILHOTAR EQUIPES ({career.teams.length})
              </div>
              {career.teams.map((t) => {
                const selected = t.teamId === spyTeamId;
                const aliveCnt = getTeamHumans(career, t.teamId, true).length;
                return (
                  <button
                    key={t.teamId}
                    onClick={() => {
                      musicEngine.playMenuBlip();
                      setSpyTeamId(t.teamId);
                    }}
                    className={`w-full p-2.5 rounded-lg border flex items-center justify-between text-left cursor-pointer ${
                      selected
                        ? 'bg-cyan-950/35 border-cyan-400'
                        : 'bg-[#0d0f17] border-zinc-800 hover:border-zinc-600'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: t.primaryColor, border: `1px solid ${t.accentColor}` }}
                      />
                      <span className="font-bold text-white truncate">
                        {t.hudName} ({t.code}) {t.isPlayer ? '★' : t.parentTeamId === player.teamId ? '🏛️ FILIAL' : ''}
                      </span>
                    </div>
                    <div className="text-[10px] text-zinc-400 shrink-0">
                      FAM {t.fame} • {aliveCnt} hum.
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right: Spy Dossier + Galactic News Feed */}
            <div className="lg:col-span-8 space-y-4">
              {(() => {
                const target = career.teams.find((t) => t.teamId === spyTeamId) ?? career.teams[0];
                const alien = career.aliens[target.ownerAlienId];
                const roster = getTeamHumans(career, target.teamId, true);
                const brand = target.sponsor ? getSponsorBrandById(target.sponsor.brandId) : null;
                const chosenClause = target.sponsor?.selectedClauseId
                  ? getSponsorClauseById(target.sponsor.selectedClauseId)
                  : null;
                const rivalGoal =
                  brand && target.sponsor
                    ? evaluateSponsorContractGoal(brand.id, target.sponsor.progress)
                    : null;
                return (
                  <div className="p-4 rounded-xl bg-[#0d0f17] border border-cyan-500/45 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <AlienPortrait
                          seed={alien?.portraitSeed ?? 101}
                          skinColor={alien?.skinColor}
                          accentColor={target.accentColor}
                          size={60}
                        />
                        <div>
                          <div className="text-lg font-black text-white">
                            {target.name} ({target.code}) — Nível {target.level}
                            {target.parentTeamId === player.teamId && (
                              <span className="ml-2 px-2 py-0.5 rounded bg-purple-600/30 border border-purple-400 text-purple-200 text-[10px] align-middle">
                                ★ SUA FILIAL (+35% DIVIDENDOS)
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-orange-300">
                            Dono Atual: {alien?.name ?? 'Alien'} • Patrocínio: {brand?.name ?? 'Nenhum'}
                            {chosenClause && (
                              <span className="text-cyan-300 ml-1.5">
                                ({chosenClause.riskTag}: {chosenClause.title})
                              </span>
                            )}
                          </div>
                          {rivalGoal && brand && target.sponsor && (
                            <div className="text-[10px] text-zinc-400">
                              🎯 Meta {brand.name} ({target.sponsor.racesRemaining}c rest.):{' '}
                              <span className={rivalGoal.met ? 'text-emerald-400 font-bold' : 'text-amber-300'}>
                                {rivalGoal.met ? '✓ Cumprida' : rivalGoal.currentLabel}
                              </span>
                            </div>
                          )}
                          <div className="text-[11px] text-zinc-400 mt-0.5">
                            Caixa Est.: <strong className="text-emerald-400">₵{target.cash.toLocaleString('pt-BR')}</strong> • Fama:{' '}
                            <strong className="text-cyan-300">{target.fame}</strong> • Alojamento Nv {target.housingLevel}/4 ({getTeamHumanSlotLimit(target)} vagas) • Ração:{' '}
                            <strong className="text-amber-300 uppercase">{target.rationLevel}</strong>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Spy AI Management Doctrine Card */}
                    {!target.isPlayer && (() => {
                      const doc = getEffectiveTeamDoctrine(career, target);
                      const churnLabel =
                        doc.pilotChurnMinDeltaPP <= 5
                          ? 'Extrema (troca fácil)'
                          : doc.pilotChurnMinDeltaPP <= 7
                            ? 'Alta'
                            : doc.pilotChurnMinDeltaPP <= 10
                              ? 'Moderada'
                              : 'Leal / Conservadora';
                      return (
                        <div className="p-3 rounded-lg bg-zinc-950/90 border border-zinc-800 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10px] font-black uppercase text-zinc-400">
                              🧠 DOUTRINA ADMINISTRATIVA:
                            </span>
                            <span
                              className="px-2 py-0.5 rounded font-black text-[10px]"
                              style={{
                                backgroundColor: `${doc.badgeColor}22`,
                                border: `1px solid ${doc.badgeColor}88`,
                                color: doc.badgeColor,
                              }}
                            >
                              {doc.label}
                            </span>
                          </div>
                          <div className="text-[11px] text-zinc-300 italic">{doc.tagline}</div>
                          <div className="flex flex-wrap gap-3 text-[10px] text-zinc-400 pt-0.5">
                            <span>
                              Caixa Alvo: <strong className="text-emerald-300">₵{doc.cashFloor.toLocaleString('pt-BR')}</strong>
                            </span>
                            <span>
                              Troca Pilotos: <strong className="text-orange-300">{churnLabel} (+{doc.pilotChurnMinDeltaPP} PP)</strong>
                            </span>
                            <span>
                              Leilão: <strong className="text-yellow-300">{Math.round(doc.auctionAggression * 100)}%</strong>
                            </span>
                            <span>
                              Alojamento Alvo: <strong className="text-cyan-300">Nv {doc.maxHousingTarget}</strong>
                            </span>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Spy HQ Structures & Chief Mechanic */}
                    {(() => {
                      const targetMech = getTeamChiefMechanic(career, target.teamId);
                      const fac = target.facilities ?? { training: 0, marketing: 0, aesthetics: 0, giftshop: 0 };
                      return (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-zinc-400 uppercase font-bold">
                            <span>🏗️ SEDE &amp; ESTRUTURAS RIVAIS:</span>
                            <span className="text-orange-300 normal-case">
                              Mecânico-Chefe:{' '}
                              {targetMech.human
                                ? `${targetMech.human.profile.shortName} (MEC ${targetMech.skill} • Tier ${targetMech.tier}${targetMech.isDualRole ? ' • Emerg.' : ''})`
                                : 'Nenhum'}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
                            {(['training', 'marketing', 'aesthetics', 'giftshop'] as FacilityKey[]).map((fk) => {
                              const spec = BALANCE_CONFIG.facilities[fk];
                              const lvl = fac[fk] ?? 0;
                              return (
                                <div
                                  key={fk}
                                  className={`p-2 rounded-lg border ${
                                    lvl > 0
                                      ? 'bg-purple-950/30 border-purple-500/50 text-purple-200'
                                      : 'bg-zinc-950 border-zinc-800 text-zinc-500'
                                  }`}
                                >
                                  <div className="font-bold truncate">{spec.name}</div>
                                  <div className={lvl > 0 ? 'text-emerald-300 font-black mt-0.5' : 'text-zinc-600 mt-0.5'}>
                                    Nv {lvl}/3
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Spy Cars & Upgrades */}
                    <div className="space-y-2">
                      <div className="text-[10px] text-zinc-400 uppercase font-bold">
                        GARAGEM RIVAL ({target.cars.length}/{target.carSlots} CARROS):
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {target.cars.map((car) => {
                          const activeUpgrades = (Object.keys(car.upgrades) as UpgradeKey[])
                            .filter((k) => (car.upgrades[k] ?? 0) > 0)
                            .map((k) => `${BALANCE_CONFIG.upgrades[k].name} Nv${car.upgrades[k]}`);
                          return (
                            <div key={car.id} className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1">
                              <div className="font-black text-white flex justify-between">
                                <span>{car.label}</span>
                                <span className={car.needsRebuild ? 'text-red-400' : 'text-emerald-400'}>
                                  {car.needsRebuild ? 'DESTRUÍDO' : `${car.currentHp}/${car.maxHp} HP`}
                                </span>
                              </div>
                              <div className="text-[10px] text-zinc-400">
                                Carcaça: {Math.round(car.hpCapRatio * 100)}% • Explosões T{career.seasonNumber}: {car.explosionsThisSeason}
                              </div>
                              <div className="text-[10px] text-amber-300">
                                {activeUpgrades.length > 0 ? activeUpgrades.join(' • ') : 'Sem upgrades instalados'}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Spy Pilots & Mechanics */}
                    <div className="space-y-2">
                      <div className="text-[10px] text-zinc-400 uppercase font-bold">
                        ELENCO VIVO ({roster.length}):
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {roster.map((h) => (
                          <div key={h.id} className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 flex items-center gap-2.5">
                            <HumanPortrait
                              seed={h.portraitSeed}
                              teamPrimary={target.primaryColor}
                              teamAccent={target.accentColor}
                              scars={h.scars}
                              hasTitle={Boolean(h.profile.earnedTitle)}
                              size={42}
                              onClick={() => setDossierHumanId(h.id)}
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">{h.profile.name}</div>
                              <div className="text-[10px] text-zinc-400">
                                {h.role === 'driver' ? '🏎️ Piloto' : h.role === 'mechanic' ? '🔧 Mecânico' : h.role === 'driver_mechanic' ? '🚨 Piloto+Mec' : '🪑 Reserva'} • PP <strong className="text-orange-300">{h.pp}</strong> • MEC <strong>{h.mecanica}</strong>
                              </div>
                              <div className="text-[10px] text-cyan-300">
                                FAM {h.profile.skills.fama} • {h.age}a • {h.profile.trait}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Owner History */}
                    <div className="text-[10px] text-zinc-400 pt-2 border-t border-zinc-800 space-y-0.5">
                      <div className="uppercase font-bold text-zinc-500">Histórico de Administração:</div>
                      {target.ownerHistory.map((line, i) => (
                        <div key={i}>• {line}</div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Full Galactic News Feed */}
              <div className="p-4 rounded-xl bg-[#0d0f17] border border-zinc-800 space-y-2">
                <div className="text-xs font-black uppercase text-orange-400 flex items-center gap-1.5">
                  <Newspaper className="w-4 h-4" /> JORNAL GALÁCTICO — HISTÓRICO DE NOTÍCIAS ({career.leagueNews?.length ?? 0})
                </div>
                <div className="max-h-56 overflow-y-auto space-y-1 text-[11px] text-zinc-300">
                  {(career.leagueNews ?? []).map((n, i) => (
                    <div key={i} className="px-2.5 py-1.5 rounded bg-zinc-950 border-l-2 border-orange-500/60">
                      {n}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* PRE-RACE DAMAGED CAR WARNING MODAL (#3) */}
      {damageWarnPending && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 font-mono">
          <div className="max-w-md w-full p-5 rounded-2xl bg-[#141018] border-2 border-amber-500/70 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2.5 text-amber-400 font-black text-sm uppercase">
              <AlertTriangle className="w-5 h-5 shrink-0" /> CARRO AVARIADO NA LARGADA!
            </div>
            <div className="text-xs text-zinc-200 space-y-1.5">
              <p>Você tem carro(s) pronto(s) para largar sem conserto completo:</p>
              {damagedStartingCars.map((c) => (
                <div key={c.id} className="px-2.5 py-1.5 rounded bg-zinc-950 border border-amber-500/40 text-amber-300 font-bold">
                  • {c.label}: {c.currentHp}/{c.maxHp} HP ({Math.round((c.currentHp / Math.max(1, c.maxHp)) * 100)}%)
                </div>
              ))}
              <p className="text-zinc-400 text-[11px]">
                Quer ir para a Oficina consertar (com slider parcial) ou arriscar largar assim mesmo?
              </p>
            </div>

            <label className="flex items-center gap-2 text-[11px] text-zinc-400 cursor-pointer">
              <input
                type="checkbox"
                checked={dontShowDamageWarnAgain}
                onChange={(e) => setDontShowDamageWarnAgain(e.target.checked)}
                className="accent-amber-400"
              />
              Não mostrar este aviso novamente
            </label>

            <div className="flex flex-wrap justify-end gap-2 text-xs">
              <button
                onClick={() => {
                  setDamageWarnPending(null);
                  setTab('workshop');
                }}
                className="px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer"
              >
                Ir pra Oficina
              </button>
              <button
                onClick={() => setDamageWarnPending(null)}
                className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={confirmDamagedLaunch}
                className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-black uppercase cursor-pointer"
              >
                Largar Assim Mesmo!
              </button>
            </div>
          </div>
        </div>
      )}
      {/* END-OF-SEASON GRAND SUMMARY MODAL (shown first at season_transition & reopenable in offseason!) */}
      {(career.phase === 'season_transition' || career.phase === 'offseason') &&
        career.lastSeasonSummary &&
        dismissedSummarySeason !== career.lastSeasonSummary.seasonNumber && (
          <SeasonSummaryModal
            summary={career.lastSeasonSummary}
            career={career}
            onInspectHuman={(id) => setDossierHumanId(id)}
            onClose={() => setDismissedSummarySeason(career.lastSeasonSummary!.seasonNumber)}
          />
        )}

      {/* GLOBAL HUMAN DOSSIER MODAL (clickable from ANY portrait in the game!) */}
      {dossierHumanId && career.worldHumans[dossierHumanId] && (
        <HumanDossierModal
          human={career.worldHumans[dossierHumanId]}
          career={career}
          onClose={() => setDossierHumanId(null)}
        />
      )}

      {/* CLICKABLE HEADER FINANCE LEDGER & CONSERVATIVE CASHFLOW FORECAST MODAL */}
      {showFinanceLedger && (
        <FinanceLedgerModal career={career} onClose={() => setShowFinanceLedger(false)} />
      )}
    </div>
  );
};
