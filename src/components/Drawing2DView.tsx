import React, { useState } from 'react';
import { CASE_MAP, SUB_PACKAGE_META } from '../engine/constants';
import { exportPlotPlanDXF } from '../engine/exporters';
import { SolvedPlantModel } from '../engine/types';
import { Download, FileCode2, Layers, Ruler } from 'lucide-react';

type SheetType = 'PLOT_PLAN' | 'ELEVATION' | 'ISOMETRIC';

interface Drawing2DViewProps {
  model: SolvedPlantModel;
  revLabel?: string;
  selectedId: string | null;
  selectedType: 'equipment' | 'stream' | null;
  onSelectEquipment: (id: string) => void;
  onSelectStream: (id: string) => void;
}

export const Drawing2DView: React.FC<Drawing2DViewProps> = ({
  model,
  revLabel = 'REV 0A (IFR)',
  selectedId,
  selectedType,
  onSelectEquipment,
  onSelectStream,
}) => {
  const [sheet, setSheet] = useState<SheetType>('PLOT_PLAN');
  const [isoStreamId, setIsoStreamId] = useState<string>('S-04');

  const activeIsoId =
    selectedType === 'stream' && selectedId ? selectedId : isoStreamId;

  const { equipment, streams, packages, tiePoints } = model.active;
  const eqMap = Object.fromEntries(equipment.map((e) => [e.id, e]));
  const activeCase = CASE_MAP[model.activeCaseId];

  const downloadSVG = () => {
    const el = document.getElementById('superche-2d-cad-svg');
    if (!el) return;
    const blob = new Blob([el.outerHTML], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SuperChE_2D_${sheet}_${model.activeCaseId}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // World X (-28..+32) -> SVG X (80..1040); World Z (-24..+20) -> SVG Y (56..544)
  const mapPlanX = (wx: number) => 80 + ((wx + 28) / 60) * 960;
  const mapPlanZ = (wz: number) => 56 + ((wz + 24) / 44) * 488;
  const scaleX = 960 / 60;
  const scaleZ = 488 / 44;

  // Elevation: World X (-28..+28) -> SVG X (80..1040); World Y (0..32) -> SVG Y (510..70)
  const mapElevY = (wy: number) => 510 - (wy / 32) * 440;
  const scaleY = 440 / 32;

  // Selected stream for Isometric sheet
  const isoStream = streams.find((s) => s.id === activeIsoId) ?? streams[0];
  const isoFrom = eqMap[isoStream.fromId];
  const isoTo = eqMap[isoStream.toId];

  return (
    <div className="w-full h-full flex flex-col bg-[#0a0f1d] overflow-hidden select-none">
      {/* CAD Sheet Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-slate-800 bg-slate-900/90">
        <div className="flex items-center gap-2">
          <Ruler className="w-4 h-4 text-amber-400" />
          <span className="text-sm font-semibold text-slate-100 mr-2">
            2D CAD Drawings (Auto-Projected from 3D)
          </span>
          <div className="flex bg-slate-950 rounded-md p-0.5 border border-slate-800">
            <button
              onClick={() => setSheet('PLOT_PLAN')}
              className={`px-2.5 py-1 rounded text-xs font-medium ${
                sheet === 'PLOT_PLAN' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Plot Plan (GA)
            </button>
            <button
              onClick={() => setSheet('ELEVATION')}
              className={`px-2.5 py-1 rounded text-xs font-medium ${
                sheet === 'ELEVATION' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              North Elevation
            </button>
            <button
              onClick={() => setSheet('ISOMETRIC')}
              className={`px-2.5 py-1 rounded text-xs font-medium ${
                sheet === 'ISOMETRIC' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Piping Isometric
            </button>
          </div>

          {sheet === 'ISOMETRIC' && (
            <select
              value={isoStream.id}
              onChange={(e) => {
                setIsoStreamId(e.target.value);
                onSelectStream(e.target.value);
              }}
              className="ml-2 bg-slate-950 border border-slate-700 text-xs font-mono text-slate-200 rounded px-2 py-1"
            >
              {streams.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id} · {s.lineNumber} ({s.fromId} → {s.toId})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => exportPlotPlanDXF(model)}
            className="px-2.5 py-1 rounded text-xs font-medium bg-amber-600 hover:bg-amber-500 text-white flex items-center gap-1"
          >
            <FileCode2 className="w-3.5 h-3.5" /> Export AutoCAD DXF
          </button>
          <button
            onClick={downloadSVG}
            className="px-2.5 py-1 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> Export SVG Sheet
          </button>
        </div>
      </div>

      {/* Drawing Canvas */}
      <div className="flex-1 overflow-auto p-3 flex items-center justify-center">
        <svg
          id="superche-2d-cad-svg"
          viewBox="0 0 1160 660"
          className="w-full h-full max-w-[1360px] max-h-[790px] bg-[#0b1325] border-2 border-slate-600 rounded shadow-2xl"
        >
          {/* Outer CAD Drawing Border */}
          <rect x={16} y={16} width={1128} height={628} fill="none" stroke="#94a3b8" strokeWidth={1.6} />
          <rect x={22} y={22} width={1116} height={616} fill="none" stroke="#475569" strokeWidth={0.8} />

          {/* ================= SHEET 1: 2D PLOT PLAN / GA ================= */}
          {sheet === 'PLOT_PLAN' && (
            <g>
              {/* Structural Column Grid A-G (X) and 1-5 (Z) */}
              {['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((col, i) => {
                const wx = -24 + i * 8;
                const sx = mapPlanX(wx);
                return (
                  <g key={col}>
                    <line x1={sx} y1={46} x2={sx} y2={548} stroke="#1e293b" strokeDasharray="6 4" strokeWidth={1} />
                    <circle cx={sx} cy={38} r={9} fill="#0f172a" stroke="#64748b" strokeWidth={1} />
                    <text x={sx} y={41} textAnchor="middle" fill="#cbd5e1" fontSize={9} fontFamily="JetBrains Mono, monospace">
                      {col}
                    </text>
                    <text x={sx} y={558} textAnchor="middle" fill="#64748b" fontSize={8} fontFamily="JetBrains Mono, monospace">
                      E {wx >= 0 ? `+${wx}` : wx}m
                    </text>
                  </g>
                );
              })}

              {['1', '2', '3', '4', '5'].map((row, i) => {
                const wz = -14 + i * 8;
                const sy = mapPlanZ(wz);
                return (
                  <g key={row}>
                    <line x1={68} y1={sy} x2={1060} y2={sy} stroke="#1e293b" strokeDasharray="6 4" strokeWidth={1} />
                    <circle cx={54} cy={sy} r={9} fill="#0f172a" stroke="#64748b" strokeWidth={1} />
                    <text x={54} y={sy + 3} textAnchor="middle" fill="#cbd5e1" fontSize={9} fontFamily="JetBrains Mono, monospace">
                      {row}
                    </text>
                  </g>
                );
              })}

              {/* Main East-West Pipe Rack Footprint */}
              <rect
                x={mapPlanX(-18)}
                y={mapPlanZ(9)}
                width={36 * scaleX}
                height={2.2 * scaleZ}
                fill="#334155"
                fillOpacity={0.35}
                stroke="#64748b"
                strokeWidth={1}
                strokeDasharray="4 2"
              />
              <text
                x={mapPlanX(0)}
                y={mapPlanZ(10.3)}
                textAnchor="middle"
                fill="#94a3b8"
                fontSize={8.5}
                fontFamily="JetBrains Mono, monospace"
              >
                MAIN PIPE RACK — EL +3.60m (BOS)
              </text>

              {/* Sub-Package Battery-Limit Polygons */}
              {packages.map((pkg) => {
                if (pkg.equipmentIds.length === 0) return null;
                const x1 = mapPlanX(pkg.envelope3D.minX);
                const y1 = mapPlanZ(pkg.envelope3D.minZ);
                const w = (pkg.envelope3D.maxX - pkg.envelope3D.minX) * scaleX;
                const h = (pkg.envelope3D.maxZ - pkg.envelope3D.minZ) * scaleZ;
                return (
                  <g key={pkg.id}>
                    <rect
                      x={x1}
                      y={y1}
                      width={w}
                      height={h}
                      fill={pkg.color}
                      fillOpacity={0.07}
                      stroke={pkg.color}
                      strokeWidth={1.3}
                      strokeDasharray="8 4"
                    />
                    <text
                      x={x1 + 5}
                      y={y1 + 12}
                      fill={pkg.color}
                      fontSize={8.5}
                      fontWeight="bold"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {pkg.id}: {pkg.envelope3D.footprint_m2} m²
                    </text>
                  </g>
                );
              })}

              {/* Piping Centerlines */}
              {streams.map((s) => {
                const a = eqMap[s.fromId];
                const b = eqMap[s.toId];
                if (!a || !b) return null;
                const isSel = selectedType === 'stream' && selectedId === s.id;
                const x1 = mapPlanX(a.position.x);
                const y1 = mapPlanZ(a.position.z);
                const x2 = mapPlanX(b.position.x);
                const y2 = mapPlanZ(b.position.z);
                const mx = (x1 + x2) / 2;
                return (
                  <path
                    key={s.id}
                    d={`M ${x1} ${y1} L ${mx} ${y1} L ${mx} ${y2} L ${x2} ${y2}`}
                    fill="none"
                    stroke={isSel ? '#fbbf24' : s.isReliefLine ? '#ef4444' : '#38bdf8'}
                    strokeWidth={isSel ? 2.6 : 1.1}
                    strokeOpacity={s.activeInCase ? 0.75 : 0.25}
                    className="cursor-pointer"
                    onClick={() => onSelectStream(s.id)}
                  />
                );
              })}

              {/* Equipment 2D Projected Footprints */}
              {equipment.map((eq) => {
                const cx = mapPlanX(eq.position.x);
                const cy = mapPlanZ(eq.position.z);
                const isSel = selectedType === 'equipment' && selectedId === eq.id;
                const stroke = isSel ? '#fbbf24' : '#e2e8f0';
                const fill = SUB_PACKAGE_META[eq.subPackage].color;

                return (
                  <g
                    key={eq.id}
                    className="cursor-pointer"
                    onClick={() => onSelectEquipment(eq.id)}
                  >
                    {eq.kind === 'column' || eq.kind === 'tank' || eq.kind === 'psv' ? (
                      <g>
                        <circle
                          cx={cx}
                          cy={cy}
                          r={Math.max(7, ((eq.geometry.diameter_m ?? 1.4) / 2) * scaleX)}
                          fill={fill}
                          fillOpacity={0.35}
                          stroke={stroke}
                          strokeWidth={isSel ? 2.2 : 1.3}
                        />
                        {/* Centerline crosshairs */}
                        <line x1={cx - 10} y1={cy} x2={cx + 10} y2={cy} stroke="#94a3b8" strokeWidth={0.6} />
                        <line x1={cx} y1={cy - 10} x2={cx} y2={cy + 10} stroke="#94a3b8" strokeWidth={0.6} />
                      </g>
                    ) : (
                      <rect
                        x={cx - (eq.geometry.boundingBox.width * scaleX) / 2}
                        y={cy - (eq.geometry.boundingBox.depth * scaleZ) / 2}
                        width={Math.max(14, eq.geometry.boundingBox.width * scaleX)}
                        height={Math.max(10, eq.geometry.boundingBox.depth * scaleZ)}
                        fill={fill}
                        fillOpacity={0.3}
                        stroke={stroke}
                        strokeWidth={isSel ? 2.2 : 1.3}
                      />
                    )}
                    <text
                      x={cx}
                      y={cy - (eq.geometry.boundingBox.depth * scaleZ) / 2 - 4}
                      textAnchor="middle"
                      fill={isSel ? '#fbbf24' : '#f8fafc'}
                      fontSize={9}
                      fontWeight="bold"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {eq.tag}
                    </text>
                  </g>
                );
              })}

              {/* Tie-Point Callouts */}
              {tiePoints.map((tp) => {
                const tx = mapPlanX(tp.coord3D.x);
                const ty = mapPlanZ(tp.coord3D.z);
                return (
                  <g key={tp.id} transform={`translate(${tx}, ${ty})`}>
                    <polygon points="0,-6 6,0 0,6 -6,0" fill="#f59e0b" stroke="#fff" strokeWidth={0.8} />
                    <text x={8} y={3} fill="#fcd34d" fontSize={7.8} fontFamily="JetBrains Mono, monospace">
                      {tp.id}
                    </text>
                  </g>
                );
              })}

              {/* North Arrow */}
              <g transform="translate(1095, 78)">
                <circle r={20} fill="#0f172a" stroke="#64748b" strokeWidth={1} />
                <polygon points="0,-16 6,8 0,3 -6,8" fill="#e2e8f0" />
                <text y={-24} textAnchor="middle" fill="#e2e8f0" fontSize={10} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                  N
                </text>
              </g>
            </g>
          )}

          {/* ================= SHEET 2: NORTH ELEVATION VIEW ================= */}
          {sheet === 'ELEVATION' && (
            <g>
              {/* Elevation Reference Lines */}
              {[0, 5, 10, 15, 20, 25, 30].map((el) => {
                const sy = mapElevY(el);
                return (
                  <g key={el}>
                    <line
                      x1={76}
                      y1={sy}
                      x2={1060}
                      y2={sy}
                      stroke={el === 0 ? '#94a3b8' : '#1e293b'}
                      strokeWidth={el === 0 ? 2 : 1}
                      strokeDasharray={el === 0 ? undefined : '5 4'}
                    />
                    <text x={68} y={sy + 3} textAnchor="end" fill="#94a3b8" fontSize={8.5} fontFamily="JetBrains Mono, monospace">
                      EL +{el.toFixed(1)}m
                    </text>
                  </g>
                );
              })}

              {/* Pipe Rack Elevation Line */}
              <line
                x1={mapPlanX(-18)}
                y1={mapElevY(3.6)}
                x2={mapPlanX(18)}
                y2={mapElevY(3.6)}
                stroke="#38bdf8"
                strokeWidth={1.6}
                strokeDasharray="6 3"
              />
              <text x={mapPlanX(0)} y={mapElevY(3.6) - 4} textAnchor="middle" fill="#38bdf8" fontSize={8} fontFamily="JetBrains Mono, monospace">
                PIPE RACK BOS EL +3.60m
              </text>

              {/* Projected Equipment Profiles sorted back-to-front by Z */}
              {[...equipment]
                .sort((a, b) => a.position.z - b.position.z)
                .map((eq) => {
                  const cx = mapPlanX(eq.position.x);
                  const w = Math.max(12, eq.geometry.boundingBox.width * scaleX);
                  const h = Math.max(10, eq.geometry.boundingBox.height * scaleY);
                  const baseY = mapElevY(eq.position.y);
                  const topY = baseY - h;
                  const isSel = selectedType === 'equipment' && selectedId === eq.id;
                  const color = SUB_PACKAGE_META[eq.subPackage].color;

                  return (
                    <g
                      key={eq.id}
                      className="cursor-pointer"
                      onClick={() => onSelectEquipment(eq.id)}
                    >
                      <rect
                        x={cx - w / 2}
                        y={topY}
                        width={w}
                        height={h}
                        rx={eq.kind === 'column' ? w / 2.2 : 2}
                        fill={color}
                        fillOpacity={0.28}
                        stroke={isSel ? '#fbbf24' : '#e2e8f0'}
                        strokeWidth={isSel ? 2.4 : 1.2}
                      />
                      {/* Height dimension callout for major vertical equipment */}
                      {(eq.kind === 'column' || eq.kind === 'coolingtower' || eq.kind === 'boiler' || eq.kind === 'tank') && (
                        <g>
                          <line x1={cx} y1={topY - 14} x2={cx} y2={topY - 2} stroke="#94a3b8" strokeWidth={0.8} />
                          <text
                            x={cx}
                            y={topY - 17}
                            textAnchor="middle"
                            fill={isSel ? '#fbbf24' : '#f8fafc'}
                            fontSize={8.5}
                            fontWeight="bold"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {eq.tag} (EL +{(eq.position.y + eq.geometry.boundingBox.height).toFixed(1)}m)
                          </text>
                        </g>
                      )}
                      {eq.kind !== 'column' && eq.kind !== 'coolingtower' && eq.kind !== 'boiler' && eq.kind !== 'tank' && (
                        <text
                          x={cx}
                          y={topY - 4}
                          textAnchor="middle"
                          fill={isSel ? '#fbbf24' : '#cbd5e1'}
                          fontSize={7.8}
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {eq.tag}
                        </text>
                      )}
                    </g>
                  );
                })}
            </g>
          )}

          {/* ================= SHEET 3: AUTO PIPING ISOMETRIC ================= */}
          {sheet === 'ISOMETRIC' && isoFrom && isoTo && (() => {
            // Project exact 3D pipe waypoints (including custom routes & Thermal U-Loops!) at 30° isometric
            const pts3D = isoStream.waypoints;
            const startY = pts3D[0]?.y ?? 2.0;
            const endY = pts3D[pts3D.length - 1]?.y ?? 2.0;

            // Center & normalize isometric projection
            const cos30 = 0.866;
            const sin30 = 0.5;
            const raw2D = pts3D.map((p) => ({
              u: (p.x - p.z) * cos30,
              v: (p.x + p.z) * sin30 - p.y * 1.35,
            }));
            const minU = Math.min(...raw2D.map((p) => p.u));
            const maxU = Math.max(...raw2D.map((p) => p.u));
            const minV = Math.min(...raw2D.map((p) => p.v));
            const maxV = Math.max(...raw2D.map((p) => p.v));
            const spanU = Math.max(8, maxU - minU);
            const spanV = Math.max(8, maxV - minV);
            const isoScale = Math.min(560 / spanU, 360 / spanV);

            const proj = raw2D.map((p) => ({
              x: 380 + (p.u - (minU + maxU) / 2) * isoScale,
              y: 295 + (p.v - (minV + maxV) / 2) * isoScale,
            }));

            const pathStr = proj.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

            return (
              <g>
                {/* Isometric Header Banner */}
                <text x={44} y={56} fill="#f8fafc" fontSize={14} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                  ISOMETRIC LINE: {isoStream.lineNumber} ({isoStream.id})
                </text>
                <text x={44} y={74} fill="#94a3b8" fontSize={10} fontFamily="JetBrains Mono, monospace">
                  SERVICE: {isoStream.name} · FROM {isoFrom.tag} TO {isoTo.tag} · TOTAL 3D LENGTH: {isoStream.length_m} m
                </text>

                {/* Isometric North Compass */}
                <g transform="translate(100, 140)">
                  <line x1={0} y1={0} x2={34} y2={-20} stroke="#38bdf8" strokeWidth={1.6} />
                  <polygon points="34,-20 26,-19 30,-13" fill="#38bdf8" />
                  <text x={38} y={-20} fill="#38bdf8" fontSize={9.5} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                    PLANT NORTH
                  </text>
                  <line x1={0} y1={0} x2={0} y2={-36} stroke="#64748b" strokeWidth={1} />
                  <text x={-10} y={-40} fill="#94a3b8" fontSize={8} fontFamily="JetBrains Mono, monospace">
                    UP (+Y)
                  </text>
                </g>

                {/* Pipe Centerline */}
                <path d={pathStr} fill="none" stroke="#38bdf8" strokeWidth={4.5} strokeLinejoin="round" strokeLinecap="round" />

                {/* Segment Length Callouts & Elbows */}
                {proj.map((p, i) => {
                  const next = proj[i + 1];
                  const segLen =
                    next
                      ? Math.hypot(
                          pts3D[i + 1].x - pts3D[i].x,
                          pts3D[i + 1].y - pts3D[i].y,
                          pts3D[i + 1].z - pts3D[i].z
                        )
                      : 0;
                  return (
                    <g key={i}>
                      <circle cx={p.x} cy={p.y} r={4.5} fill="#0f172a" stroke="#fbbf24" strokeWidth={1.8} />
                      {next && segLen > 0.3 && (
                        <text
                          x={(p.x + next.x) / 2}
                          y={(p.y + next.y) / 2 - 8}
                          textAnchor="middle"
                          fill="#fcd34d"
                          fontSize={9}
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {segLen.toFixed(1)} m
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Start & End Nozzle Callouts */}
                <g transform={`translate(${proj[0].x}, ${proj[0].y + 18})`}>
                  <text textAnchor="middle" fill="#10b981" fontSize={10} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                    FROM: {isoFrom.tag} (N1)
                  </text>
                  <text y={12} textAnchor="middle" fill="#94a3b8" fontSize={8} fontFamily="JetBrains Mono, monospace">
                    E:{isoFrom.position.x}m N:{isoFrom.position.z}m EL:+{startY.toFixed(1)}m
                  </text>
                </g>
                <g transform={`translate(${proj[proj.length - 1].x}, ${proj[proj.length - 1].y - 16})`}>
                  <text textAnchor="middle" fill="#f97316" fontSize={10} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                    TO: {isoTo.tag} (N2)
                  </text>
                  <text y={-11} textAnchor="middle" fill="#94a3b8" fontSize={8} fontFamily="JetBrains Mono, monospace">
                    E:{isoTo.position.x}m N:{isoTo.position.z}m EL:+{endY.toFixed(1)}m
                  </text>
                </g>

                {/* Right-Hand Auto-Generated Piping BOM & Hydraulic Data Box */}
                <g transform="translate(770, 44)">
                  <rect width={350} height={470} fill="#0f172a" stroke="#475569" strokeWidth={1.2} />
                  <rect width={350} height={28} fill="#1e293b" />
                  <text x={12} y={18} fill="#f8fafc" fontSize={10.5} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                    AUTO BILL OF MATERIALS (BOM)
                  </text>

                  {[
                    ['ITEM 1', `PIPE ${isoStream.nominalSize_in}" (DN${isoStream.nominalDN}) ${isoStream.pipeSpec}`, `${isoStream.length_m} m`],
                    ['ITEM 2', `90° LR ELBOW ${isoStream.nominalSize_in}" BW`, `${isoStream.elbowCount} EA`],
                    ['ITEM 3', `WN FLANGE ${isoStream.nominalSize_in}" ${isoStream.pipeSpec.includes('900') ? '900#' : isoStream.pipeSpec.includes('300') ? '300#' : '150#'}`, `2 EA`],
                    ['ITEM 4', `PIPE SUPPORTS (ANCHOR/GUIDE/SPRING)`, `${isoStream.supports.length} EA`],
                    ['ITEM 5', isoStream.hasExpansionLoop ? 'THERMAL EXPANSION U-LOOP' : (isoStream.controlValveTag ? `CONTROL VALVE ${isoStream.controlValveTag}` : 'ISOLATION GATE VALVE'), `1 EA`],
                  ].map((row, idx) => (
                    <g key={row[0]} transform={`translate(12, ${48 + idx * 28})`}>
                      <text fill="#38bdf8" fontSize={9} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                        {row[0]}
                      </text>
                      <text x={55} fill="#e2e8f0" fontSize={8.5} fontFamily="JetBrains Mono, monospace">
                        {row[1]}
                      </text>
                      <text x={325} textAnchor="end" fill="#fbbf24" fontSize={9} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                        {row[2]}
                      </text>
                      <line x1={0} y1={8} x2={326} y2={8} stroke="#1e293b" />
                    </g>
                  ))}

                  <rect y={208} width={350} height={26} fill="#1e293b" />
                  <text x={12} y={225} fill="#f8fafc" fontSize={10.5} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                    HYDRAULIC & DESIGN DATA ({activeCase.code})
                  </text>

                  {[
                    ['Mass Flow', `${isoStream.massFlow_tph} t/h`],
                    ['Volumetric Flow', `${isoStream.volFlow_m3h} m³/h`],
                    ['Operating Temp / Press', `${isoStream.temp_C} °C / ${isoStream.pressure_bara} bara`],
                    ['Fluid Velocity / ΔP', `${isoStream.velocity_ms} m/s · ${isoStream.pressureDrop_bar} bar`],
                    ['ASME B31.3 Stress', `${Math.round(isoStream.stress.governingRatio * 100)}% (ΔL: ${isoStream.stress.thermalGrowth_mm}mm)`],
                    ['WRC-107 Nozzle Load', `${Math.round(isoStream.stress.nozzleLoadRatio * 100)}% Allowable`],
                    ['Battery-Limit Tie-Point', isoStream.tiePointId ? `${isoStream.tiePointId} (CROSS-PKG)` : 'Internal (Same Pkg)'],
                  ].map((r, idx) => (
                    <g key={r[0]} transform={`translate(12, ${254 + idx * 28})`}>
                      <text fill="#94a3b8" fontSize={9} fontFamily="JetBrains Mono, monospace">
                        {r[0]}
                      </text>
                      <text x={325} textAnchor="end" fill="#f8fafc" fontSize={9.5} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
                        {r[1]}
                      </text>
                      <line x1={0} y1={8} x2={326} y2={8} stroke="#1e293b" />
                    </g>
                  ))}
                </g>
              </g>
            );
          })()}

          {/* ================= STANDARD ISO ENGINEERING TITLE BLOCK ================= */}
          <g transform="translate(650, 566)">
            <rect width={488} height={72} fill="#0f172a" stroke="#94a3b8" strokeWidth={1.3} />
            <line x1={0} y1={24} x2={488} y2={24} stroke="#475569" />
            <line x1={0} y1={48} x2={488} y2={48} stroke="#475569" />
            <line x1={270} y1={0} x2={270} y2={72} stroke="#475569" />
            <line x1={385} y1={24} x2={385} y2={72} stroke="#475569" />

            <text x={10} y={16} fill="#38bdf8" fontSize={10.5} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
              SUPERCHE DIGITAL PLANT PLATFORM
            </text>
            <text x={278} y={16} fill="#f8fafc" fontSize={10} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
              CO₂ CAPTURE PLANT ({model.allCases.NOMINAL.kpis.co2Captured_tpd} TPD)
            </text>

            <text x={10} y={40} fill="#e2e8f0" fontSize={9.5} fontFamily="JetBrains Mono, monospace">
              TITLE: {sheet === 'PLOT_PLAN' ? '2D GENERAL ARRANGEMENT / PLOT PLAN' : sheet === 'ELEVATION' ? 'NORTH ELEVATION VIEW' : `PIPING ISO — ${isoStream.lineNumber}`}
            </text>
            <text x={278} y={40} fill="#94a3b8" fontSize={8.5} fontFamily="JetBrains Mono, monospace">
              DWG: SC-{sheet.slice(0, 3)}-001
            </text>
            <text x={392} y={40} fill="#10b981" fontSize={8.5} fontFamily="JetBrains Mono, monospace">
              {revLabel}
            </text>

            <text x={10} y={63} fill="#94a3b8" fontSize={8.5} fontFamily="JetBrains Mono, monospace">
              SYNCED FROM 3D MODEL · CASE: {activeCase.label}
            </text>
            <text x={278} y={63} fill="#94a3b8" fontSize={8.5} fontFamily="JetBrains Mono, monospace">
              UNITS: METERS / BARA
            </text>
            <text x={392} y={63} fill="#fbbf24" fontSize={8.5} fontFamily="JetBrains Mono, monospace">
              SCALE: AUTO
            </text>
          </g>
        </svg>
      </div>
    </div>
  );
};
