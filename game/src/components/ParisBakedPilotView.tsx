import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

interface ParisBakedPilotViewProps {
  onBack: () => void;
}

interface PerfStats {
  fps: number;
  drawCalls: number;
  triangles: number;
  status: string;
}

function sampleCornerPath(tNorm: number): { x: number; z: number; yaw: number } {
  // Matches Blender track curve (Blender +Y => Three.js -Z):
  // Entry: (-48, +14) -> (-16, +14) | Arc center (-16, -18), R=32 | Exit: (+16, -18) -> (+16, -48)
  const seg1 = 32;
  const seg2 = Math.PI * 0.5 * 32;
  const seg3 = 30;
  const total = seg1 + seg2 + seg3;
  const d = (((tNorm % 1) + 1) % 1) * total;

  if (d <= seg1) {
    return { x: -48 + d, z: 14, yaw: Math.PI * 0.5 };
  }
  if (d <= seg1 + seg2) {
    const u = (d - seg1) / seg2;
    const a = -Math.PI * 0.5 + u * Math.PI * 0.5;
    const bx = -16 + Math.cos(a) * 32;
    const by = 18 + Math.sin(a) * 32;
    const tx = -Math.sin(a);
    const ty = Math.cos(a);
    // Three.js (x = bx, z = -by), tangent = (tx, -ty)
    return { x: bx, z: -by, yaw: Math.atan2(tx, -ty) };
  }
  const rem = d - seg1 - seg2;
  return { x: 16, z: -(18 + rem), yaw: Math.PI };
}

function createDemoCar(bodyColor: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.72, 4.1),
    new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.45, metalness: 0.45 })
  );
  body.position.y = 0.52;
  g.add(body);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.52, 1.8),
    new THREE.MeshStandardMaterial({ color: 0x161922, roughness: 0.25, metalness: 0.6 })
  );
  cabin.position.set(0, 1.02, -0.2);
  g.add(cabin);

  // Headlight glow beams
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
  for (const sx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), hlMat);
    hl.position.set(sx, 0.54, 2.06);
    g.add(hl);
  }
  const tlMat = new THREE.MeshBasicMaterial({ color: 0xff2244 });
  const tl = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.14, 0.08), tlMat);
  tl.position.set(0, 0.58, -2.06);
  g.add(tl);

  return g;
}

export const ParisBakedPilotView: React.FC<ParisBakedPilotViewProps> = ({ onBack }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [stats, setStats] = useState<PerfStats>({
    fps: 60,
    drawCalls: 0,
    triangles: 0,
    status: 'Carregando paris_baked_pilot.glb...',
  });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090c16);
    scene.fog = new THREE.FogExp2(0x090c16, 0.0042);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(32, w / h, 1, 500);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);

    // ZERO dynamic PointLights! Only 1 light pair for the dynamic demo cars (baked GLB is unlit!).
    const hemi = new THREE.HemisphereLight(0x8ea8e6, 0x3b2820, 1.1);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xcfe0ff, 1.25);
    sun.position.set(45, 70, 55);
    scene.add(sun);

    // Load our single 2-draw-call Cycles-baked GLB!
    const loader = new GLTFLoader();
    loader.load(
      './models/paris/paris_baked_pilot.glb',
      (gltf) => {
        gltf.scene.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            const mat = m.material as THREE.MeshStandardMaterial;
            if (mat && mat.name?.includes('Emissive')) {
              // Vertex-colored unlit emissive so pink neon, cyan signs, amber windows & fire keep exact vibrant hues!
              m.material = new THREE.MeshBasicMaterial({
                vertexColors: true,
                toneMapped: false,
              });
            } else if (mat) {
              // Cycles bake already has full lighting & exposure -> disable double ACES tone-mapping crush!
              mat.toneMapped = false;
              mat.needsUpdate = true;
            }
          }
        });
        scene.add(gltf.scene);
        setStats((s) => ({ ...s, status: 'PRONTO • CYCLES BAKED (0 PointLights)' }));
      },
      undefined,
      (err) => {
        console.error(err);
        setStats((s) => ({ ...s, status: 'Erro ao carregar paris_baked_pilot.glb' }));
      }
    );

    // 2 Demo cars looping through the baked Paris corner!
    const carA = createDemoCar(0xff4422);
    const carB = createDemoCar(0x00d4ff);
    scene.add(carA, carB);

    // Lightweight rising smoke plumes above the two ruined fire pits (Blender Y => Three -Z)
    const smokeGeo = new THREE.DodecahedronGeometry(1.1, 0);
    const smokePuffs: Array<{ mesh: THREE.Mesh; origin: THREE.Vector3; age: number; maxAge: number }> = [];
    const fireOrigins = [new THREE.Vector3(23.5, 1.5, 13.5), new THREE.Vector3(-12.0, 1.4, 32.0)];
    for (const orig of fireOrigins) {
      for (let i = 0; i < 9; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? 0x452a20 : 0x1b1d24,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(smokeGeo, mat);
        scene.add(mesh);
        smokePuffs.push({ mesh, origin: orig, age: (i / 9) * 3.6, maxAge: 3.6 });
      }
    }

    // Orbit / Zoom camera state
    let yaw = 0.72;
    let pitch = 0.72;
    let dist = 94;
    const target = new THREE.Vector3(-4, 3, -2);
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
      yaw -= dx * 0.006;
      pitch = Math.max(0.28, Math.min(1.25, pitch + dy * 0.005));
    };
    const onUp = () => {
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      dist = Math.max(38, Math.min(185, dist + e.deltaY * 0.08));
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
    let last = performance.now();
    let carT = 0;
    let fpsAccum = 0;
    let fpsFrames = 0;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      carT = (carT + dt * 0.19) % 1;
      const pA = sampleCornerPath(carT);
      carA.position.set(pA.x, 0.05, pA.z);
      carA.rotation.y = pA.yaw;

      const pB = sampleCornerPath(carT + 0.12);
      carB.position.set(pB.x + 2.2, 0.05, pB.z - 1.5);
      carB.rotation.y = pB.yaw;

      for (const sp of smokePuffs) {
        sp.age += dt;
        if (sp.age >= sp.maxAge) sp.age = 0;
        const u = sp.age / sp.maxAge;
        sp.mesh.position.set(
          sp.origin.x + Math.sin(u * 4 + sp.origin.x) * 1.4,
          sp.origin.y + u * 16.0,
          sp.origin.z + u * 2.2
        );
        const s = 0.7 + u * 2.6;
        sp.mesh.scale.setScalar(s);
        (sp.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.44;
      }

      camera.position.set(
        target.x + Math.sin(yaw) * Math.cos(pitch) * dist,
        target.y + Math.sin(pitch) * dist,
        target.z + Math.cos(yaw) * Math.cos(pitch) * dist
      );
      camera.lookAt(target);
      renderer.render(scene, camera);

      fpsAccum += dt;
      fpsFrames += 1;
      if (fpsAccum >= 0.4) {
        const fps = Math.round(fpsFrames / fpsAccum);
        const calls = renderer.info.render.calls;
        const tris = renderer.info.render.triangles;
        setStats((prev) => ({ ...prev, fps, drawCalls: calls, triangles: tris }));
        fpsAccum = 0;
        fpsFrames = 0;
      }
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
      if (el.parentElement) el.parentElement.removeChild(el);
    };
  }, []);

  return (
    <div className="relative w-screen h-screen bg-[#090c16] overflow-hidden select-none">
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      <div className="fixed top-4 left-4 z-20 p-3.5 rounded-xl bg-zinc-950/90 border border-fuchsia-500/45 text-zinc-100 font-mono text-xs space-y-1.5 shadow-2xl max-w-sm">
        <div className="flex items-center justify-between gap-4">
          <span className="font-black text-fuchsia-300 tracking-wide">
            PARIS PILOTO • CYCLES BAKED
          </span>
          <button
            onClick={onBack}
            className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-[11px] cursor-pointer"
          >
            VOLTAR
          </button>
        </div>
        <div className="text-[11px] text-zinc-400">{stats.status}</div>
        <div className="grid grid-cols-3 gap-2 pt-1">
          <div className="p-1.5 rounded bg-zinc-900 border border-emerald-500/35 text-center">
            <div className="text-[10px] text-zinc-400">FPS</div>
            <div className="text-sm font-black text-emerald-400">{stats.fps}</div>
          </div>
          <div className="p-1.5 rounded bg-zinc-900 border border-cyan-500/35 text-center">
            <div className="text-[10px] text-zinc-400">DRAW CALLS</div>
            <div className="text-sm font-black text-cyan-300">{stats.drawCalls}</div>
          </div>
          <div className="p-1.5 rounded bg-zinc-900 border border-amber-500/35 text-center">
            <div className="text-[10px] text-zinc-400">TRIS</div>
            <div className="text-sm font-black text-amber-300">{stats.triangles.toLocaleString()}</div>
          </div>
        </div>
        <div className="text-[10px] text-zinc-400 pt-1">
          Arraste para girar • Scroll para zoom • 0 PointLights dinâmicas
        </div>
      </div>
    </div>
  );
};
