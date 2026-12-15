import React, { useMemo, useState } from 'react';
import {
  buildEpcScheduleReport2,
  EpcScheduleReport2,
  exportEpcSchedule2CSV,
} from '../engine/epcScheduleEngine2';
import { getDefaultBasisForPlant, PLANT_LIST, PLANT_TEMPLATES, solvePlant } from '../engine/plantRegistry';
import { PlantId, SolvedPlantModel } from '../engine/types';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  Flag,
  Layers,
  ShieldAlert,
  Sparkles,
  Table2,
  Users,
  Wrench,
} from 'lucide-react';

interface ScheduleHoursViewProps {
  model: SolvedPlantModel;
  onSwitchPlant?: (plantId: PlantId) => void;
}

export const ScheduleHoursView: React.FC<ScheduleHoursViewProps> = ({
  model,
  onSwitchPlant,
}) => {
  const [blendedRate, setBlendedRate] = useState<number>(145);
  const [showSuperCheAssisted, setShowSuperCheAssisted] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'HOURS' | 'NORMS' | 'GUIDELINE' | 'COMPARE'>('OVERVIEW');

  const report: EpcScheduleReport2 = useMemo(
    () => buildEpcScheduleReport2(model, blendedRate),
    [model, blendedRate]
  );

  // Live side-by-side comparison across all 4 SuperChE plants (using active model for current plant, defaults for others)
  const allPlantReports = useMemo(() => {
    return PLANT_LIST.map((p) => {
      if (p.id === model.plantId) return report;
      const tmpl = PLANT_TEMPLATES[p.id];
      const m = solvePlant(p.id, getDefaultBasisForPlant(p.id), 'NOMINAL', {}, tmpl.defaultVendors, {});
      return buildEpcScheduleReport2(m, blendedRate);
    });
  }, [model, report, blendedRate]);

  const maxMonths = Math.max(12, Math.ceil(report.totalDurationToStartupMonths / 3) * 3);
  const monthTicks = Array.from({ length: Math.floor(maxMonths / 3) + 1 }, (_, i) => i * 3);

  const displayedTotalHrs = showSuperCheAssisted ? report.superCheAssistedHours : report.totalEngineeringHours;
  const displayedCostM = Math.round(((displayedTotalHrs * blendedRate) / 1e6) * 100) / 100;

  return (
    <div className="w-full h-full overflow-y-auto bg-[#080d1a] p-5 space-y-5">
      {/* ================= HEADER & CONTROLS ================= */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono text-cyan-400 flex items-center gap-1.5">
            <CalendarClock className="w-3.5 h-3.5" />
            FEL-2 (SELECT) → FEL-3 / FEED (DEFINE) → DETAIL ENGINEERING (EXECUTE / EPC) · {model.plantCode}
          </div>
          <h2 className="text-xl font-bold text-slate-100 mt-0.5 flex items-center gap-2">
            EPC Project Schedule &amp; Discipline Engineering Man-Hours
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/40 text-cyan-300">
              EPCScheduleEngine2
            </span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Bottom-up Equipment-Type, Size-Tier, Metallurgy &amp; SIL-Weighted Norm Engine ({report.scaleSummary} ·{' '}
            <span className="font-mono text-amber-300">{report.hazAreaClass} ({report.hazAreaMultiplier.toFixed(2)}×)</span> · See{' '}
            <span className="font-mono text-cyan-300">EPC.md</span>).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs font-mono">
            <span className="text-slate-400">Rate:</span>
            <input
              type="number"
              min={60}
              max={350}
              step={5}
              value={blendedRate}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (!Number.isNaN(v) && v >= 60) setBlendedRate(v);
              }}
              className="w-14 text-right bg-slate-950 border border-slate-700 rounded px-1 py-0.5 text-cyan-300 font-bold"
            />
            <span className="text-slate-400">$/hr</span>
          </div>

          <button
            onClick={() => setShowSuperCheAssisted((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors ${
              showSuperCheAssisted
                ? 'bg-purple-600/25 border-purple-500 text-purple-200'
                : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
            title="Compare Traditional EPCM hours against SuperChE SSOT Digital-Accelerated hours"
          >
            <Sparkles className="w-3.5 h-3.5 text-purple-400" />
            {showSuperCheAssisted ? `SuperChE Mode (-${report.hoursSavedPct}% hrs)` : 'Traditional EPCM Hrs'}
          </button>

          <button
            onClick={() => exportEpcSchedule2CSV(report)}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export P6 / Norms CSV
          </button>
        </div>
      </div>

      {/* ================= 4 EXECUTIVE KPI CARDS ================= */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="rounded-xl border border-cyan-500/35 bg-gradient-to-br from-cyan-950/35 via-slate-900 to-slate-900 p-4 space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-cyan-400 font-bold flex items-center justify-between">
            <span>Total Schedule to Startup</span>
            <CalendarClock className="w-3.5 h-3.5" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-mono font-extrabold text-white">
              {report.totalDurationToStartupMonths}
            </span>
            <span className="text-xs font-mono text-cyan-300 font-bold">months</span>
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            Gate 2: <span className="text-sky-300">Mo {report.fel2Months}</span> · FID:{' '}
            <span className="text-blue-300">Mo {report.fidMonth}</span> · MC:{' '}
            <span className="text-orange-300">Mo {report.mcMonth}</span>
          </div>
        </div>

        <div className="rounded-xl border border-blue-500/35 bg-slate-900/90 p-4 space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-blue-400 font-bold flex items-center justify-between">
            <span>{showSuperCheAssisted ? 'SuperChE-Assisted Eng. Hours' : 'Total Home-Office Eng. Hours'}</span>
            <Clock className="w-3.5 h-3.5" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-mono font-extrabold text-white">
              {displayedTotalHrs.toLocaleString()}
            </span>
            <span className="text-xs font-mono text-blue-300 font-bold">man-hrs</span>
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            {showSuperCheAssisted
              ? `Traditional baseline: ${report.totalEngineeringHours.toLocaleString()} hrs`
              : `SuperChE SSOT saves ~${report.hoursSavedPct}% → ${report.superCheAssistedHours.toLocaleString()} hrs`}
          </div>
        </div>

        <div className="rounded-xl border border-emerald-500/35 bg-slate-900/90 p-4 space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold flex items-center justify-between">
            <span>Home-Office Engineering Cost</span>
            <Layers className="w-3.5 h-3.5" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-mono font-extrabold text-emerald-300">
              ${displayedCostM.toFixed(2)}M
            </span>
            <span className="text-xs font-mono text-slate-400">
              ({report.engCostPctOfTic}% TIC)
            </span>
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            FEL-2: ${report.stages[0].cost_MUSD}M · FEED: ${report.stages[1].cost_MUSD}M · Detail: ${report.stages[2].cost_MUSD}M
          </div>
        </div>

        <div className="rounded-xl border border-purple-500/35 bg-slate-900/90 p-4 space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-purple-400 font-bold flex items-center justify-between">
            <span>Peak Engineering Staffing</span>
            <Users className="w-3.5 h-3.5" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-mono font-extrabold text-purple-200">
              {report.peakEngineeringFte}
            </span>
            <span className="text-xs font-mono text-purple-300 font-bold">FTEs peak</span>
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            Avg FTE — FEL-2: {report.stages[0].avgFte} · FEED: {report.stages[1].avgFte} · Detail: {report.stages[2].avgFte}
          </div>
        </div>
      </div>

      {/* ================= SUB-VIEW TABS ================= */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 pb-2">
        {[
          { id: 'OVERVIEW', label: 'Master Schedule (Gantt) & Stages' },
          { id: 'HOURS', label: '8-Discipline Engineering Hours' },
          { id: 'NORMS', label: `Equipment & SIL Instrument Norms (${report.equipmentNorms.length} Eq)` },
          { id: 'GUIDELINE', label: 'FEL-2 / FEL-3 / Detail Guideline Matrix' },
          { id: 'COMPARE', label: 'All 4 SuperChE Plants Comparison' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id as typeof activeTab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === t.id
                ? 'bg-blue-600 text-white shadow'
                : 'bg-slate-900 text-slate-400 hover:text-slate-100 hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ================= TAB 1: MASTER SCHEDULE GANTT & STAGE SUMMARY ================= */}
      {activeTab === 'OVERVIEW' && (
        <div className="space-y-5">
          {/* 3 Stage Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {report.stages.map((st, idx) => {
              const accent = idx === 0 ? 'border-sky-500/40' : idx === 1 ? 'border-blue-500/40' : 'border-purple-500/40';
              const hrs = showSuperCheAssisted ? st.superCheHours : st.totalHours;
              return (
                <div key={st.id} className={`rounded-xl border ${accent} bg-slate-900/80 p-4 space-y-2`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-100">{st.title}</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-cyan-300">
                      Mo {st.startMonth}–{st.endMonth} ({st.durationMonths} mo)
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">{st.coreObjective}</div>
                  <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-[11px]">
                    <div className="bg-slate-950 rounded p-2 border border-slate-800">
                      <div className="text-[9px] text-slate-500">Eng. Hours</div>
                      <div className="font-bold text-slate-100">{hrs.toLocaleString()}</div>
                      <div className="text-[9px] text-cyan-400">{st.pctOfEngHours}% share</div>
                    </div>
                    <div className="bg-slate-950 rounded p-2 border border-slate-800">
                      <div className="text-[9px] text-slate-500">Cost Estimate</div>
                      <div className="font-bold text-amber-300 text-[10px] leading-tight mt-0.5">
                        {st.id === 'FEL2' ? 'Class 4' : st.id === 'FEL3' ? 'Class 3' : 'Control'}
                      </div>
                      <div className="text-[9px] text-slate-400">${st.cost_MUSD}M eng.</div>
                    </div>
                    <div className="bg-slate-950 rounded p-2 border border-slate-800">
                      <div className="text-[9px] text-slate-500">Avg Team</div>
                      <div className="font-bold text-emerald-300">{st.avgFte} FTE</div>
                      <div className="text-[9px] text-slate-400">Home office</div>
                    </div>
                  </div>
                  <div className="text-[10px] font-mono text-emerald-300/90 flex items-center gap-1 pt-1">
                    <Flag className="w-3 h-3 shrink-0" /> {st.gateLabel}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Interactive Gantt Timeline */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider font-mono text-slate-200">
                Integrated EPC Master Schedule (Months 0 → {report.totalDurationToStartupMonths} Startup)
              </h3>
              <div className="flex flex-wrap items-center gap-3 text-[10px] font-mono">
                {report.milestones.map((m) => (
                  <span key={m.id} className="flex items-center gap-1" style={{ color: m.color }}>
                    ◆ {m.code} (Mo {m.month})
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              {/* Month Scale Header */}
              <div className="grid grid-cols-12 items-center gap-2 text-[10px] font-mono text-slate-500">
                <div className="col-span-4">Activity / EPC Phase</div>
                <div className="col-span-8 relative h-5 border-b border-slate-800">
                  {monthTicks.map((m) => (
                    <span
                      key={m}
                      className="absolute -translate-x-1/2 top-0"
                      style={{ left: `${(m / maxMonths) * 100}%` }}
                    >
                      M{m}
                    </span>
                  ))}
                </div>
              </div>

              {/* Activity Bars */}
              {report.activities.map((act) => {
                const leftPct = (act.startMonth / maxMonths) * 100;
                const widthPct = Math.max(2, ((act.endMonth - act.startMonth) / maxMonths) * 100);
                return (
                  <div key={act.id} className="grid grid-cols-12 items-center gap-2">
                    <div className="col-span-4 pr-2">
                      <div className="text-xs font-semibold text-slate-200 truncate" title={act.name}>
                        {act.name}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate" title={act.deliverableSummary}>
                        {act.deliverableSummary}
                      </div>
                    </div>
                    <div className="col-span-8 relative h-7 bg-slate-950/90 rounded border border-slate-800/80 overflow-hidden">
                      {/* Grid lines */}
                      {monthTicks.map((m) => (
                        <div
                          key={m}
                          className="absolute top-0 bottom-0 w-px bg-slate-800/50"
                          style={{ left: `${(m / maxMonths) * 100}%` }}
                        />
                      ))}
                      {/* Bar */}
                      <div
                        className="absolute top-1 bottom-1 rounded px-2 flex items-center justify-between text-[10px] font-mono font-bold text-slate-950 shadow"
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          backgroundColor: act.color,
                        }}
                        title={`${act.phase}: Mo ${act.startMonth} → Mo ${act.endMonth} (${act.durationMonths} mo)`}
                      >
                        <span className="truncate">{act.phase}</span>
                        <span className="shrink-0 ml-1">{act.durationMonths}m</span>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Gate Milestones Track */}
              <div className="grid grid-cols-12 items-center gap-2 pt-1">
                <div className="col-span-4 text-[11px] font-mono font-bold text-emerald-400">
                  Stage-Gate Milestones
                </div>
                <div className="col-span-8 relative h-8 bg-slate-950/60 rounded border border-slate-800">
                  {report.milestones.map((m) => (
                    <div
                      key={m.id}
                      className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group cursor-help"
                      style={{ left: `${(m.month / maxMonths) * 100}%` }}
                      title={`${m.code} (Mo ${m.month}): ${m.gateCriteria}`}
                    >
                      <div
                        className="w-3 h-3 rotate-45 border border-white/70 shadow"
                        style={{ backgroundColor: m.color }}
                      />
                      <span className="text-[8px] font-mono font-bold mt-0.5 whitespace-nowrap" style={{ color: m.color }}>
                        {m.code}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Critical Long-Lead Equipment Procurement Triggers */}
          <div className="rounded-xl border border-amber-900/50 bg-slate-900/75 p-4 space-y-2.5">
            <div className="text-xs font-bold font-mono uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5" /> Critical-Path Long-Lead Equipment (LLI) Procurement Schedule ({model.plantCode})
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              {report.longLeadItems.map((lli) => (
                <div key={lli.tag} className="rounded-lg bg-slate-950 border border-slate-800 p-3 space-y-1">
                  <div className="flex items-center justify-between font-mono">
                    <span className="font-bold text-cyan-300">{lli.tag}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">
                      {lli.leadMonths} mo lead
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-200 font-medium">{lli.item}</div>
                  <div className="text-[10px] font-mono text-slate-500">PO Trigger: {lli.poTrigger}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 2: 8-DISCIPLINE ENGINEERING MAN-HOURS ================= */}
      {activeTab === 'HOURS' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-x-auto">
            <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-100">
                Home-Office Engineering Hours by Discipline &amp; EPC Stage — {model.plantCode}
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                Engine: EPCScheduleEngine2 · Rate: ${blendedRate}/hr · {report.hazAreaClass} ({report.hazAreaMultiplier.toFixed(2)}×)
              </span>
            </div>
            <table className="w-full text-xs text-left font-mono">
              <thead className="bg-slate-950/70 text-slate-400 text-[10px] uppercase border-b border-slate-800">
                <tr>
                  <th className="px-3 py-2.5">Discipline</th>
                  <th className="px-3 py-2.5 text-right text-sky-300">FEL-2 (hrs)</th>
                  <th className="px-3 py-2.5 text-right text-blue-300">FEL-3 / FEED (hrs)</th>
                  <th className="px-3 py-2.5 text-right text-purple-300">Detail Eng (hrs)</th>
                  <th className="px-3 py-2.5 text-right text-white">Total Hours</th>
                  <th className="px-3 py-2.5 text-right text-emerald-300">SuperChE Hrs</th>
                  <th className="px-3 py-2.5 text-right">% Share</th>
                  <th className="px-3 py-2.5 text-right">Peak FTE</th>
                  <th className="px-3 py-2.5 text-right text-amber-300">Cost ($k)</th>
                  <th className="px-3 py-2.5">Key Stage-Gate Deliverables</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {report.disciplines.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-800/50">
                    <td className="px-3 py-2.5 font-sans font-semibold text-slate-100">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                        <span>{d.discipline}</span>
                      </div>
                      <div className="text-[10px] font-mono text-cyan-400/80 pl-4 mt-0.5">{d.normDriverSummary}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right text-sky-200">{d.fel2_hrs.toLocaleString()}</td>
                    <td className="px-3 py-2.5 text-right text-blue-200">{d.fel3_hrs.toLocaleString()}</td>
                    <td className="px-3 py-2.5 text-right text-purple-200">{d.detail_hrs.toLocaleString()}</td>
                    <td className="px-3 py-2.5 text-right font-bold text-white">{d.total_hrs.toLocaleString()}</td>
                    <td className="px-3 py-2.5 text-right text-emerald-300">{d.superCheAssisted_hrs.toLocaleString()}</td>
                    <td className="px-3 py-2.5 text-right text-slate-300">{d.pctOfTotal}%</td>
                    <td className="px-3 py-2.5 text-right text-cyan-300">{d.peakFte}</td>
                    <td className="px-3 py-2.5 text-right text-amber-300">${d.cost_kUSD.toLocaleString()}</td>
                    <td className="px-3 py-2.5 font-sans text-[11px] text-slate-400 max-w-xs">{d.keyDeliverables}</td>
                  </tr>
                ))}
                <tr className="bg-slate-950 font-bold text-xs">
                  <td className="px-3 py-2.5 font-sans text-white">TOTAL HOME-OFFICE ENGINEERING</td>
                  <td className="px-3 py-2.5 text-right text-sky-300">{report.stages[0].totalHours.toLocaleString()}</td>
                  <td className="px-3 py-2.5 text-right text-blue-300">{report.stages[1].totalHours.toLocaleString()}</td>
                  <td className="px-3 py-2.5 text-right text-purple-300">{report.stages[2].totalHours.toLocaleString()}</td>
                  <td className="px-3 py-2.5 text-right text-white">{report.totalEngineeringHours.toLocaleString()}</td>
                  <td className="px-3 py-2.5 text-right text-emerald-400">{report.superCheAssistedHours.toLocaleString()}</td>
                  <td className="px-3 py-2.5 text-right text-slate-200">100.0%</td>
                  <td className="px-3 py-2.5 text-right text-cyan-300">{report.peakEngineeringFte}</td>
                  <td className="px-3 py-2.5 text-right text-amber-300">
                    ${Math.round(report.totalEngineeringCost_MUSD * 1000).toLocaleString()}
                  </td>
                  <td className="px-3 py-2.5 font-sans text-[11px] text-emerald-300">
                    {report.engCostPctOfTic}% of TIC · SuperChE saves {report.hoursSavedPct}% home-office hrs
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Stacked Bar Visual */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-2.5">
            <div className="text-xs font-bold font-mono uppercase tracking-wider text-slate-300">
              Discipline Share of Engineering Hours (FEL-2 · FEL-3 / FEED · Detail Eng)
            </div>
            <div className="space-y-2">
              {report.disciplines.map((d) => {
                const maxDisc = Math.max(...report.disciplines.map((x) => x.total_hrs));
                const scaleW = (d.total_hrs / Math.max(1, maxDisc)) * 100;
                const f2p = (d.fel2_hrs / d.total_hrs) * scaleW;
                const f3p = (d.fel3_hrs / d.total_hrs) * scaleW;
                const dtp = (d.detail_hrs / d.total_hrs) * scaleW;
                return (
                  <div key={d.id} className="grid grid-cols-12 items-center gap-2 text-xs">
                    <div className="col-span-3 text-slate-300 truncate">{d.discipline}</div>
                    <div className="col-span-7 h-5 bg-slate-950 rounded overflow-hidden flex border border-slate-800">
                      <div style={{ width: `${f2p}%` }} className="bg-sky-400" title={`FEL-2: ${d.fel2_hrs} hrs`} />
                      <div style={{ width: `${f3p}%` }} className="bg-blue-500" title={`FEL-3: ${d.fel3_hrs} hrs`} />
                      <div style={{ width: `${dtp}%` }} className="bg-purple-500" title={`Detail: ${d.detail_hrs} hrs`} />
                    </div>
                    <div className="col-span-2 text-right font-mono text-[11px] text-slate-200">
                      {d.total_hrs.toLocaleString()} hrs ({d.pctOfTotal}%)
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-4 text-[10px] font-mono text-slate-400 pt-1">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-sky-400 rounded-sm" /> FEL-2 (Select)</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-blue-500 rounded-sm" /> FEL-3 / FEED (Define)</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-purple-500 rounded-sm" /> Detail Engineering (Execute / EPC)</span>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 3: EQUIPMENT, SIL INSTRUMENT, PIPING & PACKAGE NORMS ================= */}
      {activeTab === 'NORMS' && (
        <div className="space-y-5">
          {/* Bottom-Up Norm Roll-Up Strip */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 font-mono">
            {[
              { label: 'Equipment Norms', val: report.equipNormTotal_hrs, sub: `${report.equipmentNorms.length} tagged units`, accent: 'border-amber-500/40 text-amber-300' },
              { label: 'Piping NPS Norms', val: report.pipingNormTotal_hrs, sub: `${report.pipingNorms.reduce((s, r) => s + r.lineCount, 0)} process lines`, accent: 'border-cyan-500/40 text-cyan-300' },
              { label: 'SIL Instrument Norms', val: report.instrumentNormTotal_hrs, sub: `${report.instrumentNorms.reduce((s, r) => s + r.count, 0)} loops/PSVs`, accent: 'border-purple-500/40 text-purple-300' },
              { label: 'Electrical & HazArea', val: report.electricalNormTotal_hrs, sub: `${report.hazAreaMultiplier.toFixed(2)}× area mult`, accent: 'border-yellow-500/40 text-yellow-300' },
              { label: 'Pkg & Tie-Point Coord', val: report.packageInterfaceTotal_hrs, sub: `${report.packageNorms.length} sub-packages`, accent: 'border-emerald-500/40 text-emerald-300' },
            ].map((c) => (
              <div key={c.label} className={`rounded-xl border ${c.accent.split(' ')[0]} bg-slate-900/85 p-3`}>
                <div className="text-[10px] uppercase text-slate-400">{c.label}</div>
                <div className={`text-xl font-extrabold mt-0.5 ${c.accent.split(' ')[1]}`}>
                  {c.val.toLocaleString()} <span className="text-[10px] font-normal text-slate-400">hrs</span>
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">{c.sub}</div>
              </div>
            ))}
          </div>

          {/* Table 1: Equipment-Type, Size-Tier & Metallurgy Norm Audit */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-x-auto">
            <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                <Table2 className="w-4 h-4 text-amber-400" />
                1. Equipment-Type, Size-Tier &amp; Metallurgy Norm Schedule ({report.equipmentNorms.length} Tagged Units)
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                Formula: Base Norm × Size-Tier (0.80–1.55×) × Metallurgy &amp; Design-Envelope Mult
              </span>
            </div>
            <table className="w-full text-xs text-left font-mono">
              <thead className="bg-slate-950/70 text-slate-400 text-[10px] uppercase border-b border-slate-800">
                <tr>
                  <th className="px-2.5 py-2">Tag</th>
                  <th className="px-2.5 py-2">Equipment / Norm Category</th>
                  <th className="px-2.5 py-2">Pkg</th>
                  <th className="px-2.5 py-2 text-right">Base Hrs</th>
                  <th className="px-2.5 py-2">Size Tier &amp; Metric</th>
                  <th className="px-2.5 py-2">Metallurgy &amp; Envelope</th>
                  <th className="px-2.5 py-2 text-right text-sky-300">FEL-2</th>
                  <th className="px-2.5 py-2 text-right text-blue-300">FEED</th>
                  <th className="px-2.5 py-2 text-right text-purple-300">Detail</th>
                  <th className="px-2.5 py-2 text-right text-white">Total Hrs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {report.equipmentNorms.map((eq) => {
                  const tierColor =
                    eq.sizeTier === 'XL'
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                      : eq.sizeTier === 'L'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : eq.sizeTier === 'M'
                      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                      : 'bg-slate-700/50 text-slate-300 border-slate-600';
                  return (
                    <tr key={eq.tag} className="hover:bg-slate-800/45">
                      <td className="px-2.5 py-2 font-bold text-cyan-300 whitespace-nowrap">{eq.tag}</td>
                      <td className="px-2.5 py-2 font-sans">
                        <div className="text-slate-100 font-medium">{eq.name}</div>
                        <div className="text-[10px] font-mono text-amber-300/80">{eq.normCategory}</div>
                      </td>
                      <td className="px-2.5 py-2 text-[10px] text-slate-400">{eq.subPackage}</td>
                      <td className="px-2.5 py-2 text-right text-slate-300">{eq.baseNorm_hrs}</td>
                      <td className="px-2.5 py-2">
                        <span className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded border mr-1.5 ${tierColor}`}>
                          {eq.sizeTier} ({eq.sizeMult.toFixed(2)}×)
                        </span>
                        <span className="text-[10px] text-slate-400">{eq.sizeMetric}</span>
                      </td>
                      <td className="px-2.5 py-2">
                        <div className="text-[11px] text-emerald-300">
                          {eq.metallurgyClass} <span className="text-amber-300">({eq.metEnvMult.toFixed(2)}×)</span>
                        </div>
                        <div className="text-[10px] text-slate-500 truncate max-w-[220px]" title={`${eq.material} · ${eq.envFlags}`}>
                          {eq.envFlags}
                        </div>
                      </td>
                      <td className="px-2.5 py-2 text-right text-sky-200">{eq.fel2_hrs}</td>
                      <td className="px-2.5 py-2 text-right text-blue-200">{eq.fel3_hrs}</td>
                      <td className="px-2.5 py-2 text-right text-purple-200">{eq.detail_hrs}</td>
                      <td className="px-2.5 py-2 text-right font-bold text-white">{eq.totalEquip_hrs.toLocaleString()}</td>
                    </tr>
                  );
                })}
                <tr className="bg-slate-950 font-bold text-xs">
                  <td colSpan={3} className="px-2.5 py-2.5 font-sans text-white">
                    TOTAL EQUIPMENT-DRIVEN DIRECT ENGINEERING HOURS ({report.equipmentNorms.length} UNITS)
                  </td>
                  <td className="px-2.5 py-2.5 text-right text-slate-300">
                    {report.equipmentNorms.reduce((s, r) => s + r.baseNorm_hrs, 0).toLocaleString()}
                  </td>
                  <td colSpan={2} className="px-2.5 py-2.5 text-[10px] text-cyan-300">
                    Effective Avg Multiplier:{' '}
                    {(
                      report.equipNormTotal_hrs /
                      Math.max(1, report.equipmentNorms.reduce((s, r) => s + r.baseNorm_hrs, 0))
                    ).toFixed(2)}×
                  </td>
                  <td className="px-2.5 py-2.5 text-right text-sky-300">
                    {report.equipmentNorms.reduce((s, r) => s + r.fel2_hrs, 0).toLocaleString()}
                  </td>
                  <td className="px-2.5 py-2.5 text-right text-blue-300">
                    {report.equipmentNorms.reduce((s, r) => s + r.fel3_hrs, 0).toLocaleString()}
                  </td>
                  <td className="px-2.5 py-2.5 text-right text-purple-300">
                    {report.equipmentNorms.reduce((s, r) => s + r.detail_hrs, 0).toLocaleString()}
                  </td>
                  <td className="px-2.5 py-2.5 text-right text-amber-300">
                    {report.equipNormTotal_hrs.toLocaleString()}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Table 2: SIL- & Category-Weighted Instrument Norms */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-x-auto">
            <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-purple-400" />
                2. SIL- &amp; Category-Weighted Instrumentation, Control Valve &amp; PSV Norm Table
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                Direct I&amp;C / SIS / Relief Loop Hours Rolled Up from Live Instrument Index + API 520 Register
              </span>
            </div>
            <table className="w-full text-xs text-left font-mono">
              <thead className="bg-slate-950/70 text-slate-400 text-[10px] uppercase border-b border-slate-800">
                <tr>
                  <th className="px-3 py-2">Instrument / Safety Category</th>
                  <th className="px-3 py-2">SIL / Class</th>
                  <th className="px-3 py-2 text-right">Count</th>
                  <th className="px-3 py-2 text-right">Unit Norm (hrs)</th>
                  <th className="px-3 py-2 text-right text-sky-300">FEL-2</th>
                  <th className="px-3 py-2 text-right text-blue-300">FEED</th>
                  <th className="px-3 py-2 text-right text-purple-300">Detail</th>
                  <th className="px-3 py-2 text-right text-white">Total Hrs</th>
                  <th className="px-3 py-2">Engineering Scope Included</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {report.instrumentNorms.map((row) => {
                  const silBadge =
                    row.silClass.includes('SIL-2')
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                      : row.silClass.includes('SIL-1') || row.silClass.includes('API')
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-slate-700/60 text-slate-300 border-slate-600';
                  return (
                    <tr key={row.category} className="hover:bg-slate-800/45">
                      <td className="px-3 py-2 font-sans font-semibold text-slate-100">{row.category}</td>
                      <td className="px-3 py-2">
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${silBadge}`}>
                          {row.silClass}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right text-cyan-300 font-bold">{row.count}</td>
                      <td className="px-3 py-2 text-right text-slate-300">{row.unitNorm_hrs}</td>
                      <td className="px-3 py-2 text-right text-sky-200">{row.fel2_hrs}</td>
                      <td className="px-3 py-2 text-right text-blue-200">{row.fel3_hrs}</td>
                      <td className="px-3 py-2 text-right text-purple-200">{row.detail_hrs}</td>
                      <td className="px-3 py-2 text-right font-bold text-white">{row.total_hrs.toLocaleString()}</td>
                      <td className="px-3 py-2 font-sans text-[11px] text-slate-400">{row.scopeNote}</td>
                    </tr>
                  );
                })}
                <tr className="bg-slate-950 font-bold">
                  <td colSpan={2} className="px-3 py-2.5 font-sans text-white">TOTAL INSTRUMENT &amp; SIL LOOP HOURS</td>
                  <td className="px-3 py-2.5 text-right text-cyan-300">
                    {report.instrumentNorms.reduce((s, r) => s + r.count, 0)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-400">
                    {Math.round(
                      report.instrumentNormTotal_hrs /
                        Math.max(1, report.instrumentNorms.reduce((s, r) => s + r.count, 0))
                    )}{' '}
                    avg
                  </td>
                  <td className="px-3 py-2.5 text-right text-sky-300">
                    {report.instrumentNorms.reduce((s, r) => s + r.fel2_hrs, 0).toLocaleString()}
                  </td>
                  <td className="px-3 py-2.5 text-right text-blue-300">
                    {report.instrumentNorms.reduce((s, r) => s + r.fel3_hrs, 0).toLocaleString()}
                  </td>
                  <td className="px-3 py-2.5 text-right text-purple-300">
                    {report.instrumentNorms.reduce((s, r) => s + r.detail_hrs, 0).toLocaleString()}
                  </td>
                  <td className="px-3 py-2.5 text-right text-purple-300">
                    {report.instrumentNormTotal_hrs.toLocaleString()}
                  </td>
                  <td className="px-3 py-2.5 font-sans text-[11px] text-slate-400">
                    + DCS/SIS architecture &amp; FAT integration in I&amp;C discipline
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Tables 3 & 4 Side-by-Side: Piping NPS Tiers & Sub-Package Interface Norms */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-x-auto">
              <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 text-xs font-bold text-slate-100">
                3. Piping NPS-Tier, Spec &amp; Stress Norm Summary
              </div>
              <table className="w-full text-xs text-left font-mono">
                <thead className="bg-slate-950/70 text-slate-400 text-[10px] uppercase border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2">NPS Size Tier</th>
                    <th className="px-3 py-2 text-right">Lines</th>
                    <th className="px-3 py-2 text-right">3D Len (m)</th>
                    <th className="px-3 py-2 text-right">Avg NPS</th>
                    <th className="px-3 py-2 text-right">Base/Line</th>
                    <th className="px-3 py-2 text-right text-cyan-300">Total Hrs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {report.pipingNorms.map((p) => (
                    <tr key={p.tierLabel} className="hover:bg-slate-800/45">
                      <td className="px-3 py-2 font-sans text-slate-200">{p.tierLabel}</td>
                      <td className="px-3 py-2 text-right text-slate-300">{p.lineCount}</td>
                      <td className="px-3 py-2 text-right text-slate-300">{p.totalLength_m.toLocaleString()}</td>
                      <td className="px-3 py-2 text-right text-amber-300">{p.avgNps_in}&quot;</td>
                      <td className="px-3 py-2 text-right text-slate-400">{p.baseLineNorm_hrs} h</td>
                      <td className="px-3 py-2 text-right font-bold text-cyan-300">{p.total_hrs.toLocaleString()}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-950 font-bold">
                    <td className="px-3 py-2 font-sans text-white">TOTAL PIPING LINE NORMS</td>
                    <td className="px-3 py-2 text-right text-white">{report.pipingNorms.reduce((s, r) => s + r.lineCount, 0)}</td>
                    <td className="px-3 py-2 text-right text-white">
                      {Math.round(report.pipingNorms.reduce((s, r) => s + r.totalLength_m, 0)).toLocaleString()}
                    </td>
                    <td className="px-3 py-2 text-right text-slate-500">—</td>
                    <td className="px-3 py-2 text-right text-slate-500">—</td>
                    <td className="px-3 py-2 text-right text-cyan-300">{report.pipingNormTotal_hrs.toLocaleString()}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-x-auto">
              <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 text-xs font-bold text-slate-100">
                4. Sub-Package Modularization &amp; Tie-Point Interface Norms
              </div>
              <table className="w-full text-xs text-left font-mono">
                <thead className="bg-slate-950/70 text-slate-400 text-[10px] uppercase border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2">Sub-Package</th>
                    <th className="px-3 py-2 text-right">Equip</th>
                    <th className="px-3 py-2 text-right">Tie-Pts</th>
                    <th className="px-3 py-2 text-right">Equip Hrs</th>
                    <th className="px-3 py-2 text-right text-emerald-300">Coord Hrs</th>
                    <th className="px-3 py-2 text-right text-white">Direct Hrs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {report.packageNorms.map((pk) => (
                    <tr key={pk.pkgId} className="hover:bg-slate-800/45">
                      <td className="px-3 py-2 font-sans text-slate-200">
                        <span className="font-mono text-[10px] text-cyan-400 mr-1.5">{pk.pkgId}</span>
                        {pk.shortName}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-300">{pk.equipCount}</td>
                      <td className="px-3 py-2 text-right text-amber-300">{pk.tiePointCount}</td>
                      <td className="px-3 py-2 text-right text-slate-300">{pk.equipNorm_hrs.toLocaleString()}</td>
                      <td className="px-3 py-2 text-right text-emerald-300">{pk.pkgCoord_hrs.toLocaleString()}</td>
                      <td className="px-3 py-2 text-right font-bold text-white">{pk.totalPkgDirect_hrs.toLocaleString()}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-950 font-bold">
                    <td className="px-3 py-2 font-sans text-white">TOTAL ({report.packageNorms.length} PACKAGES)</td>
                    <td className="px-3 py-2 text-right text-white">{report.packageNorms.reduce((s, r) => s + r.equipCount, 0)}</td>
                    <td className="px-3 py-2 text-right text-amber-300">{report.packageNorms.reduce((s, r) => s + r.tiePointCount, 0)}</td>
                    <td className="px-3 py-2 text-right text-slate-300">{report.equipNormTotal_hrs.toLocaleString()}</td>
                    <td className="px-3 py-2 text-right text-emerald-300">{report.packageInterfaceTotal_hrs.toLocaleString()}</td>
                    <td className="px-3 py-2 text-right text-white">
                      {(report.equipNormTotal_hrs + report.packageInterfaceTotal_hrs).toLocaleString()}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 4: STAGE-GATE GUIDELINE MATRIX ================= */}
      {activeTab === 'GUIDELINE' && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-x-auto">
          <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              Stage-Gate Engineering Guideline Matrix — Mapped to Live {model.plantCode} Plant Scope
            </span>
            <span className="text-[11px] font-mono text-cyan-300">
              FEL-2 ({report.fel2Months} mo) · FEL-3 ({report.fel3Months} mo) · Detail ({report.detailEngMonths} mo)
            </span>
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-950/70 text-slate-300 font-mono text-[10px] uppercase border-b border-slate-800">
              <tr>
                <th className="px-3.5 py-2.5 w-36">Attribute</th>
                <th className="px-3.5 py-2.5 text-sky-300">FEL-2 (Select / Preliminary Design)</th>
                <th className="px-3.5 py-2.5 text-blue-300">FEL-3 / FEED (Define / Basic Engineering)</th>
                <th className="px-3.5 py-2.5 text-purple-300">Detail Engineering (Execute / EPC)</th>
                <th className="px-3.5 py-2.5 text-emerald-300">Live {model.plantCode} SSOT Scope</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {report.guidelineMatrix.map((row) => (
                <tr key={row.attribute} className="hover:bg-slate-800/40 align-top">
                  <td className="px-3.5 py-3 font-bold text-slate-100">{row.attribute}</td>
                  <td className="px-3.5 py-3 text-slate-300 leading-relaxed">{row.fel2}</td>
                  <td className="px-3.5 py-3 text-slate-300 leading-relaxed">{row.fel3}</td>
                  <td className="px-3.5 py-3 text-slate-300 leading-relaxed">{row.detail}</td>
                  <td className="px-3.5 py-3 font-mono text-[11px] text-emerald-300 leading-relaxed">{row.plantLiveScope}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ================= TAB 4: ALL 4 SUPERCHE PLANTS BENCHMARK ================= */}
      {activeTab === 'COMPARE' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-x-auto">
            <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-100">
                Cross-Plant EPC Schedule &amp; Engineering Hours Matrix — All 4 SuperChE Plants
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                Click any plant row to switch active workspace
              </span>
            </div>
            <table className="w-full text-xs text-left font-mono">
              <thead className="bg-slate-950/70 text-slate-400 text-[10px] uppercase border-b border-slate-800">
                <tr>
                  <th className="px-3 py-2.5">SuperChE Plant</th>
                  <th className="px-3 py-2.5">Nominal Basis</th>
                  <th className="px-3 py-2.5 text-right">FEL-2 (mo / hrs)</th>
                  <th className="px-3 py-2.5 text-right">FEL-3 / FEED (mo / hrs)</th>
                  <th className="px-3 py-2.5 text-right">Detail Eng (mo / hrs)</th>
                  <th className="px-3 py-2.5 text-right text-white">Total Eng. Hrs</th>
                  <th className="px-3 py-2.5 text-right text-emerald-300">SuperChE Hrs</th>
                  <th className="px-3 py-2.5 text-right text-cyan-300">Startup (mo)</th>
                  <th className="px-3 py-2.5 text-right text-amber-300">Eng Cost ($M)</th>
                  <th className="px-3 py-2.5 text-right">Peak FTE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {allPlantReports.map((pr) => {
                  const isCur = pr.plantId === model.plantId;
                  return (
                    <tr
                      key={pr.plantId}
                      onClick={() => onSwitchPlant?.(pr.plantId)}
                      className={`cursor-pointer transition-colors ${
                        isCur ? 'bg-blue-950/40' : 'hover:bg-slate-800/50'
                      }`}
                    >
                      <td className="px-3 py-2.5 font-bold text-cyan-300">
                        {pr.plantCode} {isCur && <span className="text-[9px] text-emerald-400 ml-1">● ACTIVE</span>}
                      </td>
                      <td className="px-3 py-2.5 font-sans text-slate-300 text-[11px]">{pr.scaleSummary}</td>
                      <td className="px-3 py-2.5 text-right text-sky-200">
                        {pr.fel2Months}m / {pr.stages[0].totalHours.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right text-blue-200">
                        {pr.fel3Months}m / {pr.stages[1].totalHours.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right text-purple-200">
                        {pr.detailEngMonths}m / {pr.stages[2].totalHours.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-white">
                        {pr.totalEngineeringHours.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right text-emerald-300">
                        {pr.superCheAssistedHours.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-cyan-300">
                        {pr.totalDurationToStartupMonths} mo
                      </td>
                      <td className="px-3 py-2.5 text-right text-amber-300">
                        ${pr.totalEngineeringCost_MUSD}M ({pr.engCostPctOfTic}%)
                      </td>
                      <td className="px-3 py-2.5 text-right text-purple-300">{pr.peakEngineeringFte}</td>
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
