import {
  BIOGAS_SAF_CASES,
  BIOGAS_SAF_DEFAULT_VENDORS,
  BIOGAS_SAF_INITIAL_BRANCHES,
  BIOGAS_SAF_PACKAGE_LIST,
  BIOGAS_SAF_PACKAGE_META,
  solveBiogasSafModel,
} from './biogasSafSolver';
import {
  DAC_TSA_CASES,
  DAC_TSA_DEFAULT_VENDORS,
  DAC_TSA_INITIAL_BRANCHES,
  DAC_TSA_PACKAGE_LIST,
  DAC_TSA_PACKAGE_META,
  solveDacTsaModel,
} from './dacTsaSolver';
import {
  NANO_CU_CASES,
  NANO_CU_DEFAULT_VENDORS,
  NANO_CU_INITIAL_BRANCHES,
  NANO_CU_PACKAGE_LIST,
  NANO_CU_PACKAGE_META,
  solveNanoCuModel,
} from './nanoCuSolver';
import {
  DEFAULT_DESIGN_BASIS,
  DEFAULT_VENDOR_SELECTIONS,
  INITIAL_BRANCHES,
  OPERATING_CASES,
  SUB_PACKAGE_LIST,
  SUB_PACKAGE_META,
  SubPackageMeta,
} from './constants';
import { solvePlantModel } from './plantSolver';
import {
  CaseDefinition,
  DesignBasis,
  EngineeringBranch,
  EquipmentParamOverride,
  OperatingCaseId,
  PipeRouteOverride,
  PlantId,
  SolvedPlantModel,
  SubPackageId,
} from './types';

export interface PlantTemplateInfo {
  id: PlantId;
  code: string;
  name: string;
  tagline: string;
  defaultSelectedId: string;
  cases: CaseDefinition[];
  packageList: SubPackageId[];
  packageMeta: Record<string, SubPackageMeta>;
  defaultVendors: Record<SubPackageId, string>;
  initialBranches: EngineeringBranch[];
}

export const PLANT_TEMPLATES: Record<PlantId, PlantTemplateInfo> = {
  AMINE_CO2CCS: {
    id: 'AMINE_CO2CCS',
    code: 'Amine-CO2CCS',
    name: 'Amine CO₂ Capture & CCUS (500 TPD)',
    tagline: 'Post-Combustion Amine + Heat Pump + Dual-Mode CO₂ Export',
    defaultSelectedId: 'C-102',
    cases: OPERATING_CASES,
    packageList: SUB_PACKAGE_LIST,
    packageMeta: SUB_PACKAGE_META,
    defaultVendors: DEFAULT_VENDOR_SELECTIONS,
    initialBranches: INITIAL_BRANCHES,
  },
  BIOGAS_SAF: {
    id: 'BIOGAS_SAF',
    code: 'Biogas-SAF',
    name: 'Biogas-to-SAF (Bio-FT Jet-A1)',
    tagline: 'Biogas Reforming + Cobalt FT + Hydrocracking + Green H₂ Boost',
    defaultSelectedId: 'R-301',
    cases: BIOGAS_SAF_CASES,
    packageList: BIOGAS_SAF_PACKAGE_LIST,
    packageMeta: BIOGAS_SAF_PACKAGE_META,
    defaultVendors: BIOGAS_SAF_DEFAULT_VENDORS,
    initialBranches: BIOGAS_SAF_INITIAL_BRANCHES,
  },
  DAC_TSA: {
    id: 'DAC_TSA',
    code: 'DAC-TSA',
    name: 'Direct Air Capture — Solid-Sorbent TVSA (100 TPD)',
    tagline: '450 ppmv Air (15 °C, 75% RH) · 60% Capture · Solid-Amine TVSA (8.0 GJ/tCO₂)',
    defaultSelectedId: 'A-102',
    cases: DAC_TSA_CASES,
    packageList: DAC_TSA_PACKAGE_LIST,
    packageMeta: DAC_TSA_PACKAGE_META,
    defaultVendors: DAC_TSA_DEFAULT_VENDORS,
    initialBranches: DAC_TSA_INITIAL_BRANCHES,
  },
  NANO_CU: {
    id: 'NANO_CU',
    code: 'Nano-Cu',
    name: 'Nano Copper Particles — CuCl₂ / NaBH₄ Synthesis (100 kg/d)',
    tagline: 'US 9,378,861 B2 · CuCl₂·2H₂O + NaBH₄ in Triglyme · Dual-Amine 1–5 nm Cu NPs · -10 °C Quench',
    defaultSelectedId: 'R-201',
    cases: NANO_CU_CASES,
    packageList: NANO_CU_PACKAGE_LIST,
    packageMeta: NANO_CU_PACKAGE_META,
    defaultVendors: NANO_CU_DEFAULT_VENDORS,
    initialBranches: NANO_CU_INITIAL_BRANCHES,
  },
};

export const PLANT_LIST: PlantTemplateInfo[] = [
  PLANT_TEMPLATES.AMINE_CO2CCS,
  PLANT_TEMPLATES.BIOGAS_SAF,
  PLANT_TEMPLATES.DAC_TSA,
  PLANT_TEMPLATES.NANO_CU,
];

export function solvePlant(
  plantId: PlantId,
  basis: DesignBasis,
  activeCaseId: OperatingCaseId,
  overrides: Record<string, EquipmentParamOverride>,
  vendorSelections: Record<SubPackageId, string>,
  routeOverrides: Record<string, PipeRouteOverride> = {}
): SolvedPlantModel {
  if (plantId === 'BIOGAS_SAF') {
    return solveBiogasSafModel(basis, activeCaseId, overrides, vendorSelections, routeOverrides);
  }
  if (plantId === 'DAC_TSA') {
    return solveDacTsaModel(basis, activeCaseId, overrides, vendorSelections, routeOverrides);
  }
  if (plantId === 'NANO_CU') {
    return solveNanoCuModel(basis, activeCaseId, overrides, vendorSelections, routeOverrides);
  }
  return solvePlantModel(basis, activeCaseId, overrides, vendorSelections, routeOverrides);
}

export function getPackageColor(model: SolvedPlantModel, pkgId: SubPackageId): string {
  const found = model.active.packages.find((p) => p.id === pkgId);
  if (found) return found.color;
  return (
    SUB_PACKAGE_META[pkgId]?.color ??
    BIOGAS_SAF_PACKAGE_META[pkgId]?.color ??
    DAC_TSA_PACKAGE_META[pkgId]?.color ??
    NANO_CU_PACKAGE_META[pkgId]?.color ??
    '#3b82f6'
  );
}

export function getCaseDef(model: SolvedPlantModel, caseId: OperatingCaseId): CaseDefinition {
  return (
    model.caseDefinitions.find((c) => c.id === caseId) ??
    model.caseDefinitions[0]
  );
}

export function getDefaultBasisForPlant(plantId: PlantId): DesignBasis {
  if (plantId === 'BIOGAS_SAF') {
    return {
      ...DEFAULT_DESIGN_BASIS,
      biogasFlow_Nm3h: 10000,
      biogasCH4_volPct: 60,
      reformerTemp_C: 880,
      ftPressure_bara: 22,
      ftCOConversion_pct: 78,
      greenH2BoostEnabled: true,
      greenH2Boost_MW: 18,
      safProductMode: 'MAX_SAF',
    };
  }
  return { ...DEFAULT_DESIGN_BASIS };
}
