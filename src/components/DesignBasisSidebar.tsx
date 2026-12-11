import React, { useState } from 'react';
import { DEFAULT_DESIGN_BASIS } from '../engine/constants';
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

interface SliderRowProps {
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
  hint?: string;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  unit,
  min,
  max,
  step,
  onChange,
  hint,
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-xs">
      <span className="text-slate-300 font-medium">{label}</span>
      <span className="font-mono font-bold text-cyan-300">
        {value} <span className="text-slate-500 font-normal">{unit}</span>
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
    />
    {hint && <div className="text-[10px] text-slate-500 leading-tight">{hint}</div>}
  </div>
);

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
  const [expandedPkgs, setExpandedPkgs] = useState<Record<string, boolean>>({
    CORE: true,
    CO2_COND: true,
    STEAM: true,
    HEATPUMP: true,
    COOLING: true,
    UTILITIES: true,
  });

  const { basis, active } = model;

  const togglePkg = (id: string) =>
    setExpandedPkgs((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <aside className="w-72 shrink-0 bg-slate-950 border-r border-slate-800 flex flex-col overflow-hidden">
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
        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          {/* Quick Scale Presets */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 flex items-center justify-between">
              <span>Quick Plant Scale</span>
              <button
                onClick={onResetAll}
                className="text-slate-400 hover:text-slate-200 flex items-center gap-1"
              >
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

          {/* Dual-Mode CCUS Export Train Selector (Phase 2!) */}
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
              <SliderRow
                label="Pipeline Export Pressure"
                value={basis.pipelineExportP_bara}
                unit="bara"
                min={110}
                max={180}
                step={5}
                onChange={(v) => onChangeBasis({ pipelineExportP_bara: v })}
              />
            )}
          </div>

          <div className="h-px bg-slate-800/80" />

          {/* Process Feed & Capture Drivers */}
          <div className="space-y-3">
            <div className="text-[10px] font-mono uppercase tracking-wider text-blue-400">
              2. Flue Gas &amp; Capture Drivers
            </div>
            <SliderRow
              label="Nominal Flue Gas"
              value={basis.flueGasFlow_tph}
              unit="t/h"
              min={50}
              max={260}
              step={5}
              onChange={(v) => onChangeBasis({ flueGasFlow_tph: v })}
              hint="Resizes Absorber/Stripper Ø, Compressor, Pumps & Pipes live."
            />
            <SliderRow
              label="Flue Gas CO₂"
              value={basis.flueGasCO2_wtPct}
              unit="wt%"
              min={8}
              max={26}
              step={0.5}
              onChange={(v) => onChangeBasis({ flueGasCO2_wtPct: v })}
            />
            <SliderRow
              label="Capture Target"
              value={basis.captureTarget_pct}
              unit="%"
              min={80}
              max={98}
              step={1}
              onChange={(v) => onChangeBasis({ captureTarget_pct: v })}
              hint="Higher capture % increases Absorber NTU packing height."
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
                <SliderRow
                  label="Reboiler Heat Pump Share"
                  value={basis.heatPumpShare_pct}
                  unit="%"
                  min={5}
                  max={65}
                  step={5}
                  onChange={(v) => onChangeBasis({ heatPumpShare_pct: v })}
                />
                <SliderRow
                  label="Heat Pump COP"
                  value={basis.heatPumpCOP}
                  unit=""
                  min={2.2}
                  max={4.5}
                  step={0.1}
                  onChange={(v) => onChangeBasis({ heatPumpCOP: v })}
                />
              </>
            )}
          </div>

          <div className="h-px bg-slate-800/80" />

          {/* Solvent & Mechanical Basis */}
          <div className="space-y-3">
            <div className="text-[10px] font-mono uppercase tracking-wider text-amber-400">
              4. Solvent &amp; Mechanical Basis
            </div>
            <SliderRow
              label="Specific Reboiler Duty"
              value={basis.specificReboilerDuty_GJpt}
              unit="GJ/t"
              min={2.6}
              max={3.8}
              step={0.1}
              onChange={(v) => onChangeBasis({ specificReboilerDuty_GJpt: v })}
            />
            <SliderRow
              label="Cross-HX Approach ΔT"
              value={basis.crossApproachDT_C}
              unit="°C"
              min={5}
              max={18}
              step={1}
              onChange={(v) => onChangeBasis({ crossApproachDT_C: v })}
            />
            <SliderRow
              label="Stripper Operating P"
              value={basis.stripperPressure_bara}
              unit="bara"
              min={1.4}
              max={2.6}
              step={0.1}
              onChange={(v) => onChangeBasis({ stripperPressure_bara: v })}
            />
            <SliderRow
              label="Sizing Design Margin"
              value={basis.designMargin_pct}
              unit="%"
              min={5}
              max={30}
              step={5}
              onChange={(v) => onChangeBasis({ designMargin_pct: v })}
            />
          </div>
        </div>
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
            const isOpen = expandedPkgs[pkg.id];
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
