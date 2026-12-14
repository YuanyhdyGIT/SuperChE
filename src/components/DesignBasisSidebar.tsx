import React, { useState } from 'react';
import { DesignBasis, SolvedPlantModel, SubPackageId } from '../engine/types';
import {
  Check,
  ChevronDown,
  ChevronRight,
  FolderTree,
  Gauge,
  Pencil,
  RotateCcw,
  Sliders,
  Sparkles,
} from 'lucide-react';

interface DesignBasisSidebarProps {
  model: SolvedPlantModel;
  onChangeBasis: (patch: Partial<DesignBasis>) => void;
  onResetAll: () => void;
  selectedId: string | null;
  selectedType: 'equipment' | 'stream' | null;
  onSelectEquipment: (id: string) => void;
  highlightPackage: SubPackageId | null;
  onHighlightPackage: (pkg: SubPackageId | null) => void;
}

interface ParamInputRowProps {
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step: number;
  hardMin?: number;
  hardMax?: number;
  onChange: (val: number) => void;
  hint?: string;
}

/**
 * Supports BOTH direct numerical keyboard entry (including values beyond slider defaults)
 * AND interactive range sliding for rapid parametric exploration.
 */
const ParamInputRow: React.FC<ParamInputRowProps> = ({
  label,
  value,
  unit,
  min,
  max,
  step,
  hardMin = 0.01,
  hardMax = 1e6,
  onChange,
  hint,
}) => {
  const [draft, setDraft] = useState<string | null>(null);

  const handleNumberChange = (raw: string) => {
    setDraft(raw);
    const parsed = parseFloat(raw);
    if (!Number.isNaN(parsed) && Number.isFinite(parsed)) {
      const clamped = Math.max(hardMin, Math.min(hardMax, parsed));
      onChange(clamped);
    }
  };

  const handleBlur = () => {
    setDraft(null);
  };

  const sliderVal = Math.max(min, Math.min(max, value));
  const outOfSliderRange = value < min || value > max;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-slate-300 font-medium truncate" title={label}>
          {label}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <input
            type="number"
            step={step}
            value={draft !== null ? draft : value}
            onChange={(e) => handleNumberChange(e.target.value)}
            onBlur={handleBlur}
            title={`Enter any value (${hardMin} – ${hardMax} ${unit})`}
            className={`w-20 text-right font-mono font-bold text-xs px-1.5 py-0.5 rounded bg-slate-900 border focus:outline-none focus:border-cyan-400 ${
              outOfSliderRange
                ? 'border-amber-500/70 text-amber-300'
                : 'border-slate-700 text-cyan-300'
            }`}
          />
          {unit && <span className="text-[10px] font-mono text-slate-500 w-9 truncate">{unit}</span>}
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={sliderVal}
        onChange={(e) => {
          setDraft(null);
          onChange(parseFloat(e.target.value));
        }}
        className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
      />
      {hint && <div className="text-[10px] text-slate-500 leading-tight">{hint}</div>}
    </div>
  );
};

export const DesignBasisSidebar: React.FC<DesignBasisSidebarProps> = ({
  model,
  onChangeBasis,
  onResetAll,
  selectedId,
  selectedType,
  onSelectEquipment,
  highlightPackage,
  onHighlightPackage,
}) => {
  const [tab, setTab] = useState<'BASIS' | 'TREE'>('BASIS');
  const [expandedPkgs, setExpandedPkgs] = useState<Record<string, boolean>>({});
  const [co2Presets, setCo2Presets] = useState<number[]>([20, 250, 500, 1000]);
  const [safPresets, setSafPresets] = useState<number[]>([10, 5000, 10000, 20000]);
  const [dacPresets, setDacPresets] = useState<number[]>([5, 50, 100, 500]);
  const [nanoPresets, setNanoPresets] = useState<number[]>([10, 50, 100, 500]);
  const [editingPresets, setEditingPresets] = useState(false);
  const [tpdDraft, setTpdDraft] = useState<string | null>(null);
  const [safFlowDraft, setSafFlowDraft] = useState<string | null>(null);
  const [dacTpdDraft, setDacTpdDraft] = useState<string | null>(null);
  const [nanoKgdDraft, setNanoKgdDraft] = useState<string | null>(null);

  const { basis, active } = model;
  const isSaf = model.plantId === 'BIOGAS_SAF';
  const isDac = model.plantId === 'DAC_TSA';
  const isNanoCu = model.plantId === 'NANO_CU';

  // Exact live nominal CO2 capture rate (TPD) from current basis
  const nominalCo2Tpd =
    Math.round(
      basis.flueGasFlow_tph *
        (basis.flueGasCO2_wtPct / 100) *
        (basis.captureTarget_pct / 100) *
        24 *
        10
    ) / 10;

  const applyCo2TargetTpd = (targetTpd: number) => {
    const safeTpd = Math.max(0.5, Math.min(50000, targetTpd));
    const denom = Math.max(
      1e-5,
      24 * (basis.flueGasCO2_wtPct / 100) * (basis.captureTarget_pct / 100)
    );
    const reqFlueGas_tph = Math.round((safeTpd / denom) * 1000) / 1000;
    onChangeBasis({ flueGasFlow_tph: reqFlueGas_tph });
  };

  const applySafTargetFlow = (targetNm3h: number, scaleElectrolyzer = true) => {
    const safeFlow = Math.max(1, Math.min(200000, targetNm3h));
    if (scaleElectrolyzer) {
      const scaledH2 = Math.round(safeFlow * 0.0018 * 1000) / 1000;
      onChangeBasis({ biogasFlow_Nm3h: safeFlow, greenH2Boost_MW: scaledH2 });
    } else {
      onChangeBasis({ biogasFlow_Nm3h: safeFlow });
    }
  };

  const formatNm3h = (v: number) => (v >= 1000 && v % 1000 === 0 ? `${v / 1000}k` : `${v}`);

  const togglePkg = (id: string) =>
    setExpandedPkgs((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));

  return (
    <aside className="w-76 shrink-0 bg-slate-950 border-r border-slate-800 flex flex-col overflow-hidden">
      <div className="grid grid-cols-2 border-b border-slate-800 bg-slate-900/70">
        <button
          onClick={() => setTab('BASIS')}
          className={`py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
            tab === 'BASIS'
              ? 'border-blue-500 text-blue-400 bg-slate-900'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" /> Design Basis
        </button>
        <button
          onClick={() => setTab('TREE')}
          className={`py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
            tab === 'TREE'
              ? 'border-blue-500 text-blue-400 bg-slate-900'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <FolderTree className="w-3.5 h-3.5" /> Model Tree ({active.equipment.length})
        </button>
      </div>

      {tab === 'BASIS' ? (
        isNanoCu ? (
          <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
            {/* Nano-Cu Editable Presets & Direct Nominal kg/day */}
            <div className="space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 flex items-center justify-between">
                <span>Nano-Cu Presets (Editable)</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setEditingPresets((p) => !p)}
                    className={`flex items-center gap-0.5 ${
                      editingPresets ? 'text-orange-400 font-bold' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {editingPresets ? <Check className="w-3 h-3" /> : <Pencil className="w-3 h-3" />}
                    {editingPresets ? 'Done' : 'Edit'}
                  </button>
                  <button
                    onClick={() => {
                      setNanoPresets([10, 50, 100, 500]);
                      setEditingPresets(false);
                      setNanoKgdDraft(null);
                      onResetAll();
                    }}
                    className="text-slate-400 hover:text-slate-200 flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {nanoPresets.map((kgd, idx) => {
                  const isActive = Math.abs((basis.nanoCuTarget_kgd ?? 100) - kgd) < Math.max(0.5, kgd * 0.02);
                  return editingPresets ? (
                    <input
                      key={idx}
                      type="number"
                      min={1}
                      max={10000}
                      step="any"
                      value={kgd}
                      onChange={(e) => {
                        const p = parseFloat(e.target.value);
                        if (!Number.isNaN(p) && p > 0) {
                          setNanoPresets((prev) => prev.map((v, i) => (i === idx ? p : v)));
                        }
                      }}
                      className="w-full px-1 py-1 rounded text-[10px] font-mono text-center bg-slate-900 border border-orange-500/60 text-orange-300 focus:outline-none"
                    />
                  ) : (
                    <button
                      key={idx}
                      onClick={() => {
                        setNanoKgdDraft(null);
                        onChangeBasis({ nanoCuTarget_kgd: kgd });
                      }}
                      className={`px-1 py-1 rounded text-[10px] font-mono border transition-colors ${
                        isActive
                          ? 'bg-orange-600/25 border-orange-500/60 text-orange-200 font-bold'
                          : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300'
                      }`}
                    >
                      {kgd} kg/d
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-2 bg-slate-900/90 border border-slate-800 rounded-lg px-2.5 py-1.5">
                <span className="text-[11px] font-semibold text-orange-300">Nominal Cu NP</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    step="any"
                    value={nanoKgdDraft !== null ? nanoKgdDraft : (basis.nanoCuTarget_kgd ?? 100)}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setNanoKgdDraft(raw);
                      const p = parseFloat(raw);
                      if (!Number.isNaN(p) && Number.isFinite(p) && p >= 1) {
                        onChangeBasis({ nanoCuTarget_kgd: p });
                      }
                    }}
                    onBlur={() => setNanoKgdDraft(null)}
                    className="w-22 text-right font-mono font-bold text-xs px-1.5 py-0.5 rounded bg-slate-950 border border-orange-500/50 text-orange-300 focus:outline-none focus:border-orange-400"
                  />
                  <span className="text-[10px] font-mono text-slate-400">kg/d</span>
                </div>
              </div>
            </div>

            <div className="h-px bg-slate-800/80" />

            {/* Product Formulation Selector */}
            <div className="space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-pink-400 flex items-center gap-1">
                <Gauge className="w-3 h-3" /> 1. Cu NP Product Mode (TK-301)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => onChangeBasis({ nanoCuProductMode: 'ORGANIC_INK' })}
                  className={`p-2 rounded-lg border text-left transition-all ${
                    (basis.nanoCuProductMode ?? 'ORGANIC_INK') === 'ORGANIC_INK'
                      ? 'bg-pink-500/20 border-pink-500 text-pink-100'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="text-[11px] font-bold">Organic Ink</div>
                  <div className="text-[9px] opacity-80">22% Cu · -5 °C Ar</div>
                </button>
                <button
                  onClick={() => onChangeBasis({ nanoCuProductMode: 'DRY_POWDER' })}
                  className={`p-2 rounded-lg border text-left transition-all ${
                    basis.nanoCuProductMode === 'DRY_POWDER'
                      ? 'bg-amber-500/20 border-amber-500 text-amber-100'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="text-[11px] font-bold">Dry Powder</div>
                  <div className="text-[9px] opacity-80">94% Cu · Ar Sealed</div>
                </button>
              </div>
            </div>

            <div className="h-px bg-slate-800/80" />

            {/* Synthesis Chemistry & Size Control (US 9,378,861 B2) */}
            <div className="space-y-3">
              <div className="text-[10px] font-mono uppercase tracking-wider text-orange-400">
                2. Reduction Chemistry (US 9,378,861 B2)
              </div>
              <ParamInputRow
                label="Reaction Temp (Size)"
                value={basis.nanoCuReactionTemp_C ?? 40}
                unit="°C"
                min={30}
                max={50}
                step={1}
                hardMin={25}
                hardMax={55}
                onChange={(v) => onChangeBasis({ nanoCuReactionTemp_C: v })}
                hint={`Live: ${active.kpis.specificReboilerDuty_GJpt} nm Cu(0) NPs (30–45°C → 1–5 nm; 45–50°C → 5–10 nm).`}
              />
              <ParamInputRow
                label="NaBH₄ : CuCl₂ Ratio"
                value={basis.nabh4ToCuRatio ?? 3.4}
                unit="mol/mol"
                min={2.2}
                max={5.0}
                step={0.1}
                hardMin={2.1}
                hardMax={6.0}
                onChange={(v) => onChangeBasis({ nabh4ToCuRatio: v })}
                hint="Patent Ex. I baseline = 3.4:1 (excess quenched in Stage-3 DI H₂O)."
              />
              <ParamInputRow
                label="Cryo Quench Temp"
                value={basis.nanoCuQuenchTemp_C ?? -10}
                unit="°C"
                min={-20}
                max={0}
                step={1}
                hardMin={-25}
                hardMax={5}
                onChange={(v) => onChangeBasis({ nanoCuQuenchTemp_C: v })}
                hint="Rapid quench in E-201 arrests Ostwald ripening (Patent: -10 °C)."
              />
              <ParamInputRow
                label="Cu Recovery Yield"
                value={basis.nanoCuYield_pct ?? 92}
                unit="%"
                min={75}
                max={98}
                step={1}
                hardMin={60}
                hardMax={99}
                onChange={(v) => onChangeBasis({ nanoCuYield_pct: v })}
              />
            </div>

            <div className="h-px bg-slate-800/80" />

            {/* Dual-Ligand & Solvent Recovery */}
            <div className="space-y-3">
              <div className="text-[10px] font-mono uppercase tracking-wider text-purple-400 flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> 3. Ligands &amp; Solvent Recovery
              </div>
              <ParamInputRow
                label="Solvent Recycle Eff."
                value={basis.nanoCuSolventRecycle_pct ?? 92}
                unit="%"
                min={70}
                max={97}
                step={1}
                hardMin={50}
                hardMax={98}
                onChange={(v) => onChangeBasis({ nanoCuSolventRecycle_pct: v })}
                hint="0.15 bara vacuum triglyme/DBEDA + hexane/toluene recovery."
              />
              <ParamInputRow
                label="DBEDA : Nonylamine"
                value={basis.nanoCuLigandRatio ?? 1.25}
                unit="vol/vol"
                min={0.5}
                max={2.5}
                step={0.05}
                hardMin={0.3}
                hardMax={4.0}
                onChange={(v) => onChangeBasis({ nanoCuLigandRatio: v })}
              />
              <ParamInputRow
                label="Mechanical Margin"
                value={basis.designMargin_pct}
                unit="%"
                min={5}
                max={30}
                step={1}
                hardMin={0}
                hardMax={50}
                onChange={(v) => onChangeBasis({ designMargin_pct: v })}
              />
            </div>
          </div>
        ) : isDac ? (
          <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
            {/* DAC-TSA Editable Presets & Direct Nominal TPD */}
            <div className="space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 flex items-center justify-between">
                <span>DAC-TSA Presets (Editable)</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setEditingPresets((p) => !p)}
                    className={`flex items-center gap-0.5 ${
                      editingPresets ? 'text-sky-400 font-bold' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {editingPresets ? <Check className="w-3 h-3" /> : <Pencil className="w-3 h-3" />}
                    {editingPresets ? 'Done' : 'Edit'}
                  </button>
                  <button
                    onClick={() => {
                      setDacPresets([5, 50, 100, 500]);
                      setEditingPresets(false);
                      setDacTpdDraft(null);
                      onResetAll();
                    }}
                    className="text-slate-400 hover:text-slate-200 flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {dacPresets.map((tpd, idx) => {
                  const isActive = Math.abs((basis.dacTarget_tpd ?? 100) - tpd) < Math.max(0.5, tpd * 0.02);
                  return editingPresets ? (
                    <input
                      key={idx}
                      type="number"
                      min={0.5}
                      max={20000}
                      step="any"
                      value={tpd}
                      onChange={(e) => {
                        const p = parseFloat(e.target.value);
                        if (!Number.isNaN(p) && p > 0) {
                          setDacPresets((prev) => prev.map((v, i) => (i === idx ? p : v)));
                        }
                      }}
                      className="w-full px-1 py-1 rounded text-[10px] font-mono text-center bg-slate-900 border border-sky-500/60 text-sky-300 focus:outline-none"
                    />
                  ) : (
                    <button
                      key={idx}
                      onClick={() => {
                        setDacTpdDraft(null);
                        onChangeBasis({ dacTarget_tpd: tpd });
                      }}
                      className={`px-1 py-1 rounded text-[10px] font-mono border transition-colors ${
                        isActive
                          ? 'bg-sky-600/25 border-sky-500/60 text-sky-200 font-bold'
                          : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300'
                      }`}
                    >
                      {tpd} TPD
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-2 bg-slate-900/90 border border-slate-800 rounded-lg px-2.5 py-1.5">
                <span className="text-[11px] font-semibold text-sky-300">Nominal DAC</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0.5}
                    max={20000}
                    step="any"
                    value={dacTpdDraft !== null ? dacTpdDraft : (basis.dacTarget_tpd ?? 100)}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setDacTpdDraft(raw);
                      const p = parseFloat(raw);
                      if (!Number.isNaN(p) && Number.isFinite(p) && p >= 0.5) {
                        onChangeBasis({ dacTarget_tpd: p });
                      }
                    }}
                    onBlur={() => setDacTpdDraft(null)}
                    className="w-22 text-right font-mono font-bold text-xs px-1.5 py-0.5 rounded bg-slate-950 border border-sky-500/50 text-sky-300 focus:outline-none focus:border-sky-400"
                  />
                  <span className="text-[10px] font-mono text-slate-400">TPD</span>
                </div>
              </div>
            </div>

            <div className="h-px bg-slate-800/80" />

            {/* CO2 Export Mode Selector */}
            <div className="space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-pink-400 flex items-center gap-1">
                <Gauge className="w-3 h-3" /> 1. CO₂ Export Mode (PKG 4)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => onChangeBasis({ co2ExportMode: 'PIPELINE_150BAR' })}
                  className={`p-2 rounded-lg border text-left transition-all ${
                    basis.co2ExportMode === 'PIPELINE_150BAR'
                      ? 'bg-pink-500/20 border-pink-500 text-pink-100'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="text-[11px] font-bold">Pipeline 150b</div>
                  <div className="text-[9px] opacity-80">Class VI Sequestration</div>
                </button>
                <button
                  onClick={() => onChangeBasis({ co2ExportMode: 'LIQUEFACTION_MINUS28C' })}
                  className={`p-2 rounded-lg border text-left transition-all ${
                    basis.co2ExportMode === 'LIQUEFACTION_MINUS28C'
                      ? 'bg-cyan-500/20 border-cyan-500 text-cyan-100'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="text-[11px] font-bold">Liquefy -28°C</div>
                  <div className="text-[9px] opacity-80">Chiller + Bullets</div>
                </button>
              </div>
            </div>

            <div className="h-px bg-slate-800/80" />

            {/* Ambient Air & Contactor Drivers */}
            <div className="space-y-3">
              <div className="text-[10px] font-mono uppercase tracking-wider text-sky-400">
                2. Ambient Air &amp; Sorbent TVSA Basis
              </div>
              <ParamInputRow
                label="Ambient CO₂ Conc."
                value={basis.ambientCO2_ppm ?? 450}
                unit="ppmv"
                min={380}
                max={600}
                step={5}
                hardMin={250}
                hardMax={2000}
                onChange={(v) => onChangeBasis({ ambientCO2_ppm: v })}
              />
              <ParamInputRow
                label="Ambient Air Temp"
                value={basis.ambientTemp_C ?? 15}
                unit="°C"
                min={-10}
                max={40}
                step={1}
                hardMin={-25}
                hardMax={50}
                onChange={(v) => onChangeBasis({ ambientTemp_C: v })}
              />
              <ParamInputRow
                label="Relative Humidity"
                value={basis.ambientRH_pct ?? 75}
                unit="%"
                min={10}
                max={95}
                step={5}
                hardMin={5}
                hardMax={98}
                onChange={(v) => onChangeBasis({ ambientRH_pct: v })}
                hint="Governs psychrometric air moisture & co-product water harvest (m³/day)."
              />
              <ParamInputRow
                label="Design Capture Eff."
                value={basis.dacCaptureFrac_pct ?? 60}
                unit="%"
                min={40}
                max={85}
                step={1}
                hardMin={35}
                hardMax={95}
                onChange={(v) => onChangeBasis({ dacCaptureFrac_pct: v })}
              />
            </div>

            <div className="h-px bg-slate-800/80" />

            {/* High-Temp Heat Pump Electrification */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-purple-400 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> 3. Heat Pump Electrification
                </span>
                <label className="inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={basis.dacHeatPumpEnabled ?? true}
                    onChange={(e) => onChangeBasis({ dacHeatPumpEnabled: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-8 h-4 bg-slate-700 rounded-full peer peer-checked:bg-purple-600 relative after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:after:translate-x-4" />
                </label>
              </div>
              <ParamInputRow
                label="Specific Regen Duty"
                value={basis.dacThermalEnergy_GJpt ?? 8.0}
                unit="GJ/t"
                min={4.0}
                max={12.0}
                step={0.1}
                hardMin={3.5}
                hardMax={15.0}
                onChange={(v) => onChangeBasis({ dacThermalEnergy_GJpt: v })}
              />
              <ParamInputRow
                label="Base Electric Demand"
                value={basis.dacElecEnergy_kWhpt ?? 450}
                unit="kWh/t"
                min={250}
                max={650}
                step={10}
                hardMin={180}
                hardMax={1000}
                onChange={(v) => onChangeBasis({ dacElecEnergy_kWhpt: v })}
              />
            </div>

            <div className="h-px bg-slate-800/80" />

            {/* TVSA Sorbent Kinetics & Cycle Controls */}
            <div className="space-y-3">
              <div className="text-[10px] font-mono uppercase tracking-wider text-amber-400">
                4. TVSA Sorbent Kinetics &amp; Cycle
              </div>
              <ParamInputRow
                label="Desorption Temp"
                value={basis.desorptionTemp_C ?? 95}
                unit="°C"
                min={80}
                max={115}
                step={1}
                hardMin={70}
                hardMax={130}
                onChange={(v) => onChangeBasis({ desorptionTemp_C: v })}
              />
              <ParamInputRow
                label="Vacuum Pressure"
                value={basis.desorptionVac_bara ?? 0.2}
                unit="bara"
                min={0.08}
                max={0.40}
                step={0.02}
                hardMin={0.05}
                hardMax={0.60}
                onChange={(v) => onChangeBasis({ desorptionVac_bara: v })}
              />
              <ParamInputRow
                label="Working Capacity"
                value={basis.sorbentWorkingCap_molkg ?? 1.2}
                unit="mol/kg"
                min={0.7}
                max={2.0}
                step={0.05}
                hardMin={0.4}
                hardMax={3.5}
                onChange={(v) => onChangeBasis({ sorbentWorkingCap_molkg: v })}
              />
              <ParamInputRow
                label="TVSA Cycle Time"
                value={basis.sorbentCycle_min ?? 60}
                unit="min"
                min={30}
                max={90}
                step={5}
                hardMin={15}
                hardMax={180}
                onChange={(v) => onChangeBasis({ sorbentCycle_min: v })}
              />
            </div>
          </div>
        ) : isSaf ? (
          <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
            {/* Biogas-SAF Quick Scale Presets & Direct Nominal Capacity */}
            <div className="space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 flex items-center justify-between">
                <span>Biogas-SAF Presets (Editable)</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setEditingPresets((p) => !p)}
                    className={`flex items-center gap-0.5 ${
                      editingPresets ? 'text-emerald-400 font-bold' : 'text-slate-400 hover:text-slate-200'
                    }`}
                    title="Edit preset Nm³/h values"
                  >
                    {editingPresets ? <Check className="w-3 h-3" /> : <Pencil className="w-3 h-3" />}
                    {editingPresets ? 'Done' : 'Edit'}
                  </button>
                  <button
                    onClick={() => {
                      setSafPresets([10, 5000, 10000, 20000]);
                      setEditingPresets(false);
                      setSafFlowDraft(null);
                      onResetAll();
                    }}
                    className="text-slate-400 hover:text-slate-200 flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {safPresets.map((val, idx) => {
                  const isActive = Math.abs((basis.biogasFlow_Nm3h ?? 10000) - val) < Math.max(0.5, val * 0.01);
                  return editingPresets ? (
                    <input
                      key={idx}
                      type="number"
                      min={1}
                      max={200000}
                      step="any"
                      value={val}
                      onChange={(e) => {
                        const parsed = parseFloat(e.target.value);
                        if (!Number.isNaN(parsed) && parsed > 0) {
                          setSafPresets((prev) => prev.map((v, i) => (i === idx ? parsed : v)));
                        }
                      }}
                      className="w-full px-1 py-1 rounded text-[10px] font-mono text-center bg-slate-900 border border-emerald-500/60 text-emerald-300 focus:outline-none"
                    />
                  ) : (
                    <button
                      key={idx}
                      onClick={() => {
                        setSafFlowDraft(null);
                        applySafTargetFlow(val, true);
                      }}
                      className={`px-1 py-1 rounded text-[10px] font-mono border transition-colors ${
                        isActive
                          ? 'bg-emerald-600/25 border-emerald-500/60 text-emerald-200 font-bold'
                          : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300'
                      }`}
                    >
                      {formatNm3h(val)}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-2 bg-slate-900/90 border border-slate-800 rounded-lg px-2.5 py-1.5">
                <span className="text-[11px] font-semibold text-emerald-300">Nominal Feed</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={200000}
                    step="any"
                    value={safFlowDraft !== null ? safFlowDraft : (basis.biogasFlow_Nm3h ?? 10000)}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setSafFlowDraft(raw);
                      const parsed = parseFloat(raw);
                      if (!Number.isNaN(parsed) && Number.isFinite(parsed) && parsed >= 1) {
                        applySafTargetFlow(parsed, true);
                      }
                    }}
                    onBlur={() => setSafFlowDraft(null)}
                    aria-label="Nominal Biogas Feed Nm3/h"
                    className="w-22 text-right font-mono font-bold text-xs px-1.5 py-0.5 rounded bg-slate-950 border border-emerald-500/50 text-emerald-300 focus:outline-none focus:border-emerald-400"
                  />
                  <span className="text-[10px] font-mono text-slate-400">Nm³/h</span>
                </div>
              </div>
            </div>

            <div className="h-px bg-slate-800/80" />

            {/* SAF Product Slate Selector */}
            <div className="space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-pink-400 flex items-center gap-1">
                <Gauge className="w-3 h-3" /> 1. Hydrocracker Product Slate
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => onChangeBasis({ safProductMode: 'MAX_SAF' })}
                  className={`p-2 rounded-lg border text-left transition-all ${
                    (basis.safProductMode ?? 'MAX_SAF') === 'MAX_SAF'
                      ? 'bg-pink-500/20 border-pink-500 text-pink-100'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="text-[11px] font-bold">Max SAF (72%)</div>
                  <div className="text-[9px] opacity-80">Jet-A1 FT-SPK Focus</div>
                </button>
                <button
                  onClick={() => onChangeBasis({ safProductMode: 'MAX_DIESEL_SAF' })}
                  className={`p-2 rounded-lg border text-left transition-all ${
                    basis.safProductMode === 'MAX_DIESEL_SAF'
                      ? 'bg-amber-500/20 border-amber-500 text-amber-100'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="text-[11px] font-bold">SAF + Diesel</div>
                  <div className="text-[9px] opacity-80">52% SAF / 36% RD</div>
                </button>
              </div>
            </div>

            <div className="h-px bg-slate-800/80" />

            {/* Biogas Feed & Synthesis Drivers */}
            <div className="space-y-3">
              <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400">
                2. Biogas Feed &amp; Synthesis Basis
              </div>
              <ParamInputRow
                label="Raw Biogas Feed"
                value={basis.biogasFlow_Nm3h ?? 10000}
                unit="Nm³/h"
                min={10}
                max={24000}
                step={(basis.biogasFlow_Nm3h ?? 10000) < 200 ? 1 : 500}
                hardMin={1}
                hardMax={200000}
                onChange={(v) => onChangeBasis({ biogasFlow_Nm3h: v })}
                hint="Type any flowrate (e.g. 10 Nm³/h pilot to 200k Nm³/h) — resizes plant live."
              />
              <ParamInputRow
                label="Biogas CH₄ Content"
                value={basis.biogasCH4_volPct ?? 60}
                unit="vol%"
                min={50}
                max={70}
                step={0.5}
                hardMin={35}
                hardMax={95}
                onChange={(v) => onChangeBasis({ biogasCH4_volPct: v })}
              />
              <ParamInputRow
                label="Reformer Outlet Temp"
                value={basis.reformerTemp_C ?? 880}
                unit="°C"
                min={820}
                max={930}
                step={5}
                hardMin={700}
                hardMax={1050}
                onChange={(v) => onChangeBasis({ reformerTemp_C: v })}
              />
              <ParamInputRow
                label="FT CO Conversion"
                value={basis.ftCOConversion_pct ?? 78}
                unit="%"
                min={65}
                max={88}
                step={1}
                hardMin={40}
                hardMax={96}
                onChange={(v) => onChangeBasis({ ftCOConversion_pct: v })}
              />
            </div>

            <div className="h-px bg-slate-800/80" />

            {/* Green H2 Electrolyzer Boost */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-purple-400 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> 3. Green H₂ e-SAF Boost
                </span>
                <label className="inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={basis.greenH2BoostEnabled ?? true}
                    onChange={(e) => onChangeBasis({ greenH2BoostEnabled: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-8 h-4 bg-slate-700 rounded-full peer peer-checked:bg-purple-600 relative after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:after:translate-x-4" />
                </label>
              </div>
              {(basis.greenH2BoostEnabled ?? true) && (
                <ParamInputRow
                  label="Electrolyzer Capacity"
                  value={basis.greenH2Boost_MW ?? 18}
                  unit="MWe"
                  min={0}
                  max={36}
                  step={(basis.greenH2Boost_MW ?? 18) < 1 ? 0.01 : 1}
                  hardMin={0}
                  hardMax={250}
                  onChange={(v) => onChangeBasis({ greenH2Boost_MW: v })}
                />
              )}
            </div>

            <div className="h-px bg-slate-800/80" />

            {/* Mechanical & Cooling Water Basis */}
            <div className="space-y-3">
              <div className="text-[10px] font-mono uppercase tracking-wider text-amber-400">
                4. Pressure, Cooling &amp; Margin
              </div>
              <ParamInputRow
                label="FT Reactor Pressure"
                value={basis.ftPressure_bara ?? 22}
                unit="bara"
                min={18}
                max={30}
                step={0.5}
                hardMin={10}
                hardMax={45}
                onChange={(v) => onChangeBasis({ ftPressure_bara: v })}
              />
              <ParamInputRow
                label="CW Supply Temp"
                value={basis.cwSupplyTemp_C}
                unit="°C"
                min={18}
                max={36}
                step={1}
                hardMin={5}
                hardMax={45}
                onChange={(v) => onChangeBasis({ cwSupplyTemp_C: v })}
              />
              <ParamInputRow
                label="CW Range ΔT"
                value={basis.cwDeltaT_C}
                unit="°C"
                min={6}
                max={16}
                step={1}
                hardMin={3}
                hardMax={25}
                onChange={(v) => onChangeBasis({ cwDeltaT_C: v })}
              />
              <ParamInputRow
                label="Sizing Design Margin"
                value={basis.designMargin_pct}
                unit="%"
                min={5}
                max={30}
                step={1}
                hardMin={0}
                hardMax={60}
                onChange={(v) => onChangeBasis({ designMargin_pct: v })}
              />
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
            {/* Amine-CO2CCS Quick Scale Presets & Direct Nominal TPD */}
            <div className="space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 flex items-center justify-between">
                <span>Amine-CO2CCS Presets (Editable)</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setEditingPresets((p) => !p)}
                    className={`flex items-center gap-0.5 ${
                      editingPresets ? 'text-cyan-400 font-bold' : 'text-slate-400 hover:text-slate-200'
                    }`}
                    title="Edit preset TPD values"
                  >
                    {editingPresets ? <Check className="w-3 h-3" /> : <Pencil className="w-3 h-3" />}
                    {editingPresets ? 'Done' : 'Edit'}
                  </button>
                  <button
                    onClick={() => {
                      setCo2Presets([20, 250, 500, 1000]);
                      setEditingPresets(false);
                      setTpdDraft(null);
                      onResetAll();
                    }}
                    className="text-slate-400 hover:text-slate-200 flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {co2Presets.map((tpd, idx) => {
                  const isActive = Math.abs(nominalCo2Tpd - tpd) < Math.max(0.5, tpd * 0.02);
                  return editingPresets ? (
                    <input
                      key={idx}
                      type="number"
                      min={0.5}
                      max={50000}
                      step="any"
                      value={tpd}
                      onChange={(e) => {
                        const parsed = parseFloat(e.target.value);
                        if (!Number.isNaN(parsed) && parsed > 0) {
                          setCo2Presets((prev) => prev.map((v, i) => (i === idx ? parsed : v)));
                        }
                      }}
                      className="w-full px-1 py-1 rounded text-[10px] font-mono text-center bg-slate-900 border border-cyan-500/60 text-cyan-300 focus:outline-none"
                    />
                  ) : (
                    <button
                      key={idx}
                      onClick={() => {
                        setTpdDraft(null);
                        applyCo2TargetTpd(tpd);
                      }}
                      className={`px-1 py-1 rounded text-[10px] font-mono border transition-colors ${
                        isActive
                          ? 'bg-blue-600/25 border-blue-500/60 text-blue-200 font-bold'
                          : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300'
                      }`}
                    >
                      {tpd} TPD
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-2 bg-slate-900/90 border border-slate-800 rounded-lg px-2.5 py-1.5">
                <span className="text-[11px] font-semibold text-blue-300">Nominal CO₂</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0.5}
                    max={50000}
                    step="any"
                    value={tpdDraft !== null ? tpdDraft : nominalCo2Tpd}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setTpdDraft(raw);
                      const parsed = parseFloat(raw);
                      if (!Number.isNaN(parsed) && Number.isFinite(parsed) && parsed >= 0.5) {
                        applyCo2TargetTpd(parsed);
                      }
                    }}
                    onBlur={() => setTpdDraft(null)}
                    aria-label="Nominal CO2 Capture TPD"
                    className="w-22 text-right font-mono font-bold text-xs px-1.5 py-0.5 rounded bg-slate-950 border border-blue-500/50 text-cyan-300 focus:outline-none focus:border-cyan-400"
                  />
                  <span className="text-[10px] font-mono text-slate-400">TPD</span>
                </div>
              </div>
            </div>

            <div className="h-px bg-slate-800/80" />

            {/* Dual-Mode CCUS Export Train Selector */}
            <div className="space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-pink-400 flex items-center gap-1">
                <Gauge className="w-3 h-3" /> 1. CO₂ Export Mode (PKG 6)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => onChangeBasis({ co2ExportMode: 'PIPELINE_150BAR' })}
                  className={`p-2 rounded-lg border text-left transition-all ${
                    basis.co2ExportMode === 'PIPELINE_150BAR'
                      ? 'bg-pink-500/20 border-pink-500 text-pink-100'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="text-[11px] font-bold">Pipeline 150b</div>
                  <div className="text-[9px] opacity-80">4-Stg + Dense Pump</div>
                </button>
                <button
                  onClick={() => onChangeBasis({ co2ExportMode: 'LIQUEFACTION_MINUS28C' })}
                  className={`p-2 rounded-lg border text-left transition-all ${
                    basis.co2ExportMode === 'LIQUEFACTION_MINUS28C'
                      ? 'bg-cyan-500/20 border-cyan-500 text-cyan-100'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="text-[11px] font-bold">Liquefy -28°C</div>
                  <div className="text-[9px] opacity-80">Chiller + 48h Bullets</div>
                </button>
              </div>
              {basis.co2ExportMode === 'PIPELINE_150BAR' && (
                <ParamInputRow
                  label="Pipeline Export P"
                  value={basis.pipelineExportP_bara}
                  unit="bara"
                  min={110}
                  max={180}
                  step={5}
                  hardMin={80}
                  hardMax={250}
                  onChange={(v) => onChangeBasis({ pipelineExportP_bara: v })}
                />
              )}
            </div>

            <div className="h-px bg-slate-800/80" />

            {/* Flue Gas & Capture Drivers */}
            <div className="space-y-3">
              <div className="text-[10px] font-mono uppercase tracking-wider text-blue-400">
                2. Flue Gas &amp; Capture Drivers
              </div>
              <ParamInputRow
                label="Nominal Flue Gas"
                value={basis.flueGasFlow_tph}
                unit="t/h"
                min={1}
                max={260}
                step={basis.flueGasFlow_tph < 20 ? 0.5 : 5}
                hardMin={0.1}
                hardMax={10000}
                onChange={(v) => onChangeBasis({ flueGasFlow_tph: v })}
                hint="Type any custom rate (pilot to commercial) — syncs live with Nominal TPD."
              />
              <ParamInputRow
                label="Flue Gas CO₂"
                value={basis.flueGasCO2_wtPct}
                unit="wt%"
                min={8}
                max={26}
                step={0.5}
                hardMin={3}
                hardMax={50}
                onChange={(v) => onChangeBasis({ flueGasCO2_wtPct: v })}
              />
              <ParamInputRow
                label="Flue Gas Inlet Temp"
                value={basis.flueGasTemp_C}
                unit="°C"
                min={60}
                max={180}
                step={5}
                hardMin={35}
                hardMax={300}
                onChange={(v) => onChangeBasis({ flueGasTemp_C: v })}
              />
              <ParamInputRow
                label="Capture Target"
                value={basis.captureTarget_pct}
                unit="%"
                min={80}
                max={98}
                step={0.5}
                hardMin={50}
                hardMax={99.5}
                onChange={(v) => onChangeBasis({ captureTarget_pct: v })}
              />
            </div>

            <div className="h-px bg-slate-800/80" />

            {/* Heat Pump Integration */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-purple-400 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> 3. Heat Pump Integration
                </span>
                <label className="inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={basis.heatPumpEnabled}
                    onChange={(e) => onChangeBasis({ heatPumpEnabled: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-8 h-4 bg-slate-700 rounded-full peer peer-checked:bg-purple-600 relative after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:after:translate-x-4" />
                </label>
              </div>
              {basis.heatPumpEnabled && (
                <>
                  <ParamInputRow
                    label="Heat Pump Share"
                    value={basis.heatPumpShare_pct}
                    unit="%"
                    min={5}
                    max={65}
                    step={1}
                    hardMin={0}
                    hardMax={90}
                    onChange={(v) => onChangeBasis({ heatPumpShare_pct: v })}
                  />
                  <ParamInputRow
                    label="Heat Pump COP"
                    value={basis.heatPumpCOP}
                    unit=""
                    min={2.2}
                    max={4.5}
                    step={0.1}
                    hardMin={1.5}
                    hardMax={6.5}
                    onChange={(v) => onChangeBasis({ heatPumpCOP: v })}
                  />
                </>
              )}
            </div>

            <div className="h-px bg-slate-800/80" />

            {/* Solvent, Thermal & Mechanical Parameters */}
            <div className="space-y-3">
              <div className="text-[10px] font-mono uppercase tracking-wider text-amber-400">
                4. Solvent, Cooling &amp; Mechanical
              </div>
              <ParamInputRow
                label="Amine Conc. (MEA)"
                value={basis.amineConc_wtPct}
                unit="wt%"
                min={20}
                max={40}
                step={1}
                hardMin={15}
                hardMax={50}
                onChange={(v) => onChangeBasis({ amineConc_wtPct: v })}
              />
              <ParamInputRow
                label="Lean Loading α_L"
                value={basis.leanLoading}
                unit="mol/m"
                min={0.15}
                max={0.30}
                step={0.01}
                hardMin={0.08}
                hardMax={0.35}
                onChange={(v) => onChangeBasis({ leanLoading: v })}
              />
              <ParamInputRow
                label="Rich Loading α_R"
                value={basis.richLoading}
                unit="mol/m"
                min={0.40}
                max={0.54}
                step={0.01}
                hardMin={0.36}
                hardMax={0.60}
                onChange={(v) => onChangeBasis({ richLoading: v })}
              />
              <ParamInputRow
                label="Specific Reboiler Duty"
                value={basis.specificReboilerDuty_GJpt}
                unit="GJ/t"
                min={2.6}
                max={3.8}
                step={0.05}
                hardMin={2.0}
                hardMax={5.5}
                onChange={(v) => onChangeBasis({ specificReboilerDuty_GJpt: v })}
              />
              <ParamInputRow
                label="Cross-HX Approach ΔT"
                value={basis.crossApproachDT_C}
                unit="°C"
                min={5}
                max={18}
                step={0.5}
                hardMin={3}
                hardMax={30}
                onChange={(v) => onChangeBasis({ crossApproachDT_C: v })}
              />
              <ParamInputRow
                label="Stripper Pressure"
                value={basis.stripperPressure_bara}
                unit="bara"
                min={1.4}
                max={2.6}
                step={0.1}
                hardMin={1.1}
                hardMax={4.5}
                onChange={(v) => onChangeBasis({ stripperPressure_bara: v })}
              />
              <ParamInputRow
                label="CW Supply Temp"
                value={basis.cwSupplyTemp_C}
                unit="°C"
                min={18}
                max={36}
                step={1}
                hardMin={5}
                hardMax={45}
                onChange={(v) => onChangeBasis({ cwSupplyTemp_C: v })}
              />
              <ParamInputRow
                label="CW Range ΔT"
                value={basis.cwDeltaT_C}
                unit="°C"
                min={6}
                max={16}
                step={1}
                hardMin={3}
                hardMax={25}
                onChange={(v) => onChangeBasis({ cwDeltaT_C: v })}
              />
              <ParamInputRow
                label="Sizing Design Margin"
                value={basis.designMargin_pct}
                unit="%"
                min={5}
                max={30}
                step={1}
                hardMin={0}
                hardMax={60}
                onChange={(v) => onChangeBasis({ designMargin_pct: v })}
              />
            </div>
          </div>
        )
      ) : (
        <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
          {highlightPackage && (
            <button
              onClick={() => onHighlightPackage(null)}
              className="w-full py-1 px-2 rounded text-[11px] font-mono bg-amber-500/20 text-amber-300 border border-amber-500/40"
            >
              Filter: {highlightPackage} (Clear)
            </button>
          )}
          {active.packages.map((pkg) => {
            const isOpen = expandedPkgs[pkg.id] ?? true;
            const pkgEq = active.equipment.filter((e) => e.subPackage === pkg.id);
            const isFocused = highlightPackage === pkg.id;
            return (
              <div key={pkg.id} className="rounded-lg border border-slate-800/80 bg-slate-900/50 overflow-hidden">
                <div className="flex items-center justify-between px-2 py-1.5 bg-slate-900">
                  <button
                    onClick={() => togglePkg(pkg.id)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 flex-1 text-left"
                  >
                    {isOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                    )}
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: pkg.color }} />
                    <span className="truncate">{pkg.shortName}</span>
                    <span className="text-[10px] font-mono text-slate-500">({pkgEq.length})</span>
                  </button>
                  <button
                    onClick={() => onHighlightPackage(isFocused ? null : pkg.id)}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-mono ${
                      isFocused
                        ? 'bg-cyan-500 text-slate-950 font-bold'
                        : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {isFocused ? 'SOLO' : 'Isolate'}
                  </button>
                </div>

                {isOpen && (
                  <div className="p-1 space-y-0.5">
                    {pkgEq.map((eq) => {
                      const isSel = selectedType === 'equipment' && selectedId === eq.id;
                      const dotColor =
                        eq.status === 'critical'
                          ? 'bg-red-500 animate-pulse'
                          : eq.status === 'warning'
                          ? 'bg-amber-400'
                          : 'bg-emerald-500';
                      return (
                        <button
                          key={eq.id}
                          onClick={() => onSelectEquipment(eq.id)}
                          className={`w-full flex items-center justify-between px-2 py-1 rounded text-left text-xs transition-colors ${
                            isSel
                              ? 'bg-blue-600/25 border border-blue-500/50 text-white'
                              : 'hover:bg-slate-800/70 text-slate-300 border border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />
                            <span className="font-mono font-bold text-[11px] text-cyan-300 shrink-0">
                              {eq.tag}
                            </span>
                            <span className="truncate text-[11px] text-slate-400">{eq.name}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
};
