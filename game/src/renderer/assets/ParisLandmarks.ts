import * as THREE from 'three';

function createEiffelScreenTexture(accentHex = '#ff1e56'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, '#090716');
  grad.addColorStop(0.55, '#1c0c2b');
  grad.addColorStop(1, '#2b0918');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle broadcast scanlines
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let y = 0; y < 256; y += 6) ctx.fillRect(0, y, 512, 2);

  // Glowing frame
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 236);

  // Top LIVE pill
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(28, 26, 138, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('● LIVE 8K', 97, 50);

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'right';
  ctx.fillText('GALACTIC NETWORK', 482, 50);

  // Center main title
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 62px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('PARIS GP', 256, 146);

  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 28px monospace';
  ctx.fillText('CHAMPS-ÉLYSÉES DEATH PRIX', 256, 196);

  // Bottom neon telemetry bar
  ctx.fillStyle = accentHex;
  ctx.fillRect(28, 214, 456, 14);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSideBannerTexture(text: string, bgHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 128, 256);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 116, 244);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(text, 64, 112);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 24px monospace';
  ctx.fillText('8K LIVE', 64, 165);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Iconic Eiffel Tower repurposed as a giant Mad Earth 8K Broadcast Jumbotron Rig!
 * Returns the 3D group plus references to its sweeping searchlight beams for animation.
 */
export function createEiffelRig(
  scale = 1,
  accentHex = '#ff1e56'
): { group: THREE.Group; searchlights: THREE.Object3D[] } {
  const group = new THREE.Group();
  const searchlights: THREE.Object3D[] = [];

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x3b332d,
    roughness: 0.65,
    metalness: 0.68,
  });
  const warmIronMat = new THREE.MeshStandardMaterial({
    color: 0x6b533b,
    roughness: 0.58,
    metalness: 0.55,
    emissive: 0x3a2410,
    emissiveIntensity: 0.55,
  });
  const ledRedMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accentHex) });
  const ledCyanMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
  const plazaMat = new THREE.MeshStandardMaterial({ color: 0x201f26, roughness: 0.92, metalness: 0.1 });

  // Illuminated base plaza
  const basePlaza = new THREE.Mesh(new THREE.BoxGeometry(36, 0.8, 36), plazaMat);
  basePlaza.position.y = 0.4;
  basePlaza.receiveShadow = true;
  group.add(basePlaza);

  // 4 sweeping tapered iron legs (bottom -> deck1 -> deck2 -> top spire)
  const addStrut = (p0: THREE.Vector3, p1: THREE.Vector3, rBot: number, rTop: number, mat: THREE.Material) => {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    const geo = new THREE.CylinderGeometry(rTop, rBot, len, 6);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(p0).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    mesh.castShadow = true;
    group.add(mesh);
  };

  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;

  const y1 = 18;
  const y2 = 38;
  const yTop = 76;

  for (const [sx, sz] of corners) {
    const pBase = new THREE.Vector3(sx * 14.5, 0.6, sz * 14.5);
    const pDeck1 = new THREE.Vector3(sx * 9.0, y1, sz * 9.0);
    const pDeck2 = new THREE.Vector3(sx * 5.0, y2, sz * 5.0);
    const pApex = new THREE.Vector3(sx * 1.1, yTop, sz * 1.1);

    // Main leg piers
    addStrut(pBase, pDeck1, 2.3, 1.6, warmIronMat);
    addStrut(pDeck1, pDeck2, 1.45, 1.05, warmIronMat);
    addStrut(pDeck2, pApex, 0.95, 0.45, ironMat);

    // LED Accent strip along each lower leg
    const ledP0 = new THREE.Vector3(sx * 15.1, 1.5, sz * 15.1);
    const ledP1 = new THREE.Vector3(sx * 9.5, y1 - 0.5, sz * 9.5);
    addStrut(ledP0, ledP1, 0.22, 0.2, ledRedMat);
  }

  // Iconic base arches + cross bracing between adjacent legs
  for (let i = 0; i < 4; i++) {
    const [ax, az] = corners[i];
    const [bx, bz] = corners[(i + 1) % 4];
    const midX = (ax + bx) * 0.5;
    const midZ = (az + bz) * 0.5;

    // Lower decorative iron arch beam
    const archCenter = new THREE.Vector3(midX * 11.5, 11.5, midZ * 11.5);
    const pA = new THREE.Vector3(ax * 12.2, 7.2, az * 12.2);
    const pB = new THREE.Vector3(bx * 12.2, 7.2, bz * 12.2);
    addStrut(pA, archCenter, 0.65, 0.65, warmIronMat);
    addStrut(archCenter, pB, 0.65, 0.65, warmIronMat);

    // X-bracing between deck 1 & deck 2
    addStrut(
      new THREE.Vector3(ax * 8.6, y1, az * 8.6),
      new THREE.Vector3(bx * 5.0, y2, bz * 5.0),
      0.32,
      0.32,
      ironMat
    );
    addStrut(
      new THREE.Vector3(bx * 8.6, y1, bz * 8.6),
      new THREE.Vector3(ax * 5.0, y2, az * 5.0),
      0.32,
      0.32,
      ironMat
    );

    // Upper tower X-bracing
    addStrut(
      new THREE.Vector3(ax * 4.8, y2, az * 4.8),
      new THREE.Vector3(bx * 2.2, y2 + 22, bz * 2.2),
      0.24,
      0.24,
      ironMat
    );
  }

  // Observation Deck 1 (heavy steel platform — main Jumbotron mounting deck!)
  const deck1 = new THREE.Mesh(new THREE.BoxGeometry(20.5, 2.2, 20.5), ironMat);
  deck1.position.y = y1;
  deck1.castShadow = true;
  group.add(deck1);

  const deck1Trim = new THREE.Mesh(new THREE.BoxGeometry(21.2, 0.45, 21.2), ledRedMat);
  deck1Trim.position.y = y1 + 1.15;
  group.add(deck1Trim);

  // Observation Deck 2
  const deck2 = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.8, 12.2), ironMat);
  deck2.position.y = y2;
  deck2.castShadow = true;
  group.add(deck2);

  const deck2Trim = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.38, 12.8), ledCyanMat);
  deck2Trim.position.y = y2 + 0.95;
  group.add(deck2Trim);

  // Top broadcast antenna spire + red aviation strobe beacon
  const crown = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2, 4.2), ironMat);
  crown.position.y = yTop;
  group.add(crown);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.55, 13, 6), ironMat);
  spire.position.y = yTop + 7.5;
  group.add(spire);

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 8), ledRedMat);
  beacon.position.y = yTop + 14.2;
  group.add(beacon);

  // MASSIVE 8K JUMBOTRON SCREENS STRAPPED DIRECTLY ONTO THE EIFFEL STRUCTURE!
  const screenTex = createEiffelScreenTexture(accentHex);
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex });
  const sideBannerTex = createSideBannerTexture('MAD', accentHex);
  const sideBannerMat = new THREE.MeshBasicMaterial({ map: sideBannerTex });

  // Front & Back massive broadcast jumbotrons mounted on Deck 1 truss
  const makeBigScreen = (zSign: 1 | -1) => {
    const holder = new THREE.Group();
    holder.position.set(0, y1 + 4.8, zSign * 10.6);
    if (zSign < 0) holder.rotation.y = Math.PI;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(22.6, 12.0, 1.2), ironMat);
    frame.castShadow = true;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(21.4, 10.8), screenMat);
    face.position.z = 0.65;
    holder.add(frame, face);
    group.add(holder);
  };
  makeBigScreen(1);
  makeBigScreen(-1);

  // Side vertical crimson LED banners strapped to the East & West legs
  for (const xSign of [-1, 1] as const) {
    const banner = new THREE.Mesh(new THREE.BoxGeometry(1.1, 13.5, 7.6), ironMat);
    banner.position.set(xSign * 10.4, y1 + 3.8, 0);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 12.6), sideBannerMat);
    face.position.set(xSign * 11.0, y1 + 3.8, 0);
    face.rotation.y = xSign > 0 ? Math.PI / 2 : -Math.PI / 2;
    group.add(banner, face);
  }

  // Warm gold-amber uplight glowing inside the Eiffel legs + magenta screen bounce
  const towerLight = new THREE.PointLight(0xff9b3d, 160, 140, 1.3);
  towerLight.position.set(0, 22, 0);
  group.add(towerLight);

  // 2 Sweeping volumetric sky searchlights mounted near the base (like the reference image!)
  const beamGeo = new THREE.ConeGeometry(8.5, 95, 12, 1, true);
  beamGeo.translate(0, 47.5, 0); // Pivot at bottom emitter!
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xbfe8ff,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const beamCoords: Array<[number, number, number]> = [
    [-16, 1.2, 14],
    [16, 1.2, -14],
  ];
  for (const [bx, by, bz] of beamCoords) {
    const emitter = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 1.5, 8), ironMat);
    emitter.position.set(bx, by, bz);
    group.add(emitter);

    const pivot = new THREE.Group();
    pivot.position.set(bx, by + 0.8, bz);
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.rotation.z = 0.28;
    pivot.add(beam);
    group.add(pivot);
    searchlights.push(pivot);
  }

  group.scale.setScalar(scale);
  return { group, searchlights };
}

/**
 * Iconic Ruined Arc de Triomphe sitting on the illuminated Place Charles de Gaulle roundabout!
 */
export function createArcDeTriomphe(scale = 1, accentHex = '#ff1e56'): THREE.Group {
  const group = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xb7a98d,
    roughness: 0.88,
    metalness: 0.05,
  });
  const darkStoneMat = new THREE.MeshStandardMaterial({
    color: 0x6b6152,
    roughness: 0.92,
    metalness: 0.06,
  });
  const cobbleMat = new THREE.MeshStandardMaterial({
    color: 0x2c2a30,
    roughness: 0.94,
    metalness: 0.08,
  });
  const bannerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accentHex), side: THREE.DoubleSide });
  const warmGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd27d });

  // Circular cobblestone roundabout plaza
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(25, 25.5, 0.45, 28), cobbleMat);
  plaza.position.y = 0.22;
  plaza.receiveShadow = true;
  group.add(plaza);

  // Subtle glowing amber roundabout curb ring
  const curbRing = new THREE.Mesh(new THREE.RingGeometry(23.8, 25.0, 28), warmGlowMat);
  curbRing.rotation.x = -Math.PI / 2;
  curbRing.position.y = 0.48;
  group.add(curbRing);

  // 4 monumental corner piers forming the central vault + transverse side vaults!
  const pierGeo = new THREE.BoxGeometry(6.8, 16.5, 5.4);
  const pierOffsets: Array<[number, number]> = [
    [-7.6, -4.4],
    [7.6, -4.4],
    [-7.6, 4.4],
    [7.6, 4.4],
  ];
  for (const [px, pz] of pierOffsets) {
    const pier = new THREE.Mesh(pierGeo, stoneMat);
    pier.position.set(px, 8.6, pz);
    pier.castShadow = true;
    pier.receiveShadow = true;
    group.add(pier);

    // Pedestal plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(7.5, 3.2, 6.1), darkStoneMat);
    plinth.position.set(px, 1.9, pz);
    group.add(plinth);
  }

  // Heavy upper entablature + classical attic block spanning across all 4 piers
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(22.8, 6.2, 14.6), stoneMat);
  bridge.position.y = 19.6;
  bridge.castShadow = true;
  bridge.receiveShadow = true;
  group.add(bridge);

  // Projecting classical cornice
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(24.2, 1.3, 15.8), darkStoneMat);
  cornice.position.y = 22.8;
  cornice.castShadow = true;
  group.add(cornice);

  // Attic parapet (with slight battle-damaged corner notch!)
  const attic = new THREE.Mesh(new THREE.BoxGeometry(22.2, 3.4, 13.8), stoneMat);
  attic.position.y = 25.0;
  attic.castShadow = true;
  group.add(attic);

  // Crimson galactic propaganda banners hanging down the front piers
  for (const sx of [-7.6, 7.6]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 8.8), bannerMat);
    b.position.set(sx, 11.4, 7.3);
    group.add(b);
    const bBack = b.clone();
    bBack.position.z = -7.3;
    bBack.rotation.y = Math.PI;
    group.add(bBack);
  }

  // Warm monumental golden uplighting inside the central arch (just like the reference image!)
  const archLight = new THREE.PointLight(0xffb84d, 145, 95, 1.35);
  archLight.position.set(0, 10, 0);
  group.add(archLight);

  group.scale.setScalar(scale);
  return group;
}

function createWaterNormalTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const tau = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    const v = (y / size) * tau;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * tau;
      // Seamless multi-harmonic stylized river wave derivatives
      const dhdx =
        Math.cos(u * 3 + v * 2) * 0.45 +
        Math.cos(u * 5 - v * 4) * 0.28 +
        Math.cos(u * 2 + v * 6) * 0.22;
      const dhdy =
        Math.sin(u * 3 + v * 2) * 0.35 -
        Math.sin(u * 4 + v * 5) * 0.38 +
        Math.cos(u * 6 - v * 3) * 0.22;
      const nx = -dhdx * 0.55;
      const ny = -dhdy * 0.55;
      const nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(((nx * inv) * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round(((ny * inv) * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round(((nz * inv) * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 18);
  return tex;
}

function createWaterCrestTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#255c78';
  ctx.fillRect(0, 0, size, size);

  // Subtle stylized ripple highlights & sunset reflections along the current
  for (let i = 0; i < 90; i++) {
    const x = ((i * 73) % 240) + 8;
    const y = ((i * 137) % 240) + 8;
    const w = 14 + (i % 5) * 7;
    const h = 2.5 + (i % 3);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 224, 185, 0.16)' : 'rgba(130, 210, 235, 0.18)';
    ctx.fillRect(x - w * 0.5, y, w, h);
    // Seamless wrap
    if (x + w * 0.5 > size) ctx.fillRect(x - size - w * 0.5, y, w, h);
    if (x - w * 0.5 < 0) ctx.fillRect(x + size - w * 0.5, y, w, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 16);
  return tex;
}

/**
 * Stylized Golden-Hour Seine River Diorama with animated ripples, 2-tier limestone quays,
 * 2 classic arched Parisian stone bridges with glowing amber streetlamps, shoreline foam,
 * and a gently bobbing moored péniche barge!
 */
export function createSeineRiverSegment(length = 480, width = 62): THREE.Group {
  const group = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xcbb59c, roughness: 0.88, metalness: 0.04 });
  const stoneTrimMat = new THREE.MeshStandardMaterial({ color: 0xe3d3be, roughness: 0.84, metalness: 0.04 });
  const stoneBaseMat = new THREE.MeshStandardMaterial({ color: 0x948474, roughness: 0.92, metalness: 0.05 });
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x48444e, roughness: 0.88, metalness: 0.05 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2a3338, roughness: 0.72, metalness: 0.35 });
  const rustMat = new THREE.MeshStandardMaterial({ color: 0x7c4b38, roughness: 0.84, metalness: 0.22 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a5136, roughness: 0.88, metalness: 0.04 });
  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd47e,
    emissive: new THREE.Color(0xffc966),
    emissiveIntensity: 2.6,
    roughness: 0.25,
    toneMapped: false,
  });

  // 1. Animated Rippling River Water Surface (subdivided mesh + scrolling normalMap + PMREM reflection!)
  const normalTex = createWaterNormalTexture();
  const crestTex = createWaterCrestTexture();
  const waterGeo = new THREE.PlaneGeometry(width, length, 16, 72);
  waterGeo.rotateX(-Math.PI / 2);
  const baseWaterY = new Float32Array(waterGeo.attributes.position.count);
  for (let i = 0; i < waterGeo.attributes.position.count; i++) {
    baseWaterY[i] = waterGeo.attributes.position.getY(i);
  }

  const waterMat = new THREE.MeshStandardMaterial({
    map: crestTex,
    normalMap: normalTex,
    normalScale: new THREE.Vector2(0.45, 0.45),
    color: new THREE.Color('#468ead'),
    roughness: 0.18,
    metalness: 0.24,
    envMapIntensity: 1.45,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.y = 0.52;
  water.receiveShadow = true;
  group.add(water);

  // Subtle shoreline animated foam ribbons hugging both stone quays!
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xf4ece4,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const foamStrips: THREE.Mesh[] = [];
  for (const side of [-1, 1] as const) {
    const fGeo = new THREE.PlaneGeometry(1.9, length);
    fGeo.rotateX(-Math.PI / 2);
    const foam = new THREE.Mesh(fGeo, foamMat);
    foam.position.set(side * (width * 0.5 - 1.1), 0.68, 0);
    group.add(foam);
    foamStrips.push(foam);
  }

  // 2. Two-Tier Parisian Limestone Quays + Parapet Walls + Mooring Bollards!
  for (const side of [-1, 1] as const) {
    const edgeX = side * (width * 0.5);
    const lowerQuay = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.55, length), stoneBaseMat);
    lowerQuay.position.set(edgeX + side * 2.5, 0.78, 0);
    lowerQuay.receiveShadow = true;
    lowerQuay.castShadow = true;

    const upperWall = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.75, length), stoneMat);
    upperWall.position.set(edgeX + side * 6.5, 1.38, 0);
    upperWall.receiveShadow = true;
    upperWall.castShadow = true;

    const coping = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.4, length), stoneTrimMat);
    coping.position.set(edgeX + side * 6.5, 2.82, 0);
    coping.receiveShadow = true;
    group.add(lowerQuay, upperWall, coping);

    const bollardGeo = new THREE.CylinderGeometry(0.28, 0.36, 0.72, 6);
    const pierGeo = new THREE.BoxGeometry(1.4, 1.15, 1.4);
    for (let z = -length * 0.44; z <= length * 0.44; z += 28) {
      const bollard = new THREE.Mesh(bollardGeo, ironMat);
      bollard.position.set(edgeX + side * 0.85, 1.85, z);
      const pier = new THREE.Mesh(pierGeo, stoneTrimMat);
      pier.position.set(edgeX + side * 5.4, 3.35, z);
      pier.castShadow = true;
      group.add(bollard, pier);
    }
  }

  // 3. Two Classic Parisian Arched Stone Bridges (3 true semicircular arches + glowing bridge lamps!)
  const bridgeZs = [-length * 0.22, length * 0.2];
  for (const bz of bridgeZs) {
    const bridge = new THREE.Group();
    bridge.position.set(0, 0, bz);

    const spanW = width + 14;
    const bridgeD = 15.5;
    // Upper roadway deck + asphalt + limestone side parapets
    const deckStone = new THREE.Mesh(new THREE.BoxGeometry(spanW, 1.35, bridgeD), stoneMat);
    deckStone.position.y = 4.65;
    deckStone.castShadow = true;
    deckStone.receiveShadow = true;
    const road = new THREE.Mesh(new THREE.BoxGeometry(spanW + 0.4, 0.18, bridgeD - 4.2), asphaltMat);
    road.position.y = 5.38;
    road.receiveShadow = true;
    bridge.add(deckStone, road);

    for (const pz of [-bridgeD * 0.5 + 0.65, bridgeD * 0.5 - 0.65]) {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(spanW, 1.15, 1.1), stoneTrimMat);
      parapet.position.set(0, 5.85, pz);
      parapet.castShadow = true;
      bridge.add(parapet);
    }

    // 2 Cutwater stone bridge piers standing in the river + 3 arched spandrel ribs!
    const pierXs = [-width * 0.18, width * 0.18];
    for (const px of pierXs) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(4.2, 4.4, bridgeD + 2.6), stoneBaseMat);
      pier.position.set(px, 2.1, 0);
      pier.castShadow = true;
      pier.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.55, bridgeD + 3.2), stoneTrimMat);
      cap.position.set(px, 4.2, 0);
      bridge.add(pier, cap);
    }

    // 3 Sculpted arch undersides between piers & quays
    const archCenters = [-width * 0.34, 0, width * 0.34];
    const archR = width * 0.145;
    for (const ax of archCenters) {
      for (const side of [-1, 1] as const) {
        const spandrel = new THREE.Mesh(new THREE.BoxGeometry(archR * 0.72, 2.1, bridgeD - 0.8), stoneMat);
        spandrel.position.set(ax + side * archR * 0.82, 3.15, 0);
        spandrel.rotation.z = side * -0.35;
        bridge.add(spandrel);
      }
    }

    // Classic Parisian globe bridge lamps (cast-iron post + glowing amber sphere!)
    const postGeo = new THREE.CylinderGeometry(0.14, 0.22, 3.4, 6);
    const globeGeo = new THREE.IcosahedronGeometry(0.55, 1);
    for (const lx of [-width * 0.34, 0, width * 0.34]) {
      for (const lz of [-bridgeD * 0.5 + 0.65, bridgeD * 0.5 - 0.65]) {
        const post = new THREE.Mesh(postGeo, ironMat);
        post.position.set(lx, 7.8, lz);
        const globe = new THREE.Mesh(globeGeo, lampGlowMat);
        globe.position.set(lx, 9.75, lz);
        bridge.add(post, globe);
      }
    }

    group.add(bridge);
  }

  // 4. Moored Parisian River Barge ("Péniche") gently bobbing on the ripples!
  const barge = new THREE.Group();
  barge.position.set(-width * 0.31, 0.65, -length * 0.02);
  const hull = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.0, 26), ironMat);
  hull.position.y = 0.85;
  hull.castShadow = true;
  const hullStripe = new THREE.Mesh(new THREE.BoxGeometry(7.38, 0.45, 26.2), rustMat);
  hullStripe.position.y = 1.45;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.35, 22), woodMat);
  deck.position.y = 1.95;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.4, 11.5), stoneMat);
  cabin.position.set(0, 3.25, 2.2);
  cabin.castShadow = true;
  const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.4, 12.2), rustMat);
  cabinRoof.position.set(0, 4.55, 2.2);
  const cabinGlow = new THREE.Mesh(new THREE.BoxGeometry(5.35, 0.85, 8.6), lampGlowMat);
  cabinGlow.position.set(0, 3.35, 2.2);
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 2.6, 8), ironMat);
  stack.position.set(0, 5.6, -1.6);
  barge.add(hull, hullStripe, deck, cabin, cabinRoof, cabinGlow, stack);
  group.add(barge);

  // Real-time lightweight ripple & gentle boat bobbing updater (called from RaceScene!)
  group.userData.updateWater = (elapsed: number) => {
    normalTex.offset.y = -elapsed * 0.16;
    normalTex.offset.x = Math.sin(elapsed * 0.35) * 0.06;
    crestTex.offset.y = -elapsed * 0.09;

    const pos = waterGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const wave =
        Math.sin(vz * 0.14 + elapsed * 2.1 + vx * 0.08) * 0.10 +
        Math.cos(vx * 0.22 - elapsed * 1.6 + vz * 0.06) * 0.06;
      pos.setY(i, baseWaterY[i] + wave);
    }
    pos.needsUpdate = true;

    foamStrips[0].position.x = -width * 0.5 + 1.1 + Math.sin(elapsed * 2.2) * 0.2;
    foamStrips[1].position.x = width * 0.5 - 1.1 - Math.sin(elapsed * 2.2 + 1.1) * 0.2;

    barge.position.y = 0.65 + Math.sin(elapsed * 1.5) * 0.10;
    barge.rotation.z = Math.sin(elapsed * 1.25) * 0.032;
    barge.rotation.x = Math.cos(elapsed * 1.1) * 0.012;
  };

  return group;
}

/**
 * Post-apocalyptic urban fire pit (flickering orange light + charred rubble base).
 * Returns the light so RaceScene can flicker it subtly and emit rising smoke plumes!
 */
export function createUrbanFirePit(scale = 1): { group: THREE.Group; fireLight: THREE.PointLight; coreMesh: THREE.Mesh } {
  const group = new THREE.Group();

  const rubbleMat = new THREE.MeshStandardMaterial({ color: 0x1e1918, roughness: 0.96 });
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xff5a00 });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });

  const base = new THREE.Mesh(new THREE.DodecahedronGeometry(3.4, 0), rubbleMat);
  base.scale.set(1.4, 0.42, 1.3);
  base.position.y = 0.8;
  group.add(base);

  const embers = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0), emberMat);
  embers.scale.set(1.2, 0.6, 1.1);
  embers.position.y = 1.4;
  group.add(embers);

  const coreMesh = new THREE.Mesh(new THREE.ConeGeometry(1.5, 4.2, 6), coreMat);
  coreMesh.position.y = 2.6;
  group.add(coreMesh);

  const fireLight = new THREE.PointLight(0xff5e14, 95, 72, 1.4);
  fireLight.position.set(0, 5.5, 0);
  group.add(fireLight);

  group.scale.setScalar(scale);
  return { group, fireLight, coreMesh };
}
