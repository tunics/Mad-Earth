import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CarModelId, CarVisualUpgrades, RacerState } from '../../sim/types';

export interface AssembledModularCar {
  root: THREE.Group;
  modelId: CarModelId;
  isTruck: boolean;
  brakeMat: THREE.MeshStandardMaterial;
  frontWheelPivots: THREE.Object3D[];
  spinWheels: THREE.Object3D[];
  exhaustEmitters: THREE.Vector3[]; // Local-space exhaust tips for diesel smoke / flame bursts!
  underglowMesh: THREE.Mesh | null;
  headlightCones: THREE.Mesh[];
}

const CAR_GLB_URLS: Record<CarModelId, string> = {
  'devil-berlinda': './models/cars/devil-berlinda.glb',
  'shark-cheveras': './models/cars/shark-cheveras.glb',
  'muricoca': './models/cars/muricoca.glb',
  'sp-sem-piedade': './models/cars/sp-sem-piedade.glb',
  'mira-x9': './models/cars/mira-x9.glb',
};

const UPGRADES_KIT_URL = './models/cars/car_upgrades_kit.glb';

export function resolveCarModelId(racer: RacerState): CarModelId {
  if (racer.driver.carModelId) return racer.driver.carModelId;
  switch (racer.driver.archetype) {
    case 'interceptor':
      return 'shark-cheveras';
    case 'tank':
      return 'muricoca';
    case 'showcar': {
      // Showcase BOTH classic SP Sem Piedade (VW SP2) and futuristic Mira X9 (Miura X11)!
      const code = racer.driver.teamCode.toUpperCase();
      if (code === 'BLS' || code === 'ORN' || code === 'KFK') return 'mira-x9';
      return (racer.gridSlot % 2 === 0) ? 'mira-x9' : 'sp-sem-piedade';
    }
    case 'standard':
    default:
      return 'devil-berlinda';
  }
}

export function resolveVisualUpgrades(racer: RacerState): Required<CarVisualUpgrades> {
  const u = racer.driver.carUpgrades;
  if (u) {
    return {
      bullets: Math.max(0, Math.min(3, Math.round(u.bullets ?? 0))),
      armor: Math.max(0, Math.min(3, Math.round(u.armor ?? 0))),
      style: Math.max(0, Math.min(3, Math.round(u.style ?? 0))),
      engine: Math.max(0, Math.min(3, Math.round(u.engine ?? 0))),
      chassis: Math.max(0, Math.min(3, Math.round(u.chassis ?? 0))),
      ordnance: Math.max(0, Math.min(3, Math.round(u.ordnance ?? 0))),
      ergonomics: Math.max(0, Math.min(3, Math.round(u.ergonomics ?? 0))),
    };
  }
  // Quick Race visual showcase: rich/elite teams field heavily upgraded builds, underdogs field gritty Lv 0-1 builds!
  const code = racer.driver.teamCode.toUpperCase();
  const elite = code === 'BLS' || code === 'BMD' || code === 'ORN';
  const mid = code === 'KFK' || code === 'SOP' || code === 'NKD';
  const isShow = racer.driver.archetype === 'showcar';
  const isTank = racer.driver.archetype === 'tank';
  const isInt = racer.driver.archetype === 'interceptor';

  if (elite) {
    return {
      bullets: isTank ? 3 : 2,
      armor: isTank ? 3 : 2,
      style: isShow ? 3 : 2,
      engine: isInt ? 3 : 2,
      chassis: 3,
      ordnance: isTank ? 3 : 2,
      ergonomics: 2,
    };
  }
  if (mid) {
    return {
      bullets: 2,
      armor: isTank ? 2 : 1,
      style: isShow ? 2 : 1,
      engine: 2,
      chassis: 2,
      ordnance: 1,
      ergonomics: 1,
    };
  }
  return {
    bullets: racer.gridSlot % 2 === 0 ? 1 : 0,
    armor: isTank ? 1 : 0,
    style: isShow ? 1 : 0,
    engine: racer.gridSlot % 3 === 0 ? 1 : 0,
    chassis: 1,
    ordnance: 0,
    ergonomics: 0,
  };
}

class CarKitLoader {
  private loader = new GLTFLoader();
  private carTemplates = new Map<CarModelId, THREE.Group | null>();
  private carPromises = new Map<CarModelId, Promise<THREE.Group | null>>();
  private upgradeParts: Map<string, THREE.Object3D> | null = null;
  private upgradePromise: Promise<Map<string, THREE.Object3D>> | null = null;

  // Shared lightweight textures & geometries for underglow, headlight cones, and Style Lv3 decals!
  private underglowTex: THREE.CanvasTexture | null = null;
  private headlightBeamTex: THREE.CanvasTexture | null = null;
  private decalTexCache = new Map<string, THREE.CanvasTexture>();
  private headlightBeamGeo = new THREE.PlaneGeometry(2.6, 9.2);
  private sharedCarOpaqueMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.34,
  });
  private sharedCarEmissiveMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    toneMapped: false,
  });
  private bakedWheelCache = new Map<string, THREE.BufferGeometry>();

  constructor() {
    // Orient headlight cone flat on the asphalt projecting forward along +Z!
    this.headlightBeamGeo.rotateX(-Math.PI / 2);
    this.headlightBeamGeo.translate(0, 0, 4.6);
  }

  public preloadAll(): void {
    (Object.keys(CAR_GLB_URLS) as CarModelId[]).forEach((id) => {
      void this.loadCarTemplate(id);
    });
    void this.loadUpgradesKit();
  }

  private loadCarTemplate(id: CarModelId): Promise<THREE.Group | null> {
    if (this.carTemplates.has(id)) {
      return Promise.resolve(this.carTemplates.get(id) ?? null);
    }
    let p = this.carPromises.get(id);
    if (!p) {
      p = new Promise<THREE.Group | null>((resolve) => {
        this.loader.load(
          CAR_GLB_URLS[id],
          (gltf) => {
            gltf.scene.updateMatrixWorld(true);
            this.carTemplates.set(id, gltf.scene);
            resolve(gltf.scene);
          },
          undefined,
          (err) => {
            console.warn(`[CarKitLoader] Failed to load ${id}:`, err);
            this.carTemplates.set(id, null);
            resolve(null);
          }
        );
      });
      this.carPromises.set(id, p);
    }
    return p;
  }

  private loadUpgradesKit(): Promise<Map<string, THREE.Object3D>> {
    if (this.upgradeParts) return Promise.resolve(this.upgradeParts);
    if (!this.upgradePromise) {
      this.upgradePromise = new Promise<Map<string, THREE.Object3D>>((resolve) => {
        this.loader.load(
          UPGRADES_KIT_URL,
          (gltf) => {
            const parts = new Map<string, THREE.Object3D>();
            gltf.scene.updateMatrixWorld(true);
            for (const child of gltf.scene.children) {
              const rawName = typeof child.userData?.name === 'string' ? child.userData.name : child.name;
              const cleanName = rawName.replace(/\.\d{3,}$/, '');
              parts.set(cleanName, child);
              parts.set(child.name, child);
            }
            this.upgradeParts = parts;
            resolve(parts);
          },
          undefined,
          (err) => {
            console.warn('[CarKitLoader] Failed to load upgrades kit:', err);
            this.upgradeParts = new Map();
            resolve(this.upgradeParts);
          }
        );
      });
    }
    return this.upgradePromise;
  }

  private getUnderglowTexture(): THREE.CanvasTexture {
    if (this.underglowTex) return this.underglowTex;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 128, 10, 64, 128, 62);
    grad.addColorStop(0.0, 'rgba(255,255,255,0.92)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.48)');
    grad.addColorStop(0.78, 'rgba(255,255,255,0.14)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.save();
    ctx.scale(1, 2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    ctx.restore();
    const tex = new THREE.CanvasTexture(c);
    this.underglowTex = tex;
    return tex;
  }

  private getHeadlightBeamTexture(): THREE.CanvasTexture {
    if (this.headlightBeamTex) return this.headlightBeamTex;
    const w = 128;
    const h = 256;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(w, h);
    const data = img.data;

    // After PlaneGeometry.rotateX(-PI/2): canvas y=0 maps to -Z (headlight lamp!), canvas y=h maps to +Z (far road ahead!)
    for (let y = 0; y < h; y++) {
      const t = y / (h - 1); // 0 = at headlight lamp, 1 = far road ahead
      // Longitudinal falloff: crisp bright hotspot just ahead of lamp, smooth fade to 0 at tip
      const rampIn = Math.min(1, t / 0.06);
      const fadeOut = Math.pow(Math.max(0, 1 - t), 1.65);
      // Cone half-width expands smoothly from narrow lamp (0.10) to wide spread on asphalt (0.48)
      const halfWidth = 0.09 + t * 0.39;

      for (let x = 0; x < w; x++) {
        const u = (x + 0.5) / w - 0.5; // -0.5 .. +0.5
        const distNorm = Math.abs(u) / halfWidth;
        // Soft smoothstep lateral feathering -> ZERO harsh triangle edges!
        const lat = distNorm >= 1 ? 0 : Math.pow(1 - distNorm * distNorm, 2.0);
        const alpha = Math.min(1, rampIn * fadeOut * lat * 0.88);
        const idx = (y * w + x) * 4;
        data[idx] = 255;
        data[idx + 1] = 244;
        data[idx + 2] = 205;
        data[idx + 3] = Math.round(alpha * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    this.headlightBeamTex = tex;
    return tex;
  }

  /** Fast & Furious / NFS Underground style Flames or Lightning vector decal texture (Style Lv 3!) */
  private getRacingDecalTexture(accentHex: string, variant: 'flames' | 'lightning'): THREE.CanvasTexture {
    const key = `${variant}:${accentHex}`;
    const cached = this.decalTexCache.get(key);
    if (cached) return cached;

    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);

    if (variant === 'flames') {
      // Sleek twin street-racing flame tongues sweeping back from the nose!
      const grad = ctx.createLinearGradient(128, 20, 128, 240);
      grad.addColorStop(0, '#fff7cc');
      grad.addColorStop(0.35, accentHex);
      grad.addColorStop(1, 'rgba(255, 60, 20, 0.15)');
      ctx.fillStyle = grad;
      const drawFlameSide = (sign: number) => {
        ctx.beginPath();
        ctx.moveTo(128 + sign * 8, 22);
        ctx.quadraticCurveTo(128 + sign * 62, 56, 128 + sign * 42, 118);
        ctx.quadraticCurveTo(128 + sign * 78, 136, 128 + sign * 58, 212);
        ctx.quadraticCurveTo(128 + sign * 30, 162, 128 + sign * 18, 238);
        ctx.quadraticCurveTo(128 + sign * 6, 146, 128 + sign * 8, 22);
        ctx.closePath();
        ctx.fill();
      };
      drawFlameSide(-1);
      drawFlameSide(1);
    } else {
      // Aggressive twin cyberpunk lightning bolts + tribal racing stripes!
      ctx.fillStyle = accentHex;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      const drawBolt = (cx: number, flip: number) => {
        ctx.beginPath();
        ctx.moveTo(cx, 16);
        ctx.lineTo(cx + flip * 28, 92);
        ctx.lineTo(cx + flip * 6, 102);
        ctx.lineTo(cx + flip * 36, 182);
        ctx.lineTo(cx + flip * 10, 188);
        ctx.lineTo(cx + flip * 24, 244);
        ctx.lineTo(cx - flip * 10, 170);
        ctx.lineTo(cx + flip * 12, 164);
        ctx.lineTo(cx - flip * 16, 86);
        ctx.lineTo(cx + flip * 6, 78);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      };
      drawBolt(84, -1);
      drawBolt(172, 1);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.decalTexCache.set(key, tex);
    return tex;
  }

  /**
   * Converts a non-indexed BufferGeometry to position + normal + vertex color (linear RGB),
   * letting dozens of solid-color car/upgrade/wheel materials collapse into 1 single draw call!
   */
  private bakeGeometryWithVertexColor(
    srcGeo: THREE.BufferGeometry,
    matrix: THREE.Matrix4 | null,
    color: THREE.Color,
    hdrMultiplier = 1.0
  ): THREE.BufferGeometry {
    const g = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
    for (const attr of Object.keys(g.attributes)) {
      if (attr !== 'position' && attr !== 'normal') {
        g.deleteAttribute(attr);
      }
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (matrix) g.applyMatrix4(matrix);
    const count = g.attributes.position.count;
    const cols = new Float32Array(count * 3);
    const r = color.r * hdrMultiplier;
    const gr = color.g * hdrMultiplier;
    const b = color.b * hdrMultiplier;
    for (let i = 0; i < count; i++) {
      const o = i * 3;
      cols[o] = r;
      cols[o + 1] = gr;
      cols[o + 2] = b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return g;
  }

  /** Caches each modular wheel (Lv0..3) pre-merged into 1 single vertex-colored BufferGeometry (1 draw call per wheel!) */
  private getBakedWheelGeometry(partName: string, tpl: THREE.Object3D): THREE.BufferGeometry | null {
    const cached = this.bakedWheelCache.get(partName);
    if (cached) return cached;
    tpl.updateMatrixWorld(true);
    const rootInv = new THREE.Matrix4().copy(tpl.matrixWorld).invert();
    const geos: THREE.BufferGeometry[] = [];
    const tmpMat = new THREE.Matrix4();
    const tmpCol = new THREE.Color();

    tpl.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      tmpMat.multiplyMatrices(rootInv, mesh.matrixWorld);
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const mat = mats[0] as THREE.MeshStandardMaterial | undefined;
      if (mat && mat.color) {
        tmpCol.copy(mat.color);
      } else {
        tmpCol.setHex(0x222226);
      }
      // Slight subtle boost on racing orange/gold sidewall & lug accents
      const nm = mat?.name || '';
      const boost = nm.includes('Glow') || nm.includes('Orange') ? 1.35 : 1.0;
      geos.push(this.bakeGeometryWithVertexColor(mesh.geometry, tmpMat, tmpCol, boost));
    });

    if (geos.length === 0) return null;
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) return null;
    this.bakedWheelCache.set(partName, merged);
    return merged;
  }

  public async buildModularCar(racer: RacerState, isNightMode: boolean): Promise<AssembledModularCar | null> {
    const modelId = resolveCarModelId(racer);
    const [carTemplate, parts] = await Promise.all([
      this.loadCarTemplate(modelId),
      this.loadUpgradesKit(),
    ]);
    if (!carTemplate) return null;

    const upg = resolveVisualUpgrades(racer);
    const isTruck = modelId === 'muricoca';
    const isWagon = modelId === 'devil-berlinda';
    const root = new THREE.Group();
    root.name = `ModularCar_${modelId}_${racer.id}`;

    // Temporary assembly hierarchy to compute exact world-space socket transforms, then collapse into 3 ultra-fast meshes!
    const assemblyRoot = new THREE.Group();
    const carClone = carTemplate.clone(true);
    const worldScale = isTruck ? 1.04 : 1.14;
    carClone.scale.setScalar(worldScale);
    assemblyRoot.add(carClone);

    const primary = new THREE.Color(racer.driver.primaryColor);
    const accent = new THREE.Color(racer.driver.accentColor);
    const hasNeonCage = upg.style >= 2;
    const brakeMat = new THREE.MeshStandardMaterial({
      color: 0xff1e27,
      emissive: 0xff1e27,
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.1,
      toneMapped: false,
    });

    // Collect canonical Socket_* Empties directly from the cloned GLB!
    const sockets = new Map<string, THREE.Object3D>();
    carClone.traverse((node) => {
      const clean = node.name.replace(/\.\d{3,}$/, '');
      if (clean.startsWith('Socket_')) {
        sockets.set(clean, node);
      }
    });

    const snapPart = (socketName: string, partName: string, localOffset?: [number, number, number]): THREE.Object3D | null => {
      const sock = sockets.get(socketName);
      const tpl = parts.get(partName);
      if (!sock || !tpl) return null;
      const clone = tpl.clone(true);
      clone.position.set(localOffset ? localOffset[0] : 0, localOffset ? localOffset[1] : 0, localOffset ? localOffset[2] : 0);
      clone.rotation.set(0, 0, 0);
      clone.scale.set(1, 1, 1);
      sock.add(clone);
      return clone;
    };

    // 1. WHEELS (chassis Lv 0..3) — 1 single cached vertex-colored draw call per wheel!
    const wheelPart = `Upg_Wheel_Lv${upg.chassis}`;
    const wheelTpl = parts.get(wheelPart);
    const bakedWheelGeo = wheelTpl ? this.getBakedWheelGeometry(wheelPart, wheelTpl) : null;
    const frontWheelPivots: THREE.Object3D[] = [];
    const spinWheels: THREE.Object3D[] = [];
    assemblyRoot.updateMatrixWorld(true);

    if (bakedWheelGeo) {
      for (const wSock of ['Socket_Wheel_FL', 'Socket_Wheel_FR', 'Socket_Wheel_RL', 'Socket_Wheel_RR']) {
        const sock = sockets.get(wSock);
        if (!sock) continue;
        const steerPivot = new THREE.Group();
        steerPivot.position.copy(sock.position).multiplyScalar(worldScale);
        steerPivot.scale.copy(sock.scale).multiplyScalar(worldScale);
        const wheelMesh = new THREE.Mesh(bakedWheelGeo, this.sharedCarOpaqueMat);
        wheelMesh.castShadow = false;
        wheelMesh.receiveShadow = true;
        wheelMesh.userData.racerId = racer.id;
        steerPivot.add(wheelMesh);
        root.add(steerPivot);
        spinWheels.push(wheelMesh);
        if (wSock === 'Socket_Wheel_FL' || wSock === 'Socket_Wheel_FR') {
          frontWheelPivots.push(steerPivot);
        }
      }
    }

    // 2. MACHINE GUN (bullets Lv 0..3)
    snapPart('Socket_Gun', `Upg_Gun_Lv${upg.bullets}`);

    // 3. ENGINE HOOD & EXHAUSTS (engine Lv 0..3) + record exact FX emitter positions!
    snapPart('Socket_Engine_Hood', `Upg_Hood_Lv${upg.engine}`);
    const exhaustEmitters: THREE.Vector3[] = [];
    const registerEmitterFromSocket = (sockName: string, dy: number, dz: number) => {
      const sock = sockets.get(sockName);
      if (!sock) return;
      exhaustEmitters.push(
        new THREE.Vector3(
          sock.position.x * worldScale,
          (sock.position.y + dy) * worldScale,
          (sock.position.z + dz) * worldScale
        )
      );
    };

    if (isTruck) {
      if (upg.engine === 0) {
        snapPart('Socket_Exhaust_R', 'Upg_Exhaust_Truck_Lv1');
        registerEmitterFromSocket('Socket_Exhaust_R', 1.65, -0.1);
      } else if (upg.engine === 1) {
        snapPart('Socket_Exhaust_L', 'Upg_Exhaust_Truck_Lv1');
        snapPart('Socket_Exhaust_R', 'Upg_Exhaust_Truck_Lv1');
        registerEmitterFromSocket('Socket_Exhaust_L', 1.65, -0.1);
        registerEmitterFromSocket('Socket_Exhaust_R', 1.65, -0.1);
      } else if (upg.engine === 2) {
        snapPart('Socket_Exhaust_L', 'Upg_Exhaust_Truck_Lv2');
        snapPart('Socket_Exhaust_R', 'Upg_Exhaust_Truck_Lv2');
        registerEmitterFromSocket('Socket_Exhaust_L', 1.8, -0.12);
        registerEmitterFromSocket('Socket_Exhaust_R', 1.8, -0.12);
      } else {
        snapPart('Socket_Exhaust_L', 'Upg_Exhaust_Truck_Lv3');
        snapPart('Socket_Exhaust_R', 'Upg_Exhaust_Truck_Lv3');
        registerEmitterFromSocket('Socket_Exhaust_L', 1.92, -0.14);
        registerEmitterFromSocket('Socket_Exhaust_R', 1.92, -0.14);
      }
    } else {
      if (upg.engine === 0) {
        snapPart('Socket_Exhaust_Rear', 'Upg_Exhaust_Car_Lv0');
        registerEmitterFromSocket('Socket_Exhaust_Rear', 0.0, -0.25);
      } else if (upg.engine === 1) {
        snapPart('Socket_Exhaust_Rear', 'Upg_Exhaust_Car_Lv1');
        registerEmitterFromSocket('Socket_Exhaust_Rear', 0.0, -0.28);
      } else if (upg.engine === 2) {
        snapPart('Socket_Exhaust_L', 'Upg_Exhaust_Car_Lv2_L');
        snapPart('Socket_Exhaust_R', 'Upg_Exhaust_Car_Lv2_R');
        registerEmitterFromSocket('Socket_Exhaust_L', 0.0, -0.78);
        registerEmitterFromSocket('Socket_Exhaust_R', 0.0, -0.78);
      } else {
        snapPart('Socket_Exhaust_L', 'Upg_Exhaust_Car_Lv3_L');
        snapPart('Socket_Exhaust_R', 'Upg_Exhaust_Car_Lv3_R');
        registerEmitterFromSocket('Socket_Exhaust_L', 0.02, -0.84);
        registerEmitterFromSocket('Socket_Exhaust_R', 0.02, -0.84);
      }
    }

    // 4. ORDNANCE (mines & missiles Lv 0..3)
    snapPart('Socket_Ordnance', `Upg_Ordnance_Lv${upg.ordnance}`);

    // 5. ARMOR (front ram Lv 1..3 + hood/door/roof body spikes Lv 2..3!)
    if (upg.armor >= 1) {
      snapPart('Socket_Bumper_Front', `Upg_Armor_Lv${upg.armor}`);
    }
    if (upg.armor >= 2) {
      snapPart('Socket_Engine_Hood', 'Upg_BodySpikes_Hood');
      if (!isTruck) {
        snapPart('Socket_Exhaust_L', 'Upg_BodyArmor_Side_L');
        snapPart('Socket_Exhaust_R', 'Upg_BodyArmor_Side_R');
      }
    }
    if (upg.armor >= 3) {
      snapPart('Socket_Roof_Style', 'Upg_BodySpikes_Roof');
    }

    // 6. ERGONOMICS (cabin air/coolant pod Lv 1..3)
    if (upg.ergonomics >= 1) {
      snapPart('Socket_Ergonomics', `Upg_Ergo_Lv${upg.ergonomics}`);
    }

    // 7. STYLE WINGS & HOOD ANTENNA
    if (upg.style >= 1) {
      const wingPrefix = isTruck || isWagon ? 'Upg_Wing_Roof' : 'Upg_Wing_Trunk';
      snapPart('Socket_Wing', `${wingPrefix}_Lv${upg.style}`);
    }
    if (upg.style >= 2) {
      snapPart('Socket_Engine_Hood', 'Upg_Antenna_Hood', [0.62, 0.02, -0.42]);
    }

    // --- COLLAPSE ENTIRE CAR BODY + ALL STATIC UPGRADES INTO ONLY 3 ULTRA-FAST MESHES! ---
    // (1 Opaque Vertex-Colored Mesh + 1 Emissive HDR Vertex-Colored Mesh + 1 Dynamic Brake Taillight Mesh)
    assemblyRoot.updateMatrixWorld(true);
    const opaqueGeos: THREE.BufferGeometry[] = [];
    const emissiveGeos: THREE.BufferGeometry[] = [];
    const brakeGeos: THREE.BufferGeometry[] = [];
    const tmpCol = new THREE.Color();

    assemblyRoot.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial | undefined;
      const nm = mat?.name || '';

      if (nm.startsWith('Car_Taillight')) {
        brakeGeos.push(this.bakeGeometryWithVertexColor(mesh.geometry, mesh.matrixWorld, tmpCol.setHex(0xff1e27), 1.0));
        return;
      }
      if (nm.startsWith('Car_Headlight')) {
        emissiveGeos.push(
          this.bakeGeometryWithVertexColor(mesh.geometry, mesh.matrixWorld, tmpCol.setHex(0xfff4d4), isNightMode ? 2.4 : 1.5)
        );
        return;
      }
      if (nm.startsWith('Car_Neon_Accent') || (nm.startsWith('Car_Rollcage_Accent') && hasNeonCage)) {
        emissiveGeos.push(
          this.bakeGeometryWithVertexColor(mesh.geometry, mesh.matrixWorld, accent, isNightMode ? 2.1 : 1.45)
        );
        return;
      }
      if (nm.startsWith('Upg_Glow_Red') || nm.startsWith('Upg_Glow_Orange') || nm.startsWith('Upg_Nitro_Cyan')) {
        const baseC = mat?.color ? tmpCol.copy(mat.color) : tmpCol.setHex(0xff6600);
        emissiveGeos.push(this.bakeGeometryWithVertexColor(mesh.geometry, mesh.matrixWorld, baseC, isNightMode ? 2.0 : 1.4));
        return;
      }

      // Opaque PBR part -> tint Body Primary with team color, Rollcage steel when Lv 0-1, else material color!
      if (nm.startsWith('Car_Body_Primary')) {
        tmpCol.copy(primary);
      } else if (nm.startsWith('Car_Rollcage_Accent')) {
        tmpCol.setHex(0x3a3d45);
      } else if (mat && mat.color) {
        tmpCol.copy(mat.color);
      } else {
        tmpCol.setHex(0x6b7280);
      }
      opaqueGeos.push(this.bakeGeometryWithVertexColor(mesh.geometry, mesh.matrixWorld, tmpCol, 1.0));
    });

    if (opaqueGeos.length > 0) {
      const mergedOpaque = mergeGeometries(opaqueGeos, false);
      opaqueGeos.forEach((g) => g.dispose());
      if (mergedOpaque) {
        const m = new THREE.Mesh(mergedOpaque, this.sharedCarOpaqueMat);
        m.castShadow = true; // ONLY 1 shadow-casting draw call per car!
        m.receiveShadow = true;
        m.userData.racerId = racer.id;
        root.add(m);
      }
    }
    if (emissiveGeos.length > 0) {
      const mergedEmissive = mergeGeometries(emissiveGeos, false);
      emissiveGeos.forEach((g) => g.dispose());
      if (mergedEmissive) {
        const m = new THREE.Mesh(mergedEmissive, this.sharedCarEmissiveMat);
        m.castShadow = false;
        m.receiveShadow = false;
        m.userData.racerId = racer.id;
        root.add(m);
      }
    }
    if (brakeGeos.length > 0) {
      const mergedBrake = mergeGeometries(brakeGeos, false);
      brakeGeos.forEach((g) => g.dispose());
      if (mergedBrake) {
        const m = new THREE.Mesh(mergedBrake, brakeMat);
        m.castShadow = false;
        m.receiveShadow = false;
        m.userData.racerId = racer.id;
        root.add(m);
      }
    }

    // Underglow & Style Lv 3 Fast & Furious Decals
    let underglowMesh: THREE.Mesh | null = null;
    if (upg.style >= 1) {
      const ugGeo = new THREE.PlaneGeometry(isTruck ? 3.2 : 2.75, isTruck ? 5.9 : 5.2);
      ugGeo.rotateX(-Math.PI / 2);
      const ugMat = new THREE.MeshBasicMaterial({
        map: this.getUnderglowTexture(),
        color: accent,
        transparent: true,
        opacity: isNightMode ? (upg.style >= 2 ? 0.62 : 0.44) : 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      underglowMesh = new THREE.Mesh(ugGeo, ugMat);
      underglowMesh.position.y = 0.08;
      root.add(underglowMesh);
    }

    if (upg.style >= 3) {
      const hoodSock = sockets.get('Socket_Engine_Hood');
      if (hoodSock) {
        const variant = racer.gridSlot % 2 === 0 ? 'flames' : 'lightning';
        const decalTex = this.getRacingDecalTexture(racer.driver.accentColor, variant);
        const decalGeo = new THREE.PlaneGeometry(1.32 * worldScale, 1.15 * worldScale);
        decalGeo.rotateX(-Math.PI / 2);
        const decalMat = new THREE.MeshBasicMaterial({
          map: decalTex,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        });
        const decalMesh = new THREE.Mesh(decalGeo, decalMat);
        decalMesh.position.set(
          hoodSock.position.x * worldScale,
          (hoodSock.position.y + 0.025) * worldScale,
          (hoodSock.position.z + 0.05) * worldScale
        );
        root.add(decalMesh);
      }
    }

    // 8. HEADLIGHT ASPHALT CONES (merged into 1 single draw call per car, zero PointLights!)
    const headlightCones: THREE.Mesh[] = [];
    const coneGeos: THREE.BufferGeometry[] = [];
    for (const hlSock of ['Socket_Headlight_L', 'Socket_Headlight_R']) {
      const sock = sockets.get(hlSock);
      if (!sock) continue;
      const g = this.headlightBeamGeo.clone();
      g.translate(sock.position.x * worldScale, 0.11, sock.position.z * worldScale);
      coneGeos.push(g);
    }
    if (coneGeos.length > 0) {
      const mergedCones = mergeGeometries(coneGeos, false);
      coneGeos.forEach((g) => g.dispose());
      if (mergedCones) {
        const coneMat = new THREE.MeshBasicMaterial({
          map: this.getHeadlightBeamTexture(),
          color: 0xfff3d0,
          transparent: true,
          opacity: isNightMode ? 0.34 : 0.08,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const cone = new THREE.Mesh(mergedCones, coneMat);
        root.add(cone);
        headlightCones.push(cone);
      }
    }

    return {
      root,
      modelId,
      isTruck,
      brakeMat,
      frontWheelPivots,
      spinWheels,
      exhaustEmitters,
      underglowMesh,
      headlightCones,
    };
  }
}

export const carKitLoader = new CarKitLoader();
