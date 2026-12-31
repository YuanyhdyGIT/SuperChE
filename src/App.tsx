import React, { useMemo, useState } from 'react';
import {
  exportCostEstimateCSV,
  exportEquipmentListCSV,
  exportHMBCSV,
  exportInstrumentIndexCSV,
  exportMasterEngineeringBookMD,
  exportMasterExcelXLSX,
  exportPlantJSON,
  exportPlotPlanDXF,
} from './engine/exporters';
import { buildDefaultOpenPoints } from './engine/docGenerator';
import {
  getCaseDef,
  getDefaultBasisForPlant,
  PLANT_LIST,
  PLANT_TEMPLATES,
  solvePlant,
} from './engine/plantRegistry';
import {
  DesignBasis,
  EngineeringBranch,
  EquipmentNode,
  EquipmentParamOverride,
  MaturityGate,
  OperatingCaseId,
  PipeRouteOverride,
  PlantId,
  SubPackageId,
} from './engine/types';
import { downloadIsogenPCF } from './engine/ifcEngineeringEngine';
import {
  computeTeaLca,
  DEFAULT_TEA_LCA_BASIS_CO2,
  DEFAULT_TEA_LCA_BASIS_DAC,
  DEFAULT_TEA_LCA_BASIS_NANOCU,
  DEFAULT_TEA_LCA_BASIS_SAF,
  exportTeaLcaCSV,
  TeaLcaBasis,
} from './engine/teaLcaEngine';
import { ComputeInteropView } from './components/ComputeInteropView';
import { DesignBasisSidebar } from './components/DesignBasisSidebar';
import { DocumentationView } from './components/DocumentationView';
import { Drawing2DView } from './components/Drawing2DView';
import {
  FinalReviewsView,
  SignoffState,
  StepReviewGateBar,
} from './components/FinalReviewsView';
import { HMBView } from './components/HMBView';
import { IfcDeliverablesView } from './components/IfcDeliverablesView';
import { ParametricInspector } from './components/ParametricInspector';
import { PfdAiView } from './components/PfdAiView';
import { PidAiView } from './components/PidAiView';
import { Plant3DViewer } from './components/Plant3DViewer';
import { RevisionsView } from './components/RevisionsView';
import { ScheduleHoursView } from './components/ScheduleHoursView';
import { SchematicView } from './components/SchematicView';
import { SubPackagesView } from './components/SubPackagesView';
import { SuperChartView } from './components/SuperChartView';
import { TeaLcaView } from './components/TeaLcaView';
import { DisclaimerGateModal } from './components/DisclaimerGateModal';
import { TermsOfServiceModal } from './components/TermsOfServiceModal';
import { UserManualModal } from './components/UserManualModal';
import {
  DesignCalcsJumpTarget,
  inferDesignCalcsSection,
} from './engine/designCalcsEngine';
import { DrawingThemeId } from './engine/drawingThemes';
import { buildFinalReviewReport } from './engine/perrysReviewEngine';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Box,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  DollarSign,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  GitBranch,
  GitCompare,
  HardHat,
  Package,
  Ruler,
  Server,
  ShieldAlert,
  Sparkles,
  Workflow,
} from 'lucide-react';

type WorkspaceView = '3D' | 'PFD' | 'PFD_AI' | 'PID' | 'PID_AI' | 'SUPERCHART' | '2D' | 'PACKAGES' | 'HMB' | 'TEALCA' | 'IFC' | 'DOCS' | 'SCHEDULE' | 'REVIEWS' | 'COMPUTE' | 'REVISIONS';

export function App() {
  const [plantId, setPlantId] = useState<PlantId>('BIOGAS_SAF');
  const plantTemplate = PLANT_TEMPLATES[plantId];

  const [branchesByPlant, setBranchesByPlant] = useState<Record<PlantId, EngineeringBranch[]>>({
    AMINE_CO2CCS: PLANT_TEMPLATES.AMINE_CO2CCS.initialBranches,
    BIOGAS_SAF: PLANT_TEMPLATES.BIOGAS_SAF.initialBranches,
    DAC_TSA: PLANT_TEMPLATES.DAC_TSA.initialBranches,
    NANO_CU: PLANT_TEMPLATES.NANO_CU.initialBranches,
  });
  const [activeBranchIdByPlant, setActiveBranchIdByPlant] = useState<Record<PlantId, string>>({
    AMINE_CO2CCS: PLANT_TEMPLATES.AMINE_CO2CCS.initialBranches[0].id,
    BIOGAS_SAF: PLANT_TEMPLATES.BIOGAS_SAF.initialBranches[0].id,
    DAC_TSA: PLANT_TEMPLATES.DAC_TSA.initialBranches[0].id,
    NANO_CU: PLANT_TEMPLATES.NANO_CU.initialBranches[0].id,
  });

  const [basis, setBasis] = useState<DesignBasis>(() => getDefaultBasisForPlant('BIOGAS_SAF'));
  const [activeCaseId, setActiveCaseId] = useState<OperatingCaseId>('NOMINAL');
  const [activeView, setActiveView] = useState<WorkspaceView>('3D');
  const [overrides, setOverrides] = useState<Record<string, EquipmentParamOverride>>({});
  const [routeOverrides, setRouteOverrides] = useState<Record<string, PipeRouteOverride>>({});
  const [vendorSelections, setVendorSelections] = useState<Record<SubPackageId, string>>(
    PLANT_TEMPLATES.BIOGAS_SAF.defaultVendors
  );

  const [selectedId, setSelectedId] = useState<string | null>(
    PLANT_TEMPLATES.BIOGAS_SAF.defaultSelectedId
  );
  const [selectedType, setSelectedType] = useState<'equipment' | 'stream' | null>('equipment');
  const [highlightPackage, setHighlightPackage] = useState<SubPackageId | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [designCalcsJump, setDesignCalcsJump] = useState<DesignCalcsJumpTarget | null>(null);
  const [superChartTheme, setSuperChartTheme] = useState<DrawingThemeId>('BLACK');
  const [teaBasisByPlant, setTeaBasisByPlant] = useState<Record<PlantId, TeaLcaBasis>>({
    AMINE_CO2CCS: { ...DEFAULT_TEA_LCA_BASIS_CO2 },
    BIOGAS_SAF: { ...DEFAULT_TEA_LCA_BASIS_SAF },
    DAC_TSA: { ...DEFAULT_TEA_LCA_BASIS_DAC },
    NANO_CU: { ...DEFAULT_TEA_LCA_BASIS_NANOCU },
  });
  const [signoffsByPlant, setSignoffsByPlant] = useState<Record<PlantId, Record<string, SignoffState>>>({
    AMINE_CO2CCS: {},
    BIOGAS_SAF: {},
    DAC_TSA: {},
    NANO_CU: {},
  });

  const branches = branchesByPlant[plantId];
  const activeBranchId = activeBranchIdByPlant[plantId];
  const activeBranch = branches.find((b) => b.id === activeBranchId) ?? branches[0];

  // Switch between Amine-CO2CCS and Biogas-SAF seamlessly!
  const handleSwitchPlant = (nextId: PlantId) => {
    if (nextId === plantId) return;
    const tmpl = PLANT_TEMPLATES[nextId];
    const nextBranches = branchesByPlant[nextId];
    const nextBranch =
      nextBranches.find((b) => b.id === activeBranchIdByPlant[nextId]) ?? nextBranches[0];
    setPlantId(nextId);
    setBasis({ ...nextBranch.basis });
    setOverrides({ ...nextBranch.overrides });
    setRouteOverrides({ ...nextBranch.routeOverrides });
    setVendorSelections({ ...nextBranch.vendorSelections });
    setActiveCaseId('NOMINAL');
    setSelectedId(tmpl.defaultSelectedId);
    setSelectedType('equipment');
    setHighlightPackage(null);
  };

  // Single Source of Truth — solves active plant across all 7 cases + 3D clashes + B31.3 stress
  const model = useMemo(
    () => solvePlant(plantId, basis, activeCaseId, overrides, vendorSelections, routeOverrides),
    [plantId, basis, activeCaseId, overrides, vendorSelections, routeOverrides]
  );

  // Live TEA ($/tCO2 or $/gal SAF) & LCA (CI, GHG reduction %, abatement) synced to model
  const activeTeaBasis = teaBasisByPlant[plantId];
  const teaLcaResult = useMemo(
    () => computeTeaLca(model, activeTeaBasis),
    [model, activeTeaBasis]
  );

  const handleChangeTeaBasis = (patch: Partial<TeaLcaBasis>) => {
    setTeaBasisByPlant((prev) => ({
      ...prev,
      [plantId]: { ...prev[plantId], ...patch },
    }));
  };

  const handleResetTeaBasis = () => {
    setTeaBasisByPlant((prev) => ({
      ...prev,
      [plantId]:
        plantId === 'NANO_CU'
          ? { ...DEFAULT_TEA_LCA_BASIS_NANOCU }
          : plantId === 'BIOGAS_SAF'
          ? { ...DEFAULT_TEA_LCA_BASIS_SAF }
          : plantId === 'DAC_TSA'
          ? { ...DEFAULT_TEA_LCA_BASIS_DAC }
          : { ...DEFAULT_TEA_LCA_BASIS_CO2 },
    }));
  };

  const activeCase = getCaseDef(model, activeCaseId);
  const { kpis } = model.active;
  const isSaf = plantId === 'BIOGAS_SAF';
  const isDac = plantId === 'DAC_TSA';
  const isNanoCu = plantId === 'NANO_CU';
  const finalReviewReport = useMemo(() => buildFinalReviewReport(model), [model]);
  const activeSignoffs = signoffsByPlant[plantId];

  const handleCycleSignoff = (stepId: string) => {
    setSignoffsByPlant((prev) => {
      const cur = prev[plantId][stepId] ?? 'PENDING';
      const next: SignoffState = cur === 'PENDING' ? 'APPROVED' : cur === 'APPROVED' ? 'HOLD' : 'PENDING';
      return {
        ...prev,
        [plantId]: { ...prev[plantId], [stepId]: next },
      };
    });
  };

  // Map each workflow view to its corresponding Perry's Review-Step
  const viewToReviewStepIdx: Record<Exclude<WorkspaceView, 'REVIEWS'>, number> = {
    PFD: 0,
    PFD_AI: 0,
    SUPERCHART: 3,
    DOCS: 0,
    SCHEDULE: 0,
    HMB: 1,
    COMPUTE: 1,
    TEALCA: 0,
    PID: 2,
    PID_AI: 2,
    PACKAGES: 2,
    '3D': 3,
    '2D': 3,
    IFC: 4,
    REVISIONS: 4,
  };

  const handleChangeBasis = (patch: Partial<DesignBasis>) => {
    setBasis((prev) => ({ ...prev, ...patch }));
  };

  const handleUpdateOverride = (eqId: string, patch: Partial<EquipmentParamOverride>) => {
    setOverrides((prev) => ({
      ...prev,
      [eqId]: { ...prev[eqId], ...patch },
    }));
  };

  const handleUpdateRoute = (streamId: string, patch: Partial<PipeRouteOverride>) => {
    setRouteOverrides((prev) => ({
      ...prev,
      [streamId]: { ...prev[streamId], ...patch },
    }));
  };

  const handleResetRoute = (streamId: string) => {
    setRouteOverrides((prev) => {
      const next = { ...prev };
      delete next[streamId];
      return next;
    });
  };

  const handleResetAll = () => {
    setBasis(getDefaultBasisForPlant(plantId));
    setOverrides({});
    setRouteOverrides({});
    setVendorSelections({ ...plantTemplate.defaultVendors });
    setHighlightPackage(null);
    setActiveCaseId('NOMINAL');
  };

  // Revision Branching Handlers (scoped per plant)
  const handleCheckoutBranch = (branchId: string) => {
    const b = branches.find((x) => x.id === branchId);
    if (!b) return;
    setActiveBranchIdByPlant((prev) => ({ ...prev, [plantId]: b.id }));
    setBasis({ ...b.basis });
    setOverrides({ ...b.overrides });
    setRouteOverrides({ ...b.routeOverrides });
    setVendorSelections({ ...b.vendorSelections });
  };

  const handleCommitCurrent = () => {
    setBranchesByPlant((prev) => ({
      ...prev,
      [plantId]: prev[plantId].map((b) =>
        b.id === activeBranchId
          ? {
              ...b,
              basis: { ...basis },
              overrides: { ...overrides },
              routeOverrides: { ...routeOverrides },
              vendorSelections: { ...vendorSelections },
              timestamp: new Date().toLocaleTimeString(),
            }
          : b
      ),
    }));
  };

  const handleCreateBranch = (name: string, description: string) => {
    const revLetter = String.fromCharCode(65 + branches.length);
    const created: EngineeringBranch = {
      id: `branch-${Date.now()}`,
      plantId,
      name,
      revCode: `REV 0${revLetter}`,
      gate: 'WIP',
      description,
      timestamp: new Date().toLocaleTimeString(),
      basis: { ...basis },
      overrides: { ...overrides },
      routeOverrides: { ...routeOverrides },
      vendorSelections: { ...vendorSelections },
    };
    setBranchesByPlant((prev) => ({ ...prev, [plantId]: [...prev[plantId], created] }));
    setActiveBranchIdByPlant((prev) => ({ ...prev, [plantId]: created.id }));
  };

  const handlePromoteGate = (branchId: string, nextGate: MaturityGate) => {
    setBranchesByPlant((prev) => ({
      ...prev,
      [plantId]: prev[plantId].map((b) =>
        b.id === branchId
          ? { ...b, gate: nextGate, revCode: nextGate === 'IFC' ? 'REV 0 (IFC)' : b.revCode }
          : b
      ),
    }));
  };

  const selectEquipment = (id: string) => {
    setSelectedId(id);
    setSelectedType('equipment');
  };

  const selectStream = (id: string) => {
    setSelectedId(id);
    setSelectedType('stream');
  };

  const handleJumpToDesignCalcs = (
    eqId: string,
    tag: string,
    kind: EquipmentNode['kind'] | 'stream',
    mode: 'HTML' | 'WORKBENCH'
  ) => {
    const section = kind === 'stream' ? 'PIPING' : inferDesignCalcsSection(kind);
    setDesignCalcsJump({
      eqId,
      tag,
      mode,
      section,
      nonce: Date.now(),
    });
    setActiveView('DOCS');
  };

  const navItems: { id: WorkspaceView; label: string; icon: React.ReactNode }[] = [
    { id: '3D', label: '3D Plant CAD', icon: <Box className="w-3.5 h-3.5" /> },
    { id: 'PFD', label: 'PFD', icon: <Workflow className="w-3.5 h-3.5" /> },
    { id: 'PFD_AI', label: 'PFD-AI', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'PID', label: 'P&ID', icon: <GitBranch className="w-3.5 h-3.5" /> },
    { id: 'PID_AI', label: 'PID-AI', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'SUPERCHART', label: 'SuperChart', icon: <Workflow className="w-3.5 h-3.5" /> },
    { id: '2D', label: '2D CAD', icon: <Ruler className="w-3.5 h-3.5" /> },
    { id: 'PACKAGES', label: 'Packages', icon: <Package className="w-3.5 h-3.5" /> },
    { id: 'HMB', label: 'HMB Cases', icon: <Activity className="w-3.5 h-3.5" /> },
    { id: 'TEALCA', label: 'TEA / LCA', icon: <DollarSign className="w-3.5 h-3.5" /> },
    { id: 'IFC', label: 'IFC Pack', icon: <HardHat className="w-3.5 h-3.5" /> },
    { id: 'DOCS', label: 'Docs & FEED', icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'SCHEDULE', label: 'Schedule & Hrs', icon: <CalendarClock className="w-3.5 h-3.5" /> },
    { id: 'REVIEWS', label: 'Final Reviews', icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
    { id: 'COMPUTE', label: 'Compute & CAD', icon: <Server className="w-3.5 h-3.5" /> },
    { id: 'REVISIONS', label: 'Revisions', icon: <GitCompare className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-950 text-slate-100 overflow-hidden">
      {/* ================= TOP HEADER BAR ================= */}
      <header className="h-12 shrink-0 bg-slate-900 border-b border-slate-800 px-3 flex items-center justify-between gap-2 z-20">
        {/* Brand + Process Plant Selector (Amine-CO2CCS <-> Biogas-SAF) */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-blue-500/20">
            <Cpu className="w-4 h-4 text-slate-950" />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-sm tracking-tight text-white">SuperChE</span>
            <select
              value={plantId}
              onChange={(e) => handleSwitchPlant(e.target.value as PlantId)}
              className="bg-slate-950 border border-cyan-500/50 rounded-md px-2 py-0.5 text-xs font-mono font-bold text-cyan-300 cursor-pointer focus:outline-none hover:border-cyan-400"
              title="Switch Active SuperChE Process Plant"
            >
              {PLANT_LIST.map((p) => (
                <option key={p.id} value={p.id} className="bg-slate-900 text-slate-100">
                  {p.code}
                </option>
              ))}
            </select>
            <button
              onClick={() => setActiveView('REVISIONS')}
              className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/40 hover:bg-purple-500/30 hidden 2xl:inline"
            >
              {activeBranch.revCode} · {activeBranch.gate}
            </button>
          </div>
        </div>

        {/* Workspace View Tabs */}
        <nav className="flex items-center gap-0.5 bg-slate-950/90 p-1 rounded-lg border border-slate-800 overflow-x-auto">
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveView(item.id)}
                className={`px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1 transition-all whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.id === 'REVIEWS' && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      finalReviewReport.overallStatus === 'FAIL'
                        ? 'bg-red-400'
                        : finalReviewReport.overallStatus === 'WARN'
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Operating Case Selector + Exports */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: activeCase.color }}
            />
            <select
              value={activeCaseId}
              onChange={(e) => setActiveCaseId(e.target.value as OperatingCaseId)}
              className="bg-transparent text-xs font-mono font-semibold text-slate-100 focus:outline-none cursor-pointer"
            >
              {model.caseDefinitions.map((c) => (
                <option key={c.id} value={c.id} className="bg-slate-900 text-slate-100">
                  [{c.code}] {c.shortLabel}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => setManualOpen(true)}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-100 flex items-center gap-1.5"
            title="Open SuperChE User Manual"
          >
            <BookOpen className="w-3.5 h-3.5 text-emerald-400" /> Manual
          </button>

          <div className="relative">
            <button
              onClick={() => setExportMenuOpen((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-100 flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" /> Export
            </button>
            {exportMenuOpen && (
              <div
                className="absolute right-0 mt-1.5 w-56 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl py-1.5 z-50 text-xs"
                onMouseLeave={() => setExportMenuOpen(false)}
              >
                <button
                  onClick={async () => {
                    setExportMenuOpen(false);
                    try {
                      await exportMasterExcelXLSX(model, activeBranch, activeTeaBasis, teaLcaResult);
                    } catch (e) {
                      alert(e instanceof Error ? e.message : String(e));
                    }
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 text-emerald-300 font-bold border-b border-slate-800 bg-emerald-950/30"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" /> Master Plant Excel (15-Sheet .XLSX)
                </button>
                <button
                  onClick={() => {
                    exportMasterEngineeringBookMD(model, activeBranch, buildDefaultOpenPoints(model));
                    setExportMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 text-slate-200 border-b border-slate-800"
                >
                  <FileText className="w-3.5 h-3.5 text-emerald-400" /> Full 11-Doc FEED Book (.MD)
                </button>
                <button
                  onClick={() => {
                    downloadIsogenPCF(model);
                    setExportMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 text-cyan-300"
                >
                  <FileCode2 className="w-3.5 h-3.5 text-cyan-400" /> ISOGEN Piping Isos (.PCF)
                </button>
                <button
                  onClick={() => {
                    exportPlotPlanDXF(model);
                    setExportMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 text-slate-200"
                >
                  <Ruler className="w-3.5 h-3.5 text-amber-400" /> 2D Plot Plan (AutoCAD .DXF)
                </button>
                <button
                  onClick={() => {
                    exportHMBCSV(model);
                    setExportMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 text-slate-200"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" /> All-Cases HMB (.CSV)
                </button>
                <button
                  onClick={() => {
                    exportEquipmentListCSV(model);
                    setExportMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 text-slate-200"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-blue-400" /> Equipment List (.CSV)
                </button>
                <button
                  onClick={() => {
                    exportInstrumentIndexCSV(model);
                    setExportMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 text-slate-200"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-sky-400" /> Instruments &amp; Valves (.CSV)
                </button>
                <button
                  onClick={() => {
                    exportTeaLcaCSV(teaLcaResult, activeTeaBasis);
                    setExportMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 text-emerald-300"
                >
                  <DollarSign className="w-3.5 h-3.5 text-emerald-400" /> TEA &amp; LCA Summary (.CSV)
                </button>
                <button
                  onClick={() => {
                    exportCostEstimateCSV(model);
                    setExportMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 text-slate-200"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-amber-400" /> Cost Class 3 &amp; 2 (.CSV)
                </button>
                <button
                  onClick={() => {
                    exportPlantJSON(model);
                    setExportMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 text-slate-200"
                >
                  <Cpu className="w-3.5 h-3.5 text-purple-400" /> Plant Semantic Graph (.JSON)
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ================= LIVE KPI & CAD TELEMETRY RIBBON ================= */}
      <div className="h-9 shrink-0 bg-slate-950 border-b border-slate-800/90 px-4 flex items-center justify-between gap-4 text-[11px] font-mono overflow-x-auto">
        <div className="flex items-center gap-4 shrink-0">
          {isNanoCu ? (
            <>
              <div>
                <span className="text-slate-500">NANO-CU: </span>
                <span className="text-orange-300 font-bold">{kpis.co2Captured_tpd} kg/d</span>
              </div>
              <div>
                <span className="text-slate-500">SIZE: </span>
                <span className="text-cyan-300 font-bold">{kpis.specificReboilerDuty_GJpt} nm</span>
              </div>
              <div>
                <span className="text-slate-500">SOLV REC: </span>
                <span className="text-purple-400 font-bold">{kpis.steamSavedByHP_pct}%</span>
              </div>
              <div>
                <span className="text-slate-500">POWER: </span>
                <span className="text-yellow-300 font-bold">{Math.round(kpis.totalPower_MW * 1000)} kWe</span>
              </div>
            </>
          ) : isSaf ? (
            <>
              <div>
                <span className="text-slate-500">SAF (JET-A1): </span>
                <span className="text-emerald-400 font-bold">{kpis.primaryProductValue}</span>
              </div>
              <div>
                <span className="text-slate-500">C-EFF: </span>
                <span className="text-cyan-300 font-bold">{kpis.captureEfficiency_pct}%</span>
                <span className="text-slate-500"> ({kpis.specificReboilerDuty_GJpt}% LHV)</span>
              </div>
              <div>
                <span className="text-slate-500">STEAM GEN: </span>
                <span className="text-amber-300 font-bold">{kpis.lpSteamFlow_tph} t/h</span>
              </div>
              <div>
                <span className="text-slate-500">NET POWER: </span>
                <span className="text-yellow-300 font-bold">{kpis.totalPower_MW} MWe</span>
                <span className="text-purple-400"> (PEM:{kpis.co2CondPower_MW})</span>
              </div>
            </>
          ) : isDac ? (
            <>
              <div>
                <span className="text-slate-500">DAC CO₂: </span>
                <span className="text-emerald-400 font-bold">{kpis.co2Captured_tpd} TPD</span>
              </div>
              <div>
                <span className="text-slate-500">TVSA HEAT: </span>
                <span className="text-amber-300 font-bold">{kpis.reboilerDuty_MW} MWth</span>
                {kpis.steamSavedByHP_pct > 0 && (
                  <span className="text-purple-400"> (HP:{kpis.steamSavedByHP_pct}%)</span>
                )}
              </div>
              <div>
                <span className="text-slate-500">POWER: </span>
                <span className="text-yellow-300 font-bold">{kpis.totalPower_MW} MWe</span>
              </div>
            </>
          ) : (
            <>
              <div>
                <span className="text-slate-500">CO₂: </span>
                <span className="text-emerald-400 font-bold">{kpis.co2Captured_tpd} TPD</span>
              </div>
              <div>
                <span className="text-slate-500">STEAM: </span>
                <span className="text-amber-300 font-bold">{kpis.lpSteamFlow_tph} t/h</span>
                {kpis.steamSavedByHP_pct > 0 && (
                  <span className="text-purple-400"> (-{kpis.steamSavedByHP_pct}%)</span>
                )}
              </div>
              <div>
                <span className="text-slate-500">POWER: </span>
                <span className="text-yellow-300 font-bold">{kpis.totalPower_MW} MWe</span>
                <span className="text-pink-400"> (CO₂:{kpis.co2CondPower_MW})</span>
              </div>
            </>
          )}
          <div>
            <span className="text-slate-500">COOLING: </span>
            <span className="text-cyan-300 font-bold">{kpis.coolingDuty_MW} MW</span>
          </div>
          <div>
            <span className="text-slate-500">CAPEX: </span>
            <span className="text-slate-200 font-bold">${teaLcaResult.effectiveCapex_MUSD}M</span>
          </div>
          <button
            onClick={() => setActiveView('TEALCA')}
            className="px-1.5 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-bold transition-colors"
            title="Open TEA / LCA Dashboard"
          >
            {isNanoCu
              ? `TEA: $${teaLcaResult.primaryMetricGross.toFixed(0)}/kg ($${(teaLcaResult.primaryMetricGross / 1000).toFixed(2)}/g) · -${teaLcaResult.ghgReduction_pct}% CI`
              : isSaf
              ? `TEA: $${teaLcaResult.primaryMetricGross.toFixed(2)}/gal · CI ${teaLcaResult.lcaMetricValue} g/MJ`
              : `TEA: $${teaLcaResult.primaryMetricGross.toFixed(1)}/tCO₂ · Net ${teaLcaResult.ghgReduction_pct}%`}
          </button>
          <div>
            <span className="text-slate-500">B31.3: </span>
            <span
              className={`font-bold ${
                kpis.maxStressRatio > 1.0
                  ? 'text-red-400'
                  : kpis.maxStressRatio > 0.75
                  ? 'text-amber-400'
                  : 'text-emerald-400'
              }`}
            >
              {Math.round(kpis.maxStressRatio * 100)}%
            </span>
          </div>
          <div>
            <span className="text-slate-500">CLASHES: </span>
            <span
              className={`font-bold ${
                kpis.hardClashCount > 0
                  ? 'text-red-400'
                  : kpis.softClashCount > 0
                  ? 'text-amber-400'
                  : 'text-emerald-400'
              }`}
            >
              {kpis.hardClashCount}H/{kpis.softClashCount}S
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {kpis.criticalCount > 0 ? (
            <button
              onClick={() => setActiveView('HMB')}
              className="px-2 py-0.5 rounded bg-red-500/20 border border-red-500/50 text-red-300 flex items-center gap-1 animate-pulse"
            >
              <ShieldAlert className="w-3.5 h-3.5" /> {kpis.criticalCount} Critical
            </button>
          ) : kpis.warningCount > 0 ? (
            <button
              onClick={() => setActiveView('HMB')}
              className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 flex items-center gap-1"
            >
              <AlertTriangle className="w-3.5 h-3.5" /> {kpis.warningCount} Warn
            </button>
          ) : (
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> All OK
            </span>
          )}
        </div>
      </div>

      {/* ================= MAIN WORKSPACE ================= */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <DesignBasisSidebar
          model={model}
          onChangeBasis={handleChangeBasis}
          onResetAll={handleResetAll}
          selectedId={selectedId}
          selectedType={selectedType}
          onSelectEquipment={selectEquipment}
          highlightPackage={highlightPackage}
          onHighlightPackage={setHighlightPackage}
        />

        <main className="flex-1 min-w-0 min-h-0 flex flex-col relative overflow-hidden">
          {activeView !== 'REVIEWS' && (() => {
            const step = finalReviewReport.steps[viewToReviewStepIdx[activeView]] ?? finalReviewReport.steps[0];
            return (
              <StepReviewGateBar
                step={step}
                report={finalReviewReport}
                signoff={activeSignoffs[step.id] ?? 'PENDING'}
                onCycleSignoff={handleCycleSignoff}
                onOpenFinalReviews={() => setActiveView('REVIEWS')}
              />
            );
          })()}
          <div className="flex-1 min-h-0 relative overflow-hidden">
          {activeView === '3D' && (
            <Plant3DViewer
              model={model}
              selectedId={selectedId}
              selectedType={selectedType}
              onSelectEquipment={selectEquipment}
              onSelectStream={selectStream}
              onUpdateRoute={handleUpdateRoute}
              routeOverrides={routeOverrides}
              highlightPackage={highlightPackage}
            />
          )}
          {activeView === 'PFD' && (
            <SchematicView
              mode="PFD"
              model={model}
              selectedId={selectedId}
              selectedType={selectedType}
              onSelectEquipment={selectEquipment}
              onSelectStream={selectStream}
              highlightPackage={highlightPackage}
            />
          )}
          {activeView === 'PFD_AI' && (
            <PfdAiView
              model={model}
              selectedId={selectedId}
              selectedType={selectedType}
              onSelectEquipment={selectEquipment}
              onSelectStream={selectStream}
            />
          )}
          {activeView === 'PID' && (
            <SchematicView
              mode="PID"
              model={model}
              selectedId={selectedId}
              selectedType={selectedType}
              onSelectEquipment={selectEquipment}
              onSelectStream={selectStream}
              highlightPackage={highlightPackage}
            />
          )}
          {activeView === 'PID_AI' && (
            <PidAiView
              model={model}
              selectedId={selectedId}
              selectedType={selectedType}
              onSelectEquipment={selectEquipment}
              onSelectStream={selectStream}
            />
          )}
          {activeView === 'SUPERCHART' && (
            <SuperChartView
              model={model}
              drawingThemeId={superChartTheme}
              onChangeDrawingTheme={setSuperChartTheme}
            />
          )}
          {activeView === '2D' && (
            <Drawing2DView
              model={model}
              revLabel={`${activeBranch.revCode} (${activeBranch.gate})`}
              selectedId={selectedId}
              selectedType={selectedType}
              onSelectEquipment={selectEquipment}
              onSelectStream={selectStream}
            />
          )}
          {activeView === 'PACKAGES' && (
            <SubPackagesView
              model={model}
              onChangeVendor={(pkgId, vendor) =>
                setVendorSelections((prev) => ({ ...prev, [pkgId]: vendor }))
              }
              onReassignEquipment={(eqId, newPkg) =>
                handleUpdateOverride(eqId, { subPackage: newPkg })
              }
              onInspectIn3D={(pkgId) => {
                setHighlightPackage(pkgId);
                setActiveView('3D');
              }}
              onSelectEquipment={selectEquipment}
              onSelectStream={selectStream}
            />
          )}
          {activeView === 'HMB' && (
            <HMBView
              model={model}
              onSelectCase={setActiveCaseId}
              onSelectStream={selectStream}
              onSelectEquipment={selectEquipment}
            />
          )}
          {activeView === 'TEALCA' && (
            <TeaLcaView
              model={model}
              teaBasis={activeTeaBasis}
              result={teaLcaResult}
              onChangeTeaBasis={handleChangeTeaBasis}
              onResetTeaBasis={handleResetTeaBasis}
            />
          )}
          {activeView === 'IFC' && (
            <IfcDeliverablesView
              model={model}
              onSelectEquipment={selectEquipment}
              onSelectStream={selectStream}
            />
          )}
          {activeView === 'DOCS' && (
            <DocumentationView
              model={model}
              activeBranch={activeBranch}
              onSelectEquipment={selectEquipment}
              onUpdateOverride={handleUpdateOverride}
              onChangeBasis={handleChangeBasis}
              designCalcsJump={designCalcsJump}
              onLocateIn3D={(eqId) => {
                selectEquipment(eqId);
                setActiveView('3D');
              }}
            />
          )}
          {activeView === 'SCHEDULE' && (
            <ScheduleHoursView
              model={model}
              onSwitchPlant={handleSwitchPlant}
            />
          )}
          {activeView === 'REVIEWS' && (
            <FinalReviewsView
              model={model}
              report={finalReviewReport}
              signoffs={activeSignoffs}
              onCycleSignoff={handleCycleSignoff}
              onSelectEquipment={selectEquipment}
              onSelectStream={selectStream}
            />
          )}
          {activeView === 'COMPUTE' && (
            <ComputeInteropView
              model={model}
              onApplyBasisPatch={handleChangeBasis}
            />
          )}
          {activeView === 'REVISIONS' && (
            <RevisionsView
              plantId={plantId}
              branches={branches}
              activeBranchId={activeBranchId}
              activeCaseId={activeCaseId}
              onCheckoutBranch={handleCheckoutBranch}
              onCreateBranch={handleCreateBranch}
              onPromoteGate={handlePromoteGate}
              onCommitCurrent={handleCommitCurrent}
            />
          )}
          </div>
        </main>

        {activeView !== 'SUPERCHART' && (
          <ParametricInspector
            model={model}
            selectedId={selectedId}
            selectedType={selectedType}
            routeOverrides={routeOverrides}
            onUpdateOverride={handleUpdateOverride}
            onUpdateRoute={handleUpdateRoute}
            onResetRoute={handleResetRoute}
            onJumpToView={setActiveView}
            onJumpToDesignCalcs={handleJumpToDesignCalcs}
          />
        )}
      </div>

      {/* ================= PERSISTENT "NOT ENGINEERING ADVICE" FOOTER ================= */}
      <footer className="h-6 shrink-0 bg-slate-950 border-t border-amber-500/35 px-3 flex items-center justify-between gap-3 text-[10px] z-20">
        <div className="flex items-center gap-2 min-w-0 text-amber-200/90">
          <ShieldAlert className="w-3 h-3 text-amber-400 shrink-0" />
          <span className="truncate">
            <strong className="text-amber-300">NOT ENGINEERING ADVICE:</strong> Outputs are preliminary computer-generated estimates provided &ldquo;as-is.&rdquo; A licensed Professional Engineer must independently verify all calculations and code compliance prior to fabrication.
          </span>
        </div>
        <button
          type="button"
          onClick={() => setTermsOpen(true)}
          className="shrink-0 font-mono font-semibold text-cyan-300 hover:text-cyan-200 underline underline-offset-2 transition-colors"
        >
          Terms of Service
        </button>
      </footer>

      <DisclaimerGateModal onOpenTerms={() => setTermsOpen(true)} />
      {termsOpen && <TermsOfServiceModal onClose={() => setTermsOpen(false)} />}
      {manualOpen && <UserManualModal onClose={() => setManualOpen(false)} />}
    </div>
  );
}

export default App;
