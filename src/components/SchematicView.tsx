import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getCaseDef, getPackageColor } from '../engine/plantRegistry';
import { DrawingTheme, useDrawingTheme } from '../engine/drawingThemes';
import {
  computeCollisionFreeSchematicLayout,
  FULL_SHEET_H,
  FULL_SHEET_W,
} from '../engine/schematicLayout';
import { DrawingThemeSelector } from './DrawingThemeSelector';
import { EquipmentNode, SolvedPlantModel, StreamEdge, SubPackageId } from '../engine/types';
import {
  buildRevisionCloudPath,
  exportCleanRedlinedPNG,
  exportCleanRedlinedSVG,
  exportMarkupsCSV,
  exportMarkupsJSON,
  loadMarkupsFromBackend,
  loadMarkupsFromLocal,
  MarkupStatus,
  MarkupTool,
  Point2D,
  REDLINE_COLORS,
  RedlineMarkup,
  SavedDrawingMarkupBundle,
  saveMarkupsToBackend,
  saveMarkupsToLocal,
  STAMP_PRESETS,
  StampPresetId,
  translateMarkup,
} from '../engine/markupTypes';
import {
  ArrowUpRight,
  ChevronDown,
  Circle,
  Cloud,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FileImage,
  FileJson,
  FileSpreadsheet,
  GitBranch,
  Hand,
  Highlighter,
  ListChecks,
  Maximize2,
  MessageSquarePlus,
  MousePointer2,
  Move,
  Pencil,
  Redo2,
  RotateCcw,
  Save,
  ShieldAlert,
  Square,
  Stamp,
  Trash2,
  Type,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface SchematicViewProps {
  mode: 'PFD' | 'PID';
  model: SolvedPlantModel;
  selectedId: string | null;
  selectedType: 'equipment' | 'stream' | null;
  onSelectEquipment: (id: string) => void;
  onSelectStream: (id: string) => void;
  highlightPackage: SubPackageId | null;
}

const CANVAS_W = FULL_SHEET_W;
const CANVAS_H = FULL_SHEET_H;

function getLineStroke(s: StreamEdge, isPID: boolean, isLight = false): string {
  if (!s.activeInCase) return isLight ? '#94a3b8' : '#475569';
  if (s.isReliefLine) return '#dc2626';
  if (s.status === 'critical') return '#dc2626';
  if (isPID) {
    if (s.phase === 'Steam') return isLight ? '#c2410c' : '#fb923c';
    if (s.phase === 'Utility') return isLight ? '#0e7490' : '#22d3ee';
    if (s.phase === 'Gas') return isLight ? '#334155' : '#cbd5e1';
    return isLight ? '#1d4ed8' : '#60a5fa';
  }
  if (s.phase === 'Hydrogen') return isLight ? '#7e22ce' : '#c084fc';
  if (s.phase === 'Syngas') return isLight ? '#b45309' : '#f59e0b';
  if (s.phase === 'Hydrocarbon') return isLight ? '#be185d' : '#ec4899';
  if (s.phase === 'Steam') return s.id === 'S-15' ? (isLight ? '#7e22ce' : '#c084fc') : isLight ? '#c2410c' : '#f97316';
  if (s.phase === 'Utility') return s.id === 'S-16' ? (isLight ? '#6d28d9' : '#a855f7') : isLight ? '#0e7490' : '#06b6d4';
  if (s.lineNumber.includes('-RA-')) return isLight ? '#0f766e' : '#14b8a6';
  if (s.lineNumber.includes('-LA-')) return isLight ? '#0369a1' : '#38bdf8';
  return isLight ? '#334155' : '#94a3b8';
}

function renderEquipmentSymbol(
  eq: EquipmentNode,
  pkgColor: string,
  isSelected: boolean,
  isPID: boolean,
  isBypassed: boolean,
  theme: DrawingTheme
) {
  const stroke = isSelected
    ? theme.selectedStroke
    : eq.status === 'critical'
    ? '#dc2626'
    : eq.status === 'warning'
    ? '#d97706'
    : isPID
    ? theme.equipStrokeDefault
    : pkgColor;
  const fill = isBypassed ? (theme.isLight ? '#e2e8f0' : '#1e293b') : theme.equipFill;
  const sw = isSelected ? 2.8 : 1.8;

  switch (eq.kind) {
    case 'column':
      return (
        <g>
          <rect x={-22} y={-52} width={44} height={104} rx={20} fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={-19} y1={-24} x2={19} y2={-24} stroke={stroke} strokeWidth={1} strokeOpacity={0.7} />
          <line x1={-19} y1={24} x2={19} y2={24} stroke={stroke} strokeWidth={1} strokeOpacity={0.7} />
          <line x1={-18} y1={-24} x2={18} y2={24} stroke={stroke} strokeWidth={0.9} strokeOpacity={0.45} />
          <line x1={18} y1={-24} x2={-18} y2={24} stroke={stroke} strokeWidth={0.9} strokeOpacity={0.45} />
        </g>
      );
    case 'exchanger':
      return (
        <g>
          <circle cx={0} cy={0} r={20} fill={fill} stroke={stroke} strokeWidth={sw} />
          <polyline points="-14,-6 -5,6 5,-6 14,6" fill="none" stroke={stroke} strokeWidth={1.6} />
        </g>
      );
    case 'reboiler':
      return (
        <g>
          <rect x={-28} y={-15} width={56} height={30} rx={12} fill={fill} stroke={stroke} strokeWidth={sw} />
          <path d="M -20 4 Q -8 -10 4 4 T 20 4" fill="none" stroke="#f97316" strokeWidth={1.8} />
        </g>
      );
    case 'vessel':
      return (
        <g>
          <rect x={-26} y={-14} width={52} height={28} rx={13} fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={-12} y1={-14} x2={-12} y2={14} stroke={stroke} strokeDasharray="3 2" strokeWidth={1} />
        </g>
      );
    case 'pump':
      return (
        <g>
          <circle cx={0} cy={0} r={14} fill={fill} stroke={stroke} strokeWidth={sw} />
          <polygon points="-5,-7 10,0 -5,7" fill={stroke} opacity={0.85} />
          <line x1={-12} y1={14} x2={12} y2={14} stroke={stroke} strokeWidth={1.6} />
        </g>
      );
    case 'blower':
      return (
        <g>
          <circle cx={0} cy={0} r={18} fill={fill} stroke={stroke} strokeWidth={sw} />
          <polygon points="-8,-10 12,-5 12,5 -8,10" fill="none" stroke={stroke} strokeWidth={1.5} />
        </g>
      );
    case 'psv':
      return (
        <g>
          <polygon points="-10,8 0,-2 10,8" fill={eq.status === 'critical' ? '#ef4444' : fill} stroke={stroke} strokeWidth={sw} />
          <polygon points="0,-2 12,-10 12,4" fill={eq.status === 'critical' ? '#ef4444' : fill} stroke={stroke} strokeWidth={sw} />
          <line x1={0} y1={-2} x2={0} y2={-16} stroke={stroke} strokeWidth={1.6} />
          <path d="M -5 -14 L 5 -12 L -5 -10 L 5 -8" fill="none" stroke={stroke} strokeWidth={1.3} />
        </g>
      );
    case 'boiler':
      return (
        <g>
          <rect x={-30} y={-20} width={60} height={40} rx={5} fill={fill} stroke={stroke} strokeWidth={sw} />
          <path d="M -16 8 Q -8 -12 0 8 T 16 8" fill="none" stroke="#f97316" strokeWidth={2} />
          <line x1={18} y1={-20} x2={18} y2={-34} stroke={stroke} strokeWidth={3} />
        </g>
      );
    case 'heatpump':
      return (
        <g>
          <rect x={-32} y={-22} width={64} height={44} rx={6} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={isBypassed ? '4 3' : undefined} />
          <circle cx={-12} cy={0} r={9} fill="none" stroke="#c084fc" strokeWidth={1.5} />
          <circle cx={12} cy={0} r={9} fill="none" stroke="#c084fc" strokeWidth={1.5} />
          <line x1={-3} y1={0} x2={3} y2={0} stroke="#c084fc" strokeWidth={1.8} />
        </g>
      );
    case 'coolingtower':
      return (
        <g>
          <polygon points="-28,20 -20,-20 20,-20 28,20" fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={-16} y1={-10} x2={16} y2={-10} stroke="#22d3ee" strokeDasharray="3 2" strokeWidth={1.3} />
          <line x1={-18} y1={4} x2={18} y2={4} stroke="#22d3ee" strokeWidth={1.3} />
        </g>
      );
    case 'tank':
      return (
        <g>
          <path d="M -22 20 L -22 -12 L 0 -24 L 22 -12 L 22 20 Z" fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={-20} y1={4} x2={20} y2={4} stroke={stroke} strokeDasharray="4 2" strokeWidth={1.1} />
        </g>
      );
    case 'substation':
      return (
        <g>
          <rect x={-30} y={-18} width={60} height={36} rx={3} fill={fill} stroke={stroke} strokeWidth={sw} />
          <polyline points="-4,-10 -10,1 0,1 -5,11 9,-2 -1,-2 4,-10" fill="#10b981" />
        </g>
      );
    case 'compressor':
      return (
        <g>
          <polygon points="-22,-18 22,-10 22,10 -22,18" fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={-6} y1={-14} x2={-6} y2={14} stroke={stroke} strokeWidth={1.1} />
          <line x1={8} y1={-12} x2={8} y2={12} stroke={stroke} strokeWidth={1.1} />
        </g>
      );
    case 'dryer':
      return (
        <g>
          <rect x={-20} y={-22} width={16} height={44} rx={6} fill={fill} stroke={stroke} strokeWidth={sw} />
          <rect x={4} y={-22} width={16} height={44} rx={6} fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={-12} y1={-10} x2={-12} y2={10} stroke={stroke} strokeDasharray="3 2" strokeWidth={1.1} />
          <line x1={12} y1={-10} x2={12} y2={10} stroke={stroke} strokeDasharray="3 2" strokeWidth={1.1} />
        </g>
      );
    case 'chiller':
      return (
        <g>
          <rect x={-26} y={-18} width={52} height={36} rx={4} fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={-12} y1={0} x2={12} y2={0} stroke="#22d3ee" strokeWidth={1.5} />
          <line x1={0} y1={-12} x2={0} y2={12} stroke="#22d3ee" strokeWidth={1.5} />
          <line x1={-8} y1={-8} x2={8} y2={8} stroke="#22d3ee" strokeWidth={1.2} />
          <line x1={8} y1={-8} x2={-8} y2={8} stroke="#22d3ee" strokeWidth={1.2} />
        </g>
      );
    case 'bullet':
      return (
        <g>
          <rect x={-28} y={-20} width={56} height={16} rx={8} fill={fill} stroke={stroke} strokeWidth={sw} />
          <rect x={-28} y={4} width={56} height={16} rx={8} fill={fill} stroke={stroke} strokeWidth={sw} />
        </g>
      );
    case 'reactor':
      return (
        <g>
          <rect x={-22} y={-34} width={44} height={68} rx={18} fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={-18} y1={-12} x2={18} y2={-12} stroke={stroke} strokeDasharray="3 2" strokeWidth={1.2} />
          <line x1={-18} y1={12} x2={18} y2={12} stroke={stroke} strokeDasharray="3 2" strokeWidth={1.2} />
          <circle cx={0} cy={0} r={5} fill="none" stroke={stroke} strokeWidth={1.3} />
        </g>
      );
    case 'turbine':
      return (
        <g>
          <polygon points="-24,-10 24,-18 24,18 -24,10" fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={0} y1={-14} x2={0} y2={14} stroke={stroke} strokeWidth={1.2} />
        </g>
      );
    case 'electrolyzer':
      return (
        <g>
          <rect x={-32} y={-20} width={64} height={40} rx={5} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={isBypassed ? '4 3' : undefined} />
          <line x1={-14} y1={-12} x2={-14} y2={12} stroke="#c084fc" strokeWidth={2} />
          <line x1={0} y1={-12} x2={0} y2={12} stroke="#c084fc" strokeWidth={2} />
          <line x1={14} y1={-12} x2={14} y2={12} stroke="#c084fc" strokeWidth={2} />
        </g>
      );
  }
}

interface PendingTextDraft {
  type: 'TEXT' | 'CALLOUT' | 'CLOUD';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  defaultText: string;
}

export const SchematicView: React.FC<SchematicViewProps> = ({
  mode,
  model,
  selectedId,
  selectedType,
  onSelectEquipment,
  onSelectStream,
  highlightPackage,
}) => {
  const isPID = mode === 'PID';
  const [theme, setThemeId] = useDrawingTheme();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Layer visibility toggles
  const [showCallouts, setShowCallouts] = useState(true);
  const [showInstruments, setShowInstruments] = useState(true);
  const [showPackages, setShowPackages] = useState(true);
  const [showRedlines, setShowRedlines] = useState(true);

  // Bluebeam Zoom & Pan state (SVG viewBox coordinates)
  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<Point2D>({ x: 0, y: 0 });
  const [cursorSvg, setCursorSvg] = useState<Point2D>({ x: 0, y: 0 });
  const [spacePressed, setSpacePressed] = useState(false);

  // Active Bluebeam Tool & Style
  const [tool, setTool] = useState<MarkupTool>('SELECT');
  const [color, setColor] = useState<string>('#ef4444');
  const [strokeWidth, setStrokeWidth] = useState<number>(2.5);
  const [activeStamp, setActiveStamp] = useState<StampPresetId>('HOLD');
  const [authorName] = useState<string>('Process Eng.');

  // Markups + Equipment Position Overrides + Undo/Redo History
  const [markups, setMarkups] = useState<RedlineMarkup[]>([]);
  const [eqPosOverrides, setEqPosOverrides] = useState<Record<string, Point2D>>({});
  const [undoStack, setUndoStack] = useState<RedlineMarkup[][]>([]);
  const [redoStack, setRedoStack] = useState<RedlineMarkup[][]>([]);
  const [selectedMarkupId, setSelectedMarkupId] = useState<string | null>(null);

  // Interactive Drawing / Dragging refs
  const [draftMarkup, setDraftMarkup] = useState<RedlineMarkup | null>(null);
  const [pendingTextDraft, setPendingTextDraft] = useState<PendingTextDraft | null>(null);
  const [pendingTextValue, setPendingTextValue] = useState<string>('');
  const [showMarkupsDrawer, setShowMarkupsDrawer] = useState<boolean>(false);
  const [exportMenuOpen, setExportMenuOpen] = useState<boolean>(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);

  const isPanningRef = useRef(false);
  const panStartClientRef = useRef<Point2D>({ x: 0, y: 0 });
  const panOriginRef = useRef<Point2D>({ x: 0, y: 0 });
  const draggingMarkupRef = useRef<{ id: string; lastPt: Point2D; snapshot: RedlineMarkup[] } | null>(null);
  const draggingEqRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);

  const { equipment, streams, packages } = model.active;
  const activeCase = getCaseDef(model, model.activeCaseId);

  // Load persisted markups whenever plantId or mode changes
  useEffect(() => {
    let cancelled = false;
    setSelectedMarkupId(null);
    setDraftMarkup(null);
    setPendingTextDraft(null);
    setUndoStack([]);
    setRedoStack([]);
    setHasUnsavedChanges(false);

    const local = loadMarkupsFromLocal(model.plantId, mode);
    if (local) {
      setMarkups(local.markups ?? []);
      setEqPosOverrides(local.eqPosOverrides ?? {});
    } else {
      setMarkups([]);
      setEqPosOverrides({});
    }

    // Also try backend disk JSON if local had nothing or backend has newer timestamp
    loadMarkupsFromBackend(model.plantCode, mode).then((remote) => {
      if (cancelled || !remote) return;
      if (!local || (remote.savedAt && (!local.savedAt || remote.savedAt > local.savedAt))) {
        setMarkups(remote.markups ?? []);
        setEqPosOverrides(remote.eqPosOverrides ?? {});
      }
    });
    return () => {
      cancelled = true;
    };
  }, [model.plantId, model.plantCode, mode]);

  // Collision-free wide-format (1800 x 980) full-plant layout + user drag overrides
  const layoutResult = useMemo(
    () => computeCollisionFreeSchematicLayout(equipment, streams, isPID, eqPosOverrides),
    [equipment, streams, isPID, eqPosOverrides]
  );
  const effectiveEqPos = layoutResult.eqPos;
  const streamPlacements = layoutResult.streamPlacements;

  const eqMap = useMemo(() => Object.fromEntries(equipment.map((e) => [e.id, e])), [equipment]);

  // Push history helper
  const commitMarkups = useCallback(
    (updater: (prev: RedlineMarkup[]) => RedlineMarkup[]) => {
      setMarkups((prev) => {
        const next = updater(prev);
        setUndoStack((u) => [...u.slice(-39), prev]);
        setRedoStack([]);
        setHasUnsavedChanges(true);
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const previous = u[u.length - 1];
      setMarkups((curr) => {
        setRedoStack((r) => [...r.slice(-39), curr]);
        return previous;
      });
      setHasUnsavedChanges(true);
      return u.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setMarkups((curr) => {
        setUndoStack((u) => [...u.slice(-39), curr]);
        return next;
      });
      setHasUnsavedChanges(true);
      return r.slice(0, -1);
    });
  }, []);

  // Build bundle & save (localStorage + FastAPI disk JSON)
  const buildBundle = useCallback(
    (): SavedDrawingMarkupBundle => ({
      version: '1.0',
      plantId: model.plantId,
      plantCode: model.plantCode,
      mode,
      savedAt: new Date().toISOString(),
      markups,
      eqPosOverrides,
    }),
    [model.plantId, model.plantCode, mode, markups, eqPosOverrides]
  );

  const handleSave = useCallback(async () => {
    const bundle = buildBundle();
    saveMarkupsToLocal(bundle);
    const diskOk = await saveMarkupsToBackend(bundle);
    setHasUnsavedChanges(false);
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setSaveBanner(diskOk ? `Saved to Disk + Local (${timeStr})` : `Saved Locally (${timeStr})`);
    setTimeout(() => setSaveBanner(null), 3500);
  }, [buildBundle]);

  // Auto-save to localStorage whenever markups/positions change
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const t = setTimeout(() => {
      saveMarkupsToLocal(buildBundle());
    }, 600);
    return () => clearTimeout(t);
  }, [hasUnsavedChanges, buildBundle]);

  // Keyboard shortcuts (Bluebeam style: Ctrl+S, Ctrl+Z, Ctrl+Y, Space pan, Delete, +, -, 0)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedMarkupId) {
        e.preventDefault();
        commitMarkups((prev) => prev.filter((m) => m.id !== selectedMarkupId));
        setSelectedMarkupId(null);
        return;
      }
      if (e.key === 'Escape') {
        setDraftMarkup(null);
        setPendingTextDraft(null);
        setSelectedMarkupId(null);
        setTool('SELECT');
        return;
      }
      if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(6, Math.round(z * 1.25 * 100) / 100));
        return;
      }
      if (e.key === '-') {
        setZoom((z) => Math.max(0.25, Math.round((z / 1.25) * 100) / 100));
        return;
      }
      if (e.key === '0') {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }

      const shortcutMap: Record<string, MarkupTool> = {
        v: 'SELECT',
        h: 'PAN',
        m: 'MOVE_EQ',
        p: 'PEN',
        l: 'HIGHLIGHTER',
        c: 'CLOUD',
        a: 'CALLOUT',
        r: 'ARROW',
        b: 'RECT',
        o: 'ELLIPSE',
        t: 'TEXT',
        s: 'STAMP',
        e: 'ERASER',
      };
      const mapped = shortcutMap[e.key.toLowerCase()];
      if (mapped && !e.ctrlKey && !e.metaKey && !e.altKey) {
        setTool(mapped);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handleSave, handleUndo, handleRedo, selectedMarkupId, commitMarkups]);

  // Convert client mouse coordinates -> SVG drawing coordinates (accounting for viewBox, pan & zoom)
  const clientToDrawingPt = useCallback(
    (clientX: number, clientY: number): Point2D => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const ctm = svg.getScreenCTM();
      if (!ctm) return { x: 0, y: 0 };
      const svgPt = pt.matrixTransform(ctm.inverse());
      return {
        x: Math.round(((svgPt.x - pan.x) / zoom) * 10) / 10,
        y: Math.round(((svgPt.y - pan.y) / zoom) * 10) / 10,
      };
    },
    [pan, zoom]
  );

  // Convert client coordinates -> raw SVG viewBox coordinates (before pan/zoom)
  const clientToRawSvgPt = useCallback((clientX: number, clientY: number): Point2D => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const svgPt = pt.matrixTransform(ctm.inverse());
    return { x: svgPt.x, y: svgPt.y };
  }, []);

  // Cursor-centered smooth wheel zoom
  const handleWheel = useCallback(
    (e: React.WheelEvent<SVGSVGElement>) => {
      e.preventDefault();
      const raw = clientToRawSvgPt(e.clientX, e.clientY);
      const factor = e.deltaY < 0 ? 1.16 : 1 / 1.16;
      setZoom((prevZoom) => {
        const nextZoom = Math.max(0.25, Math.min(6.0, Math.round(prevZoom * factor * 100) / 100));
        const ratio = nextZoom / prevZoom;
        setPan((prevPan) => ({
          x: raw.x - (raw.x - prevPan.x) * ratio,
          y: raw.y - (raw.y - prevPan.y) * ratio,
        }));
        return nextZoom;
      });
    },
    [clientToRawSvgPt]
  );

  const zoomAtCenter = (mult: number) => {
    const cx = CANVAS_W / 2;
    const cy = CANVAS_H / 2;
    setZoom((prevZoom) => {
      const nextZoom = Math.max(0.25, Math.min(6.0, Math.round(prevZoom * mult * 100) / 100));
      const ratio = nextZoom / prevZoom;
      setPan((prevPan) => ({
        x: cx - (cx - prevPan.x) * ratio,
        y: cy - (cy - prevPan.y) * ratio,
      }));
      return nextZoom;
    });
  };

  const resetView = () => {
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
  };

  const nextMarkupId = () => `MK-${String(markups.length + 1).padStart(2, '0')}-${Math.floor(Math.random() * 90 + 10)}`;

  // Pointer Down on SVG Canvas
  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    setExportMenuOpen(false);
    // Middle-click OR Spacebar OR PAN tool => Pan Viewport
    if (e.button === 1 || spacePressed || tool === 'PAN') {
      e.preventDefault();
      isPanningRef.current = true;
      panStartClientRef.current = clientToRawSvgPt(e.clientX, e.clientY);
      panOriginRef.current = { ...pan };
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      return;
    }

    if (e.button !== 0) return;
    const pt = clientToDrawingPt(e.clientX, e.clientY);

    if (tool === 'SELECT' || tool === 'MOVE_EQ' || tool === 'ERASER') {
      if (tool === 'SELECT') setSelectedMarkupId(null);
      return;
    }

    // Immediate stamp placement
    if (tool === 'STAMP') {
      const preset = STAMP_PRESETS.find((s) => s.id === activeStamp) ?? STAMP_PRESETS[0];
      const newStamp: RedlineMarkup = {
        id: nextMarkupId(),
        type: 'STAMP',
        color: preset.color,
        strokeWidth: 2,
        opacity: 0.95,
        x1: pt.x,
        y1: pt.y,
        stampId: preset.id,
        text: preset.label,
        author: authorName,
        status: 'OPEN',
        comment: `${preset.label} — ${preset.sublabel}`,
        createdAt: new Date().toLocaleString(),
      };
      commitMarkups((prev) => [...prev, newStamp]);
      setSelectedMarkupId(newStamp.id);
      return;
    }

    // Text Note placement -> open inline popover
    if (tool === 'TEXT') {
      setPendingTextDraft({
        type: 'TEXT',
        x1: pt.x,
        y1: pt.y,
        x2: pt.x,
        y2: pt.y,
        defaultText: '',
      });
      setPendingTextValue('');
      return;
    }

    // Start Drag-Draw for PEN, HIGHLIGHTER, CLOUD, CALLOUT, ARROW, RECT, ELLIPSE
    const isHi = tool === 'HIGHLIGHTER';
    const draft: RedlineMarkup = {
      id: nextMarkupId(),
      type: tool as RedlineMarkup['type'],
      color: isHi && color === '#ef4444' ? '#facc15' : color,
      strokeWidth: isHi ? Math.max(12, strokeWidth * 4) : strokeWidth,
      opacity: isHi ? 0.36 : 0.95,
      points: tool === 'PEN' || tool === 'HIGHLIGHTER' ? [pt] : undefined,
      x1: pt.x,
      y1: pt.y,
      x2: pt.x,
      y2: pt.y,
      author: authorName,
      status: 'OPEN',
      comment: '',
      createdAt: new Date().toLocaleString(),
    };
    setDraftMarkup(draft);
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = clientToDrawingPt(e.clientX, e.clientY);
    setCursorSvg(pt);

    if (isPanningRef.current) {
      const now = clientToRawSvgPt(e.clientX, e.clientY);
      setPan({
        x: panOriginRef.current.x + (now.x - panStartClientRef.current.x),
        y: panOriginRef.current.y + (now.y - panStartClientRef.current.y),
      });
      return;
    }

    if (draggingEqRef.current) {
      const { id, offsetX, offsetY } = draggingEqRef.current;
      const nx = Math.max(36, Math.min(CANVAS_W - 36, Math.round(pt.x + offsetX)));
      const ny = Math.max(36, Math.min(CANVAS_H - 36, Math.round(pt.y + offsetY)));
      setEqPosOverrides((prev) => ({ ...prev, [id]: { x: nx, y: ny } }));
      setHasUnsavedChanges(true);
      return;
    }

    if (draggingMarkupRef.current) {
      const drag = draggingMarkupRef.current;
      const dx = pt.x - drag.lastPt.x;
      const dy = pt.y - drag.lastPt.y;
      drag.lastPt = pt;
      setMarkups((prev) => prev.map((m) => (m.id === drag.id ? translateMarkup(m, dx, dy) : m)));
      return;
    }

    if (!draftMarkup) return;

    if (draftMarkup.type === 'PEN' || draftMarkup.type === 'HIGHLIGHTER') {
      const pts = draftMarkup.points ?? [];
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 2.2) {
        setDraftMarkup({ ...draftMarkup, points: [...pts, pt] });
      }
    } else {
      setDraftMarkup({ ...draftMarkup, x2: pt.x, y2: pt.y });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (isPanningRef.current) {
      isPanningRef.current = false;
      try {
        (e.currentTarget as Element).releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      return;
    }

    if (draggingEqRef.current) {
      draggingEqRef.current = null;
      return;
    }

    if (draggingMarkupRef.current) {
      const snap = draggingMarkupRef.current.snapshot;
      draggingMarkupRef.current = null;
      setUndoStack((u) => [...u.slice(-39), snap]);
      setRedoStack([]);
      setHasUnsavedChanges(true);
      return;
    }

    if (!draftMarkup) return;
    try {
      (e.currentTarget as Element).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const finished = draftMarkup;
    setDraftMarkup(null);

    const dist = Math.hypot((finished.x2 ?? 0) - (finished.x1 ?? 0), (finished.y2 ?? 0) - (finished.y1 ?? 0));

    if (finished.type === 'PEN' || finished.type === 'HIGHLIGHTER') {
      if ((finished.points?.length ?? 0) >= 2) {
        commitMarkups((prev) => [...prev, finished]);
      }
      return;
    }

    if (dist < 6) return;

    if (finished.type === 'CALLOUT') {
      setPendingTextDraft({
        type: 'CALLOUT',
        x1: finished.x1 ?? 0,
        y1: finished.y1 ?? 0,
        x2: finished.x2 ?? 0,
        y2: finished.y2 ?? 0,
        defaultText: 'VERIFY LINE SIZE / SPEC',
      });
      setPendingTextValue('VERIFY LINE SIZE / SPEC');
      return;
    }

    if (finished.type === 'CLOUD') {
      const revIdx = markups.filter((m) => m.type === 'CLOUD').length + 1;
      const cloud: RedlineMarkup = {
        ...finished,
        text: `Δ${revIdx}`,
        comment: `Rev Cloud Δ${revIdx}`,
      };
      commitMarkups((prev) => [...prev, cloud]);
      setSelectedMarkupId(cloud.id);
      return;
    }

    commitMarkups((prev) => [...prev, finished]);
    setSelectedMarkupId(finished.id);
  };

  const confirmPendingText = () => {
    if (!pendingTextDraft) return;
    const txt = pendingTextValue.trim() || (pendingTextDraft.type === 'CALLOUT' ? 'CHECK NOTE' : 'NOTE');
    const newM: RedlineMarkup = {
      id: nextMarkupId(),
      type: pendingTextDraft.type,
      color,
      strokeWidth,
      opacity: 0.96,
      x1: pendingTextDraft.x1,
      y1: pendingTextDraft.y1,
      x2: pendingTextDraft.x2,
      y2: pendingTextDraft.y2,
      text: txt,
      author: authorName,
      status: 'OPEN',
      comment: txt,
      createdAt: new Date().toLocaleString(),
    };
    commitMarkups((prev) => [...prev, newM]);
    setSelectedMarkupId(newM.id);
    setPendingTextDraft(null);
    setPendingTextValue('');
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as SavedDrawingMarkupBundle;
        if (Array.isArray(parsed.markups)) {
          commitMarkups(() => parsed.markups);
          if (parsed.eqPosOverrides) setEqPosOverrides(parsed.eqPosOverrides);
          setSaveBanner(`Loaded ${parsed.markups.length} markups from ${file.name}`);
          setTimeout(() => setSaveBanner(null), 3500);
        }
      } catch {
        setSaveBanner('Invalid markup JSON file');
        setTimeout(() => setSaveBanner(null), 3000);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Compute PFD/P&ID bounding boxes for each package using live effective positions
  const pkgZones = useMemo(() => {
    return packages
      .map((pkg) => {
        const nodes = equipment.filter((e) => e.subPackage === pkg.id);
        if (nodes.length === 0) return null;
        const xs = nodes.map((n) => effectiveEqPos[n.id]?.x ?? n.pfdPos.x);
        const ys = nodes.map((n) => effectiveEqPos[n.id]?.y ?? n.pfdPos.y);
        return {
          pkg,
          minX: Math.min(...xs) - 54,
          maxX: Math.max(...xs) + 54,
          minY: Math.min(...ys) - 64,
          maxY: Math.max(...ys) + 48,
        };
      })
      .filter(Boolean) as {
      pkg: (typeof packages)[number];
      minX: number;
      maxX: number;
      minY: number;
      maxY: number;
    }[];
  }, [packages, equipment, effectiveEqPos]);

  // Render a single RedlineMarkup inside SVG
  const renderMarkup = (m: RedlineMarkup, isDraft = false) => {
    const isSel = !isDraft && selectedMarkupId === m.id;
    const interactiveProps = isDraft
      ? { pointerEvents: 'none' as const }
      : {
          className:
            tool === 'ERASER'
              ? 'cursor-not-allowed'
              : tool === 'SELECT'
              ? 'cursor-move'
              : 'pointer-events-none',
          onPointerDown: (e: React.PointerEvent) => {
            if (tool === 'ERASER') {
              e.stopPropagation();
              commitMarkups((prev) => prev.filter((item) => item.id !== m.id));
              if (selectedMarkupId === m.id) setSelectedMarkupId(null);
            } else if (tool === 'SELECT') {
              e.stopPropagation();
              setSelectedMarkupId(m.id);
              const pt = clientToDrawingPt(e.clientX, e.clientY);
              draggingMarkupRef.current = { id: m.id, lastPt: pt, snapshot: markups };
            }
          },
        };

    switch (m.type) {
      case 'PEN':
      case 'HIGHLIGHTER': {
        const ptsStr = (m.points ?? []).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
        return (
          <g key={m.id} {...interactiveProps}>
            <polyline
              points={ptsStr}
              fill="none"
              stroke="transparent"
              strokeWidth={Math.max(14, m.strokeWidth + 8)}
            />
            <polyline
              points={ptsStr}
              fill="none"
              stroke={m.color}
              strokeWidth={m.strokeWidth}
              strokeOpacity={m.opacity}
              strokeLinecap="round"
              strokeLinejoin="round"
              style={isSel ? { filter: 'drop-shadow(0 0 4px #fbbf24)' } : undefined}
            />
          </g>
        );
      }

      case 'CLOUD': {
        const x1 = m.x1 ?? 0;
        const y1 = m.y1 ?? 0;
        const x2 = m.x2 ?? x1 + 40;
        const y2 = m.y2 ?? y1 + 30;
        const d = buildRevisionCloudPath(x1, y1, x2, y2);
        const topRightX = Math.max(x1, x2);
        const topRightY = Math.min(y1, y2);
        return (
          <g key={m.id} {...interactiveProps}>
            <path
              d={d}
              fill={m.color}
              fillOpacity={0.08}
              stroke={m.color}
              strokeWidth={m.strokeWidth}
              strokeOpacity={m.opacity}
              strokeLinejoin="round"
            />
            {isSel && (
              <rect
                data-editor-ui="true"
                x={Math.min(x1, x2) - 4}
                y={Math.min(y1, y2) - 4}
                width={Math.abs(x2 - x1) + 8}
                height={Math.abs(y2 - y1) + 8}
                fill="none"
                stroke="#fbbf24"
                strokeWidth={1.2}
                strokeDasharray="4 3"
              />
            )}
            {m.text && (
              <g transform={`translate(${topRightX - 4}, ${topRightY - 4})`}>
                <polygon points="0,-13 13,8 -13,8" fill="#0f172a" stroke={m.color} strokeWidth={1.6} />
                <text y={4} textAnchor="middle" fill={m.color} fontSize={7.5} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                  {m.text.replace('Δ', '')}
                </text>
              </g>
            )}
          </g>
        );
      }

      case 'ARROW': {
        const x1 = m.x1 ?? 0;
        const y1 = m.y1 ?? 0;
        const x2 = m.x2 ?? x1;
        const y2 = m.y2 ?? y1;
        const ang = Math.atan2(y2 - y1, x2 - x1);
        const headLen = 11 + m.strokeWidth;
        const ax1 = x2 - headLen * Math.cos(ang - Math.PI / 6);
        const ay1 = y2 - headLen * Math.sin(ang - Math.PI / 6);
        const ax2 = x2 - headLen * Math.cos(ang + Math.PI / 6);
        const ay2 = y2 - headLen * Math.sin(ang + Math.PI / 6);
        return (
          <g key={m.id} {...interactiveProps}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={14} />
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={m.color}
              strokeWidth={m.strokeWidth}
              strokeLinecap="round"
            />
            <polygon points={`${x2},${y2} ${ax1},${ay1} ${ax2},${ay2}`} fill={m.color} />
            {isSel && (
              <>
                <circle data-editor-ui="true" cx={x1} cy={y1} r={4} fill="#fbbf24" />
                <circle data-editor-ui="true" cx={x2} cy={y2} r={4} fill="#fbbf24" />
              </>
            )}
          </g>
        );
      }

      case 'RECT': {
        const x = Math.min(m.x1 ?? 0, m.x2 ?? 0);
        const y = Math.min(m.y1 ?? 0, m.y2 ?? 0);
        const w = Math.abs((m.x2 ?? 0) - (m.x1 ?? 0));
        const h = Math.abs((m.y2 ?? 0) - (m.y1 ?? 0));
        return (
          <g key={m.id} {...interactiveProps}>
            <rect
              x={x}
              y={y}
              width={w}
              height={h}
              fill={m.color}
              fillOpacity={0.07}
              stroke={m.color}
              strokeWidth={m.strokeWidth}
            />
            {isSel && (
              <rect
                data-editor-ui="true"
                x={x - 3}
                y={y - 3}
                width={w + 6}
                height={h + 6}
                fill="none"
                stroke="#fbbf24"
                strokeDasharray="4 3"
              />
            )}
          </g>
        );
      }

      case 'ELLIPSE': {
        const cx = ((m.x1 ?? 0) + (m.x2 ?? 0)) / 2;
        const cy = ((m.y1 ?? 0) + (m.y2 ?? 0)) / 2;
        const rx = Math.max(4, Math.abs((m.x2 ?? 0) - (m.x1 ?? 0)) / 2);
        const ry = Math.max(4, Math.abs((m.y2 ?? 0) - (m.y1 ?? 0)) / 2);
        return (
          <g key={m.id} {...interactiveProps}>
            <ellipse
              cx={cx}
              cy={cy}
              rx={rx}
              ry={ry}
              fill={m.color}
              fillOpacity={0.07}
              stroke={m.color}
              strokeWidth={m.strokeWidth}
            />
            {isSel && (
              <rect
                data-editor-ui="true"
                x={cx - rx - 3}
                y={cy - ry - 3}
                width={rx * 2 + 6}
                height={ry * 2 + 6}
                fill="none"
                stroke="#fbbf24"
                strokeDasharray="4 3"
              />
            )}
          </g>
        );
      }

      case 'CALLOUT': {
        const x1 = m.x1 ?? 0; // arrow tip on drawing
        const y1 = m.y1 ?? 0;
        const x2 = m.x2 ?? x1 + 60; // box anchor
        const y2 = m.y2 ?? y1 - 35;
        const label = m.text || (isDraft ? 'Callout...' : 'NOTE');
        const boxW = Math.max(96, Math.min(240, label.length * 6.6 + 18));
        const boxH = 24;
        const kneeX = x2 >= x1 ? x2 - 14 : x2 + 14;
        const boxX = x2 >= x1 ? x2 : x2 - boxW;
        const boxY = y2 - boxH / 2;
        const ang = Math.atan2(y1 - y2, x1 - kneeX);
        const ax1 = x1 - 10 * Math.cos(ang - Math.PI / 6);
        const ay1 = y1 - 10 * Math.sin(ang - Math.PI / 6);
        const ax2 = x1 - 10 * Math.cos(ang + Math.PI / 6);
        const ay2 = y1 - 10 * Math.sin(ang + Math.PI / 6);
        return (
          <g key={m.id} {...interactiveProps}>
            <polyline
              points={`${x1},${y1} ${kneeX},${y2} ${x2},${y2}`}
              fill="none"
              stroke={m.color}
              strokeWidth={Math.max(1.8, m.strokeWidth * 0.8)}
            />
            <polygon points={`${x1},${y1} ${ax1},${ay1} ${ax2},${ay2}`} fill={m.color} />
            <rect
              x={boxX}
              y={boxY}
              width={boxW}
              height={boxH}
              rx={4}
              fill="#0b1120"
              fillOpacity={0.94}
              stroke={isSel ? '#fbbf24' : m.color}
              strokeWidth={isSel ? 2.2 : 1.6}
            />
            <text
              x={boxX + 8}
              y={boxY + 15.5}
              fill={m.color}
              fontSize={9.5}
              fontWeight="bold"
              fontFamily="JetBrains Mono, monospace"
            >
              {label}
            </text>
          </g>
        );
      }

      case 'TEXT': {
        const x = m.x1 ?? 0;
        const y = m.y1 ?? 0;
        const label = m.text || 'NOTE';
        const w = Math.max(60, label.length * 6.8 + 14);
        return (
          <g key={m.id} {...interactiveProps}>
            <rect
              x={x - 5}
              y={y - 14}
              width={w}
              height={20}
              rx={3}
              fill="#0b1120"
              fillOpacity={0.86}
              stroke={isSel ? '#fbbf24' : m.color}
              strokeWidth={isSel ? 1.8 : 1}
              strokeDasharray={isSel ? '3 2' : undefined}
            />
            <text
              x={x + 2}
              y={y}
              fill={m.color}
              fontSize={10.5}
              fontWeight="bold"
              fontFamily="JetBrains Mono, monospace"
            >
              {label}
            </text>
          </g>
        );
      }

      case 'STAMP': {
        const x = m.x1 ?? 100;
        const y = m.y1 ?? 100;
        const preset = STAMP_PRESETS.find((s) => s.id === m.stampId) ?? STAMP_PRESETS[0];
        const dateStr = new Date().toISOString().slice(0, 10);
        return (
          <g key={m.id} transform={`translate(${x}, ${y}) rotate(-7)`} {...interactiveProps}>
            <rect
              x={-68}
              y={-22}
              width={136}
              height={44}
              rx={5}
              fill="#0b1120"
              fillOpacity={0.82}
              stroke={isSel ? '#fbbf24' : preset.color}
              strokeWidth={2.5}
            />
            <rect
              x={-64}
              y={-18}
              width={128}
              height={36}
              rx={3}
              fill="none"
              stroke={preset.color}
              strokeWidth={0.9}
              strokeDasharray="3 2"
            />
            <text
              y={-3}
              textAnchor="middle"
              fill={preset.color}
              fontSize={11.5}
              fontWeight="bold"
              fontFamily="JetBrains Mono, monospace"
            >
              {preset.label}
            </text>
            <text
              y={10}
              textAnchor="middle"
              fill={preset.color}
              fillOpacity={0.9}
              fontSize={7}
              fontFamily="JetBrains Mono, monospace"
            >
              {preset.sublabel} · {dateStr}
            </text>
          </g>
        );
      }
    }
  };

  const cursorClass =
    spacePressed || tool === 'PAN'
      ? 'cursor-grab active:cursor-grabbing'
      : tool === 'SELECT'
      ? 'cursor-default'
      : tool === 'MOVE_EQ'
      ? 'cursor-move'
      : tool === 'ERASER'
      ? 'cursor-not-allowed'
      : 'cursor-crosshair';

  const openCount = markups.filter((m) => m.status === 'OPEN').length;
  const hasMovedEquip = Object.keys(eqPosOverrides).length > 0;

  return (
    <div className="relative w-full h-full flex flex-col bg-[#080e1c] overflow-hidden select-none">
      {/* ================= ROW 1: SHEET HEADER, ZOOM & SAVE / EXPORT ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-800 bg-slate-900/95">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
            <GitBranch className="w-4 h-4 text-cyan-400" />
            {isPID ? 'P&ID Editor (ISA-5.1)' : 'PFD Editor (Live HMB)'}
          </div>
          <span
            className="text-[10px] font-mono px-1.5 py-0.5 rounded border"
            style={{
              color: activeCase.color,
              borderColor: `${activeCase.color}66`,
              backgroundColor: `${activeCase.color}18`,
            }}
          >
            {activeCase.code}: {activeCase.shortLabel}
          </span>

          {/* Zoom Controls Cluster */}
          <div className="flex items-center bg-slate-950 border border-slate-700/80 rounded-md overflow-hidden ml-1">
            <button
              onClick={() => zoomAtCenter(1 / 1.25)}
              className="px-1.5 py-1 text-slate-300 hover:bg-slate-800 hover:text-white"
              title="Zoom Out (-)"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={resetView}
              className="px-2 py-1 text-[11px] font-mono text-cyan-300 hover:bg-slate-800 border-x border-slate-800 min-w-[50px]"
              title="Reset Zoom to 100% (0)"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              onClick={() => zoomAtCenter(1.25)}
              className="px-1.5 py-1 text-slate-300 hover:bg-slate-800 hover:text-white"
              title="Zoom In (+)"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={resetView}
              className="px-1.5 py-1 text-slate-400 hover:bg-slate-800 hover:text-white border-l border-slate-800"
              title="Fit to Screen (0)"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <DrawingThemeSelector activeThemeId={theme.id} onChange={setThemeId} />
        </div>

        {/* Layer toggles + Save + Export Menu */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShowPackages((v) => !v)}
            className={`px-2 py-1 rounded text-[11px] font-medium ${
              showPackages ? 'bg-slate-700 text-cyan-300' : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            Packages
          </button>
          {isPID ? (
            <button
              onClick={() => setShowInstruments((v) => !v)}
              className={`px-2 py-1 rounded text-[11px] font-medium ${
                showInstruments ? 'bg-slate-700 text-emerald-300' : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              ISA Inst.
            </button>
          ) : (
            <button
              onClick={() => setShowCallouts((v) => !v)}
              className={`px-2 py-1 rounded text-[11px] font-medium flex items-center gap-1 ${
                showCallouts ? 'bg-slate-700 text-amber-300' : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              <Eye className="w-3 h-3" /> Stream Flags
            </button>
          )}

          <button
            onClick={() => setShowRedlines((v) => !v)}
            className={`px-2 py-1 rounded text-[11px] font-medium flex items-center gap-1 ${
              showRedlines ? 'bg-rose-950/70 border border-rose-500/40 text-rose-200' : 'bg-slate-900 text-slate-400 border border-slate-700'
            }`}
            title="Show / Hide Redline Markup Layer"
          >
            {showRedlines ? <Eye className="w-3 h-3 text-rose-400" /> : <EyeOff className="w-3 h-3" />}
            Redlines ({markups.length})
          </button>

          {/* Bluebeam Save Button */}
          <button
            onClick={handleSave}
            className={`px-2.5 py-1 rounded text-[11px] font-semibold flex items-center gap-1 transition-colors ${
              hasUnsavedChanges
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow shadow-emerald-600/40'
                : 'bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/35'
            }`}
            title="Save Markups & Layout to Disk + Browser (Ctrl+S)"
          >
            <Save className="w-3.5 h-3.5" />
            Save{hasUnsavedChanges ? '*' : ''}
          </button>

          {/* Export / Import Dropdown */}
          <div className="relative">
            <button
              onClick={() => setExportMenuOpen((v) => !v)}
              className="px-2.5 py-1 rounded text-[11px] font-medium bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> Export <ChevronDown className="w-3 h-3" />
            </button>
            {exportMenuOpen && (
              <div className="absolute right-0 mt-1 w-60 rounded-lg border border-slate-700 bg-slate-900 shadow-2xl py-1 z-50 text-xs">
                <button
                  onClick={() => {
                    if (svgRef.current) {
                      exportCleanRedlinedSVG(
                        svgRef.current,
                        `SuperChE_${model.plantCode}_${mode}_${model.activeCaseId}_Redlined.svg`,
                        CANVAS_W,
                        CANVAS_H
                      );
                    }
                    setExportMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 text-slate-200"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-400" /> Export Redlined SVG (Vector)
                </button>
                <button
                  onClick={() => {
                    if (svgRef.current) {
                      exportCleanRedlinedPNG(
                        svgRef.current,
                        `SuperChE_${model.plantCode}_${mode}_${model.activeCaseId}_Redlined.png`,
                        CANVAS_W,
                        CANVAS_H,
                        theme.canvasBg
                      );
                    }
                    setExportMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 text-slate-200"
                >
                  <FileImage className="w-3.5 h-3.5 text-emerald-400" /> Export High-Res PNG (2×)
                </button>
                <div className="border-t border-slate-800 my-1" />
                <button
                  onClick={() => {
                    exportMarkupsJSON(buildBundle());
                    setExportMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 text-slate-200"
                >
                  <FileJson className="w-3.5 h-3.5 text-amber-400" /> Save Redlines File (.JSON)
                </button>
                <button
                  onClick={() => {
                    fileInputRef.current?.click();
                    setExportMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 text-slate-200"
                >
                  <Upload className="w-3.5 h-3.5 text-purple-400" /> Load Redlines File (.JSON)
                </button>
                <button
                  onClick={() => {
                    exportMarkupsCSV(buildBundle());
                    setExportMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 text-slate-200"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-rose-400" /> Export Markups Punchlist (.CSV)
                </button>
              </div>
            )}
            <input ref={fileInputRef} type="file" accept=".json" onChange={handleImportJSON} className="hidden" />
          </div>
        </div>
      </div>

      {/* ================= ROW 2: BLUEBEAM REDLINE & MARKUP TOOL RIBBON ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-800 bg-[#0b1222]">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'SELECT', icon: MousePointer2, label: 'Select', key: 'V' },
              { id: 'PAN', icon: Hand, label: 'Pan', key: 'H' },
              { id: 'MOVE_EQ', icon: Move, label: 'Move Eq', key: 'M' },
              null,
              { id: 'PEN', icon: Pencil, label: 'Pen', key: 'P' },
              { id: 'HIGHLIGHTER', icon: Highlighter, label: 'Highlight', key: 'L' },
              { id: 'CLOUD', icon: Cloud, label: 'Rev Cloud', key: 'C' },
              { id: 'CALLOUT', icon: MessageSquarePlus, label: 'Callout', key: 'A' },
              { id: 'ARROW', icon: ArrowUpRight, label: 'Arrow', key: 'R' },
              { id: 'RECT', icon: Square, label: 'Box', key: 'B' },
              { id: 'ELLIPSE', icon: Circle, label: 'Circle', key: 'O' },
              { id: 'TEXT', icon: Type, label: 'Text', key: 'T' },
              { id: 'STAMP', icon: Stamp, label: 'Stamp', key: 'S' },
              null,
              { id: 'ERASER', icon: Eraser, label: 'Eraser', key: 'E' },
            ] as const
          ).map((item, idx) =>
            item === null ? (
              <div key={`sep-${idx}`} className="w-px h-5 bg-slate-800 mx-0.5" />
            ) : (
              <button
                key={item.id}
                onClick={() => setTool(item.id)}
                className={`px-2 py-1 rounded text-[11px] font-medium flex items-center gap-1 transition-colors ${
                  tool === item.id
                    ? 'bg-red-600 text-white shadow shadow-red-600/30'
                    : 'bg-slate-900/90 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-800'
                }`}
                title={`${item.label} (${item.key})`}
              >
                <item.icon className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">{item.label}</span>
              </button>
            )
          )}

          {/* Stamp preset selector when STAMP tool is active */}
          {tool === 'STAMP' && (
            <select
              value={activeStamp}
              onChange={(e) => setActiveStamp(e.target.value as StampPresetId)}
              className="ml-1 bg-slate-950 border border-amber-500/50 text-[11px] font-mono text-amber-300 rounded px-2 py-1"
            >
              {STAMP_PRESETS.map((st) => (
                <option key={st.id} value={st.id}>
                  Stamp: {st.label}
                </option>
              ))}
            </select>
          )}

          {/* Reset Moved Equipment Positions */}
          {hasMovedEquip && (
            <button
              onClick={() => {
                setEqPosOverrides({});
                setHasUnsavedChanges(true);
              }}
              className="ml-1 px-2 py-1 rounded text-[10px] font-mono bg-amber-950/70 border border-amber-500/40 text-amber-300 hover:bg-amber-900/60 flex items-center gap-1"
              title="Reset dragged equipment symbols to default SSOT positions"
            >
              <RotateCcw className="w-3 h-3" /> Reset Layout
            </button>
          )}
        </div>

        {/* Right Side: Color Swatches, Stroke Width, Undo/Redo, Markups List */}
        <div className="flex items-center gap-2">
          {/* Color Swatches */}
          <div className="flex items-center gap-1 bg-slate-950 px-1.5 py-1 rounded border border-slate-800">
            {REDLINE_COLORS.map((c) => (
              <button
                key={c.hex}
                onClick={() => {
                  setColor(c.hex);
                  if (selectedMarkupId) {
                    commitMarkups((prev) =>
                      prev.map((m) => (m.id === selectedMarkupId ? { ...m, color: c.hex } : m))
                    );
                  }
                }}
                className={`w-4 h-4 rounded-full transition-transform ${
                  color === c.hex ? 'ring-2 ring-white scale-110' : 'opacity-80 hover:opacity-100'
                }`}
                style={{ backgroundColor: c.hex }}
                title={c.name}
              />
            ))}
          </div>

          {/* Stroke Width */}
          <select
            value={strokeWidth}
            onChange={(e) => setStrokeWidth(parseFloat(e.target.value))}
            className="bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-[11px] font-mono text-slate-300"
            title="Redline Stroke Width"
          >
            <option value={1.6}>Thin</option>
            <option value={2.5}>Med</option>
            <option value={4.5}>Thick</option>
            <option value={7}>Bold</option>
          </select>

          {/* Undo / Redo */}
          <div className="flex items-center bg-slate-950 border border-slate-800 rounded overflow-hidden">
            <button
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              className="px-1.5 py-1 text-slate-300 hover:bg-slate-800 disabled:opacity-30"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              className="px-1.5 py-1 text-slate-300 hover:bg-slate-800 disabled:opacity-30 border-l border-slate-800"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Markups List Toggle */}
          <button
            onClick={() => setShowMarkupsDrawer((v) => !v)}
            className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 border ${
              showMarkupsDrawer
                ? 'bg-cyan-600/25 border-cyan-500 text-cyan-200'
                : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
            title="Toggle Bluebeam Markups Punchlist Panel"
          >
            <ListChecks className="w-3.5 h-3.5 text-cyan-400" />
            Markups ({markups.length})
            {openCount > 0 && (
              <span className="ml-0.5 px-1 rounded bg-red-600 text-white text-[9px] font-mono">{openCount}</span>
            )}
          </button>

          {markups.length > 0 && (
            <button
              onClick={() => {
                commitMarkups(() => []);
                setSelectedMarkupId(null);
              }}
              className="p-1 rounded text-slate-400 hover:text-red-400 hover:bg-red-950/40"
              title="Clear All Markups on Current Sheet (Undoable with Ctrl+Z)"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Save Confirmation Toast */}
      {saveBanner && (
        <div className="absolute top-24 right-5 z-50 px-3 py-1.5 rounded-lg bg-emerald-950/95 border border-emerald-500/60 text-emerald-200 text-xs font-mono shadow-xl">
          ✓ {saveBanner}
        </div>
      )}

      {/* Inline Callout / Text Note Input Modal */}
      {pendingTextDraft && (
        <div className="absolute inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 p-4 shadow-2xl space-y-3">
            <div className="text-xs font-bold font-mono text-cyan-300 uppercase">
              {pendingTextDraft.type === 'CALLOUT' ? 'Add Bluebeam Leader Callout' : 'Add Redline Text Note'}
            </div>
            <input
              type="text"
              autoFocus
              value={pendingTextValue}
              onChange={(e) => setPendingTextValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') confirmPendingText();
                if (e.key === 'Escape') setPendingTextDraft(null);
              }}
              placeholder="e.g., HOLD: Verify PSV-103 orifice or add 2&quot; drain..."
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 font-mono focus:outline-none focus:border-cyan-400"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setPendingTextDraft(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                onClick={confirmPendingText}
                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white"
              >
                Place Redline
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MAIN INTERACTIVE ZOOM/PAN SVG CANVAS ================= */}
      <div
        className="flex-1 min-h-0 relative overflow-hidden flex items-center justify-center p-1.5"
        style={{ backgroundColor: theme.outerBg }}
      >
        <svg
          ref={svgRef}
          id="superche-schematic-svg"
          viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          style={{ backgroundColor: theme.canvasBg, borderColor: theme.borderColor }}
          className={`w-full h-full rounded-lg border shadow-2xl touch-none ${cursorClass}`}
        >
          <defs>
            <pattern id="pid-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke={theme.gridColor} strokeWidth="0.6" />
            </pattern>
            <marker id="arrow-std" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill={theme.arrowFill} />
            </marker>
            <marker id="arrow-red" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#ef4444" />
            </marker>
          </defs>

          {/* Zoom & Pan Viewport Group */}
          <g data-viewport-transform="true" transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            <rect width={CANVAS_W} height={CANVAS_H} fill={theme.canvasBg} />
            <rect width={CANVAS_W} height={CANVAS_H} fill="url(#pid-grid)" stroke={theme.innerBorderColor} strokeWidth={1.2} />

            {/* Package Battery-Limit Zones */}
            {showPackages &&
              pkgZones.map(({ pkg, minX, maxX, minY, maxY }) => {
                const isFocus = highlightPackage === pkg.id;
                return (
                  <g key={pkg.id} opacity={highlightPackage && !isFocus ? 0.25 : 1}>
                    <rect
                      x={minX}
                      y={minY}
                      width={maxX - minX}
                      height={maxY - minY}
                      rx={8}
                      fill={pkg.color}
                      fillOpacity={isFocus ? 0.12 : 0.04}
                      stroke={pkg.color}
                      strokeWidth={isFocus ? 2 : 1.2}
                      strokeDasharray="6 4"
                    />
                    <rect
                      x={minX + 6}
                      y={minY + 4}
                      width={Math.max(120, (`PKG: ${pkg.shortName.toUpperCase()} [${pkg.id}]`).length * 6.4 + 12)}
                      height={16}
                      rx={3}
                      fill={theme.pillBg}
                      fillOpacity={0.92}
                    />
                    <text
                      x={minX + 11}
                      y={minY + 15}
                      fill={pkg.color}
                      fontSize={10}
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight="bold"
                    >
                      PKG: {pkg.shortName.toUpperCase()} [{pkg.id}]
                    </text>
                  </g>
                );
              })}

            {/* Streams / Pipes (Collision-Free Label & Valve Placements) */}
            {streams.map((s) => {
              const a = eqMap[s.fromId];
              const b = eqMap[s.toId];
              if (!a || !b) return null;
              const pl = streamPlacements[s.id];
              if (!pl) return null;

              const isSelected = selectedType === 'stream' && selectedId === s.id;
              const stroke = isSelected ? theme.selectedStroke : getLineStroke(s, isPID, theme.isLight);
              const labelDist = Math.hypot(pl.x - pl.valveX, pl.y - pl.valveY);

              return (
                <g
                  key={s.id}
                  className={tool === 'SELECT' ? 'cursor-pointer' : undefined}
                  onClick={(e) => {
                    if (tool === 'SELECT') {
                      e.stopPropagation();
                      onSelectStream(s.id);
                    }
                  }}
                  opacity={!s.activeInCase ? 0.3 : 1}
                >
                  <path d={pl.pathD} fill="none" stroke="transparent" strokeWidth={12} />
                  <path
                    d={pl.pathD}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={isSelected ? 3.5 : s.isReliefLine && s.activeInCase ? 3 : 2}
                    strokeDasharray={!s.activeInCase ? '5 4' : s.isReliefLine ? '6 3' : undefined}
                    markerEnd={s.isReliefLine ? 'url(#arrow-red)' : 'url(#arrow-std)'}
                  />

                  {isPID && s.controlValveTag && (
                    <g transform={`translate(${pl.valveX}, ${pl.valveY})`}>
                      <polygon points="-7,-5 0,0 -7,5" fill="#0f172a" stroke={stroke} strokeWidth={1.4} />
                      <polygon points="7,-5 0,0 7,5" fill="#0f172a" stroke={stroke} strokeWidth={1.4} />
                      <line x1={0} y1={0} x2={0} y2={-9} stroke={stroke} strokeWidth={1.3} />
                      <path d="M -6 -9 A 6 6 0 0 1 6 -9 Z" fill="#0f172a" stroke={stroke} strokeWidth={1.3} />
                      <rect x={-24} y={7} width={48} height={11} rx={2} fill="#070d19" fillOpacity={0.9} />
                      <text y={15} textAnchor="middle" fill="#fcd34d" fontSize={7.8} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                        {s.controlValveTag}
                      </text>
                    </g>
                  )}

                  {s.isTiePoint && s.tiePointId && (
                    <g transform={`translate(${pl.tpX}, ${pl.tpY})`}>
                      <polygon points="0,-8 8,0 0,8 -8,0" fill="#f59e0b" stroke="#fef3c7" strokeWidth={1.1} />
                      <rect x={-18} y={-20} width={36} height={10} rx={2} fill="#070d19" fillOpacity={0.9} />
                      <text
                        y={-12}
                        textAnchor="middle"
                        fill="#fcd34d"
                        fontSize={8}
                        fontWeight="bold"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {s.tiePointId}
                      </text>
                    </g>
                  )}

                  {/* Subtle dashed leader if label was nudged to avoid collision */}
                  {((isPID) || showCallouts) && labelDist > 18 && labelDist < 160 && (
                    <line
                      x1={pl.valveX}
                      y1={pl.valveY}
                      x2={pl.x}
                      y2={pl.y}
                      stroke={stroke}
                      strokeOpacity={0.4}
                      strokeWidth={0.8}
                      strokeDasharray="2 2"
                    />
                  )}

                  {isPID ? (
                    <g transform={`translate(${pl.x}, ${pl.y})`}>
                      <rect x={-46} y={-6.5} width={92} height={13} rx={2} fill={theme.pillBg} fillOpacity={0.94} stroke={isSelected ? theme.selectedStroke : theme.pillStroke} strokeWidth={0.75} />
                      <text
                        textAnchor="middle"
                        y={2}
                        fill={isSelected ? theme.selectedStroke : theme.tagColor}
                        fontSize={6.5}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {s.lineNumber}
                      </text>
                    </g>
                  ) : (
                    showCallouts && (
                      <g transform={`translate(${pl.x}, ${pl.y})`}>
                        <rect
                          x={-33}
                          y={-10}
                          width={66}
                          height={20}
                          rx={2.5}
                          fill={theme.pillBg}
                          fillOpacity={0.95}
                          stroke={isSelected ? theme.selectedStroke : stroke}
                          strokeWidth={0.85}
                        />
                        <text
                          y={-1.5}
                          textAnchor="middle"
                          fill={theme.tagColor}
                          fontSize={6.8}
                          fontWeight="bold"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {s.id} · {s.massFlow_tph}t/h
                        </text>
                        <text
                          y={6.5}
                          textAnchor="middle"
                          fill={theme.subTextColor}
                          fontSize={6}
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {s.temp_C}°C | {s.pressure_bara}b
                        </text>
                      </g>
                    )
                  )}
                </g>
              );
            })}

            {/* Plant-Aware Feed & Export Boundary Callouts (Anchored cleanly in Left/Right Margins) */}
            <g transform="translate(14, 340)">
              <rect x={-4} y={-16} width={104} height={38} rx={4} fill="#0b1222" fillOpacity={0.92} stroke="#334155" strokeWidth={1} />
              <text x={4} y={-2} fill="#38bdf8" fontSize={8.8} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                {model.plantId === 'NANO_CU'
                  ? 'CUCL2+NABH4 IN'
                  : model.plantId === 'BIOGAS_SAF'
                  ? 'RAW BIOGAS IN'
                  : model.plantId === 'DAC_TSA'
                  ? 'AMBIENT AIR IN'
                  : 'FLUE GAS IN'}
              </text>
              <text x={4} y={12} fill="#94a3b8" fontSize={7.6} fontFamily="JetBrains Mono, monospace">
                {model.feedLabel.length > 18 ? model.feedLabel.slice(0, 17) + '…' : model.feedLabel}
              </text>
            </g>
            {model.plantId === 'AMINE_CO2CCS' && effectiveEqPos['C-102'] && (
              <g transform={`translate(${effectiveEqPos['C-102'].x}, ${effectiveEqPos['C-102'].y - 96})`}>
                <line x1={0} y1={34} x2={0} y2={2} stroke="#94a3b8" strokeWidth={1.8} markerEnd="url(#arrow-std)" />
                <rect x={6} y={-8} width={132} height={15} rx={3} fill="#070d19" fillOpacity={0.92} />
                <text x={10} y={3} fill="#38bdf8" fontSize={8.8} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                  TREATED GAS TO STACK
                </text>
              </g>
            )}
            <g transform={`translate(${CANVAS_W - 134}, 250)`}>
              <rect x={-4} y={-16} width={128} height={38} rx={4} fill="#0b1222" fillOpacity={0.92} stroke="#ec4899" strokeOpacity={0.5} strokeWidth={1} />
              <text x={4} y={-2} fill="#f472b6" fontSize={8.8} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                {model.plantId === 'NANO_CU'
                  ? 'NANO-CU PRODUCT'
                  : model.plantId === 'BIOGAS_SAF'
                  ? 'ASTM D7566 SAF'
                  : model.basis.co2ExportMode === 'PIPELINE_150BAR'
                  ? `PIPELINE ${model.basis.pipelineExportP_bara}b`
                  : 'LIQUID CO₂ -28°C'}
              </text>
              <text x={4} y={12} fill="#a7f3d0" fontSize={8} fontFamily="JetBrains Mono, monospace">
                {model.productLabel}
              </text>
            </g>

            {/* Equipment Nodes (Draggable in MOVE_EQ mode!) */}
            {equipment.map((eq) => {
              const pos = effectiveEqPos[eq.id] ?? eq.pfdPos;
              const isSelected = selectedType === 'equipment' && selectedId === eq.id;
              const isBypassed =
                (eq.id === 'HP-301' && (model.plantId === 'DAC_TSA' ? !(model.basis.dacHeatPumpEnabled ?? true) : !model.basis.heatPumpEnabled)) ||
                (eq.id === 'EL-601' && !model.basis.greenH2BoostEnabled);
              const isDimmed = highlightPackage !== null && eq.subPackage !== highlightPackage;
              const pkgCol = getPackageColor(model, eq.subPackage);

              return (
                <g
                  key={eq.id}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  className={tool === 'MOVE_EQ' ? 'cursor-move' : tool === 'SELECT' ? 'cursor-pointer' : undefined}
                  opacity={isDimmed ? 0.25 : 1}
                  onPointerDown={(e) => {
                    if (tool === 'MOVE_EQ') {
                      e.stopPropagation();
                      const pt = clientToDrawingPt(e.clientX, e.clientY);
                      draggingEqRef.current = {
                        id: eq.id,
                        offsetX: pos.x - pt.x,
                        offsetY: pos.y - pt.y,
                      };
                    }
                  }}
                  onClick={(e) => {
                    if (tool === 'SELECT') {
                      e.stopPropagation();
                      onSelectEquipment(eq.id);
                    }
                  }}
                >
                  {tool === 'MOVE_EQ' && (
                    <circle
                      data-editor-ui="true"
                      r={28}
                      fill="#f59e0b"
                      fillOpacity={0.08}
                      stroke="#f59e0b"
                      strokeWidth={1}
                      strokeDasharray="3 3"
                    />
                  )}
                  <g transform="scale(0.80)">
                    {renderEquipmentSymbol(eq, pkgCol, isSelected, isPID, isBypassed, theme)}
                  </g>

                  {/* Crisp compact pill behind equipment tag & name so crossing pipes never obscure labels */}
                  <rect
                    x={-44}
                    y={eq.kind === 'column' ? 44 : eq.kind === 'reactor' ? 30 : 19}
                    width={88}
                    height={20}
                    rx={2.5}
                    fill={theme.pillBg}
                    fillOpacity={0.93}
                  />
                  <text
                    y={eq.kind === 'column' ? 53 : eq.kind === 'reactor' ? 39 : 28}
                    textAnchor="middle"
                    fill={isSelected ? theme.selectedStroke : theme.tagColor}
                    fontSize={8.6}
                    fontWeight="bold"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {eq.tag}
                  </text>
                  <text y={eq.kind === 'column' ? 61.5 : eq.kind === 'reactor' ? 47.5 : 36.5} textAnchor="middle" fill={theme.subTextColor} fontSize={6.6}>
                    {eq.name.length > 20 ? eq.name.slice(0, 19) + '…' : eq.name}
                  </text>

                  {isPID &&
                    showInstruments &&
                    eq.instruments.slice(0, 2).map((inst, idx) => {
                      const ix = eq.kind === 'column' ? -36 : -28 + idx * 56;
                      const iy = eq.kind === 'column' ? -24 + idx * 22 : -27;
                      return (
                        <g key={inst}>
                          <line x1={0} y1={0} x2={ix} y2={iy} stroke={theme.mutedTextColor} strokeDasharray="3 2" strokeWidth={0.85} />
                          <circle cx={ix} cy={iy} r={9} fill={theme.bubbleFill} stroke={theme.bubbleStroke} strokeWidth={1} />
                          <line x1={ix - 8.5} y1={iy} x2={ix + 8.5} y2={iy} stroke={theme.bubbleStroke} strokeWidth={0.6} />
                          <text x={ix} y={iy - 1.2} textAnchor="middle" fill={theme.bubbleText} fontSize={5.6} fontFamily="JetBrains Mono, monospace">
                            {inst.split('-')[0]}
                          </text>
                          <text x={ix} y={iy + 6} textAnchor="middle" fill={theme.bubbleSubText} fontSize={5.3} fontFamily="JetBrains Mono, monospace">
                            {inst.split('-')[1] ?? ''}
                          </text>
                        </g>
                      );
                    })}

                  {isPID && eq.hasBypassValve && (
                    <g transform="translate(0, -26)">
                      <path d="M -22 6 L -22 -6 L 22 -6 L 22 6" fill="none" stroke="#eab308" strokeWidth={1.2} strokeDasharray="3 2" />
                      <text y={-9} textAnchor="middle" fill="#facc15" fontSize={7} fontFamily="JetBrains Mono, monospace">
                        BYPASS
                      </text>
                    </g>
                  )}

                  {eq.status === 'critical' && (
                    <g transform="translate(20, -28)">
                      <circle r={8} fill="#dc2626" stroke="#fecaca" strokeWidth={1.2} />
                      <text y={3.5} textAnchor="middle" fill="#ffffff" fontSize={10} fontWeight="bold">
                        !
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Bottom Engineering Title Strip inside SVG */}
            <g transform={`translate(18, ${CANVAS_H - 16})`}>
              <text fill="#64748b" fontSize={10} fontFamily="JetBrains Mono, monospace">
                SUPERCHE SSOT {mode} (ANSI-D 1800×980 COLLISION-FREE) · {model.plantCode} ({model.productLabel}) · CASE: {activeCase.label.toUpperCase()} · REDLINES: {markups.length}
              </text>
            </g>

            {/* ================= BLUEBEAM REDLINE MARKUP OVERLAY LAYER ================= */}
            {showRedlines && (
              <g data-redline-layer="true">
                {markups.map((m) => renderMarkup(m, false))}
                {draftMarkup && renderMarkup(draftMarkup, true)}
              </g>
            )}
          </g>
        </svg>

        {/* Bottom-Left HUD Status Pill */}
        <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded bg-slate-950/90 border border-slate-800 text-[10px] font-mono text-slate-400 flex items-center gap-3 pointer-events-none">
          <span>
            TOOL: <strong className="text-cyan-300">{spacePressed ? 'PAN (SPACE)' : tool}</strong>
          </span>
          <span>
            XY: <strong className="text-slate-200">{Math.round(cursorSvg.x)}, {Math.round(cursorSvg.y)}</strong>
          </span>
          <span>
            ZOOM: <strong className="text-emerald-300">{Math.round(zoom * 100)}%</strong>
          </span>
          <span className="hidden md:inline text-slate-500">
            Scroll: Zoom · Space+Drag: Pan · Ctrl+Z: Undo · Ctrl+S: Save
          </span>
        </div>
      </div>

      {/* ================= COLLAPSIBLE BLUEBEAM MARKUPS LIST DRAWER ================= */}
      {showMarkupsDrawer && (
        <div className="h-48 shrink-0 border-t border-slate-700 bg-slate-950 flex flex-col">
          <div className="px-3 py-1.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 font-mono">
              <ListChecks className="w-3.5 h-3.5 text-cyan-400" />
              <span className="font-bold text-slate-100">
                Bluebeam Markups List — {model.plantCode} {mode} ({markups.length} items)
              </span>
              <span className="text-[10px] text-rose-300">Open: {openCount}</span>
              <span className="text-[10px] text-emerald-300">
                Accepted: {markups.filter((m) => m.status === 'ACCEPTED').length}
              </span>
              <span className="text-[10px] text-slate-400">
                Closed: {markups.filter((m) => m.status === 'CLOSED').length}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => exportMarkupsCSV(buildBundle())}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-mono text-cyan-300 border border-slate-700"
              >
                Export CSV Punchlist
              </button>
              <button
                onClick={() => setShowMarkupsDrawer(false)}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300"
              >
                Close
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {markups.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 font-mono">
                No markups on this {mode} sheet yet — pick Pen, Rev Cloud, Callout, or Stamp above to begin redlining.
              </div>
            ) : (
              <table className="w-full text-left text-[11px] font-mono">
                <thead className="bg-slate-900/80 text-slate-400 text-[10px] uppercase sticky top-0">
                  <tr>
                    <th className="px-3 py-1.5">ID</th>
                    <th className="px-2 py-1.5">Tool</th>
                    <th className="px-2 py-1.5">Label / Engineering Comment</th>
                    <th className="px-2 py-1.5">Status</th>
                    <th className="px-2 py-1.5">Author</th>
                    <th className="px-2 py-1.5">Created</th>
                    <th className="px-2 py-1.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {markups.map((m) => {
                    const isSel = selectedMarkupId === m.id;
                    return (
                      <tr
                        key={m.id}
                        onClick={() => {
                          setSelectedMarkupId(m.id);
                          setTool('SELECT');
                        }}
                        className={`cursor-pointer ${isSel ? 'bg-blue-950/50' : 'hover:bg-slate-900'}`}
                      >
                        <td className="px-3 py-1.5 font-bold text-cyan-300 flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: m.color }} />
                          {m.id}
                        </td>
                        <td className="px-2 py-1.5 text-slate-300">{m.type}</td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={m.text ?? m.comment ?? ''}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => {
                              const val = e.target.value;
                              setMarkups((prev) =>
                                prev.map((item) =>
                                  item.id === m.id ? { ...item, text: val, comment: val } : item
                                )
                              );
                              setHasUnsavedChanges(true);
                            }}
                            placeholder="Add review comment..."
                            className="w-full bg-slate-900 border border-slate-800 focus:border-cyan-500 rounded px-1.5 py-0.5 text-slate-200 text-[11px] font-sans"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <select
                            value={m.status}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => {
                              const st = e.target.value as MarkupStatus;
                              commitMarkups((prev) =>
                                prev.map((item) => (item.id === m.id ? { ...item, status: st } : item))
                              );
                            }}
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold border bg-slate-900 ${
                              m.status === 'ACCEPTED'
                                ? 'text-emerald-300 border-emerald-500/40'
                                : m.status === 'REJECTED'
                                ? 'text-rose-300 border-rose-500/40'
                                : m.status === 'CLOSED'
                                ? 'text-slate-400 border-slate-600'
                                : 'text-amber-300 border-amber-500/40'
                            }`}
                          >
                            <option value="OPEN">OPEN</option>
                            <option value="ACCEPTED">ACCEPTED</option>
                            <option value="REJECTED">REJECTED</option>
                            <option value="CLOSED">CLOSED</option>
                          </select>
                        </td>
                        <td className="px-2 py-1.5 text-slate-400">{m.author}</td>
                        <td className="px-2 py-1.5 text-slate-500 text-[10px]">{m.createdAt}</td>
                        <td className="px-2 py-1.5 text-right">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              commitMarkups((prev) => prev.filter((item) => item.id !== m.id));
                              if (selectedMarkupId === m.id) setSelectedMarkupId(null);
                            }}
                            className="p-1 text-slate-400 hover:text-red-400"
                            title="Delete Markup"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Safety Banner if a Safety Case is active */}
      {activeCase.category === 'safety' && (
        <div className="px-4 py-1.5 bg-red-950/80 border-t border-red-800/80 text-red-200 text-xs flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
          <span className="font-semibold">{activeCase.label}:</span>
          <span>
            {model.plantId === 'NANO_CU'
              ? 'PSV-201'
              : model.plantId === 'DAC_TSA'
              ? 'PSV-401'
              : model.plantId === 'BIOGAS_SAF'
              ? 'PSV-301'
              : 'PSV-103'}{' '}
            relieving {model.active.kpis.psvReliefLoad_tph} t/h through API 526 Orifice &quot;
            {model.active.kpis.psvOrificeLetter}&quot;. All highlighted red tags indicate active overpressure / thermal interlocks.
          </span>
        </div>
      )}
    </div>
  );
};
