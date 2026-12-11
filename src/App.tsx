import React, { useMemo, useState } from 'react';
import {
  CASE_MAP,
  DEFAULT_DESIGN_BASIS,
  DEFAULT_VENDOR_SELECTIONS,
  INITIAL_BRANCHES,
  OPERATING_CASES,
} from './engine/constants';
import {
  exportCostEstimateCSV,
  exportEquipmentListCSV,
  exportHMBCSV,
  exportInstrumentIndexCSV,
  exportMasterEngineeringBookMD,
  exportPlantJSON,
  exportPlotPlanDXF,
} from './engine/exporters';
import { buildDefaultOpenPoints } from './engine/docGenerator';
import { solvePlantModel } from './engine/plantSolver';
import {
  DesignBasis,
  EngineeringBranch,
  EquipmentParamOverride,
  MaturityGate,
  OperatingCaseId,
  PipeRouteOverride,
  SubPackageId,
} from './engine/types';
import { ComputeInteropView } from './components/ComputeInteropView';
import { DesignBasisSidebar } from './components/DesignBasisSidebar';
import { DocumentationView } from './components/DocumentationView';
import { Drawing2DView } from './components/Drawing2DView';
import { HMBView } from './components/HMBView';
import { ParametricInspector } from './components/ParametricInspector';
import { Plant3DViewer } from './components/Plant3DViewer';
import { RevisionsView } from './components/RevisionsView';
import { SchematicView } from './components/SchematicView';
import { SubPackagesView } from './components/SubPackagesView';
import {
  Activity,
  AlertTriangle,
  Box,
  CheckCircle2,
  Cpu,
  Download,
  FileSpreadsheet,
  FileText,
  GitBranch,
  GitCompare,
  Package,
  Ruler,
  Server,
  ShieldAlert,
  Workflow,
} from 'lucide-react';

type WorkspaceView = '3D' | 'PFD' | 'PID' | '2D' | 'PACKAGES' | 'HMB' | 'DOCS' | 'COMPUTE' | 'REVISIONS';

export function App() {
  const [branches, setBranches] = useState<EngineeringBranch[]>(INITIAL_BRANCHES);
  const [activeBranchId, setActiveBranchId] = useState<string>(INITIAL_BRANCHES[0].id);

  const [basis, setBasis] = useState<DesignBasis>(DEFAULT_DESIGN_BASIS);
  const [activeCaseId, setActiveCaseId] = useState<OperatingCaseId>('NOMINAL');
  const [activeView, setActiveView] = useState<WorkspaceView>('3D');
  const [overrides, setOverrides] = useState<Record<string, EquipmentParamOverride>>({});
  const [routeOverrides, setRouteOverrides] = useState<Record<string, PipeRouteOverride>>({});
  const [vendorSelections, setVendorSelections] =
    useState<Record<SubPackageId, string>>(DEFAULT_VENDOR_SELECTIONS);

  const [selectedId, setSelectedId] = useState<string | null>('C-102');
  const [selectedType, setSelectedType] = useState<'equipment' | 'stream' | null>('equipment');
  const [highlightPackage, setHighlightPackage] = useState<SubPackageId | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const activeBranch = branches.find((b) => b.id === activeBranchId) ?? branches[0];

  // Single Source of Truth — solves all 7 cases + CCUS train + 3D clashes + B31.3 stress live
  const model = useMemo(
    () => solvePlantModel(basis, activeCaseId, overrides, vendorSelections, routeOverrides),
    [basis, activeCaseId, overrides, vendorSelections, routeOverrides]
  );

  const activeCase = CASE_MAP[activeCaseId];
  const { kpis } = model.active;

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
    setBasis(DEFAULT_DESIGN_BASIS);
    setOverrides({});
    setRouteOverrides({});
    setVendorSelections(DEFAULT_VENDOR_SELECTIONS);
    setHighlightPackage(null);
    setActiveCaseId('NOMINAL');
  };

  // Revision Branching Handlers
  const handleCheckoutBranch = (branchId: string) => {
    const b = branches.find((x) => x.id === branchId);
    if (!b) return;
    setActiveBranchId(b.id);
    setBasis({ ...b.basis });
    setOverrides({ ...b.overrides });
    setRouteOverrides({ ...b.routeOverrides });
    setVendorSelections({ ...b.vendorSelections });
  };

  const handleCommitCurrent = () => {
    setBranches((prev) =>
      prev.map((b) =>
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
      )
    );
  };

  const handleCreateBranch = (name: string, description: string) => {
    const revLetter = String.fromCharCode(65 + branches.length);
    const created: EngineeringBranch = {
      id: `branch-${Date.now()}`,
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
    setBranches((prev) => [...prev, created]);
    setActiveBranchId(created.id);
  };

  const handlePromoteGate = (branchId: string, nextGate: MaturityGate) => {
    setBranches((prev) =>
      prev.map((b) =>
        b.id === branchId
          ? {
              ...b,
              gate: nextGate,
              revCode: nextGate === 'IFC' ? 'REV 0 (IFC)' : b.revCode,
            }
          : b
      )
    );
  };

  const selectEquipment = (id: string) => {
    setSelectedId(id);
    setSelectedType('equipment');
  };

  const selectStream = (id: string) => {
    setSelectedId(id);
    setSelectedType('stream');
  };

  const navItems: { id: WorkspaceView; label: string; icon: React.ReactNode }[] = [
    { id: '3D', label: '3D Plant CAD', icon: <Box className="w-3.5 h-3.5" /> },
    { id: 'PFD', label: 'PFD', icon: <Workflow className="w-3.5 h-3.5" /> },
    { id: 'PID', label: 'P&ID', icon: <GitBranch className="w-3.5 h-3.5" /> },
    { id: '2D', label: '2D CAD', icon: <Ruler className="w-3.5 h-3.5" /> },
    { id: 'PACKAGES', label: 'Packages', icon: <Package className="w-3.5 h-3.5" /> },
    { id: 'HMB', label: 'HMB Cases', icon: <Activity className="w-3.5 h-3.5" /> },
    { id: 'DOCS', label: 'Docs & FEED', icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'COMPUTE', label: 'Compute & CAD', icon: <Server className="w-3.5 h-3.5" /> },
    { id: 'REVISIONS', label: 'Revisions', icon: <GitCompare className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-950 text-slate-100 overflow-hidden">
      {/* ================= TOP HEADER BAR ================= */}
      <header className="h-12 shrink-0 bg-slate-900 border-b border-slate-800 px-3 flex items-center justify-between gap-2 z-20">
        {/* Brand + Active Revision Badge */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-blue-500/20">
            <Cpu className="w-4 h-4 text-slate-950" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 leading-none">
              <span className="font-bold text-sm tracking-tight text-white">SuperChE</span>
              <button
                onClick={() => setActiveView('REVISIONS')}
                className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/40 hover:bg-purple-500/30"
                title="Switch Engineering Branch or Compare Options"
              >
                {activeBranch.revCode} · {activeBranch.gate}
              </button>
            </div>
            <div className="text-[10px] text-slate-400 leading-tight hidden sm:block">
              {basis.co2ExportMode === 'PIPELINE_150BAR'
                ? `CCUS Pipeline (${basis.pipelineExportP_bara} bara)`
                : 'CCUS Liquefaction (-28°C)'}
            </div>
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
                className={`px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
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
              {OPERATING_CASES.map((c) => (
                <option key={c.id} value={c.id} className="bg-slate-900 text-slate-100">
                  [{c.code}] {c.shortLabel}
                </option>
              ))}
            </select>
          </div>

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
                  onClick={() => {
                    exportMasterEngineeringBookMD(model, activeBranch, buildDefaultOpenPoints(model));
                    setExportMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-800 flex items-center gap-2 text-emerald-300 font-semibold border-b border-slate-800"
                >
                  <FileText className="w-3.5 h-3.5 text-emerald-400" /> Full 11-Doc FEED Book (.MD)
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
          <div>
            <span className="text-slate-500">COOLING: </span>
            <span className="text-cyan-300 font-bold">{kpis.coolingDuty_MW} MW</span>
          </div>
          <div>
            <span className="text-slate-500">CAPEX: </span>
            <span className="text-slate-200 font-bold">${kpis.totalCapex_MUSD}M</span>
          </div>
          <div>
            <span className="text-slate-500">B31.3 MAX: </span>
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
              {kpis.hardClashCount}H / {kpis.softClashCount}S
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

        <main className="flex-1 min-w-0 min-h-0 relative overflow-hidden">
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
          {activeView === 'DOCS' && (
            <DocumentationView
              model={model}
              activeBranch={activeBranch}
              onSelectEquipment={selectEquipment}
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
              branches={branches}
              activeBranchId={activeBranchId}
              activeCaseId={activeCaseId}
              onCheckoutBranch={handleCheckoutBranch}
              onCreateBranch={handleCreateBranch}
              onPromoteGate={handlePromoteGate}
              onCommitCurrent={handleCommitCurrent}
            />
          )}
        </main>

        <ParametricInspector
          model={model}
          selectedId={selectedId}
          selectedType={selectedType}
          routeOverrides={routeOverrides}
          onUpdateOverride={handleUpdateOverride}
          onUpdateRoute={handleUpdateRoute}
          onResetRoute={handleResetRoute}
          onJumpToView={setActiveView}
        />
      </div>
    </div>
  );
}

export default App;
