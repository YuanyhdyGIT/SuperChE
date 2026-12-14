import React, { useState } from 'react';
import { getCaseDef } from '../engine/plantRegistry';
import { exportEquipmentListCSV, exportHMBCSV } from '../engine/exporters';
import { OperatingCaseId, SolvedPlantModel } from '../engine/types';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  Flame,
  ShieldAlert,
  Table2,
} from 'lucide-react';

interface HMBViewProps {
  model: SolvedPlantModel;
  onSelectCase: (caseId: OperatingCaseId) => void;
  onSelectStream: (streamId: string) => void;
  onSelectEquipment: (eqId: string) => void;
}

export const HMBView: React.FC<HMBViewProps> = ({
  model,
  onSelectCase,
  onSelectStream,
  onSelectEquipment,
}) => {
  const [tableMode, setTableMode] = useState<'ACTIVE' | 'COMPARE'>('ACTIVE');
  const [simExporting, setSimExporting] = useState<string | null>(null);
  const activeCase = getCaseDef(model, model.activeCaseId);
  const activeSnap = model.active;
  const isSaf = model.plantId === 'BIOGAS_SAF';
  const isDac = model.plantId === 'DAC_TSA';
  const isNanoCu = model.plantId === 'NANO_CU';

  // Choose which safety case to include in the 4-column comparison table
  const compareSafetyId: OperatingCaseId =
    activeCase.category === 'safety' ? model.activeCaseId : 'SAFETY_CW_FAILURE';

  const snap50 = model.allCases.TURNDOWN_50;
  const snap100 = model.allCases.NOMINAL;
  const snap120 = model.allCases.TURNUP_120;
  const snapSafe = model.allCases[compareSafetyId];

  const downloadSimFile = async (endpoint: string, filename: string, key: string) => {
    setSimExporting(key);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(model),
      });
      if (!res.ok) {
        const msg = await res.text().catch(() => `HTTP ${res.status}`);
        throw new Error(msg || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e: unknown) {
      alert(
        `Failed to generate simulation file: ${e instanceof Error ? e.message : String(e)}. Ensure Python backend is running on port 8000.`
      );
    } finally {
      setSimExporting(null);
    }
  };

  return (
    <div className="w-full h-full overflow-y-auto bg-[#080d1a] p-5 space-y-5">
      {/* Header + Export Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-400" />
            Multi-Case Heat &amp; Material Balance (HMB) &amp; Design Envelope
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Live process simulation coupled to 3D piping lengths &amp; mechanical sizing across Nominal (100%), Turndown (50%), Turn-Up (120%), and Safety Relief cases.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex bg-slate-900 rounded-md p-0.5 border border-slate-800">
            <button
              onClick={() => setTableMode('ACTIVE')}
              className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1 ${
                tableMode === 'ACTIVE' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" /> Active Case HMB
            </button>
            <button
              onClick={() => setTableMode('COMPARE')}
              className={`px-2.5 py-1 rounded text-xs font-medium ${
                tableMode === 'COMPARE' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              50% / 100% / 120% / Safety Matrix
            </button>
          </div>
          <button
            onClick={() =>
              downloadSimFile(
                '/api/export/dwsim',
                `SuperChE_${model.plantCode}_${model.activeCaseId}.dwxmz`,
                'dwsim'
              )
            }
            disabled={simExporting !== null}
            className="px-2.5 py-1.5 rounded text-xs font-medium bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white flex items-center gap-1"
            title="Generate & download native DWSIM .dwxmz HMB simulation file"
          >
            <Download className="w-3.5 h-3.5" /> {simExporting === 'dwsim' ? 'Building .dwxmz...' : 'DWSIM (.dwxmz)'}
          </button>
          <button
            onClick={() =>
              downloadSimFile(
                '/api/export/hysys-hsc',
                `SuperChE_${model.plantCode}_${model.activeCaseId}.hsc`,
                'hysys'
              )
            }
            disabled={simExporting !== null}
            className="px-2.5 py-1.5 rounded text-xs font-medium bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white flex items-center gap-1"
            title="Generate & download native Aspen HYSYS V14 .hsc simulation case"
          >
            <Download className="w-3.5 h-3.5" /> {simExporting === 'hysys' ? 'Building .hsc...' : 'HYSYS (.hsc)'}
          </button>
          <button
            onClick={() => exportHMBCSV(model)}
            className="px-2.5 py-1.5 rounded text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> HMB CSV
          </button>
          <button
            onClick={() => exportEquipmentListCSV(model)}
            className="px-2.5 py-1.5 rounded text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> Equip. List
          </button>
        </div>
      </div>

      {/* 7-Case Interactive Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2">
        {model.caseDefinitions.map((c) => {
          const snap = model.allCases[c.id];
          const isActive = c.id === model.activeCaseId;
          return (
            <button
              key={c.id}
              onClick={() => onSelectCase(c.id)}
              style={{
                borderColor: isActive ? c.color : undefined,
                boxShadow: isActive ? `0 0 0 1px ${c.color}` : undefined,
              }}
              className={`text-left rounded-xl p-3 border transition-all ${
                isActive
                  ? 'bg-slate-900 border-slate-500'
                  : 'bg-slate-900/50 border-slate-800 hover:border-slate-700 hover:bg-slate-900/80'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded"
                  style={{ backgroundColor: `${c.color}25`, color: c.color }}
                >
                  {c.code}
                </span>
                {snap.kpis.criticalCount > 0 ? (
                  <ShieldAlert className="w-3.5 h-3.5 text-red-400" />
                ) : snap.kpis.warningCount > 0 ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                )}
              </div>
              <div className="text-xs font-bold text-slate-100 mt-1.5 truncate">{c.shortLabel}</div>
              <div className="mt-2 space-y-0.5 text-[11px] font-mono">
                <div className="flex justify-between text-slate-400">
                  <span>{isNanoCu ? 'Cu NP:' : isSaf ? 'SAF:' : 'CO₂:'}</span>
                  <span className="text-slate-100 font-semibold">{snap.kpis.co2Captured_tpd} {isNanoCu ? 'kg/d' : 'TPD'}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Steam:</span>
                  <span className="text-orange-300">{snap.kpis.lpSteamFlow_tph} t/h</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Power:</span>
                  <span className="text-amber-300">{snap.kpis.totalPower_MW} MW</span>
                </div>
                {c.category === 'safety' && (
                  <div className="flex justify-between text-red-300 font-bold">
                    <span>PSV:</span>
                    <span>{snap.kpis.psvReliefLoad_tph} t/h</span>
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Governing Design Envelope Callout Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-lg border border-sky-900/60 bg-sky-950/25 p-3">
          <div className="text-[11px] font-mono font-bold text-sky-400 uppercase">
            Turndown 50% Governing Checks
          </div>
          <p className="text-xs text-slate-300 mt-1">
            {isNanoCu
              ? 'Verifies R-201 micro-mixing Reynolds number & rapid <5 min addition window, CF-301..303 centrifuge turndown, and C-401 vacuum column weeping.'
              : isDac
              ? 'Half of modular solid-amine TVSA contactor banks shed for wind/solar curtailment; Vacuum Pump VP-201 & CO₂ Compressor K-401 checked for turndown.'
              : isSaf
              ? 'Evaluates Reformer R-201 turndown, Biogas Compressor K-101 anti-surge recycle, and Fractionator C-401 tray weeping.'
              : 'Rich Pump P-101 activates minimum-flow spillback recycle (≥58% Q_nom); Absorber C-102 checked for weeping & Blower B-101 for surge.'}
          </p>
        </div>

        <div className="rounded-lg border border-amber-900/60 bg-amber-950/25 p-3">
          <div className="text-[11px] font-mono font-bold text-amber-400 uppercase">
            Turn-Up 120% Hydraulic &amp; Thermal Sizing
          </div>
          <p className="text-xs text-slate-300 mt-1">
            {isNanoCu
              ? `Peak 120% campaign governs R-201 exotherm cooling, -10 °C Quench HX E-201 & Brine Chiller CH-501, 1,000 RPM Centrifuges CF-301..303 & H₂ Oxidizer V-501.`
              : isDac
              ? `Peak 120% humid summer desorption governs Condenser E-201, Vacuum Pump VP-201, High-Temp Heat Pump HP-301, Cooling Tower CT-501 cells & SWG-601 kVA.`
              : isSaf
              ? `Peak 120% load governs FT Reactor R-301 boiling-water tubes, Fractionator C-401 diameter, Cooling Tower cells, and Substation kVA.`
              : `Peak 120% load governs Absorber diameter (${activeSnap.equipment.find((e) => e.id === 'C-102')?.geometry.diameter_m} m), Reboiler & Cross-HX area, Cooling Tower cells, and Transformer kVA.`}
          </p>
        </div>

        <div className="rounded-lg border border-red-900/60 bg-red-950/25 p-3">
          <div className="text-[11px] font-mono font-bold text-red-400 uppercase flex items-center gap-1">
            <Flame className="w-3.5 h-3.5" /> Safety / Relief Governing Envelope
          </div>
          <p className="text-xs text-slate-300 mt-1">
            {isNanoCu
              ? `Evaluates Blocked H₂ Vent, Chiller Loss, Solvent Pool Fire & Argon Loss → sizes PSV-201 to API 526 Orifice "${activeSnap.kpis.psvOrificeLetter}" & H₂ Oxidizer V-501.`
              : isDac
              ? `Evaluates Blocked CO₂ Discharge, CW Failure, Fire on V-402 & Vacuum Loss / O₂ Ingress → sizes PSV-401 to API 526 Orifice "${activeSnap.kpis.psvOrificeLetter}" & N₂ Purge V-601.`
              : isSaf
              ? `Evaluates FT Runaway, CW Failure, Pool Fire & Comp. Trip → sizes PSV-301 to API 526 Orifice "${activeSnap.kpis.psvOrificeLetter}" and sets FT Reactor R-301 MAWP.`
              : `Evaluates Blocked Outlet, CW Failure, Fire & Comp. Trip → sizes PSV-103 to API 526 Orifice "${activeSnap.kpis.psvOrificeLetter}" and sets Stripper C-103 MAWP.`}
          </p>
        </div>
      </div>

      {/* Main HMB Stream Matrix Table */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden shadow-xl">
        <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between bg-slate-950/70">
          <div className="text-xs font-bold text-slate-100">
            {tableMode === 'ACTIVE'
              ? `Stream Heat & Material Balance — ${activeCase.label}`
              : `Multi-Case Stream Swing Comparison (50% vs 100% vs 120% vs ${getCaseDef(model, compareSafetyId).shortLabel})`}
          </div>
          <div className="text-[11px] text-slate-400 font-mono">
            Click any stream row to inspect hydraulics &amp; 3D pipe length
          </div>
        </div>

        <div className="overflow-x-auto">
          {tableMode === 'ACTIVE' ? (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-950 text-slate-400 font-mono text-[11px] uppercase border-b border-slate-800">
                <tr>
                  <th className="px-3 py-2">Stream</th>
                  <th className="px-3 py-2">Service / Line #</th>
                  <th className="px-3 py-2">Phase</th>
                  <th className="px-3 py-2 text-right">NPS</th>
                  <th className="px-3 py-2 text-right">Mass (t/h)</th>
                  <th className="px-3 py-2 text-right">T (°C)</th>
                  <th className="px-3 py-2 text-right">P (bara)</th>
                  <th className="px-3 py-2 text-right">Vel (m/s)</th>
                  <th className="px-3 py-2 text-right">3D Len / ΔP</th>
                  <th className="px-3 py-2 text-right">B31.3 Stress</th>
                  <th className="px-3 py-2 text-right">{isNanoCu ? 'Cu-Salt / H₂O / Ligands %' : isDac ? 'CO₂ / H₂O / Air-N₂ %' : isSaf ? 'CO₂ / H₂O / HC-Syn %' : 'CO₂ / H₂O / MEA %'}</th>
                  <th className="px-3 py-2 text-right">Duty (MW)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono">
                {activeSnap.streams.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => onSelectStream(s.id)}
                    className={`cursor-pointer hover:bg-slate-800/60 ${
                      !s.activeInCase ? 'opacity-45' : s.status === 'critical' ? 'bg-red-950/30' : ''
                    }`}
                  >
                    <td className="px-3 py-2 font-bold text-blue-400">
                      <div className="flex items-center gap-1.5">
                        <span>{s.id}</span>
                        {s.tiePointId && (
                          <span className="text-[9px] px-1 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                            {s.tiePointId}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-sans text-slate-200 font-medium">{s.name}</div>
                      <div className="text-[10px] text-slate-500">{s.lineNumber}</div>
                    </td>
                    <td className="px-3 py-2 text-slate-300">{s.phase}</td>
                    <td className="px-3 py-2 text-right text-cyan-300">{s.nominalSize_in}&quot;</td>
                    <td className="px-3 py-2 text-right font-bold text-slate-100">{s.massFlow_tph}</td>
                    <td className="px-3 py-2 text-right text-orange-300">{s.temp_C}</td>
                    <td className="px-3 py-2 text-right text-slate-200">{s.pressure_bara}</td>
                    <td
                      className={`px-3 py-2 text-right font-semibold ${
                        s.status === 'critical'
                          ? 'text-red-400'
                          : s.status === 'warning'
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {s.velocity_ms}
                    </td>
                    <td className="px-3 py-2 text-right text-slate-400">
                      {s.length_m}m / {s.pressureDrop_bar}b
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-semibold ${
                        s.stress.governingRatio > 1.0
                          ? 'text-red-400'
                          : s.stress.governingRatio > 0.75
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {Math.round(s.stress.governingRatio * 100)}%
                    </td>
                    <td className="px-3 py-2 text-right text-slate-400">
                      {s.co2_wtPct} / {s.h2o_wtPct} / {isDac ? s.other_wtPct : s.amine_wtPct}
                    </td>
                    <td className="px-3 py-2 text-right text-purple-300">{s.enthalpy_MW}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-950 text-slate-400 font-mono text-[11px] uppercase border-b border-slate-800">
                <tr>
                  <th className="px-3 py-2">Stream</th>
                  <th className="px-3 py-2">Service</th>
                  <th className="px-3 py-2 text-right text-sky-400">50% Turndown (t/h · °C)</th>
                  <th className="px-3 py-2 text-right text-emerald-400">100% Nominal (t/h · °C)</th>
                  <th className="px-3 py-2 text-right text-amber-400">120% Turn-Up (t/h · °C)</th>
                  <th className="px-3 py-2 text-right text-red-400">
                    {getCaseDef(model, compareSafetyId).code} (t/h · °C · bara)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono">
                {snap100.streams.map((s100, idx) => {
                  const s50 = snap50.streams[idx];
                  const s120 = snap120.streams[idx];
                  const sSafe = snapSafe.streams[idx];
                  return (
                    <tr
                      key={s100.id}
                      onClick={() => onSelectStream(s100.id)}
                      className="cursor-pointer hover:bg-slate-800/60"
                    >
                      <td className="px-3 py-2 font-bold text-blue-400">{s100.id}</td>
                      <td className="px-3 py-2 font-sans text-slate-200">{s100.name}</td>
                      <td className="px-3 py-2 text-right text-sky-200">
                        {s50.massFlow_tph} t/h · {s50.temp_C}°C
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-emerald-200">
                        {s100.massFlow_tph} t/h · {s100.temp_C}°C
                      </td>
                      <td className="px-3 py-2 text-right text-amber-200">
                        {s120.massFlow_tph} t/h · {s120.temp_C}°C
                      </td>
                      <td
                        className={`px-3 py-2 text-right ${
                          sSafe.status === 'critical' ? 'text-red-400 font-bold bg-red-950/30' : 'text-slate-300'
                        }`}
                      >
                        {sSafe.massFlow_tph} t/h · {sSafe.temp_C}°C · {sSafe.pressure_bara}b
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
