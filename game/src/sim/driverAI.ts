import type { RaceState, RacerState } from './types';
import { clamp, getActiveTraits, getEffectiveSkill } from './data';
import { forwardTrackDistance, sampleTrackAt } from './tracks';

export interface DriverControlOutput {
  steer: number; // -1 (right) .. +1 (left)
  throttle: number; // 0..1
  brake: number; // 0..1
  handbrake: boolean;
  reverse: boolean;
  targetSpeedMps: number;
  desiredLateral: number;
  avoiding: boolean;
  catchUpMul: number; // subtle rubber-band + slipstream multiplier
  inSlipstream: boolean;
}

export function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function getTraitAggregates(racer: RacerState) {
  const traits = getActiveTraits(racer.driver);
  let aggression = 0;
  let driftBonus = 0;
  let brakingRisk = 1;
  let hazardCaution = 0;
  let minePreference = 1;
  for (const t of traits) {
    aggression += t.ai.aggression;
    driftBonus += t.ai.driftBonus;
    brakingRisk *= t.ai.brakingRisk;
    hazardCaution += t.ai.hazardCaution;
    minePreference *= t.ai.minePreference;
  }
  const primaryStyle = traits[traits.length - 1].ai.targetStyle;
  return { aggression, driftBonus, brakingRisk, hazardCaution, minePreference, primaryStyle };
}

export function getFatigueMultiplier(racer: RacerState, totalLaps: number): number {
  const estamina = getEffectiveSkill(racer.driver, 'estamina');
  const progress = clamp((racer.lap - 1) / Math.max(1, totalLaps - 1), 0, 1);
  // Moderate fatigue curve so backmarkers stay competitive while stamina still pays off late-race
  const maxLoss = 0.22 - (estamina / 100) * 0.18;
  return Math.max(0.7, 1 - progress * maxLoss);
}

/**
 * Pure-Pursuit Steering + 7-Lane Sensor Avoidance + Subtle Catch-Up & Slipstream + Drift Control.
 */
export function computeDriverControls(
  state: RaceState,
  racer: RacerState,
  leaderDistance: number,
  secondDistance: number
): DriverControlOutput {
  const track = state.track;
  const halfRoad = track.trackWidth * 0.5;
  const maxSafeLat = halfRoad - 1.9;

  const fatigue = getFatigueMultiplier(racer, state.config.totalLaps);
  const lifeFactor = 0.72 + (racer.hp / racer.maxHp) * 0.28;
  const agg = getTraitAggregates(racer);

  const velEff = getEffectiveSkill(racer.driver, 'velocidade');
  const curEff = getEffectiveSkill(racer.driver, 'curvas');
  const preEff = getEffectiveSkill(racer.driver, 'precisao');
  const sobEff = getEffectiveSkill(racer.driver, 'sobrevivencia');

  // Coast cleanly after finishing
  if (racer.finished) {
    const ahead = sampleTrackAt(track, racer.distance + 20);
    const desiredHeading = Math.atan2(ahead.x - racer.x, ahead.z - racer.z);
    const err = normalizeAngle(desiredHeading - racer.heading);
    return {
      steer: clamp(err * 1.5, -1, 1),
      throttle: racer.speedMps < 18 ? 0.25 : 0,
      brake: racer.speedMps > 22 ? 0.5 : 0,
      handbrake: false,
      reverse: false,
      targetSpeedMps: 18,
      desiredLateral: 0,
      avoiding: false,
      catchUpMul: 1,
      inSlipstream: false,
    };
  }

  // Automatic reverse recovery if wedged against wall/wreck
  if (racer.reverseTimer > 0) {
    const curSample = sampleTrackAt(track, racer.distance);
    const trackHeading = Math.atan2(curSample.tx, curSample.tz);
    const headErr = normalizeAngle(trackHeading - racer.heading);
    const steerDir =
      Math.abs(racer.lateralOffset) > 2 ? Math.sign(racer.lateralOffset) : -Math.sign(headErr || 1);
    return {
      steer: clamp(steerDir * 0.9, -1, 1),
      throttle: 0.78,
      brake: 0,
      handbrake: false,
      reverse: true,
      targetSpeedMps: -15,
      desiredLateral: 0,
      avoiding: true,
      catchUpMul: 1,
      inSlipstream: false,
    };
  }

  const curSample = sampleTrackAt(track, racer.distance);
  racer.zone = curSample.zone;

  // --- Dynamic Catch-Up & Aerodynamic Slipstream (keeps packs battling nose-to-tail!) ---
  let inSlipstream = false;
  for (const other of state.racers) {
    if (other.id === racer.id || !other.alive || other.finished) continue;
    const ahead = forwardTrackDistance(racer.distance, other.distance, track.totalLength);
    if (ahead > 4.0 && ahead < 42 && Math.abs(other.lateralOffset - racer.lateralOffset) < 4.2) {
      inSlipstream = true;
      break;
    }
  }

  let catchUpMul = 1.0;
  const gapToLeader = leaderDistance - racer.totalDistance;
  if (gapToLeader > 14) {
    // Progressive rubber-band catch-up (up to +24%) so mid-pack brawlers & Tanks stay in combat range!
    catchUpMul += clamp((gapToLeader - 14) / 135, 0, 0.24);
  } else if (gapToLeader <= 0.5 && leaderDistance - secondDistance > 22) {
    // Smooth runaway leader moderation (-10.5% max) to keep late-race battles tense without erasing skill
    catchUpMul -= clamp((leaderDistance - secondDistance - 22) / 140, 0, 0.105);
  }
  if (inSlipstream) {
    catchUpMul += 0.10;
  }
  if (racer.adrenalineTimer > 0) {
    catchUpMul += 0.14;
  }

  // 1. Evaluate 7 lateral lanes using virtual sensors (wrecks, mines, oil, slower cars)
  const detectDist = clamp(26 + (sobEff * 0.65 + preEff * 0.35) * 0.44 + agg.hazardCaution * 16, 20, 68);
  // Look slightly ahead for corner apex so drivers dive cleanly to the inside BEFORE the turn!
  const apexSample = sampleTrackAt(track, racer.distance + 20);
  const apexCurv = (curSample.curvature + apexSample.curvature) * 0.5;
  const apexHug = clamp(apexCurv * 185, -maxSafeLat * 0.72, maxSafeLat * 0.72);
  const wander = Math.sin(racer.totalDistance / 38 + racer.gridSlot * 2.1) * (1 - preEff / 100) * 1.0;
  const preferredLine = clamp(apexHug + wander, -maxSafeLat, maxSafeLat);

  const laneCount = 7;
  let bestLaneLat = preferredLine;
  let bestLaneScore = -Infinity;
  let avoiding = false;
  let closestThreatDist = Infinity;

  const nearbyWrecks = state.wrecks
    .map((w) => ({ w, ahead: forwardTrackDistance(racer.distance, w.s, track.totalLength) }))
    .filter((x) => {
      if (x.ahead > track.totalLength - 18 && !racer.passedHazardIds.has(`w_${x.w.id}`)) {
        racer.passedHazardIds.add(`w_${x.w.id}`);
        racer.evadedHazards += 1;
      }
      return x.ahead > 1.0 && x.ahead <= detectDist;
    });

  const nearbyMines = state.mines
    .filter((m) => !m.detonated && m.armed && (m.ownerId !== racer.id || m.ownerSafeTimer <= 0))
    .map((m) => ({ m, ahead: forwardTrackDistance(racer.distance, m.s, track.totalLength) }))
    .filter((x) => {
      if (x.ahead > track.totalLength - 18 && !racer.passedHazardIds.has(`m_${x.m.id}`)) {
        racer.passedHazardIds.add(`m_${x.m.id}`);
        racer.evadedHazards += 1;
      }
      return x.ahead > 1.0 && x.ahead <= detectDist * 0.88;
    });

  const nearbyOils = track.oilSpots
    .map((o) => ({ o, ahead: forwardTrackDistance(racer.distance, o.s, track.totalLength) }))
    .filter((x) => {
      if (x.ahead > track.totalLength - 18 && !racer.passedHazardIds.has(`o_${x.o.id}`)) {
        racer.passedHazardIds.add(`o_${x.o.id}`);
        racer.evadedHazards += 1;
      }
      return x.ahead > 1.0 && x.ahead <= detectDist * 0.92;
    });

  const nearbyCars = state.racers
    .filter((other) => other.id !== racer.id && other.alive && !other.finished)
    .map((other) => ({ other, ahead: forwardTrackDistance(racer.distance, other.distance, track.totalLength) }))
    .filter((x) => x.ahead > 1.5 && x.ahead <= 36);

  const huntTarget =
    state.weaponsUnlocked &&
    racer.lockTargetId &&
    (racer.driver.trait === 'Psicopata' || racer.driver.trait === 'Vingativo')
      ? state.racers.find((x) => x.id === racer.lockTargetId && x.alive) ?? null
      : null;

  for (let i = 0; i < laneCount; i++) {
    const frac = laneCount > 1 ? (i / (laneCount - 1)) * 2 - 1 : 0;
    const laneLat = frac * maxSafeLat;

    let score =
      -Math.abs(laneLat - preferredLine) * 2.1 - Math.abs(laneLat - racer.lateralOffset) * 1.0;

    for (const { w, ahead } of nearbyWrecks) {
      const gap = Math.abs(laneLat - w.lateral);
      const req = w.radius + 2.8;
      if (gap < req) {
        const urgency = 1.4 - ahead / detectDist;
        score -= (req - gap) * 125 * urgency;
        if (Math.abs(racer.lateralOffset - w.lateral) < req) {
          closestThreatDist = Math.min(closestThreatDist, ahead);
        }
      }
    }

    for (const { m, ahead } of nearbyMines) {
      const gap = Math.abs(laneLat - m.lateral);
      const req = 3.5;
      if (gap < req) {
        const urgency = 1.35 - ahead / detectDist;
        score -= (req - gap) * 95 * urgency;
        if (Math.abs(racer.lateralOffset - m.lateral) < req) {
          closestThreatDist = Math.min(closestThreatDist, ahead);
        }
      }
    }

    for (const { o, ahead } of nearbyOils) {
      const gap = Math.abs(laneLat - o.lateral);
      const req = o.radius + 1.8;
      if (gap < req) {
        const urgency = 1.2 - ahead / detectDist;
        score -= (req - gap) * 48 * urgency;
        if (Math.abs(racer.lateralOffset - o.lateral) < req) {
          closestThreatDist = Math.min(closestThreatDist, ahead);
        }
      }
    }

    for (const { other, ahead } of nearbyCars) {
      const gap = Math.abs(laneLat - other.lateralOffset);
      if (gap < 3.4 && other.speedMps < racer.speedMps + 6) {
        score -= (3.4 - gap) * (38 * (1.2 - ahead / 38));
      }
    }

    if (huntTarget) {
      const ahead = forwardTrackDistance(racer.distance, huntTarget.distance, track.totalLength);
      if (ahead > 8 && ahead < 52) {
        score += Math.max(0, 26 - Math.abs(laneLat - huntTarget.lateralOffset) * 4);
      }
    }

    if (score > bestLaneScore) {
      bestLaneScore = score;
      bestLaneLat = laneLat;
    }
  }

  avoiding = closestThreatDist < detectDist * 0.78 && Math.abs(bestLaneLat - preferredLine) > 1.8;

  // 2. Fast, exciting lookahead target speed (tighter skill spread + catch-up keeps battles close!)
  const contaminationPenalty = Math.min(0.42, racer.tireDirt * 0.3 + racer.oilOnTires * 0.5);
  const effectiveGrip =
    racer.car.grip *
    (0.92 + (curEff / 100) * 0.16) *
    fatigue *
    (1 - contaminationPenalty) *
    (1 + Math.max(0, catchUpMul - 1) * 0.5);
  const rhythmWave = Math.sin(state.elapsed * 0.65 + racer.gridSlot * 1.9) * 3.5;
  const topSpeedKmh =
    (racer.car.topSpeedKmh * (0.93 + (velEff / 100) * 0.14) + rhythmWave) *
    fatigue *
    lifeFactor *
    catchUpMul;
  const topSpeedMps = topSpeedKmh / 3.6;

  const effectiveBraking =
    racer.car.braking * (0.88 + (preEff / 100) * 0.2) * (1 - contaminationPenalty * 0.3);

  let targetSpeedMps = Math.min(
    topSpeedMps,
    (curSample.speedLimitKmh * effectiveGrip * clamp(agg.brakingRisk, 0.88, 1.05)) / 3.6
  );

  for (let d = 10; d <= 170; d += 12) {
    const fSample = sampleTrackAt(track, racer.distance + d);
    const fLimitMps = Math.min(
      topSpeedMps,
      (fSample.speedLimitKmh * effectiveGrip * clamp(agg.brakingRisk, 0.88, 1.05)) / 3.6
    );
    const safeMps = Math.sqrt(fLimitMps * fLimitMps + 2 * effectiveBraking * 0.66 * d);
    if (safeMps < targetSpeedMps) {
      targetSpeedMps = safeMps;
    }
  }

  if (closestThreatDist < 16 && agg.hazardCaution > 0.08) {
    targetSpeedMps = Math.min(targetSpeedMps, 30);
  }

  // 3. Pure Pursuit steering + active counter-steer stability
  const speed = Math.hypot(racer.vx, racer.vz);
  const lookAheadDist = avoiding
    ? clamp(10 + speed * 0.22, 10, 22)
    : clamp(12 + speed * 0.26, 12, 30);
  const aimSample = sampleTrackAt(track, racer.distance + lookAheadDist);
  const aimX = aimSample.x + aimSample.rx * bestLaneLat;
  const aimZ = aimSample.z + aimSample.rz * bestLaneLat;

  const desiredHeading = Math.atan2(aimX - racer.x, aimZ - racer.z);
  const headingErr = normalizeAngle(desiredHeading - racer.heading);

  // Active counter-steer assists holding stylish slides without pushing wide into walls
  const counterSteerTerm = -racer.slipAngle * (0.42 + (curEff / 100) * 0.22);
  const steerGain = 2.35 + (preEff / 100) * 0.45;
  const steer = clamp(headingErr * steerGain + counterSteerTerm - racer.angularVel * 0.16, -1, 1);

  const sharpTurnFactor = Math.abs(headingErr) > 0.42 ? 0.68 : 1.0;
  const adjustedTargetSpeed = targetSpeedMps * sharpTurnFactor;

  let throttle = 0;
  let brake = 0;
  if (racer.speedMps < adjustedTargetSpeed - 0.6) {
    throttle = clamp((adjustedTargetSpeed - racer.speedMps) / 7 + 0.45, 0.35, 1);
  } else if (racer.speedMps > adjustedTargetSpeed + 1.0) {
    brake = clamp((racer.speedMps - adjustedTargetSpeed) / 10, 0.28, 1);
  } else {
    throttle = 0.55;
  }

  // Expressive corner drifting! Only engage controlled slide when comfortably inside road margins
  const nearWall = Math.abs(racer.lateralOffset) > maxSafeLat * 0.78;
  const cornerSeverity = clamp(Math.abs(curSample.curvature) / 0.036, 0, 1);
  const isDriftLover =
    racer.driver.temporaryTrait === 'Showman' ||
    racer.car.id === 'showcar' ||
    agg.driftBonus >= 0.12 ||
    racer.adrenalineTimer > 0;
  const wantsDrift =
    !avoiding &&
    !nearWall &&
    racer.speedMps > 24 &&
    ((isDriftLover && cornerSeverity > 0.35) || (!isDriftLover && cornerSeverity > 0.58 && agg.driftBonus >= 0));

  return {
    steer,
    throttle,
    brake,
    handbrake: wantsDrift,
    reverse: false,
    targetSpeedMps: adjustedTargetSpeed,
    desiredLateral: bestLaneLat,
    avoiding,
    catchUpMul,
    inSlipstream,
  };
}
