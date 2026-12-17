import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type {
  CarArchetypeId,
  RaceState,
  RacerState,
  SkyMoodId,
  TrackBillboard,
  TrackDefinition,
  TrackProp,
  WreckState,
} from '../sim/types';
import { SKY_MOOD_PRESETS } from '../sim/tracks';
import { modelLibrary } from './ModelLibrary';
import { createParisHaussmannBlock, type ParisBlockVariant } from './assets/ParisHaussmannBlock';
import {
  createArcDeTriomphe,
  createEiffelRig,
  createSeineRiverSegment,
  createUrbanFirePit,
} from './assets/ParisLandmarks';
import { buildParisNeonRuinsScenery } from './assets/ParisNeonRuinsBuilder';
import { parisKitLoader } from './assets/ParisKitLoader';
import { carKitLoader, type AssembledModularCar } from './assets/CarKitLoader';

interface CarVisual {
  group: THREE.Group;
  brakeMat: THREE.MeshStandardMaterial;
  frontWheelL: THREE.Group;
  frontWheelR: THREE.Group;
  modular?: AssembledModularCar | null;
  labelSprite: THREE.Sprite;
  labelCanvas: HTMLCanvasElement;
  labelCtx: CanvasRenderingContext2D;
  labelTex: THREE.CanvasTexture;
  lastLabelKey: string;
}

type ParticlePoolKind = 'smoke' | 'fire' | 'spark' | 'debris';

interface Particle {
  pool: ParticlePoolKind;
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  gravity: number;
  drag: number;
  bounce: boolean;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
  startColor: THREE.Color;
  endColor: THREE.Color | null;
}

interface SpawnParticleOptions {
  kind?: 'puff' | 'spark' | 'debris';
  gravity?: number;
  drag?: number;
  bounce?: boolean;
  hdr?: boolean;
  endColorHex?: number;
  opacity?: number;
}

const PARIS_MAX_RENDER_PIXELS = 1_650_000;
const MAX_SMOKE_INST = 150;
const MAX_FIRE_INST = 90;
const MAX_SPARK_INST = 90;
const MAX_DEBRIS_INST = 50;
const MAX_SKID_INST = 280;
const MAX_BULLET_INST = 140;

export class RaceScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private trackGroup = new THREE.Group();
  private dynamicGroup = new THREE.Group();
  private fxGroup = new THREE.Group();
  private groundMesh!: THREE.Mesh;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private coreGlowLight!: THREE.PointLight;
  private envCache = new Map<SkyMoodId, THREE.WebGLRenderTarget>();
  private currentSkyMood: SkyMoodId = 'golden_sunset';
  private sunOffset = new THREE.Vector3(170, 260, 140);
  private useFocusedShadow = false;
  private lastShadowSnapX = NaN;
  private lastShadowSnapZ = NaN;
  private lastRenderTs = 0;
  private smoothedFps = 60;
  private lastFrameCalls = 0;
  private lastFrameTriangles = 0;
  private raceShadowFrame = 0;
  private inLiveRace = false;

  private carVisuals = new Map<string, CarVisual>();
  private mineMeshes = new Map<number, { group: THREE.Group; ledMat: THREE.MeshBasicMaterial }>();
  private wreckMeshes = new Map<number, THREE.Group>();
  private projectileMeshes = new Map<number, THREE.Group>();
  private seenBulletIds = new Set<number>();
  private seenHitBurstIds = new Set<number>();
  private dropMeshes = new Map<number, { group: THREE.Group; beam: THREE.Mesh; pod: THREE.Mesh }>();
  private burstMeshes = new Map<number, { mesh: THREE.Mesh; ring: THREE.Mesh }>();
  private particles: Particle[] = [];

  // Batched GPU InstancedMesh pools (6 draw calls total for ALL particles, bullets & skidmarks, ZERO GC!)
  private smokeInst!: THREE.InstancedMesh;
  private fireInst!: THREE.InstancedMesh;
  private sparkInst!: THREE.InstancedMesh;
  private debrisInst!: THREE.InstancedMesh;
  private skidInst!: THREE.InstancedMesh;
  private bulletInst!: THREE.InstancedMesh;
  private fxDummy = new THREE.Object3D();
  private fxColor = new THREE.Color();

  private focusRing: THREE.Mesh;
  private lockReticle: THREE.Group;

  // Shared geometries & materials for rock-solid 60 FPS even with heavy tracer fire & explosions at 24 cars
  private particleGeo = new THREE.IcosahedronGeometry(0.56, 0);
  private sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.78);
  private debrisGeo = new THREE.BoxGeometry(0.46, 0.16, 0.56);
  private bulletGeo = new THREE.BoxGeometry(0.16, 0.16, 3.2);
  private bulletMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xffe066).multiplyScalar(2.4),
    toneMapped: false,
  });
  private burstCoreGeo = new THREE.IcosahedronGeometry(1, 1);
  private burstRingGeo = (() => {
    const g = new THREE.RingGeometry(0.92, 1.0, 28);
    g.rotateX(-Math.PI / 2);
    return g;
  })();
  private mineBodyGeo = new THREE.CylinderGeometry(0.9, 1.1, 0.32, 10);
  private mineBodyMat = new THREE.MeshStandardMaterial({ color: 0x27272a, metalness: 0.7, roughness: 0.4 });
  private mineLedGeo = new THREE.SphereGeometry(0.32, 8, 8);
  private missileBodyGeo = (() => {
    const g = new THREE.CylinderGeometry(0.24, 0.28, 2.2, 8);
    g.rotateX(Math.PI / 2);
    return g;
  })();
  private missileBodyMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.6, roughness: 0.3 });
  private missileTipGeo = (() => {
    const g = new THREE.ConeGeometry(0.26, 0.7, 8);
    g.rotateX(Math.PI / 2);
    return g;
  })();
  private missileFlameGeo = new THREE.SphereGeometry(0.48, 8, 8);
  private missileFlameMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xffb833).multiplyScalar(2.6),
    toneMapped: false,
  });
  private skidGeo = new THREE.PlaneGeometry(0.42, 1.55);
  private skidMat = new THREE.MeshBasicMaterial({
    color: 0x09090b,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });

  // Camera state (Isometric perspective with tight FOV)
  private camTarget = new THREE.Vector3(0, 0, 0);
  private desiredTarget = new THREE.Vector3(0, 0, 0);
  private zoomDist = 195;
  private desiredZoom = 195;
  private followRacerId: string | null = null;
  private shakeIntensity = 0;
  private showLabels = true;

  // Pointer interaction
  private isDragging = false;
  private dragMoved = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private raycaster = new THREE.Raycaster();
  private onSelectRacer?: (racerId: string) => void;
  private onDetachCamera?: () => void;

  private smokeAccumulator = 0;
  private previewElapsed = 0;
  private useParisKit = false;
  private chimneyPositions: THREE.Vector3[] = [];
  private rotatingDishes: THREE.Object3D[] = [];
  private cheeringCrowds: Array<{ obj: THREE.Object3D; baseY: number; phase: number }> = [];
  private searchlights: Array<{ obj: THREE.Object3D; phase: number }> = [];
  private firePits: Array<{ light: THREE.PointLight; core: THREE.Mesh; baseIntensity: number; phase: number }> = [];
  private waterUpdaters: Array<(elapsed: number) => void> = [];
  private textureLoader = new THREE.TextureLoader();
  private tiledTextureCache = new Map<string, THREE.Texture>();
  private cachedTextureSet = new Set<THREE.Texture>();
  private softBrushAlphaTex: THREE.CanvasTexture | null = null;
  private loadVersion = 0;
  private disposed = false;

  constructor(container: HTMLElement, onSelectRacer?: (racerId: string) => void, onDetachCamera?: () => void) {
    this.onDetachCamera = onDetachCamera;
    this.container = container;
    this.onSelectRacer = onSelectRacer;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0c12);
    this.scene.fog = new THREE.FogExp2(0x0b0c12, 0.00115);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(30, w / h, 5, 2000);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    container.appendChild(this.renderer.domElement);

    this.setupPostProcessing(w, h);
    this.setRenderSize(w, h);
    this.setupLighting();
    this.ensureSkyMoodEnvironment('golden_sunset');
    this.setupGround();

    this.scene.add(this.trackGroup);
    this.scene.add(this.dynamicGroup);
    this.scene.add(this.fxGroup);

    // Focus highlight ring under selected/Camarote car
    const ringGeo = new THREE.RingGeometry(2.8, 3.45, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.focusRing = new THREE.Mesh(ringGeo, ringMat);
    this.focusRing.position.y = 0.16;
    this.focusRing.visible = false;
    this.fxGroup.add(this.focusRing);

    // 3D targeting reticle on locked enemy
    this.lockReticle = this.createLockReticle();
    this.lockReticle.visible = false;
    this.fxGroup.add(this.lockReticle);

    this.setupInstancedFxPools();

    this.bindEvents();
    this.updateCameraTransform(1);
  }

  private setupInstancedFxPools(): void {
    const makePool = (geo: THREE.BufferGeometry, mat: THREE.Material, maxCount: number): THREE.InstancedMesh => {
      const inst = new THREE.InstancedMesh(geo, mat, maxCount);
      inst.count = 0;
      inst.frustumCulled = false;
      inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // Pre-allocate instanceColor buffer cleanly
      const white = new THREE.Color(0xffffff);
      for (let i = 0; i < maxCount; i++) inst.setColorAt(i, white);
      if (inst.instanceColor) inst.instanceColor.setUsage(THREE.DynamicDrawUsage);
      this.fxGroup.add(inst);
      return inst;
    };

    this.smokeInst = makePool(
      this.particleGeo,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false }),
      MAX_SMOKE_INST
    );
    this.fireInst = makePool(
      this.particleGeo,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }),
      MAX_FIRE_INST
    );
    this.sparkInst = makePool(
      this.sparkGeo,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.96, depthWrite: false, toneMapped: false }),
      MAX_SPARK_INST
    );
    this.debrisInst = makePool(
      this.debrisGeo,
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      MAX_DEBRIS_INST
    );

    const skidFlatGeo = this.skidGeo.clone();
    skidFlatGeo.rotateX(-Math.PI / 2);
    this.skidInst = new THREE.InstancedMesh(skidFlatGeo, this.skidMat, MAX_SKID_INST);
    this.skidInst.count = 0;
    this.skidInst.frustumCulled = false;
    this.skidInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.fxGroup.add(this.skidInst);

    this.bulletInst = new THREE.InstancedMesh(this.bulletGeo, this.bulletMat, MAX_BULLET_INST);
    this.bulletInst.count = 0;
    this.bulletInst.frustumCulled = false;
    this.bulletInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.fxGroup.add(this.bulletInst);
  }

  private setupPostProcessing(width: number, height: number): void {
    try {
      const rt = new THREE.WebGLRenderTarget(Math.max(1, width), Math.max(1, height), {
        type: THREE.HalfFloatType,
        samples: 2,
      });
      const composer = new EffectComposer(this.renderer, rt);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(width * 0.35)), Math.max(1, Math.floor(height * 0.35))),
        0.28, // Subtle warm cinematic glow on HDR emissives only
        0.42,
        1.08 // Strict HDR threshold: zero blur on stone, asphalt or grass!
      );
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;
    } catch {
      this.composer = null;
      this.bloomPass = null;
    }
  }

  private ensureSkyMoodEnvironment(mood: SkyMoodId): THREE.Texture | null {
    const cached = this.envCache.get(mood);
    if (cached) return cached.texture;
    const preset = SKY_MOOD_PRESETS[mood] ?? SKY_MOOD_PRESETS.golden_sunset;
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const skyGeo = new THREE.SphereGeometry(50, 24, 16);
      const skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          topColor: { value: new THREE.Color(preset.envTop) },
          horizonColor: { value: new THREE.Color(preset.envHorizon) },
          groundColor: { value: new THREE.Color(preset.envGround) },
        },
        vertexShader: `
          varying vec3 vPos;
          void main() {
            vPos = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 topColor;
          uniform vec3 horizonColor;
          uniform vec3 groundColor;
          varying vec3 vPos;
          void main() {
            float y = vPos.y;
            vec3 col = y >= 0.0
              ? mix(horizonColor, topColor, pow(clamp(y, 0.0, 1.0), 0.55))
              : mix(horizonColor * 0.72, groundColor, pow(clamp(-y, 0.0, 1.0), 0.45));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      envScene.add(new THREE.Mesh(skyGeo, skyMat));
      const [sx, sy, sz] = preset.sunOffset;
      const sunDir = new THREE.Vector3(sx, sy, sz).normalize().multiplyScalar(38);
      const sunDisc = new THREE.Mesh(
        new THREE.SphereGeometry(4.5, 12, 12),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(preset.envSun).multiplyScalar(4.0) })
      );
      sunDisc.position.copy(sunDir);
      envScene.add(sunDisc);

      const rt = pmrem.fromScene(envScene, 0.04);
      this.envCache.set(mood, rt);
      this.scene.environment = rt.texture;
      this.scene.environmentIntensity = preset.envIntensity;

      skyGeo.dispose();
      skyMat.dispose();
      (sunDisc.geometry as THREE.BufferGeometry).dispose();
      (sunDisc.material as THREE.Material).dispose();
      pmrem.dispose();
      return rt.texture;
    } catch {
      return null;
    }
  }

  public setSkyMood(mood: SkyMoodId): void {
    this.currentSkyMood = mood;
    if (!this.useParisKit) return;
    const preset = SKY_MOOD_PRESETS[mood] ?? SKY_MOOD_PRESETS.golden_sunset;

    this.scene.background = new THREE.Color(preset.skyColor);
    this.scene.fog = new THREE.FogExp2(preset.fogColor, preset.fogDensity);
    const envTex = this.ensureSkyMoodEnvironment(mood);
    if (envTex) this.scene.environment = envTex;
    this.scene.environmentIntensity = preset.envIntensity;

    this.sunOffset.set(preset.sunOffset[0], preset.sunOffset[1], preset.sunOffset[2]);
    this.sunLight.color.set(preset.sunColor);
    this.sunLight.intensity = preset.sunIntensity;
    this.hemiLight.color.set(preset.hemiSky);
    this.hemiLight.groundColor.set(preset.hemiGround);
    this.hemiLight.intensity = preset.hemiIntensity;
    this.rimLight.color.set(preset.rimColor);
    this.rimLight.intensity = preset.rimIntensity;
    this.coreGlowLight.intensity = 0;

    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = preset.exposure;
    if (this.bloomPass) {
      this.bloomPass.strength = preset.bloomStrength;
      this.bloomPass.threshold = preset.bloomThreshold;
    }

    const groundMat = this.groundMesh.material as THREE.MeshStandardMaterial;
    if (groundMat && !groundMat.map) {
      groundMat.color.set(preset.groundTint);
      groundMat.needsUpdate = true;
    }

    this.applyTrackEmissiveMood(preset);
    this.lastShadowSnapX = NaN;
    this.lastShadowSnapZ = NaN;
    this.renderer.shadowMap.needsUpdate = true;
  }

  private applyTrackEmissiveMood(preset = SKY_MOOD_PRESETS[this.currentSkyMood] ?? SKY_MOOD_PRESETS.golden_sunset): void {
    const visited = new Set<THREE.Material>();
    this.trackGroup.traverse((obj) => {
      if (obj.name === 'ParisCityLightPools' && (obj as THREE.Mesh).material) {
        const mat = (obj as THREE.Mesh).material as THREE.MeshBasicMaterial;
        mat.opacity = preset.lightPoolOpacity;
        mat.needsUpdate = true;
        return;
      }
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m || visited.has(m)) continue;
        visited.add(m);
        if (m.userData?.isSearchlightBeam) {
          (m as THREE.MeshBasicMaterial).opacity = preset.searchlightOpacity;
          m.needsUpdate = true;
          continue;
        }
        const std = m as THREE.MeshStandardMaterial;
        if (!std.isMeshStandardMaterial) continue;
        const em = std.emissive;
        if (em && em.r + em.g + em.b > 0.02) {
          if (typeof std.userData.baseEmissiveIntensity !== 'number') {
            std.userData.baseEmissiveIntensity = std.emissiveIntensity ?? 1.0;
          }
          std.emissiveIntensity = std.userData.baseEmissiveIntensity * preset.emissiveBoost;
          std.needsUpdate = true;
        }
      }
    });
  }

  public getPerfStats(): {
    fps: number;
    calls: number;
    triangles: number;
    geometries: number;
    textures: number;
    pixelRatio: number;
    width: number;
    height: number;
  } {
    const size = new THREE.Vector2();
    this.renderer.getDrawingBufferSize(size);
    return {
      fps: Math.round(this.smoothedFps),
      calls: this.lastFrameCalls,
      triangles: this.lastFrameTriangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      pixelRatio: Math.round(this.renderer.getPixelRatio() * 100) / 100,
      width: Math.round(size.x),
      height: Math.round(size.y),
    };
  }

  private renderFrame(): void {
    const now = performance.now();
    if (this.lastRenderTs > 0) {
      const frameMs = now - this.lastRenderTs;
      if (frameMs > 0.5 && frameMs < 1000) {
        const instFps = 1000 / frameMs;
        this.smoothedFps = this.smoothedFps * 0.88 + instFps * 0.12;
      }
    }
    this.lastRenderTs = now;

    this.renderer.info.autoReset = false;
    this.renderer.info.reset();
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.lastFrameCalls = this.renderer.info.render.calls;
    this.lastFrameTriangles = this.renderer.info.render.triangles;
  }

  private setupLighting(): void {
    this.hemiLight = new THREE.HemisphereLight(0x88a8e6, 0x2e1f18, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffdfb8, 1.55);
    this.sunLight.position.set(170, 260, 140);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    const d = 260;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 40;
    this.sunLight.shadow.camera.far = 700;
    this.sunLight.shadow.bias = -0.00024;
    this.sunLight.shadow.normalBias = 0.026;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x4c7eff, 0.55);
    this.rimLight.position.set(-180, 140, -160);
    this.scene.add(this.rimLight);

    this.coreGlowLight = new THREE.PointLight(0xff5500, 90, 150, 1.4);
    this.coreGlowLight.position.set(-16, 26, -18);
    this.scene.add(this.coreGlowLight);
  }

  private setupGround(): void {
    const tex = this.createIndustrialGroundTexture('#18161a');
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(18, 18);

    const geo = new THREE.PlaneGeometry(1100, 1100);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.94,
      metalness: 0.08,
    });
    this.groundMesh = new THREE.Mesh(geo, mat);
    this.groundMesh.receiveShadow = true;
    this.groundMesh.position.y = -0.05;
    this.scene.add(this.groundMesh);
  }

  private createLockReticle(): THREE.Group {
    const group = new THREE.Group();
    const outerGeo = new THREE.RingGeometry(3.2, 3.65, 24);
    outerGeo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff2a3c,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(outerGeo, mat);
    ring.position.y = 0.22;
    group.add(ring);

    const barGeo = new THREE.BoxGeometry(0.45, 0.08, 1.7);
    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(barGeo, mat);
      const angle = (i * Math.PI) / 2;
      bar.position.set(Math.sin(angle) * 3.8, 0.25, Math.cos(angle) * 3.8);
      bar.rotation.y = angle;
      group.add(bar);
    }
    return group;
  }

  public loadTrack(track: TrackDefinition): void {
    this.loadVersion += 1;
    const currentVersion = this.loadVersion;
    const isCurrentTrack = () => !this.disposed && this.loadVersion === currentVersion;
    const useParisKit = Boolean(track.useParisKit);
    if (this.useParisKit !== useParisKit) {
      this.useParisKit = useParisKit;
      this.resize();
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.clearGroup(this.trackGroup);
    this.chimneyPositions = [];
    this.rotatingDishes = [];
    this.cheeringCrowds = [];
    this.searchlights = [];
    this.firePits = [];
    this.waterUpdaters = [];
    // Pre-fetch optional models/manifest.json + modular 3D car kit asynchronously!
    void modelLibrary.loadManifest();
    carKitLoader.preloadAll();

    // Apply per-circuit atmosphere, lighting & ground palette
    const theme = track.theme;
    this.scene.background = new THREE.Color(theme.skyColor);
    this.scene.fog = new THREE.FogExp2(theme.fogColor, theme.fogDensity);
    this.hemiLight.color.set(theme.hemiSkyColor);
    this.hemiLight.groundColor.set(theme.hemiGroundColor);
    this.sunLight.color.set(theme.sunColor);
    this.coreGlowLight.color.set(theme.accentGlowColor);

    if (track.useParisKit) {
      // Blender AgX Diorama Look driven by active SkyMood preset (instant live switching!)
      this.useFocusedShadow = true;
      const d = 135;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.updateProjectionMatrix();
      this.setSkyMood(track.skyMood ?? 'golden_sunset');
    } else {
      this.useFocusedShadow = false;
      this.sunOffset.set(170, 260, 140);
      this.sunLight.position.copy(this.sunOffset);
      this.sunLight.target.position.set(0, 0, 0);
      this.sunLight.intensity = 1.55;
      this.hemiLight.intensity = 1.05;
      this.rimLight.intensity = 0.55;
      this.coreGlowLight.intensity = 90;
      this.scene.environmentIntensity = 0.18;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.12;
      if (this.bloomPass) {
        this.bloomPass.strength = 0.22;
        this.bloomPass.threshold = 1.12;
      }
      const d = 260;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.updateProjectionMatrix();
    }

    const groundMat = this.groundMesh.material as THREE.MeshStandardMaterial;
    if (groundMat.map && !this.cachedTextureSet.has(groundMat.map)) {
      groundMat.map.dispose();
    }
    if (track.useParisKit) {
      // Clean solid matte base ground tinted by active sky mood (zero PlayStation-1 tile repetition!
      // User brushes feathered textured patches on top only where desired!)
      const activeMood = SKY_MOOD_PRESETS[this.currentSkyMood] ?? SKY_MOOD_PRESETS.golden_sunset;
      groundMat.map = null;
      groundMat.color.set(activeMood.groundTint);
      groundMat.roughness = 0.94;
      groundMat.metalness = 0.02;
    } else if (track.groundPaint && track.groundPaint.length > 0) {
      const paintedTex = this.createPaintedGroundTexture(theme.groundBase, track.groundPaint);
      paintedTex.wrapS = THREE.ClampToEdgeWrapping;
      paintedTex.wrapT = THREE.ClampToEdgeWrapping;
      paintedTex.repeat.set(1, 1);
      groundMat.map = paintedTex;
      groundMat.color.set('#ffffff');
      groundMat.roughness = 0.94;
      groundMat.metalness = 0.08;
    } else {
      const groundTex = this.createIndustrialGroundTexture(theme.groundBase);
      groundTex.wrapS = THREE.RepeatWrapping;
      groundTex.wrapT = THREE.RepeatWrapping;
      groundTex.repeat.set(18, 18);
      groundMat.map = groundTex;
      groundMat.color.set('#ffffff');
      groundMat.roughness = 0.94;
      groundMat.metalness = 0.08;
    }
    groundMat.needsUpdate = true;

    // For Paris Kit: render painted terrain regions as crisp tiled 3D InstancedMesh plates + real 3D raised stone curbs!
    if (track.useParisKit && track.groundPaint && track.groundPaint.length > 0) {
      this.buildPaintedTerrainPlates(track);
    }

    const samples = track.samples;
    const halfRoad = track.trackWidth * 0.5;
    const halfShoulder = halfRoad + track.shoulderWidth;

    // 1. Runoff shoulder ribbon (stylized pale racing sand/gravel trap for Paris!)
    const shoulderTex = track.useParisKit
      ? this.loadTiledTexture('./textures/paris/paris_sand_gravel.jpg', 1, 1)
      : this.createDirtTexture(theme.dirtBase);
    const shoulderMesh = this.buildRibbonMesh(
      samples,
      -halfShoulder,
      halfShoulder,
      0.025,
      shoulderTex,
      track.useParisKit ? 0.94 : 0.96,
      0.03,
      track.useParisKit ? 0.30 : 0.45,
      track.useParisKit ? '#f2e4c9' : '#ffffff'
    );
    shoulderMesh.receiveShadow = true;
    this.trackGroup.add(shoulderMesh);

    // 2. Main weathered asphalt ribbon
    const asphaltTex = track.useParisKit
      ? this.loadTiledTexture('./textures/paris/paris_track_asphalt.jpg', 1, 1)
      : this.createAsphaltTexture(theme.asphaltBase);
    const asphaltMesh = this.buildRibbonMesh(
      samples,
      -halfRoad,
      halfRoad,
      0.06,
      asphaltTex,
      track.useParisKit ? 0.86 : 0.84,
      track.useParisKit ? 0.06 : 0.08,
      track.useParisKit ? 0.24 : 0.45,
      track.useParisKit ? '#e2dde4' : '#ffffff'
    );
    asphaltMesh.receiveShadow = true;
    this.trackGroup.add(asphaltMesh);

    // 3. Curbs / Zebras along corners
    this.buildCornerCurbs(samples, halfRoad, theme.curbPrimary, theme.curbSecondary);

    // 4. Concrete barriers along inner & outer boundary lines (anti-pinch safe offset!)
    if (track.useParisKit) {
      // Exact guide look: low chunky precast concrete Jersey barriers (1.28m) with subtle hot-pink LED cap ONLY on corners!
      const wallMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(theme.wallColor),
        roughness: 0.9,
        metalness: 0.06,
      });
      const straightCapMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#bab0a6'),
        roughness: 0.88,
        metalness: 0.05,
      });
      const cornerLedCapMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(theme.wallCapColor),
        emissive: new THREE.Color(theme.wallCapColor),
        emissiveIntensity: 1.45,
        roughness: 0.3,
        metalness: 0.1,
        toneMapped: false,
      });
      this.buildWallExtrusion(samples, -halfShoulder - 0.5, 1.28, 0.95, wallMat, straightCapMat, cornerLedCapMat);
      this.buildWallExtrusion(samples, halfShoulder + 0.5, 1.28, 0.95, wallMat, straightCapMat, cornerLedCapMat);
    } else {
      const wallMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(theme.wallColor),
        roughness: 0.9,
        metalness: 0.15,
      });
      const isNightLed = theme.skyColor.toLowerCase() === '#05060d' || theme.wallCapColor.toLowerCase() === '#ff1e56';
      const capTex = this.createHazardCapTexture(theme.wallCapColor);
      capTex.wrapS = THREE.RepeatWrapping;
      capTex.wrapT = THREE.RepeatWrapping;
      const capMat = new THREE.MeshStandardMaterial({
        map: capTex,
        roughness: isNightLed ? 0.35 : 0.58,
        metalness: 0.22,
        emissive: isNightLed ? new THREE.Color(theme.wallCapColor) : new THREE.Color(0x000000),
        emissiveIntensity: isNightLed ? 0.85 : 0,
      });
      this.buildWallExtrusion(samples, -halfShoulder - 0.55, 2.2, 1.0, wallMat, capMat);
      this.buildWallExtrusion(samples, halfShoulder + 0.55, 2.2, 1.0, wallMat, capMat);
    }

    // 5. Start / Finish checkered strip + industrial gantry
    this.buildStartFinishGantry(track);

    // 6. Oil puddles
    const oilTex = this.createOilTexture();
    const oilMat = new THREE.MeshStandardMaterial({
      map: oilTex,
      transparent: true,
      roughness: 0.16,
      metalness: 0.78,
      depthWrite: false,
    });
    for (const oil of track.oilSpots) {
      const geo = new THREE.CircleGeometry(oil.radius, 24);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, oilMat);
      mesh.position.set(oil.x, 0.1, oil.z);
      this.trackGroup.add(mesh);
    }

    // 7. Neon billboards
    for (const bb of track.billboards) {
      this.trackGroup.add(this.buildBillboard(bb));
    }

    // 8. Industrial ruins, central cooling tower, chimneys, floodlights
    this.buildProps(track);

    // 9. Optional Paris Neon Ruins scenery
    if (track.useParisKit) {
      const kitGroup = new THREE.Group();
      kitGroup.name = 'ParisNeonRuinsKit';
      this.trackGroup.add(kitGroup);
      void buildParisNeonRuinsScenery(
        track,
        kitGroup,
        () => !isCurrentTrack(),
        (obj, phase) => this.searchlights.push({ obj, phase })
      ).then(() => {
        if (isCurrentTrack()) {
          this.applyTrackEmissiveMood();
          this.renderer.shadowMap.needsUpdate = true;
        }
      });
    } else {
      // Non-Paris circuits keep standard theme lighting
    }
    if (track.useParisKit) {
      this.applyTrackEmissiveMood();
    }
  }

  /**
   * Anti-pinch / anti-folding offset polyline generator for tight hairpins!
   * Prevents ribbon triangles & inner concrete walls from crossing the center of curvature
   * ("empipinando") when |offset * curvature| approaches or exceeds 1.0.
   */
  private computeSafeOffsetLoop(
    samples: TrackDefinition['samples'],
    offset: number
  ): Array<{ x: number; z: number }> {
    const n = samples.length;
    const effOffsets = new Array<number>(n);

    // 1. Clamp inner offset smoothly when curvature radius is tighter than offset
    for (let i = 0; i < n; i++) {
      const k = samples[i].curvature;
      const prod = offset * k;
      if (prod > 0.66) {
        effOffsets[i] = Math.sign(offset) * Math.min(Math.abs(offset), 0.66 / Math.max(1e-5, Math.abs(k)));
      } else {
        effOffsets[i] = offset;
      }
    }

    // 2. Smooth offset transition across neighboring slices (zero abrupt kinks!)
    for (let pass = 0; pass < 4; pass++) {
      const next = new Array<number>(n);
      for (let i = 0; i < n; i++) {
        const a = effOffsets[(i - 1 + n) % n];
        const b = effOffsets[i];
        const c = effOffsets[(i + 1) % n];
        next[i] = a * 0.25 + b * 0.5 + c * 0.25;
      }
      for (let i = 0; i < n; i++) effOffsets[i] = next[i];
    }

    const pts = samples.map((sm, i) => ({
      x: sm.x + sm.rx * effOffsets[i],
      z: sm.z + sm.rz * effOffsets[i],
    }));

    // 3. Unravel any residual backward-folded segment along tight inner hairpins
    for (let pass = 0; pass < 6; pass++) {
      let anyFolded = false;
      for (let i = 0; i < n; i++) {
        const cur = pts[i];
        const nxt = pts[(i + 1) % n];
        const sm = samples[i];
        const fwdDot = (nxt.x - cur.x) * sm.tx + (nxt.z - cur.z) * sm.tz;
        if (fwdDot < 0.05) {
          anyFolded = true;
          const prev = pts[(i - 1 + n) % n];
          const nxt2 = pts[(i + 2) % n];
          cur.x = prev.x * 0.45 + cur.x * 0.1 + nxt2.x * 0.45;
          cur.z = prev.z * 0.45 + cur.z * 0.1 + nxt2.z * 0.45;
        }
      }
      if (!anyFolded) break;
    }

    return pts;
  }

  private buildRibbonMesh(
    samples: TrackDefinition['samples'],
    leftOffset: number,
    rightOffset: number,
    y: number,
    texture: THREE.Texture,
    roughness: number,
    metalness: number,
    vScale = 0.45,
    tintColor = '#ffffff'
  ): THREE.Mesh {
    const n = samples.length;
    const leftLoop = this.computeSafeOffsetLoop(samples, leftOffset);
    const rightLoop = this.computeSafeOffsetLoop(samples, rightOffset);
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= n; i++) {
      const lp = leftLoop[i % n];
      const rp = rightLoop[i % n];

      positions.push(lp.x, y, lp.z, rp.x, y, rp.z);
      normals.push(0, 1, 0, 0, 1, 0);
      const vCoord = i * vScale;
      uvs.push(0, vCoord, 1, vCoord);

      if (i < n) {
        const base = i * 2;
        indices.push(base, base + 1, base + 2);
        indices.push(base + 1, base + 3, base + 2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);

    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      color: new THREE.Color(tintColor),
      roughness,
      metalness,
      side: THREE.DoubleSide,
    });
    return new THREE.Mesh(geo, mat);
  }

  private loadTiledTexture(url: string, repeatX: number, repeatY: number): THREE.Texture {
    const key = `${url}|${repeatX}x${repeatY}`;
    const existing = this.tiledTextureCache.get(key);
    if (existing) return existing;

    const tex = this.textureLoader.load(url, () => {
      if (!this.disposed) this.renderer.shadowMap.needsUpdate = true;
    });
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.tiledTextureCache.set(key, tex);
    this.cachedTextureSet.add(tex);
    return tex;
  }

  private getSoftBrushAlphaTexture(): THREE.CanvasTexture {
    if (this.softBrushAlphaTex) return this.softBrushAlphaTex;
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    const half = size * 0.5;
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (x + 0.5 - half) / half;
        const dy = (y + 0.5 - half) / half;
        const dist = Math.hypot(dx, dy);
        // Smooth feathered radial falloff: solid core inside 34% radius, soft transparent smoke edge to 100%!
        const t = Math.max(0, Math.min(1, (dist - 0.34) / 0.64));
        const alpha = 1 - t * t * (3 - 2 * t);
        const v = Math.round(alpha * 255);
        const idx = (y * size + x) * 4;
        data[idx] = v;
        data[idx + 1] = v;
        data[idx + 2] = v;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.channel = 1; // Sample from geometry uv1 [0..1] while map samples world-space uv0!
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    this.softBrushAlphaTex = tex;
    this.cachedTextureSet.add(tex);
    return tex;
  }

  /**
   * Soft feathered transparent texture brushes over the clean solid-color base ground!
   * Uses world-space UV0 (zero seams between strokes) + radial alphaMap UV1 (smoky transparent edge).
   * Keeps rendering flat & clean: 1 solid base ground + 1 feathered brush layer on top, below track ribbons!
   */
  private buildPaintedTerrainPlates(track: TrackDefinition): void {
    const strokes = track.groundPaint;
    if (!strokes || strokes.length === 0) return;

    const alphaTex = this.getSoftBrushAlphaTexture();
    const tileScale = 16;

    const softMatCache = new Map<string, THREE.MeshStandardMaterial>();
    const getSoftMaterial = (matId: string): THREE.MeshStandardMaterial => {
      const cached = softMatCache.get(matId);
      if (cached) return cached;

      let map: THREE.Texture | null = null;
      let color = '#ffffff';
      let roughness = 0.92;
      let metalness = 0.03;

      switch (matId) {
        case 'grass':
          map = this.loadTiledTexture('./textures/paris/paris_dry_grass.jpg', 1, 1);
          color = '#cde2b3';
          roughness = 0.94;
          break;
        case 'asphalt':
          map = this.loadTiledTexture('./textures/paris/paris_urban_asphalt.jpg', 1, 1);
          color = '#dcd8e0';
          roughness = 0.88;
          metalness = 0.05;
          break;
        case 'dirt':
          map = this.loadTiledTexture('./textures/paris/paris_dirt_rubble.jpg', 1, 1);
          color = '#e6d8cc';
          roughness = 0.95;
          break;
        case 'sand':
          map = this.loadTiledTexture('./textures/paris/paris_sand_gravel.jpg', 1, 1);
          color = '#f4e7cf';
          roughness = 0.94;
          break;
        case 'water':
          color = '#2c5875';
          roughness = 0.24;
          metalness = 0.36;
          break;
        case 'sidewalk':
          map = this.loadTiledTexture('./textures/paris/paris_sidewalk_tiles.jpg', 1, 1);
          color = '#f5ece4';
          roughness = 0.9;
          break;
        case 'base':
        default:
          // Erases softly back to the exact solid matte base ground color!
          map = null;
          color = '#a69588';
          roughness = 0.94;
          metalness = 0.02;
          break;
      }

      const m = new THREE.MeshStandardMaterial({
        map,
        alphaMap: alphaTex,
        color: new THREE.Color(color),
        roughness,
        metalness,
        transparent: true,
        depthWrite: false,
      });
      softMatCache.set(matId, m);
      return m;
    };

    // Batch consecutive strokes of the same material into a single merged BufferGeometry
    // (preserves exact painter's order while slashing transparent draw calls!)
    let idx = 0;
    let runOrder = 0;
    while (idx < strokes.length) {
      const matId = strokes[idx].material;
      const mat = getSoftMaterial(matId);
      const positions: number[] = [];
      const normals: number[] = [];
      const uvs: number[] = [];
      const uv1s: number[] = [];
      const indices: number[] = [];
      let quadCount = 0;

      while (idx < strokes.length && strokes[idx].material === matId) {
        const s = strokes[idx];
        const y = Math.min(0.022, 0.008 + idx * 0.00014);
        const r = Math.max(5, s.radius);
        const x0 = s.x - r;
        const x1 = s.x + r;
        const z0 = s.z - r;
        const z1 = s.z + r;
        const base = quadCount * 4;

        positions.push(x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0);
        normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
        uvs.push(
          x0 / tileScale, z0 / tileScale,
          x0 / tileScale, z1 / tileScale,
          x1 / tileScale, z1 / tileScale,
          x1 / tileScale, z0 / tileScale
        );
        uv1s.push(0, 0, 0, 1, 1, 1, 1, 0);
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
        quadCount++;
        idx++;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1s, 2));
      geo.setIndex(indices);

      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      mesh.renderOrder = 1 + runOrder;
      this.trackGroup.add(mesh);
      runOrder++;
    }
  }

  private buildCornerCurbs(
    samples: TrackDefinition['samples'],
    halfRoad: number,
    curbPrimary = '#c81d25',
    curbSecondary = '#e5e5e5'
  ): void {
    const curbTex = this.createCurbTexture(curbPrimary, curbSecondary);
    const curbMat = new THREE.MeshStandardMaterial({
      map: curbTex,
      roughness: 0.72,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    curbTex.wrapS = THREE.RepeatWrapping;
    curbTex.wrapT = THREE.RepeatWrapping;

    const n = samples.length;
    const buildSide = (side: -1 | 1) => {
      const innerOff = side * (halfRoad - 0.1);
      const outerOff = side * (halfRoad + 1.15);
      const aOff = side > 0 ? innerOff : outerOff;
      const bOff = side > 0 ? outerOff : innerOff;
      const aLoop = this.computeSafeOffsetLoop(samples, aOff);
      const bLoop = this.computeSafeOffsetLoop(samples, bOff);

      const positions: number[] = [];
      const normals: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      let vertCount = 0;

      for (let i = 0; i < n; i++) {
        const s0 = samples[i];
        const s1 = samples[(i + 1) % n];
        if (Math.abs(s0.curvature) < 0.011 && Math.abs(s1.curvature) < 0.011) continue;

        const pA0 = aLoop[i];
        const pB0 = bLoop[i];
        const pA1 = aLoop[(i + 1) % n];
        const pB1 = bLoop[(i + 1) % n];

        positions.push(
          pA0.x, 0.095, pA0.z,
          pB0.x, 0.095, pB0.z,
          pA1.x, 0.095, pA1.z,
          pB1.x, 0.095, pB1.z
        );
        normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
        uvs.push(0, i * 0.7, 1, i * 0.7, 0, (i + 1) * 0.7, 1, (i + 1) * 0.7);
        indices.push(vertCount, vertCount + 1, vertCount + 2, vertCount + 1, vertCount + 3, vertCount + 2);
        vertCount += 4;
      }

      if (vertCount > 0) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        const mesh = new THREE.Mesh(geo, curbMat);
        mesh.receiveShadow = true;
        this.trackGroup.add(mesh);
      }
    };

    buildSide(-1);
    buildSide(1);
  }

  private buildWallExtrusion(
    samples: TrackDefinition['samples'],
    offset: number,
    height: number,
    thickness: number,
    wallMat: THREE.Material,
    capMat: THREE.Material,
    cornerLedCapMat?: THREE.Material
  ): void {
    const n = samples.length;
    const halfT = thickness * 0.5;
    // Compute a single clean anti-pinch wall centerline, then offset +/- halfT perpendicular to its own tangent!
    const wallCenter = this.computeSafeOffsetLoop(samples, offset);
    const inPts: Array<{ x: number; z: number }> = [];
    const outPts: Array<{ x: number; z: number }> = [];

    for (let i = 0; i < n; i++) {
      const prev = wallCenter[(i - 1 + n) % n];
      const nxt = wallCenter[(i + 1) % n];
      const dx = nxt.x - prev.x;
      const dz = nxt.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      const rx = -dz / len;
      const rz = dx / len;
      inPts.push({ x: wallCenter[i].x - rx * halfT, z: wallCenter[i].z - rz * halfT });
      outPts.push({ x: wallCenter[i].x + rx * halfT, z: wallCenter[i].z + rz * halfT });
    }

    const positions: number[] = [];
    const indices: number[] = [];
    const capPos: number[] = [];
    const capNorm: number[] = [];
    const capUvs: number[] = [];
    const capIdx: number[] = [];
    const ledPos: number[] = [];
    const ledNorm: number[] = [];
    const ledIdx: number[] = [];

    for (let i = 0; i <= n; i++) {
      const ip = inPts[i % n];
      const op = outPts[i % n];

      // 4 verts per slice: 0=in-bot, 1=in-top, 2=out-top, 3=out-bot
      positions.push(ip.x, 0, ip.z, ip.x, height, ip.z, op.x, height, op.z, op.x, 0, op.z);
      capPos.push(ip.x, height + 0.03, ip.z, op.x, height + 0.03, op.z);
      capNorm.push(0, 1, 0, 0, 1, 0);
      capUvs.push(0, i * 0.6, 1, i * 0.6);

      if (i < n) {
        const a = i * 4;
        const b = (i + 1) * 4;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
        indices.push(a + 1, a + 2, b + 1, b + 1, a + 2, b + 2);
        indices.push(a + 2, a + 3, b + 2, b + 2, a + 3, b + 3);

        const cBase = i * 2;
        const isCorner = cornerLedCapMat !== undefined && Math.abs(samples[i].curvature) > 0.0085;
        if (isCorner) {
          const ipN = inPts[(i + 1) % n];
          const opN = outPts[(i + 1) % n];
          const lb = ledPos.length / 3;
          ledPos.push(
            ip.x, height + 0.055, ip.z,
            op.x, height + 0.055, op.z,
            ipN.x, height + 0.055, ipN.z,
            opN.x, height + 0.055, opN.z
          );
          ledNorm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
          ledIdx.push(lb, lb + 1, lb + 2, lb + 1, lb + 3, lb + 2);
        } else {
          capIdx.push(cBase, cBase + 1, cBase + 2, cBase + 1, cBase + 3, cBase + 2);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const wallMesh = new THREE.Mesh(geo, wallMat);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    this.trackGroup.add(wallMesh);

    if (capIdx.length > 0) {
      const capGeo = new THREE.BufferGeometry();
      capGeo.setAttribute('position', new THREE.Float32BufferAttribute(capPos, 3));
      capGeo.setAttribute('normal', new THREE.Float32BufferAttribute(capNorm, 3));
      capGeo.setAttribute('uv', new THREE.Float32BufferAttribute(capUvs, 2));
      capGeo.setIndex(capIdx);
      const capMesh = new THREE.Mesh(capGeo, capMat);
      capMesh.receiveShadow = true;
      this.trackGroup.add(capMesh);
    }

    if (cornerLedCapMat && ledIdx.length > 0) {
      const ledGeo = new THREE.BufferGeometry();
      ledGeo.setAttribute('position', new THREE.Float32BufferAttribute(ledPos, 3));
      ledGeo.setAttribute('normal', new THREE.Float32BufferAttribute(ledNorm, 3));
      ledGeo.setIndex(ledIdx);
      const ledMesh = new THREE.Mesh(ledGeo, cornerLedCapMat);
      this.trackGroup.add(ledMesh);
    }
  }

  private buildStartFinishGantry(track: TrackDefinition): void {
    const s0 = track.samples[0];
    const heading = Math.atan2(s0.tx, s0.tz);

    const group = new THREE.Group();
    group.position.set(s0.x, 0, s0.z);
    group.rotation.y = heading;

    // Checkered road paint
    const checkTex = this.createCheckerTexture();
    const stripGeo = new THREE.PlaneGeometry(track.trackWidth, 4.2);
    stripGeo.rotateX(-Math.PI / 2);
    const stripMat = new THREE.MeshStandardMaterial({ map: checkTex, roughness: 0.7 });
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.position.y = 0.095;
    group.add(strip);

    // When using the Blender Paris 3D Kit, ME_TRK_Start_Gantry replaces the generic procedural gantry!
    if (track.useParisKit) {
      this.trackGroup.add(group);
      return;
    }

    // Steel gantry pillars & overhead beam
    const span = track.trackWidth + 5;
    const pillarGeo = new THREE.BoxGeometry(1.4, 12, 1.4);
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x262730, metalness: 0.65, roughness: 0.45 });
    const leftPillar = new THREE.Mesh(pillarGeo, steelMat);
    leftPillar.position.set(-span * 0.5, 6, 0);
    leftPillar.castShadow = true;
    const rightPillar = new THREE.Mesh(pillarGeo, steelMat);
    rightPillar.position.set(span * 0.5, 6, 0);
    rightPillar.castShadow = true;
    group.add(leftPillar, rightPillar);

    const beamGeo = new THREE.BoxGeometry(span + 2, 2.8, 1.8);
    const beam = new THREE.Mesh(beamGeo, steelMat);
    beam.position.set(0, 11.4, 0);
    beam.castShadow = true;
    group.add(beam);

    // Glowing overhead banner
    const bannerTex = this.createBannerTexture('MAD EARTH // START-FINISH', 'MAD EARTH GRAND PRIX LIVE', '#ff6b00');
    const bannerGeo = new THREE.PlaneGeometry(span - 2, 2.4);
    const bannerMat = new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide });
    const frontBanner = new THREE.Mesh(bannerGeo, bannerMat);
    frontBanner.position.set(0, 11.4, 0.95);
    const backBanner = new THREE.Mesh(bannerGeo, bannerMat);
    backBanner.position.set(0, 11.4, -0.95);
    backBanner.rotation.y = Math.PI;
    group.add(frontBanner, backBanner);

    const startLight = new THREE.PointLight(0xff7722, 65, 55, 1.4);
    startLight.position.set(0, 9.5, 0);
    group.add(startLight);

    this.trackGroup.add(group);
  }

  private buildBillboard(bb: TrackBillboard): THREE.Group {
    const group = new THREE.Group();
    group.position.set(bb.x, 0, bb.z);
    group.rotation.y = bb.rotationY;

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x9b8a7b, roughness: 0.9, metalness: 0.04 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b3f4c, roughness: 0.72, metalness: 0.28 });
    const rustMat = new THREE.MeshStandardMaterial({ color: 0x7c4e3b, roughness: 0.85, metalness: 0.18 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffd480,
      emissive: new THREE.Color(0xffc966),
      emissiveIntensity: 2.0,
      roughness: 0.3,
      toneMapped: false,
    });

    // Chunky limestone concrete plinth bases + weathered steel truss posts
    const plinthGeo = new THREE.BoxGeometry(2.4, 1.5, 2.2);
    const legGeo = new THREE.BoxGeometry(0.75, 11.2, 0.75);
    const braceGeo = new THREE.BoxGeometry(0.32, 7.6, 0.32);
    for (const sx of [-8.8, 8.8]) {
      const plinth = new THREE.Mesh(plinthGeo, stoneMat);
      plinth.position.set(sx, 0.75, 0);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      const leg = new THREE.Mesh(legGeo, steelMat);
      leg.position.set(sx, 6.8, 0);
      leg.castShadow = true;
      const brace = new THREE.Mesh(braceGeo, rustMat);
      brace.position.set(sx * 0.84, 5.2, 0);
      brace.rotation.z = sx > 0 ? 0.34 : -0.34;
      group.add(plinth, leg, brace);
    }

    // Horizontal cross-beam & maintenance catwalk shelf below sign
    const beam = new THREE.Mesh(new THREE.BoxGeometry(20.6, 0.55, 1.3), rustMat);
    beam.position.set(0, 8.2, 0);
    const catwalk = new THREE.Mesh(new THREE.BoxGeometry(23.8, 0.32, 2.1), steelMat);
    catwalk.position.set(0, 9.65, 0.25);
    catwalk.castShadow = true;
    group.add(beam, catwalk);

    // Chunky slate steel billboard cabinet + top overhang trim
    const frame = new THREE.Mesh(new THREE.BoxGeometry(23.6, 8.2, 1.15), steelMat);
    frame.position.set(0, 14.0, 0);
    frame.castShadow = true;
    frame.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(24.2, 0.55, 1.55), rustMat);
    cap.position.set(0, 18.25, 0);
    group.add(frame, cap);

    // 3 Stylized overhead floodlight brackets illuminating the sign
    const armGeo = new THREE.BoxGeometry(0.28, 0.24, 2.0);
    const hoodGeo = new THREE.BoxGeometry(1.1, 0.34, 0.65);
    const bulbGeo = new THREE.BoxGeometry(0.82, 0.14, 0.35);
    for (const lx of [-7.5, 0, 7.5]) {
      const arm = new THREE.Mesh(armGeo, steelMat);
      arm.position.set(lx, 18.4, 1.1);
      const hood = new THREE.Mesh(hoodGeo, steelMat);
      hood.position.set(lx, 18.25, 2.0);
      const bulb = new THREE.Mesh(bulbGeo, lampMat);
      bulb.position.set(lx, 18.06, 2.0);
      group.add(arm, hood, bulb);
    }

    const tex = this.createBannerTexture(bb.title, bb.subtitle, bb.color);
    tex.colorSpace = THREE.SRGBColorSpace;
    const faceMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.68,
      metalness: 0.08,
      emissiveMap: tex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.45,
      side: THREE.DoubleSide,
    });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(22.2, 7.1), faceMat);
    face.position.set(0, 14.0, 0.64);
    const backFace = new THREE.Mesh(new THREE.PlaneGeometry(22.2, 7.1), faceMat);
    backFace.position.set(0, 14.0, -0.64);
    backFace.rotation.y = Math.PI;
    group.add(face, backFace);

    return group;
  }

  private attachOptionalGlbProp(
    container: THREE.Group,
    prop: TrackProp,
    fallbackBuilder: () => void
  ): void {
    fallbackBuilder();

    const applyUrl = (url: string | undefined) => {
      if (!url) return;
      const targetHeight = Math.max(2, prop.scaleY || 12);
      void modelLibrary.loadNormalizedModel(url, targetHeight, 'height').then((loaded) => {
        if (!loaded || this.disposed || !container.parent) return;
        while (container.children.length > 0) container.remove(container.children[0]);
        container.add(loaded);
        this.renderer.shadowMap.needsUpdate = true;
      });
    };

    const directUrl = prop.modelUrl?.trim();
    if (directUrl) {
      applyUrl(directUrl);
      return;
    }

    const syncManifest = modelLibrary.getManifestSync();
    if (syncManifest) {
      applyUrl(syncManifest.props?.[prop.kind]);
    } else {
      void modelLibrary.loadManifest().then((m) => applyUrl(m.props?.[prop.kind]));
    }
  }

  private buildProps(track: TrackDefinition): void {
    const rustMat = new THREE.MeshStandardMaterial({ color: 0x4b352a, roughness: 0.88, metalness: 0.25 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x2a2930, roughness: 0.92, metalness: 0.12 });
    const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1d1f26, roughness: 0.65, metalness: 0.55 });
    const yellowCraneMat = new THREE.MeshStandardMaterial({ color: 0xd99216, roughness: 0.55, metalness: 0.4 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x141418, roughness: 0.92, metalness: 0.08 });
    const accentGlowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(track.theme.accentGlowColor) });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffd28a });
    const bayLightMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    const crowdColors = [0x39ff14, 0xff4d94, 0x00e5ff, 0xfacc15, 0xa855f7, 0xff6b00];

    for (const prop of track.props) {
      // When the Blender Paris 3D Kit is active, skip generic procedural meshes that are replaced by Blender GLBs!
      if (
        track.useParisKit &&
        (prop.kind === 'arc_de_triomphe' ||
          prop.kind === 'eiffel_rig' ||
          prop.kind === 'grandstand' ||
          prop.kind === 'pit_garage' ||
          prop.kind === 'light_pole' ||
          prop.kind === 'tire_stack' ||
          prop.kind === 'jumbotron' ||
          prop.kind === 'radar_dish' ||
          prop.kind === 'grandstand_curve' ||
          prop.kind === 'paris_kiosk' ||
          prop.kind === 'wreck_car' ||
          prop.kind === 'barricade' ||
          prop.kind === 'burn_barrel' ||
          prop.kind === 'paris_quarter')
      ) {
        continue;
      }

      if (prop.kind === 'paris_quarter' && prop.quarterId) {
        const qId = prop.quarterId;
        const ver = this.loadVersion;
        void parisKitLoader.loadPack('quarters').then((pack) => {
          if (this.disposed || this.loadVersion !== ver) return;
          const tpl = pack.get(qId);
          if (!tpl) return;
          const inst = parisKitLoader.buildInstancedGroup(tpl, [{ x: 0, z: 0, rotationY: 0, scale: 1 }]);
          wrapper.add(inst);
        });
        continue;
      }

      const wrapper = new THREE.Group();
      wrapper.position.set(prop.x, 0, prop.z);
      wrapper.rotation.y = prop.rotationY;
      this.trackGroup.add(wrapper);

      if (prop.kind === 'cooling_tower') {
        this.attachOptionalGlbProp(wrapper, prop, () => {
          const base = new THREE.Mesh(
            new THREE.CylinderGeometry(prop.scaleX * 0.72, prop.scaleX, prop.scaleY, 18, 1, true),
            rustMat
          );
          base.position.y = prop.scaleY * 0.5;
          base.castShadow = true;
          base.receiveShadow = true;
          wrapper.add(base);

          const inner = new THREE.Mesh(
            new THREE.CylinderGeometry(prop.scaleX * 0.68, prop.scaleX * 0.85, prop.scaleY * 0.85, 16),
            new THREE.MeshBasicMaterial({ color: 0x3b1208 })
          );
          inner.position.y = prop.scaleY * 0.42;
          wrapper.add(inner);

          for (let r = 0; r < 6; r++) {
            const ang = (r / 6) * Math.PI * 2;
            const rib = new THREE.Mesh(new THREE.BoxGeometry(1.2, prop.scaleY * 0.95, 2.2), darkMetalMat);
            rib.position.set(Math.sin(ang) * prop.scaleX * 0.88, prop.scaleY * 0.48, Math.cos(ang) * prop.scaleX * 0.88);
            rib.rotation.y = ang;
            wrapper.add(rib);
          }
        });
        this.chimneyPositions.push(new THREE.Vector3(prop.x, prop.scaleY + 1, prop.z));
      } else if (prop.kind === 'chimney') {
        this.attachOptionalGlbProp(wrapper, prop, () => {
          const cyl = new THREE.Mesh(
            new THREE.CylinderGeometry(prop.scaleX * 0.55, prop.scaleX * 0.8, prop.scaleY, 12),
            rustMat
          );
          cyl.position.y = prop.scaleY * 0.5;
          cyl.castShadow = true;
          cyl.receiveShadow = true;
          wrapper.add(cyl);
        });
        this.chimneyPositions.push(new THREE.Vector3(prop.x, prop.scaleY + 0.5, prop.z));
      } else if (prop.kind === 'tank') {
        this.attachOptionalGlbProp(wrapper, prop, () => {
          const tank = new THREE.Mesh(
            new THREE.CylinderGeometry(prop.scaleX, prop.scaleX, prop.scaleY, 14),
            darkMetalMat
          );
          tank.position.y = prop.scaleY * 0.5;
          tank.castShadow = true;
          tank.receiveShadow = true;
          wrapper.add(tank);
        });
      } else if (prop.kind === 'ruin_block') {
        this.attachOptionalGlbProp(wrapper, prop, () => {
          const isParisStyle =
            track.id === 'paris-2077' ||
            track.theme.groundBase.toLowerCase() === '#18161a' ||
            track.name.toUpperCase().includes('PARIS');

          if (isParisStyle) {
            const aspect = Math.max(prop.scaleX, prop.scaleZ) / Math.max(1, Math.min(prop.scaleX, prop.scaleZ));
            const seed = Math.abs(Math.round(prop.x * 13 + prop.z * 29 + prop.scaleX * 7));
            const variant: ParisBlockVariant =
              aspect > 1.75
                ? seed % 2 === 0
                  ? 'courtyard'
                  : 'rotunda'
                : (['rotunda', 'courtyard', 'wedge'][seed % 3] as ParisBlockVariant);
            const block = createParisHaussmannBlock({
              width: prop.scaleX,
              depth: prop.scaleZ,
              wallHeight: Math.max(13, prop.scaleY * 0.85),
              variant,
              facadeIndex: (seed % 2) as 0 | 1,
              seed,
              accentGlowColor: track.theme.accentGlowColor,
            });
            wrapper.add(block);
            return;
          }

          const body = new THREE.Mesh(
            new THREE.BoxGeometry(prop.scaleX, prop.scaleY, prop.scaleZ),
            concreteMat
          );
          body.position.y = prop.scaleY * 0.5;
          body.castShadow = true;
          body.receiveShadow = true;
          wrapper.add(body);

          const vent = new THREE.Mesh(
            new THREE.BoxGeometry(prop.scaleX * 0.32, 3.2, prop.scaleZ * 0.28),
            darkMetalMat
          );
          vent.position.set(prop.scaleX * 0.15, prop.scaleY + 1.6, -prop.scaleZ * 0.12);
          vent.castShadow = true;
          wrapper.add(vent);
        });
      } else if (prop.kind === 'light_pole') {
        this.attachOptionalGlbProp(wrapper, prop, () => {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 12, 6), darkMetalMat);
          pole.position.y = 6;
          pole.castShadow = true;
          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 3.2), darkMetalMat);
          arm.position.set(0, 11.8, 1.4);
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.35, 0.7), lampMat);
          lamp.position.set(0, 11.55, 2.8);
          wrapper.add(pole, arm, lamp);
        });
      } else if (prop.kind === 'grandstand') {
        // Tiered Alien Stadium Grandstand with roof overhang, neon trim & animated cheering spectators!
        this.attachOptionalGlbProp(wrapper, prop, () => {
          const width = Math.max(18, prop.scaleZ || 34);
          const depth = Math.max(10, prop.scaleX || 14);
          const height = Math.max(9, prop.scaleY || 12);
          const tiers = 5;

          // Concrete stepped risers facing +Z (toward the track!)
          for (let t = 0; t < tiers; t++) {
            const tierD = depth / tiers;
            const tierH = (height * 0.68) * ((t + 1) / tiers);
            const step = new THREE.Mesh(new THREE.BoxGeometry(width, tierH, tierD + 0.15), concreteMat);
            step.position.set(0, tierH * 0.5, depth * 0.5 - tierD * (t + 0.5));
            step.castShadow = true;
            step.receiveShadow = true;
            wrapper.add(step);
          }

          // Animated Alien Spectators row group
          const crowdGroup = new THREE.Group();
          const specGeo = new THREE.BoxGeometry(0.68, 1.15, 0.68);
          for (let t = 0; t < tiers; t++) {
            const tierD = depth / tiers;
            const yTop = (height * 0.68) * ((t + 1) / tiers) + 0.6;
            const zRow = depth * 0.5 - tierD * (t + 0.5);
            const count = Math.floor(width / 1.9);
            for (let c = 0; c < count; c++) {
              if ((c + t * 3) % 5 === 0) continue; // organic gaps
              const col = crowdColors[(c * 7 + t * 13) % crowdColors.length];
              const spec = new THREE.Mesh(specGeo, new THREE.MeshBasicMaterial({ color: col }));
              spec.position.set(-width * 0.45 + c * 1.85, yTop, zRow);
              crowdGroup.add(spec);
            }
          }
          wrapper.add(crowdGroup);
          this.cheeringCrowds.push({
            obj: crowdGroup,
            baseY: 0,
            phase: (prop.x * 0.05 + prop.z * 0.03) % (Math.PI * 2),
          });

          // Rear steel columns & cantilevered corrugated stadium roof + glowing front neon edge
          for (const sideX of [-width * 0.45, 0, width * 0.45]) {
            const col = new THREE.Mesh(new THREE.BoxGeometry(0.85, height + 2.5, 0.85), darkMetalMat);
            col.position.set(sideX, (height + 2.5) * 0.5, -depth * 0.46);
            col.castShadow = true;
            wrapper.add(col);
          }
          const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 1.5, 0.65, depth * 0.95), darkMetalMat);
          roof.position.set(0, height + 2.4, 0.2);
          roof.rotation.x = 0.08;
          roof.castShadow = true;
          wrapper.add(roof);

          const neonStrip = new THREE.Mesh(new THREE.BoxGeometry(width + 1.2, 0.45, 0.4), accentGlowMat);
          neonStrip.position.set(0, height + 2.1, depth * 0.46);
          wrapper.add(neonStrip);
        });
      } else if (prop.kind === 'pit_garage') {
        // Multi-Bay Industrial Pit-Lane Garage Complex
        this.attachOptionalGlbProp(wrapper, prop, () => {
          const len = Math.max(24, prop.scaleZ || 44);
          const dep = Math.max(8, prop.scaleX || 12);
          const h = Math.max(6, prop.scaleY || 7.5);

          const mainBody = new THREE.Mesh(new THREE.BoxGeometry(dep, h, len), concreteMat);
          mainBody.position.y = h * 0.5;
          mainBody.castShadow = true;
          mainBody.receiveShadow = true;
          wrapper.add(mainBody);

          // Glowing awning fascia along front face (-X / +X)
          const fascia = new THREE.Mesh(new THREE.BoxGeometry(dep + 1.4, 1.1, len + 0.6), darkMetalMat);
          fascia.position.y = h + 0.5;
          wrapper.add(fascia);
          const trim = new THREE.Mesh(new THREE.BoxGeometry(dep + 1.6, 0.35, len + 0.7), accentGlowMat);
          trim.position.y = h + 0.1;
          wrapper.add(trim);

          // 5 lit garage bay doors on both sides
          const bays = 5;
          const bayStep = len / (bays + 0.5);
          for (let b = 0; b < bays; b++) {
            const zPos = -len * 0.4 + b * bayStep;
            const doorL = new THREE.Mesh(new THREE.PlaneGeometry(bayStep * 0.65, h * 0.62), bayLightMat);
            doorL.position.set(-dep * 0.5 - 0.05, h * 0.34, zPos);
            doorL.rotation.y = -Math.PI / 2;
            const doorR = new THREE.Mesh(new THREE.PlaneGeometry(bayStep * 0.65, h * 0.62), bayLightMat);
            doorR.position.set(dep * 0.5 + 0.05, h * 0.34, zPos);
            doorR.rotation.y = Math.PI / 2;
            wrapper.add(doorL, doorR);
          }

          // Roof HVAC units
          for (let u = -1; u <= 1; u++) {
            const ac = new THREE.Mesh(new THREE.BoxGeometry(dep * 0.4, 1.8, 4.2), rustMat);
            ac.position.set(0, h + 1.6, u * (len * 0.28));
            ac.castShadow = true;
            wrapper.add(ac);
          }
        });
      } else if (prop.kind === 'jumbotron') {
        // Giant 8K Stadium Broadcast Screen Tower
        this.attachOptionalGlbProp(wrapper, prop, () => {
          const w = Math.max(14, prop.scaleX || 18);
          const h = Math.max(14, prop.scaleY || 18);
          const leg = new THREE.Mesh(new THREE.BoxGeometry(1.4, h * 0.65, 1.4), darkMetalMat);
          const legL = leg.clone();
          legL.position.set(-w * 0.3, h * 0.32, 0);
          const legR = leg.clone();
          legR.position.set(w * 0.3, h * 0.32, 0);
          wrapper.add(legL, legR);

          const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.48, 1.6), darkMetalMat);
          frame.position.y = h * 0.78;
          frame.castShadow = true;
          wrapper.add(frame);

          const tex = this.createBannerTexture('LIVE 8K FEED', track.name, track.theme.accentGlowColor);
          const screenMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
          const fScreen = new THREE.Mesh(new THREE.PlaneGeometry(w - 1.2, h * 0.42), screenMat);
          fScreen.position.set(0, h * 0.78, 0.86);
          const bScreen = new THREE.Mesh(new THREE.PlaneGeometry(w - 1.2, h * 0.42), screenMat);
          bScreen.position.set(0, h * 0.78, -0.86);
          bScreen.rotation.y = Math.PI;
          wrapper.add(fScreen, bScreen);

          // Red broadcast beacons on top
          const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
          for (const bx of [-w * 0.45, w * 0.45]) {
            const b = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), beaconMat);
            b.position.set(bx, h * 1.05, 0);
            wrapper.add(b);
          }
        });
      } else if (prop.kind === 'tire_stack') {
        // Painted Racing Tire Barrier along corner outsides
        this.attachOptionalGlbProp(wrapper, prop, () => {
          const len = Math.max(4, prop.scaleZ || 7);
          const count = Math.max(3, Math.round(len / 1.5));
          const tireGeo = new THREE.CylinderGeometry(0.72, 0.72, 0.58, 10);
          const stripeMat = new THREE.MeshStandardMaterial({
            color: new THREE.Color(track.theme.curbPrimary),
            roughness: 0.75,
          });
          for (let i = 0; i < count; i++) {
            const zPos = -len * 0.5 + (i + 0.5) * (len / count);
            for (let stack = 0; stack < 3; stack++) {
              const tMesh = new THREE.Mesh(tireGeo, stack === 1 && i % 2 === 0 ? stripeMat : rubberMat);
              tMesh.position.set(0, 0.29 + stack * 0.56, zPos);
              tMesh.castShadow = true;
              wrapper.add(tMesh);
            }
          }
        });
      } else if (prop.kind === 'crane') {
        // Towering Industrial Construction Crane
        this.attachOptionalGlbProp(wrapper, prop, () => {
          const h = Math.max(26, prop.scaleY || 44);
          const mast = new THREE.Mesh(new THREE.BoxGeometry(2.6, h, 2.6), yellowCraneMat);
          mast.position.y = h * 0.5;
          mast.castShadow = true;
          wrapper.add(mast);

          const cab = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.2, 4.2), darkMetalMat);
          cab.position.set(0, h - 2.5, 1.5);
          wrapper.add(cab);

          const boom = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.0, 34), yellowCraneMat);
          boom.position.set(0, h + 0.5, 9);
          boom.castShadow = true;
          wrapper.add(boom);

          const counter = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.6, 5.5), concreteMat);
          counter.position.set(0, h + 0.2, -9);
          wrapper.add(counter);

          const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, h * 0.45, 5), darkMetalMat);
          cable.position.set(0, h * 0.76, 22);
          wrapper.add(cable);
        });
      } else if (prop.kind === 'radar_dish') {
        // Rotating 8K Galactic Broadcast Satellite Dish
        this.attachOptionalGlbProp(wrapper, prop, () => {
          const base = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.8, 7, 8), concreteMat);
          base.position.y = 3.5;
          base.castShadow = true;
          wrapper.add(base);

          const turret = new THREE.Group();
          turret.position.y = 7.4;
          const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.2, 3.2, 8), darkMetalMat);
          neck.position.y = 1.6;
          turret.add(neck);

          const dish = new THREE.Mesh(
            new THREE.CylinderGeometry(5.5, 1.4, 2.2, 16, 1, true),
            new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4, metalness: 0.5, side: THREE.DoubleSide })
          );
          dish.position.set(0, 4.4, 1.0);
          dish.rotation.x = 0.85;
          dish.castShadow = true;
          turret.add(dish);

          const feed = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), accentGlowMat);
          feed.position.set(0, 5.8, 3.2);
          turret.add(feed);

          wrapper.add(turret);
          this.rotatingDishes.push(turret);
        });
      } else if (prop.kind === 'wreck_pile') {
        // Mad Max Crushed Scrap Car Mound
        this.attachOptionalGlbProp(wrapper, prop, () => {
          const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(prop.scaleX * 0.48, 0), rustMat);
          mound.scale.set(1.2, 0.55, 1.0);
          mound.position.y = prop.scaleY * 0.35;
          mound.castShadow = true;
          wrapper.add(mound);

          for (let k = 0; k < 3; k++) {
            const hulk = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.4, 2.1), k === 1 ? darkMetalMat : rustMat);
            hulk.position.set((k - 1) * 2.2, 1.4 + k * 0.9, (k % 2 === 0 ? 1 : -1) * 1.4);
            hulk.rotation.set(0.3 * k, k * 1.1, 0.25 * (k - 1));
            hulk.castShadow = true;
            wrapper.add(hulk);
          }
        });
      } else if (prop.kind === 'eiffel_rig') {
        this.attachOptionalGlbProp(wrapper, prop, () => {
          const { group, searchlights } = createEiffelRig(
            Math.max(0.5, prop.scaleY || 1),
            track.theme.accentGlowColor
          );
          wrapper.add(group);
          searchlights.forEach((s, idx) => {
            this.searchlights.push({ obj: s, phase: idx * Math.PI * 0.85 + prop.x * 0.05 });
          });
        });
      } else if (prop.kind === 'arc_de_triomphe') {
        this.attachOptionalGlbProp(wrapper, prop, () => {
          wrapper.add(createArcDeTriomphe(Math.max(0.5, prop.scaleY || 1), track.theme.accentGlowColor));
        });
      } else if (prop.kind === 'seine_river') {
        this.attachOptionalGlbProp(wrapper, prop, () => {
          const river = createSeineRiverSegment(prop.scaleZ || 480, prop.scaleX || 62);
          wrapper.add(river);
          if (typeof river.userData.updateWater === 'function') {
            this.waterUpdaters.push(river.userData.updateWater as (elapsed: number) => void);
          }
        });
      } else if (prop.kind === 'fire_pit') {
        this.attachOptionalGlbProp(wrapper, prop, () => {
          const { group, fireLight, coreMesh } = createUrbanFirePit(Math.max(0.5, prop.scaleY || 1));
          wrapper.add(group);
          this.firePits.push({
            light: fireLight,
            core: coreMesh,
            baseIntensity: fireLight.intensity,
            phase: prop.x * 0.13 + prop.z * 0.07,
          });
        });
        this.chimneyPositions.push(new THREE.Vector3(prop.x, 3.2, prop.z));
      } else if (prop.kind === 'custom_glb') {
        // Direct user-imported .glb asset (falls back to labeled crate until .glb file is placed!)
        this.attachOptionalGlbProp(wrapper, prop, () => {
          const h = Math.max(4, prop.scaleY || 10);
          const crate = new THREE.Mesh(
            new THREE.BoxGeometry(Math.max(4, prop.scaleX || 8), h, Math.max(4, prop.scaleZ || 8)),
            new THREE.MeshStandardMaterial({ color: 0x0ea5e9, wireframe: true })
          );
          crate.position.y = h * 0.5;
          wrapper.add(crate);
        });
      }
    }
  }

  /**
   * Lightweight render tick for the Visual Track Editor's live 3D preview (no race state required!)
   */
  public renderPreviewFrame(dt: number): void {
    if (this.disposed) return;
    this.inLiveRace = false;
    // Scenery shadows in the Paris editor only change when the track or a model is rebuilt.
    this.renderer.shadowMap.autoUpdate = !this.useParisKit;
    this.previewElapsed += dt;
    this.animateTrackAtmosphere(dt, this.previewElapsed);
    this.updateParticles(dt);
    this.updateCameraTransform(dt);
    this.renderFrame();
  }

  private animateTrackAtmosphere(dt: number, elapsed: number): void {
    for (const dish of this.rotatingDishes) {
      dish.rotation.y += dt * 0.55;
    }
    for (const c of this.cheeringCrowds) {
      c.obj.position.y = c.baseY + Math.abs(Math.sin(elapsed * 4.5 + c.phase)) * 0.28;
    }
    for (const sl of this.searchlights) {
      sl.obj.rotation.y = Math.sin(elapsed * 0.55 + sl.phase) * 0.95;
      sl.obj.rotation.x = Math.cos(elapsed * 0.38 + sl.phase) * 0.22;
    }
    for (const upd of this.waterUpdaters) {
      upd(elapsed);
    }
    for (const fp of this.firePits) {
      const flicker = 0.82 + Math.sin(elapsed * 13 + fp.phase) * 0.14 + Math.sin(elapsed * 29 + fp.phase) * 0.08;
      fp.light.intensity = fp.baseIntensity * flicker;
      fp.core.scale.y = 0.85 + flicker * 0.35;
      fp.core.rotation.y += dt * 2.2;
    }
    this.smokeAccumulator += dt;
    if (this.smokeAccumulator > 0.14 && this.chimneyPositions.length > 0) {
      this.smokeAccumulator = 0;
      const c = this.chimneyPositions[Math.floor(Math.random() * this.chimneyPositions.length)];
      this.spawnParticle(
        c.x + (Math.random() - 0.5) * 2,
        c.y,
        c.z + (Math.random() - 0.5) * 2,
        3.5 + Math.random() * 2,
        5.5 + Math.random() * 3,
        -1.5 + Math.random() * 2,
        0x27272f,
        2.8,
        2.2,
        7.5
      );
    }
  }

  public syncState(state: RaceState, dt: number, exhaustPops?: ReadonlySet<string>): void {
    this.inLiveRace = true;
    // Throttle Paris shadow map to ~15-20 Hz (every 4th frame while running, 0 updates while paused!)
    if (this.useParisKit) {
      this.renderer.shadowMap.autoUpdate = false;
      if (dt > 0) {
        this.raceShadowFrame = (this.raceShadowFrame + 1) % 4;
        if (this.raceShadowFrame === 0) {
          this.renderer.shadowMap.needsUpdate = true;
        }
      }
    } else {
      this.renderer.shadowMap.autoUpdate = true;
    }

    // 1. Sync live cars
    const liveIds = new Set<string>();
    for (const racer of state.racers) {
      if (!racer.alive) {
        const existing = this.carVisuals.get(racer.id);
        if (existing) {
          this.dynamicGroup.remove(existing.group);
          existing.labelTex.dispose();
          this.carVisuals.delete(racer.id);
        }
        continue;
      }

      liveIds.add(racer.id);
      let visual = this.carVisuals.get(racer.id);
      if (!visual) {
        visual = this.createCarVisual(racer);
        this.carVisuals.set(racer.id, visual);
        this.dynamicGroup.add(visual.group);
      }

      visual.group.position.set(racer.x, racer.y, racer.z);
      // Real 2D tire physics heading + dynamic suspension pitch & roll
      visual.group.rotation.order = 'YXZ';
      visual.group.rotation.set(racer.pitch, racer.heading, racer.roll);

      // Animate visible front-wheel steering, rolling spin & counter-steer during drifts!
      visual.frontWheelL.rotation.y = racer.wheelSteerAngle;
      visual.frontWheelR.rotation.y = racer.wheelSteerAngle;
      const modCar = visual.modular;
      if (modCar) {
        for (const p of modCar.frontWheelPivots) {
          p.rotation.y = racer.wheelSteerAngle;
        }
        const wheelSpin = (racer.speedMps / (modCar.isTruck ? 0.44 : 0.33)) * dt;
        for (const w of modCar.spinWheels) {
          w.rotation.x += wheelSpin;
        }
        // Muricoca black diesel smoke puffs billowing out of vertical stacks!
        if (modCar.isTruck && racer.throttleInput > 0.5 && racer.speedMps > 5 && Math.random() < dt * 26) {
          const sinH = Math.sin(racer.heading);
          const cosH = Math.cos(racer.heading);
          for (const em of modCar.exhaustEmitters) {
            const wx = racer.x + em.x * cosH + em.z * sinH;
            const wz = racer.z - em.x * sinH + em.z * cosH;
            this.spawnParticle(
              wx + (Math.random() - 0.5) * 0.22,
              racer.y + em.y + 0.15,
              wz + (Math.random() - 0.5) * 0.22,
              -sinH * 4.2 + (Math.random() - 0.5) * 1.8,
              4.6 + Math.random() * 2.6,
              -cosH * 4.2 + (Math.random() - 0.5) * 1.8,
              0x18181d,
              0.95,
              0.46,
              2.35,
              { drag: 1.8, endColorHex: 0x3f3f46, opacity: 0.76 }
            );
          }
        } else if (
          !modCar.isTruck &&
          modCar.exhaustEmitters.length > 0 &&
          exhaustPops?.has(racer.id)
        ) {
          // Car exhaust backfire HDR flame bursts from sidepipes / tailpipes!
          const sinH = Math.sin(racer.heading);
          const cosH = Math.cos(racer.heading);
          const em = modCar.exhaustEmitters[Math.floor(Math.random() * modCar.exhaustEmitters.length)];
          const wx = racer.x + em.x * cosH + em.z * sinH;
          const wz = racer.z - em.x * sinH + em.z * cosH;
          this.spawnParticle(
            wx,
            racer.y + Math.max(0.24, em.y),
            wz,
            -sinH * 9.0 + (Math.random() - 0.5) * 1.4,
            0.9 + Math.random() * 0.9,
            -cosH * 9.0 + (Math.random() - 0.5) * 1.4,
            Math.random() < 0.7 ? 0xff8c24 : 0x38bdf8,
            0.18,
            0.38,
            0.08,
            { hdr: true, endColorHex: 0xff3300, opacity: 0.92 }
          );
        }
      }

      // Brake lights flare (HDR bloom on real 3D taillights!)
      visual.brakeMat.emissiveIntensity = racer.isBraking ? 4.8 : (modCar ? 1.45 : 0.75);

      if (state.scraping?.has(racer.id) && dt > 0 && Math.random() < dt * 34) {
        const side = Math.sign(racer.lateralOffset);
        this.spawnParticle(
          racer.x + side * Math.cos(racer.heading), .48, racer.z - side * Math.sin(racer.heading),
          -racer.vx * .24, 1.8 + Math.random() * 3, -racer.vz * .24,
          0xffdd77, .23, .32, .06,
          { kind: 'spark', hdr: true, gravity: -20, endColorHex: 0xff5500, opacity: .95 }
        );
      }

      // Floating tactical tag
      visual.labelSprite.visible = this.showLabels;
      if (this.showLabels) {
        this.updateCarLabel(visual, racer, state.camaroteRacerId === racer.id);
      }

      // Emit stylized tumbling damage smoke / HDR critical flames / twin rear-wheel drift clouds
      if (racer.hp < racer.maxHp * 0.48 && Math.random() < dt * (racer.hp < racer.maxHp * 0.24 ? 24 : 11)) {
        const critical = racer.hp < racer.maxHp * 0.24;
        const isFlame = critical && Math.random() < 0.42;
        this.spawnParticle(
          racer.x + (Math.random() - 0.5) * 1.1,
          1.35,
          racer.z + (Math.random() - 0.5) * 1.1,
          (Math.random() - 0.5) * 2.4,
          isFlame ? 6.5 : critical ? 5.6 : 4.4,
          (Math.random() - 0.5) * 2.4,
          isFlame ? 0xff9922 : critical ? 0x18181b : 0x52525b,
          isFlame ? 0.34 : 0.78,
          isFlame ? 0.52 : 0.58,
          isFlame ? 0.14 : 2.35,
          isFlame
            ? { hdr: true, endColorHex: 0xd92600, drag: 1.5, opacity: 0.92 }
            : { drag: 2.0, endColorHex: 0x27272a, opacity: 0.72 }
        );
      } else if (Math.abs(racer.slipAngle) > 0.16 && racer.speedMps > 18 && Math.random() < dt * 28) {
        const isShow = racer.status === 'SHOW DRIFT';
        const fwdX = Math.sin(racer.heading);
        const fwdZ = Math.cos(racer.heading);
        const rightX = -Math.cos(racer.heading);
        const rightZ = Math.sin(racer.heading);
        const side = Math.random() < 0.5 ? -0.95 : 0.95;
        this.spawnParticle(
          racer.x - fwdX * 1.5 + rightX * side,
          0.35,
          racer.z - fwdZ * 1.5 + rightZ * side,
          (Math.random() - 0.5) * 3.2,
          2.4 + Math.random() * 1.2,
          (Math.random() - 0.5) * 3.2,
          isShow ? 0xffc857 : 0xd0d7e2,
          0.62,
          0.44,
          2.05,
          { drag: 2.4, hdr: isShow, endColorHex: isShow ? 0xff5500 : 0x6b7280, opacity: isShow ? 0.78 : 0.62 }
        );
      }
    }

    // Remove any orphaned car visuals on race reset
    for (const [id, vis] of this.carVisuals.entries()) {
      if (!liveIds.has(id)) {
        this.dynamicGroup.remove(vis.group);
        vis.labelTex.dispose();
        this.carVisuals.delete(id);
      }
    }

    // 2. Sync focus ring & Camarote lock reticle
    const focusId = this.followRacerId ?? state.camaroteRacerId;
    const focusedRacer = focusId ? state.racers.find((r) => r.id === focusId && r.alive) : null;
    if (focusedRacer) {
      this.focusRing.visible = true;
      this.focusRing.position.set(focusedRacer.x, 0.16, focusedRacer.z);
      this.focusRing.rotation.z += dt * 1.8;
      const mat = this.focusRing.material as THREE.MeshBasicMaterial;
      mat.color.setHex(state.camaroteRacerId === focusedRacer.id ? 0xfacc15 : 0x00e5ff);
    } else {
      this.focusRing.visible = false;
    }

    const camRacer = state.camaroteRacerId
      ? state.racers.find((r) => r.id === state.camaroteRacerId && r.alive)
      : focusedRacer;
    const lockedTarget =
      camRacer && camRacer.lockTargetId
        ? state.racers.find((r) => r.id === camRacer.lockTargetId && r.alive)
        : null;
    if (lockedTarget && camRacer && state.camaroteRacerId === camRacer.id) {
      this.lockReticle.visible = true;
      this.lockReticle.position.set(lockedTarget.x, 0.1, lockedTarget.z);
      this.lockReticle.rotation.y += dt * 3.2;
      const s = 1.25 - camRacer.lockProgress * 0.25;
      this.lockReticle.scale.set(s, 1, s);
    } else {
      this.lockReticle.visible = false;
    }

    // 3. Sync permanent wrecks
    const wreckIds = new Set<number>();
    for (const wreck of state.wrecks) {
      wreckIds.add(wreck.id);
      if (!this.wreckMeshes.has(wreck.id)) {
        const mesh = this.createWreckVisual(wreck);
        this.wreckMeshes.set(wreck.id, mesh);
        this.dynamicGroup.add(mesh);
      }
      // Persistent dark stylized smoke & glowing HDR embers rising from permanent wrecks
      if (Math.random() < dt * 10) {
        const isEmber = Math.random() < 0.32;
        this.spawnParticle(
          wreck.x + (Math.random() - 0.5) * 1.4,
          1.15,
          wreck.z + (Math.random() - 0.5) * 1.4,
          (Math.random() - 0.5) * 2.2,
          isEmber ? 7.5 + Math.random() * 3.5 : 5.4,
          (Math.random() - 0.5) * 2.2,
          isEmber ? 0xff7718 : 0x16161a,
          isEmber ? 0.55 : 1.25,
          isEmber ? 0.36 : 0.72,
          isEmber ? 0.08 : 3.2,
          isEmber
            ? { kind: 'spark', hdr: true, gravity: -8, endColorHex: 0xff2200, opacity: 0.95 }
            : { drag: 1.4, endColorHex: 0x33333c, opacity: 0.76 }
        );
      }
    }
    for (const [id, g] of this.wreckMeshes.entries()) {
      if (!wreckIds.has(id)) {
        this.dynamicGroup.remove(g);
        this.wreckMeshes.delete(id);
      }
    }

    // 4. Sync armed mines
    const mineIds = new Set<number>();
    for (const mine of state.mines) {
      mineIds.add(mine.id);
      let entry = this.mineMeshes.get(mine.id);
      if (!entry) {
        entry = this.createMineVisual();
        entry.group.position.set(mine.x, 0.14, mine.z);
        this.mineMeshes.set(mine.id, entry);
        this.dynamicGroup.add(entry.group);
      }
      const pulse = mine.armed ? (Math.sin(state.elapsed * 14 + mine.id) > 0 ? 0xff2222 : 0x550000) : 0x888888;
      entry.ledMat.color.setHex(pulse);
    }
    for (const [id, entry] of this.mineMeshes.entries()) {
      if (!mineIds.has(id)) {
        this.dynamicGroup.remove(entry.group);
        entry.ledMat.dispose();
        this.mineMeshes.delete(id);
      }
    }

    // 5. Sync projectiles (ALL bullets batched in 1 InstancedMesh draw call; homing missiles keep 3D rocket meshes!)
    const missileIds = new Set<number>();
    const activeBulletIds = new Set<number>();
    let bulletCount = 0;

    for (const p of state.projectiles) {
      if (p.kind === 'bullet') {
        activeBulletIds.add(p.id);
        if (!this.seenBulletIds.has(p.id)) {
          this.seenBulletIds.add(p.id);
          this.spawnParticle(
            p.x,
            p.y,
            p.z,
            Math.sin(p.heading) * 6,
            0.5,
            Math.cos(p.heading) * 6,
            0xfff2a8,
            0.09,
            0.52,
            0.08,
            { hdr: true, endColorHex: 0xff6b00, opacity: 0.95 }
          );
        }
        if (bulletCount < MAX_BULLET_INST) {
          this.fxDummy.position.set(p.x, p.y, p.z);
          this.fxDummy.rotation.set(0, p.heading, 0);
          this.fxDummy.scale.set(1, 1, 1);
          this.fxDummy.updateMatrix();
          this.bulletInst.setMatrixAt(bulletCount, this.fxDummy.matrix);
          bulletCount++;
        }
        continue;
      }

      missileIds.add(p.id);
      let g = this.projectileMeshes.get(p.id);
      if (!g) {
        g = this.createProjectileVisual(p.kind, p.color);
        this.projectileMeshes.set(p.id, g);
        this.fxGroup.add(g);
      }
      g.position.set(p.x, p.y, p.z);
      g.rotation.y = p.heading;

      if (Math.random() < dt * 45) {
        const isCore = Math.random() < 0.42;
        this.spawnParticle(
          p.x - Math.sin(p.heading) * 1.5,
          p.y,
          p.z - Math.cos(p.heading) * 1.5,
          (Math.random() - 0.5) * 1.8,
          1.2 + Math.random() * 0.8,
          (Math.random() - 0.5) * 1.8,
          isCore ? 0xff9e2c : 0xe4e4ec,
          isCore ? 0.22 : 0.52,
          isCore ? 0.48 : 0.46,
          isCore ? 0.14 : 1.75,
          isCore
            ? { hdr: true, endColorHex: 0xff3b00, opacity: 0.95 }
            : { drag: 2.2, endColorHex: 0x71717a, opacity: 0.68 }
        );
      }
    }
    this.bulletInst.count = bulletCount;
    if (bulletCount > 0) this.bulletInst.instanceMatrix.needsUpdate = true;
    for (const id of Array.from(this.seenBulletIds)) {
      if (!activeBulletIds.has(id)) this.seenBulletIds.delete(id);
    }
    for (const [id, g] of this.projectileMeshes.entries()) {
      if (!missileIds.has(id)) {
        this.fxGroup.remove(g);
        const tipMat = g.userData.tipMat as THREE.Material | undefined;
        if (tipMat) tipMat.dispose();
        this.projectileMeshes.delete(id);
      }
    }

    // 6. Sync Sponsor Drops (Hunger Games light beam + capsule)
    const dropIds = new Set<number>();
    for (const d of state.drops) {
      dropIds.add(d.id);
      let entry = this.dropMeshes.get(d.id);
      if (!entry) {
        entry = this.createSponsorDropVisual(d.color);
        this.dropMeshes.set(d.id, entry);
        this.fxGroup.add(entry.group);
      }
      entry.group.position.set(d.x, 0, d.z);
      entry.pod.position.y = d.y;
      entry.pod.rotation.y += dt * 3.5;
      const mat = entry.beam.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.2 + Math.sin(state.elapsed * 18) * 0.08;
    }
    for (const [id, entry] of this.dropMeshes.entries()) {
      if (!dropIds.has(id)) {
        this.fxGroup.remove(entry.group);
        this.dropMeshes.delete(id);
      }
    }

    // 7. Sync explosion / hit / lucky-save / drop bursts (muzzle & hit emit instanced particles with ZERO mesh allocation!)
    const burstIds = new Set<number>();
    for (const b of state.bursts) {
      burstIds.add(b.id);
      const needsMesh = b.kind !== 'muzzle' && b.kind !== 'hit';
      let entry = this.burstMeshes.get(b.id);
      if (!entry) {
        if (needsMesh) {
          entry = this.createBurstVisual(b.color);
          entry.mesh.position.set(b.x, b.y, b.z);
          entry.ring.position.set(b.x, 0.25, b.z);
          this.burstMeshes.set(b.id, entry);
          this.fxGroup.add(entry.mesh, entry.ring);
        } else {
          if (b.kind === 'hit' && !this.seenHitBurstIds.has(b.id)) {
            this.seenHitBurstIds.add(b.id);
            for (let k = 0; k < 5; k++) {
              const ang = Math.random() * Math.PI * 2;
              const spd = 6 + Math.random() * 12;
              this.spawnParticle(
                b.x,
                b.y + 0.4,
                b.z,
                Math.cos(ang) * spd,
                4 + Math.random() * 7,
                Math.sin(ang) * spd,
                0xffe680,
                0.24 + Math.random() * 0.16,
                0.72,
                0.12,
                { kind: 'spark', hdr: true, gravity: -26, bounce: true, endColorHex: 0xff5500, opacity: 0.95 }
              );
            }
          }
          continue;
        }

        if (b.kind === 'explosion') {
          const isBig = b.radius > 10;
          this.shakeIntensity = Math.max(this.shakeIntensity, isBig ? 3.2 : 1.6);

          // Layer 2: Bold stylized chunky faceted fireballs -> transitioning white-yellow -> blazing orange -> dark smoke mushroom!
          const fireCount = isBig ? 16 : 9;
          for (let k = 0; k < fireCount; k++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = (isBig ? 3.5 : 2.2) + Math.random() * (isBig ? 9.5 : 5.5);
            this.spawnParticle(
              b.x + (Math.random() - 0.5) * (isBig ? 2.4 : 1.2),
              b.y + 0.5 + Math.random() * 1.0,
              b.z + (Math.random() - 0.5) * (isBig ? 2.4 : 1.2),
              Math.cos(ang) * spd,
              (isBig ? 7.5 : 4.8) + Math.random() * 8.5,
              Math.sin(ang) * spd,
              k % 3 === 0 ? 0xfff5b8 : k % 3 === 1 ? 0xff7b14 : 0xff3b08,
              (isBig ? 1.05 : 0.72) + Math.random() * 0.45,
              isBig ? 1.45 : 0.95,
              isBig ? 4.1 : 2.5,
              {
                hdr: k % 3 !== 2,
                drag: 2.4,
                endColorHex: 0x222228,
                opacity: 0.94,
              }
            );
          }

          // Layer 3a: Bouncing glowing HDR sparks with real gravity!
          const sparkCount = isBig ? 16 : 9;
          for (let k = 0; k < sparkCount; k++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 9 + Math.random() * 19;
            this.spawnParticle(
              b.x,
              b.y + 0.6,
              b.z,
              Math.cos(ang) * spd,
              8 + Math.random() * 14,
              Math.sin(ang) * spd,
              k % 2 === 0 ? 0xfff08a : 0xff6b00,
              0.55 + Math.random() * 0.45,
              0.9,
              0.2,
              {
                kind: 'spark',
                hdr: true,
                gravity: -30,
                bounce: true,
                endColorHex: 0xff2a00,
                opacity: 0.98,
              }
            );
          }

          // Layer 3b: Tumbling charred scrap metal debris chunks bouncing on the asphalt!
          const debrisCount = isBig ? 9 : 4;
          for (let k = 0; k < debrisCount; k++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 6 + Math.random() * 14;
            this.spawnParticle(
              b.x,
              b.y + 0.8,
              b.z,
              Math.cos(ang) * spd,
              9 + Math.random() * 11,
              Math.sin(ang) * spd,
              k % 2 === 0 ? 0x27272f : 0x52525b,
              0.9 + Math.random() * 0.45,
              1.1,
              0.65,
              {
                kind: 'debris',
                gravity: -32,
                bounce: true,
                opacity: 0.96,
              }
            );
          }
        }
      }
      const p = b.age / b.maxAge;
      const isExplosion = b.kind === 'explosion';
      // Punchy short-lived white-hot flash core (never a giant flat red dome covering the track!)
      const flashP = isExplosion ? Math.min(1, p / 0.34) : p;
      const coreScale = isExplosion
        ? Math.max(0.1, Math.min(4.8, b.radius * 0.42) * (0.3 + flashP * 0.85))
        : Math.max(0.1, b.radius * (0.25 + p * 0.75));
      entry.mesh.scale.setScalar(coreScale * (1 - flashP * 0.35));
      (entry.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - flashP) * (isExplosion ? 0.92 : 0.72));

      // Sleek razor-thin shockwave ring zipping outward cleanly
      const ringScale = Math.max(0.1, Math.min(12.5, b.radius * 0.92) * (0.25 + p * 1.05));
      entry.ring.scale.setScalar(ringScale);
      (entry.ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - p) * (1 - p) * 0.55);
    }
    for (const [id, entry] of this.burstMeshes.entries()) {
      if (!burstIds.has(id)) {
        this.fxGroup.remove(entry.mesh, entry.ring);
        (entry.mesh.material as THREE.Material).dispose();
        (entry.ring.material as THREE.Material).dispose();
        this.burstMeshes.delete(id);
      }
    }
    for (const id of Array.from(this.seenHitBurstIds)) {
      if (!burstIds.has(id)) this.seenHitBurstIds.delete(id);
    }

    // 8. Sync tire skidmarks in 1 single GPU InstancedMesh draw call!
    let skidCount = 0;
    const totalSkids = state.skidMarks.length;
    const skidStart = Math.max(0, totalSkids - MAX_SKID_INST);
    for (let i = skidStart; i < totalSkids; i++) {
      const sk = state.skidMarks[i];
      this.fxDummy.position.set(sk.x, 0.085, sk.z);
      this.fxDummy.rotation.set(0, sk.heading, 0);
      this.fxDummy.scale.set(1, 1, 1);
      this.fxDummy.updateMatrix();
      this.skidInst.setMatrixAt(skidCount, this.fxDummy.matrix);
      skidCount++;
    }
    this.skidInst.count = skidCount;
    if (skidCount > 0) this.skidInst.instanceMatrix.needsUpdate = true;

    // 9. Ambient chimney smoke, rotating 8K radar dishes & cheering alien grandstands!
    this.animateTrackAtmosphere(dt, state.elapsed);

    // 10. Update particles
    this.updateParticles(dt);

    // 11. Camera follow target
    if (this.followRacerId) {
      const target = state.racers.find((r) => r.id === this.followRacerId);
      if (target) {
        this.desiredTarget.set(target.x, 0, target.z);
      }
    }

    this.updateCameraTransform(dt);
    this.renderFrame();
  }

  private createCarVisual(racer: RacerState): CarVisual {
    const group = new THREE.Group();
    group.userData.racerId = racer.id;

    // Procedural car chassis lives in a dedicated child group so a custom .glb override from
    // public/models/manifest.json can swap it cleanly while keeping raycasting & floating HUD intact!
    const proceduralBody = new THREE.Group();
    group.add(proceduralBody);

    const primary = new THREE.Color(racer.driver.primaryColor);
    const accent = new THREE.Color(racer.driver.accentColor);
    const archetype = racer.driver.archetype;

    const bodyMat = new THREE.MeshStandardMaterial({
      color: primary,
      roughness: 0.42,
      metalness: 0.38,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: accent,
      roughness: 0.35,
      metalness: 0.45,
      emissive: archetype === 'showcar' ? accent : new THREE.Color(0x000000),
      emissiveIntensity: archetype === 'showcar' ? 0.55 : 0,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x15161c, roughness: 0.8, metalness: 0.3 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x101824, roughness: 0.15, metalness: 0.9 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.35, metalness: 0.8 });

    const width = archetype === 'tank' ? 2.45 : archetype === 'interceptor' ? 1.95 : 2.15;
    const length = archetype === 'interceptor' ? 4.85 : archetype === 'tank' ? 4.55 : 4.45;
    const bodyHeight = archetype === 'tank' ? 1.05 : archetype === 'interceptor' ? 0.68 : 0.82;

    // Main lower hull
    const hull = new THREE.Mesh(new THREE.BoxGeometry(width, bodyHeight, length), bodyMat);
    hull.position.set(0, 0.38 + bodyHeight * 0.5, 0);
    hull.castShadow = true;
    hull.receiveShadow = true;
    proceduralBody.add(hull);

    // Racing stripe down center
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(width * 0.3, 0.06, length * 0.96), accentMat);
    stripe.position.set(0, 0.38 + bodyHeight + 0.02, 0);
    proceduralBody.add(stripe);

    // Armored cabin
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.72, 0.62, length * 0.42),
      glassMat
    );
    cabin.position.set(0, 0.38 + bodyHeight + 0.28, -0.25);
    cabin.castShadow = true;
    proceduralBody.add(cabin);

    // 4 wheels (front 2 mounted in steerable pivots so counter-steering is clearly visible!)
    const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.48, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.5, 8);
    rimGeo.rotateZ(Math.PI / 2);

    const makeWheel = (wx: number, wz: number): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(wx, 0.48, wz);
      const tire = new THREE.Mesh(wheelGeo, darkMat);
      tire.castShadow = true;
      const rim = new THREE.Mesh(rimGeo, metalMat);
      pivot.add(tire, rim);
      proceduralBody.add(pivot);
      return pivot;
    };

    const frontWheelL = makeWheel(width * 0.5 + 0.12, length * 0.31);
    const frontWheelR = makeWheel(-width * 0.5 - 0.12, length * 0.31);
    makeWheel(width * 0.5 + 0.12, -length * 0.31);
    makeWheel(-width * 0.5 - 0.12, -length * 0.31);

    // Archetype distinctive silhouettes!
    if (archetype === 'tank') {
      // Heavy front ram plow + side armor skirts + twin turret
      const plow = new THREE.Mesh(new THREE.BoxGeometry(width + 0.45, 0.65, 0.7), metalMat);
      plow.position.set(0, 0.65, length * 0.5 + 0.25);
      plow.rotation.x = 0.25;
      plow.castShadow = true;
      proceduralBody.add(plow);

      const sidePlateGeo = new THREE.BoxGeometry(0.22, 0.65, length * 0.62);
      const spL = new THREE.Mesh(sidePlateGeo, metalMat);
      spL.position.set(-width * 0.52, 0.85, 0);
      const spR = new THREE.Mesh(sidePlateGeo, metalMat);
      spR.position.set(width * 0.52, 0.85, 0);
      proceduralBody.add(spL, spR);

      const turret = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.45, 1.0), metalMat);
      turret.position.set(0, 0.38 + bodyHeight + 0.72, -0.25);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.5, 6), darkMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.38 + bodyHeight + 0.74, 0.65);
      proceduralBody.add(turret, barrel);
    } else if (archetype === 'interceptor') {
      // Sleek rear spoiler + nose splitter
      const wing = new THREE.Mesh(new THREE.BoxGeometry(width + 0.45, 0.12, 0.68), accentMat);
      wing.position.set(0, 0.38 + bodyHeight + 0.65, -length * 0.44);
      wing.castShadow = true;
      const strutGeo = new THREE.BoxGeometry(0.14, 0.65, 0.3);
      const stL = new THREE.Mesh(strutGeo, darkMat);
      stL.position.set(-width * 0.32, 0.38 + bodyHeight + 0.32, -length * 0.44);
      const stR = new THREE.Mesh(strutGeo, darkMat);
      stR.position.set(width * 0.32, 0.38 + bodyHeight + 0.32, -length * 0.44);
      proceduralBody.add(wing, stL, stR);

      const gun = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 1.25), metalMat);
      gun.position.set(0, 0.38 + bodyHeight + 0.14, length * 0.24);
      proceduralBody.add(gun);
    } else if (archetype === 'showcar') {
      // Glowing neon underglow + broadcast camera rig on roof
      const underglow = new THREE.Mesh(
        new THREE.PlaneGeometry(width + 0.8, length + 0.6),
        new THREE.MeshBasicMaterial({
          color: accent,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        })
      );
      underglow.rotation.x = -Math.PI / 2;
      underglow.position.y = 0.14;
      proceduralBody.add(underglow);

      const camBar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.3, 0.45), accentMat);
      camBar.position.set(0, 0.38 + bodyHeight + 0.72, -0.2);
      proceduralBody.add(camBar);
    } else {
      // Standard Mad Max muscle car blower + roof gun
      const blower = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.35, 0.85), metalMat);
      blower.position.set(0, 0.38 + bodyHeight + 0.14, length * 0.22);
      const roofGun = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 1.1), darkMat);
      roofGun.position.set(0, 0.38 + bodyHeight + 0.68, 0.15);
      proceduralBody.add(blower, roofGun);
    }

    // Headlights (front = +Z)
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
    const hlGeo = new THREE.BoxGeometry(0.42, 0.2, 0.12);
    const hlL = new THREE.Mesh(hlGeo, headMat);
    hlL.position.set(-width * 0.33, 0.75, length * 0.5 + 0.04);
    const hlR = new THREE.Mesh(hlGeo, headMat);
    hlR.position.set(width * 0.33, 0.75, length * 0.5 + 0.04);
    proceduralBody.add(hlL, hlR);

    // Brake lights (rear = -Z)
    const brakeMat = new THREE.MeshStandardMaterial({
      color: 0xff1e27,
      emissive: 0xff1e27,
      emissiveIntensity: 0.75,
    });
    const blGeo = new THREE.BoxGeometry(0.48, 0.22, 0.12);
    const blL = new THREE.Mesh(blGeo, brakeMat);
    blL.position.set(-width * 0.32, 0.78, -length * 0.5 - 0.04);
    const blR = new THREE.Mesh(blGeo, brakeMat);
    blR.position.set(width * 0.32, 0.78, -length * 0.5 - 0.04);
    proceduralBody.add(blL, blR);

    // Floating tactical HUD label sprite
    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 160;
    labelCanvas.height = 54;
    const labelCtx = labelCanvas.getContext('2d')!;
    const labelTex = new THREE.CanvasTexture(labelCanvas);
    const spriteMat = new THREE.SpriteMaterial({
      map: labelTex,
      transparent: true,
      depthTest: false,
    });
    const labelSprite = new THREE.Sprite(spriteMat);
    labelSprite.position.set(0, 3.45, 0);
    labelSprite.scale.set(6.0, 2.05, 1);
    labelSprite.renderOrder = 20;
    group.add(labelSprite);

    const visual: CarVisual = {
      group,
      brakeMat,
      frontWheelL,
      frontWheelR,
      modular: null,
      labelSprite,
      labelCanvas,
      labelCtx,
      labelTex,
      lastLabelKey: '',
    };

    // Attach our real modular Blender 3D car + socketed upgrades (falls back cleanly to procedural while loading!)
    const isNightMode =
      !this.useParisKit ||
      this.currentSkyMood === 'neon_night' ||
      this.currentSkyMood === 'purple_dusk' ||
      this.currentSkyMood === 'cyber_twilight';
    void carKitLoader.buildModularCar(racer, isNightMode).then((assembled) => {
      if (!assembled || this.disposed || !group.parent) return;
      proceduralBody.visible = false;
      group.add(assembled.root);
      visual.modular = assembled;
      visual.brakeMat = assembled.brakeMat;
      labelSprite.position.y = assembled.isTruck ? 3.85 : 3.25;
    });

    this.updateCarLabel(visual, racer, false);
    return visual;
  }

  private updateCarLabel(visual: CarVisual, racer: RacerState, isCamarote: boolean): void {
    const rawHpPct = Math.max(0, Math.round((racer.hp / racer.maxHp) * 100));
    const hpPct = rawHpPct <= 0 ? 0 : rawHpPct >= 100 ? 100 : Math.round(rawHpPct / 5) * 5;
    const key = `${racer.driver.teamCode}_${hpPct}_${racer.kills}_${isCamarote ? 1 : 0}`;
    if (key === visual.lastLabelKey) return;
    visual.lastLabelKey = key;

    const ctx = visual.labelCtx;
    const w = visual.labelCanvas.width;
    const h = visual.labelCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Dark pill background
    ctx.fillStyle = isCamarote ? 'rgba(20, 16, 4, 0.92)' : 'rgba(9, 10, 16, 0.82)';
    ctx.strokeStyle = isCamarote ? '#facc15' : racer.driver.primaryColor;
    ctx.lineWidth = isCamarote ? 4 : 2.5;
    ctx.beginPath();
    ctx.roundRect(6, 4, w - 12, h - 8, 8);
    ctx.fill();
    ctx.stroke();

    // Team code & pilot first name (or earned title when legendary!)
    ctx.fillStyle = isCamarote ? '#facc15' : '#f4f4f5';
    ctx.font = 'bold 17px monospace';
    ctx.textAlign = 'left';
    const displayTag = racer.driver.earnedTitle ?? racer.driver.firstName;
    const tag = `${racer.driver.teamCode} ${displayTag.slice(0, 7)}`;
    ctx.fillText(tag, 15, 25);

    if (racer.kills > 0) {
      ctx.fillStyle = '#ff4d6d';
      ctx.font = 'bold 15px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`☠${racer.kills}`, w - 14, 25);
    }

    // HP bar
    const barX = 14;
    const barY = 33;
    const barW = w - 28;
    const barH = 9;
    ctx.fillStyle = '#27272a';
    ctx.fillRect(barX, barY, barW, barH);
    ctx.fillStyle = hpPct > 55 ? '#22c55e' : hpPct > 25 ? '#f59e0b' : '#ef4444';
    ctx.fillRect(barX, barY, Math.max(2, (barW * hpPct) / 100), barH);

    visual.labelTex.needsUpdate = true;
  }

  private createWreckVisual(wreck: WreckState): THREE.Group {
    const group = new THREE.Group();
    group.position.set(wreck.x, 0, wreck.z);
    group.rotation.y = wreck.heading;

    const charMat = new THREE.MeshStandardMaterial({
      color: 0x1c1917,
      roughness: 0.95,
      metalness: 0.3,
    });
    const emberMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xff5a14).multiplyScalar(2.4),
      toneMapped: false,
    });

    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.9, 4.2), charMat);
    hull.position.y = 0.55;
    hull.rotation.z = 0.14;
    hull.castShadow = true;
    hull.receiveShadow = true;
    group.add(hull);

    // Crushed team-color fragment so you recognize whose carcass it is!
    const scrap = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.35, 1.8),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(wreck.primaryColor).multiplyScalar(0.35), roughness: 0.9 })
    );
    scrap.position.set(0.1, 1.05, -0.2);
    scrap.rotation.set(0.1, 0.25, -0.15);
    group.add(scrap);

    // Glowing fire core inside the wreck
    const fireCore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 0), emberMat);
    fireCore.position.set(0, 1.05, 0.8);
    group.add(fireCore);

    return group;
  }

  private createMineVisual(): { group: THREE.Group; ledMat: THREE.MeshBasicMaterial } {
    const group = new THREE.Group();
    const body = new THREE.Mesh(this.mineBodyGeo, this.mineBodyMat);
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
    const led = new THREE.Mesh(this.mineLedGeo, ledMat);
    led.position.y = 0.22;
    group.add(body, led);
    return { group, ledMat };
  }

  private createProjectileVisual(kind: 'bullet' | 'missile', colorHex: string): THREE.Group {
    const group = new THREE.Group();
    if (kind === 'missile') {
      const body = new THREE.Mesh(this.missileBodyGeo, this.missileBodyMat);
      const tipMat = new THREE.MeshBasicMaterial({ color: colorHex });
      const tip = new THREE.Mesh(this.missileTipGeo, tipMat);
      tip.position.z = 1.4;
      const flame = new THREE.Mesh(this.missileFlameGeo, this.missileFlameMat);
      flame.position.z = -1.2;
      group.userData.tipMat = tipMat;
      group.add(body, tip, flame);
    } else {
      const bolt = new THREE.Mesh(this.bulletGeo, this.bulletMat);
      group.add(bolt);
    }
    return group;
  }

  private createSponsorDropVisual(colorHex: string): {
    group: THREE.Group;
    beam: THREE.Mesh;
    pod: THREE.Mesh;
  } {
    const group = new THREE.Group();
    const beamGeo = new THREE.CylinderGeometry(2.2, 3.2, 48, 16, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 24;
    group.add(beam);

    const pod = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.6, 0),
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: new THREE.Color(colorHex),
        emissiveIntensity: 1.2,
        metalness: 0.8,
        roughness: 0.2,
      })
    );
    pod.position.y = 42;
    group.add(pod);

    return { group, beam, pod };
  }

  private createBurstVisual(colorHex: string): { mesh: THREE.Mesh; ring: THREE.Mesh } {
    const coreCol = new THREE.Color(0xfff1b8).lerp(new THREE.Color(colorHex), 0.35).multiplyScalar(2.4);
    const ringCol = new THREE.Color(colorHex).multiplyScalar(1.8);
    const mesh = new THREE.Mesh(
      this.burstCoreGeo,
      new THREE.MeshBasicMaterial({
        color: coreCol,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        toneMapped: false,
      })
    );
    const ring = new THREE.Mesh(
      this.burstRingGeo,
      new THREE.MeshBasicMaterial({
        color: ringCol,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      })
    );
    return { mesh, ring };
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    maxAge: number,
    startScale: number,
    endScale: number,
    opts?: SpawnParticleOptions
  ): void {
    if (this.particles.length >= 260) return;
    const isHdr = Boolean(opts?.hdr);
    const pool: ParticlePoolKind =
      opts?.kind === 'spark'
        ? 'spark'
        : opts?.kind === 'debris'
          ? 'debris'
          : isHdr
            ? 'fire'
            : 'smoke';
    const startColor = new THREE.Color(colorHex);
    if (isHdr) startColor.multiplyScalar(2.0);
    const endColor = opts?.endColorHex !== undefined ? new THREE.Color(opts.endColorHex) : null;

    this.particles.push({
      pool,
      x,
      y,
      z,
      rx: Math.random() * Math.PI,
      ry: Math.random() * Math.PI,
      rz: Math.random() * Math.PI,
      vx,
      vy,
      vz,
      spinX: (Math.random() - 0.5) * (pool === 'debris' ? 11 : 4.2),
      spinY: (Math.random() - 0.5) * (pool === 'debris' ? 11 : 4.2),
      spinZ: (Math.random() - 0.5) * (pool === 'debris' ? 11 : 4.2),
      gravity: opts?.gravity ?? 0,
      drag: opts?.drag ?? 0,
      bounce: Boolean(opts?.bounce),
      age: 0,
      maxAge,
      startScale,
      endScale,
      startColor,
      endColor,
    });
  }

  private updateParticles(dt: number): void {
    const alive: Particle[] = [];
    let smokeN = 0;
    let fireN = 0;
    let sparkN = 0;
    let debrisN = 0;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.maxAge) continue;

      const t = p.age / p.maxAge;
      if (p.gravity !== 0) p.vy += p.gravity * dt;
      if (p.drag > 0) {
        const damp = Math.max(0, 1 - p.drag * dt);
        p.vx *= damp;
        p.vz *= damp;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      if (p.bounce && p.y < 0.14) {
        p.y = 0.14;
        p.vy = Math.abs(p.vy) * 0.42;
        p.vx *= 0.72;
        p.vz *= 0.72;
      }

      p.rx += p.spinX * dt;
      p.ry += p.spinY * dt;
      p.rz += p.spinZ * dt;

      // Smooth fade-out shrink on final 25% of lifetime so instanced puffs vanish softly without per-mesh material alpha!
      const lifeShrink = t > 0.72 ? Math.max(0.05, 1 - (t - 0.72) / 0.28) : 1.0;
      const sc = (p.startScale + (p.endScale - p.startScale) * t) * lifeShrink;

      this.fxDummy.position.set(p.x, p.y, p.z);
      this.fxDummy.rotation.set(p.rx, p.ry, p.rz);
      this.fxDummy.scale.setScalar(sc);
      this.fxDummy.updateMatrix();

      if (p.endColor) {
        this.fxColor.copy(p.startColor).lerp(p.endColor, Math.min(1, t * 1.15));
      } else {
        this.fxColor.copy(p.startColor);
      }

      if (p.pool === 'smoke' && smokeN < MAX_SMOKE_INST) {
        this.smokeInst.setMatrixAt(smokeN, this.fxDummy.matrix);
        this.smokeInst.setColorAt(smokeN, this.fxColor);
        smokeN++;
      } else if (p.pool === 'fire' && fireN < MAX_FIRE_INST) {
        this.fireInst.setMatrixAt(fireN, this.fxDummy.matrix);
        this.fireInst.setColorAt(fireN, this.fxColor);
        fireN++;
      } else if (p.pool === 'spark' && sparkN < MAX_SPARK_INST) {
        this.sparkInst.setMatrixAt(sparkN, this.fxDummy.matrix);
        this.sparkInst.setColorAt(sparkN, this.fxColor);
        sparkN++;
      } else if (p.pool === 'debris' && debrisN < MAX_DEBRIS_INST) {
        this.debrisInst.setMatrixAt(debrisN, this.fxDummy.matrix);
        this.debrisInst.setColorAt(debrisN, this.fxColor);
        debrisN++;
      }
      alive.push(p);
    }

    this.particles = alive;
    const commitPool = (inst: THREE.InstancedMesh, n: number) => {
      inst.count = n;
      if (n > 0) {
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      }
    };
    commitPool(this.smokeInst, smokeN);
    commitPool(this.fireInst, fireN);
    commitPool(this.sparkInst, sparkN);
    commitPool(this.debrisInst, debrisN);
  }

  // ---- Camera & Public Controls ----

  public setFollowRacer(racerId: string | null): void {
    this.followRacerId = racerId;
    if (racerId) {
      this.desiredZoom = Math.min(this.desiredZoom, 92);
    } else {
      this.desiredTarget.set(0, 0, 0);
      this.desiredZoom = this.useParisKit ? 195 : 235;
    }
  }

  public focusPoint(x: number, z: number): void {
    this.followRacerId = null;
    this.desiredTarget.set(x, 0, z);
    this.desiredZoom = Math.min(this.desiredZoom, 125);
  }

  public getCameraFocus(): { x: number; z: number; zoomDist: number } {
    return { x: this.camTarget.x, z: this.camTarget.z, zoomDist: this.zoomDist };
  }

  public setShowLabels(show: boolean): void {
    this.showLabels = show;
  }

  public resetCamera(): void {
    this.followRacerId = null;
    this.desiredTarget.set(0, 0, 0);
    this.desiredZoom = this.useParisKit ? 195 : 235;
  }

  private updateCameraTransform(dt: number): void {
    const camDt = dt > 0 ? dt : 1 / 60;
    const lerp = Math.min(1, camDt * 6.5);
    this.camTarget.lerp(this.desiredTarget, lerp);
    this.zoomDist += (this.desiredZoom - this.zoomDist) * lerp;

    let shakeX = 0;
    let shakeZ = 0;
    if (this.shakeIntensity > 0.02) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity;
      shakeZ = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity *= Math.max(0, 1 - dt * 5.5);
    } else {
      this.shakeIntensity = 0;
    }

    // Cinematic diorama isometric angle (~37 deg for Paris so facades, awnings & depth pop!)
    const offsetX = this.zoomDist * (this.useParisKit ? 0.78 : 0.72);
    const offsetY = this.zoomDist * (this.useParisKit ? 0.88 : 1.18);
    const offsetZ = this.zoomDist * (this.useParisKit ? 0.98 : 0.92);

    this.camera.position.set(
      this.camTarget.x + offsetX + shakeX,
      offsetY,
      this.camTarget.z + offsetZ + shakeZ
    );
    this.camera.lookAt(this.camTarget.x, 0, this.camTarget.z);

    // Keep tight 1024x1024 shadow frustum snapped around camTarget (in live race, respect the 15-20Hz throttle!)
    if (this.useFocusedShadow) {
      const snapStep = this.inLiveRace ? 6 : 2;
      const snapX = Math.round(this.camTarget.x / snapStep) * snapStep;
      const snapZ = Math.round(this.camTarget.z / snapStep) * snapStep;
      this.sunLight.target.position.set(snapX, 0, snapZ);
      this.sunLight.position.set(snapX + this.sunOffset.x, this.sunOffset.y, snapZ + this.sunOffset.z);
      if (!this.inLiveRace && (snapX !== this.lastShadowSnapX || snapZ !== this.lastShadowSnapZ)) {
        this.lastShadowSnapX = snapX;
        this.lastShadowSnapZ = snapZ;
        this.renderer.shadowMap.needsUpdate = true;
      }
    }
  }

  public resize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.setRenderSize(w, h);
  }

  private setRenderSize(width: number, height: number): void {
    const deviceRatio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelRatio = this.useParisKit
      ? Math.min(deviceRatio, Math.sqrt(PARIS_MAX_RENDER_PIXELS / Math.max(1, width * height)))
      : deviceRatio;
    if (this.renderer.getPixelRatio() !== pixelRatio) this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setPixelRatio(pixelRatio);
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.max(1, Math.floor(width * 0.35)), Math.max(1, Math.floor(height * 0.35)));
    }
  }

  private bindEvents(): void {
    const el = this.renderer.domElement;

    el.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    el.addEventListener('wheel', this.handleWheel, { passive: false });
    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = (): void => {
    this.resize();
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.isDragging = true;
    this.dragMoved = false;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    if (Math.hypot(dx, dy) > 4) {
      this.dragMoved = true;
    }
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    if (this.dragMoved) {
      // Pan along isometric ground axes. Release both the camera and the engine voice.
      if (this.followRacerId) this.onDetachCamera?.();
      this.followRacerId = null;
      const panScale = this.zoomDist * 0.0022;
      const right = new THREE.Vector3();
      this.camera.getWorldDirection(right);
      const forward = new THREE.Vector3(right.x, 0, right.z).normalize();
      const side = new THREE.Vector3(-forward.z, 0, forward.x).normalize();

      this.desiredTarget.addScaledVector(side, -dx * panScale);
      this.desiredTarget.addScaledVector(forward, dy * panScale * 1.4);
      this.desiredTarget.x = Math.max(-240, Math.min(240, this.desiredTarget.x));
      this.desiredTarget.z = Math.max(-240, Math.min(240, this.desiredTarget.z));
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.isDragging && !this.dragMoved && this.onSelectRacer) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.raycaster.setFromCamera(ndc, this.camera);
      const targets = Array.from(this.carVisuals.values()).map((v) => v.group);
      const hits = this.raycaster.intersectObjects(targets, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && !obj.userData.racerId) {
          obj = obj.parent;
        }
        if (obj?.userData.racerId) {
          this.onSelectRacer(obj.userData.racerId as string);
        }
      }
    }
    this.isDragging = false;
  };

  private handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.desiredZoom = Math.max(44, Math.min(340, this.desiredZoom + e.deltaY * 0.22));
  };

  public clearDynamic(): void {
    this.clearGroup(this.dynamicGroup);
    for (const v of this.carVisuals.values()) v.labelTex.dispose();
    this.carVisuals.clear();
    this.mineMeshes.clear();
    this.wreckMeshes.clear();

    for (const g of this.projectileMeshes.values()) this.fxGroup.remove(g);
    this.projectileMeshes.clear();
    this.seenBulletIds.clear();
    this.seenHitBurstIds.clear();
    for (const d of this.dropMeshes.values()) this.fxGroup.remove(d.group);
    this.dropMeshes.clear();
    for (const b of this.burstMeshes.values()) this.fxGroup.remove(b.mesh, b.ring);
    this.burstMeshes.clear();
    this.particles = [];
    if (this.smokeInst) this.smokeInst.count = 0;
    if (this.fireInst) this.fireInst.count = 0;
    if (this.sparkInst) this.sparkInst.count = 0;
    if (this.debrisInst) this.debrisInst.count = 0;
    if (this.skidInst) this.skidInst.count = 0;
    if (this.bulletInst) this.bulletInst.count = 0;
  }

  private clearGroup(group: THREE.Group): void {
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
  }

  public dispose(): void {
    this.disposed = true;
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    el.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('resize', this.handleResize);
    for (const tex of this.cachedTextureSet) tex.dispose();
    this.tiledTextureCache.clear();
    this.cachedTextureSet.clear();
    for (const rt of this.envCache.values()) {
      rt.dispose();
    }
    this.envCache.clear();
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    this.renderer.dispose();
    if (el.parentElement === this.container) {
      this.container.removeChild(el);
    }
  }

  // ---- Procedural Canvas Textures (zero external texture files needed!) ----

  private createIndustrialGroundTexture(baseColor = '#18161a'): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 2000; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 254, 254);
    return new THREE.CanvasTexture(c);
  }

  private createPaintedGroundTexture(
    baseColor: string,
    strokes: NonNullable<TrackDefinition['groundPaint']>
  ): THREE.CanvasTexture {
    // Crisp Grid-Snapped Tactile Diorama Tiles (20x20m cells, sharp stone curb borders, ZERO blurry radial gradients!)
    const size = 1024;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, size, size);

    // Crisp Parisian sidewalk flagstone paving grid across base ground
    const worldSpan = 1100;
    const cellMeters = 20;
    const gridN = Math.ceil(worldSpan / cellMeters); // 55x55 grid
    const cellPx = size / gridN;

    ctx.strokeStyle = 'rgba(40, 32, 42, 0.14)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= gridN * 2; i++) {
      const p = i * (cellPx * 0.5);
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    // Rasterize brush strokes cleanly onto the 20x20m architectural tile grid!
    const grid: string[][] = Array.from({ length: gridN }, () => Array(gridN).fill('base'));
    for (const s of strokes) {
      const rSq = s.radius * s.radius;
      const minGx = Math.max(0, Math.floor((s.x - s.radius + worldSpan * 0.5) / cellMeters));
      const maxGx = Math.min(gridN - 1, Math.floor((s.x + s.radius + worldSpan * 0.5) / cellMeters));
      const minGz = Math.max(0, Math.floor((s.z - s.radius + worldSpan * 0.5) / cellMeters));
      const maxGz = Math.min(gridN - 1, Math.floor((s.z + s.radius + worldSpan * 0.5) / cellMeters));
      for (let gx = minGx; gx <= maxGx; gx++) {
        const cx = (gx + 0.5) * cellMeters - worldSpan * 0.5;
        for (let gz = minGz; gz <= maxGz; gz++) {
          const cz = (gz + 0.5) * cellMeters - worldSpan * 0.5;
          if ((cx - s.x) ** 2 + (cz - s.z) ** 2 <= rSq) {
            grid[gx][gz] = s.material;
          }
        }
      }
    }

    const tileStyle: Record<string, { fill: string; curb: string; innerShade: string }> = {
      asphalt: { fill: '#4e4850', curb: '#786e68', innerShade: 'rgba(20,18,24,0.16)' },
      sidewalk: { fill: '#ab9d92', curb: '#c7bab0', innerShade: 'rgba(60,50,55,0.10)' },
      grass: { fill: '#7c7748', curb: '#b8aa9d', innerShade: 'rgba(35,38,18,0.20)' },
      dirt: { fill: '#826754', curb: '#a18c7c', innerShade: 'rgba(35,24,18,0.18)' },
      water: { fill: '#2c5875', curb: '#9c9189', innerShade: 'rgba(12,26,38,0.24)' },
    };

    const curbPx = Math.max(2, cellPx * 0.11);
    for (let gx = 0; gx < gridN; gx++) {
      for (let gz = 0; gz < gridN; gz++) {
        const mat = grid[gx][gz];
        if (mat === 'base') continue;
        const st = tileStyle[mat];
        if (!st) continue;
        const x0 = gx * cellPx;
        const y0 = gz * cellPx;
        ctx.fillStyle = st.fill;
        ctx.fillRect(x0, y0, cellPx + 0.5, cellPx + 0.5);

        // Draw crisp architectural stone curbs ONLY along exposed edges where neighbor differs!
        const diffN = gz === 0 || grid[gx][gz - 1] !== mat;
        const diffS = gz === gridN - 1 || grid[gx][gz + 1] !== mat;
        const diffW = gx === 0 || grid[gx - 1][gz] !== mat;
        const diffE = gx === gridN - 1 || grid[gx + 1][gz] !== mat;

        ctx.fillStyle = st.curb;
        if (diffN) ctx.fillRect(x0, y0, cellPx + 0.5, curbPx);
        if (diffS) ctx.fillRect(x0, y0 + cellPx - curbPx, cellPx + 0.5, curbPx);
        if (diffW) ctx.fillRect(x0, y0, curbPx, cellPx + 0.5);
        if (diffE) ctx.fillRect(x0 + cellPx - curbPx, y0, curbPx, cellPx + 0.5);

        // Subtle crisp inner shadow next to curb (tactile diorama depth!)
        ctx.fillStyle = st.innerShade;
        if (diffN) ctx.fillRect(x0 + curbPx, y0 + curbPx, cellPx - curbPx * 2, curbPx * 0.7);
        if (diffW) ctx.fillRect(x0 + curbPx, y0 + curbPx, curbPx * 0.7, cellPx - curbPx * 2);
      }
    }

    // Subtle organic surface grain
    for (let i = 0; i < 6500; i++) {
      const px = (i * 197 + 31) % size;
      const py = (i * 353 + 17) % size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(28,22,30,0.06)';
      ctx.fillRect(px, py, 2, 2);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  private createAsphaltTexture(baseColor = '#383842'): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle darker racing tire grooves
    ctx.fillStyle = 'rgba(14, 14, 20, 0.34)';
    ctx.fillRect(46, 0, 56, 256);
    ctx.fillRect(154, 0, 56, 256);

    // Grit & weathered cracks
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }

    // Side edge weathered lines
    ctx.fillStyle = 'rgba(240, 234, 214, 0.62)';
    ctx.fillRect(6, 0, 5, 256);
    ctx.fillRect(245, 0, 5, 256);

    // Faint dashed center stripe
    ctx.fillStyle = 'rgba(255, 195, 70, 0.34)';
    ctx.fillRect(126, 20, 4, 90);
    ctx.fillRect(126, 150, 4, 90);

    return new THREE.CanvasTexture(c);
  }

  private createDirtTexture(baseColor = '#332822'): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)';
      ctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
    }
    return new THREE.CanvasTexture(c);
  }

  private createCurbTexture(primary = '#c81d25', secondary = '#e5e5e5'): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = secondary;
    ctx.fillRect(0, 64, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  private createHazardCapTexture(accentHex = '#b93822'): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(36, 0);
    ctx.lineTo(64, 28);
    ctx.lineTo(64, 64);
    ctx.lineTo(28, 64);
    ctx.lineTo(0, 36);
    ctx.closePath();
    ctx.fill();
    return new THREE.CanvasTexture(c);
  }

  private createCheckerTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const size = 16;
    for (let y = 0; y < 64; y += size) {
      for (let x = 0; x < 256; x += size) {
        ctx.fillStyle = (x / size + y / size) % 2 === 0 ? '#f4f4f5' : '#111116';
        ctx.fillRect(x, y, size, size);
      }
    }
    return new THREE.CanvasTexture(c);
  }

  private createOilTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    grad.addColorStop(0, 'rgba(6, 7, 11, 0.96)');
    grad.addColorStop(0.55, 'rgba(20, 14, 34, 0.88)');
    grad.addColorStop(0.8, 'rgba(10, 30, 35, 0.55)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  private createBannerTexture(title: string, subtitle: string, color: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 160;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0d0e14';
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = color;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 144);

    ctx.fillStyle = color;
    ctx.font = 'bold 54px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(title, 256, 86);

    ctx.fillStyle = '#e4e4e7';
    ctx.font = 'bold 26px monospace';
    ctx.fillText(subtitle, 256, 130);
    return new THREE.CanvasTexture(c);
  }
}

export function getArchetypeLabel(archetype: CarArchetypeId): string {
  switch (archetype) {
    case 'interceptor':
      return 'Interceptor';
    case 'tank':
      return 'Tanque';
    case 'showcar':
      return 'Showcar';
    default:
      return 'Padrão';
  }
}
