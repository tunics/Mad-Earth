import type {
  PostRaceSummaryRow,
  ProjectileState,
  RaceConfig,
  RaceEventKind,
  RaceState,
  RacerState,
  TemporaryTraitId,
  WreckState,
} from './types';
import {
  clamp,
  generateDrivers,
  getEffectiveSkill,
  getMissilePreference,
} from './data';
import {
  computeDriverControls,
  type DriverControlOutput,
  getTraitAggregates,
  normalizeAngle,
} from './driverAI';
import { modelSpec, resolveBuild } from './carCatalog';
import { Physics2DEngine } from './physics2d';
import { SeededRng } from './rng';
import { forwardTrackDistance, getTrackById, sampleTrackAt } from './tracks';

const MAX_EVENTS = 45;
const MAX_SKIDMARKS = 300;

const MIRACULOUS_EJECTION_TEMPLATES = [
  'O carro virou cinzas, mas {name} saiu andando da fumaça sem um arranhão no cabelo!',
  'A explosão lançou {name} direto numa pilha de pneus velhos — levantou xingando e pedindo outro carro!',
  '{name} abriu a porta 0,1s antes da bola de fogo e surfou no capô até a caixa de brita!',
  'A cabine ejetou por defeito de fábrica bem na hora do impacto — {name} caiu de pé acenando pras câmeras 8K!',
  'Explosão de 900°C! Os médicos deram como morto, mas {name} só estava procurando o chinelo nos destroços!',
  'A carcaça desintegrou, mas a sorte absurda de {name} desviou até os estilhaços — vivo pra contar história!',
];

export interface RaceController {
  state: RaceState;
  rng: SeededRng;
  step(dt: number): void;
  fireCamaroteWeapon(weapon: 'gun' | 'missile' | 'mine'): boolean;
  triggerCamaroteStim(kind: 'adrenaline' | 'neural_shock'): boolean;
  setCamaroteRacer(racerId: string | null): void;
  setCamaroteAutoFire(enabled: boolean): void;
  getStandings(): RacerState[];
}

function areTeamsAllied(state: RaceState, teamA: string, teamB: string): boolean {
  if (teamA === teamB) return true;
  const pairs = state.config.alliedTeamPairs;
  if (!pairs || pairs.length === 0) return false;
  for (const [a, b] of pairs) {
    if ((a === teamA && b === teamB) || (a === teamB && b === teamA)) return true;
  }
  return false;
}

export function createRaceController(config: RaceConfig): RaceController {
  const rng = new SeededRng(config.seed);
  const track = getTrackById(config.trackId);
  const drivers =
    config.customDrivers && config.customDrivers.length > 0
      ? config.customDrivers.map((d) => ({
          ...d,
          skills: { ...d.skills },
          perks: [...d.perks],
        }))
      : generateDrivers(config.gridSize, rng);

  const qualified = drivers
    .map((d, index) => ({
      d, build: resolveBuild(d, index + 1),
      score:
        getEffectiveSkill(d, 'velocidade') * 0.45 +
        getEffectiveSkill(d, 'curvas') * 0.35 +
        getEffectiveSkill(d, 'precisao') * 0.2 +
        rng.range(-14, 14),
    }))
    .sort((a, b) => b.score - a.score);

  const racers: RacerState[] = qualified.map(({ d: driver, build }, idx) => {
    const baseCar = modelSpec(build.modelId);
    const ov = config.carOverrides?.[driver.id];
    const car = ov
      ? {
          ...baseCar,
          topSpeedKmh: Math.max(210, baseCar.topSpeedKmh + (ov.topSpeedKmhDelta ?? 0)),
          acceleration: Math.max(15, baseCar.acceleration + (ov.accelDelta ?? 0)),
          grip: Math.max(0.75, baseCar.grip + (ov.gripDelta ?? 0)),
          maxHp: Math.max(40, Math.round(baseCar.maxHp + (ov.maxHpBonus ?? 0))),
          defense: Math.max(1, baseCar.defense + (ov.defenseBonus ?? 0)),
          bullets: Math.max(120, Math.round(baseCar.bullets + (ov.bulletsBonus ?? 0))),
          mines: Math.max(1, Math.round(baseCar.mines + (ov.minesBonus ?? 0))),
          missiles: Math.max(0, Math.round(baseCar.missiles + (ov.missilesBonus ?? 0))),
          styleMultiplier: Math.max(
            0.7,
            (baseCar.styleMultiplier + (ov.styleBonus ?? 0)) * (ov.audienceMultiplier ?? 1)
          ),
        }
      : baseCar;
    const startHp =
      ov?.startingHp !== undefined ? clamp(Math.round(ov.startingHp), 1, car.maxHp) : car.maxHp;
    const row = Math.floor(idx / 2);
    const col = idx % 2;
    const totalDistance = -7 - row * 10.5;
    const distance = ((totalDistance % track.totalLength) + track.totalLength) % track.totalLength;
    const lateralOffset = col === 0 ? -4.4 : 4.4;
    const sample = sampleTrackAt(track, distance);
    const x = sample.x + sample.rx * lateralOffset;
    const z = sample.z + sample.rz * lateralOffset;
    const heading = Math.atan2(sample.tx, sample.tz);

    return {
      id: driver.id,
      driver,
      car,
      build,
      gridSlot: idx + 1,
      alive: true,
      finished: false,
      finishTime: null,
      deathTime: null,
      deathLap: null,
      deathCause: null,
      ejectedAlive: false,
      ejectionMessage: null,
      luckyGraceTimer: 0,

      lap: 1,
      distance,
      totalDistance,
      lateralOffset,
      targetLateralOffset: lateralOffset,
      speedMps: 0,
      vx: 0,
      vz: 0,
      x,
      y: 0,
      z,
      heading,
      angularVel: 0,
      steerInput: 0,
      wheelSteerAngle: 0,
      throttleInput: 0,
      brakeInput: 0,
      handbrake: false,
      slipAngle: 0,
      driftAngle: 0,
      inSlipstream: false,
      spinAngle: 0,
      spinTimer: 0,
      spinDirection: 1,
      stuckTimer: 0,
      reverseTimer: 0,
      pitch: 0,
      roll: 0,
      isBraking: false,
      status: 'ACELERANDO',
      zone: sample.zone,

      tireDirt: 0,
      oilOnTires: 0,
      oilCooldown: 0,
      wallCooldown: 0,
      wreckCooldown: 0,

      hp: startHp,
      maxHp: car.maxHp,
      missiles: car.missiles,
      mines: car.mines,
      bullets: car.bullets,
      gunCooldown: 1.0,
      gunBurstRemaining: 0,
      gunShotTimer: 0,
      gunBarrelSide: 1,
      missileCooldown: 2.0,
      mineCooldown: 3.0,
      aiDecisionTimer: rng.range(1.2, 2.8),
      lastAttackerId: null,
      lockTargetId: null,
      lockProgress: 0,
      stimCharges: 2,
      adrenalineTimer: 0,
      neuralShockTimer: 0,

      kills: 0,
      famousKills: 0,
      damageDealt: 0,
      damageTaken: 0,
      luckySaves: 0,
      evadedHazards: 0,
      missilesUsed: 0,
      minesUsed: 0,
      bulletsUsed: 0,
      dropsReceived: 0,
      driftTime: 0,
      audience: Math.round(
        (getEffectiveSkill(driver, 'carisma') * 0.9 + driver.skills.fama * 2.0) * car.styleMultiplier
      ),
      hypeMeter: 0,
      nearDeath: false,
      hadHitTaken: 0,
      passedHazardIds: new Set<string>(),
    };
  });

  const state: RaceState = {
    config,
    track,
    elapsed: 0,
    finished: false,
    racers,
    projectiles: [],
    mines: [],
    wrecks: [],
    drops: [],
    bursts: [],
    skidMarks: [],
    events: [],
    totalAudience: racers.reduce((s, r) => s + r.audience, 0),
    weaponsUnlocked: false,
    dropsSpawned: 0,
    maxDropsPerRace: 1, // Ultra-rare Hunger Games drop: at most 1 per race (often 0!)
    dropCheckTimer: 5.0,
    globalDropCooldown: 0,
    nextEntityId: 1,
    camaroteRacerId: null,
    camaroteAutoFire: false,
    summary: null,
  };

  const physics = new Physics2DEngine(state);

  pushEvent(
    state,
    1,
    'race',
    `🏁 LARGADA EM ${track.name}! Volta 1 limpa de posicionamento — armas liberam na Volta 2!`,
    '#ff6b00'
  );

  return {
    state,
    rng,
    step(dt: number) {
      stepRace(state, physics, rng, dt);
    },
    fireCamaroteWeapon(weapon: 'gun' | 'missile' | 'mine') {
      if (!state.camaroteRacerId || state.finished || !state.weaponsUnlocked) return false;
      const racer = state.racers.find((r) => r.id === state.camaroteRacerId);
      if (!racer || !racer.alive || racer.finished) return false;
      if (weapon === 'gun') return tryFireGun(state, racer, rng, true);
      if (weapon === 'missile') return tryFireMissile(state, racer, rng, true);
      return tryDropMine(state, racer);
    },
    triggerCamaroteStim(kind: 'adrenaline' | 'neural_shock') {
      if (!state.camaroteRacerId || state.finished) return false;
      const racer = state.racers.find((r) => r.id === state.camaroteRacerId);
      if (!racer || !racer.alive || racer.finished) return false;
      return applyCamaroteStim(state, racer, kind);
    },
    setCamaroteRacer(racerId: string | null) {
      state.camaroteRacerId = racerId;
    },
    setCamaroteAutoFire(enabled: boolean) {
      state.camaroteAutoFire = enabled;
    },
    getStandings() {
      return sortStandings(state.racers);
    },
  };
}

export function sortStandings(racers: RacerState[]): RacerState[] {
  return [...racers].sort((a, b) => {
    if (a.finished && b.finished) {
      return (a.finishTime ?? 99999) - (b.finishTime ?? 99999);
    }
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    return b.totalDistance - a.totalDistance;
  });
}

function pushEvent(
  state: RaceState,
  lap: number,
  kind: RaceEventKind,
  text: string,
  accentColor: string,
  focus?: { x: number; z: number; racerId?: string; combat?: 'evade' | 'selfMine' }
): void {
  state.events.unshift({
    id: state.nextEntityId++,
    time: state.elapsed,
    lap,
    kind,
    text,
    accentColor,
    combat: focus?.combat,
    focusX: focus?.x,
    focusZ: focus?.z,
    focusRacerId: focus?.racerId,
  });
  if (state.events.length > MAX_EVENTS) {
    state.events.length = MAX_EVENTS;
  }
}

function spawnBurst(
  state: RaceState,
  kind: 'explosion' | 'hit' | 'lucky' | 'drop' | 'muzzle',
  x: number,
  y: number,
  z: number,
  radius: number,
  color: string,
  maxAge: number
): void {
  state.bursts.push({
    id: state.nextEntityId++,
    kind,
    x,
    y,
    z,
    radius,
    color,
    age: 0,
    maxAge,
  });
}

function stepRace(state: RaceState, physics: Physics2DEngine, rng: SeededRng, dt: number): void {
  if (state.finished) {
    updateVisualEffects(state, dt);
    return;
  }

  state.elapsed += dt;
  const track = state.track;

  // Determine leader & 2nd place totalDistance for gentle pack catch-up
  let leaderDist = -Infinity;
  let secondDist = -Infinity;
  for (const r of state.racers) {
    if (!r.alive) continue;
    if (r.totalDistance > leaderDist) {
      secondDist = leaderDist;
      leaderDist = r.totalDistance;
    } else if (r.totalDistance > secondDist) {
      secondDist = r.totalDistance;
    }
  }
  if (secondDist === -Infinity) secondDist = leaderDist;

  // 1. Tick cooldowns & compute Pure Pursuit + Catch-Up + Counter-Steer AI controls
  const controls = new Map<string, DriverControlOutput>();
  for (const r of state.racers) {
    if (!r.alive) continue;
    r.adrenalineTimer = Math.max(0, r.adrenalineTimer - dt);
    r.neuralShockTimer = Math.max(0, r.neuralShockTimer - dt);
    r.luckyGraceTimer = Math.max(0, r.luckyGraceTimer - dt);
    const cdRate = r.neuralShockTimer > 0 ? 1.75 : 1.0;
    r.gunCooldown = Math.max(0, r.gunCooldown - dt * cdRate);
    r.missileCooldown = Math.max(0, r.missileCooldown - dt * cdRate);
    r.mineCooldown = Math.max(0, r.mineCooldown - dt * cdRate);
    r.oilCooldown = Math.max(0, r.oilCooldown - dt);
    r.wallCooldown = Math.max(0, r.wallCooldown - dt);
    r.wreckCooldown = Math.max(0, r.wreckCooldown - dt);
    if (r.adrenalineTimer > 0 && !r.finished) {
      r.audience += 4.5 * dt * r.car.styleMultiplier;
    }
    controls.set(r.id, computeDriverControls(state, r, leaderDist, secondDist));
  }

  // 2. Step official 2D Tire & Impulse physics engine
  physics.step(state, controls, dt, {
    onWallImpact(racer, impactSpeed) {
      if (impactSpeed > 18) {
        const dmg = rng.int(1, 3);
        applyDamage(state, physics, racer, null, dmg, 'muro da pista', false, rng);
      }
    },
    onWreckImpact(racer, wreck, impactSpeed) {
      state.trackCues?.push({ kind: 'wreck', racer, speed: impactSpeed });
      spawnBurst(state, 'hit', racer.x, 1.2, racer.z, 3.0, '#ff8c00', 0.3);
      const dmg = impactSpeed > 18 ? rng.int(5, 9) : rng.int(3, 6);
      applyDamage(state, physics, racer, null, dmg, `destroço de ${wreck.driverName}`, false, rng);
      pushEvent(
        state,
        racer.lap,
        'wreck_hit',
        `💥 ${racer.driver.shortName} raspou no destroço de ${wreck.driverName}!`,
        '#f97316',
        { x: racer.x, z: racer.z, racerId: racer.id }
      );
    },
  });

  // 3. Lap transitions, oil slicks, twin rear drift skidmarks, weapons unlock on Lap 2!
  for (const r of state.racers) {
    if (!r.alive) continue;

    // Emit twin rear-wheel tire skidmarks when visibly drifting!
    if (Math.abs(r.slipAngle) > 0.16 && r.speedMps > 18 && state.elapsed % 0.055 < dt) {
      const fwdX = Math.sin(r.heading);
      const fwdZ = Math.cos(r.heading);
      const rightX = -Math.cos(r.heading);
      const rightZ = Math.sin(r.heading);
      const rearX = r.x - fwdX * 1.45;
      const rearZ = r.z - fwdZ * 1.45;
      for (const side of [-0.95, 0.95]) {
        state.skidMarks.push({
          id: state.nextEntityId++,
          x: rearX + rightX * side,
          z: rearZ + rightZ * side,
          heading: r.heading,
          alpha: Math.min(0.8, Math.abs(r.slipAngle) * 1.6),
        });
      }
      while (state.skidMarks.length > MAX_SKIDMARKS) {
        state.skidMarks.shift();
      }
    }

    // Lap counting from monotonic totalDistance
    const prevLap = r.lap;
    const newLap = Math.max(1, Math.floor(r.totalDistance / track.totalLength) + 1);
    if (newLap > prevLap && !r.finished) {
      r.lap = newLap;
      r.passedHazardIds.clear();

      // Global weapon unlock the instant the leader enters Lap 2!
      if (!state.weaponsUnlocked && r.lap >= 2) {
        state.weaponsUnlocked = true;
        pushEvent(
          state,
          2,
          'race',
          `🚨 VOLTA 2 INICIADA — COMISSÃO GALÁCTICA LIBEROU AS ARMAS! FOGO À VONTADE!`,
          '#ef4444',
          { x: r.x, z: r.z, racerId: r.id }
        );
      }

      if (r.totalDistance >= state.config.totalLaps * track.totalLength) {
        r.finished = true;
        r.finishTime = state.elapsed;
        r.lap = state.config.totalLaps;
        r.status = 'FINALIZOU';
        const finishPos = state.racers.filter((x) => x.finished).length;
        if (finishPos === 1) {
          r.audience += Math.round(130 * r.car.styleMultiplier);
          pushEvent(
            state,
            r.lap,
            'race',
            `🏁 ${r.driver.shortName} (${r.driver.teamCode}) VENCE EM ${track.name}!`,
            '#facc15',
            { x: r.x, z: r.z, racerId: r.id }
          );
        }
      }
    }

    // Check oil puddle contact
    if (r.oilCooldown <= 0 && !r.finished) {
      for (const oil of track.oilSpots) {
        if (Math.hypot(r.x - oil.x, r.z - oil.z) < oil.radius + 1.0) {
          r.oilCooldown = 2.4;
          r.oilOnTires = Math.min(1, r.oilOnTires + 0.72);
          const sobEff = getEffectiveSkill(r.driver, 'sobrevivencia');
          const sorEff = getEffectiveSkill(r.driver, 'sorte');
          const saveChance = clamp(0.38 + (sobEff * 0.4 + sorEff * 0.35) / 100, 0.35, 0.9);
          if (r.speedMps > 22 && rng.next() > saveChance) {
            r.spinTimer = rng.range(0.95, 1.55) * (1.15 - sorEff / 220);
            r.spinDirection = rng.next() < 0.5 ? -1 : 1;
            r.audience += Math.round(25 * r.car.styleMultiplier);
            pushEvent(
              state,
              r.lap,
              'oil',
              `🛢️ ${r.driver.shortName} (${r.driver.teamCode}) perdeu a traseira no óleo!`,
              '#a855f7',
              { x: r.x, z: r.z, racerId: r.id }
            );
          }
          break;
        }
      }
    }
  }

  // 4. Targeting & Combat (ONLY active once weapons unlock on Lap 2!)
  const standings = sortStandings(state.racers);
  const rankMap = new Map<string, number>();
  standings.forEach((r, idx) => rankMap.set(r.id, idx + 1));

  if (state.weaponsUnlocked) {
    for (const r of state.racers) {
      if (!r.alive || r.finished) continue;
      updateTargetingAndCombat(state, r, rng, dt, rankMap);
      stepGunBurst(state, r, rng, dt);
    }
    updateMines(state, physics, rng, dt);
    updateProjectiles(state, physics, rng, dt);
    updateRareSponsorDrop(state, rng, dt);
  } else {
    for (const r of state.racers) {
      r.lockTargetId = null;
      r.lockProgress = 0;
    }
  }

  updateSponsorDrops(state, dt);
  updateVisualEffects(state, dt);

  let audienceSum = 0;
  for (const r of state.racers) audienceSum += r.audience;
  state.totalAudience = Math.round(audienceSum);

  // 5. Race completion check
  const living = state.racers.filter((r) => r.alive);
  const unfinishedLiving = living.filter((r) => !r.finished);
  if (unfinishedLiving.length === 0 || (living.length <= 1 && state.elapsed > 5)) {
    if (living.length === 1 && !living[0].finished) {
      living[0].finished = true;
      living[0].finishTime = state.elapsed;
      living[0].status = 'FINALIZOU';
      pushEvent(
        state,
        living[0].lap,
        'race',
        `${living[0].driver.shortName} (${living[0].driver.teamCode}) é o ÚLTIMO HUMANO DE PÉ!`,
        '#facc15',
        { x: living[0].x, z: living[0].z, racerId: living[0].id }
      );
    }
    finalizeRace(state);
  }
}

function findBestTargetAhead(
  state: RaceState,
  racer: RacerState,
  rankMap: Map<string, number>,
  maxRange: number
): RacerState | null {
  const agg = getTraitAggregates(racer);
  const myRank = rankMap.get(racer.id) ?? 99;
  const fwdX = Math.sin(racer.heading);
  const fwdZ = Math.cos(racer.heading);

  let best: RacerState | null = null;
  let bestScore = -Infinity;

  for (const other of state.racers) {
    if (other.id === racer.id || !other.alive || other.finished) continue;
    // Teammates and Holding/Satellite allied teams never target each other intentionally
    if (areTeamsAllied(state, other.driver.teamId, racer.driver.teamId)) continue;

    const dx = other.x - racer.x;
    const dz = other.z - racer.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 4.5 || dist > maxRange) continue;

    const dot = (dx * fwdX + dz * fwdZ) / dist;
    if (dot < 0.74) continue;

    let score = 100 - dist + dot * 35;

    switch (agg.primaryStyle) {
      case 'revenge':
        if (other.id === racer.lastAttackerId) score += 450;
        break;
      case 'famous':
        score += other.driver.skills.fama * 2.5 + other.audience * 0.16;
        break;
      case 'wounded':
        score += (1 - other.hp / other.maxHp) * 180 + (other.spinTimer > 0 ? 120 : 0);
        break;
      case 'finisher':
        if (other.hp <= 45) score += 220;
        if ((rankMap.get(other.id) ?? 99) === 1 && racer.lap >= state.config.totalLaps - 1) score += 160;
        break;
      case 'leader':
        if ((rankMap.get(other.id) ?? 99) < myRank) score += 110;
        break;
      default:
        break;
    }

    if (score > bestScore) {
      bestScore = score;
      best = other;
    }
  }

  return best;
}

function updateTargetingAndCombat(
  state: RaceState,
  racer: RacerState,
  rng: SeededRng,
  dt: number,
  rankMap: Map<string, number>
): void {
  const target = findBestTargetAhead(state, racer, rankMap, 88);
  const preEff = getEffectiveSkill(racer.driver, 'precisao');

  if (target) {
    if (racer.lockTargetId === target.id) {
      const lockSpeed = 0.95 + (preEff / 100) * 0.9;
      racer.lockProgress = Math.min(1, racer.lockProgress + lockSpeed * dt);
    } else {
      racer.lockTargetId = target.id;
      racer.lockProgress = 0.15;
    }
    if (
      racer.status === 'ACELERANDO' &&
      (racer.driver.trait === 'Psicopata' || racer.driver.trait === 'Vingativo')
    ) {
      racer.status = 'CAÇANDO';
    }
  } else {
    racer.lockTargetId = null;
    racer.lockProgress = 0;
  }

  // Camarote manual mode skips AI firing
  if (state.camaroteRacerId === racer.id && !state.camaroteAutoFire) {
    return;
  }

  racer.aiDecisionTimer -= dt;
  if (racer.aiDecisionTimer > 0) return;
  // Energetic gunfire cadence so machine guns roar throughout pack battles!
  racer.aiDecisionTimer = rng.range(0.65, 1.35);

  const agg = getTraitAggregates(racer);
  const atkEff = getEffectiveSkill(racer.driver, 'ataque');
  const attackDesire = clamp(0.3 + atkEff * 0.0055 + agg.aggression, 0.14, 0.82);

  if (target && rng.next() < attackDesire) {
    const dist = Math.hypot(target.x - racer.x, target.z - racer.z);
    const missilePref = getMissilePreference(racer.driver);
    const isCalculista = racer.driver.trait === 'Calculista';
    const goodMissileWindow =
      !isCalculista || target.hp <= 48 || racer.lap >= state.config.totalLaps - 1;

    if (
      racer.missiles > 0 &&
      racer.missileCooldown <= 0 &&
      racer.lockProgress >= 0.72 &&
      dist >= 15 &&
      dist <= 88 &&
      goodMissileWindow &&
      rng.next() < missilePref * 0.34
    ) {
      tryFireMissile(state, racer, rng, false);
    } else if (racer.bullets > 0 && racer.gunCooldown <= 0 && racer.gunBurstRemaining <= 0 && dist <= 72) {
      tryFireGun(state, racer, rng, false);
    }
  }

  // Defensive mines (tactical & less spammy so track doesn't become an endless minefield)
  if (racer.mines > 0 && racer.mineCooldown <= 0) {
    let pursuerClose = false;
    for (const other of state.racers) {
      if (other.id === racer.id || !other.alive || areTeamsAllied(state, other.driver.teamId, racer.driver.teamId)) continue;
      const behind = forwardTrackDistance(other.distance, racer.distance, state.track.totalLength);
      if (behind > 5 && behind < 26) {
        pursuerClose = true;
        break;
      }
    }
    const mineChance = (pursuerClose ? 0.08 : 0.008) * agg.minePreference;
    if (rng.next() < mineChance) {
      tryDropMine(state, racer);
    }
  }
}

function tryFireGun(
  _state: RaceState,
  racer: RacerState,
  rng: SeededRng,
  manual: boolean
): boolean {
  if (racer.bullets <= 0 || racer.gunCooldown > 0 || racer.gunBurstRemaining > 0) return false;
  const burstSize = manual ? rng.int(9, 12) : rng.int(7, 11);
  racer.gunBurstRemaining = Math.min(racer.bullets, burstSize);
  racer.gunShotTimer = 0;
  racer.gunCooldown = manual ? 0.65 : rng.range(1.0, 1.7);
  return true;
}

function stepGunBurst(state: RaceState, racer: RacerState, rng: SeededRng, dt: number): void {
  if (racer.gunBurstRemaining <= 0 || racer.bullets <= 0) {
    racer.gunBurstRemaining = 0;
    return;
  }

  racer.gunShotTimer -= dt;
  if (racer.gunShotTimer > 0) return;

  // 1:1 audio-visual cadence (~11.8 rounds/sec, exact 85ms average spacing without 16.67ms frame drift)
  racer.gunShotTimer = Math.max(0.05, racer.gunShotTimer + 0.085);
  racer.gunBurstRemaining -= 1;
  racer.bullets -= 1;
  racer.bulletsUsed += 1;
  racer.gunBarrelSide = -racer.gunBarrelSide;

  const preEff = getEffectiveSkill(racer.driver, 'precisao');
  const atkEff = getEffectiveSkill(racer.driver, 'ataque');
  const spreadBase = 0.045 + (1 - preEff / 100) * 0.095;

  let aimHeading = racer.heading;
  if (racer.lockTargetId) {
    const tgt = state.racers.find((r) => r.id === racer.lockTargetId && r.alive);
    if (tgt) {
      const targetAngle = Math.atan2(tgt.x - racer.x, tgt.z - racer.z);
      const diff = normalizeAngle(targetAngle - racer.heading);
      if (Math.abs(diff) < 0.45) {
        aimHeading = racer.heading + diff * (0.55 + (preEff / 100) * 0.34);
      }
    }
  }

  const angle = aimHeading + rng.range(-spreadBase, spreadBase);
  const speed = 175;
  const fwdX = Math.sin(racer.heading);
  const fwdZ = Math.cos(racer.heading);
  const rightX = -Math.cos(racer.heading);
  const rightZ = Math.sin(racer.heading);
  const muzzleX = racer.x + fwdX * 2.5 + rightX * (racer.gunBarrelSide * 0.58);
  const muzzleZ = racer.z + fwdZ * 2.5 + rightZ * (racer.gunBarrelSide * 0.58);

  // Calibrated per-round minigun damage (1.55x compensated for 85ms 1:1 cadence -> identical DPS & ~50-55% mortality)
  const shockMul = racer.neuralShockTimer > 0 ? 1.22 : 1.0;
  const rawDamage = rng.range(0.31, 0.56) * (0.82 + atkEff / 220) * shockMul;

  state.projectiles.push({
    id: state.nextEntityId++,
    kind: 'bullet',
    ownerId: racer.id,
    ownerTeamId: racer.driver.teamId,
    targetId: racer.lockTargetId,
    x: muzzleX,
    y: 1.35,
    z: muzzleZ,
    vx: Math.sin(angle) * speed,
    vz: Math.cos(angle) * speed,
    heading: angle,
    speed,
    damage: rawDamage,
    age: 0,
    maxAge: 0.46,
    color: '#fde047',
  });

  spawnBurst(state, 'muzzle', muzzleX, 1.4, muzzleZ, 1.35, '#fbbf24', 0.075);
  racer.audience += 1.0 * racer.car.styleMultiplier;
}

function tryFireMissile(
  state: RaceState,
  racer: RacerState,
  rng: SeededRng,
  manual: boolean
): boolean {
  if (racer.missiles <= 0 || racer.missileCooldown > 0) return false;
  let target = racer.lockTargetId
    ? state.racers.find((r) => r.id === racer.lockTargetId && r.alive && !r.finished)
    : undefined;

  if (!target && manual) {
    const rankMap = new Map<string, number>();
    target = findBestTargetAhead(state, racer, rankMap, 96) ?? undefined;
  }
  if (!target) return false;

  racer.missiles -= 1;
  racer.missilesUsed += 1;
  state.trackCues?.push({ kind: 'launch', racer });
  racer.missileCooldown = 4.2;

  const atkEff = getEffectiveSkill(racer.driver, 'ataque');
  // Calibrated missile damage: 35-44 raw (ignores 50% base defense -> lethal finisher weapon!)
  const shockMul = racer.neuralShockTimer > 0 ? 1.22 : 1.0;
  const rawDamage = rng.range(35, 44) * (0.88 + atkEff / 340) * shockMul;
  const angle = Math.atan2(target.x - racer.x, target.z - racer.z);
  const speed = 104;

  state.projectiles.push({
    id: state.nextEntityId++,
    kind: 'missile',
    ownerId: racer.id,
    ownerTeamId: racer.driver.teamId,
    targetId: target.id,
    x: racer.x + Math.sin(racer.heading) * 2.6,
    y: 1.8,
    z: racer.z + Math.cos(racer.heading) * 2.6,
    vx: Math.sin(angle) * speed,
    vz: Math.cos(angle) * speed,
    heading: angle,
    speed,
    damage: rawDamage,
    age: 0,
    maxAge: 2.6,
    color: '#ff3b30',
  });

  racer.audience += Math.round(45 * racer.car.styleMultiplier);
  pushEvent(
    state,
    racer.lap,
    'missile',
    `🚀 ${racer.driver.shortName} (${racer.driver.teamCode}) disparou MÍSSIL em ${target.driver.shortName}!`,
    '#ef4444',
    { x: racer.x, z: racer.z, racerId: target.id }
  );
  return true;
}

function tryDropMine(state: RaceState, racer: RacerState): boolean {
  if (racer.mines <= 0 || racer.mineCooldown > 0) return false;
  racer.mines -= 1;
  racer.minesUsed += 1;
  racer.mineCooldown = 7.8;
  state.trackCues?.push({ kind: 'deploy', racer });

  const behindS =
    ((racer.distance - 3.8) % state.track.totalLength + state.track.totalLength) %
    state.track.totalLength;
  const sm = sampleTrackAt(state.track, behindS);
  const x = sm.x + sm.rx * racer.lateralOffset;
  const z = sm.z + sm.rz * racer.lateralOffset;

  state.mines.push({
    id: state.nextEntityId++,
    ownerId: racer.id,
    ownerTeamId: racer.driver.teamId,
    s: behindS,
    lateral: racer.lateralOffset,
    x,
    z,
    armTimer: 0.22,
    ownerSafeTimer: 2.2,
    armed: false,
    detonated: false,
  });

  racer.audience += Math.round(25 * racer.car.styleMultiplier);
  return true;
}

function updateMines(
  state: RaceState,
  physics: Physics2DEngine,
  rng: SeededRng,
  dt: number
): void {
  for (const mine of state.mines) {
    if (mine.detonated) continue;
    if (mine.ownerSafeTimer > 0) {
      mine.ownerSafeTimer = Math.max(0, mine.ownerSafeTimer - dt);
    }
    if (!mine.armed) {
      mine.armTimer -= dt;
      if (mine.armTimer <= 0) mine.armed = true;
      continue;
    }

    for (const racer of state.racers) {
      if (!racer.alive || racer.finished) continue;
      if (racer.id === mine.ownerId && mine.ownerSafeTimer > 0) continue;

      // Exact oriented-box (OBB) check against full car footprint + mine disc radius
      const dx = mine.x - racer.x;
      const dz = mine.z - racer.z;
      const fwdX = Math.sin(racer.heading);
      const fwdZ = Math.cos(racer.heading);
      const rightX = -Math.cos(racer.heading);
      const rightZ = Math.sin(racer.heading);
      const localFwd = dx * fwdX + dz * fwdZ;
      const localSide = dx * rightX + dz * rightZ;
      const halfL = 2.4 + 1.05;
      const halfW = (racer.car.id === 'tank' ? 1.3 : 1.15) + 1.05;

      if (Math.abs(localFwd) <= halfL && Math.abs(localSide) <= halfW) {
        mine.detonated = true;
        spawnBurst(state, 'explosion', mine.x, 1.3, mine.z, 7.2, '#ff6b00', 0.65);
        physics.applyExplosionImpulse(mine.x, mine.z, 12, 9.5);

        const owner = state.racers.find((r) => r.id === mine.ownerId) ?? null;
        const selfMine = owner && owner.id === racer.id;
        // Calibrated mine damage: 20-29 raw (~13-22 real HP + AoE shrapnel + spin)
        const rawDamage = rng.int(20, 29);
        applyDamage(
          state,
          physics,
          racer,
          selfMine ? null : owner,
          rawDamage,
          selfMine
            ? 'sua própria mina!'
            : owner
              ? `mina de ${owner.driver.shortName}`
              : 'mina na pista',
          false,
          rng
        );

        if (racer.alive) {
          racer.spinTimer = Math.max(racer.spinTimer, 0.85);
          racer.spinDirection = rng.next() < 0.5 ? -1 : 1;
          pushEvent(
            state,
            racer.lap,
            'mine',
            selfMine
              ? `💣 ${racer.driver.shortName} passou em cima da PRÓPRIA mina!`
              : `💣 ${racer.driver.shortName} detonou mina${owner ? ` de ${owner.driver.shortName}` : ''}!`,
            '#fb923c',
            { x: mine.x, z: mine.z, racerId: racer.id, combat: selfMine ? 'selfMine' : undefined }
          );
        }

        // Splash / AoE blast damage to nearby cars within 7.5m (scaled by proximity!)
        const blastRadius = 7.5;
        for (const nearby of state.racers) {
          if (!nearby.alive || nearby.finished || nearby.id === racer.id) continue;
          const bDist = Math.hypot(nearby.x - mine.x, nearby.z - mine.z);
          if (bDist < blastRadius) {
            const falloff = 1 - bDist / blastRadius;
            const splashRaw = Math.max(3, Math.round(rawDamage * 0.5 * falloff));
            const selfSplash = owner && owner.id === nearby.id;
            applyDamage(
              state,
              physics,
              nearby,
              selfSplash ? null : owner,
              splashRaw,
              owner && !selfSplash ? `estilhaços da mina de ${owner.driver.shortName}` : 'estilhaços de mina',
              false,
              rng
            );
          }
        }
        break;
      }
    }
  }

  state.mines = state.mines.filter((m) => !m.detonated);
}

function updateProjectiles(
  state: RaceState,
  physics: Physics2DEngine,
  rng: SeededRng,
  dt: number
): void {
  const remaining: ProjectileState[] = [];

  for (const p of state.projectiles) {
    p.age += dt;
    if (p.age >= p.maxAge) continue;

    if (p.kind === 'missile' && p.targetId) {
      const target = state.racers.find((r) => r.id === p.targetId && r.alive);
      if (target) {
        const desiredHeading = Math.atan2(target.x - p.x, target.z - p.z);
        const diff = normalizeAngle(desiredHeading - p.heading);
        p.heading += clamp(diff, -4.4 * dt, 4.4 * dt);
        p.vx = Math.sin(p.heading) * p.speed;
        p.vz = Math.cos(p.heading) * p.speed;
      }
    }

    p.x += p.vx * dt;
    p.z += p.vz * dt;

    // Permanent wrecks physically block shots!
    let consumed = false;
    for (const w of state.wrecks) {
      if (Math.hypot(p.x - w.x, p.z - w.z) < w.radius + 0.7) {
        state.trackCues?.push({ kind: p.kind === 'bullet' ? 'deflect' : 'blast', id: p.id, x: p.x, z: p.z });
        spawnBurst(
          state,
          p.kind === 'missile' ? 'explosion' : 'hit',
          p.x,
          1.3,
          p.z,
          p.kind === 'missile' ? 6.0 : 1.7,
          p.kind === 'missile' ? '#ff5500' : '#facc15',
          p.kind === 'missile' ? 0.5 : 0.2
        );
        consumed = true;
        break;
      }
    }
    if (consumed) continue;

    const hitRadius = p.kind === 'missile' ? 3.0 : 2.25;
    for (const target of state.racers) {
      if (!target.alive || target.finished || target.id === p.ownerId) continue;
      if (areTeamsAllied(state, target.driver.teamId, p.ownerTeamId)) continue;

      if (Math.hypot(p.x - target.x, p.z - target.z) < hitRadius) {
        const attacker = state.racers.find((r) => r.id === p.ownerId) ?? null;

        if (p.kind === 'missile') {
          const sobEff = getEffectiveSkill(target.driver, 'sobrevivencia');
          const evadeChance = clamp(0.1 + sobEff * 0.0022, 0.1, 0.3);
          if (rng.next() < evadeChance) {
            state.trackCues?.push({ kind: 'evade', id: p.id, x: p.x, z: p.z, target: target.id });
            spawnBurst(state, 'explosion', p.x, 1.8, p.z, 5.5, '#ff8800', 0.45);
            target.evadedHazards += 1;
            target.audience += Math.round(45 * target.car.styleMultiplier);
            pushEvent(
              state,
              target.lap,
              'missile',
              `⚡ ${target.driver.shortName} desviou de um míssil por milímetros!`,
              '#38bdf8',
              { x: target.x, z: target.z, racerId: target.id, combat:'evade' }
            );
            consumed = true;
            break;
          }

          spawnBurst(state, 'explosion', target.x, 1.5, target.z, 9.2, '#ff3b30', 0.75);
          if ((p.x-target.x)*Math.sin(target.heading)+(p.z-target.z)*Math.cos(target.heading)<-0.5)
            target.rearMissileAt=state.elapsed;
          physics.applyExplosionImpulse(target.x, target.z, 15, 11);
          state.trackCues?.push({ kind: 'blast', id: p.id, x: p.x, z: p.z, target: target.id });
          applyDamage(
            state,
            physics,
            target,
            attacker,
            p.damage,
            attacker ? `míssil de ${attacker.driver.shortName}` : 'míssil',
            true,
            rng
          );

          // Light AoE shrapnel from missile blast within 8m
          const missileSplashRadius = 8.0;
          for (const nearby of state.racers) {
            if (!nearby.alive || nearby.finished || nearby.id === target.id) continue;
            if (attacker && areTeamsAllied(state, nearby.driver.teamId, attacker.driver.teamId)) continue;
            const bDist = Math.hypot(nearby.x - target.x, nearby.z - target.z);
            if (bDist < missileSplashRadius) {
              const falloff = 1 - bDist / missileSplashRadius;
              const splashRaw = Math.max(4, Math.round(p.damage * 0.42 * falloff));
              applyDamage(
                state,
                physics,
                nearby,
                attacker,
                splashRaw,
                attacker ? `explosão do míssil de ${attacker.driver.shortName}` : 'explosão de míssil',
                false,
                rng
              );
            }
          }
          consumed = true;
          break;
        } else {
          state.trackCues?.push({ kind: 'hit', id: p.id, x: p.x, z: p.z, target: target.id });
          spawnBurst(state, 'hit', target.x, 1.35, target.z, 1.45, '#fde047', 0.12);
          applyDamage(
            state,
            physics,
            target,
            attacker,
            p.damage,
            attacker ? `metralhadora de ${attacker.driver.shortName}` : 'metralhadora',
            false,
            rng,
            true
          );
          consumed = true;
          break;
        }
      }
    }

    if (!consumed) remaining.push(p);
  }

  state.projectiles = remaining;
}

function applyDamage(
  state: RaceState,
  physics: Physics2DEngine,
  target: RacerState,
  attacker: RacerState | null,
  rawDamage: number,
  sourceLabel: string,
  isMissile: boolean,
  rng: SeededRng,
  isBullet = false
): void {
  if (!target.alive) return;
  // Ricochet grace shield right after a Lucky Save so rapid minigun ticks don't instantly double-tap!
  if (target.luckyGraceTimer > 0) return;

  const sorEff = getEffectiveSkill(target.driver, 'sorte');
  let realDamage: number;
  if (isBullet) {
    // Balanced fractional armor mitigation across archetypes (Interceptor ~0.81, Standard ~0.71, Tank ~0.57)
    const armorMitigation = clamp(1.0 - target.car.defense * 0.048, 0.5, 0.9);
    realDamage = Math.max(0.06, rawDamage * armorMitigation);
  } else {
    // Full 100% base car armor defense (halved only against missiles!)
    const baseCarDef = isMissile ? target.car.defense * 0.5 : target.car.defense;
    const preEff = getEffectiveSkill(target.driver, 'precisao');
    const estEff = getEffectiveSkill(target.driver, 'estamina');
    const defense = baseCarDef + preEff * 0.05 + estEff * 0.04;
    realDamage = Math.max(1, Math.round(rawDamage - defense));
  }

  // Passive Luck Grazing Blow: high Sorte causes occasional lucky ricochets (-22% damage)
  const grazeChance = clamp(sorEff * 0.2, 0, 16);
  if (rng.range(0, 100) < grazeChance) {
    realDamage = isBullet ? Math.max(0.05, realDamage * 0.78) : Math.max(1, Math.round(realDamage * 0.78));
  }

  target.hp -= realDamage;
  target.damageTaken += realDamage;
  target.hadHitTaken += 1;

  if (attacker) {
    target.lastAttackerId = attacker.id;
    attacker.damageDealt += realDamage;
    attacker.audience += realDamage * 0.5 * attacker.car.styleMultiplier;
  }

  if (target.hp <= 15 && target.hp > 0) {
    target.nearDeath = true;
  }

  if (target.hp <= 0) {
    const isSortudo = target.driver.trait === 'Sortudo';
    const saveChance = clamp(3 + sorEff * 0.34 + (isSortudo ? 7 : 0), 3, 42);
    if (rng.range(0, 100) <= saveChance) {
      const savedHp = Math.min(target.maxHp, Math.round(6 + sorEff * 0.1 + (isSortudo ? 3 : 0)));
      target.hp = savedHp;
      target.luckyGraceTimer = 1.2; // 1.2s ricochet shield (survives current burst, still on a razor's edge!)
      target.luckySaves += 1;
      target.nearDeath = true;
      target.audience += Math.round(160 * target.car.styleMultiplier);
      spawnBurst(state, 'lucky', target.x, 2.0, target.z, 6.8, '#facc15', 0.85);
      pushEvent(
        state,
        target.lap,
        'lucky_save',
        `🍀 SALVO PELA SORTE! ${target.driver.shortName} segurou com ${savedHp} HP + ricochete (${sourceLabel})!`,
        '#facc15',
        { x: target.x, z: target.z, racerId: target.id }
      );
      return;
    }

    // Car ACTUALLY explodes — race ends for them & permanent wreck spawns on track!
    target.hp = 0;
    target.alive = false;
    target.deathTime = state.elapsed;
    target.deathLap = target.lap;
    target.deathCause = sourceLabel;
    target.speedMps = 0;
    target.vx = 0;
    target.vz = 0;

    // Rare Miraculous Explosion Ejection! ~25-29% for Sortudo, 0-6% only for high-luck (>=40) non-Sortudo!
    const ejectionChance = isSortudo
      ? clamp(20 + sorEff * 0.12, 20, 30)
      : sorEff >= 40
        ? clamp((sorEff - 35) * 0.14, 0, 7)
        : 0;
    const ejectedAlive = ejectionChance > 0 && rng.range(0, 100) <= ejectionChance;

    spawnBurst(state, 'explosion', target.x, 1.6, target.z, 12.0, '#ff2a00', 1.1);
    physics.applyExplosionImpulse(target.x, target.z, 16, 12);
    spawnPermanentWreck(state, target);

    if (ejectedAlive) {
      target.status = 'EJETADO!';
      target.ejectedAlive = true;
      target.luckySaves += 1;
      target.nearDeath = true;
      target.audience += Math.round(240 * target.car.styleMultiplier);
      const tpl = rng.pick(MIRACULOUS_EJECTION_TEMPLATES);
      const msg = tpl.replace(/\{name\}/g, target.driver.shortName);
      target.ejectionMessage = msg;

      if (attacker) {
        // Rival wrecked the car for huge TV chaos, but no human kill since the pilot walked away!
        attacker.audience += Math.round(55 * attacker.car.styleMultiplier);
      }

      spawnBurst(state, 'lucky', target.x, 2.5, target.z, 8.5, '#fbbf24', 1.0);
      pushEvent(
        state,
        target.lap,
        'lucky_save',
        `🍀 MILAGRE NOS DESTROÇOS! ${msg} (Carro explodido por ${sourceLabel})`,
        '#fbbf24',
        { x: target.x, z: target.z, racerId: target.id }
      );
      return;
    }

    target.status = 'ELIMINADO';
    target.audience += Math.round(85 * target.car.styleMultiplier);

    const isFamousVictim = target.driver.skills.fama >= 35 || target.audience >= 700;

    if (attacker) {
      attacker.kills += 1;
      if (isFamousVictim) attacker.famousKills += 1;
      attacker.audience += Math.round((60 + (isFamousVictim ? 130 : 0)) * attacker.car.styleMultiplier);
    }

    pushEvent(
      state,
      target.lap,
      isFamousVictim ? 'famous_kill' : 'kill',
      isFamousVictim
        ? `💀 KILL FAMOSO! ${target.driver.shortName} (${target.driver.teamCode}) foi obliterado por ${sourceLabel}!`
        : `☠️ ELIMINADO! ${target.driver.shortName} (${target.driver.teamCode}) morreu (${sourceLabel}).`,
      isFamousVictim ? '#ff006e' : '#ef4444',
      { x: target.x, z: target.z, racerId: target.id }
    );
  }
}

function spawnPermanentWreck(state: RaceState, victim: RacerState): WreckState {
  const halfRoad = state.track.trackWidth * 0.5 - 1.5;
  let wreckLat = clamp(victim.lateralOffset, -halfRoad, halfRoad);

  // Anti-blocking rule: never seal off 100% of the track width with side-by-side wrecks
  for (const existing of state.wrecks) {
    const fwd = forwardTrackDistance(existing.s, victim.distance, state.track.totalLength);
    const bwd = forwardTrackDistance(victim.distance, existing.s, state.track.totalLength);
    if (Math.min(fwd, bwd) < 16 && Math.abs(existing.lateral - wreckLat) < 6.5) {
      wreckLat = existing.lateral >= 0 ? -halfRoad + 1.2 : halfRoad - 1.2;
    }
  }

  const sm = sampleTrackAt(state.track, victim.distance);
  const wreck: WreckState = {
    id: state.nextEntityId++,
    racerId: victim.id,
    driverName: victim.driver.shortName,
    teamCode: victim.driver.teamCode,
    primaryColor: victim.driver.primaryColor,
    archetype: victim.driver.archetype,
    s: victim.distance,
    lateral: wreckLat,
    x: sm.x + sm.rx * wreckLat,
    z: sm.z + sm.rz * wreckLat,
    heading: victim.heading + 0.35,
    radius: 2.35,
    createdAt: state.elapsed,
  };
  state.wrecks.push(wreck);
  return wreck;
}

/**
 * Rare Hunger Games Sponsor Drop: AT MOST 1 per race (often 0!).
 * Only eligible in the second half of the race, heavily weighted by Fama + Sorte.
 */
function updateRareSponsorDrop(state: RaceState, rng: SeededRng, dt: number): void {
  const minLap = Math.max(2, Math.ceil(state.config.totalLaps * 0.5));
  const leaderLap = Math.max(...state.racers.map((r) => (r.alive ? r.lap : 1)));

  // Update visual hype meter for UI feedback (represents eligibility affinity)
  for (const r of state.racers) {
    if (!r.alive || r.finished) continue;
    const fama = r.driver.skills.fama;
    const sorte = getEffectiveSkill(r.driver, 'sorte');
    const carisma = getEffectiveSkill(r.driver, 'carisma');
    r.hypeMeter = clamp(
      Math.round((fama * 1.4 + sorte * 0.9 + carisma * 0.45 + r.audience * 0.04) * r.car.styleMultiplier * 0.55),
      0,
      100
    );
  }

  if (state.dropsSpawned >= state.maxDropsPerRace || leaderLap < minLap) {
    return;
  }

  state.dropCheckTimer -= dt;
  if (state.dropCheckTimer > 0) return;
  state.dropCheckTimer = 18.0;

  const eligible = state.racers.filter(
    (r) => r.alive && !r.finished && (r.missiles === 0 || r.mines <= 1 || r.bullets <= 180)
  );
  if (eligible.length === 0) return;

  // Score by Fama + Sorte + Carisma
  const scored = eligible
    .map((r) => ({
      r,
      score:
        (r.driver.skills.fama * 1.9 +
          getEffectiveSkill(r.driver, 'sorte') * 1.35 +
          getEffectiveSkill(r.driver, 'carisma') * 0.6 +
          r.audience * 0.05) *
        r.car.styleMultiplier,
    }))
    .sort((a, b) => b.score - a.score);

  const top = scored[0];
  // Truly rare trigger: ~3%..10% per 18s check -> ~50-60% of races get 1 drop, rest get 0!
  const triggerChance = clamp(0.025 + (top.score / 280) * 0.075, 0.025, 0.1);
  if (rng.next() > triggerChance) return;

  // Weighted pick among top 3 famous/lucky candidates
  const pool = scored.slice(0, Math.min(3, scored.length)).map((x) => ({
    item: x.r,
    weight: Math.max(5, x.score),
  }));
  const luckyDriver = rng.weightedPick(pool);

  state.dropsSpawned += 1;

  let rewardKind: 'missile' | 'mines' | 'bullets';
  let rewardAmount: number;
  let color: string;
  if (luckyDriver.missiles === 0 && rng.next() < 0.5) {
    rewardKind = 'missile';
    rewardAmount = 1;
    color = '#ef4444';
  } else if (luckyDriver.mines <= 1 && rng.next() < 0.65) {
    rewardKind = 'mines';
    rewardAmount = 2;
    color = '#f97316';
  } else {
    rewardKind = 'bullets';
    rewardAmount = 180;
    color = '#00e5ff';
  }

  state.drops.push({
    id: state.nextEntityId++,
    targetRacerId: luckyDriver.id,
    driverName: luckyDriver.driver.shortName,
    teamCode: luckyDriver.driver.teamCode,
    rewardKind,
    rewardAmount,
    x: luckyDriver.x,
    y: 44,
    z: luckyDriver.z,
    progress: 0,
    delivered: false,
    color,
  });

  const label =
    rewardKind === 'missile' ? '+1 MÍSSIL' : rewardKind === 'mines' ? '+2 MINAS' : '+180 BALAS';

  pushEvent(
    state,
    luckyDriver.lap,
    'drop',
    `🎁 SPONSOR DROP RARO! Fãs enviaram ${label} para ${luckyDriver.driver.shortName} (${luckyDriver.driver.teamCode})!`,
    '#00e5ff',
    { x: luckyDriver.x, z: luckyDriver.z, racerId: luckyDriver.id }
  );
}

function updateSponsorDrops(state: RaceState, dt: number): void {
  const active = [];
  for (const drop of state.drops) {
    const target = state.racers.find((r) => r.id === drop.targetRacerId);
    if (!target || !target.alive) continue;

    drop.progress += dt / 1.7;
    drop.x = target.x;
    drop.z = target.z;
    drop.y = Math.max(1.8, (1 - Math.min(1, drop.progress)) * 44);

    if (drop.progress >= 1 && !drop.delivered) {
      drop.delivered = true;
      target.dropsReceived += 1;
      if (drop.rewardKind === 'missile') target.missiles += drop.rewardAmount;
      else if (drop.rewardKind === 'mines') target.mines += drop.rewardAmount;
      else target.bullets += drop.rewardAmount;
      target.audience += Math.round(50 * target.car.styleMultiplier);
      spawnBurst(state, 'drop', target.x, 2.0, target.z, 7.0, drop.color, 0.7);
      continue;
    }

    active.push(drop);
  }
  state.drops = active;
}

function updateVisualEffects(state: RaceState, dt: number): void {
  for (const b of state.bursts) b.age += dt;
  state.bursts = state.bursts.filter((b) => b.age < b.maxAge);
}

function finalizeRace(state: RaceState): void {
  state.finished = true;
  const ranked = sortStandings(state.racers);

  const summary: PostRaceSummaryRow[] = ranked.map((r, idx) => {
    const pos = idx + 1;
    const survived = r.alive;

    let weaponBonus = 0;
    if (r.missilesUsed > 0) weaponBonus += 0.5;
    if (r.minesUsed > 0) weaponBonus += 0.4;
    if (r.bulletsUsed > 180) weaponBonus += 0.3;

    const nearDeathBonus = survived && r.hp <= 15 ? 100 : 0;
    const finalAudience = Math.round((r.audience + nearDeathBonus) * (1 + weaponBonus));
    r.audience = finalAudience;

    const podiumPts = pos === 1 ? 10 : pos === 2 ? 6 : pos === 3 ? 4 : 0;
    const championshipPoints = (survived ? podiumPts + 2 : 0) + r.kills + r.famousKills * 2;

    const evoPodium = pos === 1 ? 5 : pos === 2 ? 3 : pos === 3 ? 2 : 0;
    const evolutionPoints = survived
      ? Math.min(10, evoPodium + 1 + (r.hp <= 15 ? 2 : 0) + r.kills + r.famousKills)
      : r.ejectedAlive
        ? 2
        : 0;

    let nextTemporaryTrait: TemporaryTraitId | null = null;
    if (survived) {
      // Calibrated Showman (~0.8-1.2/race): famous kill OR huge 3500M+ audience with 6.5s+ heavy drift!
      if (pos === 1 && r.kills >= 1) nextTemporaryTrait = 'Destemido';
      else if (r.famousKills > 0 || (finalAudience >= 3500 && r.driftTime >= 6.5)) nextTemporaryTrait = 'Showman';
      else if (r.hp <= 15 || r.luckySaves > 0) nextTemporaryTrait = 'Medroso';
      else if (pos === 1) nextTemporaryTrait = 'Destemido';
    } else if (r.ejectedAlive) {
      nextTemporaryTrait = 'Medroso';
    }

    const newPerks: string[] = [];
    if ((survived || r.ejectedAlive) && (r.luckySaves > 0 || (survived && r.hp <= 15 && r.hadHitTaken >= 2))) {
      newPerks.push('A Sorte Estava do Meu Lado');
    }
    if (survived && r.evadedHazards >= 3 && r.damageTaken === 0) {
      newPerks.push('Instinto Selvagem');
    }

    return {
      position: pos,
      gridSlot: r.gridSlot,
      racerId: r.id,
      driverName: r.driver.name,
      nickname: r.driver.earnedTitle ?? r.driver.lastName,
      teamId: r.driver.teamId,
      teamCode: r.driver.teamCode,
      teamName: r.driver.teamName,
      primaryColor: r.driver.primaryColor,
      archetype: r.driver.archetype,
      carModelId: r.build.modelId,
      carUpgrades: r.build.levels,
      trait: r.driver.trait,
      temporaryTrait: r.driver.temporaryTrait,
      alive: survived,
      hp: Math.max(0, Math.round(r.hp)),
      maxHp: r.maxHp,
      kills: r.kills,
      famousKills: r.famousKills,
      damageDealt: Math.round(r.damageDealt),
      luckySaves: r.luckySaves,
      evadedHazards: r.evadedHazards,
      driftTime: r.driftTime,
      hadHitTaken: r.hadHitTaken,
      missilesUsed: r.missilesUsed,
      minesUsed: r.minesUsed,
      bulletsUsed: r.bulletsUsed,
      dropsReceived: r.dropsReceived,
      audience: finalAudience,
      championshipPoints,
      evolutionPoints,
      nextTemporaryTrait,
      newPerks,
      deathLap: r.deathLap,
      deathCause: r.deathCause,
      ejectedAlive: r.ejectedAlive,
      ejectionMessage: r.ejectionMessage,
    };
  });

  state.summary = summary;
  state.totalAudience = summary.reduce((acc, row) => acc + row.audience, 0);
}

function applyCamaroteStim(
  state: RaceState,
  racer: RacerState,
  kind: 'adrenaline' | 'neural_shock'
): boolean {
  if (racer.stimCharges <= 0 || !racer.alive || racer.finished) return false;
  racer.stimCharges -= 1;

  const perm = racer.driver.trait;
  const temp = racer.driver.temporaryTrait;

  if (kind === 'adrenaline') {
    let duration = 8.0;
    let audienceGain = 40;
    let msg = `💉 INJEÇÃO DE ADRENALINA! ${racer.driver.shortName} cravou o pé no assoalho (+14% ritmo por 8s)!`;

    if (temp === 'Showman') {
      duration = 8.5;
      audienceGain = 78;
      msg = `💉 ADRENALINA NO SHOWMAN ${racer.driver.shortName}! Drift em chamas — a arquibancada alienígena foi ao delírio!`;
    } else if (temp === 'Medroso') {
      duration = 5.5;
      racer.oilOnTires = Math.min(1, racer.oilOnTires + 0.14);
      audienceGain = 30;
      msg = `💉 ADRENALINA EM ${racer.driver.shortName} (Medroso)! Entrou em pânico acelerando com as mãos tremendo!`;
    } else if (temp === 'Destemido' || perm === 'Psicopata' || perm === 'Ambicioso') {
      duration = 10.0;
      audienceGain = 52;
      msg = `💉 INJEÇÃO DE ADRENALINA! ${racer.driver.shortName} (${temp ?? perm}) arrancou em modo turbo por 10s!`;
    }

    racer.adrenalineTimer = Math.max(racer.adrenalineTimer, duration);
    racer.audience += Math.round(audienceGain * racer.car.styleMultiplier);
    spawnBurst(state, 'drop', racer.x, 1.5, racer.z, 4.6, '#22d3ee', 0.45);
    pushEvent(state, racer.lap, 'camarote', msg, '#22d3ee', {
      x: racer.x,
      z: racer.z,
      racerId: racer.id,
    });
    return true;
  }

  // kind === 'neural_shock'
  let duration = 6.5;
  let audienceGain = 36;
  let msg = `⚡ CHOQUE NEURAL em ${racer.driver.shortName}! Recarga de armas 1.75x e +22% dano por 6.5s!`;

  racer.gunCooldown = 0;
  racer.missileCooldown = Math.min(racer.missileCooldown, 0.35);

  if (temp === 'Medroso') {
    duration = 4.5;
    audienceGain = 42;
    if (state.weaponsUnlocked && racer.mines > 0) {
      racer.mineCooldown = 0;
      tryDropMine(state, racer);
      msg = `⚡ CHOQUE NEURAL em ${racer.driver.shortName} (Medroso)! Levou um susto e largou uma mina defensiva na hora!`;
    } else {
      msg = `⚡ CHOQUE NEURAL em ${racer.driver.shortName} (Medroso)! Reflexo de pânico liberou as armas mais rápido!`;
    }
  } else if (perm === 'Psicopata' || perm === 'Vingativo') {
    duration = 8.5;
    audienceGain = 55;
    msg = `⚡ CHOQUE NEURAL! ${racer.driver.shortName} (${perm}) entrou em fúria sanguinária (+22% dano e recarga turbo por 8.5s)!`;
  } else if (perm === 'Calculista' || perm === 'Veterano') {
    racer.lockProgress = 1;
    audienceGain = 40;
    msg = `⚡ CHOQUE NEURAL em ${racer.driver.shortName} (${perm})! Mira travada 100% instantaneamente com sobrecarga de armas!`;
  }

  racer.neuralShockTimer = Math.max(racer.neuralShockTimer, duration);
  racer.audience += Math.round(audienceGain * racer.car.styleMultiplier);
  spawnBurst(state, 'lucky', racer.x, 1.6, racer.z, 4.8, '#e879f9', 0.45);
  pushEvent(state, racer.lap, 'camarote', msg, '#e879f9', {
    x: racer.x,
    z: racer.z,
    racerId: racer.id,
  });
  return true;
}

/**
 * Runs a complete deterministic race headless (no Three.js) using the exact same 2D tire & combat physics.
 */
export function simulateRaceHeadless(config: RaceConfig): RaceState {
  const ctrl = createRaceController(config);
  const maxTicks = 60 * 320;
  let ticks = 0;
  while (!ctrl.state.finished && ticks < maxTicks) {
    ctrl.step(1 / 60);
    ticks++;
  }
  if (!ctrl.state.finished) {
    finalizeRace(ctrl.state);
  }
  return ctrl.state;
}
