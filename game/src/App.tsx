import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bomb,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Crosshair,
  Eye,
  Flame,
  Gauge,
  Music,
  Pause,
  Play,
  Radio,
  Rocket,
  RotateCcw,
  ShieldAlert,
  Shuffle,
  Skull,
  Tag,
  Tv,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { BALANCE_CONFIG } from './sim/balanceConfig';
import { createRaceController, type RaceController } from './sim/raceEngine';
import { getEffectiveSkill, TRAITS } from './sim/data';
import type { DriverProfile, RacerCarOverride, RaceState, RacerState } from './sim/types';
import { getAllAvailableTracks } from './sim/tracks';
import {
  applyRaceResultToSeason,
  assignEarnedTitle,
  autoAssignPendingTitles,
  createSeason,
  getActiveGridDrivers,
  simulateNextSeasonRaceHeadless,
  type SeasonState,
} from './sim/seasonEngine';
import {
  advanceAuctionStage,
  advanceFromSeasonTransition,
  allocateHumanXp,
  applyCareerRaceResult,
  assignCareerEarnedTitle,
  assignHumanRole,
  buildCareerRaceConfig,
  buyCarUpgrade,
  buyGarageCar,
  chooseLegacyModel,
  buyHumanConsumable,
  buyMarketHuman,
  cancelSponsor,
  clearCareerBet,
  closeCurrentAuctionLot,
  computeBetOddsForGrid,
  createCareer,
  downgradeTeamFacility,
  downgradeTeamHousing,
  fastForwardCurrentAuctionLot,
  finalizeSetupAndStartSeason,
  getPlayerTeam,
  passFranchiseAuction,
  placeCareerBet,
  placeFranchiseAuctionBid,
  placePlayerAuctionBid,
  proceedFromPostRace,
  repairOrRebuildCar,
  selectSponsorClause,
  sellGarageCar,
  sellTeamHuman,
  setTeamRationLevel,
  signSponsor,
  simulateNextCareerRaceHeadless,
  skipEntireAuction,
  startPlayerHumanAuction,
  surrenderToMafiaDebt,
  tickAiAuctionBid,
  unlockSecondCarSlot,
  upgradeTeamFacility,
  upgradeTeamHousing,
} from './sim/careerEngine';
import type { CareerState } from './sim/careerTypes';
import { loadCareerFromLocalStorage, saveCareerToLocalStorage } from './sim/saveStorage';
import { MODELS } from './sim/carCatalog';
import { getArchetypeLabel, RaceScene } from './renderer/RaceScene';
import { audioMixer } from './audio/audioMixer';
import { musicEngine } from './audio/musicEngine';
import { VoiceDirector } from './audio/voiceDirector';
import type { Line } from './audio/voiceManifest';
import { BoothControls, Subtitle } from './components/Booth';
import { SfxMixer } from './components/SfxMixer';
import { sfxEngine } from './audio/sfxEngine';
import { soundEngine } from './audio/soundEngine';
import { useI18n } from './i18n';
import { PostRaceModal } from './components/PostRaceModal';
import { SeasonHub } from './components/SeasonHub';
import { TitleAndIntroScreen } from './components/career/TitleAndIntroScreen';
import { CareerHub } from './components/career/CareerHub';
import { SkillTooltipWrap } from './components/career/SkillBadgeTooltip';
import { TrackEditorView } from './components/TrackEditorView';
import { ParisAssetShowcase } from './components/ParisAssetShowcase';
import { ParisBakedPilotView } from './components/ParisBakedPilotView';

const GRID_OPTIONS = [12, 16, 20, 24] as const;
const LAP_OPTIONS = [4, 6, 8] as const;
const SPEED_OPTIONS = [1, 2, 4] as const;

interface ActiveRaceSetup {
  mode: 'career' | 'season' | 'quick';
  stageIndex?: number;
  stageLabel?: string;
  seed: number;
  gridSize: number;
  totalLaps: number;
  trackId: string;
  customDrivers?: DriverProfile[];
  carOverrides?: Record<string, RacerCarOverride>;
  alliedTeamPairs?: Array<[string, string]>;
  focusTeamId?: string;
}

export const App: React.FC = () => {
  // Top-level Phase 3 & 4 navigation: Title Screen <-> Career Manager <-> Sandbox/Lab <-> Track Editor <-> Paris 3D Lab <-> Live 3D Race
  const [screenMode, setScreenMode] = useState<'title' | 'career' | 'sandbox' | 'track_editor' | 'paris_showcase' | 'paris_pilot'>(() => {
    if (typeof window !== 'undefined') {
      const qs = new URLSearchParams(window.location.search);
      if (qs.get('showcase') === 'paris-pilot') return 'paris_pilot';
      if (qs.get('showcase') === 'paris') return 'paris_showcase';
      if (qs.get('editor') === 'paris-gp') return 'track_editor';
    }
    return 'title';
  });
  const [career, setCareer] = useState<CareerState | null>(() => loadCareerFromLocalStorage());
  const careerRef = useRef<CareerState | null>(career);
  careerRef.current = career;

  const updateCareer = useCallback((updater: (prev: CareerState) => CareerState) => {
    setCareer((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      careerRef.current = next;
      saveCareerToLocalStorage(next);
      return next;
    });
  }, []);

  const handleTickAiAuction = useCallback((): { didBid: boolean; allAiPassed: boolean } => {
    const cur = careerRef.current;
    if (!cur) return { didBid: false, allAiPassed: true };
    const res = tickAiAuctionBid(cur);
    careerRef.current = res.career;
    saveCareerToLocalStorage(res.career);
    setCareer(res.career);
    return { didBid: res.didBid, allAiPassed: res.allAiPassed };
  }, []);

  // Phase 2 Sandbox Season state
  const [season, setSeason] = useState<SeasonState>(() =>
    createSeason({ seed: 2077, gridSize: 12, lapsPerRace: 4, totalRaces: 8 })
  );
  const [simulatingLabel, setSimulatingLabel] = useState<string | null>(null);
  const [activeRaceSetup, setActiveRaceSetup] = useState<ActiveRaceSetup | null>(null);

  // Live 3D race refs & states
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<RaceScene | null>(null);
  const controllerRef = useRef<RaceController | null>(null);

  const [speech,setSpeech] = useState<Line|null>(null);
  const [paused, setPaused] = useState<boolean>(false);
  const { t, localeMeta, cycleLocale } = useI18n();
  const [simSpeed, setSimSpeed] = useState<number>(1);
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => audioMixer.isSfxMuted());
  const [musicMuted, setMusicMuted] = useState<boolean>(() => audioMixer.isMusicMuted());
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [tvReplayEnabled, setTvReplayEnabled] = useState<boolean>(true);
  const [replayBannerText, setReplayBannerText] = useState<string | null>(null);
  const [liveBetOpen, setLiveBetOpen] = useState<boolean>(false);
  const [liveBetRacerId, setLiveBetRacerId] = useState<string>('');
  const [liveBetKind, setLiveBetKind] = useState<'win' | 'podium'>('podium');
  const [liveBetStake, setLiveBetStake] = useState<number>(250);
  const [standingsCollapsed, setStandingsCollapsed] = useState<boolean>(false);
  const [showSummaryModal, setShowSummaryModal] = useState<boolean>(false);

  const [selectedRacerId, setSelectedRacerId] = useState<string | null>(null);
  const [followMode, setFollowMode] = useState<boolean>(false);
  const [, setTick] = useState<number>(0);

  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const simSpeedRef = useRef(simSpeed);
  simSpeedRef.current = simSpeed;
  const tvReplayEnabledRef = useRef(tvReplayEnabled);
  tvReplayEnabledRef.current = tvReplayEnabled;
  const followModeRef = useRef(followMode);
  followModeRef.current = followMode;
  const selectedRacerIdRef = useRef(selectedRacerId);
  selectedRacerIdRef.current = selectedRacerId;
  const replayStateRef = useRef<{
    activeUntil: number;
  } | null>(null);
  const lastSoundEventIdRef = useRef<number>(0);
  const prevFinishedRef = useRef<boolean>(false);
  const prevWeaponsUnlockedRef = useRef<boolean>(false);

  // ---- Season Hub Actions ----

  const handleStartLiveStage = () => {
    if (season.completed) return;
    const raceMeta = season.races[season.currentRaceIndex];
    const activeDrivers = getActiveGridDrivers(season);
    if (activeDrivers.length < 2) return;
    setActiveRaceSetup({
      mode: 'season',
      stageIndex: season.currentRaceIndex,
      stageLabel: `Etapa ${raceMeta.raceNumber}/8`,
      seed: raceMeta.raceSeed,
      gridSize: activeDrivers.length,
      totalLaps: raceMeta.laps,
      trackId: raceMeta.trackId,
      customDrivers: activeDrivers,
    });
  };

  const handleOpenQuickRace = (trackId?: string) => {
    setActiveRaceSetup({
      mode: 'quick',
      seed: 2077,
      gridSize: season.config.gridSize,
      totalLaps: 6,
      trackId: typeof trackId === 'string' && trackId.trim() ? trackId : 'paris-2077',
    });
  };

  const handleSimulateOneStage = async () => {
    if (season.completed || simulatingLabel) return;
    const raceMeta = season.races[season.currentRaceIndex];
    setSimulatingLabel(`Simulando Etapa ${raceMeta.raceNumber}/8 (${raceMeta.trackName})...`);
    await new Promise((res) => setTimeout(res, 25));
    setSeason((prev) => simulateNextSeasonRaceHeadless(prev));
    setSimulatingLabel(null);
  };

  const handleSimulateFullSeason = async () => {
    if (season.completed || simulatingLabel) return;
    let current = season;
    while (!current.completed) {
      const raceMeta = current.races[current.currentRaceIndex];
      setSimulatingLabel(`Simulando Etapa ${raceMeta.raceNumber}/8 — ${raceMeta.trackName}...`);
      await new Promise((res) => setTimeout(res, 20));
      current = simulateNextSeasonRaceHeadless(current);
      setSeason(current);
    }
    setSimulatingLabel(null);
  };

  const handleNewSeason = (gridSize: number, lapsPerRace: number, seed: number) => {
    setSimulatingLabel(null);
    setActiveRaceSetup(null);
    setSeason(createSeason({ seed, gridSize, lapsPerRace, totalRaces: 8 }));
  };

  // ---- Phase 3 Career Actions ----

  const handleStartCareerLiveStage = () => {
    if (!career || career.phase !== 'pre_race' || career.seasonCompleted) return;
    const cfg = buildCareerRaceConfig(career);
    if (!cfg) return;
    const raceMeta = career.races[career.currentRaceIndex];
    setActiveRaceSetup({
      mode: 'career',
      stageIndex: career.currentRaceIndex,
      stageLabel: `T${career.seasonNumber} • Etapa ${raceMeta.raceNumber}/8`,
      seed: cfg.seed,
      gridSize: cfg.gridSize,
      totalLaps: cfg.totalLaps,
      trackId: cfg.trackId,
      customDrivers: cfg.customDrivers,
      carOverrides: cfg.carOverrides,
      alliedTeamPairs: cfg.alliedTeamPairs,
      focusTeamId: career.playerTeamId,
    });
  };

  const handleSimulateCareerStage = async () => {
    if (!career || career.phase !== 'pre_race' || simulatingLabel) return;
    const raceMeta = career.races[career.currentRaceIndex];
    setSimulatingLabel(`Simulando T${career.seasonNumber} E${raceMeta.raceNumber}/8 (${raceMeta.trackName})...`);
    await new Promise((res) => setTimeout(res, 25));
    updateCareer((prev) => simulateNextCareerRaceHeadless(prev));
    setSimulatingLabel(null);
  };

  const handleSimulateCareerRestOfSeason = async () => {
    if (!career || simulatingLabel) return;
    let current = career;
    while (
      !current.seasonCompleted &&
      current.phase !== 'season_transition' &&
      current.phase !== 'offseason' &&
      current.phase !== 'game_over'
    ) {
      const raceMeta = current.races[current.currentRaceIndex];
      if (!raceMeta) break;
      setSimulatingLabel(`Simulando T${current.seasonNumber} E${raceMeta.raceNumber}/8 — ${raceMeta.trackName}...`);
      await new Promise((res) => setTimeout(res, 20));
      current = simulateNextCareerRaceHeadless(current);
      if (current.phase === 'post_race') {
        current = proceedFromPostRace(current);
      }
      saveCareerToLocalStorage(current);
      setCareer(current);
    }
    setSimulatingLabel(null);
  };

  // ---- Live 3D Race Mount & Simulation Loop ----

  const initRaceController = useCallback((setup: ActiveRaceSetup) => {
    const ctrl = createRaceController({
      seed: setup.seed,
      gridSize: setup.gridSize,
      totalLaps: setup.totalLaps,
      trackId: setup.trackId,
      customDrivers: setup.customDrivers,
      carOverrides: setup.carOverrides,
      alliedTeamPairs: setup.alliedTeamPairs,
    });
    ctrl.state.trackCues = [];
    ctrl.state.scraping = new Map();
    controllerRef.current = ctrl;
    lastSoundEventIdRef.current = ctrl.state.events[0]?.id ?? 0;
    prevFinishedRef.current = false;
    prevWeaponsUnlockedRef.current = false;
    replayStateRef.current = null;
    audioMixer.setReplayDucking(false);
    setReplayBannerText(null);
    setLiveBetOpen(false);
    void musicEngine.playForTrack(ctrl.state.track.id);
    sfxEngine.startRace();

    if (sceneRef.current) {
      sceneRef.current.clearDynamic();
      sceneRef.current.loadTrack(ctrl.state.track);
      sceneRef.current.resetCamera();
    }

    const playerRacer = setup.focusTeamId
      ? ctrl.state.racers.find((r) => r.driver.teamId === setup.focusTeamId)
      : null;

    setPaused(false);
    setFollowMode(false);
    setSelectedRacerId(playerRacer?.id ?? ctrl.state.racers[0]?.id ?? null);
    setShowSummaryModal(false);
    setTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!activeRaceSetup) return;
    const el = mountRef.current;
    if (!el) return;

    const raceScene = new RaceScene(el, (clickedRacerId) => {
      setSelectedRacerId(clickedRacerId);
      setFollowMode(true);
      raceScene.setFollowRacer(clickedRacerId);
    }, () => {
      followModeRef.current = false;
      setFollowMode(false);
    });
    sceneRef.current = raceScene;
    raceScene.setShowLabels(showLabels);

    initRaceController(activeRaceSetup);
    const booth = new VoiceDirector(setSpeech,activeRaceSetup.focusTeamId,
      activeRaceSetup.mode==='career'?careerRef.current??undefined:undefined);

    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;
    let uiTimer = 0;
    let sfxTimer = 0;
    const FIXED_DT = 1 / 60;

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      const rawDt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const ctrl = controllerRef.current;
      if (!ctrl) return;

      // TV Replay 8K slow-mo active timer management
      let effectiveSpeed = simSpeedRef.current;
      if (replayStateRef.current) {
        if (now < replayStateRef.current.activeUntil && !ctrl.state.finished) {
          effectiveSpeed = 0.35;
        } else {
          replayStateRef.current = null;
          audioMixer.setReplayDucking(false);
          setReplayBannerText(null);
          if (followModeRef.current && selectedRacerIdRef.current) {
            raceScene.setFollowRacer(selectedRacerIdRef.current);
          } else {
            raceScene.setFollowRacer(null);
          }
        }
      }

      if (!pausedRef.current) {
        accumulator += rawDt * effectiveSpeed;
        let steps = 0;
        while (accumulator >= FIXED_DT && steps < 4) {
          ctrl.step(FIXED_DT);
          sfxEngine.stepMotors(ctrl.state, FIXED_DT);
          accumulator -= FIXED_DT;
          steps++;
        }
        if (steps >= 4) accumulator = 0;
      }

      const newEvents = ctrl.state.events
        .filter((ev) => ev.id > lastSoundEventIdRef.current)
        .reverse();
      booth.tick(ctrl.state,newEvents,rawDt,pausedRef.current);
      for (const latestEvent of newEvents) {
        if (latestEvent.id > lastSoundEventIdRef.current) {
          lastSoundEventIdRef.current = latestEvent.id;
        }
        if (latestEvent.kind === 'kill' || latestEvent.kind === 'famous_kill') {
          sfxEngine.playExplosion(true, true);
          if (tvReplayEnabledRef.current && !ctrl.state.finished) {
            if (!replayStateRef.current) {
              replayStateRef.current = {
                activeUntil: now + 1650,
              };
            } else {
              replayStateRef.current.activeUntil = now + 1650;
            }
            if (latestEvent.focusX !== undefined && latestEvent.focusZ !== undefined) {
              raceScene.setFollowRacer(null);
              raceScene.focusPoint(latestEvent.focusX, latestEvent.focusZ);
            } else if (latestEvent.focusRacerId) {
              raceScene.setFollowRacer(latestEvent.focusRacerId);
            }
            setReplayBannerText(latestEvent.text);
            audioMixer.setReplayDucking(true);
          }
        } else if (latestEvent.kind === 'mine') {
          const eventRacer = latestEvent.focusRacerId
            ? ctrl.state.racers.find((r) => r.id === latestEvent.focusRacerId)
            : null;
          const isPrimary =
            (activeRaceSetup.focusTeamId !== undefined &&
              eventRacer?.driver.teamId === activeRaceSetup.focusTeamId) ||
            (followModeRef.current && latestEvent.focusRacerId === selectedRacerIdRef.current);
          sfxEngine.playExplosion(false, isPrimary || Boolean(replayStateRef.current));
        } else if (latestEvent.kind === 'drop' || latestEvent.kind === 'camarote') {
          soundEngine.playSponsorDrop();
        } else if (latestEvent.kind === 'lucky_save') {
          soundEngine.playLuckySave();
        }
      }

      if (ctrl.state.weaponsUnlocked && !prevWeaponsUnlockedRef.current) {
        prevWeaponsUnlockedRef.current = true;
        setLiveBetOpen(false);
        sfxEngine.playWeaponsUnlocked();
      }

      if (ctrl.state.finished && !prevFinishedRef.current) {
        prevFinishedRef.current = true;
        replayStateRef.current = null;
        audioMixer.setReplayDucking(false);
        setReplayBannerText(null);
        setShowSummaryModal(true);
      }

      // After a replay, keep the camera, HUD and engine on the same surviving car.
      if (followModeRef.current && !replayStateRef.current && !ctrl.state.finished) {
        const racers = ctrl.state.racers;
        const target = racers.find(r => r.id === selectedRacerIdRef.current);
        if (!target?.alive || target.finished) {
          const active = racers.filter(r => r.alive && !r.finished);
          const next = active.find(r => r.driver.teamId === activeRaceSetup.focusTeamId)
            ?? active.sort((a, b) => b.totalDistance - a.totalDistance)[0];
          if (next) {
            selectedRacerIdRef.current = next.id;
            setSelectedRacerId(next.id);
            raceScene.setFollowRacer(next.id);
          }
        }
      }
      raceScene.syncState(ctrl.state, pausedRef.current ? 0 : rawDt * Math.min(2, effectiveSpeed), sfxEngine.exhaustPops);
      sfxEngine.exhaustPops.clear();

      const sfxFrameCtx = {
        state: ctrl.state,
        followMode: followModeRef.current,
        followRacerId: selectedRacerIdRef.current,
        playerTeamId: activeRaceSetup.focusTeamId ?? null,
        paused: pausedRef.current,
        inReplay: Boolean(replayStateRef.current),
        cameraFocus: raceScene.getCameraFocus(),
      };
      // 1:1 gunfire sync runs every animation frame (zero polling jitter)
      sfxEngine.syncTrackFrame(sfxFrameCtx);
      sfxEngine.syncGunfireFrame(sfxFrameCtx);

      sfxTimer += rawDt;
      if (sfxTimer >= 0.05) {
        sfxTimer = 0;
        sfxEngine.updateFrame(sfxFrameCtx);
      }
      sfxEngine.syncMotor(sfxFrameCtx);

      uiTimer += rawDt;
      if (uiTimer >= 0.08) {
        uiTimer = 0;
        setTick((t) => (t + 1) % 1000000);
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      musicEngine.stop();
      booth.stop();
      sfxEngine.stopRace();
      audioMixer.setReplayDucking(false);
      raceScene.dispose();
      sceneRef.current = null;
      controllerRef.current = null;
    };
  }, [activeRaceSetup, initRaceController]);

  // Keyboard shortcuts during live 3D race
  useEffect(() => {
    if (!activeRaceSetup) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const ctrl = controllerRef.current;
      if (!ctrl) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === '1') {
        if (ctrl.fireCamaroteWeapon('gun')) {
          setTick((t) => t + 1);
        }
      } else if (e.key === '2') {
        if (ctrl.fireCamaroteWeapon('missile')) {
          setTick((t) => t + 1);
        }
      } else if (e.key === '3') {
        if (ctrl.fireCamaroteWeapon('mine')) {
          setTick((t) => t + 1);
        }
      } else if (e.key === '4') {
        if (ctrl.triggerCamaroteStim('adrenaline')) {
          soundEngine.playSponsorDrop();
          setTick((t) => t + 1);
        }
      } else if (e.key === '5') {
        if (ctrl.triggerCamaroteStim('neural_shock')) {
          soundEngine.playLuckySave();
          setTick((t) => t + 1);
        }
      } else if (e.key.toLowerCase() === 'c') {
        setFollowMode((prev) => {
          const next = !prev;
          sceneRef.current?.setFollowRacer(next ? selectedRacerId : null);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeRaceSetup, selectedRacerId]);

  // Render Title Screen, Career Hub, or Phase 2 Sandbox Hub when not in a live 3D race
  if (!activeRaceSetup) {
    if (screenMode === 'title') {
      return (
        <TitleAndIntroScreen
          savedCareer={career}
          onContinueCareer={() => setScreenMode('career')}
          onStartNewCareer={(opts) => {
            const fresh = createCareer(opts);
            saveCareerToLocalStorage(fresh);
            setCareer(fresh);
            setScreenMode('career');
          }}
          onImportCareer={(imported) => {
            saveCareerToLocalStorage(imported);
            setCareer(imported);
            setScreenMode('career');
          }}
          onOpenSandbox={() => setScreenMode('sandbox')}
          onOpenTrackEditor={() => setScreenMode('track_editor')}
          onOpenParisShowcase={() => setScreenMode('paris_showcase')}
        />
      );
    }

    if (screenMode === 'paris_pilot') {
      return <ParisBakedPilotView onBack={() => setScreenMode('title')} />;
    }

    if (screenMode === 'paris_showcase') {
      return (
        <ParisAssetShowcase
          onBack={() => setScreenMode('title')}
          onOpenParisRace={() => handleOpenQuickRace('paris-2077')}
        />
      );
    }

    if (screenMode === 'track_editor') {
      const wantsParisGp =
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('editor') === 'paris-gp';
      return (
        <TrackEditorView
          onBack={() => setScreenMode('title')}
          onTestTrack={(trackId) => handleOpenQuickRace(trackId)}
          initialPreset={wantsParisGp ? 'paris_gp_night' : undefined}
        />
      );
    }

    if (screenMode === 'career' && career) {
      return (
        <CareerHub
          career={career}
          simulatingLabel={simulatingLabel}
          onStartLiveStage={handleStartCareerLiveStage}
          onSimulateStage={handleSimulateCareerStage}
          onSimulateRestOfSeason={handleSimulateCareerRestOfSeason}
          onBid={(inc) => updateCareer((prev) => placePlayerAuctionBid(prev, inc))}
          onTickAiAuction={handleTickAiAuction}
          onCloseAuctionLot={() => updateCareer((prev) => closeCurrentAuctionLot(prev))}
          onFastForwardAuctionLot={() => updateCareer((prev) => fastForwardCurrentAuctionLot(prev))}
          onStartPlayerAuction={(hId, mult) => updateCareer((prev) => startPlayerHumanAuction(prev, hId, mult))}
          onAdvanceAuctionStage={() => updateCareer((prev) => advanceAuctionStage(prev))}
          onSkipAuction={() => updateCareer((prev) => skipEntireAuction(prev))}
          onBuyHuman={(id) => updateCareer((prev) => buyMarketHuman(prev, id))}
          onSellHuman={(id) => updateCareer((prev) => sellTeamHuman(prev, id))}
          onBuyCar={(id) => updateCareer((prev) => buyGarageCar(prev, id))}
          onChooseModel={(carId, id) => updateCareer((prev) => chooseLegacyModel(prev, carId, id))}
          onSellCar={(carId) => updateCareer((prev) => sellGarageCar(prev, carId))}
          onUnlockSecondSlot={() => updateCareer((prev) => unlockSecondCarSlot(prev))}
          onBuyUpgrade={(carId, key) => updateCareer((prev) => buyCarUpgrade(prev, carId, key))}
          onRepairCar={(carId, targetHp) => updateCareer((prev) => repairOrRebuildCar(prev, carId, targetHp))}
          onAssignRole={(hId, role, carId) => updateCareer((prev) => assignHumanRole(prev, hId, role, carId))}
          onUpgradeHousing={() => updateCareer((prev) => upgradeTeamHousing(prev))}
          onDowngradeHousing={() => updateCareer((prev) => downgradeTeamHousing(prev))}
          onUpgradeFacility={(fKey) => updateCareer((prev) => upgradeTeamFacility(prev, fKey))}
          onDowngradeFacility={(fKey) => updateCareer((prev) => downgradeTeamFacility(prev, fKey))}
          onSetRation={(lvl) => updateCareer((prev) => setTeamRationLevel(prev, lvl))}
          onBuyConsumable={(hId, cid) => updateCareer((prev) => buyHumanConsumable(prev, hId, cid))}
          onSignSponsor={(bId) => updateCareer((prev) => signSponsor(prev, bId))}
          onCancelSponsor={() => updateCareer((prev) => cancelSponsor(prev))}
          onSelectClause={(cId) => updateCareer((prev) => selectSponsorClause(prev, cId))}
          onPlaceBet={(rId, kind, stake) => updateCareer((prev) => placeCareerBet(prev, rId, kind, stake))}
          onClearBet={() => updateCareer((prev) => clearCareerBet(prev))}
          onBidFranchise={() => updateCareer((prev) => placeFranchiseAuctionBid(prev))}
          onPassFranchise={() => updateCareer((prev) => passFranchiseAuction(prev))}
          onAdvanceSeasonTransition={() => updateCareer((prev) => advanceFromSeasonTransition(prev))}
          onSurrenderMafia={() => updateCareer((prev) => surrenderToMafiaDebt(prev))}
          onFinalizeSeasonStart={() => updateCareer((prev) => finalizeSetupAndStartSeason(prev))}
          onAllocateXp={(hId, sk) => updateCareer((prev) => allocateHumanXp(prev, hId, sk))}
          onPickTitle={(hId, title) => updateCareer((prev) => assignCareerEarnedTitle(prev, hId, title))}
          onProceedPostRace={() => updateCareer((prev) => proceedFromPostRace(prev))}
          onBackToTitle={() => setScreenMode('title')}
        />
      );
    }

    return (
      <SeasonHub
        season={season}
        simulatingLabel={simulatingLabel}
        onStartLiveStage={handleStartLiveStage}
        onSimulateOneStage={handleSimulateOneStage}
        onSimulateFullSeason={handleSimulateFullSeason}
        onPickTitle={(driverId, title) => setSeason((prev) => assignEarnedTitle(prev, driverId, title))}
        onAutoAssignTitles={() => setSeason((prev) => autoAssignPendingTitles(prev))}
        onNewSeason={handleNewSeason}
        onOpenQuickRace={() => handleOpenQuickRace()}
        onBackToTitle={() => setScreenMode('title')}
      />
    );
  }

  const ctrl = controllerRef.current;
  const state: RaceState | null = ctrl?.state ?? null;
  const standings: RacerState[] = ctrl ? ctrl.getStandings() : [];
  const aliveCount = state ? state.racers.filter((r) => r.alive).length : 0;
  const leaderLap = standings[0]?.lap ?? 1;

  const selectedRacer =
    state && selectedRacerId
      ? state.racers.find((r) => r.id === selectedRacerId) ?? standings[0] ?? null
      : standings[0] ?? null;

  const selectedMotor = selectedRacer?.alive && !selectedRacer.finished ? sfxEngine.getMotor(selectedRacer) : null;
  const camaroteRacer =
    state && state.camaroteRacerId
      ? state.racers.find((r) => r.id === state.camaroteRacerId) ?? null
      : null;

  const camaroteLockedTarget =
    state && camaroteRacer && camaroteRacer.lockTargetId
      ? state.racers.find((r) => r.id === camaroteRacer.lockTargetId && r.alive) ?? null
      : null;

  const handleSelectRacer = (racerId: string, shouldFollow = true) => {
    setSelectedRacerId(racerId);
    if (shouldFollow) {
      setFollowMode(true);
      sceneRef.current?.setFollowRacer(racerId);
    }
  };

  const handleEnterCamarote = (racerId: string) => {
    if (!ctrl) return;
    ctrl.setCamaroteRacer(racerId);
    ctrl.setCamaroteAutoFire(false);
    setSelectedRacerId(racerId);
    setFollowMode(true);
    sceneRef.current?.setFollowRacer(racerId);
    setTick((t) => t + 1);
  };

  const handleExitCamarote = () => {
    if (!ctrl) return;
    ctrl.setCamaroteRacer(null);
    setTick((t) => t + 1);
  };

  const handleToggleAutoFire = () => {
    if (!ctrl || !state) return;
    ctrl.setCamaroteAutoFire(!state.camaroteAutoFire);
    setTick((t) => t + 1);
  };

  const handleToggleSfxMute = () => {
    const next = !sfxMuted;
    setSfxMuted(next);
    audioMixer.setSfxMuted(next);
  };

  const handleToggleMusicMute = () => {
    const next = !musicMuted;
    setMusicMuted(next);
    audioMixer.setMusicMuted(next);
  };

  const handleToggleLabels = () => {
    const next = !showLabels;
    setShowLabels(next);
    sceneRef.current?.setShowLabels(next);
  };

  const handleOverviewCamera = () => {
    setFollowMode(false);
    sceneRef.current?.resetCamera();
  };

  const handleFireCamarote = (weapon: 'gun' | 'missile' | 'mine') => {
    if (!ctrl) return;
    const fired = ctrl.fireCamaroteWeapon(weapon);
    if (fired) {
      // Gun & missile audio are triggered 1:1 by syncGunfireFrame / projectile detection (no duplicate!)
      setTick((t) => t + 1);
    }
  };

  const handleCamaroteStim = (kind: 'adrenaline' | 'neural_shock') => {
    if (!ctrl) return;
    const triggered = ctrl.triggerCamaroteStim(kind);
    if (triggered) {
      if (kind === 'adrenaline') soundEngine.playSponsorDrop();
      else soundEngine.playLuckySave();
      setTick((t) => t + 1);
    }
  };

  const handleCommitSeasonStage = () => {
    if (activeRaceSetup.mode === 'season' && activeRaceSetup.stageIndex !== undefined && state) {
      setSeason((prev) => applyRaceResultToSeason(prev, activeRaceSetup.stageIndex!, state));
    } else if (activeRaceSetup.mode === 'career' && state) {
      updateCareer((prev) => applyCareerRaceResult(prev, state));
    }
    setActiveRaceSetup(null);
  };

  const updateQuickRace = (patch: Partial<ActiveRaceSetup>) => {
    setActiveRaceSetup((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#09090d]">
      <div ref={mountRef} className="fixed inset-0 z-0 cursor-grab active:cursor-grabbing" />
      <div className="fixed inset-0 z-10 pointer-events-none broadcast-scanlines opacity-25" />

      {/* TOP BROADCAST HEADER */}
      <header className="fixed top-0 left-0 right-0 z-30 h-13 px-3 bg-[#0a0b11]/90 backdrop-blur-md border-b border-orange-500/35 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={() => setActiveRaceSetup(null)}
            title="Voltar ao Hub da Temporada"
            className="px-2 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-mono font-bold flex items-center gap-1 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> HUB
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shadow-[0_0_8px_#ef4444] shrink-0" />
            <div className="leading-none truncate">
              <div className="text-sm font-black tracking-wider text-white truncate">
                {state?.track.name ?? 'MAD EARTH'}
                {activeRaceSetup.stageLabel && (
                  <span className="text-orange-400 ml-1.5 text-xs">({activeRaceSetup.stageLabel})</span>
                )}
              </div>
              <div className="text-[10px] font-mono text-zinc-400 tracking-widest uppercase truncate">
                MAD EARTH GRAND PRIX • {state?.track.profileTag ?? 'AO VIVO'}
              </div>
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-1.5 pl-2.5 border-l border-zinc-800 text-[11px] font-mono">
            <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-orange-300 font-bold whitespace-nowrap">
              V{leaderLap}/{activeRaceSetup.totalLaps}
            </span>
            <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-emerald-400 font-bold whitespace-nowrap">
              {aliveCount}/{activeRaceSetup.gridSize}
            </span>
            <span
              className={`px-2 py-0.5 rounded border font-bold whitespace-nowrap ${
                state?.weaponsUnlocked
                  ? 'bg-red-500/20 border-red-500/60 text-red-300'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-400'
              }`}
              title="Armas ficam travadas na Volta 1 e liberam na Volta 2"
            >
              {state?.weaponsUnlocked ? '🔥 ON' : '🔒 V2'}
            </span>
            <span className="hidden xl:flex px-2 py-0.5 rounded bg-zinc-900 border border-cyan-500/30 text-cyan-300 font-bold items-center gap-1 whitespace-nowrap">
              <Tv className="w-3 h-3" /> {(state?.totalAudience ?? 0).toLocaleString('pt-BR')}M
            </span>
            {sceneRef.current && (() => {
              const p = sceneRef.current.getPerfStats();
              return (
                <span
                  data-testid="race-perf-hud"
                  className={`hidden 2xl:inline-block px-2 py-0.5 rounded bg-zinc-950/90 border text-[10px] font-bold whitespace-nowrap ${
                    p.fps >= 48
                      ? 'border-emerald-500/40 text-emerald-300'
                      : p.fps >= 30
                        ? 'border-amber-500/40 text-amber-300'
                        : 'border-red-500/50 text-red-300'
                  }`}
                >
                  {p.fps} FPS • {p.calls} calls • {(p.triangles / 1000).toFixed(0)}k tris
                </span>
              );
            })()}
          </div>
        </div>

        {/* Playback & Camera Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setPaused((p) => !p)}
            title={t('race.pauseTitle')}
            className={`px-2.5 py-1.5 rounded text-xs font-mono font-bold flex items-center gap-1 border cursor-pointer ${
              paused
                ? 'bg-orange-600 border-orange-400 text-white'
                : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800'
            }`}
          >
            {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            {paused ? t('common.play') : t('common.pause')}
          </button>

          <div className="flex rounded overflow-hidden border border-zinc-700">
            {SPEED_OPTIONS.map((spd) => (
              <button
                key={spd}
                onClick={() => setSimSpeed(spd)}
                className={`px-2 py-1.5 text-xs font-mono font-bold cursor-pointer ${
                  simSpeed === spd
                    ? 'bg-orange-500 text-black'
                    : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          <button
            onClick={handleOverviewCamera}
            title={t('race.overviewCameraTitle')}
            className={`px-2.5 py-1.5 rounded text-xs font-mono border flex items-center gap-1 cursor-pointer ${
              !followMode
                ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-300'
                : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">{t('race.overviewCamera')}</span>
          </button>

          <button
            onClick={() => setTvReplayEnabled((v) => !v)}
            title={t('race.replayTitle')}
            className={`px-2 py-1.5 rounded text-[11px] font-mono font-bold border flex items-center gap-1 cursor-pointer ${
              tvReplayEnabled
                ? 'bg-red-600/25 border-red-400/70 text-red-200'
                : 'bg-zinc-950 border-zinc-800 text-zinc-500'
            }`}
          >
            <Clapperboard className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">{t('race.replayLabel')}</span>
          </button>

          <button
            onClick={handleToggleLabels}
            title={t('race.labelsTitle')}
            className={`p-1.5 rounded border cursor-pointer ${
              showLabels
                ? 'bg-zinc-800 border-zinc-600 text-zinc-100'
                : 'bg-zinc-950 border-zinc-800 text-zinc-500'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={handleToggleMusicMute}
            title={t('race.muteMusicTitle')}
            className={`p-1.5 rounded border cursor-pointer ${
              musicMuted
                ? 'bg-zinc-950 border-red-500/50 text-red-400'
                : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            <Music className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={handleToggleSfxMute}
            title={t('race.muteTitle')}
            className={`p-1.5 rounded border cursor-pointer ${
              sfxMuted
                ? 'bg-zinc-950 border-red-500/50 text-red-400'
                : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            {sfxMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          <BoothControls/>
          {activeRaceSetup.mode !== 'career' && <SfxMixer muted={sfxMuted} />}
          <button
            onClick={cycleLocale}
            title={t('common.switchLanguageTitle')}
            className="px-2 py-1.5 rounded bg-zinc-900 border border-zinc-700 text-[11px] font-mono font-bold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
          >
            {localeMeta.shortLabel}
          </button>
        </div>

        {/* Quick Race Track/Grid Controls OR Season Stage Info */}
        <div className="flex items-center gap-1.5 text-xs font-mono shrink-0">
          {activeRaceSetup.mode === 'quick' ? (
            <>
              <select
                aria-label={t('race.trackAria')}
                value={activeRaceSetup.trackId}
                onChange={(e) => updateQuickRace({ trackId: e.target.value })}
                className="h-[30px] px-2 rounded bg-zinc-900 border border-zinc-700 text-zinc-200 cursor-pointer"
              >
                {getAllAvailableTracks().map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>

              <select
                aria-label={t('race.gridAria')}
                value={activeRaceSetup.gridSize}
                onChange={(e) => updateQuickRace({ gridSize: Number(e.target.value) })}
                className="h-[30px] px-2 rounded bg-zinc-900 border border-zinc-700 text-zinc-200 cursor-pointer"
              >
                {GRID_OPTIONS.map((n) => (
                  <option key={n} value={n}>
                    {t('race.gridOption', { count: n })}
                  </option>
                ))}
              </select>

              <button
                onClick={() => {
                  const nextIdx =
                    (LAP_OPTIONS.indexOf(activeRaceSetup.totalLaps as 4 | 6 | 8) + 1) % LAP_OPTIONS.length;
                  updateQuickRace({ totalLaps: LAP_OPTIONS[nextIdx] });
                }}
                className="hidden sm:flex items-center justify-center h-[30px] px-2 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold cursor-pointer"
              >
                {t('race.lapsShort', { count: activeRaceSetup.totalLaps })}
              </button>

              <button
                onClick={() => updateQuickRace({ seed: activeRaceSetup.seed })}
                title={t('race.restartSeedTitle')}
                className="p-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={() => updateQuickRace({ seed: Math.floor(1000 + Math.random() * 90000) })}
                className="px-2.5 py-1.5 rounded bg-orange-600 hover:bg-orange-500 text-white font-bold flex items-center gap-1 cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span className="hidden md:inline">NOVA</span>
              </button>
            </>
          ) : (
            <span className="px-2.5 py-1 rounded bg-orange-500/20 border border-orange-500/50 text-orange-300 font-bold">
              MODO TEMPORADA • {activeRaceSetup.stageLabel}
            </span>
          )}
        </div>
      </header>

      {speech && <Subtitle line={speech}/>}
      {/* TOP-CENTER TV REPLAY 8K SLOW-MO RIBBON */}
      {replayBannerText && (
        <div className="fixed top-15 left-1/2 -translate-x-1/2 z-40 px-4 py-1.5 rounded-full bg-red-600/95 border-2 border-yellow-300 text-white font-mono text-xs font-black uppercase tracking-wider shadow-[0_0_28px_rgba(239,68,68,0.8)] animate-pulse pointer-events-none flex items-center gap-2">
          <Clapperboard className="w-4 h-4 text-yellow-300" />
          <span>REPLAY 8K (0.35x)</span>
          <span className="text-yellow-200 font-bold normal-case truncate max-w-[340px]">{replayBannerText}</span>
        </div>
      )}

      {/* TOP-CENTER LIVE LAP-1 GALACTIC BETTING POPOVER (Career Mode, Lap 1 only!) */}
      {activeRaceSetup.mode === 'career' && career && state && !state.weaponsUnlocked && !state.finished && !replayBannerText && (
        <div className="fixed top-15 left-1/2 -translate-x-1/2 z-30 font-mono text-xs">
          {career.pendingBet ? (
            <div className="px-3.5 py-1.5 rounded-full bg-emerald-950/90 border border-emerald-400/70 text-emerald-200 shadow-lg flex items-center gap-2">
              <span>
                🎲 APOSTA VOLTA 1: <strong>{career.pendingBet.racerName}</strong> ({career.pendingBet.teamCode}) •{' '}
                {career.pendingBet.betKind === 'win' ? 'VITÓRIA' : 'PÓDIO'}{' '}
                <strong className="text-yellow-300">{career.pendingBet.odds}x</strong> (₵{career.pendingBet.stake})
              </span>
            </div>
          ) : !liveBetOpen ? (
            <button
              onClick={() => setLiveBetOpen(true)}
              className="px-3.5 py-1.5 rounded-full bg-amber-500/95 hover:bg-amber-400 text-black font-black uppercase shadow-[0_0_20px_rgba(245,158,11,0.5)] cursor-pointer"
            >
              🎲 Apostar na Volta 1 (fecha na V2!)
            </button>
          ) : (
            (() => {
              const gridOdds = computeBetOddsForGrid(career);
              const pick = gridOdds.find((o) => o.racerId === liveBetRacerId) ?? gridOdds[0];
              const pCash = getPlayerTeam(career).cash;
              return (
                <div className="p-3 rounded-xl bg-[#110e19]/95 backdrop-blur-md border-2 border-amber-400/80 shadow-2xl space-y-2 w-[380px] max-w-[92vw]">
                  <div className="flex items-center justify-between text-[11px] font-black text-amber-300">
                    <span>🎲 APOSTA AO VIVO — VOLTA 1</span>
                    <button
                      onClick={() => setLiveBetOpen(false)}
                      className="text-zinc-400 hover:text-white cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                  {pick && (
                    <>
                      <select
                        value={pick.racerId}
                        onChange={(e) => setLiveBetRacerId(e.target.value)}
                        className="w-full px-2 py-1.5 rounded bg-zinc-950 border border-zinc-700 text-white text-[11px]"
                      >
                        {gridOdds.map((o) => (
                          <option key={o.racerId} value={o.racerId}>
                            {o.racerName} ({o.teamCode}) • Vit {o.winOdds}x / Pódio {o.podiumOdds}x
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex rounded overflow-hidden border border-zinc-700">
                          <button
                            onClick={() => setLiveBetKind('podium')}
                            className={`px-2 py-1 text-[10px] font-bold cursor-pointer ${
                              liveBetKind === 'podium' ? 'bg-amber-500 text-black' : 'bg-zinc-900 text-zinc-400'
                            }`}
                          >
                            Pódio {pick.podiumOdds}x
                          </button>
                          <button
                            onClick={() => setLiveBetKind('win')}
                            className={`px-2 py-1 text-[10px] font-bold cursor-pointer ${
                              liveBetKind === 'win' ? 'bg-amber-500 text-black' : 'bg-zinc-900 text-zinc-400'
                            }`}
                          >
                            Vitória {pick.winOdds}x
                          </button>
                        </div>
                        <div className="flex gap-1">
                          {BALANCE_CONFIG.betting.stakeOptions.map((st) => (
                            <button
                              key={st}
                              onClick={() => setLiveBetStake(st)}
                              className={`px-1.5 py-1 rounded border text-[10px] font-bold cursor-pointer ${
                                liveBetStake === st
                                  ? 'bg-cyan-500/30 border-cyan-400 text-cyan-200'
                                  : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                              }`}
                            >
                              ₵{st}
                            </button>
                          ))}
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          updateCareer((prev) => placeCareerBet(prev, pick.racerId, liveBetKind, liveBetStake));
                          setLiveBetOpen(false);
                        }}
                        disabled={pCash < liveBetStake}
                        className="w-full py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-black font-black uppercase text-[11px] cursor-pointer"
                      >
                        Confirmar Aposta ₵{liveBetStake} (Caixa ₵{pCash.toLocaleString('pt-BR')})
                      </button>
                    </>
                  )}
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* LEFT STANDINGS TOWER */}
      <aside
        className={`fixed top-15 left-3 bottom-3 z-20 transition-all duration-200 flex flex-col pointer-events-auto ${
          standingsCollapsed ? 'w-10' : 'w-72'
        }`}
      >
        <div className="flex-1 flex flex-col bg-[#0a0b11]/85 backdrop-blur-md border border-zinc-800 rounded-lg overflow-hidden shadow-xl">
          <div className="px-2.5 py-2 bg-zinc-950/90 border-b border-zinc-800 flex items-center justify-between">
            {!standingsCollapsed && (
              <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-300">
                CLASSIFICAÇÃO AO VIVO ({aliveCount}/{activeRaceSetup.gridSize})
              </div>
            )}
            <button
              onClick={() => setStandingsCollapsed((c) => !c)}
              className="p-1 rounded hover:bg-zinc-800 text-zinc-400 cursor-pointer"
            >
              {standingsCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>

          {!standingsCollapsed && (
            <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/50">
              {standings.map((racer, idx) => {
                const isSelected = selectedRacer?.id === racer.id;
                const isCamarote = state?.camaroteRacerId === racer.id;
                const hpPct = Math.max(0, Math.round((racer.hp / racer.maxHp) * 100));
                const teamColor =
                  racer.driver.teamCode === 'BMD' || racer.driver.teamCode === '7TH'
                    ? racer.driver.accentColor
                    : racer.driver.primaryColor;

                return (
                  <button
                    key={racer.id}
                    onClick={() => handleSelectRacer(racer.id, true)}
                    className={`w-full text-left px-2.5 py-1.5 transition-colors flex items-center gap-2 cursor-pointer ${
                      isCamarote
                        ? 'bg-yellow-500/15 border-l-2 border-yellow-400'
                        : isSelected
                          ? 'bg-cyan-500/15 border-l-2 border-cyan-400'
                          : racer.alive
                            ? 'hover:bg-zinc-800/60'
                            : 'bg-red-950/20 opacity-60 hover:opacity-85'
                    }`}
                  >
                    <span className="w-5 text-[11px] font-mono font-bold text-zinc-400">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="w-1.5 h-7 rounded-full shrink-0" style={{ backgroundColor: teamColor }} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1 min-w-0">
                          <span
                            className="text-[10px] font-mono font-bold px-1 rounded"
                            style={{ backgroundColor: `${teamColor}24`, color: teamColor }}
                          >
                            {racer.driver.teamCode}
                          </span>
                          <span className="text-xs font-semibold text-zinc-100 truncate">
                            {racer.driver.shortName}
                          </span>
                        </div>
                        {racer.kills > 0 && (
                          <span className="text-[10px] font-mono font-bold text-red-400 shrink-0">
                            ☠{racer.kills}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 mt-1">
                        {racer.alive ? (
                          <>
                            <div className="flex-1 h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                              <div
                                className={`h-full transition-all ${
                                  hpPct > 55 ? 'bg-emerald-500' : hpPct > 25 ? 'bg-amber-400' : 'bg-red-500'
                                }`}
                                style={{ width: `${hpPct}%` }}
                              />
                            </div>
                            <span className="text-[10px] font-mono text-zinc-400 w-9 text-right">
                              L{racer.lap}
                            </span>
                          </>
                        ) : (
                          <span className="text-[10px] font-mono text-red-400 uppercase">
                            ELIMINADO (L{racer.deathLap})
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {!standingsCollapsed && (
            <div className="px-2.5 py-1.5 bg-zinc-950/90 border-t border-zinc-800 text-[10px] font-mono text-zinc-500">
              Clique em um piloto/carro para seguir • Arraste para mover • Scroll zoom
            </div>
          )}
        </div>
      </aside>

      {/* RIGHT COLUMN: LIVE TICKER + FOCUSED PILOT CARD */}
      <aside className="fixed top-15 right-3 bottom-3 z-20 w-80 flex flex-col gap-2.5 pointer-events-none">
        <div className="h-52 flex flex-col bg-[#0a0b11]/85 backdrop-blur-md border border-zinc-800 rounded-lg overflow-hidden shadow-xl pointer-events-auto">
          <div className="px-3 py-1.5 bg-zinc-950/90 border-b border-zinc-800 flex items-center justify-between">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-orange-400 flex items-center gap-1.5">
              <Radio className="w-3 h-3 animate-pulse" /> FEED GALÁCTICO AO VIVO
            </span>
            <span className="text-[10px] font-mono text-zinc-500">SEED #{activeRaceSetup.seed}</span>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {(state?.events ?? []).slice(0, 18).map((ev) => (
              <button
                key={ev.id}
                onClick={() => {
                  if (ev.focusRacerId) handleSelectRacer(ev.focusRacerId, true);
                  else if (ev.focusX !== undefined && ev.focusZ !== undefined) {
                    setFollowMode(false);
                    sceneRef.current?.focusPoint(ev.focusX, ev.focusZ);
                  }
                }}
                className="w-full text-left px-2 py-1.5 rounded bg-zinc-900/75 hover:bg-zinc-800/90 border-l-2 text-[11px] leading-snug text-zinc-200 cursor-pointer"
                style={{ borderLeftColor: ev.accentColor }}
              >
                <span className="text-[9px] font-mono text-zinc-500 mr-1.5">[V{ev.lap}]</span>
                {ev.text}
              </button>
            ))}
          </div>
        </div>

        {selectedRacer && (
          <div className="mt-auto bg-[#0a0b11]/90 backdrop-blur-md border border-zinc-700/80 rounded-lg p-3 shadow-2xl pointer-events-auto">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold"
                    style={{
                      backgroundColor: `${selectedRacer.driver.primaryColor}25`,
                      border: `1px solid ${selectedRacer.driver.primaryColor}80`,
                      color:
                        selectedRacer.driver.teamCode === 'BMD' || selectedRacer.driver.teamCode === '7TH'
                          ? selectedRacer.driver.accentColor
                          : selectedRacer.driver.primaryColor,
                    }}
                  >
                    {selectedRacer.driver.teamCode}
                  </span>
                  <span className="text-[10px] font-mono text-zinc-400 truncate">
                    {selectedRacer.driver.teamName}
                  </span>
                </div>
                <h3 className="text-sm font-black text-white mt-0.5 truncate">
                  {selectedRacer.driver.name}
                </h3>
                <div className="text-[11px] font-mono text-zinc-400 flex items-center gap-1.5 mt-0.5">
                  <span className="text-orange-300 font-bold">{selectedRacer.driver.trait}</span>
                  {selectedRacer.driver.temporaryTrait && (
                    <span className="text-purple-300">+{selectedRacer.driver.temporaryTrait}</span>
                  )}
                  <span>•</span>
                  <span title={getArchetypeLabel(selectedRacer.driver.archetype)}>{MODELS[selectedRacer.build.modelId].name}</span>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-base font-mono font-black text-white leading-none">
                  {Math.round(selectedRacer.speedMps * 3.6)}
                  <span className="text-[10px] text-zinc-400 ml-0.5">km/h</span>
                </div>
                {selectedMotor && (
                  <div className="text-[10px] text-amber-300 font-mono tabular-nums mt-1">
                    {selectedMotor.gear < 0 ? 'R' : selectedMotor.gear} · {Math.round(selectedMotor.rpm / 10) * 10} RPM
                  </div>
                )}
                <div
                  className={`text-[10px] font-mono font-bold mt-1 ${
                    selectedRacer.status === 'SHOW DRIFT'
                      ? 'text-yellow-400'
                      : selectedRacer.status === 'RODOU!' || selectedRacer.status === 'ELIMINADO'
                        ? 'text-red-400'
                        : selectedRacer.status === 'CAÇANDO'
                          ? 'text-orange-400'
                          : 'text-cyan-400'
                  }`}
                >
                  {selectedRacer.status}
                  {selectedRacer.inSlipstream && selectedRacer.alive && !selectedRacer.finished
                    ? ' • VÁCUO'
                    : ''}
                </div>
              </div>
            </div>

            <div className="mt-2 px-2 py-1 rounded bg-zinc-900/90 border border-zinc-800 text-[10px] text-zinc-400 leading-tight">
              <span className="text-zinc-300 font-semibold">IA ({selectedRacer.driver.trait}):</span>{' '}
              {TRAITS[selectedRacer.driver.trait].ai.description}
              {(selectedRacer.oilOnTires > 0.08 || selectedRacer.tireDirt > 0.15) && (
                <div className="mt-1 flex items-center gap-2 font-mono text-[10px]">
                  {selectedRacer.oilOnTires > 0.08 && (
                    <span className="px-1.5 py-0.5 rounded bg-purple-500/20 border border-purple-500/40 text-purple-300 font-bold">
                      🛢️ ÓLEO {Math.round(selectedRacer.oilOnTires * 100)}%
                    </span>
                  )}
                  {selectedRacer.tireDirt > 0.15 && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold">
                      SUJEIRA {Math.round(selectedRacer.tireDirt * 100)}%
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 mt-2.5 text-[10px] font-mono">
              <div>
                <div className="flex justify-between text-zinc-400 mb-0.5">
                  <span>BLINDAGEM</span>
                  <span className="text-zinc-200 font-bold">
                    {Math.max(0, Math.round(selectedRacer.hp))}/{selectedRacer.maxHp}
                  </span>
                </div>
                <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${
                      selectedRacer.hp / selectedRacer.maxHp > 0.55
                        ? 'bg-emerald-500'
                        : selectedRacer.hp / selectedRacer.maxHp > 0.25
                          ? 'bg-amber-400'
                          : 'bg-red-500'
                    }`}
                    style={{
                      width: `${Math.max(0, Math.min(100, (selectedRacer.hp / selectedRacer.maxHp) * 100))}%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-cyan-400 mb-0.5">
                  <span>SORTE/FAMA DROP</span>
                  <span>
                    {state && state.dropsSpawned >= state.maxDropsPerRace
                      ? 'USADO'
                      : `${Math.min(100, Math.round(selectedRacer.hypeMeter))}%`}
                  </span>
                </div>
                <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-cyan-400"
                    style={{ width: `${Math.min(100, selectedRacer.hypeMeter)}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5 mt-2.5 text-center font-mono text-[11px]">
              <div className="py-1 rounded bg-zinc-900 border border-zinc-800">
                <div className="text-[9px] text-zinc-500">BALAS</div>
                <div className="font-bold text-yellow-300">{selectedRacer.bullets}</div>
              </div>
              <div className="py-1 rounded bg-zinc-900 border border-zinc-800">
                <div className="text-[9px] text-zinc-500">MÍSSIL</div>
                <div className="font-bold text-red-400">{selectedRacer.missiles}</div>
              </div>
              <div className="py-1 rounded bg-zinc-900 border border-zinc-800">
                <div className="text-[9px] text-zinc-500">MINAS</div>
                <div className="font-bold text-orange-400">{selectedRacer.mines}</div>
              </div>
              <div className="py-1 rounded bg-zinc-900 border border-zinc-800">
                <div className="text-[9px] text-zinc-500">AUDIÊNCIA</div>
                <div className="font-bold text-cyan-300">{Math.round(selectedRacer.audience)}M</div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-x-2 gap-y-1 mt-2.5 pt-2 border-t border-zinc-800/80 text-[10px] font-mono text-zinc-400">
              <SkillTooltipWrap skill="velocidade" align="left" toggleOnClick>
                <div className="cursor-help">VEL <span className="text-zinc-100 font-bold">{getEffectiveSkill(selectedRacer.driver, 'velocidade')}</span></div>
              </SkillTooltipWrap>
              <SkillTooltipWrap skill="curvas" align="center" toggleOnClick>
                <div className="cursor-help">CUR <span className="text-zinc-100 font-bold">{getEffectiveSkill(selectedRacer.driver, 'curvas')}</span></div>
              </SkillTooltipWrap>
              <SkillTooltipWrap skill="precisao" align="right" toggleOnClick>
                <div className="cursor-help">PRE <span className="text-zinc-100 font-bold">{getEffectiveSkill(selectedRacer.driver, 'precisao')}</span></div>
              </SkillTooltipWrap>
              <SkillTooltipWrap skill="ataque" align="left" toggleOnClick>
                <div className="cursor-help">ATK <span className="text-red-300 font-bold">{getEffectiveSkill(selectedRacer.driver, 'ataque')}</span></div>
              </SkillTooltipWrap>
              <SkillTooltipWrap skill="sobrevivencia" align="center" toggleOnClick>
                <div className="cursor-help">SOB <span className="text-emerald-300 font-bold">{getEffectiveSkill(selectedRacer.driver, 'sobrevivencia')}</span></div>
              </SkillTooltipWrap>
              <SkillTooltipWrap skill="estamina" align="right" toggleOnClick>
                <div className="cursor-help">EST <span className="text-zinc-100 font-bold">{getEffectiveSkill(selectedRacer.driver, 'estamina')}</span></div>
              </SkillTooltipWrap>
              <SkillTooltipWrap skill="carisma" align="left" toggleOnClick>
                <div className="cursor-help">CAR <span className="text-purple-300 font-bold">{getEffectiveSkill(selectedRacer.driver, 'carisma')}</span></div>
              </SkillTooltipWrap>
              <SkillTooltipWrap skill="sorte" align="center" toggleOnClick>
                <div className="cursor-help">SOR* <span className="text-yellow-300 font-bold">{getEffectiveSkill(selectedRacer.driver, 'sorte')}</span></div>
              </SkillTooltipWrap>
              <SkillTooltipWrap skill="fama" align="right" toggleOnClick>
                <div className="cursor-help">FAM <span className="text-cyan-300 font-bold">{selectedRacer.driver.skills.fama}</span></div>
              </SkillTooltipWrap>
            </div>

            <div className="mt-3 flex gap-2">
              {selectedRacer.alive && state?.camaroteRacerId !== selectedRacer.id ? (
                <button
                  onClick={() => handleEnterCamarote(selectedRacer.id)}
                  className="flex-1 py-2 px-3 rounded bg-yellow-500 hover:bg-yellow-400 text-black font-mono font-black text-xs uppercase flex items-center justify-center gap-1.5 shadow-[0_0_16px_rgba(250,204,21,0.35)] cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5" /> Assumir Camarote (Armas)
                </button>
              ) : state?.camaroteRacerId === selectedRacer.id ? (
                <button
                  onClick={handleExitCamarote}
                  className="flex-1 py-2 px-3 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-mono font-bold text-xs uppercase border border-zinc-600 cursor-pointer"
                >
                  Voltar ao Modo Espectador
                </button>
              ) : (
                <div className="flex-1 py-1.5 px-3 rounded bg-red-950/40 border border-red-500/30 text-red-400 font-mono text-[11px] text-center flex items-center justify-center gap-1.5">
                  <Skull className="w-3.5 h-3.5" /> Eliminado ({selectedRacer.deathCause})
                </div>
              )}
            </div>
          </div>
        )}
      </aside>

      {/* BOTTOM-CENTER ALIEN CAMAROTE WEAPON CONSOLE */}
      {camaroteRacer && state && !state.finished && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-30 w-[520px] max-w-[92vw] bg-[#0b0c13]/95 backdrop-blur-md border-2 border-yellow-400/70 rounded-xl p-3 shadow-[0_0_35px_rgba(250,204,21,0.2)]">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-800">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-1.5 py-0.5 rounded bg-yellow-400 text-black font-mono font-black text-[10px] uppercase">
                  CAMAROTE ATIVO
                </span>
                <span className="text-xs font-bold text-white">
                  {camaroteRacer.driver.shortName} ({camaroteRacer.driver.teamCode})
                </span>
              </div>
              <div className="text-[10px] font-mono text-zinc-400 flex items-center gap-1 mt-0.5">
                <ShieldAlert className="w-3 h-3 text-orange-400" />
                DIREÇÃO BLOQUEADA — REGRA GALÁCTICA §4 (PILOTO DIRIGE SOZINHO)
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={handleToggleAutoFire}
                className={`px-2 py-1 rounded text-[10px] font-mono font-bold uppercase border cursor-pointer ${
                  state.camaroteAutoFire
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {state.camaroteAutoFire ? 'FOGO AUTO: ON' : 'FOGO MANUAL'}
              </button>
              <button
                onClick={handleExitCamarote}
                className="px-2 py-1 rounded text-[10px] font-mono uppercase bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-400 cursor-pointer"
              >
                Sair
              </button>
            </div>
          </div>

          {!camaroteRacer.alive ? (
            <div className="py-3 text-center font-mono text-xs text-red-400 font-bold">
              ☠ SEU HUMANO FOI ELIMINADO ({camaroteRacer.deathCause}) — &quot;IT&apos;S ONLY HUMANS AFTER ALL.&quot;
            </div>
          ) : (
            <>
              {!state.weaponsUnlocked ? (
                <div className="py-2 px-2 text-center font-mono text-[11px] text-amber-300 font-bold bg-amber-500/10 rounded mt-2 border border-amber-500/30">
                  🔒 VOLTA 1 — ARMAS LIBERAM NA VOLTA 2! (Estímulos do Camarote 2.0 já liberados abaixo!)
                </div>
              ) : (
                <>
                  <div className="my-2 px-2.5 py-1 rounded bg-zinc-900/90 border border-zinc-800 flex items-center justify-between text-[11px] font-mono">
                    {camaroteLockedTarget ? (
                      <>
                        <span className="text-red-400 font-bold flex items-center gap-1.5">
                          <Crosshair className="w-3.5 h-3.5 animate-spin" />
                          ALVO NA MIRA: {camaroteLockedTarget.driver.shortName} ({camaroteLockedTarget.driver.teamCode})
                        </span>
                        <span className="text-zinc-300">
                          HP {Math.round(camaroteLockedTarget.hp)}/{camaroteLockedTarget.maxHp}
                        </span>
                      </>
                    ) : (
                      <span className="text-zinc-500 flex items-center gap-1.5">
                        <Gauge className="w-3.5 h-3.5" /> Aguardando seu humano alinhar um rival à frente...
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      onClick={() => handleFireCamarote('gun')}
                      disabled={camaroteRacer.bullets <= 0 || camaroteRacer.gunCooldown > 0}
                      className="py-2 px-2.5 rounded-lg font-mono text-xs font-bold uppercase border transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed bg-amber-500/15 hover:bg-amber-500/30 border-amber-400/70 text-amber-300"
                    >
                      <div className="flex items-center gap-1">
                        <Flame className="w-3.5 h-3.5" /> [1] RAJADA
                      </div>
                      <span className="text-[10px] text-zinc-300">
                        {camaroteRacer.gunCooldown > 0
                          ? `RECARGA ${camaroteRacer.gunCooldown.toFixed(1)}s`
                          : `${camaroteRacer.bullets} balas`}
                      </span>
                    </button>

                    <button
                      onClick={() => handleFireCamarote('missile')}
                      disabled={
                        camaroteRacer.missiles <= 0 ||
                        camaroteRacer.missileCooldown > 0 ||
                        !camaroteLockedTarget
                      }
                      className={`py-2 px-2.5 rounded-lg font-mono text-xs font-bold uppercase border transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                        camaroteLockedTarget && camaroteRacer.missiles > 0 && camaroteRacer.missileCooldown <= 0
                          ? 'bg-red-600 hover:bg-red-500 border-red-300 text-white shadow-[0_0_20px_rgba(239,68,68,0.55)] animate-pulse'
                          : 'bg-red-500/15 border-red-500/50 text-red-300'
                      }`}
                    >
                      <div className="flex items-center gap-1">
                        <Rocket className="w-3.5 h-3.5" /> [2] MÍSSIL
                      </div>
                      <span className="text-[10px]">
                        {camaroteRacer.missiles <= 0
                          ? 'SEM MÍSSIL'
                          : camaroteRacer.missileCooldown > 0
                            ? `ARMANDO ${camaroteRacer.missileCooldown.toFixed(1)}s`
                            : !camaroteLockedTarget
                              ? 'SEM LOCK'
                              : `${camaroteRacer.missiles} PRONTO!`}
                      </span>
                    </button>

                    <button
                      onClick={() => handleFireCamarote('mine')}
                      disabled={camaroteRacer.mines <= 0 || camaroteRacer.mineCooldown > 0}
                      className="py-2 px-2.5 rounded-lg font-mono text-xs font-bold uppercase border transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed bg-orange-500/15 hover:bg-orange-500/30 border-orange-400/70 text-orange-300"
                    >
                      <div className="flex items-center gap-1">
                        <Bomb className="w-3.5 h-3.5" /> [3] MINA
                      </div>
                      <span className="text-[10px] text-zinc-300">
                        {camaroteRacer.mineCooldown > 0
                          ? `AGUARDE ${camaroteRacer.mineCooldown.toFixed(1)}s`
                          : `${camaroteRacer.mines} minas`}
                      </span>
                    </button>
                  </div>
                </>
              )}

              {/* Phase 3C — Camarote 2.0 Stimuli (Adrenaline & Neural Shock — 2 charges/race!) */}
              <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-zinc-800">
                <button
                  onClick={() => handleCamaroteStim('adrenaline')}
                  disabled={camaroteRacer.stimCharges <= 0}
                  className="py-1.5 px-2.5 rounded-lg font-mono text-[11px] font-bold uppercase border transition-all flex items-center justify-between cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed bg-cyan-500/15 hover:bg-cyan-500/30 border-cyan-400/70 text-cyan-200"
                  title="Injeta adrenalina no cockpit (+14% ritmo & audiência; reação varia pelo traço do piloto!)"
                >
                  <span className="flex items-center gap-1">💉 [4] ADRENALINA</span>
                  <span className="text-[10px] text-cyan-300">
                    {camaroteRacer.adrenalineTimer > 0
                      ? `ATIVO ${camaroteRacer.adrenalineTimer.toFixed(1)}s`
                      : `${camaroteRacer.stimCharges}/2`}
                  </span>
                </button>

                <button
                  onClick={() => handleCamaroteStim('neural_shock')}
                  disabled={camaroteRacer.stimCharges <= 0}
                  className="py-1.5 px-2.5 rounded-lg font-mono text-[11px] font-bold uppercase border transition-all flex items-center justify-between cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed bg-fuchsia-500/15 hover:bg-fuchsia-500/30 border-fuchsia-400/70 text-fuchsia-200"
                  title="Choque neural no piloto (recarga 1.75x +22% dano armas; Medroso solta mina em pânico!)"
                >
                  <span className="flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5" /> [5] CHOQUE NEURAL
                  </span>
                  <span className="text-[10px] text-fuchsia-300">
                    {camaroteRacer.neuralShockTimer > 0
                      ? `ATIVO ${camaroteRacer.neuralShockTimer.toFixed(1)}s`
                      : `${camaroteRacer.stimCharges}/2`}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Post-Race Modal */}
      {state && state.finished && showSummaryModal && (
        <PostRaceModal
          state={state}
          seasonStageLabel={activeRaceSetup.stageLabel}
          onCommitSeasonStage={
            activeRaceSetup.mode === 'season' || activeRaceSetup.mode === 'career'
              ? handleCommitSeasonStage
              : undefined
          }
          onRestartSameSeed={() => updateQuickRace({ seed: activeRaceSetup.seed })}
          onRestartNewSeed={() =>
            updateQuickRace({ seed: Math.floor(1000 + Math.random() * 90000) })
          }
          onClose={() => setShowSummaryModal(false)}
        />
      )}

      {state && state.finished && !showSummaryModal && (
        <button
          onClick={() => setShowSummaryModal(true)}
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-mono font-black text-xs uppercase shadow-[0_0_25px_rgba(255,107,0,0.5)] cursor-pointer"
        >
          Ver Relatório Final da Corrida
        </button>
      )}
    </div>
  );
};

export default App;
