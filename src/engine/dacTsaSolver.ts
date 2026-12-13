/**
 * SuperChE Plant #3 — DAC-TSA (Direct Air Capture via Solid-Sorbent Temperature-Vacuum Swing Adsorption)
 * Full coupled 3D CAD, 7-Case HMB, Piping Hydraulics/Stress/Clashes, Tie-Points & 6 Sub-Packages.
 *
 * Engineering Basis:
 *   - NETL (2022) Direct Air Capture Case Studies: Sorbent System (DOE/NETL-2021/2865)
 *   - Sabatino et al. (2021), Joule 5(8), 2047–2076: Solid-Sorbent TVSA Process Modeling
 *   - Beuttler, Charles & Wurzbacher (2019), Frontiers in Climate (Climeworks Modular DAC)
 *   - Fasihi, Efimova & Breyer (2019), J. Cleaner Production 224, 957–980: LT-DAC Techno-Economics
 */

import { DEFAULT_DESIGN_BASIS, npsToDN, STANDARD_NPS_INCHES, SubPackageMeta } from './constants';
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
  EquipmentKind,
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

function round(n: number, d = 2): number {
  const f = Math.pow(10, d);
  return Math.round(n * f) / f;
}

function selectNPS(reqDiam_m: number, minNPS = 2): number {
  const reqIn = reqDiam_m / 0.0254;
  for (const n of STANDARD_NPS_INCHES) {
    if (n >= minNPS && n >= reqIn) return n;
  }
  return STANDARD_NPS_INCHES[STANDARD_NPS_INCHES.length - 1];
}

const API526_ORIFICES: { letter: string; area_cm2: number }[] = [
  { letter: 'D', area_cm2: 0.71 },
  { letter: 'E', area_cm2: 1.26 },
  { letter: 'F', area_cm2: 1.98 },
  { letter: 'G', area_cm2: 3.25 },
  { letter: 'H', area_cm2: 5.06 },
  { letter: 'J', area_cm2: 8.30 },
  { letter: 'K', area_cm2: 11.86 },
  { letter: 'L', area_cm2: 18.41 },
  { letter: 'M', area_cm2: 23.23 },
  { letter: 'N', area_cm2: 28.00 },
  { letter: 'P', area_cm2: 41.16 },
  { letter: 'Q', area_cm2: 71.29 },
  { letter: 'R', area_cm2: 103.2 },
  { letter: 'T', area_cm2: 167.7 },
];
function pickOrifice(req_cm2: number) {
  for (const o of API526_ORIFICES) {
    if (o.area_cm2 >= req_cm2) return o;
  }
  return { letter: 'T', area_cm2: 167.7 };
}

export const DAC_TSA_CASES: CaseDefinition[] = [
  {
    id: 'NOMINAL',
    code: 'CASE-100',
    label: 'Nominal Operation (100% Ambient)',
    shortLabel: 'Nominal 100%',
    category: 'normal',
    loadFactor: 1.0,
    description: 'Steady-state solid-amine TVSA cycling at design ambient air (450 ppmv CO₂, 15 °C, 75% RH, 60% capture, 8.0 GJ/tCO₂).',
    color: '#10b981',
  },
  {
    id: 'TURNDOWN_50',
    code: 'CASE-050',
    label: 'Turndown / Renewable Curtailment (50%)',
    shortLabel: 'Turndown 50%',
    category: 'turndown',
    loadFactor: 0.5,
    description: 'Half of modular contactor banks online during low wind/solar periods; checks vacuum pump & CO₂ compressor turndown.',
    color: '#38bdf8',
  },
  {
    id: 'TURNUP_120',
    code: 'CASE-120',
    label: 'Peak Desorption / Humid Summer (120%)',
    shortLabel: 'Peak Humid 120%',
    category: 'turnup',
    loadFactor: 1.2,
    description: 'Peak desorption steam + high ambient humidity (90% RH). Governs condenser E-201, vacuum pump VP-201 & cooling tower.',
    color: '#f59e0b',
  },
  {
    id: 'SAFETY_BLOCKED_OUTLET',
    code: 'SAFE-BO',
    label: 'Safety: CO₂ Compressor Blocked Discharge',
    shortLabel: 'Safety: Blocked Out',
    category: 'safety',
    loadFactor: 1.0,
    description: 'Pipeline export ESDV closes during full compression; PSV-401 relieves high-pressure CO₂ at 110% MAWP.',
    color: '#ef4444',
  },
  {
    id: 'SAFETY_CW_FAILURE',
    code: 'SAFE-CWF',
    label: 'Safety: Total Cooling Water Failure',
    shortLabel: 'Safety: CW Failure',
    category: 'safety',
    loadFactor: 1.0,
    description: 'Loss of CW pump P-501; Desorption Condenser E-201 & CO₂ intercoolers lose cooling; trips desorption heat & lifts PSV-401.',
    color: '#f97316',
  },
  {
    id: 'SAFETY_FIRE',
    code: 'SAFE-FIRE',
    label: 'Safety: External Fire (API 521)',
    shortLabel: 'Safety: Fire Case',
    category: 'safety',
    loadFactor: 1.0,
    description: 'API 521 fire case on CO₂ export surge/bullet storage V-402; relieves dense/liquid CO₂ at 121% MAWP.',
    color: '#dc2626',
  },
  {
    id: 'SAFETY_COMP_TRIP',
    code: 'SAFE-VAC',
    label: 'Safety: Vacuum Loss / Sorbent Oxidation Protection',
    shortLabel: 'Safety: Vac Loss',
    category: 'safety',
    loadFactor: 1.0,
    description: 'Vacuum pump VP-201 trip or O₂ ingress while sorbent is at 95 °C; cuts heat immediately and injects N₂ purge from V-601.',
    color: '#e11d48',
  },
];

export const DAC_TSA_PACKAGE_META: Record<SubPackageId, SubPackageMeta> = {
  AIR_CONTACT: {
    id: 'AIR_CONTACT',
    name: 'Air Contactors & Solid-Sorbent TVSA Array (ISBL)',
    shortName: 'Sorbent Contactors',
    color: '#0ea5e9',
    vendorCategory: 'DAC Technology Licensor / Sorbent OEM',
    defaultVendor: 'Climeworks / Svante Modular Solid-Amine TVSA',
    vendorOptions: [
      'Climeworks / Svante Modular Solid-Amine TVSA',
      'Global Thermostat Structured Monolith TSA',
      'BASF / MOF-Functionalized Contactor Skid',
    ],
    scopeDescription:
      'Ambient air prefilters, ultra-low-ΔP axial fan banks, and 3-bank cycling solid-amine TVSA contactor modules (Adsorption / Desorption / Cooling).',
  },
  VACUUM_DESORB: {
    id: 'VACUUM_DESORB',
    name: 'Vacuum Extraction & Water Condensation Skid',
    shortName: 'Vacuum & Cond.',
    color: '#8b5cf6',
    vendorCategory: 'Vacuum & Gas Handling OEM',
    defaultVendor: 'Busch / Edwards Dry Screw Vacuum + Alfa Laval',
    vendorOptions: [
      'Busch / Edwards Dry Screw Vacuum + Alfa Laval',
      'Nash Liquid-Ring Vacuum Package',
      'Atlas Copco Dry Claw Vacuum Skid',
    ],
    scopeDescription:
      'Desorption overhead condenser (atmospheric H₂O recovery), 2-phase KO drum, 0.20 bara dry-screw vacuum pumps, and discharge aftercooler.',
  },
  THERMAL_HP: {
    id: 'THERMAL_HP',
    name: 'Low-Grade Thermal & High-Temp Heat Pump (105 °C)',
    shortName: 'Thermal & Heat Pump',
    color: '#f97316',
    vendorCategory: 'Industrial Heat Pump & Thermal OEM',
    defaultVendor: 'Siemens / MAN High-Temp Heat Pump + TES Buffer',
    vendorOptions: [
      'Siemens / MAN High-Temp Heat Pump + TES Buffer',
      'Kobe Steel / Spilling Steam Heat Pump (COP 2.8)',
      'Geothermal / Industrial Waste-Heat Direct Tie-In',
    ],
    scopeDescription:
      'Electrified 105 °C industrial heat pump, thermal energy storage buffer tank, desorption steam/glycol manifold, and auxiliary trim boiler.',
  },
  CO2_PURIFY: {
    id: 'CO2_PURIFY',
    name: 'CO₂ Purification, Compression & Export Train',
    shortName: 'CO₂ Export Train',
    color: '#ec4899',
    vendorCategory: 'CO₂ Compression & Liquefaction OEM',
    defaultVendor: 'MAN Energy / Baker Hughes Integrally Geared CO₂ Train',
    vendorOptions: [
      'MAN Energy / Baker Hughes Integrally Geared CO₂ Train',
      'Siemens Energy CO₂ Comp + Union Liquefier',
      'Sulzer Dense-Phase CO₂ Booster Package',
    ],
    scopeDescription:
      'Multi-stage CO₂ compression, molecular-sieve dehydration (<30 ppmv H₂O), dense-phase export pump (150 bara) or -28 °C liquefaction & bullets.',
  },
  COOLING_WATER: {
    id: 'COOLING_WATER',
    name: 'Cooling Tower & Heat Rejection Skid',
    shortName: 'Cooling Water',
    color: '#06b6d4',
    vendorCategory: 'Cooling Systems Vendor',
    defaultVendor: 'SPX Marley Induced-Draft Cooling Tower',
    vendorOptions: [
      'SPX Marley Induced-Draft Cooling Tower',
      'BAC Hybrid Dry/Wet Water-Saving Cooler',
      'Evapco Air-Cooled Adiabatic Heat Rejection',
    ],
    scopeDescription:
      'Induced-draft cooling tower and circulation pump skid serving desorption condenser, vacuum aftercooler, and CO₂ intercoolers.',
  },
  UTILITIES_DAC: {
    id: 'UTILITIES_DAC',
    name: 'Water Harvest, N₂ Inerting & Renewable Substation',
    shortName: 'Utilities & BoP',
    color: '#10b981',
    vendorCategory: 'BoP & Electrical E-House Contractor',
    defaultVendor: 'ABB / Schneider Renewable E-House + Air Liquide N₂',
    vendorOptions: [
      'ABB / Schneider Renewable E-House + Air Liquide N₂',
      'Eaton Modular Substation + Onsite N₂ PSA',
      'Siemens E-House + BESS Grid Buffer',
    ],
    scopeDescription:
      'Co-product atmospheric water storage tank (net water producer!), N₂ oxidation-protection purge skid, and MV/LV electrical substation.',
  },
};

export const DAC_TSA_PACKAGE_LIST: SubPackageId[] = [
  'AIR_CONTACT',
  'VACUUM_DESORB',
  'THERMAL_HP',
  'CO2_PURIFY',
  'COOLING_WATER',
  'UTILITIES_DAC',
];

export const DAC_TSA_DEFAULT_VENDORS: Record<SubPackageId, string> = Object.fromEntries(
  DAC_TSA_PACKAGE_LIST.map((id) => [id, DAC_TSA_PACKAGE_META[id].defaultVendor])
);

export const DAC_TSA_INITIAL_BRANCHES: EngineeringBranch[] = [
  {
    id: 'dac-opt-a',
    plantId: 'DAC_TSA',
    name: 'dac-a-electrified-hp-pipeline-100tpd',
    revCode: 'REV 0A',
    gate: 'IFR',
    description:
      '100 TPD (36.5 kt/yr) Electrified Solid-Sorbent TVSA DAC with High-Temp Heat Pump (COP 2.8) & 150 bara Pipeline CO₂ Storage.',
    timestamp: '2026-12-12 19:00',
    basis: { ...DEFAULT_DESIGN_BASIS, dacTarget_tpd: 100, dacHeatPumpEnabled: true, co2ExportMode: 'PIPELINE_150BAR' },
    overrides: {},
    routeOverrides: {},
    vendorSelections: { ...DAC_TSA_DEFAULT_VENDORS },
  },
  {
    id: 'dac-opt-b',
    plantId: 'DAC_TSA',
    name: 'dac-b-waste-heat-liquefaction-100tpd',
    revCode: 'REV 0B',
    gate: 'WIP',
    description:
      '100 TPD DAC coupled to Low-Grade Waste Heat / Geothermal Steam (Heat Pump OFF) + -28 °C Liquid CO₂ Export Bullets.',
    timestamp: '2026-12-12 19:01',
    basis: { ...DEFAULT_DESIGN_BASIS, dacTarget_tpd: 100, dacHeatPumpEnabled: false, co2ExportMode: 'LIQUEFACTION_MINUS28C' },
    overrides: {},
    routeOverrides: {},
    vendorSelections: {
      ...DAC_TSA_DEFAULT_VENDORS,
      THERMAL_HP: 'Geothermal / Industrial Waste-Heat Direct Tie-In',
    },
  },
  {
    id: 'dac-opt-c',
    plantId: 'DAC_TSA',
    name: 'dac-c-megaton-hub-500tpd',
    revCode: 'REV 0C',
    gate: 'WIP',
    description:
      '500 TPD (182.5 kt/yr) Commercial Hub Scale TVSA DAC with Economies of Scale & 150 bara Class VI Sequestration Pipeline.',
    timestamp: '2026-12-12 19:02',
    basis: { ...DEFAULT_DESIGN_BASIS, dacTarget_tpd: 500, dacHeatPumpEnabled: true, co2ExportMode: 'PIPELINE_150BAR' },
    overrides: {},
    routeOverrides: {},
    vendorSelections: { ...DAC_TSA_DEFAULT_VENDORS },
  },
];

interface DacNodeSpec {
  id: string;
  tag: string;
  name: string;
  subPackage: SubPackageId;
  position: Vec3;
  pfdPos: { x: number; y: number };
  material: string;
}

const DAC_NODE_SPECS: Record<string, DacNodeSpec> = {
  'F-101': { id: 'F-101', tag: 'F-101', name: 'Ambient Air Intake Prefilter Bank', subPackage: 'AIR_CONTACT', position: { x: -23, y: 0, z: -6 }, pfdPos: { x: 70, y: 220 }, material: 'Galv. Steel / HEPA' },
  'B-101': { id: 'B-101', tag: 'B-101', name: 'Air Contactor Axial Fan Array', subPackage: 'AIR_CONTACT', position: { x: -17, y: 0, z: -6 }, pfdPos: { x: 170, y: 220 }, material: 'FRP / Al-Mg Alloy' },
  'A-101': { id: 'A-101', tag: 'A-101', name: 'TVSA Contactor Bank A (Adsorption)', subPackage: 'AIR_CONTACT', position: { x: -10, y: 0, z: -9 }, pfdPos: { x: 290, y: 145 }, material: 'SS304L / Solid Amine' },
  'A-102': { id: 'A-102', tag: 'A-102', name: 'TVSA Contactor Bank B (Desorption)', subPackage: 'AIR_CONTACT', position: { x: -10, y: 0, z: -2 }, pfdPos: { x: 290, y: 255 }, material: 'SS316L / Solid Amine' },
  'A-103': { id: 'A-103', tag: 'A-103', name: 'TVSA Contactor Bank C (Cool/Purge)', subPackage: 'AIR_CONTACT', position: { x: -10, y: 0, z: 5 }, pfdPos: { x: 290, y: 365 }, material: 'SS304L / Solid Amine' },

  'E-201': { id: 'E-201', tag: 'E-201', name: 'Desorption Overhead Steam Condenser', subPackage: 'VACUUM_DESORB', position: { x: -1, y: 0, z: -2 }, pfdPos: { x: 430, y: 255 }, material: 'SS316L Plate/Tube' },
  'V-201': { id: 'V-201', tag: 'V-201', name: 'Atmospheric Water / CO₂ KO Drum', subPackage: 'VACUUM_DESORB', position: { x: 5, y: 0, z: -2 }, pfdPos: { x: 535, y: 255 }, material: 'SS316L' },
  'VP-201': { id: 'VP-201', tag: 'VP-201', name: 'Dry Screw Vacuum Pump Skid (0.20b)', subPackage: 'VACUUM_DESORB', position: { x: 11, y: 0, z: -2 }, pfdPos: { x: 645, y: 255 }, material: 'SS316L / PTFE Coat' },
  'E-202': { id: 'E-202', tag: 'E-202', name: 'Vacuum Discharge Aftercooler', subPackage: 'VACUUM_DESORB', position: { x: 16, y: 0, z: -2 }, pfdPos: { x: 745, y: 255 }, material: 'SS316L' },

  'HP-301': { id: 'HP-301', tag: 'HP-301', name: 'High-Temp Heat Pump (105 °C, COP 2.8)', subPackage: 'THERMAL_HP', position: { x: -1, y: 0, z: -12 }, pfdPos: { x: 430, y: 95 }, material: 'Duplex SS / CS' },
  'BLR-301': { id: 'BLR-301', tag: 'BLR-301', name: 'Auxiliary LP Steam / Trim Boiler', subPackage: 'THERMAL_HP', position: { x: 6, y: 0, z: -12 }, pfdPos: { x: 560, y: 95 }, material: 'SA-516 Gr.70 CS' },
  'TK-301': { id: 'TK-301', tag: 'TK-301', name: 'Hot Water Thermal Storage (TES)', subPackage: 'THERMAL_HP', position: { x: 12.5, y: 0, z: -12 }, pfdPos: { x: 685, y: 95 }, material: 'SS304L Insulated' },
  'E-301': { id: 'E-301', tag: 'E-301', name: 'Sorbent Bed Thermal Manifold HX', subPackage: 'THERMAL_HP', position: { x: -1, y: 0, z: -7 }, pfdPos: { x: 430, y: 170 }, material: 'SS316L' },

  'K-401': { id: 'K-401', tag: 'K-401', name: 'Multi-Stage CO₂ Compressor', subPackage: 'CO2_PURIFY', position: { x: 21, y: 0, z: -2 }, pfdPos: { x: 855, y: 255 }, material: 'SS316L / 17-4PH' },
  'D-401': { id: 'D-401', tag: 'D-401', name: 'Mol-Sieve CO₂ Dryer (<30 ppmv H₂O)', subPackage: 'CO2_PURIFY', position: { x: 21, y: 0, z: 5 }, pfdPos: { x: 965, y: 255 }, material: 'SA-516 Gr.70 / 3A' },
  'U-401': { id: 'U-401', tag: 'P-401', name: 'Dense-Phase CO₂ Export Pump (150b)', subPackage: 'CO2_PURIFY', position: { x: 21, y: 0, z: 11 }, pfdPos: { x: 1065, y: 255 }, material: 'Duplex 2205' },
  'V-402': { id: 'V-402', tag: 'V-402', name: 'CO₂ Export Surge Drum / Bullets', subPackage: 'CO2_PURIFY', position: { x: 25.5, y: 0, z: 11 }, pfdPos: { x: 1150, y: 255 }, material: 'LTCS SA-333 Gr.6' },
  'PSV-401': { id: 'PSV-401', tag: 'PSV-401', name: 'CO₂ Train Safety Relief Valve', subPackage: 'CO2_PURIFY', position: { x: 21, y: 8, z: -2 }, pfdPos: { x: 855, y: 160 }, material: 'SS316L / Inconel' },

  'CT-501': { id: 'CT-501', tag: 'CT-501', name: 'Induced-Draft Cooling Tower', subPackage: 'COOLING_WATER', position: { x: -16, y: 0, z: 14 }, pfdPos: { x: 150, y: 520 }, material: 'FRP Structural' },
  'P-501': { id: 'P-501', tag: 'P-501', name: 'CW Circulation Pump Skid', subPackage: 'COOLING_WATER', position: { x: -8, y: 0, z: 14 }, pfdPos: { x: 290, y: 520 }, material: 'Cast Iron / SS Imp.' },

  'TK-601': { id: 'TK-601', tag: 'TK-601', name: 'Atmospheric Water Harvest Tank', subPackage: 'UTILITIES_DAC', position: { x: 4, y: 0, z: 13.5 }, pfdPos: { x: 535, y: 495 }, material: 'SS304L' },
  'V-601': { id: 'V-601', tag: 'V-601', name: 'N₂ Purge & Oxidation Guard Skid', subPackage: 'UTILITIES_DAC', position: { x: 12, y: 0, z: 13.5 }, pfdPos: { x: 745, y: 495 }, material: 'SA-516 Gr.70 CS' },
  'SWG-601': { id: 'SWG-601', tag: 'SWG-601', name: 'MV/LV Renewable Substation E-House', subPackage: 'UTILITIES_DAC', position: { x: 19, y: 0, z: 15.5 }, pfdPos: { x: 980, y: 515 }, material: 'NEMA 3R E-House' },
};

interface DacCaseThermo {
  caseId: OperatingCaseId;
  lf: number;
  co2Captured_tph: number;
  co2Captured_tpd: number;
  ambientAir_Nm3h: number;
  ambientAir_tph: number;
  airCo2_wtPct: number;
  airH2o_wtPct: number;
  airOther_wtPct: number;
  waterHarvest_tph: number;
  desorbSteam_tph: number;
  sorbentInventory_t: number;
  contactorModules: number;
  thermalDuty_MW: number;
  heatPumpDuty_MW: number;
  heatPumpPower_MW: number;
  auxBoilerDuty_MW: number;
  auxSteam_tph: number;
  airFanPower_kW: number;
  vacPumpPower_kW: number;
  co2CompPower_kW: number;
  co2CondPower_kW: number;
  cwPumpFanPower_kW: number;
  totalPower_MW: number;
  coolingDuty_MW: number;
  cwFlow_m3h: number;
  cwMakeup_m3h: number;
  co2ExportP_bara: number;
  co2ExportT_C: number;
  co2ExportPhase: FluidPhase;
  psvReliefLoad_tph: number;
  psvRelievingP_bara: number;
  psvReqArea_cm2: number;
  psvActive: boolean;
  vacTripped: boolean;
  cwOnline: boolean;
}

function solveDacThermo(basis: DesignBasis, caseId: OperatingCaseId): DacCaseThermo {
  const caseDef = DAC_TSA_CASES.find((c) => c.id === caseId) ?? DAC_TSA_CASES[0];
  const lf = caseDef.loadFactor;

  const isBlocked = caseId === 'SAFETY_BLOCKED_OUTLET';
  const isCWFail = caseId === 'SAFETY_CW_FAILURE';
  const isFire = caseId === 'SAFETY_FIRE';
  const isVacTrip = caseId === 'SAFETY_COMP_TRIP';
  const isLiq = basis.co2ExportMode === 'LIQUEFACTION_MINUS28C';

  const nomTpd = Math.max(0.5, basis.dacTarget_tpd ?? 100);
  const ambPpm = Math.max(250, basis.ambientCO2_ppm ?? 450);
  const ambT = basis.ambientTemp_C ?? 15;
  const ambRH = caseId === 'TURNUP_120' ? Math.min(95, (basis.ambientRH_pct ?? 75) + 15) : (basis.ambientRH_pct ?? 75);
  const capFrac = Math.max(0.35, Math.min(0.92, (basis.dacCaptureFrac_pct ?? 60) / 100));
  const desorbT = basis.desorptionTemp_C ?? 95;
  const vacP = Math.max(0.05, basis.desorptionVac_bara ?? 0.2);
  const cycleMin = Math.max(20, basis.sorbentCycle_min ?? 60);
  const workCap = Math.max(0.4, basis.sorbentWorkingCap_molkg ?? 1.2); // mol CO2 / kg sorbent
  const specHeat_GJpt = Math.max(3.5, basis.dacThermalEnergy_GJpt ?? 8.0);
  const specElec_kWhpt = Math.max(200, basis.dacElecEnergy_kWhpt ?? 450);
  const hpOn = basis.dacHeatPumpEnabled ?? true;

  const activeFlow = isVacTrip ? 0 : 1;
  const co2Captured_tpd = activeFlow * nomTpd * lf;
  const co2Captured_tph = co2Captured_tpd / 24;

  // Psychrometric ambient air feedstock composition (Magnus-Tetens Psat @ ambT, ambRH, ambPpm CO2)
  const pSat_bara = 0.0061094 * Math.exp((17.625 * ambT) / (ambT + 243.04));
  const yH2o = Math.min(0.08, Math.max(0.0005, ((ambRH / 100) * pSat_bara) / 1.01325));
  const yCo2 = ambPpm * 1e-6;
  const mwAir = yH2o * 18.015 + yCo2 * 44.01 + (1 - yH2o - yCo2) * 28.965;
  const airCo2_wtPct = ((yCo2 * 44.01) / mwAir) * 100;
  const airH2o_wtPct = ((yH2o * 18.015) / mwAir) * 100;
  const airOther_wtPct = Math.max(0, 100 - airCo2_wtPct - airH2o_wtPct);

  // Air mass & volume required: 1 Nm3 air (0 C, 1 atm) holds (ambPpm*1e-6 / 22.414) * 44.01 kg CO2
  // Mass of 1 Nm3 moist air = mwAir / 22.414 kg/Nm3 (exact conservation: m_air * w_CO2 * capFrac == co2Captured_tph!)
  const co2Conc_kgNm3 = ((ambPpm * 1e-6) / 22.414) * 44.01;
  const ambientAir_Nm3h = activeFlow * ((co2Captured_tph * 1000) / Math.max(1e-6, co2Conc_kgNm3 * capFrac));
  const airNormalDensity_kgNm3 = mwAir / 22.414;
  const ambientAir_tph = (ambientAir_Nm3h * airNormalDensity_kgNm3) / 1000;

  // Atmospheric co-product water co-adsorbed by solid-amine sorbent (scales with RH% & T; ~1.1 - 2.3 t H2O / tCO2)
  const satVaporFactor = Math.exp(17.27 * ambT / (ambT + 237.3)) / Math.exp(17.27 * 15 / 252.3);
  const waterRatio_tH2O_tCO2 = Math.max(0.4, Math.min(3.5, 1.45 * (ambRH / 50) * Math.pow(satVaporFactor, 0.45)));
  const waterHarvest_tph = co2Captured_tph * waterRatio_tH2O_tCO2;

  // Sorbent inventory: cycles/hr = 60 / cycleMin; kg CO2 per cycle per kg sorbent = workCap * 0.04401
  const cyclesPerHr = 60 / cycleMin;
  const kgCO2_per_kgSorb_hr = workCap * 0.04401 * cyclesPerHr;
  const nomTph = nomTpd / 24;
  const sorbentInventory_t = (nomTph * 1.2) / Math.max(0.01, kgCO2_per_kgSorb_hr); // tonnes sorbent across 3 banks
  // Standard modular collector ~500 tCO2/yr (~1.37 TPD) per unit
  const contactorModules = Math.max(1, Math.ceil(nomTpd / 1.37));

  // Low-grade thermal desorption duty (95 C)
  const thermalDuty_MW = (co2Captured_tph * specHeat_GJpt) / 3.6;
  const hpCOP = Math.max(2.0, Math.min(3.6, 2.8 - (desorbT - 95) * 0.025));
  const heatPumpDuty_MW = hpOn && !isCWFail ? thermalDuty_MW * 0.90 : 0;
  const heatPumpPower_MW = heatPumpDuty_MW > 0 ? heatPumpDuty_MW / hpCOP : 0;
  const auxBoilerDuty_MW = Math.max(0, thermalDuty_MW - heatPumpDuty_MW);
  const auxSteam_tph = (auxBoilerDuty_MW * 3600) / 2250;
  const desorbSteam_tph = (thermalDuty_MW * 3600) / 2250;

  // Electrical breakdown (Air Fans + Vacuum Pumps + CO2 Comp + Export Pump/Chiller + Heat Pump + CW)
  // Air fan: Q(m3/s) * dP(180 Pa) / 0.72 fan eff
  const airFanPower_kW = activeFlow * ((ambientAir_Nm3h / 3600) * 180) / (1000 * 0.72);
  // Vacuum pump (0.20 -> 1.15 bara) + overhead moisture handling
  const vacRatio = Math.log(1.15 / vacP) / Math.log(1.15 / 0.2);
  const vacPumpPower_kW = activeFlow * co2Captured_tph * (specElec_kWhpt * 0.28) * Math.max(0.6, vacRatio);
  // CO2 compression (1.15 -> 85 bara pipeline OR 17 bara liquefaction)
  const co2CompPower_kW = activeFlow * co2Captured_tph * (isLiq ? 72 : 108);
  const co2CondPower_kW = activeFlow * co2Captured_tph * (isLiq ? 48 : 16);

  // Cooling duty: desorption overhead steam condensation + vacuum aftercooler + CO2 intercoolers
  const rawCool_MW = activeFlow * (thermalDuty_MW * 0.58 + (vacPumpPower_kW + co2CompPower_kW + co2CondPower_kW) / 1000 * 0.85);
  const coolingDuty_MW = isCWFail ? 0 : Math.max(0.02, rawCool_MW);
  const cwFlow_m3h = isCWFail ? 0 : (coolingDuty_MW * 3600) / (4.184 * basis.cwDeltaT_C);
  const cwMakeup_m3h = cwFlow_m3h * (0.0016 * basis.cwDeltaT_C) * 1.33;
  const cwPumpFanPower_kW = isCWFail ? 0 : coolingDuty_MW * 14.5 + ((cwFlow_m3h / 3600) * 1000 * 9.81 * 30) / (1000 * 0.78);

  const totalPower_MW =
    (airFanPower_kW + vacPumpPower_kW + co2CompPower_kW + co2CondPower_kW + cwPumpFanPower_kW) / 1000 +
    heatPumpPower_MW;

  const co2ExportP_bara = isLiq ? 15.5 : basis.pipelineExportP_bara;
  const co2ExportT_C = isLiq ? -28 : 38;
  const co2ExportPhase: FluidPhase = isLiq ? 'Liquid' : 'Dense-Phase';

  // Safety Relief (PSV-401 on CO2 compression/export train)
  const reliefDesignP = isLiq ? 22 : Math.max(95, basis.pipelineExportP_bara * 1.1);
  let psvReliefLoad_tph = 0;
  let psvActive = false;
  let psvRelievingP_bara = reliefDesignP * 1.1;

  if (isBlocked) {
    psvReliefLoad_tph = Math.max(0.5, nomTph * 1.15);
    psvActive = true;
  } else if (isCWFail) {
    psvReliefLoad_tph = Math.max(0.4, nomTph * 0.95);
    psvActive = true;
    psvRelievingP_bara = reliefDesignP * 1.08;
  } else if (isFire) {
    psvReliefLoad_tph = Math.max(0.6, 8.5 * Math.pow(nomTpd / 100, 0.7));
    psvActive = true;
    psvRelievingP_bara = reliefDesignP * 1.21;
  } else if (isVacTrip) {
    psvReliefLoad_tph = Math.max(0.2, nomTph * 0.35);
    psvActive = true;
  }

  const psvReqArea_cm2 = psvActive
    ? ((13160 * (psvReliefLoad_tph * 1000) * Math.sqrt((360 * 0.85) / 44.01)) / (356 * 0.975 * (psvRelievingP_bara * 100))) / 100
    : 0;

  return {
    caseId,
    lf,
    co2Captured_tph,
    co2Captured_tpd,
    ambientAir_Nm3h,
    ambientAir_tph,
    airCo2_wtPct,
    airH2o_wtPct,
    airOther_wtPct,
    waterHarvest_tph,
    desorbSteam_tph,
    sorbentInventory_t,
    contactorModules,
    thermalDuty_MW,
    heatPumpDuty_MW,
    heatPumpPower_MW,
    auxBoilerDuty_MW,
    auxSteam_tph,
    airFanPower_kW,
    vacPumpPower_kW,
    co2CompPower_kW,
    co2CondPower_kW,
    cwPumpFanPower_kW,
    totalPower_MW,
    coolingDuty_MW,
    cwFlow_m3h,
    cwMakeup_m3h,
    co2ExportP_bara,
    co2ExportT_C,
    co2ExportPhase,
    psvReliefLoad_tph,
    psvRelievingP_bara,
    psvReqArea_cm2,
    psvActive,
    vacTripped: isVacTrip,
    cwOnline: !isCWFail,
  };
}

export function solveDacTsaModel(
  basis: DesignBasis,
  activeCaseId: OperatingCaseId,
  overrides: Record<string, EquipmentParamOverride>,
  vendorSelections: Record<SubPackageId, string>,
  routeOverrides: Record<string, PipeRouteOverride> = {}
): SolvedPlantModel {
  const thermoByCase = {} as Record<OperatingCaseId, DacCaseThermo>;
  for (const c of DAC_TSA_CASES) {
    thermoByCase[c.id] = solveDacThermo(basis, c.id);
  }
  const tNom = thermoByCase.NOMINAL;
  const t120 = thermoByCase.TURNUP_120;
  const margin = 1 + basis.designMargin_pct / 100;
  const isLiq = basis.co2ExportMode === 'LIQUEFACTION_MINUS28C';
  const desorbT = basis.desorptionTemp_C ?? 95;
  const vacP = basis.desorptionVac_bara ?? 0.2;
  const hpOn = basis.dacHeatPumpEnabled ?? true;

  let maxPsvArea = 0;
  let maxPsvLoad = 0;
  let govSafety: OperatingCaseId = 'SAFETY_BLOCKED_OUTLET';
  for (const sid of ['SAFETY_BLOCKED_OUTLET', 'SAFETY_CW_FAILURE', 'SAFETY_FIRE', 'SAFETY_COMP_TRIP'] as OperatingCaseId[]) {
    if (thermoByCase[sid].psvReqArea_cm2 > maxPsvArea) {
      maxPsvArea = thermoByCase[sid].psvReqArea_cm2;
      maxPsvLoad = thermoByCase[sid].psvReliefLoad_tph;
      govSafety = sid;
    }
  }
  const psvOrifice = pickOrifice(Math.max(0.8, maxPsvArea * margin));

  const scale = Math.max(0.02, (basis.dacTarget_tpd ?? 100) / 100);
  const scalePow = Math.pow(scale, 0.55);

  const buildSnapshot = (cid: OperatingCaseId): SolvedCaseSnapshot => {
    const tc = thermoByCase[cid];
    const isCWFail = cid === 'SAFETY_CW_FAILURE';
    const isVacTrip = cid === 'SAFETY_COMP_TRIP';
    const isBlocked = cid === 'SAFETY_BLOCKED_OUTLET';

    const mkEq = (
      id: string,
      kind: EquipmentKind,
      cfg: {
        tag?: string;
        name?: string;
        dp: number;
        dt: number;
        op: number;
        ot: number;
        duty: number;
        pwr: number;
        capex: number;
        w: number;
        h: number;
        d: number;
        diam?: number;
        cells?: number;
        gov: OperatingCaseId;
        perf: Record<string, string>;
        checks: DesignCheck[];
        inst: string[];
      }
    ): EquipmentNode => {
      const base = DAC_NODE_SPECS[id];
      const ov = overrides[id] || {};
      const status: CheckSeverity = cfg.checks.some((c) => c.severity === 'critical')
        ? 'critical'
        : cfg.checks.some((c) => c.severity === 'warning')
        ? 'warning'
        : 'ok';
      return {
        id,
        tag: ov.customTag || cfg.tag || base.tag,
        name: cfg.name || base.name,
        kind,
        subPackage: ov.subPackage || base.subPackage,
        position: ov.position ? { ...ov.position } : { ...base.position },
        pfdPos: { ...base.pfdPos },
        material: ov.material || base.material,
        designPressure_bara: cfg.dp,
        designTemp_C: cfg.dt,
        operatingPressure_bara: cfg.op,
        operatingTemp_C: cfg.ot,
        duty_MW: round(cfg.duty, 2),
        power_kW: round(cfg.pwr, 1),
        capex_kUSD: round(cfg.capex, 0),
        geometry: {
          diameter_m: cfg.diam,
          height_m: cfg.h,
          length_m: cfg.w,
          width_m: cfg.d,
          cells: cfg.cells,
          boundingBox: { width: cfg.w, height: cfg.h, depth: cfg.d },
        },
        governingCase: cfg.gov,
        governingReason: `Sized on ${cfg.gov} with +${basis.designMargin_pct}% mechanical design margin.`,
        parameters: cfg.perf,
        formulas: [
          {
            name: 'TVSA Design Sizing',
            expression: `Q_120 × (1 + ${basis.designMargin_pct}% margin)`,
            result: cfg.duty > 0 ? `${round(cfg.duty, 2)} MWth` : `${round(cfg.pwr, 1)} kWe`,
            governingCase: cfg.gov,
          },
        ],
        checks: cfg.checks,
        hasBypassValve: ov.hasBypassValve ?? (kind === 'pump' || kind === 'compressor' || kind === 'exchanger'),
        hasControlLoop: ov.hasControlLoop ?? cfg.inst.length > 0,
        insulation: ov.insulation ?? cfg.dt > 80,
        instruments: cfg.inst,
        nozzleCount: kind === 'column' ? 5 : kind === 'exchanger' ? 4 : 2,
        status,
      };
    };

    const equipment: EquipmentNode[] = [
      mkEq('F-101', 'vessel', {
        dp: 1.5, dt: 60, op: 1.01, ot: basis.ambientTemp_C ?? 15, duty: 0, pwr: 0,
        capex: 340 * scalePow, w: 3.2, h: 4.5, d: 3.6, diam: 2.2, gov: 'TURNUP_120',
        perf: { 'Air Flow': `${Math.round(tc.ambientAir_Nm3h).toLocaleString()} Nm³/h`, 'ΔP': '45 Pa (PM2.5 Guard)' },
        checks: [{ id: 'f1', label: 'Filter Face Velocity', value: '2.1 m/s', limit: '≤ 2.8 m/s', severity: 'ok', caseId: cid, detail: 'Low-ΔP pleated intake prefilters' }],
        inst: ['PDI-101', 'TI-101', 'AT-101 (CO₂ ppm)'],
      }),
      mkEq('B-101', 'blower', {
        dp: 1.5, dt: 60, op: 1.015, ot: (basis.ambientTemp_C ?? 15) + 1, duty: 0, pwr: tc.airFanPower_kW,
        capex: 920 * scalePow, w: 3.5, h: 3.6, d: 3.6, diam: 2.4, gov: 'TURNUP_120',
        perf: { 'Fan Array Power': `${round(tc.airFanPower_kW, 1)} kWe`, 'Static Head': '180 Pa' },
        checks: [{ id: 'b1', label: 'Fan Turndown', value: `${Math.round(tc.lf * 100)}%`, limit: '≥ 40%', severity: 'ok', caseId: cid, detail: 'VFD axial fan banks' }],
        inst: ['ZI-101', 'PI-102', 'XI-101'],
      }),
      mkEq('A-101', 'column', {
        dp: 2.0, dt: 130, op: 1.01, ot: (basis.ambientTemp_C ?? 15) + 3, duty: 0, pwr: 0,
        capex: 4850 * Math.pow(scale, 0.72), w: 5.5, h: 6.8, d: 4.4, diam: round(Math.max(1.2, 3.6 * scalePow), 2), gov: 'NOMINAL',
        perf: { 'Mode': 'ADSORPTION', 'Modules': `${Math.ceil(tc.contactorModules / 3)} units`, 'Capture Eff': `${basis.dacCaptureFrac_pct ?? 60}%`, 'Sorbent Load': `${round(tc.sorbentInventory_t / 3, 1)} t` },
        checks: [{ id: 'a1', label: 'Bed ΔP', value: '180 Pa', limit: '≤ 250 Pa', severity: 'ok', caseId: cid, detail: 'Structured solid-amine monolith array' }],
        inst: ['AT-102 (CO₂ Out)', 'TI-102', 'PDI-102'],
      }),
      mkEq('A-102', 'column', {
        dp: 2.5, dt: 135, op: isVacTrip ? 1.0 : vacP, ot: isVacTrip ? 112 : desorbT, duty: tc.thermalDuty_MW, pwr: 0,
        capex: 4850 * Math.pow(scale, 0.72), w: 5.5, h: 6.8, d: 4.4, diam: round(Math.max(1.2, 3.6 * scalePow), 2), gov: 'TURNUP_120',
        perf: { 'Mode': 'DESORPTION (TVSA)', 'Regen T / P': `${desorbT} °C / ${vacP} bara`, 'Heat Duty': `${round(tc.thermalDuty_MW, 2)} MWth`, 'Working Cap': `${basis.sorbentWorkingCap_molkg ?? 1.2} mol/kg` },
        checks: [{
          id: 'a2', label: 'Sorbent Oxidation Limit', value: isVacTrip ? 'O₂ Ingress Trip!' : `${desorbT} °C @ ${vacP}b`,
          limit: '≤ 115 °C & O₂ < 0.5%', severity: isVacTrip ? 'critical' : desorbT > 110 ? 'warning' : 'ok',
          caseId: cid, detail: isVacTrip ? 'Vacuum loss triggered N₂ inert purge from V-601!' : 'Safe anoxic TVSA desorption window',
        }],
        inst: ['TIC-103', 'PIC-103', 'TAHH-103 (SIL-2)', 'AT-103 (O₂)'],
      }),
      mkEq('A-103', 'column', {
        dp: 2.0, dt: 130, op: 0.95, ot: 42, duty: tc.thermalDuty_MW * 0.25, pwr: 0,
        capex: 4850 * Math.pow(scale, 0.72), w: 5.5, h: 6.8, d: 4.4, diam: round(Math.max(1.2, 3.6 * scalePow), 2), gov: 'TURNUP_120',
        perf: { 'Mode': 'COOLING / HEAT RECOVERY', 'Cycle Time': `${basis.sorbentCycle_min ?? 60} min`, 'Total Sorbent': `${round(tc.sorbentInventory_t, 1)} t` },
        checks: [{ id: 'a3', label: 'Cycle Sync', value: `${basis.sorbentCycle_min ?? 60} min`, limit: '30–90 min', severity: 'ok', caseId: cid, detail: '3-bank continuous staggered TVSA' }],
        inst: ['TI-104', 'PI-104', 'XV-104'],
      }),
      mkEq('E-201', 'exchanger', {
        dp: 3.5, dt: 130, op: vacP, ot: isCWFail ? 88 : 35, duty: tc.thermalDuty_MW * 0.55, pwr: 0,
        capex: 680 * scalePow, w: 3.4, h: 2.4, d: 2.2, diam: 1.2, gov: 'TURNUP_120',
        perf: { 'Condensing Duty': `${round(tc.thermalDuty_MW * 0.55, 2)} MWth`, 'H₂O Harvest': `${round(tc.waterHarvest_tph, 2)} t/h` },
        checks: [{ id: 'e21', label: 'Condenser Outlet T', value: isCWFail ? '88 °C' : '35 °C', limit: '≤ 45 °C', severity: isCWFail ? 'critical' : 'ok', caseId: cid, detail: 'Condenses desorption steam & atmospheric moisture' }],
        inst: ['TIC-201', 'TI-201'],
      }),
      mkEq('V-201', 'vessel', {
        dp: 3.5, dt: 120, op: vacP, ot: isCWFail ? 85 : 35, duty: 0, pwr: 0,
        capex: 310 * scalePow, w: 2.2, h: 4.2, d: 2.2, diam: round(Math.max(0.8, 1.5 * scalePow), 2), gov: 'TURNUP_120',
        perf: { 'Water Knock-Out': `${round(tc.waterHarvest_tph, 2)} t/h`, 'Wet CO₂ Gas': `${round(tc.co2Captured_tph, 2)} t/h` },
        checks: [{ id: 'v21', label: 'Mist Carryover', value: 'OK', limit: '< 0.1 wt% H₂O', severity: 'ok', caseId: cid, detail: 'Mesh demister protects vacuum pump VP-201' }],
        inst: ['LIC-201', 'LAHH-201 (SIL-2)', 'PI-201'],
      }),
      mkEq('VP-201', 'compressor', {
        dp: 5.0, dt: 130, op: 1.15, ot: 72, duty: 0, pwr: tc.vacPumpPower_kW,
        capex: 1650 * scalePow, w: 3.8, h: 2.6, d: 2.8, diam: 1.6, gov: 'TURNUP_120',
        perf: { 'Suction / Disch': `${vacP} → 1.15 bara`, 'Shaft Power': `${round(tc.vacPumpPower_kW, 1)} kWe` },
        checks: [{ id: 'vp1', label: 'Vacuum Integrity', value: isVacTrip ? 'TRIPPED' : `${vacP} bara`, limit: '≤ 0.35 bara', severity: isVacTrip ? 'critical' : 'ok', caseId: cid, detail: 'Oil-free dry screw vacuum skid' }],
        inst: ['PIC-202', 'TI-202', 'VI-201'],
      }),
      mkEq('E-202', 'exchanger', {
        dp: 5.0, dt: 130, op: 1.12, ot: isCWFail ? 72 : 38, duty: (tc.vacPumpPower_kW / 1000) * 0.75, pwr: 0,
        capex: 240 * scalePow, w: 2.8, h: 1.8, d: 1.8, diam: 0.9, gov: 'TURNUP_120',
        perf: { 'Aftercooler Duty': `${round((tc.vacPumpPower_kW / 1000) * 0.75, 2)} MWth`, 'CO₂ Out T': isCWFail ? '72 °C' : '38 °C' },
        checks: [{ id: 'e22', label: 'CO₂ Comp Suction T', value: isCWFail ? '72 °C' : '38 °C', limit: '≤ 45 °C', severity: isCWFail ? 'warning' : 'ok', caseId: cid, detail: 'Cools raw CO₂ upstream of K-401' }],
        inst: ['TI-203'],
      }),
      mkEq('HP-301', 'heatpump', {
        dp: 12.0, dt: 145, op: 1.4, ot: 105, duty: tc.heatPumpDuty_MW, pwr: tc.heatPumpPower_MW * 1000,
        capex: hpOn ? 2450 * scalePow : 150, w: 5.2, h: 3.4, d: 3.2, diam: 1.8, gov: 'TURNUP_120',
        perf: { 'Status': hpOn ? 'ONLINE (Electrified)' : 'BYPASSED', 'Heat Output': `${round(tc.heatPumpDuty_MW, 2)} MWth`, 'Power': `${round(tc.heatPumpPower_MW, 2)} MWe` },
        checks: [{ id: 'hp1', label: 'Heat Pump Lift', value: hpOn ? '35°C → 105°C' : 'OFF', limit: 'ΔT ≤ 75 K', severity: 'ok', caseId: cid, detail: 'Upgrades condenser waste heat for 95°C desorption' }],
        inst: ['TIC-301', 'PI-301', 'JI-301'],
      }),
      mkEq('BLR-301', 'boiler', {
        dp: 6.0, dt: 165, op: 2.5, ot: 127, duty: tc.auxBoilerDuty_MW, pwr: 0,
        capex: 620 * scalePow, w: 4.0, h: 3.5, d: 2.8, diam: 1.8, gov: 'TURNUP_120',
        perf: { 'Trim Duty': `${round(tc.auxBoilerDuty_MW, 2)} MWth`, 'Steam Flow': `${round(tc.auxSteam_tph, 2)} t/h` },
        checks: [{ id: 'blr1', label: 'Thermal Backup', value: `${round(tc.auxBoilerDuty_MW, 2)} MW`, limit: '100% Trim Capable', severity: 'ok', caseId: cid, detail: 'Provides startup & trim LP steam' }],
        inst: ['PIC-302', 'FIC-302', 'LALL-302'],
      }),
      mkEq('TK-301', 'tank', {
        dp: 3.0, dt: 120, op: 1.8, ot: 102, duty: 0, pwr: 0,
        capex: 380 * scalePow, w: 3.4, h: 5.2, d: 3.4, diam: 3.2, gov: 'NOMINAL',
        perf: { 'TES Holdup': '2.0 hr cyclic buffer', 'Temp': '102 °C Hot Water/Steam' },
        checks: [{ id: 'tk3', label: 'Cyclic Peak Shaving', value: '2.0 hr', limit: '≥ 1.0 hr', severity: 'ok', caseId: cid, detail: 'Dampens batch TVSA thermal swings' }],
        inst: ['LT-301', 'TI-303'],
      }),
      mkEq('E-301', 'reboiler', {
        dp: 6.0, dt: 145, op: 2.0, ot: desorbT + 8, duty: tc.thermalDuty_MW, pwr: 0,
        capex: 520 * scalePow, w: 3.6, h: 2.2, d: 2.2, diam: 1.3, gov: 'TURNUP_120',
        perf: { 'Desorption Heat': `${round(tc.thermalDuty_MW, 2)} MWth`, 'Supply T': `${desorbT + 8} °C` },
        checks: [{ id: 'e31', label: 'Manifold Approach ΔT', value: '8 °C', limit: '≥ 5 °C', severity: 'ok', caseId: cid, detail: 'Distributes desorption heat to TVSA bank' }],
        inst: ['TIC-304', 'FI-304'],
      }),
      mkEq('K-401', 'compressor', {
        dp: isLiq ? 24 : 98, dt: 155, op: isLiq ? 17 : 85, ot: 118, duty: 0, pwr: tc.co2CompPower_kW,
        capex: 1850 * scalePow, w: 4.2, h: 3.0, d: 3.0, diam: 1.6, gov: 'TURNUP_120',
        perf: { 'Discharge P': `${isLiq ? 17 : 85} bara`, 'Shaft Power': `${round(tc.co2CompPower_kW, 1)} kWe` },
        checks: [{ id: 'k41', label: 'Discharge Pressure', value: isBlocked ? 'BLOCKED!' : `${isLiq ? 17 : 85} bara`, limit: `≤ ${isLiq ? 22 : 95} bara`, severity: isBlocked ? 'critical' : 'ok', caseId: cid, detail: 'Integrally geared CO₂ compressor w/ intercoolers' }],
        inst: ['PIC-401', 'PAHH-401 (SIL-2)', 'ASV-401'],
      }),
      mkEq('D-401', 'dryer', {
        dp: isLiq ? 24 : 98, dt: 65, op: isLiq ? 16.5 : 84, ot: 38, duty: 0, pwr: 0,
        capex: 460 * scalePow, w: 2.2, h: 4.8, d: 2.2, diam: round(Math.max(0.6, 1.1 * scalePow), 2), gov: 'TURNUP_120',
        perf: { 'Outlet H₂O': '< 30 ppmv', 'Adsorbent': '3A Molecular Sieve' },
        checks: [{ id: 'd41', label: 'Moisture Dewpoint', value: '< -55 °C', limit: '< 30 ppmv H₂O', severity: 'ok', caseId: cid, detail: 'Prevents carbonic acid & hydrate formation' }],
        inst: ['AT-401 (H₂O)', 'PDI-401'],
      }),
      mkEq('U-401', isLiq ? 'chiller' : 'pump', {
        tag: isLiq ? 'E-405' : 'P-401',
        name: isLiq ? 'CO₂ Liquefaction Chiller (-28 °C)' : `Dense-Phase CO₂ Export Pump (${basis.pipelineExportP_bara}b)`,
        dp: isLiq ? 22 : Math.round(basis.pipelineExportP_bara * 1.15), dt: isLiq ? 50 : 75,
        op: tc.co2ExportP_bara, ot: tc.co2ExportT_C, duty: isLiq ? tc.co2CondPower_kW * 0.0022 : 0, pwr: tc.co2CondPower_kW,
        capex: (isLiq ? 980 : 540) * scalePow, w: 3.2, h: 2.4, d: 2.4, diam: 1.1, gov: 'TURNUP_120',
        perf: { 'Export State': `${tc.co2ExportP_bara} bara / ${tc.co2ExportT_C} °C`, 'Power': `${round(tc.co2CondPower_kW, 1)} kWe` },
        checks: [{ id: 'u41', label: 'Export Spec', value: `${tc.co2ExportP_bara}b / ${tc.co2ExportT_C}°C`, limit: 'On-Spec', severity: 'ok', caseId: cid, detail: isLiq ? 'Subcooled liquid CO₂ for truck/ship' : 'Dense-phase Class VI pipeline' }],
        inst: ['PIC-402', 'TI-402', 'TALL-402 (SIL-2)'],
      }),
      mkEq('V-402', isLiq ? 'bullet' : 'vessel', {
        dp: isLiq ? 22 : Math.round(basis.pipelineExportP_bara * 1.15), dt: 50,
        op: tc.co2ExportP_bara, ot: tc.co2ExportT_C, duty: 0, pwr: 0,
        capex: (isLiq ? 850 : 320) * scalePow, w: isLiq ? 6.5 : 2.4, h: 2.8, d: 2.6, diam: isLiq ? 2.4 : 1.2, gov: 'SAFETY_FIRE',
        perf: { 'Export CO₂': `${round(tc.co2Captured_tpd, 1)} TPD`, 'Purity': '99.8+ mol% CO₂' },
        checks: [{ id: 'v42', label: 'MDMT Envelope', value: `${tc.co2ExportT_C} °C`, limit: 'LTCS / SS316L', severity: 'ok', caseId: cid, detail: 'Protected against JT dry-ice embrittlement' }],
        inst: ['LT-402', 'PI-403', 'FT-402 (Custody)'],
      }),
      mkEq('PSV-401', 'psv', {
        dp: isLiq ? 22 : Math.round(basis.pipelineExportP_bara * 1.1), dt: 140,
        op: tc.psvRelievingP_bara, ot: 65, duty: 0, pwr: 0,
        capex: 55, w: 0.8, h: 1.4, d: 0.8, diam: 0.65, gov: govSafety,
        perf: { 'API 526 Orifice': psvOrifice.letter, 'Relief Load': `${round(tc.psvReliefLoad_tph, 2)} t/h` },
        checks: [{ id: 'psv4', label: 'Relief State', value: tc.psvActive ? `RELIEVING (${round(tc.psvReliefLoad_tph, 2)} t/h)` : 'Seated', limit: `Orifice ${psvOrifice.letter}`, severity: tc.psvActive ? 'critical' : 'ok', caseId: cid, detail: 'Safe elevated CO₂ atmospheric vent' }],
        inst: ['ZS-401', 'PI-404'],
      }),
      mkEq('CT-501', 'coolingtower', {
        dp: 1.5, dt: 55, op: 1.01, ot: basis.cwSupplyTemp_C, duty: tc.coolingDuty_MW, pwr: tc.coolingDuty_MW * 14.5,
        capex: 560 * scalePow, w: 6.5, h: 5.5, d: 4.5, cells: Math.max(1, Math.ceil((t120.coolingDuty_MW * margin) / 7.5)), gov: 'TURNUP_120',
        perf: { 'Heat Rejection': `${round(tc.coolingDuty_MW, 2)} MWth`, 'CW Circ': `${Math.round(tc.cwFlow_m3h)} m³/h` },
        checks: [{ id: 'ct5', label: 'CW Availability', value: isCWFail ? 'OFFLINE' : 'ONLINE', limit: '100% Supply', severity: isCWFail ? 'critical' : 'ok', caseId: cid, detail: 'Can use water harvested in TK-601 as make-up!' }],
        inst: ['TI-501', 'LT-501', 'AT-501'],
      }),
      mkEq('P-501', 'pump', {
        dp: 6.5, dt: 55, op: isCWFail ? 1.0 : 4.2, ot: basis.cwSupplyTemp_C, duty: 0, pwr: Math.max(0, tc.cwPumpFanPower_kW - tc.coolingDuty_MW * 14.5),
        capex: 145 * scalePow, w: 2.2, h: 1.5, d: 1.6, diam: 0.9, gov: 'TURNUP_120',
        perf: { 'CW Flow': `${Math.round(tc.cwFlow_m3h)} m³/h`, 'Head': '30 m' },
        checks: [{ id: 'p51', label: 'Header Pressure', value: isCWFail ? '1.0 bara' : '4.2 bara', limit: '≥ 2.5 bara', severity: isCWFail ? 'critical' : 'ok', caseId: cid, detail: '2×100% spared CW pumps' }],
        inst: ['PI-501', 'PALL-501 (SIL-1)'],
      }),
      mkEq('TK-601', 'tank', {
        dp: 1.5, dt: 60, op: 1.05, ot: 35, duty: 0, pwr: 0,
        capex: 220 * scalePow, w: 3.4, h: 4.8, d: 3.4, diam: 3.2, gov: 'TURNUP_120',
        perf: { 'Water Harvested': `${round(tc.waterHarvest_tph, 2)} t/h (${round(tc.waterHarvest_tph * 24, 1)} m³/d)`, 'Net Water Balance': 'NET WATER PRODUCER' },
        checks: [{ id: 'tk6', label: 'Water Quality', value: 'Distilled-grade', limit: 'CW Make-up / Export', severity: 'ok', caseId: cid, detail: 'Condensed atmospheric moisture offsets CT make-up' }],
        inst: ['LT-601', 'AT-601 (pH/Cond)'],
      }),
      mkEq('V-601', 'vessel', {
        dp: 12.0, dt: 50, op: 8.5, ot: 25, duty: 0, pwr: 12 * scalePow,
        capex: 210 * scalePow, w: 2.0, h: 3.8, d: 2.0, diam: 1.4, gov: 'SAFETY_COMP_TRIP',
        perf: { 'N₂ Purge': isVacTrip ? 'ACTIVE PURGE' : 'Standby (99.9% N₂)', 'Role': 'Sorbent Oxidation Guard' },
        checks: [{ id: 'v61', label: 'Inerting Readiness', value: isVacTrip ? 'DISCHARGING' : 'Pressurized 8.5b', limit: '≥ 7.0 bara', severity: isVacTrip ? 'warning' : 'ok', caseId: cid, detail: 'Protects amine sorbent from hot O₂ degradation' }],
        inst: ['PI-601', 'XV-601'],
      }),
      mkEq('SWG-601', 'substation', {
        dp: 1.0, dt: 45, op: 1.0, ot: 25, duty: 0, pwr: tc.totalPower_MW * 1000,
        capex: 680 * scalePow, w: 5.5, h: 3.6, d: 3.4, gov: 'TURNUP_120',
        perf: { 'Total Plant Load': `${round(tc.totalPower_MW, 2)} MWe`, 'Heat Pump Share': `${round(tc.heatPumpPower_MW, 2)} MWe` },
        checks: [{ id: 'swg6', label: 'Transformer Loading', value: `${round(tc.totalPower_MW, 2)} MWe`, limit: '125% Peak Rated', severity: 'ok', caseId: cid, detail: 'Renewable PPA 13.8/34.5 kV switchgear' }],
        inst: ['JI-601', 'EI-601'],
      }),
    ];

    const eqMap = Object.fromEntries(equipment.map((e) => [e.id, e]));

    const mkStream = (cfg: {
      id: string; code: string; name: string; fromId: string; toId: string;
      phase: FluidPhase; spec: string; mass: number; rho: number; dMass: number;
      vTarg: number; vMax: number; temp: number; pres: number;
      co2: number; h2o: number; n2: number; mw: number;
      active?: boolean; relief?: boolean; cv?: string; insul?: number; parallelRuns?: number;
    }): StreamEdge => {
      const a = eqMap[cfg.fromId];
      const b = eqMap[cfg.toId];
      const rov = routeOverrides[cfg.id];
      const { waypoints, length_m, elbowCount, hasExpansionLoop } = buildPipeWaypoints(
        cfg.id, a, b, cfg.relief ?? false, rov
      );
      const runs = Math.max(1, cfg.parallelRuns ?? 1);
      const dVolPerRun = Math.max(0.002, ((cfg.dMass / runs) * 1000) / Math.max(0.2, cfg.rho) / 3600);
      const nps = selectNPS(Math.sqrt((4 * (dVolPerRun * margin)) / (Math.PI * cfg.vTarg)), cfg.phase === 'Gas' && cfg.mass > 100 ? 12 : 2);
      const id_m = nps * 0.0254 * 0.94;
      const vol_m3h = cfg.rho > 0 ? (cfg.mass * 1000) / cfg.rho : 0;
      const vel = round(((vol_m3h / runs) / 3600) / ((Math.PI * id_m * id_m) / 4), 2);
      const dp = round((0.018 * (length_m / id_m) * (0.5 * cfg.rho * vel * vel) * (1 + elbowCount * 0.08)) / 1e5, 3);
      const supports = buildPipeSupports(cfg.id, waypoints, nps, cfg.temp, rov);
      const stress = evaluatePipeStress({
        streamId: cfg.id, pipeSpec: cfg.spec, nps, temp_C: cfg.temp, pressure_bara: cfg.pres,
        length_m, waypoints, supports, hasExpansionLoop,
      });
      const insul = rov?.insulation_mm ?? cfg.insul ?? (cfg.temp > 85 ? 50 : 0);
      const activeInCase = cfg.active ?? true;
      let status: CheckSeverity = 'ok';
      if ((cfg.relief && activeInCase) || vel > cfg.vMax * 1.15 || stress.status === 'critical') status = 'critical';
      else if (vel > cfg.vMax || stress.status === 'warning') status = 'warning';

      return {
        id: cfg.id,
        lineNumber: runs > 1 ? `300-${cfg.code}-${runs}x${nps}"-${cfg.spec}` : `300-${cfg.code}-${nps}"-${cfg.spec}`,
        name: cfg.name,
        fromId: cfg.fromId,
        toId: cfg.toId,
        phase: cfg.phase,
        pipeSpec: cfg.spec,
        nominalSize_in: nps,
        nominalDN: npsToDN(nps),
        insulation_mm: insul,
        massFlow_tph: round(cfg.mass, 2),
        volFlow_m3h: round(vol_m3h, 0),
        temp_C: round(cfg.temp, 1),
        pressure_bara: round(cfg.pres, 2),
        velocity_ms: vel,
        pressureDrop_bar: dp,
        length_m,
        elbowCount,
        waypoints,
        supports,
        hasExpansionLoop,
        stress,
        co2_wtPct: cfg.co2 > 0 && cfg.co2 < 1 ? round(cfg.co2, 4) : round(cfg.co2, 1),
        h2o_wtPct: cfg.h2o > 0 && cfg.h2o < 2 ? round(cfg.h2o, 3) : round(cfg.h2o, 1),
        amine_wtPct: 0,
        other_wtPct: round(cfg.n2, 2),
        enthalpy_MW: round(cfg.mw, 2),
        isTiePoint: a.subPackage !== b.subPackage,
        isReliefLine: cfg.relief,
        activeInCase,
        status,
        controlValveTag: cfg.cv,
      };
    };

    // Max single duct/pipe size is 600" (15.24 m eq. dia); only split into parallel 600" ducts if required dia > 600"
    const maxSingleAirArea_m2 = (Math.PI * Math.pow(600 * 0.0254 * 0.94, 2)) / 4;
    const reqAirVol120_m3s = ((t120.ambientAir_tph * 1000) / 1.22 / 3600) * margin;
    const airDuctCount = Math.max(1, Math.ceil(reqAirVol120_m3s / (maxSingleAirArea_m2 * 22)));

    const streams: StreamEdge[] = [
      mkStream({ id: 'S-01', code: 'AIR', name: airDuctCount > 1 ? `Ambient Air Intake Duct (${airDuctCount}× Parallel, ${basis.ambientCO2_ppm ?? 450} ppmv, ${basis.ambientRH_pct ?? 75}% RH)` : `Ambient Air Intake Duct (${basis.ambientCO2_ppm ?? 450} ppmv, ${basis.ambientRH_pct ?? 75}% RH)`, fromId: 'F-101', toId: 'B-101', phase: 'Gas', spec: 'CS150', mass: tc.ambientAir_tph, rho: 1.22, dMass: t120.ambientAir_tph, vTarg: 18, vMax: 26, temp: basis.ambientTemp_C ?? 15, pres: 1.013, co2: tc.airCo2_wtPct, h2o: tc.airH2o_wtPct, n2: tc.airOther_wtPct, mw: 0, parallelRuns: airDuctCount }),
      mkStream({ id: 'S-02', code: 'AIR', name: airDuctCount > 1 ? `Fan Discharge Air Duct (${airDuctCount}× Parallel) to TVSA Bank A` : 'Fan Discharge Air Duct to TVSA Bank A', fromId: 'B-101', toId: 'A-101', phase: 'Gas', spec: 'CS150', mass: tc.ambientAir_tph, rho: 1.22, dMass: t120.ambientAir_tph, vTarg: 18, vMax: 26, temp: (basis.ambientTemp_C ?? 15) + 1, pres: 1.015, co2: tc.airCo2_wtPct, h2o: tc.airH2o_wtPct, n2: tc.airOther_wtPct, mw: tc.airFanPower_kW / 1000, parallelRuns: airDuctCount }),
      mkStream({ id: 'S-03', code: 'CYC', name: 'Loaded Sorbent Bank Switch (A → B)', fromId: 'A-101', toId: 'A-102', phase: 'Gas', spec: 'SS316L-150', mass: tc.co2Captured_tph + tc.waterHarvest_tph, rho: 1.5, dMass: t120.co2Captured_tph + t120.waterHarvest_tph, vTarg: 14, vMax: 22, temp: 22, pres: 1.01, co2: 40, h2o: 58, n2: 2, mw: 0.1 }),
      mkStream({ id: 'S-04', code: 'CYC', name: 'Regenerated Sorbent Cooling (B → C)', fromId: 'A-102', toId: 'A-103', phase: 'Gas', spec: 'SS316L-150', mass: tc.desorbSteam_tph * 0.2, rho: 0.8, dMass: t120.desorbSteam_tph * 0.2, vTarg: 18, vMax: 26, temp: desorbT, pres: 0.5, co2: 5, h2o: 95, n2: 0, mw: tc.thermalDuty_MW * 0.15 }),
      mkStream({ id: 'S-05', code: 'DES', name: 'Vacuum Desorption Wet CO₂ (0.20 bara)', fromId: 'A-102', toId: 'E-201', phase: 'Gas', spec: 'SS316L-150', mass: tc.co2Captured_tph + tc.waterHarvest_tph, rho: 0.28, dMass: t120.co2Captured_tph + t120.waterHarvest_tph, vTarg: 24, vMax: 34, temp: desorbT, pres: vacP, co2: 40, h2o: 59, n2: 1, mw: tc.thermalDuty_MW * 0.65, active: !isVacTrip, insul: 50 }),
      mkStream({ id: 'S-06', code: 'DES', name: 'Condensed Two-Phase CO₂/H₂O to KO Drum', fromId: 'E-201', toId: 'V-201', phase: 'Two-Phase', spec: 'SS316L-150', mass: tc.co2Captured_tph + tc.waterHarvest_tph, rho: 8.5, dMass: t120.co2Captured_tph + t120.waterHarvest_tph, vTarg: 12, vMax: 18, temp: isCWFail ? 85 : 35, pres: vacP, co2: 40, h2o: 59, n2: 1, mw: 0.3, active: !isVacTrip }),
      mkStream({ id: 'S-07', code: 'CO2', name: 'Saturated CO₂ Gas to Vacuum Pump VP-201', fromId: 'V-201', toId: 'VP-201', phase: 'Gas', spec: 'SS316L-150', mass: tc.co2Captured_tph * 1.04, rho: 0.34, dMass: t120.co2Captured_tph * 1.04, vTarg: 22, vMax: 30, temp: isCWFail ? 85 : 35, pres: vacP, co2: 95, h2o: 4, n2: 1, mw: 0.2, active: !isVacTrip, cv: 'PIC-202' }),
      mkStream({ id: 'S-08', code: 'H2O', name: 'Harvested Atmospheric Water to TK-601', fromId: 'V-201', toId: 'TK-601', phase: 'Liquid', spec: 'SS304L-150', mass: tc.waterHarvest_tph, rho: 994, dMass: Math.max(0.5, t120.waterHarvest_tph), vTarg: 1.5, vMax: 2.5, temp: 35, pres: 1.5, co2: 0.1, h2o: 99.9, n2: 0, mw: 0.05, cv: 'LCV-201' }),
      mkStream({ id: 'S-09', code: 'CO2', name: 'Vacuum Discharge CO₂ to Aftercooler', fromId: 'VP-201', toId: 'E-202', phase: 'Gas', spec: 'SS316L-150', mass: tc.co2Captured_tph * 1.04, rho: 1.85, dMass: t120.co2Captured_tph * 1.04, vTarg: 18, vMax: 26, temp: 72, pres: 1.15, co2: 95, h2o: 4, n2: 1, mw: tc.vacPumpPower_kW / 1000, active: !isVacTrip }),
      mkStream({ id: 'S-10', code: 'CO2', name: 'Cooled Raw CO₂ to Compressor K-401', fromId: 'E-202', toId: 'K-401', phase: 'Gas', spec: 'SS316L-150', mass: tc.co2Captured_tph * 1.02, rho: 1.98, dMass: t120.co2Captured_tph * 1.02, vTarg: 18, vMax: 26, temp: isCWFail ? 72 : 38, pres: 1.12, co2: 97, h2o: 2, n2: 1, mw: 0.2, active: !isVacTrip }),
      mkStream({ id: 'S-11', code: 'CO2', name: isLiq ? 'Compressed CO₂ (17b) to Dryer D-401' : 'Compressed CO₂ (85b) to Dryer D-401', fromId: 'K-401', toId: 'D-401', phase: isLiq ? 'Gas' : 'Dense-Phase', spec: isLiq ? 'SS316L-300' : 'SS316L-600', mass: tc.co2Captured_tph * 1.01, rho: isLiq ? 36 : 580, dMass: t120.co2Captured_tph * 1.01, vTarg: isLiq ? 14 : 2.2, vMax: isLiq ? 22 : 3.5, temp: 38, pres: isLiq ? 17 : 85, co2: 98.5, h2o: 0.5, n2: 1, mw: tc.co2CompPower_kW / 1000, active: !isVacTrip && !isBlocked }),
      mkStream({ id: 'S-12', code: 'CO2', name: isLiq ? 'Dry CO₂ to Liquefier E-405' : 'Dry CO₂ to Dense-Phase Pump P-401', fromId: 'D-401', toId: 'U-401', phase: isLiq ? 'Gas' : 'Dense-Phase', spec: isLiq ? 'SS316L-300' : 'SS316L-600', mass: tc.co2Captured_tph, rho: isLiq ? 35 : 590, dMass: t120.co2Captured_tph, vTarg: isLiq ? 14 : 2.2, vMax: isLiq ? 22 : 3.5, temp: 38, pres: isLiq ? 16.5 : 84, co2: 99.8, h2o: 0.0, n2: 0.2, mw: 0.2, active: !isVacTrip && !isBlocked }),
      mkStream({ id: 'S-13', code: 'CO2', name: isLiq ? 'Liquid CO₂ (-28°C / 15.5b) to Bullets' : `Dense-Phase CO₂ (${basis.pipelineExportP_bara}b) Export`, fromId: 'U-401', toId: 'V-402', phase: tc.co2ExportPhase, spec: isLiq ? 'LTCS-300' : 'SS316L-900', mass: tc.co2Captured_tph, rho: isLiq ? 1065 : 815, dMass: t120.co2Captured_tph, vTarg: 2.0, vMax: 3.2, temp: tc.co2ExportT_C, pres: tc.co2ExportP_bara, co2: 99.8, h2o: 0.0, n2: 0.2, mw: 0.2, active: !isVacTrip && !isBlocked, cv: 'ESDV-402', insul: isLiq ? 75 : 0 }),
      mkStream({ id: 'S-14', code: 'RV', name: 'CO₂ Compression Relief to PSV-401', fromId: 'K-401', toId: 'PSV-401', phase: 'Gas', spec: 'SS316L-600', mass: tc.psvReliefLoad_tph, rho: 45, dMass: Math.max(1, maxPsvLoad), vTarg: 30, vMax: 55, temp: 65, pres: tc.psvRelievingP_bara, co2: 99, h2o: 0.5, n2: 0.5, mw: 0.5, relief: true, active: tc.psvActive }),
      mkStream({ id: 'S-15', code: 'STM', name: 'Heat Pump Upgraded 105°C Steam to TES', fromId: 'HP-301', toId: 'TK-301', phase: 'Steam', spec: 'CS150', mass: (tc.heatPumpDuty_MW * 3600) / 2250, rho: 0.85, dMass: Math.max(1, (t120.heatPumpDuty_MW * 3600) / 2250), vTarg: 26, vMax: 36, temp: 105, pres: 1.25, co2: 0, h2o: 100, n2: 0, mw: tc.heatPumpDuty_MW, active: hpOn && !isCWFail, insul: 50 }),
      mkStream({ id: 'S-16', code: 'STM', name: 'Auxiliary Trim Boiler LP Steam to TES', fromId: 'BLR-301', toId: 'TK-301', phase: 'Steam', spec: 'CS150', mass: tc.auxSteam_tph, rho: 1.4, dMass: Math.max(1, t120.auxSteam_tph), vTarg: 24, vMax: 34, temp: 127, pres: 2.5, co2: 0, h2o: 100, n2: 0, mw: tc.auxBoilerDuty_MW, active: tc.auxBoilerDuty_MW > 0.05, insul: 50 }),
      mkStream({ id: 'S-17', code: 'HTF', name: 'TES Hot Thermal Supply to Manifold E-301', fromId: 'TK-301', toId: 'E-301', phase: 'Steam', spec: 'CS150', mass: tc.desorbSteam_tph, rho: 1.1, dMass: Math.max(1, t120.desorbSteam_tph), vTarg: 24, vMax: 34, temp: 103, pres: 1.8, co2: 0, h2o: 100, n2: 0, mw: tc.thermalDuty_MW, cv: 'TCV-301', insul: 50 }),
      mkStream({ id: 'S-18', code: 'HTF', name: '95°C Desorption Heating to TVSA Bank B', fromId: 'E-301', toId: 'A-102', phase: 'Steam', spec: 'SS316L-150', mass: tc.desorbSteam_tph, rho: 1.1, dMass: Math.max(1, t120.desorbSteam_tph), vTarg: 24, vMax: 34, temp: desorbT + 8, pres: 1.6, co2: 0, h2o: 100, n2: 0, mw: tc.thermalDuty_MW, insul: 50 }),
      mkStream({ id: 'S-19', code: 'WHR', name: 'Condenser Waste Heat to Heat Pump HP-301', fromId: 'E-201', toId: 'HP-301', phase: 'Utility', spec: 'CS150', mass: tc.cwFlow_m3h * 0.45, rho: 992, dMass: Math.max(10, t120.cwFlow_m3h * 0.45), vTarg: 2.2, vMax: 3.0, temp: 45, pres: 3.0, co2: 0, h2o: 100, n2: 0, mw: tc.heatPumpDuty_MW * 0.65, active: hpOn && !isCWFail }),
      mkStream({ id: 'S-20', code: 'CWS', name: 'Cooling Water Supply Header to Condensers', fromId: 'P-501', toId: 'E-201', phase: 'Utility', spec: 'CS150-LINED', mass: tc.cwFlow_m3h, rho: 996, dMass: Math.max(20, t120.cwFlow_m3h), vTarg: 2.4, vMax: 3.2, temp: basis.cwSupplyTemp_C, pres: isCWFail ? 1.0 : 4.2, co2: 0, h2o: 100, n2: 0, mw: tc.coolingDuty_MW, active: !isCWFail }),
      mkStream({ id: 'S-21', code: 'CWR', name: 'Cooling Water Return from E-202 to CT-501', fromId: 'E-202', toId: 'CT-501', phase: 'Utility', spec: 'CS150-LINED', mass: tc.cwFlow_m3h, rho: 993, dMass: Math.max(20, t120.cwFlow_m3h), vTarg: 2.4, vMax: 3.2, temp: basis.cwSupplyTemp_C + basis.cwDeltaT_C, pres: isCWFail ? 1.0 : 2.1, co2: 0, h2o: 100, n2: 0, mw: tc.coolingDuty_MW, active: !isCWFail }),
      mkStream({ id: 'S-22', code: 'N2', name: 'N₂ Oxidation Protection Purge to Bank B', fromId: 'V-601', toId: 'A-102', phase: 'Gas', spec: 'CS150', mass: isVacTrip ? Math.max(0.5, tc.sorbentInventory_t * 0.05) : 0.05, rho: 9.2, dMass: Math.max(0.5, tNom.sorbentInventory_t * 0.05), vTarg: 18, vMax: 28, temp: 25, pres: 8.0, co2: 0, h2o: 0, n2: 100, mw: 0, cv: 'XV-601', active: true }),
    ];

    const clashes = detectPlantClashes(equipment, streams);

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
          id: tpId,
          streamId: s.id,
          lineNumber: s.lineNumber,
          fluid: s.name,
          fromPackage: fa.subPackage,
          toPackage: fb.subPackage,
          fromTag: fa.tag,
          toTag: fb.tag,
          nominalSize_in: s.nominalSize_in,
          flangeRating: s.pipeSpec.includes('900') ? 'ASME 900# RF' : s.pipeSpec.includes('600') ? 'ASME 600# RF' : s.pipeSpec.includes('300') ? 'ASME 300# RF' : 'ASME 150# RF',
          nominalFlow_tph: s.massFlow_tph,
          maxFlow_tph: round(s.massFlow_tph * 1.25, 2),
          designPressure_bara: Math.max(fa.designPressure_bara, fb.designPressure_bara),
          designTemp_C: Math.max(fa.designTemp_C, fb.designTemp_C),
          coord3D: s.waypoints[Math.floor(s.waypoints.length / 2)] ?? { x: 0, y: 3.2, z: 0 },
        });
      }
    }

    const packages: SubPackageSummary[] = DAC_TSA_PACKAGE_LIST.map((pid) => {
      const meta = DAC_TSA_PACKAGE_META[pid];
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
        id: pid,
        name: meta.name,
        shortName: meta.shortName,
        color: meta.color,
        vendorCategory: meta.vendorCategory,
        selectedVendor: vendorSelections[pid] || meta.defaultVendor,
        vendorOptions: meta.vendorOptions,
        scopeDescription: meta.scopeDescription,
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
    // Modular factory-built DAC Lang factor ~2.55 (NETL 2022 Solid-Sorbent DAC)
    const totalCapex_MUSD = round((pec_kUSD * 2.55) / 1000, 2);
    const allChecks = equipment.flatMap((e) => e.checks);

    const kpis: PlantKPIs = {
      co2Captured_tph: tc.co2Captured_tph < 0.1 ? round(tc.co2Captured_tph, 4) : round(tc.co2Captured_tph, 2),
      co2Captured_tpd: tc.co2Captured_tpd < 1 ? round(tc.co2Captured_tpd, 2) : round(tc.co2Captured_tpd, 1),
      captureEfficiency_pct: round(basis.dacCaptureFrac_pct ?? 60, 1),
      reboilerDuty_MW: round(tc.thermalDuty_MW, 2),
      lpSteamFlow_tph: round(tc.auxSteam_tph, 2),
      steamSavedByHP_pct: tc.thermalDuty_MW > 0 ? round((tc.heatPumpDuty_MW / tc.thermalDuty_MW) * 100, 1) : 0,
      heatPumpDuty_MW: round(tc.heatPumpDuty_MW, 2),
      coolingDuty_MW: round(tc.coolingDuty_MW, 2),
      cwCirculation_m3h: round(tc.cwFlow_m3h, 0),
      cwMakeup_m3h: round(tc.cwMakeup_m3h, 1),
      totalPower_MW: round(tc.totalPower_MW, 2),
      co2CondPower_MW: round((tc.co2CompPower_kW + tc.co2CondPower_kW) / 1000, 2),
      specificReboilerDuty_GJpt: round(basis.dacThermalEnergy_GJpt ?? 8.0, 2),
      totalCapex_MUSD,
      psvReliefLoad_tph: round(tc.psvReliefLoad_tph, 2),
      psvOrificeLetter: psvOrifice.letter,
      warningCount: allChecks.filter((c) => c.severity === 'warning').length + streams.filter((s) => s.status === 'warning').length,
      criticalCount: allChecks.filter((c) => c.severity === 'critical').length + streams.filter((s) => s.status === 'critical').length,
      hardClashCount: clashes.filter((c) => c.severity === 'hard').length,
      softClashCount: clashes.filter((c) => c.severity === 'soft').length,
      maxStressRatio: round(Math.max(...streams.map((s) => s.stress.governingRatio), 0), 2),
      overstressedLineCount: streams.filter((s) => s.stress.governingRatio > 1.0).length,
      primaryProductLabel: 'DAC CO₂ Removed',
      primaryProductValue: `${round(tc.co2Captured_tpd, 1)} TPD CO₂ (+${round(tc.waterHarvest_tph * 24, 0)} m³/d H₂O)`,
      secondaryMetricLabel: 'TVSA Contactor Array',
      secondaryMetricValue: `${tc.contactorModules} Modules · ${round(tc.sorbentInventory_t, 1)} t Sorbent`,
    };

    return { caseId: cid, equipment, streams, tiePoints, packages, clashes, kpis };
  };

  const allCases = {} as Record<OperatingCaseId, SolvedCaseSnapshot>;
  for (const c of DAC_TSA_CASES) allCases[c.id] = buildSnapshot(c.id);

  return {
    plantId: 'DAC_TSA',
    plantCode: 'DAC-TSA',
    plantTitle: 'Direct Air Capture — Solid-Sorbent TVSA Plant',
    feedLabel: `${Math.round(tNom.ambientAir_Nm3h / 1000).toLocaleString()}k Nm³/h Air (${basis.ambientCO2_ppm ?? 450} ppmv CO₂, ${basis.ambientTemp_C ?? 15} °C, ${basis.ambientRH_pct ?? 75}% RH)`,
    productLabel: `${allCases[activeCaseId].kpis.co2Captured_tpd} TPD CO₂ Removed`,
    caseDefinitions: DAC_TSA_CASES,
    basis,
    activeCaseId,
    active: allCases[activeCaseId],
    allCases,
  };
}
