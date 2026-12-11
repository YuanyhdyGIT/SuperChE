import React, { useEffect, useState } from 'react';
import { DesignBasis, SolvedPlantModel } from '../engine/types';
import {
  Activity,
  Box,
  CheckCircle2,
  Cpu,
  Download,
  FileCode2,
  FlaskConical,
  GitBranch,
  Play,
  RefreshCw,
  Server,
  ShieldAlert,
  Upload,
} from 'lucide-react';

interface ComputeInteropViewProps {
  model: SolvedPlantModel;
  onApplyBasisPatch: (patch: Partial<DesignBasis>) => void;
}

interface HealthInfo {
  status: string;
  service: string;
  coolpropVersion: string;
  capabilities: string[];
}

interface ThermoValidationResponse {
  engine: string;
  caseId: string;
  co2ExportMode: string;
  steamValidation: {
    pressure_bara: number;
    t_sat_C: number;
    latentHeat_kJkg: number;
    browser_lpSteam_tph: number;
    rigorous_lpSteam_tph: number;
    delta_pct: number;
  };
  co2TrainValidation: {
    browser_power_MW: number;
    rigorous_power_MW: number;
    delta_pct: number;
    rigorous_cooling_MW: number;
    exportState: {
      density_kgm3: number;
      compressibility_Z: number;
      enthalpy_kJkg: number;
      cp_kJkgK: number;
      viscosity_cP: number;
      phase: string;
    };
    stages: {
      stage: string;
      p_in_bara: number;
      p_out_bara: number;
      t_out_C: number;
      Z_out: number;
      power_kW: number;
      intercooler_MW: number;
    }[];
  };
  safetyJTFlash: {
    blowdownTempAt5_5bara_C: number;
    co2TriplePoint_C: number;
    co2Sublimation1atm_C: number;
    dryIceEmbrittlementRisk: boolean;
    recommendation: string;
  };
  streamValidations: {
    streamId: string;
    name: string;
    fluid: string;
    eos: string;
    temp_C: number;
    pressure_bara: number;
    phase_eos: string;
    density_kgm3: number;
    Z: number;
    enthalpy_kJkg: number;
    viscosity_cP: number;
    browser_vel_ms: number;
    rigorous_vel_ms: number;
  }[];
}

interface AspenImportResult {
  importedCount: number;
  streams: {
    streamId: string;
    massFlow_tph: number | null;
    temp_C: number | null;
    pressure_bara: number | null;
    co2_wtPct: number | null;
  }[];
  suggestedBasisPatch: Partial<DesignBasis>;
}

const SAMPLE_ASPEN_CSV = `Stream_ID,MassFlow_tph,Temp_C,Pressure_bara,CO2_wtPct
FLUEGAS,185.0,118.0,1.05,19.5
S-07,42.5,98.0,2.10,54.1
S-24,32.4,-28.0,15.5,99.9`;

export const ComputeInteropView: React.FC<ComputeInteropViewProps> = ({
  model,
  onApplyBasisPatch,
}) => {
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [offlineMsg, setOfflineMsg] = useState<string | null>(null);
  const [validating, setValidating] = useState(false);
  const [validation, setValidation] = useState<ThermoValidationResponse | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [csvText, setCsvText] = useState(SAMPLE_ASPEN_CSV);
  const [aspenImport, setAspenImport] = useState<AspenImportResult | null>(null);
  const [syncApplied, setSyncApplied] = useState(false);

  const checkHealth = async () => {
    try {
      const res = await fetch('/api/health');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: HealthInfo = await res.json();
      setHealth(data);
      setOfflineMsg(null);
      return true;
    } catch {
      setHealth(null);
      setOfflineMsg('Python Compute Backend is offline. Start it with: backend\\.venv\\Scripts\\python.exe -m uvicorn main:app --app-dir backend --port 8000');
      return false;
    }
  };

  const runValidation = async () => {
    setValidating(true);
    try {
      const res = await fetch('/api/thermo/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(model),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: ThermoValidationResponse = await res.json();
      setValidation(data);
      setOfflineMsg(null);
    } catch (e: unknown) {
      setOfflineMsg(`Validation failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setValidating(false);
    }
  };

  useEffect(() => {
    checkHealth().then((ok) => {
      if (ok) runValidation();
    });
  }, [model.plantId, model.basis.co2ExportMode, model.basis.safProductMode, model.activeCaseId]);

  const downloadFromBackend = async (endpoint: string, fallbackName: string, key: string) => {
    setExporting(key);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(model),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fallbackName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e: unknown) {
      setOfflineMsg(`Export failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setExporting(null);
    }
  };

  const handleParseAspenCSV = async () => {
    setSyncApplied(false);
    try {
      const res = await fetch('/api/import/aspen-csv-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvText }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: AspenImportResult = await res.json();
      setAspenImport(data);
    } catch (e: unknown) {
      setOfflineMsg(`CSV import failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await fetch('/api/import/aspen-csv', { method: 'POST', body: fd });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setAspenImport(await res.json());
      setSyncApplied(false);
    } catch (err: unknown) {
      setOfflineMsg(`Upload failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <div className="w-full h-full overflow-y-auto bg-[#080d1a] p-5 space-y-6">
      {/* Top Status Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
            <Server className="w-5 h-5 text-cyan-400" />
            Phase 3 — Python Rigorous Compute, Exact CAD/BIM &amp; Simulator Bridges
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            FastAPI + CoolProp Span–Wagner CO₂ EOS &amp; IAPWS-95 validation, ISO STEP AP214 &amp; IFC 4.3 exporters, DEXPI 1.3 P&amp;ID XML, and Aspen Plus / HYSYS round-trip sync.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {health ? (
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-mono flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" /> ONLINE · CoolProp {health.coolpropVersion}
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-mono">
              BACKEND OFFLINE
            </span>
          )}
          <button
            onClick={runValidation}
            disabled={validating || !health}
            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 shadow"
          >
            {validating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            Run Rigorous EOS Validation
          </button>
        </div>
      </div>

      {offlineMsg && (
        <div className="rounded-lg bg-red-950/50 border border-red-800 px-4 py-2.5 text-xs text-red-200 font-mono">
          {offlineMsg}
        </div>
      )}

      {/* ================= 1. ENTERPRISE CAD / BIM / P&ID / HMB SIMULATOR EXPORTERS ================= */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {[
          {
            key: 'dwsim',
            title: 'DWSIM Native (.dwxmz)',
            sub: 'Built by DWSIM.Automation3 Engine',
            desc: 'Genuine DWSIM v9.0.5 compressed flowsheet built directly via DWSIM.Automation3 with flashed MaterialStreams (PR/NRTL) & UnitOps.',
            endpoint: '/api/export/dwsim',
            filename: `SuperChE_${model.plantCode}_${model.activeCaseId}.dwxmz`,
            icon: <FlaskConical className="w-4 h-4 text-sky-400" />,
            btnColor: 'bg-sky-600 hover:bg-sky-500',
          },
          {
            key: 'hysys_hsc',
            title: 'Aspen HYSYS Native (.hsc)',
            sub: 'Built by Aspen HYSYS V14 COM Engine',
            desc: 'Direct binary Aspen HYSYS .hsc case with flashed streams (NRTL/PRSV), unit operations & HMB spreadsheet — opens natively in HYSYS.',
            endpoint: '/api/export/hysys-hsc',
            filename: `SuperChE_${model.plantCode}_${model.activeCaseId}.hsc`,
            primaryLabel: 'Export .hsc',
            secondaryEndpoint: '/api/export/hysys-script',
            secondaryFilename: `SuperChE_${model.plantCode}_${model.activeCaseId}_HYSYS.py`,
            secondaryLabel: '.py Script',
            icon: <Activity className="w-4 h-4 text-rose-400" />,
            btnColor: 'bg-rose-600 hover:bg-rose-500',
          },
          {
            key: 'hysys_xml',
            title: 'HYSYS Multi-Case HMB (.xml)',
            sub: 'All 7 Cases Structured XML',
            desc: 'Complete 7-case HYSYS HMB workbook XML (50%, 100%, 120% & Safety) for stream auditing and commercial simulator import.',
            endpoint: '/api/export/hysys-xml',
            filename: `SuperChE_${model.plantCode}_HYSYS_HMB.xml`,
            icon: <FileCode2 className="w-4 h-4 text-teal-400" />,
            btnColor: 'bg-teal-600 hover:bg-teal-500',
          },
          {
            key: 'step',
            title: 'STEP AP214 (.stp)',
            sub: 'SolidWorks / Inventor / FreeCAD',
            desc: 'Exact ISO 10303-21 B-Rep manifold solids for all equipment units + 3D routed pipes & Thermal Expansion U-loops.',
            endpoint: '/api/export/step',
            filename: `SuperChE_${model.plantCode}_${model.activeCaseId}.stp`,
            icon: <Box className="w-4 h-4 text-amber-400" />,
            btnColor: 'bg-amber-600 hover:bg-amber-500',
          },
          {
            key: 'ifc',
            title: 'IFC 4.3 Plant BIM (.ifc)',
            sub: 'Autodesk Plant 3D / Navisworks / Revit',
            desc: 'ISO 16739 BIM with 6 Sub-Package IFCSYSTEM groups, extruded 3D solids & Engineering PropertySets.',
            endpoint: '/api/export/ifc',
            filename: `SuperChE_${model.plantCode}_${model.activeCaseId}.ifc`,
            icon: <Cpu className="w-4 h-4 text-cyan-400" />,
            btnColor: 'bg-cyan-600 hover:bg-cyan-500',
          },
          {
            key: 'dexpi',
            title: 'DEXPI 1.3 P&ID + Aspen (.xml/.inp)',
            sub: 'Plant 3D / AVEVA / Aspen Plus',
            desc: 'Download standards-compliant DEXPI 1.3 ProteusXML P&ID or ready-to-run Aspen Plus ENRTL-RK / PR-BM .INP deck.',
            endpoint: '/api/export/dexpi',
            filename: `SuperChE_${model.plantCode}_DEXPI13.xml`,
            secondaryEndpoint: '/api/export/aspen-inp',
            secondaryFilename: `SuperChE_${model.plantCode}_${model.activeCaseId}.inp`,
            icon: <GitBranch className="w-4 h-4 text-purple-400" />,
            btnColor: 'bg-purple-600 hover:bg-purple-500',
          },
        ].map((card) => (
          <div
            key={card.key}
            className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
                {card.icon}
                <span>{card.title}</span>
              </div>
              <div className="text-[10px] font-mono text-slate-400 mt-0.5">{card.sub}</div>
              <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">{card.desc}</p>
            </div>
            {'secondaryEndpoint' in card && card.secondaryEndpoint ? (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => downloadFromBackend(card.endpoint, card.filename, card.key)}
                  disabled={!health || exporting === card.key}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold text-white flex items-center justify-center gap-1 disabled:opacity-40 ${card.btnColor}`}
                >
                  <Download className="w-3.5 h-3.5" />{' '}
                  {exporting === card.key
                    ? 'Building...'
                    : ('primaryLabel' in card && card.primaryLabel) || 'DEXPI'}
                </button>
                <button
                  onClick={() =>
                    downloadFromBackend(
                      card.secondaryEndpoint!,
                      card.secondaryFilename!,
                      `${card.key}_sec`
                    )
                  }
                  disabled={!health || exporting === `${card.key}_sec`}
                  className="py-1.5 px-2 rounded-lg text-xs font-semibold text-white flex items-center justify-center gap-1 disabled:opacity-40 bg-emerald-600 hover:bg-emerald-500"
                >
                  <Download className="w-3.5 h-3.5" />{' '}
                  {('secondaryLabel' in card && card.secondaryLabel) || 'Aspen .INP'}
                </button>
              </div>
            ) : (
              <button
                onClick={() => downloadFromBackend(card.endpoint, card.filename, card.key)}
                disabled={!health || exporting === card.key}
                className={`w-full py-1.5 px-3 rounded-lg text-xs font-semibold text-white flex items-center justify-center gap-1.5 disabled:opacity-40 ${card.btnColor}`}
              >
                <Download className="w-3.5 h-3.5" />
                {exporting === card.key ? 'Generating...' : `Export ${card.title.split(' ')[0]}`}
              </button>
            )}
          </div>
        ))}
      </div>

      {/* ================= 2. RIGOROUS COOLPROP SPAN-WAGNER & IAPWS-95 VALIDATION ================= */}
      {validation && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Steam IAPWS-95 Card */}
            <div className="rounded-xl border border-orange-900/50 bg-slate-900/80 p-4 space-y-2 text-xs">
              <div className="text-[10px] font-mono uppercase font-bold text-orange-400 flex items-center gap-1.5">
                <FlaskConical className="w-3.5 h-3.5" /> IAPWS-95 Saturated Steam ({validation.steamValidation.pressure_bara} bara)
              </div>
              <div className="grid grid-cols-2 gap-2 font-mono">
                <div className="p-2 rounded bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-500">Exact T_sat / λ_vap</div>
                  <div className="text-sm font-bold text-orange-300">
                    {validation.steamValidation.t_sat_C}°C · {validation.steamValidation.latentHeat_kJkg} kJ/kg
                  </div>
                </div>
                <div className="p-2 rounded bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-500">LP Steam (Rigorous)</div>
                  <div className="text-sm font-bold text-emerald-300">
                    {validation.steamValidation.rigorous_lpSteam_tph} t/h{' '}
                    <span className="text-[10px] text-slate-400">({validation.steamValidation.delta_pct > 0 ? '+' : ''}{validation.steamValidation.delta_pct}%)</span>
                  </div>
                </div>
              </div>
            </div>

            {/* CO2 Span-Wagner Train Card */}
            <div className="rounded-xl border border-pink-900/50 bg-slate-900/80 p-4 space-y-2 text-xs">
              <div className="text-[10px] font-mono uppercase font-bold text-pink-400 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5" /> Span–Wagner CO₂ Export State
              </div>
              <div className="grid grid-cols-2 gap-2 font-mono">
                <div className="p-2 rounded bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-500">Exact ρ / Z Factor</div>
                  <div className="text-sm font-bold text-cyan-300">
                    {validation.co2TrainValidation.exportState.density_kgm3} kg/m³ · Z={validation.co2TrainValidation.exportState.compressibility_Z}
                  </div>
                </div>
                <div className="p-2 rounded bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-500">Train Power (Rigorous)</div>
                  <div className="text-sm font-bold text-pink-300">
                    {validation.co2TrainValidation.rigorous_power_MW} MW{' '}
                    <span className="text-[10px] text-slate-400">({validation.co2TrainValidation.delta_pct > 0 ? '+' : ''}{validation.co2TrainValidation.delta_pct}%)</span>
                  </div>
                </div>
              </div>
              <div className="text-[10px] font-mono text-slate-400">
                Phase: <strong className="text-slate-200">{validation.co2TrainValidation.exportState.phase}</strong> · μ={validation.co2TrainValidation.exportState.viscosity_cP} cP
              </div>
            </div>

            {/* Joule-Thomson Emergency Blowdown Safety Card */}
            <div className="rounded-xl border border-red-900/60 bg-red-950/20 p-4 space-y-2 text-xs">
              <div className="text-[10px] font-mono uppercase font-bold text-red-400 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" /> Joule–Thomson Blowdown Safety Flash
              </div>
              <div className="flex items-baseline justify-between font-mono">
                <span className="text-slate-400">Isenthalpic Flash @ 5.5 bara:</span>
                <span className="text-lg font-bold text-red-300">
                  {validation.safetyJTFlash.blowdownTempAt5_5bara_C} °C
                </span>
              </div>
              <p className="text-[11px] text-red-200/90 leading-snug">
                {validation.safetyJTFlash.recommendation}
              </p>
            </div>
          </div>

          {/* Stage-by-Stage Rigorous CO2 Compression / Liquefaction Table */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 text-xs font-bold text-slate-100">
                Rigorous Stage-by-Stage CO₂ Train (CoolProp Span–Wagner Integration)
              </div>
              <table className="w-full text-xs text-left font-mono">
                <thead className="bg-slate-950/60 text-slate-400 text-[10px] uppercase border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2">Stage</th>
                    <th className="px-3 py-2 text-right">P_in → P_out</th>
                    <th className="px-3 py-2 text-right">T_out (°C)</th>
                    <th className="px-3 py-2 text-right">Z_out</th>
                    <th className="px-3 py-2 text-right">Power (kW)</th>
                    <th className="px-3 py-2 text-right">Cool (MW)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {validation.co2TrainValidation.stages.map((st) => (
                    <tr key={st.stage}>
                      <td className="px-3 py-2 font-sans font-semibold text-pink-300">{st.stage}</td>
                      <td className="px-3 py-2 text-right text-slate-300">
                        {st.p_in_bara} → {st.p_out_bara} b
                      </td>
                      <td className="px-3 py-2 text-right text-orange-300">{st.t_out_C}</td>
                      <td className="px-3 py-2 text-right text-cyan-300">{st.Z_out}</td>
                      <td className="px-3 py-2 text-right font-bold text-slate-100">{st.power_kW}</td>
                      <td className="px-3 py-2 text-right text-sky-300">{st.intercooler_MW}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Stream-by-Stream EOS Density & Velocity Check */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 text-xs font-bold text-slate-100">
                Stream EOS Density &amp; Velocity Audit ({validation.streamValidations.length} Pure CO₂ / Water Streams)
              </div>
              <div className="max-h-64 overflow-y-auto">
                <table className="w-full text-xs text-left font-mono">
                  <thead className="bg-slate-950/60 text-slate-400 text-[10px] uppercase border-b border-slate-800 sticky top-0">
                    <tr>
                      <th className="px-3 py-2">Stream</th>
                      <th className="px-3 py-2">EOS Phase</th>
                      <th className="px-3 py-2 text-right">ρ (kg/m³)</th>
                      <th className="px-3 py-2 text-right">Z</th>
                      <th className="px-3 py-2 text-right">Vel (Web vs EOS)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-[11px]">
                    {validation.streamValidations.map((sv) => (
                      <tr key={sv.streamId}>
                        <td className="px-3 py-1.5 font-bold text-cyan-300">{sv.streamId} ({sv.fluid})</td>
                        <td className="px-3 py-1.5 font-sans text-slate-300">{sv.phase_eos}</td>
                        <td className="px-3 py-1.5 text-right text-slate-100">{sv.density_kgm3}</td>
                        <td className="px-3 py-1.5 text-right text-slate-400">{sv.Z}</td>
                        <td className="px-3 py-1.5 text-right">
                          <span className="text-slate-400">{sv.browser_vel_ms}</span> →{' '}
                          <span className="text-emerald-300 font-bold">{sv.rigorous_vel_ms} m/s</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= 3. ASPEN PLUS / HYSYS STREAM CSV ROUND-TRIP IMPORT ================= */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <Upload className="w-4 h-4 text-emerald-400" />
              Aspen Plus / Aspen HYSYS Stream Summary CSV Importer (Round-Trip Sync)
            </h3>
            <p className="text-[11px] text-slate-400">
              Upload or paste a commercial simulator stream table CSV (`FLUEGAS`, `S-01`, `S-07`, `S-24`) to sync process conditions directly into SuperChE&apos;s live 3D plant &amp; FEED docs.
            </p>
          </div>
          <label className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5 text-cyan-400" /> Upload .CSV File
            <input type="file" accept=".csv,.txt" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="space-y-2">
            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full rounded-lg bg-slate-950 border border-slate-700 p-2.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-blue-500"
            />
            <button
              onClick={handleParseAspenCSV}
              disabled={!health}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-semibold"
            >
              Parse Aspen/HYSYS CSV via Python Backend
            </button>
          </div>

          <div className="rounded-lg bg-slate-950 border border-slate-800 p-3 space-y-2 text-xs">
            <div className="text-[10px] font-mono uppercase text-slate-400 font-bold">
              Parsed Simulator Sync Preview
            </div>
            {!aspenImport ? (
              <div className="text-slate-500 text-[11px] py-4">
                Click &quot;Parse Aspen/HYSYS CSV&quot; (loaded with a 750 TPD Liquefaction sample run) or upload your own CSV export.
              </div>
            ) : (
              <div className="space-y-2">
                <div className="text-emerald-400 font-mono text-[11px]">
                  Matched {aspenImport.importedCount} simulator streams → Detected Design Basis Updates:
                </div>
                <pre className="p-2 rounded bg-slate-900 border border-slate-800 text-[11px] font-mono text-cyan-300 overflow-x-auto">
                  {JSON.stringify(aspenImport.suggestedBasisPatch, null, 2)}
                </pre>
                <button
                  onClick={() => {
                    onApplyBasisPatch(aspenImport.suggestedBasisPatch);
                    setSyncApplied(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {syncApplied ? 'Synced to Live 3D Plant!' : 'Sync Conditions to Live 3D Plant'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
