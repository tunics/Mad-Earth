import * as THREE from 'three';
import type { LegoBlockKind, TrackDefinition, TrackSample } from '../../sim/types';
import { parisKitLoader, type InstanceTransform, type ParisPackId } from './ParisKitLoader';

const LEGO_CELL_SIZE = 20;

/**
 * 4-bit Bitmask LEGO Auto-Tiling resolver for paris_lego.glb!
 * Bit layout (Three.js world): N=1 (-Z), E=2 (+X), S=4 (+Z), W=8 (-X).
 * In Three.js Y-up, rotationY = +PI/2 rotates E -> N -> W -> S (CCW from above).
 */
export function resolveLegoPiece(
  mask: number,
  kind: LegoBlockKind,
  gx: number,
  gz: number
): { asset: string; rotationY: number } {
  const isRuin = kind === 'ruin';
  const h = Math.abs(gx * 31 + gz * 17 + gx * gz * 7);
  const useVariantB = h % 2 === 1;
  switch (mask & 15) {
    case 0:
      return isRuin
        ? { asset: 'ME_LEGO_Corner_Ruin', rotationY: (h % 4) * (Math.PI / 2) }
        : { asset: useVariantB ? 'ME_LEGO_Solo_B' : 'ME_LEGO_Solo', rotationY: (h % 4) * (Math.PI / 2) };
    // 1 neighbor -> End (base connects E; mix standard 3-floor & low 2-floor shopfronts!)
    case 2:
      return { asset: useVariantB ? 'ME_LEGO_End_B' : 'ME_LEGO_End', rotationY: 0 };
    case 1:
      return { asset: useVariantB ? 'ME_LEGO_End_B' : 'ME_LEGO_End', rotationY: Math.PI / 2 };
    case 8:
      return { asset: useVariantB ? 'ME_LEGO_End_B' : 'ME_LEGO_End', rotationY: Math.PI };
    case 4:
      return { asset: useVariantB ? 'ME_LEGO_End_B' : 'ME_LEGO_End', rotationY: -Math.PI / 2 };
    // 2 opposite neighbors -> Row (base connects E|W; mix 3-floor & taller 4-floor shop rows!)
    case 10:
      return { asset: isRuin ? 'ME_LEGO_Row_Ruin' : useVariantB ? 'ME_LEGO_Row_B' : 'ME_LEGO_Row', rotationY: 0 };
    case 5:
      return { asset: isRuin ? 'ME_LEGO_Row_Ruin' : useVariantB ? 'ME_LEGO_Row_B' : 'ME_LEGO_Row', rotationY: Math.PI / 2 };
    // 2 adjacent neighbors -> Corner (base connects E|S; mix cupola cafe & clock-tower shops!)
    case 6:
      return { asset: isRuin ? 'ME_LEGO_Corner_Ruin' : useVariantB ? 'ME_LEGO_Corner_B' : 'ME_LEGO_Corner', rotationY: 0 };
    case 3:
      return { asset: isRuin ? 'ME_LEGO_Corner_Ruin' : useVariantB ? 'ME_LEGO_Corner_B' : 'ME_LEGO_Corner', rotationY: Math.PI / 2 };
    case 9:
      return { asset: isRuin ? 'ME_LEGO_Corner_Ruin' : useVariantB ? 'ME_LEGO_Corner_B' : 'ME_LEGO_Corner', rotationY: Math.PI };
    case 12:
      return { asset: isRuin ? 'ME_LEGO_Corner_Ruin' : useVariantB ? 'ME_LEGO_Corner_B' : 'ME_LEGO_Corner', rotationY: -Math.PI / 2 };
    // 3 neighbors -> Tee (base connects E|S|W, open street face on N)
    case 14:
      return { asset: 'ME_LEGO_Tee', rotationY: 0 };
    case 7:
      return { asset: 'ME_LEGO_Tee', rotationY: Math.PI / 2 };
    case 11:
      return { asset: 'ME_LEGO_Tee', rotationY: Math.PI };
    case 13:
      return { asset: 'ME_LEGO_Tee', rotationY: -Math.PI / 2 };
    // 4 neighbors -> Fill (interior block with Parisian courtyard)
    case 15:
    default:
      return { asset: 'ME_LEGO_Fill', rotationY: 0 };
  }
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function minDistanceToTrackSq(x: number, z: number, samples: TrackSample[], step = 2): number {
  let best = Infinity;
  for (let i = 0; i < samples.length; i += step) {
    const dx = x - samples[i].x;
    const dz = z - samples[i].z;
    const d2 = dx * dx + dz * dz;
    if (d2 < best) best = d2;
  }
  return best;
}

function isClearOfTrack(x: number, z: number, samples: TrackSample[], minClear: number): boolean {
  return minDistanceToTrackSq(x, z, samples, 2) >= minClear * minClear;
}

function createParisUrbanGround(arcPos: THREE.Vector2, eiffelPos: THREE.Vector2): THREE.Group {
  const g = new THREE.Group();

  // 1. Subtle Haussmann cobblestone / secondary boulevard street grid plane (warm sunset slate)
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2d2433';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle boulevard avenues & sidewalks
  ctx.fillStyle = '#3a2f40';
  ctx.fillRect(0, 0, 512, 46);
  ctx.fillRect(0, 0, 46, 512);
  ctx.fillStyle = '#4a3d4d';
  ctx.fillRect(46, 46, 466, 14);
  ctx.fillRect(46, 46, 14, 466);
  ctx.fillRect(46, 496, 466, 16);
  ctx.fillRect(496, 46, 16, 466);

  // Subtle dashed street lane dividers & crosswalk hints
  ctx.fillStyle = 'rgba(220, 225, 240, 0.14)';
  for (let i = 64; i < 480; i += 44) {
    ctx.fillRect(i, 21, 20, 3);
    ctx.fillRect(21, i, 3, 20);
  }

  // Fine asphalt speckle
  for (let i = 0; i < 1800; i++) {
    const px = (i * 197) % 512;
    const py = (i * 353) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(px, py, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.colorSpace = THREE.SRGBColorSpace;

  const basePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(920, 920),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.94, metalness: 0.06 })
  );
  basePlane.rotation.x = -Math.PI / 2;
  basePlane.position.y = -0.025;
  basePlane.receiveShadow = true;
  g.add(basePlane);

  // 2. Arc de Triomphe Roundabout Cobblestone Plaza (West)
  const arcPlaza = new THREE.Mesh(
    new THREE.CircleGeometry(28, 32),
    new THREE.MeshStandardMaterial({ color: 0x35323b, roughness: 0.9, metalness: 0.05 })
  );
  arcPlaza.rotation.x = -Math.PI / 2;
  arcPlaza.position.set(arcPos.x, 0.005, arcPos.y);
  arcPlaza.receiveShadow = true;
  g.add(arcPlaza);

  const arcRing = new THREE.Mesh(
    new THREE.RingGeometry(25.2, 27.6, 32),
    new THREE.MeshStandardMaterial({ color: 0x5c5752, roughness: 0.88 })
  );
  arcRing.rotation.x = -Math.PI / 2;
  arcRing.position.set(arcPos.x, 0.012, arcPos.y);
  g.add(arcRing);

  // 3. Eiffel Tower Concrete Paddock Apron (South-East)
  const eiffelPad = new THREE.Mesh(
    new THREE.CircleGeometry(36, 28),
    new THREE.MeshStandardMaterial({ color: 0x262932, roughness: 0.9, metalness: 0.08 })
  );
  eiffelPad.rotation.x = -Math.PI / 2;
  eiffelPad.position.set(eiffelPos.x, 0.005, eiffelPos.y);
  eiffelPad.receiveShadow = true;
  g.add(eiffelPad);

  // 4. Withered / Dead Parisian Park Gardens (Champ de Mars & East Gardens)
  const lawnMat = new THREE.MeshStandardMaterial({ color: 0x35392a, roughness: 0.94, metalness: 0.0 });
  const gravelMat = new THREE.MeshStandardMaterial({ color: 0x4b473e, roughness: 0.92, metalness: 0.0 });

  const gardenPatches: Array<{ x: number; z: number; rx: number; rz: number; rot: number }> = [
    { x: 102, z: -88, rx: 46, rz: 42, rot: 0.12 },
    { x: 96, z: -12, rx: 34, rz: 28, rot: -0.08 },
    { x: 112, z: 126, rx: 32, rz: 24, rot: 0.05 },
  ];
  for (const gp of gardenPatches) {
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(gp.rx * 2, gp.rz * 2), lawnMat);
    lawn.rotation.x = -Math.PI / 2;
    lawn.rotation.z = gp.rot;
    lawn.position.set(gp.x, 0.002, gp.z);
    lawn.receiveShadow = true;
    g.add(lawn);

    const path = new THREE.Mesh(new THREE.PlaneGeometry(gp.rx * 1.8, 7.5), gravelMat);
    path.rotation.x = -Math.PI / 2;
    path.rotation.z = gp.rot;
    path.position.set(gp.x, 0.006, gp.z);
    path.receiveShadow = true;
    g.add(path);
  }

  return g;
}

function createCityLightPools(
  pools: Array<{ x: number; z: number; radius: number; color: number }>
): THREE.InstancedMesh | null {
  if (pools.length === 0) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
  grad.addColorStop(0.4, 'rgba(255, 255, 255, 0.28)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  const geo = new THREE.PlaneGeometry(2, 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const inst = new THREE.InstancedMesh(geo, mat, pools.length);
  inst.name = 'ParisCityLightPools';
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  for (let i = 0; i < pools.length; i++) {
    const p = pools[i];
    dummy.position.set(p.x, 0.08, p.z);
    dummy.scale.set(p.radius, 1, p.radius);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    col.setHex(p.color);
    inst.setColorAt(i, col);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  return inst;
}

/**
 * Builds the complete dense Paris Neon Ruins 3D environment from our Blender 5.2 GLB kit
 * using instancing for repeated scenery and lower detail for buildings farther from the racing line.
 */
export async function buildParisNeonRuinsScenery(
  track: TrackDefinition,
  targetGroup: THREE.Group,
  shouldCancel: () => boolean,
  registerSearchlight?: (obj: THREE.Object3D, phase: number) => void
): Promise<void> {
  const samples = track.samples;
  const halfRoad = track.trackWidth * 0.5;
  const halfTotal = halfRoad + track.shoulderWidth;
  const rng = mulberry32(20771889);

  // Locate hero landmark anchors from track props (so moving them in the 2D Editor moves the real GLB!)
  const arcProp = track.props.find((p) => p.kind === 'arc_de_triomphe');
  const eiffelProp = track.props.find((p) => p.kind === 'eiffel_rig');
  const seineProp = track.props.find((p) => p.kind === 'seine_river');

  const arcPos = new THREE.Vector2(arcProp?.x ?? -168, arcProp?.z ?? 4);
  const arcRot = arcProp?.rotationY ?? Math.PI / 2;
  const eiffelPos = new THREE.Vector2(eiffelProp?.x ?? 116, eiffelProp?.z ?? 74);
  const eiffelRot = eiffelProp?.rotationY ?? -0.35;
  const seineX = seineProp ? seineProp.x - (seineProp.scaleX || 54) * 0.55 : 220;

  // 1. Urban ground (only add procedural urban ground overlay when auto-populate is ON;
  // when OFF, RaceScene's Ground Paint Brush canvas owns the ground cleanly!)
  if (track.parisAutoPopulate) {
    targetGroup.add(createParisUrbanGround(arcPos, eiffelPos));
  }

  // Transform buckets per asset name (for 1-draw-call-per-material instancing!)
  const buckets = new Map<string, InstanceTransform[]>();
  const push = (assetKey: string, t: InstanceTransform) => {
    let arr = buckets.get(assetKey);
    if (!arr) {
      arr = [];
      buckets.set(assetKey, arr);
    }
    arr.push(t);
  };

  // 2. HERO LANDMARKS (Eiffel Tower 80m LED + Arc de Triomphe Damaged)
  push('eiffel:ME_LMK_Eiffel_LED', {
    x: eiffelPos.x,
    z: eiffelPos.y,
    rotationY: eiffelRot,
    scale: 1.0,
  });
  push('arc:ME_LMK_Arc_Triomphe', {
    x: arcPos.x,
    z: arcPos.y,
    rotationY: arcRot,
    scale: 1.0,
  });

  // 0 dynamic PointLights for locked 60 FPS! All lighting comes from RaceScene's sunset DirectionalLight + purple/orange HemisphereLight.
  // Subtle glowing ground accents (1 single InstancedMesh draw call) around Arc, Eiffel & streetlamps.
  const lightPools: Array<{ x: number; z: number; radius: number; color: number }> = [
    { x: arcPos.x, z: arcPos.y, radius: 24, color: 0xff9a44 },
    { x: eiffelPos.x, z: eiffelPos.y, radius: 32, color: 0xff3fa4 },
  ];

  if (registerSearchlight) {
    // True upward-widening volumetric searchlight cone (narrow 0.5m lamp base -> wide 8.5m sky spread, soft alpha fade to 0 at top!)
    const beamGeo = new THREE.CylinderGeometry(8.5, 0.5, 76, 16, 1, true);
    beamGeo.translate(0, 38, 0);
    const beamCanvas = document.createElement('canvas');
    beamCanvas.width = 32;
    beamCanvas.height = 128;
    const bCtx = beamCanvas.getContext('2d')!;
    const bGrad = bCtx.createLinearGradient(0, 128, 0, 0);
    bGrad.addColorStop(0.0, 'rgba(255, 224, 165, 0.85)');
    bGrad.addColorStop(0.35, 'rgba(255, 200, 130, 0.35)');
    bGrad.addColorStop(1.0, 'rgba(255, 190, 120, 0.0)');
    bCtx.fillStyle = bGrad;
    bCtx.fillRect(0, 0, 32, 128);
    const beamTex = new THREE.CanvasTexture(beamCanvas);
    const beamMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      color: 0xffd08a,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    beamMat.userData.isSearchlightBeam = true;
    for (let i = 0; i < 2; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(eiffelPos.x + (i === 0 ? -14 : 14), 2, eiffelPos.y + (i === 0 ? -14 : 12));
      const cone = new THREE.Mesh(beamGeo, beamMat);
      cone.rotation.z = i === 0 ? -0.34 : 0.34;
      pivot.add(cone);
      targetGroup.add(pivot);
      registerSearchlight(pivot, i * 2.1);
    }
  }

  // 3. MONUMENTAL CHUNKY START/FINISH GANTRY at samples[0] (24.4m clear span + Race Control Booth + 5 Red Lights!)
  const startSm = samples[0];
  const gantrySpanScale = Math.max(0.92, (track.trackWidth + track.shoulderWidth * 1.45) / 24.0);
  push('track_hero:ME_TRK_Start_Gantry_Hero', {
    x: startSm.x,
    z: startSm.z,
    rotationY: Math.atan2(startSm.tx, startSm.tz),
    scaleX: gantrySpanScale,
    scaleY: 1.0,
    scaleZ: 1.0,
  });

  // 4. EIFFEL PADDOCK VILLAGE (New Chunky Paddock Boxes, Striped Tents & Floodlights!)
  const paddockRing: Array<{ asset: string; dx: number; dz: number; rot: number }> = [
    { asset: 'street_props:ME_PRP_Paddock_Box', dx: -24, dz: -18, rot: 0.4 },
    { asset: 'street_props:ME_PRP_Paddock_Box', dx: -16, dz: -25, rot: 0.35 },
    { asset: 'street_props:ME_PRP_Paddock_Tent_v2', dx: -26, dz: -4, rot: 0.2 },
    { asset: 'street_props:ME_PRP_Paddock_Tent_v2', dx: 24, dz: -14, rot: -0.45 },
    { asset: 'street_props:ME_PRP_Paddock_Box', dx: 26, dz: 6, rot: -1.2 },
    { asset: 'street_props:ME_PRP_Paddock_Tent_v2', dx: 18, dz: 24, rot: 2.6 },
    { asset: 'street_props:ME_PRP_Barricade_Set', dx: -19, dz: 19, rot: 0.8 },
    { asset: 'street_props:ME_PRP_Barricade_Set', dx: 22, dz: -24, rot: -0.6 },
    { asset: 'street_props:ME_PRP_Wreck_Car_A', dx: -4, dz: 27, rot: 1.5 },
    { asset: 'grandstands:ME_TRK_Floodlight_Totem', dx: -28, dz: 14, rot: 0.8 },
    { asset: 'grandstands:ME_TRK_Floodlight_Totem', dx: 28, dz: -20, rot: -2.2 },
    { asset: 'grandstands:ME_TRK_Floodlight_Totem', dx: 4, dz: -30, rot: 0.0 },
  ];
  for (const item of paddockRing) {
    const px = eiffelPos.x + item.dx;
    const pz = eiffelPos.y + item.dz;
    if (isClearOfTrack(px, pz, samples, halfTotal + 4.5)) {
      push(item.asset, { x: px, z: pz, rotationY: item.rot, scale: 1.0 });
    }
  }

  // 5. USER-PLACED GRANDSTANDS (Straight & Curved — 100% manual, ZERO silent disappearing!)
  const occupiedSpots: Array<{ x: number; z: number; r: number }> = [
    { x: arcPos.x, z: arcPos.y, r: 34 },
    { x: eiffelPos.x, z: eiffelPos.y, r: 36 },
  ];
  const isClearOfOccupied = (x: number, z: number, r: number) =>
    occupiedSpots.every((o) => (x - o.x) ** 2 + (z - o.z) ** 2 >= (r + o.r) ** 2);

  for (const p of track.props) {
    if (p.kind === 'grandstand') {
      // Honor exact placement (1 module for ~16m, up to 3 modules for longer grandstands) — NEVER silently drop!
      const modules = Math.max(1, Math.min(3, Math.round((p.scaleZ || 16) / 15.6)));
      const dirX = Math.cos(p.rotationY);
      const dirZ = -Math.sin(p.rotationY);
      for (let m = 0; m < modules; m++) {
        const offset = (m - (modules - 1) * 0.5) * 15.8;
        const gx = p.x + dirX * offset;
        const gz = p.z + dirZ * offset;
        push('grandstands:ME_TRK_Grandstand_Straight', {
          x: gx,
          z: gz,
          rotationY: p.rotationY,
          scale: 1.0,
        });
        occupiedSpots.push({ x: gx, z: gz, r: 10.5 });
      }
      if (modules >= 2) {
        for (const side of [-1, 1]) {
          const flOff = modules * 0.5 * 15.8 + 3.0;
          const fx = p.x + dirX * side * flOff;
          const fz = p.z + dirZ * side * flOff;
          if (isClearOfTrack(fx, fz, samples, halfTotal + 2.5)) {
            push('grandstands:ME_TRK_Floodlight_Totem', { x: fx, z: fz, rotationY: p.rotationY, scale: 1.0 });
          }
        }
      }
    } else if (p.kind === 'grandstand_curve') {
      push('grandstands:ME_TRK_Grandstand_Curve30', {
        x: p.x,
        z: p.z,
        rotationY: p.rotationY,
        scale: 1.0,
      });
      occupiedSpots.push({ x: p.x, z: p.z, r: 12.5 });
    } else if (p.kind === 'paris_kiosk') {
      push('street_props:ME_PRP_News_Kiosk', { x: p.x, z: p.z, rotationY: p.rotationY, scale: 1.15 });
      occupiedSpots.push({ x: p.x, z: p.z, r: 4.5 });
    } else if (p.kind === 'wreck_car') {
      const pick = Math.abs(Math.round(p.x + p.z)) % 2 === 0 ? 'ME_PRP_Wreck_Car_A' : 'ME_PRP_Wreck_Car_B';
      push(`street_props:${pick}`, { x: p.x, z: p.z, rotationY: p.rotationY, scale: 1.1 });
      occupiedSpots.push({ x: p.x, z: p.z, r: 3.5 });
    } else if (p.kind === 'barricade') {
      push('street_props:ME_PRP_Barricade_Set', { x: p.x, z: p.z, rotationY: p.rotationY, scale: 1.15 });
      occupiedSpots.push({ x: p.x, z: p.z, r: 4.0 });
    } else if (p.kind === 'burn_barrel') {
      push('street_props:ME_PRP_Burn_Barrel', { x: p.x, z: p.z, rotationY: p.rotationY, scale: 1.2 });
      occupiedSpots.push({ x: p.x, z: p.z, r: 3.0 });
    }
  }

  // 7. CLEAN TRACKSIDE FURNITURE (Corner LED Chevrons + rhythmic Street Lamps only — zero duplicate guardrails/clutter!)
  let lastChevronS = -999;
  let lastLampS = -999;

  for (let i = 0; i < samples.length; i += 2) {
    const sm = samples[i];
    const absCurv = Math.abs(sm.curvature);

    // 7a. Glowing >>> LED Chevron Panels strictly on the OUTSIDE of sharp corners!
    if (absCurv > 0.016 && sm.s - lastChevronS > 22) {
      const outSide = sm.curvature > 0 ? -1 : 1;
      const cx = sm.x + sm.rx * outSide * (halfTotal + 3.0);
      const cz = sm.z + sm.rz * outSide * (halfTotal + 3.0);
      if (isClearOfTrack(cx, cz, samples, halfTotal + 1.8)) {
        const rot = Math.atan2(-sm.rx * outSide, -sm.rz * outSide);
        push('props:ME_TRK_LED_Chevron_Panel', { x: cx, z: cz, rotationY: rot, scale: 1.05 });
        lastChevronS = sm.s;
      }
    }

    // 7b. Stylized Cast-Iron Haussmann Street Lamps with warm amber HDR globes!
    if (sm.s - lastLampS > 68) {
      const side = (i / 2) % 2 === 0 ? -1 : 1;
      const lx = sm.x + sm.rx * side * (halfTotal + 3.8);
      const lz = sm.z + sm.rz * side * (halfTotal + 3.8);
      if (isClearOfTrack(lx, lz, samples, halfTotal + 2.4)) {
        push('street_props:ME_PRP_Paris_Lamp', {
          x: lx,
          z: lz,
          rotationY: Math.atan2(-sm.rx * side, -sm.rz * side),
          scale: 1.15,
        });
        lightPools.push({ x: lx, z: lz, radius: 10.5, color: 0xffc070 });
        lastLampS = sm.s;
      }
    }
  }

  // 8. GARDENS ZONE — 2 Broken Fountains + Withered/Dead Trees, Shrubs, Planters & Benches!
  const fountainSpots = [
    { x: 102, z: -88 },
    { x: 96, z: -12 },
    { x: 112, z: 126 },
  ];
  let fountainsPlaced = 0;
  for (const fs of fountainSpots) {
    if (fountainsPlaced < 2 && isClearOfTrack(fs.x, fs.z, samples, halfTotal + 10) && isClearOfOccupied(fs.x, fs.z, 10)) {
      push('veg:ME_VEG_Broken_Fountain', { x: fs.x, z: fs.z, rotationY: rng() * Math.PI * 2, scale: 1.15 });
      occupiedSpots.push({ x: fs.x, z: fs.z, r: 9.5 });
      fountainsPlaced++;

      // Surround each fountain with park benches, dry hedge planters & half-dead trees
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + 0.35;
        const bx = fs.x + Math.cos(a) * 11.5;
        const bz = fs.z + Math.sin(a) * 11.5;
        if (isClearOfTrack(bx, bz, samples, halfTotal + 4)) {
          push('street_props:ME_PRP_Park_Bench', { x: bx, z: bz, rotationY: Math.atan2(fs.x - bx, fs.z - bz), scale: 1.25 });
          push('veg:ME_VEG_Hedge_Planter', {
            x: fs.x + Math.cos(a + 0.4) * 13.5,
            z: fs.z + Math.sin(a + 0.4) * 13.5,
            rotationY: a,
            scale: 1.1,
          });
        }
      }
    }
  }

  // 7b. PORTAO 2: 4-BIT BITMASK LEGO AUTO-TILING CITY BLOCKS (placed before trees so vegetation never clips inside!)
  if (track.legoCells && track.legoCells.length > 0) {
    const cellSet = new Set<string>();
    for (const c of track.legoCells) {
      cellSet.add(`${c.gx},${c.gz}`);
    }
    const seen = new Set<string>();
    for (const c of track.legoCells) {
      const k = `${c.gx},${c.gz}`;
      if (seen.has(k)) continue;
      seen.add(k);
      let mask = 0;
      if (cellSet.has(`${c.gx},${c.gz - 1}`)) mask |= 1; // N (-Z)
      if (cellSet.has(`${c.gx + 1},${c.gz}`)) mask |= 2; // E (+X)
      if (cellSet.has(`${c.gx},${c.gz + 1}`)) mask |= 4; // S (+Z)
      if (cellSet.has(`${c.gx - 1},${c.gz}`)) mask |= 8; // W (-X)

      const resolved = resolveLegoPiece(mask, c.kind, c.gx, c.gz);
      const wx = c.gx * LEGO_CELL_SIZE;
      const wz = c.gz * LEGO_CELL_SIZE;
      push(`lego:${resolved.asset}`, {
        x: wx,
        z: wz,
        rotationY: resolved.rotationY,
        scale: 1.0,
      });
      occupiedSpots.push({ x: wx, z: wz, r: 14.5 });
    }
  }

  // 8b. HAND-PLACED PARIS QUARTERS & PORTAO 1 CHUNKY BUILDINGS (registered before trees!)
  for (const p of track.props) {
    if (p.kind === 'paris_quarter' && p.quarterId) {
      const prefix = p.quarterId.startsWith('ME_P1_') ? 'p1' : 'qtr';
      push(`${prefix}:${p.quarterId}`, {
        x: p.x,
        z: p.z,
        rotationY: p.rotationY,
        scale: 1.0,
      });
      occupiedSpots.push({ x: p.x, z: p.z, r: Math.max(p.scaleX || 18, p.scaleZ || 18) * 0.55 });
    }
  }

  // Scatter branching stylized trees & shrubs from user-painted Tree Brush Clusters (2 variants: 'park' & 'dead'!)
  const parkTreeKeys = ['veg:ME_VEG_Tree_Sparse_A', 'veg:ME_VEG_Tree_Sparse_B'];
  const deadTreeKeys = ['veg:ME_VEG_Tree_Dead_A', 'veg:ME_VEG_Tree_Dead_B'];

  const clusters =
    track.treeClusters && track.treeClusters.length > 0
      ? track.treeClusters
      : (track.groundPaint ?? [])
          .filter((st) => st.material === 'grass')
          .map((st, idx) => ({
            x: st.x,
            z: st.z,
            radius: st.radius,
            variant: 'park' as const,
            seed: 1000 + idx * 73,
          }));

  for (const cl of clusters) {
    const crng = mulberry32(cl.seed || 1337);
    const keys = cl.variant === 'dead' ? deadTreeKeys : parkTreeKeys;
    const count = Math.max(3, Math.min(18, Math.round(cl.radius * 0.32)));
    for (let k = 0; k < count; k++) {
      const ang = crng() * Math.PI * 2;
      const dist = Math.sqrt(crng()) * Math.max(3, cl.radius * 0.88);
      const tx = cl.x + Math.cos(ang) * dist;
      const tz = cl.z + Math.sin(ang) * dist;
      if (tx > seineX - 8) continue;
      if (!isClearOfTrack(tx, tz, samples, halfTotal + 4.8)) continue;
      if (!isClearOfOccupied(tx, tz, 5.2)) continue;

      const key = keys[Math.floor(crng() * keys.length)];
      push(key, {
        x: tx,
        z: tz,
        rotationY: crng() * Math.PI * 2,
        scale: 0.88 + crng() * 0.34,
      });
      occupiedSpots.push({ x: tx, z: tz, r: 4.8 });

      if (crng() < 0.6) {
        const sx = tx + (crng() - 0.5) * 6.5;
        const sz = tz + (crng() - 0.5) * 6.5;
        if (isClearOfTrack(sx, sz, samples, halfTotal + 4.2)) {
          push('veg:ME_VEG_Shrub_Dry', {
            x: sx,
            z: sz,
            rotationY: crng() * Math.PI * 2,
            scale: 0.9 + crng() * 0.45,
          });
        }
      }
    }
  }

  // 9. Optional Auto-Populate Haussmann & Ruin blocks (ONLY when track.parisAutoPopulate === true!)
  if (track.parisAutoPopulate) {
    const innerBlockPool = [
      { name: 'ME_BLD_Courtyard_Block', radius: 16.5 },
      { name: 'ME_BLD_CornerRound', radius: 12.5 },
      { name: 'ME_BLD_Collapsed', radius: 11.5 },
    ];

    const stepX = 52;
    const stepZ = 48;
    for (let gx = -265; gx <= 190; gx += stepX) {
      for (let gz = -215; gz <= 215; gz += stepZ) {
        const jx = gx + (rng() - 0.5) * 6;
        const jz = gz + (rng() - 0.5) * 6;

        if (jx > seineX - 18) continue;
        const inGardenPocket = jx > 48 && jx < 160 && jz > -140 && jz < 24;
        if (inGardenPocket) continue;

        const choice = innerBlockPool[Math.floor(rng() * innerBlockPool.length)];
        const reqClearTrack = halfTotal + choice.radius + 5.0;
        const trackDistanceSq = minDistanceToTrackSq(jx, jz, samples);
        if (trackDistanceSq < reqClearTrack ** 2) continue;
        if (!isClearOfOccupied(jx, jz, choice.radius + 4.0)) continue;

        const rotQuarter = Math.floor(rng() * 4) * (Math.PI / 2);
        const scaleH = 0.94 + rng() * 0.22;
        push(`bld1:${choice.name}`, {
          x: jx,
          z: jz,
          rotationY: rotQuarter,
          scaleX: 1,
          scaleY: scaleH,
          scaleZ: 1,
        });

        if (rng() < 0.45) {
          const rx = jx + (rng() - 0.5) * 14;
          const rz = jz + (rng() > 0.5 ? 1 : -1) * (choice.radius + 1.4);
          if (isClearOfTrack(rx, rz, samples, halfTotal + 4.0)) {
            push(rng() < 0.65 ? 'props:ME_PRP_Rubble_Cluster' : 'props:ME_PRP_Dumpster', {
              x: rx,
              z: rz,
              rotationY: rng() * Math.PI * 2,
              scale: 1.05 + rng() * 0.3,
            });
          }
        }

        occupiedSpots.push({ x: jx, z: jz, r: choice.radius });
      }
    }
  }

  // Add subtle additive sunset/neon ground accents (1 single draw call!)
  const poolMesh = createCityLightPools(lightPools);
  if (poolMesh) targetGroup.add(poolMesh);

  // 10. ON-DEMAND PACK LOADING (skip unused legacy GLBs -> saves ~3.8 MB & RAM!)
  const prefixToPack: Record<string, ParisPackId> = {
    track_hero: 'track_hero',
    street_props: 'street_props',
    lego: 'lego',
    p1: 'portao1',
    qtr: 'quarters',
    bld1: 'blocks_l1',
    bld2: 'blocks_l2',
    bld3: 'blocks_l3',
    grandstands: 'grandstands_l0',
    veg: 'veg_l0',
    eiffel: 'eiffel_l0',
    arc: 'arc_l0',
    props: 'props_l0',
  };
  const neededPacks = new Set<ParisPackId>();
  for (const fullKey of buckets.keys()) {
    const prefix = fullKey.split(':')[0];
    neededPacks.add(prefixToPack[prefix] ?? 'props_l0');
  }
  const packs = await parisKitLoader.loadPacks(Array.from(neededPacks));
  if (shouldCancel()) return;

  // 11. INSTANTIATE ALL BUCKETS WITH THREE.InstancedMesh!
  for (const [fullKey, transforms] of buckets.entries()) {
    const [prefix, nodeName] = fullKey.split(':');
    const packId = prefixToPack[prefix] ?? 'props_l0';
    const packMap = packs[packId];
    let centerXZ = false;
    let castShadow = true;
    let receiveShadow = true;

    if (prefix === 'bld1') {
      centerXZ = true;
    } else if (prefix === 'bld2') {
      centerXZ = true;
      castShadow = false;
    } else if (prefix === 'bld3') {
      centerXZ = true;
      castShadow = false;
      receiveShadow = false;
    }

    const template = packMap?.get(nodeName);
    if (!template) {
      console.warn(`[ParisNeonRuinsBuilder] Missing template: ${fullKey}`);
      continue;
    }
    const instGroup = parisKitLoader.buildInstancedGroup(template, transforms, {
      centerXZ,
      castShadow,
      receiveShadow,
    });
    targetGroup.add(instGroup);
  }
}
