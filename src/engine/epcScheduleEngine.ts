/**
 * SuperChE EPC Stage-Gate Scheduling & Discipline Engineering Man-Hours Engine
 *
 * Strictly structured around the 3-Stage EPC Engineering Guideline:
 *   1. FEL-2 (Select / Preliminary Design)      — AACE Class 4 (±20–30%), IFD PFDs/H&MB, prelim P&IDs, HAZID -> Gate 2
 *   2. FEL-3 / FEED (Define / Basic Engineering) — AACE Class 3 (±10–15%), Frozen PFDs/H&MB, HAZOP P&IDs, 30–60% 3D, PSVs -> Gate 3 / FID
 *   3. Detail Engineering (Execute / EPC)       — Control Budget, IFC P&IDs, POs/VDR, 90–100% 3D, Isometrics, SIL/PSSR -> MC & Startup
 *
 * Dynamically scales discipline hours & schedule durations from live SuperChE SSOT metrics
 * (equipment count, streams/isos, ASME vessels, PSVs, instruments/IO, electrical MCC loads, TIC CAPEX, and plant complexity)
 * across ALL 4 SuperChE plants: Amine-CO2CCS, Biogas-SAF, DAC-TSA, and Nano-Cu.
 */

import { buildInstrumentIndex } from './docGenerator';
import { buildElectricalSld, buildReliefRegister, computeAsmeVessels } from './ifcEngineeringEngine';
import { PlantId, SolvedPlantModel } from './types';

export type EpcStageId = 'FEL2' | 'FEL3' | 'DETAIL';

export interface StageGateGuidelineRow {
  attribute: string;
  fel2: string;
  fel3: string;
  detail: string;
  plantLiveScope: string;
}

export interface DisciplineHoursRow {
  id: string;
  discipline: string;
  code: string;
  color: string;
  fel2_hrs: number;
  fel3_hrs: number;
  detail_hrs: number;
  total_hrs: number;
  superCheAssisted_hrs: number;
  pctOfTotal: number;
  peakFte: number;
  cost_kUSD: number;
  keyDeliverables: string;
}

export interface ScheduleActivityBar {
  id: string;
  phase: 'FEL-2' | 'FEL-3 / FEED' | 'Detail Engineering' | 'Procurement & Fab' | 'Construction' | 'Commissioning';
  name: string;
  startMonth: number;
  endMonth: number;
  durationMonths: number;
  color: string;
  isCriticalPath: boolean;
  deliverableSummary: string;
}

export interface ScheduleMilestone {
  id: string;
  code: string;
  label: string;
  month: number;
  stage: string;
  color: string;
  gateCriteria: string;
}

export interface StageSummaryCard {
  id: EpcStageId;
  title: string;
  shortTitle: string;
  costEstimateClass: string;
  durationMonths: number;
  startMonth: number;
  endMonth: number;
  totalHours: number;
  superCheHours: number;
  pctOfEngHours: number;
  cost_MUSD: number;
  avgFte: number;
  gateLabel: string;
  coreObjective: string;
}

export interface EpcScheduleReport {
  plantId: PlantId;
  plantCode: string;
  plantTitle: string;
  scaleSummary: string;
  blendedRate_USD_hr: number;
  complexityFactor: number;
  complexityBasis: string;

  // Headline Totals
  totalEngineeringHours: number;
  superCheAssistedHours: number;
  hoursSavedPct: number;
  totalEngineeringCost_MUSD: number;
  engCostPctOfTic: number;
  peakEngineeringFte: number;

  // Schedule Durations (Months)
  fel2Months: number;
  fel3Months: number;
  detailEngMonths: number;
  totalDurationToStartupMonths: number;
  fidMonth: number;
  ifcMonth: number;
  mcMonth: number;

  // Detailed Structures
  stages: StageSummaryCard[];
  disciplines: DisciplineHoursRow[];
  activities: ScheduleActivityBar[];
  milestones: ScheduleMilestone[];
  guidelineMatrix: StageGateGuidelineRow[];
  longLeadItems: { tag: string; item: string; leadMonths: number; poTrigger: string }[];
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const round10 = (n: number) => Math.max(40, Math.round(n / 10) * 10);

interface PlantComplexityProfile {
  complexityFactor: number;
  complexityBasis: string;
  // Base durations in months at nominal reference scale
  baseFel2Mo: number;
  baseFel3Mo: number;
  baseDetailMo: number;
  baseProcMo: number;
  baseConstMo: number;
  baseCommMo: number;
  // Stage split fractions (sum = 1.0)
  stageSplit: { fel2: number; fel3: number; detail: number };
  // Discipline base hour weights (sum = 1.0)
  discWeights: Record<string, number>;
  // Long-lead equipment list
  longLeads: { tag: string; item: string; leadMonths: number; poTrigger: string }[];
}

const PLANT_PROFILES: Record<PlantId, PlantComplexityProfile> = {
  AMINE_CO2CCS: {
    complexityFactor: 1.0,
    complexityBasis: 'Proven industrial post-combustion MEA scrubbing + 150b CO₂ compression/liquefaction (mature EPC baseline)',
    baseFel2Mo: 4.0,
    baseFel3Mo: 6.0,
    baseDetailMo: 10.0,
    baseProcMo: 12.0,
    baseConstMo: 13.0,
    baseCommMo: 3.0,
    stageSplit: { fel2: 0.13, fel3: 0.27, detail: 0.60 },
    discWeights: {
      PROCESS: 0.16,
      MECHANICAL: 0.15,
      PIPING: 0.23,
      IC_DCS: 0.12,
      SAFETY_HSE: 0.08,
      ELECTRICAL: 0.09,
      CSA: 0.10,
      PM_CTRL: 0.07,
    },
    longLeads: [
      { tag: 'K-601', item: '4-Stage Integrally Geared CO₂ Compressor', leadMonths: 13, poTrigger: 'Gate 3 / FID' },
      { tag: 'C-102', item: 'SS316L Structured-Packing CO₂ Absorber Column', leadMonths: 11, poTrigger: 'Gate 3 / FID' },
      { tag: 'HP-301', item: 'Industrial MVR / Steam Heat Pump Skid', leadMonths: 10, poTrigger: 'FID + 1 mo' },
      { tag: 'SWG-501', item: '11 kV / 480 V Main Transformer & VFD Switchgear', leadMonths: 11, poTrigger: 'Gate 3 / FID' },
    ],
  },
  BIOGAS_SAF: {
    complexityFactor: 1.42,
    complexityBasis: 'High-T/High-P refinery-grade ATR Reformer (880 °C), Cobalt FT Reactor, 45b Hydrocracker, PEM H₂ & Class I Div 2 area',
    baseFel2Mo: 5.0,
    baseFel3Mo: 8.0,
    baseDetailMo: 13.0,
    baseProcMo: 15.0,
    baseConstMo: 16.0,
    baseCommMo: 4.0,
    stageSplit: { fel2: 0.12, fel3: 0.28, detail: 0.60 },
    discWeights: {
      PROCESS: 0.18,
      MECHANICAL: 0.16,
      PIPING: 0.22,
      IC_DCS: 0.12,
      SAFETY_HSE: 0.10,
      ELECTRICAL: 0.09,
      CSA: 0.07,
      PM_CTRL: 0.06,
    },
    longLeads: [
      { tag: 'R-201', item: 'Incoloy 800HT Autothermal Reformer + 42b WHB E-201', leadMonths: 16, poTrigger: 'Early LLI @ FEL-3' },
      { tag: 'R-301', item: 'Multi-Tubular Boiling-Water Cobalt FT Reactor', leadMonths: 15, poTrigger: 'Gate 3 / FID' },
      { tag: 'EL-601', item: 'PEM Green H₂ Electrolyzer & 13.8 kV Rectifier Skid', leadMonths: 14, poTrigger: 'Gate 3 / FID' },
      { tag: 'R-401', item: '2.25Cr-1Mo 45 bara Wax Hydrocracker Reactor', leadMonths: 14, poTrigger: 'Gate 3 / FID' },
    ],
  },
  DAC_TSA: {
    complexityFactor: 1.18,
    complexityBasis: 'Modular solid-amine TVSA air contactor array, 0.20 bara vacuum manifolds, cyclic PLC sequencing & renewable PPA',
    baseFel2Mo: 4.0,
    baseFel3Mo: 6.5,
    baseDetailMo: 9.5,
    baseProcMo: 11.0,
    baseConstMo: 11.0,
    baseCommMo: 3.0,
    stageSplit: { fel2: 0.14, fel3: 0.28, detail: 0.58 },
    discWeights: {
      PROCESS: 0.15,
      MECHANICAL: 0.18,
      PIPING: 0.18,
      IC_DCS: 0.14,
      SAFETY_HSE: 0.08,
      ELECTRICAL: 0.10,
      CSA: 0.10,
      PM_CTRL: 0.07,
    },
    longLeads: [
      { tag: 'A-101..103', item: 'Modular Solid-Amine TVSA Contactor Monolith Banks', leadMonths: 11, poTrigger: 'Gate 3 / FID' },
      { tag: 'VP-201', item: 'Oil-Free Dry Screw Vacuum Pump Train (0.20 bara)', leadMonths: 10, poTrigger: 'Gate 3 / FID' },
      { tag: 'HP-301', item: 'High-Temperature Industrial Heat Pump (105 °C)', leadMonths: 10, poTrigger: 'FID + 1 mo' },
      { tag: 'K-401', item: 'Integrally Geared CO₂ Export Compressor & 3A Dryer', leadMonths: 12, poTrigger: 'Gate 3 / FID' },
    ],
  },
  NANO_CU: {
    complexityFactor: 1.32,
    complexityBasis: 'Fine-chemical Hastelloy C-276 chloride synthesis, Class I Div 1 Group B (H₂/Hexane/Toluene), -20 °C cryo quench & ATEX centrifuges',
    baseFel2Mo: 3.5,
    baseFel3Mo: 5.5,
    baseDetailMo: 8.5,
    baseProcMo: 10.0,
    baseConstMo: 9.0,
    baseCommMo: 3.0,
    stageSplit: { fel2: 0.15, fel3: 0.28, detail: 0.57 },
    discWeights: {
      PROCESS: 0.19,
      MECHANICAL: 0.16,
      PIPING: 0.17,
      IC_DCS: 0.14,
      SAFETY_HSE: 0.12,
      ELECTRICAL: 0.09,
      CSA: 0.06,
      PM_CTRL: 0.07,
    },
    longLeads: [
      { tag: 'R-201', item: 'Hastelloy C-276 Jacketed Nano-Cu Reduction Reactor', leadMonths: 10, poTrigger: 'Gate 3 / FID' },
      { tag: 'CF-301..303', item: '3× ATEX Zone 1 Inertized 1,000 RPM Centrifuges', leadMonths: 11, poTrigger: 'Gate 3 / FID' },
      { tag: 'CH-501', item: 'Low-Temp -20 °C Glycol-Brine Cryo Chiller Skid', leadMonths: 9, poTrigger: 'FID + 1 mo' },
      { tag: 'C-401', item: '0.15 bara Vacuum Triglyme & Dual-Amine Column', leadMonths: 9, poTrigger: 'FID + 1 mo' },
    ],
  },
};

const DISCIPLINE_META: Record<
  string,
  { name: string; code: string; color: string; superCheSaveFrac: number; deliverables: string }
> = {
  PROCESS: {
    name: 'Process Engineering',
    code: 'PROC',
    color: '#0ea5e9',
    superCheSaveFrac: 0.42,
    deliverables: 'DBM, IFD/Frozen PFDs, 7-Case H&MB, DWSIM/HYSYS models, P&IDs, Perry’s sizing & SOPs',
  },
  MECHANICAL: {
    name: 'Mechanical & Rotating Equipment',
    code: 'MECH',
    color: '#3b82f6',
    superCheSaveFrac: 0.30,
    deliverables: 'Equipment list, ASME Sec. VIII datasheets, long-lead RFQs, vendor bid evals & VDR',
  },
  PIPING: {
    name: 'Piping, 3D CAD & Stress',
    code: 'PIPE',
    color: '#f97316',
    superCheSaveFrac: 0.38,
    deliverables: 'Plot plan, 30%/60%/90% 3D model, B31.3 stress, ISOGEN .PCF isos, pipe supports & MTOs',
  },
  IC_DCS: {
    name: 'Instrumentation, Controls & DCS',
    code: 'INST',
    color: '#8b5cf6',
    superCheSaveFrac: 0.30,
    deliverables: 'ISA-5.1 instrument/valve index, control narrative, I/O schedule, DCS/SIS logic & FAT',
  },
  SAFETY_HSE: {
    name: 'Process Safety, HAZOP & SIL',
    code: 'SAFE',
    color: '#ef4444',
    superCheSaveFrac: 0.22,
    deliverables: 'HAZID, formal HAZOP, API 520/521 PSV sizing, Haz. Area Class., IEC 61511 SIL & PSSR',
  },
  ELECTRICAL: {
    name: 'Electrical Engineering',
    code: 'ELEC',
    color: '#eab308',
    superCheSaveFrac: 0.28,
    deliverables: 'Electrical SLD, NEC/IEC MCC load list, transformer/switchgear specs, cable & grounding',
  },
  CSA: {
    name: 'Civil, Structural & Architectural',
    code: 'CSA',
    color: '#10b981',
    superCheSaveFrac: 0.18,
    deliverables: 'Site grading, heavy vessel/compressor foundations, pipe rack steel, E-House & buildings',
  },
  PM_CTRL: {
    name: 'Project Mgmt, Controls & Cost Est.',
    code: 'PMCS',
    color: '#ec4899',
    superCheSaveFrac: 0.25,
    deliverables: 'AACE Class 4/3 & Control Budget, Master P6 schedule, gate dossiers & sub-package RFQs',
  },
};

// Stage-specific discipline distribution tilts (each row sums to ~1.0 when combined with stageSplit)
const DISC_STAGE_TILT: Record<string, { fel2: number; fel3: number; detail: number }> = {
  PROCESS: { fel2: 0.24, fel3: 0.40, detail: 0.36 },     // Front-loaded in FEL-2 & FEL-3/FEED
  SAFETY_HSE: { fel2: 0.15, fel3: 0.42, detail: 0.43 },  // HAZID (FEL-2) -> Formal HAZOP/PSV (FEL-3) -> SIL/PSSR (Detail)
  MECHANICAL: { fel2: 0.14, fel3: 0.30, detail: 0.56 },  // Sizing -> Purchase Datasheets -> POs & VDR
  PIPING: { fel2: 0.08, fel3: 0.22, detail: 0.70 },      // Prelim Plot -> 30-60% 3D -> 90-100% 3D, Isos & Supports
  IC_DCS: { fel2: 0.08, fel3: 0.24, detail: 0.68 },      // Prelim P&IDs -> Instrument List -> Logic & Loops
  ELECTRICAL: { fel2: 0.08, fel3: 0.25, detail: 0.67 },  // Load Est -> SLD/MCC -> Area Class & Cable Routing
  CSA: { fel2: 0.07, fel3: 0.20, detail: 0.73 },         // Plot footprint -> Prelim Geotech -> IFC Foundations/Steel
  PM_CTRL: { fel2: 0.15, fel3: 0.28, detail: 0.57 },     // Class 4 -> Class 3 / FID -> Control Budget & Tracking
};

export function buildEpcScheduleReport(
  model: SolvedPlantModel,
  blendedRate_USD_hr = 145
): EpcScheduleReport {
  const profile = PLANT_PROFILES[model.plantId];
  const nom = model.allCases.NOMINAL;
  const { equipment, streams, packages, tiePoints, kpis } = nom;
  const vessels = computeAsmeVessels(model);
  const reliefs = buildReliefRegister(model, vessels);
  const sld = buildElectricalSld(model);
  const instruments = buildInstrumentIndex(model);

  // Dynamic scale factor anchored to TIC CAPEX & plant physical scope (so pilot vs commercial plants scale realistically!)
  const tic_MUSD = Math.max(1.0, kpis.totalCapex_MUSD);
  const refTic =
    model.plantId === 'BIOGAS_SAF'
      ? 110.0
      : model.plantId === 'DAC_TSA'
      ? 68.0
      : model.plantId === 'NANO_CU'
      ? 22.8
      : 52.0;

  const sizeScale = Math.pow(Math.max(0.12, tic_MUSD / refTic), 0.52);
  const durScale = Math.max(0.68, Math.min(1.25, Math.pow(tic_MUSD / refTic, 0.16)));

  // Bottom-up EPC Home-Office Engineering Man-Hours driven by real model entity counts + TIC complexity:
  // Industry benchmark: ~8%–13% of TIC for EPCM home-office engineering on mid-scale chemical/CCUS plants (~$145/hr),
  // calibrated against equipment count, piping lines/length, instruments, vessels, and PSVs.
  const totalPipeLen_m = streams.reduce((a, s) => a + s.length_m, 0);
  const entityDriverHrs =
    equipment.length * 460 +
    streams.length * 290 +
    totalPipeLen_m * 4.5 +
    instruments.length * 95 +
    reliefs.length * 140 +
    sld.loads.length * 120 +
    packages.length * 650;

  const capexDriverHrs = ((tic_MUSD * 1e6) * 0.092) / Math.max(80, blendedRate_USD_hr);
  const blendedTotalHrs = round10((0.45 * entityDriverHrs + 0.55 * capexDriverHrs) * profile.complexityFactor * Math.max(0.75, Math.min(1.45, sizeScale / Math.pow(Math.max(0.12, tic_MUSD / refTic), 0.35))));

  // Stage durations (months)
  const fel2Months = r1(profile.baseFel2Mo * durScale);
  const fel3Months = r1(profile.baseFel3Mo * durScale);
  const detailEngMonths = r1(profile.baseDetailMo * durScale);
  const procMonths = r1(profile.baseProcMo * durScale);
  const constMonths = r1(profile.baseConstMo * durScale);
  const commMonths = r1(profile.baseCommMo * Math.max(0.85, durScale));

  const fidMonth = r1(fel2Months + fel3Months);
  const ifcMonth = r1(fidMonth + detailEngMonths * 0.72); // 90% 3D / IFC bulk release ~72% into detail eng
  const procStart = r1(Math.max(fel2Months + fel3Months * 0.65, fidMonth - 1.5)); // LLI pre-awards start late FEL-3
  const constStart = r1(fidMonth + detailEngMonths * 0.35); // Fast-track civil/foundations after 35% Detail Eng
  const mcMonth = r1(Math.max(fidMonth + detailEngMonths, procStart + procMonths + 2.0, constStart + constMonths));
  const totalDurationToStartupMonths = r1(mcMonth + commMonths);

  // Compute exact 8-discipline hours across FEL-2, FEL-3, Detail Engineering
  const discKeys = ['PROCESS', 'MECHANICAL', 'PIPING', 'IC_DCS', 'SAFETY_HSE', 'ELECTRICAL', 'CSA', 'PM_CTRL'];
  const rawDiscs = discKeys.map((key) => {
    const meta = DISCIPLINE_META[key];
    const tilt = DISC_STAGE_TILT[key];
    const discTot = blendedTotalHrs * (profile.discWeights[key] ?? 0.1);
    const fel2 = round10(discTot * tilt.fel2);
    const fel3 = round10(discTot * tilt.fel3);
    const detail = round10(discTot * tilt.detail);
    const total = fel2 + fel3 + detail;
    const assisted = round10(total * (1 - meta.superCheSaveFrac));
    // Peak FTE occurs during Detail Engineering (~160 work hrs / FTE-month, 1.35 peaking factor)
    const detailMonthlyHrs = detail / Math.max(1, detailEngMonths);
    const fel3MonthlyHrs = fel3 / Math.max(1, fel3Months);
    const peakFte = r1(Math.max(0.5, (Math.max(detailMonthlyHrs, fel3MonthlyHrs) * 1.3) / 160));
    return {
      id: key,
      discipline: meta.name,
      code: meta.code,
      color: meta.color,
      fel2_hrs: fel2,
      fel3_hrs: fel3,
      detail_hrs: detail,
      total_hrs: total,
      superCheAssisted_hrs: assisted,
      pctOfTotal: 0,
      peakFte,
      cost_kUSD: Math.round((total * blendedRate_USD_hr) / 1000),
      keyDeliverables: meta.deliverables,
    };
  });

  const totalEngineeringHours = rawDiscs.reduce((a, d) => a + d.total_hrs, 0);
  const superCheAssistedHours = rawDiscs.reduce((a, d) => a + d.superCheAssisted_hrs, 0);
  for (const d of rawDiscs) {
    d.pctOfTotal = r1((d.total_hrs / Math.max(1, totalEngineeringHours)) * 100);
  }

  const fel2Hrs = rawDiscs.reduce((a, d) => a + d.fel2_hrs, 0);
  const fel3Hrs = rawDiscs.reduce((a, d) => a + d.fel3_hrs, 0);
  const detailHrs = rawDiscs.reduce((a, d) => a + d.detail_hrs, 0);

  const fel2SuperChe = round10(fel2Hrs * 0.62); // Highest digital acceleration in FEL-2 concept/sizing
  const fel3SuperChe = round10(fel3Hrs * 0.68); // Frozen PFDs, HMB, 30-60% 3D, ASME VIII, PSVs
  const detailSuperChe = Math.max(round10(detailHrs * 0.72), superCheAssistedHours - fel2SuperChe - fel3SuperChe);

  const totalEngineeringCost_MUSD = r2((totalEngineeringHours * blendedRate_USD_hr) / 1e6);
  const engCostPctOfTic = r1((totalEngineeringCost_MUSD / tic_MUSD) * 100);
  const hoursSavedPct = r1(((totalEngineeringHours - superCheAssistedHours) / Math.max(1, totalEngineeringHours)) * 100);
  const peakEngineeringFte = r1(rawDiscs.reduce((a, d) => a + d.peakFte, 0) * 0.82); // Slight concurrency stagger

  const stages: StageSummaryCard[] = [
    {
      id: 'FEL2',
      title: 'FEL-2 (Select / Preliminary Design)',
      shortTitle: 'FEL-2 (Select)',
      costEstimateClass: 'AACE Class 4 (±20% to 30%)',
      durationMonths: fel2Months,
      startMonth: 0,
      endMonth: fel2Months,
      totalHours: fel2Hrs,
      superCheHours: fel2SuperChe,
      pctOfEngHours: r1((fel2Hrs / totalEngineeringHours) * 100),
      cost_MUSD: r2((fel2Hrs * blendedRate_USD_hr) / 1e6),
      avgFte: r1(fel2Hrs / (fel2Months * 160)),
      gateLabel: 'Gate 2: Concept Selection & FEL-3 Approval',
      coreObjective: 'Evaluate alternatives and select one preferred concept.',
    },
    {
      id: 'FEL3',
      title: 'FEL-3 / FEED (Define / Basic Engineering)',
      shortTitle: 'FEL-3 / FEED',
      costEstimateClass: 'AACE Class 3 (±10% to 15%)',
      durationMonths: fel3Months,
      startMonth: fel2Months,
      endMonth: fidMonth,
      totalHours: fel3Hrs,
      superCheHours: fel3SuperChe,
      pctOfEngHours: r1((fel3Hrs / totalEngineeringHours) * 100),
      cost_MUSD: r2((fel3Hrs * blendedRate_USD_hr) / 1e6),
      avgFte: r1(fel3Hrs / (fel3Months * 160)),
      gateLabel: 'Gate 3 / FID: Full Funding & EPC Award',
      coreObjective: 'Freeze scope and produce a control-grade design for Final Investment Decision (FID).',
    },
    {
      id: 'DETAIL',
      title: 'Detail Engineering (Execute / EPC)',
      shortTitle: 'Detail Eng (EPC)',
      costEstimateClass: 'Control Budget (Tracking Commitments)',
      durationMonths: detailEngMonths,
      startMonth: fidMonth,
      endMonth: r1(fidMonth + detailEngMonths),
      totalHours: detailHrs,
      superCheHours: detailSuperChe,
      pctOfEngHours: r1((detailHrs / totalEngineeringHours) * 100),
      cost_MUSD: r2((detailHrs * blendedRate_USD_hr) / 1e6),
      avgFte: r1(detailHrs / (detailEngMonths * 160)),
      gateLabel: 'IFC Issue → MC, Commissioning & Startup',
      coreObjective: 'Translate basic design into Issued for Construction (IFC) documents.',
    },
  ];

  // Phased EPC Master Schedule Activities (Gantt)
  const activities: ScheduleActivityBar[] = [
    {
      id: 'ACT-01',
      phase: 'FEL-2',
      name: 'FEL-2 Concept Selection, IFD PFDs/H&MB & Prelim Plot Plan',
      startMonth: 0,
      endMonth: fel2Months,
      durationMonths: fel2Months,
      color: '#38bdf8',
      isCriticalPath: true,
      deliverableSummary: `AACE Class 4 (±20–30%), ${equipment.length} major units sized, HAZID & risk register`,
    },
    {
      id: 'ACT-02',
      phase: 'FEL-3 / FEED',
      name: 'FEL-3 / FEED Frozen PFDs, HAZOP P&IDs & 30%–60% 3D Model',
      startMonth: fel2Months,
      endMonth: fidMonth,
      durationMonths: fel3Months,
      color: '#3b82f6',
      isCriticalPath: true,
      deliverableSummary: `AACE Class 3 (±10–15%), ${reliefs.length} PSVs, binding vendor bids for ${packages.length} packages`,
    },
    {
      id: 'ACT-03',
      phase: 'Detail Engineering',
      name: 'Detail Engineering — 90%–100% 3D Model, IFC P&IDs & Isometrics',
      startMonth: fidMonth,
      endMonth: r1(fidMonth + detailEngMonths),
      durationMonths: detailEngMonths,
      color: '#8b5cf6',
      isCriticalPath: true,
      deliverableSummary: `${streams.length} ISOGEN .PCF isometrics, ${vessels.length} ASME VIII VDRs, SIL verification & final MTOs`,
    },
    {
      id: 'ACT-04',
      phase: 'Procurement & Fab',
      name: 'Long-Lead Equipment POs, Vendor Drawing Reviews & Shop Fabrication',
      startMonth: procStart,
      endMonth: r1(procStart + procMonths),
      durationMonths: procMonths,
      color: '#f59e0b',
      isCriticalPath: true,
      deliverableSummary: `Critical LLIs: ${profile.longLeads.slice(0, 2).map((l) => l.tag).join(', ')} (${profile.longLeads[0].leadMonths} mo lead)`,
    },
    {
      id: 'ACT-05',
      phase: 'Construction',
      name: 'Site Civil, Foundations, Modular Skid Setting, Piping & E&I Erection',
      startMonth: constStart,
      endMonth: mcMonth,
      durationMonths: r1(mcMonth - constStart),
      color: '#f97316',
      isCriticalPath: true,
      deliverableSummary: `${packages.length} modular vendor skids, ${tiePoints.length} tie-points, hydrotest & loop checks`,
    },
    {
      id: 'ACT-06',
      phase: 'Commissioning',
      name: 'PSSR, Pre-Commissioning, Inertization & Performance Startup',
      startMonth: mcMonth,
      endMonth: totalDurationToStartupMonths,
      durationMonths: commMonths,
      color: '#10b981',
      isCriticalPath: true,
      deliverableSummary: 'Pre-Startup Safety Review (PSSR), SOP commissioning & 72-h performance guarantee test',
    },
  ];

  const milestones: ScheduleMilestone[] = [
    {
      id: 'MS-G2',
      code: 'GATE 2',
      label: 'Concept Selection & FEL-3 Approval',
      month: fel2Months,
      stage: 'FEL-2',
      color: '#38bdf8',
      gateCriteria: 'AACE Class 4 approved; preferred option selected; IFD PFDs/H&MB & HAZID closed.',
    },
    {
      id: 'MS-G3',
      code: 'GATE 3 / FID',
      label: 'Final Investment Decision & EPC Award',
      month: fidMonth,
      stage: 'FEL-3 / FEED',
      color: '#3b82f6',
      gateCriteria: 'AACE Class 3 (±10–15%) approved; Frozen PFDs/H&MB; HAZOP P&IDs & binding bids complete.',
    },
    {
      id: 'MS-IFC',
      code: 'IFC',
      label: '90% 3D Model Freeze & IFC Issue',
      month: ifcMonth,
      stage: 'Detail Engineering',
      color: '#8b5cf6',
      gateCriteria: 'IFC P&IDs, ISOGEN isometrics, pipe support details, SIL verification & final MTOs issued.',
    },
    {
      id: 'MS-MC',
      code: 'MC',
      label: 'Mechanical Completion & PSSR Ready',
      month: mcMonth,
      stage: 'Construction',
      color: '#f97316',
      gateCriteria: 'All vendor skids installed, hydrotested, loop-checked & punch-list Cat-A items cleared.',
    },
    {
      id: 'MS-RFSU',
      code: 'STARTUP',
      label: 'Commissioning & Commercial Startup',
      month: totalDurationToStartupMonths,
      stage: 'Commissioning',
      color: '#10b981',
      gateCriteria: 'PSSR signed off, SOP-01/02 completed, nameplate capacity & product spec verified.',
    },
  ];

  // Exact 7-Attribute Stage-Gate Guideline Matrix from User Reference Table + Live Plant Scope
  const guidelineMatrix: StageGateGuidelineRow[] = [
    {
      attribute: 'Core Objective',
      fel2: 'Evaluate alternatives and select one preferred concept.',
      fel3: 'Freeze scope and produce a control-grade design for Final Investment Decision (FID).',
      detail: 'Translate basic design into Issued for Construction (IFC) documents.',
      plantLiveScope: `${model.plantCode} (${model.productLabel}) — ${packages.length} modular packages`,
    },
    {
      attribute: 'Cost Estimate',
      fel2: 'AACE Class 4 (±20% to 30%)',
      fel3: 'AACE Class 3 (±10% to 15%)',
      detail: 'Control budget (tracking actual commitments)',
      plantLiveScope: `TIC $${tic_MUSD}M · Eng. $${totalEngineeringCost_MUSD}M (${engCostPctOfTic}% TIC)`,
    },
    {
      attribute: 'Process (PFDs / P&IDs)',
      fel2: 'Issued for Design (IFD) PFDs and H&MB; preliminary P&IDs.',
      fel3: 'Frozen PFDs and H&MB; HAZOP-reviewed P&IDs with line/instrument lists.',
      detail: 'IFC P&IDs incorporating final vendor data and tie-in details.',
      plantLiveScope: `7-Case H&MB (${streams.length} streams) · ${instruments.length} ISA instruments · ${tiePoints.length} tie-points`,
    },
    {
      attribute: 'Equipment',
      fel2: 'Major equipment sizing and process datasheets; budget quotes.',
      fel3: 'Purchase-ready datasheets for long-lead items; binding vendor bids.',
      detail: 'Purchase orders issued; vendor drawing reviews and shop fabrication.',
      plantLiveScope: `${equipment.length} tagged units · ${vessels.length} ASME VIII vessels · ${profile.longLeads.length} critical LLIs`,
    },
    {
      attribute: 'Piping & Layout',
      fel2: 'Preliminary plot plan and major equipment arrangement.',
      fel3: 'Refined plot plan, 30%–60% 3D model, critical stress analysis, and MTOs.',
      detail: '90%–100% 3D model, piping isometrics, pipe support details, and final MTOs.',
      plantLiveScope: `${Math.round(totalPipeLen_m)} m 3D piping · ${streams.length} ISOGEN .PCF isos · B31.3 ${Math.round(kpis.maxStressRatio * 100)}%`,
    },
    {
      attribute: 'Safety & Risk',
      fel2: 'Qualitative hazard identification (HAZID) and risk register.',
      fel3: 'Formal HAZOP, relief/flare sizing (PSVs), and hazardous area classification.',
      detail: 'SIL verification, safety system logic programming, and pre-startup safety review (PSSR).',
      plantLiveScope: `${reliefs.length} API 520 PSV/TSVs · 7×7 IEC 61511 C&E SIL Matrix · ${sld.loads.length} MCC loads`,
    },
    {
      attribute: 'Gate / Milestone',
      fel2: `Gate 2 (Mo ${fel2Months}): Concept selection & approval to fund FEL-3.`,
      fel3: `Gate 3 / FID (Mo ${fidMonth}): Full project funding & EPC contract award.`,
      detail: `MC (Mo ${mcMonth}) & Startup (Mo ${totalDurationToStartupMonths}): Mechanical completion, commissioning & startup.`,
      plantLiveScope: `Total Schedule: ${totalDurationToStartupMonths} months · ${totalEngineeringHours.toLocaleString()} eng. hrs`,
    },
  ];

  const scaleSummary =
    model.plantId === 'NANO_CU'
      ? `${model.basis.nanoCuTarget_kgd ?? 100} kg/d Cu NP (${kpis.specificReboilerDuty_GJpt} nm)`
      : model.plantId === 'BIOGAS_SAF'
      ? `${(model.basis.biogasFlow_Nm3h ?? 10000).toLocaleString()} Nm³/h Biogas → ${kpis.co2Captured_tpd} TPD SAF`
      : model.plantId === 'DAC_TSA'
      ? `${model.basis.dacTarget_tpd ?? 100} TPD DAC-TSA (${model.basis.ambientCO2_ppm ?? 450} ppmv Air)`
      : `${kpis.co2Captured_tpd} TPD Amine-CO₂CCS (${model.basis.flueGasFlow_tph} t/h FG)`;

  return {
    plantId: model.plantId,
    plantCode: model.plantCode,
    plantTitle: model.plantTitle,
    scaleSummary,
    blendedRate_USD_hr,
    complexityFactor: profile.complexityFactor,
    complexityBasis: profile.complexityBasis,
    totalEngineeringHours,
    superCheAssistedHours,
    hoursSavedPct,
    totalEngineeringCost_MUSD,
    engCostPctOfTic,
    peakEngineeringFte,
    fel2Months,
    fel3Months,
    detailEngMonths,
    totalDurationToStartupMonths,
    fidMonth,
    ifcMonth,
    mcMonth,
    stages,
    disciplines: rawDiscs,
    activities,
    milestones,
    guidelineMatrix,
    longLeadItems: profile.longLeads,
  };
}

export function exportEpcScheduleCSV(report: EpcScheduleReport): void {
  const rows: string[][] = [
    ['SuperChE EPC Stage-Gate Schedule & Engineering Man-Hours', report.plantCode, report.scaleSummary],
    ['Total Duration to Startup (Months)', String(report.totalDurationToStartupMonths), 'FID Month', String(report.fidMonth), 'MC Month', String(report.mcMonth)],
    ['Total Traditional Eng. Hours', String(report.totalEngineeringHours), 'SuperChE-Assisted Hours', String(report.superCheAssistedHours), 'Eng Cost ($M)', String(report.totalEngineeringCost_MUSD)],
    [],
    ['STAGE SUMMARY', 'Cost Estimate', 'Start Mo', 'End Mo', 'Duration (Mo)', 'Eng Hours', 'SuperChE Hours', '% Eng', 'Avg FTE', 'Cost ($M)', 'Gate'],
    ...report.stages.map((s) => [
      s.title, s.costEstimateClass, String(s.startMonth), String(s.endMonth), String(s.durationMonths),
      String(s.totalHours), String(s.superCheHours), `${s.pctOfEngHours}%`, String(s.avgFte), String(s.cost_MUSD), s.gateLabel,
    ]),
    [],
    ['DISCIPLINE ENGINEERING HOURS', 'Code', 'FEL-2 (hrs)', 'FEL-3 / FEED (hrs)', 'Detail Eng (hrs)', 'Total Hours', 'SuperChE-Assisted (hrs)', '% Share', 'Peak FTE', 'Cost ($k)', 'Key Deliverables'],
    ...report.disciplines.map((d) => [
      d.discipline, d.code, String(d.fel2_hrs), String(d.fel3_hrs), String(d.detail_hrs),
      String(d.total_hrs), String(d.superCheAssisted_hrs), `${d.pctOfTotal}%`, String(d.peakFte), String(d.cost_kUSD), d.keyDeliverables,
    ]),
    [],
    ['EPC MASTER SCHEDULE (GANTT)', 'Phase', 'Start Mo', 'End Mo', 'Duration (Mo)', 'Critical Path', 'Key Deliverables'],
    ...report.activities.map((a) => [
      a.name, a.phase, String(a.startMonth), String(a.endMonth), String(a.durationMonths), a.isCriticalPath ? 'YES' : 'NO', a.deliverableSummary,
    ]),
    [],
    ['STAGE-GATE GUIDELINE MATRIX', 'FEL-2 (Select / Preliminary Design)', 'FEL-3 / FEED (Define / Basic Engineering)', 'Detail Engineering (Execute / EPC)', 'Live SuperChE Plant Scope'],
    ...report.guidelineMatrix.map((g) => [g.attribute, g.fel2, g.fel3, g.detail, g.plantLiveScope]),
  ];

  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SuperChE_${report.plantCode}_Schedule_EngHours.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
