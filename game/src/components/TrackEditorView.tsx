import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Eraser,
  Flame,
  Image as ImageIcon,
  Layers,
  MousePointer2,
  Play,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CustomTrackBlueprint,
  TrackBillboard,
  TrackProp,
  TrackPropKind,
  TrackThemePresetId,
} from '../sim/types';
import {
  analyzeTrackPinchRisks,
  buildTrackFromBlueprint,
  deleteCustomTrackBlueprint,
  getBuiltInBlueprint,
  loadCustomTrackBlueprints,
  saveCustomTrackBlueprint,
  smoothControlPoints,
  TRACK_CATALOG,
  TRACK_THEME_PRESETS,
  type Vec2,
} from '../sim/tracks';
import { RaceScene } from '../renderer/RaceScene';

interface TrackEditorViewProps {
  onBack: () => void;
  onTestTrack: (trackId: string) => void;
}

type EditorTool =
  | 'spline'
  | 'erase'
  | 'grandstand'
  | 'pit_garage'
  | 'jumbotron'
  | 'tire_stack'
  | 'crane'
  | 'radar_dish'
  | 'ruin_block'
  | 'cooling_tower'
  | 'chimney'
  | 'wreck_pile'
  | 'billboard'
  | 'oil'
  | 'custom_glb';

interface ToolCatalogEntry {
  id: EditorTool;
  label: string;
  short: string;
  color: string;
  group: 'edit' | 'stadium' | 'industrial' | 'track';
  defaultScale?: { x: number; y: number; z: number };
}

const TOOL_CATALOG: ToolCatalogEntry[] = [
  { id: 'spline', label: 'Traçado (Pontos)', short: 'PTS', color: '#22c55e', group: 'edit' },
  { id: 'erase', label: 'Apagar Objeto', short: 'DEL', color: '#ef4444', group: 'edit' },

  { id: 'grandstand', label: 'Arquibancada', short: 'ARQ', color: '#f97316', group: 'stadium', defaultScale: { x: 14, y: 12, z: 34 } },
  { id: 'pit_garage', label: 'Boxes / Pit Lane', short: 'PIT', color: '#38bdf8', group: 'stadium', defaultScale: { x: 12, y: 7, z: 38 } },
  { id: 'jumbotron', label: 'Telão 8K', short: '8K', color: '#a855f7', group: 'stadium', defaultScale: { x: 18, y: 20, z: 4 } },
  { id: 'billboard', label: 'Outdoor / Placa', short: 'OUT', color: '#facc15', group: 'stadium' },
  { id: 'radar_dish', label: 'Radar 8K', short: 'RAD', color: '#06b6d4', group: 'stadium', defaultScale: { x: 6, y: 12, z: 6 } },

  { id: 'crane', label: 'Guindaste', short: 'GUI', color: '#eab308', group: 'industrial', defaultScale: { x: 4, y: 28, z: 4 } },
  { id: 'ruin_block', label: 'Ruína Urbana', short: 'RUI', color: '#94a3b8', group: 'industrial', defaultScale: { x: 24, y: 28, z: 22 } },
  { id: 'cooling_tower', label: 'Torre Resfriamento', short: 'TOR', color: '#fb7185', group: 'industrial', defaultScale: { x: 14, y: 26, z: 14 } },
  { id: 'chimney', label: 'Chaminé Fumegante', short: 'CHA', color: '#a1a1aa', group: 'industrial', defaultScale: { x: 5, y: 30, z: 5 } },
  { id: 'wreck_pile', label: 'Monte de Sucata', short: 'SUC', color: '#b45309', group: 'industrial', defaultScale: { x: 11, y: 5, z: 11 } },

  { id: 'tire_stack', label: 'Barreira de Pneus', short: 'PNE', color: '#71717a', group: 'track', defaultScale: { x: 5, y: 2.2, z: 5 } },
  { id: 'oil', label: 'Poça de Óleo', short: 'OLE', color: '#c084fc', group: 'track' },
  { id: 'custom_glb', label: 'Modelo 3D (.glb)', short: 'GLB', color: '#34d399', group: 'track', defaultScale: { x: 10, y: 14, z: 10 } },
];

const WORLD_MIN = -255;
const WORLD_MAX = 255;
const WORLD_SPAN = WORLD_MAX - WORLD_MIN;

function createStarterBlueprint(): CustomTrackBlueprint {
  return {
    id: `custom-${Date.now().toString(36)}`,
    name: 'CIRCUITO GALÁCTICO 01',
    subtitle: 'Traçado Customizado // Arena Mad Earth 8K',
    profileTag: 'Customizado',
    themePresetId: 'paris',
    controlPoints: [
      { x: -135, z: 85 },
      { x: -155, z: -20 },
      { x: -130, z: -115 },
      { x: -35, z: -150 },
      { x: 65, z: -135 },
      { x: 145, z: -85 },
      { x: 155, z: 15 },
      { x: 112, z: 78 },
      { x: 46, z: 62 },
      { x: -18, z: 108 },
      { x: -85, z: 135 },
    ],
    trackWidth: 19.5,
    shoulderWidth: 4.2,
    oilSpecs: [
      { tNorm: 0.34, lateralFraction: 0.15, radius: 3.8 },
      { tNorm: 0.72, lateralFraction: -0.2, radius: 3.8 },
    ],
    billboards: [
      { x: -8, z: -182, rotationY: 0, title: 'MAD EARTH', subtitle: 'ARENA CUSTOM 8K', color: '#ff5500' },
      { x: 185, z: -15, rotationY: -Math.PI / 2, title: 'MOLLY', subtitle: 'PQ O Q VC QUER TA MOLE', color: '#facc15' },
    ],
    props: [
      { kind: 'grandstand', x: -190, z: 15, scaleX: 14, scaleY: 12, scaleZ: 36, rotationY: Math.PI / 2 },
      { kind: 'jumbotron', x: 32, z: -65, scaleX: 18, scaleY: 20, scaleZ: 4, rotationY: 0.4 },
      { kind: 'radar_dish', x: -50, z: -25, scaleX: 6, scaleY: 12, scaleZ: 6, rotationY: 0 },
      { kind: 'crane', x: 185, z: 95, scaleX: 4, scaleY: 28, scaleZ: 4, rotationY: -0.8 },
    ],
  };
}

function evalCatmullRomLocal(points: Vec2[], tNorm: number): Vec2 {
  const n = points.length;
  const scaled = (((tNorm % 1) + 1) % 1) * n;
  const i1 = Math.floor(scaled) % n;
  const u = scaled - Math.floor(scaled);

  const p0 = points[(i1 - 1 + n) % n];
  const p1 = points[i1];
  const p2 = points[(i1 + 1) % n];
  const p3 = points[(i1 + 2) % n];

  const u2 = u * u;
  const u3 = u2 * u;

  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * u +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3),
    z:
      0.5 *
      (2 * p1.z +
        (-p0.z + p2.z) * u +
        (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * u2 +
        (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * u3),
  };
}

function getPropColor(kind: TrackPropKind): string {
  return TOOL_CATALOG.find((t) => t.id === kind)?.color ?? '#94a3b8';
}

function getPropShort(kind: TrackPropKind): string {
  return TOOL_CATALOG.find((t) => t.id === kind)?.short ?? 'OBJ';
}

export const TrackEditorView: React.FC<TrackEditorViewProps> = ({ onBack, onTestTrack }) => {
  const [blueprint, setBlueprint] = useState<CustomTrackBlueprint>(() => {
    const saved = loadCustomTrackBlueprints();
    return saved.length > 0 ? saved[0] : createStarterBlueprint();
  });
  const [savedTracks, setSavedTracks] = useState<CustomTrackBlueprint[]>(() => loadCustomTrackBlueprints());
  const [tool, setTool] = useState<EditorTool>('spline');
  const [selectedPtIdx, setSelectedPtIdx] = useState<number | null>(null);
  const [draggingPtIdx, setDraggingPtIdx] = useState<number | null>(null);

  // Tool customization options
  const [billboardTitle, setBillboardTitle] = useState<string>('MAD EARTH');
  const [billboardSubtitle, setBillboardSubtitle] = useState<string>('AO VIVO EM 8K');
  const [billboardColor, setBillboardColor] = useState<string>('#ff5500');
  const [customGlbUrl, setCustomGlbUrl] = useState<string>('./models/props/meu_modelo.glb');
  const [customGlbHeight, setCustomGlbHeight] = useState<number>(14);

  // Background Reference Image overlay for tracing
  const [bgImageUrl, setBgImageUrl] = useState<string | null>(null);
  const [bgOpacity, setBgOpacity] = useState<number>(0.38);
  const [bgScale, setBgScale] = useState<number>(1.0);

  // Toast feedback
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 2800);
  };

  // Build real TrackDefinition & pinch risk diagnostics live
  const builtTrack = useMemo(() => buildTrackFromBlueprint(blueprint), [blueprint]);
  const pinchAnalysis = useMemo(
    () => analyzeTrackPinchRisks(blueprint.controlPoints, blueprint.trackWidth, blueprint.shoulderWidth),
    [blueprint.controlPoints, blueprint.trackWidth, blueprint.shoulderWidth]
  );

  // SVG 2D Canvas Ref
  const svgRef = useRef<SVGSVGElement | null>(null);

  // LIVE 3D Preview Refs
  const previewMountRef = useRef<HTMLDivElement | null>(null);
  const previewSceneRef = useRef<RaceScene | null>(null);

  // Mount RaceScene once for the Live 3D Preview
  useEffect(() => {
    const container = previewMountRef.current;
    if (!container) return;

    const scene = new RaceScene(container);
    previewSceneRef.current = scene;
    scene.loadTrack(builtTrack);

    let rafId = 0;
    let lastTime = performance.now();
    const animate = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      scene.renderPreviewFrame(dt);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    const ro = new ResizeObserver(() => {
      scene.resize();
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      scene.dispose();
      previewSceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced sync of blueprint changes into the Live 3D Scene
  useEffect(() => {
    const timer = window.setTimeout(() => {
      previewSceneRef.current?.loadTrack(builtTrack);
    }, 85);
    return () => window.clearTimeout(timer);
  }, [builtTrack]);

  // Convert pointer event to world (x, z) inside [-255, 255]
  const clientToWorld = (clientX: number, clientY: number): Vec2 | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    // Account for preserveAspectRatio="xMidYMid meet"
    const scale = Math.min(rect.width / WORLD_SPAN, rect.height / WORLD_SPAN);
    const renderedW = WORLD_SPAN * scale;
    const renderedH = WORLD_SPAN * scale;
    const offsetX = rect.left + (rect.width - renderedW) * 0.5;
    const offsetY = rect.top + (rect.height - renderedH) * 0.5;
    const x = WORLD_MIN + (clientX - offsetX) / scale;
    const z = WORLD_MIN + (clientY - offsetY) / scale;
    return {
      x: Math.round(Math.max(WORLD_MIN + 10, Math.min(WORLD_MAX - 10, x)) * 2) / 2,
      z: Math.round(Math.max(WORLD_MIN + 10, Math.min(WORLD_MAX - 10, z)) * 2) / 2,
    };
  };

  const findNearestSample = (wx: number, wz: number) => {
    let bestIdx = 0;
    let bestDistSq = Infinity;
    for (let i = 0; i < builtTrack.samples.length; i++) {
      const s = builtTrack.samples[i];
      const dx = s.x - wx;
      const dz = s.z - wz;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
    return { sample: builtTrack.samples[bestIdx], dist: Math.sqrt(bestDistSq), index: bestIdx };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button === 2) return; // Right-click handled by onContextMenu
    const world = clientToWorld(e.clientX, e.clientY);
    if (!world) return;

    if (tool === 'spline') {
      // 1. Check if grabbing an existing control point
      const hitIdx = blueprint.controlPoints.findIndex(
        (p) => Math.hypot(p.x - world.x, p.z - world.z) <= 13
      );
      if (hitIdx >= 0) {
        setSelectedPtIdx(hitIdx);
        setDraggingPtIdx(hitIdx);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }

      // 2. Otherwise check if clicking along the spline curve -> insert a new control point right there!
      const n = blueprint.controlPoints.length;
      const dense = 260;
      let bestT = 0;
      let bestD = Infinity;
      for (let i = 0; i < dense; i++) {
        const t = i / dense;
        const p = evalCatmullRomLocal(blueprint.controlPoints, t);
        const d = Math.hypot(p.x - world.x, p.z - world.z);
        if (d < bestD) {
          bestD = d;
          bestT = t;
        }
      }
      if (bestD <= 24) {
        const insertAt = (Math.floor(bestT * n) + 1) % (n + 1);
        const nextPts = [...blueprint.controlPoints];
        nextPts.splice(insertAt, 0, world);
        setBlueprint((prev) => ({ ...prev, controlPoints: nextPts }));
        setSelectedPtIdx(insertAt);
        setDraggingPtIdx(insertAt);
        e.currentTarget.setPointerCapture(e.pointerId);
      } else {
        setSelectedPtIdx(null);
      }
      return;
    }

    if (tool === 'erase') {
      // Remove closest prop, billboard, or oil spot within 22m
      let bestType: 'prop' | 'billboard' | 'oil' | null = null;
      let bestIdx = -1;
      let bestDist = 24;

      blueprint.props.forEach((p, idx) => {
        const d = Math.hypot(p.x - world.x, p.z - world.z);
        if (d < bestDist) {
          bestDist = d;
          bestType = 'prop';
          bestIdx = idx;
        }
      });
      blueprint.billboards.forEach((b, idx) => {
        const d = Math.hypot(b.x - world.x, b.z - world.z);
        if (d < bestDist) {
          bestDist = d;
          bestType = 'billboard';
          bestIdx = idx;
        }
      });
      builtTrack.oilSpots.forEach((o, idx) => {
        const d = Math.hypot(o.x - world.x, o.z - world.z);
        if (d < bestDist) {
          bestDist = d;
          bestType = 'oil';
          bestIdx = idx;
        }
      });

      if (bestType === 'prop' && bestIdx >= 0) {
        setBlueprint((prev) => ({ ...prev, props: prev.props.filter((_, i) => i !== bestIdx) }));
      } else if (bestType === 'billboard' && bestIdx >= 0) {
        setBlueprint((prev) => ({ ...prev, billboards: prev.billboards.filter((_, i) => i !== bestIdx) }));
      } else if (bestType === 'oil' && bestIdx >= 0) {
        setBlueprint((prev) => ({ ...prev, oilSpecs: prev.oilSpecs.filter((_, i) => i !== bestIdx) }));
      }
      return;
    }

    // Placing Track/Scenery objects (auto-oriented toward nearest track point!)
    const nearest = findNearestSample(world.x, world.z);
    const faceAngle = Math.atan2(nearest.sample.x - world.x, nearest.sample.z - world.z);

    if (tool === 'oil') {
      const tNorm = nearest.sample.s / Math.max(1, builtTrack.totalLength);
      const lat =
        (world.x - nearest.sample.x) * nearest.sample.rx +
        (world.z - nearest.sample.z) * nearest.sample.rz;
      const latFrac = Math.max(-0.78, Math.min(0.78, lat / Math.max(1, blueprint.trackWidth * 0.42)));
      setBlueprint((prev) => ({
        ...prev,
        oilSpecs: [...prev.oilSpecs, { tNorm: Math.round(tNorm * 1000) / 1000, lateralFraction: Math.round(latFrac * 100) / 100, radius: 3.8 }],
      }));
      return;
    }

    if (tool === 'billboard') {
      const nextBb: TrackBillboard = {
        x: world.x,
        z: world.z,
        rotationY: Math.round(faceAngle * 100) / 100,
        title: (billboardTitle || 'MAD EARTH').toUpperCase(),
        subtitle: (billboardSubtitle || 'AO VIVO 8K').toUpperCase(),
        color: billboardColor,
      };
      setBlueprint((prev) => ({ ...prev, billboards: [...prev.billboards, nextBb] }));
      return;
    }

    // Standard & Custom GLB Props
    const entry = TOOL_CATALOG.find((t) => t.id === tool);
    const def = entry?.defaultScale ?? { x: 10, y: 12, z: 10 };
    const newProp: TrackProp = {
      kind: tool as TrackPropKind,
      x: world.x,
      z: world.z,
      scaleX: def.x,
      scaleY: tool === 'custom_glb' ? customGlbHeight : def.y,
      scaleZ: def.z,
      rotationY: Math.round(faceAngle * 100) / 100,
      ...(tool === 'custom_glb' ? { modelUrl: customGlbUrl.trim() || './models/props/meu_modelo.glb' } : {}),
    };
    setBlueprint((prev) => ({ ...prev, props: [...prev.props, newProp] }));
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingPtIdx === null) return;
    const world = clientToWorld(e.clientX, e.clientY);
    if (!world) return;
    setBlueprint((prev) => {
      const pts = [...prev.controlPoints];
      pts[draggingPtIdx] = world;
      return { ...prev, controlPoints: pts };
    });
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingPtIdx !== null) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      setDraggingPtIdx(null);
    }
  };

  const handleDeleteControlPoint = (idx: number) => {
    if (blueprint.controlPoints.length <= 4) {
      showToast('O circuito precisa de pelo menos 4 pontos de controle!');
      return;
    }
    setBlueprint((prev) => ({
      ...prev,
      controlPoints: prev.controlPoints.filter((_, i) => i !== idx),
    }));
    setSelectedPtIdx(null);
  };

  const handleSmoothTrack = () => {
    setBlueprint((prev) => ({
      ...prev,
      controlPoints: smoothControlPoints(prev.controlPoints, 1),
    }));
    showToast('✨ Curvas suavizadas! Confira os avisos de dobra 3D.');
  };

  const handleSaveTrack = (): CustomTrackBlueprint => {
    const cleanBp: CustomTrackBlueprint = {
      ...blueprint,
      name: blueprint.name.trim() || 'CIRCUITO CUSTOM',
    };
    const nextList = saveCustomTrackBlueprint(cleanBp);
    setBlueprint(cleanBp);
    setSavedTracks(nextList);
    showToast(`💾 Circuito "${cleanBp.name}" salvo! Já aparece na Corrida Rápida.`);
    return cleanBp;
  };

  const handleTestRaceNow = () => {
    const saved = handleSaveTrack();
    onTestTrack(saved.id);
  };

  const handleDeleteSavedTrack = (id: string) => {
    const nextList = deleteCustomTrackBlueprint(id);
    setSavedTracks(nextList);
    showToast('🗑️ Circuito removido dos salvos.');
  };

  const handleLoadOfficialRemix = (trackId: string) => {
    const remix = getBuiltInBlueprint(trackId);
    setBlueprint(remix);
    setSelectedPtIdx(null);
    showToast(`📐 Base "${remix.name}" carregada para remix!`);
  };

  const handleNewBlankTrack = () => {
    setBlueprint(createStarterBlueprint());
    setSelectedPtIdx(null);
    showToast('🆕 Novo circuito limpo criado!');
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(blueprint, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${blueprint.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'mad-earth-track'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('📤 Blueprint JSON exportado!');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? '')) as CustomTrackBlueprint;
        if (!parsed || !Array.isArray(parsed.controlPoints) || parsed.controlPoints.length < 4) {
          showToast('❌ JSON inválido: precisa de pelo menos 4 controlPoints.');
          return;
        }
        const safe: CustomTrackBlueprint = {
          id: parsed.id || `custom-${Date.now().toString(36)}`,
          name: parsed.name || 'CIRCUITO IMPORTADO',
          subtitle: parsed.subtitle || 'Importado via JSON',
          profileTag: parsed.profileTag || 'Customizado',
          themePresetId: parsed.themePresetId || 'paris',
          controlPoints: parsed.controlPoints,
          trackWidth: parsed.trackWidth || 19.5,
          shoulderWidth: parsed.shoulderWidth || 4.2,
          oilSpecs: Array.isArray(parsed.oilSpecs) ? parsed.oilSpecs : [],
          billboards: Array.isArray(parsed.billboards) ? parsed.billboards : [],
          props: Array.isArray(parsed.props) ? parsed.props : [],
        };
        setBlueprint(safe);
        showToast(`📥 Circuito "${safe.name}" importado!`);
      } catch {
        showToast('❌ Erro ao ler arquivo JSON da pista.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleBgImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setBgImageUrl(String(reader.result ?? ''));
      showToast('📷 Imagem de referência carregada! Arraste os pontos por cima dela.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Precompute SVG polyline string from builtTrack.samples
  const trackPolygonPoints = useMemo(
    () => builtTrack.samples.map((s) => `${s.x.toFixed(1)},${s.z.toFixed(1)}`).join(' '),
    [builtTrack.samples]
  );

  const startSample = builtTrack.samples[0];
  const gridLines = [-200, -150, -100, -50, 0, 50, 100, 150, 200];

  return (
    <div className="w-screen h-screen bg-[#07080d] text-zinc-100 flex flex-col overflow-hidden select-none">
      {/* TOP TOOLBAR */}
      <header className="h-14 px-3 bg-[#0c0e16] border-b border-orange-500/35 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={onBack}
            className="px-2.5 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-mono font-bold flex items-center gap-1 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> VOLTAR
          </button>

          <div className="hidden md:flex items-center gap-1.5 text-orange-400 font-mono text-xs font-black uppercase tracking-wider shrink-0">
            <Layers className="w-4 h-4" /> EDITOR DE PISTAS 3D
          </div>

          <input
            type="text"
            value={blueprint.name}
            onChange={(e) => setBlueprint((prev) => ({ ...prev, name: e.target.value }))}
            aria-label="Nome do circuito"
            placeholder="Nome do circuito..."
            className="w-44 lg:w-56 px-2.5 py-1 rounded bg-zinc-950 border border-zinc-700 focus:border-orange-400 outline-none text-xs font-mono font-bold text-white"
          />

          <select
            aria-label="Tema visual da pista"
            value={blueprint.themePresetId}
            onChange={(e) =>
              setBlueprint((prev) => ({ ...prev, themePresetId: e.target.value as TrackThemePresetId }))
            }
            className="h-8 px-2 rounded bg-zinc-900 border border-zinc-700 text-xs font-mono text-zinc-200 cursor-pointer"
          >
            {(Object.keys(TRACK_THEME_PRESETS) as TrackThemePresetId[]).map((key) => (
              <option key={key} value={key}>
                {TRACK_THEME_PRESETS[key].label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 font-mono text-xs shrink-0">
          <button
            onClick={handleSmoothTrack}
            title="Suaviza curvas fechadas automaticamente para evitar empipinamento 3D"
            className="px-2.5 py-1.5 rounded bg-cyan-950/70 hover:bg-cyan-900/80 border border-cyan-500/50 text-cyan-200 font-bold flex items-center gap-1 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> Suavizar Curvas
          </button>

          <button
            onClick={handleExportJson}
            title="Baixar arquivo JSON deste circuito"
            className="px-2 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-zinc-400" />
            <span className="hidden xl:inline">Exportar</span>
          </button>

          <label
            title="Importar JSON de circuito"
            className="px-2 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 flex items-center gap-1 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-zinc-400" />
            <span className="hidden xl:inline">Importar</span>
            <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
          </label>

          <button
            onClick={handleSaveTrack}
            className="px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 border border-emerald-400/60 text-white font-bold flex items-center gap-1 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> Salvar
          </button>

          <button
            onClick={handleTestRaceNow}
            className="px-3.5 py-1.5 rounded bg-orange-600 hover:bg-orange-500 border border-orange-300/60 text-white font-black flex items-center gap-1.5 shadow-[0_0_16px_rgba(255,107,0,0.4)] cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" /> TESTAR CORRIDA 3D
          </button>
        </div>
      </header>

      {/* TOAST BANNER */}
      {toastMsg && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-zinc-950/95 border border-orange-400/70 text-xs font-mono font-bold text-orange-200 shadow-2xl">
          {toastMsg}
        </div>
      )}

      {/* MAIN 3-COLUMN STUDIO */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT SIDEBAR: TOOLS, PARAMS, REFERENCE IMAGE, SAVED TRACKS */}
        <aside className="w-64 bg-[#0b0d14] border-r border-zinc-800/90 flex flex-col overflow-y-auto p-3 space-y-4 font-mono text-xs shrink-0">
          {/* Edit Mode */}
          <div>
            <div className="text-[10px] uppercase tracking-widest text-zinc-400 font-bold mb-1.5">
              1. Modo de Edição
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => setTool('spline')}
                className={`px-2 py-2 rounded border text-left flex items-center gap-1.5 cursor-pointer transition-colors ${
                  tool === 'spline'
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-bold'
                    : 'bg-zinc-900/80 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                <MousePointer2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">Traçado</span>
              </button>
              <button
                onClick={() => setTool('erase')}
                className={`px-2 py-2 rounded border text-left flex items-center gap-1.5 cursor-pointer transition-colors ${
                  tool === 'erase'
                    ? 'bg-red-500/20 border-red-400 text-red-200 font-bold'
                    : 'bg-zinc-900/80 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                <Eraser className="w-3.5 h-3.5 text-red-400 shrink-0" />
                <span className="truncate">Apagar Obj</span>
              </button>
            </div>
            {selectedPtIdx !== null && tool === 'spline' && (
              <div className="mt-2 p-2 rounded bg-zinc-900 border border-emerald-500/40 flex items-center justify-between gap-1">
                <span className="text-[11px] text-emerald-300">Ponto P{selectedPtIdx}</span>
                <button
                  onClick={() => handleDeleteControlPoint(selectedPtIdx)}
                  className="px-2 py-0.5 rounded bg-red-950 hover:bg-red-900 border border-red-700 text-red-200 text-[10px] flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> Excluir
                </button>
              </div>
            )}
          </div>

          {/* Scenery Palette */}
          <div>
            <div className="text-[10px] uppercase tracking-widest text-zinc-400 font-bold mb-1.5">
              2. Pintar Cenário (Auto-Gira)
            </div>
            <div className="grid grid-cols-1 gap-1">
              {TOOL_CATALOG.filter((t) => t.group !== 'edit').map((entry) => (
                <button
                  key={entry.id}
                  onClick={() => setTool(entry.id)}
                  className={`px-2 py-1.5 rounded border text-left flex items-center justify-between cursor-pointer transition-colors ${
                    tool === entry.id
                      ? 'bg-orange-500/20 border-orange-400 text-white font-bold'
                      : 'bg-zinc-900/60 border-zinc-800/90 text-zinc-300 hover:bg-zinc-800'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: entry.color }}
                    />
                    <span className="truncate">{entry.label}</span>
                  </span>
                  <span className="text-[9px] text-zinc-500 font-bold">{entry.short}</span>
                </button>
              ))}
            </div>

            {/* Extra fields when Billboard or Custom GLB is selected */}
            {tool === 'billboard' && (
              <div className="mt-2 p-2 rounded bg-zinc-950 border border-yellow-500/40 space-y-1.5">
                <div className="text-[10px] text-yellow-300 font-bold">Texto do Outdoor:</div>
                <input
                  type="text"
                  value={billboardTitle}
                  onChange={(e) => setBillboardTitle(e.target.value)}
                  placeholder="Título..."
                  className="w-full px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-[11px] text-white"
                />
                <input
                  type="text"
                  value={billboardSubtitle}
                  onChange={(e) => setBillboardSubtitle(e.target.value)}
                  placeholder="Subtítulo..."
                  className="w-full px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-[11px] text-white"
                />
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-zinc-400">Cor Neon:</span>
                  <input
                    type="color"
                    value={billboardColor}
                    onChange={(e) => setBillboardColor(e.target.value)}
                    className="w-8 h-5 bg-transparent cursor-pointer"
                  />
                </div>
              </div>
            )}

            {tool === 'custom_glb' && (
              <div className="mt-2 p-2 rounded bg-zinc-950 border border-emerald-500/40 space-y-1.5">
                <div className="text-[10px] text-emerald-300 font-bold">Caminho .glb (public/models/):</div>
                <input
                  type="text"
                  value={customGlbUrl}
                  onChange={(e) => setCustomGlbUrl(e.target.value)}
                  placeholder="./models/props/torre.glb"
                  className="w-full px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-[10px] text-white"
                />
                <div className="flex items-center justify-between text-[10px] text-zinc-400">
                  <span>Altura alvo:</span>
                  <span className="text-emerald-300 font-bold">{customGlbHeight}m</span>
                </div>
                <input
                  type="range"
                  min={3}
                  max={45}
                  step={1}
                  value={customGlbHeight}
                  onChange={(e) => setCustomGlbHeight(Number(e.target.value))}
                  className="w-full accent-emerald-400"
                />
              </div>
            )}
          </div>

          {/* Track Dimensions */}
          <div className="border-t border-zinc-800 pt-3 space-y-2">
            <div className="text-[10px] uppercase tracking-widest text-zinc-400 font-bold">
              3. Dimensões da Pista
            </div>
            <div>
              <div className="flex justify-between text-[11px]">
                <span className="text-zinc-400">Asfalto:</span>
                <span className="text-orange-300 font-bold">{blueprint.trackWidth.toFixed(1)}m</span>
              </div>
              <input
                type="range"
                min={15}
                max={24}
                step={0.5}
                value={blueprint.trackWidth}
                onChange={(e) => setBlueprint((prev) => ({ ...prev, trackWidth: Number(e.target.value) }))}
                className="w-full accent-orange-500"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px]">
                <span className="text-zinc-400">Acostamento:</span>
                <span className="text-orange-300 font-bold">{blueprint.shoulderWidth.toFixed(1)}m</span>
              </div>
              <input
                type="range"
                min={2.5}
                max={6.5}
                step={0.2}
                value={blueprint.shoulderWidth}
                onChange={(e) =>
                  setBlueprint((prev) => ({ ...prev, shoulderWidth: Number(e.target.value) }))
                }
                className="w-full accent-orange-500"
              />
            </div>
          </div>

          {/* Reference Image Overlay (Trace Interlagos, Suzuka, Sketches!) */}
          <div className="border-t border-zinc-800 pt-3 space-y-2">
            <div className="text-[10px] uppercase tracking-widest text-zinc-400 font-bold">
              4. Imagem de Referência (Traçar)
            </div>
            <label className="w-full py-1.5 px-2 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer text-[11px]">
              <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
              {bgImageUrl ? 'Trocar Imagem Base' : 'Subir Mapa / Rascunho'}
              <input type="file" accept="image/*" onChange={handleBgImageUpload} className="hidden" />
            </label>
            {bgImageUrl && (
              <div className="space-y-1.5 bg-zinc-950 p-2 rounded border border-zinc-800">
                <div className="flex justify-between text-[10px] text-zinc-400">
                  <span>Opacidade</span>
                  <span>{Math.round(bgOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={0.85}
                  step={0.05}
                  value={bgOpacity}
                  onChange={(e) => setBgOpacity(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
                <div className="flex justify-between text-[10px] text-zinc-400">
                  <span>Escala</span>
                  <span>{Math.round(bgScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={1.8}
                  step={0.05}
                  value={bgScale}
                  onChange={(e) => setBgScale(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
                <button
                  onClick={() => setBgImageUrl(null)}
                  className="w-full py-1 rounded bg-red-950/60 hover:bg-red-900/70 text-red-300 text-[10px] cursor-pointer"
                >
                  Remover Imagem
                </button>
              </div>
            )}
          </div>

          {/* Load / Remix Official & Saved Tracks */}
          <div className="border-t border-zinc-800 pt-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-widest text-zinc-400 font-bold">
                5. Base / Remix
              </span>
              <button
                onClick={handleNewBlankTrack}
                className="text-[10px] text-emerald-400 hover:text-emerald-300 flex items-center gap-0.5 cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Novo
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {TRACK_CATALOG.map((t) => (
                <button
                  key={t.id}
                  onClick={() => handleLoadOfficialRemix(t.id)}
                  className="px-1.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[10px] text-zinc-300 truncate cursor-pointer text-left"
                  title={`Carregar ${t.name} para remixar`}
                >
                  {t.name}
                </button>
              ))}
            </div>

            {savedTracks.length > 0 && (
              <div className="space-y-1 pt-1">
                <div className="text-[10px] text-orange-400 font-bold uppercase">
                  Meus Circuitos ({savedTracks.length})
                </div>
                {savedTracks.map((st) => (
                  <div
                    key={st.id}
                    className={`flex items-center justify-between gap-1 px-2 py-1 rounded border text-[10px] ${
                      st.id === blueprint.id
                        ? 'bg-orange-500/15 border-orange-500/60 text-orange-200'
                        : 'bg-zinc-900/70 border-zinc-800 text-zinc-300'
                    }`}
                  >
                    <button
                      onClick={() => {
                        setBlueprint(st);
                        showToast(`📂 "${st.name}" carregado.`);
                      }}
                      className="truncate text-left flex-1 cursor-pointer hover:text-white"
                    >
                      ★ {st.name}
                    </button>
                    <button
                      onClick={() => handleDeleteSavedTrack(st.id)}
                      title="Apagar circuito salvo"
                      className="text-zinc-500 hover:text-red-400 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* CENTER PANEL: INTERACTIVE 2D BLUEPRINT CANVAS */}
        <section className="flex-1 flex flex-col min-w-0 bg-[#080a10] border-r border-zinc-800 relative">
          {/* Status & Anti-Pinch Diagnostic Bar */}
          <div className="px-3 py-2 bg-[#0c0f18] border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <div className="flex items-center gap-3">
              <span className="text-zinc-300 font-bold">
                📐 PLANTA 2D ({Math.round(builtTrack.totalLength)}m)
              </span>
              <span className="text-zinc-500">
                {blueprint.controlPoints.length} pts • {blueprint.props.length} props • {blueprint.billboards.length} placas
              </span>
            </div>

            {pinchAnalysis.risks.length > 0 ? (
              <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-red-950/70 border border-red-500/60 text-red-200 font-bold">
                <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                <span>
                  {pinchAnalysis.risks.length} curva(s) muito fechada(s) (raio mín {Math.round(pinchAnalysis.minRadius)}m) — clique em Suavizar
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Curvas 100% seguras (sem dobra/empipinamento 3D)</span>
              </div>
            )}
          </div>

          {/* Interactive SVG Blueprint */}
          <div className="flex-1 relative min-h-0 flex items-center justify-center p-2 overflow-hidden">
            <svg
              ref={svgRef}
              viewBox={`${WORLD_MIN} ${WORLD_MIN} ${WORLD_SPAN} ${WORLD_SPAN}`}
              preserveAspectRatio="xMidYMid meet"
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onContextMenu={(e) => e.preventDefault()}
              className={`w-full h-full max-h-full bg-[#06070c] rounded-lg border border-zinc-800/90 ${
                tool === 'spline' ? 'cursor-crosshair' : tool === 'erase' ? 'cursor-not-allowed' : 'cursor-cell'
              }`}
            >
              {/* Engineering Grid */}
              {gridLines.map((g) => (
                <React.Fragment key={g}>
                  <line
                    x1={g}
                    y1={WORLD_MIN}
                    x2={g}
                    y2={WORLD_MAX}
                    stroke={g === 0 ? '#1f2937' : '#111622'}
                    strokeWidth={g === 0 ? 1.4 : 0.7}
                  />
                  <line
                    x1={WORLD_MIN}
                    y1={g}
                    x2={WORLD_MAX}
                    y2={g}
                    stroke={g === 0 ? '#1f2937' : '#111622'}
                    strokeWidth={g === 0 ? 1.4 : 0.7}
                  />
                </React.Fragment>
              ))}

              {/* Optional Uploaded Reference Map Image */}
              {bgImageUrl && (
                <image
                  href={bgImageUrl}
                  x={-220 * bgScale}
                  y={-220 * bgScale}
                  width={440 * bgScale}
                  height={440 * bgScale}
                  opacity={bgOpacity}
                  preserveAspectRatio="xMidYMid meet"
                />
              )}

              {/* Outer Shoulder Ribbon */}
              <polygon
                points={trackPolygonPoints}
                fill="none"
                stroke="#4b352a"
                strokeWidth={blueprint.trackWidth + blueprint.shoulderWidth * 2}
                strokeLinejoin="round"
                strokeLinecap="round"
                opacity={0.75}
              />

              {/* Asphalt Track Ribbon */}
              <polygon
                points={trackPolygonPoints}
                fill="none"
                stroke="#3b3f4c"
                strokeWidth={blueprint.trackWidth}
                strokeLinejoin="round"
                strokeLinecap="round"
              />

              {/* Center Dashed Line */}
              <polygon
                points={trackPolygonPoints}
                fill="none"
                stroke="#f97316"
                strokeWidth={1.3}
                strokeDasharray="6 6"
                opacity={0.75}
              />

              {/* Start/Finish Line & Direction Arrow at sample[0] */}
              {startSample && (
                <g>
                  <line
                    x1={startSample.x - startSample.rx * (blueprint.trackWidth * 0.55)}
                    y1={startSample.z - startSample.rz * (blueprint.trackWidth * 0.55)}
                    x2={startSample.x + startSample.rx * (blueprint.trackWidth * 0.55)}
                    y2={startSample.z + startSample.rz * (blueprint.trackWidth * 0.55)}
                    stroke="#ffffff"
                    strokeWidth={3.2}
                    strokeDasharray="3 3"
                  />
                  <line
                    x1={startSample.x}
                    y1={startSample.z}
                    x2={startSample.x + startSample.tx * 22}
                    y2={startSample.z + startSample.tz * 22}
                    stroke="#22c55e"
                    strokeWidth={2.8}
                  />
                  <circle
                    cx={startSample.x + startSample.tx * 22}
                    cy={startSample.z + startSample.tz * 22}
                    r={3.5}
                    fill="#22c55e"
                  />
                </g>
              )}

              {/* Pinch Risk Highlights */}
              {pinchAnalysis.risks.map((r, i) => (
                <circle
                  key={`risk-${i}`}
                  cx={r.x}
                  cy={r.z}
                  r={5.5}
                  fill="rgba(239, 68, 68, 0.35)"
                  stroke="#ef4444"
                  strokeWidth={1.6}
                />
              ))}

              {/* Oil Spots */}
              {builtTrack.oilSpots.map((o, i) => (
                <circle
                  key={`oil-${i}`}
                  cx={o.x}
                  cy={o.z}
                  r={o.radius}
                  fill="rgba(168, 85, 247, 0.45)"
                  stroke="#c084fc"
                  strokeWidth={1.2}
                />
              ))}

              {/* Billboards */}
              {blueprint.billboards.map((b, i) => (
                <g key={`bb-${i}`} transform={`translate(${b.x}, ${b.z})`}>
                  <rect
                    x={-8}
                    y={-3.5}
                    width={16}
                    height={7}
                    rx={1.5}
                    fill="#18181b"
                    stroke={b.color || '#facc15'}
                    strokeWidth={1.4}
                  />
                  <text y={1.5} textAnchor="middle" fill="#facc15" fontSize={4.5} fontFamily="monospace" fontWeight="bold">
                    OUT
                  </text>
                </g>
              ))}

              {/* Placed Scenery Props */}
              {blueprint.props.map((p, i) => {
                const col = getPropColor(p.kind);
                const faceX = Math.sin(p.rotationY) * 11;
                const faceZ = Math.cos(p.rotationY) * 11;
                return (
                  <g key={`prop-${i}`} transform={`translate(${p.x}, ${p.z})`}>
                    <line x1={0} y1={0} x2={faceX} y2={faceZ} stroke={col} strokeWidth={1.4} opacity={0.85} />
                    <circle r={6.5} fill="#090b12" stroke={col} strokeWidth={1.8} />
                    <text
                      y={1.8}
                      textAnchor="middle"
                      fill={col}
                      fontSize={4.8}
                      fontFamily="monospace"
                      fontWeight="bold"
                    >
                      {getPropShort(p.kind)}
                    </text>
                  </g>
                );
              })}

              {/* Control Points (Draggable Handles) */}
              {blueprint.controlPoints.map((pt, idx) => {
                const isFirst = idx === 0;
                const isSelected = idx === selectedPtIdx || idx === draggingPtIdx;
                return (
                  <g
                    key={`cp-${idx}`}
                    transform={`translate(${pt.x}, ${pt.z})`}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleDeleteControlPoint(idx);
                    }}
                    className="cursor-grab active:cursor-grabbing"
                  >
                    <circle
                      r={isSelected ? 8.5 : 6.8}
                      fill={isFirst ? '#10b981' : isSelected ? '#f97316' : '#18181b'}
                      stroke={isFirst ? '#a7f3d0' : isSelected ? '#fed7aa' : '#f97316'}
                      strokeWidth={isSelected ? 2.4 : 1.8}
                    />
                    <text
                      y={2.1}
                      textAnchor="middle"
                      fill={isFirst || isSelected ? '#050508' : '#f4f4f5'}
                      fontSize={5.4}
                      fontFamily="monospace"
                      fontWeight="bold"
                    >
                      {idx}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Bottom Micro-Guide */}
          <div className="px-3 py-1.5 bg-[#0c0f18] border-t border-zinc-800/80 text-[10px] font-mono text-zinc-400 flex flex-wrap items-center justify-between gap-2">
            <span>
              {tool === 'spline'
                ? '💡 Arraste os pontos • Clique na linha laranja para INSERIR ponto • Botão direito no ponto para APAGAR'
                : tool === 'erase'
                  ? '🗑️ Clique sobre qualquer arquibancada, outdoor, óleo ou prédio para remover'
                  : `🎨 Clique em qualquer ponto do mapa para colocar "${TOOL_CATALOG.find((t) => t.id === tool)?.label}" (vira automaticamente para a pista!)`}
            </span>
            <span className="text-emerald-400 font-bold">P0 = Largada (seta verde)</span>
          </div>
        </section>

        {/* RIGHT PANEL: LIVE 3D THREE.JS PREVIEW */}
        <section className="w-[42%] min-w-[320px] max-w-[660px] flex flex-col relative bg-[#05060b] shrink-0">
          <div className="px-3 py-2 bg-[#0c0f18] border-b border-zinc-800/80 flex items-center justify-between text-[11px] font-mono z-10">
            <span className="text-orange-300 font-bold flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-orange-500" /> PREVIEW 3D AO VIVO
            </span>
            <button
              onClick={() => previewSceneRef.current?.resetCamera()}
              className="px-2 py-0.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[10px] flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> Resetar Câmera
            </button>
          </div>

          <div
            ref={previewMountRef}
            className="flex-1 relative cursor-grab active:cursor-grabbing overflow-hidden"
          />

          <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between text-[10px] font-mono">
            <span className="px-2 py-1 rounded bg-black/75 border border-zinc-800 text-zinc-300">
              🖱️ Arraste para mover câmera • Scroll para Zoom
            </span>
            <span className="px-2 py-1 rounded bg-black/75 border border-orange-500/40 text-orange-300">
              Anti-Empipinamento 3D ATIVO
            </span>
          </div>
        </section>
      </div>
    </div>
  );
};
