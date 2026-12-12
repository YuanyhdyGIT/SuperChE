import {
  API_526_ORIFICES,
  DEFAULT_DESIGN_BASIS,
  STANDARD_NPS_INCHES,
  SubPackageMeta,
  npsToDN,
} from './constants';
import {
  buildPipeSupports,
  buildPipeWaypoints,
  detectPlantClashes,
  evaluatePipeStress,
} from './pipingCadEngine';
import {
  CaseDefinition,
  CheckSeverity,
  DesignBasis,
  DesignCheck,
  EngineeringBranch,
  EquipmentNode,
  EquipmentParamOverride,
  FluidPhase,
  OperatingCaseId,
  PipeRouteOverride,
  PlantKPIs,
  SolvedCaseSnapshot,
  SolvedPlantModel,
  StreamEdge,
  SubPackageId,
  SubPackageSummary,
  TiePoint,
  Vec3,
} from './types';

function round(n: number, dec = 2): number {
  const f = Math.pow(10, dec);
  return Math.round(n * f) / f;
}

function selectStandardNPS(requiredDiameter_m: number, minNPS = 2): number {
  const reqIn = requiredDiameter_m / 0.0254;
  for (const nps of STANDARD_NPS_INCHES) {
    if (nps >= minNPS && nps >= reqIn) return nps;
  }
  return STANDARD_NPS_INCHES[STANDARD_NPS_INCHES.length - 1];
}

function selectAPI526Orifice(reqArea_cm2: number): { letter: string; area_cm2: number } {
  for (const o of API_526_ORIFICES) {
    if (o.area_cm2 >= reqArea_cm2) return o;
  }
  return API_526_ORIFICES[API_526_ORIFICES.length - 1];
}

function worstSeverity(checks: DesignCheck[]): CheckSeverity {
  if (checks.some((c) => c.severity === 'critical')) return 'critical';
  if (checks.some((c) => c.severity === 'warning')) return 'warning';
  return 'ok';
}

export const BIOGAS_SAF_CASES: CaseDefinition[] = [
  {
    id: 'NOMINAL',
    code: 'CASE-100',
    label: 'Nominal Operation (100% Biogas)',
    shortLabel: 'Nominal 100%',
    category: 'normal',
    loadFactor: 1.0,
    description: 'Steady-state nameplate Biogas-to-SAF operation (ASTM D7566 FT-SPK jet fuel production).',
    color: '#10b981',
  },
  {
    id: 'TURNDOWN_50',
    code: 'CASE-050',
    label: 'Turndown Operation (50% Biogas)',
    shortLabel: 'Turndown 50%',
    category: 'turndown',
    loadFactor: 0.5,
    description: '50% biogas supply. Evaluates Reformer firing turndown, FT gas velocity, compressor anti-surge, and fractionator weeping.',
    color: '#38bdf8',
  },
  {
    id: 'TURNUP_120',
    code: 'CASE-120',
    label: 'Turn-Up / Peak Design (120%)',
    shortLabel: 'Turn-Up 120%',
    category: 'turnup',
    loadFactor: 1.2,
    description: 'Peak hydraulic & exothermic FT heat-removal capacity (120%). Governs reactor tubes, fractionator Ø, and compressor kW.',
    color: '#f59e0b',
  },
  {
    id: 'SAFETY_BLOCKED_OUTLET',
    code: 'SAFE-FTRUN',
    label: 'Safety: FT Reactor Runaway / Cooling Loss',
    shortLabel: 'Safety: FT Runaway',
    category: 'safety',
    loadFactor: 1.0,
    description: 'Loss of boiling-water cooling on exothermic FT Reactor R-301; pressure rises to 110% MAWP and PSV-301 relieves to flare.',
    color: '#ef4444',
  },
  {
    id: 'SAFETY_CW_FAILURE',
    code: 'SAFE-CWF',
    label: 'Safety: Cooling Water Failure',
    shortLabel: 'Safety: CW Failure',
    category: 'safety',
    loadFactor: 1.0,
    description: 'Total CW pump P-501 trip; FT condenser E-301 & SAF overhead condenser E-402 lose duty; emergency flare blowdown active.',
    color: '#f97316',
  },
  {
    id: 'SAFETY_FIRE',
    code: 'SAFE-FIRE',
    label: 'Safety: Hydrocarbon Pool Fire (API 521)',
    shortLabel: 'Safety: Pool Fire',
    category: 'safety',
    loadFactor: 1.0,
    description: 'External hydrocarbon pool fire enveloping FT Reactor R-301 & Fractionator C-401 (API 521 wetted area relief).',
    color: '#dc2626',
  },
  {
    id: 'SAFETY_COMP_TRIP',
    code: 'SAFE-CTRIP',
    label: 'Safety: Biogas/Syngas Compressor Trip',
    shortLabel: 'Safety: Comp. Trip',
    category: 'safety',
    loadFactor: 1.0,
    description: 'Feed Compressor K-101 trips; Reformer R-201 shifts to steam purge & FT synthesis enters hot standby.',
    color: '#e11d48',
  },
];

export const BIOGAS_SAF_PACKAGE_META: Record<string, SubPackageMeta> = {
  BIOGAS_CLEAN: {
    id: 'BIOGAS_CLEAN',
    name: 'Biogas Cleaning & Compression',
    shortName: 'Biogas Clean',
    color: '#22c55e',
    vendorCategory: 'Biogas Upgrading & Polishing OEM',
    defaultVendor: 'DMT / Bright Biomethane Skid',
    vendorOptions: [
      'DMT / Bright Biomethane Skid',
      'Carbotech / EnviTec Biogas Prep',
      'Air Liquide Biogas Membrane Skid',
    ],
    scopeDescription:
      'Raw biogas boosting, deep H₂S (<0.1 ppmv) & siloxane carbon/ZnO guard beds, CO₂ membrane trim, and 26 bara feed compression.',
  },
  SYNGAS_REF: {
    id: 'SYNGAS_REF',
    name: 'Biogas Reforming & Syngas Conditioning',
    shortName: 'Syngas Reformer',
    color: '#f97316',
    vendorCategory: 'Reforming & Syngas Licensor',
    defaultVendor: 'Topsoe eREACT / ATR Modular Reformer',
    vendorOptions: [
      'Topsoe eREACT / ATR Modular Reformer',
      'Johnson Matthey HyCO / Dry Reformer',
      'Linde Modular Biogas-to-Syngas',
    ],
    scopeDescription:
      'Combined Dry/Steam Autothermal Reformer (880 °C), Waste Heat Boiler (42 bara HP steam), H₂ PSA slipstream, and syngas quench.',
  },
  FT_SYNTH: {
    id: 'FT_SYNTH',
    name: 'Fischer–Tropsch Synthesis Island',
    shortName: 'FT Synthesis',
    color: '#3b82f6',
    vendorCategory: 'Modular Fischer–Tropsch OEM',
    defaultVendor: 'Velocys / Ineratec Modular Cobalt FT',
    vendorOptions: [
      'Velocys / Ineratec Modular Cobalt FT',
      'Sasol / Topsoe Slurry-Phase FT',
      'Johnson Matthey / BP CANS FT',
    ],
    scopeDescription:
      'Exothermic Cobalt-catalyst FT synthesis reactors (225 °C / 22 bara) with boiling-water MP steam generation, 3-phase syncrude separation, and flare relief.',
  },
  SAF_UPGRADE: {
    id: 'SAF_UPGRADE',
    name: 'Hydrocracking & SAF Fractionation',
    shortName: 'SAF Upgrading',
    color: '#ec4899',
    vendorCategory: 'Hydroprocessing & Refining Licensor',
    defaultVendor: 'Honeywell UOP / Axens FT-SPK Skid',
    vendorOptions: [
      'Honeywell UOP / Axens FT-SPK Skid',
      'Topsoe HydroFlex SAF Package',
      'Chevron Lummus Isocracking Skid',
    ],
    scopeDescription:
      'FT wax hydrocracking & hydroisomerization (350 °C / 45 bara), SAF product fractionation column, and ASTM D7566 Jet-A1 certification tankage.',
  },
  STEAM_POWER: {
    id: 'STEAM_POWER',
    name: 'Heat Recovery Steam & Cooling Tower',
    shortName: 'Steam & Cooling',
    color: '#06b6d4',
    vendorCategory: 'Steam Turbine & Cooling OEM',
    defaultVendor: 'Siemens SST-150 + SPX Marley Tower',
    vendorOptions: [
      'Siemens SST-150 + SPX Marley Tower',
      'MAN Backpressure STG + Evapco FRP',
      'Shin Nippon STG + Hybrid Cooler',
    ],
    scopeDescription:
      'Steam turbine power recovery from Reformer WHB & FT boiling-water steam headers, plus modular induced-draft cooling tower & CW pumps.',
  },
  UTILITIES_H2: {
    id: 'UTILITIES_H2',
    name: 'Green H₂ Electrolyzer & Substation (OSBL)',
    shortName: 'Green H₂ & BoP',
    color: '#a855f7',
    vendorCategory: 'Electrolyzer & E-House Contractor',
    defaultVendor: 'Nel / Plug PEM Electrolyzer + ABB E-House',
    vendorOptions: [
      'Nel / Plug PEM Electrolyzer + ABB E-House',
      'Siemens Energy Silyzer PEM + Schneider',
      'No Electrolyzer — Substation BoP Only',
    ],
    scopeDescription:
      'Optional PEM Green H₂ Electrolyzer converting excess biogas CO₂ into e-SAF carbon (+O₂ to ATR), plus MV/LV plant electrical substation.',
  },
};

export const BIOGAS_SAF_PACKAGE_LIST: SubPackageId[] = [
  'BIOGAS_CLEAN',
  'SYNGAS_REF',
  'FT_SYNTH',
  'SAF_UPGRADE',
  'STEAM_POWER',
  'UTILITIES_H2',
];

export const BIOGAS_SAF_DEFAULT_VENDORS: Record<SubPackageId, string> = Object.fromEntries(
  BIOGAS_SAF_PACKAGE_LIST.map((id) => [id, BIOGAS_SAF_PACKAGE_META[id].defaultVendor])
);

export const BIOGAS_SAF_INITIAL_BRANCHES: EngineeringBranch[] = [
  {
    id: 'saf-opt-a',
    plantId: 'BIOGAS_SAF',
    name: 'saf-a-ptl-green-h2-max-saf',
    revCode: 'REV 0A',
    gate: 'IFR',
    description:
      '10,000 Nm³/h Biogas + 18 MWe PEM Green H₂ Boost — Maximizes carbon utilization (53%) & ASTM D7566 Jet-A1 SAF output (~74,000 L/day).',
    timestamp: '2026-12-10 21:45',
    basis: { ...DEFAULT_DESIGN_BASIS, greenH2BoostEnabled: true, greenH2Boost_MW: 18, safProductMode: 'MAX_SAF' },
    overrides: {},
    routeOverrides: {},
    vendorSelections: { ...BIOGAS_SAF_DEFAULT_VENDORS },
  },
  {
    id: 'saf-opt-b',
    plantId: 'BIOGAS_SAF',
    name: 'saf-b-biogas-only-autothermal',
    revCode: 'REV 0B',
    gate: 'WIP',
    description:
      'Standalone Biogas-Only SAF (Electrolyzer OFF) — Lowest electricity demand (Steam Turbine offsets ~65% of plant power), lower CAPEX.',
    timestamp: '2026-12-10 21:46',
    basis: { ...DEFAULT_DESIGN_BASIS, greenH2BoostEnabled: false, safProductMode: 'MAX_SAF' },
    overrides: {},
    routeOverrides: {},
    vendorSelections: {
      ...BIOGAS_SAF_DEFAULT_VENDORS,
      UTILITIES_H2: 'No Electrolyzer — Substation BoP Only',
    },
  },
  {
    id: 'saf-opt-c',
    plantId: 'BIOGAS_SAF',
    name: 'saf-c-max-diesel-co-product',
    revCode: 'REV 0C',
    gate: 'WIP',
    description:
      'Moderate Hydrocracking Slate — 52% SAF + 36% Renewable Diesel + 12% Naphtha for lower hydrocracker H₂ consumption.',
    timestamp: '2026-12-10 21:47',
    basis: { ...DEFAULT_DESIGN_BASIS, greenH2BoostEnabled: true, greenH2Boost_MW: 18, safProductMode: 'MAX_DIESEL_SAF' },
    overrides: {},
    routeOverrides: {},
    vendorSelections: { ...BIOGAS_SAF_DEFAULT_VENDORS },
  },
];

interface SafNodeSpec {
  id: string;
  tag: string;
  name: string;
  subPackage: SubPackageId;
  position: Vec3;
  pfdPos: { x: number; y: number };
  material: string;
}

const SAF_NODE_SPECS: Record<string, SafNodeSpec> = {
  'B-101': { id: 'B-101', tag: 'B-101', name: 'Raw Biogas Feed Blower', subPackage: 'BIOGAS_CLEAN', position: { x: -22, y: 0, z: -5 }, pfdPos: { x: 75, y: 250 }, material: 'SS316L' },
  'V-101': { id: 'V-101', tag: 'V-101', name: 'H₂S & Siloxane Guard Beds', subPackage: 'BIOGAS_CLEAN', position: { x: -16, y: 0, z: -5 }, pfdPos: { x: 175, y: 250 }, material: 'SS316L / Carbon' },
  'C-101': { id: 'C-101', tag: 'C-101', name: 'CO₂ Membrane Trim Skid', subPackage: 'BIOGAS_CLEAN', position: { x: -10, y: 0, z: -5 }, pfdPos: { x: 275, y: 250 }, material: 'SS316L / Polyimide' },
  'K-101': { id: 'K-101', tag: 'K-101', name: 'Biogas Feed Compressor (26b)', subPackage: 'BIOGAS_CLEAN', position: { x: -4, y: 0, z: -5 }, pfdPos: { x: 375, y: 250 }, material: 'SS316L / 17-4PH' },

  'R-201': { id: 'R-201', tag: 'R-201', name: 'Biogas Dry/Steam ATR Reformer', subPackage: 'SYNGAS_REF', position: { x: 4, y: 0, z: -5 }, pfdPos: { x: 495, y: 245 }, material: 'Incoloy 800HT / Refract.' },
  'E-201': { id: 'E-201', tag: 'E-201', name: 'Syngas Waste Heat Boiler (42b)', subPackage: 'SYNGAS_REF', position: { x: 10.5, y: 0, z: -5 }, pfdPos: { x: 605, y: 245 }, material: '1.25Cr-0.5Mo / SS321' },
  'V-201': { id: 'V-201', tag: 'V-201', name: 'Syngas Quench KO Drum', subPackage: 'SYNGAS_REF', position: { x: 15, y: 0, z: -5 }, pfdPos: { x: 705, y: 245 }, material: 'SS316L' },
  'PSA-202': { id: 'PSA-202', tag: 'PSA-202', name: 'H₂ Trim PSA Skid', subPackage: 'SYNGAS_REF', position: { x: 15, y: 0, z: -12 }, pfdPos: { x: 705, y: 120 }, material: 'SA-516 Gr.70 CS' },

  'R-301': { id: 'R-301', tag: 'R-301', name: 'Cobalt FT Synthesis Reactor', subPackage: 'FT_SYNTH', position: { x: 4, y: 0, z: 3 }, pfdPos: { x: 560, y: 385 }, material: '2.25Cr-1Mo Clad' },
  'PSV-301': { id: 'PSV-301', tag: 'PSV-301', name: 'FT Reactor Safety Relief Valve', subPackage: 'FT_SYNTH', position: { x: 4, y: 14, z: 3 }, pfdPos: { x: 560, y: 295 }, material: 'Inconel 625' },
  'E-301': { id: 'E-301', tag: 'E-301', name: 'FT Syncrude Product Condenser', subPackage: 'FT_SYNTH', position: { x: 10.5, y: 0, z: 3 }, pfdPos: { x: 680, y: 385 }, material: 'SS316L' },
  'V-301': { id: 'V-301', tag: 'V-301', name: 'FT 3-Phase Syncrude Separator', subPackage: 'FT_SYNTH', position: { x: 15.5, y: 0, z: 3 }, pfdPos: { x: 790, y: 385 }, material: 'SS316L' },
  'P-301': { id: 'P-301', tag: 'P-301', name: 'FT Syncrude Charge Pump', subPackage: 'FT_SYNTH', position: { x: 19.5, y: 0, z: 3 }, pfdPos: { x: 880, y: 385 }, material: 'SS316L (API 610)' },

  'R-401': { id: 'R-401', tag: 'R-401', name: 'FT Wax Hydrocracker / Isom.', subPackage: 'SAF_UPGRADE', position: { x: 22, y: 0, z: -5.5 }, pfdPos: { x: 920, y: 220 }, material: '2.25Cr-1Mo / SS347' },
  'C-401': { id: 'C-401', tag: 'C-401', name: 'SAF Product Fractionator', subPackage: 'SAF_UPGRADE', position: { x: 22, y: 0, z: -13 }, pfdPos: { x: 1030, y: 220 }, material: 'SA-516 / SS410 Trays' },
  'TK-401': { id: 'TK-401', tag: 'TK-401', name: 'ASTM D7566 SAF Storage Tanks', subPackage: 'SAF_UPGRADE', position: { x: 26, y: 0, z: -18.5 }, pfdPos: { x: 1120, y: 120 }, material: 'CS Epoxy-Lined' },

  'ST-501': { id: 'ST-501', tag: 'ST-501', name: 'Heat-Recovery Steam Turbine', subPackage: 'STEAM_POWER', position: { x: -4, y: 0, z: 13.5 }, pfdPos: { x: 385, y: 525 }, material: 'CrMoV Alloy Steel' },
  'CT-501': { id: 'CT-501', tag: 'CT-501', name: 'Induced-Draft Cooling Tower', subPackage: 'STEAM_POWER', position: { x: -16, y: 0, z: 14 }, pfdPos: { x: 140, y: 525 }, material: 'FRP Structural' },
  'P-501': { id: 'P-501', tag: 'P-501', name: 'CW Circulation Pump Skid', subPackage: 'STEAM_POWER', position: { x: -9, y: 0, z: 14 }, pfdPos: { x: 260, y: 525 }, material: 'Cast Iron / SS Imp.' },

  'EL-601': { id: 'EL-601', tag: 'EL-601', name: 'PEM Green H₂ Electrolyzer Boost', subPackage: 'UTILITIES_H2', position: { x: 8, y: 0, z: 14 }, pfdPos: { x: 645, y: 535 }, material: 'Ti / PEM Stacks' },
  'SWG-601': { id: 'SWG-601', tag: 'SWG-601', name: 'MV/LV Substation & E-House', subPackage: 'UTILITIES_H2', position: { x: 19, y: 0, z: 14 }, pfdPos: { x: 935, y: 535 }, material: 'NEMA 3R E-House' },
};

interface SafCaseThermo {
  caseId: OperatingCaseId;
  lf: number;
  biogas_Nm3h: number;
  biogas_tph: number;
  biogasLHV_MW: number;
  cleanBiogas_tph: number;
  co2Reject_tph: number;
  greenH2_tph: number;
  greenO2_tph: number;
  electrolyzer_MW: number;
  syngas_tph: number;
  syngasH2CO: number;
  psaH2_tph: number;
  ftSyncrude_tph: number;
  ftWater_tph: number;
  tailGas_tph: number;
  totalLiquidFuel_tph: number;
  safJet_tph: number;
  safJet_Lpd: number;
  diesel_tph: number;
  naphtha_tph: number;
  carbonUtil_pct: number;
  thermalEff_pct: number;
  whbSteam_MW: number;
  ftSteam_MW: number;
  totalSteamGen_tph: number;
  stgPowerGen_MW: number;
  coolingDuty_MW: number;
  cwFlow_m3h: number;
  cwMakeup_m3h: number;
  compPower_kW: number;
  blowerPower_kW: number;
  pumpsPower_kW: number;
  ctFanPower_kW: number;
  netPower_MW: number;
  grossPower_MW: number;
  psvReliefLoad_tph: number;
  psvRelievingP_bara: number;
  psvReqArea_cm2: number;
  psvActive: boolean;
  compTripped: boolean;
  cwOnline: boolean;
}

function solveSafThermo(basis: DesignBasis, caseId: OperatingCaseId): SafCaseThermo {
  const caseDef = BIOGAS_SAF_CASES.find((c) => c.id === caseId) ?? BIOGAS_SAF_CASES[0];
  const lf = caseDef.loadFactor;

  const isRunaway = caseId === 'SAFETY_BLOCKED_OUTLET';
  const isCWFail = caseId === 'SAFETY_CW_FAILURE';
  const isFire = caseId === 'SAFETY_FIRE';
  const isCompTrip = caseId === 'SAFETY_COMP_TRIP';

  const nomNm3h = basis.biogasFlow_Nm3h ?? 10000;
  const ch4Pct = (basis.biogasCH4_volPct ?? 60) / 100;
  const co2Pct = Math.max(0.15, 0.995 - ch4Pct);
  const coConv = (basis.ftCOConversion_pct ?? 78) / 100;
  const h2BoostOn = basis.greenH2BoostEnabled ?? true;
  const h2BoostMW = h2BoostOn ? (basis.greenH2Boost_MW ?? 18) : 0;
  const maxSafMode = (basis.safProductMode ?? 'MAX_SAF') === 'MAX_SAF';

  const biogas_Nm3h = nomNm3h * lf;
  const ch4_kmolh = (biogas_Nm3h * ch4Pct) / 22.414;
  const co2_kmolh = (biogas_Nm3h * co2Pct) / 22.414;
  const ch4_tph = (ch4_kmolh * 16.04) / 1000;
  const co2_tph = (co2_kmolh * 44.01) / 1000;
  const biogas_tph = ch4_tph + co2_tph + biogas_Nm3h * 0.00001;
  const biogasLHV_MW = (biogas_Nm3h * ch4Pct * 35.8) / 3600;

  // Electrolyzer green H2 boost scales with load factor (tripped on comp trip or CW fail)
  const electrolyzer_MW = isCompTrip || isCWFail ? 0 : h2BoostMW * lf;
  // PEM efficiency ~52 kWh/kg H2 -> 19.23 kg H2 / MWh
  const greenH2_tph = (electrolyzer_MW * 19.23) / 1000;
  const greenO2_tph = greenH2_tph * 7.94;

  // CO2 membrane trim rejects excess CO2 only when Green H2 Boost is OFF
  const co2RejectFrac = h2BoostOn ? 0.12 : 0.42;
  const co2Reject_tph = co2_tph * co2RejectFrac;
  const cleanBiogas_tph = biogas_tph - co2Reject_tph;

  // Reforming & Syngas mass flow
  const activeFlow = isCompTrip ? 0 : 1;
  const steamToRef_tph = activeFlow * ch4_tph * 1.45;
  const syngas_tph = activeFlow * (cleanBiogas_tph + steamToRef_tph + greenH2_tph + greenO2_tph * 0.55);
  const syngasH2CO = h2BoostOn ? 2.08 : 2.02;

  // Liquid Hydrocarbon yield (LHV energy-balance constrained!)
  // Base biogas-only thermal eff ~49.5% LHV scaled by CO conversion; Green H2 adds ~0.0445 t/h C5+ per MWe!
  const baseLiquid_tph = activeFlow * ((biogasLHV_MW * 0.495 * (coConv / 0.78) * 3.6) / 43.5);
  const h2BoostLiquid_tph = activeFlow * (electrolyzer_MW * 0.0445 * (coConv / 0.78));
  const totalLiquidFuel_tph = baseLiquid_tph + h2BoostLiquid_tph;
  const ftSyncrude_tph = totalLiquidFuel_tph * 1.08;
  const ftWater_tph = ftSyncrude_tph * 1.28;
  const tailGas_tph = Math.max(0.2, syngas_tph * 0.24);
  const psaH2_tph = activeFlow * (totalLiquidFuel_tph * 0.035);

  const safShare = maxSafMode ? 0.72 : 0.52;
  const dieselShare = maxSafMode ? 0.16 : 0.36;
  const naphthaShare = 1 - safShare - dieselShare;

  const safJet_tph = totalLiquidFuel_tph * safShare;
  // Jet-A1 / FT-SPK density ~0.76 kg/L -> 1 t = 1,315.8 L
  const safJet_Lpd = safJet_tph * 24 * 1315.8;
  const diesel_tph = totalLiquidFuel_tph * dieselShare;
  const naphtha_tph = totalLiquidFuel_tph * naphthaShare;

  // Carbon utilization & overall thermal efficiency
  const cIn_kmolh = Math.max(0.001, ch4_kmolh + co2_kmolh);
  const cOutLiq_kmolh = (totalLiquidFuel_tph * 1000) / 14.03;
  const carbonUtil_pct = (cOutLiq_kmolh / cIn_kmolh) * 100;
  const totalInLHV_MW = Math.max(0.001, biogasLHV_MW + electrolyzer_MW * 0.65);
  const thermalEff_pct = ((totalLiquidFuel_tph * 43.5) / 3.6 / totalInLHV_MW) * 100;

  // Heat Recovery Steam (Reformer WHB E-201 + Exothermic FT Reactor R-301!)
  const whbSteam_MW = activeFlow * (biogasLHV_MW * 0.19);
  const ftSteam_MW = activeFlow * (totalLiquidFuel_tph * 43.5 / 3.6) * 0.28;
  const totalSteamGen_tph = ((whbSteam_MW + ftSteam_MW) * 3600) / 2050;
  // Steam turbine converts net excess steam (after reformer steam) into electricity @ 24% Rankine eff
  const netSteamForPower_MW = Math.max(0, whbSteam_MW + ftSteam_MW - (steamToRef_tph * 2150) / 3600);
  const stgPowerGen_MW = isCWFail ? 0 : netSteamForPower_MW * 0.24;

  // Cooling Duty (FT condenser + SAF overhead + Compressor intercoolers + Electrolyzer cooling + STG condenser)
  const rawCooling_MW =
    activeFlow * (biogasLHV_MW * 0.22 + electrolyzer_MW * 0.34 + netSteamForPower_MW * 0.72);
  const coolingDuty_MW = isCWFail ? 0 : Math.max(0.005, rawCooling_MW);
  const cwFlow_m3h = isCWFail ? 0 : (coolingDuty_MW * 3600) / (4.184 * basis.cwDeltaT_C);
  const cwMakeup_m3h = cwFlow_m3h * (0.0016 * basis.cwDeltaT_C) * 1.33;

  // Electrical power consumers (scales cleanly down to pilot/micro skids such as 10 Nm3/h)
  const pilotScale = Math.min(1, biogas_Nm3h / 2000);
  const blowerPower_kW = activeFlow * (biogas_Nm3h / 10000) * 135;
  const compPower_kW = activeFlow * (cleanBiogas_tph / 8.5) * 1450; // 1.3 -> 26 bara biogas compressor
  const pumpsPower_kW = isCWFail ? 45 * pilotScale : 165 * pilotScale + ((cwFlow_m3h / 3600) * 1000 * 9.81 * 34) / (1000 * 0.8);
  const ctFanPower_kW = isCWFail ? 0 : coolingDuty_MW * 14.5;
  const grossPower_MW = (blowerPower_kW + compPower_kW + pumpsPower_kW + ctFanPower_kW + 220 * pilotScale) / 1000 + electrolyzer_MW;
  const netPower_MW = Math.max(0.002, grossPower_MW - stgPowerGen_MW);

  // Safety Relief (PSV-301 on FT Reactor R-301, MAWP = 32 bara)
  const ftP = basis.ftPressure_bara ?? 22;
  const ftDesignP = Math.max(28, round(ftP * 1.45, 1));
  let psvReliefLoad_tph = 0;
  let psvActive = false;
  let psvRelievingP_bara = ftDesignP * 1.1;

  if (isRunaway) {
    // Exothermic FT thermal runaway: full syngas + vaporized boiling water surge
    psvReliefLoad_tph = syngas_tph * 0.85 + (ftSteam_MW * 3600) / 1950 * 0.7;
    psvActive = true;
    psvRelievingP_bara = ftDesignP * 1.1;
  } else if (isCWFail) {
    psvReliefLoad_tph = syngas_tph * 0.55;
    psvActive = true;
    psvRelievingP_bara = ftDesignP * 1.08;
  } else if (isFire) {
    psvReliefLoad_tph = 11.4 * Math.sqrt(nomNm3h / 10000);
    psvActive = true;
    psvRelievingP_bara = ftDesignP * 1.21;
  } else if (isCompTrip) {
    psvReliefLoad_tph = 4.2 * (nomNm3h / 10000);
    psvActive = true;
    psvRelievingP_bara = ftDesignP * 1.05;
  }

  // API 520 SI gas relief area (syngas/steam mix M ~ 18, T ~ 530 K)
  const psvReqArea_cm2 = psvActive
    ? ((13160 * (psvReliefLoad_tph * 1000) * Math.sqrt((530 * 0.98) / 18)) / (350 * 0.975 * (psvRelievingP_bara * 100))) / 100
    : 0;

  return {
    caseId,
    lf,
    biogas_Nm3h,
    biogas_tph,
    biogasLHV_MW,
    cleanBiogas_tph,
    co2Reject_tph,
    greenH2_tph,
    greenO2_tph,
    electrolyzer_MW,
    syngas_tph,
    syngasH2CO,
    psaH2_tph,
    ftSyncrude_tph,
    ftWater_tph,
    tailGas_tph,
    totalLiquidFuel_tph,
    safJet_tph,
    safJet_Lpd,
    diesel_tph,
    naphtha_tph,
    carbonUtil_pct,
    thermalEff_pct,
    whbSteam_MW,
    ftSteam_MW,
    totalSteamGen_tph,
    stgPowerGen_MW,
    coolingDuty_MW,
    cwFlow_m3h,
    cwMakeup_m3h,
    compPower_kW,
    blowerPower_kW,
    pumpsPower_kW,
    ctFanPower_kW,
    netPower_MW,
    grossPower_MW,
    psvReliefLoad_tph,
    psvRelievingP_bara,
    psvReqArea_cm2,
    psvActive,
    compTripped: isCompTrip,
    cwOnline: !isCWFail,
  };
}

export function solveBiogasSafModel(
  basis: DesignBasis,
  activeCaseId: OperatingCaseId,
  overrides: Record<string, EquipmentParamOverride>,
  vendorSelections: Record<SubPackageId, string>,
  routeOverrides: Record<string, PipeRouteOverride> = {}
): SolvedPlantModel {
  const thermoByCase = {} as Record<OperatingCaseId, SafCaseThermo>;
  for (const c of BIOGAS_SAF_CASES) {
    thermoByCase[c.id] = solveSafThermo(basis, c.id);
  }

  const tNom = thermoByCase.NOMINAL;
  const t120 = thermoByCase.TURNUP_120;
  const margin = 1 + basis.designMargin_pct / 100;
  const h2BoostOn = basis.greenH2BoostEnabled ?? true;
  const refTemp = basis.reformerTemp_C ?? 880;
  const ftP = basis.ftPressure_bara ?? 22;
  const ftDesignP = Math.max(28, round(ftP * 1.45, 1));

  // Governing PSV across 4 safety cases
  let govSafety: OperatingCaseId = 'SAFETY_BLOCKED_OUTLET';
  let maxPsvArea = 0;
  let maxPsvLoad = 0;
  for (const sid of ['SAFETY_BLOCKED_OUTLET', 'SAFETY_CW_FAILURE', 'SAFETY_FIRE', 'SAFETY_COMP_TRIP'] as OperatingCaseId[]) {
    if (thermoByCase[sid].psvReqArea_cm2 > maxPsvArea) {
      maxPsvArea = thermoByCase[sid].psvReqArea_cm2;
      maxPsvLoad = thermoByCase[sid].psvReliefLoad_tph;
      govSafety = sid;
    }
  }
  const psvOrifice = selectAPI526Orifice(Math.max(1.2, maxPsvArea * margin));

  // Mechanical Sizing (120% peak)
  const scale = Math.max(0.45, (basis.biogasFlow_Nm3h ?? 10000) / 10000);
  const ftD = round(Math.max(1.8, 2.5 * Math.pow(t120.ftSyncrude_tph / 4.2, 0.45)), 2);
  const ftH = round(Math.max(9.5, 11.5 * Math.pow(scale, 0.22)), 1);
  const fracD = round(Math.max(1.4, 1.9 * Math.pow(t120.totalLiquidFuel_tph / 3.8, 0.45)), 2);
  const fracH = round(Math.max(16, 21.5 + ((basis.safProductMode ?? 'MAX_SAF') === 'MAX_SAF' ? 2.5 : 0)), 1);
  const refD = round(Math.max(2.0, 2.7 * Math.pow(scale, 0.4)), 2);
  const refH = round(Math.max(11, 13.5 * Math.pow(scale, 0.18)), 1);
  const ctCells = Math.max(1, Math.min(7, Math.ceil((t120.coolingDuty_MW * margin) / 8.5)));
  const ctWidth = round(ctCells * 3.6, 1);
  const safTankVol_m3 = round(Math.max(150, (tNom.safJet_Lpd * 14) / 1000), 0);
  const safTankD = round(Math.pow((4 * safTankVol_m3) / (Math.PI * 1.15), 1 / 3), 2);
  const safTankH = round(safTankD * 1.15, 2);
  const swgKva = Math.ceil((t120.grossPower_MW * 1000 * margin) / 0.85 / 500) * 500;

  const getPos = (id: string, defY?: number): Vec3 =>
    overrides[id]?.position ?? { x: SAF_NODE_SPECS[id].position.x, y: defY ?? SAF_NODE_SPECS[id].position.y, z: SAF_NODE_SPECS[id].position.z };
  const getPkg = (id: string): SubPackageId => overrides[id]?.subPackage ?? SAF_NODE_SPECS[id].subPackage;
  const getMat = (id: string): string => overrides[id]?.material ?? SAF_NODE_SPECS[id].material;
  const getTag = (id: string): string => overrides[id]?.customTag?.trim() || SAF_NODE_SPECS[id].tag;

  const buildSnapshot = (cid: OperatingCaseId): SolvedCaseSnapshot => {
    const tc = thermoByCase[cid];
    const is50 = cid === 'TURNDOWN_50';
    const isCWFail = cid === 'SAFETY_CW_FAILURE';
    const isRunaway = cid === 'SAFETY_BLOCKED_OUTLET';
    const caseMap = Object.fromEntries(BIOGAS_SAF_CASES.map((c) => [c.id, c]));

    const equipment: EquipmentNode[] = [
      // PKG 1: Biogas Clean
      {
        id: 'B-101', tag: getTag('B-101'), name: SAF_NODE_SPECS['B-101'].name, kind: 'blower', subPackage: getPkg('B-101'),
        position: getPos('B-101'), pfdPos: SAF_NODE_SPECS['B-101'].pfdPos, material: getMat('B-101'),
        designPressure_bara: 2.0, designTemp_C: 85, operatingPressure_bara: 1.4, operatingTemp_C: 42,
        duty_MW: 0, power_kW: round(tc.blowerPower_kW, 1), governingCase: 'TURNUP_120',
        governingReason: `120% biogas feed (${round(t120.biogas_Nm3h, 0)} Nm³/h) sizes VFD blower.`,
        capex_kUSD: round(140 + scale * 85, 0),
        geometry: { length_m: 2.8, width_m: 2.0, height_m: 2.1, boundingBox: { width: 3.0, height: 2.2, depth: 2.2 } },
        parameters: { 'Raw Biogas': `${round(tc.biogas_Nm3h, 0)} Nm³/h`, 'CH₄ / CO₂': `${basis.biogasCH4_volPct ?? 60}% / ${(99.5 - (basis.biogasCH4_volPct ?? 60)).toFixed(1)}%`, 'Power': `${round(tc.blowerPower_kW, 0)} kWe` },
        formulas: [{ name: 'Biogas LHV Input', expression: 'Q_LHV = V_CH4 · 35.8 MJ/Nm³', result: `${round(tc.biogasLHV_MW, 1)} MWth`, governingCase: 'NOMINAL' }],
        checks: [{ id: 'b-op', label: 'Blower Surge Margin', value: is50 ? '18% (VFD)' : '45% OK', limit: '> 15%', severity: is50 ? 'warning' : 'ok', caseId: cid, detail: 'Biogas feed boosting.' }],
        hasBypassValve: false, hasControlLoop: true, insulation: false, instruments: ['FT-101', 'PT-101', 'VFD-101'], nozzleCount: 2, status: is50 ? 'warning' : 'ok',
      },
      {
        id: 'V-101', tag: getTag('V-101'), name: SAF_NODE_SPECS['V-101'].name, kind: 'dryer', subPackage: getPkg('V-101'),
        position: getPos('V-101'), pfdPos: SAF_NODE_SPECS['V-101'].pfdPos, material: getMat('V-101'),
        designPressure_bara: 3.0, designTemp_C: 90, operatingPressure_bara: 1.35, operatingTemp_C: 40,
        duty_MW: 0, power_kW: 15, governingCase: 'TURNUP_120',
        governingReason: 'Deep H₂S (<0.1 ppmv) & siloxane removal protects Cobalt FT catalyst.',
        capex_kUSD: round(280 + scale * 165, 0),
        geometry: { diameter_m: 1.5, height_m: 5.8, boundingBox: { width: 4.0, height: 6.0, depth: 2.2 } },
        parameters: { 'Outlet H₂S': '< 0.1 ppmv', 'Outlet Siloxanes': '< 0.01 mg/m³', 'Beds': '2×100% Lead-Lag Carbon/ZnO' },
        formulas: [{ name: 'Adsorber GHSV', expression: 'V_bed = Q_biogas / GHSV', result: `${round(14 * scale, 1)} m³`, governingCase: 'TURNUP_120' }],
        checks: [{ id: 'v101-s', label: 'Sulfur Guard Breakthrough', value: '< 0.05 ppmv', limit: '≤ 0.1 ppmv', severity: 'ok', caseId: cid, detail: 'Online sulfur analyzer AT-101 active.' }],
        hasBypassValve: false, hasControlLoop: true, insulation: false, instruments: ['AT-101', 'PDT-101'], nozzleCount: 4, status: 'ok',
      },
      {
        id: 'C-101', tag: getTag('C-101'), name: SAF_NODE_SPECS['C-101'].name, kind: 'vessel', subPackage: getPkg('C-101'),
        position: getPos('C-101'), pfdPos: SAF_NODE_SPECS['C-101'].pfdPos, material: getMat('C-101'),
        designPressure_bara: 10, designTemp_C: 75, operatingPressure_bara: 6.5, operatingTemp_C: 38,
        duty_MW: 0, power_kW: 65, governingCase: 'TURNUP_120',
        governingReason: h2BoostOn ? 'Low CO₂ slip (12%) retains biogas CO₂ for Green H₂ e-SAF boost.' : 'Rejects 42% excess CO₂ to hit syngas H₂/CO = 2.02.',
        capex_kUSD: round(310 + scale * 210, 0),
        geometry: { diameter_m: 1.3, length_m: 4.2, boundingBox: { width: 4.4, height: 2.5, depth: 2.0 } },
        parameters: { 'CO₂ Vent Slip': `${round(tc.co2Reject_tph, 2)} t/h`, 'Clean Biogas Out': `${round(tc.cleanBiogas_tph, 2)} t/h`, 'Mode': h2BoostOn ? 'CO₂ Retention (e-SAF)' : 'CO₂ Trim (Biogas-Only)' },
        formulas: [{ name: 'Carbon Retention', expression: 'C_ret = (1 - f_reject) · CO₂_in', result: `${round((1 - (h2BoostOn ? 0.12 : 0.42)) * 100, 0)}%`, governingCase: 'NOMINAL' }],
        checks: [{ id: 'c101-ok', label: 'Membrane ΔP', value: '5.1 bar', limit: '≤ 7.0 bar', severity: 'ok', caseId: cid, detail: 'Hollow-fiber CO₂ trim skids.' }],
        hasBypassValve: true, hasControlLoop: true, insulation: false, instruments: ['AT-102', 'PCV-102'], nozzleCount: 3, status: 'ok',
      },
      {
        id: 'K-101', tag: getTag('K-101'), name: SAF_NODE_SPECS['K-101'].name, kind: 'compressor', subPackage: getPkg('K-101'),
        position: getPos('K-101'), pfdPos: SAF_NODE_SPECS['K-101'].pfdPos, material: getMat('K-101'),
        designPressure_bara: 32, designTemp_C: 165, operatingPressure_bara: 26, operatingTemp_C: 115,
        duty_MW: round((tc.compPower_kW * 0.9) / 1000, 2), power_kW: round(tc.compPower_kW, 1), governingCase: 'TURNUP_120',
        governingReason: `120% biogas compression to 26 bara sizes ${round(t120.compPower_kW, 0)} kWe driver.`,
        capex_kUSD: round(780 + t120.compPower_kW * 0.48, 0),
        geometry: { length_m: 5.2, width_m: 3.4, height_m: 3.1, boundingBox: { width: 5.4, height: 3.3, depth: 3.6 } },
        parameters: { 'Discharge P': '26.0 bara', 'Shaft Power': `${round(tc.compPower_kW, 0)} kWe`, 'Status': tc.compTripped ? 'TRIPPED' : 'ONLINE' },
        formulas: [{ name: 'Polytropic Power', expression: 'W = m · Δh_s / η_is', result: `${round(tc.compPower_kW, 0)} kWe`, governingCase: 'TURNUP_120' }],
        checks: [{ id: 'k101-chk', label: 'Compressor State', value: tc.compTripped ? 'TRIPPED' : is50 ? 'Anti-Surge Active' : 'Normal', limit: 'API 617', severity: tc.compTripped ? 'critical' : is50 ? 'warning' : 'ok', caseId: cid, detail: tc.compTripped ? 'Feed compressor trip shifts plant to hot standby!' : 'Stable 3-stage compression.' }],
        hasBypassValve: true, hasControlLoop: true, insulation: false, instruments: ['FT-104', 'PT-104', 'ASV-104', 'VT-104'], nozzleCount: 4, status: tc.compTripped ? 'critical' : is50 ? 'warning' : 'ok',
      },

      // PKG 2: Syngas Reformer
      {
        id: 'R-201', tag: getTag('R-201'), name: SAF_NODE_SPECS['R-201'].name, kind: 'reactor', subPackage: getPkg('R-201'),
        position: getPos('R-201'), pfdPos: SAF_NODE_SPECS['R-201'].pfdPos, material: getMat('R-201'),
        designPressure_bara: 30, designTemp_C: 960, operatingPressure_bara: 24.5, operatingTemp_C: refTemp,
        duty_MW: round(tc.biogasLHV_MW * 0.28, 2), power_kW: 120, governingCase: 'TURNUP_120',
        governingReason: `880°C catalytic reforming of ${round(t120.cleanBiogas_tph, 1)} t/h biogas sets Incoloy 800HT vessel Ø${refD}m.`,
        capex_kUSD: round(1850 + scale * 1450, 0),
        geometry: { diameter_m: refD, height_m: refH, boundingBox: { width: refD + 1.4, height: refH, depth: refD + 1.4 } },
        parameters: { 'Reformer Temp': `${refTemp} °C`, 'Syngas H₂/CO': `${tc.syngasH2CO}`, 'Syngas Rate': `${round(tc.syngas_tph, 1)} t/h`, 'Diameter × Height': `${refD} × ${refH} m` },
        formulas: [{ name: 'Dry + Steam Reforming', expression: 'CH₄ + CO₂ ⇌ 2CO + 2H₂  |  CH₄ + H₂O ⇌ CO + 3H₂', result: `H₂/CO = ${tc.syngasH2CO}`, governingCase: 'NOMINAL' }],
        checks: [{ id: 'r201-t', label: 'Outlet Reformer Temp', value: `${refTemp} °C`, limit: '840 – 930 °C', severity: refTemp > 920 || tc.compTripped ? 'warning' : 'ok', caseId: cid, detail: 'Controls methane slip < 1.5 mol% & prevents carbon coking.' }],
        hasBypassValve: false, hasControlLoop: true, insulation: true, instruments: ['TT-201A/B', 'PT-201', 'AT-201', 'BMS-201'], nozzleCount: 6, status: refTemp > 920 || tc.compTripped ? 'warning' : 'ok',
      },
      {
        id: 'E-201', tag: getTag('E-201'), name: SAF_NODE_SPECS['E-201'].name, kind: 'reboiler', subPackage: getPkg('E-201'),
        position: getPos('E-201'), pfdPos: SAF_NODE_SPECS['E-201'].pfdPos, material: getMat('E-201'),
        designPressure_bara: 48, designTemp_C: 450, operatingPressure_bara: 42, operatingTemp_C: 260,
        duty_MW: round(tc.whbSteam_MW, 2), power_kW: 0, governingCase: 'TURNUP_120',
        governingReason: `Quenches ${refTemp}°C syngas to 260°C generating ${round(t120.whbSteam_MW, 1)} MWth HP steam (42 bara).`,
        capex_kUSD: round(580 + t120.whbSteam_MW * 48, 0),
        geometry: { diameter_m: 1.8, length_m: 6.2, boundingBox: { width: 6.4, height: 3.1, depth: 2.4 } },
        parameters: { 'HP Steam Duty': `${round(tc.whbSteam_MW, 2)} MWth`, 'Steam Pressure': '42 bara (253 °C sat.)', 'Syngas Exit T': '260 °C' },
        formulas: [{ name: 'WHB Steam Recovery', expression: 'Q_WHB = m_syn · Cp · (T_ref - 260)', result: `${round(tc.whbSteam_MW, 2)} MWth`, governingCase: 'TURNUP_120' }],
        checks: [{ id: 'e201-ok', label: 'Metal Dusting Margin', value: 'Safe (260°C exit)', limit: 'Rapid quench', severity: 'ok', caseId: cid, detail: 'Fire-tube syngas waste heat boiler.' }],
        hasBypassValve: false, hasControlLoop: true, insulation: true, instruments: ['LT-202', 'PT-202', 'TT-202'], nozzleCount: 4, status: 'ok',
      },
      {
        id: 'V-201', tag: getTag('V-201'), name: SAF_NODE_SPECS['V-201'].name, kind: 'vessel', subPackage: getPkg('V-201'),
        position: getPos('V-201'), pfdPos: SAF_NODE_SPECS['V-201'].pfdPos, material: getMat('V-201'),
        designPressure_bara: 30, designTemp_C: 150, operatingPressure_bara: 23, operatingTemp_C: 45,
        duty_MW: 0, power_kW: 0, governingCase: 'TURNUP_120', governingReason: 'Knocks out process condensate before FT synthesis.',
        capex_kUSD: 145,
        geometry: { diameter_m: 1.4, length_m: 3.6, boundingBox: { width: 3.8, height: 2.5, depth: 2.0 } },
        parameters: { 'Dry Syngas Out': `${round(tc.syngas_tph * 0.85, 1)} t/h`, 'Operating P': '23.0 bara' },
        formulas: [{ name: 'Souders-Brown KO', expression: 'v_max = K · √((ρ_L - ρ_V)/ρ_V)', result: '99.5% demisting', governingCase: 'TURNUP_120' }],
        checks: [{ id: 'v201-ok', label: 'Level Control', value: 'Normal', limit: '20–80%', severity: 'ok', caseId: cid, detail: 'Recycles condensate to BFW.' }],
        hasBypassValve: false, hasControlLoop: true, insulation: false, instruments: ['LT-203', 'LCV-203'], nozzleCount: 4, status: 'ok',
      },
      {
        id: 'PSA-202', tag: getTag('PSA-202'), name: SAF_NODE_SPECS['PSA-202'].name, kind: 'dryer', subPackage: getPkg('PSA-202'),
        position: getPos('PSA-202'), pfdPos: SAF_NODE_SPECS['PSA-202'].pfdPos, material: getMat('PSA-202'),
        designPressure_bara: 30, designTemp_C: 80, operatingPressure_bara: 22.5, operatingTemp_C: 42,
        duty_MW: 0, power_kW: 35, governingCase: 'TURNUP_120', governingReason: 'Extracts 99.9% H₂ slipstream for Hydrocracker R-401.',
        capex_kUSD: round(290 + scale * 110, 0),
        geometry: { diameter_m: 1.1, height_m: 5.2, boundingBox: { width: 3.6, height: 5.4, depth: 2.0 } },
        parameters: { 'H₂ Product': `${round(tc.psaH2_tph * 1000, 0)} kg/h`, 'Purity': '99.95 mol% H₂' },
        formulas: [{ name: 'Hydrocracker H₂', expression: 'm_H2 = 0.035 · m_syncrude', result: `${round(tc.psaH2_tph * 1000, 0)} kg/h`, governingCase: 'TURNUP_120' }],
        checks: [{ id: 'psa-ok', label: 'H₂ Purity', value: '99.95%', limit: '≥ 99.9%', severity: 'ok', caseId: cid, detail: '4-bed pressure swing adsorption.' }],
        hasBypassValve: false, hasControlLoop: true, insulation: false, instruments: ['FT-204', 'AT-204'], nozzleCount: 3, status: 'ok',
      },

      // PKG 3: Fischer-Tropsch Synthesis Island
      {
        id: 'R-301', tag: getTag('R-301'), name: SAF_NODE_SPECS['R-301'].name, kind: 'reactor', subPackage: getPkg('R-301'),
        position: getPos('R-301'), pfdPos: SAF_NODE_SPECS['R-301'].pfdPos, material: getMat('R-301'),
        designPressure_bara: ftDesignP, designTemp_C: 290, operatingPressure_bara: isRunaway ? round(ftDesignP * 1.1, 1) : ftP, operatingTemp_C: isRunaway ? 275 : 225,
        duty_MW: round(tc.ftSteam_MW, 2), power_kW: 0, governingCase: govSafety,
        governingReason: `120% exothermic duty (${round(t120.ftSteam_MW, 1)} MWth) sets Ø${ftD}×${ftH}m; ${caseMap[govSafety].shortLabel} sets MAWP ${ftDesignP} bara.`,
        capex_kUSD: round(2400 + t120.ftSyncrude_tph * 620, 0),
        geometry: { diameter_m: ftD, height_m: ftH, boundingBox: { width: ftD + 1.4, height: ftH, depth: ftD + 1.4 } },
        parameters: { 'FT Temp / Press': `${isRunaway ? 275 : 225} °C / ${isRunaway ? round(ftDesignP * 1.1, 1) : ftP} bara`, 'CO Conversion': `${basis.ftCOConversion_pct ?? 78}% per pass`, 'MP Steam Gen': `${round(tc.ftSteam_MW, 2)} MWth (20b)`, 'Syncrude Out': `${round(tc.ftSyncrude_tph, 2)} t/h` },
        formulas: [{ name: 'FT Exothermic Heat', expression: 'CO + 2H₂ → -(CH₂)- + H₂O  (ΔH = -165 kJ/mol)', result: `${round(tc.ftSteam_MW, 2)} MWth`, governingCase: 'TURNUP_120' }],
        checks: [{ id: 'r301-run', label: 'Exothermic Bed Stability', value: isRunaway ? 'RUNAWAY (275°C!)' : '225 °C Isothermal', limit: '≤ 245 °C', severity: isRunaway ? 'critical' : 'ok', caseId: cid, detail: isRunaway ? 'Boiling-water cooling lost — PSV-301 lifting!' : 'Boiling-water tubes maintain isothermal bed.' }],
        hasBypassValve: false, hasControlLoop: true, insulation: true, instruments: ['TT-301A/B', 'PT-301', 'PAH-301', 'TCV-301'], nozzleCount: 7, status: isRunaway ? 'critical' : 'ok',
      },
      {
        id: 'PSV-301', tag: getTag('PSV-301'), name: SAF_NODE_SPECS['PSV-301'].name, kind: 'psv', subPackage: getPkg('PSV-301'),
        position: overrides['PSV-301']?.position ?? { x: getPos('R-301').x, y: ftH + 0.5, z: getPos('R-301').z },
        pfdPos: SAF_NODE_SPECS['PSV-301'].pfdPos, material: getMat('PSV-301'),
        designPressure_bara: ftDesignP, designTemp_C: 310, operatingPressure_bara: round(tc.psvRelievingP_bara, 1), operatingTemp_C: 260,
        duty_MW: 0, power_kW: 0, governingCase: govSafety,
        governingReason: `${caseMap[govSafety].shortLabel} yields ${round(maxPsvLoad, 1)} t/h → API 526 Orifice "${psvOrifice.letter}".`,
        capex_kUSD: 58,
        geometry: { diameter_m: 0.65, height_m: 1.3, boundingBox: { width: 0.9, height: 1.3, depth: 0.9 } },
        parameters: { 'Set Pressure': `${ftDesignP} bara`, 'API 526 Orifice': `"${psvOrifice.letter}" (${psvOrifice.area_cm2} cm²)`, 'Active Relief': `${round(tc.psvReliefLoad_tph, 2)} t/h` },
        formulas: [{ name: 'API 520 Relief Area', expression: 'A = 13160·W·√(TZ/M) / (C·Kd·P)', result: `Orifice "${psvOrifice.letter}"`, governingCase: govSafety }],
        checks: [{ id: 'psv301-s', label: 'Relief Valve State', value: tc.psvActive ? `RELIEVING (${round(tc.psvReliefLoad_tph, 1)} t/h)` : 'Seated', limit: `Orifice "${psvOrifice.letter}"`, severity: tc.psvActive ? 'critical' : 'ok', caseId: cid, detail: tc.psvActive ? 'Relieving to plant flare header!' : 'Armed at 100% MAWP.' }],
        hasBypassValve: false, hasControlLoop: false, insulation: false, instruments: ['ZSO-301'], nozzleCount: 2, status: tc.psvActive ? 'critical' : 'ok',
      },
      {
        id: 'E-301', tag: getTag('E-301'), name: SAF_NODE_SPECS['E-301'].name, kind: 'exchanger', subPackage: getPkg('E-301'),
        position: getPos('E-301'), pfdPos: SAF_NODE_SPECS['E-301'].pfdPos, material: getMat('E-301'),
        designPressure_bara: ftDesignP, designTemp_C: 250, operatingPressure_bara: ftP - 0.5, operatingTemp_C: isCWFail ? 165 : 85,
        duty_MW: round(tc.coolingDuty_MW * 0.35, 2), power_kW: 0, governingCase: 'TURNUP_120', governingReason: 'Condenses FT syncrude & reaction water.',
        capex_kUSD: round(185 + scale * 95, 0),
        geometry: { diameter_m: 1.2, length_m: 4.8, boundingBox: { width: 5.0, height: 2.2, depth: 1.8 } },
        parameters: { 'Condensing Duty': `${round(tc.coolingDuty_MW * 0.35, 2)} MWth`, 'Outlet Temp': `${isCWFail ? 165 : 85} °C` },
        formulas: [{ name: 'Surface Area', expression: 'A = Q / (U · LMTD)', result: `${round(280 * scale, 0)} m²`, governingCase: 'TURNUP_120' }],
        checks: [{ id: 'e301-cw', label: 'Condenser CW', value: isCWFail ? 'LOST' : 'Online', limit: 'CW Flow', severity: isCWFail ? 'critical' : 'ok', caseId: cid, detail: isCWFail ? 'Loss of CW causes high vapor carry-over!' : 'Normal condensation.' }],
        hasBypassValve: false, hasControlLoop: true, insulation: false, instruments: ['TT-302', 'TCV-302'], nozzleCount: 4, status: isCWFail ? 'critical' : 'ok',
      },
      {
        id: 'V-301', tag: getTag('V-301'), name: SAF_NODE_SPECS['V-301'].name, kind: 'vessel', subPackage: getPkg('V-301'),
        position: getPos('V-301'), pfdPos: SAF_NODE_SPECS['V-301'].pfdPos, material: getMat('V-301'),
        designPressure_bara: ftDesignP, designTemp_C: 160, operatingPressure_bara: ftP - 0.8, operatingTemp_C: 85,
        duty_MW: 0, power_kW: 0, governingCase: 'TURNUP_120', governingReason: '3-phase boot separates FT wax/syncrude, water, and tail gas.',
        capex_kUSD: round(140 + scale * 65, 0),
        geometry: { diameter_m: 1.6, length_m: 4.4, boundingBox: { width: 4.6, height: 2.7, depth: 2.1 } },
        parameters: { 'FT Syncrude': `${round(tc.ftSyncrude_tph, 2)} t/h`, 'FT Water': `${round(tc.ftWater_tph, 2)} t/h`, 'Tail Gas Recycle': `${round(tc.tailGas_tph, 2)} t/h` },
        formulas: [{ name: '3-Phase Residence', expression: 'V = Q_liq · τ_10min', result: `${round(8.8 * scale, 1)} m³`, governingCase: 'TURNUP_120' }],
        checks: [{ id: 'v301-ok', label: 'Interface Level', value: 'Normal', limit: '25–75%', severity: 'ok', caseId: cid, detail: 'Heated boot prevents FT wax solidification.' }],
        hasBypassValve: false, hasControlLoop: true, insulation: true, instruments: ['LT-303', 'LCV-303', 'PCV-303'], nozzleCount: 5, status: 'ok',
      },
      {
        id: 'P-301', tag: getTag('P-301'), name: SAF_NODE_SPECS['P-301'].name, kind: 'pump', subPackage: getPkg('P-301'),
        position: getPos('P-301'), pfdPos: SAF_NODE_SPECS['P-301'].pfdPos, material: getMat('P-301'),
        designPressure_bara: 55, designTemp_C: 150, operatingPressure_bara: 46, operatingTemp_C: 90,
        duty_MW: 0, power_kW: 28, governingCase: 'TURNUP_120', governingReason: 'Boosts hot FT syncrude to 46 bara hydrocracker feed.',
        capex_kUSD: 95,
        geometry: { length_m: 2.0, width_m: 1.2, height_m: 1.2, boundingBox: { width: 2.2, height: 1.3, depth: 1.4 } },
        parameters: { 'Syncrude Flow': `${round(tc.ftSyncrude_tph, 2)} t/h`, 'Discharge P': '46 bara' },
        formulas: [{ name: 'Charge Power', expression: 'P = Q · ΔP / η', result: '28 kWe', governingCase: 'TURNUP_120' }],
        checks: [{ id: 'p301-ok', label: 'Wax Trace Heating', value: '90 °C (>Pour Pt)', limit: '≥ 75 °C', severity: 'ok', caseId: cid, detail: 'Steam-jacketed API 610 pump.' }],
        hasBypassValve: true, hasControlLoop: true, insulation: true, instruments: ['FT-304', 'PT-304'], nozzleCount: 2, status: 'ok',
      },

      // PKG 4: SAF Hydrocracking & Fractionation
      {
        id: 'R-401', tag: getTag('R-401'), name: SAF_NODE_SPECS['R-401'].name, kind: 'reactor', subPackage: getPkg('R-401'),
        position: getPos('R-401'), pfdPos: SAF_NODE_SPECS['R-401'].pfdPos, material: getMat('R-401'),
        designPressure_bara: 55, designTemp_C: 410, operatingPressure_bara: 45, operatingTemp_C: 350,
        duty_MW: 0.8, power_kW: 45, governingCase: 'TURNUP_120',
        governingReason: `45 bara / 350°C hydrocracking maximizes ${((basis.safProductMode ?? 'MAX_SAF') === 'MAX_SAF') ? '72% SAF Jet-A1' : '52% SAF + 36% Diesel'} yield.`,
        capex_kUSD: round(1150 + t120.totalLiquidFuel_tph * 290, 0),
        geometry: { diameter_m: 1.7, height_m: 9.8, boundingBox: { width: 3.0, height: 10.0, depth: 3.0 } },
        parameters: { 'Reactor T / P': '350 °C / 45 bara', 'Product Mode': (basis.safProductMode ?? 'MAX_SAF') === 'MAX_SAF' ? 'Max SAF (72%)' : 'Balanced SAF/Diesel (52%/36%)', 'H₂ Make-Up': `${round(tc.psaH2_tph * 1000, 0)} kg/h` },
        formulas: [{ name: 'Wax Hydrocracking', expression: 'C₂₄H₅₀ + H₂ → 2 C₁₂H₂₆ (iso-paraffinic SPK)', result: `${round(tc.safJet_tph * 24, 1)} TPD SAF`, governingCase: 'NOMINAL' }],
        checks: [{ id: 'r401-ok', label: 'Catalyst Bed ΔT', value: '+18 °C', limit: '≤ +30 °C', severity: 'ok', caseId: cid, detail: 'Pt/zeolite hydroisomerization catalyst.' }],
        hasBypassValve: false, hasControlLoop: true, insulation: true, instruments: ['TT-401A/B', 'PT-401', 'FCV-401'], nozzleCount: 5, status: 'ok',
      },
      {
        id: 'C-401', tag: getTag('C-401'), name: SAF_NODE_SPECS['C-401'].name, kind: 'column', subPackage: getPkg('C-401'),
        position: getPos('C-401'), pfdPos: SAF_NODE_SPECS['C-401'].pfdPos, material: getMat('C-401'),
        designPressure_bara: 6.0, designTemp_C: 340, operatingPressure_bara: 2.2, operatingTemp_C: 245,
        duty_MW: round(tc.totalLiquidFuel_tph * 0.65, 2), power_kW: 30, governingCase: 'TURNUP_120',
        governingReason: `120% distillate traffic sets Ø${fracD}m × ${fracH}m fractionation tower (ASTM D7566 cut).`,
        capex_kUSD: round(520 + fracD * fracH * 26, 0),
        geometry: { diameter_m: fracD, height_m: fracH, boundingBox: { width: fracD + 1.2, height: fracH, depth: fracD + 1.2 } },
        parameters: { 'Column D × H': `${fracD} × ${fracH} m`, 'SAF Jet-A1 Cut': `${round(tc.safJet_Lpd, 0).toLocaleString()} L/d (${round(tc.safJet_tph * 24, 1)} TPD)`, 'Renewable Diesel': `${round(tc.diesel_tph * 24, 1)} TPD`, 'Light Naphtha': `${round(tc.naphtha_tph * 24, 1)} TPD` },
        formulas: [{ name: 'SAF Volumetric Yield', expression: 'V_SAF = (m_SAF · 24) / 0.76 kg/L', result: `${round(tc.safJet_Lpd, 0).toLocaleString()} L/day`, governingCase: 'NOMINAL' }],
        checks: [{ id: 'c401-fl', label: 'Tray Hydraulic Load', value: is50 ? '36% (Check Weeping)' : '72% OK', limit: '35% – 82%', severity: is50 || isCWFail ? 'warning' : 'ok', caseId: cid, detail: '38-tray side-draw jet fuel fractionator.' }],
        hasBypassValve: false, hasControlLoop: true, insulation: true, instruments: ['TT-402', 'PT-402', 'LT-402', 'AT-402'], nozzleCount: 7, status: is50 || isCWFail ? 'warning' : 'ok',
      },
      {
        id: 'TK-401', tag: getTag('TK-401'), name: SAF_NODE_SPECS['TK-401'].name, kind: 'tank', subPackage: getPkg('TK-401'),
        position: getPos('TK-401'), pfdPos: SAF_NODE_SPECS['TK-401'].pfdPos, material: getMat('TK-401'),
        designPressure_bara: 1.05, designTemp_C: 60, operatingPressure_bara: 1.02, operatingTemp_C: 32,
        duty_MW: 0, power_kW: 15, governingCase: 'NOMINAL', governingReason: `14-day ASTM D7566 batch certification holdup sets ${safTankVol_m3} m³ tankage.`,
        capex_kUSD: round(210 + safTankVol_m3 * 0.65, 0),
        geometry: { diameter_m: safTankD, height_m: safTankH, boundingBox: { width: safTankD + 0.6, height: safTankH, depth: safTankD + 0.6 } },
        parameters: { 'Tank Capacity': `${safTankVol_m3} m³ (14-day)`, 'Spec': 'ASTM D7566 Annex A1 FT-SPK', 'Daily SAF Out': `${round(tc.safJet_Lpd, 0).toLocaleString()} L/d` },
        formulas: [{ name: 'Batch Holdup', expression: 'V_tank = V_SAF,day · 14 days', result: `${safTankVol_m3} m³`, governingCase: 'NOMINAL' }],
        checks: [{ id: 'tk401-ok', label: 'Internal Floating Roof', value: 'N₂ Inerted', limit: 'API 650', severity: 'ok', caseId: cid, detail: 'Zero-vapor-loss Jet-A1 certification tank.' }],
        hasBypassValve: false, hasControlLoop: true, insulation: false, instruments: ['LT-405', 'AT-405'], nozzleCount: 4, status: 'ok',
      },

      // PKG 5: Steam Turbine & Cooling Tower
      {
        id: 'ST-501', tag: getTag('ST-501'), name: SAF_NODE_SPECS['ST-501'].name, kind: 'turbine', subPackage: getPkg('ST-501'),
        position: getPos('ST-501'), pfdPos: SAF_NODE_SPECS['ST-501'].pfdPos, material: getMat('ST-501'),
        designPressure_bara: 46, designTemp_C: 420, operatingPressure_bara: 40, operatingTemp_C: 360,
        duty_MW: round(tc.whbSteam_MW + tc.ftSteam_MW, 2), power_kW: -round(tc.stgPowerGen_MW * 1000, 0), // Negative = Power EXPORT/CREDIT!
        governingCase: 'TURNUP_120', governingReason: `Recovers ${round(t120.stgPowerGen_MW, 2)} MWe from Reformer WHB & FT boiling-water steam.`,
        capex_kUSD: round(650 + t120.stgPowerGen_MW * 480, 0),
        geometry: { length_m: 5.4, width_m: 3.0, height_m: 3.2, boundingBox: { width: 5.6, height: 3.4, depth: 3.2 } },
        parameters: { 'Power Generated': `+${round(tc.stgPowerGen_MW, 2)} MWe (Credit)`, 'Total Steam Flow': `${round(tc.totalSteamGen_tph, 1)} t/h`, 'Headers': '42b HP + 20b MP FT Steam' },
        formulas: [{ name: 'Rankine Power Recovery', expression: 'P_STG = Q_net_steam · η_Rankine', result: `+${round(tc.stgPowerGen_MW, 2)} MWe`, governingCase: 'TURNUP_120' }],
        checks: [{ id: 'st501-ok', label: 'Turbine Vacuum', value: isCWFail ? 'TRIPPED (No CW)' : '0.09 bara OK', limit: '≤ 0.15 bara', severity: isCWFail ? 'critical' : 'ok', caseId: cid, detail: 'Condensing steam turbine generator.' }],
        hasBypassValve: true, hasControlLoop: true, insulation: true, instruments: ['PT-501', 'VT-501', 'PCV-501'], nozzleCount: 4, status: isCWFail ? 'critical' : 'ok',
      },
      {
        id: 'CT-501', tag: getTag('CT-501'), name: SAF_NODE_SPECS['CT-501'].name, kind: 'coolingtower', subPackage: getPkg('CT-501'),
        position: getPos('CT-501'), pfdPos: SAF_NODE_SPECS['CT-501'].pfdPos, material: getMat('CT-501'),
        designPressure_bara: 1.01, designTemp_C: 55, operatingPressure_bara: 1.01, operatingTemp_C: basis.cwSupplyTemp_C + basis.cwDeltaT_C,
        duty_MW: round(tc.coolingDuty_MW, 2), power_kW: round(tc.ctFanPower_kW, 1), governingCase: 'TURNUP_120',
        governingReason: `120% cooling load (${round(t120.coolingDuty_MW * margin, 1)} MWth) sizes ${ctCells} modular FRP cells.`,
        capex_kUSD: round(220 + ctCells * 195, 0),
        geometry: { cells: ctCells, width_m: ctWidth, length_m: 4.4, height_m: 5.4, boundingBox: { width: ctWidth, height: 6.2, depth: 4.6 } },
        parameters: { 'Modular Cells': `${ctCells} cells`, 'Cooling Duty': `${round(tc.coolingDuty_MW, 2)} MWth`, 'CW Flow': `${round(tc.cwFlow_m3h, 0)} m³/h`, 'Make-Up': `${round(tc.cwMakeup_m3h, 1)} m³/h` },
        formulas: [{ name: 'CW Flow', expression: 'V_CW = Q_cool / (ρ·Cp·ΔT)', result: `${round(tc.cwFlow_m3h, 0)} m³/h`, governingCase: 'TURNUP_120' }],
        checks: [{ id: 'ct501-ok', label: 'Cooling Tower', value: isCWFail ? 'OFFLINE' : `${ctCells} Cells Online`, limit: 'CW Online', severity: isCWFail ? 'critical' : 'ok', caseId: cid, detail: 'Serves FT condenser, SAF overhead, STG & Electrolyzer.' }],
        hasBypassValve: false, hasControlLoop: true, insulation: false, instruments: ['TT-502', 'LT-502', 'VFD-502'], nozzleCount: 3, status: isCWFail ? 'critical' : 'ok',
      },
      {
        id: 'P-501', tag: getTag('P-501'), name: SAF_NODE_SPECS['P-501'].name, kind: 'pump', subPackage: getPkg('P-501'),
        position: getPos('P-501'), pfdPos: SAF_NODE_SPECS['P-501'].pfdPos, material: getMat('P-501'),
        designPressure_bara: 7.0, designTemp_C: 55, operatingPressure_bara: isCWFail ? 1.0 : 4.2, operatingTemp_C: basis.cwSupplyTemp_C,
        duty_MW: 0, power_kW: round(tc.pumpsPower_kW, 1), governingCase: 'TURNUP_120', governingReason: '2×50% + 1 standby CW circulation pumps.',
        capex_kUSD: round(95 + tc.pumpsPower_kW * 0.9, 0),
        geometry: { length_m: 2.8, width_m: 1.6, height_m: 1.3, boundingBox: { width: 2.8, height: 1.4, depth: 1.8 } },
        parameters: { 'CW Flow': `${round(tc.cwFlow_m3h, 0)} m³/h`, 'Power': `${round(tc.pumpsPower_kW, 0)} kWe` },
        formulas: [{ name: 'CW Power', expression: 'P = V·ρ·g·H / η', result: `${round(tc.pumpsPower_kW, 0)} kWe`, governingCase: 'TURNUP_120' }],
        checks: [{ id: 'p501-ok', label: 'CW Header P', value: isCWFail ? '0 bara (TRIP)' : '4.2 bara', limit: '≥ 3.5 bara', severity: isCWFail ? 'critical' : 'ok', caseId: cid, detail: 'Main CW supply skid.' }],
        hasBypassValve: false, hasControlLoop: true, insulation: false, instruments: ['PT-503', 'PAL-503'], nozzleCount: 2, status: isCWFail ? 'critical' : 'ok',
      },

      // PKG 6: Green H2 Electrolyzer & Substation
      {
        id: 'EL-601', tag: getTag('EL-601'), name: SAF_NODE_SPECS['EL-601'].name, kind: 'electrolyzer', subPackage: getPkg('EL-601'),
        position: getPos('EL-601'), pfdPos: SAF_NODE_SPECS['EL-601'].pfdPos, material: getMat('EL-601'),
        designPressure_bara: 32, designTemp_C: 85, operatingPressure_bara: 28, operatingTemp_C: 65,
        duty_MW: round(tc.electrolyzer_MW * 0.34, 2), power_kW: round(tc.electrolyzer_MW * 1000, 0), governingCase: 'TURNUP_120',
        governingReason: h2BoostOn
          ? `${basis.greenH2Boost_MW ?? 18} MWe PEM stacks generate ${round(tNom.greenH2_tph * 1000, 0)} kg/h Green H₂ (+O₂ to ATR), boosting SAF +32%!`
          : 'Currently bypassed (Standalone Biogas-Only SAF mode).',
        capex_kUSD: h2BoostOn ? round((basis.greenH2Boost_MW ?? 18) * 680, 0) : 0,
        geometry: { length_m: h2BoostOn ? Math.min(9.5, 4.5 + (basis.greenH2Boost_MW ?? 18) * 0.2) : 3.5, width_m: 3.4, height_m: 3.4, boundingBox: { width: h2BoostOn ? Math.min(9.5, 4.5 + (basis.greenH2Boost_MW ?? 18) * 0.2) : 3.5, height: 3.5, depth: 3.6 } },
        parameters: { 'Status': h2BoostOn ? 'ONLINE (e-SAF Boost)' : 'BYPASSED', 'PEM Power': `${round(tc.electrolyzer_MW, 1)} MWe`, 'Green H₂ Out': `${round(tc.greenH2_tph * 1000, 0)} kg/h`, 'Co-Product O₂': `${round(tc.greenO2_tph, 2)} t/h` },
        formulas: [{ name: 'Green H₂ Yield', expression: 'm_H2 = P_PEM / 52 kWh/kg', result: `${round(tc.greenH2_tph * 1000, 0)} kg/h`, governingCase: 'TURNUP_120' }],
        checks: [{ id: 'el601-ok', label: 'PEM Stack Mode', value: h2BoostOn ? `${round(tc.electrolyzer_MW, 1)} MWe` : 'OFF', limit: '52 kWh/kg H₂', severity: 'ok', caseId: cid, detail: 'Converts biogas CO₂ into additional Jet-A1 SAF.' }],
        hasBypassValve: true, hasControlLoop: true, insulation: false, instruments: ['FT-601', 'AT-601', 'EI-601'], nozzleCount: 4, status: 'ok',
      },
      {
        id: 'SWG-601', tag: getTag('SWG-601'), name: SAF_NODE_SPECS['SWG-601'].name, kind: 'substation', subPackage: getPkg('SWG-601'),
        position: getPos('SWG-601'), pfdPos: SAF_NODE_SPECS['SWG-601'].pfdPos, material: getMat('SWG-601'),
        designPressure_bara: 1.01, designTemp_C: 45, operatingPressure_bara: 1.01, operatingTemp_C: 24,
        duty_MW: 0, power_kW: round(tc.netPower_MW * 1000, 0), governingCase: 'TURNUP_120',
        governingReason: `Net grid import ${round(tc.netPower_MW, 2)} MWe (Gross ${round(tc.grossPower_MW, 2)} − STG ${round(tc.stgPowerGen_MW, 2)} MW) sets ${swgKva} kVA.`,
        capex_kUSD: round(320 + swgKva * 0.11, 0),
        geometry: { length_m: 6.8, width_m: 3.4, height_m: 3.2, boundingBox: { width: 6.8, height: 3.4, depth: 3.6 } },
        parameters: { 'Net Grid Import': `${round(tc.netPower_MW, 2)} MWe`, 'STG Power Offset': `-${round(tc.stgPowerGen_MW, 2)} MWe`, 'Rated Transformer': `${swgKva} kVA` },
        formulas: [{ name: 'Net Grid Power', expression: 'P_net = P_gross - P_STG', result: `${round(tc.netPower_MW, 2)} MWe`, governingCase: 'TURNUP_120' }],
        checks: [{ id: 'swg601-ok', label: 'Grid Substation', value: `${round(tc.netPower_MW, 2)} MWe`, limit: `≤ ${swgKva} kVA`, severity: 'ok', caseId: cid, detail: '33 kV / 480 V E-House + Rectifiers.' }],
        hasBypassValve: false, hasControlLoop: false, insulation: false, instruments: ['EI-602', 'DCS-UPS'], nozzleCount: 0, status: 'ok',
      },
    ];

    const eqMap = Object.fromEntries(equipment.map((e) => [e.id, e])) as Record<string, EquipmentNode>;

    const mkStream = (cfg: {
      id: string; code: string; name: string; fromId: string; toId: string; phase: FluidPhase; spec: string;
      mass: number; rho: number; dMass: number; vTarg: number; vMax: number; temp: number; pres: number;
      co2: number; h2o: number; hc: number; mw: number; relief?: boolean; active?: boolean; cv?: string; insul?: number;
    }): StreamEdge => {
      const a = eqMap[cfg.fromId];
      const b = eqMap[cfg.toId];
      const rov = routeOverrides[cfg.id];
      const { waypoints, length_m, elbowCount, hasExpansionLoop } = buildPipeWaypoints(cfg.id, a, b, cfg.relief ?? false, rov);
      const dVol = Math.max(0.004, (cfg.dMass * 1000) / (3600 * cfg.rho));
      const nps = selectStandardNPS(Math.sqrt((4 * dVol) / (Math.PI * cfg.vTarg)), cfg.phase === 'Gas' || cfg.phase === 'Syngas' || cfg.phase === 'Steam' ? 4 : 2);
      const id_m = nps * 0.0254 * 0.94;
      const vol_m3h = (cfg.mass * 1000) / cfg.rho;
      const vel = round((vol_m3h / 3600) / ((Math.PI * id_m * id_m) / 4), 2);
      const dp = round((0.018 * (length_m / id_m) * (0.5 * cfg.rho * vel * vel) * (1 + elbowCount * 0.08)) / 1e5, 3);
      const supports = buildPipeSupports(cfg.id, waypoints, nps, cfg.temp, rov);
      const stress = evaluatePipeStress({ streamId: cfg.id, pipeSpec: cfg.spec, nps, temp_C: cfg.temp, pressure_bara: cfg.pres, length_m, waypoints, supports, hasExpansionLoop });
      const insul = rov?.insulation_mm ?? cfg.insul ?? (cfg.temp > 85 ? 65 : 0);
      let status: CheckSeverity = 'ok';
      if ((cfg.relief && cfg.active) || vel > cfg.vMax * 1.15 || stress.status === 'critical') status = 'critical';
      else if (vel > cfg.vMax || stress.status === 'warning') status = 'warning';

      return {
        id: cfg.id, lineNumber: `200-${cfg.code}-${nps}"-${cfg.spec}`, name: cfg.name, fromId: cfg.fromId, toId: cfg.toId,
        phase: cfg.phase, pipeSpec: cfg.spec, nominalSize_in: nps, nominalDN: npsToDN(nps), insulation_mm: insul,
        massFlow_tph: round(cfg.mass, 2), volFlow_m3h: round(vol_m3h, 0), temp_C: round(cfg.temp, 1), pressure_bara: round(cfg.pres, 2),
        velocity_ms: vel, pressureDrop_bar: dp, length_m, elbowCount, waypoints, supports, hasExpansionLoop, stress,
        co2_wtPct: round(cfg.co2, 1), h2o_wtPct: round(cfg.h2o, 1), amine_wtPct: round(cfg.hc, 1),
        other_wtPct: round(Math.max(0, 100 - cfg.co2 - cfg.h2o - cfg.hc), 1),
        enthalpy_MW: round(cfg.mw, 2), isTiePoint: a.subPackage !== b.subPackage, isReliefLine: cfg.relief,
        activeInCase: cfg.active ?? cfg.mass > 0.01, status, controlValveTag: cfg.cv,
      };
    };

    const streams: StreamEdge[] = [
      mkStream({ id: 'S-01', code: 'BG', name: 'Raw Biogas to Guard Beds', fromId: 'B-101', toId: 'V-101', phase: 'Gas', spec: 'SS316L-150', mass: tc.biogas_tph, rho: 1.55, dMass: t120.biogas_tph, vTarg: 18, vMax: 24, temp: 42, pres: 1.4, co2: 64, h2o: 1, hc: 35, mw: tc.biogasLHV_MW }),
      mkStream({ id: 'S-02', code: 'BG', name: 'Desulfurized Biogas to CO₂ Trim', fromId: 'V-101', toId: 'C-101', phase: 'Gas', spec: 'SS316L-150', mass: tc.biogas_tph, rho: 1.5, dMass: t120.biogas_tph, vTarg: 18, vMax: 24, temp: 40, pres: 1.35, co2: 64, h2o: 1, hc: 35, mw: tc.biogasLHV_MW }),
      mkStream({ id: 'S-03', code: 'BG', name: 'Conditioned Biogas to Compressor', fromId: 'C-101', toId: 'K-101', phase: 'Gas', spec: 'SS316L-150', mass: tc.cleanBiogas_tph, rho: 5.5, dMass: t120.cleanBiogas_tph, vTarg: 16, vMax: 22, temp: 38, pres: 6.5, co2: 45, h2o: 0.5, hc: 54.5, mw: tc.biogasLHV_MW }),
      mkStream({ id: 'S-04', code: 'BG', name: '26 bara Biogas to Reformer R-201', fromId: 'K-101', toId: 'R-201', phase: 'Gas', spec: 'SS316L-300', mass: tc.compTripped ? 0 : tc.cleanBiogas_tph, rho: 18, dMass: t120.cleanBiogas_tph, vTarg: 15, vMax: 22, temp: 115, pres: 26, co2: 45, h2o: 0.5, hc: 54.5, mw: tc.biogasLHV_MW, active: !tc.compTripped, cv: 'ASV-104' }),
      mkStream({ id: 'S-05', code: 'SYN', name: 'Hot Syngas (880°C) to WHB E-201', fromId: 'R-201', toId: 'E-201', phase: 'Syngas', spec: 'INCOLOY-300', mass: tc.syngas_tph, rho: 3.1, dMass: t120.syngas_tph, vTarg: 24, vMax: 32, temp: refTemp, pres: 24.5, co2: 12, h2o: 22, hc: 66, mw: tc.biogasLHV_MW * 0.92, active: !tc.compTripped, insul: 100 }),
      mkStream({ id: 'S-06', code: 'SYN', name: 'Cooled Syngas to KO Drum V-201', fromId: 'E-201', toId: 'V-201', phase: 'Syngas', spec: 'SS316L-300', mass: tc.syngas_tph, rho: 8.5, dMass: t120.syngas_tph, vTarg: 20, vMax: 28, temp: 260, pres: 23.5, co2: 12, h2o: 22, hc: 66, mw: tc.biogasLHV_MW * 0.72, active: !tc.compTripped }),
      mkStream({ id: 'S-07', code: 'SYN', name: 'Dry Syngas (H₂/CO=2.05) to FT R-301', fromId: 'V-201', toId: 'R-301', phase: 'Syngas', spec: 'SS316L-300', mass: tc.syngas_tph * 0.85, rho: 12.5, dMass: t120.syngas_tph * 0.85, vTarg: 18, vMax: 26, temp: 215, pres: ftP + 0.5, co2: 14, h2o: 1, hc: 85, mw: tc.biogasLHV_MW * 0.68, active: !tc.compTripped }),
      mkStream({ id: 'S-08', code: 'H2', name: 'Syngas Slipstream to H₂ PSA', fromId: 'V-201', toId: 'PSA-202', phase: 'Hydrogen', spec: 'SS316L-300', mass: tc.psaH2_tph * 4.5, rho: 8.0, dMass: t120.psaH2_tph * 4.5, vTarg: 16, vMax: 25, temp: 45, pres: 22.5, co2: 14, h2o: 0, hc: 86, mw: 3.5, active: !tc.compTripped }),
      mkStream({ id: 'S-09', code: 'H2', name: '99.95% H₂ Make-Up to Hydrocracker', fromId: 'PSA-202', toId: 'R-401', phase: 'Hydrogen', spec: 'SS316L-600', mass: tc.psaH2_tph, rho: 3.2, dMass: t120.psaH2_tph, vTarg: 18, vMax: 26, temp: 45, pres: 46, co2: 0, h2o: 0, hc: 100, mw: 4.1, active: !tc.compTripped, cv: 'FCV-401' }),
      mkStream({ id: 'S-10', code: 'FT', name: 'FT Reactor Effluent to Condenser', fromId: 'R-301', toId: 'E-301', phase: 'Two-Phase', spec: 'SS316L-300', mass: tc.ftSyncrude_tph + tc.ftWater_tph + tc.tailGas_tph, rho: 22, dMass: t120.ftSyncrude_tph + t120.ftWater_tph + t120.tailGas_tph, vTarg: 14, vMax: 22, temp: isRunaway ? 275 : 225, pres: ftP, co2: 8, h2o: 36, hc: 56, mw: tc.biogasLHV_MW * 0.56, active: !tc.compTripped, cv: 'TCV-302' }),
      mkStream({ id: 'S-11', code: 'FT', name: 'Condensed FT Mix to 3-Phase Drum', fromId: 'E-301', toId: 'V-301', phase: 'Two-Phase', spec: 'SS316L-300', mass: tc.ftSyncrude_tph + tc.ftWater_tph + tc.tailGas_tph, rho: 45, dMass: t120.ftSyncrude_tph + t120.ftWater_tph + t120.tailGas_tph, vTarg: 10, vMax: 16, temp: isCWFail ? 165 : 85, pres: ftP - 0.8, co2: 8, h2o: 36, hc: 56, mw: tc.biogasLHV_MW * 0.5, active: !tc.compTripped }),
      mkStream({ id: 'S-12', code: 'SYN', name: 'FT Syncrude/Wax to Charge Pump', fromId: 'V-301', toId: 'P-301', phase: 'Hydrocarbon', spec: 'SS316L-300', mass: tc.ftSyncrude_tph, rho: 760, dMass: t120.ftSyncrude_tph, vTarg: 1.5, vMax: 2.2, temp: 88, pres: ftP - 0.8, co2: 0, h2o: 0, hc: 100, mw: (tc.ftSyncrude_tph * 43.5) / 3.6, active: !tc.compTripped, cv: 'LCV-303' }),
      mkStream({ id: 'S-13', code: 'SYN', name: '46 bara FT Wax to Hydrocracker R-401', fromId: 'P-301', toId: 'R-401', phase: 'Hydrocarbon', spec: 'SS316L-600', mass: tc.ftSyncrude_tph, rho: 760, dMass: t120.ftSyncrude_tph, vTarg: 1.9, vMax: 2.8, temp: 92, pres: 46, co2: 0, h2o: 0, hc: 100, mw: (tc.ftSyncrude_tph * 43.5) / 3.6, active: !tc.compTripped }),
      mkStream({ id: 'S-14', code: 'SAF', name: 'Hydrocracked Effluent to Fractionator', fromId: 'R-401', toId: 'C-401', phase: 'Two-Phase', spec: 'SS316L-300', mass: tc.totalLiquidFuel_tph * 1.04, rho: 180, dMass: t120.totalLiquidFuel_tph * 1.04, vTarg: 4.5, vMax: 7.5, temp: 345, pres: 12, co2: 0, h2o: 0, hc: 100, mw: (tc.totalLiquidFuel_tph * 43.5) / 3.6, active: !tc.compTripped }),
      mkStream({ id: 'S-15', code: 'SAF', name: 'ASTM D7566 Jet-A1 SAF Product to Tanks', fromId: 'C-401', toId: 'TK-401', phase: 'Hydrocarbon', spec: 'CS150', mass: tc.safJet_tph, rho: 760, dMass: t120.safJet_tph, vTarg: 1.8, vMax: 2.6, temp: 35, pres: 3.5, co2: 0, h2o: 0, hc: 100, mw: (tc.safJet_tph * 43.8) / 3.6, active: !tc.compTripped }),
      mkStream({ id: 'S-16', code: 'HPS', name: '42 bara WHB HP Steam to Turbine', fromId: 'E-201', toId: 'ST-501', phase: 'Steam', spec: 'CS300', mass: (tc.whbSteam_MW * 3600) / 2050, rho: 21, dMass: Math.max(4, (t120.whbSteam_MW * 3600) / 2050), vTarg: 24, vMax: 35, temp: 360, pres: 42, co2: 0, h2o: 100, hc: 0, mw: tc.whbSteam_MW, active: !tc.compTripped, cv: 'PCV-501' }),
      mkStream({ id: 'S-17', code: 'MPS', name: '20 bara FT Exothermic Steam to STG', fromId: 'R-301', toId: 'ST-501', phase: 'Steam', spec: 'CS300', mass: (tc.ftSteam_MW * 3600) / 1980, rho: 10.5, dMass: Math.max(4, (t120.ftSteam_MW * 3600) / 1980), vTarg: 24, vMax: 34, temp: 212, pres: 20, co2: 0, h2o: 100, hc: 0, mw: tc.ftSteam_MW, active: !tc.compTripped && !isRunaway }),
      mkStream({ id: 'S-18', code: 'H2G', name: 'Green H₂ Boost (EL-601) to Reformer', fromId: 'EL-601', toId: 'R-201', phase: 'Hydrogen', spec: 'SS316L-300', mass: tc.greenH2_tph, rho: 2.2, dMass: Math.max(0.15, t120.greenH2_tph), vTarg: 22, vMax: 30, temp: 65, pres: 28, co2: 0, h2o: 0, hc: 100, mw: tc.electrolyzer_MW * 0.65, active: h2BoostOn && tc.greenH2_tph > 0.01 }),
      mkStream({ id: 'S-19', code: 'CWS', name: 'Cooling Water Supply Header', fromId: 'P-501', toId: 'E-301', phase: 'Utility', spec: 'CS150-LINED', mass: tc.cwFlow_m3h, rho: 996, dMass: Math.max(100, t120.cwFlow_m3h), vTarg: 2.4, vMax: 3.2, temp: basis.cwSupplyTemp_C, pres: isCWFail ? 1.0 : 4.2, co2: 0, h2o: 100, hc: 0, mw: tc.coolingDuty_MW, active: !isCWFail }),
      mkStream({ id: 'S-20', code: 'CWR', name: 'Cooling Water Return to CT-501', fromId: 'ST-501', toId: 'CT-501', phase: 'Utility', spec: 'CS150-LINED', mass: tc.cwFlow_m3h, rho: 993, dMass: Math.max(100, t120.cwFlow_m3h), vTarg: 2.4, vMax: 3.2, temp: basis.cwSupplyTemp_C + basis.cwDeltaT_C, pres: isCWFail ? 1.0 : 2.1, co2: 0, h2o: 100, hc: 0, mw: tc.coolingDuty_MW, active: !isCWFail }),
      mkStream({ id: 'S-21', code: 'RV', name: 'FT Reactor PSV-301 Flare Relief', fromId: 'R-301', toId: 'PSV-301', phase: 'Syngas', spec: 'SS316L-600', mass: tc.psvReliefLoad_tph, rho: 14, dMass: Math.max(5, maxPsvLoad), vTarg: 35, vMax: 60, temp: 260, pres: tc.psvRelievingP_bara, co2: 12, h2o: 25, hc: 63, mw: 12, relief: true, active: tc.psvActive }),
    ];

    const clashes = detectPlantClashes(equipment, streams);

    // Auto-extract Battery-Limit Tie-Points
    const tiePoints: TiePoint[] = [];
    let tpNum = 1;
    for (const s of streams) {
      const fa = eqMap[s.fromId];
      const fb = eqMap[s.toId];
      if (fa.subPackage !== fb.subPackage) {
        const tpId = `TP-${String(tpNum++).padStart(2, '0')}`;
        s.isTiePoint = true;
        s.tiePointId = tpId;
        tiePoints.push({
          id: tpId, streamId: s.id, lineNumber: s.lineNumber, fluid: s.name,
          fromPackage: fa.subPackage, toPackage: fb.subPackage, fromTag: fa.tag, toTag: fb.tag,
          nominalSize_in: s.nominalSize_in,
          flangeRating: s.pipeSpec.includes('600') ? 'ASME 600# RF' : s.pipeSpec.includes('300') ? 'ASME 300# RF' : 'ASME 150# RF',
          nominalFlow_tph: s.massFlow_tph, maxFlow_tph: round(s.massFlow_tph * 1.25, 2),
          designPressure_bara: Math.max(fa.designPressure_bara, fb.designPressure_bara),
          designTemp_C: Math.max(fa.designTemp_C, fb.designTemp_C),
          coord3D: s.waypoints[Math.floor(s.waypoints.length / 2)] ?? { x: 0, y: 3.2, z: 0 },
        });
      }
    }

    const packages: SubPackageSummary[] = BIOGAS_SAF_PACKAGE_LIST.map((pid) => {
      const meta = BIOGAS_SAF_PACKAGE_META[pid];
      const pkgEq = equipment.filter((e) => e.subPackage === pid);
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, maxY = 4;
      for (const eq of pkgEq) {
        const hw = eq.geometry.boundingBox.width / 2 + 1.2;
        const hd = eq.geometry.boundingBox.depth / 2 + 1.2;
        minX = Math.min(minX, eq.position.x - hw);
        maxX = Math.max(maxX, eq.position.x + hw);
        minZ = Math.min(minZ, eq.position.z - hd);
        maxZ = Math.max(maxZ, eq.position.z + hd);
        maxY = Math.max(maxY, eq.position.y + eq.geometry.boundingBox.height + 0.8);
      }
      if (pkgEq.length === 0) minX = maxX = minZ = maxZ = maxY = 0;
      const footprint_m2 = round(Math.max(0, (maxX - minX) * (maxZ - minZ)), 1);
      return {
        id: pid, name: meta.name, shortName: meta.shortName, color: meta.color,
        vendorCategory: meta.vendorCategory, selectedVendor: vendorSelections[pid] || meta.defaultVendor,
        vendorOptions: meta.vendorOptions, scopeDescription: meta.scopeDescription,
        equipmentIds: pkgEq.map((e) => e.id),
        tiePointsIn: tiePoints.filter((tp) => tp.toPackage === pid),
        tiePointsOut: tiePoints.filter((tp) => tp.fromPackage === pid),
        totalCapex_kUSD: round(pkgEq.reduce((a, e) => a + e.capex_kUSD, 0), 0),
        totalPower_kW: round(pkgEq.filter((e) => e.kind !== 'substation').reduce((a, e) => a + e.power_kW, 0), 1),
        totalThermalDuty_MW: round(pkgEq.reduce((a, e) => a + e.duty_MW, 0), 2),
        envelope3D: { minX: round(minX, 1), maxX: round(maxX, 1), minZ: round(minZ, 1), maxZ: round(maxZ, 1), maxY: round(maxY, 1), footprint_m2, volume_m3: round(footprint_m2 * maxY, 0) },
        ioCount: pkgEq.reduce((a, e) => a + e.instruments.length * 2, 0),
      };
    });

    const pec_kUSD = equipment.reduce((a, e) => a + e.capex_kUSD, 0);
    const totalCapex_MUSD = round((pec_kUSD * 3.05) / 1000, 2);
    const allChecks = equipment.flatMap((e) => e.checks);

    const kpis: PlantKPIs = {
      co2Captured_tph: tc.safJet_tph < 0.1 ? round(tc.safJet_tph, 4) : round(tc.safJet_tph, 2),
      co2Captured_tpd: tc.safJet_tph * 24 < 1 ? round(tc.safJet_tph * 24, 3) : round(tc.safJet_tph * 24, 1),
      captureEfficiency_pct: round(tc.carbonUtil_pct, 1),
      reboilerDuty_MW: round(tc.whbSteam_MW + tc.ftSteam_MW, 2),
      lpSteamFlow_tph: round(tc.totalSteamGen_tph, 1),
      steamSavedByHP_pct: tc.grossPower_MW > 0 ? round((tc.stgPowerGen_MW / tc.grossPower_MW) * 100, 1) : 0,
      heatPumpDuty_MW: round(tc.ftSteam_MW, 2),
      coolingDuty_MW: round(tc.coolingDuty_MW, 2),
      cwCirculation_m3h: round(tc.cwFlow_m3h, 0),
      cwMakeup_m3h: round(tc.cwMakeup_m3h, 1),
      totalPower_MW: round(tc.netPower_MW, 2),
      co2CondPower_MW: round(tc.electrolyzer_MW, 2),
      specificReboilerDuty_GJpt: round(tc.thermalEff_pct, 1),
      totalCapex_MUSD,
      psvReliefLoad_tph: round(tc.psvReliefLoad_tph, 2),
      psvOrificeLetter: psvOrifice.letter,
      warningCount: allChecks.filter((c) => c.severity === 'warning').length + streams.filter((s) => s.status === 'warning').length,
      criticalCount: allChecks.filter((c) => c.severity === 'critical').length + streams.filter((s) => s.status === 'critical').length,
      hardClashCount: clashes.filter((c) => c.severity === 'hard').length,
      softClashCount: clashes.filter((c) => c.severity === 'soft').length,
      maxStressRatio: round(Math.max(...streams.map((s) => s.stress.governingRatio), 0), 2),
      overstressedLineCount: streams.filter((s) => s.stress.governingRatio > 1.0).length,
      primaryProductLabel: 'SAF (Jet-A1)',
      primaryProductValue: `${Math.round(tc.safJet_Lpd).toLocaleString()} L/d (${round(tc.safJet_tph * 24, 1)} TPD)`,
      secondaryMetricLabel: 'Carbon-to-Liq',
      secondaryMetricValue: `${round(tc.carbonUtil_pct, 1)}% · ${round(tc.thermalEff_pct, 1)}% LHV`,
    };

    return { caseId: cid, equipment, streams, tiePoints, packages, clashes, kpis };
  };

  const allCases = {} as Record<OperatingCaseId, SolvedCaseSnapshot>;
  for (const c of BIOGAS_SAF_CASES) allCases[c.id] = buildSnapshot(c.id);

  return {
    plantId: 'BIOGAS_SAF',
    plantCode: 'Biogas-SAF',
    plantTitle: 'Biogas-to-Sustainable Aviation Fuel (Bio-FT SAF) Plant',
    feedLabel: `${(basis.biogasFlow_Nm3h ?? 10000).toLocaleString()} Nm³/h Biogas (${basis.biogasCH4_volPct ?? 60}% CH₄)`,
    productLabel: `${Math.round(allCases[activeCaseId].kpis.co2Captured_tpd * 1315.8).toLocaleString()} L/d SAF`,
    caseDefinitions: BIOGAS_SAF_CASES,
    basis,
    activeCaseId,
    active: allCases[activeCaseId],
    allCases,
  };
}
