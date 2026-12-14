/**
 * SuperChE Plant #4 — Nano-Cu (Copper Nanoparticle Synthesis via CuCl2·2H2O + NaBH4 Reduction)
 * Full coupled 3D CAD, 7-Case HMB, Piping Hydraulics/Stress/Clashes, Tie-Points & 6 Sub-Packages.
 *
 * Patent & Engineering Basis:
 *   - U.S. Patent 9,378,861 B2 (Zinn & Lu, Lockheed Martin Corp., Jun. 28, 2016):
 *     "Nanoparticle Composition and Methods of Making the Same" (CuCl2·2H2O + NaBH4 in anhydrous triglyme
 *     with bidentate N,N'-di-tert-butylethylenediamine + C7-C10 n-nonylamine dual surfactant, 30–50 °C
 *     rapid Cu-to-NaBH4 addition, -10 °C quench, hexane/toluene/DCHA/DI water sonication & centrifugation,
 *     1–5 nm monodisperse Cu NPs fusing at 100–200 °C, stored at -5 °C under Argon).
 *   - Kanninen et al. (2008), J. Colloid Interface Sci. 318, 88–95 (Ligand Oxidation Stability)
 *   - Magdassi et al. (2010), Materials 3, 4626–4638 (Conductive Copper Nanoparticle Inks)
 *   - Mott et al. (2007), Langmuir 23, 5740–5745 (Size-Controlled Copper Nanoparticles)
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

export const NANO_CU_CASES: CaseDefinition[] = [
  {
    id: 'NOMINAL',
    code: 'CASE-100',
    label: 'Nominal Operation (100% — 40 °C / 3 nm Cu NP)',
    shortLabel: 'Nominal 100%',
    category: 'normal',
    loadFactor: 1.0,
    description: 'Steady-state CuCl₂·2H₂O + NaBH₄ reduction at 40 °C in anhydrous triglyme (DBEDA + n-nonylamine), -10 °C quench & 92% solvent recycle.',
    color: '#10b981',
  },
  {
    id: 'TURNDOWN_50',
    code: 'CASE-050',
    label: 'Turndown / Specialty Batch (50%)',
    shortLabel: 'Turndown 50%',
    category: 'turndown',
    loadFactor: 0.5,
    description: '50% throughput specialty ink campaign; verifies R-201 mixing Reynolds number, centrifuge turndown & vacuum column weeping.',
    color: '#38bdf8',
  },
  {
    id: 'TURNUP_120',
    code: 'CASE-120',
    label: 'Peak Campaign / Rapid Addition (120%)',
    shortLabel: 'Turn-Up 120%',
    category: 'turnup',
    loadFactor: 1.2,
    description: 'Peak 120% production rate; governs R-201 exotherm cooling, -10 °C quench chiller CH-501, centrifuge capacity & H₂ vent scrubber.',
    color: '#f59e0b',
  },
  {
    id: 'SAFETY_BLOCKED_OUTLET',
    code: 'SAFE-H2',
    label: 'Safety: Reactor Vent Blocked / H₂ Overpressure',
    shortLabel: 'Safety: H₂ Overpress',
    category: 'safety',
    loadFactor: 1.0,
    description: 'Blocked H₂ off-gas header during CuCl₂/NaBH₄ reduction or accidental water ingress; PSV-201 relieves H₂/solvent vapor to V-501.',
    color: '#ef4444',
  },
  {
    id: 'SAFETY_CW_FAILURE',
    code: 'SAFE-CHILL',
    label: 'Safety: Brine Chiller / CW Loss (Runaway Growth)',
    shortLabel: 'Safety: Chiller Loss',
    category: 'safety',
    loadFactor: 1.0,
    description: 'Loss of CH-501 brine / CT-501 cooling; R-201 temperature climbs >50 °C causing particle agglomeration & solvent boil-up; TAHH-201 trips feed.',
    color: '#f97316',
  },
  {
    id: 'SAFETY_FIRE',
    code: 'SAFE-FIRE',
    label: 'Safety: External Solvent Pool Fire (API 521)',
    shortLabel: 'Safety: Solvent Fire',
    category: 'safety',
    loadFactor: 1.0,
    description: 'API 521 pool fire involving Hexane/Toluene solvent recovery (C-402 / TK-401); relieves flammable vapor at 121% MAWP to V-501.',
    color: '#dc2626',
  },
  {
    id: 'SAFETY_COMP_TRIP',
    code: 'SAFE-AR',
    label: 'Safety: Argon Loss / O₂ Ingress (Cu NP Oxidation)',
    shortLabel: 'Safety: Ar Loss',
    category: 'safety',
    loadFactor: 1.0,
    description: 'Loss of positive Argon blanket (V-601) or O₂ > 50 ppmv in R-201/TK-301; immediately halts CuCl₂ addition and activates backup Ar purge.',
    color: '#e11d48',
  },
];

export const NANO_CU_PACKAGE_META: Record<SubPackageId, SubPackageMeta> = {
  FEED_PREP: {
    id: 'FEED_PREP',
    name: 'Precursor & Reducing Solution Prep (ISBL)',
    shortName: 'Precursor Prep',
    color: '#0ea5e9',
    vendorCategory: 'Fine-Chemical Glass-Lined / Hastelloy Skid OEM',
    defaultVendor: 'De Dietrich / Pfaudler Hastelloy C-276 Prep Skid',
    vendorOptions: [
      'De Dietrich / Pfaudler Hastelloy C-276 Prep Skid',
      'Büchi Glas Uster Modular Fine-Chem Prep Train',
      'EKATO Jacketed Dissolution & Metering Skid',
    ],
    scopeDescription:
      'Argon-blanketed 45 °C dissolution vessels for CuCl₂·2H₂O + DBEDA/n-nonylamine in triglyme (V-101) and dry 2.0 M NaBH₄ solution (V-102), plus precision rapid-addition pumps (<5 min transfer).',
  },
  NANO_REACT: {
    id: 'NANO_REACT',
    name: 'Nano-Cu Reduction Reactor & -10 °C Quench Train',
    shortName: 'Reaction & Quench',
    color: '#f97316',
    vendorCategory: 'Specialty Reactor & Micro-Mixing OEM',
    defaultVendor: 'EKATO / Corning Precision Jacketed Reactor + Quench',
    vendorOptions: [
      'EKATO / Corning Precision Jacketed Reactor + Quench',
      'Chemtrix / Alfa Laval Continuous Flow Nano-Reactor',
      'Pfaudler Glass-Lined CSTR + Plate Quench Skid',
    ],
    scopeDescription:
      'Precision 30–50 °C reduction reactor (CuCl₂ added rapidly into NaBH₄ under Argon), -10 °C cryogenic quench heat exchanger (arresting Ostwald ripening at 1–5 nm), and aging surge vessel.',
  },
  PURIFY_WASH: {
    id: 'PURIFY_WASH',
    name: 'Ultrasonic Washing, Centrifugation & Cold Storage',
    shortName: 'Purify & Wash',
    color: '#ec4899',
    vendorCategory: 'Industrial Centrifuge & Sonication OEM',
    defaultVendor: 'GEA Westfalia Ex-Proof Centrifuge + Hielscher Sonication',
    vendorOptions: [
      'GEA Westfalia Ex-Proof Centrifuge + Hielscher Sonication',
      'Alfa Laval Disc-Stack ATEX Separator Train',
      'Flottweg Inertized Decanter + Cold Packaging Skid',
    ],
    scopeDescription:
      '3-stage inertized centrifugation & inline ultrasonic washing (Hexane/DCHA, Toluene/DCHA, DI water 3-phase quench extraction) and -5 °C Argon-blanketed Cu NP ink/powder freezer storage.',
  },
  SOLVENT_REC: {
    id: 'SOLVENT_REC',
    name: 'Closed-Loop Vacuum Solvent & Ligand Recovery',
    shortName: 'Solvent Recovery',
    color: '#8b5cf6',
    vendorCategory: 'Solvent Distillation & Dehydration OEM',
    defaultVendor: 'Sulzer Chemtech Vacuum Distillation + 4A Mol-Sieve',
    vendorOptions: [
      'Sulzer Chemtech Vacuum Distillation + 4A Mol-Sieve',
      'Koch-Glitsch Modular Solvent Recovery Skid',
      'VTA Wiped-Film Triglyme & Amine Recovery Unit',
    ],
    scopeDescription:
      '0.15 bara vacuum column recovering anhydrous triglyme/DBEDA/n-nonylamine (92%+), atmospheric column recovering hexane/toluene wash solvents (94%), and 4A molecular-sieve dehydration.',
  },
  CHILL_COOL: {
    id: 'CHILL_COOL',
    name: 'Cryo Brine Chiller (-20 °C), CW & H₂ Vent Oxidizer',
    shortName: 'Chiller & H₂ Vent',
    color: '#06b6d4',
    vendorCategory: 'Industrial Refrigeration & Thermal Oxidizer OEM',
    defaultVendor: 'Johnson Controls / Frick Brine Chiller + John Zink TOX',
    vendorOptions: [
      'Johnson Controls / Frick Brine Chiller + John Zink TOX',
      'Trane Low-Temp Glycol Skid + Anguil RTO',
      'Carrier Cascade Chiller + Wet Vent Scrubber',
    ],
    scopeDescription:
      'Low-temperature -20 °C brine chiller for -10 °C quench & -5 °C product freezer, closed-loop cooling tower for distillation condensers, and ATEX H₂/VOC vent scrubber & oxidizer.',
  },
  INERT_BOP: {
    id: 'INERT_BOP',
    name: '99.999% Argon Inerting & Class I Div 1 Substation',
    shortName: 'Argon & BoP',
    color: '#10b981',
    vendorCategory: 'Industrial Gases & Hazardous-Area E-House OEM',
    defaultVendor: 'Linde / Air Products UHP Argon + Eaton Ex-Proof E-House',
    vendorOptions: [
      'Linde / Air Products UHP Argon + Eaton Ex-Proof E-House',
      'Air Liquide Liquid Ar Bulk Skid + ABB Substation',
      'Messer UHP Inerting + Schneider Pressurized E-House',
    ],
    scopeDescription:
      'Ultra-high-purity 99.999% Argon blanketing/degassing header (preventing Cu NP oxidation <50 ppmv O₂) and pressurized Class I Div 1 / ATEX Zone 1 electrical substation.',
  },
};

export const NANO_CU_PACKAGE_LIST: SubPackageId[] = [
  'FEED_PREP',
  'NANO_REACT',
  'PURIFY_WASH',
  'SOLVENT_REC',
  'CHILL_COOL',
  'INERT_BOP',
];

export const NANO_CU_DEFAULT_VENDORS: Record<SubPackageId, string> = Object.fromEntries(
  NANO_CU_PACKAGE_LIST.map((id) => [id, NANO_CU_PACKAGE_META[id].defaultVendor])
);

export const NANO_CU_INITIAL_BRANCHES: EngineeringBranch[] = [
  {
    id: 'nanocu-opt-a',
    plantId: 'NANO_CU',
    name: 'nanocu-a-3nm-ink-100kgd',
    revCode: 'REV 0A',
    gate: 'IFR',
    description:
      '100 kg/d (33 t/yr) US 9,378,861 B2 Baseline — 40 °C CuCl₂/NaBH₄ reduction in triglyme (3.1 nm Cu NPs, ~118 °C fusion), -10 °C quench, 92% solvent recycle, -5 °C Organic Ink dispersion.',
    timestamp: '2026-12-13 21:00',
    basis: { ...DEFAULT_DESIGN_BASIS, nanoCuTarget_kgd: 100, nanoCuReactionTemp_C: 40, nanoCuProductMode: 'ORGANIC_INK' },
    overrides: {},
    routeOverrides: {},
    vendorSelections: { ...NANO_CU_DEFAULT_VENDORS },
  },
  {
    id: 'nanocu-opt-b',
    plantId: 'NANO_CU',
    name: 'nanocu-b-7nm-solder-powder-100kgd',
    revCode: 'REV 0B',
    gate: 'WIP',
    description:
      '100 kg/d Higher-Temp 48 °C Synthesis — Produces 6.5 nm Cu NPs (~158 °C lead-free solder fusion) isolated as Argon-sealed dry nanopowder.',
    timestamp: '2026-12-13 21:05',
    basis: { ...DEFAULT_DESIGN_BASIS, nanoCuTarget_kgd: 100, nanoCuReactionTemp_C: 48, nanoCuProductMode: 'DRY_POWDER' },
    overrides: {},
    routeOverrides: {},
    vendorSelections: { ...NANO_CU_DEFAULT_VENDORS },
  },
  {
    id: 'nanocu-opt-c',
    plantId: 'NANO_CU',
    name: 'nanocu-c-pilot-skid-10kgd',
    revCode: 'REV 0C',
    gate: 'WIP',
    description:
      '10 kg/d Modular Pilot Plant — Compact cleanroom/ATEX skid for electronics OEM qualification of 3 nm lead-free solder & inkjet Cu NPs.',
    timestamp: '2026-12-13 21:10',
    basis: { ...DEFAULT_DESIGN_BASIS, nanoCuTarget_kgd: 10, nanoCuReactionTemp_C: 40, nanoCuProductMode: 'ORGANIC_INK' },
    overrides: {},
    routeOverrides: {},
    vendorSelections: { ...NANO_CU_DEFAULT_VENDORS },
  },
];

interface NanoCuNodeSpec {
  id: string;
  tag: string;
  name: string;
  subPackage: SubPackageId;
  position: Vec3;
  pfdPos: { x: number; y: number };
  material: string;
}

const NANO_CU_NODE_SPECS: Record<string, NanoCuNodeSpec> = {
  'V-101': { id: 'V-101', tag: 'V-101', name: 'CuCl₂·2H₂O / Dual-Amine Dissolution Vessel', subPackage: 'FEED_PREP', position: { x: -22, y: 0, z: -7 }, pfdPos: { x: 80, y: 155 }, material: 'Hastelloy C-276' },
  'V-102': { id: 'V-102', tag: 'V-102', name: 'Dry 2.0 M NaBH₄ / Triglyme Prep Vessel', subPackage: 'FEED_PREP', position: { x: -22, y: 0, z: 2 }, pfdPos: { x: 80, y: 315 }, material: 'SS316L / PTFE' },
  'P-101': { id: 'P-101', tag: 'P-101', name: 'Heated Cu(II) Rapid-Addition Pump (<5 min)', subPackage: 'FEED_PREP', position: { x: -15, y: 0, z: -7 }, pfdPos: { x: 205, y: 155 }, material: 'Hastelloy C-276' },
  'P-102': { id: 'P-102', tag: 'P-102', name: 'Heated NaBH₄ Transfer Metering Pump', subPackage: 'FEED_PREP', position: { x: -15, y: 0, z: 2 }, pfdPos: { x: 205, y: 315 }, material: 'SS316L Mag-Drive' },

  'R-201': { id: 'R-201', tag: 'R-201', name: 'Jacketed Nano-Cu Reduction Reactor (40 °C)', subPackage: 'NANO_REACT', position: { x: -7, y: 0, z: -2 }, pfdPos: { x: 345, y: 235 }, material: 'Hastelloy C-276' },
  'E-201': { id: 'E-201', tag: 'E-201', name: 'Cryo Quench Heat Exchanger (40 → -10 °C)', subPackage: 'NANO_REACT', position: { x: -1, y: 0, z: -2 }, pfdPos: { x: 465, y: 235 }, material: 'SS316L Plate/Spiral' },
  'V-202': { id: 'V-202', tag: 'V-202', name: 'Quenched Cu NP Colloid Surge Tank (-10 °C)', subPackage: 'NANO_REACT', position: { x: 5, y: 0, z: -2 }, pfdPos: { x: 575, y: 235 }, material: 'SS316L Insulated' },
  'PSV-201': { id: 'PSV-201', tag: 'PSV-201', name: 'Reactor H₂ / Solvent Safety Relief Valve', subPackage: 'NANO_REACT', position: { x: -7, y: 7.5, z: -2 }, pfdPos: { x: 345, y: 120 }, material: 'Hastelloy C-276' },

  'CF-301': { id: 'CF-301', tag: 'CF-301', name: 'Stage-1 Triglyme Separation Centrifuge', subPackage: 'PURIFY_WASH', position: { x: 11, y: 0, z: -2 }, pfdPos: { x: 690, y: 235 }, material: 'Duplex SS / Ex-Proof' },
  'M-301': { id: 'M-301', tag: 'M-301', name: 'Stage-2 Ultrasonic Hexane + DCHA Wash Tank', subPackage: 'PURIFY_WASH', position: { x: 17, y: 0, z: -2 }, pfdPos: { x: 805, y: 235 }, material: 'SS316L / Ti Horn' },
  'CF-302': { id: 'CF-302', tag: 'CF-302', name: 'Stage-2 Hexane Wash Centrifuge', subPackage: 'PURIFY_WASH', position: { x: 17, y: 0, z: 5 }, pfdPos: { x: 915, y: 235 }, material: 'Duplex SS / Ex-Proof' },
  'M-302': { id: 'M-302', tag: 'M-302', name: 'Stage-3 Toluene/DCHA/DI H₂O 3-Phase Extractor', subPackage: 'PURIFY_WASH', position: { x: 23, y: 0, z: 7.5 }, pfdPos: { x: 1020, y: 235 }, material: 'Hastelloy C-276' },
  'CF-303': { id: 'CF-303', tag: 'CF-303', name: 'Stage-3 3-Phase Separator Centrifuge', subPackage: 'PURIFY_WASH', position: { x: 23, y: 0, z: 12.5 }, pfdPos: { x: 1110, y: 235 }, material: 'Duplex SS / Ex-Proof' },
  'TK-301': { id: 'TK-301', tag: 'TK-301', name: 'Cold Argon Cu NP Product Storage (-5 °C)', subPackage: 'PURIFY_WASH', position: { x: 29, y: 0, z: 12.5 }, pfdPos: { x: 1185, y: 235 }, material: 'SS316L Cold-Jacket' },

  'C-401': { id: 'C-401', tag: 'C-401', name: 'Vacuum Triglyme & Ligand Recovery Column', subPackage: 'SOLVENT_REC', position: { x: 10, y: 0, z: -15.5 }, pfdPos: { x: 560, y: 85 }, material: 'SS316L Struct. Pack' },
  'E-401': { id: 'E-401', tag: 'E-401', name: 'Solvent Recovery Overhead Condenser', subPackage: 'SOLVENT_REC', position: { x: 3, y: 0, z: -10.5 }, pfdPos: { x: 700, y: 85 }, material: 'SS316L' },
  'C-402': { id: 'C-402', tag: 'C-402', name: 'Hexane / Toluene Wash Solvent Column', subPackage: 'SOLVENT_REC', position: { x: 19, y: 0, z: -13 }, pfdPos: { x: 840, y: 85 }, material: 'SS316L' },
  'TK-401': { id: 'TK-401', tag: 'TK-401', name: 'Anhydrous Recycled Solvent & 4A Dryer Farm', subPackage: 'SOLVENT_REC', position: { x: -12, y: 0, z: -13.5 }, pfdPos: { x: 420, y: 85 }, material: 'SS304L / 4A Sieve' },

  'CH-501': { id: 'CH-501', tag: 'CH-501', name: 'Low-Temp Brine Chiller Skid (-20 °C)', subPackage: 'CHILL_COOL', position: { x: -1, y: 0, z: 12 }, pfdPos: { x: 185, y: 495 }, material: 'CS / Glycol-Brine' },
  'CT-501': { id: 'CT-501', tag: 'CT-501', name: 'Closed-Loop Cooling Tower & CW Skid', subPackage: 'CHILL_COOL', position: { x: -9, y: 0, z: 11.5 }, pfdPos: { x: 375, y: 495 }, material: 'FRP / SS316L' },
  'V-501': { id: 'V-501', tag: 'V-501', name: 'H₂ Vent Scrubber & Thermal Oxidizer', subPackage: 'CHILL_COOL', position: { x: 10, y: 0, z: 15.5 }, pfdPos: { x: 610, y: 495 }, material: 'Inconel 625 / CS' },

  'V-601': { id: 'V-601', tag: 'V-601', name: '99.999% Argon Blanketing & Degassing Skid', subPackage: 'INERT_BOP', position: { x: 16, y: 0, z: 17.5 }, pfdPos: { x: 825, y: 495 }, material: 'SS304L Cryo / CS' },
  'SWG-601': { id: 'SWG-601', tag: 'SWG-601', name: 'Class I Div 1 Pressurized E-House', subPackage: 'INERT_BOP', position: { x: 24, y: 0, z: 16.5 }, pfdPos: { x: 1030, y: 505 }, material: 'ATEX Pressurized' },
};

interface NanoCuThermo {
  caseId: OperatingCaseId;
  lf: number;
  cuNp_kgd: number;
  cuNp_kgh: number;
  cuNp_tpd: number;
  cuNp_tph: number;
  particleSize_nm: number;
  fusionTemp_C: number;
  cucl2_kgh: number;
  nabh4_kgh: number;
  cuFeedSol_tph: number;
  nabh4FeedSol_tph: number;
  reactorSlurry_tph: number;
  triglymeRec_tph: number;
  hexaneWash_tph: number;
  tolueneWash_tph: number;
  diWater_tph: number;
  aqWaste_tph: number;
  h2Offgas_kgh: number;
  argonPurge_kgh: number;
  productDisp_tph: number;
  reboilerDuty_MW: number;
  quenchDuty_MW: number;
  coolingDuty_MW: number;
  chillerPower_kW: number;
  centrifugeSonicPower_kW: number;
  pumpUtilityPower_kW: number;
  totalPower_MW: number;
  cwFlow_m3h: number;
  cwMakeup_m3h: number;
  auxSteam_tph: number;
  psvReliefLoad_tph: number;
  psvRelievingP_bara: number;
  psvReqArea_cm2: number;
  psvActive: boolean;
  arTripped: boolean;
  chillerOnline: boolean;
}

function solveNanoCuThermo(basis: DesignBasis, caseId: OperatingCaseId): NanoCuThermo {
  const caseDef = NANO_CU_CASES.find((c) => c.id === caseId) ?? NANO_CU_CASES[0];
  const lf = caseDef.loadFactor;

  const isBlocked = caseId === 'SAFETY_BLOCKED_OUTLET';
  const isChillFail = caseId === 'SAFETY_CW_FAILURE';
  const isFire = caseId === 'SAFETY_FIRE';
  const isArTrip = caseId === 'SAFETY_COMP_TRIP';
  const isDryPowder = (basis.nanoCuProductMode ?? 'ORGANIC_INK') === 'DRY_POWDER';

  const nomKgd = Math.max(1, basis.nanoCuTarget_kgd ?? 100);
  const nabh4Ratio = Math.max(2.1, Math.min(6.0, basis.nabh4ToCuRatio ?? 3.4));
  const rxnT = Math.max(30, Math.min(55, basis.nanoCuReactionTemp_C ?? 40));
  const quenchT = Math.max(-25, Math.min(5, basis.nanoCuQuenchTemp_C ?? -10));
  const yieldFrac = Math.max(0.6, Math.min(0.99, (basis.nanoCuYield_pct ?? 92) / 100));
  const solvRecFrac = Math.max(0.5, Math.min(0.98, (basis.nanoCuSolventRecycle_pct ?? 92) / 100));

  // Particle size & fusion temperature correlation from US 9,378,861 B2 Col. 5:
  // 30-45 C -> 1-5 nm; 45-50 C -> 5-10 nm; Fusion 100-200 C
  const effRxnT = isChillFail ? rxnT + 14 : rxnT;
  const particleSize_nm = round(
    effRxnT <= 45 ? 1.5 + 0.16 * (effRxnT - 30) : 3.9 + 0.85 * (effRxnT - 45),
    2
  );
  const fusionTemp_C = round(Math.min(240, Math.max(100, 100 + 11.5 * (particleSize_nm - 1.5))), 0);

  const activeFlow = isArTrip ? 0 : 1;
  const cuNp_kgd = activeFlow * nomKgd * lf;
  const cuNp_kgh = cuNp_kgd / 24;
  const cuNp_tpd = cuNp_kgd / 1000;
  const cuNp_tph = cuNp_kgh / 1000;

  // Exact stoichiometry (US 9,378,861 B2 Ex. I): CuCl2·2H2O (MW 170.48) -> Cu (MW 63.546) + NaBH4 (MW 37.83)
  const cuKmol_h = cuNp_kgh / 63.546;
  const cucl2Kmol_h = cuKmol_h / yieldFrac;
  const cucl2_kgh = cucl2Kmol_h * 170.48;
  const nabh4Kmol_h = cucl2Kmol_h * nabh4Ratio;
  const nabh4_kgh = nabh4Kmol_h * 37.83;

  // Process-intensified continuous triglyme + dual-amine ligand solutions (preserving Patent 12-16% DBEDA + 10-15% n-Nonylamine)
  const cuFeedSol_tph = (cucl2_kgh * 26.2) / 1000;    // CuCl2·2H2O + DBEDA + n-Nonylamine + Triglyme (~0.318 t/h @ 100 kg/d)
  const nabh4FeedSol_tph = (nabh4_kgh * 12.9) / 1000; // 2.0M NaBH4/Triglyme + DBEDA + n-Nonylamine (~0.118 t/h @ 100 kg/d)
  const reactorSlurry_tph = cuFeedSol_tph + nabh4FeedSol_tph;

  // H2 evolution: ~1 mol H2/mol CuCl2 in reduction + 4 mol H2 per excess mol NaBH4 during DI water quench!
  const excessNabh4Kmol = Math.max(0, nabh4Kmol_h - 2.0 * cucl2Kmol_h);
  const h2Kmol_h = cucl2Kmol_h * 1.0 + excessNabh4Kmol * 4.0;
  const h2Offgas_kgh = h2Kmol_h * 2.016;
  // Inert Ar/N2 vent sweep sized for <0.9 vol% H2 (<22% LEL) into Thermal Oxidizer V-501 at any capacity!
  const argonPurge_kgh = Math.max(15.0, h2Kmol_h * 115.0 * 39.95 * (isArTrip ? 0.1 : 1.0));

  // Multi-stage wash solvents (Hexane+DCHA, Toluene+DCHA, degassed DI water) & closed-loop vacuum recovery
  const hexaneWash_tph = activeFlow * (cuNp_kgh * 0.102);   // ~0.425 t/h @ 100 kg/d
  const tolueneWash_tph = activeFlow * (cuNp_kgh * 0.148);  // ~0.617 t/h @ 100 kg/d
  const diWater_tph = activeFlow * (cuNp_kgh * 0.048);      // ~0.200 t/h @ 100 kg/d
  const triglymeRec_tph = reactorSlurry_tph * solvRecFrac * 0.96;
  const aqWaste_tph = diWater_tph + (cucl2_kgh * 0.65 + nabh4_kgh * 1.45) / 1000; // Aqueous NaCl + NaBO2 brine
  // Final product: Organic Ink (~22 wt% Cu NPs in Toluene/DCHA) OR Dry Argon-Sealed Powder (~94 wt% Cu + 6% ligand shell)
  const productDisp_tph = isDryPowder ? cuNp_tph / 0.94 : cuNp_tph / 0.22;

  // Thermal duties: Vacuum Solvent Recovery C-401/C-402 reboilers + 45 C preheat + -10 C quench chiller
  const solventDist_tph = triglymeRec_tph + (hexaneWash_tph + tolueneWash_tph) * solvRecFrac;
  const reboilerDuty_MW = activeFlow * Math.max(0.02, (solventDist_tph * 1.35 * 420) / 3600 + (reactorSlurry_tph * 2.1 * 25) / 3600);
  const auxSteam_tph = (reboilerDuty_MW * 3600) / 2180;
  // Quench cooling (40 -> -10 C) + exothermic reduction heat (~260 kJ/mol Cu) + cold storage heat leak
  const rxnExotherm_MW = (cucl2Kmol_h * 260) / 3600;
  const quenchDuty_MW = isChillFail ? 0 : activeFlow * Math.max(0.015, (reactorSlurry_tph * 2.1 * (rxnT - quenchT)) / 3600 + rxnExotherm_MW + 0.015 * (nomKgd / 100));
  const coolingDuty_MW = isChillFail ? 0 : Math.max(0.02, reboilerDuty_MW * 0.92 + quenchDuty_MW * 1.45);
  const cwFlow_m3h = isChillFail ? 0 : (coolingDuty_MW * 3600) / (4.184 * basis.cwDeltaT_C);
  const cwMakeup_m3h = cwFlow_m3h * (0.0016 * basis.cwDeltaT_C) * 1.33;

  // Electrical power: -20 C Brine Chiller (COP ~ 2.2) + 3 Ex-Proof Centrifuges + Inline Sonication + Pumps + CW + Ar Skid
  const chillerPower_kW = isChillFail ? 0 : (quenchDuty_MW * 1000) / 2.2;
  const centrifugeSonicPower_kW = activeFlow * Math.max(12, 68 * Math.pow(nomKgd / 100, 0.72) * lf);
  const pumpUtilityPower_kW = Math.max(10, 42 * Math.pow(nomKgd / 100, 0.65) + coolingDuty_MW * 18);
  const totalPower_MW = (chillerPower_kW + centrifugeSonicPower_kW + pumpUtilityPower_kW) / 1000;

  // Safety Relief (PSV-201 on R-201, MAWP = 6.0 bara)
  let psvReliefLoad_tph = 0;
  let psvActive = false;
  let psvRelievingP_bara = 6.6;
  if (isBlocked) {
    psvReliefLoad_tph = Math.max(0.15, (h2Offgas_kgh * 3.5 + reactorSlurry_tph * 180) / 1000);
    psvActive = true;
  } else if (isChillFail) {
    psvReliefLoad_tph = Math.max(0.12, reactorSlurry_tph * 0.45);
    psvActive = true;
    psvRelievingP_bara = 6.4;
  } else if (isFire) {
    psvReliefLoad_tph = Math.max(0.4, 2.2 * Math.pow(nomKgd / 100, 0.7));
    psvActive = true;
    psvRelievingP_bara = 7.26;
  } else if (isArTrip) {
    psvReliefLoad_tph = Math.max(0.08, argonPurge_kgh / 1000);
    psvActive = true;
  }

  const psvReqArea_cm2 = psvActive
    ? ((13160 * (psvReliefLoad_tph * 1000) * Math.sqrt((380 * 0.92) / 36)) / (356 * 0.975 * (psvRelievingP_bara * 100))) / 100
    : 0;

  return {
    caseId, lf, cuNp_kgd, cuNp_kgh, cuNp_tpd, cuNp_tph,
    particleSize_nm, fusionTemp_C, cucl2_kgh, nabh4_kgh,
    cuFeedSol_tph, nabh4FeedSol_tph, reactorSlurry_tph, triglymeRec_tph,
    hexaneWash_tph, tolueneWash_tph, diWater_tph, aqWaste_tph,
    h2Offgas_kgh, argonPurge_kgh, productDisp_tph,
    reboilerDuty_MW, quenchDuty_MW, coolingDuty_MW,
    chillerPower_kW, centrifugeSonicPower_kW, pumpUtilityPower_kW, totalPower_MW,
    cwFlow_m3h, cwMakeup_m3h, auxSteam_tph,
    psvReliefLoad_tph, psvRelievingP_bara, psvReqArea_cm2, psvActive,
    arTripped: isArTrip, chillerOnline: !isChillFail,
  };
}

export function solveNanoCuModel(
  basis: DesignBasis,
  activeCaseId: OperatingCaseId,
  overrides: Record<string, EquipmentParamOverride>,
  vendorSelections: Record<SubPackageId, string>,
  routeOverrides: Record<string, PipeRouteOverride> = {}
): SolvedPlantModel {
  const thermoByCase = {} as Record<OperatingCaseId, NanoCuThermo>;
  for (const c of NANO_CU_CASES) thermoByCase[c.id] = solveNanoCuThermo(basis, c.id);

  const tNom = thermoByCase.NOMINAL;
  const t120 = thermoByCase.TURNUP_120;
  const margin = 1 + basis.designMargin_pct / 100;
  const rxnT = basis.nanoCuReactionTemp_C ?? 40;
  const quenchT = basis.nanoCuQuenchTemp_C ?? -10;
  const isDry = (basis.nanoCuProductMode ?? 'ORGANIC_INK') === 'DRY_POWDER';

  let maxPsvArea = 0;
  let maxPsvLoad = 0;
  let govSafety: OperatingCaseId = 'SAFETY_FIRE';
  for (const sid of ['SAFETY_BLOCKED_OUTLET', 'SAFETY_CW_FAILURE', 'SAFETY_FIRE', 'SAFETY_COMP_TRIP'] as OperatingCaseId[]) {
    if (thermoByCase[sid].psvReqArea_cm2 > maxPsvArea) {
      maxPsvArea = thermoByCase[sid].psvReqArea_cm2;
      maxPsvLoad = thermoByCase[sid].psvReliefLoad_tph;
      govSafety = sid;
    }
  }
  const psvOrifice = pickOrifice(Math.max(0.71, maxPsvArea * margin));

  const scale = Math.max(0.05, (basis.nanoCuTarget_kgd ?? 100) / 100);
  const scalePow = Math.pow(scale, 0.58);

  const buildSnapshot = (cid: OperatingCaseId): SolvedCaseSnapshot => {
    const tc = thermoByCase[cid];
    const isChillFail = cid === 'SAFETY_CW_FAILURE';
    const isArTrip = cid === 'SAFETY_COMP_TRIP';
    const isBlocked = cid === 'SAFETY_BLOCKED_OUTLET';

    const mkEq = (
      id: string,
      kind: EquipmentKind,
      cfg: {
        dp: number; dt: number; op: number; ot: number; duty: number; pwr: number; capex: number;
        w: number; h: number; d: number; diam?: number; cells?: number; gov: OperatingCaseId;
        perf: Record<string, string>; checks: DesignCheck[]; inst: string[];
      }
    ): EquipmentNode => {
      const base = NANO_CU_NODE_SPECS[id];
      const ov = overrides[id] || {};
      const status: CheckSeverity = cfg.checks.some((c) => c.severity === 'critical')
        ? 'critical'
        : cfg.checks.some((c) => c.severity === 'warning')
        ? 'warning'
        : 'ok';
      return {
        id,
        tag: ov.customTag || base.tag,
        name: base.name,
        kind,
        subPackage: ov.subPackage || base.subPackage,
        position: ov.position ? { ...ov.position } : { ...base.position },
        pfdPos: { ...base.pfdPos },
        material: ov.material || base.material,
        designPressure_bara: cfg.dp,
        designTemp_C: cfg.dt,
        operatingPressure_bara: cfg.op,
        operatingTemp_C: cfg.ot,
        duty_MW: round(cfg.duty, 3),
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
            name: 'US 9,378,861 B2 Synthesis Sizing',
            expression: `Q_120 × (1 + ${basis.designMargin_pct}% margin)`,
            result: cfg.duty > 0 ? `${round(cfg.duty, 3)} MWth` : `${round(cfg.pwr, 1)} kWe`,
            governingCase: cfg.gov,
          },
        ],
        checks: cfg.checks,
        hasBypassValve: ov.hasBypassValve ?? (kind === 'pump' || kind === 'exchanger'),
        hasControlLoop: ov.hasControlLoop ?? cfg.inst.length > 0,
        insulation: ov.insulation ?? (cfg.ot < 5 || cfg.dt > 80),
        instruments: cfg.inst,
        nozzleCount: kind === 'reactor' || kind === 'column' ? 6 : 3,
        status,
      };
    };

    const equipment: EquipmentNode[] = [
      mkEq('V-101', 'vessel', {
        dp: 4.0, dt: 90, op: 1.25, ot: 45, duty: tc.reboilerDuty_MW * 0.08, pwr: 4.5 * scalePow,
        capex: 420 * scalePow, w: 2.2, h: 3.4, d: 2.2, diam: round(Math.max(0.8, 1.45 * scalePow), 2), gov: 'TURNUP_120',
        perf: { 'CuCl₂·2H₂O Feed': `${round(tc.cucl2_kgh, 2)} kg/h`, 'Dissolution T / Time': '45 °C / 2 h (Dark Blue Complex)' },
        checks: [{ id: 'v101', label: 'Argon Blanket', value: isArTrip ? 'O₂ INGRESS!' : '+0.25 barg Ar', limit: 'O₂ < 50 ppmv', severity: isArTrip ? 'critical' : 'ok', caseId: cid, detail: 'Hastelloy C-276 chloride-resistant jacketed prep vessel' }],
        inst: ['TIC-101', 'LIC-101', 'PI-101', 'AT-101 (O₂)'],
      }),
      mkEq('V-102', 'vessel', {
        dp: 4.0, dt: 90, op: 1.25, ot: 45, duty: tc.reboilerDuty_MW * 0.04, pwr: 3.0 * scalePow,
        capex: 290 * scalePow, w: 1.8, h: 3.0, d: 1.8, diam: round(Math.max(0.7, 1.15 * scalePow), 2), gov: 'TURNUP_120',
        perf: { 'NaBH₄ Feed (2.0 M)': `${round(tc.nabh4_kgh, 2)} kg/h`, 'Molar Ratio NaBH₄:Cu': `${basis.nabh4ToCuRatio ?? 3.4}:1` },
        checks: [{ id: 'v102', label: 'Anhydrous Guard', value: '< 50 ppm H₂O', limit: '< 100 ppm H₂O', severity: 'ok', caseId: cid, detail: 'Prevents premature NaBH₄ hydrolysis prior to R-201' }],
        inst: ['TIC-102', 'LIC-102', 'AT-102 (H₂O)'],
      }),
      mkEq('P-101', 'pump', {
        dp: 8.0, dt: 90, op: 3.5, ot: 45, duty: 0, pwr: Math.max(1.5, 4.2 * scalePow),
        capex: 85 * scalePow, w: 1.4, h: 1.2, d: 1.2, diam: 0.6, gov: 'TURNUP_120',
        perf: { 'Order of Addition': 'CuCl₂ → NaBH₄ (< 5 min!)', 'Flow': `${round(tc.cuFeedSol_tph * 1000, 1)} kg/h` },
        checks: [{ id: 'p101', label: 'Rapid Addition Window', value: '3.5 min eq.', limit: '≤ 5.0 min (US 9,378,861)', severity: 'ok', caseId: cid, detail: 'Critical Cu-into-NaBH₄ addition sequence' }],
        inst: ['FIC-101', 'PI-103'],
      }),
      mkEq('P-102', 'pump', {
        dp: 8.0, dt: 90, op: 3.2, ot: 45, duty: 0, pwr: Math.max(1.0, 2.5 * scalePow),
        capex: 68 * scalePow, w: 1.4, h: 1.2, d: 1.2, diam: 0.55, gov: 'TURNUP_120',
        perf: { 'NaBH₄ Sol. Flow': `${round(tc.nabh4FeedSol_tph * 1000, 1)} kg/h`, 'Seal': 'Sealless Mag-Drive' },
        checks: [{ id: 'p102', label: 'Zero-Leak Containment', value: 'Mag-Drive', limit: 'ATEX Zone 1', severity: 'ok', caseId: cid, detail: 'Eliminates moisture/air ingress into NaBH₄' }],
        inst: ['FIC-102', 'PI-104'],
      }),
      mkEq('R-201', 'reactor', {
        dp: 6.0, dt: 120, op: isBlocked ? 6.6 : 1.35, ot: isChillFail ? rxnT + 14 : rxnT, duty: tc.quenchDuty_MW * 0.35, pwr: Math.max(3, 12 * scalePow),
        capex: 780 * scalePow, w: 2.8, h: 4.5, d: 2.8, diam: round(Math.max(0.9, 1.75 * scalePow), 2), gov: 'TURNUP_120',
        perf: { 'Cu NP Diameter': `${tc.particleSize_nm} nm (Target 1–5 nm)`, 'Fusion Temp': `${tc.fusionTemp_C} °C`, 'Reaction T': `${isChillFail ? rxnT + 14 : rxnT} °C (20 min)` },
        checks: [{
          id: 'r201', label: 'Particle Size Temp Control', value: `${isChillFail ? rxnT + 14 : rxnT} °C → ${tc.particleSize_nm} nm`,
          limit: '30–45 °C (1–5 nm) / ≤50 °C', severity: isChillFail || rxnT > 50 ? 'critical' : rxnT > 45 ? 'warning' : 'ok',
          caseId: cid, detail: isChillFail ? 'Chiller loss! TAHH-201 trips CuCl₂ feed!' : 'Monodisperse Cu(0) nucleation & ligand capping',
        }],
        inst: ['TIC-201', 'TAHH-201 (SIL-2)', 'PAHH-201 (SIL-2)', 'AT-201 (O₂/H₂)'],
      }),
      mkEq('E-201', 'exchanger', {
        dp: 8.0, dt: 90, op: 2.5, ot: quenchT, duty: Math.max(0.015, tc.quenchDuty_MW), pwr: 0,
        capex: 195 * scalePow, w: 2.2, h: 2.0, d: 1.8, diam: 0.85, gov: 'TURNUP_120',
        perf: { 'Quench Outlet': `${isChillFail ? 42 : quenchT} °C`, 'Duty': `${round(tc.quenchDuty_MW * 1000, 1)} kWth` },
        checks: [{ id: 'e201', label: 'Ostwald Ripening Arrest', value: isChillFail ? 'NO QUENCH' : `${quenchT} °C`, limit: '≤ -5 °C', severity: isChillFail ? 'critical' : 'ok', caseId: cid, detail: 'Rapidly cools colloid from 40 °C to -10 °C' }],
        inst: ['TIC-202', 'PDI-201'],
      }),
      mkEq('V-202', 'vessel', {
        dp: 5.0, dt: 80, op: 1.25, ot: isChillFail ? 38 : quenchT, duty: 0, pwr: 2.0 * scalePow,
        capex: 165 * scalePow, w: 2.0, h: 3.2, d: 2.0, diam: round(Math.max(0.8, 1.3 * scalePow), 2), gov: 'NOMINAL',
        perf: { 'Quench Hold': '10 min @ -10 °C', 'Blanket': '99.999% Argon' },
        checks: [{ id: 'v202', label: 'Colloid Stability', value: isChillFail ? 'WARMING' : 'Stabilized', limit: '≤ 0 °C', severity: isChillFail ? 'warning' : 'ok', caseId: cid, detail: 'Feed surge for Stage-1 Centrifuge CF-301' }],
        inst: ['LI-202', 'TI-203'],
      }),
      mkEq('PSV-201', 'psv', {
        dp: 6.0, dt: 140, op: tc.psvRelievingP_bara, ot: 65, duty: 0, pwr: 0,
        capex: 48, w: 0.7, h: 1.3, d: 0.7, diam: 0.55, gov: govSafety,
        perf: { 'API 526 Orifice': psvOrifice.letter, 'Relief Load': `${round(tc.psvReliefLoad_tph, 2)} t/h` },
        checks: [{ id: 'psv201', label: 'H₂ Relief State', value: tc.psvActive ? `RELIEVING (${round(tc.psvReliefLoad_tph, 2)} t/h)` : 'Seated', limit: `Orifice ${psvOrifice.letter}`, severity: tc.psvActive ? 'critical' : 'ok', caseId: cid, detail: 'Discharges closed-header to H₂ Oxidizer V-501' }],
        inst: ['ZS-201', 'PI-205'],
      }),
      mkEq('CF-301', 'vessel', {
        dp: 3.0, dt: 80, op: 1.15, ot: 5, duty: 0, pwr: tc.centrifugeSonicPower_kW * 0.30,
        capex: 440 * scalePow, w: 2.4, h: 2.4, d: 2.2, diam: 1.1, gov: 'TURNUP_120',
        perf: { 'Speed / Time': '1,000 RPM / 20 min', 'Cut': 'Dark Brown Cu Cake / Triglyme Supernatant' },
        checks: [{ id: 'cf301', label: 'Inertized Ex-Proof Bowl', value: 'ATEX Zone 1 Ar', limit: 'O₂ < 50 ppmv', severity: isArTrip ? 'critical' : 'ok', caseId: cid, detail: 'Routes clear triglyme supernatant to C-401' }],
        inst: ['SI-301', 'VI-301', 'AT-301 (O₂)'],
      }),
      mkEq('M-301', 'vessel', {
        dp: 3.5, dt: 80, op: 1.2, ot: 18, duty: 0, pwr: tc.centrifugeSonicPower_kW * 0.14,
        capex: 230 * scalePow, w: 2.0, h: 3.0, d: 2.0, diam: round(Math.max(0.8, 1.3 * scalePow), 2), gov: 'TURNUP_120',
        perf: { 'Wash Solvent': 'Degassed Hexane + DCHA (8:1)', 'Sonication': '20 kHz / 10 min' },
        checks: [{ id: 'm301', label: 'Dispersion Redispersion', value: 'Ultrasonic Online', limit: 'No Agglomerates', severity: 'ok', caseId: cid, detail: 'Removes residual triglyme & excess amine' }],
        inst: ['TI-302', 'LI-302'],
      }),
      mkEq('CF-302', 'vessel', {
        dp: 3.0, dt: 80, op: 1.15, ot: 18, duty: 0, pwr: tc.centrifugeSonicPower_kW * 0.22,
        capex: 390 * scalePow, w: 2.4, h: 2.4, d: 2.2, diam: 1.05, gov: 'TURNUP_120',
        perf: { 'Speed / Time': '1,000 RPM / 10 min', 'Supernatant': 'Hexane/DCHA → C-402' },
        checks: [{ id: 'cf302', label: 'Cake Solids Recovery', value: '98.5% Cu', limit: '≥ 96%', severity: 'ok', caseId: cid, detail: 'Recovers Cu NP cake for Stage-3 Toluene/H₂O wash' }],
        inst: ['SI-302', 'VI-302'],
      }),
      mkEq('M-302', 'vessel', {
        dp: 4.5, dt: 80, op: 1.2, ot: 20, duty: 0, pwr: tc.centrifugeSonicPower_kW * 0.14,
        capex: 310 * scalePow, w: 2.2, h: 3.2, d: 2.2, diam: round(Math.max(0.85, 1.4 * scalePow), 2), gov: 'TURNUP_120',
        perf: { 'Extraction': 'Toluene + DCHA + Degassed DI H₂O', 'H₂ Quench Vent': `${round(tc.h2Offgas_kgh, 2)} kg/h → V-501` },
        checks: [{ id: 'm302', label: 'Quench H₂ Dilution', value: '< 1.0% H₂ in Ar', limit: '< 25% LEL (1.0% H₂)', severity: isArTrip ? 'critical' : 'ok', caseId: cid, detail: 'DI water safely quenches residual NaBH₄ & extracts NaCl/NaBO₂' }],
        inst: ['AT-303 (H₂ LEL)', 'PI-303', 'TI-303'],
      }),
      mkEq('CF-303', 'vessel', {
        dp: 3.0, dt: 80, op: 1.15, ot: 18, duty: 0, pwr: tc.centrifugeSonicPower_kW * 0.20,
        capex: 460 * scalePow, w: 2.5, h: 2.5, d: 2.3, diam: 1.15, gov: 'TURNUP_120',
        perf: { '3-Phase Cut': 'Organic Cu Ink / Aq NaCl-NaBO₂ / Cu Cake', 'Purity': 'XRD 100% Metallic Cu(0)' },
        checks: [{ id: 'cf303', label: 'Phase Separation', value: '3-Phase Clean', limit: 'No Cu₂O / CuCl₂', severity: 'ok', caseId: cid, detail: 'Isolates organic Cu NP dispersion & pure precipitate' }],
        inst: ['SI-303', 'AT-304 (Cond.)'],
      }),
      mkEq('TK-301', 'tank', {
        dp: 2.5, dt: 50, op: 1.15, ot: -5, duty: tc.quenchDuty_MW * 0.15, pwr: 3.5 * scalePow,
        capex: 240 * scalePow, w: 2.4, h: 3.4, d: 2.4, diam: 1.6, gov: 'NOMINAL',
        perf: { 'Cu NP Output': `${round(tc.cuNp_kgd, 1)} kg/d (${tc.particleSize_nm} nm)`, 'Storage': `-5 °C Argon (${isDry ? 'Dry Powder' : 'Organic Ink'})` },
        checks: [{ id: 'tk301', label: 'Cold Shelf Stability', value: isChillFail ? 'WARM ALARM' : '-5 °C / Ar', limit: '≤ 0 °C & O₂ < 20 ppm', severity: isChillFail || isArTrip ? 'critical' : 'ok', caseId: cid, detail: 'US 9,378,861 B2 Col. 7: stored under Argon at -5 °C' }],
        inst: ['TI-305', 'LI-305', 'AT-305 (O₂)'],
      }),
      mkEq('C-401', 'column', {
        dp: 2.5, dt: 220, op: 0.15, ot: 145, duty: tc.reboilerDuty_MW * 0.62, pwr: 5 * scalePow,
        capex: 520 * scalePow, w: 2.2, h: 8.5, d: 2.2, diam: round(Math.max(0.85, 1.15 * scalePow), 2), gov: 'TURNUP_120',
        perf: { 'Vacuum Recovery': '0.15 bara (BP Triglyme 216°C → 145°C)', 'Solvent Recovery': `${basis.nanoCuSolventRecycle_pct ?? 92}%` },
        checks: [{ id: 'c401', label: 'Amine Thermal Limit', value: '145 °C @ 0.15b', limit: '≤ 170 °C', severity: 'ok', caseId: cid, detail: 'Vacuum distillation preserves DBEDA & n-nonylamine' }],
        inst: ['PIC-401', 'TIC-401', 'LIC-401'],
      }),
      mkEq('E-401', 'exchanger', {
        dp: 5.0, dt: 190, op: 0.15, ot: 42, duty: tc.reboilerDuty_MW * 0.58, pwr: 0,
        capex: 160 * scalePow, w: 2.4, h: 1.8, d: 1.6, diam: 0.75, gov: 'TURNUP_120',
        perf: { 'Condensation Duty': `${round(tc.reboilerDuty_MW * 580, 1)} kWth`, 'CW Supply': `${basis.cwSupplyTemp_C} °C` },
        checks: [{ id: 'e401', label: 'Condenser Margin', value: isChillFail ? 'NO CW' : 'OK', limit: 'LMTD ≥ 5.0 °C', severity: isChillFail ? 'critical' : 'ok', caseId: cid, detail: 'Condenses recovered triglyme/amines & hexane/toluene' }],
        inst: ['TI-402', 'PI-402'],
      }),
      mkEq('C-402', 'column', {
        dp: 3.5, dt: 150, op: 1.15, ot: 92, duty: tc.reboilerDuty_MW * 0.38, pwr: 3 * scalePow,
        capex: 440 * scalePow, w: 2.0, h: 7.8, d: 2.0, diam: round(Math.max(0.75, 1.05 * scalePow), 2), gov: 'TURNUP_120',
        perf: { 'Overhead / Bottoms': 'Hexane (69 °C) / Toluene (111 °C)', 'Recovery': '94% Wash Recycle' },
        checks: [{ id: 'c402', label: 'Column Hydraulics', value: '62% Flood', limit: '≤ 80%', severity: 'ok', caseId: cid, detail: 'Separates wash hexane & toluene for closed-loop reuse' }],
        inst: ['TIC-403', 'PIC-403', 'LIC-403'],
      }),
      mkEq('TK-401', 'dryer', {
        dp: 3.5, dt: 80, op: 1.3, ot: 28, duty: 0, pwr: 4 * scalePow,
        capex: 270 * scalePow, w: 3.0, h: 4.2, d: 2.6, diam: 1.6, gov: 'SAFETY_FIRE',
        perf: { '4A Mol-Sieve Drying': '< 30 ppm H₂O (Anhydrous)', 'Recycle Rate': `${round((tc.triglymeRec_tph + tc.hexaneWash_tph * 0.94 + tc.tolueneWash_tph * 0.94) * 1000, 0)} kg/h` },
        checks: [{ id: 'tk401', label: 'Solvent Dryness', value: '< 30 ppm H₂O', limit: '< 50 ppm H₂O', severity: 'ok', caseId: cid, detail: 'Degassed anhydrous solvent return to V-101/V-102/M-301' }],
        inst: ['AT-404 (H₂O)', 'LI-404'],
      }),
      mkEq('CH-501', 'heatpump', {
        dp: 12.0, dt: 60, op: 4.5, ot: -20, duty: tc.quenchDuty_MW, pwr: tc.chillerPower_kW,
        capex: 380 * scalePow, w: 4.0, h: 2.8, d: 2.6, diam: 1.4, gov: 'TURNUP_120',
        perf: { 'Brine Supply': '-20 °C Glycol-Brine', 'Quench + Cold Store': `${round(tc.quenchDuty_MW * 1000, 1)} kWth` },
        checks: [{ id: 'ch501', label: 'Chiller Availability', value: isChillFail ? 'TRIPPED' : 'ONLINE (-20 °C)', limit: '≤ -18 °C', severity: isChillFail ? 'critical' : 'ok', caseId: cid, detail: 'Serves E-201 (-10 °C quench) & TK-301 (-5 °C freezer)' }],
        inst: ['TIC-501', 'PALL-501 (SIL-1)'],
      }),
      mkEq('CT-501', 'coolingtower', {
        dp: 2.0, dt: 55, op: 1.01, ot: basis.cwSupplyTemp_C, duty: tc.coolingDuty_MW, pwr: tc.coolingDuty_MW * 18,
        capex: 220 * scalePow, w: 4.4, h: 4.2, d: 3.6, cells: Math.max(1, Math.ceil((t120.coolingDuty_MW * margin) / 2.5)), gov: 'TURNUP_120',
        perf: { 'Heat Rejection': `${round(tc.coolingDuty_MW * 1000, 0)} kWth`, 'CW Circ': `${round(tc.cwFlow_m3h, 1)} m³/h` },
        checks: [{ id: 'ct501', label: 'CW Availability', value: isChillFail ? 'OFFLINE' : 'ONLINE', limit: '100% Supply', severity: isChillFail ? 'critical' : 'ok', caseId: cid, detail: 'Closed-loop CW for E-401 & CH-501 condenser' }],
        inst: ['TI-502', 'LI-502'],
      }),
      mkEq('V-501', 'vessel', {
        dp: 4.0, dt: 350, op: 1.05, ot: 180, duty: tc.reboilerDuty_MW * 0.1, pwr: 8 * scalePow,
        capex: 295 * scalePow, w: 2.6, h: 5.5, d: 2.6, diam: 1.3, gov: 'SAFETY_BLOCKED_OUTLET',
        perf: { 'H₂ Abatement': `${round(tc.h2Offgas_kgh, 2)} kg/h H₂ + VOCs`, 'Destruction Eff': '99.9% DRE' },
        checks: [{ id: 'v501', label: 'LEL Guard', value: isBlocked ? 'HIGH VENT LOAD' : '< 1% H₂ (<25% LEL)', limit: '< 25% LEL', severity: isBlocked ? 'critical' : 'ok', caseId: cid, detail: 'Safely abates NaBH₄ quench H₂ & hexane/toluene vapors' }],
        inst: ['AT-501 (H₂ LEL SIL-2)', 'TI-503'],
      }),
      mkEq('V-601', 'vessel', {
        dp: 16.0, dt: 50, op: 10.0, ot: 20, duty: 0, pwr: 14 * scalePow,
        capex: 260 * scalePow, w: 2.2, h: 4.5, d: 2.2, diam: 1.4, gov: 'SAFETY_COMP_TRIP',
        perf: { 'Argon Purity': '99.999% UHP Ar', 'Sweep Rate': `${round(tc.argonPurge_kgh, 1)} kg/h` },
        checks: [{ id: 'v601', label: 'UHP Argon Header', value: isArTrip ? 'LOW PRESSURE!' : '10.0 bara', limit: '≥ 6.0 bara', severity: isArTrip ? 'critical' : 'ok', caseId: cid, detail: 'Positive Ar pressure prevents CuCl₂ hydrolysis & Cu NP oxidation' }],
        inst: ['PI-601', 'PALL-601 (SIL-2)', 'AT-601 (O₂)'],
      }),
      mkEq('SWG-601', 'substation', {
        dp: 1.0, dt: 45, op: 1.0, ot: 25, duty: 0, pwr: tc.totalPower_MW * 1000,
        capex: 340 * scalePow, w: 4.6, h: 3.4, d: 3.2, gov: 'TURNUP_120',
        perf: { 'Total Plant Load': `${round(tc.totalPower_MW * 1000, 1)} kWe`, 'Area Class': 'Class I Div 1 (H₂/Hexane)' },
        checks: [{ id: 'swg601', label: 'E-House Pressurization', value: '+50 Pa Safe Air', limit: 'NFPA 496 Purge', severity: 'ok', caseId: cid, detail: 'Explosion-proof MCC & SIL-2 safety PLC' }],
        inst: ['JI-601', 'PDI-601'],
      }),
    ];

    const eqMap = Object.fromEntries(equipment.map((e) => [e.id, e]));

    const mkStream = (cfg: {
      id: string; code: string; name: string; fromId: string; toId: string;
      phase: FluidPhase; spec: string; mass: number; rho: number; dMass: number;
      vTarg: number; vMax: number; temp: number; pres: number;
      co2: number; h2o: number; amine: number; other: number; mw: number;
      active?: boolean; relief?: boolean; cv?: string; insul?: number; rackOffset?: number; expLoop?: boolean;
    }): StreamEdge => {
      const a = eqMap[cfg.fromId];
      const b = eqMap[cfg.toId];
      const userRov = routeOverrides[cfg.id];
      const rov: PipeRouteOverride | undefined =
        userRov || cfg.rackOffset !== undefined || cfg.expLoop !== undefined
          ? {
              rackElevationOffset_m: userRov?.rackElevationOffset_m ?? cfg.rackOffset,
              hasExpansionLoop: userRov?.hasExpansionLoop ?? cfg.expLoop,
              ...userRov,
            }
          : undefined;
      const { waypoints, length_m, elbowCount, hasExpansionLoop } = buildPipeWaypoints(
        cfg.id, a, b, cfg.relief ?? false, rov
      );
      const dVol = Math.max(0.0005, (cfg.dMass * 1000) / Math.max(0.2, cfg.rho) / 3600);
      const nps = selectNPS(Math.sqrt((4 * (dVol * margin)) / (Math.PI * cfg.vTarg)), 2);
      const id_m = nps * 0.0254 * 0.94;
      const vol_m3h = cfg.rho > 0 ? (cfg.mass * 1000) / cfg.rho : 0;
      const vel = round((vol_m3h / 3600) / ((Math.PI * id_m * id_m) / 4), 2);
      const dp = round((0.018 * (length_m / id_m) * (0.5 * cfg.rho * vel * vel) * (1 + elbowCount * 0.08)) / 1e5, 3);
      const supports = buildPipeSupports(cfg.id, waypoints, nps, cfg.temp, rov);
      const stress = evaluatePipeStress({
        streamId: cfg.id, pipeSpec: cfg.spec, nps, temp_C: cfg.temp, pressure_bara: cfg.pres,
        length_m, waypoints, supports, hasExpansionLoop,
      });
      const insul = rov?.insulation_mm ?? cfg.insul ?? (cfg.temp < 5 || cfg.temp > 85 ? 50 : 0);
      const activeInCase = cfg.active ?? true;
      let status: CheckSeverity = 'ok';
      if ((cfg.relief && activeInCase) || vel > cfg.vMax * 1.15 || stress.status === 'critical') status = 'critical';
      else if (vel > cfg.vMax || stress.status === 'warning') status = 'warning';

      return {
        id: cfg.id,
        lineNumber: `400-${cfg.code}-${nps}"-${cfg.spec}`,
        name: cfg.name,
        fromId: cfg.fromId,
        toId: cfg.toId,
        phase: cfg.phase,
        pipeSpec: cfg.spec,
        nominalSize_in: nps,
        nominalDN: npsToDN(nps),
        insulation_mm: insul,
        massFlow_tph: round(cfg.mass, 4),
        volFlow_m3h: round(vol_m3h, 2),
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
        co2_wtPct: round(cfg.co2, 2),
        h2o_wtPct: round(cfg.h2o, 2),
        amine_wtPct: round(cfg.amine, 2),
        other_wtPct: round(cfg.other, 2),
        enthalpy_MW: round(cfg.mw, 3),
        isTiePoint: a.subPackage !== b.subPackage,
        isReliefLine: cfg.relief,
        activeInCase,
        status,
        controlValveTag: cfg.cv,
      };
    };

    // Note on composition fields: co2_wtPct -> Cu/Salt wt%, h2o_wtPct -> H2O wt%, amine_wtPct -> DBEDA+Nonylamine/DCHA Ligands wt%, other_wtPct -> Organic Solvent (Triglyme/Hexane/Toluene) or Ar/H2 wt%
    const streams: StreamEdge[] = [
      mkStream({ id: 'S-01', code: 'CU', name: 'Heated CuCl₂·2H₂O / Dual-Amine Triglyme Feed (45 °C)', fromId: 'V-101', toId: 'P-101', phase: 'Liquid', spec: 'HC276-150', mass: tc.cuFeedSol_tph, rho: 960, dMass: t120.cuFeedSol_tph, vTarg: 1.2, vMax: 2.4, temp: 45, pres: 1.3, co2: 3.8, h2o: 0.8, amine: 11.4, other: 84.0, mw: tc.reboilerDuty_MW * 0.08, active: !isArTrip }),
      mkStream({ id: 'S-02', code: 'BH', name: 'Heated 2.0 M NaBH₄ / Dual-Amine Triglyme Feed (45 °C)', fromId: 'V-102', toId: 'P-102', phase: 'Liquid', spec: 'SS316L-150', mass: tc.nabh4FeedSol_tph, rho: 925, dMass: t120.nabh4FeedSol_tph, vTarg: 1.2, vMax: 2.4, temp: 45, pres: 1.3, co2: 7.8, h2o: 0.0, amine: 37.2, other: 55.0, mw: tc.reboilerDuty_MW * 0.04, active: !isArTrip }),
      mkStream({ id: 'S-03', code: 'CU', name: 'Rapid-Addition Cu(II) Solution (<5 min) to R-201', fromId: 'P-101', toId: 'R-201', phase: 'Liquid', spec: 'HC276-150', mass: tc.cuFeedSol_tph, rho: 960, dMass: t120.cuFeedSol_tph, vTarg: 1.6, vMax: 2.8, temp: 45, pres: 3.5, co2: 3.8, h2o: 0.8, amine: 11.4, other: 84.0, mw: 0.01, active: !isArTrip, cv: 'FIC-101' }),
      mkStream({ id: 'S-04', code: 'BH', name: 'Metered NaBH₄ Reducing Solution to R-201', fromId: 'P-102', toId: 'R-201', phase: 'Liquid', spec: 'SS316L-150', mass: tc.nabh4FeedSol_tph, rho: 925, dMass: t120.nabh4FeedSol_tph, vTarg: 1.6, vMax: 2.8, temp: 45, pres: 3.2, co2: 7.8, h2o: 0.0, amine: 37.2, other: 55.0, mw: 0.01, active: !isArTrip, cv: 'FIC-102' }),
      mkStream({ id: 'S-05', code: 'NP', name: 'Reacted Dark-Brown Nano-Cu Colloid (40 °C) to Quench', fromId: 'R-201', toId: 'E-201', phase: 'Liquid', spec: 'HC276-150', mass: tc.reactorSlurry_tph, rho: 955, dMass: t120.reactorSlurry_tph, vTarg: 1.5, vMax: 2.6, temp: isChillFail ? rxnT + 14 : rxnT, pres: 2.6, co2: 1.0, h2o: 0.6, amine: 18.4, other: 80.0, mw: tc.quenchDuty_MW, active: !isArTrip }),
      mkStream({ id: 'S-06', code: 'NP', name: 'Cryo-Quenched Nano-Cu Slurry (-10 °C) to V-202', fromId: 'E-201', toId: 'V-202', phase: 'Liquid', spec: 'SS316L-150', mass: tc.reactorSlurry_tph, rho: 975, dMass: t120.reactorSlurry_tph, vTarg: 1.4, vMax: 2.5, temp: isChillFail ? 42 : quenchT, pres: 2.2, co2: 1.0, h2o: 0.6, amine: 18.4, other: 80.0, mw: 0.01, active: !isArTrip, insul: 65 }),
      mkStream({ id: 'S-07', code: 'NP', name: 'Cold Stabilized Cu NP Slurry to Stage-1 Centrifuge', fromId: 'V-202', toId: 'CF-301', phase: 'Liquid', spec: 'SS316L-150', mass: tc.reactorSlurry_tph, rho: 975, dMass: t120.reactorSlurry_tph, vTarg: 1.4, vMax: 2.5, temp: isChillFail ? 38 : quenchT + 5, pres: 2.0, co2: 1.0, h2o: 0.6, amine: 18.4, other: 80.0, mw: 0.01, active: !isArTrip, cv: 'LCV-202' }),
      mkStream({ id: 'S-08', code: 'SOL', name: 'Triglyme / Amine Supernatant to Vacuum Column C-401', fromId: 'CF-301', toId: 'C-401', phase: 'Hydrocarbon', spec: 'SS316L-150', mass: tc.reactorSlurry_tph * 0.94, rho: 945, dMass: t120.reactorSlurry_tph * 0.94, vTarg: 1.6, vMax: 2.6, temp: 10, pres: 1.8, co2: 0.1, h2o: 0.5, amine: 18.4, other: 81.0, mw: 0.02, active: !isArTrip }),
      mkStream({ id: 'S-09', code: 'NP', name: 'Stage-1 Cu NP Cake to Ultrasonic Hexane/DCHA Wash', fromId: 'CF-301', toId: 'M-301', phase: 'Liquid', spec: 'SS316L-150', mass: tc.reactorSlurry_tph * 0.06, rho: 1280, dMass: t120.reactorSlurry_tph * 0.06, vTarg: 1.0, vMax: 2.0, temp: 10, pres: 1.5, co2: 18.0, h2o: 0.5, amine: 21.5, other: 60.0, mw: 0.005, active: !isArTrip }),
      mkStream({ id: 'S-10', code: 'NP', name: 'Sonicated Hexane/DCHA Cu Slurry to Centrifuge CF-302', fromId: 'M-301', toId: 'CF-302', phase: 'Hydrocarbon', spec: 'SS316L-150', mass: tc.hexaneWash_tph + tc.reactorSlurry_tph * 0.06, rho: 715, dMass: t120.hexaneWash_tph + t120.reactorSlurry_tph * 0.06, vTarg: 1.5, vMax: 2.5, temp: 18, pres: 1.6, co2: 1.0, h2o: 0.1, amine: 11.9, other: 87.0, mw: 0.01, active: !isArTrip }),
      mkStream({ id: 'S-11', code: 'SOL', name: 'Spent Hexane/DCHA Wash to Recovery Column C-402', fromId: 'CF-302', toId: 'C-402', phase: 'Hydrocarbon', spec: 'SS316L-150', mass: tc.hexaneWash_tph * 0.96, rho: 695, dMass: t120.hexaneWash_tph * 0.96, vTarg: 1.6, vMax: 2.6, temp: 20, pres: 1.8, co2: 0.0, h2o: 0.1, amine: 11.4, other: 88.5, mw: 0.01, active: !isArTrip }),
      mkStream({ id: 'S-12', code: 'NP', name: 'Washed Cu Cake to Stage-3 Toluene/DCHA/DI H₂O Extractor', fromId: 'CF-302', toId: 'M-302', phase: 'Liquid', spec: 'HC276-150', mass: tc.reactorSlurry_tph * 0.04, rho: 1350, dMass: t120.reactorSlurry_tph * 0.04, vTarg: 1.0, vMax: 2.0, temp: 18, pres: 1.5, co2: 24.0, h2o: 0.1, amine: 25.9, other: 50.0, mw: 0.005, active: !isArTrip }),
      mkStream({ id: 'S-13', code: 'NP', name: '3-Phase Toluene/Aqueous/Cu Emulsion to CF-303', fromId: 'M-302', toId: 'CF-303', phase: 'Two-Phase', spec: 'HC276-150', mass: tc.tolueneWash_tph + tc.diWater_tph + tc.reactorSlurry_tph * 0.04, rho: 905, dMass: t120.tolueneWash_tph + t120.diWater_tph + t120.reactorSlurry_tph * 0.04, vTarg: 1.5, vMax: 2.6, temp: 20, pres: 1.6, co2: 0.5, h2o: 24.0, amine: 9.5, other: 66.0, mw: 0.01, active: !isArTrip }),
      mkStream({ id: 'S-14', code: 'PRD', name: isDry ? `Isolated Dry Metallic Cu(0) Nanopowder (${tc.particleSize_nm} nm)` : `Stabilized Cu NP Organic Ink (${tc.particleSize_nm} nm) to -5 °C TK-301`, fromId: 'CF-303', toId: 'TK-301', phase: 'Hydrocarbon', spec: 'SS316L-150', mass: tc.productDisp_tph, rho: isDry ? 2400 : 1080, dMass: Math.max(0.005, t120.productDisp_tph), vTarg: 1.0, vMax: 2.0, temp: -5, pres: 1.4, co2: isDry ? 94.0 : 22.0, h2o: 0.0, amine: isDry ? 6.0 : 12.0, other: isDry ? 0.0 : 66.0, mw: 0.005, active: !isArTrip, cv: 'ESDV-301', insul: 50 }),
      mkStream({ id: 'S-15', code: 'SOL', name: 'Recovered Vacuum Triglyme Overhead to E-401', fromId: 'C-401', toId: 'E-401', phase: 'Gas', spec: 'SS316L-150', mass: tc.triglymeRec_tph, rho: 1.25, dMass: Math.max(0.05, t120.triglymeRec_tph), vTarg: 16, vMax: 28, temp: 145, pres: 0.15, co2: 0.0, h2o: 0.2, amine: 16.8, other: 83.0, mw: tc.reboilerDuty_MW * 0.62, active: !isArTrip, insul: 50, rackOffset: 1.4, expLoop: true }),
      mkStream({ id: 'S-16', code: 'SOL', name: 'Condensed Anhydrous Triglyme/Ligands to TK-401', fromId: 'E-401', toId: 'TK-401', phase: 'Hydrocarbon', spec: 'SS316L-150', mass: tc.triglymeRec_tph, rho: 950, dMass: Math.max(0.05, t120.triglymeRec_tph), vTarg: 1.5, vMax: 2.5, temp: 38, pres: 1.5, co2: 0.0, h2o: 0.0, amine: 17.0, other: 83.0, mw: 0.02, active: !isArTrip, rackOffset: 0.8 }),
      mkStream({ id: 'S-17', code: 'SOL', name: 'Recycled Dry Triglyme / Solvents Back to V-101', fromId: 'TK-401', toId: 'V-101', phase: 'Hydrocarbon', spec: 'SS316L-150', mass: tc.triglymeRec_tph, rho: 950, dMass: Math.max(0.05, t120.triglymeRec_tph), vTarg: 1.5, vMax: 2.5, temp: 28, pres: 2.5, co2: 0.0, h2o: 0.0, amine: 17.0, other: 83.0, mw: 0.01, active: !isArTrip, cv: 'FCV-401', rackOffset: 1.6 }),
      mkStream({ id: 'S-18', code: 'SOL', name: 'Recycled Hexane/Toluene Wash Solvent to M-301', fromId: 'C-402', toId: 'M-301', phase: 'Hydrocarbon', spec: 'SS316L-150', mass: (tc.hexaneWash_tph + tc.tolueneWash_tph) * 0.94, rho: 775, dMass: Math.max(0.05, (t120.hexaneWash_tph + t120.tolueneWash_tph) * 0.94), vTarg: 1.5, vMax: 2.5, temp: 28, pres: 2.4, co2: 0.0, h2o: 0.0, amine: 10.0, other: 90.0, mw: 0.02, active: !isArTrip, rackOffset: 1.2 }),
      mkStream({ id: 'S-19', code: 'BRN', name: 'Cryo Brine Supply (-20 °C) to Quench HX E-201', fromId: 'CH-501', toId: 'E-201', phase: 'Utility', spec: 'CS150', mass: isChillFail ? 0 : Math.max(2.0, (tc.quenchDuty_MW * 3600) / (3.4 * 8)), rho: 1060, dMass: Math.max(2.0, (t120.quenchDuty_MW * 3600) / (3.4 * 8)), vTarg: 2.0, vMax: 3.0, temp: -20, pres: isChillFail ? 1.0 : 4.0, co2: 0.0, h2o: 55.0, amine: 0.0, other: 45.0, mw: tc.quenchDuty_MW, active: !isChillFail, insul: 75, rackOffset: 2.0 }),
      mkStream({ id: 'S-20', code: 'CWS', name: 'Cooling Water Supply Header to E-401 / CH-501', fromId: 'CT-501', toId: 'E-401', phase: 'Utility', spec: 'CS150-LINED', mass: tc.cwFlow_m3h, rho: 996, dMass: Math.max(5.0, t120.cwFlow_m3h), vTarg: 2.2, vMax: 3.0, temp: basis.cwSupplyTemp_C, pres: isChillFail ? 1.0 : 4.2, co2: 0.0, h2o: 100.0, amine: 0.0, other: 0.0, mw: tc.coolingDuty_MW, active: !isChillFail, rackOffset: 2.6 }),
      mkStream({ id: 'S-21', code: 'H2V', name: 'Argon-Diluted H₂ Off-Gas (<1% H₂) to Oxidizer V-501', fromId: 'M-302', toId: 'V-501', phase: 'Hydrogen', spec: 'SS316L-150', mass: (tc.h2Offgas_kgh + tc.argonPurge_kgh) / 1000, rho: 1.55, dMass: Math.max(0.05, (t120.h2Offgas_kgh + t120.argonPurge_kgh) / 1000), vTarg: 14, vMax: 24, temp: 25, pres: 1.15, co2: 0.0, h2o: 0.5, amine: 0.0, other: 99.5, mw: 0.02, active: !isBlocked, rackOffset: 2.2 }),
      mkStream({ id: 'S-22', code: 'RV', name: 'Reactor R-201 H₂/Solvent Relief to PSV-201', fromId: 'R-201', toId: 'PSV-201', phase: 'Hydrogen', spec: 'HC276-300', mass: tc.psvReliefLoad_tph, rho: 2.4, dMass: Math.max(0.2, maxPsvLoad), vTarg: 28, vMax: 55, temp: 65, pres: tc.psvRelievingP_bara, co2: 0.0, h2o: 0.5, amine: 2.5, other: 97.0, mw: 0.1, relief: true, active: tc.psvActive }),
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
          flangeRating: s.pipeSpec.includes('300') ? 'ASME 300# RF' : 'ASME 150# RF',
          nominalFlow_tph: s.massFlow_tph,
          maxFlow_tph: round(s.massFlow_tph * 1.25, 3),
          designPressure_bara: Math.max(fa.designPressure_bara, fb.designPressure_bara),
          designTemp_C: Math.max(fa.designTemp_C, fb.designTemp_C),
          coord3D: s.waypoints[Math.floor(s.waypoints.length / 2)] ?? { x: 0, y: 3.0, z: 0 },
        });
      }
    }

    const packages: SubPackageSummary[] = NANO_CU_PACKAGE_LIST.map((pid) => {
      const meta = NANO_CU_PACKAGE_META[pid];
      const pkgEq = equipment.filter((e) => e.subPackage === pid);
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, maxY = 4;
      for (const eq of pkgEq) {
        const hw = eq.geometry.boundingBox.width / 2 + 1.0;
        const hd = eq.geometry.boundingBox.depth / 2 + 1.0;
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
        totalThermalDuty_MW: round(pkgEq.reduce((a, e) => a + e.duty_MW, 0), 3),
        envelope3D: { minX: round(minX, 1), maxX: round(maxX, 1), minZ: round(minZ, 1), maxZ: round(maxZ, 1), maxY: round(maxY, 1), footprint_m2, volume_m3: round(footprint_m2 * maxY, 0) },
        ioCount: pkgEq.reduce((a, e) => a + e.instruments.length * 2, 0),
      };
    });

    const pec_kUSD = equipment.reduce((a, e) => a + e.capex_kUSD, 0);
    // Fine-chemical / ATEX modular Lang factor ~ 3.25
    const totalCapex_MUSD = round((pec_kUSD * 3.25) / 1000, 2);
    const allChecks = equipment.flatMap((e) => e.checks);

    const kpis: PlantKPIs = {
      // Store kg/h and kg/d in co2Captured_tph/tpd fields for unified multi-case display, while primaryProductValue carries exact units!
      co2Captured_tph: round(tc.cuNp_kgh, 2),       // kg/h Cu NPs
      co2Captured_tpd: round(tc.cuNp_kgd, 1),       // kg/day Cu NPs
      captureEfficiency_pct: round(basis.nanoCuYield_pct ?? 92, 1),
      reboilerDuty_MW: round(tc.reboilerDuty_MW, 3),
      lpSteamFlow_tph: round(tc.auxSteam_tph, 2),
      steamSavedByHP_pct: round(basis.nanoCuSolventRecycle_pct ?? 92, 1),
      heatPumpDuty_MW: round(tc.quenchDuty_MW, 3),  // Cryo Quench Duty (MWth)
      coolingDuty_MW: round(tc.coolingDuty_MW, 3),
      cwCirculation_m3h: round(tc.cwFlow_m3h, 1),
      cwMakeup_m3h: round(tc.cwMakeup_m3h, 2),
      totalPower_MW: round(tc.totalPower_MW, 3),
      co2CondPower_MW: round(tc.chillerPower_kW / 1000, 3),
      specificReboilerDuty_GJpt: tc.particleSize_nm, // Particle Diameter (nm)
      totalCapex_MUSD,
      psvReliefLoad_tph: round(tc.psvReliefLoad_tph, 2),
      psvOrificeLetter: psvOrifice.letter,
      warningCount: allChecks.filter((c) => c.severity === 'warning').length + streams.filter((s) => s.status === 'warning').length,
      criticalCount: allChecks.filter((c) => c.severity === 'critical').length + streams.filter((s) => s.status === 'critical').length,
      hardClashCount: clashes.filter((c) => c.severity === 'hard').length,
      softClashCount: clashes.filter((c) => c.severity === 'soft').length,
      maxStressRatio: round(Math.max(...streams.map((s) => s.stress.governingRatio), 0), 2),
      overstressedLineCount: streams.filter((s) => s.stress.governingRatio > 1.0).length,
      primaryProductLabel: 'Nano-Cu Product',
      primaryProductValue: `${round(tc.cuNp_kgd, 1)} kg/d Cu NPs (${tc.particleSize_nm} nm · Fuse ${tc.fusionTemp_C}°C)`,
      secondaryMetricLabel: 'CuCl₂ / NaBH₄ Feed',
      secondaryMetricValue: `${round(tc.cucl2_kgh, 1)} kg/h CuCl₂·2H₂O · ${round(tc.nabh4_kgh, 1)} kg/h NaBH₄`,
    };

    return { caseId: cid, equipment, streams, tiePoints, packages, clashes, kpis };
  };

  const allCases = {} as Record<OperatingCaseId, SolvedCaseSnapshot>;
  for (const c of NANO_CU_CASES) allCases[c.id] = buildSnapshot(c.id);

  return {
    plantId: 'NANO_CU',
    plantCode: 'Nano-Cu',
    plantTitle: 'Nano Copper Particles — CuCl₂ / NaBH₄ Dual-Amine Synthesis Plant',
    feedLabel: `${round(tNom.cucl2_kgh, 1)} kg/h CuCl₂·2H₂O + ${round(tNom.nabh4_kgh, 1)} kg/h NaBH₄ (Triglyme / Ar)`,
    productLabel: `${allCases[activeCaseId].kpis.co2Captured_tpd} kg/d Cu NPs (${tNom.particleSize_nm} nm)`,
    caseDefinitions: NANO_CU_CASES,
    basis,
    activeCaseId,
    active: allCases[activeCaseId],
    allCases,
  };
}
