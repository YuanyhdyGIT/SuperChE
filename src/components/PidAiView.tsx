import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getCaseDef, getPackageColor } from '../engine/plantRegistry';
import { useDrawingTheme } from '../engine/drawingThemes';
import {
  computeCollisionFreeSchematicLayout,
  FULL_SHEET_H,
  FULL_SHEET_W,
} from '../engine/schematicLayout';
import { DrawingThemeSelector } from './DrawingThemeSelector';
import {
  buildClaudePromptContext,
  buildSubsystemKnowledgeGraph,
  exportKnowledgeGraphCypher,
  exportKnowledgeGraphJSON,
  getSuggestedPrompts,
  KgLayer,
  PidAiQueryResult,
  queryPidKnowledgeGraph,
} from '../engine/pidKnowledgeGraph';
import { EquipmentNode, SolvedPlantModel } from '../engine/types';
import {
  Check,
  Copy,
  Database,
  Download,
  FileJson,
  GitBranch,
  Maximize2,
  Network,
  Send,
  ShieldAlert,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface PidAiViewProps {
  model: SolvedPlantModel;
  selectedId: string | null;
  selectedType: 'equipment' | 'stream' | null;
  onSelectEquipment: (id: string) => void;
  onSelectStream: (id: string) => void;
}

interface ChatEntry {
  id: string;
  question: string;
  result: PidAiQueryResult;
}

function renderSubsystemSymbol(eq: EquipmentNode, stroke: string, fill: string, sw: number) {
  switch (eq.kind) {
    case 'column':
      return (
        <g>
          <rect x={-22} y={-48} width={44} height={96} rx={18} fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={-19} y1={-20} x2={19} y2={-20} stroke={stroke} strokeWidth={1} strokeOpacity={0.7} />
          <line x1={-19} y1={20} x2={19} y2={20} stroke={stroke} strokeWidth={1} strokeOpacity={0.7} />
          <line x1={-18} y1={-20} x2={18} y2={20} stroke={stroke} strokeWidth={0.8} strokeOpacity={0.45} />
          <line x1={18} y1={-20} x2={-18} y2={20} stroke={stroke} strokeWidth={0.8} strokeOpacity={0.45} />
        </g>
      );
    case 'reactor':
      return (
        <g>
          <rect x={-24} y={-36} width={48} height={72} rx={18} fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={-20} y1={-12} x2={20} y2={-12} stroke={stroke} strokeDasharray="3 2" strokeWidth={1.2} />
          <line x1={-20} y1={12} x2={20} y2={12} stroke={stroke} strokeDasharray="3 2" strokeWidth={1.2} />
          <circle cx={0} cy={0} r={6} fill="none" stroke={stroke} strokeWidth={1.3} />
        </g>
      );
    case 'exchanger':
      return (
        <g>
          <circle cx={0} cy={0} r={21} fill={fill} stroke={stroke} strokeWidth={sw} />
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
    case 'pump':
      return (
        <g>
          <circle cx={0} cy={0} r={15} fill={fill} stroke={stroke} strokeWidth={sw} />
          <polygon points="-5,-7 10,0 -5,7" fill={stroke} opacity={0.85} />
          <line x1={-13} y1={15} x2={13} y2={15} stroke={stroke} strokeWidth={1.6} />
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
          <polygon points="-10,8 0,-2 10,8" fill={fill} stroke={stroke} strokeWidth={sw} />
          <polygon points="0,-2 12,-10 12,4" fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={0} y1={-2} x2={0} y2={-16} stroke={stroke} strokeWidth={1.6} />
        </g>
      );
    case 'heatpump':
      return (
        <g>
          <rect x={-30} y={-20} width={60} height={40} rx={6} fill={fill} stroke={stroke} strokeWidth={sw} />
          <circle cx={-11} cy={0} r={8} fill="none" stroke="#c084fc" strokeWidth={1.5} />
          <circle cx={11} cy={0} r={8} fill="none" stroke="#c084fc" strokeWidth={1.5} />
        </g>
      );
    case 'electrolyzer':
      return (
        <g>
          <rect x={-30} y={-20} width={60} height={40} rx={5} fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={-12} y1={-12} x2={-12} y2={12} stroke="#c084fc" strokeWidth={2} />
          <line x1={0} y1={-12} x2={0} y2={12} stroke="#c084fc" strokeWidth={2} />
          <line x1={12} y1={-12} x2={12} y2={12} stroke="#c084fc" strokeWidth={2} />
        </g>
      );
    case 'coolingtower':
      return (
        <g>
          <polygon points="-26,20 -18,-20 18,-20 26,20" fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={-16} y1={0} x2={16} y2={0} stroke="#22d3ee" strokeDasharray="3 2" strokeWidth={1.3} />
        </g>
      );
    case 'boiler':
      return (
        <g>
          <rect x={-28} y={-18} width={56} height={36} rx={5} fill={fill} stroke={stroke} strokeWidth={sw} />
          <path d="M -14 6 Q -7 -10 0 6 T 14 6" fill="none" stroke="#f97316" strokeWidth={2} />
        </g>
      );
    case 'tank':
      return (
        <g>
          <path d="M -22 20 L -22 -12 L 0 -24 L 22 -12 L 22 20 Z" fill={fill} stroke={stroke} strokeWidth={sw} />
        </g>
      );
    default:
      return (
        <g>
          <rect x={-26} y={-16} width={52} height={32} rx={12} fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={-12} y1={-16} x2={-12} y2={16} stroke={stroke} strokeDasharray="3 2" strokeWidth={1} />
        </g>
      );
  }
}

export const PidAiView: React.FC<PidAiViewProps> = ({
  model,
  selectedId,
  selectedType,
  onSelectEquipment,
  onSelectStream,
}) => {
  const packages = model.active.packages;
  const activeCase = getCaseDef(model, model.activeCaseId);
  const [theme, setThemeId] = useDrawingTheme();

  const [subsystemId, setSubsystemId] = useState<string>(packages[0]?.id ?? 'ALL');
  const [leftTab, setLeftTab] = useState<'SUB_PID' | 'KG_EXPLORER'>('SUB_PID');
  const [kgLayerFilter, setKgLayerFilter] = useState<'ALL' | KgLayer>('ALL');

  // Zoom/Pan state for Subsystem P&ID SVG
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const isPanningRef = useRef(false);
  const panStartRef = useRef({ x: 0, y: 0 });
  const panOriginRef = useRef({ x: 0, y: 0 });

  // AI Query Chat State + Active Highlight
  const [inputText, setInputText] = useState<string>('');
  const [history, setHistory] = useState<ChatEntry[]>([]);
  const [activeHighlightEq, setActiveHighlightEq] = useState<Set<string>>(new Set());
  const [activeHighlightStreams, setActiveHighlightStreams] = useState<Set<string>>(new Set());
  const [copiedContext, setCopiedContext] = useState(false);

  // Reset subsystem when plant changes
  useEffect(() => {
    setSubsystemId(model.active.packages[0]?.id ?? 'ALL');
    setHistory([]);
    setActiveHighlightEq(new Set());
    setActiveHighlightStreams(new Set());
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
  }, [model.plantId]);

  // Clear highlight when switching subsystem
  useEffect(() => {
    setActiveHighlightEq(new Set());
    setActiveHighlightStreams(new Set());
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
  }, [subsystemId]);

  const kg = useMemo(
    () => buildSubsystemKnowledgeGraph(model, subsystemId),
    [model, subsystemId]
  );

  const suggestedPrompts = useMemo(() => getSuggestedPrompts(kg), [kg]);

  const runQuery = (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed) return;
    const res = queryPidKnowledgeGraph(kg, model, trimmed);
    const entry: ChatEntry = {
      id: `Q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      question: trimmed,
      result: res,
    };
    setHistory((prev) => [entry, ...prev]);
    setActiveHighlightEq(new Set(res.highlightEquipmentIds));
    setActiveHighlightStreams(new Set(res.highlightStreamIds));
    setInputText('');
  };

  const isFullPlant = subsystemId === 'ALL';
  const viewW = isFullPlant ? FULL_SHEET_W : 960;
  const viewH = isFullPlant ? FULL_SHEET_H : 560;

  // Collision-free layout: uses 1800x980 full-plant solver when ALL, or 960x560 subsystem solver
  const layout = useMemo(() => {
    if (isFullPlant) {
      const full = computeCollisionFreeSchematicLayout(kg.equipment, kg.internalStreams, true);
      return {
        eqPos: full.eqPos,
        streamPlacements: full.streamPlacements,
        inOpcPos: {} as Record<string, { x: number; y: number }>,
        outOpcPos: {} as Record<string, { x: number; y: number }>,
      };
    }
    const eqPos: Record<string, { x: number; y: number }> = {};
    const eqs = kg.equipment;
    if (eqs.length > 0) {
      const minX = Math.min(...eqs.map((e) => e.pfdPos.x));
      const maxX = Math.max(...eqs.map((e) => e.pfdPos.x));
      const minY = Math.min(...eqs.map((e) => e.pfdPos.y));
      const maxY = Math.max(...eqs.map((e) => e.pfdPos.y));
      const spanX = Math.max(1, maxX - minX);
      const spanY = Math.max(1, maxY - minY);

      eqs.forEach((eq, idx) => {
        if (eqs.length === 1) {
          eqPos[eq.id] = { x: 480, y: 270 };
        } else {
          const nx = spanX < 10 ? idx / Math.max(1, eqs.length - 1) : (eq.pfdPos.x - minX) / spanX;
          const ny = spanY < 10 ? 0.5 : (eq.pfdPos.y - minY) / spanY;
          eqPos[eq.id] = {
            x: Math.round(215 + nx * 530),
            y: Math.round(135 + ny * 280),
          };
        }
      });
    }

    const inOpcPos: Record<string, { x: number; y: number }> = {};
    kg.incomingOPCs.forEach((opc, i) => {
      const step = 340 / Math.max(1, kg.incomingOPCs.length);
      inOpcPos[opc.id] = { x: 42, y: Math.round(115 + i * step + step / 2) };
    });

    const outOpcPos: Record<string, { x: number; y: number }> = {};
    kg.outgoingOPCs.forEach((opc, i) => {
      const step = 340 / Math.max(1, kg.outgoingOPCs.length);
      outOpcPos[opc.id] = { x: 918, y: Math.round(115 + i * step + step / 2) };
    });

    return { eqPos, streamPlacements: null, inOpcPos, outOpcPos };
  }, [kg, isFullPlant]);

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    setZoom((z) => Math.max(0.4, Math.min(4.0, Math.round(z * factor * 100) / 100)));
  };

  const handleCopyContext = () => {
    const ctx = buildClaudePromptContext(kg);
    navigator.clipboard?.writeText(ctx).catch(() => {});
    setCopiedContext(true);
    setTimeout(() => setCopiedContext(false), 2200);
  };

  const exportSubPidSVG = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const vp = clone.querySelector('[data-subpid-vp="true"]');
    if (vp) vp.setAttribute('transform', 'translate(0, 0) scale(1)');
    const blob = new Blob([new XMLSerializer().serializeToString(clone)], {
      type: 'image/svg+xml;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SuperChE_${model.plantCode}_${subsystemId}_Subsystem_PID.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredEdges = useMemo(
    () => (kgLayerFilter === 'ALL' ? kg.edges : kg.edges.filter((e) => e.layer === kgLayerFilter)),
    [kg.edges, kgLayerFilter]
  );

  const nodeMap = useMemo(() => Object.fromEntries(kg.nodes.map((n) => [n.id, n])), [kg.nodes]);
  const hasHighlight = activeHighlightEq.size > 0 || activeHighlightStreams.size > 0;

  return (
    <div className="w-full h-full flex flex-col bg-[#070c18] overflow-hidden">
      {/* ================= TOP SUBSYSTEM SELECTOR & PID-AI TOOLBAR ================= */}
      <div className="px-3 py-2 border-b border-slate-800 bg-slate-900/95 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-purple-300 mr-1">
            <Sparkles className="w-4 h-4 text-purple-400" />
            <span>PID-AI</span>
          </div>

          {/* Subsystem Pills */}
          {packages.map((pkg) => {
            const active = subsystemId === pkg.id;
            return (
              <button
                key={pkg.id}
                onClick={() => setSubsystemId(pkg.id)}
                className={`px-2 py-1 rounded-md text-[11px] font-mono flex items-center gap-1.5 transition-colors border ${
                  active
                    ? 'bg-purple-600/25 border-purple-400 text-white font-bold'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-100 hover:border-slate-700'
                }`}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: pkg.color }} />
                <span>{pkg.shortName}</span>
                <span className="text-[9px] text-slate-500">({pkg.equipmentIds.length})</span>
              </button>
            );
          })}
          <button
            onClick={() => setSubsystemId('ALL')}
            className={`px-2 py-1 rounded-md text-[11px] font-mono border ${
              subsystemId === 'ALL'
                ? 'bg-cyan-600/25 border-cyan-400 text-cyan-200 font-bold'
                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-100'
            }`}
          >
            Full Plant ({model.active.equipment.length})
          </button>
        </div>

        {/* Right Controls: View Switcher + pid-to-kg Exports */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex bg-slate-950 border border-slate-800 rounded-md p-0.5 text-[11px]">
            <button
              onClick={() => setLeftTab('SUB_PID')}
              className={`px-2 py-0.5 rounded flex items-center gap-1 ${
                leftTab === 'SUB_PID' ? 'bg-blue-600 text-white font-semibold' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <GitBranch className="w-3 h-3" /> Subsystem P&amp;ID
            </button>
            <button
              onClick={() => setLeftTab('KG_EXPLORER')}
              className={`px-2 py-0.5 rounded flex items-center gap-1 ${
                leftTab === 'KG_EXPLORER' ? 'bg-purple-600 text-white font-semibold' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Network className="w-3 h-3" /> Knowledge Graph ({kg.stats.edgeCount})
            </button>
          </div>

          <button
            onClick={handleCopyContext}
            className="px-2 py-1 rounded text-[11px] font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 text-purple-200 flex items-center gap-1"
            title="Copy 3-Layer Knowledge Graph Markdown context for Claude / MCP"
          >
            {copiedContext ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            {copiedContext ? 'Copied!' : 'Copy LLM KG'}
          </button>

          <button
            onClick={() => exportKnowledgeGraphJSON(kg)}
            className="px-2 py-1 rounded text-[11px] font-medium bg-emerald-700 hover:bg-emerald-600 text-white flex items-center gap-1"
            title="Export pid-to-kg JSON Knowledge Graph"
          >
            <FileJson className="w-3 h-3" /> KG .JSON
          </button>

          <button
            onClick={() => exportKnowledgeGraphCypher(kg)}
            className="px-2 py-1 rounded text-[11px] font-medium bg-amber-700 hover:bg-amber-600 text-white flex items-center gap-1"
            title="Export Neo4j Cypher Graph Script"
          >
            <Database className="w-3 h-3" /> Neo4j
          </button>

          {leftTab === 'SUB_PID' && (
            <button
              onClick={exportSubPidSVG}
              className="px-2 py-1 rounded text-[11px] font-medium bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1"
            >
              <Download className="w-3 h-3" /> SVG
            </button>
          )}
        </div>
      </div>

      {/* ================= MAIN SPLIT PANE: SUBSYSTEM P&ID / KG (LEFT) + PID-AI ASSISTANT (RIGHT) ================= */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT PANE (~64%) */}
        <div className="flex-1 min-w-0 flex flex-col border-r border-slate-800 bg-[#060b16] overflow-hidden">
          {leftTab === 'SUB_PID' ? (
            <div className="relative flex-1 min-h-0 flex flex-col">
              {/* Sub-P&ID Zoom Bar */}
              <div className="px-3 py-1 bg-slate-950/90 border-b border-slate-800/80 flex items-center justify-between text-[11px] font-mono">
                <div className="flex items-center gap-2 text-slate-300">
                  <span className="font-bold text-cyan-300">{kg.subsystemName}</span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-400">
                    {kg.stats.equipmentCount} Units · {kg.stats.internalStreamCount} Int. Lines · {kg.stats.opcCount} Tie-Point OPCs · {kg.stats.controlLoopCount} Loops · {kg.stats.psvCount} PSVs
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <DrawingThemeSelector activeThemeId={theme.id} onChange={setThemeId} />
                  {hasHighlight && (
                    <button
                      onClick={() => {
                        setActiveHighlightEq(new Set());
                        setActiveHighlightStreams(new Set());
                      }}
                      className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/50 text-amber-300 text-[10px]"
                    >
                      Clear AI Trace Highlight
                    </button>
                  )}
                  <button onClick={() => setZoom((z) => Math.max(0.4, Math.round((z / 1.2) * 100) / 100))} className="p-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-300">
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-cyan-300 w-10 text-center">{Math.round(zoom * 100)}%</span>
                  <button onClick={() => setZoom((z) => Math.min(4, Math.round(z * 1.2 * 100) / 100))} className="p-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-300">
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      setZoom(1);
                      setPan({ x: 0, y: 0 });
                    }}
                    className="p-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-400"
                    title="Reset View"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Interactive Subsystem P&ID SVG */}
              <div className="flex-1 min-h-0 p-1.5 overflow-hidden" style={{ backgroundColor: theme.outerBg }}>
                <svg
                  ref={svgRef}
                  viewBox={`0 0 ${viewW} ${viewH}`}
                  onWheel={handleWheel}
                  onPointerDown={(e) => {
                    isPanningRef.current = true;
                    panStartRef.current = { x: e.clientX, y: e.clientY };
                    panOriginRef.current = { ...pan };
                  }}
                  onPointerMove={(e) => {
                    if (!isPanningRef.current) return;
                    setPan({
                      x: panOriginRef.current.x + (e.clientX - panStartRef.current.x),
                      y: panOriginRef.current.y + (e.clientY - panStartRef.current.y),
                    });
                  }}
                  onPointerUp={() => {
                    isPanningRef.current = false;
                  }}
                  style={{ backgroundColor: theme.canvasBg, borderColor: theme.borderColor }}
                  className="w-full h-full rounded-lg border cursor-grab active:cursor-grabbing select-none"
                >
                  <defs>
                    <pattern id="subpid-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                      <path d="M 20 0 L 0 0 0 20" fill="none" stroke={theme.gridColor} strokeWidth="0.6" />
                    </pattern>
                    <marker id="sub-arr-std" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill={theme.arrowFill} />
                    </marker>
                    <marker id="sub-arr-hi" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#facc15" />
                    </marker>
                  </defs>

                  <g data-subpid-vp="true" transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
                    <rect width={viewW} height={viewH} fill={theme.canvasBg} />
                    <rect width={viewW} height={viewH} fill="url(#subpid-grid)" stroke={theme.innerBorderColor} strokeWidth={1.2} />

                    {/* Battery Limit Boundary Box */}
                    <rect
                      x={isFullPlant ? 28 : 130}
                      y={36}
                      width={isFullPlant ? viewW - 56 : 700}
                      height={isFullPlant ? viewH - 76 : 468}
                      rx={10}
                      fill={theme.isLight ? '#000000' : '#0f172a'}
                      fillOpacity={theme.isLight ? 0.03 : 0.35}
                      stroke={kg.subsystemSummary?.color ?? theme.pipeDefault}
                      strokeWidth={1.5}
                      strokeDasharray="8 5"
                    />
                    <text x={isFullPlant ? 42 : 144} y={54} fill={kg.subsystemSummary?.color ?? '#38bdf8'} fontSize={isFullPlant ? 11 : 10} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                      {isFullPlant ? 'FULL-PLANT P&ID' : 'SUBSYSTEM BATTERY LIMIT'}: {kg.subsystemName.toUpperCase()} [{kg.subsystemId}] · {activeCase.code}
                    </text>

                    {/* Incoming Off-Page Connectors (Left) */}
                    {kg.incomingOPCs.map((opc) => {
                      const p = layout.inOpcPos[opc.id];
                      const dst = layout.eqPos[opc.localEquipmentId];
                      if (!p || !dst) return null;
                      const isHi = activeHighlightStreams.has(opc.stream.id);
                      const stroke = isHi ? '#facc15' : '#38bdf8';
                      return (
                        <g key={opc.id} className="cursor-pointer" onClick={() => onSelectStream(opc.stream.id)}>
                          <path
                            d={`M ${p.x + 76} ${p.y} L ${(p.x + 76 + dst.x) / 2} ${p.y} L ${(p.x + 76 + dst.x) / 2} ${dst.y} L ${dst.x - 24} ${dst.y}`}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={isHi ? 3.5 : 2}
                            markerEnd={isHi ? 'url(#sub-arr-hi)' : 'url(#sub-arr-std)'}
                          />
                          {/* Off-Page Arrow Flag */}
                          <polygon
                            points={`${p.x - 28},${p.y - 16} ${p.x + 64},${p.y - 16} ${p.x + 78},${p.y} ${p.x + 64},${p.y + 16} ${p.x - 28},${p.y + 16}`}
                            fill="#0f172a"
                            stroke={isHi ? '#facc15' : '#f59e0b'}
                            strokeWidth={1.5}
                          />
                          <text x={p.x + 20} y={p.y - 3} textAnchor="middle" fill="#fcd34d" fontSize={8} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                            {opc.tiePointId} ({opc.stream.id})
                          </text>
                          <text x={p.x + 20} y={p.y + 8} textAnchor="middle" fill="#94a3b8" fontSize={6.8} fontFamily="JetBrains Mono, monospace">
                            FROM {opc.remoteTag} · {opc.stream.massFlow_tph}t/h
                          </text>
                        </g>
                      );
                    })}

                    {/* Outgoing Off-Page Connectors (Right) */}
                    {kg.outgoingOPCs.map((opc) => {
                      const p = layout.outOpcPos[opc.id];
                      const src = layout.eqPos[opc.localEquipmentId];
                      if (!p || !src) return null;
                      const isHi = activeHighlightStreams.has(opc.stream.id);
                      const stroke = isHi ? '#facc15' : '#10b981';
                      return (
                        <g key={opc.id} className="cursor-pointer" onClick={() => onSelectStream(opc.stream.id)}>
                          <path
                            d={`M ${src.x + 24} ${src.y} L ${(src.x + 24 + p.x - 76) / 2} ${src.y} L ${(src.x + 24 + p.x - 76) / 2} ${p.y} L ${p.x - 76} ${p.y}`}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={isHi ? 3.5 : 2}
                            markerEnd={isHi ? 'url(#sub-arr-hi)' : 'url(#sub-arr-std)'}
                          />
                          <polygon
                            points={`${p.x - 76},${p.y - 16} ${p.x + 18},${p.y - 16} ${p.x + 32},${p.y} ${p.x + 18},${p.y + 16} ${p.x - 76},${p.y + 16}`}
                            fill="#0f172a"
                            stroke={isHi ? '#facc15' : '#10b981'}
                            strokeWidth={1.5}
                          />
                          <text x={p.x - 26} y={p.y - 3} textAnchor="middle" fill="#6ee7b7" fontSize={8} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                            {opc.tiePointId} ({opc.stream.id})
                          </text>
                          <text x={p.x - 26} y={p.y + 8} textAnchor="middle" fill="#94a3b8" fontSize={6.8} fontFamily="JetBrains Mono, monospace">
                            TO {opc.remoteTag} · {opc.stream.massFlow_tph}t/h
                          </text>
                        </g>
                      );
                    })}

                    {/* Internal Subsystem Streams (Collision-Free Compact Labels) */}
                    {kg.internalStreams.map((s) => {
                      const a = layout.eqPos[s.fromId];
                      const b = layout.eqPos[s.toId];
                      if (!a || !b) return null;
                      const pl = layout.streamPlacements?.[s.id];
                      const isHi = activeHighlightStreams.has(s.id);
                      const isSel = selectedType === 'stream' && selectedId === s.id;
                      const dim = hasHighlight && !isHi;
                      const vx = pl ? pl.valveX : (a.x + b.x) / 2;
                      const vy = pl ? pl.valveY : (a.y + b.y) / 2;
                      const lx = pl ? pl.x : (a.x + b.x) / 2;
                      const ly = pl ? pl.y : a.y - 8;
                      const pathD = pl
                        ? pl.pathD
                        : Math.abs(a.y - b.y) < 20
                        ? `M ${a.x} ${a.y} L ${b.x} ${b.y}`
                        : `M ${a.x} ${a.y} L ${vx} ${a.y} L ${vx} ${b.y} L ${b.x} ${b.y}`;
                      const stroke = isHi || isSel ? '#facc15' : s.isReliefLine ? '#ef4444' : '#60a5fa';
                      return (
                        <g
                          key={s.id}
                          opacity={dim ? 0.22 : 1}
                          className="cursor-pointer"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectStream(s.id);
                          }}
                        >
                          <path d={pathD} fill="none" stroke="transparent" strokeWidth={12} />
                          <path
                            d={pathD}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={isHi || isSel ? 3 : 1.8}
                            strokeDasharray={s.isReliefLine ? '5 3' : undefined}
                            markerEnd={isHi ? 'url(#sub-arr-hi)' : 'url(#sub-arr-std)'}
                          />
                          {s.controlValveTag && (
                            <g transform={`translate(${vx}, ${vy}) scale(0.85)`}>
                              <polygon points="-7,-5 0,0 -7,5" fill="#0f172a" stroke={stroke} strokeWidth={1.4} />
                              <polygon points="7,-5 0,0 7,5" fill="#0f172a" stroke={stroke} strokeWidth={1.4} />
                              <line x1={0} y1={0} x2={0} y2={-9} stroke={stroke} strokeWidth={1.3} />
                              <path d="M -6 -9 A 6 6 0 0 1 6 -9 Z" fill="#0f172a" stroke={stroke} strokeWidth={1.3} />
                              <text y={14} textAnchor="middle" fill="#fcd34d" fontSize={7} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                                {s.controlValveTag}
                              </text>
                            </g>
                          )}
                          <g transform={`translate(${lx}, ${ly})`}>
                            <rect x={-44} y={-6.5} width={88} height={13} rx={2} fill={theme.pillBg} fillOpacity={0.92} stroke={theme.pillStroke} strokeWidth={0.6} />
                            <text textAnchor="middle" y={2} fill={isHi ? theme.selectedStroke : theme.tagColor} fontSize={6.3} fontFamily="JetBrains Mono, monospace">
                              {s.id} · {s.nominalSize_in}&quot; · {s.massFlow_tph}t/h
                            </text>
                          </g>
                        </g>
                      );
                    })}

                    {/* Subsystem Equipment Nodes + Compact ISA-5.1 Loops & PSVs */}
                    {kg.equipment.map((eq) => {
                      const pos = layout.eqPos[eq.id];
                      if (!pos) return null;
                      const isHi = activeHighlightEq.has(eq.id);
                      const isSel = selectedType === 'equipment' && selectedId === eq.id;
                      const dim = hasHighlight && !isHi;
                      const pkgCol = getPackageColor(model, eq.subPackage);
                      const stroke = isHi || isSel ? theme.selectedStroke : pkgCol;
                      const eqLoops = kg.controlLoops.filter((l) => l.hostEquipmentTag === eq.tag).slice(0, 2);
                      const eqPsv = kg.reliefDevices.find((r) => r.protectedTag === eq.tag);
                      const symScale = isFullPlant ? 0.72 : 0.85;
                      const tagY = eq.kind === 'column' ? 42 : eq.kind === 'reactor' ? 34 : 24;

                      return (
                        <g
                          key={eq.id}
                          transform={`translate(${pos.x}, ${pos.y})`}
                          opacity={dim ? 0.25 : 1}
                          className="cursor-pointer"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectEquipment(eq.id);
                          }}
                        >
                          {isHi && (
                            <circle r={34} fill="#facc15" fillOpacity={0.1} stroke={theme.selectedStroke} strokeWidth={1.4} strokeDasharray="4 3" />
                          )}
                          <g transform={`scale(${symScale})`}>
                            {renderSubsystemSymbol(eq, stroke, theme.equipFill, isHi || isSel ? 2.6 : 1.8)}
                          </g>

                          {/* Compact Equipment Tag + Name + Spec */}
                          <rect x={-46} y={tagY - 9} width={92} height={24} rx={2.5} fill={theme.pillBg} fillOpacity={0.93} />
                          <text y={tagY} textAnchor="middle" fill={isHi || isSel ? theme.selectedStroke : theme.tagColor} fontSize={8.2} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                            {eq.tag}
                          </text>
                          <text y={tagY + 7.5} textAnchor="middle" fill={theme.subTextColor} fontSize={6.1}>
                            {eq.name.length > 22 ? eq.name.slice(0, 21) + '…' : eq.name}
                          </text>
                          <text y={tagY + 14} textAnchor="middle" fill={theme.mutedTextColor} fontSize={5.5} fontFamily="JetBrains Mono, monospace">
                            {eq.operatingTemp_C}°C · {eq.operatingPressure_bara}b · {eq.material.slice(0, 12)}
                          </text>

                          {/* Compact ISA-5.1 Transmitter -> Controller Bubbles */}
                          {eqLoops.map((lp, idx) => {
                            const lx = idx === 0 ? -36 : 36;
                            const ly = -28;
                            const isSil = lp.silRating !== 'BPCS';
                            return (
                              <g key={lp.loopId}>
                                <line x1={0} y1={-8} x2={lx} y2={ly} stroke={isSil ? '#e11d48' : theme.bubbleStroke} strokeDasharray="3 2" strokeWidth={0.9} />
                                {isSil ? (
                                  <polygon points={`${lx},${ly - 10} ${lx + 12},${ly} ${lx},${ly + 10} ${lx - 12},${ly}`} fill={theme.psvFill} stroke={theme.psvStroke} strokeWidth={1.1} />
                                ) : (
                                  <g>
                                    <rect x={lx - 12} y={ly - 9.5} width={24} height={19} rx={2.5} fill={theme.bubbleFill} stroke={theme.bubbleStroke} strokeWidth={0.9} />
                                    <circle cx={lx} cy={ly} r={8.5} fill="none" stroke={theme.bubbleStroke} strokeWidth={0.8} />
                                  </g>
                                )}
                                <text x={lx} y={ly - 1} textAnchor="middle" fill={isSil ? theme.psvText : theme.bubbleText} fontSize={5.5} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                                  {lp.controllerTag.split('-')[0]}
                                </text>
                                <text x={lx} y={ly + 5.5} textAnchor="middle" fill={isSil ? theme.psvText : theme.bubbleSubText} fontSize={5.2} fontFamily="JetBrains Mono, monospace">
                                  {lp.controllerTag.split('-')[1] ?? ''}
                                </text>
                              </g>
                            );
                          })}

                          {/* Compact API 520 PSV Badge */}
                          {eqPsv && (
                            <g transform={`translate(0, ${eq.kind === 'column' ? -44 : -38})`}>
                              <rect x={-26} y={-6.5} width={52} height={12} rx={2.5} fill={theme.psvFill} stroke={theme.psvStroke} strokeWidth={0.85} />
                              <text y={2} textAnchor="middle" fill={theme.psvText} fontSize={5.8} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                                {eqPsv.psvTag} ({eqPsv.setPressure_barg}b)
                              </text>
                            </g>
                          )}
                        </g>
                      );
                    })}

                    {/* Bottom Legend */}
                    <g transform={`translate(20, ${viewH - 18})`}>
                      <text fill="#64748b" fontSize={8.5} fontFamily="JetBrains Mono, monospace">
                        SUPERCHE PID-AI ({viewW}×{viewH}) · 3-LAYER KNOWLEDGE GRAPH ACTIVE ({kg.stats.nodeCount} NODES / {kg.stats.edgeCount} TRIPLES) · SCROLL TO ZOOM · DRAG TO PAN
                      </text>
                    </g>
                  </g>
                </svg>
              </div>
            </div>
          ) : (
            /* ================= KNOWLEDGE GRAPH EXPLORER VIEW ================= */
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* 3-Layer Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-mono">
                  {(
                    [
                      { id: 'ALL', label: `All Layers (${kg.edges.length})` },
                      { id: 'PROCESS_FLOW', label: `L1: Process Flow (${kg.edges.filter((e) => e.layer === 'PROCESS_FLOW').length})` },
                      { id: 'MEASUREMENT', label: `L2: Measurements (${kg.edges.filter((e) => e.layer === 'MEASUREMENT').length})` },
                      { id: 'CONTROL_SAFETY', label: `L3: Control & SIL (${kg.edges.filter((e) => e.layer === 'CONTROL_SAFETY').length})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setKgLayerFilter(f.id)}
                      className={`px-2.5 py-1 rounded-md border text-[11px] ${
                        kgLayerFilter === f.id
                          ? 'bg-purple-600 border-purple-400 text-white font-bold'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  Schema: <span className="text-cyan-300">{kg.schema}</span>
                </span>
              </div>

              {/* Control Loops Table */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-x-auto">
                <div className="px-3 py-2 bg-slate-950 border-b border-slate-800 text-xs font-bold text-cyan-300 font-mono">
                  Layer 3 — ISA-5.1 Control &amp; SIS Interlock Loops ({kg.controlLoops.length})
                </div>
                <table className="w-full text-xs text-left font-mono">
                  <thead className="bg-slate-950/70 text-slate-400 text-[10px] uppercase border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2">Loop</th>
                      <th className="px-3 py-2">Sensor</th>
                      <th className="px-3 py-2">Controller</th>
                      <th className="px-3 py-2">Final Element</th>
                      <th className="px-3 py-2">Host Unit</th>
                      <th className="px-3 py-2">Fail Action</th>
                      <th className="px-3 py-2">SIL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {kg.controlLoops.map((l) => (
                      <tr key={l.loopId} className="hover:bg-slate-800/40">
                        <td className="px-3 py-1.5 text-slate-400">{l.loopId}</td>
                        <td className="px-3 py-1.5 text-sky-300 font-bold">{l.sensorTag}</td>
                        <td className="px-3 py-1.5 text-purple-300 font-bold">{l.controllerTag}</td>
                        <td className="px-3 py-1.5 text-amber-300 font-bold">{l.finalElementTag}</td>
                        <td className="px-3 py-1.5 text-slate-200">{l.hostEquipmentTag}</td>
                        <td className="px-3 py-1.5 text-slate-300">{l.failAction}</td>
                        <td className="px-3 py-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              l.silRating === 'SIL-2'
                                ? 'bg-rose-500/20 text-rose-300'
                                : l.silRating === 'SIL-1'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {l.silRating}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Semantic Triples Table */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-x-auto">
                <div className="px-3 py-2 bg-slate-950 border-b border-slate-800 text-xs font-bold text-purple-300 font-mono">
                  Knowledge Graph Semantic Triples (Subject —[PREDICATE]→ Object · {filteredEdges.length} shown)
                </div>
                <table className="w-full text-xs text-left font-mono">
                  <thead className="bg-slate-950/70 text-slate-400 text-[10px] uppercase border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2">Layer</th>
                      <th className="px-3 py-2">Subject</th>
                      <th className="px-3 py-2">Predicate</th>
                      <th className="px-3 py-2">Object</th>
                      <th className="px-3 py-2">Engineering Context</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {filteredEdges.map((e) => (
                      <tr key={e.id} className="hover:bg-slate-800/40">
                        <td className="px-3 py-1.5 text-[10px] text-slate-400">{e.layer}</td>
                        <td className="px-3 py-1.5 text-cyan-300 font-bold">{nodeMap[e.source]?.tag ?? e.source}</td>
                        <td className="px-3 py-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-purple-950/70 border border-purple-500/40 text-purple-200 text-[10px]">
                            {e.relation}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 text-emerald-300 font-bold">{nodeMap[e.target]?.tag ?? e.target}</td>
                        <td className="px-3 py-1.5 font-sans text-[11px] text-slate-400">{e.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* ================= RIGHT PANE (~36%): PID-AI GRAPH-REASONING ASSISTANT ================= */}
        <div className="w-[410px] xl:w-[460px] shrink-0 flex flex-col bg-[#0a1020] overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-slate-800 bg-slate-900/90">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                <Sparkles className="w-4 h-4 text-purple-400" />
                <span>PID-AI Process Knowledge Graph Assistant</span>
              </div>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-purple-500/15 border border-purple-500/40 text-purple-300">
                pid-to-kg
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              Query <span className="font-mono text-cyan-300">{kg.subsystemId}</span> flow connectivity, ISA-5.1 loops, trip/RCA impacts, or HAZOP guidewords — traced paths highlight live on the P&amp;ID.
            </p>
          </div>

          {/* Quick-Query Chips */}
          <div className="px-3 py-2 border-b border-slate-800/80 bg-slate-950/60 flex flex-wrap gap-1.5">
            {suggestedPrompts.map((p) => (
              <button
                key={p}
                onClick={() => runQuery(p)}
                className="text-left text-[10px] font-mono px-2 py-1 rounded-md bg-slate-900 hover:bg-purple-950/60 border border-slate-700/80 hover:border-purple-500/60 text-slate-300 hover:text-purple-200 transition-colors"
              >
                {p}
              </button>
            ))}
          </div>

          {/* Query Results Feed */}
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {history.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2 text-xs text-slate-400">
                <div className="font-bold text-slate-200 flex items-center gap-1.5">
                  <Network className="w-4 h-4 text-cyan-400" />
                  3-Layer Subsystem Knowledge Graph Ready
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-center">
                  <div className="bg-slate-950 rounded p-2 border border-slate-800">
                    <div className="text-lg font-bold text-cyan-300">{kg.stats.nodeCount}</div>
                    <div className="text-[9px] text-slate-500">KG Nodes</div>
                  </div>
                  <div className="bg-slate-950 rounded p-2 border border-slate-800">
                    <div className="text-lg font-bold text-purple-300">{kg.stats.edgeCount}</div>
                    <div className="text-[9px] text-slate-500">Triples</div>
                  </div>
                  <div className="bg-slate-950 rounded p-2 border border-slate-800">
                    <div className="text-lg font-bold text-amber-300">{kg.stats.controlLoopCount}</div>
                    <div className="text-[9px] text-slate-500">Control Loops</div>
                  </div>
                </div>
                <p className="text-[11px] leading-relaxed pt-1">
                  Click any quick prompt above or type a plain-English engineering question below (e.g.{' '}
                  <span className="font-mono text-cyan-300">&quot;What feeds {kg.equipment[0]?.tag ?? 'C-102'}?&quot;</span> or{' '}
                  <span className="font-mono text-amber-300">&quot;What happens if {kg.equipment[kg.equipment.length - 1]?.tag ?? 'K-601'} trips?&quot;</span>).
                </p>
              </div>
            ) : (
              history.map((item) => (
                <div
                  key={item.id}
                  onClick={() => {
                    setActiveHighlightEq(new Set(item.result.highlightEquipmentIds));
                    setActiveHighlightStreams(new Set(item.result.highlightStreamIds));
                  }}
                  className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 space-y-2 cursor-pointer hover:border-purple-500/40 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-semibold text-cyan-300">&gt; {item.question}</div>
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-purple-950 border border-purple-500/40 text-purple-300 shrink-0">
                      {item.result.intent}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-100">{item.result.title}</div>
                  <div className="text-[11px] text-slate-300 whitespace-pre-line leading-relaxed font-sans">
                    {item.result.answerMarkdown.replace(/\*\*/g, '')}
                  </div>
                  {item.result.matchedTriples.length > 0 && (
                    <div className="pt-1 border-t border-slate-800/80 flex items-center justify-between text-[10px] font-mono text-slate-500">
                      <span>
                        Highlighted: {item.result.highlightEquipmentIds.length} unit(s), {item.result.highlightStreamIds.length} line(s)
                      </span>
                      <span className="text-purple-400">{item.result.matchedTriples.length} KG triples</span>
                    </div>
                  )}
                  {item.result.followUps.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {item.result.followUps.map((fu) => (
                        <button
                          key={fu}
                          onClick={(e) => {
                            e.stopPropagation();
                            runQuery(fu);
                          }}
                          className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-950 hover:bg-slate-800 border border-slate-800 text-cyan-300"
                        >
                          ↳ {fu}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Query Input Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runQuery(inputText);
            }}
            className="p-2.5 border-t border-slate-800 bg-slate-900/95 flex items-center gap-2"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={`Ask PID-AI about ${kg.subsystemId} (flow, loops, trip RCA, HAZOP)...`}
              className="flex-1 bg-slate-950 border border-slate-700 focus:border-purple-400 rounded-lg px-3 py-1.5 text-xs text-slate-100 focus:outline-none"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold flex items-center gap-1"
            >
              <Send className="w-3.5 h-3.5" /> Ask
            </button>
          </form>
        </div>
      </div>

      {/* Safety Case Banner */}
      {activeCase.category === 'safety' && (
        <div className="px-4 py-1 bg-red-950/80 border-t border-red-800/80 text-red-200 text-xs flex items-center gap-2">
          <ShieldAlert className="w-3.5 h-3.5 text-red-400 shrink-0" />
          <span className="font-semibold">{activeCase.label} active:</span>
          <span>Ask PID-AI &quot;What happens if {kg.equipment[kg.equipment.length - 1]?.tag ?? 'main unit'} trips?&quot; to trace relief &amp; SIL interlocks.</span>
        </div>
      )}
    </div>
  );
};
