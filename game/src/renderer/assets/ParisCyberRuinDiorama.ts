import * as THREE from 'three';

export type NeonThemeId = 'cyber_magenta' | 'toxic_orange' | 'blood_amber';

export interface CyberRuinOptions {
  neonTheme?: NeonThemeId;
  seed?: number;
}

const NEON_THEMES: Record<
  NeonThemeId,
  {
    primary: string;   // Martini sign, chevron, accents
    secondary: string; // Bent arrow, graffiti highlights
    tertiary: string;  // Crown / anarchy accent
    lamp: string;      // Streetlamp warm glow
    awning: string;    // Torn awning primary color
  }
> = {
  cyber_magenta: {
    primary: '#ff1e7a',
    secondary: '#00e5ff',
    tertiary: '#facc15',
    lamp: '#ffae42',
    awning: '#7a192e',
  },
  toxic_orange: {
    primary: '#ff5e00',
    secondary: '#39ff14',
    tertiary: '#00e5ff',
    lamp: '#ffd166',
    awning: '#6e3418',
  },
  blood_amber: {
    primary: '#ef4444',
    secondary: '#f59e0b',
    tertiary: '#e879f9',
    lamp: '#ff9f43',
    awning: '#5c1824',
  },
};

function makeNeonCanvas(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Faithful stylized chunky low-poly recreation of the user's dark post-apocalyptic Parisian corner diorama:
 * - L-shaped 45-degree chamfered Haussmann corner building with chunky cornices & corbel brackets
 * - 2 upper stories + ground floor, deeply recessed windows, crooked wooden planks, chunky balconies
 * - Sloped Mansard roof with chunky dormers (one crooked/damaged), blasted jagged roof hole, 3 chimney stacks
 * - Torn striped awning + crisscross metal accordion security gate + rubble chunks
 * - Glowing neon martini bar sign, neon vertical chevron sign, glowing crown/anarchy/arrow graffiti
 * - Drainpipe, AC unit, hazard sawhorse barricade, concrete Jersey barrier, bollards, trash can
 * - Dead gnarled low-poly tree with jagged crystal leaves & streetlamp with tattered banner!
 */
export function createParisCyberRuinDiorama(opts: CyberRuinOptions = {}): THREE.Group {
  const pal = NEON_THEMES[opts.neonTheme ?? 'cyber_magenta'];
  const root = new THREE.Group();

  // Chunky flat-shaded dark post-apocalyptic palette
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x3b3844,
    roughness: 0.88,
    metalness: 0.08,
    flatShading: true,
  });
  const wallGroundMat = new THREE.MeshStandardMaterial({
    color: 0x2c2a34,
    roughness: 0.9,
    metalness: 0.1,
    flatShading: true,
  });
  const corniceMat = new THREE.MeshStandardMaterial({
    color: 0x524e5e,
    roughness: 0.84,
    metalness: 0.08,
    flatShading: true,
  });
  const mansardMat = new THREE.MeshStandardMaterial({
    color: 0x252d3a,
    roughness: 0.62,
    metalness: 0.34,
    flatShading: true,
  });
  const roofTopMat = new THREE.MeshStandardMaterial({
    color: 0x1d232e,
    roughness: 0.85,
    metalness: 0.2,
    flatShading: true,
  });
  const darkRecessMat = new THREE.MeshStandardMaterial({
    color: 0x0b0c12,
    roughness: 0.96,
  });
  const plankMat = new THREE.MeshStandardMaterial({
    color: 0x6b4c35,
    roughness: 0.92,
    flatShading: true,
  });
  const plankDarkMat = new THREE.MeshStandardMaterial({
    color: 0x4f3626,
    roughness: 0.92,
    flatShading: true,
  });
  const metalDarkMat = new THREE.MeshStandardMaterial({
    color: 0x23252d,
    roughness: 0.55,
    metalness: 0.65,
    flatShading: true,
  });
  const pipeMat = new THREE.MeshStandardMaterial({
    color: 0x454957,
    roughness: 0.52,
    metalness: 0.58,
    flatShading: true,
  });
  const chimneyMat = new THREE.MeshStandardMaterial({
    color: 0x453b40,
    roughness: 0.9,
    flatShading: true,
  });
  const potMat = new THREE.MeshStandardMaterial({
    color: 0x8d4a38,
    roughness: 0.86,
    flatShading: true,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0x2c2e38,
    roughness: 0.92,
    flatShading: true,
  });
  const sidewalkTileMat = new THREE.MeshStandardMaterial({
    color: 0x383a46,
    roughness: 0.9,
    flatShading: true,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x4d4f5c,
    roughness: 0.9,
    flatShading: true,
  });
  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x3b2f2a,
    roughness: 0.94,
    flatShading: true,
  });
  const deadLeafMat = new THREE.MeshStandardMaterial({
    color: 0x4e5c3e,
    roughness: 0.85,
    flatShading: true,
  });
  const awningMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(pal.awning),
    roughness: 0.82,
    flatShading: true,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(pal.awning),
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const neonPrimaryMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.primary) });
  const neonSecondaryMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.secondary) });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.lamp) });
  const warmRoomMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });

  // =========================================================================
  // 1. SIDEWALK BASE PLINTH WITH BEVELED CORNER & TILED SLABS
  // =========================================================================
  const buildSidewalkShape = (size: number, cut: number): THREE.Shape => {
    const s = new THREE.Shape();
    // Shape sits in XY; rotateX(-PI/2) maps (x, y) -> (x, 0, -y), so use -z for y!
    // Footprint covers x in [-8.2, +7.6], z in [-7.6, +8.2], front-right (+X, +Z) chamfered!
    const xMin = -size;
    const xMax = size;
    const zMin = -size;
    const zMax = size;
    s.moveTo(xMin, -zMin);
    s.lineTo(xMax, -zMin);
    s.lineTo(xMax, -(zMax - cut));
    s.lineTo(xMax - cut, -zMax);
    s.lineTo(xMin, -zMax);
    s.closePath();
    return s;
  };

  const baseGeo = new THREE.ExtrudeGeometry(buildSidewalkShape(8.6, 3.8), {
    depth: 0.72,
    bevelEnabled: false,
  });
  baseGeo.rotateX(-Math.PI / 2);
  const baseMesh = new THREE.Mesh(baseGeo, sidewalkMat);
  baseMesh.position.y = 0;
  baseMesh.receiveShadow = true;
  baseMesh.castShadow = true;
  root.add(baseMesh);

  // Subtle raised sidewalk tiles along front-left (+Z) and front-right (+X) walkways
  for (let i = 0; i < 6; i++) {
    const tileF = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.08, 2.35), sidewalkTileMat);
    tileF.position.set(-7.3 + i * 2.2, 0.74, 7.15);
    tileF.receiveShadow = true;
    root.add(tileF);
  }
  for (let i = 0; i < 6; i++) {
    const tileR = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.08, 2.05), sidewalkTileMat);
    tileR.position.set(7.15, 0.74, -7.3 + i * 2.2);
    tileR.receiveShadow = true;
    root.add(tileR);
  }

  // =========================================================================
  // 2. L-SHAPED CHAMFERED BUILDING CORE (EXACT SILHOUETTE FROM REFERENCE!)
  // =========================================================================
  // Footprint in XZ:
  //   Left wing (+Z face): x from -5.4 to +1.8, z = +5.2
  //   45° Chamfered corner: (+1.8, +5.2) -> (+5.2, +1.8)
  //   Right wing (+X face): x = +5.2, z from +1.8 to -5.4
  //   Back L-notch: (-5.4, +5.2) -> (-5.4, +0.2) -> (+0.2, +0.2) -> (+0.2, -5.4) -> (+5.2, -5.4)
  const makeBuildingShape = (outset = 0): THREE.Shape => {
    const o = outset;
    const pts: Array<[number, number]> = [
      [-5.4 - o, 5.2 + o],
      [1.8 + o * 0.42, 5.2 + o],
      [5.2 + o, 1.8 + o * 0.42],
      [5.2 + o, -5.4 - o],
      [-0.2 - o, -5.4 - o],
      [-0.2 - o, -0.2 - o],
      [-5.4 - o, -0.2 - o],
    ];
    const sh = new THREE.Shape();
    pts.forEach(([x, z], idx) => {
      if (idx === 0) sh.moveTo(x, -z);
      else sh.lineTo(x, -z);
    });
    sh.closePath();
    return sh;
  };

  const extrudeFloor = (shape: THREE.Shape, yBot: number, height: number, mat: THREE.Material) => {
    const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, mat);
    m.position.y = yBot;
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
    return m;
  };

  const yBase = 0.72;
  const hGround = 3.85;
  const hMid = 3.35;
  const hUpper = 3.45;
  const yFloor2 = yBase + hGround;
  const yFloor3 = yFloor2 + hMid;
  const yCrown = yFloor3 + hUpper;

  // Ground + 2 upper floors
  extrudeFloor(makeBuildingShape(0.08), yBase, hGround, wallGroundMat);
  extrudeFloor(makeBuildingShape(0), yFloor2, hMid + hUpper, wallMat);

  // Chunky protruding stone cornice bands between every floor + heavy top crown cornice!
  extrudeFloor(makeBuildingShape(0.36), yFloor2 - 0.12, 0.36, corniceMat);
  extrudeFloor(makeBuildingShape(0.32), yFloor3 - 0.12, 0.34, corniceMat);
  extrudeFloor(makeBuildingShape(0.54), yCrown - 0.1, 0.56, corniceMat);

  // Helper to orient a local sub-group onto each of the 3 visible front faces:
  //   'left'   -> +Z face (x in [-5.4, +1.8], z = +5.2, facing +Z)
  //   'center' -> 45° chamfer (+1.8,+5.2)->(+5.2,+1.8) (center at (+3.5,+3.5), facing (+0.707,+0.707), width = 4.81)
  //   'right'  -> +X face (x = +5.2, z in [-5.4, +1.8], facing +X)
  const makeFaceAnchor = (face: 'left' | 'center' | 'right', y: number): THREE.Group => {
    const g = new THREE.Group();
    if (face === 'left') {
      g.position.set(-1.8, y, 5.2);
      g.rotation.y = 0;
    } else if (face === 'center') {
      g.position.set(3.5, y, 3.5);
      g.rotation.y = Math.PI / 4;
    } else {
      g.position.set(5.2, y, -1.8);
      g.rotation.y = Math.PI / 2;
    }
    root.add(g);
    return g;
  };

  // Chunky stone corbel brackets under the top cornice (just like the reference image!)
  const addCorbels = (face: 'left' | 'center' | 'right', span: number, count: number) => {
    const anchor = makeFaceAnchor(face, yCrown - 0.34);
    for (let i = 0; i < count; i++) {
      const lx = count === 1 ? 0 : -span * 0.44 + (i / (count - 1)) * (span * 0.88);
      const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.58, 0.52), corniceMat);
      corbel.position.set(lx, 0, 0.22);
      anchor.add(corbel);
    }
  };
  addCorbels('left', 7.0, 5);
  addCorbels('center', 4.6, 3);
  addCorbels('right', 7.0, 5);

  // =========================================================================
  // 3. CHUNKY RECESSED WINDOWS + CROOKED PLANKS + BALCONIES
  // =========================================================================
  const addWindowUnit = (
    parent: THREE.Group,
    lx: number,
    optsWin: { balcony?: boolean; planks?: 'double' | 'single' | 'none'; warmGlow?: boolean }
  ) => {
    const wg = new THREE.Group();
    wg.position.set(lx, 0, 0);

    // Outer raised limestone frame + dark deep recess
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.88, 2.38, 0.26), corniceMat);
    frame.position.set(0, 0, 0.04);
    const recess = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 1.98, 0.32),
      optsWin.warmGlow ? warmRoomMat : darkRecessMat
    );
    recess.position.set(0, -0.02, 0.06);
    wg.add(frame, recess);

    // Chunky balcony balustrade (thick slab + rail + 4 chunky posts!)
    if (optsWin.balcony) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.24, 0.72), corniceMat);
      slab.position.set(0, -1.16, 0.32);
      slab.castShadow = true;
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.16, 0.18), corniceMat);
      topRail.position.set(0, -0.34, 0.56);
      wg.add(slab, topRail);
      for (const px of [-0.95, -0.32, 0.32, 0.95]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.76, 0.15), corniceMat);
        post.position.set(px, -0.74, 0.56);
        wg.add(post);
      }
    }

    // Crooked nailed wooden planks boarding up the window (exact match to reference!)
    if (optsWin.planks === 'double') {
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.34, 0.16), plankMat);
      p1.position.set(0, 0.28, 0.24);
      p1.rotation.z = 0.14;
      p1.castShadow = true;
      const p2 = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.34, 0.16), plankDarkMat);
      p2.position.set(0.05, -0.32, 0.28);
      p2.rotation.z = -0.18;
      p2.castShadow = true;
      wg.add(p1, p2);
    } else if (optsWin.planks === 'single') {
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.36, 0.16), plankMat);
      p1.position.set(0, -0.04, 0.25);
      p1.rotation.z = 0.12;
      p1.castShadow = true;
      wg.add(p1);
    }

    parent.add(wg);
  };

  // Floor 2 & Floor 3 windows matching the reference's exact boarded/balcony rhythm!
  const f2Left = makeFaceAnchor('left', yFloor2 + hMid * 0.52);
  addWindowUnit(f2Left, -1.7, { balcony: true, planks: 'none' });
  addWindowUnit(f2Left, 1.35, { balcony: false, planks: 'double' });

  const f3Left = makeFaceAnchor('left', yFloor3 + hUpper * 0.5);
  addWindowUnit(f3Left, -1.7, { balcony: true, planks: 'none', warmGlow: true });
  addWindowUnit(f3Left, 1.35, { balcony: false, planks: 'double' });

  const f2Center = makeFaceAnchor('center', yFloor2 + hMid * 0.52);
  addWindowUnit(f2Center, 0, { balcony: true, planks: 'none' });

  const f3Center = makeFaceAnchor('center', yFloor3 + hUpper * 0.5);
  addWindowUnit(f3Center, 0, { balcony: true, planks: 'none' });

  const f2Right = makeFaceAnchor('right', yFloor2 + hMid * 0.52);
  addWindowUnit(f2Right, -1.35, { balcony: false, planks: 'double' });
  addWindowUnit(f2Right, 1.7, { balcony: true, planks: 'none' });

  const f3Right = makeFaceAnchor('right', yFloor3 + hUpper * 0.5);
  addWindowUnit(f3Right, -1.35, { balcony: true, planks: 'none' });
  addWindowUnit(f3Right, 1.7, { balcony: false, planks: 'single' });

  // =========================================================================
  // 4. SLOPED MANSARD ROOF + BLASTED HOLE + CHUNKY DORMERS (1 CROOKED) + 3 CHIMNEYS
  // =========================================================================
  const mansardH = 3.2;
  const yRoofBot = yCrown + 0.45;
  const yRoofTop = yRoofBot + mansardH;

  // Build sloped L-shaped mansard using clean lofted ring between base & inset top!
  const bPts: Array<[number, number]> = [
    [-5.45, 5.25],
    [1.82, 5.25],
    [5.25, 1.82],
    [5.25, -5.45],
    [-0.25, -5.45],
    [-0.25, -0.25],
    [-5.45, -0.25],
  ];
  const tPts: Array<[number, number]> = [
    [-4.35, 4.15],
    [1.35, 4.15],
    [4.15, 1.35],
    [4.15, -4.35],
    [0.85, -4.35],
    [0.85, 0.85],
    [-4.35, 0.85],
  ];

  const mPos: number[] = [];
  const mIdx: number[] = [];
  let vi = 0;
  for (let i = 0; i < bPts.length; i++) {
    const j = (i + 1) % bPts.length;
    mPos.push(
      bPts[i][0], yRoofBot, bPts[i][1],
      bPts[j][0], yRoofBot, bPts[j][1],
      tPts[j][0], yRoofTop, tPts[j][1],
      tPts[i][0], yRoofTop, tPts[i][1]
    );
    mIdx.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3);
    vi += 4;
  }
  const mansardGeo = new THREE.BufferGeometry();
  mansardGeo.setAttribute('position', new THREE.Float32BufferAttribute(mPos, 3));
  mansardGeo.setIndex(mIdx);
  mansardGeo.computeVertexNormals();
  const mansardMesh = new THREE.Mesh(mansardGeo, mansardMat);
  mansardMesh.castShadow = true;
  mansardMesh.receiveShadow = true;
  root.add(mansardMesh);

  // Flat top roof cap of the L-shape
  const topRoofShape = new THREE.Shape();
  tPts.forEach(([x, z], idx) => {
    if (idx === 0) topRoofShape.moveTo(x, -z);
    else topRoofShape.lineTo(x, -z);
  });
  topRoofShape.closePath();
  const topRoofGeo = new THREE.ShapeGeometry(topRoofShape);
  topRoofGeo.rotateX(-Math.PI / 2);
  const topRoofMesh = new THREE.Mesh(topRoofGeo, roofTopMat);
  topRoofMesh.position.y = yRoofTop + 0.02;
  topRoofMesh.receiveShadow = true;
  root.add(topRoofMesh);

  // JAGGED BLASTED ROOF HOLE on the left wing roof (exact match to reference!)
  const holeGroup = new THREE.Group();
  holeGroup.position.set(-2.3, yRoofTop + 0.04, 2.55);
  const holeShape = new THREE.Shape();
  holeShape.moveTo(-1.3, -0.7);
  holeShape.lineTo(-0.3, -1.05);
  holeShape.lineTo(0.85, -0.65);
  holeShape.lineTo(1.25, 0.25);
  holeShape.lineTo(0.4, 0.95);
  holeShape.lineTo(-0.85, 0.8);
  holeShape.lineTo(-1.1, 0.15);
  holeShape.closePath();
  const holeMesh = new THREE.Mesh(new THREE.ShapeGeometry(holeShape), darkRecessMat);
  holeMesh.rotation.x = -Math.PI / 2;
  holeGroup.add(holeMesh);
  // Broken wooden rafters spanning across the dark roof breach
  for (let r = 0; r < 3; r++) {
    const rafter = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.16), plankDarkMat);
    rafter.position.set(-0.1 + r * 0.2, -0.02, -0.45 + r * 0.45);
    rafter.rotation.y = (r - 1) * 0.25;
    holeGroup.add(rafter);
  }
  root.add(holeGroup);

  // Chunky Dormer Windows (Lucarnes) — with the inner-left one crooked/damaged just like the reference!
  const addDormer = (face: 'left' | 'center' | 'right', lx: number, crooked = false) => {
    const anchor = makeFaceAnchor(face, yRoofBot + mansardH * 0.46);
    const d = new THREE.Group();
    d.position.set(lx, 0, -0.45);
    if (crooked) {
      d.rotation.z = -0.22;
      d.rotation.x = 0.14;
      d.position.y -= 0.15;
    }
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.62, 1.82, 1.55), corniceMat);
    body.castShadow = true;
    const hole = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.32, 0.25), darkRecessMat);
    hole.position.set(0, -0.05, 0.72);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.38, 0.95, 4), mansardMat);
    cap.position.set(0, 1.38, 0);
    cap.rotation.y = Math.PI / 4;
    cap.castShadow = true;
    d.add(body, hole, cap);
    anchor.add(d);
  };
  addDormer('left', -1.8, false);
  addDormer('left', 1.3, true); // Damaged crooked dormer!
  addDormer('center', 0, false);
  addDormer('right', -1.35, false);
  addDormer('right', 1.7, false);

  // 3 Chunky Parisian Chimneys with twin terracotta chimney pots (exact layout from reference!)
  const chimneySpots: Array<[number, number, number]> = [
    [-4.2, 1.2, Math.PI / 2],
    [1.1, 1.35, Math.PI / 4],
    [1.2, -4.1, 0],
  ];
  for (const [cx, cz, crot] of chimneySpots) {
    const ch = new THREE.Group();
    ch.position.set(cx, yRoofTop, cz);
    ch.rotation.y = crot;
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.65, 1.15), chimneyMat);
    base.position.y = 0.82;
    base.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.24, 1.32), corniceMat);
    cap.position.y = 1.7;
    ch.add(base, cap);
    for (const px of [-0.52, 0.52]) {
      const pot = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.88, 0.46), potMat);
      pot.position.set(px, 2.2, 0);
      pot.castShadow = true;
      ch.add(pot);
    }
    root.add(ch);
  }

  // =========================================================================
  // 5. GROUND FLOOR: TORN AWNING, ACCORDION SECURITY GATE, NEON SIGNS & GRAFFITI!
  // =========================================================================
  const gLeft = makeFaceAnchor('left', yBase);

  // Bar entrance recess + crisscross accordion security gate
  const doorRecess = new THREE.Mesh(new THREE.BoxGeometry(3.1, 3.0, 0.35), darkRecessMat);
  doorRecess.position.set(0.35, 1.5, 0.02);
  gLeft.add(doorRecess);

  for (let i = -2; i <= 2; i++) {
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.85, 0.08), metalDarkMat);
    bar1.position.set(0.35 + i * 0.52, 1.45, 0.16);
    bar1.rotation.z = 0.42;
    const bar2 = bar1.clone();
    bar2.rotation.z = -0.42;
    gLeft.add(bar1, bar2);
  }

  // Ragged / Torn Striped Awning (built from 5 separate sloped panels with jagged torn tears!)
  const awningX = 0.05;
  const awningW = 4.9;
  const panelCount = 5;
  const pw = awningW / panelCount;
  for (let p = 0; p < panelCount; p++) {
    const isTorn = p === 1 || p === 3;
    const pLen = isTorn ? 1.55 : 2.25;
    const pMat = p % 2 === 0 ? awningMat : wallMat;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(pw - 0.04, 0.14, pLen), pMat);
    panel.position.set(awningX - awningW * 0.5 + (p + 0.5) * pw, 3.18 - (pLen * 0.18), pLen * 0.46 + 0.1);
    panel.rotation.x = 0.42;
    panel.castShadow = true;
    gLeft.add(panel);

    if (!isTorn) {
      const flap = new THREE.Mesh(new THREE.BoxGeometry(pw - 0.06, 0.48, 0.1), pMat);
      flap.position.set(awningX - awningW * 0.5 + (p + 0.5) * pw, 2.38, 2.15);
      flap.rotation.z = p === 4 ? 0.15 : 0;
      gLeft.add(flap);
    }
  }

  // NEON MARTINI BAR SIGN mounted on left corner bracket!
  const martiniTex = makeNeonCanvas(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#120d1a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = pal.primary;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    // Glowing cocktail glass icon
    ctx.strokeStyle = pal.primary;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(30, 34);
    ctx.lineTo(98, 34);
    ctx.lineTo(64, 72);
    ctx.closePath();
    ctx.moveTo(64, 72);
    ctx.lineTo(64, 102);
    ctx.moveTo(42, 102);
    ctx.lineTo(86, 102);
    ctx.stroke();
  });
  const martiniSign = new THREE.Group();
  martiniSign.position.set(-4.05, 3.35, 0.85);
  const mBox = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.35, 0.24), metalDarkMat);
  const mFace = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 1.22), new THREE.MeshBasicMaterial({ map: martiniTex }));
  mFace.position.z = 0.13;
  const mFaceB = mFace.clone();
  mFaceB.position.z = -0.13;
  mFaceB.rotation.y = Math.PI;
  const mBracket = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.14, 0.14), metalDarkMat);
  mBracket.position.set(0.85, 0.35, -0.45);
  martiniSign.add(mBox, mFace, mFaceB, mBracket);
  gLeft.add(martiniSign);

  const martiniLight = new THREE.PointLight(new THREE.Color(pal.primary), 24, 16, 1.5);
  martiniLight.position.set(-4.05, 3.2, 1.45);
  gLeft.add(martiniLight);

  // NEON CROWN GRAFFITI on the central 45° chamfer ground wall!
  const gCenter = makeFaceAnchor('center', yBase);
  const crownTex = makeNeonCanvas(128, 128, (ctx) => {
    ctx.strokeStyle = pal.tertiary;
    ctx.lineWidth = 9;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(22, 92);
    ctx.lineTo(18, 42);
    ctx.lineTo(48, 66);
    ctx.lineTo(64, 30);
    ctx.lineTo(80, 66);
    ctx.lineTo(110, 42);
    ctx.lineTo(106, 92);
    ctx.closePath();
    ctx.stroke();
  });
  const crownDecal = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 2.1),
    new THREE.MeshBasicMaterial({ map: crownTex, transparent: true })
  );
  crownDecal.position.set(0, 1.75, 0.16);
  gCenter.add(crownDecal);

  // RIGHT GROUND FACE: NEON BENT ARROW + ANARCHY GRAFFITI + DRAINPIPE + AC UNIT!
  const gRight = makeFaceAnchor('right', yBase);

  const anarchyTex = makeNeonCanvas(128, 128, (ctx) => {
    ctx.strokeStyle = pal.primary;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(64, 66, 38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(36, 102);
    ctx.lineTo(64, 24);
    ctx.lineTo(92, 102);
    ctx.moveTo(26, 74);
    ctx.lineTo(102, 66);
    ctx.stroke();
  });
  const anarchyDecal = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 1.9),
    new THREE.MeshBasicMaterial({ map: anarchyTex, transparent: true })
  );
  anarchyDecal.position.set(-1.95, 1.45, 0.16);
  gRight.add(anarchyDecal);

  // Glowing bent neon arrow sign above the anarchy tag
  const arrowTex = makeNeonCanvas(128, 128, (ctx) => {
    ctx.strokeStyle = pal.secondary;
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(92, 34);
    ctx.lineTo(92, 68);
    ctx.lineTo(34, 68);
    ctx.moveTo(54, 46);
    ctx.lineTo(32, 68);
    ctx.lineTo(54, 90);
    ctx.stroke();
  });
  const arrowSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.65, 1.65),
    new THREE.MeshBasicMaterial({ map: arrowTex, transparent: true })
  );
  arrowSign.position.set(-2.35, 3.05, 0.24);
  gRight.add(arrowSign);

  // Chunky Drainpipe running down the right wall into the sidewalk
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 4.1, 7), pipeMat);
  pipe.position.set(-0.35, 2.05, 0.26);
  pipe.castShadow = true;
  const pipeBend = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.65, 7), pipeMat);
  pipeBend.position.set(-0.52, 4.15, 0.26);
  pipeBend.rotation.z = 0.65;
  gRight.add(pipe, pipeBend);

  // Wall-mounted AC compressor box
  const acBox = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.15, 0.85), concreteMat);
  acBox.position.set(1.65, 2.65, 0.45);
  acBox.castShadow = true;
  const acFan = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.1, 10), metalDarkMat);
  acFan.rotation.x = Math.PI / 2;
  acFan.position.set(1.85, 2.65, 0.88);
  gRight.add(acBox, acFan);

  // TALL VERTICAL NEON CHEVRON SIGN (>>>) mounted on the upper right wall!
  const chevronTex = makeNeonCanvas(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#0e1019';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = pal.secondary;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const cy of [62, 122, 182]) {
      ctx.beginPath();
      ctx.moveTo(32, cy - 18);
      ctx.lineTo(64, cy + 16);
      ctx.lineTo(96, cy - 18);
      ctx.stroke();
    }
  });
  const chevronAnchor = makeFaceAnchor('right', yFloor3 + hUpper * 0.45);
  const chBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.6, 1.5), metalDarkMat);
  chBox.position.set(3.4, 0, 1.15);
  chBox.castShadow = true;
  const chFace = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 3.35), new THREE.MeshBasicMaterial({ map: chevronTex }));
  chFace.position.set(3.63, 0, 1.15);
  chFace.rotation.y = Math.PI / 2;
  const chFaceL = chFace.clone();
  chFaceL.position.x = 3.17;
  chFaceL.rotation.y = -Math.PI / 2;
  const chArm1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 1.05), metalDarkMat);
  chArm1.position.set(3.4, 1.1, 0.42);
  const chArm2 = chArm1.clone();
  chArm2.position.y = -1.1;
  chevronAnchor.add(chBox, chFace, chFaceL, chArm1, chArm2);

  const chevronLight = new THREE.PointLight(new THREE.Color(pal.secondary), 28, 20, 1.4);
  chevronLight.position.set(4.1, 0, 1.4);
  chevronAnchor.add(chevronLight);

  // =========================================================================
  // 6. STREET PROPS: DEAD GNARLED TREE, LAMP + TATTERED BANNER, TRASH CAN, BARRICADES, BOLLARDS, RUBBLE!
  // =========================================================================

  // Dead gnarled low-poly tree on the left sidewalk
  const tree = new THREE.Group();
  tree.position.set(-6.6, yBase, 5.2);
  const addBranch = (p0: THREE.Vector3, p1: THREE.Vector3, r0: number, r1: number) => {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, dir.length(), 5), barkMat);
    mesh.position.copy(p0).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    mesh.castShadow = true;
    tree.add(mesh);
  };
  addBranch(new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.2, 3.4, 0.1), 0.36, 0.24);
  addBranch(new THREE.Vector3(-0.2, 3.4, 0.1), new THREE.Vector3(-1.4, 5.6, 0.4), 0.22, 0.1);
  addBranch(new THREE.Vector3(-0.2, 3.4, 0.1), new THREE.Vector3(0.9, 5.9, -0.3), 0.2, 0.09);
  addBranch(new THREE.Vector3(-0.1, 2.6, 0.1), new THREE.Vector3(1.1, 3.9, 0.6), 0.16, 0.08);
  addBranch(new THREE.Vector3(-0.8, 4.5, 0.25), new THREE.Vector3(-1.8, 4.9, -0.3), 0.12, 0.06);

  // Just 2 sparse angular crystal leaves clinging to the dead branches (exact reference charm!)
  const leaf1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), deadLeafMat);
  leaf1.position.set(-1.55, 5.75, 0.45);
  leaf1.scale.set(1.3, 0.65, 0.85);
  leaf1.rotation.set(0.3, 0.5, 0.4);
  leaf1.castShadow = true;
  const leaf2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), deadLeafMat);
  leaf2.position.set(0.95, 6.1, -0.3);
  leaf2.scale.set(0.8, 1.2, 0.7);
  tree.add(leaf1, leaf2);
  root.add(tree);

  // Vintage streetlamp with glowing warm lantern + tattered hanging banner!
  const lamp = new THREE.Group();
  lamp.position.set(-7.1, yBase, 7.1);
  const lPole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 4.4, 6), metalDarkMat);
  lPole.position.y = 2.2;
  lPole.castShadow = true;
  const lArm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.12), metalDarkMat);
  lArm.position.set(-0.55, 4.35, 0);
  const lHood = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.42, 6), metalDarkMat);
  lHood.position.set(-1.05, 4.15, 0);
  const lBulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 6), lampGlowMat);
  lBulb.position.set(-1.05, 3.88, 0);
  // Tattered hanging banner on pole
  const bShape = new THREE.Shape();
  bShape.moveTo(0, 0);
  bShape.lineTo(0.85, 0);
  bShape.lineTo(0.85, -1.7);
  bShape.lineTo(0.58, -1.35);
  bShape.lineTo(0.32, -1.85);
  bShape.lineTo(0, -1.45);
  bShape.closePath();
  const banner = new THREE.Mesh(new THREE.ShapeGeometry(bShape), bannerMat);
  banner.position.set(-0.92, 3.25, 0);
  const bBar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.08), metalDarkMat);
  bBar.position.set(-0.48, 3.28, 0);
  const streetLight = new THREE.PointLight(new THREE.Color(pal.lamp), 32, 22, 1.4);
  streetLight.position.set(-1.05, 3.6, 0);
  lamp.add(lPole, lArm, lHood, lBulb, banner, bBar, streetLight);
  root.add(lamp);

  // Faceted Trash Can on left sidewalk
  const trash = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.38, 1.12, 7), pipeMat);
  trash.position.set(-5.05, yBase + 0.56, 6.7);
  trash.castShadow = true;
  root.add(trash);

  // Sidewalk Bollards along the beveled front perimeter
  const bollardCoords: Array<[number, number]> = [
    [-3.6, 7.65],
    [1.6, 7.65],
    [5.6, 5.6],
    [7.65, 1.6],
  ];
  for (const [bx, bz] of bollardCoords) {
    const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.05, 6), concreteMat);
    bol.position.set(bx, yBase + 0.52, bz);
    bol.castShadow = true;
    root.add(bol);
  }

  // Striped Sawhorse Barricade on the right sidewalk
  const sawhorse = new THREE.Group();
  sawhorse.position.set(6.7, yBase, -0.35);
  sawhorse.rotation.y = Math.PI / 2;
  const hazardTex = makeNeonCanvas(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#eab308';
    for (let x = -64; x < 160; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 18, 0);
      ctx.lineTo(x + 42, h);
      ctx.lineTo(x + 24, h);
      ctx.closePath();
      ctx.fill();
    }
  });
  const shBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.35, 0.65, 0.16),
    new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.7 })
  );
  shBoard.position.y = 0.95;
  shBoard.castShadow = true;
  for (const lx of [-0.95, 0.95]) {
    const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.35, 0.14), metalDarkMat);
    leg1.position.set(lx, 0.62, 0.24);
    leg1.rotation.x = -0.26;
    const leg2 = leg1.clone();
    leg2.position.z = -0.24;
    leg2.rotation.x = 0.26;
    sawhorse.add(leg1, leg2);
  }
  sawhorse.add(shBoard);
  root.add(sawhorse);

  // Chunky Concrete Jersey Barrier on the far right sidewalk
  const jersey = new THREE.Group();
  jersey.position.set(6.9, yBase, -3.55);
  jersey.rotation.y = Math.PI / 2;
  const jBase = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 1.1), concreteMat);
  jBase.position.y = 0.28;
  jBase.castShadow = true;
  const jTop = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.85, 0.55), concreteMat);
  jTop.position.y = 0.92;
  jTop.castShadow = true;
  jersey.add(jBase, jTop);
  root.add(jersey);

  // Scattered fallen rubble stones near the door & corner
  const rubbleSpots: Array<[number, number, number]> = [
    [-2.4, 6.2, 0.48],
    [-1.4, 6.4, 0.42],
    [-0.5, 6.3, 0.36],
    [3.8, 5.9, 0.44],
    [4.6, 5.2, 0.35],
  ];
  for (const [rx, rz, rs] of rubbleSpots) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), concreteMat);
    rock.scale.set(1.3, 0.52, 1.0);
    rock.position.set(rx, yBase + rs * 0.26, rz);
    rock.rotation.set(0.2, rx * 1.4, 0.15);
    rock.castShadow = true;
    root.add(rock);
  }

  // Subtle neon accent strip glowing under the torn awning!
  const awningLed = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.1, 0.1), neonPrimaryMat);
  awningLed.position.set(0.05, 3.05, 0.25);
  gLeft.add(awningLed);

  // Tiny glowing cyan LED trim on the vertical chevron corner
  const topLed = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.2, 0.12), neonSecondaryMat);
  topLed.position.set(5.48, yFloor3 + hUpper * 0.45, -5.25);
  root.add(topLed);

  return root;
}
