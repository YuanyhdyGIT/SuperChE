import React, { useEffect, useMemo, useState } from 'react';
import {
  FinalReviewReport,
  ReviewStatus,
  ReviewStepItem,
} from '../engine/perrysReviewEngine';
import {
  buildVerificationDepthReport,
  EVIDENCE_LEGEND,
  EvidenceCode,
  exportVerificationMdrCSV,
  exportVerificationMdrMD,
  MdrFamilyCode,
} from '../engine/verificationDepthEngine';
import { SolvedPlantModel } from '../engine/types';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Download,
  FileCheck2,
  Fingerprint,
  Flag,
  Flame,
  Gauge,
  Lock,
  Pipette,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Thermometer,
  Wrench,
  XCircle,
} from 'lucide-react';

export type SignoffState = 'PENDING' | 'APPROVED' | 'HOLD';

interface FinalReviewsViewProps {
  model: SolvedPlantModel;
  report: FinalReviewReport;
  signoffs: Record<string, SignoffState>;
  onCycleSignoff: (stepId: string) => void;
  onSelectEquipment: (eqId: string) => void;
  onSelectStream: (streamId: string) => void;
}

type ReviewTab =
  | 'HMB_CHECK'
  | 'STEPS'
  | 'HX_LMTD'
  | 'EQUIP_CALC'
  | 'PIPING_CALC'
  | 'VERIFICATION'
  | 'STAGE_GATES'
  | 'MDR';

function EvidenceBadge({ code }: { code: EvidenceCode }) {
  const meta = EVIDENCE_LEGEND[code];
  return (
    <span
      title={`${code}: ${meta.label} — ${meta.desc}`}
      className="inline-flex items-center justify-center px-1.5 py-0.5 rounded font-mono text-[10px] font-bold border"
      style={{
        color: meta.color,
        borderColor: `${meta.color}66`,
        backgroundColor: `${meta.color}18`,
      }}
    >
      {code}
    </span>
  );
}

function StatusBadge({ status }: { status: ReviewStatus }) {
  if (status === 'PASS') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] font-bold">
        <CheckCircle2 className="w-3 h-3" /> PASS
      </span>
    );
  }
  if (status === 'WARN') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 font-mono text-[10px] font-bold">
        <AlertTriangle className="w-3 h-3" /> WARN
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-500/20 border border-red-500/40 text-red-300 font-mono text-[10px] font-bold">
      <XCircle className="w-3 h-3" /> FAIL
    </span>
  );
}

function downloadFinalReviewCsv(report: FinalReviewReport) {
  const lines: string[] = [
    `SuperChE Final Reviews & Perry's Handbook Sizing Report,${report.plantCode},${report.caseId},Overall:${report.overallStatus},Score:${report.overallScore_pct}%`,
    '',
    'SECTION 0 (FIRST CHECK): HMB FEEDSTOCK-TO-CAPACITY & MASS/ENERGY CLOSURE',
    'ID,Category,Check,Formula Basis,HMB Value,Design Target,Delta_Pct,Tol_Pct,Status',
    ...report.hmbChecks.map(
      (c) =>
        `${c.id},"${c.category}","${c.checkName}","${c.formulaBasis.replace(/"/g, '""')}","${c.hmbValue}","${c.designBasisTarget}",${c.deltaPct}%,${c.tolerancePct}%,${c.status}`
    ),
    '',
    'SECTION 1: REVIEW-STEP GATE SUMMARY',
    'Step,Title,Perry Ref,Pass,Warn,Fail,Status,Summary',
    ...report.steps.map(
      (s) =>
        `Step ${s.stepNumber},"${s.title}","${s.perrysRef}",${s.passCount},${s.warnCount},${s.failCount},${s.status},"${s.summaryText.replace(/"/g, '""')}"`
    ),
    '',
    'SECTION 2: HEAT EXCHANGER SIZING & LMTD (>= 5 C) REVIEW (PERRY CH. 11)',
    'Tag,Service,Duty_MW,Th_in_C,Th_out_C,Tc_in_C,Tc_out_C,LMTD_C,Ft,U_Wm2K,CalcArea_m2,DesignArea_m2,OpP_bara,dP_bar,dP_Pct_OpP,LMTD>=5C,dP<20%,Status',
    ...report.hxCalcs.map(
      (h) =>
        `${h.tag},"${h.serviceType}",${h.duty_MW},${h.tHotIn_C},${h.tHotOut_C},${h.tColdIn_C},${h.tColdOut_C},${h.lmtd_C},${h.ftFactor},${h.uOverall_Wm2K},${h.calcArea_m2},${h.designArea_m2},${h.opPressure_bara},${h.estDeltaP_bar},${h.dpPctOfOpP}%,${h.lmtdPass ? 'PASS' : 'FAIL'},${h.dpPass ? 'PASS' : 'FAIL'},${h.status}`
    ),
    '',
    'SECTION 3: MAJOR EQUIPMENT SIZING CALCULATIONS (PERRY CH. 10/14/16/18/19)',
    'Tag,Equipment,Method,Formula,Calculated,SelectedSize,Criterion,OpP_bara,dP_bar,dP_Pct_OpP,Status',
    ...report.equipmentCalcs.map(
      (e) =>
        `${e.tag},"${e.name}","${e.sizingMethod}","${e.formulaUsed.replace(/"/g, '""')}","${e.calculatedValue}","${e.selectedSize}","${e.perrysCriterion}",${e.opPressure_bara},${e.estDeltaP_bar},${e.dpPctOfOpP}%,${e.status}`
    ),
    '',
    'SECTION 4: PIPING SIZING & HYDRAULICS (PERRY CH. 6 — dP < 20% P_op)',
    'Stream,LineNumber,Service,Phase,Mass_tph,NPS_in,ID_mm,OptNPS_in,Vel_ms,ErosVel_ms,Re,Moody_f,Leq_m,OpP_bara,dP_bar,dP_100m_bar,dP_Pct_OpP,B313_Pct,dP<20%,Status',
    ...report.pipingCalcs.map(
      (p) =>
        `${p.streamId},${p.lineNumber},"${p.service}",${p.phase},${p.massFlow_tph},${p.selectedNPS_in},${p.id_mm},${p.economicNPS_in},${p.velocity_ms},${p.erosionalVel_ms},${p.reynolds},${p.frictionFactor},${p.equivLength_m},${p.opPressure_bara},${p.calcDeltaP_bar},${p.dpPer100m_bar},${p.dpPctOfOpP}%,${p.b313Stress_pct}%,${p.dpPass ? 'PASS' : 'FAIL'},${p.status}`
    ),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SuperChE_${report.plantCode}_${report.caseId}_Final_Reviews_Perrys.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const FinalReviewsView: React.FC<FinalReviewsViewProps> = ({
  model,
  report,
  signoffs,
  onCycleSignoff,
  onSelectEquipment,
  onSelectStream,
}) => {
  const [activeTab, setActiveTab] = useState<ReviewTab>('HMB_CHECK');
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [mdrFamilyFilter, setMdrFamilyFilter] = useState<MdrFamilyCode | 'ALL'>('ALL');
  const [mdrHoldsOnly, setMdrHoldsOnly] = useState(false);
  const [frozenHash, setFrozenHash] = useState<string | null>(null);

  const mdrStorageKey = `superche_mdr_checks_${model.plantCode}`;
  const [checkerSignoffs, setCheckerSignoffs] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(`superche_mdr_checks_${model.plantCode}`);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(mdrStorageKey);
      setCheckerSignoffs(raw ? (JSON.parse(raw) as Record<string, boolean>) : {});
    } catch {
      setCheckerSignoffs({});
    }
    setFrozenHash(null);
    setMdrFamilyFilter('ALL');
  }, [mdrStorageKey]);

  const toggleCheckerSignoff = (docId: string) => {
    setCheckerSignoffs((prev) => {
      const next = { ...prev, [docId]: !prev[docId] };
      try {
        localStorage.setItem(mdrStorageKey, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  };

  const vReport = useMemo(
    () => buildVerificationDepthReport(model, report, checkerSignoffs),
    [model, report, checkerSignoffs]
  );
  const isHashStale = frozenHash !== null && frozenHash !== vReport.inputHash;

  const approvedSteps = report.steps.filter((s) => signoffs[s.id] === 'APPROVED').length;

  const jumpToStepDetail = (step: ReviewStepItem) => {
    if (step.id === 'STEP_1_BASIS') setActiveTab('HMB_CHECK');
    else if (step.id === 'STEP_2_HX_LMTD') setActiveTab('HX_LMTD');
    else if (step.id === 'STEP_3_EQUIP_SIZE') setActiveTab('EQUIP_CALC');
    else if (step.id === 'STEP_4_PIPING_DP') setActiveTab('PIPING_CALC');
    else setActiveTab('STEPS');
  };

  return (
    <div className="w-full h-full overflow-y-auto bg-[#080d1a] p-5 space-y-5">
      {/* ================= HEADER & EXECUTIVE COMPLIANCE RIBBON ================= */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono text-cyan-400 flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5" />
            PERRY&apos;S CHEMICAL ENGINEERS&apos; HANDBOOK (9TH ED.) · LIVE ENGINEERING GATE AUDIT ({model.plantCode})
          </div>
          <h2 className="text-xl font-bold text-slate-100 mt-0.5 flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-emerald-400" />
            Final Reviews — Equipment &amp; Piping Sizing Calculations
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Active Case: <span className="font-mono text-cyan-300">{model.activeCaseId}</span> · Enforces Perry&apos;s design rules including{' '}
            <strong className="text-slate-200">Pressure Drop ΔP &lt; 20% of P_op</strong> and{' '}
            <strong className="text-slate-200">Heat Exchanger LMTD ≥ 5.0 °C</strong> across all units &amp; lines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 font-mono text-[11px] flex items-center gap-2">
            <Fingerprint className={`w-3.5 h-3.5 ${isHashStale ? 'text-amber-400' : 'text-cyan-400'}`} />
            <span className="text-slate-300" title="Deterministic input fingerprint (changes on any basis/case/topology edit)">
              {vReport.inputHash}
            </span>
            <button
              onClick={() => setFrozenHash(vReport.inputHash)}
              className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border transition-colors ${
                isHashStale
                  ? 'bg-amber-500/25 border-amber-400/70 text-amber-200 animate-pulse'
                  : frozenHash === vReport.inputHash
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-slate-800 border-slate-600 text-slate-300 hover:bg-slate-700'
              }`}
              title={
                isHashStale
                  ? `Baseline changed from ${frozenHash}! Click to re-freeze after downstream impact checks.`
                  : 'Freeze current input hash baseline to track downstream change impact'
              }
            >
              {isHashStale ? 'IMPACT · RE-FREEZE' : frozenHash ? 'FROZEN' : 'Freeze Hash'}
            </button>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 font-mono text-xs flex items-center gap-2">
            <span className="text-slate-400">GATE STATUS:</span>
            <StatusBadge status={report.overallStatus} />
            <span className="text-slate-300 font-bold">{report.overallScore_pct}%</span>
          </div>
          <button
            onClick={() => downloadFinalReviewCsv(report)}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Review CSV
          </button>
          <button
            onClick={() => exportVerificationMdrCSV(vReport)}
            className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Database className="w-3.5 h-3.5" /> Verification &amp; MDR CSV
          </button>
        </div>
      </div>

      {/* ================= HEADLINE KPI CARDS ================= */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
          <div className="text-[10px] font-mono uppercase text-slate-400 flex items-center gap-1">
            <Activity className="w-3.5 h-3.5 text-emerald-400" /> HMB Feed vs Cap.
          </div>
          <div className={`text-2xl font-mono font-bold mt-1 ${!report.hmbClosurePass ? 'text-red-400' : report.hmbFeedstockDeltaPct > 1 ? 'text-amber-300' : 'text-emerald-300'}`}>
            {report.hmbFeedstockDeltaPct}% Δ
          </div>
          <div className="text-[10px] font-mono text-slate-400 mt-0.5">
            {report.hmbClosurePass ? `All ${report.hmbChecks.length} HMB checks PASS` : 'HMB CLOSURE FAIL'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
          <div className="text-[10px] font-mono uppercase text-slate-400 flex items-center gap-1">
            <Thermometer className="w-3.5 h-3.5 text-orange-400" /> Min HX LMTD (≥ 5.0 °C)
          </div>
          <div className={`text-2xl font-mono font-bold mt-1 ${report.minLmtd_C < 5 ? 'text-red-400' : report.minLmtd_C < 7 ? 'text-amber-300' : 'text-emerald-300'}`}>
            {report.minLmtd_C} °C
          </div>
          <div className="text-[10px] font-mono text-slate-400 mt-0.5">
            {report.lmtdViolations === 0 ? `All ${report.hxCalcs.length} HXs ≥ 5.0 °C` : `${report.lmtdViolations} HX VIOLATION(S)`}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
          <div className="text-[10px] font-mono uppercase text-slate-400 flex items-center gap-1">
            <Gauge className="w-3.5 h-3.5 text-cyan-400" /> Max Pipe ΔP/P_op (&lt;20%)
          </div>
          <div className={`text-2xl font-mono font-bold mt-1 ${report.maxPipeDpPct >= 20 ? 'text-red-400' : report.maxPipeDpPct >= 12 ? 'text-amber-300' : 'text-emerald-300'}`}>
            {report.maxPipeDpPct}%
          </div>
          <div className="text-[10px] font-mono text-slate-400 mt-0.5">
            {report.pipingCalcs.length} lines audited (Darcy-Weisbach)
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
          <div className="text-[10px] font-mono uppercase text-slate-400 flex items-center gap-1">
            <Wrench className="w-3.5 h-3.5 text-sky-400" /> Max Equip ΔP/P_op (&lt;20%)
          </div>
          <div className={`text-2xl font-mono font-bold mt-1 ${report.maxEquipDpPct >= 20 ? 'text-red-400' : report.maxEquipDpPct >= 14 ? 'text-amber-300' : 'text-emerald-300'}`}>
            {report.maxEquipDpPct}%
          </div>
          <div className="text-[10px] font-mono text-slate-400 mt-0.5">
            {report.equipmentCalcs.length + report.hxCalcs.length} process units sized
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
          <div className="text-[10px] font-mono uppercase text-slate-400 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-purple-400" /> Automated Checks
          </div>
          <div className="text-2xl font-mono font-bold mt-1 text-slate-100">
            <span className="text-emerald-400">{report.passCount}</span>
            <span className="text-slate-600 text-base"> / </span>
            <span className="text-amber-300">{report.warnCount}</span>
            <span className="text-slate-600 text-base"> / </span>
            <span className="text-red-400">{report.failCount}</span>
          </div>
          <div className="text-[10px] font-mono text-slate-400 mt-0.5">
            PASS / WARN / FAIL ({report.totalChecks} total)
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
          <div className="text-[10px] font-mono uppercase text-slate-400 flex items-center gap-1">
            <ClipboardCheck className="w-3.5 h-3.5 text-emerald-400" /> Engineer Sign-Offs
          </div>
          <div className="text-2xl font-mono font-bold mt-1 text-cyan-300">
            {approvedSteps} / {report.steps.length}
          </div>
          <div className="text-[10px] font-mono text-slate-400 mt-0.5">
            Review-Steps approved for IFC
          </div>
        </div>
      </div>

      {/* ================= 5-STEP REVIEW-STEP PIPELINE BAR ================= */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
        {report.steps.map((s) => {
          const signoff = signoffs[s.id] ?? 'PENDING';
          return (
            <div
              key={s.id}
              onClick={() => jumpToStepDetail(s)}
              className={`cursor-pointer rounded-xl border p-3 transition-all hover:border-cyan-500/60 ${
                s.status === 'FAIL'
                  ? 'bg-red-950/25 border-red-800/70'
                  : s.status === 'WARN'
                  ? 'bg-amber-950/20 border-amber-800/60'
                  : 'bg-slate-900/75 border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-mono font-bold text-slate-400">REVIEW STEP {s.stepNumber}</span>
                <StatusBadge status={s.status} />
              </div>
              <div className="text-xs font-bold text-slate-100 mt-1">{s.shortTitle}</div>
              <div className="text-[10px] font-mono text-slate-400 mt-1">
                {s.passCount}P · {s.warnCount}W · {s.failCount}F
              </div>
              <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between">
                <span className="text-[9px] font-mono text-slate-500 truncate">{s.perrysRef.split('(')[0]}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onCycleSignoff(s.id);
                  }}
                  className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-bold border ${
                    signoff === 'APPROVED'
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                      : signoff === 'HOLD'
                      ? 'bg-red-500/20 border-red-500/50 text-red-300'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                  title="Click to cycle reviewer sign-off: PENDING → APPROVED → HOLD"
                >
                  {signoff}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* ================= SUB-TAB NAVIGATION ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'HMB_CHECK', label: `1. HMB Feedstock & Closure (${report.hmbChecks.length})`, icon: Activity },
              { id: 'STEPS', label: `All 5 Review-Steps (${report.steps.length})`, icon: ClipboardCheck },
              { id: 'HX_LMTD', label: `HX Sizing & LMTD ≥ 5°C (${report.hxCalcs.length})`, icon: Flame },
              { id: 'EQUIP_CALC', label: `Equipment Sizing Calcs (${report.equipmentCalcs.length})`, icon: Wrench },
              { id: 'PIPING_CALC', label: `Piping Sizing & ΔP < 20% (${report.pipingCalcs.length})`, icon: Pipette },
              { id: 'VERIFICATION', label: `Conservation & Evidence (D–M)`, icon: ShieldCheck },
              { id: 'STAGE_GATES', label: `Go/No-Go Gates (G1–IFC)`, icon: Flag },
              { id: 'MDR', label: `12-Family MDR (${vReport.mdrRows.length})`, icon: Database },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all ${
                  activeTab === t.id
                    ? 'bg-blue-600 text-white shadow'
                    : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>

        {activeTab !== 'STEPS' && activeTab !== 'STAGE_GATES' && activeTab !== 'MDR' && (
          <label className="inline-flex items-center gap-2 text-xs font-mono text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyIssues}
              onChange={(e) => setOnlyIssues(e.target.checked)}
              className="rounded bg-slate-900 border-slate-700"
            />
            Show WARN / FAIL only
          </label>
        )}
      </div>

      {/* ================= TAB 0 (FIRST CHECK): HMB FEEDSTOCK-TO-CAPACITY & STREAM AUDIT ================= */}
      {activeTab === 'HMB_CHECK' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-900/50 bg-slate-900/80 overflow-x-auto">
            <div className="px-4 py-2.5 bg-emerald-950/30 border-b border-emerald-900/40 flex items-center justify-between">
              <div className="text-xs font-bold text-emerald-200 flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-emerald-400" />
                First-Gate HMB Audit — Feedstock Flow Rate vs. Plant Capacity &amp; Mass/Energy Closure
              </div>
              <span className="font-mono text-[11px] text-slate-300">
                Tolerance: ≤ 2.0% mass/stoichiometric closure
              </span>
            </div>
            <table className="w-full text-xs text-left font-mono">
              <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase border-b border-slate-800">
                <tr>
                  <th className="px-3 py-2.5">ID</th>
                  <th className="px-3 py-2.5">HMB Verification Check &amp; Basis Formula</th>
                  <th className="px-3 py-2.5 text-right">HMB Value</th>
                  <th className="px-3 py-2.5 text-right">Design Target</th>
                  <th className="px-3 py-2.5 text-right">Delta (Δ%)</th>
                  <th className="px-3 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {report.hmbChecks
                  .filter((c) => !onlyIssues || c.status !== 'PASS')
                  .map((c) => (
                    <tr key={c.id} className={c.status === 'FAIL' ? 'bg-red-950/25' : ''}>
                      <td className="px-3 py-2 font-bold text-emerald-400">{c.id}</td>
                      <td className="px-3 py-2">
                        <div className="font-sans text-slate-100 font-semibold">{c.checkName}</div>
                        <div className="text-[10px] text-cyan-300/90">{c.formulaBasis}</div>
                        <div className="font-sans text-[10px] text-slate-400">{c.detail}</div>
                      </td>
                      <td className="px-3 py-2 text-right text-slate-100 font-bold">{c.hmbValue}</td>
                      <td className="px-3 py-2 text-right text-slate-300">{c.designBasisTarget}</td>
                      <td
                        className={`px-3 py-2 text-right font-bold ${
                          c.status === 'FAIL' ? 'text-red-400' : c.status === 'WARN' ? 'text-amber-300' : 'text-emerald-300'
                        }`}
                      >
                        {c.deltaPct}%
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge status={c.status} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-x-auto">
            <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <div className="text-xs font-bold text-slate-200">
                Full HMB Stream-by-Stream Audit ({report.hmbStreamAudits.length} Streams — Composition Sum = 100 wt% &amp; T/P Verification)
              </div>
              <span className="font-mono text-[10px] text-slate-400">Click any stream to inspect in Inspector</span>
            </div>
            <table className="w-full text-xs text-left font-mono">
              <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase border-b border-slate-800">
                <tr>
                  <th className="px-3 py-2">Stream</th>
                  <th className="px-3 py-2">Service</th>
                  <th className="px-3 py-2">Phase</th>
                  <th className="px-3 py-2 text-right">Mass (t/h)</th>
                  <th className="px-3 py-2 text-right">Vol (m³/h)</th>
                  <th className="px-3 py-2 text-right">T (°C) / P (bara)</th>
                  <th className="px-3 py-2 text-right">Σ Comp (wt%)</th>
                  <th className="px-3 py-2">Audit Note</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {report.hmbStreamAudits
                  .filter((s) => !onlyIssues || s.status !== 'PASS')
                  .map((s) => (
                    <tr
                      key={s.streamId}
                      onClick={() => onSelectStream(s.streamId)}
                      className={`cursor-pointer hover:bg-slate-800/60 ${s.status === 'FAIL' ? 'bg-red-950/25' : ''}`}
                    >
                      <td className="px-3 py-1.5 font-bold text-blue-400">{s.streamId}</td>
                      <td className="px-3 py-1.5 font-sans text-slate-200">{s.service}</td>
                      <td className="px-3 py-1.5 text-slate-400">{s.phase}</td>
                      <td className="px-3 py-1.5 text-right text-slate-100 font-semibold">{s.massFlow_tph.toLocaleString()}</td>
                      <td className="px-3 py-1.5 text-right text-slate-300">{s.volFlow_m3h.toLocaleString()}</td>
                      <td className="px-3 py-1.5 text-right text-orange-300">
                        {s.temp_C}°C / {s.pressure_bara}b
                      </td>
                      <td className="px-3 py-1.5 text-right text-emerald-300">{s.compSum_pct}%</td>
                      <td className="px-3 py-1.5 font-sans text-[11px] text-slate-400">{s.note}</td>
                      <td className="px-3 py-1.5">
                        <StatusBadge status={s.status} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= TAB 1: ALL 5 REVIEW-STEPS CHECKLIST ================= */}
      {activeTab === 'STEPS' && (
        <div className="space-y-3">
          {report.steps.map((s) => {
            const signoff = signoffs[s.id] ?? 'PENDING';
            return (
              <div
                key={s.id}
                className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                        STEP {s.stepNumber} REVIEW
                      </span>
                      <h3 className="text-sm font-bold text-slate-100">{s.title}</h3>
                      <StatusBadge status={s.status} />
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5">{s.perrysRef}</div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => jumpToStepDetail(s)}
                      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-cyan-300 font-mono"
                    >
                      Open Calcs →
                    </button>
                    <button
                      onClick={() => onCycleSignoff(s.id)}
                      className={`px-2.5 py-1 rounded font-mono text-xs font-bold border ${
                        signoff === 'APPROVED'
                          ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                          : signoff === 'HOLD'
                          ? 'bg-red-500/20 border-red-500/50 text-red-300'
                          : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      Sign-Off: {signoff}
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-300">{s.summaryText}</p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  {s.keyCriteria.map((c) => (
                    <div
                      key={c}
                      className="px-2.5 py-1.5 rounded bg-slate-950/70 border border-slate-800 text-[11px] text-slate-300 flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span>{c}</span>
                    </div>
                  ))}
                </div>

                {s.actionItems.length > 0 && (
                  <div className="rounded-lg bg-amber-950/20 border border-amber-900/50 p-2.5 space-y-1">
                    <div className="text-[10px] font-mono font-bold text-amber-400 uppercase">
                      Review Advisories / Action Items ({s.actionItems.length})
                    </div>
                    {s.actionItems.map((item, idx) => (
                      <div key={idx} className="text-[11px] font-mono text-amber-200/90">
                        • {item}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ================= TAB 2: HEAT EXCHANGER SIZING & LMTD >= 5 C ================= */}
      {activeTab === 'HX_LMTD' && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-x-auto">
          <table className="w-full text-xs text-left font-mono">
            <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase border-b border-slate-800">
              <tr>
                <th className="px-3 py-2.5">Tag</th>
                <th className="px-3 py-2.5">Service / Type</th>
                <th className="px-3 py-2.5 text-right">Duty (MW)</th>
                <th className="px-3 py-2.5 text-right">Hot In→Out (°C)</th>
                <th className="px-3 py-2.5 text-right">Cold In→Out (°C)</th>
                <th className="px-3 py-2.5 text-right">LMTD (≥5°C)</th>
                <th className="px-3 py-2.5 text-right">U / Ft</th>
                <th className="px-3 py-2.5 text-right">Calc / Des Area</th>
                <th className="px-3 py-2.5 text-right">ΔP / P_op (&lt;20%)</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {report.hxCalcs
                .filter((h) => !onlyIssues || h.status !== 'PASS')
                .map((h) => (
                  <tr
                    key={h.tag}
                    onClick={() => onSelectEquipment(h.tag)}
                    className={`cursor-pointer hover:bg-slate-800/60 ${h.status === 'FAIL' ? 'bg-red-950/25' : ''}`}
                  >
                    <td className="px-3 py-2 font-bold text-cyan-300">{h.tag}</td>
                    <td className="px-3 py-2">
                      <div className="font-sans text-slate-200 font-medium">{h.serviceType}</div>
                      <div className="text-[10px] text-slate-500">{h.formulaNote}</div>
                    </td>
                    <td className="px-3 py-2 text-right text-amber-300 font-semibold">{h.duty_MW}</td>
                    <td className="px-3 py-2 text-right text-orange-300">
                      {h.tHotIn_C} → {h.tHotOut_C}
                    </td>
                    <td className="px-3 py-2 text-right text-sky-300">
                      {h.tColdIn_C} → {h.tColdOut_C}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-bold ${
                        !h.lmtdPass ? 'text-red-400' : h.lmtd_C < 7 ? 'text-amber-300' : 'text-emerald-300'
                      }`}
                    >
                      {h.lmtd_C} °C
                    </td>
                    <td className="px-3 py-2 text-right text-slate-400">
                      {h.uOverall_Wm2K} / {h.ftFactor}
                    </td>
                    <td className="px-3 py-2 text-right text-slate-200">
                      {h.calcArea_m2} / <span className="text-cyan-300 font-bold">{h.designArea_m2} m²</span>
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-bold ${
                        !h.dpPass ? 'text-red-400' : h.dpPctOfOpP >= 14 ? 'text-amber-300' : 'text-emerald-300'
                      }`}
                    >
                      {h.estDeltaP_bar}b ({h.dpPctOfOpP}%)
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge status={h.status} />
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ================= TAB 3: MAJOR EQUIPMENT SIZING CALCULATIONS ================= */}
      {activeTab === 'EQUIP_CALC' && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-x-auto">
          <table className="w-full text-xs text-left font-mono">
            <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase border-b border-slate-800">
              <tr>
                <th className="px-3 py-2.5">Tag</th>
                <th className="px-3 py-2.5">Equipment &amp; Perry&apos;s Method</th>
                <th className="px-3 py-2.5">Calculated Sizing Basis</th>
                <th className="px-3 py-2.5">Selected Size</th>
                <th className="px-3 py-2.5">Perry&apos;s Limit / Ref</th>
                <th className="px-3 py-2.5 text-right">ΔP / P_op (&lt;20%)</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {report.equipmentCalcs
                .filter((e) => !onlyIssues || e.status !== 'PASS')
                .map((e) => (
                  <tr
                    key={e.tag}
                    onClick={() => onSelectEquipment(e.tag)}
                    className={`cursor-pointer hover:bg-slate-800/60 ${e.status === 'FAIL' ? 'bg-red-950/25' : ''}`}
                  >
                    <td className="px-3 py-2 font-bold text-cyan-300">{e.tag}</td>
                    <td className="px-3 py-2">
                      <div className="font-sans text-slate-200 font-medium">{e.name}</div>
                      <div className="text-[10px] text-sky-400/90">{e.sizingMethod}</div>
                      <div className="text-[10px] text-slate-500">{e.formulaUsed}</div>
                    </td>
                    <td className="px-3 py-2 text-slate-200">{e.calculatedValue}</td>
                    <td className="px-3 py-2 text-cyan-200 font-semibold">{e.selectedSize}</td>
                    <td className="px-3 py-2">
                      <div className="font-sans text-[11px] text-slate-300">{e.perrysCriterion}</div>
                      <div className="text-[10px] text-slate-500">{e.perrysRef}</div>
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-bold ${
                        !e.dpPass ? 'text-red-400' : e.dpPctOfOpP >= 14 ? 'text-amber-300' : 'text-emerald-300'
                      }`}
                    >
                      {e.estDeltaP_bar}b ({e.dpPctOfOpP}%)
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge status={e.status} />
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ================= TAB 4: PIPING SIZING & HYDRAULICS (dP < 20% P_op) ================= */}
      {activeTab === 'PIPING_CALC' && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-x-auto">
          <table className="w-full text-xs text-left font-mono">
            <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase border-b border-slate-800">
              <tr>
                <th className="px-3 py-2.5">Stream</th>
                <th className="px-3 py-2.5">Service / Phase</th>
                <th className="px-3 py-2.5 text-right">NPS (D_opt)</th>
                <th className="px-3 py-2.5 text-right">Vel / Eros. (m/s)</th>
                <th className="px-3 py-2.5 text-right">Re / Moody f</th>
                <th className="px-3 py-2.5 text-right">L_eq (m)</th>
                <th className="px-3 py-2.5 text-right">Op P (bara)</th>
                <th className="px-3 py-2.5 text-right">Darcy ΔP (bar)</th>
                <th className="px-3 py-2.5 text-right">ΔP / P_op (&lt;20%)</th>
                <th className="px-3 py-2.5 text-right">B31.3</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {report.pipingCalcs
                .filter((p) => !onlyIssues || p.status !== 'PASS')
                .map((p) => (
                  <tr
                    key={p.streamId}
                    onClick={() => onSelectStream(p.streamId)}
                    className={`cursor-pointer hover:bg-slate-800/60 ${p.status === 'FAIL' ? 'bg-red-950/25' : ''}`}
                  >
                    <td className="px-3 py-2 font-bold text-blue-400">{p.streamId}</td>
                    <td className="px-3 py-2">
                      <div className="font-sans text-slate-200 font-medium">{p.service}</div>
                      <div className="text-[10px] text-slate-500">
                        {p.fromTo} · {p.phase} · {p.velRangeLabel}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right text-cyan-300">
                      <span className="font-bold">{p.selectedNPS_in}&quot;</span>{' '}
                      <span className="text-slate-500">({p.economicNPS_in}&quot;)</span>
                    </td>
                    <td className={`px-3 py-2 text-right ${!p.velPass ? 'text-red-400 font-bold' : 'text-slate-200'}`}>
                      {p.velocity_ms} <span className="text-slate-500">/ {p.erosionalVel_ms}</span>
                    </td>
                    <td className="px-3 py-2 text-right text-slate-400">
                      {p.reynolds > 9999 ? `${(p.reynolds / 1000).toFixed(0)}k` : p.reynolds} / {p.frictionFactor}
                    </td>
                    <td className="px-3 py-2 text-right text-slate-300">{p.equivLength_m}</td>
                    <td className="px-3 py-2 text-right text-slate-200">{p.opPressure_bara}</td>
                    <td className="px-3 py-2 text-right text-orange-300">
                      {p.calcDeltaP_bar} <span className="text-[10px] text-slate-500">({p.dpPer100m_bar}/100m)</span>
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-bold ${
                        !p.dpPass ? 'text-red-400' : p.dpPctOfOpP >= 12 ? 'text-amber-300' : 'text-emerald-300'
                      }`}
                    >
                      {p.dpPctOfOpP}%
                    </td>
                    <td className={`px-3 py-2 text-right ${!p.stressPass ? 'text-red-400 font-bold' : 'text-slate-300'}`}>
                      {p.b313Stress_pct}%
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge status={p.status} />
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ================= TAB 5: CONSERVATION, RESIDUALS & EVIDENCE PROVENANCE (D-M) ================= */}
      {activeTab === 'VERIFICATION' && (
        <div className="space-y-4">
          {/* Evidence Provenance Legend Strip */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-cyan-400" />
                Evidence Provenance Ladder (D / R / C / A / T / U / V / M)
              </div>
              <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 font-mono text-[10px] font-bold">
                {vReport.measuredDataCount} M-Level Measured Test Runs Uploaded
              </span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-2">
              {(['D', 'R', 'C', 'A', 'T', 'U', 'V', 'M'] as EvidenceCode[]).map((code) => {
                const meta = EVIDENCE_LEGEND[code];
                return (
                  <div
                    key={code}
                    className="rounded-lg border border-slate-800 bg-slate-950/70 p-2 text-[10px]"
                    title={meta.desc}
                  >
                    <div className="flex items-center justify-between">
                      <EvidenceBadge code={code} />
                      <span className="font-mono font-bold text-slate-200">{vReport.evidenceCounts[code]}</span>
                    </div>
                    <div className="text-slate-300 font-semibold mt-1 truncate">{meta.label}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Boundary Accounting Strip: Gross vs Delivered vs Net Avoided */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3.5">
              <div className="text-[10px] font-mono uppercase text-slate-400">Gross Output / Capture (8,000 h/y)</div>
              <div className="text-2xl font-mono font-bold text-sky-300 mt-1">
                {vReport.grossCapture_tpy.toLocaleString()} <span className="text-xs text-slate-400">t/y</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">Raw plant production prior to downstream losses</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3.5">
              <div className="text-[10px] font-mono uppercase text-slate-400">
                Delivered Product ({vReport.retentionFactor_pct}% Retention)
              </div>
              <div className="text-2xl font-mono font-bold text-emerald-300 mt-1">
                {vReport.deliveredProduct_tpy.toLocaleString()} <span className="text-xs text-slate-400">t/y</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">Separates gross capture from contract custody delivery</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3.5">
              <div className="text-[10px] font-mono uppercase text-slate-400">Net Avoided (After Scope 1/2 Penalty)</div>
              <div className="text-2xl font-mono font-bold text-cyan-300 mt-1">
                {vReport.netAvoided_tpy.toLocaleString()} <span className="text-xs text-slate-400">t/y</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">Never equate gross captured tonnes with net avoided</div>
            </div>
          </div>

          {/* Conservation & Regression Table */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-x-auto">
            <div className="px-4 py-2.5 bg-slate-950/60 border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-100">Conservation Residuals, Integrity &amp; 7-Case Regression Audit</span>
              <span className="font-mono text-[10px] text-cyan-300">
                Regression Pass: {vReport.regressionPassRate_pct}% · Conflicts: {vReport.unitAndTagConflicts.length}
              </span>
            </div>
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-950/80 text-[10px] font-mono uppercase text-slate-400">
                <tr>
                  <th className="px-3 py-2 border-b border-slate-800">ID</th>
                  <th className="px-3 py-2 border-b border-slate-800">Category</th>
                  <th className="px-3 py-2 border-b border-slate-800">Verification Check</th>
                  <th className="px-3 py-2 border-b border-slate-800">Actual Result</th>
                  <th className="px-3 py-2 border-b border-slate-800">G2 Limit</th>
                  <th className="px-3 py-2 border-b border-slate-800">G4 Limit</th>
                  <th className="px-3 py-2 border-b border-slate-800 text-center">Evid.</th>
                  <th className="px-3 py-2 border-b border-slate-800">Status</th>
                </tr>
              </thead>
              <tbody>
                {vReport.conservationChecks
                  .filter((c) => !onlyIssues || c.status !== 'PASS')
                  .map((c) => (
                    <tr key={c.id} className="border-b border-slate-800/70 hover:bg-slate-800/40">
                      <td className="px-3 py-2 font-mono text-cyan-300 font-bold">{c.id}</td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-400">{c.category}</td>
                      <td className="px-3 py-2">
                        <div className="font-semibold text-slate-200">{c.metric}</div>
                        <div className="text-[10.5px] text-slate-400 mt-0.5">{c.detail}</div>
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-200">{c.actualValue}</td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-400">{c.g2Limit}</td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-400">{c.g4Limit}</td>
                      <td className="px-3 py-2 text-center"><EvidenceBadge code={c.evidence} /></td>
                      <td className="px-3 py-2"><StatusBadge status={c.status} /></td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {/* Evidence Provenance Ledger */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-x-auto">
            <div className="px-4 py-2.5 bg-slate-950/60 border-b border-slate-800 text-xs font-bold text-slate-100">
              Headline Parameter Evidence Provenance Ledger
            </div>
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-950/80 text-[10px] font-mono uppercase text-slate-400">
                <tr>
                  <th className="px-3 py-2 border-b border-slate-800">Parameter</th>
                  <th className="px-3 py-2 border-b border-slate-800">Value</th>
                  <th className="px-3 py-2 border-b border-slate-800">Unit / Basis</th>
                  <th className="px-3 py-2 border-b border-slate-800 text-center">Evidence</th>
                  <th className="px-3 py-2 border-b border-slate-800">Source</th>
                  <th className="px-3 py-2 border-b border-slate-800">Required Verification Action</th>
                </tr>
              </thead>
              <tbody>
                {vReport.evidenceLedger.map((row, idx) => (
                  <tr key={idx} className="border-b border-slate-800/70 hover:bg-slate-800/40">
                    <td className="px-3 py-2 font-semibold text-slate-200">{row.parameter}</td>
                    <td className="px-3 py-2 font-mono text-cyan-300 font-bold">{row.value}</td>
                    <td className="px-3 py-2 font-mono text-[11px] text-slate-400">{row.unit}</td>
                    <td className="px-3 py-2 text-center"><EvidenceBadge code={row.evidence} /></td>
                    <td className="px-3 py-2 text-[11px] text-slate-300">{row.source}</td>
                    <td className="px-3 py-2 text-[11px] text-amber-200/90">{row.verificationAction}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= TAB 6: GO / NO-GO STAGE-GATES (G1 -> G4 -> FID/IFC) ================= */}
      {activeTab === 'STAGE_GATES' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-500/40 bg-amber-950/25 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-100">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <strong className="text-amber-300">Engineering Governance Rule:</strong> No AI system may autonomously approve documents, commit procurement, or waive a gate.{' '}
              <span className="font-mono text-amber-200">FID / IFC</span> remains <strong>NO-GO</strong> until Certified Final Vendor Drawings, licensed PE stamps (Chemical, Mechanical, Civil/Structural, E&amp;I), and formal HAZOP/LOPA closure are complete.
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-3">
            {vReport.stageGates.map((g) => (
              <div
                key={g.gateId}
                className={`rounded-xl border p-4 space-y-2.5 ${
                  g.status === 'GO'
                    ? 'bg-emerald-950/20 border-emerald-700/60'
                    : g.status === 'CONDITIONAL'
                    ? 'bg-amber-950/20 border-amber-700/60'
                    : 'bg-red-950/20 border-red-800/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-[10px] text-slate-400">{g.gateId}</div>
                    <h3 className="text-sm font-bold text-slate-100">{g.name}</h3>
                    <div className="text-[11px] text-slate-400">{g.decisionScope}</div>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded font-mono text-[10px] font-bold border ${
                      g.status === 'GO'
                        ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                        : g.status === 'CONDITIONAL'
                        ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                        : 'bg-red-500/20 border-red-500/50 text-red-300'
                    }`}
                  >
                    {g.status.replace('_', '-')} ({g.passedCriteria}/{g.totalCriteria})
                  </span>
                </div>
                <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
                  {g.criteria.map((cr, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-[11px]">
                      {cr.met ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                      )}
                      <div className="flex-1 min-w-0">
                        <span className={cr.met ? 'text-slate-200' : 'text-red-200'}>{cr.label}</span>
                        <div className="text-[10px] text-slate-400 font-mono">{cr.detail}</div>
                      </div>
                      <EvidenceBadge code={cr.evidence} />
                    </div>
                  ))}
                </div>
                <div className="text-[10.5px] font-mono text-slate-300 pt-1.5 border-t border-slate-800/80">
                  <span className="text-slate-500">Gate Action:</span> {g.blockingAction}
                </div>
              </div>
            ))}
          </div>

          {/* Quality KPI Scorecard */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-x-auto">
            <div className="px-4 py-2.5 bg-slate-950/60 border-b border-slate-800 text-xs font-bold text-slate-100">
              AI-Assisted Execution &amp; Quality Assurance Scorecard
            </div>
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-950/80 text-[10px] font-mono uppercase text-slate-400">
                <tr>
                  <th className="px-3 py-2 border-b border-slate-800">KPI</th>
                  <th className="px-3 py-2 border-b border-slate-800">Quality Metric</th>
                  <th className="px-3 py-2 border-b border-slate-800">Target</th>
                  <th className="px-3 py-2 border-b border-slate-800">Live Actual</th>
                  <th className="px-3 py-2 border-b border-slate-800">Status</th>
                </tr>
              </thead>
              <tbody>
                {vReport.qualityKpis.map((kp) => (
                  <tr key={kp.id} className="border-b border-slate-800/70">
                    <td className="px-3 py-2 font-mono text-cyan-300 font-bold">{kp.id}</td>
                    <td className="px-3 py-2 font-semibold text-slate-200">{kp.metric}</td>
                    <td className="px-3 py-2 font-mono text-[11px] text-slate-400">{kp.target}</td>
                    <td className="px-3 py-2 font-mono text-slate-200">{kp.actual}</td>
                    <td className="px-3 py-2"><StatusBadge status={kp.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= TAB 7: 12-FAMILY MASTER DELIVERABLE REGISTER (MDR) ================= */}
      {activeTab === 'MDR' && (
        <div className="space-y-4">
          {isHashStale && (
            <div className="rounded-xl border border-amber-400/60 bg-amber-950/35 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
              <div className="flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-amber-400" />
                <span>
                  <strong>Downstream Impact Detected:</strong> Input hash changed from{' '}
                  <code className="font-mono text-amber-300">{frozenHash}</code> to{' '}
                  <code className="font-mono text-cyan-300">{vReport.inputHash}</code>. Re-verify affected deliverables before release.
                </span>
              </div>
              <button
                onClick={() => setFrozenHash(vReport.inputHash)}
                className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white font-semibold text-[11px]"
              >
                Re-Freeze Baseline
              </button>
            </div>
          )}

          {/* 12-Family Grid (Commercial 350-Doc Reference Scale) */}
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-2">
            {vReport.mdrFamilies.map((fam) => {
              const selected = mdrFamilyFilter === fam.code;
              return (
                <button
                  key={fam.code}
                  onClick={() => setMdrFamilyFilter((cur) => (cur === fam.code ? 'ALL' : fam.code))}
                  className={`rounded-lg border p-2.5 text-left transition-all ${
                    selected
                      ? 'bg-cyan-500/20 border-cyan-400/70'
                      : 'bg-slate-900/75 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[10px]">
                    <span className="font-bold text-cyan-300">{fam.code}</span>
                    <span className="text-slate-400">
                      {fam.checkedCount}/{fam.activeCount} <span className="text-slate-600">(→{fam.plannedCommercialTarget})</span>
                    </span>
                  </div>
                  <div className="text-[10.5px] font-semibold text-slate-200 truncate mt-1">{fam.name}</div>
                  {fam.holdCount > 0 && (
                    <div className="text-[9.5px] font-mono text-red-400 mt-0.5">{fam.holdCount} HOLD(s)</div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Filter & Export Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <button
                onClick={() => setMdrFamilyFilter('ALL')}
                className={`px-2.5 py-1 rounded-md border font-mono text-[11px] ${
                  mdrFamilyFilter === 'ALL'
                    ? 'bg-blue-600/30 border-blue-400/60 text-blue-200 font-bold'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                All Families ({vReport.mdrRows.length})
              </button>
              <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer font-mono text-[11px]">
                <input
                  type="checkbox"
                  checked={mdrHoldsOnly}
                  onChange={(e) => setMdrHoldsOnly(e.target.checked)}
                  className="rounded bg-slate-900 border-slate-700"
                />
                HOLD-Blocked Only ({vReport.mdrRows.filter((x) => x.openHoldIds.length > 0).length})
              </label>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => exportVerificationMdrMD(vReport)}
                className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Export Audit .MD
              </button>
              <button
                onClick={() => exportVerificationMdrCSV(vReport)}
                className="px-2.5 py-1 rounded-md bg-cyan-600/30 hover:bg-cyan-600/45 border border-cyan-500/50 text-cyan-200 text-xs font-semibold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Export MDR .CSV
              </button>
            </div>
          </div>

          {/* Controlled Deliverable Register Table */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-950/90 text-[10px] font-mono uppercase text-slate-400">
                <tr>
                  <th className="px-3 py-2 border-b border-slate-800">Doc ID</th>
                  <th className="px-3 py-2 border-b border-slate-800">Title &amp; Linked Tags</th>
                  <th className="px-3 py-2 border-b border-slate-800">Owner / Independent Checker</th>
                  <th className="px-3 py-2 border-b border-slate-800 text-center">Rev</th>
                  <th className="px-3 py-2 border-b border-slate-800 text-center">Evid.</th>
                  <th className="px-3 py-2 border-b border-slate-800">Status</th>
                  <th className="px-3 py-2 border-b border-slate-800">Open HOLDs</th>
                  <th className="px-3 py-2 border-b border-slate-800">Human Check</th>
                </tr>
              </thead>
              <tbody>
                {vReport.mdrRows
                  .filter((row) => mdrFamilyFilter === 'ALL' || row.family === mdrFamilyFilter)
                  .filter((row) => !mdrHoldsOnly || row.openHoldIds.length > 0)
                  .map((row) => {
                    const hasHold = row.openHoldIds.length > 0;
                    const checked = Boolean(checkerSignoffs[row.docId]);
                    return (
                      <tr key={row.docId} className="border-b border-slate-800/70 hover:bg-slate-800/40">
                        <td className="px-3 py-2 font-mono text-cyan-300 font-bold whitespace-nowrap">
                          {row.docId}
                          {row.safetyCritical && (
                            <span
                              className="ml-1.5 text-[9px] px-1 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300"
                              title="Safety-critical deliverable: requires 100% independent human check"
                            >
                              SC
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-slate-100">{row.title}</div>
                          <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                            {row.tags} · <span className="text-slate-500">{row.inputHash}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-[10.5px] text-slate-300">
                          <div>{row.owner}</div>
                          <div className="text-slate-500">Checker: {row.checker}</div>
                        </td>
                        <td className="px-3 py-2 text-center font-mono font-bold text-slate-200">{row.revision}</td>
                        <td className="px-3 py-2 text-center"><EvidenceBadge code={row.evidence} /></td>
                        <td className="px-3 py-2">
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-[9.5px] font-bold border whitespace-nowrap ${
                              row.status === 'HOLD_BLOCKED'
                                ? 'bg-red-500/20 border-red-500/40 text-red-300'
                                : row.status === 'APPROVED_FEED' || row.status === 'APPROVED_RFQ'
                                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                                : row.status === 'CHECKED'
                                ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
                                : 'bg-slate-800 border-slate-700 text-slate-300'
                            }`}
                          >
                            {row.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono text-[10px] text-red-300">
                          {hasHold ? row.openHoldIds.join(', ') : <span className="text-slate-600">—</span>}
                        </td>
                        <td className="px-3 py-2">
                          {hasHold ? (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 border border-red-900/60 text-red-400 font-mono text-[9.5px]"
                              title="Close open HOLDs before independent checker approval"
                            >
                              <Lock className="w-3 h-3" /> Blocked
                            </span>
                          ) : (
                            <button
                              onClick={() => toggleCheckerSignoff(row.docId)}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[9.5px] font-bold border transition-colors ${
                                checked
                                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/30'
                                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-cyan-950/50 hover:border-cyan-500/50'
                              }`}
                              title="Toggle independent human checker sign-off (D0 → A0)"
                            >
                              <FileCheck2 className="w-3 h-3" /> {checked ? 'Signed A0' : 'Sign Off'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Compact inline "Review-Step" gate bar rendered at the top of each workflow view
 * so engineers see live Perry's Handbook compliance (LMTD >= 5 °C, ΔP < 20% P_op, Sizing, Clashes)
 * at EVERY step and can jump directly into Final Reviews.
 */
export const StepReviewGateBar: React.FC<{
  step: ReviewStepItem;
  report: FinalReviewReport;
  signoff: SignoffState;
  onCycleSignoff: (stepId: string) => void;
  onOpenFinalReviews: () => void;
}> = ({ step, report, signoff, onCycleSignoff, onOpenFinalReviews }) => {
  return (
    <div className="shrink-0 bg-slate-950/95 border-b border-slate-800/90 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
        <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 font-bold text-[10px]">
          REVIEW STEP {step.stepNumber}
        </span>
        <span className="text-slate-200 font-sans font-semibold truncate">{step.shortTitle}</span>
        <StatusBadge status={step.status} />
        <span className="text-slate-500 hidden lg:inline">|</span>
        <span className="text-slate-400 hidden lg:inline">
          HMB Feed Δ:{' '}
          <strong className={!report.hmbClosurePass ? 'text-red-400' : 'text-emerald-300'}>
            {report.hmbFeedstockDeltaPct}%
          </strong>
        </span>
        <span className="text-slate-400 hidden lg:inline">
          Min LMTD:{' '}
          <strong className={report.minLmtd_C < 5 ? 'text-red-400' : 'text-emerald-300'}>
            {report.minLmtd_C}°C
          </strong>{' '}
          (≥5°C)
        </span>
        <span className="text-slate-400 hidden xl:inline">
          Max Pipe ΔP/P:{' '}
          <strong className={report.maxPipeDpPct >= 20 ? 'text-red-400' : 'text-emerald-300'}>
            {report.maxPipeDpPct}%
          </strong>{' '}
          (&lt;20%)
        </span>
        <span className="text-slate-500 hidden 2xl:inline truncate">{step.perrysRef}</span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={() => onCycleSignoff(step.id)}
          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
            signoff === 'APPROVED'
              ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
              : signoff === 'HOLD'
              ? 'bg-red-500/20 border-red-500/40 text-red-300'
              : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
          }`}
          title="Click to sign off this Review Step (PENDING → APPROVED → HOLD)"
        >
          Step {step.stepNumber}: {signoff}
        </button>
        <button
          onClick={onOpenFinalReviews}
          className="px-2 py-0.5 rounded bg-blue-600/25 hover:bg-blue-600/40 border border-blue-500/40 text-blue-300 text-[10px] font-bold"
        >
          Final Reviews ({report.overallScore_pct}%) →
        </button>
      </div>
    </div>
  );
};
