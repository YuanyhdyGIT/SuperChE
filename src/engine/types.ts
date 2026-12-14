export type PlantId = 'AMINE_CO2CCS' | 'BIOGAS_SAF' | 'DAC_TSA' | 'NANO_CU';

export type OperatingCaseId =
  | 'NOMINAL'
  | 'TURNDOWN_50'
  | 'TURNUP_120'
  | 'SAFETY_BLOCKED_OUTLET'
  | 'SAFETY_CW_FAILURE'
  | 'SAFETY_FIRE'
  | 'SAFETY_COMP_TRIP';

export type SubPackageId = string;

export type CO2ExportMode = 'PIPELINE_150BAR' | 'LIQUEFACTION_MINUS28C';
export type SAFProductMode = 'MAX_SAF' | 'MAX_DIESEL_SAF';

export type NanoCuProductMode = 'ORGANIC_INK' | 'DRY_POWDER';

export type MaturityGate = 'WIP' | 'IFR' | 'IFA' | 'IFC';

export type EquipmentKind =
  | 'blower'
  | 'column'
  | 'exchanger'
  | 'reboiler'
  | 'vessel'
  | 'pump'
  | 'psv'
  | 'boiler'
  | 'heatpump'
  | 'coolingtower'
  | 'tank'
  | 'substation'
  | 'compressor'
  | 'dryer'
  | 'chiller'
  | 'bullet'
  | 'reactor'
  | 'turbine'
  | 'electrolyzer';

export type CheckSeverity = 'ok' | 'warning' | 'critical';

export interface DesignCheck {
  id: string;
  label: string;
  value: string;
  limit: string;
  severity: CheckSeverity;
  caseId: OperatingCaseId;
  detail: string;
}

export interface EngineeringFormula {
  name: string;
  expression: string;
  result: string;
  governingCase: OperatingCaseId;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface EquipmentGeometry {
  diameter_m?: number;
  height_m?: number;
  length_m?: number;
  width_m?: number;
  cells?: number;
  boundingBox: {
    width: number;
    height: number;
    depth: number;
  };
}

export interface EquipmentParamOverride {
  position?: Vec3;
  subPackage?: SubPackageId;
  material?: string;
  designMarginPct?: number;
  customTag?: string;
  hasBypassValve?: boolean;
  hasControlLoop?: boolean;
  insulation?: boolean;
}

export type PipeSupportType = 'ANCHOR' | 'GUIDE' | 'SHOE' | 'SPRING';

export interface PipeSupport {
  id: string;
  streamId: string;
  type: PipeSupportType;
  position: Vec3;
  segmentIndex: number;
  t: number;
  load_kN: number;
}

export interface PipeRouteOverride {
  customWaypoints?: Vec3[];
  rackElevationOffset_m?: number;
  lateralOffset_m?: number;
  hasExpansionLoop?: boolean;
  extraSupports?: { type: PipeSupportType; segmentIndex: number; t: number }[];
  insulation_mm?: number;
}

export interface PipeStressResult {
  streamId: string;
  thermalGrowth_mm: number;
  sustainedStress_MPa: number;
  allowableHot_MPa: number;
  sustainedRatio: number;
  expansionStress_MPa: number;
  allowableExpansion_MPa: number;
  expansionRatio: number;
  nozzleLoadRatio: number;
  maxSpan_m: number;
  allowableSpan_m: number;
  governingRatio: number;
  status: CheckSeverity;
  recommendation: string;
}

export interface ClashItem {
  id: string;
  severity: 'hard' | 'soft';
  entityAId: string;
  entityAType: 'equipment' | 'stream' | 'structure';
  entityBId: string;
  entityBType: 'equipment' | 'stream' | 'structure';
  position: Vec3;
  clearance_m: number;
  description: string;
  fixableStreamId?: string;
}

export interface EquipmentNode {
  id: string;
  tag: string;
  name: string;
  kind: EquipmentKind;
  subPackage: SubPackageId;
  position: Vec3;
  pfdPos: { x: number; y: number };
  material: string;
  designPressure_bara: number;
  designTemp_C: number;
  operatingPressure_bara: number;
  operatingTemp_C: number;
  duty_MW: number;
  power_kW: number;
  governingCase: OperatingCaseId;
  governingReason: string;
  capex_kUSD: number;
  geometry: EquipmentGeometry;
  parameters: Record<string, string | number>;
  formulas: EngineeringFormula[];
  checks: DesignCheck[];
  hasBypassValve: boolean;
  hasControlLoop: boolean;
  insulation: boolean;
  instruments: string[];
  nozzleCount: number;
  status: CheckSeverity;
  activeInMode?: boolean;
}

export type FluidPhase =
  | 'Gas'
  | 'Liquid'
  | 'Two-Phase'
  | 'Steam'
  | 'Utility'
  | 'Dense-Phase'
  | 'Cryo-Liquid'
  | 'Syngas'
  | 'Hydrocarbon'
  | 'Hydrogen'
  | 'Electrical';

export interface StreamEdge {
  id: string;
  lineNumber: string;
  name: string;
  fromId: string;
  toId: string;
  phase: FluidPhase;
  pipeSpec: string;
  nominalSize_in: number;
  nominalDN: number;
  insulation_mm: number;
  massFlow_tph: number;
  volFlow_m3h: number;
  temp_C: number;
  pressure_bara: number;
  velocity_ms: number;
  pressureDrop_bar: number;
  length_m: number;
  elbowCount: number;
  waypoints: Vec3[];
  supports: PipeSupport[];
  hasExpansionLoop: boolean;
  stress: PipeStressResult;
  co2_wtPct: number;
  h2o_wtPct: number;
  amine_wtPct: number;
  other_wtPct: number;
  compLabel?: string; // Optional plant-specific composition summary (e.g. CH4/CO2/H2/CO/SAF)
  enthalpy_MW: number;
  isTiePoint: boolean;
  tiePointId?: string;
  isReliefLine?: boolean;
  activeInCase: boolean;
  status: CheckSeverity;
  controlValveTag?: string;
}

export interface TiePoint {
  id: string;
  streamId: string;
  lineNumber: string;
  fluid: string;
  fromPackage: SubPackageId;
  toPackage: SubPackageId;
  fromTag: string;
  toTag: string;
  nominalSize_in: number;
  flangeRating: string;
  nominalFlow_tph: number;
  maxFlow_tph: number;
  designPressure_bara: number;
  designTemp_C: number;
  coord3D: Vec3;
}

export interface SubPackageSummary {
  id: SubPackageId;
  name: string;
  shortName: string;
  color: string;
  vendorCategory: string;
  selectedVendor: string;
  vendorOptions: string[];
  scopeDescription: string;
  equipmentIds: string[];
  tiePointsIn: TiePoint[];
  tiePointsOut: TiePoint[];
  totalCapex_kUSD: number;
  totalPower_kW: number;
  totalThermalDuty_MW: number;
  envelope3D: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    maxY: number;
    footprint_m2: number;
    volume_m3: number;
  };
  ioCount: number;
}

export interface DesignBasis {
  // --- Amine-CO2CCS Drivers ---
  flueGasFlow_tph: number;
  flueGasCO2_wtPct: number;
  flueGasTemp_C: number;
  captureTarget_pct: number;
  amineConc_wtPct: number;
  leanLoading: number;
  richLoading: number;
  crossApproachDT_C: number;
  specificReboilerDuty_GJpt: number;
  heatPumpEnabled: boolean;
  heatPumpShare_pct: number;
  heatPumpCOP: number;
  cwSupplyTemp_C: number;
  cwDeltaT_C: number;
  designMargin_pct: number;
  stripperPressure_bara: number;
  co2ExportMode: CO2ExportMode;
  pipelineExportP_bara: number;

  // --- Biogas-SAF Drivers (optional / defaulted for Biogas-SAF plant) ---
  biogasFlow_Nm3h?: number; // Default 10,000 Nm3/h
  biogasCH4_volPct?: number; // Default 60%
  reformerTemp_C?: number; // Default 880 C
  ftPressure_bara?: number; // Default 22 bara
  ftCOConversion_pct?: number; // Default 78%
  greenH2BoostEnabled?: boolean; // Toggle EL-601 Electrolyzer Carbon-Utilization Boost
  greenH2Boost_MW?: number; // Electrolyzer size, default 18 MWe
  safProductMode?: SAFProductMode; // MAX_SAF vs MAX_DIESEL_SAF

  // --- DAC-TSA (Solid-Sorbent Temperature-Vacuum Swing Adsorption) Drivers ---
  dacTarget_tpd?: number;            // Nominal CO2 removal capacity, default 100 TPD (~36.5 ktCO2/yr)
  ambientCO2_ppm?: number;           // Atmospheric CO2 concentration, default 450 ppmv
  ambientTemp_C?: number;            // Design ambient air temp, default 15 C
  ambientRH_pct?: number;            // Design ambient relative humidity, default 75%
  dacCaptureFrac_pct?: number;       // Single-pass air contactor CO2 capture efficiency, default 60%
  desorptionTemp_C?: number;         // Solid amine TVSA regeneration temp, default 95 C
  desorptionVac_bara?: number;       // Vacuum swing desorption pressure, default 0.20 bara
  sorbentCycle_min?: number;         // Full adsorption-desorption-cooling cycle time, default 60 min
  sorbentWorkingCap_molkg?: number;  // Cyclic CO2 working capacity, default 1.20 mol CO2/kg sorbent
  dacThermalEnergy_GJpt?: number;    // Specific low-grade desorption heat duty, default 8.0 GJth/tCO2
  dacElecEnergy_kWhpt?: number;      // Base electric consumption (fans+vac+comp), default 450 kWhe/tCO2
  dacHeatPumpEnabled?: boolean;      // High-temp Heat Pump (COP 2.8) for 100% electrified DAC

  // --- Nano-Cu (US 9,378,861 B2: CuCl2·2H2O + NaBH4 in Triglyme w/ DBEDA + n-Nonylamine) Drivers ---
  nanoCuTarget_kgd?: number;         // Nominal Cu nanoparticle production capacity, default 100 kg/day (33 t/yr)
  nabh4ToCuRatio?: number;           // Molar ratio NaBH4 / CuCl2·2H2O, default 3.4 mol/mol (Patent Ex. I)
  nanoCuReactionTemp_C?: number;     // Separate preheat & reduction temp (30-50 C; 30-45 C -> 1-5 nm), default 40 C
  nanoCuQuenchTemp_C?: number;       // Rapid quench temp to stop Ostwald ripening, default -10 C
  nanoCuYield_pct?: number;          // Overall Cu(II) -> isolated metallic Cu(0) NP yield, default 92%
  nanoCuSolventRecycle_pct?: number; // Triglyme / Hexane / Toluene vacuum distillation recovery, default 92%
  nanoCuLigandRatio?: number;        // Vol ratio N,N'-di-t-butylethylenediamine : n-Nonylamine (1:1 to 2:1), default 1.25
  nanoCuProductMode?: NanoCuProductMode; // ORGANIC_INK (toluene/DCHA dispersion @ -5C) vs DRY_POWDER (Ar sealed)
}

export interface CaseDefinition {
  id: OperatingCaseId;
  code: string;
  label: string;
  shortLabel: string;
  category: 'normal' | 'turndown' | 'turnup' | 'safety';
  loadFactor: number;
  description: string;
  color: string;
}

export interface PlantKPIs {
  co2Captured_tph: number; // In Biogas-SAF: SAF + Distillate total liquid product (t/h)
  co2Captured_tpd: number; // In Biogas-SAF: SAF + Distillate TPD
  captureEfficiency_pct: number; // In Biogas-SAF: Overall Carbon-to-Liquids Efficiency %
  reboilerDuty_MW: number; // In Biogas-SAF: Reformer + FT Steam Heat Duty (MWth)
  lpSteamFlow_tph: number; // In Biogas-SAF: Net Export/Internal MP Steam (t/h)
  steamSavedByHP_pct: number; // In Biogas-SAF: Power Offset by Steam Turbine %
  heatPumpDuty_MW: number; // In Biogas-SAF: FT Reactor Exothermic Steam Gen (MWth)
  coolingDuty_MW: number;
  cwCirculation_m3h: number;
  cwMakeup_m3h: number;
  totalPower_MW: number;
  co2CondPower_MW: number; // In Biogas-SAF: Electrolyzer / Compression Power (MWe)
  specificReboilerDuty_GJpt: number; // In Biogas-SAF: Overall Thermal Efficiency (% LHV)
  totalCapex_MUSD: number;
  psvReliefLoad_tph: number;
  psvOrificeLetter: string;
  warningCount: number;
  criticalCount: number;
  hardClashCount: number;
  softClashCount: number;
  maxStressRatio: number;
  overstressedLineCount: number;
  // Plant-agnostic primary product display helpers
  primaryProductLabel?: string; // "CO₂ Captured" vs "SAF (Jet-A1) Output"
  primaryProductValue?: string; // "499.5 TPD" vs "36,400 L/d (27.8 TPD)"
  secondaryMetricLabel?: string;
  secondaryMetricValue?: string;
}

export interface SolvedCaseSnapshot {
  caseId: OperatingCaseId;
  equipment: EquipmentNode[];
  streams: StreamEdge[];
  tiePoints: TiePoint[];
  packages: SubPackageSummary[];
  clashes: ClashItem[];
  kpis: PlantKPIs;
}

export interface SolvedPlantModel {
  plantId: PlantId;
  plantCode: string; // "Amine-CO2CCS" or "Biogas-SAF"
  plantTitle: string;
  feedLabel: string;
  productLabel: string;
  caseDefinitions: CaseDefinition[];
  basis: DesignBasis;
  activeCaseId: OperatingCaseId;
  active: SolvedCaseSnapshot;
  allCases: Record<OperatingCaseId, SolvedCaseSnapshot>;
}

export interface EngineeringBranch {
  id: string;
  plantId: PlantId;
  name: string;
  revCode: string;
  gate: MaturityGate;
  description: string;
  timestamp: string;
  basis: DesignBasis;
  overrides: Record<string, EquipmentParamOverride>;
  routeOverrides: Record<string, PipeRouteOverride>;
  vendorSelections: Record<SubPackageId, string>;
}
