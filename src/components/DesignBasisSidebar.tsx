import React, { useState } from 'react';
import { DesignBasis, SolvedPlantModel, SubPackageId } from '../engine/types';
import {
  ChevronDown,
  ChevronRight,
  FolderTree,
  Gauge,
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

  const { basis, active } = model;
  const isSaf = model.plantId === 'BIOGAS_SAF';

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
        isSaf ? (
          <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
            {/* Biogas-SAF Quick Scale Presets */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 flex items-center justify-between">
                <span>Biogas-SAF Presets (Editable)</span>
                <button onClick={onResetAll} className="text-slate-400 hover:text-slate-200 flex items-center gap-1">
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  onClick={() => onChangeBasis({ biogasFlow_Nm3h: 5000, greenH2Boost_MW: 9 })}
                  className="px-2 py-1 rounded text-[10px] font-mono bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300"
                >
                  5k Nm³/h
                </button>
                <button
                  onClick={() => onChangeBasis({ biogasFlow_Nm3h: 10000, greenH2Boost_MW: 18 })}
                  className="px-2 py-1 rounded text-[10px] font-mono bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300"
                >
                  10k Nm³/h
                </button>
                <button
                  onClick={() => onChangeBasis({ biogasFlow_Nm3h: 20000, greenH2Boost_MW: 32 })}
                  className="px-2 py-1 rounded text-[10px] font-mono bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300"
                >
                  20k Nm³/h
                </button>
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
                min={4000}
                max={24000}
                step={500}
                hardMin={500}
                hardMax={200000}
                onChange={(v) => onChangeBasis({ biogasFlow_Nm3h: v })}
                hint="Type any flowrate or slide — resizes Reformer, FT & Fractionator live."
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
                  min={4}
                  max={36}
                  step={1}
                  hardMin={0.5}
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
            {/* Amine-CO2CCS Quick Scale Presets */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 flex items-center justify-between">
                <span>Amine-CO2CCS Presets (Editable)</span>
                <button onClick={onResetAll} className="text-slate-400 hover:text-slate-200 flex items-center gap-1">
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  onClick={() => onChangeBasis({ flueGasFlow_tph: 65, captureTarget_pct: 90 })}
                  className="px-2 py-1 rounded text-[10px] font-mono bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300"
                >
                  250 TPD
                </button>
                <button
                  onClick={() => onChangeBasis({ flueGasFlow_tph: 125, captureTarget_pct: 90 })}
                  className="px-2 py-1 rounded text-[10px] font-mono bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300"
                >
                  500 TPD
                </button>
                <button
                  onClick={() => onChangeBasis({ flueGasFlow_tph: 230, captureTarget_pct: 94 })}
                  className="px-2 py-1 rounded text-[10px] font-mono bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300"
                >
                  1000 TPD
                </button>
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
                min={50}
                max={260}
                step={5}
                hardMin={10}
                hardMax={2000}
                onChange={(v) => onChangeBasis({ flueGasFlow_tph: v })}
                hint="Type any custom rate or slide to scale entire 3D plant."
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
