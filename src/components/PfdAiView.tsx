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
  buildPfdClaudeContext,
  buildSubsystemPfdGraph,
  exportPfdGraphCypher,
  exportPfdGraphJSON,
  getSuggestedPfdPrompts,
  PfdAiQueryResult,
  PfdKgLayer,
  queryPfdKnowledgeGraph,
} from '../engine/pfdKnowledgeGraph';
import { EquipmentNode, SolvedPlantModel } from '../engine/types';
import {
  Check,
  Copy,
  Database,
  Download,
  FileJson,
  Flame,
  Maximize2,
  Network,
  Send,
  Sparkles,
  Workflow,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface PfdAiViewProps {
  model: SolvedPlantModel;
  selectedId: string | null;
  selectedType: 'equipment' | 'stream' | null;
  onSelectEquipment: (id: string) => void;
  onSelectStream: (id: string) => void;
}

interface ChatEntry {
  id: string;
  question: string;
  result: PfdAiQueryResult;
}

function renderPfdSymbol(eq: EquipmentNode, stroke: string, sw: number, fill = '#0f172a') {
  switch (eq.kind) {
    case 'column':
      return (
        <g>
          <rect x={-20} y={-44} width={40} height={88} rx={16} fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={-17} y1={-16} x2={17} y2={-16} stroke={stroke} strokeWidth={0.9} strokeOpacity={0.65} />
          <line x1={-17} y1={16} x2={17} y2={16} stroke={stroke} strokeWidth={0.9} strokeOpacity={0.65} />
        </g>
      );
    case 'reactor':
      return (
        <g>
          <rect x={-22} y={-34} width={44} height={68} rx={16} fill={fill} stroke={stroke} strokeWidth={sw} />
          <line x1={-18} y1={-10} x2={18} y2={-10} stroke={stroke} strokeDasharray="3 2" strokeWidth={1.1} />
          <line x1={-18} y1={10} x2={18} y2={10} stroke={stroke} strokeDasharray="3 2" strokeWidth={1.1} />
        </g>
      );
    case 'exchanger':
      return (
        <g>
          <circle cx={0} cy={0} r={19} fill={fill} stroke={stroke} strokeWidth={sw} />
          <polyline points="-13,-5 -4,5 4,-5 13,5" fill="none" stroke={stroke} strokeWidth={1.5} />
        </g>
      );
    case 'reboiler':
      return (
        <g>
          <rect x={-26} y={-14} width={52} height={28} rx={11} fill={fill} stroke={stroke} strokeWidth={sw} />
          <path d="M -18 4 Q -7 -9 4 4 T 18 4" fill="none" stroke="#f97316" strokeWidth={1.7} />
        </g>
      );
    case 'pump':
      return (
        <g>
          <circle cx={0} cy={0} r={14} fill={fill} stroke={stroke} strokeWidth={sw} />
          <polygon points="-5,-6 9,0 -5,6" fill={stroke} opacity={0.85} />
        </g>
      );
    case 'compressor':
      return <polygon points="-20,-16 20,-9 20,9 -20,16" fill={fill} stroke={stroke} strokeWidth={sw} />;
    case 'blower':
      return (
        <g>
          <circle cx={0} cy={0} r={17} fill={fill} stroke={stroke} strokeWidth={sw} />
          <polygon points="-7,-9 11,-4 11,4 -7,9" fill="none" stroke={stroke} strokeWidth={1.4} />
        </g>
      );
    case 'heatpump':
      return (
        <g>
          <rect x={-28} y={-18} width={56} height={36} rx={6} fill={fill} stroke={stroke} strokeWidth={sw} />
          <circle cx={-10} cy={0} r={7} fill="none" stroke="#c084fc" strokeWidth={1.4} />
          <circle cx={10} cy={0} r={7} fill="none" stroke="#c084fc" strokeWidth={1.4} />
        </g>
      );
    case 'coolingtower':
      return <polygon points="-24,18 -16,-18 16,-18 24,18" fill={fill} stroke={stroke} strokeWidth={sw} />;
    case 'tank':
      return <path d="M -20 18 L -20 -10 L 0 -22 L 20 -10 L 20 18 Z" fill={fill} stroke={stroke} strokeWidth={sw} />;
    default:
      return <rect x={-24} y={-15} width={48} height={30} rx={10} fill={fill} stroke={stroke} strokeWidth={sw} />;
  }
}

export const PfdAiView: React.FC<PfdAiViewProps> = ({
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
  const [leftTab, setLeftTab] = useState<'SUB_PFD' | 'HMB_KG'>('SUB_PFD');
  const [layerFilter, setLayerFilter] = useState<'ALL' | PfdKgLayer>('ALL');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const isPanningRef = useRef(false);
  const panStartRef = useRef({ x: 0, y: 0 });
  const panOriginRef = useRef({ x: 0, y: 0 });

  const [inputText, setInputText] = useState<string>('');
  const [history, setHistory] = useState<ChatEntry[]>([]);
  const [hiEq, setHiEq] = useState<Set<string>>(new Set());
  const [hiStreams, setHiStreams] = useState<Set<string>>(new Set());
  const [copiedCtx, setCopiedCtx] = useState(false);

  useEffect(() => {
    setSubsystemId(model.active.packages[0]?.id ?? 'ALL');
    setHistory([]);
    setHiEq(new Set());
    setHiStreams(new Set());
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
  }, [model.plantId]);

  useEffect(() => {
    setHiEq(new Set());
    setHiStreams(new Set());
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
  }, [subsystemId]);

  const kg = useMemo(() => buildSubsystemPfdGraph(model, subsystemId), [model, subsystemId]);
  const suggestedPrompts = useMemo(() => getSuggestedPfdPrompts(kg), [kg]);
  const nodeMap = useMemo(() => Object.fromEntries(kg.nodes.map((n) => [n.id, n])), [kg.nodes]);

  const runQuery = (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed) return;
    const res = queryPfdKnowledgeGraph(kg, trimmed);
    setHistory((prev) => [{ id: `PQ-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, question: trimmed, result: res }, ...prev]);
    setHiEq(new Set(res.highlightEquipmentIds));
    setHiStreams(new Set(res.highlightStreamIds));
    setInputText('');
  };

  const isFullPlant = subsystemId === 'ALL';
  const viewW = isFullPlant ? FULL_SHEET_W : 960;
  const viewH = isFullPlant ? FULL_SHEET_H : 560;

  // Collision-free layout: uses 1800x980 full-plant solver when ALL, or 960x560 subsystem solver
  const layout = useMemo(() => {
    if (isFullPlant) {
      const full = computeCollisionFreeSchematicLayout(kg.equipment, kg.internalStreams, false);
      return { eqPos: full.eqPos, streamPlacements: full.streamPlacements, inPos: {} as Record<string, { x: number; y: number }>, outPos: {} as Record<string, { x: number; y: number }> };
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
          eqPos[eq.id] = { x: Math.round(215 + nx * 530), y: Math.round(140 + ny * 275) };
        }
      });
    }
    const inPos: Record<string, { x: number; y: number }> = {};
    kg.incomingOPCs.forEach((o, i) => {
      const step = 330 / Math.max(1, kg.incomingOPCs.length);
      inPos[o.id] = { x: 42, y: Math.round(120 + i * step + step / 2) };
    });
    const outPos: Record<string, { x: number; y: number }> = {};
    kg.outgoingOPCs.forEach((o, i) => {
      const step = 330 / Math.max(1, kg.outgoingOPCs.length);
      outPos[o.id] = { x: 918, y: Math.round(120 + i * step + step / 2) };
    });
    return { eqPos, streamPlacements: null, inPos, outPos };
  }, [kg, isFullPlant]);

  const exportSubPfdSVG = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const vp = clone.querySelector('[data-subpfd-vp="true"]');
    if (vp) vp.setAttribute('transform', 'translate(0, 0) scale(1)');
    const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SuperChE_${model.plantCode}_${subsystemId}_Subsystem_PFD.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const hasHighlight = hiEq.size > 0 || hiStreams.size > 0;
  const filteredEdges = layerFilter === 'ALL' ? kg.edges : kg.edges.filter((e) => e.layer === layerFilter);

  return (
    <div className="w-full h-full flex flex-col bg-[#070c18] overflow-hidden">
      {/* ================= TOP SUBSYSTEM PFD-AI TOOLBAR ================= */}
      <div className="px-3 py-2 border-b border-slate-800 bg-slate-900/95 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300 mr-1">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            <span>PFD-AI</span>
          </div>
          {packages.map((pkg) => {
            const active = subsystemId === pkg.id;
            return (
              <button
                key={pkg.id}
                onClick={() => setSubsystemId(pkg.id)}
                className={`px-2 py-1 rounded-md text-[11px] font-mono flex items-center gap-1.5 border transition-colors ${
                  active
                    ? 'bg-cyan-600/25 border-cyan-400 text-white font-bold'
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
                ? 'bg-blue-600/25 border-blue-400 text-blue-200 font-bold'
                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-100'
            }`}
          >
            Full Plant ({model.active.equipment.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex bg-slate-950 border border-slate-800 rounded-md p-0.5 text-[11px]">
            <button
              onClick={() => setLeftTab('SUB_PFD')}
              className={`px-2 py-0.5 rounded flex items-center gap-1 ${
                leftTab === 'SUB_PFD' ? 'bg-cyan-600 text-white font-semibold' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Workflow className="w-3 h-3" /> Subsystem PFD
            </button>
            <button
              onClick={() => setLeftTab('HMB_KG')}
              className={`px-2 py-0.5 rounded flex items-center gap-1 ${
                leftTab === 'HMB_KG' ? 'bg-blue-600 text-white font-semibold' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Network className="w-3 h-3" /> HMB Graph ({kg.stats.edgeCount})
            </button>
          </div>

          <button
            onClick={() => {
              navigator.clipboard?.writeText(buildPfdClaudeContext(kg)).catch(() => {});
              setCopiedCtx(true);
              setTimeout(() => setCopiedCtx(false), 2000);
            }}
            className="px-2 py-1 rounded text-[11px] font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-200 flex items-center gap-1"
          >
            {copiedCtx ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            {copiedCtx ? 'Copied!' : 'Copy LLM KG'}
          </button>

          <button onClick={() => exportPfdGraphJSON(kg)} className="px-2 py-1 rounded text-[11px] font-medium bg-emerald-700 hover:bg-emerald-600 text-white flex items-center gap-1">
            <FileJson className="w-3 h-3" /> KG .JSON
          </button>
          <button onClick={() => exportPfdGraphCypher(kg)} className="px-2 py-1 rounded text-[11px] font-medium bg-amber-700 hover:bg-amber-600 text-white flex items-center gap-1">
            <Database className="w-3 h-3" /> Neo4j
          </button>
          {leftTab === 'SUB_PFD' && (
            <button onClick={exportSubPfdSVG} className="px-2 py-1 rounded text-[11px] font-medium bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1">
              <Download className="w-3 h-3" /> SVG
            </button>
          )}
        </div>
      </div>

      {/* ================= MAIN SPLIT WORKSPACE ================= */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT PANE */}
        <div className="flex-1 min-w-0 flex flex-col border-r border-slate-800 bg-[#060b16] overflow-hidden">
          {/* Live Subsystem HMB Balance Strip */}
          <div className="px-3 py-1.5 bg-slate-950/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-bold text-cyan-300">{kg.subsystemName}</span>
              <span className="text-slate-300">
                Mass In/Out: <strong className="text-emerald-300">{kg.balance.massIn_tph}</strong> /{' '}
                <strong className="text-emerald-300">{kg.balance.massOut_tph} t/h</strong>
              </span>
              <span className="text-amber-300 flex items-center gap-1">
                <Flame className="w-3 h-3" /> Heat: {kg.balance.heating_MW} MW · Cool: {kg.balance.cooling_MW} MW
              </span>
              <span className="text-yellow-300 flex items-center gap-1">
                <Zap className="w-3 h-3" /> Net: {kg.balance.netPower_kW.toLocaleString()} kWe
              </span>
            </div>

            {leftTab === 'SUB_PFD' && (
              <div className="flex items-center gap-1.5">
                <DrawingThemeSelector activeThemeId={theme.id} onChange={setThemeId} />
                {hasHighlight && (
                  <button
                    onClick={() => {
                      setHiEq(new Set());
                      setHiStreams(new Set());
                    }}
                    className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/50 text-amber-300 text-[10px]"
                  >
                    Clear Trace
                  </button>
                )}
                <button onClick={() => setZoom((z) => Math.max(0.4, Math.round((z / 1.2) * 100) / 100))} className="p-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-300">
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-cyan-300 w-10 text-center">{Math.round(zoom * 100)}%</span>
                <button onClick={() => setZoom((z) => Math.min(4, Math.round(z * 1.2 * 100) / 100))} className="p-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-300">
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} className="p-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-400">
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {leftTab === 'SUB_PFD' ? (
            <div className="flex-1 min-h-0 p-1.5 overflow-hidden" style={{ backgroundColor: theme.outerBg }}>
              <svg
                ref={svgRef}
                viewBox={`0 0 ${viewW} ${viewH}`}
                onWheel={(e) => {
                  e.preventDefault();
                  const f = e.deltaY < 0 ? 1.15 : 1 / 1.15;
                  setZoom((z) => Math.max(0.4, Math.min(4, Math.round(z * f * 100) / 100)));
                }}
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
                  <pattern id="subpfd-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                    <path d="M 24 0 L 0 0 0 24" fill="none" stroke={theme.gridColor} strokeWidth="0.6" />
                  </pattern>
                  <marker id="pfd-arr-std" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill={theme.arrowFill} />
                  </marker>
                  <marker id="pfd-arr-hi" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#facc15" />
                  </marker>
                </defs>

                <g data-subpfd-vp="true" transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
                  <rect width={viewW} height={viewH} fill={theme.canvasBg} />
                  <rect width={viewW} height={viewH} fill="url(#subpfd-grid)" stroke={theme.innerBorderColor} strokeWidth={1.2} />
                  <rect
                    x={isFullPlant ? 28 : 130}
                    y={36}
                    width={isFullPlant ? viewW - 56 : 700}
                    height={isFullPlant ? viewH - 76 : 468}
                    rx={10}
                    fill={theme.isLight ? '#000000' : '#0f172a'}
                    fillOpacity={theme.isLight ? 0.03 : 0.32}
                    stroke={kg.subsystemSummary?.color ?? theme.pipeDefault}
                    strokeWidth={1.5}
                    strokeDasharray="8 5"
                  />
                  <text x={isFullPlant ? 42 : 144} y={54} fill={kg.subsystemSummary?.color ?? '#38bdf8'} fontSize={isFullPlant ? 11 : 10} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                    {isFullPlant ? 'FULL-PLANT PFD (LIVE HMB)' : 'SUBSYSTEM PFD (LIVE HMB)'}: {kg.subsystemName.toUpperCase()} [{kg.subsystemId}] · {activeCase.code}
                  </text>

                  {/* Incoming OPCs */}
                  {kg.incomingOPCs.map((opc) => {
                    const p = layout.inPos[opc.id];
                    const dst = layout.eqPos[opc.localEquipmentId];
                    if (!p || !dst) return null;
                    const isHi = hiStreams.has(opc.stream.id);
                    const stroke = isHi ? '#facc15' : '#38bdf8';
                    return (
                      <g key={opc.id} className="cursor-pointer" onClick={() => onSelectStream(opc.stream.id)}>
                        <path
                          d={`M ${p.x + 76} ${p.y} L ${(p.x + 76 + dst.x) / 2} ${p.y} L ${(p.x + 76 + dst.x) / 2} ${dst.y} L ${dst.x - 24} ${dst.y}`}
                          fill="none"
                          stroke={stroke}
                          strokeWidth={isHi ? 3.5 : 2}
                          markerEnd={isHi ? 'url(#pfd-arr-hi)' : 'url(#pfd-arr-std)'}
                        />
                        <polygon
                          points={`${p.x - 28},${p.y - 16} ${p.x + 64},${p.y - 16} ${p.x + 78},${p.y} ${p.x + 64},${p.y + 16} ${p.x - 28},${p.y + 16}`}
                          fill="#0f172a"
                          stroke={isHi ? '#facc15' : '#38bdf8'}
                          strokeWidth={1.4}
                        />
                        <text x={p.x + 20} y={p.y - 3} textAnchor="middle" fill="#7dd3fc" fontSize={7.8} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                          {opc.stream.id} · {opc.stream.massFlow_tph} t/h
                        </text>
                        <text x={p.x + 20} y={p.y + 8} textAnchor="middle" fill="#94a3b8" fontSize={6.8} fontFamily="JetBrains Mono, monospace">
                          {opc.stream.temp_C}°C | {opc.stream.pressure_bara}b
                        </text>
                      </g>
                    );
                  })}

                  {/* Outgoing OPCs */}
                  {kg.outgoingOPCs.map((opc) => {
                    const p = layout.outPos[opc.id];
                    const src = layout.eqPos[opc.localEquipmentId];
                    if (!p || !src) return null;
                    const isHi = hiStreams.has(opc.stream.id);
                    const stroke = isHi ? '#facc15' : '#10b981';
                    return (
                      <g key={opc.id} className="cursor-pointer" onClick={() => onSelectStream(opc.stream.id)}>
                        <path
                          d={`M ${src.x + 24} ${src.y} L ${(src.x + 24 + p.x - 76) / 2} ${src.y} L ${(src.x + 24 + p.x - 76) / 2} ${p.y} L ${p.x - 76} ${p.y}`}
                          fill="none"
                          stroke={stroke}
                          strokeWidth={isHi ? 3.5 : 2}
                          markerEnd={isHi ? 'url(#pfd-arr-hi)' : 'url(#pfd-arr-std)'}
                        />
                        <polygon
                          points={`${p.x - 76},${p.y - 16} ${p.x + 18},${p.y - 16} ${p.x + 32},${p.y} ${p.x + 18},${p.y + 16} ${p.x - 76},${p.y + 16}`}
                          fill="#0f172a"
                          stroke={isHi ? '#facc15' : '#10b981'}
                          strokeWidth={1.4}
                        />
                        <text x={p.x - 26} y={p.y - 3} textAnchor="middle" fill="#6ee7b7" fontSize={7.8} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                          {opc.stream.id} · {opc.stream.massFlow_tph} t/h
                        </text>
                        <text x={p.x - 26} y={p.y + 8} textAnchor="middle" fill="#94a3b8" fontSize={6.8} fontFamily="JetBrains Mono, monospace">
                          {opc.stream.temp_C}°C | {opc.stream.pressure_bara}b
                        </text>
                      </g>
                    );
                  })}

                  {/* Internal Streams with Compact Collision-Free HMB Callout Flags */}
                  {kg.internalStreams.map((s) => {
                    const a = layout.eqPos[s.fromId];
                    const b = layout.eqPos[s.toId];
                    if (!a || !b) return null;
                    const pl = layout.streamPlacements?.[s.id];
                    const isHi = hiStreams.has(s.id);
                    const isSel = selectedType === 'stream' && selectedId === s.id;
                    const dim = hasHighlight && !isHi;
                    const mx = pl ? pl.x : (a.x + b.x) / 2;
                    const my = pl ? pl.y : (a.y + b.y) / 2;
                    const pathD = pl
                      ? pl.pathD
                      : Math.abs(a.y - b.y) < 20
                      ? `M ${a.x} ${a.y} L ${b.x} ${b.y}`
                      : `M ${a.x} ${a.y} L ${(a.x + b.x) / 2} ${a.y} L ${(a.x + b.x) / 2} ${b.y} L ${b.x} ${b.y}`;
                    const stroke = isHi || isSel ? theme.selectedStroke : theme.pipeDefault;
                    return (
                      <g key={s.id} opacity={dim ? 0.22 : 1} className="cursor-pointer" onClick={(e) => { e.stopPropagation(); onSelectStream(s.id); }}>
                        <path d={pathD} fill="none" stroke="transparent" strokeWidth={12} />
                        <path d={pathD} fill="none" stroke={stroke} strokeWidth={isHi || isSel ? 3 : 1.8} markerEnd={isHi ? 'url(#pfd-arr-hi)' : 'url(#pfd-arr-std)'} />
                        {pl && Math.hypot(pl.x - pl.valveX, pl.y - pl.valveY) > 18 && (
                          <line x1={pl.valveX} y1={pl.valveY} x2={pl.x} y2={pl.y} stroke={stroke} strokeOpacity={0.35} strokeWidth={0.8} strokeDasharray="2 2" />
                        )}
                        <g transform={`translate(${mx}, ${my})`}>
                          <rect x={-32} y={-9.5} width={64} height={19} rx={2.5} fill={theme.pillBg} fillOpacity={0.94} stroke={stroke} strokeWidth={0.85} />
                          <text y={-1.2} textAnchor="middle" fill={theme.tagColor} fontSize={6.5} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                            {s.id} · {s.massFlow_tph}t/h
                          </text>
                          <text y={6.5} textAnchor="middle" fill={theme.subTextColor} fontSize={5.8} fontFamily="JetBrains Mono, monospace">
                            {s.temp_C}°C | {s.pressure_bara}b
                          </text>
                        </g>
                      </g>
                    );
                  })}

                  {/* Equipment Nodes with Compact Symbols, Tags & Duty Badges */}
                  {kg.equipment.map((eq) => {
                    const pos = layout.eqPos[eq.id];
                    if (!pos) return null;
                    const isHi = hiEq.has(eq.id);
                    const isSel = selectedType === 'equipment' && selectedId === eq.id;
                    const dim = hasHighlight && !isHi;
                    const stroke = isHi || isSel ? theme.selectedStroke : getPackageColor(model, eq.subPackage);
                    const symScale = isFullPlant ? 0.74 : 0.85;
                    const tagY = eq.kind === 'column' ? 40 : eq.kind === 'reactor' ? 32 : 24;
                    const dutyY = eq.kind === 'column' ? -42 : eq.kind === 'reactor' ? -34 : -24;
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
                        {isHi && <circle r={32} fill="#facc15" fillOpacity={0.1} stroke={theme.selectedStroke} strokeWidth={1.4} strokeDasharray="4 3" />}
                        <g transform={`scale(${symScale})`}>{renderPfdSymbol(eq, stroke, isHi || isSel ? 2.6 : 1.8, theme.equipFill)}</g>
                        <rect x={-44} y={tagY - 9} width={88} height={19} rx={2.5} fill={theme.pillBg} fillOpacity={0.93} />
                        <text y={tagY} textAnchor="middle" fill={isHi || isSel ? theme.selectedStroke : theme.tagColor} fontSize={8.2} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                          {eq.tag}
                        </text>
                        <text y={tagY + 8} textAnchor="middle" fill={theme.subTextColor} fontSize={6.2}>
                          {eq.name.length > 20 ? eq.name.slice(0, 19) + '…' : eq.name}
                        </text>
                        {(Math.abs(eq.duty_MW) >= 0.01 || Math.abs(eq.power_kW) >= 1) && (
                          <g transform={`translate(0, ${dutyY})`}>
                            <rect x={-29} y={-6.5} width={58} height={12} rx={2.5} fill={theme.dutyFill} fillOpacity={0.94} stroke={theme.dutyStroke} strokeWidth={0.8} />
                            <text y={1.8} textAnchor="middle" fill={theme.dutyText} fontSize={6.2} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                              {Math.abs(eq.duty_MW) >= 0.01 ? `${Math.abs(eq.duty_MW).toFixed(2)} MWth` : `${Math.round(Math.abs(eq.power_kW))} kWe`}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}

                  <g transform={`translate(20, ${viewH - 18})`}>
                    <text fill="#64748b" fontSize={8.5} fontFamily="JetBrains Mono, monospace">
                      SUPERCHE PFD-AI ({viewW}×{viewH}) · HMB KNOWLEDGE GRAPH ACTIVE ({kg.stats.nodeCount} NODES / {kg.stats.edgeCount} TRIPLES) · SCROLL TO ZOOM · DRAG TO PAN
                    </text>
                  </g>
                </g>
              </svg>
            </div>
          ) : (
            /* HMB KNOWLEDGE GRAPH & TURNDOWN/TURNUP EXPLORER */
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* 50% / 100% / 120% Sensitivity Table */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-x-auto">
                <div className="px-3 py-2 bg-slate-950 border-b border-slate-800 text-xs font-bold text-cyan-300 font-mono">
                  Layer 3 — Operating Envelope Sensitivity (50% Turndown vs. 100% Nominal vs. 120% Turnup)
                </div>
                <table className="w-full text-xs text-left font-mono">
                  <thead className="bg-slate-950/70 text-slate-400 text-[10px] uppercase border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2">Operating Case</th>
                      <th className="px-3 py-2 text-right">Mass In (t/h)</th>
                      <th className="px-3 py-2 text-right">Mass Out (t/h)</th>
                      <th className="px-3 py-2 text-right text-amber-300">Heating (MWth)</th>
                      <th className="px-3 py-2 text-right text-cyan-300">Cooling (MWth)</th>
                      <th className="px-3 py-2 text-right text-yellow-300">Net Power (kWe)</th>
                      <th className="px-3 py-2 text-right">Max Vel (m/s)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {kg.caseComparison.map((c) => (
                      <tr key={c.caseId} className="hover:bg-slate-800/40">
                        <td className="px-3 py-1.5 font-bold text-slate-100">{c.label}</td>
                        <td className="px-3 py-1.5 text-right text-emerald-300">{c.massIn_tph}</td>
                        <td className="px-3 py-1.5 text-right text-emerald-300">{c.massOut_tph}</td>
                        <td className="px-3 py-1.5 text-right text-amber-300">{c.heating_MW}</td>
                        <td className="px-3 py-1.5 text-right text-cyan-300">{c.cooling_MW}</td>
                        <td className="px-3 py-1.5 text-right text-yellow-300">{c.power_kW.toLocaleString()}</td>
                        <td className="px-3 py-1.5 text-right text-slate-300">{c.maxVel_ms}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Triples Filter + Table */}
              <div className="flex items-center gap-1.5 text-xs font-mono">
                {(['ALL', 'MASS_FLOW', 'ENERGY_DUTY'] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setLayerFilter(f)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] ${
                      layerFilter === f ? 'bg-cyan-600 border-cyan-400 text-white font-bold' : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-x-auto">
                <table className="w-full text-xs text-left font-mono">
                  <thead className="bg-slate-950/70 text-slate-400 text-[10px] uppercase border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2">Layer</th>
                      <th className="px-3 py-2">Subject</th>
                      <th className="px-3 py-2">Predicate</th>
                      <th className="px-3 py-2">Object</th>
                      <th className="px-3 py-2">HMB Engineering Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {filteredEdges.map((e) => (
                      <tr key={e.id} className="hover:bg-slate-800/40">
                        <td className="px-3 py-1.5 text-[10px] text-slate-400">{e.layer}</td>
                        <td className="px-3 py-1.5 text-cyan-300 font-bold">{nodeMap[e.source]?.tag ?? e.source}</td>
                        <td className="px-3 py-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-cyan-950/70 border border-cyan-500/40 text-cyan-200 text-[10px]">{e.relation}</span>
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

        {/* RIGHT PANE: PFD-AI HMB REASONING ASSISTANT */}
        <div className="w-[410px] xl:w-[460px] shrink-0 flex flex-col bg-[#0a1020] overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-slate-800 bg-slate-900/90">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                <Sparkles className="w-4 h-4 text-cyan-400" />
                <span>PFD-AI Process &amp; HMB Assistant</span>
              </div>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/40 text-cyan-300">
                pfd-to-kg
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              Query <span className="font-mono text-cyan-300">{kg.subsystemId}</span> mass/energy balance, thermal &amp; power hotspots, 50%/120% sensitivity, and bottlenecks.
            </p>
          </div>

          <div className="px-3 py-2 border-b border-slate-800/80 bg-slate-950/60 flex flex-wrap gap-1.5">
            {suggestedPrompts.map((p) => (
              <button
                key={p}
                onClick={() => runQuery(p)}
                className="text-left text-[10px] font-mono px-2 py-1 rounded-md bg-slate-900 hover:bg-cyan-950/60 border border-slate-700/80 hover:border-cyan-500/60 text-slate-300 hover:text-cyan-200 transition-colors"
              >
                {p}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {history.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2 text-xs text-slate-400">
                <div className="font-bold text-slate-200 flex items-center gap-1.5">
                  <Workflow className="w-4 h-4 text-cyan-400" />
                  Subsystem HMB Knowledge Graph Ready
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-center">
                  <div className="bg-slate-950 rounded p-2 border border-slate-800">
                    <div className="text-lg font-bold text-emerald-300">{kg.balance.massIn_tph}</div>
                    <div className="text-[9px] text-slate-500">Mass In (t/h)</div>
                  </div>
                  <div className="bg-slate-950 rounded p-2 border border-slate-800">
                    <div className="text-lg font-bold text-amber-300">{kg.balance.heating_MW}</div>
                    <div className="text-[9px] text-slate-500">Heat (MWth)</div>
                  </div>
                  <div className="bg-slate-950 rounded p-2 border border-slate-800">
                    <div className="text-lg font-bold text-yellow-300">{kg.balance.netPower_kW}</div>
                    <div className="text-[9px] text-slate-500">Power (kWe)</div>
                  </div>
                </div>
                <p className="text-[11px] leading-relaxed pt-1">
                  Click any quick prompt above or ask a plain-English HMB question below.
                </p>
              </div>
            ) : (
              history.map((item) => (
                <div
                  key={item.id}
                  onClick={() => {
                    setHiEq(new Set(item.result.highlightEquipmentIds));
                    setHiStreams(new Set(item.result.highlightStreamIds));
                  }}
                  className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 space-y-2 cursor-pointer hover:border-cyan-500/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-semibold text-cyan-300">&gt; {item.question}</div>
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-cyan-950 border border-cyan-500/40 text-cyan-300 shrink-0">
                      {item.result.intent}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-100">{item.result.title}</div>
                  <div className="text-[11px] text-slate-300 whitespace-pre-line leading-relaxed">
                    {item.result.answerMarkdown.replace(/\*\*/g, '')}
                  </div>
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
              placeholder={`Ask PFD-AI about ${kg.subsystemId} (HMB, duty, 50%/120%, bottlenecks)...`}
              className="flex-1 bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-lg px-3 py-1.5 text-xs text-slate-100 focus:outline-none"
            />
            <button type="submit" className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1">
              <Send className="w-3.5 h-3.5" /> Ask
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
