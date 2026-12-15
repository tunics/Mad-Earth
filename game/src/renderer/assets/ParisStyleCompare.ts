import * as THREE from 'three';

export type BuildingStyleMode = 'flat_lowpoly' | 'textured';

export interface ModularParisHouseOptions {
  mode: BuildingStyleMode;
  width?: number;       // X width (m), e.g. 12..18
  depth?: number;       // Z depth (m), e.g. 11..15
  wallHeight?: number;  // Facade height (m), e.g. 14..18
  awningColor?: string; // Parisian cafe awning color (e.g. '#9b1c2c', '#1e5245', '#1d3b66')
  facadeVariant?: 0 | 1;
  seed?: number;
  includeTree?: boolean;
  includeSidewalk?: boolean;
}

interface TexturedKit {
  facadeA: THREE.MeshStandardMaterial;
  facadeB: THREE.MeshStandardMaterial;
  mansard: THREE.MeshStandardMaterial;
  rooftop: THREE.MeshStandardMaterial;
  groundCobble: THREE.MeshStandardMaterial;
  chimneyBrick: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
}

let cachedKit: TexturedKit | null = null;

function loadTex(url: string, repeatX = 1, repeatY = 1, clampY = false): THREE.Texture {
  const loader = new THREE.TextureLoader();
  const tex = loader.load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = clampY ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createWeatheredBrickCanvasTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4a2b24';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 12;
  const cols = 6;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const shade = ((r * 17 + col * 31) % 24) - 12;
      const red = Math.min(255, Math.max(40, 128 + shade));
      const grn = Math.min(255, Math.max(25, 66 + Math.round(shade * 0.6)));
      const blu = Math.min(255, Math.max(20, 52 + Math.round(shade * 0.5)));
      ctx.fillStyle = `rgb(${red},${grn},${blu})`;
      ctx.fillRect(col * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
    }
  }
  // Heavy chimney soot gradient at top
  const soot = ctx.createLinearGradient(0, 0, 0, 130);
  soot.addColorStop(0, 'rgba(12,10,12,0.72)');
  soot.addColorStop(1, 'rgba(12,10,12,0)');
  ctx.fillStyle = soot;
  ctx.fillRect(0, 0, 256, 130);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAwningStripeTexture(primaryHex: string, weathered: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const stripes = 8;
  const sw = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? primaryHex : weathered ? '#cfc5b0' : '#f4efe6';
    ctx.fillRect(i * sw, 0, sw, 128);
  }
  if (weathered) {
    // Grime & sun fade along front edge
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(15,12,10,0.45)');
    g.addColorStop(0.7, 'rgba(20,16,12,0.12)');
    g.addColorStop(1, 'rgba(10,8,8,0.52)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(25,18,12,0.22)' : 'rgba(220,210,190,0.08)';
      ctx.fillRect((i * 73) % 256, (i * 41) % 128, 3, 5);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBarkCanvasTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#47362b';
  ctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 6) {
    ctx.fillStyle = x % 12 === 0 ? '#2f231b' : '#5e493b';
    ctx.fillRect(x, 0, 3, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getTexturedKit(): TexturedKit {
  if (cachedKit) return cachedKit;
  cachedKit = {
    facadeA: new THREE.MeshStandardMaterial({
      map: loadTex('./textures/paris/haussmann_facade_a.jpg', 1, 1, true),
      roughness: 0.88,
      metalness: 0.05,
    }),
    facadeB: new THREE.MeshStandardMaterial({
      map: loadTex('./textures/paris/haussmann_facade_b.jpg', 1, 1, true),
      roughness: 0.88,
      metalness: 0.05,
    }),
    mansard: new THREE.MeshStandardMaterial({
      map: loadTex('./textures/paris/haussmann_mansard.jpg', 2, 1, false),
      roughness: 0.54,
      metalness: 0.36,
    }),
    rooftop: new THREE.MeshStandardMaterial({
      map: loadTex('./textures/paris/haussmann_rooftop.jpg', 1.4, 1.4, false),
      roughness: 0.9,
      metalness: 0.1,
    }),
    groundCobble: new THREE.MeshStandardMaterial({
      map: loadTex('./textures/paris/paris_cobble_ground.jpg', 2.2, 2.2, false),
      roughness: 0.92,
      metalness: 0.06,
    }),
    chimneyBrick: new THREE.MeshStandardMaterial({
      map: createWeatheredBrickCanvasTex(),
      roughness: 0.92,
      metalness: 0.04,
    }),
    bark: new THREE.MeshStandardMaterial({
      map: createBarkCanvasTex(),
      roughness: 0.95,
      metalness: 0.02,
    }),
  };
  return cachedKit;
}

function makePrng(seed: number): () => number {
  let s = (Math.floor(seed * 7919) ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Stylized low-poly Parisian sidewalk tree (with wrought-iron tree grate & branched trunk).
 * Adapts cleanly between 'flat_lowpoly' (clean color palette) and 'textured' (gritty urban bark & dusty autumn-olive foliage).
 */
export function createParisSidewalkTree(mode: BuildingStyleMode, seed = 42): THREE.Group {
  const rand = makePrng(seed);
  const group = new THREE.Group();
  const kit = mode === 'textured' ? getTexturedKit() : null;

  const ironMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.65, metalness: 0.55 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2d22, roughness: 0.98 });
  const trunkMat =
    mode === 'textured' && kit
      ? kit.bark
      : new THREE.MeshStandardMaterial({ color: 0x5c4332, roughness: 0.9, flatShading: true });

  // Parisian cast-iron sidewalk tree grate + soil bed
  const grate = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 2.3), ironMat);
  grate.position.y = 0.05;
  grate.receiveShadow = true;
  const soil = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 1.6), soilMat);
  soil.position.y = 0.06;
  group.add(grate, soil);

  // Tapered main trunk + 2 upper fork branches
  const trunkH = 3.2 + rand() * 0.7;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, trunkH, 6), trunkMat);
  trunk.position.y = trunkH * 0.5;
  trunk.rotation.z = (rand() - 0.5) * 0.08;
  trunk.castShadow = true;
  group.add(trunk);

  const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 1.6, 5), trunkMat);
  b1.position.set(0.45, trunkH + 0.45, 0.2);
  b1.rotation.z = -0.55;
  b1.castShadow = true;
  const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 1.5, 5), trunkMat);
  b2.position.set(-0.42, trunkH + 0.35, -0.25);
  b2.rotation.z = 0.5;
  b2.castShadow = true;
  group.add(b1, b2);

  // Stylized multi-cluster faceted low-poly canopy (3 warm-olive / sage / golden-dust tones!)
  const palette =
    mode === 'textured'
      ? [0x4c6137, 0x62733c, 0x7c6e38] // dusty post-apocalyptic Parisian plane-tree (platane)
      : [0x4f7d47, 0x689654, 0x86ad5e]; // crisp stylized Art-of-Rally / Circuit-Superstars foliage

  const blobs: Array<{ x: number; y: number; z: number; r: number; c: number }> = [
    { x: 0, y: trunkH + 1.9, z: 0, r: 1.75, c: 0 },
    { x: 1.15, y: trunkH + 1.35, z: 0.55, r: 1.32, c: 1 },
    { x: -1.1, y: trunkH + 1.45, z: -0.45, r: 1.28, c: 1 },
    { x: 0.25, y: trunkH + 2.75, z: -0.35, r: 1.15, c: 2 },
    { x: -0.45, y: trunkH + 1.2, z: 1.0, r: 1.05, c: 0 },
  ];

  for (const bl of blobs) {
    const mat = new THREE.MeshStandardMaterial({
      color: palette[bl.c],
      roughness: 0.86,
      metalness: 0.02,
      flatShading: true,
    });
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(bl.r, 1), mat);
    puff.position.set(bl.x, bl.y, bl.z);
    puff.scale.set(1.08, 0.86, 1.02);
    puff.rotation.set(rand() * 2, rand() * 2, rand() * 2);
    puff.castShadow = true;
    puff.receiveShadow = true;
    group.add(puff);
  }

  return group;
}

/**
 * Modular, procedurally-driven Parisian Haussmann Building with:
 * - Ground floor cafe storefront + 3D striped awning (toldo)
 * - 4 upper stories + 3D limestone cornices + 3D wrought-iron balconies (2nd & 5th floor)
 * - 45-degree sloped zinc Mansard roof + dormer windows (lucarnes) + framed roof skylight
 * - Brick chimney stacks with terracotta chimney pots (mitrons)
 * - Optional Parisian sidewalk, streetlamp, road curb & stylized sidewalk tree!
 *
 * Supports BOTH 'flat_lowpoly' (pure color + geometry) AND 'textured' (100% textured including rooftop, chimneys & ground!)
 */
export function createModularParisHouse(opts: ModularParisHouseOptions): THREE.Group {
  const mode = opts.mode;
  const w = opts.width ?? 14.5;
  const d = opts.depth ?? 12.0;
  const wallH = opts.wallHeight ?? 14.8;
  const mansardH = 3.6;
  const mansardInset = 1.45;
  const seed = opts.seed ?? 2077;
  const rand = makePrng(seed);
  const awningColor = opts.awningColor ?? '#9e202f';
  const kit = mode === 'textured' ? getTexturedKit() : null;

  const root = new THREE.Group();

  // Shared architectural materials (Flat Stylized vs Fully Textured)
  const limestoneMat = new THREE.MeshStandardMaterial({
    color: mode === 'textured' ? 0xaba08a : 0xdfd3bc,
    roughness: 0.88,
    metalness: 0.04,
  });
  const groundStoneMat = new THREE.MeshStandardMaterial({
    color: mode === 'textured' ? 0x5d574f : 0xa39784,
    roughness: 0.9,
    metalness: 0.04,
  });
  const mansardFlatMat = new THREE.MeshStandardMaterial({
    color: 0x3b4d61,
    roughness: 0.56,
    metalness: 0.35,
    flatShading: true,
  });
  const rooftopFlatMat = new THREE.MeshStandardMaterial({
    color: 0x2c3440,
    roughness: 0.92,
    metalness: 0.06,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x22242b,
    roughness: 0.55,
    metalness: 0.62,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x162231,
    roughness: 0.22,
    metalness: 0.72,
  });
  const warmGlassMat = new THREE.MeshBasicMaterial({ color: 0xffc864 });
  const terracottaMat = new THREE.MeshStandardMaterial({
    color: 0xb85a3a,
    roughness: 0.85,
  });
  const brickFlatMat = new THREE.MeshStandardMaterial({
    color: 0x8a4838,
    roughness: 0.9,
  });

  // 1. SIDEWALK & STREET PATCH (grounds the building so you judge the real isometric ground feel!)
  const yBase = opts.includeSidewalk !== false ? 0.32 : 0;
  if (opts.includeSidewalk !== false) {
    const padW = w + 10;
    const padD = d + 11;

    // Street / cobblestone base
    const roadMat =
      mode === 'textured' && kit
        ? kit.groundCobble
        : new THREE.MeshStandardMaterial({ color: 0x323640, roughness: 0.92 });
    const road = new THREE.Mesh(new THREE.BoxGeometry(padW, 0.2, padD), roadMat);
    road.position.set(0, -0.1, 1.5);
    road.receiveShadow = true;
    root.add(road);

    // Subtle white road lane dashes along front street edge
    const dashMat = new THREE.MeshBasicMaterial({ color: mode === 'textured' ? 0xb4afa2 : 0xe4e4e7 });
    for (let lx = -padW * 0.38; lx <= padW * 0.38; lx += 4.2) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.22), dashMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(lx, 0.02, d * 0.5 + 5.1);
      root.add(dash);
    }

    // Elevated Parisian stone sidewalk slab + beveled curb
    const sidewalkMat =
      mode === 'textured' && kit
        ? new THREE.MeshStandardMaterial({
            map: kit.groundCobble.map,
            color: 0xc2b9a8,
            roughness: 0.9,
          })
        : new THREE.MeshStandardMaterial({ color: 0x8f887d, roughness: 0.88 });
    const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(w + 5.6, yBase, d + 4.8), sidewalkMat);
    sidewalk.position.set(0.4, yBase * 0.5, 0.8);
    sidewalk.receiveShadow = true;
    sidewalk.castShadow = true;
    root.add(sidewalk);
  }

  // 2. MAIN BUILDING WALLS
  const mainBodyH = wallH - yBase;
  if (mode === 'textured' && kit) {
    // Textured mode: exact 4-sided box mapped cleanly to our orthographic Haussmann facade sheet!
    const facadeMat = (opts.facadeVariant ?? 0) === 0 ? kit.facadeA : kit.facadeB;
    const bodyMats = [
      facadeMat, // +X
      facadeMat, // -X
      kit.rooftop, // +Y (hidden under mansard)
      groundStoneMat, // -Y
      facadeMat, // +Z (front)
      facadeMat, // -Z (back)
    ];
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, mainBodyH, d), bodyMats);
    body.position.set(0, yBase + mainBodyH * 0.5, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);
  } else {
    // Flat Stylized Low-Poly mode: crisp 2-tone Haussmann stone + true 3D recessed French windows!
    const groundH = mainBodyH * 0.24;
    const upperH = mainBodyH - groundH;

    const groundBox = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, groundH, d + 0.16), groundStoneMat);
    groundBox.position.set(0, yBase + groundH * 0.5, 0);
    groundBox.castShadow = true;
    groundBox.receiveShadow = true;
    root.add(groundBox);

    const upperBox = new THREE.Mesh(new THREE.BoxGeometry(w, upperH, d), limestoneMat);
    upperBox.position.set(0, yBase + groundH + upperH * 0.5, 0);
    upperBox.castShadow = true;
    upperBox.receiveShadow = true;
    root.add(upperBox);

    // 3D Ground-floor cafe shopfront glass bays (+Z front face)
    const shopCols = 3;
    for (let c = 0; c < shopCols; c++) {
      const sx = ((c - (shopCols - 1) * 0.5) / shopCols) * (w - 1.6);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(3.2, groundH * 0.72, 0.22), ironMat);
      frame.position.set(sx, yBase + groundH * 0.42, d * 0.5 + 0.08);
      const pane = new THREE.Mesh(
        new THREE.PlaneGeometry(2.85, groundH * 0.62),
        c === 1 ? warmGlassMat : glassMat
      );
      pane.position.set(sx, yBase + groundH * 0.42, d * 0.5 + 0.2);
      root.add(frame, pane);
    }

    // 3D French Windows on all 4 upper floors (Front +Z, Back -Z, Right +X, Left -X)
    const addWindowGrid = (faceLen: number, faceOffset: number, rotY: number) => {
      const cols = Math.max(2, Math.round(faceLen / 3.4));
      const faceGroup = new THREE.Group();
      faceGroup.rotation.y = rotY;
      for (let fl = 0; fl < 4; fl++) {
        const wy = yBase + groundH + ((fl + 0.52) / 4) * upperH;
        for (let c = 0; c < cols; c++) {
          const wx = ((c - (cols - 1) * 0.5) / cols) * (faceLen - 1.4);
          const surround = new THREE.Mesh(new THREE.BoxGeometry(1.52, 2.08, 0.16), groundStoneMat);
          surround.position.set(wx, wy, faceOffset + 0.04);
          const isWarm = rand() < 0.15;
          const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.78), isWarm ? warmGlassMat : glassMat);
          glass.position.set(wx, wy, faceOffset + 0.13);
          const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.78, 0.06), limestoneMat);
          mullionV.position.set(wx, wy, faceOffset + 0.14);
          const sill = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 0.28), limestoneMat);
          sill.position.set(wx, wy - 1.04, faceOffset + 0.1);
          faceGroup.add(surround, glass, mullionV, sill);
        }
      }
      root.add(faceGroup);
    };

    addWindowGrid(w, d * 0.5, 0);
    addWindowGrid(w, d * 0.5, Math.PI);
    addWindowGrid(d, w * 0.5, Math.PI / 2);
    addWindowGrid(d, w * 0.5, -Math.PI / 2);
  }

  // 3. 3D LIMESTONE CORNICES + WROUGHT-IRON BALCONIES (Floor 2, Floor 5 & Crown — shared by BOTH styles!)
  const yFloor2 = yBase + mainBodyH * 0.245;
  const yFloor5 = yBase + mainBodyH * 0.81;
  const yCrown = wallH - 0.24;

  const addCorniceAndRail = (y: number, outset: number, thickness: number, withRail: boolean, mat: THREE.Material) => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w + outset * 2, thickness, d + outset * 2), mat);
    slab.position.set(0, y, 0);
    slab.castShadow = true;
    slab.receiveShadow = true;
    root.add(slab);

    if (withRail) {
      const rw = w + outset * 1.88;
      const rd = d + outset * 1.88;
      const railY = y + thickness * 0.5 + 0.72;
      const barFront = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.1, 0.1), ironMat);
      barFront.position.set(0, railY, rd * 0.5);
      const barBack = barFront.clone();
      barBack.position.z = -rd * 0.5;
      const barRight = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, rd), ironMat);
      barRight.position.set(rw * 0.5, railY, 0);
      const barLeft = barRight.clone();
      barLeft.position.x = -rw * 0.5;
      root.add(barFront, barBack, barRight, barLeft);

      // Vertical wrought-iron balusters along front & right visible isometric faces
      const postGeo = new THREE.BoxGeometry(0.07, 0.72, 0.07);
      const countX = Math.max(6, Math.round(rw / 1.3));
      for (let i = 0; i <= countX; i++) {
        const px = -rw * 0.5 + (i / countX) * rw;
        const pF = new THREE.Mesh(postGeo, ironMat);
        pF.position.set(px, y + thickness * 0.5 + 0.36, rd * 0.5);
        root.add(pF);
      }
      const countZ = Math.max(5, Math.round(rd / 1.3));
      for (let i = 0; i <= countZ; i++) {
        const pz = -rd * 0.5 + (i / countZ) * rd;
        const pR = new THREE.Mesh(postGeo, ironMat);
        pR.position.set(rw * 0.5, y + thickness * 0.5 + 0.36, pz);
        root.add(pR);
      }
    }
  };

  addCorniceAndRail(yFloor2, 0.55, 0.36, true, groundStoneMat);
  addCorniceAndRail(yFloor5, 0.62, 0.38, true, limestoneMat);
  addCorniceAndRail(yCrown, 0.58, 0.44, false, limestoneMat);

  // 4. ICONIC PARISIAN STRIPED CAFE AWNING (TOLDO!) on Ground Floor (+Z front face)
  const awningTex = createAwningStripeTexture(awningColor, mode === 'textured');
  const awningMat = new THREE.MeshStandardMaterial({
    map: awningTex,
    roughness: 0.78,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const awningW = w * 0.68;
  const awningY = yBase + mainBodyH * 0.21;
  const awningGroup = new THREE.Group();
  awningGroup.position.set(-w * 0.08, awningY, d * 0.5 + 0.05);

  const canopySlope = new THREE.Mesh(new THREE.BoxGeometry(awningW, 0.1, 2.35), awningMat);
  canopySlope.position.set(0, -0.35, 1.05);
  canopySlope.rotation.x = 0.36;
  canopySlope.castShadow = true;
  awningGroup.add(canopySlope);

  // Front hanging scalloped valance flap
  const valance = new THREE.Mesh(new THREE.BoxGeometry(awningW, 0.36, 0.08), awningMat);
  valance.position.set(0, -0.88, 2.12);
  valance.castShadow = true;
  awningGroup.add(valance);

  // Side support iron brackets
  for (const sx of [-awningW * 0.46, 0, awningW * 0.46]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.1), ironMat);
    arm.position.set(sx, -0.78, 1.05);
    awningGroup.add(arm);
  }
  root.add(awningGroup);

  // 5. SLOPED 45-DEGREE MANSARD ROOF + TEXTURED FLAT ROOFTOP DECK + SKYLIGHT!
  const bW = w * 0.5 + 0.22;
  const bD = d * 0.5 + 0.22;
  const tW = Math.max(1.5, w * 0.5 - mansardInset);
  const tD = Math.max(1.5, d * 0.5 - mansardInset);
  const yRoofBot = wallH + 0.02;
  const yRoofTop = wallH + mansardH;

  // Custom 4-sided sloped trapezoid frustum with clean outward normals & horizontal UVs!
  const cornersBot = [
    [-bW, bD],
    [bW, bD],
    [bW, -bD],
    [-bW, -bD],
  ];
  const cornersTop = [
    [-tW, tD],
    [tW, tD],
    [tW, -tD],
    [-tW, -tD],
  ];
  const mPos: number[] = [];
  const mUv: number[] = [];
  const mIdx: number[] = [];
  let vi = 0;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const [ax, az] = cornersBot[i];
    const [bx, bz] = cornersBot[j];
    const [atx, atz] = cornersTop[i];
    const [btx, btz] = cornersTop[j];
    const segLen = Math.hypot(bx - ax, bz - az);
    const uMax = Math.max(1, Math.round(segLen / 5.5));
    mPos.push(ax, yRoofBot, az, bx, yRoofBot, bz, btx, yRoofTop, btz, atx, yRoofTop, atz);
    mUv.push(0, 0, uMax, 0, uMax, 1, 0, 1);
    mIdx.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3);
    vi += 4;
  }
  const mansardGeo = new THREE.BufferGeometry();
  mansardGeo.setAttribute('position', new THREE.Float32BufferAttribute(mPos, 3));
  mansardGeo.setAttribute('uv', new THREE.Float32BufferAttribute(mUv, 2));
  mansardGeo.setIndex(mIdx);
  mansardGeo.computeVertexNormals();

  const mansardMesh = new THREE.Mesh(mansardGeo, mode === 'textured' && kit ? kit.mansard : mansardFlatMat);
  mansardMesh.castShadow = true;
  mansardMesh.receiveShadow = true;
  root.add(mansardMesh);

  // Top flat roof deck — NOW FULLY TEXTURED with tar/gravel/zinc seams in textured mode!
  const roofDeck = new THREE.Mesh(
    new THREE.PlaneGeometry(tW * 2, tD * 2),
    mode === 'textured' && kit ? kit.rooftop : rooftopFlatMat
  );
  roofDeck.rotation.x = -Math.PI / 2;
  roofDeck.position.y = yRoofTop + 0.02;
  roofDeck.receiveShadow = true;
  root.add(roofDeck);

  // Metal parapet rim framing the top roof deck + Parisian attic skylight!
  const rimMat = mode === 'textured' && kit ? kit.mansard : mansardFlatMat;
  const rimH = 0.36;
  const rimF = new THREE.Mesh(new THREE.BoxGeometry(tW * 2 + 0.25, rimH, 0.28), rimMat);
  rimF.position.set(0, yRoofTop + rimH * 0.5, tD);
  const rimB = rimF.clone();
  rimB.position.z = -tD;
  const rimR = new THREE.Mesh(new THREE.BoxGeometry(0.28, rimH, tD * 2), rimMat);
  rimR.position.set(tW, yRoofTop + rimH * 0.5, 0);
  const rimL = rimR.clone();
  rimL.position.x = -tW;
  root.add(rimF, rimB, rimR, rimL);

  // Raised glass skylight on the flat roof deck (adds crisp silhouette from isometric camera!)
  const skyFrame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.52, 2.5), ironMat);
  skyFrame.position.set(0.4, yRoofTop + 0.26, -0.3);
  skyFrame.castShadow = true;
  const skyGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.95, 2.05), glassMat);
  skyGlass.rotation.x = -Math.PI / 2;
  skyGlass.position.set(0.4, yRoofTop + 0.54, -0.3);
  root.add(skyFrame, skyGlass);

  // 6. DORMER WINDOWS (LUCARNES) on front, right, back, left mansard slopes
  const addDormers = (faceLen: number, dist: number, rotY: number) => {
    const count = Math.max(2, Math.round(faceLen / 4.8));
    const g = new THREE.Group();
    g.rotation.y = rotY;
    for (let i = 0; i < count; i++) {
      const dx = ((i - (count - 1) * 0.5) / count) * (faceLen - 2.6);
      const dorm = new THREE.Group();
      dorm.position.set(dx, yRoofBot + mansardH * 0.48, dist - mansardInset * 0.45);
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.85, 1.5), rimMat);
      box.castShadow = true;
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.25), rand() < 0.2 ? warmGlassMat : glassMat);
      win.position.set(0, -0.05, 0.77);
      const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 1.18, 0.68, 4), rimMat);
      hood.position.set(0, 1.24, 0.05);
      hood.rotation.y = Math.PI / 4;
      dorm.add(box, win, hood);
      g.add(dorm);
    }
    root.add(g);
  };
  addDormers(w, d * 0.5, 0);
  addDormers(w, d * 0.5, Math.PI);
  addDormers(d, w * 0.5, Math.PI / 2);
  addDormers(d, w * 0.5, -Math.PI / 2);

  // 7. PARISIAN BRICK CHIMNEYS + TERRACOTTA MITRONS (NOW TEXTURED WITH SOOT-STAINED BRICK!)
  const chimneyMat = mode === 'textured' && kit ? kit.chimneyBrick : brickFlatMat;
  const chimneySpots: Array<[number, number, number]> = [
    [-tW * 0.62, -tD * 0.48, 0],
    [tW * 0.58, tD * 0.35, Math.PI / 2],
    [-tW * 0.55, tD * 0.42, 0],
  ];
  for (const [cx, cz, crot] of chimneySpots) {
    const ch = new THREE.Group();
    ch.position.set(cx, yRoofTop, cz);
    ch.rotation.y = crot;

    const shaftW = 2.0;
    const shaftH = 2.25;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(shaftW, shaftH, 0.96), chimneyMat);
    shaft.position.y = shaftH * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    ch.add(shaft);

    // Stone cap cornice on top of chimney shaft
    const chCap = new THREE.Mesh(new THREE.BoxGeometry(shaftW + 0.24, 0.22, 1.18), groundStoneMat);
    chCap.position.y = shaftH + 0.08;
    ch.add(chCap);

    // 3 iconic terracotta chimney pots (mitrons)
    for (let p = -1; p <= 1; p++) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.78, 6), terracottaMat);
      pot.position.set(p * 0.58, shaftH + 0.52, 0);
      pot.castShadow = true;
      ch.add(pot);
    }
    root.add(ch);
  }

  // 8. SIDEWALK TREE + CLASSIC PARISIAN STREETLAMP!
  if (opts.includeTree !== false) {
    const tree = createParisSidewalkTree(mode, seed + 17);
    tree.position.set(w * 0.5 + 1.55, yBase, d * 0.5 + 1.45);
    root.add(tree);

    // Classic dark-green/iron Parisian streetlamp on the opposite sidewalk corner
    const lampGroup = new THREE.Group();
    lampGroup.position.set(-w * 0.5 - 1.2, yBase, d * 0.5 + 1.9);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 4.8, 6), ironMat);
    pole.position.y = 2.4;
    pole.castShadow = true;
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.62, 6), warmGlassMat);
    lantern.position.y = 4.95;
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.34, 6), ironMat);
    hat.position.y = 5.4;
    lampGroup.add(pole, lantern, hat);
    root.add(lampGroup);
  }

  return root;
}
