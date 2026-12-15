/**
 * EPCScheduleEngine2 — True Bottom-Up Norm-Table EPC Schedule & Engineering Hours Engine
 *
 * Replaces flat average equipment hours with a fully traceable, multi-factor EPCM norm methodology:
 *   1. Equipment-Type Base Norms (by equipment kind & specialty rotating/centrifuge/package type)
 *   2. Size-Tier Multipliers (S / M / L / XL from live 3D geometry, thermal duty MWth, or shaft power kWe)
 *   3. Metallurgy & Design-Envelope Multipliers (CS, SS316L, LTCS/Cryo, Duplex, Cr-Mo, Hastelloy/Inconel/Incoloy, Vacuum, High-P, ATEX)
 *   4. Piping & Layout Norms (by NPS tier, alloy/rating class, ASME B31.3 stress/expansion loop & 3D run length)
 *   5. SIL- & Category-Weighted Instrument Norms (Analyzers, SIL-2, SIL-1, Control Valves, Drives, Standard Transmitters)
 *   6. Electrical Bus & Hazardous-Area Norms (13.8kV Rectifier, 4.16kV MV, 480V LV, 120V UPS/SIS × Class I Div 1/2)
 *   7. Sub-Package Interface & Battery-Limit Tie-Point Norms (modular vendor RFQ & coordination)
 *
 * Strictly mapped onto the 3-Stage EPC Guideline Table:
 *   - FEL-2 (Select / Preliminary Design)      — AACE Class 4 (±20–30%) -> Gate 2
 *   - FEL-3 / FEED (Define / Basic Engineering) — AACE Class 3 (±10–15%) -> Gate 3 / FID
 *   - Detail Engineering (Execute / EPC)        — Control Budget -> IFC, MC & Startup
 *
 * Full methodology documented in: EPC.md
 */

import { buildInstrumentIndex, InstrumentRow } from './docGenerator';
import { buildElectricalSld, buildReliefRegister, computeAsmeVessels } from './ifcEngineeringEngine';
import { EquipmentNode, PlantId, SolvedPlantModel, StreamEdge } from './types';

export type EpcStageId = 'FEL2' | 'FEL3' | 'DETAIL';
export type SizeTier = 'S' | 'M' | 'L' | 'XL';

export interface EquipmentNormRow {
  tag: string;
  name: string;
  subPackage: string;
  normCategory: string;
  baseNorm_hrs: number;
  sizeTier: SizeTier;
  sizeMetric: string;
  sizeMult: number;
  material: string;
  metallurgyClass: string;
  metEnvMult: number;
  envFlags: string;
  totalEquip_hrs: number;
  fel2_hrs: number;
  fel3_hrs: number;
  detail_hrs: number;
}

export interface InstrumentNormSummaryRow {
  category: string;
  silClass: string;
  count: number;
  unitNorm_hrs: number;
  total_hrs: number;
  fel2_hrs: number;
  fel3_hrs: number;
  detail_hrs: number;
  scopeNote: string;
}

export interface PipingNormSummaryRow {
  tierLabel: string;
  lineCount: number;
  totalLength_m: number;
  avgNps_in: number;
  baseLineNorm_hrs: number;
  total_hrs: number;
}

export interface PackageNormSummaryRow {
  pkgId: string;
  shortName: string;
  equipCount: number;
  tiePointCount: number;
  pkgCoord_hrs: number;
  equipNorm_hrs: number;
  totalPkgDirect_hrs: number;
}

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
  normDriverSummary: string;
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

export interface EpcScheduleReport2 {
  engineVersion: 'EPCScheduleEngine2';
  plantId: PlantId;
  plantCode: string;
  plantTitle: string;
  scaleSummary: string;
  blendedRate_USD_hr: number;
  hazAreaMultiplier: number;
  hazAreaClass: string;

  // Bottom-up Norm Totals
  equipNormTotal_hrs: number;
  pipingNormTotal_hrs: number;
  instrumentNormTotal_hrs: number;
  electricalNormTotal_hrs: number;
  packageInterfaceTotal_hrs: number;
  csaFoundationTotal_hrs: number;
  safetyStudiesTotal_hrs: number;
  pmControlsTotal_hrs: number;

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

  // EPCScheduleEngine2 Granular Norm Audit Tables
  equipmentNorms: EquipmentNormRow[];
  instrumentNorms: InstrumentNormSummaryRow[];
  pipingNorms: PipingNormSummaryRow[];
  packageNorms: PackageNormSummaryRow[];
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const round10 = (n: number) => Math.max(10, Math.round(n / 10) * 10);

// =============================================================================
// 1. EQUIPMENT-TYPE BASE NORM TABLE (Home-Office Hours @ Size M, Carbon Steel)
//    Covers Process + Mechanical + VDR + Direct Equipment Layout/Civil/Safety
// =============================================================================
interface EquipTypeNorm {
  category: string;
  baseHrs: number;
  // Distribution across disciplines for equipment-driven work
  procShare: number;
  mechShare: number;
  csaShare: number;
  safeShare: number;
}

function classifyEquipmentType(eq: EquipmentNode, plantId: PlantId): EquipTypeNorm {
  const n = eq.name.toLowerCase();
  const tag = eq.tag.toUpperCase();

  if (plantId === 'NANO_CU' && tag.startsWith('CF-')) {
    return { category: 'ATEX Inertized Centrifuge', baseHrs: 760, procShare: 0.24, mechShare: 0.50, csaShare: 0.14, safeShare: 0.12 };
  }
  if (plantId === 'NANO_CU' && tag.startsWith('M-')) {
    return { category: 'Ultrasonic Wash / 3-Phase Extractor', baseHrs: 520, procShare: 0.30, mechShare: 0.44, csaShare: 0.14, safeShare: 0.12 };
  }
  if (plantId === 'NANO_CU' && tag === 'V-501') {
    return { category: 'H₂ Vent Scrubber & Thermal Oxidizer', baseHrs: 740, procShare: 0.28, mechShare: 0.38, csaShare: 0.14, safeShare: 0.20 };
  }
  if (plantId === 'DAC_TSA' && eq.kind === 'column') {
    return { category: 'Modular Solid-Amine TVSA Contactor Bank', baseHrs: 920, procShare: 0.28, mechShare: 0.42, csaShare: 0.18, safeShare: 0.12 };
  }

  switch (eq.kind) {
    case 'reactor':
      return { category: 'Chemical / Catalytic Reactor', baseHrs: 1180, procShare: 0.34, mechShare: 0.40, csaShare: 0.12, safeShare: 0.14 };
    case 'compressor':
      return { category: 'Multi-Stage Compressor / Vacuum Train', baseHrs: 1080, procShare: 0.20, mechShare: 0.52, csaShare: 0.16, safeShare: 0.12 };
    case 'electrolyzer':
      return { category: 'PEM Electrolyzer Package', baseHrs: 1240, procShare: 0.24, mechShare: 0.42, csaShare: 0.16, safeShare: 0.18 };
    case 'turbine':
      return { category: 'Steam Turbine Generator (STG)', baseHrs: 1020, procShare: 0.20, mechShare: 0.52, csaShare: 0.18, safeShare: 0.10 };
    case 'column':
      return { category: 'Distillation / Absorption Column', baseHrs: 860, procShare: 0.32, mechShare: 0.42, csaShare: 0.16, safeShare: 0.10 };
    case 'heatpump':
      return { category: 'Industrial Heat Pump / Cryo Brine Chiller', baseHrs: 780, procShare: 0.26, mechShare: 0.48, csaShare: 0.16, safeShare: 0.10 };
    case 'chiller':
      return { category: 'Cryogenic Refrigeration / Liquefier', baseHrs: 820, procShare: 0.26, mechShare: 0.46, csaShare: 0.14, safeShare: 0.14 };
    case 'boiler':
      return { category: 'Packaged Steam Boiler', baseHrs: 720, procShare: 0.24, mechShare: 0.46, csaShare: 0.16, safeShare: 0.14 };
    case 'coolingtower':
      return { category: 'Induced-Draft Cooling Tower', baseHrs: 580, procShare: 0.20, mechShare: 0.42, csaShare: 0.30, safeShare: 0.08 };
    case 'dryer':
      return { category: 'Molecular Sieve Dehydration Skid', baseHrs: 540, procShare: 0.30, mechShare: 0.44, csaShare: 0.14, safeShare: 0.12 };
    case 'reboiler':
      return { category: 'Kettle / Thermosiphon Reboiler', baseHrs: 440, procShare: 0.30, mechShare: 0.48, csaShare: 0.14, safeShare: 0.08 };
    case 'exchanger':
      return { category: 'Process Heat Exchanger (TEMA/Plate)', baseHrs: 390, procShare: 0.32, mechShare: 0.48, csaShare: 0.12, safeShare: 0.08 };
    case 'bullet':
      return { category: 'Pressurized / Cryo Bullet Storage', baseHrs: 520, procShare: 0.20, mechShare: 0.46, csaShare: 0.20, safeShare: 0.14 };
    case 'blower':
      return { category: 'Centrifugal Blower / Axial Fan Array', baseHrs: 460, procShare: 0.22, mechShare: 0.50, csaShare: 0.20, safeShare: 0.08 };
    case 'vessel':
      if (n.includes('psa') || n.includes('membrane') || n.includes('guard')) {
        return { category: 'PSA / Membrane / Guard Bed Skid', baseHrs: 560, procShare: 0.32, mechShare: 0.44, csaShare: 0.14, safeShare: 0.10 };
      }
      if (n.includes('filter')) {
        return { category: 'Air / Gas Prefilter Bank', baseHrs: 320, procShare: 0.22, mechShare: 0.46, csaShare: 0.24, safeShare: 0.08 };
      }
      return { category: 'Pressure Vessel / Separator / Prep Drum', baseHrs: 360, procShare: 0.26, mechShare: 0.48, csaShare: 0.16, safeShare: 0.10 };
    case 'tank':
      return { category: 'Atmospheric / Cold Storage Tank', baseHrs: 340, procShare: 0.20, mechShare: 0.44, csaShare: 0.26, safeShare: 0.10 };
    case 'pump':
      return { category: 'Process Centrifugal / Metering Pump', baseHrs: 240, procShare: 0.22, mechShare: 0.54, csaShare: 0.16, safeShare: 0.08 };
    case 'psv':
      return { category: 'Governing Safety Relief Assembly (PSV)', baseHrs: 180, procShare: 0.25, mechShare: 0.25, csaShare: 0.05, safeShare: 0.45 };
    case 'substation':
      return { category: 'Electrical Substation / Pressurized E-House', baseHrs: 620, procShare: 0.08, mechShare: 0.20, csaShare: 0.52, safeShare: 0.20 };
    default:
      return { category: 'General Process Equipment', baseHrs: 350, procShare: 0.25, mechShare: 0.45, csaShare: 0.20, safeShare: 0.10 };
  }
}

// =============================================================================
// 2. SIZE-TIER MULTIPLIER (S: 0.80x | M: 1.00x | L: 1.25x | XL: 1.55x)
// =============================================================================
function evaluateSizeTier(eq: EquipmentNode): { tier: SizeTier; mult: number; metric: string } {
  const diam = eq.geometry.diameter_m ?? eq.geometry.width_m ?? 1.2;
  const h = eq.geometry.height_m ?? eq.geometry.length_m ?? 3.0;
  const duty = Math.abs(eq.duty_MW);
  const pwr = Math.abs(eq.power_kW);

  if (eq.kind === 'pump' || eq.kind === 'compressor' || eq.kind === 'blower' || eq.kind === 'turbine' || eq.kind === 'electrolyzer') {
    const label = `${Math.round(pwr)} kWe`;
    if (pwr >= 3000) return { tier: 'XL', mult: 1.55, metric: label };
    if (pwr >= 500) return { tier: 'L', mult: 1.25, metric: label };
    if (pwr >= 45) return { tier: 'M', mult: 1.00, metric: label };
    return { tier: 'S', mult: 0.80, metric: label };
  }

  if (eq.kind === 'exchanger' || eq.kind === 'reboiler' || eq.kind === 'boiler' || eq.kind === 'heatpump' || eq.kind === 'chiller' || eq.kind === 'coolingtower') {
    const label = duty >= 0.1 ? `${r2(duty)} MWth` : `${Math.round(duty * 1000)} kWth`;
    if (duty >= 20) return { tier: 'XL', mult: 1.55, metric: label };
    if (duty >= 5) return { tier: 'L', mult: 1.25, metric: label };
    if (duty >= 0.5) return { tier: 'M', mult: 1.00, metric: label };
    return { tier: 'S', mult: 0.80, metric: label };
  }

  // Vessels, columns, reactors, tanks, bullets, centrifuges -> sized by 3D geometry envelope
  const vol_m3 = r1((Math.PI * diam * diam / 4) * h);
  const label = `Ø${r1(diam)}m × ${r1(h)}m (${vol_m3} m³)`;
  if (diam >= 4.0 || h >= 20 || vol_m3 >= 200) return { tier: 'XL', mult: 1.55, metric: label };
  if (diam >= 2.2 || h >= 10 || vol_m3 >= 40) return { tier: 'L', mult: 1.25, metric: label };
  if (diam >= 1.1 || vol_m3 >= 6) return { tier: 'M', mult: 1.00, metric: label };
  return { tier: 'S', mult: 0.82, metric: label };
}

// =============================================================================
// 3. METALLURGY & DESIGN-ENVELOPE MULTIPLIER
// =============================================================================
function evaluateMetallurgyAndEnvelope(
  eq: EquipmentNode,
  plantId: PlantId
): { metClass: string; mult: number; flags: string } {
  const m = eq.material.toLowerCase();
  let mult = 1.0;
  let metClass = 'Carbon Steel (SA-516)';
  const flags: string[] = [];

  if (m.includes('hastelloy') || m.includes('c-276') || m.includes('incoloy') || m.includes('inconel') || m.includes('800') || m.includes('625')) {
    metClass = 'Exotic Ni-Alloy (Hastelloy/Inconel/Incoloy)';
    mult = 1.35;
  } else if (m.includes('cr') || m.includes('crmo')) {
    metClass = 'Chrome-Moly Alloy (2.25Cr-1Mo)';
    mult = 1.25;
  } else if (m.includes('duplex') || m.includes('2205') || m.includes('titanium') || m.includes('ti ')) {
    metClass = 'Duplex SS / Titanium';
    mult = 1.22;
  } else if (m.includes('ltcs') || m.includes('cryo') || m.includes('333')) {
    metClass = 'LTCS / Cryogenic Steel';
    mult = 1.20;
  } else if (m.includes('316') || m.includes('304') || m.includes('ss') || m.includes('stainless')) {
    metClass = 'Austenitic Stainless (SS316L/304L)';
    mult = 1.10;
  } else if (m.includes('atex') || m.includes('ex-proof')) {
    metClass = 'ATEX / Ex-Proof Enclosure';
    mult = 1.18;
  }

  // Design envelope adders (High-P, High-T, Cryo/Cold, Deep Vacuum, Class I Div 1)
  if (eq.designPressure_bara >= 40) {
    mult *= 1.15;
    flags.push(`High-P (${eq.designPressure_bara}b)`);
  } else if (eq.designPressure_bara >= 18) {
    mult *= 1.07;
    flags.push(`Med-P (${eq.designPressure_bara}b)`);
  }
  if (eq.designTemp_C >= 400) {
    mult *= 1.15;
    flags.push(`High-T (${eq.designTemp_C}°C)`);
  } else if (eq.operatingTemp_C <= -5) {
    mult *= 1.10;
    flags.push(`Cryo/Cold (${eq.operatingTemp_C}°C)`);
  }
  if (eq.operatingPressure_bara > 0 && eq.operatingPressure_bara < 0.5) {
    mult *= 1.08;
    flags.push(`Vacuum (${eq.operatingPressure_bara}b)`);
  }
  if (plantId === 'NANO_CU' && eq.tag !== 'CT-501') {
    mult *= 1.10;
    flags.push('Class I Div 1');
  } else if (plantId === 'BIOGAS_SAF' && eq.subPackage !== 'STEAM_POWER') {
    mult *= 1.05;
    flags.push('Class I Div 2');
  }

  return {
    metClass,
    mult: r2(mult),
    flags: flags.length > 0 ? flags.join(', ') : 'Std Envelope',
  };
}

// =============================================================================
// 4. SIL-WEIGHTED & CATEGORY-WEIGHTED INSTRUMENT NORM TABLE
// =============================================================================
function classifyInstrumentNorm(inst: InstrumentRow): { bucket: string; silClass: string; hrs: number; scope: string } {
  if (inst.category === 'Analyzer') {
    return {
      bucket: 'Online Process Analyzers (GC / O₂ / H₂ LEL / Moisture)',
      silClass: inst.silRating,
      hrs: inst.silRating === 'SIL-2' ? 185 : 155,
      scope: 'Sample conditioning system, analyzer shelter, calibration gas & Modbus/SIS interface',
    };
  }
  if (inst.category === 'Safety Valve') {
    return {
      bucket: 'Safety Relief Valves (API 520 PSV / TSV)',
      silClass: 'SIL-2',
      hrs: 135,
      scope: 'API 520/521 relief scenario calc, orifice datasheet, inlet/outlet hydraulics & ZSO switch',
    };
  }
  if (inst.silRating === 'SIL-2') {
    return {
      bucket: 'SIL-2 Safety Interlocks (ESDV / 2oo3 SIS Transmitters)',
      silClass: 'SIL-2',
      hrs: 145,
      scope: 'IEC 61511 SRS, LOPA/PFDavg verification, voting logic, proof-test spec & SIS FAT',
    };
  }
  if (inst.silRating === 'SIL-1') {
    return {
      bucket: 'SIL-1 Interlocks & Fast Anti-Surge Loops',
      silClass: 'SIL-1',
      hrs: 115,
      scope: 'SIL-1 verification, dynamic trip setpoints, solenoid/positioner & loop check',
    };
  }
  if (inst.category === 'Control Valve') {
    return {
      bucket: 'BPCS Modulating Control Valves (FCV/LCV/PCV/TCV)',
      silClass: 'BPCS',
      hrs: 105,
      scope: 'Cv sizing (50%/100%/120%), noise/cavitation check, smart HART positioner & datasheet',
    };
  }
  if (inst.category === 'Drive / Switch') {
    return {
      bucket: 'VFD / Motor Controls & Packaged BMS Interfaces',
      silClass: 'BPCS',
      hrs: 90,
      scope: 'Ethernet/IP & hardwired I/O mapping, VFD interlock schematic & sequence logic',
    };
  }
  return {
    bucket: 'Standard BPCS Field Transmitters (FT/PT/TT/LT/VT)',
    silClass: 'BPCS',
    hrs: 58,
    scope: 'ISA-5.1 datasheet, hook-up drawing, junction box wiring & DCS faceplate config',
  };
}

// =============================================================================
// 5. PIPING LINE NORM BY NPS TIER, PIPE SPEC & STRESS
// =============================================================================
function evaluateStreamPipingNorm(s: StreamEdge): { tier: string; baseHrs: number; totalHrs: number } {
  let tier = 'Small Bore (≤ 3" NPS)';
  let baseHrs = 165;
  if (s.nominalSize_in > 36) {
    tier = 'Mega Duct / Header (> 36" NPS)';
    baseHrs = 440;
  } else if (s.nominalSize_in >= 14) {
    tier = 'Large Bore (14" – 36" NPS)';
    baseHrs = 320;
  } else if (s.nominalSize_in >= 4) {
    tier = 'Medium Bore (4" – 12" NPS)';
    baseHrs = 230;
  }

  const sp = s.pipeSpec.toUpperCase();
  let specMult = 1.0;
  if (sp.includes('HC276') || sp.includes('INCOLOY') || sp.includes('900')) specMult = 1.32;
  else if (sp.includes('600') || sp.includes('CRMO') || sp.includes('LTCS')) specMult = 1.22;
  else if (sp.includes('300') || sp.includes('SS316') || sp.includes('DUPLEX')) specMult = 1.12;

  const stressAdder = s.stress.governingRatio > 0.65 || s.hasExpansionLoop ? 45 : 15;
  const lenHrs = s.length_m * 3.8 + s.supports.length * 6.5;
  const totalHrs = round10(baseHrs * specMult + stressAdder + lenHrs);
  return { tier, baseHrs, totalHrs };
}

interface PlantScheduleProfile {
  hazAreaMult: number;
  hazAreaClass: string;
  baseFel2Mo: number;
  baseFel3Mo: number;
  baseDetailMo: number;
  baseProcMo: number;
  baseConstMo: number;
  baseCommMo: number;
  refTic: number;
  longLeads: { tag: string; item: string; leadMonths: number; poTrigger: string }[];
}

const PLANT_SCHED_PROFILES: Record<PlantId, PlantScheduleProfile> = {
  AMINE_CO2CCS: {
    hazAreaMult: 1.0,
    hazAreaClass: 'Unclassified (Non-Flammable CO₂ / Aqueous Amine)',
    baseFel2Mo: 4.0, baseFel3Mo: 6.0, baseDetailMo: 10.0, baseProcMo: 12.0, baseConstMo: 13.0, baseCommMo: 3.0,
    refTic: 52.0,
    longLeads: [
      { tag: 'K-601', item: '4-Stage Integrally Geared CO₂ Compressor', leadMonths: 13, poTrigger: 'Gate 3 / FID' },
      { tag: 'C-102', item: 'SS316L Structured-Packing CO₂ Absorber Column', leadMonths: 11, poTrigger: 'Gate 3 / FID' },
      { tag: 'HP-301', item: 'Industrial MVR / Steam Heat Pump Skid', leadMonths: 10, poTrigger: 'FID + 1 mo' },
      { tag: 'SWG-501', item: '11 kV / 480 V Main Transformer & VFD Switchgear', leadMonths: 11, poTrigger: 'Gate 3 / FID' },
    ],
  },
  BIOGAS_SAF: {
    hazAreaMult: 1.12,
    hazAreaClass: 'Class I Div 2, Groups B/C/D (H₂ / Syngas / Jet-A1)',
    baseFel2Mo: 5.0, baseFel3Mo: 8.0, baseDetailMo: 13.0, baseProcMo: 15.0, baseConstMo: 16.0, baseCommMo: 4.0,
    refTic: 110.0,
    longLeads: [
      { tag: 'R-201', item: 'Incoloy 800HT Autothermal Reformer + 42b WHB E-201', leadMonths: 16, poTrigger: 'Early LLI @ FEL-3' },
      { tag: 'R-301', item: 'Multi-Tubular Boiling-Water Cobalt FT Reactor', leadMonths: 15, poTrigger: 'Gate 3 / FID' },
      { tag: 'EL-601', item: 'PEM Green H₂ Electrolyzer & 13.8 kV Rectifier Skid', leadMonths: 14, poTrigger: 'Gate 3 / FID' },
      { tag: 'R-401', item: '2.25Cr-1Mo 45 bara Wax Hydrocracker Reactor', leadMonths: 14, poTrigger: 'Gate 3 / FID' },
    ],
  },
  DAC_TSA: {
    hazAreaMult: 1.03,
    hazAreaClass: 'Unclassified (Ambient Air / Vacuum CO₂ / N₂ Guard)',
    baseFel2Mo: 4.0, baseFel3Mo: 6.5, baseDetailMo: 9.5, baseProcMo: 11.0, baseConstMo: 11.0, baseCommMo: 3.0,
    refTic: 68.0,
    longLeads: [
      { tag: 'A-101..103', item: 'Modular Solid-Amine TVSA Contactor Monolith Banks', leadMonths: 11, poTrigger: 'Gate 3 / FID' },
      { tag: 'VP-201', item: 'Oil-Free Dry Screw Vacuum Pump Train (0.20 bara)', leadMonths: 10, poTrigger: 'Gate 3 / FID' },
      { tag: 'HP-301', item: 'High-Temperature Industrial Heat Pump (105 °C)', leadMonths: 10, poTrigger: 'FID + 1 mo' },
      { tag: 'K-401', item: 'Integrally Geared CO₂ Export Compressor & 3A Dryer', leadMonths: 12, poTrigger: 'Gate 3 / FID' },
    ],
  },
  NANO_CU: {
    hazAreaMult: 1.20,
    hazAreaClass: 'Class I Div 1, Group B (H₂ / Hexane / Toluene + ATEX)',
    baseFel2Mo: 3.5, baseFel3Mo: 5.5, baseDetailMo: 8.5, baseProcMo: 10.0, baseConstMo: 9.0, baseCommMo: 3.0,
    refTic: 22.8,
    longLeads: [
      { tag: 'R-201', item: 'Hastelloy C-276 Jacketed Nano-Cu Reduction Reactor', leadMonths: 10, poTrigger: 'Gate 3 / FID' },
      { tag: 'CF-301..303', item: '3× ATEX Zone 1 Inertized 1,000 RPM Centrifuges', leadMonths: 11, poTrigger: 'Gate 3 / FID' },
      { tag: 'CH-501', item: 'Low-Temp -20 °C Glycol-Brine Cryo Chiller Skid', leadMonths: 9, poTrigger: 'FID + 1 mo' },
      { tag: 'C-401', item: '0.15 bara Vacuum Triglyme & Dual-Amine Column', leadMonths: 9, poTrigger: 'FID + 1 mo' },
    ],
  },
};

const DISC_STAGE_TILT: Record<string, { fel2: number; fel3: number; detail: number }> = {
  PROCESS: { fel2: 0.24, fel3: 0.40, detail: 0.36 },
  MECHANICAL: { fel2: 0.14, fel3: 0.30, detail: 0.56 },
  PIPING: { fel2: 0.08, fel3: 0.22, detail: 0.70 },
  IC_DCS: { fel2: 0.08, fel3: 0.24, detail: 0.68 },
  SAFETY_HSE: { fel2: 0.15, fel3: 0.42, detail: 0.43 },
  ELECTRICAL: { fel2: 0.08, fel3: 0.25, detail: 0.67 },
  CSA: { fel2: 0.07, fel3: 0.20, detail: 0.73 },
  PM_CTRL: { fel2: 0.15, fel3: 0.28, detail: 0.57 },
};

const SUPERCHE_SAVE_FRAC: Record<string, number> = {
  PROCESS: 0.42,
  MECHANICAL: 0.30,
  PIPING: 0.38,
  IC_DCS: 0.30,
  SAFETY_HSE: 0.22,
  ELECTRICAL: 0.28,
  CSA: 0.18,
  PM_CTRL: 0.25,
};

/**
 * Main EPCScheduleEngine2 Solver — True Bottom-Up Norm-Table Calculation
 */
export function buildEpcScheduleReport2(
  model: SolvedPlantModel,
  blendedRate_USD_hr = 145
): EpcScheduleReport2 {
  const prof = PLANT_SCHED_PROFILES[model.plantId];
  const nom = model.allCases.NOMINAL;
  const { equipment, streams, packages, tiePoints, kpis } = nom;
  const vessels = computeAsmeVessels(model);
  const reliefs = buildReliefRegister(model, vessels);
  const sld = buildElectricalSld(model);
  const instruments = buildInstrumentIndex(model);

  const tic_MUSD = Math.max(1.0, kpis.totalCapex_MUSD);
  const durScale = Math.max(0.68, Math.min(1.25, Math.pow(tic_MUSD / prof.refTic, 0.16)));

  // Schedule Durations (Months)
  const fel2Months = r1(prof.baseFel2Mo * durScale);
  const fel3Months = r1(prof.baseFel3Mo * durScale);
  const detailEngMonths = r1(prof.baseDetailMo * durScale);
  const procMonths = r1(prof.baseProcMo * durScale);
  const constMonths = r1(prof.baseConstMo * durScale);
  const commMonths = r1(prof.baseCommMo * Math.max(0.85, durScale));

  const fidMonth = r1(fel2Months + fel3Months);
  const ifcMonth = r1(fidMonth + detailEngMonths * 0.72);
  const procStart = r1(Math.max(fel2Months + fel3Months * 0.65, fidMonth - 1.5));
  const constStart = r1(fidMonth + detailEngMonths * 0.35);
  const mcMonth = r1(Math.max(fidMonth + detailEngMonths, procStart + procMonths + 2.0, constStart + constMonths));
  const totalDurationToStartupMonths = r1(mcMonth + commMonths);

  // ===========================================================================
  // A. BOTTOM-UP EQUIPMENT NORM ROLL-UP (Type × Size Tier × Metallurgy/Envelope)
  // ===========================================================================
  let eqProcHrs = 0;
  let eqMechHrs = 0;
  let eqCsaHrs = 0;
  let eqSafeHrs = 0;

  const equipmentNorms: EquipmentNormRow[] = equipment.map((eq) => {
    const tNorm = classifyEquipmentType(eq, model.plantId);
    const sz = evaluateSizeTier(eq);
    const met = evaluateMetallurgyAndEnvelope(eq, model.plantId);
    const tot = round10(tNorm.baseHrs * sz.mult * met.mult);
    const f2 = round10(tot * 0.14);
    const f3 = round10(tot * 0.32);
    const dt = Math.max(10, tot - f2 - f3);

    eqProcHrs += tot * tNorm.procShare;
    eqMechHrs += tot * tNorm.mechShare;
    eqCsaHrs += tot * tNorm.csaShare;
    eqSafeHrs += tot * tNorm.safeShare;

    return {
      tag: eq.tag,
      name: eq.name,
      subPackage: eq.subPackage,
      normCategory: tNorm.category,
      baseNorm_hrs: tNorm.baseHrs,
      sizeTier: sz.tier,
      sizeMetric: sz.metric,
      sizeMult: sz.mult,
      material: eq.material,
      metallurgyClass: met.metClass,
      metEnvMult: met.mult,
      envFlags: met.flags,
      totalEquip_hrs: tot,
      fel2_hrs: f2,
      fel3_hrs: f3,
      detail_hrs: dt,
    };
  });

  const equipNormTotal_hrs = equipmentNorms.reduce((a, e) => a + e.totalEquip_hrs, 0);

  // ===========================================================================
  // B. BOTTOM-UP PIPING NORM ROLL-UP (NPS Tier × Pipe Spec × Stress + 3D Run)
  // ===========================================================================
  const pipingBuckets = new Map<string, { count: number; len: number; npsSum: number; baseHrs: number; totHrs: number }>();
  for (const s of streams) {
    const res = evaluateStreamPipingNorm(s);
    const cur = pipingBuckets.get(res.tier) ?? { count: 0, len: 0, npsSum: 0, baseHrs: res.baseHrs, totHrs: 0 };
    cur.count += 1;
    cur.len += s.length_m;
    cur.npsSum += s.nominalSize_in;
    cur.totHrs += res.totalHrs;
    pipingBuckets.set(res.tier, cur);
  }
  const pipingNorms: PipingNormSummaryRow[] = Array.from(pipingBuckets.entries()).map(([tierLabel, b]) => ({
    tierLabel,
    lineCount: b.count,
    totalLength_m: r1(b.len),
    avgNps_in: r1(b.npsSum / Math.max(1, b.count)),
    baseLineNorm_hrs: b.baseHrs,
    total_hrs: b.totHrs,
  }));
  const pipingNormTotal_hrs = pipingNorms.reduce((a, p) => a + p.total_hrs, 0);
  const totalPipeLen_m = streams.reduce((a, s) => a + s.length_m, 0);

  // ===========================================================================
  // C. SIL- & CATEGORY-WEIGHTED INSTRUMENT NORM ROLL-UP
  // ===========================================================================
  const instBuckets = new Map<string, { silClass: string; count: number; unitHrs: number; totHrs: number; scope: string }>();
  let instToSafetyHrs = 0;
  let instToIcHrs = 0;

  for (const inst of instruments) {
    const c = classifyInstrumentNorm(inst);
    const key = `${c.bucket}|${c.silClass}`;
    const cur = instBuckets.get(key) ?? { silClass: c.silClass, count: 0, unitHrs: c.hrs, totHrs: 0, scope: c.scope };
    cur.count += 1;
    cur.totHrs += c.hrs;
    instBuckets.set(key, cur);

    if (inst.category === 'Safety Valve') {
      instToSafetyHrs += c.hrs * 0.70;
      instToIcHrs += c.hrs * 0.30;
    } else if (inst.silRating === 'SIL-2' || inst.silRating === 'SIL-1') {
      instToSafetyHrs += c.hrs * 0.35;
      instToIcHrs += c.hrs * 0.65;
    } else {
      instToIcHrs += c.hrs;
    }
  }

  const instrumentNorms: InstrumentNormSummaryRow[] = Array.from(instBuckets.entries())
    .map(([key, b]) => {
      const category = key.split('|')[0];
      const f2 = round10(b.totHrs * 0.08);
      const f3 = round10(b.totHrs * 0.26);
      const dt = Math.max(10, b.totHrs - f2 - f3);
      return {
        category,
        silClass: b.silClass,
        count: b.count,
        unitNorm_hrs: b.unitHrs,
        total_hrs: b.totHrs,
        fel2_hrs: f2,
        fel3_hrs: f3,
        detail_hrs: dt,
        scopeNote: b.scope,
      };
    })
    .sort((a, b) => b.total_hrs - a.total_hrs);

  const instrumentNormTotal_hrs = instrumentNorms.reduce((a, r) => a + r.total_hrs, 0);

  // ===========================================================================
  // D. ELECTRICAL BUS & HAZARDOUS AREA NORM ROLL-UP
  // ===========================================================================
  let elecBaseHrs = 420; // Main SLD, utility tie-in, short-circuit/arc-flash/grounding study
  for (const l of sld.loads) {
    const busNorm =
      l.bus === '13.8kV MV Rectifier'
        ? 260
        : l.bus === '4.16kV MV Switchgear'
        ? 175
        : l.bus === '120V UPS / SIS'
        ? 150
        : 85;
    const areaMult = l.hazAreaClass.includes('Div 1') ? 1.22 : l.hazAreaClass.includes('Div 2') ? 1.10 : 1.0;
    elecBaseHrs += busNorm * areaMult;
  }
  const electricalNormTotal_hrs = round10(elecBaseHrs);

  // ===========================================================================
  // E. SUB-PACKAGE INTERFACE & BATTERY-LIMIT TIE-POINT NORM ROLL-UP
  // ===========================================================================
  const packageNorms: PackageNormSummaryRow[] = packages.map((pkg) => {
    const tpCount = pkg.tiePointsIn.length + pkg.tiePointsOut.length;
    const pkgEqHrs = equipmentNorms
      .filter((e) => e.subPackage === pkg.id)
      .reduce((a, e) => a + e.totalEquip_hrs, 0);
    // Base package RFQ/interface spec (280 hrs) + 65 hrs per battery-limit tie-point
    const pkgCoord_hrs = round10(280 + tpCount * 65);
    return {
      pkgId: pkg.id,
      shortName: pkg.shortName,
      equipCount: pkg.equipmentIds.length,
      tiePointCount: tpCount,
      pkgCoord_hrs,
      equipNorm_hrs: pkgEqHrs,
      totalPkgDirect_hrs: pkgCoord_hrs + pkgEqHrs,
    };
  });
  const packageInterfaceTotal_hrs = packageNorms.reduce((a, p) => a + p.pkgCoord_hrs, 0);

  // ===========================================================================
  // F. PLANT-WIDE PROCESS, SAFETY STUDIES, CSA PLOT/RACK & PM/CONTROLS ADDERS
  // ===========================================================================
  // Scale gently with TIC for site-wide plot, geotech, pipe rack, HAZOP workshops, and EPCM controls
  const scaleAdd = Math.pow(Math.max(0.2, tic_MUSD / 50.0), 0.38);

  const procPlantWide = 1400 * scaleAdd * prof.hazAreaMult; // Overall HMB, DWSIM/HYSYS, PFD/P&ID master integration, SOPs
  const pipingPlantWide = (650 + tiePoints.length * 45) * scaleAdd; // Plot plan, 30/60/90% 3D model reviews, tie-in list
  const icPlantWide = (750 + packages.length * 110) * scaleAdd; // DCS/SIS architecture, control narrative, FAT/SAT
  const safetyPlantWide = (950 + reliefs.length * 45) * prof.hazAreaMult; // HAZID, formal HAZOP facilitation, LOPA, NFPA 497, PSSR
  const csaPlantWide = (1200 + totalPipeLen_m * 2.2) * scaleAdd; // Geotech, site drainage, main pipe rack steel, paving

  // Assemble exact 8 discipline totals directly from bottom-up norms + plant-wide studies
  const rawDiscTotals: Record<string, { hrs: number; driver: string }> = {
    PROCESS: {
      hrs: round10(eqProcHrs + procPlantWide + packageInterfaceTotal_hrs * 0.25),
      driver: `Equip process norms (${Math.round(eqProcHrs).toLocaleString()}h) + 7-Case HMB/Sim/P&IDs + ${packages.length} pkg specs`,
    },
    MECHANICAL: {
      hrs: round10(eqMechHrs + packageInterfaceTotal_hrs * 0.35),
      driver: `${equipment.length} typed/sized/alloy equipment norms (${Math.round(eqMechHrs).toLocaleString()}h) + ASME VIII & VDR`,
    },
    PIPING: {
      hrs: round10(pipingNormTotal_hrs + pipingPlantWide + packageInterfaceTotal_hrs * 0.20),
      driver: `${streams.length} NPS/spec lines (${pipingNormTotal_hrs.toLocaleString()}h) + ${Math.round(totalPipeLen_m)}m 3D rack & B31.3`,
    },
    IC_DCS: {
      hrs: round10(instToIcHrs + icPlantWide),
      driver: `${instruments.length} SIL-weighted tags (${Math.round(instToIcHrs).toLocaleString()}h) + DCS/SIS architecture & FAT`,
    },
    SAFETY_HSE: {
      hrs: round10(eqSafeHrs + instToSafetyHrs + safetyPlantWide),
      driver: `Equip/SIL norms (${Math.round(eqSafeHrs + instToSafetyHrs).toLocaleString()}h) + ${reliefs.length} PSVs, HAZOP & ${prof.hazAreaMult}× area`,
    },
    ELECTRICAL: {
      hrs: electricalNormTotal_hrs,
      driver: `${sld.loads.length} MCC/MV/UPS loads × HazArea (${prof.hazAreaMult}×) + SLD & grounding`,
    },
    CSA: {
      hrs: round10(eqCsaHrs + csaPlantWide),
      driver: `Equip pedestals (${Math.round(eqCsaHrs).toLocaleString()}h) + ${Math.round(totalPipeLen_m)}m pipe rack steel & geotech`,
    },
    PM_CTRL: {
      hrs: 0, // Computed below as 8.5% of technical engineering hours + package coordination
      driver: '',
    },
  };

  const techSum = Object.values(rawDiscTotals).reduce((a, v) => a + v.hrs, 0);
  const pmControlsTotal_hrs = round10(techSum * 0.085 + packageInterfaceTotal_hrs * 0.20);
  rawDiscTotals.PM_CTRL = {
    hrs: pmControlsTotal_hrs,
    driver: `8.5% technical hours + ${packages.length} sub-package RFQs, Class 4/3/Control & P6 schedule`,
  };

  const DISC_INFO: Record<string, { name: string; code: string; color: string; deliverables: string }> = {
    PROCESS: { name: 'Process Engineering', code: 'PROC', color: '#0ea5e9', deliverables: 'DBM, IFD/Frozen PFDs, 7-Case H&MB, DWSIM/HYSYS, P&IDs & SOPs' },
    MECHANICAL: { name: 'Mechanical & Rotating Equipment', code: 'MECH', color: '#3b82f6', deliverables: 'Equipment sizing, ASME Sec. VIII datasheets, LLI bids & VDR' },
    PIPING: { name: 'Piping, 3D CAD & Stress', code: 'PIPE', color: '#f97316', deliverables: 'Plot plan, 30%/60%/90% 3D model, B31.3 stress, ISOGEN .PCF & MTOs' },
    IC_DCS: { name: 'Instrumentation, Controls & DCS', code: 'INST', color: '#8b5cf6', deliverables: 'ISA-5.1 index, control valves, control narrative, DCS/SIS logic & FAT' },
    SAFETY_HSE: { name: 'Process Safety, HAZOP & SIL', code: 'SAFE', color: '#ef4444', deliverables: 'HAZID, formal HAZOP, API 520 PSV sizing, Haz. Area, SIL & PSSR' },
    ELECTRICAL: { name: 'Electrical Engineering', code: 'ELEC', color: '#eab308', deliverables: 'SLD, NEC/IEC MCC load list, transformer/VFD specs & Class I wiring' },
    CSA: { name: 'Civil, Structural & Architectural', code: 'CSA', color: '#10b981', deliverables: 'Geotech, vessel/compressor foundations, pipe rack steel & E-House' },
    PM_CTRL: { name: 'Project Mgmt, Controls & Cost Est.', code: 'PMCS', color: '#ec4899', deliverables: 'AACE Class 4/3 & Control Budget, Master schedule, gate packs & RFQs' },
  };

  const discOrder = ['PROCESS', 'MECHANICAL', 'PIPING', 'IC_DCS', 'SAFETY_HSE', 'ELECTRICAL', 'CSA', 'PM_CTRL'];
  const disciplines: DisciplineHoursRow[] = discOrder.map((key) => {
    const info = DISC_INFO[key];
    const tilt = DISC_STAGE_TILT[key];
    const totTarget = rawDiscTotals[key].hrs;
    const f2 = round10(totTarget * tilt.fel2);
    const f3 = round10(totTarget * tilt.fel3);
    const dt = Math.max(10, totTarget - f2 - f3);
    const total = f2 + f3 + dt;
    const assisted = round10(total * (1 - SUPERCHE_SAVE_FRAC[key]));
    const peakFte = r1(Math.max(0.5, (Math.max(dt / Math.max(1, detailEngMonths), f3 / Math.max(1, fel3Months)) * 1.3) / 160));
    return {
      id: key,
      discipline: info.name,
      code: info.code,
      color: info.color,
      fel2_hrs: f2,
      fel3_hrs: f3,
      detail_hrs: dt,
      total_hrs: total,
      superCheAssisted_hrs: assisted,
      pctOfTotal: 0,
      peakFte,
      cost_kUSD: Math.round((total * blendedRate_USD_hr) / 1000),
      normDriverSummary: rawDiscTotals[key].driver,
      keyDeliverables: info.deliverables,
    };
  });

  const totalEngineeringHours = disciplines.reduce((a, d) => a + d.total_hrs, 0);
  const superCheAssistedHours = disciplines.reduce((a, d) => a + d.superCheAssisted_hrs, 0);
  for (const d of disciplines) {
    d.pctOfTotal = r1((d.total_hrs / Math.max(1, totalEngineeringHours)) * 100);
  }

  const fel2Hrs = disciplines.reduce((a, d) => a + d.fel2_hrs, 0);
  const fel3Hrs = disciplines.reduce((a, d) => a + d.fel3_hrs, 0);
  const detailHrs = disciplines.reduce((a, d) => a + d.detail_hrs, 0);

  const fel2SuperChe = round10(fel2Hrs * 0.62);
  const fel3SuperChe = round10(fel3Hrs * 0.68);
  const detailSuperChe = Math.max(round10(detailHrs * 0.72), superCheAssistedHours - fel2SuperChe - fel3SuperChe);

  const totalEngineeringCost_MUSD = r2((totalEngineeringHours * blendedRate_USD_hr) / 1e6);
  const engCostPctOfTic = r1((totalEngineeringCost_MUSD / tic_MUSD) * 100);
  const hoursSavedPct = r1(((totalEngineeringHours - superCheAssistedHours) / Math.max(1, totalEngineeringHours)) * 100);
  const peakEngineeringFte = r1(disciplines.reduce((a, d) => a + d.peakFte, 0) * 0.82);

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
      deliverableSummary: `Critical LLIs: ${prof.longLeads.slice(0, 2).map((l) => l.tag).join(', ')} (${prof.longLeads[0].leadMonths} mo lead)`,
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
    { id: 'MS-G2', code: 'GATE 2', label: 'Concept Selection & FEL-3 Approval', month: fel2Months, stage: 'FEL-2', color: '#38bdf8', gateCriteria: 'AACE Class 4 approved; preferred concept selected; IFD PFDs/H&MB & HAZID closed.' },
    { id: 'MS-G3', code: 'GATE 3 / FID', label: 'Final Investment Decision & EPC Award', month: fidMonth, stage: 'FEL-3 / FEED', color: '#3b82f6', gateCriteria: 'AACE Class 3 (±10–15%) approved; Frozen PFDs/H&MB; HAZOP P&IDs & binding bids complete.' },
    { id: 'MS-IFC', code: 'IFC', label: '90% 3D Model Freeze & IFC Issue', month: ifcMonth, stage: 'Detail Engineering', color: '#8b5cf6', gateCriteria: 'IFC P&IDs, ISOGEN isometrics, pipe support details, SIL verification & final MTOs issued.' },
    { id: 'MS-MC', code: 'MC', label: 'Mechanical Completion & PSSR Ready', month: mcMonth, stage: 'Construction', color: '#f97316', gateCriteria: 'All vendor skids installed, hydrotested, loop-checked & punch-list Cat-A items cleared.' },
    { id: 'MS-RFSU', code: 'STARTUP', label: 'Commissioning & Commercial Startup', month: totalDurationToStartupMonths, stage: 'Commissioning', color: '#10b981', gateCriteria: 'PSSR signed off, SOP-01/02 completed, nameplate capacity & product spec verified.' },
  ];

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
      plantLiveScope: `TIC $${tic_MUSD}M · EPCScheduleEngine2: $${totalEngineeringCost_MUSD}M (${engCostPctOfTic}% TIC)`,
    },
    {
      attribute: 'Process (PFDs / P&IDs)',
      fel2: 'Issued for Design (IFD) PFDs and H&MB; preliminary P&IDs.',
      fel3: 'Frozen PFDs and H&MB; HAZOP-reviewed P&IDs with line/instrument lists.',
      detail: 'IFC P&IDs incorporating final vendor data and tie-in details.',
      plantLiveScope: `7-Case H&MB (${streams.length} streams) · ${instruments.length} SIL-weighted instruments (${instrumentNormTotal_hrs.toLocaleString()}h)`,
    },
    {
      attribute: 'Equipment',
      fel2: 'Major equipment sizing and process datasheets; budget quotes.',
      fel3: 'Purchase-ready datasheets for long-lead items; binding vendor bids.',
      detail: 'Purchase orders issued; vendor drawing reviews and shop fabrication.',
      plantLiveScope: `${equipment.length} norm-rated units (${equipNormTotal_hrs.toLocaleString()}h) · ${vessels.length} ASME VIII vessels`,
    },
    {
      attribute: 'Piping & Layout',
      fel2: 'Preliminary plot plan and major equipment arrangement.',
      fel3: 'Refined plot plan, 30%–60% 3D model, critical stress analysis, and MTOs.',
      detail: '90%–100% 3D model, piping isometrics, pipe support details, and final MTOs.',
      plantLiveScope: `${Math.round(totalPipeLen_m)}m 3D piping (${pipingNormTotal_hrs.toLocaleString()}h) · ${streams.length} ISOGEN .PCF isos`,
    },
    {
      attribute: 'Safety & Risk',
      fel2: 'Qualitative hazard identification (HAZID) and risk register.',
      fel3: 'Formal HAZOP, relief/flare sizing (PSVs), and hazardous area classification.',
      detail: 'SIL verification, safety system logic programming, and pre-startup safety review (PSSR).',
      plantLiveScope: `${reliefs.length} API 520 PSVs · ${prof.hazAreaClass} (${prof.hazAreaMult}×)`,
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
    engineVersion: 'EPCScheduleEngine2',
    plantId: model.plantId,
    plantCode: model.plantCode,
    plantTitle: model.plantTitle,
    scaleSummary,
    blendedRate_USD_hr,
    hazAreaMultiplier: prof.hazAreaMult,
    hazAreaClass: prof.hazAreaClass,
    equipNormTotal_hrs,
    pipingNormTotal_hrs,
    instrumentNormTotal_hrs,
    electricalNormTotal_hrs,
    packageInterfaceTotal_hrs,
    csaFoundationTotal_hrs: rawDiscTotals.CSA.hrs,
    safetyStudiesTotal_hrs: rawDiscTotals.SAFETY_HSE.hrs,
    pmControlsTotal_hrs,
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
    disciplines,
    activities,
    milestones,
    guidelineMatrix,
    longLeadItems: prof.longLeads,
    equipmentNorms,
    instrumentNorms,
    pipingNorms,
    packageNorms,
  };
}

export function exportEpcSchedule2CSV(report: EpcScheduleReport2): void {
  const rows: string[][] = [
    ['SuperChE EPCScheduleEngine2 — Bottom-Up Norm-Table Schedule & Engineering Man-Hours', report.plantCode, report.scaleSummary],
    ['Total Duration to Startup (Months)', String(report.totalDurationToStartupMonths), 'FID Month', String(report.fidMonth), 'MC Month', String(report.mcMonth)],
    ['Total Traditional Eng. Hours', String(report.totalEngineeringHours), 'SuperChE-Assisted Hours', String(report.superCheAssistedHours), 'Eng Cost ($M)', String(report.totalEngineeringCost_MUSD)],
    [],
    ['DISCIPLINE ENGINEERING HOURS', 'Code', 'FEL-2 (hrs)', 'FEL-3 / FEED (hrs)', 'Detail Eng (hrs)', 'Total Hours', 'SuperChE Hrs', '% Share', 'Peak FTE', 'Cost ($k)', 'Bottom-Up Norm Driver'],
    ...report.disciplines.map((d) => [
      d.discipline, d.code, String(d.fel2_hrs), String(d.fel3_hrs), String(d.detail_hrs),
      String(d.total_hrs), String(d.superCheAssisted_hrs), `${d.pctOfTotal}%`, String(d.peakFte), String(d.cost_kUSD), d.normDriverSummary,
    ]),
    [],
    ['EQUIPMENT NORM BREAKDOWN', 'Equipment Name', 'Package', 'Norm Category', 'Base Hrs', 'Size Tier', 'Size Metric', 'Size Mult', 'Material', 'Met/Env Mult', 'Flags', 'Total Hrs', 'FEL-2', 'FEED', 'Detail'],
    ...report.equipmentNorms.map((e) => [
      e.tag, e.name, e.subPackage, e.normCategory, String(e.baseNorm_hrs), e.sizeTier, e.sizeMetric,
      String(e.sizeMult), e.material, String(e.metEnvMult), e.envFlags, String(e.totalEquip_hrs),
      String(e.fel2_hrs), String(e.fel3_hrs), String(e.detail_hrs),
    ]),
    [],
    ['SIL-WEIGHTED INSTRUMENT NORMS', 'SIL Class', 'Count', 'Unit Norm (hrs)', 'Total Hrs', 'FEL-2', 'FEED', 'Detail', 'Scope'],
    ...report.instrumentNorms.map((i) => [
      i.category, i.silClass, String(i.count), String(i.unitNorm_hrs), String(i.total_hrs),
      String(i.fel2_hrs), String(i.fel3_hrs), String(i.detail_hrs), i.scopeNote,
    ]),
    [],
    ['PIPING NPS/SPEC NORMS', 'Line Count', 'Total 3D Len (m)', 'Avg NPS (in)', 'Base Norm (hrs/line)', 'Total Hrs'],
    ...report.pipingNorms.map((p) => [
      p.tierLabel, String(p.lineCount), String(p.totalLength_m), String(p.avgNps_in), String(p.baseLineNorm_hrs), String(p.total_hrs),
    ]),
    [],
    ['SUB-PACKAGE INTERFACE NORMS', 'Package', 'Equip Count', 'Tie-Points', 'Pkg/TP Coord Hrs', 'Equip Norm Hrs', 'Direct Total Hrs'],
    ...report.packageNorms.map((p) => [
      p.pkgId, p.shortName, String(p.equipCount), String(p.tiePointCount), String(p.pkgCoord_hrs), String(p.equipNorm_hrs), String(p.totalPkgDirect_hrs),
    ]),
  ];

  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SuperChE_${report.plantCode}_EPCScheduleEngine2.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
