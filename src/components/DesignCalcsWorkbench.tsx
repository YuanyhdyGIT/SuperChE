import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Flame,
  Move3d,
  PenTool,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Trash2,
  Unlock,
  Wrench,
} from 'lucide-react';
import {
  buildFullDesignCalcsBundle,
  DesignCalcsJumpTarget,
  DesignCalcsOverrides,
  DesignCalcsWorkbenchState,
  EquipmentTestOverride,
  HxArrangement,
  HxNtuResult,
  HxTestOverride,
  ReactorBedDynamicResult,
  ReactorBedTestOverride,
  SavedDesignCandidate,
} from '../engine/designCalcsEngine';
import { DesignBasis, EquipmentParamOverride, SolvedPlantModel } from '../engine/types';

type WorkbenchTab = 'HX_NTU' | 'TRANSIENT_DAE' | 'EQUIPMENT_CALCS' | 'CASES_SIGN';

interface DesignCalcsWorkbenchProps {
  model: SolvedPlantModel;
  state: DesignCalcsWorkbenchState;
  onChangeState: (next: DesignCalcsWorkbenchState) => void;
  onApplyToLivePlant?: (
    eqOverrides: Record<string, EquipmentParamOverride>,
    basisPatch?: Partial<DesignBasis>
  ) => void;
  jumpTarget?: DesignCalcsJumpTarget | null;
  onLocateIn3D?: (eqId: string) => void;
}

const StatusBadge: React.FC<{ status: 'ok' | 'warning' | 'critical'; label?: string }> = ({
  status,
  label,
}) => {
  const cls =
    status === 'ok'
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : status === 'warning'
      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
      : 'bg-rose-500/20 text-rose-300 border-rose-500/40';
  const text = label ?? (status === 'ok' ? 'PASS' : status === 'warning' ? 'WARN' : 'FAIL');
  return (
    <span className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold whitespace-nowrap ${cls}`}>
      {text}
    </span>
  );
};

const CodeBlock: React.FC<{ code: string; title: string }> = ({ code, title }) => {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950 overflow-hidden">
      <div className="px-3 py-1.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-[11px] font-mono">
        <span className="text-cyan-300 flex items-center gap-1.5">
          <Code2 className="w-3.5 h-3.5" /> {title}
        </span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 text-[10px]"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          {copied ? 'Copied' : 'Copy Python'}
        </button>
      </div>
      <pre className="p-3 text-[11px] leading-relaxed font-mono text-emerald-200/95 overflow-x-auto max-h-64 overflow-y-auto">
        {code}
      </pre>
    </div>
  );
};

const HxTqChart: React.FC<{ hx: HxNtuResult }> = ({ hx }) => {
  const W = 520;
  const H = 220;
  const pad = { l: 48, r: 18, t: 20, b: 32 };
  const temps = hx.tqProfile.flatMap((p) => [p.tHot_C, p.tCold_C]);
  const tMin = Math.floor(Math.min(...temps) - 6);
  const tMax = Math.ceil(Math.max(...temps) + 6);
  const spanT = Math.max(5, tMax - tMin);
  const qMax = Math.max(0.01, hx.duty_MW);

  const sx = (q: number) => pad.l + (q / qMax) * (W - pad.l - pad.r);
  const sy = (t: number) => H - pad.b - ((t - tMin) / spanT) * (H - pad.t - pad.b);

  const hotPath = hx.tqProfile
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${sx(p.q_MW).toFixed(1)} ${sy(p.tHot_C).toFixed(1)}`)
    .join(' ');
  const coldPath = hx.tqProfile
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${sx(p.q_MW).toFixed(1)} ${sy(p.tCold_C).toFixed(1)}`)
    .join(' ');

  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
      <div className="flex items-center justify-between text-[11px] mb-1">
        <span className="font-semibold text-slate-200">
          T–Q Profile — {hx.tag} (Min Approach: {hx.minApproach_C} °C)
        </span>
        <span className="font-mono text-[10px] text-slate-400">
          <span className="text-rose-400">● Hot</span> · <span className="text-sky-400">● Cold</span>
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-52">
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const t = tMin + spanT * f;
          const y = sy(t);
          return (
            <g key={f}>
              <line x1={pad.l} y1={y} x2={W - pad.r} y2={y} stroke="#1e293b" strokeWidth={1} />
              <text x={pad.l - 6} y={y + 3} textAnchor="end" fill="#64748b" fontSize={10} fontFamily="monospace">
                {t.toFixed(0)}°
              </text>
            </g>
          );
        })}
        <path d={hotPath} fill="none" stroke="#fb7185" strokeWidth={2.5} />
        <path d={coldPath} fill="none" stroke="#38bdf8" strokeWidth={2.5} />
        <text x={W / 2} y={H - 8} textAnchor="middle" fill="#94a3b8" fontSize={10} fontFamily="monospace">
          Cumulative Duty Q (0 → {hx.duty_MW.toFixed(2)} MWth)
        </text>
      </svg>
    </div>
  );
};

const TransientChart: React.FC<{
  rb: ReactorBedDynamicResult;
  metric: 'temp' | 'pct';
}> = ({ rb, metric }) => {
  const W = 500;
  const H = 210;
  const pad = { l: 50, r: 16, t: 22, b: 32 };
  const s = rb.transient.series;
  const tMax = Math.max(1, rb.horizon_min);
  const vals = s.map((p) => (metric === 'temp' ? p.temp_C : p.metric_pct));
  const ssVal = metric === 'temp' ? rb.steady.temp_C : rb.steady.metricValue_pct;
  const rawMin = Math.min(...vals, ssVal);
  const rawMax = Math.max(...vals, ssVal);
  const padY = Math.max(metric === 'temp' ? 5 : 4, (rawMax - rawMin) * 0.14);
  const yMin = rawMin - padY;
  const yMax = rawMax + padY;
  const spanY = Math.max(1, yMax - yMin);

  const sx = (t: number) => pad.l + (t / tMax) * (W - pad.l - pad.r);
  const sy = (v: number) => H - pad.b - ((v - yMin) / spanY) * (H - pad.t - pad.b);

  const path = s
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${sx(p.t_min).toFixed(1)} ${sy(metric === 'temp' ? p.temp_C : p.metric_pct).toFixed(1)}`)
    .join(' ');
  const stroke = metric === 'temp' ? '#fb923c' : '#34d399';
  const title =
    metric === 'temp'
      ? `Temperature Transient T(t) vs Steady (${rb.steady.temp_C} °C)`
      : `${rb.transient.metricAxisLabel} vs Steady (${rb.steady.metricValue_pct}%)`;

  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
      <div className="flex items-center justify-between text-[11px] mb-1">
        <span className="font-semibold text-slate-200">{title}</span>
        <span className="font-mono text-[10px] text-slate-400">Dashed = Steady · Vertical = t* Event</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-48">
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const val = yMin + spanY * f;
          const y = sy(val);
          return (
            <g key={f}>
              <line x1={pad.l} y1={y} x2={W - pad.r} y2={y} stroke="#1e293b" strokeWidth={1} />
              <text x={pad.l - 6} y={y + 3} textAnchor="end" fill="#64748b" fontSize={10} fontFamily="monospace">
                {val.toFixed(0)}
              </text>
            </g>
          );
        })}
        {/* Steady-state reference line */}
        <line
          x1={pad.l}
          y1={sy(ssVal)}
          x2={W - pad.r}
          y2={sy(ssVal)}
          stroke="#94a3b8"
          strokeWidth={1.2}
          strokeDasharray="4 4"
        />
        {/* Discontinuity-locking state events */}
        {rb.transient.events.map((ev, idx) => {
          const x = sx(ev.time_min);
          return (
            <g key={idx}>
              <line x1={x} y1={pad.t} x2={x} y2={H - pad.b} stroke="#f59e0b" strokeWidth={1.2} strokeDasharray="3 2" />
              <text x={x + 2} y={pad.t + 9} fill="#fbbf24" fontSize={9} fontFamily="monospace">
                t*{idx + 1}
              </text>
            </g>
          );
        })}
        <path d={path} fill="none" stroke={stroke} strokeWidth={2.4} />
        <text x={W / 2} y={H - 8} textAnchor="middle" fill="#94a3b8" fontSize={10} fontFamily="monospace">
          Time t (0 → {rb.horizon_min} min)
        </text>
      </svg>
    </div>
  );
};

export const DesignCalcsWorkbench: React.FC<DesignCalcsWorkbenchProps> = ({
  model,
  state,
  onChangeState,
  onApplyToLivePlant,
  jumpTarget,
  onLocateIn3D,
}) => {
  const [tab, setTab] = useState<WorkbenchTab>('HX_NTU');
  const bundle = useMemo(() => buildFullDesignCalcsBundle(model, state), [model, state]);

  const [selectedHxId, setSelectedHxId] = useState<string>(bundle.hxResults[0]?.eqId ?? '');
  const [selectedRbId, setSelectedRbId] = useState<string>(bundle.reactorBedResults[0]?.eqId ?? '');
  const [selectedEqId, setSelectedEqId] = useState<string>(bundle.equipmentCalcs[0]?.eqId ?? '');

  // Candidate creation state
  const [candName, setCandName] = useState('');
  const [candNotes, setCandNotes] = useState('');
  const [appliedBanner, setAppliedBanner] = useState<string | null>(null);

  // Signature form state
  const [engName, setEngName] = useState(state.signature?.engineerName ?? '');
  const [engRole, setEngRole] = useState(state.signature?.licenseOrRole ?? '');
  const [engRationale, setEngRationale] = useState(state.signature?.rationale ?? '');
  const [engAttested, setEngAttested] = useState(false);

  useEffect(() => {
    if (!bundle.hxResults.some((h) => h.eqId === selectedHxId)) {
      setSelectedHxId(bundle.hxResults[0]?.eqId ?? '');
    }
    if (!bundle.reactorBedResults.some((b) => b.eqId === selectedRbId)) {
      setSelectedRbId(bundle.reactorBedResults[0]?.eqId ?? '');
    }
    if (!bundle.equipmentCalcs.some((e) => e.eqId === selectedEqId)) {
      setSelectedEqId(bundle.equipmentCalcs[0]?.eqId ?? '');
    }
  }, [bundle, selectedHxId, selectedRbId, selectedEqId]);

  useEffect(() => {
    if (!jumpTarget || jumpTarget.section === 'PIPING') return;
    if (jumpTarget.section === 'HX_NTU' && bundle.hxResults.some((h) => h.eqId === jumpTarget.eqId)) {
      setTab('HX_NTU');
      setSelectedHxId(jumpTarget.eqId);
    } else if (
      jumpTarget.section === 'TRANSIENT_DAE' &&
      bundle.reactorBedResults.some((b) => b.eqId === jumpTarget.eqId)
    ) {
      setTab('TRANSIENT_DAE');
      setSelectedRbId(jumpTarget.eqId);
    } else if (bundle.equipmentCalcs.some((e) => e.eqId === jumpTarget.eqId)) {
      setTab('EQUIPMENT_CALCS');
      setSelectedEqId(jumpTarget.eqId);
    }
  }, [jumpTarget?.nonce, bundle]);

  const updateHxOverride = (eqId: string, patch: Partial<HxTestOverride>) => {
    const nextOv: DesignCalcsOverrides = {
      ...state.overrides,
      hx: {
        ...state.overrides.hx,
        [eqId]: { ...state.overrides.hx[eqId], ...patch },
      },
    };
    onChangeState({ ...state, overrides: nextOv });
  };

  const updateRbOverride = (eqId: string, patch: Partial<ReactorBedTestOverride>) => {
    const nextOv: DesignCalcsOverrides = {
      ...state.overrides,
      reactorBed: {
        ...state.overrides.reactorBed,
        [eqId]: { ...state.overrides.reactorBed[eqId], ...patch },
      },
    };
    onChangeState({ ...state, overrides: nextOv });
  };

  const updateEqOverride = (eqId: string, patch: Partial<EquipmentTestOverride>) => {
    const nextOv: DesignCalcsOverrides = {
      ...state.overrides,
      equipment: {
        ...state.overrides.equipment,
        [eqId]: { ...state.overrides.equipment[eqId], ...patch },
      },
    };
    onChangeState({ ...state, overrides: nextOv });
  };

  const handleResetAllOverrides = () => {
    onChangeState({
      ...state,
      overrides: { hx: {}, reactorBed: {}, equipment: {} },
      selectedCandidateId: null,
    });
  };

  const handleSaveCandidate = () => {
    const label = candName.trim() || `Case ${state.candidates.length + 1}`;
    const newCand: SavedDesignCandidate = {
      id: `cand-${Date.now()}`,
      name: label,
      createdAt: new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC',
      author: engName.trim() || 'Human Engineer',
      notes: candNotes.trim(),
      designHash: bundle.designHash,
      overrides: JSON.parse(JSON.stringify(state.overrides)) as DesignCalcsOverrides,
      summary: {
        hxPassCount: bundle.summary.hxPassCount,
        hxTotal: bundle.summary.hxTotal,
        hxCrossCount: bundle.summary.hxCrossCount,
        minApproach_C: bundle.summary.minApproach_C,
        rbPassCount: bundle.summary.rbPassCount,
        rbTotal: bundle.summary.rbTotal,
        maxTransientPeakT_C: bundle.summary.maxTransientPeakT_C,
      },
    };
    onChangeState({
      ...state,
      candidates: [...state.candidates, newCand],
      selectedCandidateId: newCand.id,
    });
    setCandName('');
    setCandNotes('');
  };

  const handleApplyToLivePlant = (ov: DesignCalcsOverrides, label: string) => {
    if (!onApplyToLivePlant) return;
    const eqPatch: Record<string, EquipmentParamOverride> = {};
    for (const [eqId, eov] of Object.entries(ov.equipment)) {
      const p: EquipmentParamOverride = {};
      if (eov.material) p.material = eov.material;
      if (eov.designMargin_pct !== undefined) p.designMarginPct = eov.designMargin_pct;
      if (Object.keys(p).length > 0) eqPatch[eqId] = p;
    }
    onApplyToLivePlant(eqPatch);
    setAppliedBanner(`Applied "${label}" equipment overrides to live SuperChE plant model.`);
    setTimeout(() => setAppliedBanner(null), 3500);
  };

  const handleSign = () => {
    if (!engName.trim() || !engAttested) return;
    const chosenCand = state.candidates.find((c) => c.id === state.selectedCandidateId);
    onChangeState({
      ...state,
      signature: {
        engineerName: engName.trim(),
        licenseOrRole: engRole.trim() || 'Lead Process Engineer',
        rationale: engRationale.trim(),
        signedAt: new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC',
        selectedCandidateId: state.selectedCandidateId,
        selectedCandidateName: chosenCand?.name ?? 'Active Baseline / Working Case',
        designHash: bundle.designHash,
        attested: true,
      },
    });
  };

  const activeHx = bundle.hxResults.find((h) => h.eqId === selectedHxId) ?? bundle.hxResults[0];
  const activeRb = bundle.reactorBedResults.find((b) => b.eqId === selectedRbId) ?? bundle.reactorBedResults[0];
  const activeEq = bundle.equipmentCalcs.find((e) => e.eqId === selectedEqId) ?? bundle.equipmentCalcs[0];
  const hashStale = Boolean(state.signature && state.signature.designHash !== bundle.designHash);

  return (
    <div className="space-y-4">
      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
        <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
          <div className="text-[10px] font-mono text-slate-400">HX ε-NTU No-Cross</div>
          <div className="text-sm font-bold text-slate-100 mt-0.5">
            {bundle.summary.hxPassCount}/{bundle.summary.hxTotal} PASS
          </div>
          <div className="text-[10px] font-mono text-amber-300">
            {bundle.summary.hxCrossCount} cross · min ΔT {bundle.summary.minApproach_C}°C
          </div>
        </div>
        <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
          <div className="text-[10px] font-mono text-slate-400">Barton Transient DAE</div>
          <div className="text-sm font-bold text-slate-100 mt-0.5">
            {bundle.summary.rbPassCount}/{bundle.summary.rbTotal} PASS
          </div>
          <div className="text-[10px] font-mono text-orange-300">
            Peak T: {bundle.summary.maxTransientPeakT_C} °C
          </div>
        </div>
        <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
          <div className="text-[10px] font-mono text-slate-400">Equipment Sheets</div>
          <div className="text-sm font-bold text-slate-100 mt-0.5">
            {bundle.summary.equipmentPassCount}/{bundle.summary.equipmentTotal} OK
          </div>
          <div className="text-[10px] font-mono text-cyan-300">Methods + Refs + Python</div>
        </div>
        <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
          <div className="text-[10px] font-mono text-slate-400">Design Hash</div>
          <div className="text-sm font-mono font-bold text-cyan-300 mt-0.5">{bundle.designHash}</div>
          <div className="text-[10px] font-mono text-slate-400">
            {state.candidates.length} saved candidate(s)
          </div>
        </div>
        <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
          <div className="text-[10px] font-mono text-slate-400">Engineer Sign-Off</div>
          {state.signature ? (
            <>
              <div className={`text-xs font-bold mt-0.5 truncate ${hashStale ? 'text-amber-300' : 'text-emerald-300'}`}>
                {hashStale ? 'MODIFIED — Re-sign' : `SIGNED: ${state.signature.engineerName}`}
              </div>
              <div className="text-[10px] font-mono text-slate-400 truncate">
                {state.signature.selectedCandidateName}
              </div>
            </>
          ) : (
            <>
              <div className="text-xs font-bold text-amber-300 mt-0.5">UNSIGNED DRAFT</div>
              <div className="text-[10px] font-mono text-slate-400">Sign in Cases &amp; Sign-Off</div>
            </>
          )}
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'HX_NTU' as WorkbenchTab, label: 'HX ε-NTU & Cross', icon: <Flame className="w-3.5 h-3.5" /> },
            { id: 'TRANSIENT_DAE' as WorkbenchTab, label: 'Reactor / Bed Transient (Barton)', icon: <Activity className="w-3.5 h-3.5" /> },
            { id: 'EQUIPMENT_CALCS' as WorkbenchTab, label: 'Equipment Calcs & Python', icon: <Wrench className="w-3.5 h-3.5" /> },
            { id: 'CASES_SIGN' as WorkbenchTab, label: 'Cases & Engineer Sign-Off', icon: <PenTool className="w-3.5 h-3.5" /> },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                tab === t.id
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/50'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={handleResetAllOverrides}
          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-medium text-slate-200 flex items-center gap-1"
        >
          <RotateCcw className="w-3 h-3" /> Reset Test Overrides
        </button>
      </div>

      {appliedBanner && (
        <div className="px-3 py-2 rounded-lg bg-emerald-950/50 border border-emerald-500/50 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" /> {appliedBanner}
        </div>
      )}

      {/* ================= TAB 1: HX ε-NTU & NO TEMPERATURE CROSS ================= */}
      {tab === 'HX_NTU' && (
        bundle.hxResults.length === 0 ? (
          <div className="p-6 rounded-xl border border-slate-800 bg-slate-900/60 text-xs text-slate-400">
            No heat exchangers found in active plant model.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-cyan-200 font-mono text-[10px] uppercase">
                    <th className="p-2 text-left">Tag</th>
                    <th className="p-2 text-left">Arrangement</th>
                    <th className="p-2 text-right">Q (MW)</th>
                    <th className="p-2 text-right">C_r</th>
                    <th className="p-2 text-right">ε_req</th>
                    <th className="p-2 text-right">NTU req/des</th>
                    <th className="p-2 text-right">F_t</th>
                    <th className="p-2 text-right">Min App (°C)</th>
                    <th className="p-2 text-right">ΔT_cross</th>
                    <th className="p-2 text-center">No-Cross</th>
                    <th className="p-2 text-left">Recommended</th>
                  </tr>
                </thead>
                <tbody>
                  {bundle.hxResults.map((hx) => (
                    <tr
                      key={hx.eqId}
                      onClick={() => setSelectedHxId(hx.eqId)}
                      className={`border-t border-slate-800/80 cursor-pointer transition-colors ${
                        hx.eqId === activeHx?.eqId ? 'bg-cyan-950/35' : 'hover:bg-slate-900/60'
                      }`}
                    >
                      <td className="p-2 font-mono font-bold text-cyan-300">{hx.tag}</td>
                      <td className="p-2 font-mono text-[10px] text-slate-300">{hx.arrangement}</td>
                      <td className="p-2 text-right font-mono">{hx.duty_MW.toFixed(2)}</td>
                      <td className="p-2 text-right font-mono">{hx.cRatio.toFixed(2)}</td>
                      <td className="p-2 text-right font-mono">{hx.epsReq.toFixed(3)}</td>
                      <td className="p-2 text-right font-mono">{hx.ntuReq.toFixed(2)} / {hx.ntuDesign.toFixed(2)}</td>
                      <td className="p-2 text-right font-mono">{hx.fT.toFixed(3)}</td>
                      <td className="p-2 text-right font-mono">{hx.minApproach_C.toFixed(1)}</td>
                      <td className="p-2 text-right font-mono">{hx.tempCross_C.toFixed(1)}</td>
                      <td className="p-2 text-center">
                        <StatusBadge
                          status={hx.thermodynamicCross || hx.shellTubeCross ? 'critical' : hx.noTempCrossPass ? 'ok' : 'warning'}
                          label={hx.thermodynamicCross ? 'THERMO CROSS' : hx.shellTubeCross ? '1-2 CROSS' : hx.noTempCrossPass ? 'NO CROSS' : 'TIGHT'}
                        />
                      </td>
                      <td className="p-2 text-slate-300 text-[10px]">{hx.recommendedConfig}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {activeHx && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-cyan-400" /> Test Parameters — {activeHx.tag} ({activeHx.serviceType})
                    </h3>
                    <div className="flex items-center gap-1.5">
                      {onLocateIn3D && (
                        <button
                          type="button"
                          onClick={() => onLocateIn3D(activeHx.eqId)}
                          className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-mono text-cyan-300 flex items-center gap-1 transition-colors"
                          title={`Locate ${activeHx.tag} in 3D Plant CAD`}
                        >
                          <Move3d className="w-3 h-3" /> Locate in 3D
                        </button>
                      )}
                      <StatusBadge status={activeHx.status} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="text-[10px] font-mono text-slate-400">Shell Arrangement</span>
                      <select
                        value={activeHx.arrangement}
                        onChange={(e) => updateHxOverride(activeHx.eqId, { arrangement: e.target.value as HxArrangement })}
                        className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-100 font-mono text-[11px]"
                      >
                        <option value="SHELL_TUBE_1_2">TEMA E 1-2 (1 Shell)</option>
                        <option value="SHELL_TUBE_2_4">TEMA E 2-4 (2 Shells)</option>
                        <option value="SHELL_TUBE_4_8">TEMA E 4-8 (4 Shells)</option>
                        <option value="COUNTER_CURRENT">Pure Counter-Current (Plate)</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] font-mono text-slate-400">Base U (W/m²·K)</span>
                      <input
                        type="number"
                        value={state.overrides.hx[activeHx.eqId]?.uOverall_Wm2K ?? activeHx.uBase_Wm2K}
                        onChange={(e) => updateHxOverride(activeHx.eqId, { uOverall_Wm2K: Number(e.target.value) })}
                        className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-100 font-mono text-[11px]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] font-mono text-slate-400">Fouling R_f (m²·K/W)</span>
                      <input
                        type="number"
                        step="0.0001"
                        value={state.overrides.hx[activeHx.eqId]?.fouling_m2KW ?? activeHx.fouling_m2KW}
                        onChange={(e) => updateHxOverride(activeHx.eqId, { fouling_m2KW: Number(e.target.value) })}
                        className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-100 font-mono text-[11px]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] font-mono text-slate-400">Area Margin (%)</span>
                      <input
                        type="number"
                        value={state.overrides.hx[activeHx.eqId]?.areaMargin_pct ?? activeHx.areaMargin_pct}
                        onChange={(e) => updateHxOverride(activeHx.eqId, { areaMargin_pct: Number(e.target.value) })}
                        className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-100 font-mono text-[11px]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] font-mono text-slate-400">T_hot,out (°C)</span>
                      <input
                        type="number"
                        step="0.5"
                        value={activeHx.tHotOut_C}
                        onChange={(e) => updateHxOverride(activeHx.eqId, { tHotOut_C: Number(e.target.value) })}
                        className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-100 font-mono text-[11px]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] font-mono text-slate-400">T_cold,out (°C)</span>
                      <input
                        type="number"
                        step="0.5"
                        value={activeHx.tColdOut_C}
                        onChange={(e) => updateHxOverride(activeHx.eqId, { tColdOut_C: Number(e.target.value) })}
                        className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-100 font-mono text-[11px]"
                      />
                    </label>
                  </div>
                  <div className="text-[11px] font-mono text-slate-300 bg-slate-950 p-2.5 rounded border border-slate-800 space-y-1">
                    <div>U_eff = {activeHx.uEff_Wm2K} W/m²·K · A_calc = {activeHx.calcArea_m2} m² · A_design = {activeHx.designArea_m2} m²</div>
                    <div>NTU margin = {activeHx.ntuMargin_pct}% · Recommended: <span className="text-cyan-300">{activeHx.recommendedConfig}</span></div>
                  </div>
                </div>
                <HxTqChart hx={activeHx} />
                <div className="lg:col-span-2">
                  <CodeBlock code={activeHx.pythonCode} title={`${activeHx.tag} ε-NTU & No-Temperature-Cross (Python 3)`} />
                </div>
              </div>
            )}
          </div>
        )
      )}

      {/* ================= TAB 2: REACTOR / BED STEADY + TRANSIENT DAE ================= */}
      {tab === 'TRANSIENT_DAE' && (
        bundle.reactorBedResults.length === 0 ? (
          <div className="p-6 rounded-xl border border-slate-800 bg-slate-900/60 text-xs text-slate-400">
            No reactors, columns, or adsorption beds found in active plant model.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {bundle.reactorBedResults.map((rb) => (
                  <button
                    key={rb.eqId}
                    type="button"
                    onClick={() => setSelectedRbId(rb.eqId)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono font-semibold flex items-center gap-1.5 ${
                      rb.eqId === activeRb?.eqId
                        ? 'bg-orange-500/20 text-orange-200 border-orange-500/50'
                        : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {rb.tag}
                    <StatusBadge status={rb.status} />
                  </button>
                ))}
              </div>
              {onLocateIn3D && activeRb && (
                <button
                  type="button"
                  onClick={() => onLocateIn3D(activeRb.eqId)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-mono text-cyan-300 flex items-center gap-1 transition-colors"
                  title={`Locate ${activeRb.tag} in 3D Plant CAD`}
                >
                  <Move3d className="w-3 h-3" /> Locate {activeRb.tag} in 3D
                </button>
              )}
            </div>

            {activeRb && (
              <>
                {/* Barton Audit Badges */}
                <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 grid grid-cols-2 md:grid-cols-4 gap-2 text-[11px] font-mono">
                  <div>
                    <div className="text-[10px] text-slate-400">DAE Index &amp; Form</div>
                    <div className="text-cyan-300 font-bold">{activeRb.bartonAudit.index}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">DOF Audit (NEQ / NUK)</div>
                    <div className="text-emerald-300 font-bold">
                      {activeRb.bartonAudit.neq} / {activeRb.bartonAudit.nuk} (OK)
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Init Residual / Stiffness</div>
                    <div className="text-amber-300 font-bold">
                      {activeRb.bartonAudit.initResidual.toExponential(1)} · SR={activeRb.bartonAudit.stiffnessRatio}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Event Handling</div>
                    <div className="text-slate-200 font-bold">Discontinuity Locking ({activeRb.transient.events.length} ev)</div>
                  </div>
                </div>

                {/* Test Parameter Controls */}
                <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="text-[10px] font-mono text-slate-400">Feed Step (%)</span>
                    <input
                      type="number"
                      value={state.overrides.reactorBed[activeRb.eqId]?.feedStep_pct ?? activeRb.feedStep_pct}
                      onChange={(e) => updateRbOverride(activeRb.eqId, { feedStep_pct: Number(e.target.value) })}
                      className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-[11px]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-mono text-slate-400">Length / Height (m)</span>
                    <input
                      type="number"
                      step="0.5"
                      value={state.overrides.reactorBed[activeRb.eqId]?.length_m ?? activeRb.length_m}
                      onChange={(e) => updateRbOverride(activeRb.eqId, { length_m: Number(e.target.value) })}
                      className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-[11px]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-mono text-slate-400">Diameter (m)</span>
                    <input
                      type="number"
                      step="0.2"
                      value={state.overrides.reactorBed[activeRb.eqId]?.diameter_m ?? activeRb.diameter_m}
                      onChange={(e) => updateRbOverride(activeRb.eqId, { diameter_m: Number(e.target.value) })}
                      className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-[11px]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-mono text-slate-400">Rate / LDF Factor</span>
                    <input
                      type="number"
                      step="0.1"
                      value={state.overrides.reactorBed[activeRb.eqId]?.ldfOrRateFactor ?? 1.0}
                      onChange={(e) => updateRbOverride(activeRb.eqId, { ldfOrRateFactor: Number(e.target.value) })}
                      className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-[11px]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-mono text-slate-400">Cooling UA Factor</span>
                    <input
                      type="number"
                      step="0.1"
                      value={state.overrides.reactorBed[activeRb.eqId]?.coolingUaFactor ?? 1.0}
                      onChange={(e) => updateRbOverride(activeRb.eqId, { coolingUaFactor: Number(e.target.value) })}
                      className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-[11px]"
                    />
                  </label>
                  {activeRb.unitType === 'ADSORPTION_BED' && (
                    <>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono text-slate-400">Regen Temp (°C)</span>
                        <input
                          type="number"
                          value={state.overrides.reactorBed[activeRb.eqId]?.regenTemp_C ?? Math.round(activeRb.steady.temp_C + 68)}
                          onChange={(e) => updateRbOverride(activeRb.eqId, { regenTemp_C: Number(e.target.value) })}
                          className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-[11px]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono text-slate-400">Breakthrough Limit (%)</span>
                        <input
                          type="number"
                          value={state.overrides.reactorBed[activeRb.eqId]?.breakthroughLimit_pct ?? 5}
                          onChange={(e) => updateRbOverride(activeRb.eqId, { breakthroughLimit_pct: Number(e.target.value) })}
                          className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-[11px]"
                        />
                      </label>
                    </>
                  )}
                </div>

                {/* Dual SVG Transient Charts */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <TransientChart rb={activeRb} metric="temp" />
                  <TransientChart rb={activeRb} metric="pct" />
                </div>

                {/* State-Event Discontinuity Log */}
                {activeRb.transient.events.length > 0 && (
                  <div className="rounded-lg border border-slate-800 bg-slate-950 overflow-hidden">
                    <div className="px-3 py-1.5 bg-slate-900 border-b border-slate-800 text-[11px] font-mono text-amber-300">
                      Discontinuity-Locking State-Event Log (MIT Barton Notes pp. 270–286)
                    </div>
                    <table className="w-full text-[11px] font-mono">
                      <thead>
                        <tr className="text-slate-400 text-[10px] uppercase border-b border-slate-800">
                          <th className="p-2 text-right">t* (min)</th>
                          <th className="p-2 text-left">From</th>
                          <th className="p-2 text-left">To</th>
                          <th className="p-2 text-left">Predicate</th>
                          <th className="p-2 text-left">Value at t*</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeRb.transient.events.map((ev, i) => (
                          <tr key={i} className="border-t border-slate-800/70">
                            <td className="p-2 text-right text-amber-300">{ev.time_min.toFixed(2)}</td>
                            <td className="p-2 text-slate-300">{ev.modeFrom}</td>
                            <td className="p-2 text-cyan-300">{ev.modeTo}</td>
                            <td className="p-2 text-slate-200">{ev.predicate}</td>
                            <td className="p-2 text-emerald-300">{ev.valueAtEvent}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <CodeBlock code={activeRb.pythonCode} title={`${activeRb.tag} Steady + Transient DAE (Python / SciPy BDF)`} />
              </>
            )}
          </div>
        )
      )}

      {/* ================= TAB 3: EQUIPMENT CALCS & PYTHON ================= */}
      {tab === 'EQUIPMENT_CALCS' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-800 bg-slate-950 overflow-hidden max-h-[540px] overflow-y-auto">
            {bundle.equipmentCalcs.map((eq) => (
              <button
                key={eq.eqId}
                type="button"
                onClick={() => setSelectedEqId(eq.eqId)}
                className={`w-full px-3 py-2 text-left border-b border-slate-800/70 flex items-center justify-between gap-2 transition-colors ${
                  eq.eqId === activeEq?.eqId ? 'bg-cyan-950/40' : 'hover:bg-slate-900/70'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-mono font-bold text-cyan-300 truncate">{eq.tag}</div>
                  <div className="text-[10px] text-slate-400 truncate">{eq.name}</div>
                </div>
                <StatusBadge status={eq.status} />
              </button>
            ))}
          </div>

          {activeEq && (
            <div className="lg:col-span-2 space-y-3">
              <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-100">
                      {activeEq.tag} — {activeEq.name}
                    </h3>
                    <p className="text-[11px] font-mono text-cyan-300 mt-0.5">{activeEq.methodTitle}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onLocateIn3D && (
                      <button
                        type="button"
                        onClick={() => onLocateIn3D(activeEq.eqId)}
                        className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-mono text-cyan-300 flex items-center gap-1 transition-colors"
                        title={`Locate ${activeEq.tag} in 3D Plant CAD`}
                      >
                        <Move3d className="w-3 h-3" /> Locate in 3D
                      </button>
                    )}
                    <StatusBadge status={activeEq.status} />
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
                  <label className="space-y-1">
                    <span className="text-[10px] font-mono text-slate-400">Material</span>
                    <input
                      type="text"
                      value={state.overrides.equipment[activeEq.eqId]?.material ?? activeEq.material}
                      onChange={(e) => updateEqOverride(activeEq.eqId, { material: e.target.value })}
                      className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-[11px]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-mono text-slate-400">Design Margin (%)</span>
                    <input
                      type="number"
                      value={state.overrides.equipment[activeEq.eqId]?.designMargin_pct ?? activeEq.designMargin_pct}
                      onChange={(e) => updateEqOverride(activeEq.eqId, { designMargin_pct: Number(e.target.value) })}
                      className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-[11px]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-mono text-slate-400">CA (mm)</span>
                    <input
                      type="number"
                      step="0.5"
                      value={state.overrides.equipment[activeEq.eqId]?.corrosionAllow_mm ?? activeEq.corrosionAllow_mm}
                      onChange={(e) => updateEqOverride(activeEq.eqId, { corrosionAllow_mm: Number(e.target.value) })}
                      className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-[11px]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-mono text-slate-400">Weld Joint E</span>
                    <input
                      type="number"
                      step="0.05"
                      min="0.7"
                      max="1.0"
                      value={state.overrides.equipment[activeEq.eqId]?.jointEfficiency ?? activeEq.jointEfficiency}
                      onChange={(e) => updateEqOverride(activeEq.eqId, { jointEfficiency: Number(e.target.value) })}
                      className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono text-[11px]"
                    />
                  </label>
                </div>

                <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1.5 text-[11px]">
                  <div className="font-mono text-emerald-300">
                    <strong>Calculated:</strong> {activeEq.calculatedSummary} · <strong>Selected:</strong> {activeEq.selectedSize}
                    {activeEq.asmeWall_mm ? ` · ASME Shell: ${activeEq.asmeWall_mm} mm` : ''}
                  </div>
                  <div className="text-slate-300">
                    <strong>Equations:</strong> {activeEq.governingEquations.map((g, i) => <code key={i} className="ml-1 px-1 py-0.5 rounded bg-slate-900 text-cyan-200">{g}</code>)}
                  </div>
                  <div className="text-slate-400">
                    <strong>References:</strong> {activeEq.references.join(' · ')}
                  </div>
                </div>
              </div>

              <CodeBlock code={activeEq.pythonCode} title={`${activeEq.tag} Equipment Sizing Verification (Python 3)`} />
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 4: CANDIDATE CASES & HUMAN ENGINEER SIGNATURE ================= */}
      {tab === 'CASES_SIGN' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Save & Compare Candidates */}
          <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 space-y-3">
            <h3 className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
              <BookmarkPlus className="w-4 h-4 text-cyan-400" /> Save &amp; Compare Design Candidates
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <input
                type="text"
                placeholder="Candidate Name (e.g., 2-Shell HX + Larger Bed)"
                value={candName}
                onChange={(e) => setCandName(e.target.value)}
                className="px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-100"
              />
              <input
                type="text"
                placeholder="Engineering notes / trade-off"
                value={candNotes}
                onChange={(e) => setCandNotes(e.target.value)}
                className="px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-100"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleSaveCandidate}
                className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <BookmarkPlus className="w-3.5 h-3.5" /> Save Current Case ({bundle.designHash})
              </button>
              {onApplyToLivePlant && (
                <button
                  type="button"
                  onClick={() => handleApplyToLivePlant(state.overrides, 'Active Working Case')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/50 text-emerald-200 text-xs font-semibold"
                >
                  Apply Overrides to Live Plant
                </button>
              )}
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {state.candidates.length === 0 ? (
                <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-400">
                  No saved design candidates yet. Tweak parameters in HX ε-NTU, Transient DAE, or Equipment tabs, then save candidates here to compare and select the final design.
                </div>
              ) : (
                state.candidates.map((c) => {
                  const isFinal = c.id === state.selectedCandidateId;
                  return (
                    <div
                      key={c.id}
                      className={`p-3 rounded-lg border text-[11px] space-y-1.5 ${
                        isFinal ? 'bg-emerald-950/30 border-emerald-500/50' : 'bg-slate-950 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-100">
                          {c.name} {isFinal && <span className="text-emerald-300 font-mono ml-1">[FINAL]</span>}
                        </span>
                        <span className="font-mono text-[10px] text-cyan-300">{c.designHash}</span>
                      </div>
                      <div className="font-mono text-[10px] text-slate-400">
                        HX {c.summary.hxPassCount}/{c.summary.hxTotal} ({c.summary.hxCrossCount} cross, ΔT {c.summary.minApproach_C}°C) · RB {c.summary.rbPassCount}/{c.summary.rbTotal} (Peak {c.summary.maxTransientPeakT_C}°C)
                      </div>
                      {c.notes && <div className="text-slate-300">{c.notes}</div>}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => onChangeState({ ...state, overrides: JSON.parse(JSON.stringify(c.overrides)) as DesignCalcsOverrides, selectedCandidateId: c.id })}
                          className="px-2 py-0.5 rounded bg-cyan-600/25 border border-cyan-500/40 text-cyan-200 font-semibold"
                        >
                          Choose Final &amp; Load
                        </button>
                        {onApplyToLivePlant && (
                          <button
                            type="button"
                            onClick={() => handleApplyToLivePlant(c.overrides, c.name)}
                            className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200"
                          >
                            Apply to Plant
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onChangeState({
                              ...state,
                              candidates: state.candidates.filter((x) => x.id !== c.id),
                              selectedCandidateId: isFinal ? null : state.selectedCandidateId,
                            })
                          }
                          className="px-2 py-0.5 rounded bg-rose-950/50 border border-rose-500/40 text-rose-300 flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" /> Delete
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Human Engineer Electronic Signature */}
          <div className="p-4 rounded-xl bg-slate-900/70 border border-amber-500/40 space-y-3">
            <h3 className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-amber-400" /> Human Engineer Final Design Signature
            </h3>

            {state.signature && (
              <div className={`p-3 rounded-lg border text-xs space-y-1 ${hashStale ? 'bg-amber-950/40 border-amber-500/50 text-amber-100' : 'bg-emerald-950/35 border-emerald-500/50 text-emerald-100'}`}>
                <div className="flex items-center justify-between gap-2 font-bold">
                  <span>{hashStale ? 'MODIFIED AFTER SIGN-OFF' : 'ELECTRONICALLY SIGNED'}</span>
                  <button
                    type="button"
                    onClick={() => onChangeState({ ...state, signature: null })}
                    className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-mono flex items-center gap-1"
                  >
                    <Unlock className="w-3 h-3" /> Unlock / Revise
                  </button>
                </div>
                <div className="font-mono text-[11px]">
                  Engineer: <strong>{state.signature.engineerName}</strong> ({state.signature.licenseOrRole})
                </div>
                <div className="font-mono text-[10px]">
                  Final Case: {state.signature.selectedCandidateName} · Hash: {state.signature.designHash} · {state.signature.signedAt}
                </div>
                {state.signature.rationale && <div className="text-[11px] opacity-90">{state.signature.rationale}</div>}
              </div>
            )}

            <div className="space-y-2.5 text-xs">
              <label className="block space-y-1">
                <span className="text-[10px] font-mono text-slate-300">Human Engineer Full Name *</span>
                <input
                  type="text"
                  placeholder="e.g., Jane Doe, P.E."
                  value={engName}
                  onChange={(e) => setEngName(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-100"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] font-mono text-slate-300">PE License / Discipline Role</span>
                <input
                  type="text"
                  placeholder="e.g., PE-123456 · Lead Chemical Process Engineer"
                  value={engRole}
                  onChange={(e) => setEngRole(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-100"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] font-mono text-slate-300">Final Design Selection Rationale</span>
                <textarea
                  rows={2}
                  placeholder="Reason for selecting the final configuration, margins, or open holds..."
                  value={engRationale}
                  onChange={(e) => setEngRationale(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-100"
                />
              </label>
              <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={engAttested}
                  onChange={(e) => setEngAttested(e.target.checked)}
                  className="mt-0.5 cursor-pointer"
                />
                <span className="text-[11px] text-slate-300 leading-relaxed">
                  I have reviewed the preliminary calculations, ε-NTU no-cross checks, and transient DAE trends for hash <code className="text-cyan-300">{bundle.designHash}</code>. I acknowledge that formal PE code verification remains mandatory prior to fabrication.
                </span>
              </label>
              <button
                type="button"
                disabled={!engName.trim() || !engAttested}
                onClick={handleSign}
                className={`w-full py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  engName.trim() && engAttested
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                    : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" /> Sign &amp; Stamp design-calcs.md
              </button>
              {bundle.summary.hxCrossCount > 0 && (
                <div className="flex items-center gap-1.5 text-[11px] text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Note: {bundle.summary.hxCrossCount} HX(s) currently show a temperature-cross flag.</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
