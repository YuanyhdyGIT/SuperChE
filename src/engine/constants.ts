import {
  CaseDefinition,
  DesignBasis,
  EngineeringBranch,
  OperatingCaseId,
  SubPackageId,
} from './types';

export const DEFAULT_DESIGN_BASIS: DesignBasis = {
  flueGasFlow_tph: 125,
  flueGasCO2_wtPct: 18.5,
  flueGasTemp_C: 110,
  captureTarget_pct: 90,
  amineConc_wtPct: 30,
  leanLoading: 0.22,
  richLoading: 0.48,
  crossApproachDT_C: 10,
  specificReboilerDuty_GJpt: 3.2,
  heatPumpEnabled: true,
  heatPumpShare_pct: 35,
  heatPumpCOP: 3.2,
  cwSupplyTemp_C: 28,
  cwDeltaT_C: 10,
  designMargin_pct: 15,
  stripperPressure_bara: 1.9,
  co2ExportMode: 'PIPELINE_150BAR',
  pipelineExportP_bara: 150,
  biogasFlow_Nm3h: 10000,
  biogasCH4_volPct: 60,
  reformerTemp_C: 880,
  ftPressure_bara: 22,
  ftCOConversion_pct: 78,
  greenH2BoostEnabled: true,
  greenH2Boost_MW: 18,
  safProductMode: 'MAX_SAF',
  dacTarget_tpd: 100,
  ambientCO2_ppm: 450,
  ambientTemp_C: 15,
  ambientRH_pct: 75,
  dacCaptureFrac_pct: 60,
  desorptionTemp_C: 95,
  desorptionVac_bara: 0.2,
  sorbentCycle_min: 60,
  sorbentWorkingCap_molkg: 1.2,
  dacThermalEnergy_GJpt: 8.0,
  dacElecEnergy_kWhpt: 450,
  dacHeatPumpEnabled: true,
  nanoCuTarget_kgd: 100,
  nabh4ToCuRatio: 3.4,
  nanoCuReactionTemp_C: 40,
  nanoCuQuenchTemp_C: -10,
  nanoCuYield_pct: 92,
  nanoCuSolventRecycle_pct: 92,
  nanoCuLigandRatio: 1.25,
  nanoCuProductMode: 'ORGANIC_INK',
};

export const OPERATING_CASES: CaseDefinition[] = [
  {
    id: 'NOMINAL',
    code: 'CASE-100',
    label: 'Nominal Operation (100%)',
    shortLabel: 'Nominal 100%',
    category: 'normal',
    loadFactor: 1.0,
    description: 'Steady-state nameplate CCUS operation (~500 TPD CO₂ capture & conditioning). Sets baseline OPEX.',
    color: '#10b981',
  },
  {
    id: 'TURNDOWN_50',
    code: 'CASE-050',
    label: 'Turndown Operation (50%)',
    shortLabel: 'Turndown 50%',
    category: 'turndown',
    loadFactor: 0.5,
    description: 'Low load (50%). Evaluates column weeping, rich pump min-flow recycle, and CO₂ compressor anti-surge.',
    color: '#38bdf8',
  },
  {
    id: 'TURNUP_120',
    code: 'CASE-120',
    label: 'Turn-Up / Peak Design (120%)',
    shortLabel: 'Turn-Up 120%',
    category: 'turnup',
    loadFactor: 1.2,
    description: 'Peak capacity (120%). Governs column diameter, compressor driver power, heat transfer area, and pipe velocity.',
    color: '#f59e0b',
  },
  {
    id: 'SAFETY_BLOCKED_OUTLET',
    code: 'SAFE-BO',
    label: 'Safety: Blocked Stripper Outlet',
    shortLabel: 'Safety: Blocked Outlet',
    category: 'safety',
    loadFactor: 1.0,
    description: 'Stripper overhead valve closes at full reboiler duty. PSV-103 relieves vapor at 110% MAWP.',
    color: '#ef4444',
  },
  {
    id: 'SAFETY_CW_FAILURE',
    code: 'SAFE-CWF',
    label: 'Safety: Cooling Water Failure',
    shortLabel: 'Safety: CW Failure',
    category: 'safety',
    loadFactor: 1.0,
    description: 'Loss of CW circulation (P-401 trip). Condenser E-103 & Compressor Intercoolers lose cooling; PSV-103 lifts.',
    color: '#f97316',
  },
  {
    id: 'SAFETY_FIRE',
    code: 'SAFE-FIRE',
    label: 'Safety: External Pool Fire (API 521)',
    shortLabel: 'Safety: Fire Case',
    category: 'safety',
    loadFactor: 1.0,
    description: 'External pool fire enveloping Stripper C-103 wetted surface area (API 521). Vaporizes solvent at 121% MAWP.',
    color: '#dc2626',
  },
  {
    id: 'SAFETY_COMP_TRIP',
    code: 'SAFE-CTRIP',
    label: 'Safety: CO₂ Compressor Trip / Blocked Discharge',
    shortLabel: 'Safety: Comp. Trip',
    category: 'safety',
    loadFactor: 1.0,
    description: 'Downstream CO₂ compressor K-601 trips or pipeline ESDV closes; anti-surge recycle opens & Stripper PSV-103 vents.',
    color: '#e11d48',
  },
];

export const CASE_MAP: Record<OperatingCaseId, CaseDefinition> = Object.fromEntries(
  OPERATING_CASES.map((c) => [c.id, c])
) as Record<OperatingCaseId, CaseDefinition>;

export interface SubPackageMeta {
  id: SubPackageId;
  name: string;
  shortName: string;
  color: string;
  vendorCategory: string;
  defaultVendor: string;
  vendorOptions: string[];
  scopeDescription: string;
}

export const SUB_PACKAGE_META: Record<SubPackageId, SubPackageMeta> = {
  CORE: {
    id: 'CORE',
    name: 'CO₂ Capture Core (ISBL)',
    shortName: 'Capture Core',
    color: '#3b82f6',
    vendorCategory: 'Process Licensor / Modular EPC',
    defaultVendor: 'Aker-Style Modular Capture EPC',
    vendorOptions: [
      'Aker-Style Modular Capture EPC',
      'MHI / Shell Licensed Core Skid',
      'In-House EPC Stick-Built',
    ],
    scopeDescription:
      'Flue gas conditioning, amine absorption/stripping columns, lean-rich heat exchange, circulation pumps, and relief protection.',
  },
  CO2_COND: {
    id: 'CO2_COND',
    name: 'CO₂ Compression & Conditioning',
    shortName: 'CO₂ Conditioning',
    color: '#ec4899',
    vendorCategory: 'Turbomachinery & CCUS Conditioning OEM',
    defaultVendor: 'MAN Energy Solutions / Baker Hughes CO₂ Train',
    vendorOptions: [
      'MAN Energy Solutions / Baker Hughes CO₂ Train',
      'Siemens Energy + Chart Cryogenic Liquefaction',
      'Atlas Copco Integrally Geared + Air Liquide Skid',
    ],
    scopeDescription:
      'Multi-stage CO₂ compression, dehydration (<30 ppmv H₂O), and dual-mode export conditioning (150 bara dense-phase pipeline OR -28°C ship/truck liquefaction & bullet storage).',
  },
  STEAM: {
    id: 'STEAM',
    name: 'LP Steam & Condensate Package',
    shortName: 'Steam System',
    color: '#f97316',
    vendorCategory: 'Packaged Boiler & Steam OEM',
    defaultVendor: 'Cleaver-Brooks / Bosch Industrial Steam',
    vendorOptions: [
      'Cleaver-Brooks / Bosch Industrial Steam',
      'Host Site Steam Extraction Letdown',
      'Babcock Packaged Boiler Skid',
    ],
    scopeDescription:
      'Saturated LP steam generation/letdown station (3.5 bara) supplying stripper reboiler duty plus closed-loop hot condensate recovery.',
  },
  HEATPUMP: {
    id: 'HEATPUMP',
    name: 'Industrial Heat Pump / MVR Package',
    shortName: 'Heat Pump',
    color: '#a855f7',
    vendorCategory: 'High-Temp Heat Pump / Turbomachinery OEM',
    defaultVendor: 'MAN / Siemens Industrial Heat Pump',
    vendorOptions: [
      'MAN / Siemens Industrial Heat Pump',
      'Kobelco / Spilling MVR Steam Compressor',
      'Oilon / Turboden High-Temp HP Skid',
    ],
    scopeDescription:
      'Mechanical vapor recompression & waste-heat upgrading unit recovering low-grade heat from stripper overhead/lean amine into LP steam.',
  },
  COOLING: {
    id: 'COOLING',
    name: 'Cooling Tower & CW Circulation',
    shortName: 'Cooling Tower',
    color: '#06b6d4',
    vendorCategory: 'Evaporative Cooling System OEM',
    defaultVendor: 'SPX Marley / Evapco Modular FRP',
    vendorOptions: [
      'SPX Marley / Evapco Modular FRP',
      'BAC Hybrid Dry/Wet Cooling Skid',
      'Air-Cooled Fin-Fan Bank Alternative',
    ],
    scopeDescription:
      'Modular induced-draft cooling tower cells, basin, make-up/blowdown chemistry control, and main CW circulation pumping skid.',
  },
  UTILITIES: {
    id: 'UTILITIES',
    name: 'Utilities & Balance of Plant (OSBL)',
    shortName: 'Utilities & BoP',
    color: '#10b981',
    vendorCategory: 'Utilities & E-House Contractor',
    defaultVendor: 'Schneider / ABB E-House + Tankage',
    vendorOptions: [
      'Schneider / ABB E-House + Tankage',
      'Regional BoP Modular Integrator',
      'Owner-Supplied Tie-In Utilities',
    ],
    scopeDescription:
      'Amine storage & make-up tankage, instrument air/nitrogen blanketing, and MV/LV electrical substation feeding all plant motors.',
  },
};

export const SUB_PACKAGE_LIST: SubPackageId[] = [
  'CORE',
  'CO2_COND',
  'STEAM',
  'HEATPUMP',
  'COOLING',
  'UTILITIES',
];

export const DEFAULT_VENDOR_SELECTIONS: Record<SubPackageId, string> = {
  CORE: SUB_PACKAGE_META.CORE.defaultVendor,
  CO2_COND: SUB_PACKAGE_META.CO2_COND.defaultVendor,
  STEAM: SUB_PACKAGE_META.STEAM.defaultVendor,
  HEATPUMP: SUB_PACKAGE_META.HEATPUMP.defaultVendor,
  COOLING: SUB_PACKAGE_META.COOLING.defaultVendor,
  UTILITIES: SUB_PACKAGE_META.UTILITIES.defaultVendor,
};

export const INITIAL_BRANCHES: EngineeringBranch[] = [
  {
    id: 'branch-opt-a',
    plantId: 'AMINE_CO2CCS',
    name: 'opt-a-pipeline-150bar',
    revCode: 'REV 0A',
    gate: 'IFR',
    description:
      '500 TPD Amine-CO2CCS Baseline — 35% Heat Pump integration + 4-stage CO₂ Compressor + 150 bara Dense-Phase Pipeline export.',
    timestamp: '2026-12-10 16:00',
    basis: { ...DEFAULT_DESIGN_BASIS, co2ExportMode: 'PIPELINE_150BAR' },
    overrides: {},
    routeOverrides: {},
    vendorSelections: { ...DEFAULT_VENDOR_SELECTIONS },
  },
  {
    id: 'branch-opt-b',
    plantId: 'AMINE_CO2CCS',
    name: 'opt-b-liquefaction-ship',
    revCode: 'REV 0B',
    gate: 'WIP',
    description:
      '500 TPD Ship/Truck Liquefaction Option — 2-stage CO₂ Compressor + -28°C NH₃ Liquefier + 48h Refrigerated Bullet Storage.',
    timestamp: '2026-12-10 16:45',
    basis: { ...DEFAULT_DESIGN_BASIS, co2ExportMode: 'LIQUEFACTION_MINUS28C' },
    overrides: {},
    routeOverrides: {},
    vendorSelections: {
      ...DEFAULT_VENDOR_SELECTIONS,
      CO2_COND: 'Siemens Energy + Chart Cryogenic Liquefaction',
    },
  },
  {
    id: 'branch-opt-c',
    plantId: 'AMINE_CO2CCS',
    name: 'opt-c-no-heatpump-steam',
    revCode: 'REV 0C',
    gate: 'WIP',
    description:
      'Conventional Steam-Only Option — Heat Pump bypassed (100% LP Steam Boiler), larger Cooling Tower, lower electrical load.',
    timestamp: '2026-12-10 17:10',
    basis: {
      ...DEFAULT_DESIGN_BASIS,
      heatPumpEnabled: false,
      co2ExportMode: 'PIPELINE_150BAR',
    },
    overrides: {},
    routeOverrides: {},
    vendorSelections: { ...DEFAULT_VENDOR_SELECTIONS },
  },
];

export const STANDARD_NPS_INCHES = [
  2, 3, 4, 6, 8, 10, 12, 14, 16, 18, 20, 24, 30, 36, 42, 48, 54, 60,
  66, 72, 84, 96, 108, 120, 132, 144, 156, 168, 180, 192, 204, 216, 228, 240,
  264, 288, 300, 324, 348, 360, 384, 408, 420, 444, 468, 480, 504, 528, 540, 564, 588, 600,
];

export function npsToDN(nps: number): number {
  const map: Record<number, number> = {
    2: 50,
    3: 80,
    4: 100,
    6: 150,
    8: 200,
    10: 250,
    12: 300,
    14: 350,
    16: 400,
    18: 450,
    20: 500,
    24: 600,
    30: 750,
    36: 900,
    42: 1050,
    48: 1200,
    54: 1350,
    60: 1500,
  };
  return map[nps] ?? Math.round(nps * 25);
}

// API 526 Standard Orifice Effective Areas (cm²)
export const API_526_ORIFICES: { letter: string; area_cm2: number }[] = [
  { letter: 'D', area_cm2: 0.71 },
  { letter: 'E', area_cm2: 1.265 },
  { letter: 'F', area_cm2: 1.981 },
  { letter: 'G', area_cm2: 3.245 },
  { letter: 'H', area_cm2: 5.065 },
  { letter: 'J', area_cm2: 8.303 },
  { letter: 'K', area_cm2: 11.86 },
  { letter: 'L', area_cm2: 18.41 },
  { letter: 'M', area_cm2: 23.23 },
  { letter: 'N', area_cm2: 28.0 },
  { letter: 'P', area_cm2: 41.16 },
  { letter: 'Q', area_cm2: 71.29 },
  { letter: 'R', area_cm2: 103.2 },
  { letter: 'T', area_cm2: 167.7 },
];
