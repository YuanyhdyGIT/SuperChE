import { getCaseDef } from './plantRegistry';
import {
  buildCostEstimate,
  buildDefaultOpenPoints,
  buildDesignBasisReferences,
  buildInstrumentIndex,
  buildMasterDocumentationMarkdown,
  OpenPointItem,
} from './docGenerator';
import {
  buildCauseEffectMatrix,
  buildElectricalSld,
  buildReliefRegister,
  buildSpoolBom,
  computeAsmeVessels,
} from './ifcEngineeringEngine';
import { buildEpcScheduleReport2 } from './epcScheduleEngine2';
import { buildFinalReviewReport } from './perrysReviewEngine';
import { TeaLcaBasis, TeaLcaResult } from './teaLcaEngine';
import { EngineeringBranch, SolvedPlantModel, SubPackageId } from './types';

function downloadBlob(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Generates a real AutoCAD R12 DXF file (2D Plot Plan / GA) directly from the 3D Plant Model.
 */
export function exportPlotPlanDXF(model: SolvedPlantModel) {
  const { equipment, streams, packages, tiePoints } = model.active;
  const eqMap = Object.fromEntries(equipment.map((e) => [e.id, e]));

  const lines: string[] = [
    '0', 'SECTION',
    '2', 'HEADER',
    '9', '$ACADVER',
    '1', 'AC1009',
    '0', 'ENDSEC',
    '0', 'SECTION',
    '2', 'ENTITIES',
  ];

  const addLine = (x1: number, y1: number, x2: number, y2: number, layer: string) => {
    lines.push(
      '0', 'LINE',
      '8', layer,
      '10', x1.toFixed(3),
      '20', (-y1).toFixed(3),
      '30', '0.0',
      '11', x2.toFixed(3),
      '21', (-y2).toFixed(3),
      '31', '0.0'
    );
  };

  const addCircle = (cx: number, cy: number, r: number, layer: string) => {
    lines.push(
      '0', 'CIRCLE',
      '8', layer,
      '10', cx.toFixed(3),
      '20', (-cy).toFixed(3),
      '30', '0.0',
      '40', r.toFixed(3)
    );
  };

  const addRect = (cx: number, cy: number, w: number, h: number, layer: string) => {
    const x1 = cx - w / 2;
    const x2 = cx + w / 2;
    const y1 = cy - h / 2;
    const y2 = cy + h / 2;
    addLine(x1, y1, x2, y1, layer);
    addLine(x2, y1, x2, y2, layer);
    addLine(x2, y2, x1, y2, layer);
    addLine(x1, y2, x1, y1, layer);
  };

  const addText = (x: number, y: number, text: string, height: number, layer: string) => {
    lines.push(
      '0', 'TEXT',
      '8', layer,
      '10', x.toFixed(3),
      '20', (-y).toFixed(3),
      '30', '0.0',
      '40', height.toFixed(2),
      '1', text
    );
  };

  // Plot boundary (-28..28 x -18..20)
  addRect(0, 1, 56, 38, 'PLOT_BOUNDARY');

  // Package Battery Limits
  for (const pkg of packages) {
    if (pkg.equipmentIds.length === 0) continue;
    const cx = (pkg.envelope3D.minX + pkg.envelope3D.maxX) / 2;
    const cz = (pkg.envelope3D.minZ + pkg.envelope3D.maxZ) / 2;
    const w = pkg.envelope3D.maxX - pkg.envelope3D.minX;
    const d = pkg.envelope3D.maxZ - pkg.envelope3D.minZ;
    addRect(cx, cz, w, d, `PKG_${pkg.id}`);
    addText(pkg.envelope3D.minX + 0.5, pkg.envelope3D.minZ + 1.1, `${pkg.shortName} (${pkg.id})`, 0.7, `PKG_${pkg.id}`);
  }

  // Equipment footprints
  for (const eq of equipment) {
    if (eq.kind === 'column' || eq.kind === 'tank' || eq.kind === 'psv') {
      const r = (eq.geometry.diameter_m ?? 1.5) / 2;
      addCircle(eq.position.x, eq.position.z, r, 'EQUIPMENT');
    } else {
      addRect(
        eq.position.x,
        eq.position.z,
        eq.geometry.boundingBox.width,
        eq.geometry.boundingBox.depth,
        'EQUIPMENT'
      );
    }
    addText(eq.position.x - 1.0, eq.position.z + 0.25, eq.tag, 0.55, 'TAGS');
  }

  // Piping orthogonal centerlines
  for (const s of streams) {
    const a = eqMap[s.fromId];
    const b = eqMap[s.toId];
    if (!a || !b) continue;
    const midX = (a.position.x + b.position.x) / 2;
    addLine(a.position.x, a.position.z, midX, a.position.z, 'PIPING');
    addLine(midX, a.position.z, midX, b.position.z, 'PIPING');
    addLine(midX, b.position.z, b.position.x, b.position.z, 'PIPING');
  }

  // Tie-Points
  for (const tp of tiePoints) {
    addCircle(tp.coord3D.x, tp.coord3D.z, 0.45, 'TIE_POINTS');
    addText(tp.coord3D.x + 0.6, tp.coord3D.z, tp.id, 0.45, 'TIE_POINTS');
  }

  lines.push('0', 'ENDSEC', '0', 'EOF');
  downloadBlob(`SuperChE_PlotPlan_${model.activeCaseId}.dxf`, lines.join('\n'), 'application/dxf');
}

export function exportHMBCSV(model: SolvedPlantModel) {
  const headers = [
    'Case',
    'Stream_ID',
    'Line_Number',
    'Name',
    'From',
    'To',
    'Phase',
    'NPS_in',
    'DN_mm',
    'MassFlow_tph',
    'VolFlow_m3h',
    'Temp_C',
    'Pressure_bara',
    'Velocity_ms',
    'Length3D_m',
    'dP_bar',
    'CO2_wtPct',
    'H2O_wtPct',
    'Amine_wtPct',
    'Enthalpy_MW',
    'TiePoint',
  ];

  const rows: string[] = [headers.join(',')];
  for (const c of model.caseDefinitions) {
    const snap = model.allCases[c.id];
    for (const s of snap.streams) {
      rows.push(
        [
          c.code,
          s.id,
          `"${s.lineNumber}"`,
          `"${s.name}"`,
          s.fromId,
          s.toId,
          s.phase,
          s.nominalSize_in,
          s.nominalDN,
          s.massFlow_tph,
          s.volFlow_m3h,
          s.temp_C,
          s.pressure_bara,
          s.velocity_ms,
          s.length_m,
          s.pressureDrop_bar,
          s.co2_wtPct,
          s.h2o_wtPct,
          s.amine_wtPct,
          s.enthalpy_MW,
          s.tiePointId ?? '',
        ].join(',')
      );
    }
  }

  downloadBlob('SuperChE_HMB_AllCases.csv', rows.join('\n'), 'text/csv;charset=utf-8');
}

export function exportEquipmentListCSV(model: SolvedPlantModel) {
  const { equipment, packages } = model.active;
  const vendorByPkg = Object.fromEntries(packages.map((p) => [p.id, p.selectedVendor]));

  const headers = [
    'Tag',
    'Equipment_Name',
    'Kind',
    'Sub_Package',
    'Assigned_Vendor',
    'Material',
    'Design_P_bara',
    'Design_T_C',
    'Duty_MW',
    'Power_kW',
    'Governing_Case',
    'X_m',
    'Y_m',
    'Z_m',
    'Dim_W_m',
    'Dim_H_m',
    'Dim_D_m',
    'Est_CAPEX_kUSD',
  ];

  const rows = [headers.join(',')];
  for (const eq of equipment) {
    rows.push(
      [
        eq.tag,
        `"${eq.name}"`,
        eq.kind,
        eq.subPackage,
        `"${vendorByPkg[eq.subPackage] ?? ''}"`,
        `"${eq.material}"`,
        eq.designPressure_bara,
        eq.designTemp_C,
        eq.duty_MW,
        eq.power_kW,
        getCaseDef(model, eq.governingCase).code,
        eq.position.x,
        eq.position.y,
        eq.position.z,
        eq.geometry.boundingBox.width,
        eq.geometry.boundingBox.height,
        eq.geometry.boundingBox.depth,
        eq.capex_kUSD,
      ].join(',')
    );
  }

  downloadBlob(`SuperChE_EquipmentList_${model.activeCaseId}.csv`, rows.join('\n'), 'text/csv;charset=utf-8');
}

export function exportVendorRFQMarkdown(model: SolvedPlantModel, pkgId: SubPackageId) {
  const pkg = model.active.packages.find((p) => p.id === pkgId);
  if (!pkg) return;

  const pkgEq = model.active.equipment.filter((e) => e.subPackage === pkgId);
  const allTPs = [...pkg.tiePointsIn, ...pkg.tiePointsOut];

  const md = [
    `# SuperChE Vendor RFQ Package Specification — ${pkg.name} (${pkg.id})`,
    ``,
    `- **Generated From**: SuperChE Single-Source-of-Truth Digital Plant Model`,
    `- **Vendor Category**: ${pkg.vendorCategory}`,
    `- **Target Vendor**: ${pkg.selectedVendor}`,
    `- **Plant Basis**: ${model.plantCode} · Feed: ${model.feedLabel} · Product: ${model.productLabel}`,
    `- **Estimated Equipment Budget**: $${pkg.totalCapex_kUSD.toLocaleString()} kUSD`,
    `- **Total Connected Electrical Load**: ${pkg.totalPower_kW} kWe | **Thermal Duty**: ${pkg.totalThermalDuty_MW} MWth`,
    `- **Control / Instrumentation I/O**: ${pkg.ioCount} hardwired/fieldbus points`,
    ``,
    `## 1. Scope Summary`,
    pkg.scopeDescription,
    ``,
    `## 2. 3D Space & Battery-Limit Keep-Out Envelope`,
    `| Axis | Min (m) | Max (m) | Span (m) |`,
    `| :--- | ---: | ---: | ---: |`,
    `| East–West (X) | ${pkg.envelope3D.minX} | ${pkg.envelope3D.maxX} | ${(pkg.envelope3D.maxX - pkg.envelope3D.minX).toFixed(1)} |`,
    `| North–South (Z) | ${pkg.envelope3D.minZ} | ${pkg.envelope3D.maxZ} | ${(pkg.envelope3D.maxZ - pkg.envelope3D.minZ).toFixed(1)} |`,
    `| Elevation (Y) | 0.0 | ${pkg.envelope3D.maxY} | ${pkg.envelope3D.maxY} |`,
    ``,
    `**Allocated Plot Footprint**: ${pkg.envelope3D.footprint_m2} m² | **Envelope Volume**: ${pkg.envelope3D.volume_m3} m³`,
    ``,
    `## 3. Scoped Equipment Schedule (Governing Design Envelope)`,
    `| Tag | Equipment | Material | Design P (bara) | Design T (°C) | Governing Case | Sizing Summary |`,
    `| :--- | :--- | :--- | ---: | ---: | :--- | :--- |`,
    ...pkgEq.map(
      (e) =>
        `| **${e.tag}** | ${e.name} | ${e.material} | ${e.designPressure_bara} | ${e.designTemp_C} | ${getCaseDef(model, e.governingCase).shortLabel} | ${e.governingReason} |`
    ),
    ``,
    `## 4. Managed Battery-Limit Tie-Points`,
    allTPs.length === 0
      ? `_No piping battery-limit tie-points cross this package boundary._`
      : [
          `| Tie-Point | Direction | Line Number | Fluid | Size | Flange | Nominal (t/h) | Design Max (t/h) | Design P/T | 3D Coord (X, Y, Z) |`,
          `| :--- | :--- | :--- | :--- | :--- | :--- | ---: | ---: | :--- | :--- |`,
          ...allTPs.map((tp) => {
            const dir = tp.toPackage === pkgId ? `IN from ${tp.fromPackage}` : `OUT to ${tp.toPackage}`;
            return `| **${tp.id}** | ${dir} | \`${tp.lineNumber}\` | ${tp.fluid} | ${tp.nominalSize_in}" | ${tp.flangeRating} | ${tp.nominalFlow_tph} | ${tp.maxFlow_tph} | ${tp.designPressure_bara} bara / ${tp.designTemp_C} °C | (${tp.coord3D.x}, ${tp.coord3D.y}, ${tp.coord3D.z}) |`;
          }),
        ].join('\n'),
    ``,
    `## 5. Multi-Case Performance Requirements`,
    `Vendor equipment shall operate safely and meet mechanical integrity across all plant design cases:`,
    `- **Nominal (100%)**: Continuous steady-state efficiency.`,
    `- **Turndown (50%)**: Stable operation without surge, weeping, or pump cavitation.`,
    `- **Turn-up (120%)**: Hydraulic & thermal peak design margin.`,
    `- **Safety / Upset Events**: ${model.plantId === 'NANO_CU' ? 'Reactor H₂ Vent Blocked Overpressure (PSV-201), Cryo Brine Chiller Loss (>50 °C Runaway), API 521 Hexane/Toluene Pool Fire, and Argon Blanketing Loss / O₂ Ingress.' : model.plantId === 'DAC_TSA' ? 'Blocked CO₂ Discharge, Cooling Water Failure, API 521 Fire on V-402, and Vacuum Loss / Sorbent Oxidation Protection (N₂ Purge).' : model.plantId === 'BIOGAS_SAF' ? 'FT Reactor Blocked Outlet, Cooling Water Failure, API 521 Pool Fire, and Syngas Compressor Trip.' : 'Blocked Stripper Outlet, Cooling Water Failure, and API 521 Fire Case.'}`,
  ].join('\n');

  downloadBlob(`SuperChE_RFQ_${pkg.id}.md`, md, 'text/markdown;charset=utf-8');
}

export function exportPlantJSON(model: SolvedPlantModel) {
  downloadBlob(
    `SuperChE_PlantModel_${model.activeCaseId}.json`,
    JSON.stringify(model.active, null, 2),
    'application/json'
  );
}

export function exportInstrumentIndexCSV(model: SolvedPlantModel) {
  const rows = buildInstrumentIndex(model);
  const headers = [
    'Tag',
    'Category',
    'Service',
    'Equipment_Tag',
    'Sub_Package',
    'Line_Number',
    'Normal_Condition',
    'Fail_Action',
    'IO_Type',
    'SIL_Rating',
  ];
  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      [
        r.tag,
        `"${r.category}"`,
        `"${r.service}"`,
        r.equipmentTag,
        r.subPackage,
        `"${r.lineNumber}"`,
        `"${r.normalCondition}"`,
        `"${r.failAction}"`,
        `"${r.ioType}"`,
        r.silRating,
      ].join(',')
    ),
  ];
  downloadBlob(`SuperChE_InstrumentValveIndex_${model.activeCaseId}.csv`, lines.join('\n'), 'text/csv;charset=utf-8');
}

export function exportCostEstimateCSV(model: SolvedPlantModel) {
  const cost = buildCostEstimate(model);
  const lines = [
    'WBS,Category,Basis,AACE_Class3_FEED_kUSD,AACE_Class2_MTO_kUSD',
    ...cost.lines.map((l) =>
      [l.wbs, `"${l.category}"`, `"${l.basis}"`, l.class3_kUSD, l.class2_kUSD].join(',')
    ),
    `DIRECT,"Total Direct Field Costs","",${cost.directTotal_c3},${cost.directTotal_c2}`,
    `INDIRECT,"Indirects (EPCM, CM, Freight)","",${cost.indirectTotal_c3},${cost.indirectTotal_c2}`,
    `CONTINGENCY,"Contingency (20% Class 3 / 10% Class 2)","",${cost.contingency_c3},${cost.contingency_c2}`,
    `TOTAL,"Total Installed CAPEX ($M)","Class 3: -20/+30% | Class 2: -15/+20%",${cost.totalCapex_c3_MUSD},${cost.totalCapex_c2_MUSD}`,
  ];
  downloadBlob(`SuperChE_CostEstimate_Class3_Class2.csv`, lines.join('\n'), 'text/csv;charset=utf-8');
}

export function exportMasterEngineeringBookMD(
  model: SolvedPlantModel,
  branch: EngineeringBranch,
  openPoints: OpenPointItem[]
) {
  const md = buildMasterDocumentationMarkdown(model, branch, openPoints);
  downloadBlob(
    `SuperChE_Engineering_Dossier_${branch.revCode.replace(/\s+/g, '_')}.md`,
    md,
    'text/markdown;charset=utf-8'
  );
}

/**
 * Exports a comprehensive 12-sheet styled Microsoft Excel (.XLSX) Master Plant Summary Workbook
 * via the SuperChE Python backend (openpyxl).
 */
export async function exportMasterExcelXLSX(
  model: SolvedPlantModel,
  branch: EngineeringBranch,
  teaBasis: TeaLcaBasis,
  teaLca: TeaLcaResult
): Promise<void> {
  const asmeVessels = computeAsmeVessels(model);
  const reliefs = buildReliefRegister(model, asmeVessels);
  const ceMatrix = buildCauseEffectMatrix(model);
  const electricalSld = buildElectricalSld(model);
  const spoolBom = buildSpoolBom(model);
  const instruments = buildInstrumentIndex(model);
  const costEstimate = buildCostEstimate(model);
  const references = buildDesignBasisReferences(model);
  const openPoints = buildDefaultOpenPoints(model);
  const finalReview = buildFinalReviewReport(model);
  const epcSchedule = buildEpcScheduleReport2(model);

  const payload = {
    model,
    branch,
    teaBasis,
    teaLca,
    asmeVessels,
    reliefs,
    ceMatrix,
    electricalSld,
    spoolBom,
    instruments,
    costEstimate,
    references,
    openPoints,
    finalReview,
    epcSchedule,
  };

  const res = await fetch('/api/export/excel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => `HTTP ${res.status}`);
    throw new Error(`Excel export failed (${res.status}): ${errText}`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SuperChE_${model.plantCode}_${model.activeCaseId}_Master_Summary.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
