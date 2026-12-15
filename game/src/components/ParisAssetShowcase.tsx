import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  Box,
  Compass,
  Grid3X3,
  Image as ImageIcon,
  Moon,
  Play,
  RotateCw,
  Sun,
  Sunset,
} from 'lucide-react';
import {
  countObjectTriangles,
  createParisHaussmannBlock,
  type ParisBlockVariant,
} from '../renderer/assets/ParisHaussmannBlock';
import { createModularParisHouse } from '../renderer/assets/ParisStyleCompare';
import {
  createParisCyberRuinDiorama,
  type NeonThemeId,
} from '../renderer/assets/ParisCyberRuinDiorama';

interface ParisAssetShowcaseProps {
  onBack: () => void;
  onOpenParisRace: () => void;
}

type ShowcaseMode =
  | 'cyber_ref'
  | 'compare_iso'
  | 'street_flat'
  | 'street_textured'
  | 'block_trio'
  | ParisBlockVariant;

type LightingMood = 'day' | 'sunset' | 'night';

const LIGHTING_PRESETS: Record<
  LightingMood,
  {
    label: string;
    bg: number;
    sunColor: number;
    sunIntensity: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    rimIntensity: number;
  }
> = {
  day: {
    label: 'Dia Nublado',
    bg: 0x242a34,
    sunColor: 0xfff5e4,
    sunIntensity: 2.35,
    hemiSky: 0xcbd5e1,
    hemiGround: 0x4b4238,
    hemiIntensity: 1.35,
    rimIntensity: 0.55,
  },
  sunset: {
    label: 'Pôr do Sol',
    bg: 0x16131c,
    sunColor: 0xffd09c,
    sunIntensity: 2.2,
    hemiSky: 0x8ea8db,
    hemiGround: 0x3b261c,
    hemiIntensity: 1.15,
    rimIntensity: 0.75,
  },
  night: {
    label: 'Noite 2077',
    bg: 0x090a12,
    sunColor: 0xb8ceff,
    sunIntensity: 1.35,
    hemiSky: 0x6f8ec9,
    hemiGround: 0x261a14,
    hemiIntensity: 0.9,
    rimIntensity: 0.95,
  },
};

export const ParisAssetShowcase: React.FC<ParisAssetShowcaseProps> = ({
  onBack,
  onOpenParisRace,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<ShowcaseMode>('cyber_ref');
  const [lighting, setLighting] = useState<LightingMood>('night');
  const [neonTheme, setNeonTheme] = useState<NeonThemeId>('cyber_magenta');
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [showTextures, setShowTextures] = useState<boolean>(false);
  const [triStats, setTriStats] = useState<{ total: number; left?: number; right?: number }>({ total: 0 });

  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;

  const sceneBundleRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    assetGroup: THREE.Group;
    sunLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    rimLight: THREE.DirectionalLight;
    orbit: { yaw: number; pitch: number; dist: number; targetY: number };
  } | null>(null);

  const snapToGameIsometric = () => {
    const b = sceneBundleRef.current;
    if (!b) return;
    // Exact Mad Earth isometric angle (~38 deg azimuth, ~47 deg elevation!)
    b.orbit.yaw = 0.62;
    b.orbit.pitch = 0.78;
    b.orbit.dist = mode === 'compare_iso' ? 54 : mode.startsWith('street_') ? 68 : 48;
    b.orbit.targetY = 7.5;
    setAutoRotate(false);
  };

  // Mount Three.js studio once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(LIGHTING_PRESETS.day.bg);
    scene.fog = new THREE.FogExp2(LIGHTING_PRESETS.day.bg, 0.0018);

    const camera = new THREE.PerspectiveCamera(40, w / h, 0.5, 600);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.appendChild(renderer.domElement);

    const hemiLight = new THREE.HemisphereLight(0xcbd5e1, 0x4b4238, 1.35);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff5e4, 2.35);
    sunLight.position.set(55, 82, 52);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    const sd = 85;
    sunLight.shadow.camera.left = -sd;
    sunLight.shadow.camera.right = sd;
    sunLight.shadow.camera.top = sd;
    sunLight.shadow.camera.bottom = -sd;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 260;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x6b9cff, 0.55);
    rimLight.position.set(-60, 40, -55);
    scene.add(rimLight);

    // Subtle studio floor
    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(86, 88, 1.2, 48),
      new THREE.MeshStandardMaterial({ color: 0x1b1d24, roughness: 0.95, metalness: 0.05 })
    );
    ground.position.y = -0.7;
    ground.receiveShadow = true;
    scene.add(ground);

    const grid = new THREE.GridHelper(150, 30, 0x3f3f46, 0x26262c);
    grid.position.y = -0.08;
    scene.add(grid);

    const assetGroup = new THREE.Group();
    scene.add(assetGroup);

    // Start directly framed on the exact isometric angle of the reference!
    const orbit = { yaw: Math.PI / 4, pitch: 0.52, dist: 33, targetY: 7.2 };
    sceneBundleRef.current = {
      scene,
      camera,
      renderer,
      assetGroup,
      sunLight,
      hemiLight,
      rimLight,
      orbit,
    };

    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      orbit.yaw -= dx * 0.008;
      orbit.pitch = Math.max(0.08, Math.min(1.32, orbit.pitch + dy * 0.007));
    };
    const onUp = () => {
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      orbit.dist = Math.max(20, Math.min(130, orbit.dist + e.deltaY * 0.05));
    };

    const el = renderer.domElement;
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    el.addEventListener('wheel', onWheel, { passive: false });

    const ro = new ResizeObserver(() => {
      const nw = Math.max(1, container.clientWidth);
      const nh = Math.max(1, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let rafId = 0;
    let lastT = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
      lastT = now;
      if (autoRotateRef.current && !dragging) {
        orbit.yaw += dt * 0.22;
      }
      const horiz = Math.cos(orbit.pitch) * orbit.dist;
      camera.position.set(
        Math.sin(orbit.yaw) * horiz,
        orbit.targetY + Math.sin(orbit.pitch) * orbit.dist,
        Math.cos(orbit.yaw) * horiz
      );
      camera.lookAt(0, orbit.targetY, 0);
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      el.removeEventListener('wheel', onWheel);
      renderer.dispose();
      if (el.parentNode) el.parentNode.removeChild(el);
      sceneBundleRef.current = null;
    };
  }, []);

  // Rebuild displayed models whenever mode changes
  useEffect(() => {
    const b = sceneBundleRef.current;
    if (!b) return;
    while (b.assetGroup.children.length > 0) {
      b.assetGroup.remove(b.assetGroup.children[0]);
    }

    if (mode === 'cyber_ref') {
      const diorama = createParisCyberRuinDiorama({ neonTheme });
      b.assetGroup.add(diorama);
      b.orbit.yaw = Math.PI / 4;
      b.orbit.pitch = 0.52;
      b.orbit.dist = 33;
      b.orbit.targetY = 7.2;
      setTriStats({ total: countObjectTriangles(diorama) });
      return;
    }

    if (mode === 'compare_iso') {
      // SIDE-BY-SIDE ISOMETRIC COMPARISON:
      // Left (-X): Pure Stylized Low-Poly + Color (Awning, Roof, Chimneys, Sidewalk, Tree)
      // Right (+X): Exact Same Modular House + 100% Bespoke Textures (Facade, Mansard, Rooftop, Brick Chimneys, Cobble Ground, Tree)
      const leftHouse = createModularParisHouse({
        mode: 'flat_lowpoly',
        width: 14.5,
        depth: 12.0,
        wallHeight: 14.8,
        awningColor: '#9e202f',
        seed: 2077,
        includeTree: true,
        includeSidewalk: true,
      });
      leftHouse.position.set(-14.5, 0, 0);
      b.assetGroup.add(leftHouse);

      const rightHouse = createModularParisHouse({
        mode: 'textured',
        width: 14.5,
        depth: 12.0,
        wallHeight: 14.8,
        awningColor: '#9e202f',
        facadeVariant: 0,
        seed: 2077,
        includeTree: true,
        includeSidewalk: true,
      });
      rightHouse.position.set(14.5, 0, 0);
      b.assetGroup.add(rightHouse);

      b.orbit.yaw = 0.48;
      b.orbit.pitch = 0.72;
      b.orbit.dist = 54;
      b.orbit.targetY = 7.5;

      const lt = countObjectTriangles(leftHouse);
      const rt = countObjectTriangles(rightHouse);
      setTriStats({ total: lt + rt, left: lt, right: rt });
      return;
    }

    if (mode === 'street_flat' || mode === 'street_textured') {
      // Procedural 4-building Parisian boulevard block proving seamless modular generation!
      const styleMode = mode === 'street_flat' ? 'flat_lowpoly' : 'textured';
      const specs = [
        { w: 13.5, d: 12.0, h: 14.2, awning: '#9e202f', f: 0 as const, seed: 101 },
        { w: 15.0, d: 12.4, h: 15.6, awning: '#1f5c4d', f: 1 as const, seed: 202 },
        { w: 13.0, d: 11.8, h: 13.8, awning: '#22416e', f: 0 as const, seed: 303 },
        { w: 14.5, d: 12.2, h: 15.0, awning: '#8c4e1f', f: 1 as const, seed: 404 },
      ];
      let cursorX = -27.5;
      specs.forEach((sp, idx) => {
        const house = createModularParisHouse({
          mode: styleMode,
          width: sp.w,
          depth: sp.d,
          wallHeight: sp.h,
          awningColor: sp.awning,
          facadeVariant: sp.f,
          seed: sp.seed,
          includeTree: idx % 2 === 0,
          includeSidewalk: true,
        });
        house.position.set(cursorX + sp.w * 0.5, 0, 0);
        b.assetGroup.add(house);
        cursorX += sp.w + 0.35;
      });

      b.orbit.yaw = 0.56;
      b.orbit.pitch = 0.74;
      b.orbit.dist = 72;
      b.orbit.targetY = 7.5;
      setTriStats({ total: countObjectTriangles(b.assetGroup) });
      return;
    }

    if (mode === 'block_trio') {
      const b1 = createParisHaussmannBlock({
        width: 24,
        depth: 18,
        wallHeight: 16.5,
        variant: 'rotunda',
        facadeIndex: 0,
        seed: 2077,
        accentGlowColor: '#ff5500',
      });
      b1.position.set(-16, 0, -2);
      b.assetGroup.add(b1);

      const b2 = createParisHaussmannBlock({
        width: 28,
        depth: 22,
        wallHeight: 17.5,
        variant: 'courtyard',
        facadeIndex: 1,
        seed: 1853,
        accentGlowColor: '#00e5ff',
      });
      b2.position.set(17, 0, -6);
      b2.rotation.y = -0.12;
      b.assetGroup.add(b2);

      const b3 = createParisHaussmannBlock({
        width: 20,
        depth: 20,
        wallHeight: 15.5,
        variant: 'wedge',
        facadeIndex: 0,
        seed: 1789,
        accentGlowColor: '#ff4d94',
      });
      b3.position.set(4, 0, 21);
      b3.rotation.y = 0.28;
      b.assetGroup.add(b3);

      b.orbit.dist = 66;
      b.orbit.targetY = 9;
      setTriStats({ total: countObjectTriangles(b.assetGroup) });
      return;
    }

    const dims =
      mode === 'courtyard'
        ? { w: 28, d: 22, h: 17.5, facade: 1 as const, seed: 1853 }
        : mode === 'wedge'
          ? { w: 20, d: 20, h: 16, facade: 0 as const, seed: 1789 }
          : { w: 24, d: 18, h: 16.5, facade: 0 as const, seed: 2077 };

    const solo = createParisHaussmannBlock({
      width: dims.w,
      depth: dims.d,
      wallHeight: dims.h,
      variant: mode,
      facadeIndex: dims.facade,
      seed: dims.seed,
      accentGlowColor: '#ff5500',
    });
    b.assetGroup.add(solo);
    b.orbit.dist = 42;
    b.orbit.targetY = 9.5;
    setTriStats({ total: countObjectTriangles(b.assetGroup) });
  }, [mode, neonTheme]);

  // Apply lighting mood
  useEffect(() => {
    const b = sceneBundleRef.current;
    if (!b) return;
    const p = LIGHTING_PRESETS[lighting];
    b.scene.background = new THREE.Color(p.bg);
    b.scene.fog = new THREE.FogExp2(p.bg, 0.0018);
    b.sunLight.color.setHex(p.sunColor);
    b.sunLight.intensity = p.sunIntensity;
    b.hemiLight.color.setHex(p.hemiSky);
    b.hemiLight.groundColor.setHex(p.hemiGround);
    b.hemiLight.intensity = p.hemiIntensity;
    b.rimLight.intensity = p.rimIntensity;
  }, [lighting]);

  // Toggle wireframe cleanly across all meshes
  useEffect(() => {
    const b = sceneBundleRef.current;
    if (!b) return;
    b.assetGroup.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mat) => {
        if ('wireframe' in mat) {
          (mat as THREE.MeshStandardMaterial).wireframe = wireframe;
        }
      });
    });
  }, [wireframe, mode]);

  return (
    <div className="w-screen h-screen bg-[#08090e] text-zinc-100 flex flex-col overflow-hidden select-none">
      {/* HEADER */}
      <header className="h-14 px-4 bg-[#0d0f18] border-b border-orange-500/35 flex items-center justify-between gap-3 shrink-0 font-mono">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onBack}
            className="px-2.5 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> VOLTAR
          </button>
          <div className="truncate">
            <div className="text-xs font-black text-orange-400 tracking-wider uppercase flex items-center gap-1.5">
              <Box className="w-4 h-4" /> LAB 3D • COMPARATIVO ISOMÉTRICO (LOW-POLY COR vs TEXTURIZADO)
            </div>
            <div className="text-[10px] text-zinc-400">
              {mode === 'compare_iso' && triStats.left && triStats.right ? (
                <>
                  ESQ (Cor): <span className="text-sky-300 font-bold">{triStats.left.toLocaleString('pt-BR')} tris</span> •
                  DIR (Textura): <span className="text-emerald-400 font-bold">{triStats.right.toLocaleString('pt-BR')} tris</span> •
                  Kit compartilhado: <span className="text-amber-300 font-bold">5 texturas (~4.3 MB p/ cidade inteira)</span>
                </>
              ) : (
                <>
                  Malha modular procedural •{' '}
                  <span className="text-emerald-400 font-bold">{triStats.total.toLocaleString('pt-BR')} triângulos</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs shrink-0">
          <button
            onClick={snapToGameIsometric}
            title="Voltar exatamente para o ângulo isométrico da câmera de corrida do Mad Earth"
            className="px-2.5 py-1.5 rounded border border-amber-500/50 bg-amber-950/50 hover:bg-amber-900/60 text-amber-200 font-bold flex items-center gap-1 cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5" /> Ângulo do Jogo
          </button>

          <button
            onClick={() => setShowTextures((v) => !v)}
            className={`px-2.5 py-1.5 rounded border font-bold flex items-center gap-1 cursor-pointer ${
              showTextures
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" /> Texturas
          </button>

          <button
            onClick={() => setWireframe((v) => !v)}
            className={`px-2.5 py-1.5 rounded border font-bold flex items-center gap-1 cursor-pointer ${
              wireframe
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" /> Wireframe
          </button>

          <button
            onClick={() => setAutoRotate((v) => !v)}
            className={`px-2.5 py-1.5 rounded border font-bold flex items-center gap-1 cursor-pointer ${
              autoRotate
                ? 'bg-orange-500/20 border-orange-400 text-orange-200'
                : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5" /> Girar
          </button>

          <button
            onClick={onOpenParisRace}
            className="px-3 py-1.5 rounded bg-orange-600 hover:bg-orange-500 border border-orange-300/60 text-white font-black flex items-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" /> PARIS 2077
          </button>
        </div>
      </header>

      {/* SUBBAR: MODES + LIGHTING */}
      <div className="px-4 py-2 bg-[#0a0c13] border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-zinc-500 uppercase font-bold mr-1">Teste:</span>
          {(
            [
              { id: 'cyber_ref', label: '🔥 Dark Neon (Sua Ref!)' },
              { id: 'compare_iso', label: '⚖️ Lado a Lado (Cor vs Textura)' },
              { id: 'street_flat', label: '🏘️ Rua (Cor)' },
              { id: 'street_textured', label: '🏚️ Rua (Textura)' },
              { id: 'block_trio', label: '🏛️ Quarteirão 3 Variantes' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => setMode(item.id)}
              className={`px-2.5 py-1 rounded border cursor-pointer transition-colors ${
                mode === item.id
                  ? 'bg-orange-500/25 border-orange-400 text-orange-200 font-bold'
                  : 'bg-zinc-900/80 border-zinc-800 text-zinc-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {mode === 'cyber_ref' && (
            <div className="flex items-center gap-1 mr-2 pr-2 border-r border-zinc-800">
              <span className="text-zinc-500 uppercase font-bold">Neon:</span>
              {(
                [
                  { id: 'cyber_magenta', label: 'Magenta/Cyan', cls: 'text-pink-300 border-pink-500/60 bg-pink-950/50' },
                  { id: 'toxic_orange', label: 'Laranja/Verde', cls: 'text-lime-300 border-lime-500/60 bg-lime-950/50' },
                  { id: 'blood_amber', label: 'Sangue/Âmbar', cls: 'text-red-300 border-red-500/60 bg-red-950/50' },
                ] as const
              ).map((nt) => (
                <button
                  key={nt.id}
                  onClick={() => setNeonTheme(nt.id)}
                  className={`px-2 py-1 rounded border cursor-pointer ${
                    neonTheme === nt.id ? `${nt.cls} font-bold` : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                  }`}
                >
                  {nt.label}
                </button>
              ))}
            </div>
          )}
          <span className="text-zinc-500 uppercase font-bold mr-1">Luz:</span>
          <button
            onClick={() => setLighting('day')}
            className={`px-2 py-1 rounded border flex items-center gap-1 cursor-pointer ${
              lighting === 'day'
                ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-bold'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400'
            }`}
          >
            <Sun className="w-3 h-3" /> Dia
          </button>
          <button
            onClick={() => setLighting('sunset')}
            className={`px-2 py-1 rounded border flex items-center gap-1 cursor-pointer ${
              lighting === 'sunset'
                ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-bold'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400'
            }`}
          >
            <Sunset className="w-3 h-3" /> Pôr do Sol
          </button>
          <button
            onClick={() => setLighting('night')}
            className={`px-2 py-1 rounded border flex items-center gap-1 cursor-pointer ${
              lighting === 'night'
                ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200 font-bold'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400'
            }`}
          >
            <Moon className="w-3 h-3" /> Noite
          </button>
        </div>
      </div>

      {/* VIEWPORT + LABELS + OPTIONAL TEXTURE SHEET DRAWER */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        <div
          ref={mountRef}
          className="flex-1 relative cursor-grab active:cursor-grabbing overflow-hidden"
        />

        {/* Floating Side-by-Side Labels in Compare Mode */}
        {mode === 'compare_iso' && (
          <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-4 font-mono">
            <div className="px-3 py-1.5 rounded-lg bg-black/80 border border-sky-500/60 text-xs">
              <div className="text-sky-300 font-black">⬅️ ESTILO A: LOW-POLY ESTILIZADO &amp; COR</div>
              <div className="text-[10px] text-zinc-400">
                Janelas 3D reais • Toldo listrado • Telhado/Chaminés • Árvore &amp; calçada chapadas
              </div>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-black/80 border border-emerald-500/60 text-xs text-right">
              <div className="text-emerald-300 font-black">ESTILO B: LOW-POLY + TEXTURAS EM TUDO ➡️</div>
              <div className="text-[10px] text-zinc-400">
                Fachada suja • Teto texturizado • Chaminé tijolo/fuligem • Paralelepípedo &amp; árvore
              </div>
            </div>
          </div>
        )}

        {showTextures && (
          <aside className="w-72 bg-[#0b0d15] border-l border-zinc-800 p-3 overflow-y-auto font-mono text-[11px] space-y-3 shrink-0">
            <div className="text-cyan-300 font-bold uppercase tracking-wider">
              Kit Completo (5 Texturas)
            </div>
            <div>
              <div className="text-zinc-400 mb-1">1. Fachada A (5 andares + pichação)</div>
              <img src="./textures/paris/haussmann_facade_a.jpg" alt="Fachada A" className="w-full rounded border border-zinc-700" />
            </div>
            <div>
              <div className="text-zinc-400 mb-1">2. Fachada B (buraco + hera)</div>
              <img src="./textures/paris/haussmann_facade_b.jpg" alt="Fachada B" className="w-full rounded border border-zinc-700" />
            </div>
            <div>
              <div className="text-zinc-400 mb-1">3. Mansarda Zinco (rasgada)</div>
              <img src="./textures/paris/haussmann_mansard.jpg" alt="Mansarda" className="w-full rounded border border-zinc-700" />
            </div>
            <div>
              <div className="text-zinc-400 mb-1">4. Topo / Laje do Teto (NOVO!)</div>
              <img src="./textures/paris/haussmann_rooftop.jpg" alt="Topo Teto" className="w-full rounded border border-zinc-700" />
            </div>
            <div>
              <div className="text-zinc-400 mb-1">5. Chão Paralelepípedo (NOVO!)</div>
              <img src="./textures/paris/paris_cobble_ground.jpg" alt="Chão Paris" className="w-full rounded border border-zinc-700" />
            </div>
          </aside>
        )}

        <div className="pointer-events-none absolute bottom-3 left-3 px-3 py-1.5 rounded bg-black/75 border border-zinc-800 text-[11px] font-mono text-zinc-300">
          🖱️ Arraste para girar 360° • Scroll para dar Zoom • Clique em &quot;Rua Procedural&quot; para ver 4 prédios lado a lado!
        </div>
      </div>
    </div>
  );
};
