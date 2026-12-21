import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DRAWING_THEMES, DrawingThemeId } from '../engine/drawingThemes';
import {
  buildOrthogonalPath,
  buildQuickLoopTemplate,
  exportSuperChartListsCSV,
  getPortCoords,
  importPlantToSuperChart,
  PortSide,
  StencilDef,
  SUPERCHART_STENCILS,
  SuperChartCategory,
  SuperChartDoc,
  SuperChartEdge,
  SuperChartEdgeKind,
  SuperChartNode,
  SuperChartSymbolType,
} from '../engine/superChartModel';
import { SolvedPlantModel, SubPackageId } from '../engine/types';
import { DrawingThemeSelector } from './DrawingThemeSelector';
import { SuperChartAiPanel } from './SuperChartAiPanel';
import { renderPdfPageForSuperChart } from '../engine/superChartPdfImport';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  FilePlus2,
  FileText,
  FolderOpen,
  Grid,
  Layers,
  Maximize2,
  Plus,
  Redo2,
  Save,
  Search,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface SuperChartViewProps {
  model: SolvedPlantModel;
  drawingThemeId: DrawingThemeId;
  onChangeDrawingTheme: (id: DrawingThemeId) => void;
}

const EDGE_STYLE_META: Record<
  SuperChartEdgeKind,
  { label: string; stroke: string; width: number; dash?: string }
> = {
  PROCESS_PIPE: { label: 'Process Pipe', stroke: '#38bdf8', width: 2.6 },
  UTILITY_PIPE: { label: 'Utility Pipe', stroke: '#10b981', width: 2.0 },
  INSTRUMENT_SIGNAL: { label: '4-20mA Signal', stroke: '#f59e0b', width: 1.5, dash: '6 4' },
  PNEUMATIC_SIGNAL: { label: 'Pneumatic', stroke: '#a78bfa', width: 1.5, dash: '2 4' },
  INTERLOCK_TRIP: { label: 'SIS Interlock', stroke: '#ef4444', width: 1.9, dash: '8 3 2 3' },
};

const CATEGORY_LABELS: Record<SuperChartCategory, string> = {
  EQUIPMENT: 'ISO 10628 Equipment',
  VALVES_SAFETY: 'Valves & Safety (API/ISA)',
  INSTRUMENTS: 'ISA-5.1 Instruments',
  ANNOTATION: 'Battery Limits & Notes',
};

function renderIsoIsaSymbol(
  symbol: SuperChartSymbolType,
  w: number,
  h: number,
  color: string,
  fillBg: string,
  textCol: string,
  tag: string
): React.ReactNode {
  const cx = w / 2;
  const cy = h / 2;

  switch (symbol) {
    case 'column':
      return (
        <g>
          <rect x={8} y={6} width={w - 16} height={h - 12} rx={(w - 16) / 2} fill={fillBg} stroke={color} strokeWidth={2} />
          <line x1={10} y1={h * 0.32} x2={w - 10} y2={h * 0.32} stroke={color} strokeWidth={1.2} strokeDasharray="3 2" />
          <line x1={10} y1={h * 0.52} x2={w - 10} y2={h * 0.52} stroke={color} strokeWidth={1.2} strokeDasharray="3 2" />
          <line x1={10} y1={h * 0.72} x2={w - 10} y2={h * 0.72} stroke={color} strokeWidth={1.2} strokeDasharray="3 2" />
        </g>
      );
    case 'reactor':
      return (
        <g>
          <rect x={8} y={8} width={w - 16} height={h - 16} rx={16} fill={fillBg} stroke={color} strokeWidth={2.2} />
          <line x1={12} y1={h * 0.3} x2={w - 12} y2={h * 0.7} stroke={color} strokeWidth={1.2} opacity={0.65} />
          <line x1={w - 12} y1={h * 0.3} x2={12} y2={h * 0.7} stroke={color} strokeWidth={1.2} opacity={0.65} />
        </g>
      );
    case 'vessel':
      return (
        <rect x={4} y={6} width={w - 8} height={h - 12} rx={(h - 12) / 2} fill={fillBg} stroke={color} strokeWidth={2} />
      );
    case 'dryer':
      return (
        <g>
          <rect x={8} y={6} width={w - 16} height={h - 12} rx={14} fill={fillBg} stroke={color} strokeWidth={2} />
          <rect x={14} y={24} width={w - 28} height={h - 48} fill="none" stroke={color} strokeWidth={1.2} strokeDasharray="3 2" />
        </g>
      );
    case 'exchanger':
      return (
        <g>
          <circle cx={cx} cy={cy} r={Math.min(w, h) / 2 - 4} fill={fillBg} stroke={color} strokeWidth={2} />
          <path
            d={`M ${cx - 18} ${cy} L ${cx - 8} ${cy - 10} L ${cx + 8} ${cy + 10} L ${cx + 18} ${cy}`}
            fill="none"
            stroke={color}
            strokeWidth={2}
          />
        </g>
      );
    case 'pump':
      return (
        <g>
          <circle cx={cx} cy={cy} r={Math.min(w, h) / 2 - 5} fill={fillBg} stroke={color} strokeWidth={2} />
          <polygon points={`${cx - 8},${cy - 9} ${cx + 12},${cy} ${cx - 8},${cy + 9}`} fill={color} opacity={0.85} />
        </g>
      );
    case 'compressor':
      return (
        <g>
          <polygon points={`6,8 ${w - 6},16 ${w - 6},${h - 16} 6,${h - 8}`} fill={fillBg} stroke={color} strokeWidth={2} />
          <line x1={18} y1={14} x2={18} y2={h - 14} stroke={color} strokeWidth={1.2} opacity={0.5} />
          <line x1={w - 18} y1={18} x2={w - 18} y2={h - 18} stroke={color} strokeWidth={1.2} opacity={0.5} />
        </g>
      );
    case 'blower':
      return (
        <g>
          <circle cx={cx} cy={cy} r={Math.min(w, h) / 2 - 5} fill={fillBg} stroke={color} strokeWidth={2} />
          <path d={`M ${cx - 10} ${cy - 12} L ${cx + 14} ${cy - 4} L ${cx + 14} ${cy + 4} L ${cx - 10} ${cy + 12} Z`} fill="none" stroke={color} strokeWidth={1.6} />
        </g>
      );
    case 'tank':
      return (
        <g>
          <polygon points={`6,20 ${cx},6 ${w - 6},20`} fill={fillBg} stroke={color} strokeWidth={2} />
          <rect x={6} y={20} width={w - 12} height={h - 26} fill={fillBg} stroke={color} strokeWidth={2} />
        </g>
      );
    case 'boiler':
      return (
        <g>
          <rect x={6} y={8} width={w - 12} height={h - 16} rx={6} fill={fillBg} stroke={color} strokeWidth={2} />
          <path d={`M ${cx - 16} ${cy + 8} Q ${cx - 8} ${cy - 10} ${cx} ${cy + 4} T ${cx + 16} ${cy + 4}`} fill="none" stroke="#f97316" strokeWidth={2.2} />
        </g>
      );
    case 'coolingtower':
      return (
        <g>
          <polygon points={`14,8 ${w - 14},8 ${w - 4},${h - 8} 4,${h - 8}`} fill={fillBg} stroke={color} strokeWidth={2} />
          <line x1={14} y1={h * 0.45} x2={w - 14} y2={h * 0.45} stroke={color} strokeWidth={1.4} strokeDasharray="4 2" />
        </g>
      );
    case 'control_valve':
    case 'esdv':
      return (
        <g>
          <polygon points={`6,${h - 8} ${cx},${cy + 4} 6,${cy - 8}`} fill={fillBg} stroke={color} strokeWidth={1.8} />
          <polygon points={`${w - 6},${h - 8} ${cx},${cy + 4} ${w - 6},${cy - 8}`} fill={fillBg} stroke={color} strokeWidth={1.8} />
          <line x1={cx} y1={cy + 2} x2={cx} y2={12} stroke={color} strokeWidth={1.8} />
          {symbol === 'esdv' ? (
            <rect x={cx - 10} y={4} width={20} height={10} fill={color} rx={2} />
          ) : (
            <path d={`M ${cx - 12} 14 A 12 10 0 0 1 ${cx + 12} 14 Z`} fill={fillBg} stroke={color} strokeWidth={1.8} />
          )}
        </g>
      );
    case 'gate_valve':
    case 'check_valve':
      return (
        <g>
          <polygon points={`4,${h - 6} ${cx},${cy} 4,6`} fill={fillBg} stroke={color} strokeWidth={1.8} />
          <polygon points={`${w - 4},${h - 6} ${cx},${cy} ${w - 4},6`} fill={symbol === 'check_valve' ? color : fillBg} stroke={color} strokeWidth={1.8} />
        </g>
      );
    case 'psv':
      return (
        <g>
          <polygon points={`10,${h - 6} ${cx},${cy} ${w - 10},${h - 6}`} fill={fillBg} stroke={color} strokeWidth={1.8} />
          <polygon points={`${cx},${cy} ${w - 6},${cy - 10} ${w - 6},${cy + 10}`} fill={fillBg} stroke={color} strokeWidth={1.8} />
          <path d={`M ${cx} ${cy} L ${cx - 4} 16 L ${cx + 4} 12 L ${cx - 4} 8 L ${cx} 4`} fill="none" stroke={color} strokeWidth={1.6} />
        </g>
      );
    case 'inst_field':
      return (
        <g>
          <circle cx={cx} cy={cy} r={Math.min(w, h) / 2 - 3} fill={fillBg} stroke={color} strokeWidth={1.8} />
          <text x={cx} y={cy + 3.5} textAnchor="middle" fill={textCol} fontSize={9} fontFamily="monospace" fontWeight={700}>
            {tag.slice(0, 7)}
          </text>
        </g>
      );
    case 'inst_dcs':
      return (
        <g>
          <rect x={4} y={4} width={w - 8} height={h - 8} fill={fillBg} stroke={color} strokeWidth={1.8} />
          <circle cx={cx} cy={cy} r={Math.min(w, h) / 2 - 6} fill="none" stroke={color} strokeWidth={1.5} />
          <line x1={8} y1={cy} x2={w - 8} y2={cy} stroke={color} strokeWidth={1} />
          <text x={cx} y={cy - 2} textAnchor="middle" fill={textCol} fontSize={8.5} fontFamily="monospace" fontWeight={700}>
            {tag.split('-')[0]}
          </text>
          <text x={cx} y={cy + 9} textAnchor="middle" fill={textCol} fontSize={8} fontFamily="monospace">
            {tag.split('-')[1] ?? ''}
          </text>
        </g>
      );
    case 'inst_sis':
      return (
        <g>
          <rect x={4} y={4} width={w - 8} height={h - 8} fill={fillBg} stroke={color} strokeWidth={1.8} />
          <polygon points={`${cx},6 ${w - 6},${cy} ${cx},${h - 6} 6,${cy}`} fill="none" stroke={color} strokeWidth={1.6} />
          <text x={cx} y={cy + 3} textAnchor="middle" fill={textCol} fontSize={8} fontFamily="monospace" fontWeight={700}>
            {tag.slice(0, 7)}
          </text>
        </g>
      );
    case 'tie_point':
      return (
        <g>
          <polygon points={`4,6 ${w - 14},6 ${w - 4},${cy} ${w - 14},${h - 6} 4,${h - 6}`} fill={fillBg} stroke={color} strokeWidth={1.8} />
          <text x={cx - 4} y={cy + 3.5} textAnchor="middle" fill={textCol} fontSize={9.5} fontFamily="monospace" fontWeight={700}>
            {tag}
          </text>
        </g>
      );
    case 'text_box':
      return (
        <g>
          <rect x={2} y={2} width={w - 4} height={h - 4} rx={6} fill={fillBg} stroke={color} strokeWidth={1.4} strokeDasharray="4 3" />
          <text x={10} y={20} fill={textCol} fontSize={10} fontWeight={700}>
            {tag}
          </text>
        </g>
      );
    default:
      return (
        <rect x={4} y={4} width={w - 8} height={h - 8} rx={6} fill={fillBg} stroke={color} strokeWidth={2} />
      );
  }
}

export const SuperChartView: React.FC<SuperChartViewProps> = ({
  model,
  drawingThemeId,
  onChangeDrawingTheme,
}) => {
  const theme = DRAWING_THEMES[drawingThemeId];
  const storageKey = `superche_superchart_v1_${model.plantCode}`;

  const [doc, setDoc] = useState<SuperChartDoc>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) return JSON.parse(saved) as SuperChartDoc;
    } catch {
      // ignore storage errors
    }
    return importPlantToSuperChart(model, 'ALL', true);
  });

  // Reload saved or live-imported doc when switching plants
  const lastPlantRef = useRef<string>(model.plantCode);
  useEffect(() => {
    if (lastPlantRef.current !== model.plantCode) {
      lastPlantRef.current = model.plantCode;
      try {
        const saved = localStorage.getItem(`superche_superchart_v1_${model.plantCode}`);
        if (saved) {
          setDoc(JSON.parse(saved) as SuperChartDoc);
          setSelectedNodeId(null);
          setSelectedEdgeId(null);
          return;
        }
      } catch {
        // ignore
      }
      setDoc(importPlantToSuperChart(model, 'ALL', true));
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
    }
  }, [model]);

  // Auto-persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(doc));
    } catch {
      // ignore quota errors
    }
  }, [doc, storageKey]);

  const [undoStack, setUndoStack] = useState<SuperChartDoc[]>([]);
  const [redoStack, setRedoStack] = useState<SuperChartDoc[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [activeEdgeKind, setActiveEdgeKind] = useState<SuperChartEdgeKind>('PROCESS_PIPE');
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [stencilSearch, setStencilSearch] = useState('');
  const [importPkg, setImportPkg] = useState<SubPackageId | 'ALL'>('ALL');
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [drawerTab, setDrawerTab] = useState<'EQUIP' | 'LINES' | 'IO'>('EQUIP');
  const [leftPanel, setLeftPanel] = useState<'AI' | 'STENCILS' | 'NONE'>('AI');

  // Viewport transform
  const [zoom, setZoom] = useState(0.75);
  const [pan, setPan] = useState({ x: 30, y: 30 });
  const svgRef = useRef<SVGSVGElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const pdfBytesRef = useRef<{ fileName: string; bytes: ArrayBuffer } | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfExtractedNodes, setPdfExtractedNodes] = useState<SuperChartNode[]>([]);

  // Dragging node / panning / connecting state
  const [dragNode, setDragNode] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const [panDrag, setPanDrag] = useState<{
    startClientX: number;
    startClientY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);
  const [connectDraft, setConnectDraft] = useState<{
    fromNodeId: string;
    fromPort: PortSide;
    currX: number;
    currY: number;
  } | null>(null);
  const [alignGuides, setAlignGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });

  const commitDoc = useCallback((next: SuperChartDoc) => {
    setDoc((prev) => {
      setUndoStack((u) => [...u.slice(-24), prev]);
      setRedoStack([]);
      return { ...next, updatedAt: new Date().toISOString() };
    });
  }, []);

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, doc]);
    setDoc(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, doc]);
    setDoc(next);
  };

  const clientToCanvas = useCallback(
    (clientX: number, clientY: number) => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect) return { x: 200, y: 200 };
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan, zoom]
  );

  const addStencilNode = (stencil: StencilDef, xPos?: number, yPos?: number) => {
    const count = doc.nodes.filter((n) => n.tag.startsWith(stencil.defaultTagPrefix)).length + 1;
    const tag = `${stencil.defaultTagPrefix}-${100 + count}`;
    const rawX = xPos ?? (260 - pan.x) / zoom + (doc.nodes.length % 5) * 30;
    const rawY = yPos ?? (200 - pan.y) / zoom + (doc.nodes.length % 4) * 30;
    const x = snapToGrid ? Math.round(rawX / 20) * 20 : Math.round(rawX);
    const y = snapToGrid ? Math.round(rawY / 20) * 20 : Math.round(rawY);
    const newNode: SuperChartNode = {
      id: `SC-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      symbol: stencil.symbol,
      category: stencil.category,
      tag,
      name: stencil.label,
      x,
      y,
      w: stencil.defaultW,
      h: stencil.defaultH,
      subPackage: model.active.packages[0]?.id ?? 'PROCESS',
      color: stencil.defaultColor,
      material: stencil.category === 'INSTRUMENTS' ? '316L Wetted' : 'SA-516 Gr.70 / 316L',
      designP_bara: 10,
      designT_C: 120,
      duty_MW: 0,
      power_kW: 0,
      silRating: stencil.symbol === 'inst_sis' || stencil.symbol === 'esdv' || stencil.symbol === 'psv' ? 'SIL-2' : 'BPCS',
      ioType: stencil.category === 'INSTRUMENTS' ? 'AI/AO (4-20mA)' : 'N/A',
      notes: '',
    };
    commitDoc({ ...doc, nodes: [...doc.nodes, newNode] });
    setSelectedNodeId(newNode.id);
    setSelectedEdgeId(null);
  };

  const handleDeleteSelected = useCallback(() => {
    if (selectedNodeId) {
      commitDoc({
        ...doc,
        nodes: doc.nodes.filter((n) => n.id !== selectedNodeId),
        edges: doc.edges.filter((e) => e.fromNodeId !== selectedNodeId && e.toNodeId !== selectedNodeId),
      });
      setSelectedNodeId(null);
    } else if (selectedEdgeId) {
      commitDoc({
        ...doc,
        edges: doc.edges.filter((e) => e.id !== selectedEdgeId),
      });
      setSelectedEdgeId(null);
    }
  }, [commitDoc, doc, selectedEdgeId, selectedNodeId]);

  const handleDuplicateSelected = useCallback(() => {
    if (!selectedNodeId) return;
    const orig = doc.nodes.find((n) => n.id === selectedNodeId);
    if (!orig) return;
    const dup: SuperChartNode = {
      ...orig,
      id: `SC-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      tag: `${orig.tag}-B`,
      x: orig.x + 40,
      y: orig.y + 40,
    };
    commitDoc({ ...doc, nodes: [...doc.nodes, dup] });
    setSelectedNodeId(dup.id);
  }, [commitDoc, doc, selectedNodeId]);

  // Keyboard shortcuts (Delete, Ctrl+Z, Ctrl+Y, Ctrl+D)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        handleDeleteSelected();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicateSelected();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (dragNode) {
      const dx = (e.clientX - dragNode.startClientX) / zoom;
      const dy = (e.clientY - dragNode.startClientY) / zoom;
      let nx = dragNode.origX + dx;
      let ny = dragNode.origY + dy;
      if (snapToGrid) {
        nx = Math.round(nx / 20) * 20;
        ny = Math.round(ny / 20) * 20;
      }
      const moving = doc.nodes.find((n) => n.id === dragNode.id);
      let gx: number | null = null;
      let gy: number | null = null;
      if (moving) {
        const mcx = nx + moving.w / 2;
        const mcy = ny + moving.h / 2;
        for (const other of doc.nodes) {
          if (other.id === dragNode.id) continue;
          const ocx = other.x + other.w / 2;
          const ocy = other.y + other.h / 2;
          if (Math.abs(mcx - ocx) <= 8) {
            nx = ocx - moving.w / 2;
            gx = ocx;
          }
          if (Math.abs(mcy - ocy) <= 8) {
            ny = ocy - moving.h / 2;
            gy = ocy;
          }
        }
      }
      setAlignGuides({ x: gx, y: gy });
      setDoc((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => (n.id === dragNode.id ? { ...n, x: nx, y: ny } : n)),
      }));
    } else if (panDrag) {
      setPan({
        x: panDrag.origPanX + (e.clientX - panDrag.startClientX),
        y: panDrag.origPanY + (e.clientY - panDrag.startClientY),
      });
    } else if (connectDraft) {
      const pt = clientToCanvas(e.clientX, e.clientY);
      setConnectDraft({ ...connectDraft, currX: pt.x, currY: pt.y });
    }
  };

  const handleMouseUp = () => {
    if (dragNode) {
      setDragNode(null);
      setAlignGuides({ x: null, y: null });
    }
    if (panDrag) setPanDrag(null);
    if (connectDraft) setConnectDraft(null);
  };

  const completeConnection = (toNodeId: string, toPort: PortSide) => {
    if (!connectDraft || connectDraft.fromNodeId === toNodeId) {
      setConnectDraft(null);
      return;
    }
    const edgeNum = doc.edges.length + 101;
    const isSig =
      activeEdgeKind === 'INSTRUMENT_SIGNAL' ||
      activeEdgeKind === 'PNEUMATIC_SIGNAL' ||
      activeEdgeKind === 'INTERLOCK_TRIP';
    const newEdge: SuperChartEdge = {
      id: `E-${Date.now()}`,
      kind: activeEdgeKind,
      fromNodeId: connectDraft.fromNodeId,
      fromPort: connectDraft.fromPort,
      toNodeId,
      toPort,
      lineNumber: isSig ? `SIG-${edgeNum}` : `${edgeNum}-P-6"-CS-150`,
      service: EDGE_STYLE_META[activeEdgeKind].label,
      nps_in: isSig ? 0 : 6,
      pipeSpec: isSig ? 'INST' : 'CS-150',
      flow_tph: isSig ? 0 : 25,
      temp_C: 40,
      pressure_bara: 3.0,
    };
    commitDoc({ ...doc, edges: [...doc.edges, newEdge] });
    setSelectedEdgeId(newEdge.id);
    setSelectedNodeId(null);
    setConnectDraft(null);
  };

  const handleFitView = () => {
    const rect = svgRef.current?.getBoundingClientRect();
    const vw = rect?.width ?? 1000;
    const vh = rect?.height ?? 600;
    const xs: number[] = [];
    const ys: number[] = [];
    for (const n of doc.nodes) {
      xs.push(n.x, n.x + n.w);
      ys.push(n.y, n.y + n.h);
    }
    if (doc.pdfUnderlay?.visible) {
      xs.push(doc.pdfUnderlay.x, doc.pdfUnderlay.x + doc.pdfUnderlay.width);
      ys.push(doc.pdfUnderlay.y, doc.pdfUnderlay.y + doc.pdfUnderlay.height);
    }
    if (xs.length === 0) {
      setZoom(1);
      setPan({ x: 40, y: 40 });
      return;
    }
    const minX = Math.min(...xs) - 40;
    const maxX = Math.max(...xs) + 60;
    const minY = Math.min(...ys) - 40;
    const maxY = Math.max(...ys) + 60;
    const nextZoom = Math.max(0.25, Math.min(1.5, Math.min(vw / Math.max(200, maxX - minX), vh / Math.max(200, maxY - minY))));
    setZoom(Math.round(nextZoom * 100) / 100);
    setPan({ x: Math.round(-minX * nextZoom + 20), y: Math.round(-minY * nextZoom + 20) });
  };

  const loadPdfBytesPage = async (bytes: ArrayBuffer, fileName: string, pageNum: number, clearExistingNodes = false) => {
    setPdfLoading(true);
    setPdfError(null);
    try {
      const res = await renderPdfPageForSuperChart(bytes, fileName, pageNum, model.plantCode);
      setPdfExtractedNodes(res.extractedNodes);
      commitDoc({
        ...doc,
        title: `${fileName} (p.${res.underlay.pageNumber}/${res.underlay.totalPages})`,
        nodes: clearExistingNodes ? [] : doc.nodes,
        edges: clearExistingNodes ? [] : doc.edges,
        pdfUnderlay: res.underlay,
      });
      // Fit viewport to the newly imported PDF page
      const rect = svgRef.current?.getBoundingClientRect();
      const vw = rect?.width ?? 1000;
      const vh = rect?.height ?? 600;
      const fitZ = Math.max(
        0.25,
        Math.min(1.2, Math.min((vw - 60) / res.underlay.width, (vh - 60) / res.underlay.height))
      );
      setZoom(Math.round(fitZ * 100) / 100);
      setPan({ x: 20, y: 20 });
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Failed to render PDF file.');
    } finally {
      setPdfLoading(false);
    }
  };

  const handleImportPdfFile = async (file: File) => {
    const bytes = await file.arrayBuffer();
    pdfBytesRef.current = { fileName: file.name, bytes };
    await loadPdfBytesPage(bytes, file.name, 1, true);
  };

  const handlePdfInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleImportPdfFile(file);
    }
    e.target.value = '';
  };

  const handleSwitchPdfPage = (delta: number) => {
    if (!doc.pdfUnderlay || !pdfBytesRef.current) return;
    const nextPage = Math.max(1, Math.min(doc.pdfUnderlay.totalPages, doc.pdfUnderlay.pageNumber + delta));
    if (nextPage === doc.pdfUnderlay.pageNumber) return;
    void loadPdfBytesPage(pdfBytesRef.current.bytes, pdfBytesRef.current.fileName, nextPage, false);
  };

  const handlePlaceExtractedPdfNodes = () => {
    if (pdfExtractedNodes.length === 0) return;
    const existingTags = new Set(doc.nodes.map((n) => n.tag));
    const toAdd = pdfExtractedNodes.filter((n) => !existingTags.has(n.tag));
    if (toAdd.length === 0) return;
    commitDoc({
      ...doc,
      nodes: [...doc.nodes, ...toAdd],
    });
  };

  const handleExportSVG = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const raw = serializer.serializeToString(svgRef.current);
    const blob = new Blob([raw], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SuperChart_${doc.plantCode}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveJson = () => {
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SuperChart_${doc.plantCode}.superchart.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as SuperChartDoc;
        if (Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
          commitDoc(parsed);
        }
      } catch {
        // ignore invalid file
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const nodeMap = useMemo(() => Object.fromEntries(doc.nodes.map((n) => [n.id, n])), [doc.nodes]);
  const selectedNode = selectedNodeId ? nodeMap[selectedNodeId] ?? null : null;
  const selectedEdge = selectedEdgeId ? doc.edges.find((e) => e.id === selectedEdgeId) ?? null : null;

  const filteredStencils = useMemo(() => {
    const q = stencilSearch.trim().toLowerCase();
    if (!q) return SUPERCHART_STENCILS;
    return SUPERCHART_STENCILS.filter(
      (s) => s.label.toLowerCase().includes(q) || s.defaultTagPrefix.toLowerCase().includes(q) || s.standardRef.toLowerCase().includes(q)
    );
  }, [stencilSearch]);

  const equipNodes = useMemo(
    () => doc.nodes.filter((n) => n.category === 'EQUIPMENT' || n.category === 'VALVES_SAFETY'),
    [doc.nodes]
  );
  const instNodes = useMemo(() => doc.nodes.filter((n) => n.category === 'INSTRUMENTS'), [doc.nodes]);

  const updateSelectedNode = (patch: Partial<SuperChartNode>) => {
    if (!selectedNode) return;
    setDoc((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === selectedNode.id ? { ...n, ...patch } : n)),
    }));
  };

  const updateSelectedEdge = (patch: Partial<SuperChartEdge>) => {
    if (!selectedEdge) return;
    setDoc((prev) => ({
      ...prev,
      edges: prev.edges.map((e) => (e.id === selectedEdge.id ? { ...e, ...patch } : e)),
    }));
  };

  const canvasBg = theme.canvasBg;
  const gridStroke = theme.gridColor;
  const nodeFill = theme.equipFill;
  const textCol = theme.tagColor;

  return (
    <div className="h-full flex flex-col bg-slate-950 text-slate-100 overflow-hidden select-none">
      {/* Top Studio Toolbar */}
      <div className="shrink-0 px-3 py-2 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 pr-2 border-r border-slate-800">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            <span className="font-bold text-xs tracking-wide text-slate-100">SuperChart</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
              P&amp;ID Studio
            </span>
          </div>

          <button
            onClick={() => setLeftPanel((p) => (p === 'AI' ? 'STENCILS' : 'AI'))}
            className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 border transition-colors ${
              leftPanel === 'AI'
                ? 'bg-cyan-500/25 border-cyan-400/70 text-cyan-100'
                : 'bg-slate-800 border-slate-700 text-slate-200 hover:border-cyan-500/60'
            }`}
            title="Toggle SuperChart AI Assistant"
          >
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" /> SuperChart AI
          </button>

          {/* Live Plant Importer */}
          <select
            value={importPkg}
            onChange={(e) => setImportPkg(e.target.value as SubPackageId | 'ALL')}
            className="text-[11px] bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-200 font-mono"
            title="Scope to import from active SuperChE plant"
          >
            <option value="ALL">Full Plant ({model.plantCode})</option>
            {model.active.packages.map((p) => (
              <option key={p.id} value={p.id}>
                Area: {p.shortName}
              </option>
            ))}
          </select>
          <button
            onClick={() => {
              commitDoc(importPlantToSuperChart(model, importPkg, true));
              setSelectedNodeId(null);
              setSelectedEdgeId(null);
            }}
            className="px-2 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold flex items-center gap-1"
            title="Import live equipment, pipes & ISA-5.1 instruments from active SuperChE plant"
          >
            <Upload className="w-3 h-3" /> Import Plant
          </button>
          <button
            onClick={() => pdfInputRef.current?.click()}
            disabled={pdfLoading}
            className="px-2 py-1 rounded bg-amber-600/25 hover:bg-amber-600/35 border border-amber-500/60 text-amber-200 text-[11px] font-semibold flex items-center gap-1 disabled:opacity-50"
            title="Import a PDF PFD/P&ID drawing graph onto the SuperChart canvas"
          >
            <FileText className="w-3 h-3" /> {pdfLoading ? 'Importing PDF…' : 'Import PDF'}
          </button>
          <input ref={pdfInputRef} type="file" accept="application/pdf,.pdf" onChange={handlePdfInputChange} className="hidden" />
          <button
            onClick={() => commitDoc(buildQuickLoopTemplate(model.plantCode))}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-medium"
          >
            Loop Template
          </button>
          <button
            onClick={() =>
              commitDoc({
                version: '1.0',
                title: `${model.plantCode} — Blank SuperChart`,
                plantCode: model.plantCode,
                updatedAt: new Date().toISOString(),
                nodes: [],
                edges: [],
              })
            }
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-[11px] flex items-center gap-1"
          >
            <FilePlus2 className="w-3 h-3" /> Blank
          </button>

          {/* Connector Style Picker */}
          <div className="flex items-center gap-1 pl-2 border-l border-slate-800">
            <span className="text-[10px] font-mono text-slate-400">Line:</span>
            <select
              value={activeEdgeKind}
              onChange={(e) => setActiveEdgeKind(e.target.value as SuperChartEdgeKind)}
              className="text-[11px] bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-slate-200"
            >
              {(Object.keys(EDGE_STYLE_META) as SuperChartEdgeKind[]).map((k) => (
                <option key={k} value={k}>
                  {EDGE_STYLE_META[k].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Right Controls: History, Grid, Zoom, Theme, Exports */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button onClick={handleUndo} disabled={undoStack.length === 0} className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200" title="Undo (Ctrl+Z)">
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button onClick={handleRedo} disabled={redoStack.length === 0} className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200" title="Redo (Ctrl+Y)">
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setSnapToGrid((s) => !s)}
            className={`px-2 py-1 rounded text-[11px] font-mono flex items-center gap-1 border ${
              snapToGrid ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200' : 'bg-slate-800 border-slate-700 text-slate-400'
            }`}
            title="Toggle 20px Snap-to-Grid"
          >
            <Grid className="w-3 h-3" /> Snap
          </button>
          <button onClick={handleDuplicateSelected} disabled={!selectedNodeId} className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200" title="Duplicate (Ctrl+D)">
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button onClick={handleDeleteSelected} disabled={!selectedNodeId && !selectedEdgeId} className="p-1.5 rounded bg-rose-950/60 hover:bg-rose-900/80 disabled:opacity-35 text-rose-300 border border-rose-800/60" title="Delete (Del)">
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-1 pl-1.5 border-l border-slate-800">
            <button onClick={() => setZoom((z) => Math.max(0.25, Math.round((z - 0.1) * 100) / 100))} className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200">
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[10px] font-mono w-10 text-center text-slate-300">{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom((z) => Math.min(2.5, Math.round((z + 0.1) * 100) / 100))} className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200">
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button onClick={handleFitView} className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200" title="Fit to View">
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <DrawingThemeSelector activeThemeId={drawingThemeId} onChange={onChangeDrawingTheme} />

          <div className="flex items-center gap-1 pl-1.5 border-l border-slate-800">
            <button onClick={handleSaveJson} className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] flex items-center gap-1 text-slate-200" title="Save .superchart.json">
              <Save className="w-3 h-3" /> Save
            </button>
            <button onClick={() => fileInputRef.current?.click()} className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] flex items-center gap-1 text-slate-200" title="Load .superchart.json">
              <FolderOpen className="w-3 h-3" /> Load
            </button>
            <input ref={fileInputRef} type="file" accept=".json" onChange={handleLoadJson} className="hidden" />
            <button onClick={handleExportSVG} className="px-2 py-1 rounded bg-emerald-600/25 hover:bg-emerald-600/35 border border-emerald-500/50 text-emerald-200 text-[11px] font-semibold flex items-center gap-1">
              <Download className="w-3 h-3" /> SVG
            </button>
            <button onClick={() => exportSuperChartListsCSV(doc)} className="px-2 py-1 rounded bg-cyan-600/25 hover:bg-cyan-600/35 border border-cyan-500/50 text-cyan-200 text-[11px] font-semibold flex items-center gap-1">
              <Database className="w-3 h-3" /> Lists CSV
            </button>
          </div>
        </div>
      </div>

      {/* PDF Underlay Control Strip (visible when a PDF drawing is loaded or error) */}
      {(doc.pdfUnderlay || pdfError) && (
        <div className="shrink-0 px-3 py-1.5 bg-amber-950/35 border-b border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          {pdfError ? (
            <div className="text-rose-300 font-mono">{pdfError}</div>
          ) : (
            doc.pdfUnderlay && (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-amber-300 flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5" /> PDF Underlay: {doc.pdfUnderlay.fileName}
                  </span>
                  {doc.pdfUnderlay.totalPages > 1 && pdfBytesRef.current && (
                    <div className="flex items-center gap-1 bg-slate-900/90 border border-slate-700 rounded px-1 py-0.5 font-mono text-[10px]">
                      <button
                        onClick={() => handleSwitchPdfPage(-1)}
                        disabled={doc.pdfUnderlay.pageNumber <= 1 || pdfLoading}
                        className="p-0.5 hover:text-amber-300 disabled:opacity-35"
                      >
                        <ChevronLeft className="w-3 h-3" />
                      </button>
                      <span>
                        Page {doc.pdfUnderlay.pageNumber} / {doc.pdfUnderlay.totalPages}
                      </span>
                      <button
                        onClick={() => handleSwitchPdfPage(1)}
                        disabled={doc.pdfUnderlay.pageNumber >= doc.pdfUnderlay.totalPages || pdfLoading}
                        className="p-0.5 hover:text-amber-300 disabled:opacity-35"
                      >
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  <label className="flex items-center gap-1.5 text-[10px] font-mono text-slate-300">
                    Opacity:
                    <input
                      type="range"
                      min={15}
                      max={100}
                      value={Math.round(doc.pdfUnderlay.opacity * 100)}
                      onChange={(e) => {
                        const op = Number(e.target.value) / 100;
                        setDoc((prev) =>
                          prev.pdfUnderlay ? { ...prev, pdfUnderlay: { ...prev.pdfUnderlay, opacity: op } } : prev
                        );
                      }}
                      className="w-20 accent-amber-400"
                    />
                    <span>{Math.round(doc.pdfUnderlay.opacity * 100)}%</span>
                  </label>
                  <button
                    onClick={() =>
                      setDoc((prev) =>
                        prev.pdfUnderlay
                          ? { ...prev, pdfUnderlay: { ...prev.pdfUnderlay, visible: !prev.pdfUnderlay.visible } }
                          : prev
                      )
                    }
                    className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200 text-[10px] flex items-center gap-1 hover:border-amber-400"
                  >
                    {doc.pdfUnderlay.visible ? <Eye className="w-3 h-3 text-emerald-400" /> : <EyeOff className="w-3 h-3 text-slate-500" />}
                    {doc.pdfUnderlay.visible ? 'Visible' : 'Hidden'}
                  </button>
                  {pdfExtractedNodes.length > 0 && (
                    <button
                      onClick={handlePlaceExtractedPdfNodes}
                      className="px-2 py-0.5 rounded bg-cyan-600/30 hover:bg-cyan-600/45 border border-cyan-400/60 text-cyan-100 text-[10px] font-semibold flex items-center gap-1"
                      title="Auto-place detected ISO 10628 / ISA-5.1 tags from the PDF as editable SuperChart nodes"
                    >
                      <Sparkles className="w-3 h-3" /> Auto-Extract {pdfExtractedNodes.length} PDF Tags → Nodes
                    </button>
                  )}
                </div>
                <button
                  onClick={() => {
                    pdfBytesRef.current = null;
                    setPdfExtractedNodes([]);
                    commitDoc({ ...doc, pdfUnderlay: undefined });
                  }}
                  className="px-2 py-0.5 rounded bg-rose-950/60 hover:bg-rose-900/80 border border-rose-700/60 text-rose-200 text-[10px] flex items-center gap-1"
                >
                  <X className="w-3 h-3" /> Remove PDF
                </button>
              </>
            )
          )}
        </div>
      )}

      {/* Main Workspace: Tool Rail | SuperChart AI or Stencils | Canvas | Inspector */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Vertical Tool Rail */}
        <div className="w-11 shrink-0 bg-slate-950 border-r border-slate-800 flex flex-col items-center py-2 gap-1.5">
          <button
            onClick={() => setLeftPanel((p) => (p === 'AI' ? 'NONE' : 'AI'))}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
              leftPanel === 'AI'
                ? 'bg-cyan-500/25 text-cyan-300 border border-cyan-400/60'
                : 'text-slate-400 hover:bg-slate-800 hover:text-cyan-300'
            }`}
            title="SuperChart AI (Build diagram, Design process, Audit, Brainstorm)"
          >
            <Sparkles className="w-4 h-4" />
          </button>
          <button
            onClick={() => setLeftPanel((p) => (p === 'STENCILS' ? 'NONE' : 'STENCILS'))}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
              leftPanel === 'STENCILS'
                ? 'bg-blue-500/25 text-blue-300 border border-blue-400/60'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
            }`}
            title="ISO 10628 & ISA-5.1 Stencil Library"
          >
            <Layers className="w-4 h-4" />
          </button>
          <button
            onClick={() => pdfInputRef.current?.click()}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-amber-400/90 hover:bg-slate-800 hover:text-amber-300 transition-colors"
            title="Import PDF Drawing Graph"
          >
            <FileText className="w-4 h-4" />
          </button>
          <button
            onClick={() => setDrawerOpen((o) => !o)}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
              drawerOpen
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
            }`}
            title="Toggle SuperChart Live Engineering Lists Drawer"
          >
            <Database className="w-4 h-4" />
          </button>
        </div>

        {/* Left Drawer: SuperChart AI Panel OR ISO/ISA Stencils */}
        {leftPanel === 'AI' && (
          <SuperChartAiPanel
            doc={doc}
            model={model}
            onApplyDoc={(next) => {
              commitDoc(next);
              setSelectedNodeId(null);
              setSelectedEdgeId(null);
            }}
            onClose={() => setLeftPanel('STENCILS')}
          />
        )}

        {leftPanel === 'STENCILS' && (
        <div className="w-56 shrink-0 bg-slate-900/90 border-r border-slate-800 flex flex-col overflow-hidden">
          <div className="p-2 border-b border-slate-800">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2 top-2" />
              <input
                type="text"
                value={stencilSearch}
                onChange={(e) => setStencilSearch(e.target.value)}
                placeholder="Search ISO/ISA symbols..."
                className="w-full pl-7 pr-2 py-1.5 rounded bg-slate-950 border border-slate-800 text-[11px] text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-3">
            {(['EQUIPMENT', 'VALVES_SAFETY', 'INSTRUMENTS', 'ANNOTATION'] as SuperChartCategory[]).map((cat) => {
              const items = filteredStencils.filter((s) => s.category === cat);
              if (items.length === 0) return null;
              return (
                <div key={cat} className="space-y-1">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 px-1 flex items-center gap-1">
                    <Layers className="w-3 h-3 text-cyan-400" /> {CATEGORY_LABELS[cat]}
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {items.map((st) => (
                      <button
                        key={st.symbol}
                        onClick={() => addStencilNode(st)}
                        className="p-1.5 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/60 text-left transition-all group"
                        title={`Click to add ${st.label} (${st.standardRef})`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] font-bold" style={{ color: st.defaultColor }}>
                            {st.defaultTagPrefix}
                          </span>
                          <Plus className="w-3 h-3 text-slate-600 group-hover:text-cyan-400" />
                        </div>
                        <div className="text-[10px] text-slate-300 leading-tight mt-0.5 truncate">{st.label}</div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="p-2 border-t border-slate-800 text-[10px] text-slate-400 bg-slate-950/70 leading-snug">
            <strong className="text-cyan-300">Tip:</strong> Drag any node to move (auto-aligns). Drag from any <span className="text-amber-300">● port</span> to another port to connect pipes/signals.
          </div>
        </div>
        )}

        {/* Center Interactive SVG Canvas (also supports drag-and-drop .pdf files) */}
        <div
          className="flex-1 relative overflow-hidden"
          style={{ backgroundColor: canvasBg }}
          onDragOver={(e) => {
            e.preventDefault();
          }}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f && (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'))) {
              void handleImportPdfFile(f);
            }
          }}
        >
          <svg
            ref={svgRef}
            className="w-full h-full cursor-grab active:cursor-grabbing"
            onMouseDown={(e) => {
              if (e.target === svgRef.current || (e.target as SVGElement).dataset?.bg === 'true') {
                setSelectedNodeId(null);
                setSelectedEdgeId(null);
                setPanDrag({
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  origPanX: pan.x,
                  origPanY: pan.y,
                });
              }
            }}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onWheel={(e) => {
              e.preventDefault();
              const delta = e.deltaY < 0 ? 0.08 : -0.08;
              setZoom((z) => Math.max(0.25, Math.min(2.5, Math.round((z + delta) * 100) / 100)));
            }}
          >
            <defs>
              <pattern id="sc-grid" width={20} height={20} patternUnits="userSpaceOnUse">
                <path d="M 20 0 L 0 0 0 20" fill="none" stroke={gridStroke} strokeWidth={0.6} opacity={0.4} />
              </pattern>
              <marker id="sc-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,1 L7,4 L0,7 Z" fill="#38bdf8" />
              </marker>
            </defs>

            <rect data-bg="true" x={0} y={0} width="100%" height="100%" fill={canvasBg} />

            <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
              {/* Infinite Grid Sheet */}
              <rect data-bg="true" x={-2000} y={-2000} width={6000} height={5000} fill="url(#sc-grid)" />

              {/* Imported PDF Drawing Underlay Layer */}
              {doc.pdfUnderlay && doc.pdfUnderlay.visible && (
                <g data-bg="true">
                  <rect
                    data-bg="true"
                    x={doc.pdfUnderlay.x - 2}
                    y={doc.pdfUnderlay.y - 2}
                    width={doc.pdfUnderlay.width + 4}
                    height={doc.pdfUnderlay.height + 4}
                    fill="#ffffff"
                    stroke="#f59e0b"
                    strokeWidth={1.5}
                    opacity={doc.pdfUnderlay.opacity}
                  />
                  <image
                    data-bg="true"
                    href={doc.pdfUnderlay.dataUrl}
                    x={doc.pdfUnderlay.x}
                    y={doc.pdfUnderlay.y}
                    width={doc.pdfUnderlay.width}
                    height={doc.pdfUnderlay.height}
                    opacity={doc.pdfUnderlay.opacity}
                    preserveAspectRatio="xMidYMid meet"
                  />
                </g>
              )}

              {/* Smart Alignment Guides */}
              {alignGuides.x !== null && (
                <line x1={alignGuides.x} y1={-1000} x2={alignGuides.x} y2={3000} stroke="#22d3ee" strokeWidth={1} strokeDasharray="4 4" />
              )}
              {alignGuides.y !== null && (
                <line x1={-1000} y1={alignGuides.y} x2={4000} y2={alignGuides.y} stroke="#22d3ee" strokeWidth={1} strokeDasharray="4 4" />
              )}

              {/* Smart Orthogonal Edges */}
              {doc.edges.map((edge) => {
                const a = nodeMap[edge.fromNodeId];
                const b = nodeMap[edge.toNodeId];
                if (!a || !b) return null;
                const { pathD, midX, midY } = buildOrthogonalPath(a, edge.fromPort, b, edge.toPort);
                const st = EDGE_STYLE_META[edge.kind];
                const isSel = selectedEdgeId === edge.id;
                return (
                  <g
                    key={edge.id}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedEdgeId(edge.id);
                      setSelectedNodeId(null);
                    }}
                  >
                    <path d={pathD} fill="none" stroke="transparent" strokeWidth={12} />
                    <path
                      d={pathD}
                      fill="none"
                      stroke={isSel ? '#facc15' : st.stroke}
                      strokeWidth={isSel ? st.width + 1.4 : st.width}
                      strokeDasharray={st.dash}
                      markerEnd={edge.kind === 'PROCESS_PIPE' || edge.kind === 'UTILITY_PIPE' ? 'url(#sc-arrow)' : undefined}
                    />
                    {edge.kind === 'PROCESS_PIPE' && (
                      <g transform={`translate(${midX}, ${midY})`}>
                        <rect
                          x={-36}
                          y={-9}
                          width={72}
                          height={16}
                          rx={3}
                          fill={theme.pillBg}
                          stroke={isSel ? '#facc15' : st.stroke}
                          strokeWidth={0.8}
                        />
                        <text x={0} y={2} textAnchor="middle" fill={theme.tagColor} fontSize={8.5} fontFamily="monospace">
                          {edge.nps_in > 0 ? `${edge.nps_in}" ` : ''}
                          {edge.lineNumber.slice(0, 10)}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Live Draft Connection Line */}
              {connectDraft && nodeMap[connectDraft.fromNodeId] && (() => {
                const p1 = getPortCoords(nodeMap[connectDraft.fromNodeId], connectDraft.fromPort);
                return (
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={connectDraft.currX}
                    y2={connectDraft.currY}
                    stroke="#facc15"
                    strokeWidth={2}
                    strokeDasharray="5 3"
                  />
                );
              })()}

              {/* ISO 10628 / ISA-5.1 Nodes */}
              {doc.nodes.map((node) => {
                const isSel = selectedNodeId === node.id;
                const showPorts = isSel || hoveredNodeId === node.id || connectDraft !== null;
                const ports: PortSide[] = ['N', 'E', 'S', 'W'];
                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    className="cursor-move"
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId((h) => (h === node.id ? null : h))}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      setSelectedNodeId(node.id);
                      setSelectedEdgeId(null);
                      setDragNode({
                        id: node.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origX: node.x,
                        origY: node.y,
                      });
                    }}
                  >
                    {isSel && (
                      <rect
                        x={-5}
                        y={-5}
                        width={node.w + 10}
                        height={node.h + 10}
                        rx={8}
                        fill="none"
                        stroke="#facc15"
                        strokeWidth={1.8}
                        strokeDasharray="4 2"
                      />
                    )}
                    {renderIsoIsaSymbol(node.symbol, node.w, node.h, node.color, nodeFill, textCol, node.tag)}

                    {/* Equipment/Valve Tag & Label below symbol */}
                    {node.category !== 'INSTRUMENTS' && node.symbol !== 'tie_point' && node.symbol !== 'text_box' && (
                      <g transform={`translate(${node.w / 2}, ${node.h + 12})`}>
                        <text textAnchor="middle" fill={textCol} fontSize={10} fontFamily="monospace" fontWeight={700}>
                          {node.tag}
                        </text>
                        <text y={11} textAnchor="middle" fill={theme.subTextColor} fontSize={8.5}>
                          {node.name.length > 22 ? `${node.name.slice(0, 21)}…` : node.name}
                        </text>
                      </g>
                    )}

                    {/* 4 Magnetic Connection Ports */}
                    {showPorts &&
                      ports.map((pSide) => {
                        const px = pSide === 'W' ? 0 : pSide === 'E' ? node.w : node.w / 2;
                        const py = pSide === 'N' ? 0 : pSide === 'S' ? node.h : node.h / 2;
                        return (
                          <circle
                            key={pSide}
                            cx={px}
                            cy={py}
                            r={5.5}
                            fill={connectDraft ? '#facc15' : '#0ea5e9'}
                            stroke="#0f172a"
                            strokeWidth={1.5}
                            className="cursor-crosshair"
                            onMouseDown={(e) => {
                              e.stopPropagation();
                              const abs = getPortCoords(node, pSide);
                              setConnectDraft({
                                fromNodeId: node.id,
                                fromPort: pSide,
                                currX: abs.x,
                                currY: abs.y,
                              });
                            }}
                            onMouseUp={(e) => {
                              e.stopPropagation();
                              if (connectDraft) completeConnection(node.id, pSide);
                            }}
                          />
                        );
                      })}
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Floating Canvas Stats Pill */}
          <div className="absolute bottom-2.5 left-3 px-2.5 py-1 rounded-full bg-slate-900/90 border border-slate-700/80 text-[10px] font-mono text-slate-300 flex items-center gap-3 pointer-events-none">
            <span>{doc.title}</span>
            <span className="text-cyan-300">{equipNodes.length} Equip/Valves</span>
            <span className="text-amber-300">{instNodes.length} ISA-5.1 Inst</span>
            <span className="text-emerald-300">{doc.edges.length} Lines</span>
          </div>
        </div>

        {/* Right Live Engineering Inspector */}
        <div className="w-64 shrink-0 bg-slate-900/95 border-l border-slate-800 flex flex-col overflow-hidden">
          <div className="px-3 py-2 border-b border-slate-800 text-[10px] font-mono uppercase tracking-wider text-cyan-400">
            SuperChart Live Inspector
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
            {selectedNode ? (
              <>
                <div className="text-[10px] font-mono text-slate-400">
                  {CATEGORY_LABELS[selectedNode.category]} · <span className="text-cyan-300">{selectedNode.symbol}</span>
                </div>
                <label className="block space-y-0.5">
                  <span className="text-[10px] text-slate-400">Tag (Live Linked)</span>
                  <input
                    value={selectedNode.tag}
                    onChange={(e) => updateSelectedNode({ tag: e.target.value })}
                    className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-xs text-cyan-300"
                  />
                </label>
                <label className="block space-y-0.5">
                  <span className="text-[10px] text-slate-400">Service / Name</span>
                  <input
                    value={selectedNode.name}
                    onChange={(e) => updateSelectedNode({ name: e.target.value })}
                    className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-slate-100"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-slate-400">Design P (bara)</span>
                    <input
                      type="number"
                      value={selectedNode.designP_bara}
                      onChange={(e) => updateSelectedNode({ designP_bara: parseFloat(e.target.value) || 0 })}
                      className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-xs text-slate-100"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-slate-400">Design T (°C)</span>
                    <input
                      type="number"
                      value={selectedNode.designT_C}
                      onChange={(e) => updateSelectedNode({ designT_C: parseFloat(e.target.value) || 0 })}
                      className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-xs text-slate-100"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-slate-400">Duty (MWth)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={selectedNode.duty_MW}
                      onChange={(e) => updateSelectedNode({ duty_MW: parseFloat(e.target.value) || 0 })}
                      className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-xs text-slate-100"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-slate-400">Power (kWe)</span>
                    <input
                      type="number"
                      step="1"
                      value={selectedNode.power_kW}
                      onChange={(e) => updateSelectedNode({ power_kW: parseFloat(e.target.value) || 0 })}
                      className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-xs text-slate-100"
                    />
                  </label>
                </div>
                <label className="block space-y-0.5">
                  <span className="text-[10px] text-slate-400">Metallurgy / Material</span>
                  <input
                    value={selectedNode.material}
                    onChange={(e) => updateSelectedNode({ material: e.target.value })}
                    className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-slate-100"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-slate-400">SIL Rating</span>
                    <select
                      value={selectedNode.silRating}
                      onChange={(e) => updateSelectedNode({ silRating: e.target.value as SuperChartNode['silRating'] })}
                      className="w-full px-1.5 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-xs text-slate-100"
                    >
                      <option value="BPCS">BPCS</option>
                      <option value="SIL-1">SIL-1</option>
                      <option value="SIL-2">SIL-2</option>
                      <option value="SIL-3">SIL-3</option>
                    </select>
                  </label>
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-slate-400">Color</span>
                    <input
                      type="color"
                      value={selectedNode.color}
                      onChange={(e) => updateSelectedNode({ color: e.target.value })}
                      className="w-full h-7 rounded bg-slate-950 border border-slate-700 cursor-pointer"
                    />
                  </label>
                </div>
                <label className="block space-y-0.5">
                  <span className="text-[10px] text-slate-400">Sub-Package / Area</span>
                  <input
                    value={selectedNode.subPackage}
                    onChange={(e) => updateSelectedNode({ subPackage: e.target.value })}
                    className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-xs text-slate-100"
                  />
                </label>
                <label className="block space-y-0.5">
                  <span className="text-[10px] text-slate-400">Engineering Notes</span>
                  <textarea
                    rows={2}
                    value={selectedNode.notes}
                    onChange={(e) => updateSelectedNode({ notes: e.target.value })}
                    className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-slate-200"
                  />
                </label>
              </>
            ) : selectedEdge ? (
              <>
                <div className="text-[10px] font-mono text-slate-400">Pipe / Signal Connector</div>
                <label className="block space-y-0.5">
                  <span className="text-[10px] text-slate-400">Line / Signal Number</span>
                  <input
                    value={selectedEdge.lineNumber}
                    onChange={(e) => updateSelectedEdge({ lineNumber: e.target.value })}
                    className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-xs text-cyan-300"
                  />
                </label>
                <label className="block space-y-0.5">
                  <span className="text-[10px] text-slate-400">Line Type</span>
                  <select
                    value={selectedEdge.kind}
                    onChange={(e) => updateSelectedEdge({ kind: e.target.value as SuperChartEdgeKind })}
                    className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-slate-100"
                  >
                    {(Object.keys(EDGE_STYLE_META) as SuperChartEdgeKind[]).map((k) => (
                      <option key={k} value={k}>
                        {EDGE_STYLE_META[k].label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-0.5">
                  <span className="text-[10px] text-slate-400">Fluid / Service</span>
                  <input
                    value={selectedEdge.service}
                    onChange={(e) => updateSelectedEdge({ service: e.target.value })}
                    className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-xs text-slate-100"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-slate-400">NPS (in)</span>
                    <input
                      type="number"
                      value={selectedEdge.nps_in}
                      onChange={(e) => updateSelectedEdge({ nps_in: parseFloat(e.target.value) || 0 })}
                      className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-xs text-slate-100"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-slate-400">Pipe Spec</span>
                    <input
                      value={selectedEdge.pipeSpec}
                      onChange={(e) => updateSelectedEdge({ pipeSpec: e.target.value })}
                      className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-xs text-slate-100"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <label className="block space-y-0.5">
                    <span className="text-[9.5px] text-slate-400">Flow (t/h)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={selectedEdge.flow_tph}
                      onChange={(e) => updateSelectedEdge({ flow_tph: parseFloat(e.target.value) || 0 })}
                      className="w-full px-1.5 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-[11px] text-slate-100"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <span className="text-[9.5px] text-slate-400">T (°C)</span>
                    <input
                      type="number"
                      value={selectedEdge.temp_C}
                      onChange={(e) => updateSelectedEdge({ temp_C: parseFloat(e.target.value) || 0 })}
                      className="w-full px-1.5 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-[11px] text-slate-100"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <span className="text-[9.5px] text-slate-400">P (bara)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={selectedEdge.pressure_bara}
                      onChange={(e) => updateSelectedEdge({ pressure_bara: parseFloat(e.target.value) || 0 })}
                      className="w-full px-1.5 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-[11px] text-slate-100"
                    />
                  </label>
                </div>
              </>
            ) : (
              <div className="text-slate-500 text-[11px] space-y-2 py-4">
                <p>Select any equipment, valve, ISA-5.1 instrument, or pipe on the canvas to edit its live engineering database attributes.</p>
                <p>Changes automatically synchronize with the Equipment List, Line List, and I/O List below.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Automated Engineering Database Drawer */}
      <div className="shrink-0 bg-slate-900 border-t border-slate-800">
        <div className="px-3 py-1.5 flex items-center justify-between border-b border-slate-800/80">
          <div className="flex items-center gap-2">
            <Database className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-[11px] font-bold text-slate-200">SuperChart Live Model Lists</span>
            <div className="flex items-center gap-1 ml-2">
              {(
                [
                  { id: 'EQUIP', label: `Equipment & Valves (${equipNodes.length})` },
                  { id: 'LINES', label: `Line & Signal List (${doc.edges.length})` },
                  { id: 'IO', label: `ISA-5.1 I/O List (${instNodes.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    setDrawerTab(t.id);
                    setDrawerOpen(true);
                  }}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                    drawerTab === t.id && drawerOpen
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={() => setDrawerOpen((o) => !o)}
            className="text-slate-400 hover:text-slate-200 flex items-center gap-1 text-[10px] font-mono"
          >
            {drawerOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            {drawerOpen ? 'Hide' : 'Show'}
          </button>
        </div>

        {drawerOpen && (
          <div className="h-40 overflow-y-auto bg-slate-950/90">
            {drawerTab === 'EQUIP' && (
              <table className="w-full text-[11px] border-collapse">
                <thead className="sticky top-0 bg-slate-900 text-slate-400 font-mono text-[10px]">
                  <tr>
                    <th className="text-left px-3 py-1.5 border-b border-slate-800">Tag</th>
                    <th className="text-left px-3 py-1.5 border-b border-slate-800">Name</th>
                    <th className="text-left px-3 py-1.5 border-b border-slate-800">Area</th>
                    <th className="text-left px-3 py-1.5 border-b border-slate-800">Material</th>
                    <th className="text-right px-3 py-1.5 border-b border-slate-800">Design P/T</th>
                    <th className="text-right px-3 py-1.5 border-b border-slate-800">Duty / Power</th>
                  </tr>
                </thead>
                <tbody>
                  {equipNodes.map((n) => (
                    <tr
                      key={n.id}
                      onClick={() => {
                        setSelectedNodeId(n.id);
                        setSelectedEdgeId(null);
                      }}
                      className={`cursor-pointer border-b border-slate-800/60 hover:bg-cyan-950/30 ${
                        selectedNodeId === n.id ? 'bg-cyan-950/50' : ''
                      }`}
                    >
                      <td className="px-3 py-1 font-mono font-bold text-cyan-300">{n.tag}</td>
                      <td className="px-3 py-1 text-slate-200">{n.name}</td>
                      <td className="px-3 py-1 font-mono text-slate-400">{n.subPackage}</td>
                      <td className="px-3 py-1 text-slate-300">{n.material}</td>
                      <td className="px-3 py-1 text-right font-mono text-slate-300">
                        {n.designP_bara}b / {n.designT_C}°C
                      </td>
                      <td className="px-3 py-1 text-right font-mono text-emerald-300">
                        {n.duty_MW > 0 ? `${n.duty_MW} MWth` : n.power_kW > 0 ? `${n.power_kW} kWe` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {drawerTab === 'LINES' && (
              <table className="w-full text-[11px] border-collapse">
                <thead className="sticky top-0 bg-slate-900 text-slate-400 font-mono text-[10px]">
                  <tr>
                    <th className="text-left px-3 py-1.5 border-b border-slate-800">Line / Signal #</th>
                    <th className="text-left px-3 py-1.5 border-b border-slate-800">Type</th>
                    <th className="text-left px-3 py-1.5 border-b border-slate-800">From → To</th>
                    <th className="text-right px-3 py-1.5 border-b border-slate-800">NPS</th>
                    <th className="text-left px-3 py-1.5 border-b border-slate-800">Spec</th>
                    <th className="text-right px-3 py-1.5 border-b border-slate-800">Flow / T / P</th>
                  </tr>
                </thead>
                <tbody>
                  {doc.edges.map((e) => (
                    <tr
                      key={e.id}
                      onClick={() => {
                        setSelectedEdgeId(e.id);
                        setSelectedNodeId(null);
                      }}
                      className={`cursor-pointer border-b border-slate-800/60 hover:bg-cyan-950/30 ${
                        selectedEdgeId === e.id ? 'bg-cyan-950/50' : ''
                      }`}
                    >
                      <td className="px-3 py-1 font-mono font-bold text-cyan-300">{e.lineNumber}</td>
                      <td className="px-3 py-1 text-slate-300">{EDGE_STYLE_META[e.kind].label}</td>
                      <td className="px-3 py-1 font-mono text-slate-300">
                        {nodeMap[e.fromNodeId]?.tag ?? '?'} → {nodeMap[e.toNodeId]?.tag ?? '?'}
                      </td>
                      <td className="px-3 py-1 text-right font-mono text-slate-200">{e.nps_in > 0 ? `${e.nps_in}"` : '—'}</td>
                      <td className="px-3 py-1 font-mono text-slate-400">{e.pipeSpec}</td>
                      <td className="px-3 py-1 text-right font-mono text-slate-300">
                        {e.flow_tph > 0 ? `${e.flow_tph} t/h · ${e.temp_C}°C · ${e.pressure_bara}b` : 'Signal'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {drawerTab === 'IO' && (
              <table className="w-full text-[11px] border-collapse">
                <thead className="sticky top-0 bg-slate-900 text-slate-400 font-mono text-[10px]">
                  <tr>
                    <th className="text-left px-3 py-1.5 border-b border-slate-800">Instrument Tag</th>
                    <th className="text-left px-3 py-1.5 border-b border-slate-800">Description</th>
                    <th className="text-left px-3 py-1.5 border-b border-slate-800">I/O Type</th>
                    <th className="text-left px-3 py-1.5 border-b border-slate-800">SIL Rating</th>
                    <th className="text-left px-3 py-1.5 border-b border-slate-800">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {instNodes.map((n) => (
                    <tr
                      key={n.id}
                      onClick={() => {
                        setSelectedNodeId(n.id);
                        setSelectedEdgeId(null);
                      }}
                      className={`cursor-pointer border-b border-slate-800/60 hover:bg-cyan-950/30 ${
                        selectedNodeId === n.id ? 'bg-cyan-950/50' : ''
                      }`}
                    >
                      <td className="px-3 py-1 font-mono font-bold text-amber-300">{n.tag}</td>
                      <td className="px-3 py-1 text-slate-200">{n.name}</td>
                      <td className="px-3 py-1 font-mono text-cyan-300">{n.ioType}</td>
                      <td className="px-3 py-1 font-mono text-rose-300">{n.silRating}</td>
                      <td className="px-3 py-1 text-slate-400">{n.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
