import React, { useEffect, useMemo, useState } from 'react';
import { getCaseDef, getPackageColor } from '../engine/plantRegistry';
import { requestDisclaimerDownload } from '../engine/engineeringDisclaimer';
import {
  buildCostEstimate,
  buildDefaultOpenPoints,
  buildDesignBasisReferences,
  buildEngineeringGaps,
  buildInstrumentIndex,
  OpenPointItem,
} from '../engine/docGenerator';
import {
  exportCostEstimateCSV,
  exportEquipmentListCSV,
  exportInstrumentIndexCSV,
  exportMasterEngineeringBookMD,
} from '../engine/exporters';
import {
  downloadPlantMdFile,
  generatePlantMdDocs,
  PLANT_MD_DOC_META,
  PlantMdDocKey,
} from '../engine/plantMdDocsGenerator';
import { buildStandaloneHtmlDocument, MarkdownHtmlView } from './MarkdownHtmlView';
import { DesignCalcsWorkbench } from './DesignCalcsWorkbench';
import {
  DesignCalcsJumpTarget,
  DesignCalcsWorkbenchState,
  loadDesignCalcsState,
  saveDesignCalcsState,
} from '../engine/designCalcsEngine';
import {
  DesignBasis,
  EngineeringBranch,
  EquipmentParamOverride,
  SolvedPlantModel,
} from '../engine/types';
import {
  AlertCircle,
  BookOpen,
  Check,
  ClipboardCheck,
  ClipboardList,
  Copy,
  Cpu,
  DollarSign,
  Download,
  FileCode2,
  FileText,
  Flame,
  Gauge,
  ListChecks,
  Plus,
  ShieldAlert,
  Sliders,
  Wrench,
  Zap,
} from 'lucide-react';

type DocSectionId =
  | 'DESIGN_BASIS'
  | 'PROCESS_DESC'
  | 'EQUIP_LIST'
  | 'INST_VALVES'
  | 'CONTROL_NARRATIVE'
  | 'UTILITIES'
  | 'SAFETY'
  | 'COST_EST'
  | 'OPEN_POINTS'
  | 'GAPS'
  | 'SOPS'
  | 'MD_DOCS';

interface DocumentationViewProps {
  model: SolvedPlantModel;
  activeBranch: EngineeringBranch;
  onSelectEquipment: (eqId: string) => void;
  onUpdateOverride?: (eqId: string, patch: Partial<EquipmentParamOverride>) => void;
  onChangeBasis?: (patch: Partial<DesignBasis>) => void;
  designCalcsJump?: DesignCalcsJumpTarget | null;
  onLocateIn3D?: (eqId: string) => void;
}

const DOC_SECTIONS: { id: DocSectionId; num: string; title: string; icon: React.ReactNode }[] = [
  { id: 'DESIGN_BASIS', num: '01', title: 'Design Basis (DBM)', icon: <FileText className="w-3.5 h-3.5" /> },
  { id: 'PROCESS_DESC', num: '02', title: 'Process Description', icon: <BookOpen className="w-3.5 h-3.5" /> },
  { id: 'EQUIP_LIST', num: '03', title: 'Equipment List', icon: <Wrench className="w-3.5 h-3.5" /> },
  { id: 'INST_VALVES', num: '04', title: 'Instruments & Control Valves', icon: <Gauge className="w-3.5 h-3.5" /> },
  { id: 'CONTROL_NARRATIVE', num: '05', title: 'Control Narrative', icon: <Sliders className="w-3.5 h-3.5" /> },
  { id: 'UTILITIES', num: '06', title: 'Utilities Summary', icon: <Zap className="w-3.5 h-3.5" /> },
  { id: 'SAFETY', num: '07', title: 'Process Safety & HAZOP', icon: <ShieldAlert className="w-3.5 h-3.5" /> },
  { id: 'COST_EST', num: '08', title: 'Cost Est. (Class 3 & 2)', icon: <DollarSign className="w-3.5 h-3.5" /> },
  { id: 'OPEN_POINTS', num: '09', title: 'Open Points Register', icon: <AlertCircle className="w-3.5 h-3.5" /> },
  { id: 'GAPS', num: '10', title: 'Engineering Gaps', icon: <ClipboardList className="w-3.5 h-3.5" /> },
  { id: 'SOPS', num: '11', title: 'Operations SOPs', icon: <ListChecks className="w-3.5 h-3.5" /> },
  { id: 'MD_DOCS', num: '12', title: 'Plant-as-Code (.md)', icon: <FileCode2 className="w-3.5 h-3.5" /> },
];

export const DocumentationView: React.FC<DocumentationViewProps> = ({
  model,
  activeBranch,
  onSelectEquipment,
  onUpdateOverride,
  onChangeBasis,
  designCalcsJump,
  onLocateIn3D,
}) => {
  const [activeDoc, setActiveDoc] = useState<DocSectionId>('DESIGN_BASIS');
  const [instFilter, setInstFilter] = useState<string>('ALL');
  const [pkgFilter, setPkgFilter] = useState<string>('ALL');
  const [customOpenPoints, setCustomOpenPoints] = useState<OpenPointItem[]>([]);
  const [statusOverrides, setStatusOverrides] = useState<Record<string, OpenPointItem['status']>>({});
  const [newOpTitle, setNewOpTitle] = useState('');
  const [newOpDisc, setNewOpDisc] = useState<OpenPointItem['discipline']>('Process');
  const [selectedMdFile, setSelectedMdFile] = useState<PlantMdDocKey>('design-summary.md');
  const [mdRenderMode, setMdRenderMode] = useState<'HTML' | 'RAW' | 'WORKBENCH'>('HTML');
  const [copiedMd, setCopiedMd] = useState(false);
  const [designCalcsState, setDesignCalcsState] = useState<DesignCalcsWorkbenchState>(() =>
    loadDesignCalcsState(model.plantId)
  );

  useEffect(() => {
    setDesignCalcsState(loadDesignCalcsState(model.plantId));
  }, [model.plantId]);

  useEffect(() => {
    if (!designCalcsJump) return;
    setActiveDoc('MD_DOCS');
    setSelectedMdFile('design-calcs.md');
    setMdRenderMode(designCalcsJump.mode);
  }, [designCalcsJump?.nonce]);

  const handleChangeDesignCalcsState = (next: DesignCalcsWorkbenchState) => {
    setDesignCalcsState(next);
    saveDesignCalcsState(model.plantId, next);
  };

  const handleApplyWorkbenchToLivePlant = (
    eqOverrides: Record<string, EquipmentParamOverride>,
    basisPatch?: Partial<DesignBasis>
  ) => {
    if (onUpdateOverride) {
      for (const [eqId, patch] of Object.entries(eqOverrides)) {
        onUpdateOverride(eqId, patch);
      }
    }
    if (basisPatch && onChangeBasis) {
      onChangeBasis(basisPatch);
    }
  };

  const { basis, active, allCases } = model;
  const kNom = allCases.NOMINAL.kpis;
  const k50 = allCases.TURNDOWN_50.kpis;
  const k120 = allCases.TURNUP_120.kpis;
  const isLiq = basis.co2ExportMode === 'LIQUEFACTION_MINUS28C';
  const isSaf = model.plantId === 'BIOGAS_SAF';
  const isDac = model.plantId === 'DAC_TSA';
  const isNanoCu = model.plantId === 'NANO_CU';

  const instruments = useMemo(() => buildInstrumentIndex(model), [model]);
  const cost = useMemo(() => buildCostEstimate(model), [model]);
  const gaps = useMemo(() => buildEngineeringGaps(model), [model]);
  const references = useMemo(() => buildDesignBasisReferences(model), [model]);
  const activeMdDocs = useMemo(
    () => generatePlantMdDocs(model, designCalcsState),
    [model, designCalcsState]
  );
  const activeMdDoc = activeMdDocs[selectedMdFile] ?? activeMdDocs['design-summary.md'];

  const openPoints = useMemo(() => {
    const base = buildDefaultOpenPoints(model);
    return [...base, ...customOpenPoints].map((o) => ({
      ...o,
      status: statusOverrides[o.id] ?? o.status,
    }));
  }, [model, customOpenPoints, statusOverrides]);

  const cycleOpStatus = (id: string, cur: OpenPointItem['status']) => {
    const next: OpenPointItem['status'] =
      cur === 'Open' ? 'In Review' : cur === 'In Review' ? 'Closed' : 'Open';
    setStatusOverrides((prev) => ({ ...prev, [id]: next }));
  };

  const handleAddOpenPoint = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOpTitle.trim()) return;
    const nextNum = openPoints.length + 1;
    setCustomOpenPoints((prev) => [
      ...prev,
      {
        id: `OP-${String(nextNum).padStart(2, '0')}`,
        discipline: newOpDisc,
        priority: 'Medium',
        status: 'Open',
        title: newOpTitle.trim(),
        detail: 'Added interactively by project engineer during FEED/EPC review.',
        owner: `${newOpDisc} Lead`,
        targetGate: 'IFA',
      },
    ]);
    setNewOpTitle('');
  };

  const eqById = (id: string) => active.equipment.find((e) => e.id === id);

  const TagBtn: React.FC<{ id: string; label?: string }> = ({ id, label }) => {
    const eq = eqById(id);
    return (
      <button
        onClick={() => onSelectEquipment(id)}
        className="font-mono font-bold text-cyan-300 hover:text-amber-300 underline decoration-cyan-700 mx-0.5"
      >
        {label ?? eq?.tag ?? id}
      </button>
    );
  };

  return (
    <div className="w-full h-full flex bg-[#080d1a] overflow-hidden">
      {/* Left Document Index Navigator */}
      <div className="w-60 shrink-0 bg-slate-950 border-r border-slate-800 flex flex-col overflow-hidden">
        <div className="px-3.5 py-3 border-b border-slate-800 bg-slate-900/70">
          <div className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
            <ClipboardCheck className="w-4 h-4 text-emerald-400" />
            Live EPC Document Book
          </div>
          <div className="text-[10px] font-mono text-slate-400 mt-0.5">
            {activeBranch.revCode} · {activeBranch.gate} · Auto-Synced from 3D
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {DOC_SECTIONS.map((s) => {
            const isSel = activeDoc === s.id;
            return (
              <button
                key={s.id}
                onClick={() => setActiveDoc(s.id)}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition-colors ${
                  isSel
                    ? 'bg-blue-600 text-white font-semibold shadow'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-slate-100'
                }`}
              >
                <span className={`font-mono text-[10px] ${isSel ? 'text-blue-200' : 'text-slate-500'}`}>
                  {s.num}
                </span>
                {s.icon}
                <span className="truncate">{s.title}</span>
              </button>
            );
          })}
        </nav>

        {/* Export Full Package Button */}
        <div className="p-2.5 border-t border-slate-800 space-y-1.5 bg-slate-900/50">
          <button
            onClick={() => exportMasterEngineeringBookMD(model, activeBranch, openPoints)}
            className="w-full py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow"
          >
            <Download className="w-3.5 h-3.5" /> Export Full 11-Doc Book (.md)
          </button>
          <div className="grid grid-cols-2 gap-1">
            <button
              onClick={() => exportInstrumentIndexCSV(model)}
              className="py-1 px-1.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-mono text-slate-200"
            >
              Inst. CSV
            </button>
            <button
              onClick={() => exportCostEstimateCSV(model)}
              className="py-1 px-1.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-mono text-slate-200"
            >
              Cost C3/C2 CSV
            </button>
          </div>
        </div>
      </div>

      {/* Main Document Reader / Interactive Workspace */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* ================= 01. DESIGN BASIS MEMORANDUM ================= */}
        {activeDoc === 'DESIGN_BASIS' && (
          <div className="max-w-5xl space-y-5">
            <div className="border-b border-slate-800 pb-3 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-mono text-blue-400">DOC 01 · SC-DBM-001 · {activeBranch.revCode} ({activeBranch.gate})</div>
                <h2 className="text-xl font-bold text-slate-100 mt-0.5">Design Basis Memorandum (DBM)</h2>
              </div>
              <span className="text-xs font-mono px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-emerald-400">
                {model.plantCode}: {model.productLabel}
              </span>
            </div>

            {isNanoCu ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-orange-400 font-mono">1.1 Precursor Chemistry &amp; Size Control (US 9,378,861 B2)</h3>
                  <div className="divide-y divide-slate-800 font-mono text-[11px]">
                    {[
                      ['Copper Precursor Feed', `CuCl₂·2H₂O + DBEDA/n-Nonylamine in Anhydrous Triglyme (S-01: ${active.streams.find(s => s.id === 'S-01')?.massFlow_tph} t/h)`],
                      ['Reducing Agent Feed', `Dry 2.0 M NaBH₄ / Dual-Amine in Triglyme (NaBH₄:CuCl₂ = ${basis.nabh4ToCuRatio ?? 3.4}:1 mol/mol)`],
                      ['Reduction Temp & Particle Size', `${basis.nanoCuReactionTemp_C ?? 40} °C isothermal (20 min) → ${kNom.specificReboilerDuty_GJpt} nm Cu(0) NPs`],
                      ['Order of Addition', 'Rapid Heated Cu(II) → NaBH₄ Injection (<5 min under 99.999% Ar)'],
                      ['Cryo Quench & Holding', `${basis.nanoCuQuenchTemp_C ?? -10} °C rapid quench in E-201 (10 min hold in V-202)`],
                      ['Nominal Cu NP Output', `${basis.nanoCuTarget_kgd ?? 100} kg/day (${kNom.co2Captured_tph} kg/h) @ ${basis.nanoCuYield_pct ?? 92}% yield`],
                    ].map(([k, v]) => (
                      <div key={k} className="py-1.5 flex justify-between gap-2">
                        <span className="text-slate-400 font-sans">{k}</span>
                        <span className="text-slate-100 text-right">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-pink-400 font-mono">1.2 Purification, Solvent Recovery &amp; Cold Storage</h3>
                  <div className="divide-y divide-slate-800 font-mono text-[11px]">
                    {[
                      ['Product Formulation', (basis.nanoCuProductMode ?? 'ORGANIC_INK') === 'DRY_POWDER' ? 'Dry Metallic Cu(0) Nanopowder (94 wt% Cu)' : 'Organic Cu NP Ink Dispersion (22 wt% Cu in Toluene/DCHA)'],
                      ['Cold Storage Condition', '-5 °C Positive 99.999% Argon Blanket (TK-301, O₂ < 20 ppmv)'],
                      ['3-Stage Work-Up', '1,000 RPM ATEX Centrifuges (CF-301..303) + 20 kHz Sonication (M-301/302)'],
                      ['Vacuum Solvent Recovery', `C-401 (0.15 bara / 145 °C) + C-402 + 4A Dryer TK-401 (${basis.nanoCuSolventRecycle_pct ?? 92}% recycle)`],
                      ['H₂ Quench Off-Gas Control', 'DI H₂O excess NaBH₄ quench diluted <1 vol% H₂ in Ar → Oxidizer V-501'],
                      ['Hazardous Area / Metallurgy', 'Class I Div 1 Group B (H₂/Hexane) · Hastelloy C-276 Chloride Wetted'],
                    ].map(([k, v]) => (
                      <div key={k} className="py-1.5 flex justify-between gap-2">
                        <span className="text-slate-400 font-sans">{k}</span>
                        <span className="text-slate-100 text-right">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : isDac ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-sky-400 font-mono">1.1 Ambient Air Feedstock &amp; Solid-Amine TVSA Basis</h3>
                  <div className="divide-y divide-slate-800 font-mono text-[11px]">
                    {[
                      ['Feedstock Gas', `Ambient Air (${active.streams.find(s => s.id === 'S-01')?.massFlow_tph?.toLocaleString() ?? '9,584'} t/h)`],
                      ['Ambient Air CO₂ Conc.', `${basis.ambientCO2_ppm ?? 450} ppmv (${active.streams.find(s => s.id === 'S-01')?.co2_wtPct ?? 0.0687} wt% CO₂)`],
                      ['Design Ambient T / RH', `${basis.ambientTemp_C ?? 15} °C / ${basis.ambientRH_pct ?? 75}% RH (${active.streams.find(s => s.id === 'S-01')?.h2o_wtPct ?? 0.787} wt% H₂O)`],
                      ['Design Capture Efficiency', `${basis.dacCaptureFrac_pct ?? 60}% (${kNom.co2Captured_tph} t/h = ${kNom.co2Captured_tpd} TPD CO₂)`],
                      ['Solid Sorbent System', `Solid-Amine Monolith (Δq=${basis.sorbentWorkingCap_molkg ?? 1.2} mol/kg, ${basis.sorbentCycle_min ?? 60}-min TVSA)`],
                      ['TVSA Desorption & Regen Duty', `${basis.desorptionTemp_C ?? 95} °C / ${basis.desorptionVac_bara ?? 0.2} bara · ${basis.dacThermalEnergy_GJpt ?? 8.0} GJ/tCO₂ (${kNom.reboilerDuty_MW} MWth)`],
                    ].map(([k, v]) => (
                      <div key={k} className="py-1.5 flex justify-between gap-2">
                        <span className="text-slate-400 font-sans">{k}</span>
                        <span className="text-slate-100 text-right">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-pink-400 font-mono">1.2 CO₂ Export, Water Harvest &amp; Utility Basis</h3>
                  <div className="divide-y divide-slate-800 font-mono text-[11px]">
                    {[
                      ['Selected Export Mode', isLiq ? 'Ship/Truck Cryogenic Liquefaction' : 'Dense-Phase Class VI Sequestration Pipeline'],
                      ['Product Battery-Limit P / T', isLiq ? '15.5 bara / -28 °C (Liquid)' : `${basis.pipelineExportP_bara} bara / 38 °C (Dense-Phase)`],
                      ['Product Purity / Moisture', '≥ 99.8 mol% CO₂ (dry) · < 30 ppmv H₂O (D-401)'],
                      ['Co-Product Water Harvest', `${active.streams.find(s => s.id === 'S-08')?.massFlow_tph ?? 9.1} t/h (${kNom.primaryProductValue})`],
                      ['Heat Pump Electrification', (basis.dacHeatPumpEnabled ?? true) ? `ON — HP-301 90% Heat @ COP 2.8 (${kNom.heatPumpDuty_MW} MWth)` : 'OFF — 100% Waste Heat / Trim Boiler BLR-301'],
                      ['Cooling Water Supply / Return', `${basis.cwSupplyTemp_C} °C / ${basis.cwSupplyTemp_C + basis.cwDeltaT_C} °C (CT-501, ΔT = ${basis.cwDeltaT_C} K)`],
                    ].map(([k, v]) => (
                      <div key={k} className="py-1.5 flex justify-between gap-2">
                        <span className="text-slate-400 font-sans">{k}</span>
                        <span className="text-slate-100 text-right">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : isSaf ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400 font-mono">1.1 Biogas Feedstock &amp; Synthesis Basis</h3>
                  <div className="divide-y divide-slate-800 font-mono text-[11px]">
                    {[
                      ['Raw Biogas Feed Rate', `${(basis.biogasFlow_Nm3h ?? 10000).toLocaleString()} Nm³/h (50%: ${((basis.biogasFlow_Nm3h ?? 10000) * 0.5).toLocaleString()} | 120%: ${((basis.biogasFlow_Nm3h ?? 10000) * 1.2).toLocaleString()})`],
                      ['Biogas Composition', `${basis.biogasCH4_volPct ?? 60}% CH₄ / ${(99.5 - (basis.biogasCH4_volPct ?? 60)).toFixed(1)}% CO₂ / 0.5% H₂O+H₂S`],
                      ['Reformer Conditions', `ATR Dry/Steam Reforming @ ${basis.reformerTemp_C ?? 880} °C / 24.5 bara`],
                      ['FT Synthesis Conditions', `Cobalt Catalyst @ 225 °C / ${basis.ftPressure_bara ?? 22} bara (${basis.ftCOConversion_pct ?? 78}% CO conv.)`],
                      ['Green H₂ e-SAF Boost', basis.greenH2BoostEnabled ? `ON (${basis.greenH2Boost_MW ?? 18} MWe PEM Electrolyzer)` : 'OFF (Standalone Biogas-Only)'],
                    ].map(([k, v]) => (
                      <div key={k} className="py-1.5 flex justify-between gap-2">
                        <span className="text-slate-400 font-sans">{k}</span>
                        <span className="text-slate-100 text-right">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-pink-400 font-mono">1.2 ASTM D7566 SAF Product &amp; Energy Basis</h3>
                  <div className="divide-y divide-slate-800 font-mono text-[11px]">
                    {[
                      ['Product Specification', 'ASTM D7566 Annex A1 FT-SPK (Jet-A1 50% blend)'],
                      ['SAF Nominal Output', kNom.primaryProductValue ?? `${kNom.co2Captured_tpd} TPD`],
                      ['Product Slate Mode', (basis.safProductMode ?? 'MAX_SAF') === 'MAX_SAF' ? 'Max SAF (72% Jet / 16% RD / 12% Naphtha)' : 'Balanced (52% SAF / 36% RD / 12% Naphtha)'],
                      ['Carbon-to-Liquid Eff.', `${kNom.captureEfficiency_pct}% Biogas Carbon · ${kNom.specificReboilerDuty_GJpt}% LHV`],
                      ['Heat Recovery Steam', `42 bara WHB + 20 bara FT → STG Power Credit (${kNom.steamSavedByHP_pct}%)`],
                    ].map(([k, v]) => (
                      <div key={k} className="py-1.5 flex justify-between gap-2">
                        <span className="text-slate-400 font-sans">{k}</span>
                        <span className="text-slate-100 text-right">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-400 font-mono">1.1 Feedstock &amp; Capture Performance</h3>
                <div className="divide-y divide-slate-800 font-mono text-[11px]">
                  {[
                    ['Nominal Flue Gas Rate', `${basis.flueGasFlow_tph} t/h (50%: ${basis.flueGasFlow_tph * 0.5} | 120%: ${basis.flueGasFlow_tph * 1.2})`],
                    ['Inlet Flue Gas Temp / Press', `${basis.flueGasTemp_C} °C / 1.05 bara`],
                    ['Feed CO₂ / H₂O / Inerts', `${basis.flueGasCO2_wtPct}% / 7.5% / ${(100 - basis.flueGasCO2_wtPct - 7.5).toFixed(1)} wt%`],
                    ['Design Capture Efficiency', `${basis.captureTarget_pct}% (${kNom.co2Captured_tph} t/h = ${kNom.co2Captured_tpd} TPD)`],
                    ['Solvent Formulation', `${basis.amineConc_wtPct} wt% Aqueous MEA (α_lean=${basis.leanLoading}, α_rich=${basis.richLoading})`],
                    ['Specific Reboiler Duty', `${kNom.specificReboilerDuty_GJpt} GJ/tCO₂ (Cross-HX ΔT = ${basis.crossApproachDT_C} °C)`],
                  ].map(([k, v]) => (
                    <div key={k} className="py-1.5 flex justify-between gap-2">
                      <span className="text-slate-400 font-sans">{k}</span>
                      <span className="text-slate-100 text-right">{v}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-pink-400 font-mono">1.2 CO₂ Product Export &amp; Utility Basis</h3>
                <div className="divide-y divide-slate-800 font-mono text-[11px]">
                  {[
                    ['Selected Export Mode', isLiq ? 'Ship/Truck Cryogenic Liquefaction' : 'Dense-Phase Sequestration Pipeline'],
                    ['Product Battery-Limit P / T', isLiq ? '15.5 bara / -28 °C (Liquid)' : `${basis.pipelineExportP_bara} bara / 38 °C (Dense-Phase)`],
                    ['Product Purity / Moisture', '≥ 99.7 mol% CO₂ (dry) · < 25 ppmv H₂O'],
                    ['LP Steam Supply Spec', `3.5 bara sat. (139 °C) · Net ${kNom.lpSteamFlow_tph} t/h`],
                    ['Heat Pump Integration', basis.heatPumpEnabled ? `ON (${basis.heatPumpShare_pct}% Reboiler Share, COP ${basis.heatPumpCOP})` : 'OFF (100% Boiler Steam)'],
                    ['Cooling Water Supply / Return', `${basis.cwSupplyTemp_C} °C / ${basis.cwSupplyTemp_C + basis.cwDeltaT_C} °C (ΔT = ${basis.cwDeltaT_C} K)`],
                  ].map(([k, v]) => (
                    <div key={k} className="py-1.5 flex justify-between gap-2">
                      <span className="text-slate-400 font-sans">{k}</span>
                      <span className="text-slate-100 text-right">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            )}

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2 text-xs">
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400 font-mono">1.3 Design Margins, Turndown Envelope &amp; Governing Codes</h3>
              <p className="text-slate-300 leading-relaxed">
                All process vessels, columns, heat exchangers, rotating machinery, and piping are sized to the governing envelope across <strong>Nominal (100%)</strong>, <strong>Turndown (50%)</strong>, <strong>Turn-Up (120%)</strong>, and four <strong>Safety Relief Cases</strong> ({isNanoCu ? 'Reactor H₂ Vent Blocked Overpressure, Brine Chiller / CW Loss, API 521 Hexane/Toluene Pool Fire, and Argon Blanketing Loss / O₂ Ingress' : isDac ? 'CO₂ Compressor Blocked Discharge, Cooling Water Failure, API 521 External Pool Fire on V-402, and Vacuum Loss / Sorbent Oxidation Protection' : isSaf ? 'FT Reactor Blocked Outlet, Cooling Water Failure, API 521 External Pool Fire, and Syngas Compressor Trip' : 'Blocked Stripper Outlet, Cooling Water Failure, API 521 External Pool Fire, and CO₂ Compressor Trip'}), plus an additional <strong>+{basis.designMargin_pct}% mechanical/hydraulic design margin</strong>.
              </p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-2 font-mono text-[11px]">
                {[
                  ['Pressure Vessels', 'ASME BPVC Sec. VIII Div. 1'],
                  ['Process Piping', 'ASME B31.3 / WRC-107'],
                  ['Pressure Relief', 'API STD 520 / 521 / 526'],
                  ['Rotating Equip.', 'API 610 / API 617'],
                  ['Heat Exchangers', 'TEMA Class R / ASME'],
                  ['Instrumentation', 'ISA-5.1 / IEC 61511 (SIL)'],
                  ['Cost Estimation', 'AACE RP 18R-97 (Class 3 & 2)'],
                  ['CAD Exchange', 'AutoCAD DXF / STEP / DEXPI'],
                ].map(([k, v]) => (
                  <div key={k} className="p-2 rounded bg-slate-950 border border-slate-800">
                    <div className="text-slate-500 text-[10px]">{k}</div>
                    <div className="text-slate-200 font-semibold mt-0.5">{v}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Literature References for Default Process Parameters */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400 font-mono">
                  1.4 Literature References &amp; Default Parameter Basis ({model.plantCode})
                </h3>
                <span className="text-[10px] font-mono text-slate-400">
                  {references.length} Peer-Reviewed / Standard Sources
                </span>
              </div>
              <div className="space-y-2">
                {references.map((ref) => (
                  <div
                    key={ref.refId}
                    className="rounded-lg bg-slate-950/80 border border-slate-800 p-3 space-y-1"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                        {ref.refId}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-200">
                        {ref.parametersBacked}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-300 leading-relaxed">{ref.citation}</div>
                    <div className="text-[10px] font-mono text-cyan-300/90">
                      Default Basis: {ref.defaultValuesSummary}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================= 02. PROCESS DESCRIPTION ================= */}
        {activeDoc === 'PROCESS_DESC' && (
          <div className="max-w-4xl space-y-4 text-xs leading-relaxed text-slate-300">
            <div className="border-b border-slate-800 pb-3">
              <div className="text-[11px] font-mono text-blue-400">DOC 02 · SC-PD-001 · LIVE FROM HMB ({model.plantCode})</div>
              <h2 className="text-xl font-bold text-slate-100 mt-0.5">Process Description</h2>
            </div>

            {(isNanoCu
              ? [
                  {
                    title: '2.1 Anhydrous Precursor & Reducing Solution Prep (PKG 1 — FEED_PREP)',
                    body: (
                      <>
                        Under positive 99.999% Argon blanketing, <strong>CuCl₂·2H₂O</strong> is dissolved with bidentate <strong>DBEDA</strong> and <strong>n-nonylamine</strong> in anhydrous degassed triglyme at 45 °C (2 h) in Hastelloy vessel <TagBtn id="V-101" />, forming a dark-blue Cu(II)-amine complex. In parallel, dry <strong>2.0 M NaBH₄</strong> is blended with dual-amine ligands in triglyme at 45 °C (1 h) in <TagBtn id="V-102" /> (molar ratio {basis.nabh4ToCuRatio ?? 3.4}:1). Heated transfer pumps <TagBtn id="P-101" /> (Hastelloy rapid-addition) and <TagBtn id="P-102" /> (mag-drive) meter reagents into synthesis.
                      </>
                    ),
                  },
                  {
                    title: '2.2 Reduction Reactor & -10 °C Cryo Quench Train (PKG 2 — NANO_REACT)',
                    body: (
                      <>
                        Per <strong>US 9,378,861 B2</strong>, heated CuCl₂ solution from <TagBtn id="P-101" /> is injected rapidly (&lt;5 min) <em>into</em> the heated NaBH₄ solution inside jacketed Hastelloy reactor <TagBtn id="R-201" /> held isothermally at <strong>{basis.nanoCuReactionTemp_C ?? 40} °C</strong> (20 min). Rapid reduction nucleates monodisperse <strong>{kNom.specificReboilerDuty_GJpt} nm</strong> metallic Cu(0) nanoparticles ({kNom.co2Captured_tpd} kg/day) protected by dual-amine capping. The colloid passes immediately through Cryo Quench HX <TagBtn id="E-201" /> ({basis.nanoCuQuenchTemp_C ?? -10} °C) into Surge Tank <TagBtn id="V-202" /> (10 min hold) to arrest Ostwald ripening. <TagBtn id="PSV-201" /> protects against H₂ / solvent overpressure.
                      </>
                    ),
                  },
                  {
                    title: '2.3 3-Stage Ultrasonic Washing, Centrifugation & Cold Storage (PKG 3 — PURIFY_WASH)',
                    body: (
                      <>
                        Stage-1 Ex-Proof Centrifuge <TagBtn id="CF-301" /> (1,000 RPM, 20 min) separates dark-brown Cu cake from clear triglyme/amine supernatant. The cake is redispersed with degassed <strong>Hexane + DCHA (8:1)</strong> under 20 kHz sonication in <TagBtn id="M-301" /> and separated in <TagBtn id="CF-302" />. Stage-3 Extractor <TagBtn id="M-302" /> adds <strong>Toluene + DCHA + degassed DI Water</strong>, safely quenching excess NaBH₄ (releasing H₂ diluted &lt;1% in Ar sweep to <TagBtn id="V-501" />) and extracting NaCl/NaBO₂ salts into aqueous brine. 3-Phase Centrifuge <TagBtn id="CF-303" /> isolates pure XRD-verified metallic Cu(0) into -5 °C Argon-blanketed Product Tank <TagBtn id="TK-301" />.
                      </>
                    ),
                  },
                  {
                    title: '2.4 Closed-Loop Vacuum Solvent & Ligand Recovery (PKG 4 — SOLVENT_REC)',
                    body: (
                      <>
                        Clear triglyme/DBEDA/nonylamine supernatant from <TagBtn id="CF-301" /> feeds Vacuum Distillation Column <TagBtn id="C-401" /> (0.15 bara / 145 °C bottoms — avoiding amine decomposition) and Overhead Condenser <TagBtn id="E-401" />. Spent hexane/toluene wash is separated in Column <TagBtn id="C-402" />. Recovered solvents pass through 4A Molecular Sieve Dryer Farm <TagBtn id="TK-401" /> (&lt;30 ppmw H₂O) achieving <strong>{basis.nanoCuSolventRecycle_pct ?? 92}%</strong> closed-loop recycle back to <TagBtn id="V-101" /> and <TagBtn id="M-301" />.
                      </>
                    ),
                  },
                  {
                    title: '2.5 Cryo Brine Chiller, H₂ Vent Oxidizer & UHP Argon Inerting (PKG 5 & PKG 6)',
                    body: (
                      <>
                        Low-Temp Brine Chiller <TagBtn id="CH-501" /> supplies -20 °C glycol-brine to <TagBtn id="E-201" /> and <TagBtn id="TK-301" /> while Closed-Loop Cooling Tower <TagBtn id="CT-501" /> rejects {kNom.coolingDuty_MW} MWth. H₂ Vent Scrubber &amp; Thermal Oxidizer <TagBtn id="V-501" /> safely abates quench H₂ and solvent vapors at 99.9% DRE. Ultra-High-Purity 99.999% Argon Skid <TagBtn id="V-601" /> maintains positive inert blankets (&lt;50 ppmv O₂) across all synthesis vessels, powered from Class I Div 1 pressurized E-House <TagBtn id="SWG-601" /> ({Math.round(kNom.totalPower_MW * 1000)} kWe).
                      </>
                    ),
                  },
                ]
              : isDac
              ? [
                  {
                    title: '2.1 Ambient Air Intake, Filtration & Solid-Amine TVSA Contactors (PKG 1 — AIR_CONTACT)',
                    body: (
                      <>
                        Ambient air ({model.feedLabel}) enters intake prefilters <TagBtn id="F-101" /> (PM2.5 protection) and is drawn by ultra-low-ΔP axial fan array <TagBtn id="B-101" /> ({eqById('B-101')?.power_kW} kWe, 180 Pa head) across 3 staggered cycling solid-amine TVSA contactor banks: Bank A <TagBtn id="A-101" /> (Adsorption at {basis.dacCaptureFrac_pct ?? 60}% capture), Bank B <TagBtn id="A-102" /> (Vacuum Thermal Desorption at {basis.desorptionTemp_C ?? 95} °C / {basis.desorptionVac_bara ?? 0.2} bara), and Bank C <TagBtn id="A-103" /> (Bed Cooling &amp; Heat Recovery). Continuous staggered cycling ({basis.sorbentCycle_min ?? 60}-min full cycle) yields <strong>{kNom.co2Captured_tpd} TPD</strong> of steady atmospheric CO₂.
                      </>
                    ),
                  },
                  {
                    title: '2.2 Vacuum Extraction & Atmospheric Water Condensation (PKG 2 — VACUUM_DESORB)',
                    body: (
                      <>
                        Desorbed wet CO₂ vapor leaving <TagBtn id="A-102" /> at {basis.desorptionTemp_C ?? 95} °C / {basis.desorptionVac_bara ?? 0.2} bara is cooled in Desorption Overhead Condenser <TagBtn id="E-201" /> ({eqById('E-201')?.duty_MW} MWth), condensing co-adsorbed atmospheric water vapor. Two-Phase KO Drum <TagBtn id="V-201" /> routes distilled-grade atmospheric water ({active.streams.find(s => s.id === 'S-08')?.massFlow_tph} t/h) to Water Harvest Tank <TagBtn id="TK-601" />, while oil-free Dry Screw Vacuum Pumps <TagBtn id="VP-201" /> ({eqById('VP-201')?.power_kW} kWe) evacuate the bank to {basis.desorptionVac_bara ?? 0.2} bara and discharge CO₂ at 1.15 bara through Aftercooler <TagBtn id="E-202" />.
                      </>
                    ),
                  },
                  {
                    title: '2.3 Low-Grade Thermal Integration & High-Temp Heat Pump (PKG 3 — THERMAL_HP)',
                    body: (basis.dacHeatPumpEnabled ?? true) ? (
                      <>
                        Specific solid-amine regeneration duty is <strong>{basis.dacThermalEnergy_GJpt ?? 8.0} GJ/tCO₂ ({kNom.reboilerDuty_MW} MWth)</strong>. Industrial High-Temp Heat Pump <TagBtn id="HP-301" /> upgrades condenser waste heat at COP 2.8 to deliver <strong>{kNom.heatPumpDuty_MW} MWth (90%)</strong> as 105 °C steam/hot water buffered in Thermal Energy Storage Tank <TagBtn id="TK-301" />. Auxiliary Trim Boiler <TagBtn id="BLR-301" /> provides the remaining {kNom.lpSteamFlow_tph} t/h trim steam, feeding <TagBtn id="A-102" /> via Thermal Manifold <TagBtn id="E-301" />.
                      </>
                    ) : (
                      <>
                        Heat Pump <TagBtn id="HP-301" /> is bypassed; Auxiliary Steam / Waste-Heat Boiler <TagBtn id="BLR-301" /> supplies 100% of TVSA desorption duty ({kNom.reboilerDuty_MW} MWth, {kNom.lpSteamFlow_tph} t/h) via TES <TagBtn id="TK-301" /> and Thermal Manifold <TagBtn id="E-301" /> to <TagBtn id="A-102" />.
                      </>
                    ),
                  },
                  {
                    title: `2.4 CO₂ Purification, Compression & Export Train (PKG 4 — ${isLiq ? 'Ship/Truck Liquefaction' : 'Pipeline Dense-Phase'})`,
                    body: isLiq ? (
                      <>
                        Raw CO₂ from <TagBtn id="E-202" /> enters 2-stage Compressor <TagBtn id="K-401" /> ({eqById('K-401')?.power_kW} kWe, 17 bara) and twin-bed 3A Molecular Sieve Dryer <TagBtn id="D-401" /> (&lt;30 ppmv H₂O). Cryogenic Liquefier <TagBtn id="U-401" /> condenses CO₂ to <strong>-28 °C / 15.5 bara</strong> into Refrigerated Export Bullets <TagBtn id="V-402" /> protected by <TagBtn id="PSV-401" />.
                      </>
                    ) : (
                      <>
                        Raw CO₂ from <TagBtn id="E-202" /> enters 4-stage Integrally Geared Compressor <TagBtn id="K-401" /> ({eqById('K-401')?.power_kW} kWe, 85 bara) and 3A Mol-Sieve Dryer <TagBtn id="D-401" /> (&lt;30 ppmv H₂O). Dense-Phase Export Pump <TagBtn id="U-401" /> boosts supercritical CO₂ to <strong>{basis.pipelineExportP_bara} bara / 38 °C</strong> through Export Surge &amp; Custody Metering Skid <TagBtn id="V-402" /> into the Class VI sequestration pipeline, protected by <TagBtn id="PSV-401" />.
                      </>
                    ),
                  },
                  {
                    title: '2.5 Cooling Water, Atmospheric Water Harvest & N₂ Oxidation Guard (PKG 5 & PKG 6)',
                    body: (
                      <>
                        Induced-draft Cooling Tower <TagBtn id="CT-501" /> ({kNom.coolingDuty_MW} MWth) and Circulation Pumps <TagBtn id="P-501" /> ({kNom.cwCirculation_m3h} m³/h) serve <TagBtn id="E-201" />, <TagBtn id="E-202" />, and <TagBtn id="K-401" /> intercoolers — with atmospheric water harvested in <TagBtn id="TK-601" /> offsetting cooling tower make-up (net water producer!). Pressurized Nitrogen Guard Skid <TagBtn id="V-601" /> provides rapid inert purge to <TagBtn id="A-102" /> on vacuum loss or O₂ ingress to prevent solid-amine oxidation, while Renewable Substation <TagBtn id="SWG-601" /> distributes {kNom.totalPower_MW} MWe.
                      </>
                    ),
                  },
                ]
              : isSaf
              ? [
                  {
                    title: '2.1 Biogas Purification, Deep Desulfurization & Compression (PKG 1 — BIOGAS_CLEAN)',
                    body: (
                      <>
                        Raw anaerobic-digester biogas ({model.feedLabel}) is boosted by <TagBtn id="B-101" /> and passes through dual lead-lag Carbon/ZnO Guard Beds <TagBtn id="V-101" />, removing H₂S (&lt;0.1 ppmv) and siloxanes (&lt;0.01 mg/m³) to protect downstream Cobalt FT catalyst. Membrane Trim Skid <TagBtn id="C-101" /> tunes the CO₂ content before 3-stage Feed Compressor <TagBtn id="K-101" /> boosts gas to 26 bara.
                      </>
                    ),
                  },
                  {
                    title: '2.2 Catalytic Biogas Reforming & Syngas Conditioning (PKG 2 — SYNGAS_REF)',
                    body: (
                      <>
                        Pressurized biogas enters Combined Dry/Steam Autothermal Reformer <TagBtn id="R-201" /> operating at <strong>{basis.reformerTemp_C ?? 880} °C / 24.5 bara</strong>, converting CH₄ and CO₂ directly into synthesis gas (H₂/CO ≈ 2.05). Waste Heat Boiler <TagBtn id="E-201" /> rapidly quenches hot syngas to 260 °C while generating 42 bara HP steam ({eqById('E-201')?.duty_MW} MWth). Quench Drum <TagBtn id="V-201" /> removes condensate and H₂ PSA <TagBtn id="PSA-202" /> extracts 99.95% H₂ for hydrocracking.
                      </>
                    ),
                  },
                  {
                    title: '2.3 Cobalt Fischer–Tropsch Synthesis Island (PKG 3 — FT_SYNTH)',
                    body: (
                      <>
                        Clean syngas feeds Cobalt-catalyst FT Reactor <TagBtn id="R-301" /> (225 °C / {basis.ftPressure_bara ?? 22} bara), polymerizing CO + 2H₂ into paraffinic syncrude and heavy wax. Exothermic reaction heat ({eqById('R-301')?.duty_MW} MWth) generates 20 bara MP steam in internal boiling-water tubes. Condenser <TagBtn id="E-301" /> and 3-Phase Separator <TagBtn id="V-301" /> separate FT syncrude/wax, reaction water, and tail gas before Charge Pump <TagBtn id="P-301" /> feeds upgrading.
                      </>
                    ),
                  },
                  {
                    title: '2.4 Hydrocracking, SAF Fractionation & Green H₂ Boost (PKG 4, 5 & 6)',
                    body: (
                      <>
                        Hydrocracker/Hydroisomerizer <TagBtn id="R-401" /> (350 °C / 45 bara) cracks FT wax with PSA H₂ into iso-paraffinic jet range hydrocarbons. Fractionator <TagBtn id="C-401" /> distills <strong>{kNom.primaryProductValue}</strong> of ASTM D7566 Annex A1 Jet-A1 SAF into certification tankage <TagBtn id="TK-401" />. Steam Turbine <TagBtn id="ST-501" /> recovers power from excess 42b/20b steam, while optional PEM Green H₂ Electrolyzer <TagBtn id="EL-601" /> ({basis.greenH2BoostEnabled ? `${basis.greenH2Boost_MW} MWe ONLINE` : 'BYPASSED'}) upgrades excess biogas CO₂ into additional e-SAF.
                      </>
                    ),
                  },
                ]
              : [
              {
                title: '2.1 Flue Gas Conditioning & Direct Contact Cooling (PKG 1 — CORE)',
                body: (
                  <>
                    Raw industrial flue gas ({basis.flueGasFlow_tph} t/h at {basis.flueGasTemp_C} °C, {basis.flueGasCO2_wtPct} wt% CO₂) enters Booster Blower <TagBtn id="B-101" /> (shaft power {eqById('B-101')?.power_kW} kWe), which overcomes downstream column and duct pressure drop. Discharged gas flows to Direct Contact Cooler <TagBtn id="C-101" /> (Ø{eqById('C-101')?.geometry.diameter_m}m × {eqById('C-101')?.geometry.height_m}m), where circulating quench water cools the flue gas to 40 °C ({eqById('C-101')?.duty_MW} MWth), condensing excess moisture to preserve water balance in the amine circuit.
                  </>
                ),
              },
              {
                title: '2.2 CO₂ Absorption & Water Wash Section (PKG 1 — CORE)',
                body: (
                  <>
                    Cooled flue gas enters the bottom of CO₂ Absorber <TagBtn id="C-102" /> (Ø{eqById('C-102')?.geometry.diameter_m}m × {eqById('C-102')?.geometry.height_m}m structured packing) and contacts descending {basis.amineConc_wtPct} wt% lean MEA solvent at 40 °C. Exothermic carbamate absorption captures {basis.captureTarget_pct}% of inlet CO₂ ({kNom.co2Captured_tph} t/h = <strong>{kNom.co2Captured_tpd} TPD</strong>). An integrated top water-wash section scrubs entrained amine mist before treated flue gas exits to the stack.
                  </>
                ),
              },
              {
                title: '2.3 Rich/Lean Heat Recovery & Amine Regeneration (PKG 1 — CORE)',
                body: (
                  <>
                    Rich amine ({active.streams.find(s => s.id === 'S-03')?.massFlow_tph} t/h at {eqById('C-102')?.operatingTemp_C} °C) is pumped by <TagBtn id="P-101" /> through Plate Cross-Heat Exchanger <TagBtn id="E-101" /> ({eqById('E-101')?.duty_MW} MWth, {basis.crossApproachDT_C} °C approach), preheating rich solvent before entering Stripper <TagBtn id="C-103" /> ({basis.stripperPressure_bara} bara, MAWP {eqById('C-103')?.designPressure_bara} bara). Kettle Reboiler <TagBtn id="E-102" /> supplies {kNom.reboilerDuty_MW} MWth of stripping boil-up. Overhead wet CO₂ vapor is cooled in <TagBtn id="E-103" /> and separated in Reflux Drum <TagBtn id="V-101" />. Regenerated hot lean amine is pumped by <TagBtn id="P-102" /> back through <TagBtn id="E-101" /> and Lean Trim Cooler <TagBtn id="E-104" /> to return at 40 °C to <TagBtn id="C-102" />.
                  </>
                ),
              },
              {
                title: '2.4 LP Steam & Industrial Heat Pump Integration (PKG 2 & PKG 3)',
                body: basis.heatPumpEnabled ? (
                  <>
                    To cut fossil steam demand and cooling water consumption simultaneously, Industrial Heat Pump / MVR skid <TagBtn id="HP-301" /> recovers low-grade waste heat from <TagBtn id="E-103" /> and upgrades it at COP {basis.heatPumpCOP} to deliver <strong>{kNom.heatPumpDuty_MW} MWth ({kNom.steamSavedByHP_pct}%)</strong> of Reboiler <TagBtn id="E-102" /> duty. Packaged Boiler <TagBtn id="BLR-201" /> supplies the remaining {kNom.lpSteamFlow_tph} t/h of 3.5 bara LP steam, with hot condensate returned closed-loop via <TagBtn id="V-201" />.
                  </>
                ) : (
                  <>
                    Heat Pump <TagBtn id="HP-301" /> is currently bypassed; Packaged Boiler <TagBtn id="BLR-201" /> provides 100% of Stripper Reboiler <TagBtn id="E-102" /> thermal load ({kNom.lpSteamFlow_tph} t/h at 3.5 bara), returning condensate via <TagBtn id="V-201" />.
                  </>
                ),
              },
              {
                title: `2.5 CO₂ Compression & Conditioning Train (PKG 6 — ${isLiq ? 'Ship/Truck Liquefaction' : 'Pipeline Dense-Phase'})`,
                body: isLiq ? (
                  <>
                    Wet CO₂ from <TagBtn id="V-101" /> crosses Battery-Limit Tie-Point <strong>TP-08</strong> into 2-stage Integrally Geared Compressor <TagBtn id="K-601" /> ({eqById('K-601')?.power_kW} kWe, discharge 17 bara). Twin-bed 3A Molecular Sieve Dryer <TagBtn id="D-601" /> dehydrates gas to &lt;25 ppmv H₂O to prevent hydrate icing. Cryogenic NH₃ Chiller &amp; Liquefier <TagBtn id="U-601" /> condenses CO₂ at <strong>-28 °C / 15.5 bara</strong> into Twin 48-hour Refrigerated Bullet Tanks <TagBtn id="V-602" /> for ship or truck export.
                  </>
                ) : (
                  <>
                    Wet CO₂ from <TagBtn id="V-101" /> crosses Battery-Limit Tie-Point <strong>TP-08</strong> into 4-stage Integrally Geared Compressor <TagBtn id="K-601" /> ({eqById('K-601')?.power_kW} kWe, discharge 85 bara). Twin-bed 3A Molecular Sieve Dryer <TagBtn id="D-601" /> removes moisture below 25 ppmv H₂O to protect downstream carbon steel from carbonic acid corrosion. Dense-Phase Booster Pump <TagBtn id="U-601" /> boosts supercritical CO₂ to <strong>{basis.pipelineExportP_bara} bara</strong> (ASME 900#), passing through Custody Metering &amp; ESDV Skid <TagBtn id="V-602" /> to the sequestration pipeline.
                  </>
                ),
              },
            ]).map((sec) => (
              <div key={sec.title} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-1.5">
                <h3 className="text-sm font-bold text-slate-100">{sec.title}</h3>
                <p>{sec.body}</p>
              </div>
            ))}
          </div>
        )}

        {/* ================= 03. MASTER EQUIPMENT LIST ================= */}
        {activeDoc === 'EQUIP_LIST' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <div className="text-[11px] font-mono text-blue-400">DOC 03 · SC-EQ-001 · {active.equipment.length} TAGGED UNITS</div>
                <h2 className="text-xl font-bold text-slate-100 mt-0.5">Master Equipment List &amp; Mechanical Schedule</h2>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={pkgFilter}
                  onChange={(e) => setPkgFilter(e.target.value)}
                  className="bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-xs font-mono text-slate-200"
                >
                  <option value="ALL">All Packages ({active.equipment.length})</option>
                  {active.packages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.id} — {p.shortName} ({p.equipmentIds.length})
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => exportEquipmentListCSV(model)}
                  className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-950 text-slate-400 font-mono text-[10px] uppercase border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2">Tag</th>
                    <th className="px-3 py-2">Description</th>
                    <th className="px-3 py-2">Package</th>
                    <th className="px-3 py-2">Material</th>
                    <th className="px-3 py-2 text-right">Design P/T</th>
                    <th className="px-3 py-2 text-right">Dimensions (m)</th>
                    <th className="px-3 py-2 text-right">Duty / Power</th>
                    <th className="px-3 py-2">Governing Case</th>
                    <th className="px-3 py-2 text-right">PEC ($k)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono text-[11px]">
                  {active.equipment
                    .filter((e) => pkgFilter === 'ALL' || e.subPackage === pkgFilter)
                    .map((eq) => (
                      <tr
                        key={eq.id}
                        onClick={() => onSelectEquipment(eq.id)}
                        className="hover:bg-slate-800/60 cursor-pointer"
                      >
                        <td className="px-3 py-2 font-bold text-cyan-300">{eq.tag}</td>
                        <td className="px-3 py-2 font-sans text-slate-200">{eq.name}</td>
                        <td className="px-3 py-2">
                          <span
                            className="px-1.5 py-0.5 rounded text-[10px] font-bold"
                            style={{
                              color: getPackageColor(model, eq.subPackage),
                              backgroundColor: `${getPackageColor(model, eq.subPackage)}22`,
                            }}
                          >
                            {eq.subPackage}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-slate-300">{eq.material}</td>
                        <td className="px-3 py-2 text-right text-orange-300">
                          {eq.designPressure_bara}b / {eq.designTemp_C}°C
                        </td>
                        <td className="px-3 py-2 text-right text-slate-300">
                          {eq.geometry.diameter_m && eq.geometry.height_m
                            ? `Ø${eq.geometry.diameter_m}×${eq.geometry.height_m}`
                            : `${eq.geometry.boundingBox.width.toFixed(1)}×${eq.geometry.boundingBox.depth.toFixed(1)}×${eq.geometry.boundingBox.height.toFixed(1)}`}
                        </td>
                        <td className="px-3 py-2 text-right text-slate-100">
                          {eq.duty_MW > 0 ? `${eq.duty_MW} MWth` : eq.power_kW > 0 ? `${eq.power_kW} kWe` : '—'}
                        </td>
                        <td className="px-3 py-2 text-slate-400">{getCaseDef(model, eq.governingCase).code}</td>
                        <td className="px-3 py-2 text-right text-emerald-400 font-semibold">${eq.capex_kUSD}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================= 04. INSTRUMENT & CONTROL VALVES LIST ================= */}
        {activeDoc === 'INST_VALVES' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <div className="text-[11px] font-mono text-blue-400">DOC 04 · SC-IN-001 · ISA-5.1 AUTO-EXTRACTED</div>
                <h2 className="text-xl font-bold text-slate-100 mt-0.5">
                  Instrument &amp; Control Valves Index ({instruments.length} Devices)
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={instFilter}
                  onChange={(e) => setInstFilter(e.target.value)}
                  className="bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-xs font-mono text-slate-200"
                >
                  <option value="ALL">All Categories ({instruments.length})</option>
                  <option value="Control Valve">Control Valves &amp; ESDVs</option>
                  <option value="Transmitter">Process Transmitters</option>
                  <option value="Safety Valve">Safety Relief Valves (PSV)</option>
                  <option value="Analyzer">Online Analyzers</option>
                  <option value="Drive / Switch">VFDs &amp; Safety Switches</option>
                </select>
                <button
                  onClick={() => exportInstrumentIndexCSV(model)}
                  className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-950 text-slate-400 font-mono text-[10px] uppercase border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2">ISA Tag</th>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2">Service Description</th>
                    <th className="px-3 py-2">Equip / Line</th>
                    <th className="px-3 py-2">Normal Condition</th>
                    <th className="px-3 py-2">Fail Action</th>
                    <th className="px-3 py-2">I/O Signal</th>
                    <th className="px-3 py-2">SIL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono text-[11px]">
                  {instruments
                    .filter((i) => instFilter === 'ALL' || i.category === instFilter)
                    .map((row) => (
                      <tr key={row.tag} className="hover:bg-slate-800/50">
                        <td className="px-3 py-2 font-bold text-sky-300">{row.tag}</td>
                        <td className="px-3 py-2 text-slate-300">{row.category}</td>
                        <td className="px-3 py-2 font-sans text-slate-200">{row.service}</td>
                        <td className="px-3 py-2 text-slate-400">
                          <span className="text-cyan-400">{row.equipmentTag}</span> · {row.lineNumber}
                        </td>
                        <td className="px-3 py-2 text-slate-300">{row.normalCondition}</td>
                        <td className="px-3 py-2 text-amber-300">{row.failAction}</td>
                        <td className="px-3 py-2 text-slate-400">{row.ioType}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              row.silRating === 'SIL-2'
                                ? 'bg-red-500/20 text-red-300'
                                : row.silRating === 'SIL-1'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {row.silRating}
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================= 05. CONTROL NARRATIVE ================= */}
        {activeDoc === 'CONTROL_NARRATIVE' && (
          <div className="max-w-4xl space-y-4 text-xs text-slate-300 leading-relaxed">
            <div className="border-b border-slate-800 pb-3">
              <div className="text-[11px] font-mono text-blue-400">DOC 05 · SC-CN-001 · BPCS + SIS PHILOSOPHY</div>
              <h2 className="text-xl font-bold text-slate-100 mt-0.5">Process Control Narrative</h2>
            </div>

            {(isNanoCu
              ? [
                  {
                    loop: 'Loop 100 — Order-of-Addition & Rapid Cu(II)-into-NaBH₄ Sequencer',
                    tags: 'FIC-102 (NaBH₄ Pre-Charge) → FIC-101 (Rapid CuCl₂ <5 min)',
                    body: `US 9,378,861 B2 mandates that heated CuCl₂·2H₂O solution be added rapidly into excess heated NaBH₄ (never reverse order). DCS batch sequencer verifies V-102/P-102 pre-charge and Argon O₂ < 20 ppmv before permitting P-101 rapid injection into R-201.`,
                  },
                  {
                    loop: 'Loop 200 — Isothermal Particle Size Control & Cryo Quench Arrest',
                    tags: 'TIC-201 (R-201 40 °C) | TIC-202 (E-201 -10 °C) | TAHH-201 (SIL-2)',
                    body: `Cascade jacket controller TIC-201 holds R-201 within ±0.5 °C of ${basis.nanoCuReactionTemp_C ?? 40} °C to lock ${kNom.specificReboilerDuty_GJpt} nm particle diameter. Quench controller TIC-202 modulates -20 °C brine to hit ${basis.nanoCuQuenchTemp_C ?? -10} °C in E-201. SIL-2 TAHH-201 (>52 °C) trips feeds and floods quench cooling.`,
                  },
                  {
                    loop: 'Loop 300 — Stage-3 DI Water NaBH₄ Quench & H₂ LEL Dilution',
                    tags: 'AT-303 / AT-501 (H₂ LEL SIL-2) | PI-303 | ESDV-301',
                    body: 'DI water in M-302 hydrolyzes residual NaBH₄ liberating H₂ gas. Continuous 99.999% Argon sweep from V-601 dilutes H₂ below 1.0 vol% (<25% LEL) into Thermal Oxidizer V-501. SIL-2 LEL detector AT-501 trips synthesis, maximizes Ar purge, and activates ATEX foam deluge if ≥25% LEL.',
                  },
                  {
                    loop: 'Loop 400 — Vacuum Triglyme Recovery & Anhydrous Moisture Guard',
                    tags: 'PIC-401 (0.15 bara) | TIC-401 (≤170 °C) | AT-404 (Karl-Fischer) → FCV-401',
                    body: `Vacuum controller PIC-401 maintains 0.15 bara on C-401 so triglyme (NBP 216 °C) distills cleanly at 145 °C without degrading DBEDA/n-nonylamine ligands. Online moisture analyzer AT-404 downstream of 4A Mol-Sieve TK-401 blocks recycle valve FCV-401 if H₂O > 30 ppmw.`,
                  },
                  {
                    loop: 'Loop 600 — Positive 99.999% Argon Blanket & -5 °C Cold Storage',
                    tags: 'PALL-601 (SIL-2 Ar) | AT-201 / AT-305 (O₂) | TI-305 (-5 °C)',
                    body: 'Zero-oxygen integrity prevents Cu₂O/CuO surface oxidation. Split-range Argon pressure controllers maintain +0.25 barg across V-101, V-102, R-201, CF-301..303, and TK-301 (-5 °C). PALL-601 (<5.5 bara) or AT-201 (>50 ppmv O₂) triggers immediate SIL-2 feed trip and backup Ar cylinder bank XV-601.',
                  },
                ]
              : isDac
              ? [
                  {
                    loop: 'Loop 100 — Axial Air Fan Array & 3-Bank TVSA Cycle Sequencer',
                    tags: 'AT-101 / AT-102 → B-101 VFD | XV-104 Bank Sequencer',
                    body: `Automated TVSA PLC sequences Adsorption (A-101), Vacuum Thermal Desorption (A-102), and Cooling (A-103) across a ${basis.sorbentCycle_min ?? 60}-minute staggered cycle. Ambient CO₂ analyzer AT-101 and exhaust analyzer AT-102 trim B-101 axial fan VFDs to maintain ${basis.dacCaptureFrac_pct ?? 60}% design capture efficiency across ambient T/RH swings.`,
                  },
                  {
                    loop: 'Loop 103 — Solid-Amine Sorbent Oxidation Protection (SIL-2)',
                    tags: 'TAHH-103 (>115 °C) / AT-103 (>0.5% O₂) → TCV-301 Close & XV-601 N₂ Purge',
                    body: 'Solid-amine sorbents degrade rapidly if exposed to oxygen above 100–115 °C. Independent SIL-2 temperature switch TAHH-103 and vacuum O₂ analyzer AT-103 immediately trip desorption heating (TCV-301 / HP-301 / BLR-301) and open XV-601 to flood bank A-102 with 99.9% N₂ from V-601.',
                  },
                  {
                    loop: 'Loop 200 — Vacuum Extraction Pressure & Atmospheric Water Harvest',
                    tags: 'PIC-202 → VP-201 VFD | LT-201 → LCV-201',
                    body: `Dry screw vacuum pump VP-201 VFD tracks PIC-202 to hold desorption pressure at ${basis.desorptionVac_bara ?? 0.2} bara while preventing air in-leakage. KO Drum V-201 level transmitter LT-201 modulates LCV-201 to transfer condensed atmospheric water (~${active.streams.find(s => s.id === 'S-08')?.massFlow_tph} t/h) into harvest tank TK-601.`,
                  },
                  {
                    loop: 'Loop 300 — High-Temp Heat Pump HP-301 & TES Buffer Lead-Lag',
                    tags: 'TT-301 → HP-301 (Lead) / BLR-301 (Trim) | TCV-301',
                    body: `TES tank TK-301 buffers cyclic desorption heat demand (${kNom.reboilerDuty_MW} MWth at ${basis.dacThermalEnergy_GJpt ?? 8.0} GJ/tCO₂). High-Temp Heat Pump HP-301 runs as base-load lead (${(basis.dacHeatPumpEnabled ?? true) ? '90% share @ COP 2.8' : 'currently bypassed'}), while BLR-301 trims peak humid-air desorption loads via TCV-301.`,
                  },
                  {
                    loop: 'Loop 400 — CO₂ Compression, Dehydration & Custody Export Control',
                    tags: 'PT-401 → K-401 IGV | AT-401 → ESDV-402 | FT-402',
                    body: isLiq
                      ? 'Compressor K-401 regulates suction pressure at 1.12 bara discharging at 17 bara into 3A Mol-Sieve Dryer D-401. Online moisture analyzer AT-401 trips ESDV-402 if H₂O > 30 ppmv; Liquefier E-405 holds -28 °C / 15.5 bara into bullets V-402.'
                      : `Compressor K-401 boosts CO₂ to 85 bara through 3A Mol-Sieve Dryer D-401 (<30 ppmv H₂O monitored by AT-401). Dense-Phase Pump P-401 holds ${basis.pipelineExportP_bara} bara pipeline export through custody meter FT-402 (MRV verified) and ESDV-402.`,
                  },
                ]
              : [
              {
                loop: 'Loop 100 — Plant Load & L/G Amine Ratio Master Control',
                tags: 'FT-101 → FCV-103 / VFD-109 / AT-102',
                body: `Flue gas mass flow transmitter FT-101 provides feedforward demand to Rich Amine flow controller FCV-103 and Lean Amine VFD-109 to hold the target L/G ratio (${eqById('C-102')?.parameters['L/G Ratio']}). Online stack CO₂ analyzer AT-102 trims the ratio slowly (cascade outer loop) to hold ${basis.captureTarget_pct}% capture across 50%–120% load swings.`,
              },
              {
                loop: 'Loop 102 — Absorber Sump Level & Rich Pump Turndown Protection',
                tags: 'LT-102 → LCV-102 | FT-103 → Min-Flow Spillback',
                body: 'Absorber sump radar level LT-102 modulates LCV-102 to prevent gas blow-through to Rich Pump P-101. During 50% Turndown (flow <58% nominal), the DCS automatically opens the P-101 minimum-flow recirculation valve back to the C-102 sump to protect the impeller from cavitation and overheating.',
              },
              {
                loop: 'Loop 105 / 106 — Stripper Pressure & Lead-Lag Reboiler Thermal Control',
                tags: 'PT-105 → PCV-105 | TT-105 → TCV-106 + HP-301',
                body: `Stripper pressure PT-105 controls overhead pressure valve PCV-105 at ${basis.stripperPressure_bara} bara. Stripper bottom temperature TT-105 governs reboiler heat input: Industrial Heat Pump HP-301 operates as base-load lead (${basis.heatPumpEnabled ? `${basis.heatPumpShare_pct}% share` : 'currently bypassed'}), while LP Steam control valve TCV-106 from Boiler BLR-201 trims fast load disturbances.`,
              },
              {
                loop: 'Loop 400 — Cooling Water Supply Temp & Chemistry Control',
                tags: 'TT-401 → VFD-401 | LT-401 | AT-401',
                body: `Cooling tower fan VFDs (VFD-401 across ${eqById('CT-401')?.geometry.cells} cells) modulate to maintain CW supply at ${basis.cwSupplyTemp_C} °C. Basin level LT-401 controls fresh make-up water (${kNom.cwMakeup_m3h} m³/h nominal), while conductivity analyzer AT-401 regulates blowdown to maintain 4 cycles of concentration.`,
              },
              {
                loop: 'Loop 600 — CO₂ Compressor Anti-Surge & Dual-Mode Export Control',
                tags: 'FT-601 / PT-601 → ASV-601 | ESDV-605 / TCV-605',
                body: isLiq
                  ? 'Compressor K-601 suction pressure controls inlet guide vanes (IGV) while dedicated high-speed anti-surge controller (<1.5s stroke) protects against surge via ASV-601. Cryogenic liquefier E-605 modulates NH₃ suction pressure via TCV-605 to hold liquid CO₂ at -28 °C / 15.5 bara feeding bullet tanks V-602A/B.'
                  : `4-stage Integrally Geared Compressor K-601 matches Stripper export pressure via IGV control with fast-acting anti-surge valve ASV-601. Dense-Phase Pump P-601 holds export pipeline pressure at ${basis.pipelineExportP_bara} bara; analyzer AT-602/606 trips ESDV-605 if moisture exceeds 30 ppmv H₂O.`,
              },
            ]).map((l) => (
              <div key={l.loop} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-100">{l.loop}</h3>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-cyan-300">
                    {l.tags}
                  </span>
                </div>
                <p>{l.body}</p>
              </div>
            ))}
          </div>
        )}

        {/* ================= 06. UTILITIES SUMMARY ================= */}
        {activeDoc === 'UTILITIES' && (
          <div className="max-w-5xl space-y-5">
            <div className="border-b border-slate-800 pb-3">
              <div className="text-[11px] font-mono text-blue-400">DOC 06 · SC-UT-001 · MULTI-CASE UTILITY BALANCE</div>
              <h2 className="text-xl font-bold text-slate-100 mt-0.5">Utilities Summary &amp; Consumption Schedule</h2>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-x-auto">
              <table className="w-full text-xs text-left font-mono">
                <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-2.5">Utility Service</th>
                    <th className="px-4 py-2.5 text-right text-sky-300">50% Turndown</th>
                    <th className="px-4 py-2.5 text-right text-emerald-300">100% Nominal</th>
                    <th className="px-4 py-2.5 text-right text-amber-300">120% Turn-Up</th>
                    <th className="px-4 py-2.5">Supply Source / Spec</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {isNanoCu ? (
                    <>
                      <tr>
                        <td className="px-4 py-2.5 font-sans text-slate-200 font-medium">Cryo Brine Refrigeration (-20 °C Supply)</td>
                        <td className="px-4 py-2.5 text-right">{(k50.heatPumpDuty_MW * 1000).toFixed(1)} kWth</td>
                        <td className="px-4 py-2.5 text-right font-bold text-cyan-300">{(kNom.heatPumpDuty_MW * 1000).toFixed(1)} kWth</td>
                        <td className="px-4 py-2.5 text-right">{(k120.heatPumpDuty_MW * 1000).toFixed(1)} kWth</td>
                        <td className="px-4 py-2.5 font-sans text-slate-400">CH-501 Glycol-Brine Chiller (-20 °C for E-201 quench &amp; TK-301 -5 °C)</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-sans text-slate-200 font-medium">Solvent Recovery Heating Steam (3.5 bara)</td>
                        <td className="px-4 py-2.5 text-right">{k50.lpSteamFlow_tph} t/h</td>
                        <td className="px-4 py-2.5 text-right font-bold text-orange-300">{kNom.lpSteamFlow_tph} t/h</td>
                        <td className="px-4 py-2.5 text-right">{k120.lpSteamFlow_tph} t/h</td>
                        <td className="px-4 py-2.5 font-sans text-slate-400">C-401 Vacuum Column &amp; C-402 Wash Column Reboilers ({kNom.reboilerDuty_MW} MWth)</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-sans text-slate-200 font-medium">Electrical Power (Chiller, Centrifuges, Sonication)</td>
                        <td className="px-4 py-2.5 text-right">{Math.round(k50.totalPower_MW * 1000)} kWe</td>
                        <td className="px-4 py-2.5 text-right font-bold text-yellow-300">{Math.round(kNom.totalPower_MW * 1000)} kWe</td>
                        <td className="px-4 py-2.5 text-right">{Math.round(k120.totalPower_MW * 1000)} kWe</td>
                        <td className="px-4 py-2.5 font-sans text-slate-400">SWG-601 Pressurized Class I Div 1 E-House (480 V / UPS-601)</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-sans text-slate-200 font-medium">Cooling Water Circulation (CT-501)</td>
                        <td className="px-4 py-2.5 text-right">{k50.cwCirculation_m3h} m³/h</td>
                        <td className="px-4 py-2.5 text-right font-bold text-sky-300">{kNom.cwCirculation_m3h} m³/h</td>
                        <td className="px-4 py-2.5 text-right">{k120.cwCirculation_m3h} m³/h</td>
                        <td className="px-4 py-2.5 font-sans text-slate-400">Closed-loop CT-501 serving E-401 condenser &amp; CH-501 condenser</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-sans text-slate-200 font-medium">99.999% UHP Argon Blanketing &amp; H₂ Sweep</td>
                        <td className="px-4 py-2.5 text-right">{((allCases.TURNDOWN_50.streams.find(s => s.id === 'S-21')?.massFlow_tph ?? 0.1) * 1000).toFixed(0)} kg/h</td>
                        <td className="px-4 py-2.5 text-right font-bold text-emerald-300">{((allCases.NOMINAL.streams.find(s => s.id === 'S-21')?.massFlow_tph ?? 0.15) * 1000).toFixed(0)} kg/h</td>
                        <td className="px-4 py-2.5 text-right">{((allCases.TURNUP_120.streams.find(s => s.id === 'S-21')?.massFlow_tph ?? 0.18) * 1000).toFixed(0)} kg/h</td>
                        <td className="px-4 py-2.5 font-sans text-slate-400">V-601 Liquid Ar Bulk Skid (O₂ &lt; 20 ppmv; H₂ &lt; 1% LEL in sweep)</td>
                      </tr>
                    </>
                  ) : isDac ? (
                    <>
                      <tr>
                        <td className="px-4 py-2.5 font-sans text-slate-200 font-medium">TVSA Desorption Thermal Duty ({basis.dacThermalEnergy_GJpt ?? 8.0} GJ/t)</td>
                        <td className="px-4 py-2.5 text-right">{k50.reboilerDuty_MW} MWth</td>
                        <td className="px-4 py-2.5 text-right font-bold text-orange-300">{kNom.reboilerDuty_MW} MWth</td>
                        <td className="px-4 py-2.5 text-right">{k120.reboilerDuty_MW} MWth</td>
                        <td className="px-4 py-2.5 font-sans text-slate-400">HP-301 Heat Pump ({kNom.steamSavedByHP_pct}%) + BLR-301 Trim ({kNom.lpSteamFlow_tph} t/h)</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-sans text-slate-200 font-medium">Renewable Electrical Power (Total Plant)</td>
                        <td className="px-4 py-2.5 text-right">{k50.totalPower_MW} MWe</td>
                        <td className="px-4 py-2.5 text-right font-bold text-yellow-300">{kNom.totalPower_MW} MWe</td>
                        <td className="px-4 py-2.5 text-right">{k120.totalPower_MW} MWe</td>
                        <td className="px-4 py-2.5 font-sans text-slate-400">SWG-601 Renewable PPA Substation (13.8 kV / 480 V)</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-sans text-slate-200 font-medium">Cooling Water Circulation (CT-501)</td>
                        <td className="px-4 py-2.5 text-right">{k50.cwCirculation_m3h} m³/h</td>
                        <td className="px-4 py-2.5 text-right font-bold text-cyan-300">{kNom.cwCirculation_m3h} m³/h</td>
                        <td className="px-4 py-2.5 text-right">{k120.cwCirculation_m3h} m³/h</td>
                        <td className="px-4 py-2.5 font-sans text-slate-400">CT-501 ({eqById('CT-501')?.geometry.cells} cells) + P-501 ({basis.cwSupplyTemp_C}→{basis.cwSupplyTemp_C + basis.cwDeltaT_C}°C)</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-sans text-slate-200 font-medium">Atmospheric Water Harvested (Co-Product)</td>
                        <td className="px-4 py-2.5 text-right text-emerald-300">+{allCases.TURNDOWN_50.streams.find(s => s.id === 'S-08')?.massFlow_tph ?? 0} m³/h</td>
                        <td className="px-4 py-2.5 text-right font-bold text-emerald-300">+{allCases.NOMINAL.streams.find(s => s.id === 'S-08')?.massFlow_tph ?? 0} m³/h</td>
                        <td className="px-4 py-2.5 text-right text-emerald-300">+{allCases.TURNUP_120.streams.find(s => s.id === 'S-08')?.massFlow_tph ?? 0} m³/h</td>
                        <td className="px-4 py-2.5 font-sans text-slate-400">TK-601 Distilled H₂O — offsets CW make-up ({kNom.cwMakeup_m3h} m³/h)</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-sans text-slate-200 font-medium">Solid-Amine Sorbent Replacement</td>
                        <td className="px-4 py-2.5 text-right">{(k50.co2Captured_tph * 1.8).toFixed(1)} kg/h</td>
                        <td className="px-4 py-2.5 text-right font-bold text-emerald-300">{(kNom.co2Captured_tph * 1.8).toFixed(1)} kg/h</td>
                        <td className="px-4 py-2.5 text-right">{(k120.co2Captured_tph * 1.8).toFixed(1)} kg/h</td>
                        <td className="px-4 py-2.5 font-sans text-slate-400">Solid-Amine Monolith cartridges (~1.8 kg/tCO₂, 3-yr bed life)</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-sans text-slate-200 font-medium">N₂ Oxidation Protection Purge &amp; IA</td>
                        <td className="px-4 py-2.5 text-right">Standby (8.5b)</td>
                        <td className="px-4 py-2.5 text-right font-bold text-slate-200">50 kg/h trickle</td>
                        <td className="px-4 py-2.5 text-right">Auto-Purge Ready</td>
                        <td className="px-4 py-2.5 font-sans text-slate-400">V-601 99.9% N₂ Oxidation Guard Skid (XV-601) + 7 barg IA</td>
                      </tr>
                    </>
                  ) : (
                    <>
                      <tr>
                        <td className="px-4 py-2.5 font-sans text-slate-200 font-medium">LP Saturated Steam (3.5 bara)</td>
                        <td className="px-4 py-2.5 text-right">{k50.lpSteamFlow_tph} t/h</td>
                        <td className="px-4 py-2.5 text-right font-bold text-orange-300">{kNom.lpSteamFlow_tph} t/h</td>
                        <td className="px-4 py-2.5 text-right">{k120.lpSteamFlow_tph} t/h</td>
                        <td className="px-4 py-2.5 font-sans text-slate-400">BLR-201 Boiler ({kNom.steamSavedByHP_pct}% saved by HP-301)</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-sans text-slate-200 font-medium">Electrical Power (Total Plant)</td>
                        <td className="px-4 py-2.5 text-right">{k50.totalPower_MW} MWe</td>
                        <td className="px-4 py-2.5 text-right font-bold text-yellow-300">{kNom.totalPower_MW} MWe</td>
                        <td className="px-4 py-2.5 text-right">{k120.totalPower_MW} MWe</td>
                        <td className="px-4 py-2.5 font-sans text-slate-400">SWG-501 ({eqById('SWG-501')?.parameters['Rated Transformer']}, 11 kV / 480 V)</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-sans text-slate-200 font-medium">Cooling Water Circulation</td>
                        <td className="px-4 py-2.5 text-right">{k50.cwCirculation_m3h} m³/h</td>
                        <td className="px-4 py-2.5 text-right font-bold text-cyan-300">{kNom.cwCirculation_m3h} m³/h</td>
                        <td className="px-4 py-2.5 text-right">{k120.cwCirculation_m3h} m³/h</td>
                        <td className="px-4 py-2.5 font-sans text-slate-400">CT-401 ({eqById('CT-401')?.geometry.cells} cells) + P-401 ({basis.cwSupplyTemp_C}→{basis.cwSupplyTemp_C + basis.cwDeltaT_C}°C)</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-sans text-slate-200 font-medium">Raw Make-Up Water (Evap + Blowdown)</td>
                        <td className="px-4 py-2.5 text-right">{k50.cwMakeup_m3h} m³/h</td>
                        <td className="px-4 py-2.5 text-right font-bold text-sky-300">{kNom.cwMakeup_m3h} m³/h</td>
                        <td className="px-4 py-2.5 text-right">{k120.cwMakeup_m3h} m³/h</td>
                        <td className="px-4 py-2.5 font-sans text-slate-400">Filtered industrial water (COC = 4.0)</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-sans text-slate-200 font-medium">{isSaf ? 'FT & Hydrocracker Catalyst Make-Up' : 'MEA Solvent Make-Up'}</td>
                        <td className="px-4 py-2.5 text-right">{(k50.co2Captured_tph * 1.6).toFixed(1)} kg/h</td>
                        <td className="px-4 py-2.5 text-right font-bold text-emerald-300">{(kNom.co2Captured_tph * 1.6).toFixed(1)} kg/h</td>
                        <td className="px-4 py-2.5 text-right">{(k120.co2Captured_tph * 1.6).toFixed(1)} kg/h</td>
                        <td className="px-4 py-2.5 font-sans text-slate-400">{isSaf ? 'Co/Al₂O₃ FT + Pt/SAPO-11 HCU catalyst charge' : 'TK-501 Storage Tank (~1.6 kg MEA / tCO₂)'}</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-sans text-slate-200 font-medium">Instrument Air &amp; N₂ Blanketing</td>
                        <td className="px-4 py-2.5 text-right">140 / 35 Nm³/h</td>
                        <td className="px-4 py-2.5 text-right font-bold text-slate-200">180 / 45 Nm³/h</td>
                        <td className="px-4 py-2.5 text-right">210 / 55 Nm³/h</td>
                        <td className="px-4 py-2.5 font-sans text-slate-400">Oil-free IA @ 7 barg (-40°C dewpoint) + 99.5% N₂</td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            </div>

            {/* Power Breakdown by Sub-Package */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {active.packages.map((p) => (
                <div key={p.id} className="rounded-lg bg-slate-900/70 border border-slate-800 p-3">
                  <div className="text-[10px] font-mono font-bold" style={{ color: p.color }}>
                    {p.id}
                  </div>
                  <div className="text-base font-mono font-bold text-slate-100 mt-1">
                    {Math.round(p.totalPower_kW)} kWe
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{p.totalThermalDuty_MW} MWth duty</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= 07. PROCESS SAFETY & HAZOP ================= */}
        {activeDoc === 'SAFETY' && (
          <div className="max-w-5xl space-y-5 text-xs">
            <div className="border-b border-slate-800 pb-3">
              <div className="text-[11px] font-mono text-red-400">DOC 07 · SC-HSE-001 · API 520/521 + IEC 61511 + HAZOP</div>
              <h2 className="text-xl font-bold text-slate-100 mt-0.5">Process Safety, Relief Sizing &amp; Preliminary HAZOP</h2>
            </div>

            {/* Relief Scenario Table */}
            <div className="rounded-xl border border-red-900/50 bg-slate-900/80 overflow-hidden">
              <div className="px-4 py-2.5 bg-red-950/40 border-b border-red-900/50 font-bold text-red-200 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-red-400" /> {isNanoCu ? 'PSV-201 Nano-Cu Reactor R-201 Relief Comparison (API 520 / 521)' : isDac ? 'PSV-401 CO₂ Train Relief Comparison (API 520 / 521)' : isSaf ? 'PSV-301 FT Reactor Relief Comparison (API 520 / 521)' : 'PSV-103 Stripper Relief Load Comparison (API 520 / 521)'}
                </span>
                <span className="font-mono text-amber-300">Selected API 526 Orifice: &quot;{kNom.psvOrificeLetter}&quot;</span>
              </div>
              <table className="w-full text-left font-mono text-[11px]">
                <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2">Safety Scenario</th>
                    <th className="px-3 py-2 text-right">Relief Load (t/h)</th>
                    <th className="px-3 py-2 text-right">Relieving P (bara)</th>
                    <th className="px-3 py-2">Governing Effect &amp; Safeguard</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {(isNanoCu
                    ? ([
                        ['SAFETY_BLOCKED_OUTLET', 'Blocked H₂ vent header during CuCl₂/NaBH₄ reduction or accidental water ingress; PAHH-201 trips P-101/P-102 & PSV-201 relieves to V-501.'],
                        ['SAFETY_CW_FAILURE', 'Loss of -20 °C Brine Chiller CH-501 / CW; R-201 temp rises >50 °C causing particle agglomeration; TAHH-201 trips feed & PALL-501 cuts C-401 heat.'],
                        ['SAFETY_COMP_TRIP', 'Loss of positive 99.999% Argon blanket (V-601) or O₂ > 50 ppmv; PALL-601 / AT-201 immediately stop synthesis & open backup Ar purge XV-601.'],
                        ['SAFETY_FIRE', 'API 521 external solvent pool fire on Hexane/Toluene recovery C-402 / TK-401; PSVs relieve vapor at 121% MAWP to V-501 & foam deluge activates.'],
                      ] as const)
                    : isDac
                    ? ([
                        ['SAFETY_BLOCKED_OUTLET', 'Export ESDV-402 closure during full K-401 compression; PAHH-401 trips K-401 & PSV-401 relieves CO₂.'],
                        ['SAFETY_CW_FAILURE', 'Loss of P-501 cooling water to E-201 & K-401 intercoolers; PALL-501 trips HP-301/BLR-301 & K-401.'],
                        ['SAFETY_COMP_TRIP', 'VP-201 vacuum loss / O₂ ingress while A-102 is at 95 °C; AT-103 & TAHH-103 cut heat & inject N₂ from V-601.'],
                        ['SAFETY_FIRE', 'API 521 external fire on CO₂ export surge/bullet V-402; PSV-401 relieves at 121% MAWP.'],
                      ] as const)
                    : ([
                        ['SAFETY_BLOCKED_OUTLET', 'Full reboiler vapor generation; PAH-105 trips BLR-201 & HP-301 (SIL-2).'],
                        ['SAFETY_CW_FAILURE', 'Loss of E-103 overhead condensation; PAL-402 trips K-601 & cuts steam.'],
                        ['SAFETY_COMP_TRIP', 'Downstream K-601 trip / ESDV closure; ASV-601 & PSV-103 relieve CO₂.'],
                        ['SAFETY_FIRE', 'API 521 external pool fire on C-103 insulated wetted surface (F=0.3).'],
                      ] as const)
                  ).map(([cid, note]) => {
                    const snap = allCases[cid];
                    const psv = snap.equipment.find((e) => e.kind === 'psv');
                    return (
                      <tr key={cid}>
                        <td className="px-3 py-2 font-sans font-semibold text-slate-200">{getCaseDef(model, cid).shortLabel}</td>
                        <td className="px-3 py-2 text-right font-bold text-red-300">{snap.kpis.psvReliefLoad_tph} t/h</td>
                        <td className="px-3 py-2 text-right text-amber-300">{psv?.operatingPressure_bara} bara</td>
                        <td className="px-3 py-2 font-sans text-slate-400">{note}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Preliminary HAZOP Register */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-x-auto">
              <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 font-bold text-slate-200">
                Preliminary HAZOP &amp; Safety Instrumented Function (SIF) Summary
              </div>
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-950/60 text-slate-400 font-mono text-[10px] uppercase border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2">Node / Deviation</th>
                    <th className="px-3 py-2">Credible Cause</th>
                    <th className="px-3 py-2">Consequence</th>
                    <th className="px-3 py-2">Engineered Safeguards (BPCS / SIS)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-slate-300">
                  {isNanoCu ? (
                    <>
                      <tr>
                        <td className="px-3 py-2 font-semibold text-cyan-300">R-201 / V-102 · Water Ingress into NaBH₄</td>
                        <td className="px-3 py-2">Wet recycled triglyme (&gt;100 ppm H₂O) or jacket leak into NaBH₄</td>
                        <td className="px-3 py-2">Rapid exothermic H₂ evolution (4 mol H₂/mol NaBH₄) &amp; vessel overpressure</td>
                        <td className="px-3 py-2">AT-404 Karl-Fischer interlock, PAHH-201 (SIL-2) feed trip, PSV-201 (API &quot;{kNom.psvOrificeLetter}&quot;) → V-501</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-semibold text-cyan-300">R-201 / E-201 · Chiller Loss / High Temp</td>
                        <td className="px-3 py-2">CH-501 brine chiller trip or loss of jacket agitation during rapid addition</td>
                        <td className="px-3 py-2">Temp climbs &gt;50 °C → Cu NP agglomeration (&gt;10 nm) &amp; solvent boil-up</td>
                        <td className="px-3 py-2">TAHH-201 (SIL-2, 52 °C) trips P-101/P-102 + emergency cold brine dump XV-201</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-semibold text-cyan-300">M-302 / V-501 · H₂ &amp; Hexane Flammable Cloud</td>
                        <td className="px-3 py-2">Insufficient Argon sweep during Stage-3 DI H₂O quench of excess NaBH₄</td>
                        <td className="px-3 py-2">Explosive H₂/Hexane atmosphere (&gt;4% H₂ LEL) in Class I Div 1 zone</td>
                        <td className="px-3 py-2">Continuous Ar sweep (&lt;1% H₂), AT-501 (SIL-2, 25% LEL) trip + TOX V-501 + foam deluge</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-semibold text-cyan-300">R-201 / TK-301 · Argon Loss / O₂ Ingress</td>
                        <td className="px-3 py-2">V-601 Argon supply failure or seal leak on CF-301..303</td>
                        <td className="px-3 py-2">Rapid Cu(0) surface oxidation to Cu₂O/CuO destroying low-T sintering &amp; conductivity</td>
                        <td className="px-3 py-2">PALL-601 (SIL-2) &amp; AT-201/AT-305 (50 ppmv O₂) trip feed + backup Ar cylinder bank XV-601</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-semibold text-cyan-300">C-401 / C-402 · Solvent Pool Fire / Overheating</td>
                        <td className="px-3 py-2">Hexane/Toluene flange leak or vacuum column bottoms &gt;170 °C</td>
                        <td className="px-3 py-2">Solvent fire (API 521) or thermal degradation of DBEDA / n-nonylamine</td>
                        <td className="px-3 py-2">Class I Div 1 Group B electrical, UV-IR fire detectors, foam deluge, XV-401 heat cutoff</td>
                      </tr>
                    </>
                  ) : isDac ? (
                    <>
                      <tr>
                        <td className="px-3 py-2 font-semibold text-cyan-300">A-102 · High Temp / O₂ Ingress</td>
                        <td className="px-3 py-2">VP-201 trip, air damper leak, or TCV-301 stuck open at 95 °C</td>
                        <td className="px-3 py-2">Irreversible solid-amine sorbent oxidation (&gt;115 °C / O₂ &gt; 0.5%)</td>
                        <td className="px-3 py-2">TAHH-103 (SIL-2) &amp; AT-103 (SIL-2) cut HP-301/BLR-301 + open XV-601 N₂ purge (V-601)</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-semibold text-cyan-300">K-401 · Blocked CO₂ Discharge</td>
                        <td className="px-3 py-2">Spurious ESDV-402 closure or downstream pipeline block</td>
                        <td className="px-3 py-2">CO₂ compressor overpressure &gt; {eqById('K-401')?.designPressure_bara} bara MAWP</td>
                        <td className="px-3 py-2">PAHH-401 (SIL-2) K-401 trip + PSV-401 (API Orifice &quot;{kNom.psvOrificeLetter}&quot;)</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-semibold text-cyan-300">CT-501 · No CW Flow</td>
                        <td className="px-3 py-2">Power outage or CW pump P-501 trip</td>
                        <td className="px-3 py-2">E-201 condenser &amp; K-401 intercoolers overheat; vacuum degrades</td>
                        <td className="px-3 py-2">2×100% spared P-501, PALL-501 (SIL-1) auto-trip of HP-301, BLR-301 &amp; K-401</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-semibold text-cyan-300">D-401 · High CO₂ Moisture</td>
                        <td className="px-3 py-2">3A Mol-sieve dryer bed breakthrough (&gt;30 ppmv H₂O)</td>
                        <td className="px-3 py-2">Pipeline carbonic acid corrosion / cryogenic hydrate plugging</td>
                        <td className="px-3 py-2">Online dewpoint analyzer AT-401 high-high alarm + ESDV-402 isolation</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-semibold text-cyan-300">
                          {isLiq ? 'V-402 · Cryo CO₂ Leak' : 'P-401 / V-402 · Dense CO₂ Release'}
                        </td>
                        <td className="px-3 py-2">Flange/seal leak on {isLiq ? '-28 °C / 15.5 bara liquid CO₂ line' : `${basis.pipelineExportP_bara} bara 900# CO₂ line`}</td>
                        <td className="px-3 py-2">CO₂ asphyxiation plume / Joule-Thomson dry-ice embrittlement (-56 °C)</td>
                        <td className="px-3 py-2">Perimeter CO₂ gas detectors, TALL-402 (SIL-1), ESDV-402 sectionalization, LTCS piping</td>
                      </tr>
                    </>
                  ) : (
                    <>
                      <tr>
                        <td className="px-3 py-2 font-semibold text-cyan-300">C-103 · High Pressure</td>
                        <td className="px-3 py-2">Blocked overhead PCV-105 or K-601 compressor trip</td>
                        <td className="px-3 py-2">Stripper overpressure &gt; {eqById('C-103')?.designPressure_bara} bara MAWP</td>
                        <td className="px-3 py-2">PAH-105 (SIL-2) steam/HP cutoff + PSV-103 (API Orifice &quot;{kNom.psvOrificeLetter}&quot;)</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-semibold text-cyan-300">CT-401 · No CW Flow</td>
                        <td className="px-3 py-2">Power outage or CW pump P-401 trip</td>
                        <td className="px-3 py-2">E-103 / K-601 intercoolers overheat; PSV-103 lifts</td>
                        <td className="px-3 py-2">2×50%+1 spare P-401, PAL-402 auto-trip of K-601 &amp; reboiler turndown</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-semibold text-cyan-300">D-601 · High Moisture</td>
                        <td className="px-3 py-2">Mol-sieve bed breakthrough (&gt;30 ppmv H₂O)</td>
                        <td className="px-3 py-2">Carbonic acid corrosion / cryogenic hydrate plugging</td>
                        <td className="px-3 py-2">Online dewpoint analyzer AT-602 high-high alarm + ESDV-605 isolation</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-semibold text-cyan-300">
                          {isLiq ? 'E-605 · NH₃ / Cold Leak' : 'P-601 · Dense CO₂ Release'}
                        </td>
                        <td className="px-3 py-2">Flange/seal leak on {isLiq ? 'NH₃ chiller or -28°C CO₂' : `${basis.pipelineExportP_bara} bara 900# CO₂ line`}</td>
                        <td className="px-3 py-2">CO₂ asphyxiation plume / Joule-Thomson dry-ice embrittlement</td>
                        <td className="px-3 py-2">Perimeter CO₂{isLiq ? '/NH₃' : ''} gas detectors, ESDV-605/606 sectionalization, LTCS piping</td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================= 08. COST ESTIMATION (AACE CLASS 3 & CLASS 2) ================= */}
        {activeDoc === 'COST_EST' && (
          <div className="max-w-5xl space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <div className="text-[11px] font-mono text-emerald-400">DOC 08 · SC-CE-001 · AACE RP 18R-97</div>
                <h2 className="text-xl font-bold text-slate-100 mt-0.5">
                  CAPEX &amp; OPEX Cost Estimation — AACE Class 3 (FEED) vs Class 2 (3D MTO)
                </h2>
              </div>
              <button
                onClick={() => exportCostEstimateCSV(model)}
                className="px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" /> Export Cost CSV
              </button>
            </div>

            {/* Executive Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="rounded-xl border border-blue-900/60 bg-blue-950/25 p-3.5">
                <div className="text-[10px] font-mono text-blue-400 uppercase font-bold">AACE Class 3 (FEED)</div>
                <div className="text-2xl font-mono font-bold text-white mt-1">${cost.totalCapex_c3_MUSD}M</div>
                <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                  Range (-20/+30%): ${cost.c3Low_MUSD}M – ${cost.c3High_MUSD}M
                </div>
              </div>
              <div className="rounded-xl border border-emerald-900/60 bg-emerald-950/25 p-3.5">
                <div className="text-[10px] font-mono text-emerald-400 uppercase font-bold">AACE Class 2 (3D MTO)</div>
                <div className="text-2xl font-mono font-bold text-emerald-300 mt-1">${cost.totalCapex_c2_MUSD}M</div>
                <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                  Range (-15/+20%): ${cost.c2Low_MUSD}M – ${cost.c2High_MUSD}M
                </div>
              </div>
              <div className="rounded-xl border border-amber-900/60 bg-amber-950/25 p-3.5">
                <div className="text-[10px] font-mono text-amber-400 uppercase font-bold">Annual Operating Cost</div>
                <div className="text-2xl font-mono font-bold text-amber-300 mt-1">${cost.annualOpex_MUSD}M/yr</div>
                <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                  {isNanoCu ? '8,000 h/yr · $48/kg NaBH₄ · 92% Solvent Rec.' : isDac ? '8,000 h/yr · $45/MWh PPA · $38/t Sorbent' : isSaf ? '8,000 h/yr · $55/MWh · $0.19/Nm³ CH₄' : '8,000 h/yr · $65/MWh · $18/t stm'}
                </div>
              </div>
              <div className="rounded-xl border border-purple-900/60 bg-purple-950/25 p-3.5">
                <div className="text-[10px] font-mono text-purple-400 uppercase font-bold">
                  {isNanoCu ? 'Levelized Nano-Cu Cost' : isSaf ? 'Min. SAF Price (MESP)' : isDac ? 'Levelized DAC Cost (LCOD)' : 'Levelized Capture Cost'}
                </div>
                <div className="text-2xl font-mono font-bold text-purple-300 mt-1">
                  ${cost.lcoc_USD_per_tCO2}{isNanoCu ? '/kg' : isSaf ? '/gal' : '/t'}
                </div>
                <div className="text-[11px] font-mono text-slate-400 mt-0.5">CAPEX (15y @ 7%) + OPEX</div>
              </div>
            </div>

            {/* WBS Comparison Table */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-x-auto">
              <table className="w-full text-xs text-left font-mono">
                <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2.5">WBS</th>
                    <th className="px-3 py-2.5">Cost Element</th>
                    <th className="px-3 py-2.5">Live 3D / Model Basis</th>
                    <th className="px-3 py-2.5 text-right text-blue-300">Class 3 FEED ($k)</th>
                    <th className="px-3 py-2.5 text-right text-emerald-300">Class 2 MTO ($k)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {cost.lines.map((l) => (
                    <tr key={l.wbs}>
                      <td className="px-3 py-2 text-slate-500">{l.wbs}</td>
                      <td className="px-3 py-2 font-sans text-slate-200 font-medium">{l.category}</td>
                      <td className="px-3 py-2 font-sans text-slate-400 text-[11px]">{l.basis}</td>
                      <td className="px-3 py-2 text-right text-slate-200">${l.class3_kUSD.toLocaleString()}</td>
                      <td className="px-3 py-2 text-right text-emerald-200">${l.class2_kUSD.toLocaleString()}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-950/60 font-bold">
                    <td className="px-3 py-2" />
                    <td className="px-3 py-2 font-sans text-slate-100">Subtotal — Direct Field Costs (DFC)</td>
                    <td className="px-3 py-2" />
                    <td className="px-3 py-2 text-right text-blue-300">${cost.directTotal_c3.toLocaleString()}</td>
                    <td className="px-3 py-2 text-right text-emerald-300">${cost.directTotal_c2.toLocaleString()}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 text-slate-500">800</td>
                    <td className="px-3 py-2 font-sans text-slate-300">Indirects (EPCM Engineering, CM, Freight, Spares)</td>
                    <td className="px-3 py-2 font-sans text-slate-500 text-[11px]">24% DFC (Class 3) / 22% DFC (Class 2)</td>
                    <td className="px-3 py-2 text-right text-slate-300">${cost.indirectTotal_c3.toLocaleString()}</td>
                    <td className="px-3 py-2 text-right text-slate-300">${cost.indirectTotal_c2.toLocaleString()}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 text-slate-500">900</td>
                    <td className="px-3 py-2 font-sans text-slate-300">Project Contingency</td>
                    <td className="px-3 py-2 font-sans text-slate-500 text-[11px]">20% (Class 3) vs 10% (Class 2 MTO)</td>
                    <td className="px-3 py-2 text-right text-amber-300">${cost.contingency_c3.toLocaleString()}</td>
                    <td className="px-3 py-2 text-right text-amber-300">${cost.contingency_c2.toLocaleString()}</td>
                  </tr>
                  <tr className="bg-slate-950 font-bold text-sm">
                    <td className="px-3 py-2.5 text-cyan-400">TIC</td>
                    <td className="px-3 py-2.5 font-sans text-white">TOTAL INSTALLED COST (CAPEX)</td>
                    <td className="px-3 py-2.5 font-sans text-[11px] text-slate-400">2026 USD Basis</td>
                    <td className="px-3 py-2.5 text-right text-blue-400">${cost.totalCapex_c3_MUSD} M</td>
                    <td className="px-3 py-2.5 text-right text-emerald-400">${cost.totalCapex_c2_MUSD} M</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Annual OPEX Breakdown */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 text-xs font-bold text-slate-200">
                Annual OPEX Breakdown (Nominal {kNom.co2Captured_tpd} {isNanoCu ? 'kg/d Cu NP' : 'TPD'} · 8,000 h/yr)
              </div>
              <table className="w-full text-xs text-left font-mono">
                <tbody className="divide-y divide-slate-800/70">
                  {cost.opexBreakdown.map((o) => (
                    <tr key={o.item}>
                      <td className="px-4 py-2 font-sans text-slate-200">{o.item}</td>
                      <td className="px-4 py-2 font-sans text-slate-400 text-[11px]">{o.basis}</td>
                      <td className="px-4 py-2 text-right text-amber-300">${o.annual_kUSD.toLocaleString()} k/yr</td>
                      <td className="px-4 py-2 text-right text-slate-200 font-bold">
                        ${o.perTonne_USD} {isNanoCu ? '/kg Cu' : isSaf ? '/gal' : '/tCO₂'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================= 09. OPEN POINTS REGISTER ================= */}
        {activeDoc === 'OPEN_POINTS' && (
          <div className="max-w-5xl space-y-4">
            <div className="border-b border-slate-800 pb-3 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-mono text-amber-400">DOC 09 · SC-OP-001 · LIVE MODEL + USER TRACKED</div>
                <h2 className="text-xl font-bold text-slate-100 mt-0.5">
                  Open Points &amp; Technical Hold Register ({openPoints.filter((o) => o.status !== 'Closed').length} Active)
                </h2>
              </div>
            </div>

            <form onSubmit={handleAddOpenPoint} className="flex flex-wrap gap-2 bg-slate-900/70 border border-slate-800 rounded-xl p-3">
              <select
                value={newOpDisc}
                onChange={(e) => setNewOpDisc(e.target.value as OpenPointItem['discipline'])}
                className="bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-xs font-mono text-slate-200"
              >
                {['Process', 'Piping / CAD', 'Mechanical', 'Safety / HSE', 'Electrical / I&C', 'Commercial'].map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Log new technical query / design hold..."
                value={newOpTitle}
                onChange={(e) => setNewOpTitle(e.target.value)}
                className="flex-1 min-w-[220px] bg-slate-950 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-100"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Open Point
              </button>
            </form>

            <div className="space-y-2">
              {openPoints.map((op) => (
                <div
                  key={op.id}
                  className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 ${
                    op.status === 'Closed'
                      ? 'bg-slate-950/40 border-slate-800/60 opacity-60'
                      : 'bg-slate-900/80 border-slate-800'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                      <span className="font-bold text-amber-400">{op.id}</span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">{op.discipline}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-bold ${
                          op.priority === 'High'
                            ? 'bg-red-500/20 text-red-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {op.priority}
                      </span>
                      <span className="text-slate-500">Target: {op.targetGate}</span>
                      {op.autoTriggered && (
                        <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                          AUTO-FLAGGED BY 3D/HMB
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-bold text-slate-100">{op.title}</div>
                    <div className="text-[11px] text-slate-400">{op.detail}</div>
                  </div>

                  <button
                    onClick={() => cycleOpStatus(op.id, op.status)}
                    className={`px-2.5 py-1 rounded text-[11px] font-mono font-bold shrink-0 border ${
                      op.status === 'Closed'
                        ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                        : op.status === 'In Review'
                        ? 'bg-sky-500/20 border-sky-500/40 text-sky-300'
                        : 'bg-red-500/20 border-red-500/40 text-red-300'
                    }`}
                    title="Click to cycle status: Open → In Review → Closed"
                  >
                    {op.status}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= 10. ENGINEERING GAPS ================= */}
        {activeDoc === 'GAPS' && (
          <div className="max-w-5xl space-y-4">
            <div className="border-b border-slate-800 pb-3">
              <div className="text-[11px] font-mono text-purple-400">DOC 10 · SC-GAP-001 · FEED → EPC MATURITY ASSESSMENT</div>
              <h2 className="text-xl font-bold text-slate-100 mt-0.5">Engineering Gaps &amp; Class 3 / Class 2 Readiness</h2>
            </div>

            <div className="space-y-3">
              {gaps.map((g) => (
                <div key={g.id} className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-purple-400">{g.id}</span>
                      <h3 className="text-sm font-bold text-slate-100">{g.area}</h3>
                    </div>
                    <span className="font-mono text-xs font-bold text-cyan-300">{g.readinessPct}% Ready</span>
                  </div>
                  <div className="h-2 bg-slate-950 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${
                        g.readinessPct >= 75 ? 'bg-emerald-500' : g.readinessPct >= 50 ? 'bg-amber-400' : 'bg-red-500'
                      }`}
                      style={{ width: `${g.readinessPct}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-1 text-[11px]">
                    <div className="p-2 rounded bg-slate-950/70 border border-slate-800">
                      <div className="text-[10px] font-mono text-slate-500 uppercase">Current Digital Plant</div>
                      <div className="text-slate-300 mt-0.5">{g.currentState}</div>
                    </div>
                    <div className="p-2 rounded bg-slate-950/70 border border-slate-800">
                      <div className="text-[10px] font-mono text-blue-400 uppercase">Required for Class 3 (FEED)</div>
                      <div className="text-slate-300 mt-0.5">{g.targetForClass3}</div>
                    </div>
                    <div className="p-2 rounded bg-slate-950/70 border border-slate-800">
                      <div className="text-[10px] font-mono text-emerald-400 uppercase">Required for Class 2 (IFC)</div>
                      <div className="text-slate-300 mt-0.5">{g.targetForClass2}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= 11. OPERATIONS SOPs ================= */}
        {activeDoc === 'SOPS' && (
          <div className="max-w-4xl space-y-4 text-xs text-slate-300 leading-relaxed">
            <div className="border-b border-slate-800 pb-3">
              <div className="text-[11px] font-mono text-emerald-400">DOC 11 · SC-SOP-001 · FIELD &amp; DCS OPERATOR MANUAL</div>
              <h2 className="text-xl font-bold text-slate-100 mt-0.5">Standard Operating Procedures (SOPs)</h2>
            </div>

            {(isNanoCu
              ? [
                  {
                    code: 'SOP-01',
                    title: 'Argon Inertization & Precursor Start-Up (US 9,378,861 B2)',
                    steps: [
                      <>Verify Class I Div 1 E-House <TagBtn id="SWG-601" /> (+50 Pa safe-air purge), H₂ Thermal Oxidizer <TagBtn id="V-501" /> online, and 99.999% Argon Skid <TagBtn id="V-601" /> at 10 bara.</>,
                      <>Purge <TagBtn id="V-101" />, <TagBtn id="V-102" />, <TagBtn id="R-201" />, <TagBtn id="V-202" />, <TagBtn id="CF-301" />–<TagBtn id="CF-303" />, and <TagBtn id="TK-301" /> with Argon until O₂ analyzers read &lt;20 ppmv and Karl-Fischer AT-404 confirms anhydrous triglyme &lt;30 ppmw H₂O.</>,
                      <>Start Cooling Tower <TagBtn id="CT-501" /> and Cryo Brine Chiller <TagBtn id="CH-501" />; establish -20 °C brine supply to <TagBtn id="E-201" /> and -5 °C jacket on <TagBtn id="TK-301" />.</>,
                      <>Dissolve CuCl₂·2H₂O + DBEDA + n-nonylamine in triglyme at 45 °C (2 h) in <TagBtn id="V-101" /> (dark-blue complex) and prepare dry 2.0 M NaBH₄ + ligands at 45 °C (1 h) in <TagBtn id="V-102" />.</>,
                      <>Pre-charge <TagBtn id="R-201" /> with heated NaBH₄ via <TagBtn id="P-102" />, then initiate rapid heated Cu(II) injection via <TagBtn id="P-101" /> (&lt;5 min) holding <TagBtn id="R-201" /> at {basis.nanoCuReactionTemp_C ?? 40} °C.</>,
                    ],
                  },
                  {
                    code: 'SOP-02',
                    title: 'Normal Steady-State Synthesis, 3-Stage Wash & Solvent Recycle',
                    steps: [
                      <>Verify <TagBtn id="R-201" /> reaction progression (dark purple → cloudy white → yellow-brown → dark brown Cu colloid at 20 min) and immediate cryo quench to {basis.nanoCuQuenchTemp_C ?? -10} °C in <TagBtn id="E-201" /> / <TagBtn id="V-202" />.</>,
                      <>Operate 1,000 RPM Centrifuges <TagBtn id="CF-301" /> / <TagBtn id="CF-302" /> / <TagBtn id="CF-303" /> and 20 kHz Ultrasonic Washers <TagBtn id="M-301" /> (Hexane/DCHA) &amp; <TagBtn id="M-302" /> (Toluene/DCHA/DI H₂O), keeping Argon sweep H₂ &lt; 1.0 vol% into <TagBtn id="V-501" />.</>,
                      <>Run Vacuum Column <TagBtn id="C-401" /> (0.15 bara / 145 °C), Wash Column <TagBtn id="C-402" />, and 4A Dryer <TagBtn id="TK-401" /> for {basis.nanoCuSolventRecycle_pct ?? 92}% solvent recycle; verify XRD pure Cu(0) &amp; {kNom.specificReboilerDuty_GJpt} nm TEM QC before -5 °C storage in <TagBtn id="TK-301" />.</>,
                    ],
                  },
                  {
                    code: 'SOP-03',
                    title: 'Specialty Batch Turndown (50%) & Peak Campaign (120%)',
                    steps: [
                      <><strong>At 50% Turndown ({k50.co2Captured_tpd} kg/d):</strong> Preserve &lt;5 min Cu-into-NaBH₄ addition window via <TagBtn id="P-101" /> VFD trim and maintain <TagBtn id="C-401" /> minimum reflux ratio.</>,
                      <><strong>At 120% Peak Campaign ({k120.co2Captured_tpd} kg/d):</strong> Verify <TagBtn id="CH-501" /> -20 °C brine margin on <TagBtn id="E-201" /> and full Argon dilution sweep in <TagBtn id="M-302" /> → <TagBtn id="V-501" />.</>,
                    ],
                  },
                  {
                    code: 'SOP-04',
                    title: 'Planned Shutdown & Argon Preservation',
                    steps: [
                      <>Stop <TagBtn id="P-101" /> CuCl₂ feed first, complete 20-min reaction &amp; -10 °C quench, flush <TagBtn id="R-201" /> and <TagBtn id="CF-301" />–<TagBtn id="CF-303" /> with degassed anhydrous solvent, and isolate <TagBtn id="TK-301" /> at -5 °C under positive Argon.</>,
                      <>Ramp down <TagBtn id="C-401" /> / <TagBtn id="C-402" /> reboilers under Argon blanket and keep <TagBtn id="V-501" /> oxidizer running until all H₂/VOC analyzers read 0% LEL.</>,
                    ],
                  },
                  {
                    code: 'SOP-05',
                    title: 'Emergency Shutdown (ESD) — H₂ Overpressure, Chiller Loss & O₂ Ingress',
                    steps: [
                      <><strong>Initiation:</strong> Automatic SIL-2 trip on TAHH-201 (&gt;52 °C), PAHH-201 (&gt;4.8 bara), AT-201 (&gt;50 ppmv O₂), AT-501 (≥25% H₂/Hexane LEL), or PALL-601 (Argon loss).</>,
                      <>Confirm immediate trip of <TagBtn id="P-101" /> / <TagBtn id="P-102" />, max -20 °C brine quench to <TagBtn id="R-201" /> / <TagBtn id="E-201" />, emergency Argon purge XV-601 from <TagBtn id="V-601" />, cutoff of <TagBtn id="C-401" /> reboiler, and closure of ESDV-301 on <TagBtn id="TK-301" />.</>,
                      <>Verify <TagBtn id="PSV-201" /> closed-header relief into <TagBtn id="V-501" /> and ATEX foam deluge readiness if fire/LEL confirmed.</>,
                    ],
                  },
                ]
              : isDac
              ? [
                  {
                    code: 'SOP-01',
                    title: 'Cold Start-Up & 3-Bank Solid-Amine TVSA Commissioning',
                    steps: [
                      <>Verify Renewable Substation <TagBtn id="SWG-601" />, Instrument Air (7 barg), and N₂ Oxidation Guard <TagBtn id="V-601" /> (pressurized ≥ 8.5 bara, 99.9% N₂).</>,
                      <>Start Cooling Tower <TagBtn id="CT-501" /> fans and CW Pumps <TagBtn id="P-501" />; confirm CW header at 4.2 bara and supply temp ≤ {basis.cwSupplyTemp_C} °C.</>,
                      <>Warm TES Buffer <TagBtn id="TK-301" /> to 105 °C via {(basis.dacHeatPumpEnabled ?? true) ? <><TagBtn id="HP-301" /> and </> : null}<TagBtn id="BLR-301" />; verify Thermal Manifold <TagBtn id="E-301" /> readiness.</>,
                      <>Start Axial Air Fan Array <TagBtn id="B-101" /> across Prefilter <TagBtn id="F-101" /> and Bank A <TagBtn id="A-101" /> to load solid-amine monoliths with ambient air CO₂ ({basis.ambientCO2_ppm ?? 450} ppmv, {basis.dacCaptureFrac_pct ?? 60}% capture).</>,
                      <>Seal Bank B <TagBtn id="A-102" />, start Dry Screw Vacuum Pump <TagBtn id="VP-201" /> to pull {basis.desorptionVac_bara ?? 0.2} bara (confirm AT-103 O₂ &lt; 0.5% before heating), then open TCV-301 to heat bed to {basis.desorptionTemp_C ?? 95} °C.</>,
                      <>Route condensed atmospheric water from <TagBtn id="V-201" /> to <TagBtn id="TK-601" />, start CO₂ Compressor <TagBtn id="K-401" />, align 3A Mol-Sieve Dryer <TagBtn id="D-401" /> (&lt;30 ppmv H₂O), bring <TagBtn id="U-401" /> online, and open export via <TagBtn id="V-402" />.</>,
                    ],
                  },
                  {
                    code: 'SOP-02',
                    title: 'Normal Steady-State Cycling (100% Nominal — 60-Min TVSA)',
                    steps: [
                      <>Monitor continuous 3-bank staggered TVSA sequencing (<TagBtn id="A-101" /> Ads / <TagBtn id="A-102" /> Des / <TagBtn id="A-103" /> Cool) holding {kNom.co2Captured_tpd} TPD CO₂ and &lt;115 °C solid-amine oxidation ceiling.</>,
                      <>Check Prefilter <TagBtn id="F-101" /> ΔP (replace pleated media if ΔP &gt; 120 Pa) and verify Atmospheric Water Harvest in <TagBtn id="TK-601" /> offsets <TagBtn id="CT-501" /> make-up.</>,
                      <>Verify Dryer <TagBtn id="D-401" /> analyzer AT-401 reads &lt;30 ppmv H₂O and log MRV custody flow FT-402 on <TagBtn id="V-402" /> for IRA 45Q / Frontier CDR verification.</>,
                    ],
                  },
                  {
                    code: 'SOP-03',
                    title: 'Renewable Curtailment (50% Turndown) & Humid Summer Peak (120%)',
                    steps: [
                      <><strong>At 50% Turndown ({k50.co2Captured_tpd} TPD):</strong> Park half of modular contactor banks in sealed ambient standby; run <TagBtn id="VP-201" /> &amp; <TagBtn id="K-401" /> on VFD/anti-surge control to follow wind/solar availability.</>,
                      <><strong>At 120% Humid Summer Peak ({k120.co2Captured_tpd} TPD):</strong> Increased ambient RH boosts water co-adsorption; verify <TagBtn id="E-201" /> condensation duty, <TagBtn id="V-201" /> drain capacity LCV-201, and <TagBtn id="CT-501" /> full fan speed.</>,
                    ],
                  },
                  {
                    code: 'SOP-04',
                    title: 'Normal Planned Shutdown & Solid-Amine Sorbent Preservation',
                    steps: [
                      <>Complete active desorption cycle on <TagBtn id="A-102" />, stop heating (<TagBtn id="HP-301" /> / <TagBtn id="BLR-301" />), and cool all solid-amine beds below 45 °C under vacuum or N₂ blanket from <TagBtn id="V-601" /> BEFORE opening ambient air dampers.</>,
                      <>Unload <TagBtn id="K-401" />, stop <TagBtn id="U-401" /> and <TagBtn id="VP-201" />, close export ESDV-402 on <TagBtn id="V-402" />, and secure <TagBtn id="B-101" /> air intake dampers.</>,
                    ],
                  },
                  {
                    code: 'SOP-05',
                    title: 'Emergency Shutdown (ESD) — Vacuum Loss / O₂ Ingress, CW Loss & Blocked CO₂',
                    steps: [
                      <><strong>Initiation:</strong> Automatic SIL-2 trip via AT-103 (&gt;0.5% O₂ in hot bed), TAHH-103 (&gt;115 °C), PAHH-401 (K-401 High-High P), or PALL-501 (CW Loss) — OR manual ESD pushbutton.</>,
                      <>Confirm immediate thermal cutoff on <TagBtn id="HP-301" /> / <TagBtn id="BLR-301" />, automatic N₂ inert purge from <TagBtn id="V-601" /> (XV-601 open) into <TagBtn id="A-102" />, trip of <TagBtn id="K-401" />, and closure of ESDV-402.</>,
                      <>If CO₂ train pressure exceeds MAWP, confirm <TagBtn id="PSV-401" /> lifts cleanly (ZS-401) and verify perimeter CO₂ gas detectors clear before field re-entry.</>,
                    ],
                  },
                ]
              : [
              {
                code: 'SOP-01',
                title: 'Cold Start-Up & Solvent Loop Commissioning',
                steps: [
                  <>Verify Instrument Air (7 barg), N₂ blanketing on <TagBtn id="TK-501" /> (+20 mbar), and Substation <TagBtn id="SWG-501" /> switchgear readiness.</>,
                  <>Start Cooling Tower <TagBtn id="CT-401" /> fans and CW Circulation Pumps <TagBtn id="P-401" />; confirm CW header pressure 4.2 bara and supply temp ≤ {basis.cwSupplyTemp_C} °C.</>,
                  <>Transfer {basis.amineConc_wtPct} wt% MEA solvent from <TagBtn id="TK-501" /> to establish 50% sump levels in <TagBtn id="C-102" /> and <TagBtn id="C-103" />. Start Rich Pump <TagBtn id="P-101" /> (min-flow open) and Lean Pump <TagBtn id="P-102" /> at 50% circulation.</>,
                  <>Warm Stripper <TagBtn id="C-103" /> via Boiler <TagBtn id="BLR-201" /> at ≤ 2 °C/min until bottom reaches 115 °C and pressure stabilizes at {basis.stripperPressure_bara} bara.</>,
                  <>Start Flue Gas Blower <TagBtn id="B-101" /> at 40% VFD speed; confirm <TagBtn id="C-101" /> DCC outlet ≤ 40 °C before routing gas into Absorber <TagBtn id="C-102" />.</>,
                  <>Once overhead CO₂ purity exceeds 99% at <TagBtn id="V-101" />, start Compressor <TagBtn id="K-601" /> on full anti-surge recycle (ASV-601), align Dryer <TagBtn id="D-601" />, bring {basis.heatPumpEnabled ? <><TagBtn id="HP-301" /> and </> : null}<TagBtn id="U-601" /> online, and open export to <TagBtn id="V-602" />.</>,
                ],
              },
              {
                code: 'SOP-02',
                title: 'Normal Steady-State Operation (100% Nominal)',
                steps: [
                  <>Monitor CO₂ capture rate ({kNom.co2Captured_tpd} TPD target) via AT-102 and maintain Absorber <TagBtn id="C-102" /> flooding in 55–72% optimal band.</>,
                  <>Check Cross-HX <TagBtn id="E-101" /> approach ΔT ({basis.crossApproachDT_C} °C design) daily for amine fouling; verify Lean Amine return temp at <TagBtn id="E-104" /> holds 40 °C.</>,
                  <>Verify Dryer <TagBtn id="D-601" /> moisture analyzer AT-602 reads &lt; 25 ppmv H₂O and inspect condensate quality returning to <TagBtn id="V-201" />.</>,
                ],
              },
              {
                code: 'SOP-03',
                title: 'Load Following — 50% Turndown & 120% Turn-Up Ramp',
                steps: [
                  <>Limit flue gas ramp rate to ≤ 3%/min on <TagBtn id="B-101" /> so Stripper <TagBtn id="C-103" /> thermal inertia and L/G ratio track without foaming.</>,
                  <><strong>At 50% Turndown ({k50.co2Captured_tpd} TPD):</strong> Confirm <TagBtn id="P-101" /> minimum-flow spillback opens automatically below 58% flow, <TagBtn id="B-101" /> surge margin stays &gt;15%, and <TagBtn id="K-601" /> IGV/ASV-601 prevents surge.</>,
                  <><strong>At 120% Turn-Up ({k120.co2Captured_tpd} TPD):</strong> Verify <TagBtn id="C-102" /> ΔP remains below 82% flood limit, <TagBtn id="CT-401" /> fans run at full speed ({k120.cwCirculation_m3h} m³/h CW), and <TagBtn id="SWG-501" /> transformer loading stays &lt;95%.</>,
                ],
              },
              {
                code: 'SOP-04',
                title: 'Normal Planned Shutdown & Solvent Preservation',
                steps: [
                  <>Ramp flue gas down to 50% and divert upstream damper to bypass <TagBtn id="B-101" />. Unload <TagBtn id="K-601" /> via ASV-601, stop <TagBtn id="U-601" />, and close export ESDV at <TagBtn id="V-602" />.</>,
                  <>Shut down Heat Pump <TagBtn id="HP-301" /> first, then ramp Boiler <TagBtn id="BLR-201" /> steam to zero while keeping <TagBtn id="P-101" /> / <TagBtn id="P-102" /> circulating until <TagBtn id="C-103" /> cools below 60 °C.</>,
                  <>Stop circulation pumps, maintain positive N₂ blanket on <TagBtn id="TK-501" /> and columns to prevent oxidative amine degradation during outage.</>,
                ],
              },
              {
                code: 'SOP-05',
                title: 'Emergency Shutdown (ESD) — CW Loss, Blocked Outlet & Compressor Trip',
                steps: [
                  <><strong>Initiation:</strong> Automatic SIS trip via PAL-402 (CW Loss), PAH-105 (Stripper High-High P), or <TagBtn id="K-601" /> mechanical trip — OR manual ESD pushbutton.</>,
                  <>Confirm immediate fuel cut on <TagBtn id="BLR-201" />, trip of <TagBtn id="HP-301" /> and <TagBtn id="K-601" />, closure of export ESDV at <TagBtn id="V-602" />, and flue gas bypass ahead of <TagBtn id="B-101" />.</>,
                  <>If Stripper pressure exceeds MAWP ({eqById('C-103')?.designPressure_bara} bara), verify <TagBtn id="PSV-103" /> lifts cleanly (ZSO-103 open) and monitor area CO₂{isLiq ? '/NH₃' : ''} detectors before re-entry.</>,
                ],
              },
            ]).map((sop) => (
              <div key={sop.code} className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                    {sop.code}
                  </span>
                  <h3 className="text-sm font-bold text-slate-100">{sop.title}</h3>
                </div>
                <ol className="list-decimal list-inside space-y-1.5 pl-1">
                  {sop.steps.map((st, idx) => (
                    <li key={idx}>{st}</li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        )}

        {/* 12. PLANT-AS-CODE MARKDOWN DOCS (.md / HTML) */}
        {activeDoc === 'MD_DOCS' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-cyan-400">
                  Section 12 · Plant-as-Code Documentation Suite ({model.plantCode}/docs/*.md)
                </div>
                <h2 className="text-lg font-bold text-slate-100 mt-0.5">
                  {activeMdDoc.filename} — {activeMdDoc.title}
                </h2>
                <p className="text-xs text-slate-400">{activeMdDoc.subtitle}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedMdFile === 'design-calcs.md' && (
                  <span
                    className={`px-2 py-1 rounded-md border font-mono text-[10px] font-bold ${
                      designCalcsState.signature
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                        : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                    }`}
                  >
                    {designCalcsState.signature
                      ? `SIGNED: ${designCalcsState.signature.engineerName}`
                      : 'UNSIGNED DRAFT'}
                  </span>
                )}
                <div className="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-[11px]">
                  {selectedMdFile === 'design-calcs.md' && (
                    <button
                      onClick={() => setMdRenderMode('WORKBENCH')}
                      className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                        mdRenderMode === 'WORKBENCH'
                          ? 'bg-cyan-500/25 text-cyan-200'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Interactive Workbench (Test &amp; Sign)
                    </button>
                  )}
                  <button
                    onClick={() => setMdRenderMode('HTML')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                      mdRenderMode === 'HTML'
                        ? 'bg-emerald-500/25 text-emerald-200'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    HTML View
                  </button>
                  <button
                    onClick={() => setMdRenderMode('RAW')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                      mdRenderMode === 'RAW'
                        ? 'bg-slate-700 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Raw .md
                  </button>
                </div>
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(activeMdDoc.content);
                    setCopiedMd(true);
                    setTimeout(() => setCopiedMd(false), 1800);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
                >
                  {copiedMd ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedMd ? 'Copied' : 'Copy .md'}
                </button>
                <button
                  onClick={() => {
                    const htmlDoc = buildStandaloneHtmlDocument(
                      `${model.plantCode} ${activeMdDoc.filename}`,
                      activeMdDoc.content
                    );
                    requestDisclaimerDownload(
                      `${model.plantCode}_${activeMdDoc.filename.replace(/\.md$/, '.html')}`,
                      htmlDoc,
                      'text/html;charset=utf-8',
                      'REPORT'
                    );
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/35 border border-emerald-500/50 text-emerald-200 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download .html
                </button>
                <button
                  onClick={() => downloadPlantMdFile(model.plantCode, activeMdDoc.filename, activeMdDoc.content)}
                  className="px-2.5 py-1.5 rounded-lg bg-cyan-600/25 hover:bg-cyan-600/35 border border-cyan-500/50 text-cyan-200 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download .md
                </button>
                <button
                  onClick={() => {
                    PLANT_MD_DOC_META.forEach((m, idx) => {
                      setTimeout(() => {
                        downloadPlantMdFile(model.plantCode, m.filename, activeMdDocs[m.filename].content);
                      }, idx * 140);
                    });
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download All 6 .md
                </button>
              </div>
            </div>

            {/* 6-File Selector Strip */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
              {PLANT_MD_DOC_META.map((meta) => {
                const isSel = selectedMdFile === meta.filename;
                const docBytes = activeMdDocs[meta.filename]?.content.length ?? 0;
                return (
                  <button
                    key={meta.filename}
                    onClick={() => setSelectedMdFile(meta.filename)}
                    className={`p-2.5 rounded-lg border text-left transition-all ${
                      isSel
                        ? 'bg-cyan-500/15 border-cyan-400/70 text-cyan-100'
                        : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700 hover:bg-slate-900'
                    }`}
                  >
                    <div className="font-mono text-[11px] font-bold truncate">{meta.filename}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5 flex items-center justify-between">
                      <span className="truncate">{meta.title}</span>
                      <span className="font-mono text-[9px] text-slate-500 ml-1">{(docBytes / 1024).toFixed(1)} KB</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* HTML / Raw Document Viewer */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/90 overflow-hidden">
              <div className="px-4 py-2 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>docs/{model.plantCode}/{activeMdDoc.filename} · [Live SuperChE Model]</span>
                <span>{activeMdDoc.content.split('\n').length} lines · {(activeMdDoc.content.length / 1024).toFixed(1)} KB</span>
              </div>
              {selectedMdFile === 'design-calcs.md' && mdRenderMode === 'WORKBENCH' ? (
                <div className="p-4 max-h-[72vh] overflow-y-auto">
                  <DesignCalcsWorkbench
                    model={model}
                    state={designCalcsState}
                    onChangeState={handleChangeDesignCalcsState}
                    onApplyToLivePlant={onUpdateOverride ? handleApplyWorkbenchToLivePlant : undefined}
                    jumpTarget={designCalcsJump}
                    onLocateIn3D={onLocateIn3D}
                  />
                </div>
              ) : mdRenderMode === 'HTML' ? (
                <MarkdownHtmlView
                  markdown={activeMdDoc.content}
                  scrollToTag={selectedMdFile === 'design-calcs.md' ? designCalcsJump?.tag ?? null : null}
                  scrollToSection={selectedMdFile === 'design-calcs.md' ? designCalcsJump?.section ?? null : null}
                  scrollNonce={selectedMdFile === 'design-calcs.md' ? designCalcsJump?.nonce ?? 0 : 0}
                />
              ) : (
                <pre className="p-4 text-[12px] leading-relaxed font-mono text-slate-200 overflow-x-auto whitespace-pre-wrap max-h-[68vh] overflow-y-auto">
                  {activeMdDoc.content}
                </pre>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
