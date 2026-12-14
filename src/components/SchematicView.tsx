import React, { useState } from 'react';
import { getCaseDef, getPackageColor } from '../engine/plantRegistry';
import { EquipmentNode, SolvedPlantModel, StreamEdge, SubPackageId } from '../engine/types';
import { Download, Eye, GitBranch, ShieldAlert } from 'lucide-react';

interface SchematicViewProps {
  mode: 'PFD' | 'PID';
  model: SolvedPlantModel;
  selectedId: string | null;
  selectedType: 'equipment' | 'stream' | null;
  onSelectEquipment: (id: string) => void;
  onSelectStream: (id: string) => void;
  highlightPackage: SubPackageId | null;
}

function getLineStroke(s: StreamEdge, isPID: boolean): string {
  if (!s.activeInCase) return '#475569';
  if (s.isReliefLine) return '#ef4444';
  if (s.status === 'critical') return '#ef4444';
  if (isPID) {
    if (s.phase === 'Steam') return '#fb923c';
    if (s.phase === 'Utility') return '#22d3ee';
    if (s.phase === 'Gas') return '#cbd5e1';
    return '#60a5fa';
  }
  if (s.phase === 'Hydrogen') return '#c084fc';
  if (s.phase === 'Syngas') return '#f59e0b';
  if (s.phase === 'Hydrocarbon') return '#ec4899';
  if (s.phase === 'Steam') return s.id === 'S-15' ? '#c084fc' : '#f97316';
  if (s.phase === 'Utility') return s.id === 'S-16' ? '#a855f7' : '#06b6d4';
  if (s.lineNumber.includes('-RA-')) return '#14b8a6';
  if (s.lineNumber.includes('-LA-')) return '#38bdf8';
  return '#94a3b8';
}

function renderEquipmentSymbol(
  eq: EquipmentNode,
  pkgColor: string,
  isSelected: boolean,
  isPID: boolean,
  isBypassed: boolean
) {
  const stroke = isSelected
    ? '#fbbf24'
    : eq.status === 'critical'
    ? '#ef4444'
    : eq.status === 'warning'
    ? '#f59e0b'
    : isPID
    ? '#e2e8f0'
    : pkgColor;
  const fill = isBypassed ? '#1e293b' : isPID ? '#0f172a' : '#111827';
  const sw = isSelected ? 2.8 : 1.8;

  switch (eq.kind) {
    case 'column':
      return (
        <g>
          <rect x={-22} y={-52} width={44} height={104} rx={20} fill={fill} stroke={stroke} strokeWidth={sw} />
          {/* Structured packing X-boxes */}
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
  const [showCallouts, setShowCallouts] = useState(true);
  const [showInstruments, setShowInstruments] = useState(true);
  const [showPackages, setShowPackages] = useState(true);

  const { equipment, streams, packages } = model.active;
  const eqMap = Object.fromEntries(equipment.map((e) => [e.id, e]));
  const activeCase = getCaseDef(model, model.activeCaseId);

  const exportSVG = () => {
    const svg = document.getElementById('superche-schematic-svg');
    if (!svg) return;
    const blob = new Blob([svg.outerHTML], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SuperChE_${mode}_${model.activeCaseId}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Compute PFD bounding boxes for each package
  const pkgZones = packages
    .map((pkg) => {
      const nodes = equipment.filter((e) => e.subPackage === pkg.id);
      if (nodes.length === 0) return null;
      const minX = Math.min(...nodes.map((n) => n.pfdPos.x)) - 54;
      const maxX = Math.max(...nodes.map((n) => n.pfdPos.x)) + 54;
      const minY = Math.min(...nodes.map((n) => n.pfdPos.y)) - 64;
      const maxY = Math.max(...nodes.map((n) => n.pfdPos.y)) + 48;
      return { pkg, minX, maxX, minY, maxY };
    })
    .filter(Boolean) as {
    pkg: (typeof packages)[number];
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  }[];

  return (
    <div className="relative w-full h-full flex flex-col bg-[#080e1c] overflow-hidden select-none">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-slate-800 bg-slate-900/90">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-100">
            <GitBranch className="w-4 h-4 text-cyan-400" />
            {isPID ? 'Piping & Instrumentation Diagram (P&ID — ISA 5.1)' : 'Process Flow Diagram (PFD — Live HMB)'}
          </div>
          <span
            className="text-[11px] font-mono px-2 py-0.5 rounded border"
            style={{
              color: activeCase.color,
              borderColor: `${activeCase.color}66`,
              backgroundColor: `${activeCase.color}18`,
            }}
          >
            {activeCase.code}: {activeCase.shortLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowPackages((v) => !v)}
            className={`px-2.5 py-1 rounded text-xs font-medium ${
              showPackages ? 'bg-slate-700 text-cyan-300' : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            Package Boundaries
          </button>
          {isPID ? (
            <button
              onClick={() => setShowInstruments((v) => !v)}
              className={`px-2.5 py-1 rounded text-xs font-medium ${
                showInstruments ? 'bg-slate-700 text-emerald-300' : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              ISA Instruments
            </button>
          ) : (
            <button
              onClick={() => setShowCallouts((v) => !v)}
              className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1 ${
                showCallouts ? 'bg-slate-700 text-amber-300' : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              <Eye className="w-3.5 h-3.5" /> Stream Flags
            </button>
          )}
          <button
            onClick={exportSVG}
            className="px-2.5 py-1 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> Export SVG
          </button>
        </div>
      </div>

      {/* Main SVG Schematic Canvas */}
      <div className="flex-1 overflow-auto p-2 flex items-center justify-center">
        <svg
          id="superche-schematic-svg"
          viewBox="0 0 1180 640"
          className="w-full h-full max-w-[1400px] max-h-[820px] rounded-lg border border-slate-800 bg-[#070d19] shadow-2xl"
        >
          <defs>
            <pattern id="pid-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#1e293b" strokeWidth="0.6" />
            </pattern>
            <marker id="arrow-std" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#94a3b8" />
            </marker>
            <marker id="arrow-red" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#ef4444" />
            </marker>
          </defs>

          <rect width="1180" height="640" fill="url(#pid-grid)" />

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
                  <text
                    x={minX + 8}
                    y={minY + 14}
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

          {/* Streams / Pipes */}
          {streams.map((s) => {
            const a = eqMap[s.fromId];
            const b = eqMap[s.toId];
            if (!a || !b) return null;

            const isSelected = selectedType === 'stream' && selectedId === s.id;
            const stroke = isSelected ? '#fbbf24' : getLineStroke(s, isPID);
            const midX = (a.pfdPos.x + b.pfdPos.x) / 2;
            const midY = (a.pfdPos.y + b.pfdPos.y) / 2;

            // Clean orthogonal Manhattan routing
            const pathD =
              Math.abs(a.pfdPos.y - b.pfdPos.y) < 25
                ? `M ${a.pfdPos.x} ${a.pfdPos.y} L ${b.pfdPos.x} ${b.pfdPos.y}`
                : `M ${a.pfdPos.x} ${a.pfdPos.y} L ${midX} ${a.pfdPos.y} L ${midX} ${b.pfdPos.y} L ${b.pfdPos.x} ${b.pfdPos.y}`;

            return (
              <g
                key={s.id}
                className="cursor-pointer"
                onClick={() => onSelectStream(s.id)}
                opacity={!s.activeInCase ? 0.3 : 1}
              >
                {/* Wide invisible hit target */}
                <path d={pathD} fill="none" stroke="transparent" strokeWidth={12} />
                <path
                  d={pathD}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={isSelected ? 3.5 : s.isReliefLine && s.activeInCase ? 3 : 2}
                  strokeDasharray={!s.activeInCase ? '5 4' : s.isReliefLine ? '6 3' : undefined}
                  markerEnd={s.isReliefLine ? 'url(#arrow-red)' : 'url(#arrow-std)'}
                />

                {/* P&ID Inline Control Valve Symbol */}
                {isPID && s.controlValveTag && (
                  <g transform={`translate(${midX}, ${midY})`}>
                    <polygon points="-7,-5 0,0 -7,5" fill="#0f172a" stroke={stroke} strokeWidth={1.4} />
                    <polygon points="7,-5 0,0 7,5" fill="#0f172a" stroke={stroke} strokeWidth={1.4} />
                    <line x1={0} y1={0} x2={0} y2={-9} stroke={stroke} strokeWidth={1.3} />
                    <path d="M -6 -9 A 6 6 0 0 1 6 -9 Z" fill="#0f172a" stroke={stroke} strokeWidth={1.3} />
                    <text y={14} textAnchor="middle" fill="#cbd5e1" fontSize={8} fontFamily="JetBrains Mono, monospace">
                      {s.controlValveTag}
                    </text>
                  </g>
                )}

                {/* Battery-Limit Tie-Point Diamond */}
                {s.isTiePoint && s.tiePointId && (
                  <g transform={`translate(${midX}, ${a.pfdPos.y !== b.pfdPos.y ? midY - 16 : midY})`}>
                    <polygon points="0,-9 9,0 0,9 -9,0" fill="#f59e0b" stroke="#fef3c7" strokeWidth={1.2} />
                    <text
                      y={-12}
                      textAnchor="middle"
                      fill="#fcd34d"
                      fontSize={8.5}
                      fontWeight="bold"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {s.tiePointId}
                    </text>
                  </g>
                )}

                {/* PFD Live Data Flag OR P&ID Line Number */}
                {isPID ? (
                  <g transform={`translate(${midX}, ${a.pfdPos.y - 5})`}>
                    <rect x={-46} y={-8} width={92} height={13} rx={2} fill="#0b1120" fillOpacity={0.85} />
                    <text
                      textAnchor="middle"
                      y={1}
                      fill={isSelected ? '#fbbf24' : '#94a3b8'}
                      fontSize={7.8}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {s.lineNumber}
                    </text>
                  </g>
                ) : (
                  showCallouts && (
                    <g transform={`translate(${midX}, ${midY})`}>
                      <rect
                        x={-34}
                        y={-15}
                        width={68}
                        height={24}
                        rx={3}
                        fill="#0f172a"
                        stroke={isSelected ? '#fbbf24' : stroke}
                        strokeWidth={1}
                      />
                      <text
                        y={-4}
                        textAnchor="middle"
                        fill="#f8fafc"
                        fontSize={8.2}
                        fontWeight="bold"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {s.id} · {s.massFlow_tph} t/h
                      </text>
                      <text
                        y={6}
                        textAnchor="middle"
                        fill="#94a3b8"
                        fontSize={7.4}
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

          {/* Plant-Aware Feed & Export Boundary Callouts */}
          <g transform="translate(14, 210)">
            <text fill="#94a3b8" fontSize={9.5} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
              {model.plantId === 'NANO_CU' ? 'CUCL2 + NABH4 IN' : model.plantId === 'BIOGAS_SAF' ? 'RAW BIOGAS IN' : model.plantId === 'DAC_TSA' ? 'AMBIENT AIR IN' : 'FLUE GAS IN'}
            </text>
            <text y={12} fill="#64748b" fontSize={8.5} fontFamily="JetBrains Mono, monospace">
              {model.feedLabel}
            </text>
          </g>
          {model.plantId === 'AMINE_CO2CCS' && (
            <g transform="translate(310, 128)">
              <line x1={0} y1={54} x2={0} y2={12} stroke="#94a3b8" strokeWidth={2} markerEnd="url(#arrow-std)" />
              <text x={8} y={24} fill="#38bdf8" fontSize={9} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                TREATED GAS TO STACK
              </text>
            </g>
          )}
          <g transform="translate(1055, 172)">
            <text x={0} y={0} fill="#f472b6" fontSize={9} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
              {model.plantId === 'NANO_CU'
                ? 'NANO-CU PRODUCT'
                : model.plantId === 'BIOGAS_SAF'
                ? 'ASTM D7566 SAF'
                : model.basis.co2ExportMode === 'PIPELINE_150BAR'
                ? `PIPELINE ${model.basis.pipelineExportP_bara}b`
                : 'LIQUID CO₂ -28°C'}
            </text>
            <text x={0} y={12} fill="#a7f3d0" fontSize={8.2} fontFamily="JetBrains Mono, monospace">
              {model.productLabel}
            </text>
          </g>

          {/* Equipment Nodes */}
          {equipment.map((eq) => {
            const isSelected = selectedType === 'equipment' && selectedId === eq.id;
            const isBypassed =
              (eq.id === 'HP-301' && (model.plantId === 'DAC_TSA' ? !(model.basis.dacHeatPumpEnabled ?? true) : !model.basis.heatPumpEnabled)) ||
              (eq.id === 'EL-601' && !model.basis.greenH2BoostEnabled);
            const isDimmed = highlightPackage !== null && eq.subPackage !== highlightPackage;
            const pkgCol = getPackageColor(model, eq.subPackage);
            return (
              <g
                key={eq.id}
                transform={`translate(${eq.pfdPos.x}, ${eq.pfdPos.y})`}
                className="cursor-pointer"
                opacity={isDimmed ? 0.25 : 1}
                onClick={() => onSelectEquipment(eq.id)}
              >
                {renderEquipmentSymbol(eq, pkgCol, isSelected, isPID, isBypassed)}

                {/* Tag Label */}
                <text
                  y={eq.kind === 'column' ? 66 : 34}
                  textAnchor="middle"
                  fill={isSelected ? '#fbbf24' : '#f8fafc'}
                  fontSize={10.5}
                  fontWeight="bold"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {eq.tag}
                </text>
                <text
                  y={eq.kind === 'column' ? 77 : 44}
                  textAnchor="middle"
                  fill="#94a3b8"
                  fontSize={8.2}
                >
                  {eq.name.length > 22 ? eq.name.slice(0, 21) + '…' : eq.name}
                </text>

                {/* P&ID ISA-5.1 Instrument Bubbles */}
                {isPID && showInstruments && eq.instruments.slice(0, 2).map((inst, idx) => {
                  const ix = eq.kind === 'column' ? -42 : -36 + idx * 72;
                  const iy = eq.kind === 'column' ? -30 + idx * 28 : -34;
                  return (
                    <g key={inst}>
                      <line x1={0} y1={0} x2={ix} y2={iy} stroke="#475569" strokeDasharray="3 2" strokeWidth={0.9} />
                      <circle cx={ix} cy={iy} r={11.5} fill="#0f172a" stroke="#38bdf8" strokeWidth={1.1} />
                      <line x1={ix - 11} y1={iy} x2={ix + 11} y2={iy} stroke="#38bdf8" strokeWidth={0.7} />
                      <text x={ix} y={iy - 2} textAnchor="middle" fill="#e0f2fe" fontSize={6.8} fontFamily="JetBrains Mono, monospace">
                        {inst.split('-')[0]}
                      </text>
                      <text x={ix} y={iy + 7.5} textAnchor="middle" fill="#7dd3fc" fontSize={6.5} fontFamily="JetBrains Mono, monospace">
                        {inst.split('-')[1] ?? ''}
                      </text>
                    </g>
                  );
                })}

                {/* P&ID Bypass Loop Indicator if user enabled bypass */}
                {isPID && eq.hasBypassValve && (
                  <g transform="translate(0, -26)">
                    <path d="M -22 6 L -22 -6 L 22 -6 L 22 6" fill="none" stroke="#eab308" strokeWidth={1.2} strokeDasharray="3 2" />
                    <text y={-9} textAnchor="middle" fill="#facc15" fontSize={7} fontFamily="JetBrains Mono, monospace">
                      BYPASS
                    </text>
                  </g>
                )}

                {/* Critical Alert Badge */}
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

          {/* Bottom Engineering Legend Strip inside SVG */}
          <g transform="translate(14, 616)">
            <text fill="#64748b" fontSize={9.5} fontFamily="JetBrains Mono, monospace">
              SUPERCHE SSOT SCHEMATIC · {mode} VIEW · CLICK ANY EQUIPMENT OR STREAM TO EDIT PARAMETERS & SYNC TO 3D · ACTIVE CASE: {activeCase.label.toUpperCase()}
            </text>
          </g>
        </svg>
      </div>

      {/* Safety Banner if a Safety Case is active */}
      {activeCase.category === 'safety' && (
        <div className="px-4 py-1.5 bg-red-950/80 border-t border-red-800/80 text-red-200 text-xs flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
          <span className="font-semibold">{activeCase.label}:</span>
          <span>
            {model.plantId === 'NANO_CU' ? 'PSV-201' : model.plantId === 'DAC_TSA' ? 'PSV-401' : model.plantId === 'BIOGAS_SAF' ? 'PSV-301' : 'PSV-103'} relieving {model.active.kpis.psvReliefLoad_tph} t/h through API 526 Orifice &quot;{model.active.kpis.psvOrificeLetter}&quot;. All highlighted red tags indicate active overpressure / thermal interlocks.
          </span>
        </div>
      )}
    </div>
  );
};
