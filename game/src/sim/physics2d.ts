import type { RaceState, RacerState, WreckState } from './types';
import { clamp, getEffectiveSkill } from './data';
import type { DriverControlOutput } from './driverAI';
import { getFatigueMultiplier } from './driverAI';
import { projectPointToTrack, shortestSignedTrackDelta } from './tracks';

export interface PhysicsCallbacks {
  onWallImpact: (racer: RacerState, impactSpeed: number) => void;
  onWreckImpact: (racer: RacerState, wreck: WreckState, impactSpeed: number) => void;
}

/**
 * Official MAD EARTH 2D Free-Body Tire Physics Engine (Bicycle / Slip-Angle + Counter-Steer + Mass Impulses).
 * Tuned for fast, thrilling 1x isometric racing with expressive counter-steering drifts and pack battles.
 */
export class Physics2DEngine {
  private stateRef: RaceState;

  constructor(state: RaceState) {
    this.stateRef = state;
  }

  public applyExplosionImpulse(x: number, z: number, radius: number, strength: number): void {
    for (const r of this.stateRef.racers) {
      if (!r.alive || r.finished) continue;
      const dx = r.x - x;
      const dz = r.z - z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.1 && dist < radius) {
        const falloff = 1 - dist / radius;
        const mag = (strength * falloff) / (r.car.massKg / 1200);
        r.vx += (dx / dist) * mag;
        r.vz += (dz / dist) * mag;
        r.angularVel += (dx > 0 ? 1 : -1) * falloff * 2.2;
      }
    }
  }

  public step(
    state: RaceState,
    controls: Map<string, DriverControlOutput>,
    dt: number,
    callbacks: PhysicsCallbacks
  ): void {
    const track = state.track;
    const halfRoad = track.trackWidth * 0.5;
    const wallLimit = halfRoad + track.shoulderWidth - 1.25;

    for (const r of state.racers) {
      if (!r.alive) continue;
      const ctrl = controls.get(r.id);
      if (!ctrl) continue;

      r.steerInput = ctrl.steer;
      r.throttleInput = ctrl.throttle;
      r.brakeInput = ctrl.brake;
      r.handbrake = ctrl.handbrake;
      r.targetLateralOffset = ctrl.desiredLateral;
      r.inSlipstream = ctrl.inSlipstream;

      const fatigue = getFatigueMultiplier(r, state.config.totalLaps);
      const lifeFactor = 0.72 + (r.hp / r.maxHp) * 0.28;
      const velEff = getEffectiveSkill(r.driver, 'velocidade');
      const curEff = getEffectiveSkill(r.driver, 'curvas');
      const sorEff = getEffectiveSkill(r.driver, 'sorte');

      // Surface contamination
      const offAsphalt = Math.abs(r.lateralOffset) > halfRoad - 0.45;
      if (offAsphalt) r.tireDirt = Math.min(1, r.tireDirt + 0.4 * dt);
      else r.tireDirt = Math.max(0, r.tireDirt - 0.22 * dt);
      r.oilOnTires = Math.max(0, r.oilOnTires - 0.14 * dt);

      const contamination = Math.min(0.52, r.tireDirt * 0.3 + r.oilOnTires * 0.6);

      // Local forward (+Z at heading=0) & right (-X at heading=0)
      const fwdX = Math.sin(r.heading);
      const fwdZ = Math.cos(r.heading);
      const rightX = -Math.cos(r.heading);
      const rightZ = Math.sin(r.heading);

      let vFwd = r.vx * fwdX + r.vz * fwdZ;
      let vLat = r.vx * rightX + r.vz * rightZ;

      const prevVFwd = vFwd;
      const prevVLat = vLat;

      const topSpeedMps =
        (r.car.topSpeedKmh *
          (0.93 + (velEff / 100) * 0.14) *
          fatigue *
          lifeFactor *
          ctrl.catchUpMul) /
        3.6;

      // Longitudinal acceleration, braking & drag
      const engineAccel =
        r.car.acceleration *
        (0.92 + (velEff / 100) * 0.16) *
        fatigue *
        lifeFactor *
        (1 + (ctrl.catchUpMul - 1) * 1.15);

      if (ctrl.reverse) {
        vFwd = Math.max(-16, vFwd - engineAccel * 0.72 * dt);
        r.isBraking = false;
      } else if (r.spinTimer > 0) {
        r.spinTimer = Math.max(0, r.spinTimer - dt);
        vFwd *= Math.max(0, 1 - 1.1 * dt);
        r.isBraking = true;
      } else {
        if (ctrl.throttle > 0 && vFwd < topSpeedMps) {
          const speedDropoff = clamp(1 - (vFwd / (topSpeedMps * 1.22)) * 0.48, 0.35, 1);
          vFwd += ctrl.throttle * engineAccel * speedDropoff * dt;
        }
        if (ctrl.brake > 0) {
          const decel = ctrl.brake * r.car.braking * (1 - contamination * 0.3) * dt;
          if (Math.abs(vFwd) <= decel) vFwd = 0;
          else vFwd -= Math.sign(vFwd) * decel;
          r.isBraking = true;
        } else {
          r.isBraking = false;
        }
      }

      const rollDrag = offAsphalt ? 0.92 : 0.12;
      vFwd -= vFwd * rollDrag * dt;
      vFwd -= Math.sign(vFwd) * vFwd * vFwd * 0.00038 * dt;

      // Steering + Expressive Drift Oversteer + Counter-Steer Catch!
      const wheelbase = 2.55;
      const maxSteerRad = 0.62;
      const highSpeedFactor = 1 / (1 + (vFwd * vFwd) / 4800);
      const steerAngle = ctrl.steer * maxSteerRad * highSpeedFactor;

      if (r.spinTimer > 0) {
        const targetSpinYaw = r.spinDirection * (4.4 + (1 - sorEff / 100) * 2.0);
        r.angularVel += (targetSpinYaw - r.angularVel) * Math.min(1, 5.5 * dt);
      } else {
        // Responsive turn-in so cars carve hairpins cleanly without plowing into outer walls
        const driftTurnInBoost = ctrl.handbrake ? 1.2 : 1.08;
        const desiredYaw =
          Math.abs(vFwd) > 0.6 ? (vFwd / wheelbase) * Math.tan(steerAngle) * driftTurnInBoost : 0;
        const yawResponse = (ctrl.handbrake ? 11.5 : 10.5) * (1 - contamination * 0.35);
        r.angularVel += (desiredYaw - r.angularVel) * Math.min(1, yawResponse * dt);
      }

      r.heading += r.angularVel * dt;

      // Rotate velocity in car frame -> creates genuine physical lateral slip!
      const dYaw = r.angularVel * dt;
      const cosD = Math.cos(dYaw);
      const sinD = Math.sin(dYaw);
      const newVFwd = vFwd * cosD - vLat * sinD;
      const newVLat = vFwd * sinD + vLat * cosD;
      vFwd = newVFwd;
      vLat = newVLat;

      // Strong lateral centripetal tire grip (keeps cars cleanly off walls) while preserving
      // an expressive, controllable slip angle & counter-steer when drifting!
      const catchUpGripAssist = 1 + Math.max(0, ctrl.catchUpMul - 1) * 0.35;
      const effectiveGrip =
        r.car.grip * (0.92 + (curEff / 100) * 0.2) * fatigue * (1 - contamination) * catchUpGripAssist;
      const handbrakeStiffMul = ctrl.handbrake ? 0.56 : 1.0;
      const handbrakeMaxMul = ctrl.handbrake ? 0.82 : 1.0;
      const spinMul = r.spinTimer > 0 ? 0.22 : 1.0;
      const curbSaveBoost = Math.abs(r.lateralOffset) > halfRoad - 1.2 && r.spinTimer <= 0 ? 1.25 : 1.0;

      const latStiffness = 10.2 * effectiveGrip * handbrakeStiffMul * spinMul * curbSaveBoost;
      const maxLatAccel = 58.0 * effectiveGrip * handbrakeMaxMul * spinMul * curbSaveBoost;
      const latCorrection = clamp(vLat * latStiffness, -maxLatAccel, maxLatAccel);
      vLat -= latCorrection * dt;

      // Reconstruct world velocity
      const nFwdX = Math.sin(r.heading);
      const nFwdZ = Math.cos(r.heading);
      const nRightX = -Math.cos(r.heading);
      const nRightZ = Math.sin(r.heading);

      r.vx = nFwdX * vFwd + nRightX * vLat;
      r.vz = nFwdZ * vFwd + nRightZ * vLat;
      r.x += r.vx * dt;
      r.z += r.vz * dt;
      r.y = 0;

      r.speedMps = Math.hypot(r.vx, r.vz);
      r.slipAngle = Math.abs(vFwd) > 4.0 ? Math.atan2(vLat, Math.abs(vFwd)) : 0;
      r.driftAngle = r.slipAngle;

      // Authentic visual front-wheel angle WITH COUNTER-STEER!
      // When drifting (|slipAngle| > 0.1), front wheels turn OPPOSITE to the slide (-slipAngle)
      // so you clearly see the car sliding sideways with front tires counter-steered!
      const absSlip = Math.abs(r.slipAngle);
      const driftBlend = clamp((absSlip - 0.08) / 0.18, 0, 1);
      const normalWheelAngle = ctrl.steer * 0.48;
      const counterWheelAngle = clamp(-r.slipAngle * 1.65, -0.62, 0.62);
      const targetWheelAngle = normalWheelAngle * (1 - driftBlend) + counterWheelAngle * driftBlend;
      r.wheelSteerAngle += (targetWheelAngle - r.wheelSteerAngle) * Math.min(1, 14 * dt);

      // Lively 3D chassis pitch (braking dive / launch squat) & roll (corner body lean)
      const longAccel = (vFwd - prevVFwd) / Math.max(dt, 1e-4);
      const latAccel = (vLat - prevVLat) / Math.max(dt, 1e-4);
      const targetPitch = clamp(-longAccel * 0.0045, -0.1, 0.1);
      const targetRoll = clamp(latAccel * 0.0085 + r.slipAngle * 0.22, -0.2, 0.2);
      r.pitch += (targetPitch - r.pitch) * Math.min(1, 11 * dt);
      r.roll += (targetRoll - r.roll) * Math.min(1, 11 * dt);

      // Live driving status + Show Drift audience bonus
      if (r.finished) {
        r.status = 'FINALIZOU';
      } else if (r.spinTimer > 0) {
        r.status = 'RODOU!';
      } else if (ctrl.reverse) {
        r.status = 'RÉ';
      } else if (absSlip > 0.16 && r.speedMps > 20) {
        const isShow =
          ctrl.handbrake || r.car.id === 'showcar' || r.driver.temporaryTrait === 'Showman';
        r.status = isShow ? 'SHOW DRIFT' : 'DRIFT';
        r.driftTime += dt;
        r.audience += (isShow ? 16 : 6) * r.car.styleMultiplier * dt;
      } else if (ctrl.avoiding) {
        r.status = 'DESVIANDO';
      } else if (r.isBraking) {
        r.status = 'FREANDO';
      } else {
        r.status = 'ACELERANDO';
      }

      // Automatic reverse unstuck recovery
      if (!r.finished && state.elapsed > 2.2) {
        if (r.reverseTimer > 0) {
          r.reverseTimer = Math.max(0, r.reverseTimer - dt);
        } else if (r.speedMps < 3.0) {
          r.stuckTimer += dt;
          if (r.stuckTimer > 0.8) {
            r.reverseTimer = 0.8;
            r.stuckTimer = 0;
          }
        } else {
          r.stuckTimer = Math.max(0, r.stuckTimer - dt * 2);
        }
      }
    }

    // 2. Mass-weighted car-to-car rigid collisions
    this.resolveCarToCarCollisions(state);

    // 3. Permanent wreck rigid collisions
    this.resolveWreckCollisions(state, callbacks);

    if (state.scraping) {
      for (const [id, until] of state.scraping) {
        if (until <= state.elapsed) state.scraping.delete(id);
      }
    }
    // 4. Smooth spline wall containment & progress tracking
    for (const r of state.racers) {
      if (!r.alive) continue;
      const proj = projectPointToTrack(track, r.x, r.z, r.distance);

      if (Math.abs(proj.lateral) > wallLimit) {
        const sign = Math.sign(proj.lateral);
        const clampedLat = sign * (wallLimit - 0.15);
        r.x = proj.sample.x + proj.sample.rx * clampedLat;
        r.z = proj.sample.z + proj.sample.rz * clampedLat;

        const vOut = r.vx * proj.sample.rx * sign + r.vz * proj.sample.rz * sign;
        if (vOut > 0) {
          if (r.speedMps > 8 && vOut < r.speedMps * .55) {
            state.scraping?.set(r.id, state.elapsed + .18);
          }
          if (vOut > 1.5) state.trackCues?.push({ kind: 'wall', racer: r, speed: vOut });
          r.vx -= proj.sample.rx * sign * vOut * 1.25;
          r.vz -= proj.sample.rz * sign * vOut * 1.25;
          r.vx *= 0.88;
          r.vz *= 0.88;
          r.angularVel *= 0.4;
          r.tireDirt = Math.min(1, r.tireDirt + 0.12);
          if (vOut > 18 && r.wallCooldown <= 0) {
            r.wallCooldown = 1.0;
            callbacks.onWallImpact(r, vOut);
          }
        }
        r.lateralOffset = clampedLat;
      } else {
        r.lateralOffset = proj.lateral;
      }

      const deltaS = shortestSignedTrackDelta(r.distance, proj.s, track.totalLength);
      r.totalDistance += deltaS;
      r.distance = proj.s;
      r.zone = proj.sample.zone;
    }
  }

  private resolveCarToCarCollisions(state: RaceState): void {
    const living = state.racers.filter((r) => r.alive);
    const minDist = 3.1;
    const minDistSq = minDist * minDist;

    for (let i = 0; i < living.length; i++) {
      const a = living[i];
      for (let j = i + 1; j < living.length; j++) {
        const b = living[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 <= 0.0001 || d2 >= minDistSq) continue;

        const dist = Math.sqrt(d2);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;

        const invMassA = 1 / a.car.massKg;
        const invMassB = 1 / b.car.massKg;
        const invSum = invMassA + invMassB;

        a.x -= nx * overlap * (invMassA / invSum);
        a.z -= nz * overlap * (invMassA / invSum);
        b.x += nx * overlap * (invMassB / invSum);
        b.z += nz * overlap * (invMassB / invSum);

        const rvx = b.vx - a.vx;
        const rvz = b.vz - a.vz;
        const velAlongNormal = rvx * nx + rvz * nz;
        if (velAlongNormal < 0) {
          state.trackCues?.push({ kind: 'contact', racer: a, other: b, speed: -velAlongNormal });
          const restitution = 0.32;
          const jImp = (-(1 + restitution) * velAlongNormal) / invSum;
          a.vx -= nx * jImp * invMassA;
          a.vz -= nz * jImp * invMassA;
          b.vx += nx * jImp * invMassB;
          b.vz += nz * jImp * invMassB;

          const torqueKick = clamp(Math.abs(velAlongNormal) * 0.035, 0, 1.1);
          a.angularVel += (nx * Math.cos(a.heading) - nz * Math.sin(a.heading)) * torqueKick;
          b.angularVel -= (nx * Math.cos(b.heading) - nz * Math.sin(b.heading)) * torqueKick;
        }
      }
    }
  }

  private resolveWreckCollisions(state: RaceState, callbacks: PhysicsCallbacks): void {
    for (const r of state.racers) {
      if (!r.alive || r.finished) continue;
      for (const w of state.wrecks) {
        const dx = r.x - w.x;
        const dz = r.z - w.z;
        const minDist = w.radius + 1.5;
        const d2 = dx * dx + dz * dz;
        if (d2 <= 0.0001 || d2 >= minDist * minDist) continue;

        const dist = Math.sqrt(d2);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;

        r.x += nx * overlap;
        r.z += nz * overlap;

        const vn = r.vx * nx + r.vz * nz;
        if (vn < 0) {
          const impactSpeed = -vn;
          r.vx -= nx * vn * 1.4;
          r.vz -= nz * vn * 1.4;
          r.vx *= 0.68;
          r.vz *= 0.68;
          r.angularVel += (nx > 0 ? 1 : -1) * clamp(impactSpeed * 0.075, 0.35, 1.9);

          if (r.wreckCooldown <= 0) {
            r.wreckCooldown = 1.5;
            callbacks.onWreckImpact(r, w, impactSpeed);
          }
        }
      }
    }
  }
}
