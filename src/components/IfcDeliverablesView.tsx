import React, { useMemo, useState } from 'react';
import {
  buildCauseEffectMatrix,
  buildElectricalSld,
  buildReliefRegister,
  buildSpoolBom,
  computeAsmeVessels,
  downloadAsmeVesselsCSV,
  downloadElectricalLoadsCSV,
  downloadIsogenPCF,
  downloadReliefRegisterCSV,
  generateIsogenPCF,
} from '../engine/ifcEngineeringEngine';
import { SolvedPlantModel } from '../engine/types';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCode2,
  HardHat,
  ShieldAlert,
  Wrench,
  Zap,
} from 'lucide-react';

interface IfcDeliverablesViewProps {
  model: SolvedPlantModel;
  onSelectEquipment: (id: string) => void;
  onSelectStream: (id: string) => void;
}

type IfcSubTab = 'VESSELS' | 'RELIEF_CE' | 'ELECTRICAL' | 'PCF_ISO';

export const IfcDeliverablesView: React.FC<IfcDeliverablesViewProps> = ({
  model,
  onSelectEquipment,
  onSelectStream,
}) => {
  const [subTab, setSubTab] = useState<IfcSubTab>('VESSELS');
  const [pcfLineFilter, setPcfLineFilter] = useState<string>('ALL');

  const vessels = useMemo(() => computeAsmeVessels(model), [model]);
  const reliefs = useMemo(() => buildReliefRegister(model, vessels), [model, vessels]);
  const ceMatrix = useMemo(() => buildCauseEffectMatrix(model), [model]);
  const sld = useMemo(() => buildElectricalSld(model), [model]);
  const spoolBom = useMemo(() => buildSpoolBom(model), [model]);

  const pcfPreview = useMemo(() => {
    const raw = generateIsogenPCF(model, pcfLineFilter === 'ALL' ? undefined : pcfLineFilter);
    const lines = raw.split('\n');
    return lines.length > 90
      ? [...lines.slice(0, 90), `... (${lines.length - 90} more lines — click Download .PCF for complete file)`].join('\n')
      : raw;
  }, [model, pcfLineFilter]);

  const totalEmptyWt = Math.round(vessels.reduce((a, v) => a + v.emptyWeight_t, 0) * 10) / 10;
  const totalOperWt = Math.round(vessels.reduce((a, v) => a + v.operatingWeight_t, 0) * 10) / 10;
  const totalPipeLen = Math.round(spoolBom.reduce((a, b) => a + b.length_m, 0) * 10) / 10;
  const totalSpools = spoolBom.reduce((a, b) => a + b.spoolCount, 0);
  const totalFieldWelds = spoolBom.reduce((a, b) => a + b.fieldWelds, 0);
  const totalShopWelds = spoolBom.reduce((a, b) => a + b.shopWelds, 0);

  return (
    <div className="w-full h-full overflow-y-auto bg-[#080d1a] p-5 space-y-5">
      {/* Header & Sub-Tab Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
            <HardHat className="w-5 h-5 text-amber-400" />
            IFC Detailed Engineering Pack — {model.plantCode} ({model.activeCaseId})
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            ASME Sec. VIII Div. 1 mechanical calculations, full-plant API 520/521 relief &amp; IEC 61511 C&amp;E matrix, Electrical SLD/MCC loads, and ISOGEN .PCF fabrication isometrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
          {[
            { id: 'VESSELS' as IfcSubTab, label: `ASME VIII Vessels (${vessels.length})`, icon: <Wrench className="w-3.5 h-3.5" /> },
            { id: 'RELIEF_CE' as IfcSubTab, label: `Relief (${reliefs.length}) & C&E (SIL)`, icon: <ShieldAlert className="w-3.5 h-3.5" /> },
            { id: 'ELECTRICAL' as IfcSubTab, label: `Electrical SLD (${sld.mainTxRating_MVA} MVA)`, icon: <Zap className="w-3.5 h-3.5" /> },
            { id: 'PCF_ISO' as IfcSubTab, label: `ISOGEN .PCF (${spoolBom.length} Lines)`, icon: <FileCode2 className="w-3.5 h-3.5" /> },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all ${
                subTab === t.id
                  ? 'bg-amber-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ================= SUB-TAB 1: ASME SECTION VIII DIV. 1 VESSELS ================= */}
      {subTab === 'VESSELS' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono">
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
              <div className="text-[10px] text-slate-400 uppercase">Code Pressure Vessels</div>
              <div className="text-xl font-bold text-cyan-300 mt-1">{vessels.length} Units</div>
              <div className="text-[10px] text-slate-500">ASME Sec. VIII Div. 1 UG-27/32</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
              <div className="text-[10px] text-slate-400 uppercase">Empty / Operating Weight</div>
              <div className="text-xl font-bold text-amber-300 mt-1">
                {totalEmptyWt} / {totalOperWt} t
              </div>
              <div className="text-[10px] text-slate-500">Foundation &amp; crane lift basis</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
              <div className="text-[10px] text-slate-400 uppercase">PWHT / API 945 Flagged</div>
              <div className="text-xl font-bold text-orange-300 mt-1">
                {vessels.filter((v) => v.pwhtReq).length} Vessels
              </div>
              <div className="text-[10px] text-slate-500">Amine SCC / CrMo / t ≥ 38mm</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
              <div className="text-[10px] text-slate-400 uppercase">UCS-66 Impact Test Req</div>
              <div className="text-xl font-bold text-rose-300 mt-1">
                {vessels.filter((v) => v.impactTestReq).length} Vessels
              </div>
              <div className="text-[10px] text-slate-500">MDMT ≤ -29°C / CO₂ JT dry-ice</div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-100">
                ASME Section VIII Div. 1 Shell/Head Wall Thickness, MAWP, Hydrotest &amp; MDMT Schedule
              </div>
              <button
                onClick={() => downloadAsmeVesselsCSV(model, vessels)}
                className="px-2.5 py-1 rounded text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" /> Export ASME VIII CSV
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left font-mono">
                <thead className="bg-slate-950/70 text-[10px] uppercase text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2">Tag</th>
                    <th className="px-3 py-2">Service / ASME Spec</th>
                    <th className="px-3 py-2 text-right">P_des / T / MDMT</th>
                    <th className="px-3 py-2 text-right">S (MPa) / E / CA</th>
                    <th className="px-3 py-2 text-right">ID × L (mm)</th>
                    <th className="px-3 py-2 text-right">Shell / Head (mm)</th>
                    <th className="px-3 py-2 text-right">MAWP / Hydro (barg)</th>
                    <th className="px-3 py-2 text-right">Wt Empty/Op (t)</th>
                    <th className="px-3 py-2">Code Requirements</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {vessels.map((v) => (
                    <tr
                      key={v.tag}
                      onClick={() => onSelectEquipment(v.tag)}
                      className="hover:bg-slate-800/60 cursor-pointer"
                    >
                      <td className="px-3 py-2 font-bold text-cyan-300">{v.tag}</td>
                      <td className="px-3 py-2">
                        <div className="font-sans text-slate-100 font-medium">{v.name}</div>
                        <div className="text-[10px] text-slate-400">{v.asmeSpec}</div>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span className="text-slate-100">{v.designP_barg}b</span> ·{' '}
                        <span className="text-orange-300">{v.designT_C}°C</span>
                        <div className={`text-[10px] ${v.minDesignT_C <= -29 ? 'text-rose-400 font-bold' : 'text-slate-500'}`}>
                          MDMT {v.minDesignT_C}°C
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right text-slate-300">
                        {v.allowableStress_MPa} / {v.jointEfficiency} / {v.corrosionAllowance_mm}mm
                      </td>
                      <td className="px-3 py-2 text-right text-slate-300">
                        {v.diameter_mm} × {v.heightOrLen_mm}
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-emerald-300">
                        {v.selectedShellThk_mm} / {v.selectedHeadThk_mm}
                        <div className="text-[10px] font-normal text-slate-500">calc {v.calcShellThk_mm}</div>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span className="text-amber-300 font-bold">{v.mawp_barg}</span> /{' '}
                        <span className="text-sky-300">{v.hydrotestP_barg}</span>
                      </td>
                      <td className="px-3 py-2 text-right text-slate-200">
                        {v.emptyWeight_t} / {v.operatingWeight_t}
                      </td>
                      <td className="px-3 py-2 font-sans text-[11px] text-slate-300">{v.codeNotes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 2: FULL-PLANT API 520 RELIEF & IEC 61511 C&E MATRIX ================= */}
      {subTab === 'RELIEF_CE' && (
        <div className="space-y-5">
          {/* Full-Plant Relief Register */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-100 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400" />
                Full-Plant API 520 / 521 Relief Device Register ({reliefs.length} PSV / TSV Devices — Every Vessel, HX &amp; Compressor Protected)
              </div>
              <button
                onClick={() => downloadReliefRegisterCSV(model, reliefs)}
                className="px-2.5 py-1 rounded text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" /> Export Relief CSV
              </button>
            </div>
            <div className="overflow-x-auto max-h-80">
              <table className="w-full text-xs text-left font-mono">
                <thead className="bg-slate-950/80 text-[10px] uppercase text-slate-400 border-b border-slate-800 sticky top-0">
                  <tr>
                    <th className="px-3 py-2">PSV / TSV</th>
                    <th className="px-3 py-2">Protected Equip.</th>
                    <th className="px-3 py-2">Governing API 521 Scenario</th>
                    <th className="px-3 py-2 text-right">Set P (barg)</th>
                    <th className="px-3 py-2 text-right">Load (t/h)</th>
                    <th className="px-3 py-2 text-right">Req Area (cm²)</th>
                    <th className="px-3 py-2 text-center">API 526 Orifice</th>
                    <th className="px-3 py-2">Discharge / Lock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {reliefs.map((r) => (
                    <tr
                      key={r.psvTag}
                      onClick={() => onSelectEquipment(r.protectedTag)}
                      className="hover:bg-slate-800/60 cursor-pointer"
                    >
                      <td className="px-3 py-1.5 font-bold text-rose-300">{r.psvTag}</td>
                      <td className="px-3 py-1.5">
                        <span className="font-bold text-cyan-300">{r.protectedTag}</span>{' '}
                        <span className="font-sans text-slate-300 text-[11px]">{r.protectedName}</span>
                      </td>
                      <td className="px-3 py-1.5 font-sans text-slate-300 text-[11px]">{r.governingCase}</td>
                      <td className="px-3 py-1.5 text-right text-amber-300">{r.setPressure_barg}</td>
                      <td className="px-3 py-1.5 text-right text-slate-100">{r.reliefLoad_tph}</td>
                      <td className="px-3 py-1.5 text-right text-slate-300">{r.reqArea_cm2}</td>
                      <td className="px-3 py-1.5 text-center">
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-200 font-bold">
                          {r.apiOrifice} ({r.inletOutletSize})
                        </span>
                      </td>
                      <td className="px-3 py-1.5 font-sans text-[11px] text-slate-400">
                        <span className="text-slate-200">{r.dischargeTo}</span> · {r.lockSpec}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* IEC 61511 Cause & Effect (C&E) SIL Matrix */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <div className="text-xs font-bold text-slate-100 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                IEC 61511 Safety Instrumented System (SIS) Cause &amp; Effect Matrix — {model.plantCode}
              </div>
              <span className="text-[10px] font-mono text-emerald-300 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> SIL-1 / SIL-2 / SIL-3 Interlocks Mapped
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left font-mono">
                <thead className="bg-slate-950/70 text-[10px] uppercase text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2">SIF / Cause</th>
                    <th className="px-3 py-2">Initiating Trip Condition</th>
                    <th className="px-2 py-2 text-center">Trip SP</th>
                    <th className="px-2 py-2 text-center">SIL / Vote</th>
                    {ceMatrix.effects.map((ef) => (
                      <th key={ef.id} className="px-2 py-2 text-center border-l border-slate-800">
                        <div className="text-cyan-300 font-bold">{ef.tag}</div>
                        <div className="text-[9px] font-sans normal-case text-slate-500">{ef.label}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {ceMatrix.rows.map((row) => (
                    <tr key={row.sifId} className="hover:bg-slate-800/40">
                      <td className="px-3 py-2">
                        <span className="font-bold text-amber-300">{row.sifId}</span>
                        <div className="text-[10px] text-cyan-300">{row.causeTag}</div>
                      </td>
                      <td className="px-3 py-2 font-sans text-slate-200 text-[11px]">{row.causeDescription}</td>
                      <td className="px-2 py-2 text-center text-orange-300">{row.setpoint}</td>
                      <td className="px-2 py-2 text-center">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            row.sil === 'SIL-3'
                              ? 'bg-red-500/25 text-red-200 border border-red-500/50'
                              : row.sil === 'SIL-2'
                              ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                              : 'bg-sky-500/20 text-sky-200 border border-sky-500/40'
                          }`}
                        >
                          {row.sil} ({row.voting})
                        </span>
                      </td>
                      {ceMatrix.effects.map((ef) => {
                        const act = row.actions[ef.id] || '';
                        return (
                          <td key={ef.id} className="px-2 py-2 text-center border-l border-slate-800/80">
                            {act && (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  act === 'TRIP' || act === 'CLOSE'
                                    ? 'bg-rose-600/30 text-rose-200 border border-rose-500/50'
                                    : act === 'OPEN'
                                    ? 'bg-amber-600/30 text-amber-200 border border-amber-500/50'
                                    : 'bg-slate-700 text-slate-200'
                                }`}
                              >
                                {act}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 3: ELECTRICAL SLD & MCC LOAD LIST ================= */}
      {subTab === 'ELECTRICAL' && (
        <div className="space-y-4">
          {/* Live Interactive SVG Single-Line Diagram */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-100 flex items-center gap-2">
                <Zap className="w-4 h-4 text-yellow-400" />
                Live Electrical Single-Line Diagram (SLD) — {sld.utilityTie_kV} kV Utility Tie · {sld.mainTxRating_MVA} MVA Main Transformer (125% Peak Basis)
              </div>
              <button
                onClick={() => downloadElectricalLoadsCSV(model, sld)}
                className="px-2.5 py-1 rounded text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" /> Export Load List CSV
              </button>
            </div>

            <svg viewBox="0 0 920 275" className="w-full h-64 bg-slate-950 rounded-lg border border-slate-800">
              {/* Utility Grid Tie */}
              <rect x="370" y="12" width="180" height="32" rx="6" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.5" />
              <text x="460" y="32" textAnchor="middle" fill="#7dd3fc" fontSize="11" fontFamily="monospace" fontWeight="bold">
                UTILITY GRID {sld.utilityTie_kV} kV 3Φ 60Hz
              </text>
              <line x1="460" y1="44" x2="460" y2="66" stroke="#38bdf8" strokeWidth="2" />
              {/* Main Breaker 52-M */}
              <rect x="448" y="66" width="24" height="16" fill="#0f172a" stroke="#ef4444" strokeWidth="1.5" />
              <text x="480" y="78" fill="#fca5a5" fontSize="9" fontFamily="monospace">52-M (MV CB)</text>
              <line x1="460" y1="82" x2="460" y2="96" stroke="#38bdf8" strokeWidth="2" />
              {/* Main Transformer TX-01 */}
              <circle cx="460" cy="106" r="10" fill="none" stroke="#facc15" strokeWidth="1.8" />
              <circle cx="460" cy="118" r="10" fill="none" stroke="#facc15" strokeWidth="1.8" />
              <text x="480" y="114" fill="#fde047" fontSize="10" fontFamily="monospace" fontWeight="bold">
                TX-01: {sld.mainTxRating_MVA} MVA ({sld.utilityTie_kV}→4.16 kV)
              </text>
              <line x1="460" y1="128" x2="460" y2="148" stroke="#facc15" strokeWidth="2.5" />

              {/* Main Distribution Busbar */}
              <line x1="120" y1="148" x2="800" y2="148" stroke="#facc15" strokeWidth="4" />
              <text x="125" y="142" fill="#facc15" fontSize="9" fontFamily="monospace" fontWeight="bold">
                MAIN PLANT MV BUS · DEMAND: {(sld.totalDemand_kVA / 1000).toFixed(2)} MVA ({sld.peakPlantPower_MW} MWe)
              </text>

              {/* Branch 1: PEM Rectifier or Large MV Motors */}
              <line x1="170" y1="148" x2="170" y2="180" stroke="#a855f7" strokeWidth="2" />
              <rect x="60" y="180" width="220" height="78" rx="6" fill="#1e1b4b" stroke="#a855f7" strokeWidth="1.5" />
              <text x="170" y="198" textAnchor="middle" fill="#d8b4fe" fontSize="10" fontFamily="monospace" fontWeight="bold">
                {sld.rectifierLoad_kW > 0 ? '13.8 kV PEM H₂ RECTIFIER' : '4.16 kV MV SWITCHGEAR (A)'}
              </text>
              <text x="170" y="216" textAnchor="middle" fill="#ffffff" fontSize="13" fontFamily="monospace" fontWeight="bold">
                {sld.rectifierLoad_kW > 0 ? `${(sld.rectifierLoad_kW / 1000).toFixed(2)} MWe DC` : `${sld.mvBusLoad_kW} kW`}
              </text>
              <text x="170" y="236" textAnchor="middle" fill="#c084fc" fontSize="9" fontFamily="monospace">
                {sld.rectifierLoad_kW > 0 ? '12-Pulse Thyristor · Harmonics IEEE 519' : 'CO₂ Comp / Heat Pump / MV VFDs'}
              </text>

              {/* Branch 2: 4.16 kV MV Switchgear */}
              <line x1="460" y1="148" x2="460" y2="180" stroke="#38bdf8" strokeWidth="2" />
              <rect x="350" y="180" width="220" height="78" rx="6" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
              <text x="460" y="198" textAnchor="middle" fill="#7dd3fc" fontSize="10" fontFamily="monospace" fontWeight="bold">
                4.16 kV MV MOTOR BUS (≥250 kW)
              </text>
              <text x="460" y="216" textAnchor="middle" fill="#ffffff" fontSize="13" fontFamily="monospace" fontWeight="bold">
                {sld.mvBusLoad_kW.toLocaleString()} kW
              </text>
              <text x="460" y="236" textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily="monospace">
                {sld.generationOffset_kW > 0
                  ? `STG-501 Offset: -${sld.generationOffset_kW} kW Gen`
                  : `${sld.loads.filter((l) => l.bus === '4.16kV MV Switchgear').length} MV Feeders (VFD)`}
              </text>

              {/* Branch 3: 480V LV MCC + 120V SIS UPS */}
              <line x1="740" y1="148" x2="740" y2="180" stroke="#10b981" strokeWidth="2" />
              <rect x="630" y="180" width="220" height="78" rx="6" fill="#064e3b" fillOpacity="0.35" stroke="#10b981" strokeWidth="1.5" />
              <text x="740" y="198" textAnchor="middle" fill="#6ee7b7" fontSize="10" fontFamily="monospace" fontWeight="bold">
                480V LV MCC + 120V SIS UPS
              </text>
              <text x="740" y="216" textAnchor="middle" fill="#ffffff" fontSize="13" fontFamily="monospace" fontWeight="bold">
                {sld.lvBusLoad_kW.toLocaleString()} kW
              </text>
              <text x="740" y="236" textAnchor="middle" fill="#a7f3d0" fontSize="9" fontFamily="monospace">
                TX-02 (4.16kV→480V) · Pumps, Fans, DCS/SIS
              </text>
            </svg>
          </div>

          {/* Electrical Load Schedule Table */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 text-xs font-bold text-slate-100">
              NEC / IEC Electrical Load List, Starter Schedule &amp; Hazardous Area Classification (120% Peak Case)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left font-mono">
                <thead className="bg-slate-950/70 text-[10px] uppercase text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2">Tag</th>
                    <th className="px-3 py-2">Load / Service</th>
                    <th className="px-3 py-2">Bus / Voltage</th>
                    <th className="px-3 py-2">Starter</th>
                    <th className="px-3 py-2 text-right">Shaft / Motor (kW)</th>
                    <th className="px-3 py-2 text-right">FLA (A)</th>
                    <th className="px-3 py-2 text-right">Demand (kVA)</th>
                    <th className="px-3 py-2">Power Cable</th>
                    <th className="px-3 py-2">NEC Area Class</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {sld.loads.map((l) => (
                    <tr
                      key={l.tag}
                      onClick={() => l.tag !== 'UPS-501' && onSelectEquipment(l.tag)}
                      className="hover:bg-slate-800/60 cursor-pointer"
                    >
                      <td className="px-3 py-1.5 font-bold text-yellow-300">{l.tag}</td>
                      <td className="px-3 py-1.5 font-sans text-slate-200">{l.name}</td>
                      <td className="px-3 py-1.5 text-cyan-300 text-[11px]">{l.bus}</td>
                      <td className="px-3 py-1.5 text-slate-300 text-[11px]">{l.starterType}</td>
                      <td className="px-3 py-1.5 text-right">
                        <span className="text-slate-100 font-bold">{l.shaftPower_kW}</span> /{' '}
                        <span className="text-slate-400">{l.motorNameplate_kW}</span>
                      </td>
                      <td className="px-3 py-1.5 text-right text-amber-300">{l.fla_A}</td>
                      <td className="px-3 py-1.5 text-right text-emerald-300">{l.demand_kVA}</td>
                      <td className="px-3 py-1.5 text-[10px] text-slate-300">{l.cableSpec}</td>
                      <td className="px-3 py-1.5 font-sans text-[10px] text-slate-400">{l.hazAreaClass}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 4: ISOGEN .PCF PIPING EXPORT & SPOOL BOM ================= */}
      {subTab === 'PCF_ISO' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono">
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
              <div className="text-[10px] text-slate-400 uppercase">Total Routed Pipe</div>
              <div className="text-xl font-bold text-cyan-300 mt-1">{totalPipeLen} m</div>
              <div className="text-[10px] text-slate-500">{spoolBom.length} Process &amp; Utility Lines</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
              <div className="text-[10px] text-slate-400 uppercase">Fabrication Spools</div>
              <div className="text-xl font-bold text-emerald-300 mt-1">{totalSpools} Spools</div>
              <div className="text-[10px] text-slate-500">9m max shipping spool length</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
              <div className="text-[10px] text-slate-400 uppercase">Shop / Field Welds</div>
              <div className="text-xl font-bold text-amber-300 mt-1">
                {totalShopWelds} / {totalFieldWelds}
              </div>
              <div className="text-[10px] text-slate-500">ASME B31.3 NDE / RT basis</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 flex flex-col justify-between">
              <div className="text-[10px] text-slate-400 uppercase">ISOGEN / Spoolgen Export</div>
              <button
                onClick={() => downloadIsogenPCF(model, pcfLineFilter === 'ALL' ? undefined : pcfLineFilter)}
                className="mt-1.5 py-1.5 px-3 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-sans font-semibold text-xs flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Download {pcfLineFilter === 'ALL' ? 'All-Lines' : pcfLineFilter} .PCF
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* Spool Fabrication BOM Table */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-100">
                  Piping Spool Fabrication BOM (Click Row to Filter .PCF)
                </span>
                {pcfLineFilter !== 'ALL' && (
                  <button
                    onClick={() => setPcfLineFilter('ALL')}
                    className="text-[10px] font-mono text-cyan-400 hover:underline"
                  >
                    Show All Lines
                  </button>
                )}
              </div>
              <div className="overflow-x-auto max-h-96">
                <table className="w-full text-xs text-left font-mono">
                  <thead className="bg-slate-950/80 text-[10px] uppercase text-slate-400 border-b border-slate-800 sticky top-0">
                    <tr>
                      <th className="px-2.5 py-2">Line</th>
                      <th className="px-2.5 py-2">Spec / Sch</th>
                      <th className="px-2.5 py-2 text-right">NPS</th>
                      <th className="px-2.5 py-2 text-right">Len (m)</th>
                      <th className="px-2.5 py-2 text-right">Spools</th>
                      <th className="px-2.5 py-2 text-right">Elb/Flg</th>
                      <th className="px-2.5 py-2 text-right">Welds S/F</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-[11px]">
                    {spoolBom.map((b) => (
                      <tr
                        key={b.streamId}
                        onClick={() => {
                          setPcfLineFilter(b.streamId);
                          onSelectStream(b.streamId);
                        }}
                        className={`cursor-pointer hover:bg-slate-800/60 ${
                          pcfLineFilter === b.streamId ? 'bg-cyan-950/50' : ''
                        }`}
                      >
                        <td className="px-2.5 py-1.5 font-bold text-cyan-300">
                          {b.streamId}
                          <div className="text-[9px] font-normal text-slate-500">{b.lineNumber}</div>
                        </td>
                        <td className="px-2.5 py-1.5 text-slate-300">
                          {b.pipeSpec} · {b.schedule}
                        </td>
                        <td className="px-2.5 py-1.5 text-right text-slate-100">{b.nps_in}&quot;</td>
                        <td className="px-2.5 py-1.5 text-right text-slate-200">{b.length_m}</td>
                        <td className="px-2.5 py-1.5 text-right text-emerald-300 font-bold">{b.spoolCount}</td>
                        <td className="px-2.5 py-1.5 text-right text-slate-300">
                          {b.elbows}/{b.flanges}
                        </td>
                        <td className="px-2.5 py-1.5 text-right text-amber-300">
                          {b.shopWelds}/{b.fieldWelds}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Live ISOGEN .PCF Preview */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-100">
                  Live ISOGEN .PCF Preview (Plant 3D / Spoolgen / CAESAR II)
                </span>
                <select
                  value={pcfLineFilter}
                  onChange={(e) => setPcfLineFilter(e.target.value)}
                  className="bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-[11px] font-mono text-cyan-300"
                >
                  <option value="ALL">ALL LINES ({spoolBom.length})</option>
                  {spoolBom.map((b) => (
                    <option key={b.streamId} value={b.streamId}>
                      {b.streamId} — {b.lineNumber}
                    </option>
                  ))}
                </select>
              </div>
              <pre className="p-3 text-[11px] font-mono text-emerald-300/90 bg-slate-950/90 overflow-auto max-h-96 leading-relaxed">
                {pcfPreview}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
