import React from 'react';
import { getCaseDef, getPackageColor } from '../engine/plantRegistry';
import {
  EquipmentNode,
  EquipmentParamOverride,
  PipeRouteOverride,
  PipeSupportType,
  SolvedPlantModel,
  SubPackageId,
} from '../engine/types';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Compass,
  ExternalLink,
  Gauge,
  GitBranch,
  Move3d,
  Plus,
  RotateCcw,
  Ruler,
  ShieldAlert,
  SlidersHorizontal,
  Wrench,
} from 'lucide-react';

interface ParametricInspectorProps {
  model: SolvedPlantModel;
  selectedId: string | null;
  selectedType: 'equipment' | 'stream' | null;
  routeOverrides: Record<string, PipeRouteOverride>;
  onUpdateOverride: (eqId: string, patch: Partial<EquipmentParamOverride>) => void;
  onUpdateRoute: (streamId: string, patch: Partial<PipeRouteOverride>) => void;
  onResetRoute: (streamId: string) => void;
  onJumpToView: (view: '3D' | 'PFD' | 'PID' | '2D' | 'PACKAGES' | 'HMB' | 'DOCS' | 'COMPUTE' | 'REVISIONS') => void;
  onJumpToDesignCalcs?: (
    eqId: string,
    tag: string,
    kind: EquipmentNode['kind'] | 'stream',
    mode: 'HTML' | 'WORKBENCH'
  ) => void;
}

const MATERIALS = [
  'SS316L',
  'SS316L Clad',
  'SS316L Plate',
  'SS304L',
  'Duplex 2205',
  'LTCS SA-537 Cl.1 (-40°C)',
  'SA-516 Gr.70 CS',
  'FRP Structural',
  'Cast Iron / SS Imp.',
];

export const ParametricInspector: React.FC<ParametricInspectorProps> = ({
  model,
  selectedId,
  selectedType,
  routeOverrides,
  onUpdateOverride,
  onUpdateRoute,
  onResetRoute,
  onJumpToView,
  onJumpToDesignCalcs,
}) => {
  const { equipment, streams } = model.active;

  const eq =
    selectedType === 'equipment'
      ? equipment.find((e) => e.id === selectedId)
      : null;

  const stream =
    selectedType === 'stream'
      ? streams.find((s) => s.id === selectedId)
      : null;

  if (!eq && !stream) {
    return (
      <aside className="w-80 shrink-0 bg-slate-950 border-l border-slate-800 p-5 flex flex-col justify-center items-center text-center">
        <SlidersHorizontal className="w-8 h-8 text-slate-600 mb-3" />
        <div className="text-sm font-semibold text-slate-300">Parametric &amp; Piping CAD Inspector</div>
        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
          Click any equipment unit or pipe run to edit sizing parameters, 3D coordinates, manual pipe routes, supports, thermal expansion U-loops, and ASME B31.3 stress checks.
        </p>
      </aside>
    );
  }

  if (stream) {
    const fromEq = equipment.find((e) => e.id === stream.fromId);
    const toEq = equipment.find((e) => e.id === stream.toId);
    const rov = routeOverrides[stream.id] ?? {};
    const st = stream.stress;

    const addSupport = (type: PipeSupportType) => {
      const existing = rov.extraSupports ?? [];
      const midSeg = Math.max(1, Math.floor(stream.waypoints.length / 2) - 1);
      onUpdateRoute(stream.id, {
        extraSupports: [...existing, { type, segmentIndex: midSeg, t: 0.5 }],
      });
    };

    const barColor = (ratio: number) =>
      ratio > 1.0 ? 'bg-red-500' : ratio > 0.75 ? 'bg-amber-400' : 'bg-emerald-500';

    return (
      <aside className="w-80 shrink-0 bg-slate-950 border-l border-slate-800 flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/80">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
              PIPE CAD · {stream.id}
            </span>
            {stream.tiePointId && (
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                {stream.tiePointId}
              </span>
            )}
          </div>
          <h3 className="text-sm font-bold text-slate-100 mt-1.5">{stream.name}</h3>
          <div className="text-[11px] font-mono text-slate-400 mt-0.5">{stream.lineNumber}</div>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
          {/* ASME B31.3 Piping Stress & WRC-107 Nozzle Check */}
          <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-wider text-rose-400 flex items-center gap-1 font-bold">
                <Gauge className="w-3.5 h-3.5" /> ASME B31.3 / WRC-107 Stress
              </span>
              <span
                className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                  st.status === 'critical'
                    ? 'bg-red-500/20 text-red-300'
                    : st.status === 'warning'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {Math.round(st.governingRatio * 100)}% MAX
              </span>
            </div>

            <div className="space-y-1.5 font-mono text-[10px]">
              {[
                {
                  label: `Sustained S_L (${st.sustainedStress_MPa}/${st.allowableHot_MPa} MPa)`,
                  ratio: st.sustainedRatio,
                },
                {
                  label: `Thermal S_E (${st.expansionStress_MPa}/${st.allowableExpansion_MPa} MPa)`,
                  ratio: st.expansionRatio,
                },
                {
                  label: `WRC-107 Nozzle Load Ratio`,
                  ratio: st.nozzleLoadRatio,
                },
              ].map((m) => (
                <div key={m.label} className="space-y-0.5">
                  <div className="flex justify-between text-slate-300">
                    <span>{m.label}</span>
                    <span className={m.ratio > 1 ? 'text-red-400 font-bold' : 'text-slate-200'}>
                      {Math.round(m.ratio * 100)}%
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-950 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${barColor(m.ratio)}`}
                      style={{ width: `${Math.min(100, m.ratio * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-between text-[10px] font-mono text-slate-400 pt-1 border-t border-slate-800">
              <span>Thermal ΔL: <strong className="text-orange-300">{st.thermalGrowth_mm} mm</strong></span>
              <span>Max Span: <strong className="text-cyan-300">{st.maxSpan_m}/{st.allowableSpan_m} m</strong></span>
            </div>
            <div className="text-[10px] text-slate-400 leading-snug">{st.recommendation}</div>
          </div>

          {/* Interactive Detailed 3D Pipe Routing & Supports Editor */}
          <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-2.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-400 flex items-center gap-1 font-bold">
                <Wrench className="w-3.5 h-3.5" /> 3D Routing &amp; Pipe Supports
              </span>
              <button
                onClick={() => onResetRoute(stream.id)}
                className="text-[10px] text-slate-400 hover:text-slate-200 flex items-center gap-0.5"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            </div>

            {/* Thermal Expansion U-Loop Toggle */}
            <button
              onClick={() => onUpdateRoute(stream.id, { hasExpansionLoop: !stream.hasExpansionLoop })}
              className={`w-full py-1.5 px-2.5 rounded text-[11px] font-mono font-semibold border transition-colors ${
                stream.hasExpansionLoop
                  ? 'bg-purple-600/30 border-purple-500 text-purple-200'
                  : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {stream.hasExpansionLoop ? '✓ Thermal Expansion U-Loop Active' : '+ Insert 3D Thermal Expansion U-Loop'}
            </button>

            {/* Rack Elevation & Lateral Routing Nudges */}
            <div className="grid grid-cols-2 gap-2 font-mono text-[10px]">
              <div>
                <div className="text-slate-500 mb-1">Rack Elev ΔY ({rov.rackElevationOffset_m ?? 0}m)</div>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    onClick={() =>
                      onUpdateRoute(stream.id, {
                        rackElevationOffset_m: Math.round(((rov.rackElevationOffset_m ?? 0) - 0.6) * 10) / 10,
                      })
                    }
                    className="py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200"
                  >
                    −0.6m
                  </button>
                  <button
                    onClick={() =>
                      onUpdateRoute(stream.id, {
                        rackElevationOffset_m: Math.round(((rov.rackElevationOffset_m ?? 0) + 0.6) * 10) / 10,
                      })
                    }
                    className="py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200"
                  >
                    +0.6m
                  </button>
                </div>
              </div>
              <div>
                <div className="text-slate-500 mb-1">Lateral ΔX ({rov.lateralOffset_m ?? 0}m)</div>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    onClick={() =>
                      onUpdateRoute(stream.id, {
                        lateralOffset_m: Math.round(((rov.lateralOffset_m ?? 0) - 1.2) * 10) / 10,
                      })
                    }
                    className="py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200"
                  >
                    −1.2m
                  </button>
                  <button
                    onClick={() =>
                      onUpdateRoute(stream.id, {
                        lateralOffset_m: Math.round(((rov.lateralOffset_m ?? 0) + 1.2) * 10) / 10,
                      })
                    }
                    className="py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200"
                  >
                    +1.2m
                  </button>
                </div>
              </div>
            </div>

            {/* Add Pipe Supports */}
            <div className="space-y-1">
              <div className="text-[10px] font-mono text-slate-500 flex justify-between">
                <span>Pipe Supports ({stream.supports.length} installed)</span>
                <span>Add to 3D Run:</span>
              </div>
              <div className="grid grid-cols-4 gap-1 font-mono text-[10px]">
                {(['SPRING', 'GUIDE', 'SHOE', 'ANCHOR'] as PipeSupportType[]).map((t) => (
                  <button
                    key={t}
                    onClick={() => addSupport(t)}
                    className="py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center gap-0.5"
                  >
                    <Plus className="w-2.5 h-2.5" />
                    {t.slice(0, 4)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Hydraulics & Spec */}
          <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-2.5 space-y-1.5 font-mono text-[11px]">
            <div className="flex justify-between">
              <span className="text-slate-500">Route:</span>
              <span className="text-slate-200 font-bold">
                {fromEq?.tag} → {toEq?.tag}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">NPS / Spec:</span>
              <span className="text-cyan-300 font-bold">
                {stream.nominalSize_in}&quot; · {stream.pipeSpec}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">3D Len / Elbows:</span>
              <span className="text-amber-300 font-bold">
                {stream.length_m} m ({stream.elbowCount} bends)
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Flow / Vel / ΔP:</span>
              <span className="text-slate-100">
                {stream.massFlow_tph} t/h · {stream.velocity_ms} m/s · {stream.pressureDrop_bar}b
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Op T / P / Insul:</span>
              <span className="text-orange-300">
                {stream.temp_C}°C · {stream.pressure_bara}b · {stream.insulation_mm}mm
              </span>
            </div>
          </div>

          {/* Quick Jump */}
          <div className="space-y-1.5">
            <button
              onClick={() => onJumpToView('2D')}
              className="w-full py-1.5 px-3 rounded bg-blue-600 hover:bg-blue-500 text-white font-medium flex items-center justify-center gap-1.5"
            >
              <Ruler className="w-3.5 h-3.5" /> Open 2D Piping Isometric &amp; BOM
            </button>
            <button
              onClick={() => onJumpToView('3D')}
              className="w-full py-1.5 px-3 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium flex items-center justify-center gap-1.5"
            >
              <Compass className="w-3.5 h-3.5" /> Inspect Pipe in 3D CAD
            </button>
            {onJumpToDesignCalcs && (
              <button
                onClick={() => onJumpToDesignCalcs(stream.id, stream.lineNumber, 'stream', 'HTML')}
                className="w-full py-1.5 px-3 rounded bg-purple-950/50 hover:bg-purple-900/60 border border-purple-500/40 text-purple-200 font-medium flex items-center justify-center gap-1.5 transition-colors"
                title="Open Section 4 Piping Hydraulics in design-calcs.md"
              >
                <Calculator className="w-3.5 h-3.5 text-purple-400" />
                <span>Piping Calcs in design-calcs.md (§4)</span>
                <ExternalLink className="w-3 h-3 text-purple-400" />
              </button>
            )}
          </div>
        </div>
      </aside>
    );
  }

  // Equipment Inspector
  if (!eq) return null;
  const pkgColor = getPackageColor(model, eq.subPackage);
  const govCase = getCaseDef(model, eq.governingCase);
  const pkgIds = model.active.packages.map((p) => p.id);

  const nudgePos = (axis: 'x' | 'y' | 'z', val: number) => {
    onUpdateOverride(eq.id, {
      position: { ...eq.position, [axis]: val },
    });
  };

  return (
    <aside className="w-80 shrink-0 bg-slate-950 border-l border-slate-800 flex flex-col overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/80">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-sm font-bold text-amber-400">{eq.tag}</span>
            <span
              className="text-[10px] font-mono px-1.5 py-0.5 rounded"
              style={{
                backgroundColor: `${pkgColor}25`,
                color: pkgColor,
                border: `1px solid ${pkgColor}66`,
              }}
            >
              {eq.subPackage}
            </span>
          </div>
          <span className="text-[11px] font-mono text-emerald-400 font-semibold">
            ${eq.capex_kUSD}k
          </span>
        </div>
        <h3 className="text-sm font-bold text-slate-100 mt-1">{eq.name}</h3>
        <div className="mt-1.5 text-[10px] text-slate-400 bg-slate-950/70 rounded px-2 py-1 border border-slate-800">
          <span className="font-mono font-bold" style={{ color: govCase.color }}>
            GOVERNING ({govCase.code}):
          </span>{' '}
          {eq.governingReason}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
        {/* Constraint Checks */}
        <div className="space-y-1.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
            Design Constraint Checks ({getCaseDef(model, model.activeCaseId).code})
          </div>
          {eq.checks.map((chk) => (
            <div
              key={chk.id}
              className={`rounded-lg p-2 border ${
                chk.severity === 'critical'
                  ? 'bg-red-950/40 border-red-800/80 text-red-200'
                  : chk.severity === 'warning'
                  ? 'bg-amber-950/35 border-amber-800/70 text-amber-200'
                  : 'bg-emerald-950/25 border-emerald-900/60 text-emerald-200'
              }`}
            >
              <div className="flex items-center justify-between gap-1 font-semibold">
                <span className="flex items-center gap-1">
                  {chk.severity === 'critical' ? (
                    <ShieldAlert className="w-3.5 h-3.5 text-red-400" />
                  ) : chk.severity === 'warning' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                  {chk.label}
                </span>
                <span className="font-mono text-[11px]">{chk.value}</span>
              </div>
              <div className="text-[10px] opacity-80 mt-0.5">
                Limit: {chk.limit} — {chk.detail}
              </div>
            </div>
          ))}
        </div>

        {/* 3D Coordinates */}
        <div className="space-y-2 rounded-lg bg-slate-900/60 border border-slate-800 p-2.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-cyan-400 flex items-center gap-1">
            <Move3d className="w-3.5 h-3.5" /> 3D Coordinates (Syncs Clashes, 2D &amp; ΔP)
          </div>
          <div className="grid grid-cols-3 gap-1.5 font-mono">
            {(['x', 'y', 'z'] as const).map((axis) => (
              <div key={axis}>
                <label className="text-[10px] text-slate-500 uppercase">
                  {axis === 'x' ? 'East X' : axis === 'y' ? 'Elev Y' : 'North Z'}
                </label>
                <input
                  type="number"
                  step={axis === 'y' ? 0.5 : 1}
                  value={eq.position[axis]}
                  onChange={(e) => nudgePos(axis, parseFloat(e.target.value) || 0)}
                  className="w-full mt-0.5 bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-xs text-slate-100"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Scope & P&ID Config */}
        <div className="space-y-2 rounded-lg bg-slate-900/60 border border-slate-800 p-2.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-amber-400 flex items-center gap-1">
            <GitBranch className="w-3.5 h-3.5" /> Scope &amp; P&amp;ID Configuration
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-slate-500">Sub-Package</label>
              <select
                value={eq.subPackage}
                onChange={(e) =>
                  onUpdateOverride(eq.id, { subPackage: e.target.value as SubPackageId })
                }
                className="w-full mt-0.5 bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[11px] font-mono text-slate-200"
              >
                {pkgIds.map((pid) => (
                  <option key={pid} value={pid}>
                    {pid}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] text-slate-500">Material Spec</label>
              <select
                value={MATERIALS.includes(eq.material) ? eq.material : MATERIALS[0]}
                onChange={(e) => onUpdateOverride(eq.id, { material: e.target.value })}
                className="w-full mt-0.5 bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[11px] font-mono text-slate-200"
              >
                {MATERIALS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={eq.hasBypassValve}
                onChange={(e) => onUpdateOverride(eq.id, { hasBypassValve: e.target.checked })}
                className="accent-amber-500"
              />
              P&amp;ID Bypass Loop
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={eq.insulation}
                onChange={(e) => onUpdateOverride(eq.id, { insulation: e.target.checked })}
                className="accent-blue-500"
              />
              Thermal Insulation
            </label>
          </div>
        </div>

        {/* Sized Parameters */}
        <div className="space-y-1.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
            Component Engineering Parameters
          </div>
          <div className="rounded-lg border border-slate-800 divide-y divide-slate-800/80 bg-slate-900/40 font-mono text-[11px]">
            <div className="px-2.5 py-1.5 flex justify-between">
              <span className="text-slate-400">Design P / T</span>
              <span className="text-slate-100">
                {eq.designPressure_bara} bara / {eq.designTemp_C} °C
              </span>
            </div>
            <div className="px-2.5 py-1.5 flex justify-between">
              <span className="text-slate-400">Operating P / T</span>
              <span className="text-orange-300">
                {eq.operatingPressure_bara} bara / {eq.operatingTemp_C} °C
              </span>
            </div>
            {Object.entries(eq.parameters).map(([k, v]) => (
              <div key={k} className="px-2.5 py-1.5 flex justify-between gap-2">
                <span className="text-slate-400 truncate">{k}</span>
                <span className="text-cyan-300 font-semibold shrink-0">{v}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Associated Sizing Functions (hyperlinked to design-calcs.md & Workbench) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            {onJumpToDesignCalcs ? (
              <button
                type="button"
                onClick={() => onJumpToDesignCalcs(eq.id, eq.tag, eq.kind, 'HTML')}
                className="text-[10px] font-mono uppercase tracking-wider text-purple-400 hover:text-purple-200 flex items-center gap-1 underline decoration-purple-500/50 hover:decoration-purple-300 transition-colors"
                title={`Jump to ${eq.tag} section in design-calcs.md`}
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>Associated Sizing Functions</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </button>
            ) : (
              <div className="text-[10px] font-mono uppercase tracking-wider text-purple-400 flex items-center gap-1">
                <Calculator className="w-3.5 h-3.5" /> Associated Sizing Functions
              </div>
            )}
            {onJumpToDesignCalcs && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onJumpToDesignCalcs(eq.id, eq.tag, eq.kind, 'HTML')}
                  className="px-1.5 py-0.5 rounded bg-purple-500/15 hover:bg-purple-500/30 border border-purple-500/40 text-[9px] font-mono font-bold text-purple-200 transition-colors"
                  title={`Open ${eq.tag} calculation sheet & Python code in design-calcs.md`}
                >
                  design-calcs.md ↗
                </button>
                <button
                  type="button"
                  onClick={() => onJumpToDesignCalcs(eq.id, eq.tag, eq.kind, 'WORKBENCH')}
                  className="px-1.5 py-0.5 rounded bg-cyan-500/15 hover:bg-cyan-500/30 border border-cyan-500/40 text-[9px] font-mono font-bold text-cyan-200 transition-colors"
                  title={`Test parameters for ${eq.tag} in DesignCalcsWorkbench`}
                >
                  Workbench ↗
                </button>
              </div>
            )}
          </div>
          {eq.formulas.map((f) =>
            onJumpToDesignCalcs ? (
              <button
                type="button"
                key={f.name}
                onClick={() => onJumpToDesignCalcs(eq.id, eq.tag, eq.kind, 'HTML')}
                className="w-full text-left group rounded-lg bg-slate-900/80 hover:bg-purple-950/25 border border-slate-800 hover:border-purple-500/60 p-2 space-y-0.5 cursor-pointer transition-all"
                title={`View ${eq.tag} full calculation, reference & Python code in design-calcs.md`}
              >
                <div className="flex items-center justify-between text-[11px] gap-2">
                  <span className="font-semibold text-slate-200 group-hover:text-purple-100">{f.name}</span>
                  <span className="font-mono font-bold text-purple-300">{f.result}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="font-mono text-[10px] text-slate-400 truncate">{f.expression}</div>
                  <span className="text-[9px] font-mono text-purple-400/0 group-hover:text-purple-300 shrink-0 transition-colors">
                    design-calcs.md ↗
                  </span>
                </div>
              </button>
            ) : (
              <div
                key={f.name}
                className="rounded-lg bg-slate-900/80 border border-slate-800 p-2 space-y-0.5"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-200">{f.name}</span>
                  <span className="font-mono font-bold text-purple-300">{f.result}</span>
                </div>
                <div className="font-mono text-[10px] text-slate-400">{f.expression}</div>
              </div>
            )
          )}
        </div>
      </div>
    </aside>
  );
};
