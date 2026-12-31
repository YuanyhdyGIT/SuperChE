/**
 * SuperChE Plant-as-Code Markdown Document Generator
 * Generates the standardized 6-file Plant-as-Code /docs/ suite for EVERY SuperChE plant:
 *   1. design-summary.md
 *   2. design-calcs.md
 *   3. hmb.md
 *   4. cost-estimate.md          (AACE Class 5: -30% / +50%)
 *   5. cost-estimate-class3.md   (AACE Class 3: -20% / +30%)
 *   6. cost-estimate-class2.md   (AACE Class 2: -15% / +20%, mass-based start values & quote tracker)
 *
 * Standardized 6-file Plant-as-Code /docs/ specification.
 */

import {
  buildCostEstimate,
  buildDefaultOpenPoints,
  buildDesignBasisReferences,
  buildInstrumentIndex,
} from './docGenerator';
import { buildFinalReviewReport } from './perrysReviewEngine';
import {
  buildFullDesignCalcsBundle,
  DesignCalcsWorkbenchState,
} from './designCalcsEngine';
import { SolvedPlantModel } from './types';
import { DISCLAIMER_MARKDOWN_BLOCK, requestDisclaimerDownload } from './engineeringDisclaimer';

export type PlantMdDocKey =
  | 'design-summary.md'
  | 'design-calcs.md'
  | 'hmb.md'
  | 'cost-estimate.md'
  | 'cost-estimate-class3.md'
  | 'cost-estimate-class2.md';

export interface PlantMdDoc {
  filename: PlantMdDocKey;
  title: string;
  subtitle: string;
  content: string;
}

export const PLANT_MD_DOC_META: { filename: PlantMdDocKey; title: string; subtitle: string }[] = [
  {
    filename: 'design-summary.md',
    title: 'Design Summary',
    subtitle: 'Headline KPIs, Design Basis, Area Process Description & Mermaid Flowsheet',
  },
  {
    filename: 'design-calcs.md',
    title: 'Design Calculations',
    subtitle: 'Per-Equipment Methods/Refs/Python, ε-NTU No-Cross HX, Barton Steady+Transient DAE & Engineer Sign-Off',
  },
  {
    filename: 'hmb.md',
    title: 'Heat & Material Balance',
    subtitle: 'Full Stream Table (Nominal 100%, Turndown 50%, Turn-Up 120%) & Utility Balances',
  },
  {
    filename: 'cost-estimate.md',
    title: 'Cost Estimate (Class 5)',
    subtitle: 'AACE Class 5 (-30% / +50%) Order-of-Magnitude CAPEX, OPEX & Levelized Cost',
  },
  {
    filename: 'cost-estimate-class3.md',
    title: 'Cost Estimate (Class 3)',
    subtitle: 'AACE Class 3 (-20% / +30%) FEED Budget TIC/TPC, WBS Breakdown & MTO Summary',
  },
  {
    filename: 'cost-estimate-class2.md',
    title: 'Cost Estimate (Class 2)',
    subtitle: 'AACE Class 2 (-15% / +20%) Mass-Based Start Values & Vendor Quote Tracker',
  },
];

function r(n: number, d = 2): number {
  const f = Math.pow(10, d);
  return Math.round(n * f) / f;
}

function fmt(n: number, d = 2): string {
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}

function fmtInt(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return Math.round(n).toLocaleString('en-US');
}

function materialUnitPriceUSDkg(material: string): { code: string; price: number } {
  const m = material.toUpperCase();
  if (m.includes('HASTELLOY') || m.includes('C-276') || m.includes('INCONEL')) {
    return { code: 'HC276', price: 32.0 };
  }
  if (m.includes('DUPLEX') || m.includes('2205')) {
    return { code: 'DUPLEX', price: 8.5 };
  }
  if (m.includes('316') || m.includes('304') || m.includes('SS')) {
    return { code: 'SS316', price: 5.76 };
  }
  if (m.includes('AL') || m.includes('BRAZED')) {
    return { code: 'AL', price: 3.18 };
  }
  return { code: 'CS', price: 1.15 };
}

function estimateDryMassKg(eq: SolvedPlantModel['active']['equipment'][number]): { massKg: number; basis: string } {
  const g = eq.geometry;
  const vol = Math.max(0.5, g.boundingBox.width * g.boundingBox.height * g.boundingBox.depth);
  if (eq.kind === 'column' || eq.kind === 'reactor' || eq.kind === 'vessel' || eq.kind === 'dryer' || eq.kind === 'tank') {
    const diam = g.diameter_m ?? Math.max(0.8, Math.min(g.boundingBox.width, g.boundingBox.depth));
    const h = g.height_m ?? g.boundingBox.height;
    const shellArea = Math.PI * diam * h + 1.5 * Math.PI * diam * diam;
    const wall_m = Math.max(0.012, Math.min(0.045, (eq.designPressure_bara * diam) / 240 + 0.008));
    const massKg = Math.max(450, Math.round(shellArea * wall_m * 7850 * 1.15));
    return { massKg, basis: `shell + heads (Ø${r(diam, 2)}m × ${r(h, 1)}m, t=${r(wall_m * 1000, 0)}mm)` };
  }
  if (eq.kind === 'exchanger') {
    const massKg = Math.max(850, Math.round(Math.max(15, Math.abs(eq.duty_MW) * 140) * 65));
    return { massKg, basis: `shell + tube bundle (${r(Math.abs(eq.duty_MW), 2)} MWth duty)` };
  }
  if (eq.kind === 'compressor' || eq.kind === 'blower' || eq.kind === 'heatpump') {
    const massKg = Math.max(600, Math.round(500 + eq.power_kW * 18));
    return { massKg, basis: `rotating skid dry weight (${r(eq.power_kW, 1)} kWe)` };
  }
  if (eq.kind === 'pump') {
    const massKg = Math.max(350, Math.round(320 + eq.power_kW * 12));
    return { massKg, basis: `pump + motor + baseplate (${r(eq.power_kW, 1)} kWe)` };
  }
  const massKg = Math.max(800, Math.round(vol * 180));
  return { massKg, basis: `packaged unit dry weight (${r(vol, 1)} m³ envelope)` };
}

function buildDesignSummaryMd(model: SolvedPlantModel): string {
  const nom = model.allCases.NOMINAL;
  const k = nom.kpis;
  const cost = buildCostEstimate(model);
  const review = buildFinalReviewReport(model);
  const refs = buildDesignBasisReferences(model);
  const openPoints = buildDefaultOpenPoints(model);

  const c5Tpc = r(cost.totalCapex_c3_MUSD * 1.02, 2);
  const c3Tpc = r(cost.totalCapex_c3_MUSD, 2);
  const c2Tpc = r(cost.totalCapex_c2_MUSD, 2);
  const c5Lcoc = r(cost.lcoc_USD_per_tCO2 * 1.02, 1);
  const c3Lcoc = r(cost.lcoc_USD_per_tCO2, 1);
  const c2Lcoc = r(cost.lcoc_USD_per_tCO2 * (c2Tpc / Math.max(0.1, c3Tpc)), 1);

  const lines: string[] = [
    `# ${model.plantCode} Design Summary (Generated by SuperChE)`,
    '',
    `${model.plantTitle}. Generated dynamically from the live SuperChE parametric model. Every equipment tag, stream, sizing check, and cost roll-up is synchronized across 3D CAD, PFD, P&ID, HMB, Perry's Final Reviews, and AACE Cost Estimation.`,
    '',
    '## 1. Headline Results (Nominal 100%)',
    '',
    '| Item | Value |',
    '|---|---|',
    `| Plant Code | \`${model.plantCode}\` |`,
    `| Feedstock | ${model.feedLabel} |`,
    `| Primary Product (${k.primaryProductLabel ?? 'Output'}) | ${k.primaryProductValue ?? `${k.co2Captured_tpd} TPD`} |`,
    `| Capture / Conversion Efficiency | ${k.captureEfficiency_pct} % |`,
    `| Thermal / Reboiler Duty | ${k.reboilerDuty_MW} MWth (${k.specificReboilerDuty_GJpt} ${model.plantId === 'NANO_CU' ? 'nm NP' : 'GJ/t'}) |`,
    `| Total Electric Power | ${fmt(k.totalPower_MW * 1000, 1)} kWe (${k.totalPower_MW} MWe) |`,
    `| Total Cooling Duty | ${k.coolingDuty_MW} MWth (${fmt(k.cwCirculation_m3h, 1)} m³/h CW/GW) |`,
    `| Tagged Equipment / Streams / Sub-Packages | ${nom.equipment.length} units / ${nom.streams.length} streams / ${nom.packages.length} packages |`,
    `| Total Project Cost (Class 5 / Class 3 / Class 2) | ${fmt(c5Tpc)} / ${fmt(c3Tpc)} / ${fmt(c2Tpc)} MUSD |`,
    `| Levelized Cost Indicator (Class 5 / Class 3 / Class 2) | ${fmt(c5Lcoc, 1)} / ${fmt(c3Lcoc, 1)} / ${fmt(c2Lcoc, 1)} USD/t |`,
    `| Perry's Final Review Status | ${review.overallStatus} (${review.passCount} PASS, ${review.warnCount} WARN, ${review.failCount} FAIL) |`,
    `| 3D CAD Clashes / Max B31.3 Stress | ${k.hardClashCount} hard, ${k.softClashCount} soft / ${Math.round(k.maxStressRatio * 100)}% |`,
    '',
  ];

  const highOpen = openPoints.filter((o) => o.priority === 'High' && o.status !== 'Closed');
  if (highOpen.length > 0) {
    lines.push(`**High-Priority Open Items (${highOpen.length}):**`);
    for (const op of highOpen) {
      lines.push(`- **${op.id}** (${op.discipline}): ${op.title} — ${op.detail}`);
    }
    lines.push('');
  }

  lines.push(
    '## 2. Design Basis & Literature References',
    '',
    '| Ref | Citation | Parameters Backed | Default Summary |',
    '|---|---|---|---|'
  );
  for (const ref of refs) {
    lines.push(`| ${ref.refId} | ${ref.citation} | ${ref.parametersBacked} | ${ref.defaultValuesSummary} |`);
  }

  lines.push('', '## 3. Process Description by Sub-Package / Area', '');
  for (const pkg of nom.packages) {
    const eqList = nom.equipment
      .filter((e) => e.subPackage === pkg.id)
      .map((e) => `\`${e.tag}\` ${e.name}`)
      .join('; ');
    lines.push(`**${pkg.name} (\`${pkg.id}\`).** ${pkg.scopeDescription}`);
    lines.push(`- *Vendor Package*: ${pkg.selectedVendor} (${pkg.vendorCategory})`);
    lines.push(`- *Equipment (${pkg.equipmentIds.length})*: ${eqList}`);
    lines.push(`- *Duty / Power / CAPEX*: ${pkg.totalThermalDuty_MW} MWth · ${pkg.totalPower_kW} kWe · \$${fmtInt(pkg.totalCapex_kUSD)}k USD`, '');
  }

  lines.push('## 4. Block Flow Diagram', '', '```mermaid', 'flowchart LR');
  nom.packages.forEach((pkg, idx) => {
    lines.push(`  P${idx}["${pkg.shortName} (${pkg.equipmentIds.length} units)"]`);
    if (idx > 0) {
      lines.push(`  P${idx - 1} --> P${idx}`);
    }
  });
  lines.push('```', '');

  return lines.join('\n');
}

function buildDesignCalcsMd(
  model: SolvedPlantModel,
  designCalcsState?: DesignCalcsWorkbenchState
): string {
  const review = buildFinalReviewReport(model);
  const bundle = buildFullDesignCalcsBundle(model, designCalcsState);
  const sig = designCalcsState?.signature ?? null;
  const candidates = designCalcsState?.candidates ?? [];
  const selectedCandId = designCalcsState?.selectedCandidateId ?? null;

  const lines: string[] = [
    `# ${model.plantCode} Design Calculations (Generated by SuperChE)`,
    '',
    DISCLAIMER_MARKDOWN_BLOCK,
    '',
    `Comprehensive calculation dossier covering **every tagged equipment unit** (method, literature/code reference, and runnable Python 3 code), **Heat Exchanger ε-NTU & No-Temperature-Cross verification**, **Reactor & Adsorption Bed Steady-State + Transient Index-1 DAE simulation** (MIT Prof. Paul I. Barton methodology), **Piping Hydraulics & ASME B31.3 Stress**, and **Human Engineer Parameter Selection & Electronic Signature**.`,
    '',
    '## Approval & Human Engineer Electronic Signature',
    '',
    '| Field | Status / Value |',
    '|---|---|',
    `| Plant / Active Case | \`${model.plantCode}\` / \`${model.activeCaseId}\` |`,
    `| Calculation Design Hash | \`${bundle.designHash}\` |`,
    `| Review Score (Perry's 9th Ed.) | ${review.overallScore_pct}% (${review.overallStatus}) — ${review.passCount} PASS · ${review.warnCount} WARN · ${review.failCount} FAIL |`,
    `| HX ε-NTU No-Cross Audit | ${bundle.summary.hxPassCount}/${bundle.summary.hxTotal} PASS · ${bundle.summary.hxCrossCount} Temp-Cross Flag(s) · Min Approach = ${fmt(bundle.summary.minApproach_C, 1)} °C |`,
    `| Reactor / Bed Dynamic DAE Audit | ${bundle.summary.rbPassCount}/${bundle.summary.rbTotal} PASS · Max Transient Peak T = ${fmt(bundle.summary.maxTransientPeakT_C, 1)} °C |`,
    `| Signature Status | ${sig ? `**SIGNED — ${sig.engineerName}** (${sig.licenseOrRole || 'Engineer'})` : '**UNSIGNED DRAFT — Pending Human Engineer Review & Signature**'} |`,
    `| Selected Final Design | ${sig ? sig.selectedCandidateName : selectedCandId ? (candidates.find((c) => c.id === selectedCandId)?.name ?? 'Custom Working Case') : 'Active Baseline / Working Case'} |`,
    `| Signed Timestamp (UTC) | ${sig ? sig.signedAt : '—'} |`,
    `| Hash Match Check | ${sig ? (sig.designHash === bundle.designHash ? '**MATCH** (signed baseline unchanged)' : '**MODIFIED AFTER SIGN-OFF — Re-signature required**') : '—'} |`,
    ...(sig && sig.rationale ? [`| Engineer Rationale | ${sig.rationale} |`] : []),
    '',
    '## 1. Heat Exchanger ε-NTU & No-Temperature-Cross Verification',
    '',
    'All heat exchangers are verified using the **Kays & London ε-NTU method** (`Q = ε·C_min·ΔT_max`, `NTU = U_eff·A / C_min`) with fouling resistance (`1/U_eff = 1/U_clean + R_f`). Both **thermodynamic cross** (`min(ΔT_hot-end, ΔT_cold-end) ≤ 0 °C`) and **TEMA E 1-2 shell-and-tube cross** (`T_hot,out < T_cold,out` or `F_t < 0.75` for non-phase-change duties) are explicitly checked.',
    '',
    '| Tag | Service | Arrangement | Q (MWth) | T_hot (in→out °C) | T_cold (in→out °C) | C_r | ε_req | NTU_req / NTU_des | F_t | Min App (°C) | ΔT_cross (°C) | No-Cross | Recommended Config | Status |',
    '|---|---|---|---:|---|---|---:|---:|---|---:|---:|---:|---|---|---|',
  ];

  for (const hx of bundle.hxResults) {
    const crossLabel = hx.thermodynamicCross
      ? 'FAIL (Thermo Cross)'
      : hx.shellTubeCross
      ? 'FAIL (1-2 Cross)'
      : hx.noTempCrossPass
      ? 'PASS'
      : 'WARN (Tight)';
    lines.push(
      `| \`${hx.tag}\` | ${hx.serviceType} | ${hx.arrangement} | ${fmt(hx.duty_MW, 3)} | ${fmt(hx.tHotIn_C, 1)}→${fmt(hx.tHotOut_C, 1)} | ${fmt(hx.tColdIn_C, 1)}→${fmt(hx.tColdOut_C, 1)} | ${fmt(hx.cRatio, 3)} | ${fmt(hx.epsReq, 3)} | ${fmt(hx.ntuReq, 2)} / ${fmt(hx.ntuDesign, 2)} | ${fmt(hx.fT, 3)} | ${fmt(hx.minApproach_C, 1)} | ${fmt(hx.tempCross_C, 1)} | **${crossLabel}** | ${hx.recommendedConfig} | **${hx.status.toUpperCase()}** |`
    );
  }

  lines.push('', '### 1.1 Per-Exchanger ε-NTU Verification Python Scripts', '');
  for (const hx of bundle.hxResults) {
    lines.push(
      `#### \`${hx.tag}\` — ${hx.name} (${hx.serviceType})`,
      `- **Method:** ${hx.methodSummary} · **U_eff:** ${hx.uEff_Wm2K} W/m²·K · **A_calc / A_design:** ${fmt(hx.calcArea_m2, 1)} / ${fmt(hx.designArea_m2, 1)} m²`,
      `- **References:** ${hx.references.join('; ')}`,
      '',
      '```python',
      hx.pythonCode,
      '```',
      ''
    );
  }

  lines.push(
    '## 2. Reactor & Adsorption Bed Steady-State + Transient DAE Simulation',
    '',
    'Formulated following **MIT Prof. Paul I. Barton, *Dynamic Simulation Notes***: semi-explicit Index-1 DAEs (`f(ẋ, x, y, u, t) = 0`, `g(x, y, t) = 0`), Degree-of-Freedom verification (`NEQ = NUK`), **consistent initialization** (`ẋ(t₀) = 0` or algebraic consistency), **stiff implicit Backward-Euler / BDF integration**, and combined discrete/continuous **Discontinuity Locking** state-event location (`t*`) with consistent reinitialization.',
    '',
    '### 2.1 Steady-State vs. Transient Summary',
    '',
    '| Tag | Unit | Model Type | SS T / P | SS Metric | Transient Peak T / P | Final Metric | Settling (min) | DOF (NEQ/NUK) | Stiffness SR | Events | Status |',
    '|---|---|---|---|---|---|---|---|---|---|---:|---|'
  );

  for (const rb of bundle.reactorBedResults) {
    lines.push(
      `| \`${rb.tag}\` | ${rb.name} | \`${rb.unitType}\` | ${fmt(rb.steady.temp_C, 1)} °C / ${fmt(rb.steady.pressure_bara, 2)} bar | ${rb.steady.metricLabel}: ${fmt(rb.steady.metricValue_pct, 1)}% | ${fmt(rb.transient.peakTemp_C, 1)} °C / ${fmt(rb.transient.peakPressure_bara, 2)} bar | ${fmt(rb.transient.finalMetric_pct, 1)}% | ${fmt(rb.transient.settlingTime_min, 1)} | ${rb.bartonAudit.neq}/${rb.bartonAudit.nuk} (${rb.bartonAudit.dofSatisfied ? 'OK' : 'ERR'}) | ${rb.bartonAudit.stiffnessRatio} | ${rb.transient.events.length} | **${rb.status.toUpperCase()}** |`
    );
  }

  lines.push('', '### 2.2 Detailed Barton DAE Audit, State-Event Log & Python Verification Code', '');
  for (const rb of bundle.reactorBedResults) {
    lines.push(
      `#### \`${rb.tag}\` — ${rb.name}`,
      `- **Method:** ${rb.methodSummary}`,
      `- **DAE Structure:** \`${rb.bartonAudit.daeForm}\` (${rb.bartonAudit.index}, \`x ∈ R^${rb.bartonAudit.diffVars}\`, \`y ∈ R^${rb.bartonAudit.algVars}\`, \`u(t) = ${rb.bartonAudit.inputVector}\`)`,
      `- **Initialization:** ${rb.bartonAudit.initMode} · Residual = \`${rb.bartonAudit.initResidual.toExponential(1)}\``,
      `- **Solver & Events:** ${rb.bartonAudit.solverMethod} · ${rb.bartonAudit.discontinuityMethod}`,
      `- **References:** ${rb.references.join('; ')}`,
      ''
    );
    if (rb.transient.events.length > 0) {
      lines.push(
        '| t* (min) | From Mode | To Mode | State-Event Predicate | Value at t* |',
        '|---:|---|---|---|---|'
      );
      for (const ev of rb.transient.events) {
        lines.push(`| ${fmt(ev.time_min, 2)} | \`${ev.modeFrom}\` | \`${ev.modeTo}\` | ${ev.predicate} | ${ev.valueAtEvent} |`);
      }
      lines.push('');
    }
    lines.push('```python', rb.pythonCode, '```', '');
  }

  lines.push(
    '## 3. Equipment-by-Equipment Calculation Sheets (Method, Reference & Python Code)',
    '',
    '| Tag | Equipment | Material | Method | Design P/T | ASME Wall (mm) | Calculated | Selected Size | Margin (%) | Status |',
    '|---|---|---|---|---|---:|---|---|---:|---|'
  );
  for (const eq of bundle.equipmentCalcs) {
    lines.push(
      `| \`${eq.tag}\` | ${eq.name} | ${eq.material} | ${eq.methodTitle} | ${fmt(eq.designPressure_bara, 1)} bar / ${fmt(eq.designTemp_C, 0)} °C | ${eq.asmeWall_mm ?? '—'} | ${eq.calculatedSummary} | ${eq.selectedSize} | ${fmt(eq.margin_pct, 1)}% | **${eq.status.toUpperCase()}** |`
    );
  }

  lines.push('');
  for (const eq of bundle.equipmentCalcs) {
    lines.push(
      `### \`${eq.tag}\` — ${eq.name}`,
      `- **Calculation Method:** ${eq.methodTitle}`,
      `- **Governing Equations:** ${eq.governingEquations.map((g) => `\`${g}\``).join(' ; ')}`,
      `- **References:** ${eq.references.join('; ')}`,
      `- **Parameters:** Material \`${eq.material}\` · Margin \`${eq.designMargin_pct}%\` · CA \`${eq.corrosionAllow_mm} mm\` · Weld Joint E \`${eq.jointEfficiency}\`${eq.asmeWall_mm ? ` · ASME Shell \`${eq.asmeWall_mm} mm\`` : ''}`,
      '',
      '```python',
      eq.pythonCode,
      '```',
      ''
    );
  }

  lines.push(
    '## 4. Piping Sizing, Hydraulics & ASME B31.3 Stress Audit',
    '',
    '| Stream | Line Number | Phase | NPS | Vel (m/s) | Limit (m/s) | ΔP (bar) | ΔP (% P_op) | B31.3 Ratio | Status |',
    '|---|---|---|---:|---:|---|---:|---:|---:|---|'
  );
  for (const p of review.pipingCalcs) {
    lines.push(
      `| \`${p.streamId}\` | \`${p.lineNumber}\` | ${p.phase} | ${p.selectedNPS_in}" | ${fmt(p.velocity_ms, 2)} | ${p.velRangeLabel} | ${fmt(p.calcDeltaP_bar, 3)} | ${fmt(p.dpPctOfOpP, 2)}% | ${fmt(p.b313Stress_pct, 0)}% | **${p.status}** |`
    );
  }
  lines.push('', '### 4.1 Representative Line Hydraulic Check (Python)', '', '```python', bundle.pipingPythonCode, '```', '');

  lines.push('## 5. Human Engineer Parameter Test Cases & Final Design Selection', '');
  if (candidates.length === 0) {
    lines.push('*No alternative design candidates saved yet. Use the **Interactive Workbench (Test & Sign)** view in Section 12 (`design-calcs.md`) to test parameter changes, compare cases, choose the final design, and sign.*', '');
  } else {
    lines.push(
      '| Candidate | Selected | Author | Design Hash | HX Pass / Cross | Min Approach (°C) | RB Pass | Max Peak T (°C) | Notes |',
      '|---|---|---|---|---|---:|---|---:|---|'
    );
    for (const c of candidates) {
      lines.push(
        `| **${c.name}** | ${c.id === selectedCandId ? '**FINAL**' : 'Candidate'} | ${c.author} | \`${c.designHash}\` | ${c.summary.hxPassCount}/${c.summary.hxTotal} (${c.summary.hxCrossCount} cross) | ${fmt(c.summary.minApproach_C, 1)} | ${c.summary.rbPassCount}/${c.summary.rbTotal} | ${fmt(c.summary.maxTransientPeakT_C, 1)} | ${c.notes || '—'} |`
      );
    }
    lines.push('');
  }

  lines.push(
    '## 6. Master Engineering & Literature References',
    '',
    '1. Green, D.W. & Southard, M.Z., *Perry\'s Chemical Engineers\' Handbook*, 9th Ed., McGraw-Hill (2019) — Ch. 6, 10, 11, 14, 18.',
    '2. Kays, W.M. & London, A.L., *Compact Heat Exchangers*, 3rd Ed., McGraw-Hill (1984) — ε-NTU & Multi-Shell Correlations.',
    '3. TEMA, *Standards of the Tubular Exchanger Manufacturers Association*, 10th Ed. — Shell-and-Tube Temperature Cross & F_t.',
    '4. ASME BPVC Section VIII Division 1 (UG-27, UG-32) & ASME B31.3 Process Piping Code.',
    '5. API 610 / API 617 / API 520 / API 521 & GPSA Engineering Data Book, 14th Ed.',
    '6. Levenspiel, O., *Chemical Reaction Engineering*, 3rd Ed., Wiley (1999) & Ruthven, D.M., *Principles of Adsorption & Adsorption Processes*, Wiley (1984).',
    '7. **Barton, P.I.**, *MIT Dynamic Simulation Lecture Notes* (pp. 95–115, 180–195, 270–291) — DAE Formulation, DOF Analysis, Consistent Initialization & Discontinuity Locking.',
    '8. Barton, P.I. & Pantelides, C.C., "Modeling of Combined Discrete/Continuous Processes," *AIChE J.*, 40, 966–979 (1994).',
    '9. Park, T. & Barton, P.I., "State Event Location in Differential-Algebraic Models," *ACM Trans. Model. Comput. Simul.*, 6(2) (1996).',
    '10. Pantelides, C.C., "The Consistent Initialization of Differential-Algebraic Systems," *SIAM J. Sci. Stat. Comput.*, 9, 213–231 (1988).',
    '11. Petzold, L.R., "A Description of DASSL: A Differential/Algebraic System Solver," *Scientific Computing* (1983) & Gear, C.W., *IEEE Trans. Circuit Theory*, CT-18 (1971).',
    ''
  );

  return lines.join('\n');
}

function buildHmbMd(model: SolvedPlantModel): string {
  const nom = model.allCases.NOMINAL;
  const td = model.allCases.TURNDOWN_50;
  const tu = model.allCases.TURNUP_120;
  const tdMap = Object.fromEntries(td.streams.map((s) => [s.id, s]));
  const tuMap = Object.fromEntries(tu.streams.map((s) => [s.id, s]));

  const lines: string[] = [
    `# ${model.plantCode} Heat and Material Balance (Generated by SuperChE)`,
    '',
    `Steady-state mass, volumetric, temperature, pressure, and composition balance for **${model.plantTitle}**. Includes Nominal (100%), Turndown (50%), and Turn-Up (120%) mass flows.`,
    '',
    '## 1. Stream Table',
    '',
    '| Stream | Service | From → To | Phase | Nominal (t/h) | 50% TD (t/h) | 120% TU (t/h) | Vol (m³/h) | T (°C) | P (bara) | NPS | CO₂ / Primary (wt%) | H₂O (wt%) | Other (wt%) |',
    '|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
  ];

  for (const s of nom.streams) {
    const f50 = tdMap[s.id]?.massFlow_tph ?? 0;
    const f120 = tuMap[s.id]?.massFlow_tph ?? 0;
    lines.push(
      `| \`${s.id}\` | ${s.name} | \`${s.fromId}\` → \`${s.toId}\` | ${s.phase} | ${fmt(s.massFlow_tph, 2)} | ${fmt(f50, 2)} | ${fmt(f120, 2)} | ${fmt(s.volFlow_m3h, 1)} | ${fmt(s.temp_C, 1)} | ${fmt(s.pressure_bara, 2)} | ${s.nominalSize_in}" | ${fmt(s.co2_wtPct, 2)} | ${fmt(s.h2o_wtPct, 2)} | ${fmt(s.other_wtPct, 2)} |`
    );
  }

  lines.push(
    '',
    '## 2. Operating Case Envelope Summary',
    '',
    '| Case | Code | Product Output | Thermal Duty (MWth) | Power (MWe) | Cooling (MWth) | Relief Load (t/h) |',
    '|---|---|---|---:|---:|---:|---:|'
  );
  for (const cdef of model.caseDefinitions) {
    const snap = model.allCases[cdef.id];
    if (!snap) continue;
    lines.push(
      `| ${cdef.shortLabel} | \`${cdef.code}\` | ${snap.kpis.primaryProductValue ?? `${snap.kpis.co2Captured_tpd} TPD`} | ${fmt(snap.kpis.reboilerDuty_MW, 2)} | ${fmt(snap.kpis.totalPower_MW, 3)} | ${fmt(snap.kpis.coolingDuty_MW, 2)} | ${fmt(snap.kpis.psvReliefLoad_tph, 2)} |`
    );
  }
  lines.push('');

  return lines.join('\n');
}

function buildCostEstimateClass5Md(model: SolvedPlantModel): string {
  const nom = model.allCases.NOMINAL;
  const cost = buildCostEstimate(model);
  const instCount = buildInstrumentIndex(model).length;
  const equipPurchased_M = r(nom.equipment.reduce((s, e) => s + e.capex_kUSD, 0) / 1000, 2);
  const inst_M = r(instCount * 0.045, 2);
  const direct_M = r((equipPurchased_M + inst_M) * 2.15, 2);
  const indirect_M = r(direct_M * 0.35, 2);
  const contingency_M = r((direct_M + indirect_M) * 0.30, 2);
  const tic_M = r(direct_M + indirect_M + contingency_M, 2);
  const owners_M = r(tic_M * 0.05, 2);
  const tpc_M = r(tic_M + owners_M, 2);
  const crf = 0.1019;
  const capRec_M = r(tpc_M * crf, 2);
  const totalAnn_M = r(capRec_M + cost.annualOpex_MUSD, 2);
  const annualTonnes = Math.max(1, nom.kpis.co2Captured_tpd * 333.3);
  const unitCost = r((totalAnn_M * 1e6) / annualTonnes, 1);

  const lines: string[] = [
    `# ${model.plantCode} Class 5 Cost Estimate (Generated by SuperChE)`,
    '',
    `AACE Class 5, accuracy **-30% / +50%**, USD 2026 (CEPCI 800). Derived directly from the live SuperChE equipment sizing and utility balance.`,
    '',
    '## Summary',
    '',
    '| Item | USD million |',
    '|---|---:|',
    `| Purchased equipment (E) | ${fmt(equipPurchased_M)} |`,
    `| Instruments (${instCount} loops/points) | ${fmt(inst_M)} |`,
    `| Direct cost (D) | ${fmt(direct_M)} |`,
    `| Indirects (35% D) | ${fmt(indirect_M)} |`,
    `| Contingency (30%) | ${fmt(contingency_M)} |`,
    `| Total installed cost (TIC) | ${fmt(tic_M)} |`,
    `| Owner's costs (5% TIC) | ${fmt(owners_M)} |`,
    `| **Total project cost (TPC)** | **${fmt(tpc_M)}** (range ${fmt(tpc_M * 0.7)} to ${fmt(tpc_M * 1.5)}) |`,
    '',
    '## Annualized Cost Summary',
    '',
    '| Item | USD/yr | USD/t Output |',
    '|---|---:|---:|',
    `| Capital recovery (CRF 0.1019 × TPC) | ${fmtInt(capRec_M * 1e6)} | ${fmt((capRec_M * 1e6) / annualTonnes, 1)} |`,
    `| Total Annual OPEX | ${fmtInt(cost.annualOpex_MUSD * 1e6)} | ${fmt((cost.annualOpex_MUSD * 1e6) / annualTonnes, 1)} |`,
    `| **Total Annualized Cost** (${fmtInt(annualTonnes)} t/yr) | **${fmtInt(totalAnn_M * 1e6)}** | **${fmt(unitCost, 1)}** |`,
    '',
    '## Major Equipment Purchased Cost Schedule',
    '',
    '| Tag | Service | Area | Material | Duty / Power | Purchased Cost (USD) |',
    '|---|---|---|---|---|---:|',
  ];

  for (const eq of nom.equipment) {
    const rating = eq.duty_MW > 0 ? `${fmt(eq.duty_MW, 2)} MWth` : eq.power_kW > 0 ? `${fmt(eq.power_kW, 1)} kWe` : `Ø${eq.geometry.diameter_m ?? eq.geometry.width_m}m`;
    lines.push(`| \`${eq.tag}\` | ${eq.name} | \`${eq.subPackage}\` | ${eq.material} | ${rating} | ${fmtInt(eq.capex_kUSD * 1000)} |`);
  }
  lines.push('');

  return lines.join('\n');
}

function buildCostEstimateClass3Md(model: SolvedPlantModel): string {
  const cost = buildCostEstimate(model);
  const lines: string[] = [
    `# ${model.plantCode} Class 3 Cost Estimate (Generated by SuperChE)`,
    '',
    `AACE Class 3 (FEED / Budget Authorization), accuracy **-20% / +30%**, USD 2026 (CEPCI 800). Synchronized with SuperChE 3D MTO (${cost.mtoSummary.equipmentCount} equipment units, ${cost.mtoSummary.totalPipeLength_m} m pipe, ${cost.mtoSummary.totalIOPoints} I/O points, ${cost.mtoSummary.totalPlotArea_m2} m² plot).`,
    '',
    '## WBS Cost Roll-Up (Class 3 vs. Class 2 Reference)',
    '',
    '| WBS | Category | Basis | Class 3 (kUSD) | Class 2 (kUSD) |',
    '|---|---|---|---:|---:|',
  ];
  for (const l of cost.lines) {
    lines.push(`| \`${l.wbs}\` | ${l.category} | ${l.basis} | ${fmtInt(l.class3_kUSD)} | ${fmtInt(l.class2_kUSD)} |`);
  }
  lines.push(
    `| **DIR** | **Total Direct Cost** | Installed ISBL + OSBL | **${fmtInt(cost.directTotal_c3)}** | **${fmtInt(cost.directTotal_c2)}** |`,
    `| **IND** | **Total Indirect Cost** | EPCM, Freight, Construction Mgmt | **${fmtInt(cost.indirectTotal_c3)}** | **${fmtInt(cost.indirectTotal_c2)}** |`,
    `| **CNT** | **Contingency** | Class 3 (20%) / Class 2 (10%) | **${fmtInt(cost.contingency_c3)}** | **${fmtInt(cost.contingency_c2)}** |`,
    `| **TPC** | **Total Project Cost (MUSD)** | **Range: \$${fmt(cost.c3Low_MUSD)}M – \$${fmt(cost.c3High_MUSD)}M** | **\$${fmt(cost.totalCapex_c3_MUSD)}M** | **\$${fmt(cost.totalCapex_c2_MUSD)}M** |`,
    '',
    '## Annual OPEX Breakdown',
    '',
    '| Item | Annual (kUSD/yr) | Unit Cost (USD/t) | Basis |',
    '|---|---:|---:|---|'
  );
  for (const op of cost.opexBreakdown) {
    lines.push(`| ${op.item} | ${fmtInt(op.annual_kUSD)} | ${fmt(op.perTonne_USD, 1)} | ${op.basis} |`);
  }
  lines.push(
    `| **Total Annual OPEX** | **${fmtInt(cost.annualOpex_MUSD * 1000)}** | **${fmt(cost.lcoc_USD_per_tCO2, 1)} (LCOC incl. CAPEX)** | 8,000 h/yr |`,
    ''
  );
  return lines.join('\n');
}

function buildCostEstimateClass2Md(model: SolvedPlantModel): string {
  const nom = model.allCases.NOMINAL;
  const cost = buildCostEstimate(model);
  const instCount = buildInstrumentIndex(model).length;

  let totalStartUSD = 0;
  const rows = nom.equipment.map((eq) => {
    const { massKg, basis } = estimateDryMassKg(eq);
    const mat = materialUnitPriceUSDkg(eq.material);
    const startUSD = Math.round(massKg * mat.price * 30);
    totalStartUSD += startUSD;
    return { eq, massKg, basis, mat, startUSD };
  });

  const equipM = r(totalStartUSD / 1e6, 2);
  const instM = r(instCount * 0.045, 2);
  const directM = r((equipM + instM) * 2.30, 2);
  const indirectM = r(directM * 0.35, 2);
  const contM = r((directM + indirectM) * 0.10, 2);
  const ticM = r(directM + indirectM + contM, 2);
  const ownersM = r(ticM * 0.05, 2);
  const tpcM = r(ticM + ownersM, 2);

  const lines: string[] = [
    `# ${model.plantCode} Class 2 Cost Estimate (Generated by SuperChE)`,
    '',
    `AACE Class 2 (Control / Bid Check), accuracy **-15% / +20%**, USD 2026.`,
    `Purchased equipment starts from **material mass × material price × 30** (owner's fabrication rule) until binding vendor quotes are entered. Contingency is **10%**.`,
    '',
    `Material benchmark prices: CS \$1.15/kg, SS316 \$5.76/kg, AL \$3.18/kg, Duplex \$8.50/kg, Hastelloy C-276 \$32.00/kg.`,
    '',
    '## Summary',
    '',
    '| Item | USD million |',
    '|---|---:|',
    `| Purchased equipment (E, mass × price × 30 start values) | ${fmt(equipM)} |`,
    `| Instruments (${instCount} loops/points) | ${fmt(instM)} |`,
    `| Direct cost (D) | ${fmt(directM)} |`,
    `| Indirects (35% D) | ${fmt(indirectM)} |`,
    `| Contingency (10%) | ${fmt(contM)} |`,
    `| Total installed cost (TIC) | ${fmt(ticM)} |`,
    `| Owner's costs (5% TIC) | ${fmt(ownersM)} |`,
    `| **Total project cost (TPC)** | **${fmt(tpcM)}** (range ${fmt(tpcM * 0.85)} to ${fmt(tpcM * 1.20)}, -15% / +20%) |`,
    `| SuperChE WBS Class 2 Benchmark | ${fmt(cost.totalCapex_c2_MUSD)} MUSD |`,
    '',
    '## Equipment Mass-Based Start Values & Vendor Quote Tracker',
    '',
    '| Tag | Service | Dry Mass (kg) | Mass Basis | Material | Start Value (USD) | Quote (USD) | Status |',
    '|---|---|---:|---|---|---:|---:|---|',
  ];

  for (const row of rows) {
    lines.push(
      `| \`${row.eq.tag}\` | ${row.eq.name} | ${fmtInt(row.massKg)} | ${row.basis} | ${row.mat.code} | ${fmtInt(row.startUSD)} |  | Pending RFQ |`
    );
  }
  lines.push('');

  return lines.join('\n');
}

export function generatePlantMdDocs(
  model: SolvedPlantModel,
  designCalcsState?: DesignCalcsWorkbenchState
): Record<PlantMdDocKey, PlantMdDoc> {
  const contents: Record<PlantMdDocKey, string> = {
    'design-summary.md': buildDesignSummaryMd(model),
    'design-calcs.md': buildDesignCalcsMd(model, designCalcsState),
    'hmb.md': buildHmbMd(model),
    'cost-estimate.md': buildCostEstimateClass5Md(model),
    'cost-estimate-class3.md': buildCostEstimateClass3Md(model),
    'cost-estimate-class2.md': buildCostEstimateClass2Md(model),
  };

  const out = {} as Record<PlantMdDocKey, PlantMdDoc>;
  for (const meta of PLANT_MD_DOC_META) {
    out[meta.filename] = {
      filename: meta.filename,
      title: meta.title,
      subtitle: meta.subtitle,
      content: contents[meta.filename],
    };
  }
  return out;
}

export function downloadPlantMdFile(plantCode: string, filename: string, content: string): void {
  requestDisclaimerDownload(
    `${plantCode}_${filename}`,
    content,
    'text/markdown;charset=utf-8',
    'REPORT'
  );
}
