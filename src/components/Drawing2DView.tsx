import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getCaseDef, getPackageColor } from '../engine/plantRegistry';
import { useDrawingTheme } from '../engine/drawingThemes';
import { exportPlotPlanDXF } from '../engine/exporters';
import { DrawingThemeSelector } from './DrawingThemeSelector';
import { SolvedPlantModel } from '../engine/types';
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
  FileCode2,
  FileImage,
  FileJson,
  FileSpreadsheet,
  Hand,
  Highlighter,
  ListChecks,
  Maximize2,
  MessageSquarePlus,
  MousePointer2,
  Pencil,
  Redo2,
  Ruler,
  Save,
  Square,
  Stamp,
  Trash2,
  Type,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

type SheetType = 'PLOT_PLAN' | 'ELEVATION' | 'ISOMETRIC';

interface Drawing2DViewProps {
  model: SolvedPlantModel;
  revLabel?: string;
  selectedId: string | null;
  selectedType: 'equipment' | 'stream' | null;
  onSelectEquipment: (id: string) => void;
  onSelectStream: (id: string) => void;
}

const CAD_W = 1160;
const CAD_H = 660;

interface PendingTextDraft {
  type: 'TEXT' | 'CALLOUT';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export const Drawing2DView: React.FC<Drawing2DViewProps> = ({
  model,
  revLabel = 'REV 0A (IFR)',
  selectedId,
  selectedType,
  onSelectEquipment,
  onSelectStream,
}) => {
  const [sheet, setSheet] = useState<SheetType>('PLOT_PLAN');
  const [isoStreamId, setIsoStreamId] = useState<string>('S-04');
  const [theme, setThemeId] = useDrawingTheme();

  const svgRef = useRef<SVGSVGElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Bluebeam Zoom & Pan state
  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<Point2D>({ x: 0, y: 0 });
  const [cursorSvg, setCursorSvg] = useState<Point2D>({ x: 0, y: 0 });
  const [spacePressed, setSpacePressed] = useState(false);

  // Redline Tools & Style
  const [tool, setTool] = useState<MarkupTool>('SELECT');
  const [color, setColor] = useState<string>('#ef4444');
  const [strokeWidth, setStrokeWidth] = useState<number>(2.5);
  const [activeStamp, setActiveStamp] = useState<StampPresetId>('HOLD');
  const [showRedlines, setShowRedlines] = useState<boolean>(true);
  const [authorName] = useState<string>('CAD / Piping Eng.');

  // Markups + Undo/Redo
  const [markups, setMarkups] = useState<RedlineMarkup[]>([]);
  const [undoStack, setUndoStack] = useState<RedlineMarkup[][]>([]);
  const [redoStack, setRedoStack] = useState<RedlineMarkup[][]>([]);
  const [selectedMarkupId, setSelectedMarkupId] = useState<string | null>(null);
  const [draftMarkup, setDraftMarkup] = useState<RedlineMarkup | null>(null);
  const [pendingTextDraft, setPendingTextDraft] = useState<PendingTextDraft | null>(null);
  const [pendingTextValue, setPendingTextValue] = useState<string>('');
  const [showMarkupsDrawer, setShowMarkupsDrawer] = useState<boolean>(false);
  const [exportMenuOpen, setExportMenuOpen] = useState<boolean>(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);

  const isPanningRef = useRef(false);
  const panStartRef = useRef<Point2D>({ x: 0, y: 0 });
  const panOriginRef = useRef<Point2D>({ x: 0, y: 0 });
  const draggingMarkupRef = useRef<{ id: string; lastPt: Point2D; snapshot: RedlineMarkup[] } | null>(null);

  const activeIsoId = selectedType === 'stream' && selectedId ? selectedId : isoStreamId;
  const { equipment, streams, packages, tiePoints } = model.active;
  const eqMap = Object.fromEntries(equipment.map((e) => [e.id, e]));
  const activeCase = getCaseDef(model, model.activeCaseId);

  // Load persisted markups per (plantId, sheet)
  useEffect(() => {
    let cancelled = false;
    setSelectedMarkupId(null);
    setDraftMarkup(null);
    setPendingTextDraft(null);
    setUndoStack([]);
    setRedoStack([]);
    setHasUnsavedChanges(false);

    const local = loadMarkupsFromLocal(model.plantId, sheet);
    setMarkups(local?.markups ?? []);

    loadMarkupsFromBackend(model.plantCode, sheet).then((remote) => {
      if (cancelled || !remote) return;
      if (!local || (remote.savedAt && (!local.savedAt || remote.savedAt > local.savedAt))) {
        setMarkups(remote.markups ?? []);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [model.plantId, model.plantCode, sheet]);

  const commitMarkups = useCallback((updater: (prev: RedlineMarkup[]) => RedlineMarkup[]) => {
    setMarkups((prev) => {
      const next = updater(prev);
      setUndoStack((u) => [...u.slice(-39), prev]);
      setRedoStack([]);
      setHasUnsavedChanges(true);
      return next;
    });
  }, []);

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

  const buildBundle = useCallback(
    (): SavedDrawingMarkupBundle => ({
      version: '1.0',
      plantId: model.plantId,
      plantCode: model.plantCode,
      mode: sheet,
      savedAt: new Date().toISOString(),
      markups,
      eqPosOverrides: {},
    }),
    [model.plantId, model.plantCode, sheet, markups]
  );

  const handleSave = useCallback(async () => {
    const bundle = buildBundle();
    saveMarkupsToLocal(bundle);
    const diskOk = await saveMarkupsToBackend(bundle);
    setHasUnsavedChanges(false);
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setSaveBanner(diskOk ? `Saved ${sheet} to Disk + Local (${timeStr})` : `Saved Locally (${timeStr})`);
    setTimeout(() => setSaveBanner(null), 3500);
  }, [buildBundle, sheet]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const t = setTimeout(() => saveMarkupsToLocal(buildBundle()), 600);
    return () => clearTimeout(t);
  }, [hasUnsavedChanges, buildBundle]);

  // Bluebeam Keyboard Shortcuts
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
      if (mapped && !e.ctrlKey && !e.metaKey && !e.altKey) setTool(mapped);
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

  const clientToRawSvgPt = useCallback((clientX: number, clientY: number): Point2D => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const s = pt.matrixTransform(ctm.inverse());
    return { x: s.x, y: s.y };
  }, []);

  const clientToDrawingPt = useCallback(
    (clientX: number, clientY: number): Point2D => {
      const raw = clientToRawSvgPt(clientX, clientY);
      return {
        x: Math.round(((raw.x - pan.x) / zoom) * 10) / 10,
        y: Math.round(((raw.y - pan.y) / zoom) * 10) / 10,
      };
    },
    [clientToRawSvgPt, pan, zoom]
  );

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
    const cx = CAD_W / 2;
    const cy = CAD_H / 2;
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

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    setExportMenuOpen(false);
    if (e.button === 1 || spacePressed || tool === 'PAN') {
      e.preventDefault();
      isPanningRef.current = true;
      panStartRef.current = clientToRawSvgPt(e.clientX, e.clientY);
      panOriginRef.current = { ...pan };
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      return;
    }
    if (e.button !== 0) return;
    const pt = clientToDrawingPt(e.clientX, e.clientY);

    if (tool === 'SELECT' || tool === 'ERASER') {
      if (tool === 'SELECT') setSelectedMarkupId(null);
      return;
    }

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

    if (tool === 'TEXT') {
      setPendingTextDraft({ type: 'TEXT', x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
      setPendingTextValue('');
      return;
    }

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
        x: panOriginRef.current.x + (now.x - panStartRef.current.x),
        y: panOriginRef.current.y + (now.y - panStartRef.current.y),
      });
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
      if ((finished.points?.length ?? 0) >= 2) commitMarkups((prev) => [...prev, finished]);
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
      });
      setPendingTextValue('VERIFY CLEARANCE / SUPPORT');
      return;
    }

    if (finished.type === 'CLOUD') {
      const revIdx = markups.filter((m) => m.type === 'CLOUD').length + 1;
      const cloud: RedlineMarkup = { ...finished, text: `Δ${revIdx}`, comment: `Rev Cloud Δ${revIdx}` };
      commitMarkups((prev) => [...prev, cloud]);
      setSelectedMarkupId(cloud.id);
      return;
    }

    commitMarkups((prev) => [...prev, finished]);
    setSelectedMarkupId(finished.id);
  };

  const confirmPendingText = () => {
    if (!pendingTextDraft) return;
    const txt = pendingTextValue.trim() || (pendingTextDraft.type === 'CALLOUT' ? 'CHECK DIMENSION' : 'NOTE');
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

  const renderMarkup = (m: RedlineMarkup, isDraft = false) => {
    const isSel = !isDraft && selectedMarkupId === m.id;
    const interactiveProps = isDraft
      ? { pointerEvents: 'none' as const }
      : {
          className: tool === 'ERASER' ? 'cursor-not-allowed' : tool === 'SELECT' ? 'cursor-move' : 'pointer-events-none',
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
            <polyline points={ptsStr} fill="none" stroke="transparent" strokeWidth={Math.max(14, m.strokeWidth + 8)} />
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
        return (
          <g key={m.id} {...interactiveProps}>
            <path d={d} fill={m.color} fillOpacity={0.08} stroke={m.color} strokeWidth={m.strokeWidth} strokeOpacity={m.opacity} strokeLinejoin="round" />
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
              <g transform={`translate(${Math.max(x1, x2) - 4}, ${Math.min(y1, y2) - 4})`}>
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
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={m.color} strokeWidth={m.strokeWidth} strokeLinecap="round" />
            <polygon points={`${x2},${y2} ${ax1},${ay1} ${ax2},${ay2}`} fill={m.color} />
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
            <rect x={x} y={y} width={w} height={h} fill={m.color} fillOpacity={0.07} stroke={m.color} strokeWidth={m.strokeWidth} />
            {isSel && <rect data-editor-ui="true" x={x - 3} y={y - 3} width={w + 6} height={h + 6} fill="none" stroke="#fbbf24" strokeDasharray="4 3" />}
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
            <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={m.color} fillOpacity={0.07} stroke={m.color} strokeWidth={m.strokeWidth} />
            {isSel && <rect data-editor-ui="true" x={cx - rx - 3} y={cy - ry - 3} width={rx * 2 + 6} height={ry * 2 + 6} fill="none" stroke="#fbbf24" strokeDasharray="4 3" />}
          </g>
        );
      }
      case 'CALLOUT': {
        const x1 = m.x1 ?? 0;
        const y1 = m.y1 ?? 0;
        const x2 = m.x2 ?? x1 + 60;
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
            <polyline points={`${x1},${y1} ${kneeX},${y2} ${x2},${y2}`} fill="none" stroke={m.color} strokeWidth={Math.max(1.8, m.strokeWidth * 0.8)} />
            <polygon points={`${x1},${y1} ${ax1},${ay1} ${ax2},${ay2}`} fill={m.color} />
            <rect x={boxX} y={boxY} width={boxW} height={boxH} rx={4} fill="#0b1120" fillOpacity={0.94} stroke={isSel ? '#fbbf24' : m.color} strokeWidth={isSel ? 2.2 : 1.6} />
            <text x={boxX + 8} y={boxY + 15.5} fill={m.color} fontSize={9.5} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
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
            <rect x={x - 5} y={y - 14} width={w} height={20} rx={3} fill="#0b1120" fillOpacity={0.86} stroke={isSel ? '#fbbf24' : m.color} strokeWidth={isSel ? 1.8 : 1} />
            <text x={x + 2} y={y} fill={m.color} fontSize={10.5} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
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
            <rect x={-68} y={-22} width={136} height={44} rx={5} fill="#0b1120" fillOpacity={0.82} stroke={isSel ? '#fbbf24' : preset.color} strokeWidth={2.5} />
            <rect x={-64} y={-18} width={128} height={36} rx={3} fill="none" stroke={preset.color} strokeWidth={0.9} strokeDasharray="3 2" />
            <text y={-3} textAnchor="middle" fill={preset.color} fontSize={11.5} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
              {preset.label}
            </text>
            <text y={10} textAnchor="middle" fill={preset.color} fillOpacity={0.9} fontSize={7} fontFamily="JetBrains Mono, monospace">
              {preset.sublabel} · {dateStr}
            </text>
          </g>
        );
      }
    }
  };

  // World X (-28..+32) -> SVG X (80..1040); World Z (-24..+20) -> SVG Y (56..544)
  const mapPlanX = (wx: number) => 80 + ((wx + 28) / 60) * 960;
  const mapPlanZ = (wz: number) => 56 + ((wz + 24) / 44) * 488;
  const scaleX = 960 / 60;
  const scaleZ = 488 / 44;

  // Elevation: World X (-28..+28) -> SVG X (80..1040); World Y (0..32) -> SVG Y (510..70)
  const mapElevY = (wy: number) => 510 - (wy / 32) * 440;
  const scaleY = 440 / 32;

  const isoStream = streams.find((s) => s.id === activeIsoId) ?? streams[0];
  const isoFrom = eqMap[isoStream.fromId];
  const isoTo = eqMap[isoStream.toId];

  const cursorClass =
    spacePressed || tool === 'PAN'
      ? 'cursor-grab active:cursor-grabbing'
      : tool === 'SELECT'
      ? 'cursor-default'
      : tool === 'ERASER'
      ? 'cursor-not-allowed'
      : 'cursor-crosshair';

  const openCount = markups.filter((m) => m.status === 'OPEN').length;

  return (
    <div className="relative w-full h-full flex flex-col bg-[#0a0f1d] overflow-hidden select-none">
      {/* ================= ROW 1: CAD SHEET SELECTOR, ZOOM & SAVE / EXPORT ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-800 bg-slate-900/95">
        <div className="flex flex-wrap items-center gap-2">
          <Ruler className="w-4 h-4 text-amber-400" />
          <span className="text-xs font-semibold text-slate-100">2D CAD</span>
          <div className="flex bg-slate-950 rounded-md p-0.5 border border-slate-800">
            {(
              [
                { id: 'PLOT_PLAN', label: 'Plot Plan (GA)' },
                { id: 'ELEVATION', label: 'North Elevation' },
                { id: 'ISOMETRIC', label: 'Piping Isometric' },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                onClick={() => setSheet(s.id)}
                className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                  sheet === s.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {sheet === 'ISOMETRIC' && (
            <select
              value={isoStream.id}
              onChange={(e) => {
                setIsoStreamId(e.target.value);
                onSelectStream(e.target.value);
              }}
              className="bg-slate-950 border border-slate-700 text-[11px] font-mono text-slate-200 rounded px-2 py-0.5"
            >
              {streams.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id} · {s.lineNumber} ({s.fromId} → {s.toId})
                </option>
              ))}
            </select>
          )}

          {/* Zoom Cluster */}
          <div className="flex items-center bg-slate-950 border border-slate-700/80 rounded-md overflow-hidden">
            <button onClick={() => zoomAtCenter(1 / 1.25)} className="px-1.5 py-1 text-slate-300 hover:bg-slate-800 hover:text-white" title="Zoom Out (-)">
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button onClick={resetView} className="px-2 py-1 text-[11px] font-mono text-cyan-300 hover:bg-slate-800 border-x border-slate-800 min-w-[48px]" title="Reset Zoom (0)">
              {Math.round(zoom * 100)}%
            </button>
            <button onClick={() => zoomAtCenter(1.25)} className="px-1.5 py-1 text-slate-300 hover:bg-slate-800 hover:text-white" title="Zoom In (+)">
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button onClick={resetView} className="px-1.5 py-1 text-slate-400 hover:bg-slate-800 hover:text-white border-l border-slate-800" title="Fit to Screen (0)">
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <DrawingThemeSelector activeThemeId={theme.id} onChange={setThemeId} />
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShowRedlines((v) => !v)}
            className={`px-2 py-1 rounded text-[11px] font-medium flex items-center gap-1 ${
              showRedlines ? 'bg-rose-950/70 border border-rose-500/40 text-rose-200' : 'bg-slate-900 text-slate-400 border border-slate-700'
            }`}
          >
            {showRedlines ? <Eye className="w-3 h-3 text-rose-400" /> : <EyeOff className="w-3 h-3" />}
            Redlines ({markups.length})
          </button>

          <button
            onClick={handleSave}
            className={`px-2.5 py-1 rounded text-[11px] font-semibold flex items-center gap-1 transition-colors ${
              hasUnsavedChanges
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow shadow-emerald-600/40'
                : 'bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/35'
            }`}
            title="Save 2D Sheet Markups to Disk + Browser (Ctrl+S)"
          >
            <Save className="w-3.5 h-3.5" />
            Save{hasUnsavedChanges ? '*' : ''}
          </button>

          <button
            onClick={() => exportPlotPlanDXF(model)}
            className="px-2 py-1 rounded text-[11px] font-medium bg-amber-600 hover:bg-amber-500 text-white flex items-center gap-1"
          >
            <FileCode2 className="w-3.5 h-3.5" /> DXF
          </button>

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
                      exportCleanRedlinedSVG(svgRef.current, `SuperChE_2D_${model.plantCode}_${sheet}_${model.activeCaseId}.svg`, CAD_W, CAD_H);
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
                      exportCleanRedlinedPNG(svgRef.current, `SuperChE_2D_${model.plantCode}_${sheet}_${model.activeCaseId}.png`, CAD_W, CAD_H, theme.canvasBg);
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

      {/* ================= ROW 2: BLUEBEAM REDLINE TOOL RIBBON ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-800 bg-[#0b1222]">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'SELECT', icon: MousePointer2, label: 'Select', key: 'V' },
              { id: 'PAN', icon: Hand, label: 'Pan', key: 'H' },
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
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-950 px-1.5 py-1 rounded border border-slate-800">
            {REDLINE_COLORS.map((c) => (
              <button
                key={c.hex}
                onClick={() => {
                  setColor(c.hex);
                  if (selectedMarkupId) {
                    commitMarkups((prev) => prev.map((m) => (m.id === selectedMarkupId ? { ...m, color: c.hex } : m)));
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

          <select
            value={strokeWidth}
            onChange={(e) => setStrokeWidth(parseFloat(e.target.value))}
            className="bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-[11px] font-mono text-slate-300"
          >
            <option value={1.6}>Thin</option>
            <option value={2.5}>Med</option>
            <option value={4.5}>Thick</option>
            <option value={7}>Bold</option>
          </select>

          <div className="flex items-center bg-slate-950 border border-slate-800 rounded overflow-hidden">
            <button onClick={handleUndo} disabled={undoStack.length === 0} className="px-1.5 py-1 text-slate-300 hover:bg-slate-800 disabled:opacity-30" title="Undo (Ctrl+Z)">
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button onClick={handleRedo} disabled={redoStack.length === 0} className="px-1.5 py-1 text-slate-300 hover:bg-slate-800 disabled:opacity-30 border-l border-slate-800" title="Redo (Ctrl+Y)">
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={() => setShowMarkupsDrawer((v) => !v)}
            className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 border ${
              showMarkupsDrawer
                ? 'bg-cyan-600/25 border-cyan-500 text-cyan-200'
                : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5 text-cyan-400" />
            Markups ({markups.length})
            {openCount > 0 && <span className="ml-0.5 px-1 rounded bg-red-600 text-white text-[9px] font-mono">{openCount}</span>}
          </button>

          {markups.length > 0 && (
            <button
              onClick={() => {
                commitMarkups(() => []);
                setSelectedMarkupId(null);
              }}
              className="p-1 rounded text-slate-400 hover:text-red-400 hover:bg-red-950/40"
              title="Clear All Markups on Current CAD Sheet"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {saveBanner && (
        <div className="absolute top-24 right-5 z-50 px-3 py-1.5 rounded-lg bg-emerald-950/95 border border-emerald-500/60 text-emerald-200 text-xs font-mono shadow-xl">
          ✓ {saveBanner}
        </div>
      )}

      {pendingTextDraft && (
        <div className="absolute inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 p-4 shadow-2xl space-y-3">
            <div className="text-xs font-bold font-mono text-cyan-300 uppercase">
              {pendingTextDraft.type === 'CALLOUT' ? 'Add 2D CAD Leader Callout' : 'Add 2D CAD Redline Note'}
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
              placeholder="e.g., HOLD: Confirm pipe rack EL +3.60m clearance..."
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 font-mono focus:outline-none focus:border-cyan-400"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setPendingTextDraft(null)} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300">
                Cancel
              </button>
              <button onClick={confirmPendingText} className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white">
                Place Redline
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= ZOOMABLE / PANNABLE 2D CAD DRAWING CANVAS ================= */}
      <div className="flex-1 min-h-0 relative overflow-hidden p-1.5 flex items-center justify-center" style={{ backgroundColor: theme.outerBg }}>
        <svg
          ref={svgRef}
          id="superche-2d-cad-svg"
          viewBox={`0 0 ${CAD_W} ${CAD_H}`}
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          style={{ backgroundColor: theme.canvasBg, borderColor: theme.borderColor }}
          className={`w-full h-full border-2 rounded shadow-2xl touch-none ${cursorClass}`}
        >
          <g data-viewport-transform="true" transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            {/* Outer CAD Drawing Border */}
            <rect x={0} y={0} width={CAD_W} height={CAD_H} fill={theme.canvasBg} />
            <rect x={16} y={16} width={1128} height={628} fill={theme.canvasBg} stroke={theme.borderColor} strokeWidth={1.6} />
            <rect x={22} y={22} width={1116} height={616} fill="none" stroke={theme.innerBorderColor} strokeWidth={0.8} />

            {/* ================= SHEET 1: 2D PLOT PLAN / GA ================= */}
            {sheet === 'PLOT_PLAN' && (
              <g>
                {['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((col, i) => {
                  const wx = -24 + i * 8;
                  const sx = mapPlanX(wx);
                  return (
                    <g key={col}>
                      <line x1={sx} y1={46} x2={sx} y2={548} stroke="#1e293b" strokeDasharray="6 4" strokeWidth={1} />
                      <circle cx={sx} cy={38} r={9} fill="#0f172a" stroke="#64748b" strokeWidth={1} />
                      <text x={sx} y={41} textAnchor="middle" fill="#cbd5e1" fontSize={9} fontFamily="JetBrains Mono, monospace">
                        {col}
                      </text>
                      <text x={sx} y={558} textAnchor="middle" fill="#64748b" fontSize={8} fontFamily="JetBrains Mono, monospace">
                        E {wx >= 0 ? `+${wx}` : wx}m
                      </text>
                    </g>
                  );
                })}

                {['1', '2', '3', '4', '5'].map((row, i) => {
                  const wz = -14 + i * 8;
                  const sy = mapPlanZ(wz);
                  return (
                    <g key={row}>
                      <line x1={68} y1={sy} x2={1060} y2={sy} stroke="#1e293b" strokeDasharray="6 4" strokeWidth={1} />
                      <circle cx={54} cy={sy} r={9} fill="#0f172a" stroke="#64748b" strokeWidth={1} />
                      <text x={54} y={sy + 3} textAnchor="middle" fill="#cbd5e1" fontSize={9} fontFamily="JetBrains Mono, monospace">
                        {row}
                      </text>
                    </g>
                  );
                })}

                <rect
                  x={mapPlanX(-18)}
                  y={mapPlanZ(9)}
                  width={36 * scaleX}
                  height={2.2 * scaleZ}
                  fill="#334155"
                  fillOpacity={0.35}
                  stroke="#64748b"
                  strokeWidth={1}
                  strokeDasharray="4 2"
                />
                <text x={mapPlanX(0)} y={mapPlanZ(10.3)} textAnchor="middle" fill="#94a3b8" fontSize={8.5} fontFamily="JetBrains Mono, monospace">
                  MAIN PIPE RACK — EL +3.60m (BOS)
                </text>

                {packages.map((pkg) => {
                  if (pkg.equipmentIds.length === 0) return null;
                  const x1 = mapPlanX(pkg.envelope3D.minX);
                  const y1 = mapPlanZ(pkg.envelope3D.minZ);
                  const w = (pkg.envelope3D.maxX - pkg.envelope3D.minX) * scaleX;
                  const h = (pkg.envelope3D.maxZ - pkg.envelope3D.minZ) * scaleZ;
                  return (
                    <g key={pkg.id}>
                      <rect x={x1} y={y1} width={w} height={h} fill={pkg.color} fillOpacity={0.07} stroke={pkg.color} strokeWidth={1.3} strokeDasharray="8 4" />
                      <text x={x1 + 5} y={y1 + 12} fill={pkg.color} fontSize={8.5} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                        {pkg.id}: {pkg.envelope3D.footprint_m2} m²
                      </text>
                    </g>
                  );
                })}

                {streams.map((s) => {
                  const a = eqMap[s.fromId];
                  const b = eqMap[s.toId];
                  if (!a || !b) return null;
                  const isSel = selectedType === 'stream' && selectedId === s.id;
                  const x1 = mapPlanX(a.position.x);
                  const y1 = mapPlanZ(a.position.z);
                  const x2 = mapPlanX(b.position.x);
                  const y2 = mapPlanZ(b.position.z);
                  const mx = (x1 + x2) / 2;
                  return (
                    <path
                      key={s.id}
                      d={`M ${x1} ${y1} L ${mx} ${y1} L ${mx} ${y2} L ${x2} ${y2}`}
                      fill="none"
                      stroke={isSel ? '#fbbf24' : s.isReliefLine ? '#ef4444' : '#38bdf8'}
                      strokeWidth={isSel ? 2.6 : 1.1}
                      strokeOpacity={s.activeInCase ? 0.75 : 0.25}
                      className={tool === 'SELECT' ? 'cursor-pointer' : undefined}
                      onClick={(e) => {
                        if (tool === 'SELECT') {
                          e.stopPropagation();
                          onSelectStream(s.id);
                        }
                      }}
                    />
                  );
                })}

                {equipment.map((eq) => {
                  const cx = mapPlanX(eq.position.x);
                  const cy = mapPlanZ(eq.position.z);
                  const isSel = selectedType === 'equipment' && selectedId === eq.id;
                  const stroke = isSel ? theme.selectedStroke : theme.equipStrokeDefault;
                  const fill = getPackageColor(model, eq.subPackage);

                  return (
                    <g
                      key={eq.id}
                      className={tool === 'SELECT' ? 'cursor-pointer' : undefined}
                      onClick={(e) => {
                        if (tool === 'SELECT') {
                          e.stopPropagation();
                          onSelectEquipment(eq.id);
                        }
                      }}
                    >
                      {eq.kind === 'column' || eq.kind === 'tank' || eq.kind === 'psv' ? (
                        <g>
                          <circle
                            cx={cx}
                            cy={cy}
                            r={Math.max(7, ((eq.geometry.diameter_m ?? 1.4) / 2) * scaleX)}
                            fill={fill}
                            fillOpacity={0.35}
                            stroke={stroke}
                            strokeWidth={isSel ? 2.2 : 1.3}
                          />
                          <line x1={cx - 10} y1={cy} x2={cx + 10} y2={cy} stroke="#94a3b8" strokeWidth={0.6} />
                          <line x1={cx} y1={cy - 10} x2={cx} y2={cy + 10} stroke="#94a3b8" strokeWidth={0.6} />
                        </g>
                      ) : (
                        <rect
                          x={cx - (eq.geometry.boundingBox.width * scaleX) / 2}
                          y={cy - (eq.geometry.boundingBox.depth * scaleZ) / 2}
                          width={Math.max(14, eq.geometry.boundingBox.width * scaleX)}
                          height={Math.max(10, eq.geometry.boundingBox.depth * scaleZ)}
                          fill={fill}
                          fillOpacity={0.3}
                          stroke={stroke}
                          strokeWidth={isSel ? 2.2 : 1.3}
                        />
                      )}
                      <text
                        x={cx}
                        y={cy - (eq.geometry.boundingBox.depth * scaleZ) / 2 - 4}
                        textAnchor="middle"
                        fill={isSel ? theme.selectedStroke : theme.tagColor}
                        fontSize={9}
                        fontWeight="bold"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {eq.tag}
                      </text>
                    </g>
                  );
                })}

                {tiePoints.map((tp) => {
                  const tx = mapPlanX(tp.coord3D.x);
                  const ty = mapPlanZ(tp.coord3D.z);
                  return (
                    <g key={tp.id} transform={`translate(${tx}, ${ty})`}>
                      <polygon points="0,-6 6,0 0,6 -6,0" fill="#f59e0b" stroke="#fff" strokeWidth={0.8} />
                      <text x={8} y={3} fill="#fcd34d" fontSize={7.8} fontFamily="JetBrains Mono, monospace">
                        {tp.id}
                      </text>
                    </g>
                  );
                })}

                <g transform="translate(1095, 78)">
                  <circle r={20} fill="#0f172a" stroke="#64748b" strokeWidth={1} />
                  <polygon points="0,-16 6,8 0,3 -6,8" fill="#e2e8f0" />
                  <text y={-24} textAnchor="middle" fill="#e2e8f0" fontSize={10} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                    N
                  </text>
                </g>
              </g>
            )}

            {/* ================= SHEET 2: NORTH ELEVATION VIEW ================= */}
            {sheet === 'ELEVATION' && (
              <g>
                {[0, 5, 10, 15, 20, 25, 30].map((el) => {
                  const sy = mapElevY(el);
                  return (
                    <g key={el}>
                      <line
                        x1={76}
                        y1={sy}
                        x2={1060}
                        y2={sy}
                        stroke={el === 0 ? '#94a3b8' : '#1e293b'}
                        strokeWidth={el === 0 ? 2 : 1}
                        strokeDasharray={el === 0 ? undefined : '5 4'}
                      />
                      <text x={68} y={sy + 3} textAnchor="end" fill="#94a3b8" fontSize={8.5} fontFamily="JetBrains Mono, monospace">
                        EL +{el.toFixed(1)}m
                      </text>
                    </g>
                  );
                })}

                <line x1={mapPlanX(-18)} y1={mapElevY(3.6)} x2={mapPlanX(18)} y2={mapElevY(3.6)} stroke="#38bdf8" strokeWidth={1.6} strokeDasharray="6 3" />
                <text x={mapPlanX(0)} y={mapElevY(3.6) - 4} textAnchor="middle" fill="#38bdf8" fontSize={8} fontFamily="JetBrains Mono, monospace">
                  PIPE RACK BOS EL +3.60m
                </text>

                {[...equipment]
                  .sort((a, b) => a.position.z - b.position.z)
                  .map((eq) => {
                    const cx = mapPlanX(eq.position.x);
                    const w = Math.max(12, eq.geometry.boundingBox.width * scaleX);
                    const h = Math.max(10, eq.geometry.boundingBox.height * scaleY);
                    const baseY = mapElevY(eq.position.y);
                    const topY = baseY - h;
                    const isSel = selectedType === 'equipment' && selectedId === eq.id;
                    const eqCol = getPackageColor(model, eq.subPackage);

                    return (
                      <g
                        key={eq.id}
                        className={tool === 'SELECT' ? 'cursor-pointer' : undefined}
                        onClick={(e) => {
                          if (tool === 'SELECT') {
                            e.stopPropagation();
                            onSelectEquipment(eq.id);
                          }
                        }}
                      >
                        <rect
                          x={cx - w / 2}
                          y={topY}
                          width={w}
                          height={h}
                          rx={eq.kind === 'column' ? w / 2.2 : 2}
                          fill={eqCol}
                          fillOpacity={0.28}
                          stroke={isSel ? '#fbbf24' : '#e2e8f0'}
                          strokeWidth={isSel ? 2.4 : 1.2}
                        />
                        {(eq.kind === 'column' || eq.kind === 'coolingtower' || eq.kind === 'boiler' || eq.kind === 'tank') ? (
                          <g>
                            <line x1={cx} y1={topY - 14} x2={cx} y2={topY - 2} stroke="#94a3b8" strokeWidth={0.8} />
                            <text x={cx} y={topY - 17} textAnchor="middle" fill={isSel ? '#fbbf24' : '#f8fafc'} fontSize={8.5} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                              {eq.tag} (EL +{(eq.position.y + eq.geometry.boundingBox.height).toFixed(1)}m)
                            </text>
                          </g>
                        ) : (
                          <text x={cx} y={topY - 4} textAnchor="middle" fill={isSel ? '#fbbf24' : '#cbd5e1'} fontSize={7.8} fontFamily="JetBrains Mono, monospace">
                            {eq.tag}
                          </text>
                        )}
                      </g>
                    );
                  })}
              </g>
            )}

            {/* ================= SHEET 3: AUTO PIPING ISOMETRIC ================= */}
            {sheet === 'ISOMETRIC' && isoFrom && isoTo && (() => {
              const pts3D = isoStream.waypoints;
              const startY = pts3D[0]?.y ?? 2.0;
              const endY = pts3D[pts3D.length - 1]?.y ?? 2.0;
              const cos30 = 0.866;
              const sin30 = 0.5;
              const raw2D = pts3D.map((p) => ({ u: (p.x - p.z) * cos30, v: (p.x + p.z) * sin30 - p.y * 1.35 }));
              const minU = Math.min(...raw2D.map((p) => p.u));
              const maxU = Math.max(...raw2D.map((p) => p.u));
              const minV = Math.min(...raw2D.map((p) => p.v));
              const maxV = Math.max(...raw2D.map((p) => p.v));
              const spanU = Math.max(8, maxU - minU);
              const spanV = Math.max(8, maxV - minV);
              const isoScale = Math.min(560 / spanU, 360 / spanV);
              const proj = raw2D.map((p) => ({
                x: 380 + (p.u - (minU + maxU) / 2) * isoScale,
                y: 295 + (p.v - (minV + maxV) / 2) * isoScale,
              }));
              const pathStr = proj.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

              return (
                <g>
                  <text x={44} y={56} fill="#f8fafc" fontSize={14} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                    ISOMETRIC LINE: {isoStream.lineNumber} ({isoStream.id})
                  </text>
                  <text x={44} y={74} fill="#94a3b8" fontSize={10} fontFamily="JetBrains Mono, monospace">
                    SERVICE: {isoStream.name} · FROM {isoFrom.tag} TO {isoTo.tag} · TOTAL 3D LENGTH: {isoStream.length_m} m
                  </text>

                  <g transform="translate(100, 140)">
                    <line x1={0} y1={0} x2={34} y2={-20} stroke="#38bdf8" strokeWidth={1.6} />
                    <polygon points="34,-20 26,-19 30,-13" fill="#38bdf8" />
                    <text x={38} y={-20} fill="#38bdf8" fontSize={9.5} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                      PLANT NORTH
                    </text>
                    <line x1={0} y1={0} x2={0} y2={-36} stroke="#64748b" strokeWidth={1} />
                    <text x={-10} y={-40} fill="#94a3b8" fontSize={8} fontFamily="JetBrains Mono, monospace">
                      UP (+Y)
                    </text>
                  </g>

                  <path d={pathStr} fill="none" stroke="#38bdf8" strokeWidth={4.5} strokeLinejoin="round" strokeLinecap="round" />

                  {proj.map((p, i) => {
                    const next = proj[i + 1];
                    const segLen = next
                      ? Math.hypot(pts3D[i + 1].x - pts3D[i].x, pts3D[i + 1].y - pts3D[i].y, pts3D[i + 1].z - pts3D[i].z)
                      : 0;
                    return (
                      <g key={i}>
                        <circle cx={p.x} cy={p.y} r={4.5} fill="#0f172a" stroke="#fbbf24" strokeWidth={1.8} />
                        {next && segLen > 0.3 && (
                          <text x={(p.x + next.x) / 2} y={(p.y + next.y) / 2 - 8} textAnchor="middle" fill="#fcd34d" fontSize={9} fontFamily="JetBrains Mono, monospace">
                            {segLen.toFixed(1)} m
                          </text>
                        )}
                      </g>
                    );
                  })}

                  <g transform={`translate(${proj[0].x}, ${proj[0].y + 18})`}>
                    <text textAnchor="middle" fill="#10b981" fontSize={10} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                      FROM: {isoFrom.tag} (N1)
                    </text>
                    <text y={12} textAnchor="middle" fill="#94a3b8" fontSize={8} fontFamily="JetBrains Mono, monospace">
                      E:{isoFrom.position.x}m N:{isoFrom.position.z}m EL:+{startY.toFixed(1)}m
                    </text>
                  </g>
                  <g transform={`translate(${proj[proj.length - 1].x}, ${proj[proj.length - 1].y - 16})`}>
                    <text textAnchor="middle" fill="#f97316" fontSize={10} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                      TO: {isoTo.tag} (N2)
                    </text>
                    <text y={-11} textAnchor="middle" fill="#94a3b8" fontSize={8} fontFamily="JetBrains Mono, monospace">
                      E:{isoTo.position.x}m N:{isoTo.position.z}m EL:+{endY.toFixed(1)}m
                    </text>
                  </g>

                  <g transform="translate(770, 44)">
                    <rect width={350} height={470} fill="#0f172a" stroke="#475569" strokeWidth={1.2} />
                    <rect width={350} height={28} fill="#1e293b" />
                    <text x={12} y={18} fill="#f8fafc" fontSize={10.5} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                      AUTO BILL OF MATERIALS (BOM)
                    </text>
                    {[
                      ['ITEM 1', `PIPE ${isoStream.nominalSize_in}" (DN${isoStream.nominalDN}) ${isoStream.pipeSpec}`, `${isoStream.length_m} m`],
                      ['ITEM 2', `90° LR ELBOW ${isoStream.nominalSize_in}" BW`, `${isoStream.elbowCount} EA`],
                      ['ITEM 3', `WN FLANGE ${isoStream.nominalSize_in}" ${isoStream.pipeSpec.includes('900') ? '900#' : isoStream.pipeSpec.includes('300') ? '300#' : '150#'}`, `2 EA`],
                      ['ITEM 4', `PIPE SUPPORTS (ANCHOR/GUIDE/SPRING)`, `${isoStream.supports.length} EA`],
                      ['ITEM 5', isoStream.hasExpansionLoop ? 'THERMAL EXPANSION U-LOOP' : (isoStream.controlValveTag ? `CONTROL VALVE ${isoStream.controlValveTag}` : 'ISOLATION GATE VALVE'), `1 EA`],
                    ].map((row, idx) => (
                      <g key={row[0]} transform={`translate(12, ${48 + idx * 28})`}>
                        <text fill="#38bdf8" fontSize={9} fontWeight="bold" fontFamily="JetBrains Mono, monospace">{row[0]}</text>
                        <text x={55} fill="#e2e8f0" fontSize={8.5} fontFamily="JetBrains Mono, monospace">{row[1]}</text>
                        <text x={325} textAnchor="end" fill="#fbbf24" fontSize={9} fontWeight="bold" fontFamily="JetBrains Mono, monospace">{row[2]}</text>
                        <line x1={0} y1={8} x2={326} y2={8} stroke="#1e293b" />
                      </g>
                    ))}
                    <rect y={208} width={350} height={26} fill="#1e293b" />
                    <text x={12} y={225} fill="#f8fafc" fontSize={10.5} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                      HYDRAULIC & DESIGN DATA ({activeCase.code})
                    </text>
                    {[
                      ['Mass Flow', `${isoStream.massFlow_tph} t/h`],
                      ['Volumetric Flow', `${isoStream.volFlow_m3h} m³/h`],
                      ['Operating Temp / Press', `${isoStream.temp_C} °C / ${isoStream.pressure_bara} bara`],
                      ['Fluid Velocity / ΔP', `${isoStream.velocity_ms} m/s · ${isoStream.pressureDrop_bar} bar`],
                      ['ASME B31.3 Stress', `${Math.round(isoStream.stress.governingRatio * 100)}% (ΔL: ${isoStream.stress.thermalGrowth_mm}mm)`],
                      ['WRC-107 Nozzle Load', `${Math.round(isoStream.stress.nozzleLoadRatio * 100)}% Allowable`],
                      ['Battery-Limit Tie-Point', isoStream.tiePointId ? `${isoStream.tiePointId} (CROSS-PKG)` : 'Internal (Same Pkg)'],
                    ].map((r, idx) => (
                      <g key={r[0]} transform={`translate(12, ${254 + idx * 28})`}>
                        <text fill="#94a3b8" fontSize={9} fontFamily="JetBrains Mono, monospace">{r[0]}</text>
                        <text x={325} textAnchor="end" fill="#f8fafc" fontSize={9.5} fontWeight="bold" fontFamily="JetBrains Mono, monospace">{r[1]}</text>
                        <line x1={0} y1={8} x2={326} y2={8} stroke="#1e293b" />
                      </g>
                    ))}
                  </g>
                </g>
              );
            })()}

            {/* Standard ISO Engineering Title Block */}
            <g transform="translate(650, 566)">
              <rect width={488} height={72} fill={theme.titleBlockBg} stroke={theme.borderColor} strokeWidth={1.3} />
              <line x1={0} y1={24} x2={488} y2={24} stroke={theme.innerBorderColor} />
              <line x1={0} y1={48} x2={488} y2={48} stroke={theme.innerBorderColor} />
              <line x1={270} y1={0} x2={270} y2={72} stroke={theme.innerBorderColor} />
              <line x1={385} y1={24} x2={385} y2={72} stroke={theme.innerBorderColor} />

              <text x={10} y={16} fill={theme.pipeDefault} fontSize={10.5} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                SUPERCHE DIGITAL PLANT PLATFORM
              </text>
              <text x={278} y={16} fill={theme.tagColor} fontSize={10} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                {model.plantCode.toUpperCase()} ({model.productLabel})
              </text>

              <text x={10} y={40} fill={theme.tagColor} fontSize={9.5} fontFamily="JetBrains Mono, monospace">
                TITLE: {sheet === 'PLOT_PLAN' ? '2D GENERAL ARRANGEMENT / PLOT PLAN' : sheet === 'ELEVATION' ? 'NORTH ELEVATION VIEW' : `PIPING ISO — ${isoStream.lineNumber}`}
              </text>
              <text x={278} y={40} fill={theme.subTextColor} fontSize={8.5} fontFamily="JetBrains Mono, monospace">
                DWG: SC-{sheet.slice(0, 3)}-001
              </text>
              <text x={392} y={40} fill="#10b981" fontSize={8.5} fontFamily="JetBrains Mono, monospace">
                {revLabel}
              </text>

              <text x={10} y={63} fill={theme.subTextColor} fontSize={8.5} fontFamily="JetBrains Mono, monospace">
                SYNCED FROM 3D MODEL · CASE: {activeCase.label} · REDLINES: {markups.length}
              </text>
              <text x={278} y={63} fill={theme.subTextColor} fontSize={8.5} fontFamily="JetBrains Mono, monospace">
                UNITS: METERS / BARA
              </text>
              <text x={392} y={63} fill="#d97706" fontSize={8.5} fontFamily="JetBrains Mono, monospace">
                SCALE: AUTO
              </text>
            </g>

            {/* ================= BLUEBEAM REDLINE MARKUP LAYER ================= */}
            {showRedlines && (
              <g data-redline-layer="true">
                {markups.map((m) => renderMarkup(m, false))}
                {draftMarkup && renderMarkup(draftMarkup, true)}
              </g>
            )}
          </g>
        </svg>

        <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded bg-slate-950/90 border border-slate-800 text-[10px] font-mono text-slate-400 flex items-center gap-3 pointer-events-none">
          <span>TOOL: <strong className="text-cyan-300">{spacePressed ? 'PAN (SPACE)' : tool}</strong></span>
          <span>XY: <strong className="text-slate-200">{Math.round(cursorSvg.x)}, {Math.round(cursorSvg.y)}</strong></span>
          <span>ZOOM: <strong className="text-emerald-300">{Math.round(zoom * 100)}%</strong></span>
          <span className="hidden md:inline text-slate-500">Scroll: Zoom · Space+Drag: Pan · Ctrl+Z: Undo · Ctrl+S: Save</span>
        </div>
      </div>

      {/* ================= COLLAPSIBLE BLUEBEAM MARKUPS LIST DRAWER ================= */}
      {showMarkupsDrawer && (
        <div className="h-48 shrink-0 border-t border-slate-700 bg-slate-950 flex flex-col">
          <div className="px-3 py-1.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 font-mono">
              <ListChecks className="w-3.5 h-3.5 text-cyan-400" />
              <span className="font-bold text-slate-100">
                Bluebeam Markups List — {model.plantCode} {sheet} ({markups.length} items)
              </span>
              <span className="text-[10px] text-rose-300">Open: {openCount}</span>
              <span className="text-[10px] text-emerald-300">
                Accepted: {markups.filter((m) => m.status === 'ACCEPTED').length}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => exportMarkupsCSV(buildBundle())}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-mono text-cyan-300 border border-slate-700"
              >
                Export CSV Punchlist
              </button>
              <button onClick={() => setShowMarkupsDrawer(false)} className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300">
                Close
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {markups.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 font-mono">
                No markups on this {sheet} sheet yet — select Pen, Rev Cloud, Callout, or Stamp above to start redlining.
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
                  {markups.map((m) => (
                    <tr
                      key={m.id}
                      onClick={() => {
                        setSelectedMarkupId(m.id);
                        setTool('SELECT');
                      }}
                      className={`cursor-pointer ${selectedMarkupId === m.id ? 'bg-blue-950/50' : 'hover:bg-slate-900'}`}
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
                            setMarkups((prev) => prev.map((item) => (item.id === m.id ? { ...item, text: val, comment: val } : item)));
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
                            commitMarkups((prev) => prev.map((item) => (item.id === m.id ? { ...item, status: st } : item)));
                          }}
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold border bg-slate-900 text-amber-300 border-amber-500/40"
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
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
