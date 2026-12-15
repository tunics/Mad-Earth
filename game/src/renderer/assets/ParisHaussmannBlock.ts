import * as THREE from 'three';

export type ParisBlockVariant = 'rotunda' | 'courtyard' | 'wedge';

export interface ParisBlockOptions {
  width: number;       // X footprint (m), e.g. 20..30
  depth: number;       // Z footprint (m), e.g. 16..24
  wallHeight: number;  // Facade height from street to Mansard eave (m), e.g. 15..22
  variant?: ParisBlockVariant;
  facadeIndex?: 0 | 1; // 0 = facade_a, 1 = facade_b
  seed?: number;
  accentGlowColor?: string;
}

interface Pt2 {
  x: number;
  z: number;
}

interface SharedParisMaterials {
  facadeA: THREE.MeshStandardMaterial;
  facadeB: THREE.MeshStandardMaterial;
  mansard: THREE.MeshStandardMaterial;
  limestoneTrim: THREE.MeshStandardMaterial;
  darkStone: THREE.MeshStandardMaterial;
  zincDark: THREE.MeshStandardMaterial;
  ironRust: THREE.MeshStandardMaterial;
  terracotta: THREE.MeshStandardMaterial;
  roofDeck: THREE.MeshStandardMaterial;
  charred: THREE.MeshStandardMaterial;
  brick: THREE.MeshStandardMaterial;
  glassDark: THREE.MeshStandardMaterial;
  warmWindow: THREE.MeshBasicMaterial;
}

let cachedMaterials: SharedParisMaterials | null = null;

function loadCrispTexture(url: string, repeatY = false): THREE.Texture {
  const loader = new THREE.TextureLoader();
  const tex = loader.load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = repeatY ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function getParisMaterials(): SharedParisMaterials {
  if (cachedMaterials) return cachedMaterials;

  const facadeATex = loadCrispTexture('./textures/paris/haussmann_facade_a.jpg', false);
  const facadeBTex = loadCrispTexture('./textures/paris/haussmann_facade_b.jpg', false);
  const mansardTex = loadCrispTexture('./textures/paris/haussmann_mansard.jpg', true);
  const rooftopTex = loadCrispTexture('./textures/paris/haussmann_rooftop.jpg', true);
  rooftopTex.repeat.set(0.08, 0.08);

  cachedMaterials = {
    facadeA: new THREE.MeshStandardMaterial({
      map: facadeATex,
      roughness: 0.88,
      metalness: 0.06,
    }),
    facadeB: new THREE.MeshStandardMaterial({
      map: facadeBTex,
      roughness: 0.88,
      metalness: 0.06,
    }),
    mansard: new THREE.MeshStandardMaterial({
      map: mansardTex,
      roughness: 0.56,
      metalness: 0.36,
    }),
    limestoneTrim: new THREE.MeshStandardMaterial({
      color: 0xa59982,
      roughness: 0.9,
      metalness: 0.04,
    }),
    darkStone: new THREE.MeshStandardMaterial({
      color: 0x57524a,
      roughness: 0.93,
      metalness: 0.05,
    }),
    zincDark: new THREE.MeshStandardMaterial({
      color: 0x394756,
      roughness: 0.52,
      metalness: 0.44,
    }),
    ironRust: new THREE.MeshStandardMaterial({
      color: 0x2d231f,
      roughness: 0.7,
      metalness: 0.58,
    }),
    terracotta: new THREE.MeshStandardMaterial({
      color: 0xa65336,
      roughness: 0.85,
      metalness: 0.05,
    }),
    roofDeck: new THREE.MeshStandardMaterial({
      map: rooftopTex,
      roughness: 0.9,
      metalness: 0.08,
    }),
    charred: new THREE.MeshStandardMaterial({
      color: 0x131112,
      roughness: 0.98,
      metalness: 0.04,
    }),
    brick: new THREE.MeshStandardMaterial({
      color: 0x6b3a2e,
      roughness: 0.92,
      metalness: 0.04,
    }),
    glassDark: new THREE.MeshStandardMaterial({
      color: 0x101720,
      roughness: 0.25,
      metalness: 0.7,
    }),
    warmWindow: new THREE.MeshBasicMaterial({
      color: 0xffb347,
    }),
  };
  return cachedMaterials;
}

/** Deterministic mini PRNG so every block keeps consistent damage & rubble across frames */
function makeRand(seed: number): () => number {
  let s = (Math.floor(seed * 9301) ^ 0x5bf03635) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generates a counter-clockwise (in XZ plane, outward normal = (-dz, dx)) chamfered Parisian block polygon.
 * Optionally curves one corner into a multi-facet rounded Haussmann rotunda!
 */
function buildFootprint(
  width: number,
  depth: number,
  variant: ParisBlockVariant
): {
  loop: Pt2[];
  rotundaCenter?: Pt2;
  rotundaRadius?: number;
} {
  const hx = width * 0.5;
  const hz = depth * 0.5;
  const c = Math.min(width, depth) * 0.16; // Classic Parisian 45° chamfer (pan coupé)

  if (variant === 'courtyard') {
    // Classic 4-corner chamfered Îlot Haussmannien (CCW in XZ: front=+Z, right=+X, back=-Z, left=-X)
    return {
      loop: [
        { x: -hx + c, z: hz },
        { x: hx - c, z: hz },
        { x: hx, z: hz - c },
        { x: hx, z: -hz + c },
        { x: hx - c, z: -hz },
        { x: -hx + c, z: -hz },
        { x: -hx, z: -hz + c },
        { x: -hx, z: hz - c },
      ],
    };
  }

  if (variant === 'wedge') {
    // Iconic Haussmann "Flatiron" boulevard wedge with rounded prow at +Z!
    const prowR = Math.min(width * 0.24, depth * 0.28);
    const prowZ = hz - prowR;
    const backC = c * 0.85;
    const loop: Pt2[] = [];
    // Back-left -> back-right -> right flank -> rounded front prow -> left flank
    // Rounded prow arc around (0, prowZ) from angle ~0.18*PI to ~0.82*PI? Let's trace CCW explicitly!
    // Front prow centered at (0, prowZ): left-prow -> front-center (+Z) -> right-prow is CCW!
    const arcSteps = 5;
    const startAng = Math.PI * 0.82; // left-front
    const endAng = Math.PI * 0.18;   // right-front
    for (let i = 0; i <= arcSteps; i++) {
      const a = startAng + (endAng - startAng) * (i / arcSteps);
      loop.push({ x: Math.cos(a) * prowR, z: prowZ + Math.sin(a) * prowR });
    }
    // Right flank toward back-right corner (+hx, -hz)
    loop.push({ x: hx, z: -hz + backC });
    loop.push({ x: hx - backC, z: -hz });
    loop.push({ x: -hx + backC, z: -hz });
    loop.push({ x: -hx, z: -hz + backC });
    return {
      loop,
      rotundaCenter: { x: 0, z: prowZ },
      rotundaRadius: prowR,
    };
  }

  // Default: 'rotunda' — Classic Haussmannian corner block with 3 beveled 45° corners + 1 smooth rounded corner rotunda at (+hx, +hz)!
  const rotR = Math.min(width, depth) * 0.28;
  const rcx = hx - rotR;
  const rcz = hz - rotR;
  const loop: Pt2[] = [{ x: -hx + c, z: hz }];

  // Strictly convex rounded corner arc around (rcx, rcz) from +Z (PI/2) to +X (0) -> CCW!
  const arcSteps = 6;
  for (let i = 0; i <= arcSteps; i++) {
    const a = (Math.PI * 0.5) * (1 - i / arcSteps);
    loop.push({
      x: rcx + Math.cos(a) * rotR,
      z: rcz + Math.sin(a) * rotR,
    });
  }

  loop.push(
    { x: hx, z: -hz + c },
    { x: hx - c, z: -hz },
    { x: -hx + c, z: -hz },
    { x: -hx, z: -hz + c },
    { x: -hx, z: hz - c }
  );

  return {
    loop,
    rotundaCenter: { x: rcx, z: rcz },
    rotundaRadius: rotR * 1.04,
  };
}

/** Computes outward offset (delta > 0) or inward inset (delta < 0) of a simple CCW XZ polygon */
function offsetPolygon(loop: Pt2[], delta: number): Pt2[] {
  const n = loop.length;
  const out: Pt2[] = [];
  for (let i = 0; i < n; i++) {
    const prev = loop[(i - 1 + n) % n];
    const cur = loop[i];
    const nxt = loop[(i + 1) % n];

    const e1x = cur.x - prev.x;
    const e1z = cur.z - prev.z;
    const l1 = Math.hypot(e1x, e1z) || 1;
    const n1x = -e1z / l1;
    const n1z = e1x / l1;

    const e2x = nxt.x - cur.x;
    const e2z = nxt.z - cur.z;
    const l2 = Math.hypot(e2x, e2z) || 1;
    const n2x = -e2z / l2;
    const n2z = e2x / l2;

    let bx = n1x + n2x;
    let bz = n1z + n2z;
    const bl = Math.hypot(bx, bz) || 1;
    bx /= bl;
    bz /= bl;

    // Miter length clamped so sharp corners never explode
    const cosHalf = Math.max(0.55, bx * n1x + bz * n1z);
    const miter = delta / cosHalf;
    out.push({ x: cur.x + bx * miter, z: cur.z + bz * miter });
  }
  return out;
}

/**
 * Builds a clean outward-facing extruded prism wall strip between bottomLoop and topLoop
 * with seamless bay-snapped horizontal UVs so Haussmann windows align cleanly around every edge!
 */
function buildLoftedRingMesh(
  bottomLoop: Pt2[],
  topLoop: Pt2[],
  yBottom: number,
  yTop: number,
  material: THREE.Material,
  uRepeatPerMeter: number,
  vBottom = 0,
  vTop = 1,
  snapQuarters = true,
  uStartOffset = 0
): THREE.Mesh {
  const n = bottomLoop.length;
  const edgeLens: number[] = [];
  let totalPerim = 0;
  for (let i = 0; i < n; i++) {
    const a = bottomLoop[i];
    const b = bottomLoop[(i + 1) % n];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    edgeLens.push(len);
    totalPerim += len;
  }

  // Snap total UV wrap to exact integer multiples of 0.25 (1 window bay = 1/4 of facade texture!)
  const rawTotalU = totalPerim * uRepeatPerMeter;
  const snappedTotalU = snapQuarters
    ? Math.max(1, Math.round(rawTotalU * 4) / 4)
    : Math.max(1, Math.round(rawTotalU));
  const uScale = totalPerim > 0.01 ? snappedTotalU / totalPerim : uRepeatPerMeter;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  let uCur = uStartOffset;
  let vIdx = 0;

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ab = bottomLoop[i];
    const bb = bottomLoop[j];
    const at = topLoop[i];
    const bt = topLoop[j];
    const uNext = uCur + edgeLens[i] * uScale;

    // Outward face normal from cross product (B_bot - A_bot) x (A_top - A_bot)
    const ex = bb.x - ab.x;
    const ey = 0;
    const ez = bb.z - ab.z;
    const ux = at.x - ab.x;
    const uy = yTop - yBottom;
    const uz = at.z - ab.z;

    let nx = ey * uz - ez * uy;
    let ny = ez * ux - ex * uz;
    let nz = ex * uy - ey * ux;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;

    // 4 vertices per quad (flat-shaded crisp architectural edges!)
    positions.push(
      ab.x, yBottom, ab.z,
      bb.x, yBottom, bb.z,
      bt.x, yTop, bt.z,
      at.x, yTop, at.z
    );
    for (let k = 0; k < 4; k++) normals.push(nx, ny, nz);
    uvs.push(
      uCur, vBottom,
      uNext, vBottom,
      uNext, vTop,
      uCur, vTop
    );

    indices.push(vIdx, vIdx + 1, vIdx + 2, vIdx, vIdx + 2, vIdx + 3);
    vIdx += 4;
    uCur = uNext;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Builds a flat horizontal polygon cap (facing +Y or -Y) from a simple CCW XZ loop */
function buildFlatCapMesh(
  loop: Pt2[],
  y: number,
  material: THREE.Material,
  facingUp = true
): THREE.Mesh {
  const shape = new THREE.Shape();
  // ShapeGeometry sits in XY; rotating X by -PI/2 maps (x, y) -> (x, 0, -y), so pass (p.x, -p.z)
  loop.forEach((p, idx) => {
    if (idx === 0) shape.moveTo(p.x, -p.z);
    else shape.lineTo(p.x, -p.z);
  });
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(facingUp ? -Math.PI / 2 : Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = y;
  mesh.receiveShadow = true;
  mesh.castShadow = facingUp;
  return mesh;
}

/** Builds a 3D overhanging horizontal stone cornice / balcony ledge wrapping cleanly around the facade */
function buildCorniceRing(
  baseLoop: Pt2[],
  yBottom: number,
  thickness: number,
  outset: number,
  material: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const outerLoop = offsetPolygon(baseLoop, outset);
  // Outer vertical rim
  g.add(buildLoftedRingMesh(outerLoop, outerLoop, yBottom, yBottom + thickness, material, 0.1, 0, 1, false));
  // Top & bottom lips (flat ring quads between baseLoop and outerLoop)
  const n = baseLoop.length;
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  let vi = 0;

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const bi = baseLoop[i];
    const bj = baseLoop[j];
    const oi = outerLoop[i];
    const oj = outerLoop[j];

    // Top face (+Y)
    positions.push(
      bi.x, yBottom + thickness, bi.z,
      oi.x, yBottom + thickness, oi.z,
      oj.x, yBottom + thickness, oj.z,
      bj.x, yBottom + thickness, bj.z
    );
    for (let k = 0; k < 4; k++) normals.push(0, 1, 0);
    indices.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3);
    vi += 4;

    // Bottom face (-Y)
    positions.push(
      bi.x, yBottom, bi.z,
      bj.x, yBottom, bj.z,
      oj.x, yBottom, oj.z,
      oi.x, yBottom, oi.z
    );
    for (let k = 0; k < 4; k++) normals.push(0, -1, 0);
    indices.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3);
    vi += 4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  const lipMesh = new THREE.Mesh(geo, material);
  lipMesh.castShadow = true;
  lipMesh.receiveShadow = true;
  g.add(lipMesh);
  return g;
}

/**
 * Builds a complete, battle-damaged, low-poly Parisian Haussmannian City Block!
 * Combines bespoke orthographic weathered limestone + zinc Mansard textures with
 * true 3D cornices, protruding balconies, chamfered corners / rounded rotunda dome,
 * dormer windows (lucarnes), terracotta chimney stacks, collapsed roof damage & street rubble.
 */
export function createParisHaussmannBlock(opts: ParisBlockOptions): THREE.Group {
  const mats = getParisMaterials();
  const seed = opts.seed ?? 1789;
  const rand = makeRand(seed);

  const width = Math.max(14, opts.width);
  const depth = Math.max(12, opts.depth);
  const wallH = Math.max(13, opts.wallHeight);
  const mansardH = Math.max(3.6, Math.min(5.4, wallH * 0.25));
  const mansardInset = Math.min(width, depth) * 0.11;

  const variant: ParisBlockVariant =
    opts.variant ?? (['rotunda', 'courtyard', 'wedge'][Math.floor(rand() * 3)] as ParisBlockVariant);
  const facadeMat = (opts.facadeIndex ?? (rand() < 0.5 ? 0 : 1)) === 0 ? mats.facadeA : mats.facadeB;

  const root = new THREE.Group();
  const { loop, rotundaCenter, rotundaRadius } = buildFootprint(width, depth, variant);

  // 1. Stone sidewalk plinth (grounds building solidly & hides any micro terrain seam)
  const plinthLoop = offsetPolygon(loop, 0.45);
  root.add(buildLoftedRingMesh(plinthLoop, plinthLoop, -0.1, 0.55, mats.darkStone, 0.1, 0, 1, false));
  root.add(buildFlatCapMesh(plinthLoop, 0.55, mats.darkStone, true));

  // 2. Main 5-story Haussmannian facade shell (UV-mapped 1:1 to our bespoke orthographic facade sheet!)
  // Texture width covers 4 window bays (~15m..17m real scale); auto-snaps to exact window bays!
  const bayWrapRate = 1 / 16.5;
  const uStart = Math.floor(rand() * 4) * 0.25;
  const mainWalls = buildLoftedRingMesh(loop, loop, 0.45, wallH, facadeMat, bayWrapRate, 0, 1, true, uStart);
  root.add(mainWalls);

  // 3. True 3D protruding Haussmannian stone cornices & balconies aligned EXACTLY to our texture's floor lines:
  //    - v = 0.24: Ground-floor heavy stone ledge + Floor 2 balcony base
  //    - v = 0.81: Floor 5 continuous wrought-iron balcony slab
  //    - v = 0.99: Heavy roof-line crown cornice before the Mansard roof
  const yFloor2 = 0.45 + (wallH - 0.45) * 0.242;
  const yFloor5 = 0.45 + (wallH - 0.45) * 0.812;
  const yCrown = wallH - 0.35;

  root.add(buildCorniceRing(loop, yFloor2 - 0.22, 0.42, 0.65, mats.darkStone));
  root.add(buildCorniceRing(loop, yFloor5 - 0.22, 0.46, 0.72, mats.limestoneTrim));
  root.add(buildCorniceRing(loop, yCrown, 0.52, 0.68, mats.limestoneTrim));

  // 3D wrought-iron balcony handrails on Floor 2 and Floor 5 (with snapped/broken war-damage gaps!)
  const addBalconyRails = (yBase: number, outset: number) => {
    const railLoop = offsetPolygon(loop, outset);
    const n = railLoop.length;
    for (let i = 0; i < n; i++) {
      const a = railLoop[i];
      const b = railLoop[(i + 1) % n];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      if (segLen < 1.2) continue;

      // Occasional missing or snapped dangling railing section for post-apocalyptic character!
      const damageRoll = rand();
      if (damageRoll < 0.12) continue; // Blown completely off!

      const railLen = damageRoll < 0.28 ? segLen * 0.62 : segLen * 0.96;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(railLen, 0.14, 0.12), mats.ironRust);
      const ang = Math.atan2(b.z - a.z, b.x - a.x);
      rail.position.set((a.x + b.x) * 0.5, yBase + 0.88, (a.z + b.z) * 0.5);
      rail.rotation.y = -ang;
      if (damageRoll < 0.28) {
        // Slightly bent/warped railing without sticking wildly off the ledge
        rail.rotation.z = (rand() - 0.5) * 0.08;
        rail.position.y -= 0.1;
      }
      rail.castShadow = true;
      root.add(rail);
    }
  };
  addBalconyRails(yFloor2 + 0.15, 0.6);
  addBalconyRails(yFloor5 + 0.18, 0.66);

  // 4. Sloped 45° Zinc Mansard Roof + Flat Gravel Roof Deck
  const roofBottomLoop = offsetPolygon(loop, 0.22);
  const roofTopLoop = offsetPolygon(loop, -mansardInset);
  const mansardMesh = buildLoftedRingMesh(
    roofBottomLoop,
    roofTopLoop,
    wallH + 0.12,
    wallH + mansardH,
    mats.mansard,
    0.16,
    0,
    1,
    false
  );
  root.add(mansardMesh);
  root.add(buildFlatCapMesh(roofTopLoop, wallH + mansardH, mats.roofDeck, true));

  // Inner sunken courtyard well on 'courtyard' variant (adds huge isometric roof silhouette!)
  if (variant === 'courtyard') {
    const cw = width * 0.36;
    const cd = depth * 0.34;
    const courtRim = new THREE.Mesh(new THREE.BoxGeometry(cw + 1.2, 0.75, cd + 1.2), mats.limestoneTrim);
    courtRim.position.set(0, wallH + mansardH + 0.25, 0);
    courtRim.castShadow = true;
    const courtVoid = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.82, cd), mats.charred);
    courtVoid.position.set(0, wallH + mansardH + 0.28, 0);
    root.add(courtRim, courtVoid);
  }

  // 5. Low-Poly Parisian Dormer Windows (Lucarnes) protruding from sloped Mansard edges
  const nEdges = loop.length;
  for (let i = 0; i < nEdges; i++) {
    const a = loop[i];
    const b = loop[(i + 1) % nEdges];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 6.5) continue;

    const ex = (b.x - a.x) / len;
    const ez = (b.z - a.z) / len;
    const nx = -ez;
    const nz = ex;
    const count = Math.min(10, Math.max(1, Math.floor(len / 5.6)));
    for (let k = 0; k < count; k++) {
      // Skip 1 random dormer as blown out
      if (rand() < 0.14) continue;
      const frac = (k + 0.5) / count;
      const px = a.x + (b.x - a.x) * frac - nx * (mansardInset * 0.36);
      const pz = a.z + (b.z - a.z) * frac - nz * (mansardInset * 0.36);

      const dormer = new THREE.Group();
      dormer.position.set(px, wallH + mansardH * 0.44, pz);
      dormer.rotation.y = Math.atan2(nx, nz);

      const box = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.0, 1.55), mats.zincDark);
      box.castShadow = true;
      const win = new THREE.Mesh(
        new THREE.PlaneGeometry(0.95, 1.35),
        rand() < 0.1 ? mats.warmWindow : mats.glassDark
      );
      win.position.set(0, -0.05, 0.8);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 1.25, 0.72, 4), mats.zincDark);
      cap.position.set(0, 1.34, 0.05);
      cap.rotation.y = Math.PI / 4;
      dormer.add(box, win, cap);
      root.add(dormer);
    }
  }

  // 6. Iconic Parisian Corner Zinc Cupola Dome (on 'rotunda' & 'wedge' variants!)
  if (rotundaCenter && rotundaRadius) {
    const domeGroup = new THREE.Group();
    domeGroup.position.set(rotundaCenter.x, wallH + 0.15, rotundaCenter.z);

    // Lower steep mansard drum
    const drumH = mansardH * 1.18;
    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(rotundaRadius * 0.82, rotundaRadius * 1.04, drumH, 10),
      mats.mansard
    );
    drum.position.y = drumH * 0.5;
    drum.castShadow = true;
    drum.receiveShadow = true;
    domeGroup.add(drum);

    // Faceted weathered zinc cupola dome matching the rusty mansard panels!
    const domeCap = new THREE.Mesh(
      new THREE.SphereGeometry(rotundaRadius * 0.82, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.52),
      mats.mansard
    );
    domeCap.scale.set(1, 0.92, 1);
    domeCap.position.y = drumH;
    domeCap.castShadow = true;
    domeCap.receiveShadow = true;
    domeGroup.add(domeCap);

    // Ornate roof finial spire (slightly bent from blast wave!)
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.24, 3.2, 6), mats.ironRust);
    spire.position.y = drumH + rotundaRadius * 0.75 + 1.2;
    spire.rotation.z = (rand() - 0.5) * 0.28;
    spire.rotation.x = (rand() - 0.5) * 0.2;
    domeGroup.add(spire);

    // Ring cornice around cupola base
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(rotundaRadius * 0.83, 0.18, 6, 12),
      mats.limestoneTrim
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = drumH;
    domeGroup.add(ring);

    root.add(domeGroup);
  }

  // 7. Classic Parisian Terracotta Chimney Clusters (Cheminées + Mitrons)
  const chimneyCount = Math.min(7, Math.max(3, Math.round((width + depth) / 16)));
  for (let c = 0; c < chimneyCount; c++) {
    const angle = (c / chimneyCount) * Math.PI * 2 + rand() * 0.6;
    const radX = width * 0.28;
    const radZ = depth * 0.26;
    const cx = Math.cos(angle) * radX;
    const cz = Math.sin(angle) * radZ;

    const stack = new THREE.Group();
    stack.position.set(cx, wallH + mansardH, cz);
    stack.rotation.y = rand() * Math.PI;

    const shaftW = 1.6 + rand() * 1.1;
    const shaftH = 2.0 + rand() * 1.2;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(shaftW, shaftH, 0.95), mats.brick);
    shaft.position.y = shaftH * 0.5;
    shaft.castShadow = true;
    stack.add(shaft);

    const potCount = 3;
    for (let p = 0; p < potCount; p++) {
      // One chimney pot knocked off/tilted occasionally
      if (rand() < 0.2) continue;
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.82, 6), mats.terracotta);
      pot.position.set(((p - 1) * shaftW) * 0.3, shaftH + 0.38, 0);
      if (rand() < 0.3) pot.rotation.z = (rand() - 0.5) * 0.4;
      stack.add(pot);
    }
    root.add(stack);
  }

  // 8. 3D Post-Apocalyptic Structural Battle Damage (Broken Rooftop Masonry + Exposed Rebar + Street Rubble!)
  // Always pick a corner AWAY from any rotunda dome so debris never overlaps the dome!
  let damageVertexIdx = loop.length - 2;
  if (rotundaCenter) {
    let farthestDist = -1;
    for (let i = 0; i < loop.length; i++) {
      const d = Math.hypot(loop[i].x - rotundaCenter.x, loop[i].z - rotundaCenter.z);
      if (d > farthestDist) {
        farthestDist = d;
        damageVertexIdx = i;
      }
    }
  } else {
    damageVertexIdx = Math.floor(rand() * loop.length);
  }
  const dmgPt = loop[damageVertexIdx];
  const dmgNormLen = Math.hypot(dmgPt.x, dmgPt.z) || 1;
  const dnx = dmgPt.x / dmgNormLen;
  const dnz = dmgPt.z / dmgNormLen;

  // Collapsed rooftop parapet corner: jagged brick/stone masonry pile + bent rusted rebar + torn zinc sheet
  const breach = new THREE.Group();
  breach.position.set(dmgPt.x - dnx * (mansardInset + 1.4), wallH + mansardH, dmgPt.z - dnz * (mansardInset + 1.4));

  for (let s = 0; s < 4; s++) {
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(1.5 + rand() * 1.1, 0.55 + rand() * 0.5, 1.3 + rand() * 0.9),
      s % 2 === 0 ? mats.brick : mats.limestoneTrim
    );
    slab.position.set((rand() - 0.5) * 2.2, 0.25 + rand() * 0.45, (rand() - 0.5) * 2.2);
    slab.rotation.set((rand() - 0.5) * 0.5, rand() * Math.PI, (rand() - 0.5) * 0.5);
    slab.castShadow = true;
    slab.receiveShadow = true;
    breach.add(slab);
  }
  // Bent steel rebar jutting out of the broken rooftop masonry
  for (let r = 0; r < 5; r++) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 2.4 + rand() * 1.8), mats.ironRust);
    beam.position.set((rand() - 0.5) * 1.8, 0.65 + rand() * 0.7, (rand() - 0.5) * 1.8);
    beam.rotation.set((rand() - 0.5) * 0.75, rand() * Math.PI, (rand() - 0.5) * 0.75);
    breach.add(beam);
  }
  // Torn/warped corrugated zinc roof plate resting diagonally on the wreckage
  const tornSheet = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 2.1), mats.mansard);
  tornSheet.position.set(0.3, 0.65, -0.2);
  tornSheet.rotation.set(0.32, rand() * Math.PI, -0.24);
  tornSheet.castShadow = true;
  breach.add(tornSheet);
  root.add(breach);

  // Street-level fallen masonry rubble chunks piled below the damaged corner!
  const rubbleBaseX = dmgPt.x + dnx * 1.3;
  const rubbleBaseZ = dmgPt.z + dnz * 1.3;
  for (let k = 0; k < 7; k++) {
    const chunkSize = 0.65 + rand() * 1.25;
    const chunk = new THREE.Mesh(
      k % 2 === 0
        ? new THREE.BoxGeometry(chunkSize * 1.3, chunkSize * 0.65, chunkSize)
        : new THREE.DodecahedronGeometry(chunkSize * 0.6, 0),
      k % 3 === 0 ? mats.brick : k % 3 === 1 ? mats.limestoneTrim : mats.darkStone
    );
    chunk.position.set(
      rubbleBaseX + (rand() - 0.5) * 4.4,
      chunkSize * 0.35,
      rubbleBaseZ + (rand() - 0.5) * 4.4
    );
    chunk.rotation.set(rand() * 1.2, rand() * Math.PI, rand() * 1.2);
    chunk.castShadow = true;
    chunk.receiveShadow = true;
    root.add(chunk);
  }

  // Optional crooked industrial Mad Earth rooftop neon rig on ~50% of blocks
  if (rand() < 0.55) {
    const glowHex = opts.accentGlowColor ?? '#ff5500';
    const neonMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(glowHex) });
    const rig = new THREE.Group();
    rig.position.set((rand() - 0.5) * width * 0.25, wallH + mansardH, (rand() - 0.5) * depth * 0.22);
    rig.rotation.y = rand() * Math.PI;

    const legGeo = new THREE.BoxGeometry(0.24, 3.8, 0.24);
    const l1 = new THREE.Mesh(legGeo, mats.ironRust);
    l1.position.set(-2.4, 1.9, 0);
    const l2 = new THREE.Mesh(legGeo, mats.ironRust);
    l2.position.set(2.4, 1.9, 0);
    const board = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.2, 0.3), mats.ironRust);
    board.position.set(0, 3.2, 0);
    board.rotation.z = -0.06; // Slightly crooked post-apocalyptic vibe!
    const neonStrip = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.32, 0.36), neonMat);
    neonStrip.position.set(0, 3.2, 0.04);
    neonStrip.rotation.z = -0.06;
    rig.add(l1, l2, board, neonStrip);
    root.add(rig);
  }

  return root;
}

export function countObjectTriangles(root: THREE.Object3D): number {
  let tris = 0;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geo = mesh.geometry;
    if (geo.index) {
      tris += geo.index.count / 3;
    } else if (geo.attributes.position) {
      tris += geo.attributes.position.count / 3;
    }
  });
  return Math.round(tris);
}
