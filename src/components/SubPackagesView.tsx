import React from 'react';
import { getPackageColor } from '../engine/plantRegistry';
import { exportVendorRFQMarkdown } from '../engine/exporters';
import { SolvedPlantModel, SubPackageId } from '../engine/types';
import {
  ArrowRight,
  Box,
  Building2,
  Cpu,
  Download,
  Eye,
  Flame,
  Package,
  Plug,
  Zap,
} from 'lucide-react';

interface SubPackagesViewProps {
  model: SolvedPlantModel;
  onChangeVendor: (pkgId: SubPackageId, vendor: string) => void;
  onReassignEquipment: (eqId: string, newPkg: SubPackageId) => void;
  onInspectIn3D: (pkgId: SubPackageId) => void;
  onSelectEquipment: (eqId: string) => void;
  onSelectStream: (streamId: string) => void;
}

export const SubPackagesView: React.FC<SubPackagesViewProps> = ({
  model,
  onChangeVendor,
  onReassignEquipment,
  onInspectIn3D,
  onSelectEquipment,
  onSelectStream,
}) => {
  const { packages, equipment, tiePoints } = model.active;
  const packageIds = packages.map((p) => p.id);

  return (
    <div className="w-full h-full overflow-y-auto bg-[#080d1a] p-5 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
            <Package className="w-5 h-5 text-cyan-400" />
            Smart Sub-Package Divisions & Vendor Interface Management
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Automatically partitions the 3D plant graph into modular vendor scopes, computes 3D keep-out envelopes, and extracts managed Battery-Limit Tie-Points on every cut edge.
          </p>
        </div>
        <div className="flex items-center gap-4 bg-slate-900 border border-slate-800 rounded-lg px-4 py-2 text-xs">
          <div>
            <div className="text-slate-400">Active Packages</div>
            <div className="text-base font-bold font-mono text-slate-100">{packages.length}</div>
          </div>
          <div className="h-7 w-px bg-slate-800" />
          <div>
            <div className="text-slate-400">Auto-Cut Tie-Points</div>
            <div className="text-base font-bold font-mono text-amber-400">{tiePoints.length}</div>
          </div>
          <div className="h-7 w-px bg-slate-800" />
          <div>
            <div className="text-slate-400">Total Installed CAPEX</div>
            <div className="text-base font-bold font-mono text-emerald-400">
              ${model.active.kpis.totalCapex_MUSD}M
            </div>
          </div>
        </div>
      </div>

      {/* Package Cards Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {packages.map((pkg) => {
          const pkgEquipment = equipment.filter((e) => e.subPackage === pkg.id);
          const isBypassedPkg =
            (pkg.id === 'HEATPUMP' && !model.basis.heatPumpEnabled) ||
            (pkg.id === 'UTILITIES_H2' && !model.basis.greenH2BoostEnabled);

          return (
            <div
              key={pkg.id}
              className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden flex flex-col shadow-lg"
            >
              {/* Top Color Accent Header */}
              <div
                className="px-4 py-3 border-b border-slate-800 flex items-start justify-between gap-3"
                style={{ borderTop: `3px solid ${pkg.color}` }}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded"
                      style={{
                        backgroundColor: `${pkg.color}25`,
                        color: pkg.color,
                        border: `1px solid ${pkg.color}66`,
                      }}
                    >
                      {pkg.id}
                    </span>
                    <h3 className="text-sm font-bold text-slate-100">{pkg.name}</h3>
                    {isBypassedPkg && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                        BYPASSED
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">{pkg.scopeDescription}</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => onInspectIn3D(pkg.id)}
                    className="px-2 py-1 rounded text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-cyan-300 flex items-center gap-1"
                    title="Isolate package 3D envelope"
                  >
                    <Eye className="w-3.5 h-3.5" /> 3D Scope
                  </button>
                  <button
                    onClick={() => exportVendorRFQMarkdown(model, pkg.id)}
                    className="px-2 py-1 rounded text-[11px] font-medium bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1"
                    title="Download Vendor RFQ Specification"
                  >
                    <Download className="w-3.5 h-3.5" /> RFQ Spec
                  </button>
                </div>
              </div>

              {/* Vendor Assignment Row */}
              <div className="px-4 py-2.5 bg-slate-950/60 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <Building2 className="w-3.5 h-3.5 text-slate-500" />
                  <span>Vendor ({pkg.vendorCategory}):</span>
                </div>
                <select
                  value={pkg.selectedVendor}
                  onChange={(e) => onChangeVendor(pkg.id, e.target.value)}
                  className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 font-medium"
                >
                  {pkg.vendorOptions.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              {/* Key Metrics Strip */}
              <div className="grid grid-cols-5 divide-x divide-slate-800 border-b border-slate-800 text-center py-2 bg-slate-900/40">
                <div className="px-2">
                  <div className="text-[10px] text-slate-500 flex items-center justify-center gap-1">
                    <Box className="w-3 h-3" /> Footprint
                  </div>
                  <div className="text-xs font-mono font-bold text-slate-200">
                    {pkg.envelope3D.footprint_m2} m²
                  </div>
                </div>
                <div className="px-2">
                  <div className="text-[10px] text-slate-500 flex items-center justify-center gap-1">
                    <Flame className="w-3 h-3" /> Thermal
                  </div>
                  <div className="text-xs font-mono font-bold text-orange-300">
                    {pkg.totalThermalDuty_MW} MW
                  </div>
                </div>
                <div className="px-2">
                  <div className="text-[10px] text-slate-500 flex items-center justify-center gap-1">
                    <Zap className="w-3 h-3" /> Power
                  </div>
                  <div className="text-xs font-mono font-bold text-amber-300">
                    {Math.round(pkg.totalPower_kW)} kW
                  </div>
                </div>
                <div className="px-2">
                  <div className="text-[10px] text-slate-500 flex items-center justify-center gap-1">
                    <Cpu className="w-3 h-3" /> I/O Pts
                  </div>
                  <div className="text-xs font-mono font-bold text-cyan-300">{pkg.ioCount}</div>
                </div>
                <div className="px-2">
                  <div className="text-[10px] text-slate-500">Equip. Cost</div>
                  <div className="text-xs font-mono font-bold text-emerald-400">
                    ${pkg.totalCapex_kUSD.toLocaleString()}k
                  </div>
                </div>
              </div>

              {/* Assigned Equipment List with Live Reassignment */}
              <div className="p-3 flex-1 space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                  <span>Assigned Equipment ({pkgEquipment.length})</span>
                  <span>Reassign Scope → Auto-Updates Tie-Points</span>
                </div>
                {pkgEquipment.length === 0 ? (
                  <div className="text-xs text-slate-500 italic py-2">No equipment assigned to this package.</div>
                ) : (
                  <div className="space-y-1">
                    {pkgEquipment.map((eq) => (
                      <div
                        key={eq.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-slate-950/70 border border-slate-800/80 hover:border-slate-700"
                      >
                        <button
                          onClick={() => onSelectEquipment(eq.id)}
                          className="flex items-center gap-2 text-left min-w-0 flex-1"
                        >
                          <span className="font-mono text-xs font-bold text-blue-400 shrink-0">
                            {eq.tag}
                          </span>
                          <span className="text-xs text-slate-300 truncate">{eq.name}</span>
                        </button>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] font-mono text-slate-500">
                            ${eq.capex_kUSD}k
                          </span>
                          <select
                            value={eq.subPackage}
                            onChange={(e) =>
                              onReassignEquipment(eq.id, e.target.value as SubPackageId)
                            }
                            className="bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-[10px] font-mono text-slate-300"
                          >
                            {packageIds.map((pid) => (
                              <option key={pid} value={pid}>
                                {pid}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Tie-Point Pills */}
              <div className="px-3 py-2 bg-slate-950/50 border-t border-slate-800/80 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] text-slate-500 flex items-center gap-1 mr-1">
                  <Plug className="w-3 h-3 text-amber-400" /> Interfaces:
                </span>
                {[...pkg.tiePointsIn, ...pkg.tiePointsOut].length === 0 ? (
                  <span className="text-[10px] text-slate-600">Electrical / Control Only</span>
                ) : (
                  [...pkg.tiePointsIn, ...pkg.tiePointsOut].map((tp) => (
                    <button
                      key={`${pkg.id}-${tp.id}`}
                      onClick={() => onSelectStream(tp.streamId)}
                      className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-amber-500/15 border border-amber-500/40 text-amber-300 hover:bg-amber-500/25"
                    >
                      {tp.id} ({tp.toPackage === pkg.id ? 'IN' : 'OUT'} {tp.nominalSize_in}&quot;)
                    </button>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Managed Battery-Limit Tie-Point Interface Schedule */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden shadow-xl">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <Plug className="w-4 h-4 text-amber-400" />
              Auto-Derived Battery-Limit Tie-Point Interface Schedule
            </h3>
            <p className="text-[11px] text-slate-400">
              Generated automatically whenever a piping stream crosses between two different Sub-Packages.
            </p>
          </div>
          <span className="text-xs font-mono text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded">
            {tiePoints.length} Active Boundary Cuts
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-950 text-slate-400 font-mono text-[11px] uppercase border-b border-slate-800">
              <tr>
                <th className="px-3 py-2.5">Tie-Point</th>
                <th className="px-3 py-2.5">Scope Handover</th>
                <th className="px-3 py-2.5">Line Number</th>
                <th className="px-3 py-2.5">Fluid Service</th>
                <th className="px-3 py-2.5 text-right">Size / Flange</th>
                <th className="px-3 py-2.5 text-right">Active Flow</th>
                <th className="px-3 py-2.5 text-right">Design P / T</th>
                <th className="px-3 py-2.5 text-right">3D Battery-Limit (X,Y,Z)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono">
              {tiePoints.map((tp) => (
                <tr
                  key={tp.id}
                  onClick={() => onSelectStream(tp.streamId)}
                  className="hover:bg-slate-800/50 cursor-pointer"
                >
                  <td className="px-3 py-2 font-bold text-amber-400">{tp.id}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span
                        className="px-1.5 py-0.5 rounded font-bold"
                        style={{
                          color: getPackageColor(model, tp.fromPackage),
                          backgroundColor: `${getPackageColor(model, tp.fromPackage)}20`,
                        }}
                      >
                        {tp.fromPackage}
                      </span>
                      <ArrowRight className="w-3 h-3 text-slate-500" />
                      <span
                        className="px-1.5 py-0.5 rounded font-bold"
                        style={{
                          color: getPackageColor(model, tp.toPackage),
                          backgroundColor: `${getPackageColor(model, tp.toPackage)}20`,
                        }}
                      >
                        {tp.toPackage}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-cyan-300">{tp.lineNumber}</td>
                  <td className="px-3 py-2 font-sans text-slate-200">{tp.fluid}</td>
                  <td className="px-3 py-2 text-right text-slate-300">
                    {tp.nominalSize_in}&quot; · {tp.flangeRating}
                  </td>
                  <td className="px-3 py-2 text-right text-slate-100">{tp.nominalFlow_tph} t/h</td>
                  <td className="px-3 py-2 text-right text-slate-300">
                    {tp.designPressure_bara} bara / {tp.designTemp_C}°C
                  </td>
                  <td className="px-3 py-2 text-right text-slate-400">
                    ({tp.coord3D.x}, {tp.coord3D.y}, {tp.coord3D.z}) m
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
