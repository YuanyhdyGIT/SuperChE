import React, { useState } from 'react';
import {
  DEFAULT_TEA_LCA_BASIS_CO2,
  DEFAULT_TEA_LCA_BASIS_DAC,
  DEFAULT_TEA_LCA_BASIS_NANOCU,
  DEFAULT_TEA_LCA_BASIS_SAF,
  exportTeaLcaCSV,
  TeaLcaBasis,
  TeaLcaResult,
} from '../engine/teaLcaEngine';
import { SolvedPlantModel } from '../engine/types';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  DollarSign,
  Download,
  Leaf,
  RotateCcw,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';

interface TeaLcaViewProps {
  model: SolvedPlantModel;
  teaBasis: TeaLcaBasis;
  result: TeaLcaResult;
  onChangeTeaBasis: (patch: Partial<TeaLcaBasis>) => void;
  onResetTeaBasis: () => void;
}

interface NumFieldProps {
  label: string;
  value: number;
  unit: string;
  step?: number;
  min?: number;
  max?: number;
  onChange: (v: number) => void;
}

const NumField: React.FC<NumFieldProps> = ({
  label,
  value,
  unit,
  step = 1,
  min = -500,
  max = 10000,
  onChange,
}) => {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="text-slate-300 truncate" title={label}>
        {label}
      </span>
      <div className="flex items-center gap-1 shrink-0">
        <input
          type="number"
          step={step}
          min={min}
          max={max}
          value={draft !== null ? draft : value}
          onChange={(e) => {
            const raw = e.target.value;
            setDraft(raw);
            const p = parseFloat(raw);
            if (!Number.isNaN(p) && Number.isFinite(p)) {
              onChange(Math.max(min, Math.min(max, p)));
            }
          }}
          onBlur={() => setDraft(null)}
          className="w-20 text-right font-mono font-bold text-xs px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-cyan-300 focus:outline-none focus:border-cyan-400"
        />
        <span className="text-[10px] font-mono text-slate-500 w-16 truncate">{unit}</span>
      </div>
    </div>
  );
};

export const TeaLcaView: React.FC<TeaLcaViewProps> = ({
  model,
  teaBasis,
  result,
  onChangeTeaBasis,
  onResetTeaBasis,
}) => {
  const isSaf = model.plantId === 'BIOGAS_SAF';
  const isDac = model.plantId === 'DAC_TSA';
  const isNanoCu = model.plantId === 'NANO_CU';
  const [showAssumptions, setShowAssumptions] = useState(true);

  // Positive cost items for stacked bar percentages
  const posCosts = result.costBreakdown.filter((c) => !c.isCredit && c.unitCost > 0);
  const totalPosUnit = Math.max(0.001, posCosts.reduce((a, c) => a + c.unitCost, 0));

  // Sensitivity tornado scale
  const maxSwing = Math.max(
    0.01,
    ...result.sensitivity.map((s) =>
      Math.max(Math.abs(s.highMetric - s.baseMetric), Math.abs(s.lowMetric - s.baseMetric))
    )
  );

  // Cash flow SVG coordinates
  const cfPoints = result.cashFlows;
  const maxYr = Math.max(1, cfPoints[cfPoints.length - 1]?.year ?? 20);
  const allVals = cfPoints.flatMap((p) => [p.cumCashFlow_MUSD, p.cumDiscounted_MUSD, 0]);
  const minVal = Math.min(...allVals);
  const maxVal = Math.max(...allVals);
  const valSpan = Math.max(1, maxVal - minVal);
  const svgW = 540;
  const svgH = 195;
  const padL = 52;
  const padR = 18;
  const padT = 16;
  const padB = 28;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const xOf = (yr: number) => padL + (yr / maxYr) * plotW;
  const yOf = (val: number) => padT + ((maxVal - val) / valSpan) * plotH;
  const zeroY = yOf(0);

  const undiscPath = cfPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.year).toFixed(1)} ${yOf(p.cumCashFlow_MUSD).toFixed(1)}`)
    .join(' ');
  const discPath = cfPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.year).toFixed(1)} ${yOf(p.cumDiscounted_MUSD).toFixed(1)}`)
    .join(' ');

  return (
    <div className="w-full h-full overflow-y-auto bg-[#080d1a] p-5 space-y-5">
      {/* ================= HEADER & SCENARIO PRESETS ================= */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-emerald-400" />
            Techno-Economic Analysis (TEA) &amp; Life Cycle Assessment (LCA) — {model.plantCode}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Live coupling to SuperChE Design Basis ({model.feedLabel}) &amp; AACE Class 3 CAPEX.
            Primary TEA metrics:{' '}
            <span className="text-emerald-300 font-mono font-semibold">
              {isNanoCu ? '$/kg & $/g Cu NP (vs. $1,000/g Ag/Au)' : isSaf ? '$/gal Jet-A1 SAF (MFSP)' : isDac ? '$/tCO₂ Removed (LCOD)' : '$/tCO₂ Captured & Avoided (LCOC)'}
            </span>{' '}
            + full cradle-to-gate / well-to-wake carbon accounting.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isNanoCu ? (
            <>
              <button
                onClick={() =>
                  onChangeTeaBasis({
                    ...DEFAULT_TEA_LCA_BASIS_NANOCU,
                    nanoCuSellingPrice_USD_kg: 350,
                    nabh4Price_USD_kg: 48,
                  })
                }
                className="px-2.5 py-1 rounded text-[11px] font-mono bg-orange-600/20 hover:bg-orange-600/30 border border-orange-500/40 text-orange-300"
              >
                Lead-Free Solder ($350/kg)
              </button>
              <button
                onClick={() =>
                  onChangeTeaBasis({
                    ...DEFAULT_TEA_LCA_BASIS_NANOCU,
                    nanoCuSellingPrice_USD_kg: 550,
                    nabh4Price_USD_kg: 48,
                  })
                }
                className="px-2.5 py-1 rounded text-[11px] font-mono bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300"
              >
                Conductive Inkjet ($550/kg)
              </button>
              <button
                onClick={() =>
                  onChangeTeaBasis({
                    ...DEFAULT_TEA_LCA_BASIS_NANOCU,
                    nanoCuSellingPrice_USD_kg: 260,
                    nabh4Price_USD_kg: 36,
                    electricityPrice_USD_MWh: 50,
                    gridCI_gCO2e_kWh: 40,
                  })
                }
                className="px-2.5 py-1 rounded text-[11px] font-mono bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/40 text-cyan-300"
              >
                EV Busbar Scale (Bulk NaBH₄)
              </button>
            </>
          ) : isDac ? (
            <>
              <button
                onClick={() =>
                  onChangeTeaBasis({
                    ...DEFAULT_TEA_LCA_BASIS_DAC,
                    credit45Q_USD_tCO2: 180,
                    electricityPrice_USD_MWh: 45,
                    gridCI_gCO2e_kWh: 20,
                  })
                }
                className="px-2.5 py-1 rounded text-[11px] font-mono bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/40 text-sky-300"
              >
                Renewable PPA + 45Q ($180/t)
              </button>
              <button
                onClick={() =>
                  onChangeTeaBasis({
                    ...DEFAULT_TEA_LCA_BASIS_DAC,
                    credit45Q_USD_tCO2: 450,
                    electricityPrice_USD_MWh: 40,
                    gridCI_gCO2e_kWh: 15,
                  })
                }
                className="px-2.5 py-1 rounded text-[11px] font-mono bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300"
              >
                Voluntary CDR ($450/t)
              </button>
              <button
                onClick={() =>
                  onChangeTeaBasis({
                    electricityPrice_USD_MWh: 75,
                    gridCI_gCO2e_kWh: 380,
                    credit45Q_USD_tCO2: 180,
                  })
                }
                className="px-2.5 py-1 rounded text-[11px] font-mono bg-amber-600/15 hover:bg-amber-600/25 border border-amber-500/40 text-amber-300"
              >
                US Grid Stress Test
              </button>
            </>
          ) : isSaf ? (
            <>
              <button
                onClick={() =>
                  onChangeTeaBasis({
                    ...DEFAULT_TEA_LCA_BASIS_SAF,
                    biogasPrice_USD_MMBtu: 7.0,
                    electricityPrice_USD_MWh: 45,
                    gridCI_gCO2e_kWh: 25,
                    biogasFeedstockCI_gCO2e_MJ: 10.0,
                    safCredit45Z_USD_gal: 1.5,
                  })
                }
                className="px-2.5 py-1 rounded text-[11px] font-mono bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300"
              >
                Landfill + Wind PPA
              </button>
              <button
                onClick={() =>
                  onChangeTeaBasis({
                    biogasPrice_USD_MMBtu: 10.5,
                    electricityPrice_USD_MWh: 45,
                    gridCI_gCO2e_kWh: 20,
                    biogasFeedstockCI_gCO2e_MJ: -115.0,
                    safCredit45Z_USD_gal: 2.75,
                  })
                }
                className="px-2.5 py-1 rounded text-[11px] font-mono bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/40 text-cyan-300"
              >
                Dairy RNG (Neg-CI)
              </button>
              <button
                onClick={() =>
                  onChangeTeaBasis({
                    electricityPrice_USD_MWh: 70,
                    gridCI_gCO2e_kWh: 380,
                    biogasFeedstockCI_gCO2e_MJ: 14.0,
                    safCredit45Z_USD_gal: 0,
                  })
                }
                className="px-2.5 py-1 rounded text-[11px] font-mono bg-amber-600/15 hover:bg-amber-600/25 border border-amber-500/40 text-amber-300"
              >
                US Grid (No Credit)
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() =>
                  onChangeTeaBasis({
                    ...DEFAULT_TEA_LCA_BASIS_CO2,
                    credit45Q_USD_tCO2: 85,
                    electricityPrice_USD_MWh: 65,
                    gridCI_gCO2e_kWh: 350,
                  })
                }
                className="px-2.5 py-1 rounded text-[11px] font-mono bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300"
              >
                US Grid + 45Q ($85/t)
              </button>
              <button
                onClick={() =>
                  onChangeTeaBasis({
                    credit45Q_USD_tCO2: 85,
                    electricityPrice_USD_MWh: 42,
                    gridCI_gCO2e_kWh: 20,
                  })
                }
                className="px-2.5 py-1 rounded text-[11px] font-mono bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300"
              >
                Renewable PPA + 45Q
              </button>
              <button
                onClick={() =>
                  onChangeTeaBasis({
                    credit45Q_USD_tCO2: 0,
                    co2TransportStorage_USD_tCO2: 0,
                  })
                }
                className="px-2.5 py-1 rounded text-[11px] font-mono bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300"
              >
                Gate-Only (No 45Q)
              </button>
            </>
          )}

          <button
            onClick={() => setShowAssumptions((v) => !v)}
            className="px-2.5 py-1 rounded text-[11px] font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center gap-1"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-400" />
            {showAssumptions ? 'Hide Inputs' : 'Edit Inputs'}
          </button>
          <button
            onClick={onResetTeaBasis}
            className="px-2 py-1 rounded text-[11px] font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
          <button
            onClick={() => exportTeaLcaCSV(result, teaBasis)}
            className="px-2.5 py-1 rounded text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> Export TEA/LCA CSV
          </button>
        </div>
      </div>

      {/* ================= 4 EXECUTIVE HEADLINE KPI CARDS ================= */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* Card 1: Headline $/tCO2 or $/gal */}
        <div className="rounded-xl border border-emerald-500/40 bg-gradient-to-br from-emerald-950/40 via-slate-900 to-slate-900 p-4 space-y-1.5 shadow-lg">
          <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold flex items-center justify-between">
            <span>{result.primaryMetricLabel}</span>
            <DollarSign className="w-3.5 h-3.5" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-mono font-extrabold text-white">
              ${result.primaryMetricGross.toFixed(2)}
            </span>
            <span className="text-xs font-mono text-emerald-300 font-bold">
              {result.primaryMetricUnit}
            </span>
          </div>
          <div className="text-[11px] font-mono text-slate-300">
            MSP @ 10% IRR (after-tax):{' '}
            <span className="text-cyan-300 font-bold">
              ${result.mspAt10PctIRR_Gross.toFixed(2)}
            </span>{' '}
            <span className="text-slate-500">
              (Net: ${result.mspAt10PctIRR_Net.toFixed(2)})
            </span>
          </div>
          <div className="text-[11px] font-mono text-slate-300">
            Net @ WACC (after credits):{' '}
            <span className={result.primaryMetricNet <= (isNanoCu ? (teaBasis.nanoCuSellingPrice_USD_kg ?? 350) : isSaf ? teaBasis.safMarketPrice_USD_gal : 0) ? 'text-emerald-400 font-bold' : 'text-amber-300 font-bold'}>
              ${result.primaryMetricNet.toFixed(2)} {result.primaryMetricUnit}
            </span>
          </div>
          <div className="text-[10px] text-slate-400 font-mono truncate" title={result.secondaryMetricValue}>
            {result.secondaryMetricValue}
          </div>
        </div>

        {/* Card 2: NPV / IRR / Payback / TIC */}
        <div className="rounded-xl border border-blue-500/35 bg-slate-900/90 p-4 space-y-1.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-blue-400 font-bold flex items-center justify-between">
            <span>Project Profitability ({teaBasis.projectLifetime_yr} yr)</span>
            <TrendingUp className="w-3.5 h-3.5" />
          </div>
          <div className="flex items-baseline gap-2">
            <span
              className={`text-2xl font-mono font-extrabold ${
                result.npv_MUSD >= 0 ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {result.npv_MUSD >= 0 ? '+' : '-'}${Math.abs(result.npv_MUSD).toFixed(1)}M
            </span>
            <span className="text-xs font-mono text-slate-400">NPV @{teaBasis.discountRate_pct}%</span>
          </div>
          <div className="grid grid-cols-3 gap-1 pt-1 text-[11px] font-mono">
            <div>
              <div className="text-[9px] text-slate-500">IRR</div>
              <div className="font-bold text-cyan-300">
                {result.irr_pct !== null ? `${result.irr_pct}%` : 'Neg.'}
              </div>
            </div>
            <div>
              <div className="text-[9px] text-slate-500">Payback</div>
              <div className="font-bold text-slate-200">
                {result.simplePayback_yr !== null ? `${result.simplePayback_yr} yr` : '>Life'}
              </div>
            </div>
            <div>
              <div className="text-[9px] text-slate-500">TIC CAPEX</div>
              <div className="font-bold text-amber-300">${result.effectiveCapex_MUSD}M</div>
            </div>
          </div>
        </div>

        {/* Card 3: LCA Carbon Intensity & Compliance */}
        <div
          className={`rounded-xl border p-4 space-y-1.5 ${
            result.compliancePass
              ? 'border-teal-500/40 bg-teal-950/20'
              : 'border-amber-500/40 bg-amber-950/20'
          }`}
        >
          <div className="text-[10px] font-mono uppercase tracking-wider text-teal-400 font-bold flex items-center justify-between">
            <span>{result.lcaMetricLabel}</span>
            <Leaf className="w-3.5 h-3.5" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-mono font-extrabold text-white">
              {result.lcaMetricValue}
            </span>
            <span className="text-xs font-mono text-teal-300">{result.lcaMetricUnit}</span>
          </div>
          <div className="text-[11px] font-mono text-slate-300">
            {isNanoCu ? 'GHG Cut vs Ag Nanopaste (195): ' : isSaf ? 'GHG Cut vs Fossil Jet (89.0): ' : 'Net Capture Efficiency: '}
            <span className="text-emerald-300 font-bold">{result.ghgReduction_pct}%</span>
          </div>
          <div className="flex items-center gap-1 text-[10px] font-medium">
            {result.compliancePass ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            )}
            <span className={result.compliancePass ? 'text-emerald-300' : 'text-amber-300'}>
              {result.complianceBadge}
            </span>
          </div>
        </div>

        {/* Card 4: Annual Climate Impact & Production */}
        <div className="rounded-xl border border-purple-500/35 bg-slate-900/90 p-4 space-y-1.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-purple-400 font-bold flex items-center justify-between">
            <span>Annual Output &amp; Carbon Abatement</span>
            <BarChart3 className="w-3.5 h-3.5" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-mono font-extrabold text-purple-200">
              {result.annualNetAbatement_ktCO2e}
            </span>
            <span className="text-xs font-mono text-purple-300">ktCO₂e/yr abated</span>
          </div>
          <div className="text-[11px] font-mono text-slate-300 truncate" title={result.annualPrimaryOutputLabel}>
            Output: <strong className="text-slate-100">{result.annualPrimaryOutputLabel}</strong>
          </div>
          <div className="text-[10px] font-mono text-slate-400 truncate" title={result.annualCoProductText}>
            Abatement: <strong className="text-cyan-300">${result.abatementCost_USD_tCO2e}/tCO₂e</strong> · {result.annualCoProductText}
          </div>
        </div>
      </div>

      {/* ================= EDITABLE TEA & LCA ASSUMPTIONS ================= */}
      {showAssumptions && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Col 1: Financial Basis */}
          <div className="space-y-2">
            <div className="text-[10px] font-mono uppercase tracking-wider text-blue-400 font-bold border-b border-slate-800 pb-1">
              1. Financial &amp; Operating Basis
            </div>
            <NumField
              label="WACC / Discount Rate"
              value={teaBasis.discountRate_pct}
              unit="%"
              step={0.5}
              min={1}
              max={25}
              onChange={(v) => onChangeTeaBasis({ discountRate_pct: v })}
            />
            <NumField
              label="Project Lifetime"
              value={teaBasis.projectLifetime_yr}
              unit="years"
              step={1}
              min={5}
              max={40}
              onChange={(v) => onChangeTeaBasis({ projectLifetime_yr: v })}
            />
            <NumField
              label="Capacity Factor"
              value={teaBasis.capacityFactor_pct}
              unit="%"
              step={1}
              min={30}
              max={99}
              onChange={(v) => onChangeTeaBasis({ capacityFactor_pct: v })}
            />
            <NumField
              label="Fixed O&M (% TIC/yr)"
              value={teaBasis.fixedOmPctCapex}
              unit="% CAPEX"
              step={0.5}
              min={0.5}
              max={15}
              onChange={(v) => onChangeTeaBasis({ fixedOmPctCapex: v })}
            />
            <NumField
              label="Corporate Tax Rate"
              value={teaBasis.taxRate_pct}
              unit="%"
              step={1}
              min={0}
              max={45}
              onChange={(v) => onChangeTeaBasis({ taxRate_pct: v })}
            />
          </div>

          {/* Col 2: Energy, Feedstock & Pricing */}
          <div className="space-y-2">
            <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold border-b border-slate-800 pb-1">
              2. Utilities, Feedstock &amp; Credits
            </div>
            <NumField
              label="Electricity Price"
              value={teaBasis.electricityPrice_USD_MWh}
              unit="$/MWh"
              step={5}
              min={0}
              max={300}
              onChange={(v) => onChangeTeaBasis({ electricityPrice_USD_MWh: v })}
            />
            {isNanoCu ? (
              <>
                <NumField
                  label="Nano-Cu Selling Price (NPV)"
                  value={teaBasis.nanoCuSellingPrice_USD_kg ?? 350}
                  unit="$/kg"
                  step={10}
                  min={50}
                  max={5000}
                  onChange={(v) => onChangeTeaBasis({ nanoCuSellingPrice_USD_kg: v })}
                />
                <NumField
                  label="Anhydrous NaBH₄ Price"
                  value={teaBasis.nabh4Price_USD_kg ?? 48}
                  unit="$/kg"
                  step={2}
                  min={10}
                  max={250}
                  onChange={(v) => onChangeTeaBasis({ nabh4Price_USD_kg: v })}
                />
                <NumField
                  label="CuCl₂·2H₂O Precursor"
                  value={teaBasis.cucl2Price_USD_kg ?? 6.5}
                  unit="$/kg"
                  step={0.5}
                  min={1}
                  max={50}
                  onChange={(v) => onChangeTeaBasis({ cucl2Price_USD_kg: v })}
                />
                <NumField
                  label="Natural Gas (Aux Steam)"
                  value={teaBasis.naturalGasPrice_USD_MMBtu}
                  unit="$/MMBtu"
                  step={0.25}
                  min={0}
                  max={30}
                  onChange={(v) => onChangeTeaBasis({ naturalGasPrice_USD_MMBtu: v })}
                />
              </>
            ) : isSaf ? (
              <>
                <NumField
                  label="Biogas Feedstock Price"
                  value={teaBasis.biogasPrice_USD_MMBtu}
                  unit="$/MMBtu"
                  step={0.5}
                  min={0}
                  max={40}
                  onChange={(v) => onChangeTeaBasis({ biogasPrice_USD_MMBtu: v })}
                />
                <NumField
                  label="SAF Market Price (NPV)"
                  value={teaBasis.safMarketPrice_USD_gal}
                  unit="$/gal"
                  step={0.25}
                  min={1}
                  max={25}
                  onChange={(v) => onChangeTeaBasis({ safMarketPrice_USD_gal: v })}
                />
                <NumField
                  label="IRA 45Z / LCFS Credit"
                  value={teaBasis.safCredit45Z_USD_gal}
                  unit="$/gal"
                  step={0.1}
                  min={0}
                  max={10}
                  onChange={(v) => onChangeTeaBasis({ safCredit45Z_USD_gal: v })}
                />
                <NumField
                  label="Renewable Diesel Price"
                  value={teaBasis.dieselPrice_USD_gal}
                  unit="$/gal"
                  step={0.2}
                  min={0}
                  max={15}
                  onChange={(v) => onChangeTeaBasis({ dieselPrice_USD_gal: v })}
                />
              </>
            ) : (
              <>
                <NumField
                  label="Natural Gas (Boiler)"
                  value={teaBasis.naturalGasPrice_USD_MMBtu}
                  unit="$/MMBtu"
                  step={0.25}
                  min={0}
                  max={30}
                  onChange={(v) => onChangeTeaBasis({ naturalGasPrice_USD_MMBtu: v })}
                />
                <NumField
                  label="IRA 45Q / Carbon Credit"
                  value={teaBasis.credit45Q_USD_tCO2}
                  unit="$/tCO₂"
                  step={5}
                  min={0}
                  max={300}
                  onChange={(v) => onChangeTeaBasis({ credit45Q_USD_tCO2: v })}
                />
                <NumField
                  label="CO₂ Transport & Storage"
                  value={teaBasis.co2TransportStorage_USD_tCO2}
                  unit="$/tCO₂"
                  step={1}
                  min={0}
                  max={60}
                  onChange={(v) => onChangeTeaBasis({ co2TransportStorage_USD_tCO2: v })}
                />
                <NumField
                  label="CW Make-Up & Chem"
                  value={teaBasis.waterChemPrice_USD_1000m3}
                  unit="$/1000m³"
                  step={5}
                  min={0}
                  max={200}
                  onChange={(v) => onChangeTeaBasis({ waterChemPrice_USD_1000m3: v })}
                />
              </>
            )}
          </div>

          {/* Col 3: LCA Emission Factors */}
          <div className="space-y-2">
            <div className="text-[10px] font-mono uppercase tracking-wider text-teal-400 font-bold border-b border-slate-800 pb-1">
              3. LCA Carbon Intensity Factors
            </div>
            <NumField
              label="Grid Electricity CI"
              value={teaBasis.gridCI_gCO2e_kWh}
              unit="gCO₂e/kWh"
              step={10}
              min={0}
              max={1000}
              onChange={(v) => onChangeTeaBasis({ gridCI_gCO2e_kWh: v })}
            />
            {isNanoCu ? (
              <>
                <NumField
                  label="Nano-Cu Selling Price (NPV)"
                  value={teaBasis.nanoCuSellingPrice_USD_kg ?? 350}
                  unit="$/kg"
                  step={10}
                  min={50}
                  max={5000}
                  onChange={(v) => onChangeTeaBasis({ nanoCuSellingPrice_USD_kg: v })}
                />
                <NumField
                  label="Anhydrous NaBH₄ Price"
                  value={teaBasis.nabh4Price_USD_kg ?? 48}
                  unit="$/kg"
                  step={2}
                  min={10}
                  max={250}
                  onChange={(v) => onChangeTeaBasis({ nabh4Price_USD_kg: v })}
                />
                <NumField
                  label="CuCl₂·2H₂O Precursor"
                  value={teaBasis.cucl2Price_USD_kg ?? 6.5}
                  unit="$/kg"
                  step={0.5}
                  min={1}
                  max={50}
                  onChange={(v) => onChangeTeaBasis({ cucl2Price_USD_kg: v })}
                />
                <NumField
                  label="Natural Gas (Aux Steam)"
                  value={teaBasis.naturalGasPrice_USD_MMBtu}
                  unit="$/MMBtu"
                  step={0.25}
                  min={0}
                  max={30}
                  onChange={(v) => onChangeTeaBasis({ naturalGasPrice_USD_MMBtu: v })}
                />
              </>
            ) : isSaf ? (
              <NumField
                label="Biogas Upstream CI"
                value={teaBasis.biogasFeedstockCI_gCO2e_MJ}
                unit="gCO₂e/MJ"
                step={5}
                min={-300}
                max={80}
                onChange={(v) => onChangeTeaBasis({ biogasFeedstockCI_gCO2e_MJ: v })}
              />
            ) : (
              <NumField
                label="Boiler Fuel CI (LHV)"
                value={teaBasis.boilerFuelCI_gCO2e_MJ}
                unit="gCO₂e/MJ"
                step={2}
                min={0}
                max={110}
                onChange={(v) => onChangeTeaBasis({ boilerFuelCI_gCO2e_MJ: v })}
              />
            )}
            <NumField
              label="Embodied CAPEX CI"
              value={teaBasis.embodiedCapexCI_kgCO2e_kUSD}
              unit="kg/$k TIC"
              step={10}
              min={0}
              max={600}
              onChange={(v) => onChangeTeaBasis({ embodiedCapexCI_kgCO2e_kUSD: v })}
            />
            <div className="pt-1 text-[10px] text-slate-500 leading-snug">
              {isNanoCu
                ? 'Tip: Maximizing closed-loop triglyme/DBEDA solvent recycle (≥92%) and bulk NaBH₄ procurement drive Nano-Cu cost down to ~$0.25/g vs. $1,000/g Ag/Au inks.'
                : isSaf
                ? 'Tip: Dairy manure RNG carries negative upstream CI (-100 to -200 gCO₂e/MJ) due to avoided methane venting; Wind/Solar PPA (~15–25 g/kWh) keeps PEM H₂ CORSIA-compliant.'
                : 'Tip: Enabling the Heat Pump cuts Scope 1 boiler steam CO₂; switching to Renewable PPA (20 g/kWh) raises net capture efficiency above 90%.'}
            </div>
          </div>
        </div>
      )}

      {/* ================= 2x2 VISUAL ANALYTICS GRID ================= */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* 1. Stacked Levelized Cost Breakdown */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-100 uppercase tracking-wider font-mono">
              Levelized Cost Breakdown ({result.primaryMetricUnit})
            </h3>
            <span className="text-xs font-mono text-emerald-300 font-bold">
              Gross: ${result.primaryMetricGross.toFixed(2)} {result.primaryMetricUnit}
            </span>
          </div>

          {/* Stacked Bar */}
          <div className="h-7 w-full rounded-lg overflow-hidden flex border border-slate-800 bg-slate-950">
            {posCosts.map((c) => {
              const pct = (c.unitCost / totalPosUnit) * 100;
              return (
                <div
                  key={c.id}
                  style={{ width: `${pct}%`, backgroundColor: c.color }}
                  title={`${c.label}: $${c.unitCost.toFixed(2)} ${result.primaryMetricUnit} (${pct.toFixed(1)}%)`}
                  className="h-full flex items-center justify-center text-[10px] font-mono font-bold text-slate-950 overflow-hidden px-1"
                >
                  {pct >= 11 ? `$${c.unitCost.toFixed(isSaf ? 2 : 0)}` : ''}
                </div>
              );
            })}
          </div>

          {/* Detailed Cost Table */}
          <table className="w-full text-xs font-mono">
            <thead className="text-[10px] uppercase text-slate-500 border-b border-slate-800">
              <tr>
                <th className="py-1.5 text-left">Cost / Credit Component</th>
                <th className="py-1.5 text-right">Annual ($M/yr)</th>
                <th className="py-1.5 text-right">Unit ({result.primaryMetricUnit})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {result.costBreakdown.map((c) => (
                <tr key={c.id}>
                  <td className="py-1.5 font-sans text-slate-200 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: c.color }} />
                    <span>{c.label}</span>
                  </td>
                  <td className={`py-1.5 text-right ${c.isCredit ? 'text-emerald-400' : 'text-slate-300'}`}>
                    {c.annual_MUSD >= 0 ? `$${c.annual_MUSD.toFixed(2)}M` : `-$${Math.abs(c.annual_MUSD).toFixed(2)}M`}
                  </td>
                  <td className={`py-1.5 text-right font-bold ${c.isCredit ? 'text-emerald-400' : 'text-slate-100'}`}>
                    {c.unitCost >= 0 ? `$${c.unitCost.toFixed(2)}` : `-$${Math.abs(c.unitCost).toFixed(2)}`}
                  </td>
                </tr>
              ))}
              <tr className="bg-slate-950/70 font-bold border-t border-slate-700">
                <td className="py-2 font-sans text-cyan-300">
                  Net {isSaf ? 'MFSP (After 45Z / Co-Products)' : 'LCOC (Full-Chain After 45Q)'}
                </td>
                <td className="py-2 text-right text-slate-400">CRF {result.crf}</td>
                <td className="py-2 text-right text-emerald-300 text-sm">
                  ${result.primaryMetricNet.toFixed(2)} {result.primaryMetricUnit}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* 2. LCA Emissions Breakdown & CORSIA / Net-Capture Benchmark */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-100 uppercase tracking-wider font-mono">
              {isSaf ? 'Well-to-Wake LCA vs Fossil Jet-A1 (CORSIA)' : 'Cradle-to-Gate Capture LCA Balance'}
            </h3>
            <span className="text-xs font-mono text-teal-300 font-bold">
              {result.lcaMetricValue} {result.lcaMetricUnit}
            </span>
          </div>

          {/* Visual Benchmark Comparison */}
          <div className="space-y-2.5 bg-slate-950/70 rounded-lg p-3 border border-slate-800">
            {isNanoCu ? (
              <>
                <NumField
                  label="Nano-Cu Selling Price (NPV)"
                  value={teaBasis.nanoCuSellingPrice_USD_kg ?? 350}
                  unit="$/kg"
                  step={10}
                  min={50}
                  max={5000}
                  onChange={(v) => onChangeTeaBasis({ nanoCuSellingPrice_USD_kg: v })}
                />
                <NumField
                  label="Anhydrous NaBH₄ Price"
                  value={teaBasis.nabh4Price_USD_kg ?? 48}
                  unit="$/kg"
                  step={2}
                  min={10}
                  max={250}
                  onChange={(v) => onChangeTeaBasis({ nabh4Price_USD_kg: v })}
                />
                <NumField
                  label="CuCl₂·2H₂O Precursor"
                  value={teaBasis.cucl2Price_USD_kg ?? 6.5}
                  unit="$/kg"
                  step={0.5}
                  min={1}
                  max={50}
                  onChange={(v) => onChangeTeaBasis({ cucl2Price_USD_kg: v })}
                />
                <NumField
                  label="Natural Gas (Aux Steam)"
                  value={teaBasis.naturalGasPrice_USD_MMBtu}
                  unit="$/MMBtu"
                  step={0.25}
                  min={0}
                  max={30}
                  onChange={(v) => onChangeTeaBasis({ naturalGasPrice_USD_MMBtu: v })}
                />
              </>
            ) : isSaf ? (
              <>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono">
                    <span className="text-slate-400">Fossil Jet-A1 Baseline (ICAO CORSIA)</span>
                    <span className="text-rose-300 font-bold">89.0 gCO₂e/MJ</span>
                  </div>
                  <div className="h-3 w-full rounded bg-slate-800 overflow-hidden">
                    <div className="h-full bg-rose-500/80" style={{ width: '100%' }} />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono">
                    <span className="text-slate-400">CORSIA / 45Z 50% Reduction Threshold</span>
                    <span className="text-amber-300">44.5 gCO₂e/MJ</span>
                  </div>
                  <div className="h-2 w-full rounded bg-slate-800 overflow-hidden">
                    <div className="h-full bg-amber-500/60" style={{ width: '50%' }} />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono">
                    <span className="text-emerald-300 font-bold">SuperChE Biogas-SAF (Current Design)</span>
                    <span className="text-emerald-300 font-bold">
                      {result.lcaMetricValue} gCO₂e/MJ ({result.ghgReduction_pct}% cut)
                    </span>
                  </div>
                  <div className="h-4 w-full rounded bg-slate-800 overflow-hidden relative">
                    <div
                      className={`h-full transition-all ${
                        result.lcaMetricValue <= 0
                          ? 'bg-emerald-400'
                          : result.compliancePass
                          ? 'bg-teal-400'
                          : 'bg-amber-400'
                      }`}
                      style={{
                        width: `${Math.max(4, Math.min(100, (Math.max(0, result.lcaMetricValue) / 89.0) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono">
                    <span className="text-slate-300">Gross CO₂ Captured at Battery Limit</span>
                    <span className="text-blue-300 font-bold">1,000 kgCO₂ / tCO₂</span>
                  </div>
                  <div className="h-3.5 w-full rounded bg-slate-800 overflow-hidden">
                    <div className="h-full bg-blue-500/80" style={{ width: '100%' }} />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono">
                    <span className="text-amber-300">Capture Energy &amp; Upstream Emissions (Scope 1+2+3)</span>
                    <span className="text-amber-300 font-bold">-{result.lcaMetricValue} kgCO₂e / tCO₂</span>
                  </div>
                  <div className="h-3 w-full rounded bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-amber-500/80"
                      style={{ width: `${Math.min(100, (result.lcaMetricValue / 1000) * 100)}%` }}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono">
                    <span className="text-emerald-300 font-bold">Net Climate Benefit (CO₂ Permanently Avoided)</span>
                    <span className="text-emerald-300 font-bold">
                      {Math.round(1000 - result.lcaMetricValue)} kgCO₂e / tCO₂ ({result.ghgReduction_pct}%)
                    </span>
                  </div>
                  <div className="h-4 w-full rounded bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400"
                      style={{ width: `${Math.max(5, Math.min(100, result.ghgReduction_pct))}%` }}
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          {/* LCA Component Table */}
          <table className="w-full text-xs font-mono">
            <thead className="text-[10px] uppercase text-slate-500 border-b border-slate-800">
              <tr>
                <th className="py-1.5 text-left">Emission Source (Scope / Stage)</th>
                <th className="py-1.5 text-right">{result.lcaMetricUnit}</th>
                <th className="py-1.5 text-right">ktCO₂e/yr</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {result.lcaBreakdown.map((l) => (
                <tr key={l.id}>
                  <td className="py-1.5 font-sans text-slate-200 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: l.color }} />
                    <span>{l.label}</span>
                  </td>
                  <td className={`py-1.5 text-right font-bold ${l.value < 0 ? 'text-emerald-400' : 'text-slate-100'}`}>
                    {l.value > 0 ? `+${l.value}` : l.value}
                  </td>
                  <td className="py-1.5 text-right text-slate-400">{l.annual_ktCO2e}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 3. Live ±25% Tornado Sensitivity Chart */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-100 uppercase tracking-wider font-mono">
              Sensitivity Tornado — Impact on {result.primaryMetricUnit}
            </h3>
            <span className="text-[11px] font-mono text-slate-400">
              Base: <strong className="text-cyan-300">${result.primaryMetricGross.toFixed(2)}</strong>
            </span>
          </div>

          <div className="space-y-2.5">
            {result.sensitivity.map((s) => {
              const leftDelta = Math.min(s.lowMetric, s.highMetric) - s.baseMetric;
              const rightDelta = Math.max(s.lowMetric, s.highMetric) - s.baseMetric;
              const leftPct = (Math.abs(Math.min(0, leftDelta)) / maxSwing) * 48;
              const rightPct = (Math.max(0, rightDelta) / maxSwing) * 48;
              return (
                <div key={s.parameter} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-200 font-medium">{s.parameter}</span>
                    <span className="font-mono text-[10px] text-slate-400">
                      ${Math.min(s.lowMetric, s.highMetric).toFixed(2)} – ${Math.max(s.lowMetric, s.highMetric).toFixed(2)}{' '}
                      <strong className="text-amber-300">(Δ${s.swing.toFixed(2)})</strong>
                    </span>
                  </div>
                  <div className="relative h-4 bg-slate-950 rounded border border-slate-800 overflow-hidden">
                    <div className="absolute top-0 bottom-0 left-1/2 w-px bg-slate-500 z-10" />
                    {/* Favorable (Lower Cost) Left Bar */}
                    <div
                      className="absolute top-0.5 bottom-0.5 bg-emerald-500/80 rounded-l"
                      style={{
                        right: '50%',
                        width: `${leftPct}%`,
                      }}
                      title={`${s.lowLabel}: $${s.lowMetric.toFixed(2)}`}
                    />
                    {/* Unfavorable (Higher Cost) Right Bar */}
                    <div
                      className="absolute top-0.5 bottom-0.5 bg-rose-500/80 rounded-r"
                      style={{
                        left: '50%',
                        width: `${rightPct}%`,
                      }}
                      title={`${s.highLabel}: $${s.highMetric.toFixed(2)}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 pt-1">
            <span className="text-emerald-400">◀ Lower Cost (Favorable)</span>
            <span>Base = ${result.primaryMetricGross.toFixed(2)} {result.primaryMetricUnit}</span>
            <span className="text-rose-400">Higher Cost (Risk) ▶</span>
          </div>
        </div>

        {/* 4. 20-Year Cumulative Cash Flow & NPV Curve */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-100 uppercase tracking-wider font-mono">
              {teaBasis.projectLifetime_yr}-Year Cumulative Cash Flow &amp; Discounted NPV ($M)
            </h3>
            <div className="flex items-center gap-3 text-[10px] font-mono">
              <span className="text-cyan-300">● Undiscounted</span>
              <span className="text-emerald-400">● Discounted (NPV)</span>
            </div>
          </div>

          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-48 bg-slate-950/70 rounded-lg border border-slate-800">
            {/* Zero breakeven line */}
            <line
              x1={padL}
              y1={zeroY}
              x2={svgW - padR}
              y2={zeroY}
              stroke="#475569"
              strokeDasharray="4 3"
              strokeWidth="1"
            />
            <text x={padL - 6} y={zeroY + 3} textAnchor="end" fill="#94a3b8" fontSize="9" fontFamily="monospace">
              $0M
            </text>
            <text x={padL - 6} y={padT + 8} textAnchor="end" fill="#64748b" fontSize="9" fontFamily="monospace">
              ${Math.round(maxVal)}M
            </text>
            <text x={padL - 6} y={svgH - padB} textAnchor="end" fill="#64748b" fontSize="9" fontFamily="monospace">
              ${Math.round(minVal)}M
            </text>

            {/* X-axis ticks */}
            {[0, Math.round(maxYr / 4), Math.round(maxYr / 2), Math.round((3 * maxYr) / 4), maxYr].map((yr) => (
              <text
                key={yr}
                x={xOf(yr)}
                y={svgH - 8}
                textAnchor="middle"
                fill="#64748b"
                fontSize="9"
                fontFamily="monospace"
              >
                Yr {yr}
              </text>
            ))}

            {/* Curves */}
            <path d={undiscPath} fill="none" stroke="#22d3ee" strokeWidth="2" />
            <path d={discPath} fill="none" stroke="#10b981" strokeWidth="2.5" />

            {/* End NPV dot */}
            <circle
              cx={xOf(maxYr)}
              cy={yOf(result.npv_MUSD)}
              r="4"
              fill={result.npv_MUSD >= 0 ? '#10b981' : '#f43f5e'}
            />
          </svg>

          <div className="grid grid-cols-3 gap-2 text-[11px] font-mono pt-1">
            <div className="bg-slate-950 rounded p-2 border border-slate-800">
              <div className="text-[9px] text-slate-500">Annual Operating CF</div>
              <div className="font-bold text-cyan-300">${result.annualNetOperatingCF_MUSD}M/yr</div>
            </div>
            <div className="bg-slate-950 rounded p-2 border border-slate-800">
              <div className="text-[9px] text-slate-500">Simple / Disc. Payback</div>
              <div className="font-bold text-slate-100">
                {result.simplePayback_yr ?? '>Life'} / {result.discountedPayback_yr ?? '>Life'} yr
              </div>
            </div>
            <div className="bg-slate-950 rounded p-2 border border-slate-800">
              <div className="text-[9px] text-slate-500">Operating Hours</div>
              <div className="font-bold text-slate-200">{result.operatingHours_yr.toLocaleString()} h/yr</div>
            </div>
          </div>
        </div>
      </div>

      {/* ================= LITERATURE BENCHMARKS FOOTER ================= */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-[11px] text-slate-400 space-y-1">
        <div className="text-[10px] font-mono uppercase tracking-wider text-slate-300 font-bold flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5 text-cyan-400" /> TEA &amp; LCA Methodology &amp; Literature Benchmarks
        </div>
        {isNanoCu ? (
          <p className="leading-relaxed">
            <strong>Nano-Cu Economic Benchmark:</strong> U.S. Patent 9,378,861 B2 (Col. 5) notes commercial silver/gold nano-inks cost{' '}
            <span className="text-slate-200 font-mono">~$1,000/g</span> ($1,000,000/kg) and require 200–300+ °C sintering, whereas dual-ligand Nano-Cu achieves{' '}
            <span className="text-slate-200 font-mono">$0.20–$0.35/g</span> ($200–$350/kg) with 100–150 °C low-temperature fusion.{' '}
            <strong>LCA Method:</strong> Cradle-to-gate comparison of CuCl₂/NaBH₄ synthesis, makeup ligands/solvents, and cryo/centrifuge power against Silver Nanopaste baseline (
            <span className="text-slate-200 font-mono">195 kgCO₂e/kg</span>, Pourzahedi &amp; Eckelman 2015).
          </p>
        ) : isDac ? (
          <p className="leading-relaxed">
            <strong>LCOD Benchmark:</strong> NETL (2022) Solid-Sorbent DAC &amp; Fasihi et al. (2019) report{' '}
            <span className="text-slate-200 font-mono">$250–$500/tCO₂</span> for modular FOAK→NOAK solid-amine TVSA plants (100–500 TPD) driven by contactor CAPEX, sorbent replacement (~$38/tCO₂), and low-carbon electricity/heat.{' '}
            <strong>LCA Method:</strong> Deutz &amp; Bardow (2021, <em>Nature Energy</em>) cradle-to-grave TVSA LCA requiring renewable power (&lt;50 gCO₂e/kWh) to maintain &gt;85% net carbon removal for IRA 45Q ($180/tCO₂) &amp; Frontier/Puro CDR qualification.
          </p>
        ) : isSaf ? (
          <p className="leading-relaxed">
            <strong>MFSP Benchmark:</strong> NREL / DOE BETO (2023) FT-SPK &amp; e-SAF pathways report{' '}
            <span className="text-slate-200 font-mono">$4.50–$7.50/gal</span> unsubsidized depending on biogas feedstock &amp; renewable electricity cost.{' '}
            <strong>LCA Method:</strong> ICAO CORSIA (2024) &amp; Argonne GREET 2023 energy-allocated Well-to-Wake methodology against fossil Jet-A1 baseline (
            <span className="text-slate-200 font-mono">89.0 gCO₂e/MJ</span>; biogenic tailpipe combustion = 0). US IRA Section 45Z &amp; California LCFS incentivize CI &lt; 44.5 gCO₂e/MJ.
          </p>
        ) : (
          <p className="leading-relaxed">
            <strong>LCOC Benchmark:</strong> NETL (2022) Rev. 4a &amp; IEA CCUS (2023) report{' '}
            <span className="text-slate-200 font-mono">$55–$95/tCO₂</span> for post-combustion industrial amine capture at commercial scale (≥500 TPD) and{' '}
            <span className="text-slate-200 font-mono">$150–$240/tCO₂</span> for modular pilot units (≤50 TPD).{' '}
            <strong>LCA Method:</strong> ISO 14040 / NETL CO₂ Capture LCA evaluating Scope 1 boiler steam, Scope 2 electricity, MEA make-up upstream/reclaimer waste, and amortized embodied CAPEX carbon.
          </p>
        )}
      </div>
    </div>
  );
};
