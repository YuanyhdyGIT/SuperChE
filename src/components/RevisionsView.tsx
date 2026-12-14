import React, { useMemo, useState } from 'react';
import { solvePlant } from '../engine/plantRegistry';
import { EngineeringBranch, MaturityGate, OperatingCaseId, PlantId } from '../engine/types';
import {
  ArrowRight,
  CheckCircle2,
  GitBranch,
  GitCompare,
  Plus,
  ShieldCheck,
} from 'lucide-react';

interface RevisionsViewProps {
  plantId: PlantId;
  branches: EngineeringBranch[];
  activeBranchId: string;
  activeCaseId: OperatingCaseId;
  onCheckoutBranch: (branchId: string) => void;
  onCreateBranch: (name: string, description: string) => void;
  onPromoteGate: (branchId: string, nextGate: MaturityGate) => void;
  onCommitCurrent: () => void;
}

const GATES: MaturityGate[] = ['WIP', 'IFR', 'IFA', 'IFC'];

const GATE_COLORS: Record<MaturityGate, string> = {
  WIP: 'bg-slate-800 text-slate-300 border-slate-700',
  IFR: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  IFA: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  IFC: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
};

export const RevisionsView: React.FC<RevisionsViewProps> = ({
  plantId,
  branches,
  activeBranchId,
  activeCaseId,
  onCheckoutBranch,
  onCreateBranch,
  onPromoteGate,
  onCommitCurrent,
}) => {
  const [compareAId, setCompareAId] = useState<string>(branches[0]?.id ?? '');
  const [compareBId, setCompareBId] = useState<string>(branches[1]?.id ?? branches[0]?.id ?? '');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');

  const branchA = branches.find((b) => b.id === compareAId) ?? branches[0];
  const branchB = branches.find((b) => b.id === compareBId) ?? branches[1] ?? branches[0];
  const isSaf = plantId === 'BIOGAS_SAF';
  const isDac = plantId === 'DAC_TSA';
  const isNanoCu = plantId === 'NANO_CU';

  const solvedA = useMemo(
    () =>
      solvePlant(
        plantId,
        branchA.basis,
        activeCaseId,
        branchA.overrides,
        branchA.vendorSelections,
        branchA.routeOverrides
      ),
    [plantId, branchA, activeCaseId]
  );

  const solvedB = useMemo(
    () =>
      solvePlant(
        plantId,
        branchB.basis,
        activeCaseId,
        branchB.overrides,
        branchB.vendorSelections,
        branchB.routeOverrides
      ),
    [plantId, branchB, activeCaseId]
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onCreateBranch(newName.trim(), newDesc.trim() || 'Custom engineering design option.');
    setNewName('');
    setNewDesc('');
  };

  const kA = solvedA.active.kpis;
  const kB = solvedB.active.kpis;

  const fmtDelta = (a: number, b: number, unit: string, invertGood = true) => {
    const d = Math.round((b - a) * 100) / 100;
    if (Math.abs(d) < 0.005) return <span className="text-slate-500">0 {unit}</span>;
    const isGood = invertGood ? d < 0 : d > 0;
    return (
      <span className={isGood ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
        {d > 0 ? `+${d}` : d} {unit}
      </span>
    );
  };

  // Compute equipment & tie-point diffs
  const eqDiffs = solvedB.active.equipment.map((eqB) => {
    const eqA = solvedA.active.equipment.find((e) => e.id === eqB.id);
    const tagChanged = eqA && eqA.tag !== eqB.tag;
    const capexDelta = eqA ? eqB.capex_kUSD - eqA.capex_kUSD : eqB.capex_kUSD;
    const powerDelta = eqA ? Math.round(eqB.power_kW - eqA.power_kW) : Math.round(eqB.power_kW);
    const kindChanged = eqA && eqA.kind !== eqB.kind;
    const changed = !eqA || tagChanged || kindChanged || Math.abs(capexDelta) >= 10 || Math.abs(powerDelta) >= 10;
    return { eqA, eqB, tagChanged, kindChanged, capexDelta, powerDelta, changed };
  }).filter((d) => d.changed);

  return (
    <div className="w-full h-full overflow-y-auto bg-[#080d1a] p-5 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
            <GitBranch className="w-5 h-5 text-purple-400" />
            Engineering Revisions, Design Option Branching &amp; Redline Diff
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Git-style design options with EPC maturity gates (WIP → IFR → IFA → IFC) and instant CAPEX, HMB, Equipment, and Tie-Point redline comparison.
          </p>
        </div>

        <button
          onClick={onCommitCurrent}
          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow"
        >
          <ShieldCheck className="w-4 h-4" /> Save Current Edits to Active Branch
        </button>
      </div>

      {/* Branches Grid + Create New Branch */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {branches.map((b) => {
          const isActive = b.id === activeBranchId;
          const nextGateIdx = GATES.indexOf(b.gate) + 1;
          const nextGate = nextGateIdx < GATES.length ? GATES[nextGateIdx] : null;
          return (
            <div
              key={b.id}
              className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-all ${
                isActive
                  ? 'bg-slate-900 border-blue-500 shadow-lg shadow-blue-950/40'
                  : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <GitBranch className="w-4 h-4 text-purple-400 shrink-0" />
                    <span className="font-mono text-xs font-bold text-slate-100 truncate">
                      {b.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono text-[10px] text-slate-400">{b.revCode}</span>
                    <span className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border ${GATE_COLORS[b.gate]}`}>
                      {b.gate}
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">{b.description}</p>
                <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-mono">
                  {isNanoCu ? (
                    <>
                      <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-pink-300">
                        {(b.basis.nanoCuProductMode ?? 'ORGANIC_INK') === 'DRY_POWDER' ? 'Dry Powder (94% Cu)' : 'Organic Ink (-5°C)'}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-amber-300">
                        {b.basis.nanoCuReactionTemp_C ?? 40}°C Rxn · {b.basis.nanoCuQuenchTemp_C ?? -10}°C Quench
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-orange-300">
                        {b.basis.nanoCuTarget_kgd ?? 100} kg/d Cu NP
                      </span>
                    </>
                  ) : isDac ? (
                    <>
                      <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-pink-300">
                        {b.basis.co2ExportMode === 'PIPELINE_150BAR' ? `Pipeline ${b.basis.pipelineExportP_bara}b` : 'Liquefaction -28°C'}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-purple-300">
                        HP-301: {(b.basis.dacHeatPumpEnabled ?? true) ? 'ON (COP 2.8)' : 'OFF'}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-sky-300">
                        {b.basis.dacTarget_tpd ?? 100} TPD · {b.basis.ambientCO2_ppm ?? 450} ppm Air
                      </span>
                    </>
                  ) : isSaf ? (
                    <>
                      <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-pink-300">
                        {(b.basis.safProductMode ?? 'MAX_SAF') === 'MAX_SAF' ? 'Max SAF (72%)' : 'SAF + Diesel'}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-purple-300">
                        Green H₂: {b.basis.greenH2BoostEnabled ? `${b.basis.greenH2Boost_MW} MW` : 'OFF'}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-emerald-300">
                        {(b.basis.biogasFlow_Nm3h ?? 10000).toLocaleString()} Nm³/h
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-pink-300">
                        {b.basis.co2ExportMode === 'PIPELINE_150BAR' ? 'Pipeline 150b' : 'Liquefaction -28°C'}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-purple-300">
                        HP: {b.basis.heatPumpEnabled ? `${b.basis.heatPumpShare_pct}%` : 'OFF'}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-cyan-300">
                        {b.basis.flueGasFlow_tph} t/h FG
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
                {isActive ? (
                  <span className="text-[11px] font-mono font-bold text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> CHECKED OUT
                  </span>
                ) : (
                  <button
                    onClick={() => onCheckoutBranch(b.id)}
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-blue-600 text-slate-200 hover:text-white text-xs font-medium"
                  >
                    Checkout Option
                  </button>
                )}

                {nextGate && (
                  <button
                    onClick={() => onPromoteGate(b.id, nextGate)}
                    className="px-2 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-700 text-[10px] font-mono text-amber-300"
                  >
                    Promote → {nextGate}
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {/* Create New Branch Card */}
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-4 flex flex-col justify-between gap-2.5"
        >
          <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-cyan-400" /> Branch Current Working Design
          </div>
          <input
            type="text"
            placeholder="branch-name (e.g. opt-d-1000tpd-hp50)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-xs font-mono text-slate-100"
          />
          <input
            type="text"
            placeholder="Design intent note..."
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-200"
          />
          <button
            type="submit"
            className="py-1.5 px-3 rounded bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold"
          >
            Create Engineering Branch
          </button>
        </form>
      </div>

      {/* Side-by-Side Redline Comparison Engine */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden shadow-xl">
        <div className="px-4 py-3 border-b border-slate-800 bg-slate-950/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <GitCompare className="w-4 h-4 text-amber-400" />
            Side-by-Side Option Redline Diff
          </div>
          <div className="flex items-center gap-2 text-xs font-mono">
            <select
              value={branchA.id}
              onChange={(e) => setCompareAId(e.target.value)}
              className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-sky-300"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  Base: {b.name} ({b.revCode})
                </option>
              ))}
            </select>
            <ArrowRight className="w-4 h-4 text-slate-500" />
            <select
              value={branchB.id}
              onChange={(e) => setCompareBId(e.target.value)}
              className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-pink-300"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  Target: {b.name} ({b.revCode})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* KPI Delta Comparison Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left font-mono">
            <thead className="bg-slate-950/60 text-slate-400 text-[11px] uppercase border-b border-slate-800">
              <tr>
                <th className="px-4 py-2.5">Plant Performance &amp; Cost Metric</th>
                <th className="px-4 py-2.5 text-right text-sky-300">{branchA.name}</th>
                <th className="px-4 py-2.5 text-right text-pink-300">{branchB.name}</th>
                <th className="px-4 py-2.5 text-right">Redline Delta (B − A)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              <tr>
                <td className="px-4 py-2 font-sans text-slate-200">Estimated Installed CAPEX</td>
                <td className="px-4 py-2 text-right">${kA.totalCapex_MUSD} M</td>
                <td className="px-4 py-2 text-right">${kB.totalCapex_MUSD} M</td>
                <td className="px-4 py-2 text-right">{fmtDelta(kA.totalCapex_MUSD, kB.totalCapex_MUSD, '$M', true)}</td>
              </tr>
              <tr>
                <td className="px-4 py-2 font-sans text-slate-200">{isNanoCu ? 'Nano-Cu Particle Output' : isSaf ? 'SAF (Jet-A1) Product Output' : 'CO₂ Captured & Exported'}</td>
                <td className="px-4 py-2 text-right">{kA.co2Captured_tpd} {isNanoCu ? 'kg/d' : 'TPD'}</td>
                <td className="px-4 py-2 text-right">{kB.co2Captured_tpd} {isNanoCu ? 'kg/d' : 'TPD'}</td>
                <td className="px-4 py-2 text-right">{fmtDelta(kA.co2Captured_tpd, kB.co2Captured_tpd, isNanoCu ? 'kg/d' : 'TPD', false)}</td>
              </tr>
              <tr>
                <td className="px-4 py-2 font-sans text-slate-200">{isNanoCu ? 'Solvent Recovery Heating Steam' : isSaf ? 'Internal Heat-Recovery Steam Gen' : isDac ? 'Aux Trim Steam Demand (BLR-301)' : 'Net LP Steam Demand (BLR-201)'}</td>
                <td className="px-4 py-2 text-right">{kA.lpSteamFlow_tph} t/h</td>
                <td className="px-4 py-2 text-right">{kB.lpSteamFlow_tph} t/h</td>
                <td className="px-4 py-2 text-right">{fmtDelta(kA.lpSteamFlow_tph, kB.lpSteamFlow_tph, 't/h', !isSaf)}</td>
              </tr>
              <tr>
                <td className="px-4 py-2 font-sans text-slate-200">{isNanoCu ? 'Total Electrical Power (Chiller+Centrifuges)' : isSaf ? 'Net Plant Electrical Import' : 'Total Electrical Power (incl. CO₂ Train)'}</td>
                <td className="px-4 py-2 text-right">{kA.totalPower_MW} MWe</td>
                <td className="px-4 py-2 text-right">{kB.totalPower_MW} MWe</td>
                <td className="px-4 py-2 text-right">{fmtDelta(kA.totalPower_MW, kB.totalPower_MW, 'MW', true)}</td>
              </tr>
              <tr>
                <td className="px-4 py-2 font-sans text-slate-200">{isNanoCu ? 'Cryo Brine Chiller Power (CH-501)' : isSaf ? 'Green H₂ Electrolyzer Load (EL-601)' : isDac ? 'CO₂ Export Train Power (CO2_PURIFY)' : 'CO₂ Conditioning Power (PKG 6)'}</td>
                <td className="px-4 py-2 text-right">{kA.co2CondPower_MW} MWe</td>
                <td className="px-4 py-2 text-right">{kB.co2CondPower_MW} MWe</td>
                <td className="px-4 py-2 text-right">{fmtDelta(kA.co2CondPower_MW, kB.co2CondPower_MW, 'MW', true)}</td>
              </tr>
              <tr>
                <td className="px-4 py-2 font-sans text-slate-200">{isDac || isSaf || isNanoCu ? 'Total Cooling Duty (CT-501)' : 'Total Cooling Duty (CT-401)'}</td>
                <td className="px-4 py-2 text-right">{kA.coolingDuty_MW} MWth</td>
                <td className="px-4 py-2 text-right">{kB.coolingDuty_MW} MWth</td>
                <td className="px-4 py-2 text-right">{fmtDelta(kA.coolingDuty_MW, kB.coolingDuty_MW, 'MW', true)}</td>
              </tr>
              <tr>
                <td className="px-4 py-2 font-sans text-slate-200">Peak ASME B31.3 Piping Stress Ratio</td>
                <td className="px-4 py-2 text-right">{Math.round(kA.maxStressRatio * 100)}%</td>
                <td className="px-4 py-2 text-right">{Math.round(kB.maxStressRatio * 100)}%</td>
                <td className="px-4 py-2 text-right">
                  {fmtDelta(Math.round(kA.maxStressRatio * 100), Math.round(kB.maxStressRatio * 100), '%', true)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Equipment Redline Diff List */}
        <div className="p-4 border-t border-slate-800 space-y-2">
          <div className="text-xs font-bold text-slate-200">
            Equipment &amp; Scope Redlines ({eqDiffs.length} Modified Units)
          </div>
          {eqDiffs.length === 0 ? (
            <div className="text-xs text-slate-500">No equipment differences between selected branches.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              {eqDiffs.map((d) => (
                <div
                  key={d.eqB.id}
                  className="rounded-lg bg-slate-950/70 border border-slate-800 p-2.5 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-mono font-bold text-amber-300">
                      {d.tagChanged ? `${d.eqA?.tag} → ${d.eqB.tag}` : d.eqB.tag}{' '}
                      <span className="text-slate-400 font-normal">({d.eqB.subPackage})</span>
                    </div>
                    <div className="text-[11px] text-slate-300 mt-0.5">{d.eqB.name}</div>
                    <div className="text-[10px] font-mono text-slate-500">
                      Design P/T: {d.eqA?.designPressure_bara}b/{d.eqA?.designTemp_C}°C →{' '}
                      <span className="text-cyan-300">
                        {d.eqB.designPressure_bara}b/{d.eqB.designTemp_C}°C
                      </span>
                    </div>
                  </div>
                  <div className="text-right font-mono text-[11px] shrink-0">
                    <div>{fmtDelta(d.eqA?.capex_kUSD ?? 0, d.eqB.capex_kUSD, 'k$', true)}</div>
                    <div className="text-[10px]">{fmtDelta(Math.round(d.eqA?.power_kW ?? 0), Math.round(d.eqB.power_kW), 'kW', true)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
