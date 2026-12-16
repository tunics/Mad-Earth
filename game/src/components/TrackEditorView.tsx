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
  GroundBrushMaterial,
  LegoBlockKind,
  SkyMoodId,
  TrackBillboard,
  TrackProp,
  TrackPropKind,
  TrackThemePresetId,
  TreeBrushVariant,
} from '../sim/types';
import {
  analyzeTrackPinchRisks,
  buildTrackFromBlueprint,
  deleteCustomTrackBlueprint,
  evalClosedTrackSpline,
  getBuiltInBlueprint,
  getEffectiveBezierHandles,
  getParisGpNightBlueprint,
  loadCustomTrackBlueprints,
  saveCustomTrackBlueprint,
  SKY_MOOD_ORDER,
  SKY_MOOD_PRESETS,
  smoothControlPoints,
  TRACK_CATALOG,
  TRACK_THEME_PRESETS,
  type Vec2,
} from '../sim/tracks';
import { RaceScene } from '../renderer/RaceScene';

interface TrackEditorViewProps {
  onBack: () => void;
  onTestTrack: (trackId: string) => void;
  initialPreset?: 'paris_gp_night';
}

type EditorTool =
  | 'spline'
  | 'erase'
  | 'rotate_prop'
  | 'paint_ground'
  | 'paint_trees'
  | 'paint_lego'
  | 'paris_quarter'
  | 'grandstand'
  | 'grandstand_curve'
  | 'paris_kiosk'
  | 'wreck_car'
  | 'barricade'
  | 'burn_barrel'
  | 'pit_garage'
  | 'jumbotron'
  | 'tire_stack'
  | 'crane'
  | 'radar_dish'
  | 'ruin_block'
  | 'cooling_tower'
  | 'chimney'
  | 'wreck_pile'
  | 'eiffel_rig'
  | 'arc_de_triomphe'
  | 'seine_river'
  | 'fire_pit'
  | 'billboard'
  | 'oil'
  | 'custom_glb';

interface ParisQuarterCatalogEntry {
  id: string;
  label: string;
  short: string;
  w: number;
  d: number;
  h: number;
  color: string;
}

const PARIS_QUARTER_CATALOG: ParisQuarterCatalogEntry[] = [
  { id: 'ME_P1_Haussmann_Row', label: '★ P1 Fileira Chunky (18×14)', short: 'P1R', w: 18, d: 14, h: 16, color: '#ffbe78' },
  { id: 'ME_P1_Haussmann_End', label: '★ P1 Esquina Café (18×14)', short: 'P1E', w: 18, d: 14, h: 16, color: '#4ce3ff' },
  { id: 'ME_P1_Corner_Ruin', label: '★ P1 Ruína Brasa (18×14)', short: 'P1X', w: 18, d: 14, h: 16, color: '#ff7b24' },
  { id: 'ME_QTR_Courtyard', label: 'Pátio Central (26×26)', short: 'PAT', w: 26, d: 26, h: 16, color: '#f472b6' },
  { id: 'ME_QTR_DoubleRow', label: 'Fileira Dupla (26×14)', short: 'FIL', w: 26, d: 14, h: 18, color: '#38bdf8' },
  { id: 'ME_QTR_RoundCorner', label: 'Esquina Redonda (18×18)', short: 'RED', w: 18, d: 18, h: 16, color: '#fbbf24' },
  { id: 'ME_QTR_LBlock', label: 'Bloco em L (24×24)', short: 'B-L', w: 24, d: 24, h: 18, color: '#c084fc' },
  { id: 'ME_QTR_RuinedShell', label: 'Ruína Colapsada (20×20)', short: 'RUI', w: 20, d: 20, h: 14, color: '#fb7185' },
  { id: 'ME_QTR_CafeNeon', label: 'Café & Neon (20×14)', short: 'CAF', w: 20, d: 14, h: 16, color: '#ff3fa4' },
  { id: 'ME_QTR_TallCorner', label: 'Torre Alta 5 And. (14×14)', short: 'TOR', w: 14, d: 14, h: 22, color: '#22d3ee' },
  { id: 'ME_QTR_ScrapLot', label: 'Terreno Sucata (22×18)', short: 'LOT', w: 22, d: 18, h: 6, color: '#a3a3a3' },
];

const GROUND_BRUSH_CATALOG: Array<{ id: GroundBrushMaterial; label: string; color: string; svgFill: string }> = [
  { id: 'grass', label: 'Grama Verde', color: '#65a30d', svgFill: 'rgba(98, 128, 62, 0.52)' },
  { id: 'sidewalk', label: 'Azulejo / Calçada', color: '#cbb59c', svgFill: 'rgba(186, 165, 145, 0.45)' },
  { id: 'asphalt', label: 'Asfalto Urbano', color: '#52525b', svgFill: 'rgba(62, 58, 68, 0.62)' },
  { id: 'dirt', label: 'Terra / Entulho', color: '#a16207', svgFill: 'rgba(128, 90, 68, 0.55)' },
  { id: 'sand', label: 'Areia / Brita', color: '#d8c29d', svgFill: 'rgba(216, 194, 157, 0.55)' },
  { id: 'water', label: 'Água / Rio', color: '#0284c7', svgFill: 'rgba(26, 92, 132, 0.62)' },
  { id: 'base', label: 'Apagar (Base)', color: '#3f3f46', svgFill: 'rgba(160, 145, 135, 0.35)' },
];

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

  { id: 'grandstand', label: 'Arquibancada Reta', short: 'ARQ', color: '#f97316', group: 'stadium', defaultScale: { x: 10, y: 12, z: 16 } },
  { id: 'grandstand_curve', label: 'Arquibancada Curva 30°', short: 'ARC30', color: '#fb923c', group: 'stadium', defaultScale: { x: 11, y: 12, z: 22 } },
  { id: 'paris_kiosk', label: 'Quiosque Paris', short: 'QUI', color: '#34d399', group: 'stadium', defaultScale: { x: 4.5, y: 6, z: 4.5 } },
  { id: 'wreck_car', label: 'Carro Abandonado', short: 'CAR', color: '#60a5fa', group: 'industrial', defaultScale: { x: 2.2, y: 2, z: 4.6 } },
  { id: 'barricade', label: 'Barricada & Pneus', short: 'BAR', color: '#f59e0b', group: 'track', defaultScale: { x: 6, y: 2, z: 2.5 } },
  { id: 'burn_barrel', label: 'Barril em Chamas', short: 'BRL', color: '#ef4444', group: 'industrial', defaultScale: { x: 2, y: 2.2, z: 2 } },
  { id: 'pit_garage', label: 'Boxes / Pit Lane', short: 'PIT', color: '#38bdf8', group: 'stadium', defaultScale: { x: 12, y: 7, z: 38 } },
  { id: 'jumbotron', label: 'Telão 8K', short: '8K', color: '#a855f7', group: 'stadium', defaultScale: { x: 18, y: 20, z: 4 } },
  { id: 'billboard', label: 'Outdoor / Placa', short: 'OUT', color: '#facc15', group: 'stadium' },
  { id: 'radar_dish', label: 'Radar 8K', short: 'RAD', color: '#06b6d4', group: 'stadium', defaultScale: { x: 6, y: 12, z: 6 } },
  { id: 'eiffel_rig', label: 'Torre Eiffel (Telão 8K)', short: 'EIF', color: '#ff1e56', group: 'stadium', defaultScale: { x: 1, y: 1, z: 1 } },
  { id: 'arc_de_triomphe', label: 'Arco do Triunfo', short: 'ARC', color: '#fbbf24', group: 'stadium', defaultScale: { x: 1, y: 1, z: 1 } },
  { id: 'seine_river', label: 'Rio Sena + Pontes', short: 'RIO', color: '#0284c7', group: 'industrial', defaultScale: { x: 54, y: 1, z: 460 } },
  { id: 'fire_pit', label: 'Incêndio & Fumaça', short: 'FOG', color: '#f97316', group: 'industrial', defaultScale: { x: 1.2, y: 1.2, z: 1.2 } },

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

function getPropColor(kind: TrackPropKind): string {
  return TOOL_CATALOG.find((t) => t.id === kind)?.color ?? '#94a3b8';
}

function getPropShort(kind: TrackPropKind): string {
  return TOOL_CATALOG.find((t) => t.id === kind)?.short ?? 'OBJ';
}

export const TrackEditorView: React.FC<TrackEditorViewProps> = ({
  onBack,
  onTestTrack,
  initialPreset,
}) => {
  const [blueprint, setBlueprint] = useState<CustomTrackBlueprint>(() => {
    if (initialPreset === 'paris_gp_night') return getParisGpNightBlueprint();
    const saved = loadCustomTrackBlueprints();
    return saved.length > 0 ? saved[0] : createStarterBlueprint();
  });
  const [savedTracks, setSavedTracks] = useState<CustomTrackBlueprint[]>(() => loadCustomTrackBlueprints());
  const [tool, setTool] = useState<EditorTool>('spline');
  const [selectedPtIdx, setSelectedPtIdx] = useState<number | null>(null);
  const [draggingPtIdx, setDraggingPtIdx] = useState<number | null>(null);
  const [draggingHandle, setDraggingHandle] = useState<{ ptIdx: number; which: 'in' | 'out' } | null>(null);

  // Tool customization options
  const [billboardTitle, setBillboardTitle] = useState<string>('MAD EARTH');
  const [billboardSubtitle, setBillboardSubtitle] = useState<string>('AO VIVO EM 8K');
  const [billboardColor, setBillboardColor] = useState<string>('#ff5500');
  const [customGlbUrl, setCustomGlbUrl] = useState<string>('./models/props/meu_modelo.glb');
  const [customGlbHeight, setCustomGlbHeight] = useState<number>(14);
  const [selectedQuarterId, setSelectedQuarterId] = useState<string>('ME_QTR_Courtyard');
  const [stampRotDeg, setStampRotDeg] = useState<number>(0);
  const [brushMaterial, setBrushMaterial] = useState<GroundBrushMaterial>('grass');
  const [brushRadius, setBrushRadius] = useState<number>(34);
  const [isPaintingGround, setIsPaintingGround] = useState<boolean>(false);
  const [treeVariant, setTreeVariant] = useState<TreeBrushVariant>('park');
  const [treeRadius, setTreeRadius] = useState<number>(28);
  const [isPaintingTrees, setIsPaintingTrees] = useState<boolean>(false);
  const [legoBrushMode, setLegoBrushMode] = useState<LegoBlockKind | 'erase'>('haussmann');
  const [isPaintingLego, setIsPaintingLego] = useState<boolean>(false);
  const [hoverWorld, setHoverWorld] = useState<Vec2 | null>(null);
  const lastPaintPosRef = useRef<Vec2 | null>(null);
  const lastTreePosRef = useRef<Vec2 | null>(null);
  const lastLegoCellRef = useRef<string | null>(null);

  // Keyboard shortcut: Press R to rotate stamp by +45° (Shift+R for +15°)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        const step = e.shiftKey ? 15 : 45;
        setStampRotDeg((prev) => (prev + step) % 360);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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

  // Build real TrackDefinition & pinch risk diagnostics live (exclude skyMood so sky switches stay 0ms instant!)
  const blueprintCore = useMemo(() => {
    const { skyMood: _ignored, ...rest } = blueprint;
    return rest;
  }, [
    blueprint.id,
    blueprint.name,
    blueprint.subtitle,
    blueprint.profileTag,
    blueprint.themePresetId,
    blueprint.theme,
    blueprint.controlPoints,
    blueprint.trackWidth,
    blueprint.shoulderWidth,
    blueprint.oilSpecs,
    blueprint.billboards,
    blueprint.props,
    blueprint.groundPaint,
    blueprint.legoCells,
    blueprint.treeClusters,
    blueprint.useParisKit,
    blueprint.parisAutoPopulate,
  ]);
  const builtTrack = useMemo(
    () => buildTrackFromBlueprint({ ...blueprintCore, skyMood: blueprint.skyMood }),
    [blueprintCore]
  );
  const pinchAnalysis = useMemo(
    () => analyzeTrackPinchRisks(blueprint.controlPoints, blueprint.trackWidth, blueprint.shoulderWidth),
    [blueprint.controlPoints, blueprint.trackWidth, blueprint.shoulderWidth]
  );

  // Live 3D Performance readout (updated gently every 600ms)
  const [perfStats, setPerfStats] = useState<{
    fps: number;
    calls: number;
    triangles: number;
    geometries: number;
    textures: number;
    width: number;
    height: number;
  } | null>(null);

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
    scene.loadTrack({ ...builtTrack, skyMood: blueprint.skyMood });

    let rafId = 0;
    let lastTime = performance.now();
    const animate = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      scene.renderPreviewFrame(dt);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    const perfTimer = window.setInterval(() => {
      setPerfStats(scene.getPerfStats());
    }, 600);

    const ro = new ResizeObserver(() => {
      scene.resize();
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearInterval(perfTimer);
      ro.disconnect();
      scene.dispose();
      previewSceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced sync of structural blueprint changes into the Live 3D Scene
  const isFirstTrackSyncRef = useRef(true);
  useEffect(() => {
    if (isFirstTrackSyncRef.current) {
      isFirstTrackSyncRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      previewSceneRef.current?.loadTrack({ ...builtTrack, skyMood: blueprint.skyMood });
    }, 85);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [builtTrack]);

  // Instant 0ms Sky Mood update without rebuilding track meshes!
  useEffect(() => {
    if (!blueprint.useParisKit) return;
    previewSceneRef.current?.setSkyMood(blueprint.skyMood ?? 'golden_sunset');
  }, [blueprint.skyMood, blueprint.useParisKit]);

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

  const isLegoCellClearOfTrack = (gx: number, gz: number): boolean => {
    const wx = gx * 20;
    const wz = gz * 20;
    const minClear = blueprint.trackWidth * 0.5 + blueprint.shoulderWidth + 8.6;
    return findNearestSample(wx, wz).dist >= minClear;
  };

  const applyLegoBrushAt = (world: Vec2, mode: LegoBlockKind | 'erase') => {
    const gx = Math.round(world.x / 20);
    const gz = Math.round(world.z / 20);
    const key = `${gx},${gz}|${mode}`;
    if (lastLegoCellRef.current === key) return;
    lastLegoCellRef.current = key;

    if (mode === 'erase') {
      setBlueprint((prev) => ({
        ...prev,
        legoCells: (prev.legoCells ?? []).filter((c) => !(c.gx === gx && c.gz === gz)),
      }));
      return;
    }

    if (!isLegoCellClearOfTrack(gx, gz)) return;

    setBlueprint((prev) => {
      const list = prev.legoCells ?? [];
      const existingIdx = list.findIndex((c) => c.gx === gx && c.gz === gz);
      if (existingIdx >= 0) {
        if (list[existingIdx].kind === mode) return prev;
        const copy = [...list];
        copy[existingIdx] = { gx, gz, kind: mode };
        return { ...prev, legoCells: copy };
      }
      return { ...prev, legoCells: [...list, { gx, gz, kind: mode }] };
    });
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const world = clientToWorld(e.clientX, e.clientY);
    if (!world) return;
    if (e.button === 2) {
      if (tool === 'paint_lego') {
        lastLegoCellRef.current = null;
        applyLegoBrushAt(world, 'erase');
      }
      return;
    }

    if (tool === 'spline') {
      // 0. First check if grabbing one of the active Bézier tangent handles (Illustrator Pen Tool!)
      if (selectedPtIdx !== null && blueprint.controlPoints[selectedPtIdx]) {
        const pt = blueprint.controlPoints[selectedPtIdx];
        const { inHandle, outHandle } = getEffectiveBezierHandles(blueprint.controlPoints, selectedPtIdx);
        const inDist = Math.hypot(pt.x + inHandle.x - world.x, pt.z + inHandle.z - world.z);
        const outDist = Math.hypot(pt.x + outHandle.x - world.x, pt.z + outHandle.z - world.z);
        if (inDist <= 12 || outDist <= 12) {
          setDraggingHandle({ ptIdx: selectedPtIdx, which: inDist <= outDist ? 'in' : 'out' });
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        }
      }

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
        const p = evalClosedTrackSpline(blueprint.controlPoints, t);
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

    if (tool === 'paint_ground') {
      setIsPaintingGround(true);
      lastPaintPosRef.current = world;
      e.currentTarget.setPointerCapture(e.pointerId);
      setBlueprint((prev) => ({
        ...prev,
        groundPaint: [
          ...(prev.groundPaint ?? []),
          { x: world.x, z: world.z, radius: brushRadius, material: brushMaterial, edgeMode: 'soft' },
        ],
      }));
      return;
    }

    if (tool === 'paint_trees') {
      setIsPaintingTrees(true);
      lastTreePosRef.current = world;
      e.currentTarget.setPointerCapture(e.pointerId);
      const seed = Math.floor(Math.abs(world.x * 97 + world.z * 53 + Date.now())) % 999983;
      setBlueprint((prev) => ({
        ...prev,
        treeClusters: [
          ...(prev.treeClusters ?? []),
          { x: world.x, z: world.z, radius: treeRadius, variant: treeVariant, seed },
        ],
      }));
      return;
    }

    if (tool === 'paint_lego') {
      setIsPaintingLego(true);
      lastLegoCellRef.current = null;
      e.currentTarget.setPointerCapture(e.pointerId);
      applyLegoBrushAt(world, legoBrushMode);
      return;
    }

    if (tool === 'rotate_prop') {
      let bestIdx = -1;
      let bestDist = 28;
      blueprint.props.forEach((p, idx) => {
        const d = Math.hypot(p.x - world.x, p.z - world.z);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = idx;
        }
      });
      if (bestIdx >= 0) {
        const deltaRad = ((e.shiftKey ? 15 : 45) * Math.PI) / 180;
        setBlueprint((prev) => ({
          ...prev,
          props: prev.props.map((p, i) =>
            i === bestIdx ? { ...p, rotationY: Math.round((p.rotationY + deltaRad) * 100) / 100 } : p
          ),
        }));
      }
      return;
    }

    if (tool === 'paris_quarter') {
      const qDef = PARIS_QUARTER_CATALOG.find((q) => q.id === selectedQuarterId) ?? PARIS_QUARTER_CATALOG[0];
      const rotRad = (stampRotDeg * Math.PI) / 180;
      const newQuarter: TrackProp = {
        kind: 'paris_quarter',
        quarterId: qDef.id,
        x: world.x,
        z: world.z,
        scaleX: qDef.w,
        scaleY: qDef.h,
        scaleZ: qDef.d,
        rotationY: Math.round(rotRad * 100) / 100,
      };
      setBlueprint((prev) => ({ ...prev, props: [...prev.props, newQuarter] }));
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
      } else {
        // Also allow erasing a LEGO block cell directly when clicking on it
        const gx = Math.round(world.x / 20);
        const gz = Math.round(world.z / 20);
        setBlueprint((prev) => ({
          ...prev,
          legoCells: (prev.legoCells ?? []).filter((c) => !(c.gx === gx && c.gz === gz)),
        }));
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
    const world = clientToWorld(e.clientX, e.clientY);
    if (world) setHoverWorld(world);

    if (isPaintingLego && tool === 'paint_lego' && world) {
      applyLegoBrushAt(world, legoBrushMode);
      return;
    }

    if (isPaintingTrees && tool === 'paint_trees' && world) {
      const prevPos = lastTreePosRef.current;
      const minStep = Math.max(12, treeRadius * 0.72);
      if (!prevPos || Math.hypot(world.x - prevPos.x, world.z - prevPos.z) >= minStep) {
        lastTreePosRef.current = world;
        const seed = Math.floor(Math.abs(world.x * 97 + world.z * 53 + Date.now())) % 999983;
        setBlueprint((prev) => ({
          ...prev,
          treeClusters: [
            ...(prev.treeClusters ?? []),
            { x: world.x, z: world.z, radius: treeRadius, variant: treeVariant, seed },
          ],
        }));
      }
      return;
    }

    if (isPaintingGround && tool === 'paint_ground' && world) {
      const prevPos = lastPaintPosRef.current;
      const minStep = Math.max(8, brushRadius * 0.55);
      if (!prevPos || Math.hypot(world.x - prevPos.x, world.z - prevPos.z) >= minStep) {
        lastPaintPosRef.current = world;
        setBlueprint((prev) => ({
          ...prev,
          groundPaint: [
            ...(prev.groundPaint ?? []),
            { x: world.x, z: world.z, radius: brushRadius, material: brushMaterial, edgeMode: 'soft' },
          ],
        }));
      }
      return;
    }

    if (draggingHandle && world) {
      const { ptIdx, which } = draggingHandle;
      const breakSymmetry = e.altKey || e.shiftKey;
      setBlueprint((prev) => {
        const cur = prev.controlPoints[ptIdx];
        if (!cur) return prev;
        const existing = getEffectiveBezierHandles(prev.controlPoints, ptIdx);
        const dx = Math.round(Math.max(-95, Math.min(95, world.x - cur.x)) * 2) / 2;
        const dz = Math.round(Math.max(-95, Math.min(95, world.z - cur.z)) * 2) / 2;

        let nextIn = existing.inHandle;
        let nextOut = existing.outHandle;

        if (which === 'in') {
          nextIn = { x: dx, z: dz };
          if (!breakSymmetry) {
            const len = Math.hypot(dx, dz);
            const oppLen = Math.hypot(existing.outHandle.x, existing.outHandle.z) || len;
            if (len > 0.5) {
              nextOut = {
                x: Math.round((-dx / len) * oppLen * 2) / 2,
                z: Math.round((-dz / len) * oppLen * 2) / 2,
              };
            } else {
              nextOut = { x: 0, z: 0 };
            }
          }
        } else {
          nextOut = { x: dx, z: dz };
          if (!breakSymmetry) {
            const len = Math.hypot(dx, dz);
            const oppLen = Math.hypot(existing.inHandle.x, existing.inHandle.z) || len;
            if (len > 0.5) {
              nextIn = {
                x: Math.round((-dx / len) * oppLen * 2) / 2,
                z: Math.round((-dz / len) * oppLen * 2) / 2,
              };
            } else {
              nextIn = { x: 0, z: 0 };
            }
          }
        }

        const pts = [...prev.controlPoints];
        pts[ptIdx] = { ...cur, inHandle: nextIn, outHandle: nextOut };
        return { ...prev, controlPoints: pts };
      });
      return;
    }

    if (draggingPtIdx === null || !world) return;
    setBlueprint((prev) => {
      const pts = [...prev.controlPoints];
      pts[draggingPtIdx] = { ...pts[draggingPtIdx], x: world.x, z: world.z };
      return { ...prev, controlPoints: pts };
    });
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingHandle) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      setDraggingHandle(null);
    }
    if (isPaintingTrees) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      setIsPaintingTrees(false);
      lastTreePosRef.current = null;
    }
    if (isPaintingLego) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      setIsPaintingLego(false);
      lastLegoCellRef.current = null;
    }
    if (isPaintingGround) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      setIsPaintingGround(false);
      lastPaintPosRef.current = null;
    }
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

  const handleLoadParisGpNight = () => {
    const bp = getParisGpNightBlueprint();
    setBlueprint(bp);
    setSelectedPtIdx(null);
    showToast('🌙 Paris GP Noturno (Champs-Élysées + Torre Eiffel 8K) carregado no Editor!');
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
          skyMood: parsed.skyMood,
          controlPoints: parsed.controlPoints,
          trackWidth: parsed.trackWidth || 19.5,
          shoulderWidth: parsed.shoulderWidth || 4.2,
          oilSpecs: Array.isArray(parsed.oilSpecs) ? parsed.oilSpecs : [],
          billboards: Array.isArray(parsed.billboards) ? parsed.billboards : [],
          props: Array.isArray(parsed.props) ? parsed.props : [],
          groundPaint: Array.isArray(parsed.groundPaint) ? parsed.groundPaint : [],
          legoCells: Array.isArray(parsed.legoCells) ? parsed.legoCells : [],
          treeClusters: Array.isArray(parsed.treeClusters) ? parsed.treeClusters : [],
          useParisKit: Boolean(parsed.useParisKit),
          parisAutoPopulate: Boolean(parsed.parisAutoPopulate),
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
            className="w-32 lg:w-44 xl:w-52 px-2 py-1 rounded bg-zinc-950 border border-zinc-700 focus:border-orange-400 outline-none text-xs font-mono font-bold text-white shrink"
          />

          <select
            aria-label="Tema visual da pista"
            value={blueprint.themePresetId}
            onChange={(e) =>
              setBlueprint((prev) => ({ ...prev, themePresetId: e.target.value as TrackThemePresetId }))
            }
            className="h-8 max-w-[130px] lg:max-w-[165px] px-2 rounded bg-zinc-900 border border-zinc-700 text-xs font-mono text-zinc-200 cursor-pointer shrink-0 whitespace-nowrap"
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
              <button
                onClick={() => setTool('rotate_prop')}
                title="Clique em qualquer quarteirão ou prop já colocado para girar +45° (Shift = +15°)"
                className={`px-2 py-2 rounded border text-left flex items-center gap-1.5 cursor-pointer transition-colors ${
                  tool === 'rotate_prop'
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-bold'
                    : 'bg-zinc-900/80 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">Girar Obj</span>
              </button>
              <button
                onClick={() => setTool('paint_ground')}
                title="Pintar terreno no chão 3D (grama seca, asfalto, calçada, terra, água)"
                className={`px-2 py-2 rounded border text-left flex items-center gap-1.5 cursor-pointer transition-colors ${
                  tool === 'paint_ground'
                    ? 'bg-lime-500/20 border-lime-400 text-lime-200 font-bold'
                    : 'bg-zinc-900/80 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                <span className="text-sm leading-none">🎨</span>
                <span className="truncate">Textura Chão</span>
              </button>
              <button
                onClick={() => setTool('paint_trees')}
                title="Pincel de Árvores: clique ou arraste para plantar bosques estilizados ou árvores secas de ruína"
                className={`col-span-2 px-2.5 py-2 rounded border text-left flex items-center justify-between cursor-pointer transition-colors ${
                  tool === 'paint_trees'
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100 font-bold shadow-[0_0_12px_rgba(16,185,129,0.22)]'
                    : 'bg-zinc-900/90 border-emerald-500/35 text-emerald-200/90 hover:bg-zinc-800'
                }`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <span className="text-sm leading-none">🌳</span>
                  <span className="truncate">Árvores (Brush)</span>
                </span>
                <span className="text-[10px] text-emerald-300 font-bold">{blueprint.treeClusters?.length ?? 0}</span>
              </button>
              <button
                onClick={() => setTool('paint_lego')}
                title="Pintar quarteirões LEGO 20×20m com auto-encaixe 4-bit (fileiras, esquinas, T, pátios e ruínas)"
                className={`col-span-2 px-2.5 py-2 rounded border text-left flex items-center justify-between cursor-pointer transition-colors ${
                  tool === 'paint_lego'
                    ? 'bg-amber-500/25 border-amber-400 text-amber-100 font-bold shadow-[0_0_12px_rgba(245,158,11,0.22)]'
                    : 'bg-zinc-900/90 border-amber-500/35 text-amber-200/90 hover:bg-zinc-800'
                }`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <span className="text-sm leading-none">🧱</span>
                  <span className="truncate">LEGO Cidade (Auto-Tiling)</span>
                </span>
                <span className="text-[10px] text-amber-300 font-bold">{blueprint.legoCells?.length ?? 0}</span>
              </button>
            </div>

            {/* LEGO Auto-Tiling City Brush Controls */}
            {tool === 'paint_lego' && (
              <div className="mt-2 p-2 rounded bg-zinc-950 border border-amber-500/50 space-y-2">
                <div className="text-[10px] text-amber-300 font-bold uppercase">
                  Pincel LEGO 20×20m (Arraste no mapa)
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <button
                    onClick={() => setLegoBrushMode('haussmann')}
                    className={`px-1.5 py-1.5 rounded border text-[10px] text-center cursor-pointer ${
                      legoBrushMode === 'haussmann'
                        ? 'bg-amber-500/25 border-amber-400 text-white font-bold'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    🏛️ Prédio
                  </button>
                  <button
                    onClick={() => setLegoBrushMode('ruin')}
                    title="Força variante bombardeada em fileiras, esquinas e blocos solo"
                    className={`px-1.5 py-1.5 rounded border text-[10px] text-center cursor-pointer ${
                      legoBrushMode === 'ruin'
                        ? 'bg-orange-500/30 border-orange-400 text-white font-bold'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    🔥 Ruína
                  </button>
                  <button
                    onClick={() => setLegoBrushMode('erase')}
                    className={`px-1.5 py-1.5 rounded border text-[10px] text-center cursor-pointer ${
                      legoBrushMode === 'erase'
                        ? 'bg-red-500/25 border-red-400 text-red-100 font-bold'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    🧹 Apagar
                  </button>
                </div>
                <div className="text-[9px] text-zinc-400 leading-snug">
                  Blocos vizinhos se unem sozinhos (fileiras, esquinas com cúpula, T e pátios) e evitam a pista. Botão direito apaga.
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    onClick={() =>
                      setBlueprint((prev) => ({
                        ...prev,
                        legoCells: (prev.legoCells ?? []).slice(0, -1),
                      }))
                    }
                    className="py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[10px] cursor-pointer"
                  >
                    Desfazer
                  </button>
                  <button
                    onClick={() => setBlueprint((prev) => ({ ...prev, legoCells: [] }))}
                    className="py-1 rounded bg-red-950/60 hover:bg-red-900/70 border border-red-800/60 text-red-300 text-[10px] cursor-pointer"
                  >
                    Limpar LEGO
                  </button>
                </div>
              </div>
            )}

            {blueprint.useParisKit && (
              <button
                onClick={() =>
                  setBlueprint((prev) => ({ ...prev, parisAutoPopulate: !prev.parisAutoPopulate }))
                }
                title="OFF = só aparecem os quarteirões que você posicionar na mão; ON = completa com cidade automática"
                className={`mt-2 w-full py-1.5 px-2 rounded border text-[10px] font-mono font-bold cursor-pointer flex items-center justify-between ${
                  blueprint.parisAutoPopulate
                    ? 'bg-amber-950/70 border-amber-400 text-amber-200'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                <span>Preenchimento Auto:</span>
                <span>{blueprint.parisAutoPopulate ? 'ON' : 'OFF (Manual)'}</span>
              </button>
            )}

            {/* Tree Brush Controls (2 stylized variations!) */}
            {tool === 'paint_trees' && (
              <div className="mt-2 p-2 rounded bg-zinc-950 border border-emerald-500/50 space-y-2">
                <div className="text-[10px] text-emerald-300 font-bold uppercase">
                  Pincel de Árvores (Clique ou Arraste)
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    onClick={() => setTreeVariant('park')}
                    className={`px-1.5 py-1.5 rounded border text-[10px] text-center cursor-pointer ${
                      treeVariant === 'park'
                        ? 'bg-emerald-500/25 border-emerald-400 text-white font-bold'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    🌳 Bosque Vivo
                  </button>
                  <button
                    onClick={() => setTreeVariant('dead')}
                    className={`px-1.5 py-1.5 rounded border text-[10px] text-center cursor-pointer ${
                      treeVariant === 'dead'
                        ? 'bg-amber-600/30 border-amber-400 text-white font-bold'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    🍂 Secas / Ruína
                  </button>
                </div>
                <div>
                  <div className="flex justify-between text-[10px] text-zinc-400">
                    <span>Área do Bosque</span>
                    <span className="text-emerald-300 font-bold">{treeRadius}m</span>
                  </div>
                  <input
                    type="range"
                    min={14}
                    max={48}
                    step={2}
                    value={treeRadius}
                    onChange={(e) => setTreeRadius(Number(e.target.value))}
                    className="w-full accent-emerald-400"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    onClick={() =>
                      setBlueprint((prev) => ({
                        ...prev,
                        treeClusters: (prev.treeClusters ?? []).slice(0, -1),
                      }))
                    }
                    className="py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[10px] cursor-pointer"
                  >
                    Desfazer
                  </button>
                  <button
                    onClick={() => setBlueprint((prev) => ({ ...prev, treeClusters: [] }))}
                    className="py-1 rounded bg-red-950/60 hover:bg-red-900/70 border border-red-800/60 text-red-300 text-[10px] cursor-pointer"
                  >
                    Limpar Árvores
                  </button>
                </div>
              </div>
            )}

            {/* Ground Paint Brush Controls (Soft feathered texture brushes over solid matte ground!) */}
            {tool === 'paint_ground' && (
              <div className="mt-2 p-2 rounded bg-zinc-950 border border-lime-500/45 space-y-2">
                <div className="text-[10px] text-lime-300 font-bold uppercase">
                  Texturas Esfumaçadas (Sobre Piso Chapado)
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {GROUND_BRUSH_CATALOG.map((gm) => (
                    <button
                      key={gm.id}
                      onClick={() => setBrushMaterial(gm.id)}
                      className={`px-1.5 py-1 rounded border text-[10px] text-left flex items-center gap-1.5 cursor-pointer ${
                        brushMaterial === gm.id
                          ? 'bg-zinc-800 border-lime-400 text-white font-bold'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                      }`}
                    >
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: gm.color }} />
                      <span className="truncate">{gm.label}</span>
                    </button>
                  ))}
                </div>
                <div>
                  <div className="flex justify-between text-[10px] text-zinc-400">
                    <span>Tamanho Pincel</span>
                    <span className="text-lime-300 font-bold">{brushRadius}m</span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={55}
                    step={2}
                    value={brushRadius}
                    onChange={(e) => setBrushRadius(Number(e.target.value))}
                    className="w-full accent-lime-400"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    onClick={() =>
                      setBlueprint((prev) => ({
                        ...prev,
                        groundPaint: (prev.groundPaint ?? []).slice(0, -1),
                      }))
                    }
                    className="py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[10px] cursor-pointer"
                  >
                    Desfazer
                  </button>
                  <button
                    onClick={() => setBlueprint((prev) => ({ ...prev, groundPaint: [] }))}
                    className="py-1 rounded bg-red-950/60 hover:bg-red-900/70 border border-red-800/60 text-red-300 text-[10px] cursor-pointer"
                  >
                    Limpar Chão
                  </button>
                </div>
              </div>
            )}

            {/* 8 Closed Paris Quarters Stamp Palette + Rotation (Key R) */}
            <div className="mt-3 pt-2.5 border-t border-zinc-800 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-widest text-fuchsia-300 font-bold">
                  Quarteirões Paris (1 GLB)
                </span>
                <span className="text-[10px] text-amber-300 font-bold">↻ {stampRotDeg}° (R)</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {([-45, 45, 90] as const).map((delta) => (
                  <button
                    key={delta}
                    onClick={() => setStampRotDeg((prev) => (prev + delta + 360) % 360)}
                    className="py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-amber-200 text-[10px] font-bold cursor-pointer"
                  >
                    {delta > 0 ? `+${delta}°` : `${delta}°`}
                  </button>
                ))}
                <button
                  onClick={() => setStampRotDeg(0)}
                  className="py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-400 text-[10px] cursor-pointer"
                >
                  0°
                </button>
              </div>
              <div className="grid grid-cols-1 gap-1">
                {PARIS_QUARTER_CATALOG.map((q) => {
                  const active = tool === 'paris_quarter' && selectedQuarterId === q.id;
                  return (
                    <button
                      key={q.id}
                      onClick={() => {
                        setSelectedQuarterId(q.id);
                        setTool('paris_quarter');
                      }}
                      className={`px-2 py-1.5 rounded border text-left flex items-center justify-between cursor-pointer transition-colors ${
                        active
                          ? 'bg-fuchsia-500/20 border-fuchsia-400 text-white font-bold'
                          : 'bg-zinc-900/60 border-zinc-800/90 text-zinc-300 hover:bg-zinc-800'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: q.color }} />
                        <span className="truncate">{q.label}</span>
                      </span>
                      <span className="text-[9px] text-zinc-500 font-bold">{q.short}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            {selectedPtIdx !== null && tool === 'spline' && blueprint.controlPoints[selectedPtIdx] && (
              <div className="mt-2 p-2 rounded bg-zinc-900 border border-cyan-500/50 space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-cyan-300 font-bold">
                    Ponto P{selectedPtIdx}{' '}
                    <span className="text-[9px] text-zinc-400">
                      ({blueprint.controlPoints[selectedPtIdx].inHandle || blueprint.controlPoints[selectedPtIdx].outHandle ? 'Bézier' : 'Auto'})
                    </span>
                  </span>
                  <button
                    onClick={() => handleDeleteControlPoint(selectedPtIdx)}
                    className="px-2 py-0.5 rounded bg-red-950 hover:bg-red-900 border border-red-700 text-red-200 text-[10px] flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> Excluir
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    onClick={() =>
                      setBlueprint((prev) => ({
                        ...prev,
                        controlPoints: prev.controlPoints.map((p, i) =>
                          i === selectedPtIdx ? { x: p.x, z: p.z } : p
                        ),
                      }))
                    }
                    className="py-1 rounded bg-zinc-950 hover:bg-zinc-800 border border-cyan-500/40 text-cyan-200 text-[10px] cursor-pointer"
                    title="Volta as alças para curva automática suave (Catmull-Rom)"
                  >
                    Alças Auto
                  </button>
                  <button
                    onClick={() =>
                      setBlueprint((prev) => ({
                        ...prev,
                        controlPoints: prev.controlPoints.map((p, i) =>
                          i === selectedPtIdx
                            ? { ...p, inHandle: { x: 0, z: 0 }, outHandle: { x: 0, z: 0 } }
                            : p
                        ),
                      }))
                    }
                    className="py-1 rounded bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[10px] cursor-pointer"
                    title="Zera as alças para entrada/saída reta seca"
                  >
                    Canto Seco
                  </button>
                </div>
                <div className="text-[9px] text-zinc-400 leading-snug">
                  ✒️ Arraste as alças ciano no mapa para moldar a curva • Segure <b className="text-cyan-300">Alt</b> para mover 1 lado só.
                </div>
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
            <button
              onClick={handleLoadParisGpNight}
              className="w-full py-2 px-2.5 rounded-lg bg-gradient-to-r from-rose-950/90 to-indigo-950/90 hover:from-rose-900 hover:to-indigo-900 border border-rose-500/60 text-rose-200 font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer shadow-[0_0_12px_rgba(255,30,86,0.22)]"
              title="Carrega o rascunho da pista Paris GP Noturno (~1.8km) no Editor sem substituir a Paris 2077 oficial"
            >
              🌙 Paris GP Noturno (Novo)
            </button>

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
                {blueprint.controlPoints.length} pts • {blueprint.legoCells?.length ?? 0} LEGO • {blueprint.props.length} props • {blueprint.billboards.length} placas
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

              {/* Optional 20x20m LEGO Architectural Grid Overlay when LEGO Brush is active */}
              {tool === 'paint_lego' &&
                Array.from({ length: 25 }, (_, i) => (i - 12) * 20).map((coord) => (
                  <React.Fragment key={`lg-${coord}`}>
                    <line
                      x1={coord - 10}
                      y1={WORLD_MIN}
                      x2={coord - 10}
                      y2={WORLD_MAX}
                      stroke="rgba(245, 158, 11, 0.14)"
                      strokeWidth={0.55}
                    />
                    <line
                      x1={WORLD_MIN}
                      y1={coord - 10}
                      x2={WORLD_MAX}
                      y2={coord - 10}
                      stroke="rgba(245, 158, 11, 0.14)"
                      strokeWidth={0.55}
                    />
                  </React.Fragment>
                ))}

              {/* Painted Ground Brush Strokes */}
              {(blueprint.groundPaint ?? []).map((st, idx) => {
                const gm = GROUND_BRUSH_CATALOG.find((m) => m.id === st.material);
                return (
                  <circle
                    key={`gp-${idx}`}
                    cx={st.x}
                    cy={st.z}
                    r={st.radius}
                    fill={gm?.svgFill ?? 'rgba(90, 100, 70, 0.45)'}
                  />
                );
              })}

              {/* Painted Tree Brush Clusters */}
              {(blueprint.treeClusters ?? []).map((cl, idx) => {
                const isDead = cl.variant === 'dead';
                return (
                  <g key={`tc-${idx}`} pointerEvents="none">
                    <circle
                      cx={cl.x}
                      cy={cl.z}
                      r={cl.radius}
                      fill={isDead ? 'rgba(180, 100, 50, 0.16)' : 'rgba(74, 150, 72, 0.18)'}
                      stroke={isDead ? '#d97706' : '#4ade80'}
                      strokeWidth={1.1}
                      strokeDasharray="3 2"
                    />
                    <text
                      x={cl.x}
                      y={cl.z + 2}
                      textAnchor="middle"
                      fill={isDead ? '#fbbf24' : '#86efac'}
                      fontSize={6}
                      fontFamily="monospace"
                      fontWeight="bold"
                    >
                      {isDead ? '🍂' : '🌳'}
                    </text>
                  </g>
                );
              })}

              {/* Portão 2: 4-bit LEGO Auto-Tiling City Blocks (20x20m fused footprints!) */}
              {(() => {
                const cells = blueprint.legoCells ?? [];
                if (cells.length === 0) return null;
                const set = new Set(cells.map((c) => `${c.gx},${c.gz}`));
                return cells.map((c) => {
                  const cx = c.gx * 20;
                  const cz = c.gz * 20;
                  const hasE = set.has(`${c.gx + 1},${c.gz}`);
                  const hasS = set.has(`${c.gx},${c.gz + 1}`);
                  const isRuin = c.kind === 'ruin';
                  const fill = isRuin ? 'rgba(234, 88, 12, 0.58)' : 'rgba(214, 184, 146, 0.48)';
                  const stroke = isRuin ? '#fb923c' : '#e7cfa9';
                  return (
                    <g key={`lego-${c.gx},${c.gz}`}>
                      <rect
                        x={cx - 9.2}
                        y={cz - 9.2}
                        width={18.4}
                        height={18.4}
                        rx={1.2}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={1.1}
                      />
                      {hasE && <rect x={cx + 8.6} y={cz - 7.8} width={2.8} height={15.6} fill={fill} />}
                      {hasS && <rect x={cx - 7.8} y={cz + 8.6} width={15.6} height={2.8} fill={fill} />}
                      {isRuin && (
                        <text
                          x={cx}
                          y={cz + 2}
                          textAnchor="middle"
                          fill="#ffedd5"
                          fontSize={6.5}
                          fontFamily="monospace"
                          fontWeight="bold"
                        >
                          R
                        </text>
                      )}
                    </g>
                  );
                });
              })()}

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

              {/* Placed Scenery Props (with true rotated footprint rectangles for Paris Quarters!) */}
              {blueprint.props.map((p, i) => {
                if (p.kind === 'paris_quarter') {
                  const qDef = PARIS_QUARTER_CATALOG.find((q) => q.id === p.quarterId);
                  const col = qDef?.color ?? '#f472b6';
                  const w = p.scaleX || qDef?.w || 20;
                  const d = p.scaleZ || qDef?.d || 20;
                  const deg = (-p.rotationY * 180) / Math.PI;
                  return (
                    <g key={`prop-${i}`} transform={`translate(${p.x}, ${p.z}) rotate(${deg})`}>
                      <rect
                        x={-w * 0.5}
                        y={-d * 0.5}
                        width={w}
                        height={d}
                        rx={1.5}
                        fill="rgba(20, 16, 28, 0.82)"
                        stroke={col}
                        strokeWidth={1.6}
                      />
                      <line x1={0} y1={0} x2={0} y2={d * 0.5 + 4} stroke={col} strokeWidth={1.6} />
                      <text y={1.8} textAnchor="middle" fill={col} fontSize={4.8} fontFamily="monospace" fontWeight="bold">
                        {qDef?.short ?? 'QTR'}
                      </text>
                    </g>
                  );
                }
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

              {/* Live Ghost Preview for Quarter Stamp (shows exact rotated footprint!) & Ground Brush */}
              {hoverWorld && tool === 'paris_quarter' && (() => {
                const qDef = PARIS_QUARTER_CATALOG.find((q) => q.id === selectedQuarterId) ?? PARIS_QUARTER_CATALOG[0];
                return (
                  <g
                    transform={`translate(${hoverWorld.x}, ${hoverWorld.z}) rotate(${-stampRotDeg})`}
                    pointerEvents="none"
                    opacity={0.75}
                  >
                    <rect
                      x={-qDef.w * 0.5}
                      y={-qDef.d * 0.5}
                      width={qDef.w}
                      height={qDef.d}
                      fill="rgba(244, 114, 182, 0.2)"
                      stroke="#f472b6"
                      strokeWidth={1.6}
                      strokeDasharray="3 2"
                    />
                    <line x1={0} y1={0} x2={0} y2={qDef.d * 0.5 + 5} stroke="#fbbf24" strokeWidth={2} />
                  </g>
                );
              })()}
              {hoverWorld && tool === 'paint_lego' && (() => {
                const gx = Math.round(hoverWorld.x / 20);
                const gz = Math.round(hoverWorld.z / 20);
                const cx = gx * 20;
                const cz = gz * 20;
                const clear = legoBrushMode === 'erase' || isLegoCellClearOfTrack(gx, gz);
                const stroke =
                  legoBrushMode === 'erase' ? '#f87171' : clear ? (legoBrushMode === 'ruin' ? '#fb923c' : '#34d399') : '#ef4444';
                const fill =
                  legoBrushMode === 'erase'
                    ? 'rgba(239, 68, 68, 0.18)'
                    : clear
                      ? 'rgba(52, 211, 153, 0.22)'
                      : 'rgba(239, 68, 68, 0.34)';
                return (
                  <rect
                    x={cx - 10}
                    y={cz - 10}
                    width={20}
                    height={20}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={1.8}
                    strokeDasharray="3 2"
                    pointerEvents="none"
                  />
                );
              })()}
              {hoverWorld && tool === 'paint_trees' && (
                <circle
                  cx={hoverWorld.x}
                  cy={hoverWorld.z}
                  r={treeRadius}
                  fill={treeVariant === 'dead' ? 'rgba(217, 119, 6, 0.16)' : 'rgba(74, 222, 128, 0.16)'}
                  stroke={treeVariant === 'dead' ? '#fbbf24' : '#4ade80'}
                  strokeWidth={1.6}
                  strokeDasharray="4 3"
                  pointerEvents="none"
                />
              )}
              {hoverWorld && tool === 'paint_ground' && (
                <circle
                  cx={hoverWorld.x}
                  cy={hoverWorld.z}
                  r={brushRadius}
                  fill="rgba(163, 230, 53, 0.14)"
                  stroke="#a3e635"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  pointerEvents="none"
                />
              )}

              {/* Illustrator-style Bézier Curve Handles for the Selected Control Point */}
              {tool === 'spline' && selectedPtIdx !== null && blueprint.controlPoints[selectedPtIdx] && (() => {
                const pt = blueprint.controlPoints[selectedPtIdx];
                const { inHandle, outHandle } = getEffectiveBezierHandles(blueprint.controlPoints, selectedPtIdx);
                const ix = pt.x + inHandle.x;
                const iz = pt.z + inHandle.z;
                const ox = pt.x + outHandle.x;
                const oz = pt.z + outHandle.z;
                const dragIn = draggingHandle?.ptIdx === selectedPtIdx && draggingHandle.which === 'in';
                const dragOut = draggingHandle?.ptIdx === selectedPtIdx && draggingHandle.which === 'out';
                return (
                  <g>
                    <line x1={pt.x} y1={pt.z} x2={ix} y2={iz} stroke="#38bdf8" strokeWidth={1.6} strokeDasharray="3 2" />
                    <line x1={pt.x} y1={pt.z} x2={ox} y2={oz} stroke="#38bdf8" strokeWidth={1.6} strokeDasharray="3 2" />
                    <circle
                      cx={ix}
                      cy={iz}
                      r={dragIn ? 6.2 : 4.8}
                      fill={dragIn ? '#e0f2fe' : '#0284c7'}
                      stroke="#7dd3fc"
                      strokeWidth={1.8}
                      className="cursor-grab active:cursor-grabbing"
                    />
                    <circle
                      cx={ox}
                      cy={oz}
                      r={dragOut ? 6.2 : 4.8}
                      fill={dragOut ? '#e0f2fe' : '#0284c7'}
                      stroke="#7dd3fc"
                      strokeWidth={1.8}
                      className="cursor-grab active:cursor-grabbing"
                    />
                  </g>
                );
              })()}

              {/* Control Points (Draggable Handles) */}
              {blueprint.controlPoints.map((pt, idx) => {
                const isFirst = idx === 0;
                const isSelected = idx === selectedPtIdx || idx === draggingPtIdx;
                const hasCustomBezier = Boolean(pt.inHandle || pt.outHandle);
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
                    {hasCustomBezier && (
                      <circle r={isSelected ? 11.2 : 9.4} fill="none" stroke="#38bdf8" strokeWidth={1.2} opacity={0.85} />
                    )}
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
                ? '💡 Clique num ponto para abrir as ALÇAS BÉZIER (cianas) • Segure Alt para quebrar simetria • Clique na linha laranja para INSERIR • Botão direito APAGA'
                : tool === 'erase'
                  ? '🗑️ Clique sobre qualquer quarteirão, arquibancada, outdoor ou óleo para remover'
                  : tool === 'rotate_prop'
                    ? '↻ Clique sobre qualquer quarteirão ou prop no mapa para girar +45° (Shift = +15°)'
                    : tool === 'paint_trees'
                      ? `🌳 Clique ou arraste no mapa para plantar "${treeVariant === 'dead' ? 'Árvores Secas / Ruína' : 'Bosque Vivo'}" (raio ${treeRadius}m)`
                      : tool === 'paint_lego'
                      ? `🧱 Arraste na grade 20×20m para ${legoBrushMode === 'erase' ? 'APAGAR blocos LEGO' : legoBrushMode === 'ruin' ? 'pintar RUÍNAS LEGO' : 'pintar QUARTEIRÕES HAUSSMANN LEGO'} (botão direito apaga)`
                      : tool === 'paint_ground'
                      ? `🎨 Arraste no mapa para pintar "${GROUND_BRUSH_CATALOG.find((m) => m.id === brushMaterial)?.label ?? 'Chão'}" (raio ${brushRadius}m)`
                      : tool === 'paris_quarter'
                        ? `🏙️ Clique no mapa para carimbar "${PARIS_QUARTER_CATALOG.find((q) => q.id === selectedQuarterId)?.label ?? 'Quarteirão'}" em ${stampRotDeg}° (aperte R para girar)`
                        : `🎨 Clique no mapa para colocar "${TOOL_CATALOG.find((t) => t.id === tool)?.label ?? 'Prop'}" (vira automaticamente para a pista!)`}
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

          {/* Instant Sky / Atmosphere Mood Bar (AgX Diorama Lighting — 0ms Live Switch!) */}
          {blueprint.useParisKit && (
            <div className="px-2.5 py-1.5 bg-[#090b12] border-b border-zinc-800/80 flex items-center gap-1 overflow-x-auto z-10">
              <span className="text-[9px] font-mono uppercase tracking-wider text-zinc-400 mr-1 shrink-0">
                Céu:
              </span>
              {SKY_MOOD_ORDER.map((moodId: SkyMoodId) => {
                const preset = SKY_MOOD_PRESETS[moodId];
                const active = (blueprint.skyMood ?? 'golden_sunset') === moodId;
                return (
                  <button
                    key={moodId}
                    type="button"
                    title={preset.label}
                    onClick={() => setBlueprint((prev) => ({ ...prev, skyMood: moodId }))}
                    className={`px-2 py-1 rounded border text-[10px] font-mono flex items-center gap-1.5 shrink-0 cursor-pointer transition-all ${
                      active
                        ? 'bg-zinc-800 border-fuchsia-400 text-white font-bold shadow-[0_0_10px_rgba(232,121,249,0.28)]'
                        : 'bg-zinc-950/90 border-zinc-800 text-zinc-300 hover:bg-zinc-900 hover:border-zinc-700'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/25 shrink-0"
                      style={{ background: preset.swatch }}
                    />
                    <span>{preset.emoji} {preset.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div
            ref={previewMountRef}
            className="flex-1 relative cursor-grab active:cursor-grabbing overflow-hidden"
          />

          <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 text-[10px] font-mono">
            <span className="px-2 py-1 rounded bg-black/75 border border-zinc-800 text-zinc-300">
              🖱️ Arraste • Scroll Zoom
            </span>
            {perfStats ? (
              <span
                data-testid="perf-hud"
                className={`px-2 py-1 rounded bg-black/80 border font-bold ${
                  perfStats.fps >= 50
                    ? 'border-emerald-500/50 text-emerald-300'
                    : perfStats.fps >= 30
                      ? 'border-amber-500/50 text-amber-300'
                      : 'border-red-500/60 text-red-300'
                }`}
              >
                {perfStats.fps} FPS • {perfStats.calls} calls • {(perfStats.triangles / 1000).toFixed(1)}k tris • {perfStats.textures} tex
              </span>
            ) : (
              <span className="px-2 py-1 rounded bg-black/75 border border-orange-500/40 text-orange-300">
                Anti-Empipinamento 3D ATIVO
              </span>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
