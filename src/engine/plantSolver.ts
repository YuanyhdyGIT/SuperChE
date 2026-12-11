import {
  API_526_ORIFICES,
  CASE_MAP,
  OPERATING_CASES,
  STANDARD_NPS_INCHES,
  SUB_PACKAGE_LIST,
  SUB_PACKAGE_META,
  npsToDN,
} from './constants';
import {
  buildPipeSupports,
  buildPipeWaypoints,
  detectPlantClashes,
  evaluatePipeStress,
} from './pipingCadEngine';
import {
  CheckSeverity,
  DesignBasis,
  DesignCheck,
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

interface DefaultNodeSpec {
  id: string;
  tag: string;
  name: string;
  subPackage: SubPackageId;
  position: Vec3;
  pfdPos: { x: number; y: number };
  material: string;
}

export const DEFAULT_NODE_SPECS: Record<string, DefaultNodeSpec> = {
  'B-101': {
    id: 'B-101',
    tag: 'B-101',
    name: 'Flue Gas Booster Blower',
    subPackage: 'CORE',
    position: { x: -21, y: 0, z: -4 },
    pfdPos: { x: 75, y: 270 },
    material: 'SS316L',
  },
  'C-101': {
    id: 'C-101',
    tag: 'C-101',
    name: 'Direct Contact Cooler (DCC)',
    subPackage: 'CORE',
    position: { x: -14, y: 0, z: -4 },
    pfdPos: { x: 185, y: 255 },
    material: 'SS316L / FRP',
  },
  'C-102': {
    id: 'C-102',
    tag: 'C-102',
    name: 'CO₂ Absorber Column',
    subPackage: 'CORE',
    position: { x: -6, y: 0, z: -4 },
    pfdPos: { x: 310, y: 235 },
    material: 'SS316L Clad',
  },
  'P-101': {
    id: 'P-101',
    tag: 'P-101',
    name: 'Rich Amine Circulation Pump',
    subPackage: 'CORE',
    position: { x: -2.5, y: 0, z: 2.5 },
    pfdPos: { x: 410, y: 365 },
    material: 'SS316L',
  },
  'E-101': {
    id: 'E-101',
    tag: 'E-101',
    name: 'Lean/Rich Cross Heat Exchanger',
    subPackage: 'CORE',
    position: { x: 2.5, y: 0, z: 2.5 },
    pfdPos: { x: 525, y: 330 },
    material: 'SS316L Plate',
  },
  'C-103': {
    id: 'C-103',
    tag: 'C-103',
    name: 'Amine Stripper / Regenerator',
    subPackage: 'CORE',
    position: { x: 6.5, y: 0, z: -4.5 },
    pfdPos: { x: 645, y: 245 },
    material: 'SS316L',
  },
  'PSV-103': {
    id: 'PSV-103',
    tag: 'PSV-103',
    name: 'Stripper Pressure Safety Valve',
    subPackage: 'CORE',
    position: { x: 6.5, y: 18, z: -4.5 },
    pfdPos: { x: 645, y: 92 },
    material: 'SS316L / Inconel',
  },
  'E-102': {
    id: 'E-102',
    tag: 'E-102',
    name: 'Stripper Kettle Reboiler',
    subPackage: 'CORE',
    position: { x: 11.5, y: 0, z: -2.5 },
    pfdPos: { x: 775, y: 350 },
    material: 'SS316L / CS Shell',
  },
  'E-103': {
    id: 'E-103',
    tag: 'E-103',
    name: 'Stripper Overhead Condenser',
    subPackage: 'CORE',
    position: { x: 5.5, y: 0, z: -10.5 },
    pfdPos: { x: 755, y: 165 },
    material: 'SS316L',
  },
  'V-101': {
    id: 'V-101',
    tag: 'V-101',
    name: 'Stripper Reflux Drum',
    subPackage: 'CORE',
    position: { x: 10.5, y: 0, z: -10.5 },
    pfdPos: { x: 860, y: 165 },
    material: 'SS316L',
  },
  'P-102': {
    id: 'P-102',
    tag: 'P-102',
    name: 'Lean Amine Booster Pump',
    subPackage: 'CORE',
    position: { x: 5.5, y: 0, z: 6.5 },
    pfdPos: { x: 525, y: 455 },
    material: 'SS316L',
  },
  'E-104': {
    id: 'E-104',
    tag: 'E-104',
    name: 'Lean Amine Trim Cooler',
    subPackage: 'CORE',
    position: { x: -1.5, y: 0, z: 6.5 },
    pfdPos: { x: 395, y: 465 },
    material: 'SS316L Plate',
  },
  // --- PKG 6: Dual-Mode CO₂ Compression & Conditioning Train (North-East) ---
  'K-601': {
    id: 'K-601',
    tag: 'K-601',
    name: 'Integrally Geared CO₂ Compressor',
    subPackage: 'CO2_COND',
    position: { x: 10, y: 0, z: -17.5 },
    pfdPos: { x: 860, y: 68 },
    material: 'SS316L / 17-4PH',
  },
  'D-601': {
    id: 'D-601',
    tag: 'D-601',
    name: 'CO₂ Mol-Sieve Dehydration Skid',
    subPackage: 'CO2_COND',
    position: { x: 16.5, y: 0, z: -17.5 },
    pfdPos: { x: 965, y: 68 },
    material: 'SA-516 / SS304L',
  },
  'U-601': {
    id: 'U-601',
    tag: 'P-601',
    name: 'Dense-Phase CO₂ Booster Pump',
    subPackage: 'CO2_COND',
    position: { x: 22.5, y: 0, z: -17.5 },
    pfdPos: { x: 1055, y: 68 },
    material: 'Duplex 2205 / 900#',
  },
  'V-602': {
    id: 'V-602',
    tag: 'V-602',
    name: 'CO₂ Export Metering / Storage Skid',
    subPackage: 'CO2_COND',
    position: { x: 23.5, y: 0, z: -11.5 },
    pfdPos: { x: 1125, y: 120 },
    material: 'LTCS SA-333 Gr.6',
  },
  // --- PKG 2: Steam ---
  'BLR-201': {
    id: 'BLR-201',
    tag: 'BLR-201',
    name: 'LP Steam Boiler / Letdown Skid',
    subPackage: 'STEAM',
    position: { x: 20, y: 0, z: 1.5 },
    pfdPos: { x: 1035, y: 345 },
    material: 'SA-516 Gr.70 CS',
  },
  'V-201': {
    id: 'V-201',
    tag: 'V-201',
    name: 'Condensate Recovery Skid',
    subPackage: 'STEAM',
    position: { x: 18, y: 0, z: 7.5 },
    pfdPos: { x: 1035, y: 455 },
    material: 'SA-516 Gr.70 CS',
  },
  // --- PKG 3: Heat Pump ---
  'HP-301': {
    id: 'HP-301',
    tag: 'HP-301',
    name: 'Industrial Heat Pump (MVR)',
    subPackage: 'HEATPUMP',
    position: { x: 18.5, y: 0, z: -6.5 },
    pfdPos: { x: 1035, y: 240 },
    material: 'Duplex SS / CS',
  },
  // --- PKG 4: Cooling Tower ---
  'CT-401': {
    id: 'CT-401',
    tag: 'CT-401',
    name: 'Induced-Draft Cooling Tower',
    subPackage: 'COOLING',
    position: { x: -16, y: 0, z: 14.5 },
    pfdPos: { x: 135, y: 545 },
    material: 'FRP Structural',
  },
  'P-401': {
    id: 'P-401',
    tag: 'P-401',
    name: 'CW Circulation Pump Skid',
    subPackage: 'COOLING',
    position: { x: -7.5, y: 0, z: 14 },
    pfdPos: { x: 270, y: 545 },
    material: 'Cast Iron / SS Imp.',
  },
  // --- PKG 5: Utilities ---
  'TK-501': {
    id: 'TK-501',
    tag: 'TK-501',
    name: 'Amine Make-Up & Storage Tank',
    subPackage: 'UTILITIES',
    position: { x: 7, y: 0, z: 14.5 },
    pfdPos: { x: 675, y: 555 },
    material: 'SS304L',
  },
  'SWG-501': {
    id: 'SWG-501',
    tag: 'SWG-501',
    name: 'Electrical Substation & MCC',
    subPackage: 'UTILITIES',
    position: { x: 18, y: 0, z: 14.5 },
    pfdPos: { x: 910, y: 555 },
    material: 'NEMA 3R E-House',
  },
};

interface CaseThermodynamics {
  caseId: OperatingCaseId;
  loadFactor: number;
  flueGasIn_tph: number;
  flueGasAfterDCC_tph: number;
  dccCondensate_tph: number;
  co2Captured_tph: number;
  treatedGas_tph: number;
  leanAmine_tph: number;
  richAmine_tph: number;
  richPumpFlow_tph: number;
  minFlowRecycleActive: boolean;
  absorberTempTop_C: number;
  absorberTempBot_C: number;
  stripperTempTop_C: number;
  stripperTempBot_C: number;
  stripperP_bara: number;
  reboilerDuty_MW: number;
  heatPumpDuty_MW: number;
  heatPumpWork_MW: number;
  heatPumpWasteHeat_MW: number;
  lpSteamDuty_MW: number;
  lpSteamFlow_tph: number;
  crossExchangerDuty_MW: number;
  dccCoolingDuty_MW: number;
  condenserDuty_MW: number;
  leanCoolerDuty_MW: number;
  co2CompPower_kW: number;
  co2CompIntercool_MW: number;
  co2CondStagePower_kW: number; // Dense-phase pump OR NH3 chiller compressor
  co2CondCooling_MW: number; // Chiller condenser OR aftercooler duty
  co2ExportP_bara: number;
  co2ExportT_C: number;
  co2ExportPhase: FluidPhase;
  co2ExportFlow_tph: number;
  compTripped: boolean;
  totalCoolingDuty_MW: number;
  cwFlow_m3h: number;
  cwMakeup_m3h: number;
  cwOnline: boolean;
  blowerPower_kW: number;
  richPumpPower_kW: number;
  leanPumpPower_kW: number;
  cwPumpPower_kW: number;
  ctFanPower_kW: number;
  totalPower_kW: number;
  psvReliefLoad_tph: number;
  psvRelievingP_bara: number;
  psvReliefTemp_C: number;
  psvReqArea_cm2: number;
  psvActive: boolean;
  co2Product_tph: number;
  co2ProductTemp_C: number;
}

function solveCaseThermo(
  basis: DesignBasis,
  caseId: OperatingCaseId,
  stripperWettedArea_m2: number
): CaseThermodynamics {
  const caseDef = CASE_MAP[caseId];
  const lf = caseDef.loadFactor;

  const isCWFail = caseId === 'SAFETY_CW_FAILURE';
  const isBlocked = caseId === 'SAFETY_BLOCKED_OUTLET';
  const isFire = caseId === 'SAFETY_FIRE';
  const isCompTrip = caseId === 'SAFETY_COMP_TRIP';
  const isLiquefaction = basis.co2ExportMode === 'LIQUEFACTION_MINUS28C';

  const flueGasIn_tph = basis.flueGasFlow_tph * lf;
  const co2Frac = basis.flueGasCO2_wtPct / 100;
  const h2oInFrac = 0.075;
  const inertFrac = Math.max(0.5, 1 - co2Frac - h2oInFrac);

  const co2In_tph = flueGasIn_tph * co2Frac;
  const h2oIn_tph = flueGasIn_tph * h2oInFrac;
  const inert_tph = flueGasIn_tph * inertFrac;

  const dccOutTemp = isCWFail ? 68 : 40;
  const h2oOutDCCFrac = isCWFail ? 0.072 : 0.044;
  const dccCondensate_tph = Math.max(0, h2oIn_tph - flueGasIn_tph * h2oOutDCCFrac);
  const flueGasAfterDCC_tph = flueGasIn_tph - dccCondensate_tph;

  let effPct = basis.captureTarget_pct;
  if (caseId === 'TURNDOWN_50') effPct = Math.min(97, basis.captureTarget_pct + 1.2);
  if (caseId === 'TURNUP_120') effPct = Math.max(78, basis.captureTarget_pct - 1.5);
  if (isCWFail) effPct = Math.max(60, basis.captureTarget_pct - 18);

  const co2Captured_tph = co2In_tph * (effPct / 100);
  const co2Slip_tph = co2In_tph - co2Captured_tph;
  const treatedH2O_tph = flueGasAfterDCC_tph * (isCWFail ? 0.085 : 0.052);
  const treatedGas_tph = inert_tph + co2Slip_tph + treatedH2O_tph;

  // Amine circulation mass balance
  const deltaLoading = Math.max(0.12, basis.richLoading - basis.leanLoading);
  const co2Kmol_h = (co2Captured_tph * 1000) / 44.01;
  const meaKmol_h = co2Kmol_h / deltaLoading;
  const meaMass_tph = (meaKmol_h * 61.08) / 1000;
  const amineWt = basis.amineConc_wtPct / 100;
  const leanAmineSolvent_tph = meaMass_tph / amineWt;
  const leanCO2_tph = (meaKmol_h * basis.leanLoading * 44.01) / 1000;
  const leanAmine_tph = leanAmineSolvent_tph + leanCO2_tph;
  const richAmine_tph = leanAmine_tph + co2Captured_tph;

  const nominalRichEst = richAmine_tph / lf;
  const minPumpFlow_tph = nominalRichEst * 0.58;
  const minFlowRecycleActive = richAmine_tph < minPumpFlow_tph;
  const richPumpFlow_tph = minFlowRecycleActive ? minPumpFlow_tph : richAmine_tph;

  const absorberTempTop_C = isCWFail ? 64 : 44;
  const absorberTempBot_C = isCWFail ? 72 : 52;
  const stripperTempBot_C = 120 + (basis.stripperPressure_bara - 1.9) * 8;
  const stripperTempTop_C = isCWFail ? 116 : 98;
  const stripperDesignP_bara = Math.max(3.5, basis.stripperPressure_bara * 1.85);
  let stripperP_bara = basis.stripperPressure_bara;
  if (isBlocked || isCompTrip) stripperP_bara = round(stripperDesignP_bara * 1.1, 2);
  if (isCWFail) stripperP_bara = round(stripperDesignP_bara * 1.08, 2);
  if (isFire) stripperP_bara = round(stripperDesignP_bara * 1.21, 2);

  // Reboiler + Heat Pump
  const effectiveSRD =
    basis.specificReboilerDuty_GJpt + (basis.crossApproachDT_C - 10) * 0.045;
  const reboilerDuty_MW = (co2Captured_tph * effectiveSRD) / 3.6;

  const hpShare = basis.heatPumpEnabled ? basis.heatPumpShare_pct / 100 : 0;
  const heatPumpDuty_MW = isCWFail ? 0 : reboilerDuty_MW * hpShare;
  const heatPumpWork_MW = heatPumpDuty_MW > 0 ? heatPumpDuty_MW / basis.heatPumpCOP : 0;
  const heatPumpWasteHeat_MW = Math.max(0, heatPumpDuty_MW - heatPumpWork_MW);

  const lpSteamDuty_MW = Math.max(0, reboilerDuty_MW - heatPumpDuty_MW);
  const lpSteamFlow_tph = (lpSteamDuty_MW * 3600) / 2148;

  const richOutTemp_C = stripperTempBot_C - basis.crossApproachDT_C;
  const cpAmine_kJkgK = 3.75;
  const crossExchangerDuty_MW =
    ((richAmine_tph / 3.6) * cpAmine_kJkgK * Math.max(20, richOutTemp_C - absorberTempBot_C)) / 1000;

  // --- PKG 6: Dual-Mode CO₂ Compression & Conditioning Thermodynamics ---
  const compTripped = isCompTrip || isBlocked;
  const co2Product_tph = isBlocked ? 0 : co2Captured_tph * 1.02;
  const co2ExportFlow_tph = compTripped ? 0 : co2Captured_tph;
  const mCo2_kgs = (co2ExportFlow_tph * 1000) / 3600;

  // Polytropic specific work approximation for CO₂ (R_CO2 = 0.1889 kJ/kg-K, k~1.29, T_in=315K, eta_p=0.80)
  let co2CompPower_kW = 0;
  let co2CompIntercool_MW = 0;
  let co2CondStagePower_kW = 0;
  let co2CondCooling_MW = 0;
  let co2ExportP_bara = isLiquefaction ? 15.5 : basis.pipelineExportP_bara;
  let co2ExportT_C = isLiquefaction ? -28 : 38;
  const co2ExportPhase: FluidPhase = isLiquefaction ? 'Cryo-Liquid' : 'Dense-Phase';

  if (!compTripped && mCo2_kgs > 0.01) {
    if (!isLiquefaction) {
      // Mode A: 4-stage Integrally Geared Compressor (1.8 -> 85 bara, r_stage ~ 2.62) + Dense-Phase Pump (85 -> 150 bara)
      const stages = 4;
      const rStage = Math.pow(85 / Math.max(1.2, basis.stripperPressure_bara - 0.1), 1 / stages);
      const nExp = 0.255; // (k-1)/(k*eta_p)
      const wComp_kJkg = stages * (0.86 * 0.1889 * 315 / nExp) * (Math.pow(rStage, nExp) - 1);
      co2CompPower_kW = mCo2_kgs * wComp_kJkg; // ~95-105 kWh/tCO2 -> ~2.0 MW at 500 TPD
      co2CompIntercool_MW = isCWFail ? 0 : (co2CompPower_kW * 1.08) / 1000;

      // Dense-phase pump (85 -> pipelineExportP_bara, rho ~ 760 kg/m3, eta=0.76)
      const dP_kPa = Math.max(1000, (basis.pipelineExportP_bara - 85) * 100);
      co2CondStagePower_kW = (mCo2_kgs / 760) * dP_kPa / 0.76;
      co2CondCooling_MW = isCWFail ? 0 : (mCo2_kgs * 1.9 * 18) / 1000; // supercritical aftercooler
    } else {
      // Mode B: 2-stage CO₂ Compressor (1.8 -> 17 bara) + Cryogenic NH3/CO2 Liquefier (-28°C, 15.5 bara)
      const stages = 2;
      const rStage = Math.pow(17 / Math.max(1.2, basis.stripperPressure_bara - 0.1), 1 / stages);
      const nExp = 0.255;
      const wComp_kJkg = stages * (0.94 * 0.1889 * 315 / nExp) * (Math.pow(rStage, nExp) - 1);
      co2CompPower_kW = mCo2_kgs * wComp_kJkg; // ~56 kWh/tCO2
      co2CompIntercool_MW = isCWFail ? 0 : (co2CompPower_kW * 1.04) / 1000;

      // Liquefaction latent + sensible cooling (40°C -> -28°C sat liquid ~ 365 kJ/kg) with NH3 Chiller COP = 2.55
      const qLiq_MW = (mCo2_kgs * 365) / 1000;
      co2CondStagePower_kW = (qLiq_MW * 1000) / 2.55; // Refrigeration compressor kW
      co2CondCooling_MW = isCWFail ? 0 : qLiq_MW + co2CondStagePower_kW / 1000; // Condenser heat rejection to CW!
    }
  }

  // Core Cooling duties
  const dccSensible_MW = ((flueGasIn_tph / 3.6) * 1.06 * Math.max(0, basis.flueGasTemp_C - dccOutTemp)) / 1000;
  const dccLatent_MW = ((dccCondensate_tph / 3.6) * 2380) / 1000;
  const dccCoolingDuty_MW = isCWFail ? 0 : dccSensible_MW + dccLatent_MW;

  const overheadSteam_tph = co2Captured_tph * 0.85;
  const condenserGross_MW = ((overheadSteam_tph / 3.6) * 2250 + (co2Captured_tph / 3.6) * 0.9 * 55) / 1000;
  const condenserDuty_MW = isCWFail ? 0 : condenserGross_MW;

  const leanAfterCross_C =
    stripperTempBot_C - (richOutTemp_C - absorberTempBot_C) * (richAmine_tph / leanAmine_tph);
  const leanCoolerGross_MW = ((leanAmine_tph / 3.6) * cpAmine_kJkgK * Math.max(8, leanAfterCross_C - 40)) / 1000;
  const leanCoolerDuty_MW = isCWFail ? 0 : leanCoolerGross_MW;

  const grossCooling_MW =
    dccCoolingDuty_MW + condenserDuty_MW + leanCoolerDuty_MW + co2CompIntercool_MW + co2CondCooling_MW;
  const totalCoolingDuty_MW = isCWFail ? 0 : Math.max(0.05, grossCooling_MW - heatPumpWasteHeat_MW);

  const cwFlow_m3h = isCWFail ? 0 : (totalCoolingDuty_MW * 3600) / (4.184 * basis.cwDeltaT_C);
  const cwEvap_m3h = cwFlow_m3h * (0.0016 * basis.cwDeltaT_C);
  const cwMakeup_m3h = cwEvap_m3h * 1.33;

  // Electrical power
  const blowerDP_kPa = 14.5 * Math.pow(lf, 1.85);
  const flueGasVol_m3s = (flueGasIn_tph * 1000) / (3600 * 1.05);
  const blowerPower_kW = (flueGasVol_m3s * blowerDP_kPa) / 0.78;

  const richPumpHead_m = 48 * (0.65 + 0.35 * Math.pow(lf, 2));
  const richPumpPower_kW = (((richPumpFlow_tph * 1000) / 3600) * 9.81 * richPumpHead_m) / (1000 * 0.76);

  const leanPumpHead_m = 56 * (0.65 + 0.35 * Math.pow(lf, 2));
  const leanPumpPower_kW = (((leanAmine_tph * 1000) / 3600) * 9.81 * leanPumpHead_m) / (1000 * 0.76);

  const cwPumpPower_kW = isCWFail ? 0 : (((cwFlow_m3h / 3600) * 1000 * 9.81 * 34) / (1000 * 0.8));
  const ctFanPower_kW = isCWFail ? 0 : totalCoolingDuty_MW * 14.5;

  const totalPower_kW =
    blowerPower_kW +
    richPumpPower_kW +
    leanPumpPower_kW +
    cwPumpPower_kW +
    ctFanPower_kW +
    heatPumpWork_MW * 1000 +
    co2CompPower_kW +
    co2CondStagePower_kW +
    145;

  // Relief sizing (API 520 SI)
  let psvReliefLoad_tph = 0;
  let psvActive = false;
  if (isBlocked) {
    psvReliefLoad_tph = co2Captured_tph + ((reboilerDuty_MW * 3600) / 2200) * 0.65;
    psvActive = true;
  } else if (isCWFail) {
    psvReliefLoad_tph = co2Captured_tph + overheadSteam_tph * 1.15;
    psvActive = true;
  } else if (isFire) {
    const fireHeat_kW =
      43.2 * 0.3 * Math.pow(Math.max(20, stripperWettedArea_m2), 0.82) + reboilerDuty_MW * 1000 * 0.25;
    psvReliefLoad_tph = (fireHeat_kW * 3.6) / 2180;
    psvActive = true;
  } else if (isCompTrip) {
    // Compressor trips -> wet CO2 gas vents via Stripper relief/vent header
    psvReliefLoad_tph = co2Captured_tph * 1.12;
    psvActive = true;
  }

  const psvRelievingP_bara = psvActive ? stripperP_bara : stripperDesignP_bara * 1.1;
  const psvReliefTemp_C = psvActive ? 132 : 120;
  const W_kgh = psvReliefLoad_tph * 1000;
  const T_K = psvReliefTemp_C + 273.15;
  const P_kPa = psvRelievingP_bara * 100;
  const psvReqArea_mm2 = psvActive
    ? (13160 * W_kgh * Math.sqrt((T_K * 0.96) / 26)) / (345 * 0.975 * P_kPa)
    : 0;
  const psvReqArea_cm2 = psvReqArea_mm2 / 100;

  return {
    caseId,
    loadFactor: lf,
    flueGasIn_tph,
    flueGasAfterDCC_tph,
    dccCondensate_tph,
    co2Captured_tph,
    treatedGas_tph,
    leanAmine_tph,
    richAmine_tph,
    richPumpFlow_tph,
    minFlowRecycleActive,
    absorberTempTop_C,
    absorberTempBot_C,
    stripperTempTop_C,
    stripperTempBot_C,
    stripperP_bara,
    reboilerDuty_MW,
    heatPumpDuty_MW,
    heatPumpWork_MW,
    heatPumpWasteHeat_MW,
    lpSteamDuty_MW,
    lpSteamFlow_tph,
    crossExchangerDuty_MW,
    dccCoolingDuty_MW,
    condenserDuty_MW,
    leanCoolerDuty_MW,
    co2CompPower_kW,
    co2CompIntercool_MW,
    co2CondStagePower_kW,
    co2CondCooling_MW,
    co2ExportP_bara,
    co2ExportT_C,
    co2ExportPhase,
    co2ExportFlow_tph,
    compTripped,
    totalCoolingDuty_MW,
    cwFlow_m3h,
    cwMakeup_m3h,
    cwOnline: !isCWFail,
    blowerPower_kW,
    richPumpPower_kW,
    leanPumpPower_kW,
    cwPumpPower_kW,
    ctFanPower_kW,
    totalPower_kW,
    psvReliefLoad_tph,
    psvRelievingP_bara,
    psvReliefTemp_C,
    psvReqArea_cm2,
    psvActive,
    co2Product_tph,
    co2ProductTemp_C: isCWFail ? 115 : 42,
  };
}

export function solvePlantModel(
  basis: DesignBasis,
  activeCaseId: OperatingCaseId,
  overrides: Record<string, EquipmentParamOverride>,
  vendorSelections: Record<SubPackageId, string>,
  routeOverrides: Record<string, PipeRouteOverride> = {}
): SolvedPlantModel {
  const isLiq = basis.co2ExportMode === 'LIQUEFACTION_MINUS28C';
  const roughCo2_tph =
    basis.flueGasFlow_tph * (basis.flueGasCO2_wtPct / 100) * (basis.captureTarget_pct / 100);
  const roughStripperD = Math.max(1.6, Math.sqrt(roughCo2_tph / 2.2));
  const stripperWettedArea_m2 = Math.PI * roughStripperD * 7.6;

  const thermoByCase = {} as Record<OperatingCaseId, CaseThermodynamics>;
  for (const c of OPERATING_CASES) {
    thermoByCase[c.id] = solveCaseThermo(basis, c.id, stripperWettedArea_m2);
  }

  const tNom = thermoByCase.NOMINAL;
  const t120 = thermoByCase.TURNUP_120;

  const safetyIds: OperatingCaseId[] = [
    'SAFETY_BLOCKED_OUTLET',
    'SAFETY_CW_FAILURE',
    'SAFETY_FIRE',
    'SAFETY_COMP_TRIP',
  ];
  let govSafetyCase: OperatingCaseId = 'SAFETY_BLOCKED_OUTLET';
  let maxPsvArea_cm2 = 0;
  let maxPsvLoad_tph = 0;
  for (const sid of safetyIds) {
    if (thermoByCase[sid].psvReqArea_cm2 > maxPsvArea_cm2) {
      maxPsvArea_cm2 = thermoByCase[sid].psvReqArea_cm2;
      maxPsvLoad_tph = thermoByCase[sid].psvReliefLoad_tph;
      govSafetyCase = sid;
    }
  }
  const margin = 1 + basis.designMargin_pct / 100;
  const psvOrifice = selectAPI526Orifice(Math.max(1.5, maxPsvArea_cm2 * margin));

  // Governing mechanical dimensions
  const gasVol120_m3s = (t120.flueGasAfterDCC_tph * 1000) / (3600 * 1.14);
  const absArea_m2 = (gasVol120_m3s / 1.95) * (margin / 1.15);
  const absD_m = round(Math.max(0.45, Math.sqrt((4 * absArea_m2) / Math.PI)), 2);
  const ntuFactor = Math.log(1 / Math.max(0.015, 1 - basis.captureTarget_pct / 100)) / Math.log(10);
  const absH_m = round(Math.max(6, 10 + 14.5 * ntuFactor), 1);

  const dccD_m = round(Math.max(0.4, absD_m * 0.84), 2);
  const dccH_m = round(Math.max(5.5, 10.5 + (basis.flueGasTemp_C - 90) * 0.04), 1);

  const stripVap120_tph = t120.co2Captured_tph * 1.85;
  const stripVapVol120_m3s = (stripVap120_tph * 1000) / (3600 * 1.75 * (basis.stripperPressure_bara / 1.9));
  const stripArea_m2 = (stripVapVol120_m3s / 1.45) * (margin / 1.15);
  const stripD_m = round(Math.max(0.35, Math.sqrt((4 * stripArea_m2) / Math.PI)), 2);
  const stripH_m = round(Math.max(13, 15.5 + (basis.captureTarget_pct - 90) * 0.15), 1);
  const stripDesignP_bara = round(Math.max(3.5, basis.stripperPressure_bara * 1.85), 2);

  const lmtdE101 = Math.max(5, basis.crossApproachDT_C * 1.05);
  const e101Area_m2 = round((t120.crossExchangerDuty_MW * 1000 * margin) / (1.85 * lmtdE101), 0);
  const e101Len_m = round(Math.max(2.4, Math.min(7.5, 1.8 + e101Area_m2 / 550)), 2);

  const e102Area_m2 = round((t120.reboilerDuty_MW * 1000 * margin) / (1.45 * 19), 0);
  const e102D_m = round(Math.max(1.2, Math.min(3.2, 0.9 + Math.sqrt(e102Area_m2) * 0.055)), 2);
  const e102Len_m = round(Math.max(4.5, Math.min(9.5, 3.8 + e102Area_m2 / 260)), 2);

  const e103Area_m2 = round((t120.condenserDuty_MW * 1000 * margin) / (1.1 * 28), 0);
  const e103D_m = round(Math.max(0.9, Math.min(2.2, 0.75 + Math.sqrt(e103Area_m2) * 0.04)), 2);
  const e103Len_m = round(Math.max(3.6, Math.min(7.5, 3.0 + e103Area_m2 / 220)), 2);

  const v101D_m = round(Math.max(1.2, 0.9 + t120.co2Captured_tph * 0.03), 2);
  const v101Len_m = round(v101D_m * 2.8, 2);

  const e104Area_m2 = round((t120.leanCoolerDuty_MW * 1000 * margin) / (2.0 * 16), 0);
  const e104Len_m = round(Math.max(2.0, Math.min(5.5, 1.5 + e104Area_m2 / 300)), 2);

  const ctDesignDuty_MW = Math.max(4, t120.totalCoolingDuty_MW * margin);
  const ctCells = Math.max(1, Math.min(7, Math.ceil(ctDesignDuty_MW / 8.5)));
  const ctWidth_m = round(ctCells * 3.6, 1);

  const blrDesignSteam_tph = round(t120.lpSteamFlow_tph * margin, 1);
  const blrLen_m = round(Math.max(4.0, Math.min(8.5, 3.2 + blrDesignSteam_tph * 0.14)), 2);

  const hpDesignDuty_MW = round(t120.heatPumpDuty_MW * margin, 2);
  const hpLen_m = basis.heatPumpEnabled
    ? round(Math.max(3.8, Math.min(7.8, 3.0 + hpDesignDuty_MW * 0.35)), 2)
    : 3.2;

  const tkVol_m3 = round(Math.max(45, tNom.leanAmine_tph * 0.32), 0);
  const tkD_m = round(Math.pow((4 * tkVol_m3) / (Math.PI * 1.35), 1 / 3), 2);
  const tkH_m = round(tkD_m * 1.35, 2);

  const swgDesign_kVA = Math.ceil((t120.totalPower_kW * margin) / 0.85 / 250) * 250;

  // Bullet tank sizing for 48h liquid CO2 storage (rho = 1065 kg/m3 at -28°C)
  const bulletTotalVol_m3 = round((tNom.co2Captured_tph * 48) / 1.065, 0);
  const bulletLen_m = round(Math.max(5.5, Math.min(11, 4.5 + bulletTotalVol_m3 / 240)), 1);

  const getPos = (id: string, defaultY?: number): Vec3 => {
    const ov = overrides[id]?.position;
    if (ov) return ov;
    const base = DEFAULT_NODE_SPECS[id].position;
    return { x: base.x, y: defaultY ?? base.y, z: base.z };
  };
  const getPkg = (id: string): SubPackageId =>
    overrides[id]?.subPackage ?? DEFAULT_NODE_SPECS[id].subPackage;
  const getMat = (id: string, fallback?: string): string =>
    overrides[id]?.material ?? fallback ?? DEFAULT_NODE_SPECS[id].material;
  const getTag = (id: string, fallback?: string): string =>
    overrides[id]?.customTag?.trim() || fallback || DEFAULT_NODE_SPECS[id].tag;

  const buildSnapshot = (cid: OperatingCaseId): SolvedCaseSnapshot => {
    const tc = thermoByCase[cid];
    const is50 = cid === 'TURNDOWN_50';
    const is120 = cid === 'TURNUP_120';
    const isCWFail = cid === 'SAFETY_CW_FAILURE';

    const absGasVol_m3s = (tc.flueGasAfterDCC_tph * 1000) / (3600 * 1.14);
    const absVel_ms = absGasVol_m3s / ((Math.PI * absD_m * absD_m) / 4);
    const absFloodPct = round((absVel_ms / 2.45) * 100, 1);

    const stripVapVol_m3s =
      (tc.co2Captured_tph * 1.85 * 1000) / (3600 * 1.75 * (tc.stripperP_bara / 1.9));
    const stripVel_ms = stripVapVol_m3s / ((Math.PI * stripD_m * stripD_m) / 4);
    const stripFloodPct = round((stripVel_ms / 1.85) * 100, 1);

    const equipment: EquipmentNode[] = [];

    // 1. B-101 Blower
    const bSurgeMargin = round((tc.loadFactor / 0.42 - 1) * 100, 1);
    const bChecks: DesignCheck[] = [
      {
        id: 'b-surge',
        label: 'Surge Margin',
        value: `${bSurgeMargin}%`,
        limit: '> 15%',
        severity: bSurgeMargin < 10 ? 'critical' : bSurgeMargin < 22 ? 'warning' : 'ok',
        caseId: cid,
        detail: is50 ? 'Close to blower surge line; VFD turndown active.' : 'Stable blower curve.',
      },
    ];
    equipment.push({
      id: 'B-101',
      tag: getTag('B-101'),
      name: DEFAULT_NODE_SPECS['B-101'].name,
      kind: 'blower',
      subPackage: getPkg('B-101'),
      position: getPos('B-101'),
      pfdPos: DEFAULT_NODE_SPECS['B-101'].pfdPos,
      material: getMat('B-101'),
      designPressure_bara: 1.5,
      designTemp_C: Math.max(145, basis.flueGasTemp_C + 35),
      operatingPressure_bara: 1.15,
      operatingTemp_C: round(basis.flueGasTemp_C + 14, 1),
      duty_MW: 0,
      power_kW: round(tc.blowerPower_kW, 1),
      governingCase: 'TURNUP_120',
      governingReason: `120% peak flue gas (${round(t120.flueGasIn_tph, 1)} t/h) governs motor & volute.`,
      capex_kUSD: round(180 + Math.pow(t120.blowerPower_kW, 0.72) * 3.8, 0),
      geometry: {
        diameter_m: 1.9,
        length_m: 3.2,
        width_m: 2.2,
        height_m: 2.3,
        boundingBox: { width: 3.2, height: 2.4, depth: 2.4 },
      },
      parameters: {
        'Flue Gas Flow': `${round(tc.flueGasIn_tph, 1)} t/h`,
        'Pressure Rise ΔP': `${round(14.5 * Math.pow(tc.loadFactor, 1.85), 1)} kPa`,
        'Shaft Power': `${round(tc.blowerPower_kW, 1)} kW`,
        'Installed Motor': `${Math.ceil((t120.blowerPower_kW * margin) / 25) * 25} kW`,
      },
      formulas: [
        {
          name: 'Shaft Power',
          expression: 'P = (V_dot · ΔP) / η_is',
          result: `${round(tc.blowerPower_kW, 1)} kW`,
          governingCase: 'TURNUP_120',
        },
      ],
      checks: bChecks,
      hasBypassValve: overrides['B-101']?.hasBypassValve ?? false,
      hasControlLoop: overrides['B-101']?.hasControlLoop ?? true,
      insulation: overrides['B-101']?.insulation ?? true,
      instruments: ['FT-101', 'PT-101', 'VFD-101'],
      nozzleCount: 2,
      status: worstSeverity(bChecks),
    });

    // 2. C-101 DCC
    const dccChecks: DesignCheck[] = [
      {
        id: 'dcc-temp',
        label: 'Outlet Flue Gas Temp',
        value: `${isCWFail ? 68 : 40} °C`,
        limit: '≤ 45 °C',
        severity: isCWFail ? 'critical' : 'ok',
        caseId: cid,
        detail: isCWFail ? 'CW loss raises flue gas temperature into Absorber!' : 'Optimal absorber inlet temp.',
      },
    ];
    equipment.push({
      id: 'C-101',
      tag: getTag('C-101'),
      name: DEFAULT_NODE_SPECS['C-101'].name,
      kind: 'column',
      subPackage: getPkg('C-101'),
      position: getPos('C-101'),
      pfdPos: DEFAULT_NODE_SPECS['C-101'].pfdPos,
      material: getMat('C-101'),
      designPressure_bara: 1.5,
      designTemp_C: Math.max(140, basis.flueGasTemp_C + 25),
      operatingPressure_bara: 1.12,
      operatingTemp_C: isCWFail ? 68 : 40,
      duty_MW: round(tc.dccCoolingDuty_MW, 2),
      power_kW: 22,
      governingCase: 'TURNUP_120',
      governingReason: `120% gas velocity governs diameter (${dccD_m} m).`,
      capex_kUSD: round(220 + dccD_m * dccH_m * 16.5, 0),
      geometry: {
        diameter_m: dccD_m,
        height_m: dccH_m,
        boundingBox: { width: dccD_m + 1.2, height: dccH_m, depth: dccD_m + 1.2 },
      },
      parameters: {
        'Column Diameter': `${dccD_m} m`,
        'Tangent Height': `${dccH_m} m`,
        'Quench Duty': `${round(tc.dccCoolingDuty_MW, 2)} MWth`,
        'Condensate KO': `${round(tc.dccCondensate_tph, 2)} t/h`,
      },
      formulas: [
        {
          name: 'Quench Duty',
          expression: 'Q_DCC = m·Cp·ΔT + m_cond·λ_H2O',
          result: `${round(tc.dccCoolingDuty_MW, 2)} MWth`,
          governingCase: 'TURNUP_120',
        },
      ],
      checks: dccChecks,
      hasBypassValve: overrides['C-101']?.hasBypassValve ?? false,
      hasControlLoop: overrides['C-101']?.hasControlLoop ?? true,
      insulation: overrides['C-101']?.insulation ?? false,
      instruments: ['TT-102', 'LT-101', 'LCV-101'],
      nozzleCount: 5,
      status: worstSeverity(dccChecks),
    });

    // 3. C-102 Absorber Column
    const absChecks: DesignCheck[] = [
      {
        id: 'abs-flood',
        label: 'Hydraulic Flooding',
        value: `${absFloodPct}%`,
        limit: '35% – 82%',
        severity: absFloodPct > 85 ? 'critical' : absFloodPct > 80 || absFloodPct < 36 ? 'warning' : 'ok',
        caseId: cid,
        detail:
          absFloodPct < 36
            ? 'Low gas velocity at 50% turndown: check weeping / maldistribution.'
            : absFloodPct > 80
            ? 'Approaching structured packing flood limit at 120% turn-up.'
            : 'Inside hydraulic operating envelope.',
      },
      {
        id: 'abs-temp',
        label: 'Absorber Sump Temp',
        value: `${tc.absorberTempBot_C} °C`,
        limit: '≤ 60 °C',
        severity: tc.absorberTempBot_C > 60 ? 'critical' : 'ok',
        caseId: cid,
        detail: isCWFail ? 'CW loss elevates sump temp & lowers CO₂ capture.' : 'Normal absorption profile.',
      },
    ];
    equipment.push({
      id: 'C-102',
      tag: getTag('C-102'),
      name: DEFAULT_NODE_SPECS['C-102'].name,
      kind: 'column',
      subPackage: getPkg('C-102'),
      position: getPos('C-102'),
      pfdPos: DEFAULT_NODE_SPECS['C-102'].pfdPos,
      material: getMat('C-102'),
      designPressure_bara: 1.5,
      designTemp_C: 95,
      operatingPressure_bara: 1.08,
      operatingTemp_C: tc.absorberTempBot_C,
      duty_MW: 0,
      power_kW: 0,
      governingCase: 'TURNUP_120',
      governingReason: `120% gas sets D = ${absD_m} m; ${basis.captureTarget_pct}% capture sets H = ${absH_m} m.`,
      capex_kUSD: round(480 + absD_m * absH_m * 28.5, 0),
      geometry: {
        diameter_m: absD_m,
        height_m: absH_m,
        boundingBox: { width: absD_m + 1.4, height: absH_m, depth: absD_m + 1.4 },
      },
      parameters: {
        'Column Diameter': `${absD_m} m`,
        'Tangent Height': `${absH_m} m`,
        'Flooding %': `${absFloodPct}%`,
        'Superficial Vel.': `${round(absVel_ms, 2)} m/s`,
        'L/G Ratio': `${round(tc.leanAmine_tph / Math.max(1, tc.flueGasAfterDCC_tph), 2)} kg/kg`,
        'CO₂ Captured': `${round(tc.co2Captured_tph, 2)} t/h`,
      },
      formulas: [
        {
          name: 'Diameter (Souders-Brown)',
          expression: 'D = √(4 · V_gas,120 / (π · v_design))',
          result: `${absD_m} m`,
          governingCase: 'TURNUP_120',
        },
        {
          name: 'Packing Height (NTU)',
          expression: 'H = H_base + 14.5 · log₁₀(1 / (1 - η))',
          result: `${absH_m} m`,
          governingCase: 'NOMINAL',
        },
      ],
      checks: absChecks,
      hasBypassValve: overrides['C-102']?.hasBypassValve ?? false,
      hasControlLoop: overrides['C-102']?.hasControlLoop ?? true,
      insulation: overrides['C-102']?.insulation ?? false,
      instruments: ['AT-102', 'LT-102', 'PDT-102'],
      nozzleCount: 7,
      status: worstSeverity(absChecks),
    });

    // 4. P-101 Rich Amine Pump
    const npshA = round(6.2 - (tc.absorberTempBot_C - 50) * 0.11, 2);
    const npshR = 2.6;
    const p101Checks: DesignCheck[] = [
      {
        id: 'p101-npsh',
        label: 'NPSH Margin',
        value: `${round(npshA - npshR, 2)} m`,
        limit: '> 1.0 m',
        severity: npshA - npshR < 0.8 ? 'critical' : npshA - npshR < 1.3 ? 'warning' : 'ok',
        caseId: cid,
        detail: 'Net Positive Suction Head margin against rich amine vapor pressure.',
      },
      {
        id: 'p101-minflow',
        label: 'Min-Flow Protection',
        value: tc.minFlowRecycleActive ? 'Recycle Open' : 'Normal',
        limit: '≥ 58% Q_nom',
        severity: tc.minFlowRecycleActive ? 'warning' : 'ok',
        caseId: cid,
        detail: tc.minFlowRecycleActive
          ? '50% turndown opens FCV-101 minimum-flow spillback.'
          : 'Above minimum continuous stable flow.',
      },
    ];
    equipment.push({
      id: 'P-101',
      tag: getTag('P-101'),
      name: DEFAULT_NODE_SPECS['P-101'].name,
      kind: 'pump',
      subPackage: getPkg('P-101'),
      position: getPos('P-101'),
      pfdPos: DEFAULT_NODE_SPECS['P-101'].pfdPos,
      material: getMat('P-101'),
      designPressure_bara: 9.0,
      designTemp_C: 95,
      operatingPressure_bara: 5.6,
      operatingTemp_C: tc.absorberTempBot_C,
      duty_MW: 0,
      power_kW: round(tc.richPumpPower_kW, 1),
      governingCase: 'TURNUP_120',
      governingReason: `120% amine rate (${round(t120.richAmine_tph, 1)} t/h) governs impeller.`,
      capex_kUSD: round(75 + t120.richPumpPower_kW * 1.15, 0),
      geometry: {
        length_m: 2.0,
        width_m: 1.1,
        height_m: 1.1,
        boundingBox: { width: 2.2, height: 1.2, depth: 1.3 },
      },
      parameters: {
        'Pump Flow': `${round(tc.richPumpFlow_tph, 1)} t/h`,
        'Shaft Power': `${round(tc.richPumpPower_kW, 1)} kW`,
        'NPSHa / NPSHr': `${npshA} / ${npshR} m`,
      },
      formulas: [
        {
          name: 'Hydraulic Power',
          expression: 'P = (m_dot · g · H) / η_p',
          result: `${round(tc.richPumpPower_kW, 1)} kW`,
          governingCase: 'TURNUP_120',
        },
      ],
      checks: p101Checks,
      hasBypassValve: overrides['P-101']?.hasBypassValve ?? true,
      hasControlLoop: overrides['P-101']?.hasControlLoop ?? true,
      insulation: overrides['P-101']?.insulation ?? false,
      instruments: ['FT-103', 'FCV-103', 'PT-103'],
      nozzleCount: 2,
      status: worstSeverity(p101Checks),
    });

    // 5. E-101 Cross Heat Exchanger
    const e101Checks: DesignCheck[] = [
      {
        id: 'e101-dt',
        label: 'Approach ΔT',
        value: `${basis.crossApproachDT_C} °C`,
        limit: '≥ 6 °C',
        severity: basis.crossApproachDT_C < 6 ? 'warning' : 'ok',
        caseId: cid,
        detail: 'Trades plate area A against reboiler steam duty.',
      },
    ];
    equipment.push({
      id: 'E-101',
      tag: getTag('E-101'),
      name: DEFAULT_NODE_SPECS['E-101'].name,
      kind: 'exchanger',
      subPackage: getPkg('E-101'),
      position: getPos('E-101'),
      pfdPos: DEFAULT_NODE_SPECS['E-101'].pfdPos,
      material: getMat('E-101'),
      designPressure_bara: 9.0,
      designTemp_C: 150,
      operatingPressure_bara: 4.8,
      operatingTemp_C: round(tc.stripperTempBot_C - basis.crossApproachDT_C, 1),
      duty_MW: round(tc.crossExchangerDuty_MW, 2),
      power_kW: 0,
      governingCase: 'TURNUP_120',
      governingReason: `120% heat recovery (${round(t120.crossExchangerDuty_MW, 1)} MW) sets A = ${e101Area_m2} m².`,
      capex_kUSD: round(140 + e101Area_m2 * 0.34, 0),
      geometry: {
        length_m: e101Len_m,
        width_m: 1.8,
        height_m: 2.6,
        boundingBox: { width: e101Len_m, height: 2.6, depth: 1.9 },
      },
      parameters: {
        'Heat Duty': `${round(tc.crossExchangerDuty_MW, 2)} MWth`,
        'Surface Area': `${e101Area_m2} m²`,
        'Approach ΔT': `${basis.crossApproachDT_C} °C`,
      },
      formulas: [
        {
          name: 'Required Area',
          expression: 'A = (Q_120 · margin) / (U · LMTD)',
          result: `${e101Area_m2} m²`,
          governingCase: 'TURNUP_120',
        },
      ],
      checks: e101Checks,
      hasBypassValve: overrides['E-101']?.hasBypassValve ?? false,
      hasControlLoop: overrides['E-101']?.hasControlLoop ?? true,
      insulation: overrides['E-101']?.insulation ?? true,
      instruments: ['TT-104A', 'TT-104B'],
      nozzleCount: 4,
      status: worstSeverity(e101Checks),
    });

    // 6. C-103 Stripper Column
    const stripChecks: DesignCheck[] = [
      {
        id: 'strip-press',
        label: 'Operating vs MAWP',
        value: `${tc.stripperP_bara} / ${stripDesignP_bara} bara`,
        limit: '≤ 100% MAWP normal',
        severity:
          tc.stripperP_bara > stripDesignP_bara * 1.15
            ? 'critical'
            : tc.stripperP_bara > stripDesignP_bara
            ? 'warning'
            : 'ok',
        caseId: cid,
        detail: tc.psvActive
          ? `Safety overpressure (${round((tc.stripperP_bara / stripDesignP_bara) * 100, 0)}% MAWP) — PSV-103 relieving!`
          : 'Normal pressurized regeneration.',
      },
      {
        id: 'strip-flood',
        label: 'Stripper Flooding',
        value: `${stripFloodPct}%`,
        limit: '30% – 82%',
        severity: stripFloodPct > 84 ? 'critical' : stripFloodPct > 78 ? 'warning' : 'ok',
        caseId: cid,
        detail: 'Structured packing hydraulic loading.',
      },
    ];
    equipment.push({
      id: 'C-103',
      tag: getTag('C-103'),
      name: DEFAULT_NODE_SPECS['C-103'].name,
      kind: 'column',
      subPackage: getPkg('C-103'),
      position: getPos('C-103'),
      pfdPos: DEFAULT_NODE_SPECS['C-103'].pfdPos,
      material: getMat('C-103'),
      designPressure_bara: stripDesignP_bara,
      designTemp_C: 155,
      operatingPressure_bara: tc.stripperP_bara,
      operatingTemp_C: round(tc.stripperTempBot_C, 1),
      duty_MW: 0,
      power_kW: 0,
      governingCase: govSafetyCase,
      governingReason: `120% sets D=${stripD_m}m; ${CASE_MAP[govSafetyCase].shortLabel} governs MAWP (${stripDesignP_bara} bara).`,
      capex_kUSD: round(360 + stripD_m * stripH_m * 32, 0),
      geometry: {
        diameter_m: stripD_m,
        height_m: stripH_m,
        boundingBox: { width: stripD_m + 1.2, height: stripH_m, depth: stripD_m + 1.2 },
      },
      parameters: {
        'Column Diameter': `${stripD_m} m`,
        'Tangent Height': `${stripH_m} m`,
        'Design MAWP': `${stripDesignP_bara} bara`,
        'Flooding %': `${stripFloodPct}%`,
      },
      formulas: [
        {
          name: 'Design MAWP',
          expression: 'MAWP = max(3.5, 1.85 · P_op)',
          result: `${stripDesignP_bara} bara`,
          governingCase: govSafetyCase,
        },
      ],
      checks: stripChecks,
      hasBypassValve: overrides['C-103']?.hasBypassValve ?? false,
      hasControlLoop: overrides['C-103']?.hasControlLoop ?? true,
      insulation: overrides['C-103']?.insulation ?? true,
      instruments: ['PT-105', 'PCV-105', 'LT-105', 'PAH-105'],
      nozzleCount: 8,
      status: worstSeverity(stripChecks),
    });

    // 7. PSV-103 Stripper Relief Valve
    const psvChecks: DesignCheck[] = [
      {
        id: 'psv-state',
        label: 'Relief Valve State',
        value: tc.psvActive ? `RELIEVING (${round(tc.psvReliefLoad_tph, 1)} t/h)` : 'Seated / Armed',
        limit: `API 526 "${psvOrifice.letter}" (${psvOrifice.area_cm2} cm²)`,
        severity: tc.psvActive ? 'critical' : 'ok',
        caseId: cid,
        detail: tc.psvActive
          ? `Active relief! Required ${round(tc.psvReqArea_cm2, 1)} cm² ≤ installed ${psvOrifice.area_cm2} cm².`
          : `Sized by governing case: ${CASE_MAP[govSafetyCase].shortLabel}.`,
      },
    ];
    const c103Pos = getPos('C-103');
    equipment.push({
      id: 'PSV-103',
      tag: getTag('PSV-103'),
      name: DEFAULT_NODE_SPECS['PSV-103'].name,
      kind: 'psv',
      subPackage: getPkg('PSV-103'),
      position: overrides['PSV-103']?.position ?? { x: c103Pos.x, y: stripH_m + 0.5, z: c103Pos.z },
      pfdPos: DEFAULT_NODE_SPECS['PSV-103'].pfdPos,
      material: getMat('PSV-103'),
      designPressure_bara: stripDesignP_bara,
      designTemp_C: 165,
      operatingPressure_bara: tc.psvRelievingP_bara,
      operatingTemp_C: tc.psvReliefTemp_C,
      duty_MW: 0,
      power_kW: 0,
      governingCase: govSafetyCase,
      governingReason: `${CASE_MAP[govSafetyCase].shortLabel} yields ${round(maxPsvLoad_tph, 1)} t/h → Orifice "${psvOrifice.letter}".`,
      capex_kUSD: 42,
      geometry: {
        diameter_m: 0.65,
        height_m: 1.3,
        boundingBox: { width: 0.9, height: 1.3, depth: 0.9 },
      },
      parameters: {
        'Set Pressure': `${stripDesignP_bara} bara`,
        'API 526 Orifice': `"${psvOrifice.letter}" (${psvOrifice.area_cm2} cm²)`,
        'Governing Case': CASE_MAP[govSafetyCase].shortLabel,
        'Active Relief': `${round(tc.psvReliefLoad_tph, 2)} t/h`,
      },
      formulas: [
        {
          name: 'API 520 Gas Area',
          expression: 'A = 13160·W·√(T·Z/M) / (C·Kd·P·Kb)',
          result: `${round(maxPsvArea_cm2, 1)} cm² → "${psvOrifice.letter}"`,
          governingCase: govSafetyCase,
        },
      ],
      checks: psvChecks,
      hasBypassValve: false,
      hasControlLoop: false,
      insulation: false,
      instruments: ['ZSO-103'],
      nozzleCount: 2,
      status: worstSeverity(psvChecks),
    });

    // 8. E-102 Stripper Reboiler
    const e102Checks: DesignCheck[] = [
      {
        id: 'e102-duty',
        label: 'Thermal Flux Margin',
        value: `${round((tc.reboilerDuty_MW / (t120.reboilerDuty_MW * margin)) * 100, 0)}%`,
        limit: '≤ 100% Design',
        severity: is120 ? 'warning' : 'ok',
        caseId: cid,
        detail: 'Amine kettle bundle film boiling flux check.',
      },
    ];
    equipment.push({
      id: 'E-102',
      tag: getTag('E-102'),
      name: DEFAULT_NODE_SPECS['E-102'].name,
      kind: 'reboiler',
      subPackage: getPkg('E-102'),
      position: getPos('E-102'),
      pfdPos: DEFAULT_NODE_SPECS['E-102'].pfdPos,
      material: getMat('E-102'),
      designPressure_bara: 5.5,
      designTemp_C: 165,
      operatingPressure_bara: 3.5,
      operatingTemp_C: 139,
      duty_MW: round(tc.reboilerDuty_MW, 2),
      power_kW: 0,
      governingCase: 'TURNUP_120',
      governingReason: `120% regeneration duty (${round(t120.reboilerDuty_MW, 2)} MWth) sets A = ${e102Area_m2} m².`,
      capex_kUSD: round(210 + e102Area_m2 * 0.52, 0),
      geometry: {
        diameter_m: e102D_m,
        length_m: e102Len_m,
        boundingBox: { width: e102Len_m, height: e102D_m + 1.0, depth: e102D_m + 0.6 },
      },
      parameters: {
        'Total Duty': `${round(tc.reboilerDuty_MW, 2)} MWth`,
        'LP Steam / HP': `${round(tc.lpSteamDuty_MW, 1)} / ${round(tc.heatPumpDuty_MW, 1)} MW`,
        'Bundle Area': `${e102Area_m2} m²`,
      },
      formulas: [
        {
          name: 'Kettle Duty',
          expression: 'Q_reb = m_CO2 · SRD / 3.6',
          result: `${round(tc.reboilerDuty_MW, 2)} MWth`,
          governingCase: 'TURNUP_120',
        },
      ],
      checks: e102Checks,
      hasBypassValve: overrides['E-102']?.hasBypassValve ?? false,
      hasControlLoop: overrides['E-102']?.hasControlLoop ?? true,
      insulation: overrides['E-102']?.insulation ?? true,
      instruments: ['TCV-106', 'FT-106', 'LT-106'],
      nozzleCount: 4,
      status: worstSeverity(e102Checks),
    });

    // 9. E-103 Overhead Condenser
    const e103Checks: DesignCheck[] = [
      {
        id: 'e103-cw',
        label: 'Condensing Duty',
        value: isCWFail ? '0 MW (LOST)' : `${round(tc.condenserDuty_MW, 2)} MWth`,
        limit: 'CW Online',
        severity: isCWFail ? 'critical' : 'ok',
        caseId: cid,
        detail: isCWFail ? 'CW failure stops condensation — vapor surges to PSV-103!' : 'Normal reflux condensation.',
      },
    ];
    equipment.push({
      id: 'E-103',
      tag: getTag('E-103'),
      name: DEFAULT_NODE_SPECS['E-103'].name,
      kind: 'exchanger',
      subPackage: getPkg('E-103'),
      position: getPos('E-103'),
      pfdPos: DEFAULT_NODE_SPECS['E-103'].pfdPos,
      material: getMat('E-103'),
      designPressure_bara: stripDesignP_bara,
      designTemp_C: 150,
      operatingPressure_bara: tc.stripperP_bara,
      operatingTemp_C: tc.co2ProductTemp_C,
      duty_MW: round(tc.condenserDuty_MW, 2),
      power_kW: 0,
      governingCase: 'TURNUP_120',
      governingReason: `120% overhead steam sets A = ${e103Area_m2} m².`,
      capex_kUSD: round(120 + e103Area_m2 * 0.45, 0),
      geometry: {
        diameter_m: e103D_m,
        length_m: e103Len_m,
        boundingBox: { width: e103Len_m, height: e103D_m + 0.8, depth: e103D_m + 0.5 },
      },
      parameters: {
        'Condenser Duty': `${round(tc.condenserDuty_MW, 2)} MWth`,
        'Surface Area': `${e103Area_m2} m²`,
        'CO₂ Outlet T': `${tc.co2ProductTemp_C} °C`,
      },
      formulas: [
        {
          name: 'Condenser Area',
          expression: 'A = Q_cond,120 / (U · LMTD)',
          result: `${e103Area_m2} m²`,
          governingCase: 'TURNUP_120',
        },
      ],
      checks: e103Checks,
      hasBypassValve: false,
      hasControlLoop: true,
      insulation: false,
      instruments: ['TT-107', 'TCV-107'],
      nozzleCount: 4,
      status: worstSeverity(e103Checks),
    });

    // 10. V-101 Reflux Drum
    const v101Checks: DesignCheck[] = [
      {
        id: 'v101-out',
        label: 'Wet CO₂ Feed to Train',
        value: `${round(tc.co2Product_tph, 1)} t/h`,
        limit: '> 0 t/h normal',
        severity: cid === 'SAFETY_BLOCKED_OUTLET' || cid === 'SAFETY_COMP_TRIP' ? 'critical' : 'ok',
        caseId: cid,
        detail:
          cid === 'SAFETY_BLOCKED_OUTLET' || cid === 'SAFETY_COMP_TRIP'
            ? 'Downstream CO₂ export blocked / compressor tripped!'
            : 'Clean water/CO₂ disengagement to Compression Train.',
      },
    ];
    equipment.push({
      id: 'V-101',
      tag: getTag('V-101'),
      name: DEFAULT_NODE_SPECS['V-101'].name,
      kind: 'vessel',
      subPackage: getPkg('V-101'),
      position: getPos('V-101'),
      pfdPos: DEFAULT_NODE_SPECS['V-101'].pfdPos,
      material: getMat('V-101'),
      designPressure_bara: stripDesignP_bara,
      designTemp_C: 135,
      operatingPressure_bara: round(tc.stripperP_bara - 0.1, 2),
      operatingTemp_C: tc.co2ProductTemp_C,
      duty_MW: 0,
      power_kW: 0,
      governingCase: 'TURNUP_120',
      governingReason: `5-min holdup at 120% reflux sets ${v101D_m}×${v101Len_m} m.`,
      capex_kUSD: round(65 + v101D_m * v101Len_m * 14, 0),
      geometry: {
        diameter_m: v101D_m,
        length_m: v101Len_m,
        boundingBox: { width: v101Len_m, height: v101D_m + 1.0, depth: v101D_m + 0.5 },
      },
      parameters: {
        'Vessel D × L': `${v101D_m} × ${v101Len_m} m`,
        'Wet CO₂ Export': `${round(tc.co2Product_tph, 2)} t/h`,
      },
      formulas: [
        {
          name: 'Holdup Volume',
          expression: 'V_liq = Q_reflux · τ_5min',
          result: `${round((Math.PI / 4) * v101D_m * v101D_m * v101Len_m, 1)} m³`,
          governingCase: 'TURNUP_120',
        },
      ],
      checks: v101Checks,
      hasBypassValve: false,
      hasControlLoop: true,
      insulation: false,
      instruments: ['LT-108', 'FT-108', 'AT-108'],
      nozzleCount: 4,
      status: worstSeverity(v101Checks),
    });

    // 11. P-102 Lean Amine Pump
    const p102Checks: DesignCheck[] = [
      {
        id: 'p102-op',
        label: 'Lean Pump Point',
        value: `${round(tc.leanAmine_tph, 1)} t/h`,
        limit: `≤ ${round(t120.leanAmine_tph * margin, 1)} t/h`,
        severity: is50 ? 'warning' : 'ok',
        caseId: cid,
        detail: is50 ? 'VFD at 50% speed; monitor mechanical seal.' : 'Near Best Efficiency Point.',
      },
    ];
    equipment.push({
      id: 'P-102',
      tag: getTag('P-102'),
      name: DEFAULT_NODE_SPECS['P-102'].name,
      kind: 'pump',
      subPackage: getPkg('P-102'),
      position: getPos('P-102'),
      pfdPos: DEFAULT_NODE_SPECS['P-102'].pfdPos,
      material: getMat('P-102'),
      designPressure_bara: 9.5,
      designTemp_C: 145,
      operatingPressure_bara: 6.2,
      operatingTemp_C: round(tc.stripperTempBot_C, 1),
      duty_MW: 0,
      power_kW: round(tc.leanPumpPower_kW, 1),
      governingCase: 'TURNUP_120',
      governingReason: `120% lean flow sets ${round(t120.leanPumpPower_kW, 1)} kW.`,
      capex_kUSD: round(78 + t120.leanPumpPower_kW * 1.15, 0),
      geometry: {
        length_m: 2.0,
        width_m: 1.1,
        height_m: 1.1,
        boundingBox: { width: 2.2, height: 1.2, depth: 1.3 },
      },
      parameters: {
        'Lean Amine Flow': `${round(tc.leanAmine_tph, 1)} t/h`,
        'Shaft Power': `${round(tc.leanPumpPower_kW, 1)} kW`,
      },
      formulas: [
        {
          name: 'Shaft Power',
          expression: 'P = (m_lean · g · H) / η_p',
          result: `${round(tc.leanPumpPower_kW, 1)} kW`,
          governingCase: 'TURNUP_120',
        },
      ],
      checks: p102Checks,
      hasBypassValve: overrides['P-102']?.hasBypassValve ?? false,
      hasControlLoop: true,
      insulation: true,
      instruments: ['FT-109', 'PT-109', 'VFD-109'],
      nozzleCount: 2,
      status: worstSeverity(p102Checks),
    });

    // 12. E-104 Lean Amine Trim Cooler
    const e104Checks: DesignCheck[] = [
      {
        id: 'e104-cw',
        label: 'Lean Return Temp',
        value: isCWFail ? '66 °C (HIGH)' : '40 °C',
        limit: '≤ 45 °C',
        severity: isCWFail ? 'critical' : 'ok',
        caseId: cid,
        detail: isCWFail ? 'No CW to trim cool lean amine.' : 'Maintains 40 °C absorber feed.',
      },
    ];
    equipment.push({
      id: 'E-104',
      tag: getTag('E-104'),
      name: DEFAULT_NODE_SPECS['E-104'].name,
      kind: 'exchanger',
      subPackage: getPkg('E-104'),
      position: getPos('E-104'),
      pfdPos: DEFAULT_NODE_SPECS['E-104'].pfdPos,
      material: getMat('E-104'),
      designPressure_bara: 9.0,
      designTemp_C: 110,
      operatingPressure_bara: 4.5,
      operatingTemp_C: isCWFail ? 66 : 40,
      duty_MW: round(tc.leanCoolerDuty_MW, 2),
      power_kW: 0,
      governingCase: 'TURNUP_120',
      governingReason: `120% lean cooling sets plate area A = ${e104Area_m2} m².`,
      capex_kUSD: round(90 + e104Area_m2 * 0.36, 0),
      geometry: {
        length_m: e104Len_m,
        width_m: 1.5,
        height_m: 2.2,
        boundingBox: { width: e104Len_m, height: 2.2, depth: 1.6 },
      },
      parameters: {
        'Trim Duty': `${round(tc.leanCoolerDuty_MW, 2)} MWth`,
        'Plate Area': `${e104Area_m2} m²`,
      },
      formulas: [
        {
          name: 'Plate Area',
          expression: 'A = Q_trim,120 / (U · LMTD)',
          result: `${e104Area_m2} m²`,
          governingCase: 'TURNUP_120',
        },
      ],
      checks: e104Checks,
      hasBypassValve: false,
      hasControlLoop: true,
      insulation: false,
      instruments: ['TT-110', 'TCV-110'],
      nozzleCount: 4,
      status: worstSeverity(e104Checks),
    });

    // ================= PKG 6: DUAL-MODE CO₂ COMPRESSION & CONDITIONING =================
    // 13. K-601 Integrally Geared CO₂ Compressor
    const k601DesignP = isLiq ? 24 : 98;
    const k601Stages = isLiq ? 2 : 4;
    const k601Checks: DesignCheck[] = [
      {
        id: 'k601-trip',
        label: 'Compressor State',
        value: tc.compTripped
          ? 'TRIPPED (Anti-Surge Open)'
          : is50
          ? 'IGV Turndown (50%)'
          : `${k601Stages}-Stage Online`,
        limit: 'API 617 Continuous',
        severity: tc.compTripped ? 'critical' : is50 ? 'warning' : 'ok',
        caseId: cid,
        detail: tc.compTripped
          ? 'ESDV closed / compressor trip — anti-surge recycle & Stripper relief active!'
          : is50
          ? 'Inlet guide vanes throttled + partial anti-surge recycle at 50% load.'
          : `Compressing ${round(tc.co2ExportFlow_tph, 1)} t/h CO₂ to ${isLiq ? 17 : 85} bara.`,
      },
    ];
    equipment.push({
      id: 'K-601',
      tag: getTag('K-601'),
      name: isLiq ? '2-Stage CO₂ Compressor Skid' : '4-Stage Integrally Geared CO₂ Compressor',
      kind: 'compressor',
      subPackage: getPkg('K-601'),
      position: getPos('K-601'),
      pfdPos: DEFAULT_NODE_SPECS['K-601'].pfdPos,
      material: getMat('K-601'),
      designPressure_bara: k601DesignP,
      designTemp_C: 160,
      operatingPressure_bara: isLiq ? 17 : 85,
      operatingTemp_C: isCWFail ? 145 : 48,
      duty_MW: round(tc.co2CompIntercool_MW, 2),
      power_kW: round(tc.co2CompPower_kW, 1),
      governingCase: 'TURNUP_120',
      governingReason: `120% CO₂ rate sets ${round(t120.co2CompPower_kW, 0)} kWe motor (${k601Stages} stages).`,
      capex_kUSD: round((isLiq ? 680 : 1250) + t120.co2CompPower_kW * 0.42, 0),
      geometry: {
        length_m: isLiq ? 4.8 : 6.4,
        width_m: 3.6,
        height_m: 3.2,
        boundingBox: { width: isLiq ? 5.0 : 6.6, height: 3.4, depth: 3.8 },
      },
      parameters: {
        'Export Mode': isLiq ? 'Liquefaction (17 bara)' : 'Pipeline (85 bara)',
        'Stages': `${k601Stages} stages w/ Intercoolers`,
        'Shaft Power': `${round(tc.co2CompPower_kW, 0)} kWe`,
        'Intercooler Duty': `${round(tc.co2CompIntercool_MW, 2)} MWth`,
        'Specific Work': `${round(tc.co2CompPower_kW / Math.max(0.1, tc.co2ExportFlow_tph), 1)} kWh/tCO₂`,
      },
      formulas: [
        {
          name: 'Polytropic CO₂ Compression',
          expression: 'W = N · (Z·R·T / n) · [(P₂/P₁)^(n/N) - 1]',
          result: `${round(tc.co2CompPower_kW, 0)} kWe`,
          governingCase: 'TURNUP_120',
        },
      ],
      checks: k601Checks,
      hasBypassValve: true,
      hasControlLoop: true,
      insulation: false,
      instruments: ['FT-601', 'PT-601', 'ASV-601', 'VT-601'],
      nozzleCount: 4,
      status: worstSeverity(k601Checks),
    });

    // 14. D-601 CO₂ Dehydration & Polishing Unit
    const d601Checks: DesignCheck[] = [
      {
        id: 'd601-h2o',
        label: 'Outlet Moisture Spec',
        value: tc.compTripped ? 'Standby' : '< 25 ppmv H₂O',
        limit: '≤ 30 ppmv (Hydrate/Corrosion)',
        severity: 'ok',
        caseId: cid,
        detail: 'Twin-bed 3A Molecular Sieve prevents carbonic acid corrosion & hydrate ice.',
      },
    ];
    equipment.push({
      id: 'D-601',
      tag: getTag('D-601'),
      name: DEFAULT_NODE_SPECS['D-601'].name,
      kind: 'dryer',
      subPackage: getPkg('D-601'),
      position: getPos('D-601'),
      pfdPos: DEFAULT_NODE_SPECS['D-601'].pfdPos,
      material: getMat('D-601'),
      designPressure_bara: k601DesignP,
      designTemp_C: 260,
      operatingPressure_bara: isLiq ? 16.5 : 84,
      operatingTemp_C: 40,
      duty_MW: 0.35,
      power_kW: 35,
      governingCase: 'TURNUP_120',
      governingReason: `120% wet CO₂ water load sizes twin 3A mol-sieve adsorption beds.`,
      capex_kUSD: round(320 + t120.co2Captured_tph * 11, 0),
      geometry: {
        diameter_m: 1.4,
        height_m: 6.2,
        width_m: 3.8,
        boundingBox: { width: 4.0, height: 6.4, depth: 2.2 },
      },
      parameters: {
        'Configuration': '2 × 100% Mol-Sieve Towers',
        'Outlet H₂O': '< 25 ppmv',
        'Operating P': `${isLiq ? 16.5 : 84} bara`,
      },
      formulas: [
        {
          name: 'Adsorption Bed Sizing',
          expression: 'M_sieve = (m_H2O · t_cycle) / q_eq',
          result: `${round(t120.co2Captured_tph * 0.28, 1)} t sieve`,
          governingCase: 'TURNUP_120',
        },
      ],
      checks: d601Checks,
      hasBypassValve: false,
      hasControlLoop: true,
      insulation: true,
      instruments: ['AT-602', 'TT-602', 'PDT-602'],
      nozzleCount: 4,
      status: worstSeverity(d601Checks),
    });

    // 15. U-601 Dual-Mode Conditioning Unit: P-601 Dense-Phase Pump (150 bara) OR E-605 Cryogenic Liquefier (-28°C)
    const u601Checks: DesignCheck[] = [
      {
        id: 'u601-mode',
        label: isLiq ? 'Cryogenic Liquefaction' : 'Dense-Phase Boost',
        value: tc.compTripped
          ? 'OFFLINE'
          : isLiq
          ? `-28 °C / 15.5 bara`
          : `${basis.pipelineExportP_bara} bara / 38 °C`,
        limit: isLiq ? 'T ≤ -25 °C (Liquid)' : 'P ≥ 110 bara (Supercritical)',
        severity: tc.compTripped || (isLiq && isCWFail) ? 'critical' : 'ok',
        caseId: cid,
        detail: isLiq
          ? 'NH₃ refrigeration chiller condenses dry CO₂ to -28°C liquid for ship/truck transport.'
          : `Dense-phase CO₂ boosted to ${basis.pipelineExportP_bara} bara (ASME 900# pipeline spec).`,
      },
    ];
    equipment.push({
      id: 'U-601',
      tag: getTag('U-601', isLiq ? 'E-605' : 'P-601'),
      name: isLiq ? 'CO₂ Liquefier & NH₃ Chiller Skid' : 'Dense-Phase CO₂ Booster Pump (900#)',
      kind: isLiq ? 'chiller' : 'pump',
      subPackage: getPkg('U-601'),
      position: getPos('U-601'),
      pfdPos: DEFAULT_NODE_SPECS['U-601'].pfdPos,
      material: getMat('U-601', isLiq ? 'LTCS / SS316L Brazed' : 'Duplex 2205 (900#)'),
      designPressure_bara: isLiq ? 24 : Math.max(165, basis.pipelineExportP_bara + 18),
      designTemp_C: isLiq ? -40 : 85,
      operatingPressure_bara: tc.co2ExportP_bara,
      operatingTemp_C: tc.co2ExportT_C,
      duty_MW: round(tc.co2CondCooling_MW, 2),
      power_kW: round(tc.co2CondStagePower_kW, 1),
      governingCase: 'TURNUP_120',
      governingReason: isLiq
        ? `120% liquefaction cooling (${round(t120.co2CondCooling_MW, 2)} MWth) sizes NH₃ chiller.`
        : `120% dense-phase boost to ${basis.pipelineExportP_bara} bara sizes 900# pump.`,
      capex_kUSD: isLiq
        ? round(640 + t120.co2CondStagePower_kW * 0.65, 0)
        : round(240 + t120.co2CondStagePower_kW * 1.1, 0),
      geometry: isLiq
        ? {
            length_m: 5.2,
            width_m: 3.0,
            height_m: 3.1,
            boundingBox: { width: 5.4, height: 3.2, depth: 3.2 },
          }
        : {
            length_m: 2.8,
            width_m: 1.6,
            height_m: 1.4,
            boundingBox: { width: 3.0, height: 1.6, depth: 1.8 },
          },
      parameters: isLiq
        ? {
            'Mode': 'Ship/Truck Liquefaction',
            'Liquefaction T / P': '-28 °C / 15.5 bara',
            'Chiller Power (COP 2.55)': `${round(tc.co2CondStagePower_kW, 0)} kWe`,
            'CW Heat Rejection': `${round(tc.co2CondCooling_MW, 2)} MWth`,
          }
        : {
            'Mode': 'Pipeline Dense-Phase',
            'Discharge P / T': `${basis.pipelineExportP_bara} bara / 38 °C`,
            'Fluid Density': '760 kg/m³ (Supercritical)',
            'Pump Power': `${round(tc.co2CondStagePower_kW, 0)} kWe`,
          },
      formulas: isLiq
        ? [
            {
              name: 'Refrigeration Power',
              expression: 'W_chiller = Q_liq / COP_NH3',
              result: `${round(tc.co2CondStagePower_kW, 0)} kWe`,
              governingCase: 'TURNUP_120',
            },
          ]
        : [
            {
              name: 'Dense-Phase Pump Power',
              expression: 'P = (m_CO2 / ρ_dense) · ΔP / η_p',
              result: `${round(tc.co2CondStagePower_kW, 0)} kWe`,
              governingCase: 'TURNUP_120',
            },
          ],
      checks: u601Checks,
      hasBypassValve: false,
      hasControlLoop: true,
      insulation: isLiq,
      instruments: isLiq ? ['TT-605', 'PT-605', 'TCV-605'] : ['PT-605', 'FT-605', 'ESDV-605'],
      nozzleCount: 4,
      status: worstSeverity(u601Checks),
    });

    // 16. V-602 Refrigerated CO₂ Bullet Tanks (Liquefaction) OR Pipeline Custody Metering Skid (Pipeline)
    equipment.push({
      id: 'V-602',
      tag: getTag('V-602', isLiq ? 'V-602A/B' : 'MS-602'),
      name: isLiq ? 'Refrigerated CO₂ Bullet Tanks (48h)' : 'Pipeline Custody Metering & ESDV Skid',
      kind: isLiq ? 'bullet' : 'vessel',
      subPackage: getPkg('V-602'),
      position: getPos('V-602'),
      pfdPos: DEFAULT_NODE_SPECS['V-602'].pfdPos,
      material: getMat('V-602', isLiq ? 'LTCS SA-537 Cl.1 (-40°C)' : 'Duplex 2205 (900#)'),
      designPressure_bara: isLiq ? 22 : Math.max(165, basis.pipelineExportP_bara + 18),
      designTemp_C: isLiq ? -40 : 65,
      operatingPressure_bara: tc.co2ExportP_bara,
      operatingTemp_C: tc.co2ExportT_C,
      duty_MW: 0,
      power_kW: isLiq ? 18 : 5,
      governingCase: 'NOMINAL',
      governingReason: isLiq
        ? `48-hour liquid CO₂ ship/truck buffer sets ${bulletTotalVol_m3} m³ (2 × horizontal bullets).`
        : `Fiscal custody Coriolis metering & 900# pipeline ESDV at ${basis.pipelineExportP_bara} bara.`,
      capex_kUSD: isLiq ? round(480 + bulletTotalVol_m3 * 1.15, 0) : 195,
      geometry: isLiq
        ? {
            diameter_m: 3.2,
            length_m: bulletLen_m,
            boundingBox: { width: bulletLen_m, height: 4.2, depth: 7.4 },
          }
        : {
            diameter_m: 1.1,
            length_m: 3.6,
            boundingBox: { width: 3.8, height: 2.0, depth: 2.4 },
          },
      parameters: isLiq
        ? {
            'Storage Volume': `${bulletTotalVol_m3} m³ (48h buffer)`,
            'Storage Conditions': '-28 °C / 15.5 bara',
            'Export Flow': `${round(tc.co2ExportFlow_tph, 1)} t/h Liquid CO₂`,
          }
        : {
            'Pipeline Spec': `${basis.pipelineExportP_bara} bara · ASME 900#`,
            'Export Flow': `${round(tc.co2ExportFlow_tph, 1)} t/h Dense CO₂`,
            'Purity (Dry)': '99.7 mol% CO₂',
          },
      formulas: [
        {
          name: isLiq ? '48h Cryo Buffer' : 'Pipeline Export Rate',
          expression: isLiq ? 'V = (m_CO2 · 48h) / ρ_liq' : 'm_exp = m_CO2 (dry)',
          result: isLiq ? `${bulletTotalVol_m3} m³` : `${round(tc.co2ExportFlow_tph * 24, 0)} TPD`,
          governingCase: 'NOMINAL',
        },
      ],
      checks: [
        {
          id: 'v602-ok',
          label: isLiq ? 'Cryo Tank Integrity' : 'Pipeline Custody Export',
          value: tc.compTripped ? 'ISOLATED (ESDV)' : `${round(tc.co2ExportFlow_tph * 24, 0)} TPD`,
          limit: isLiq ? '≤ 22 bara MAWP' : `${basis.pipelineExportP_bara} bara Spec`,
          severity: tc.compTripped ? 'warning' : 'ok',
          caseId: cid,
          detail: isLiq
            ? 'Double-walled polyurethane insulated LTCS cryogenic bullets.'
            : 'Fiscal metering skid connected to sequestration trunkline.',
        },
      ],
      hasBypassValve: false,
      hasControlLoop: true,
      insulation: isLiq,
      instruments: isLiq ? ['LT-606', 'PT-606', 'PSV-606'] : ['FT-606', 'AT-606', 'ESDV-606'],
      nozzleCount: 4,
      status: tc.compTripped ? 'warning' : 'ok',
    });

    // 17. BLR-201 Steam Boiler
    const blrChecks: DesignCheck[] = [
      {
        id: 'blr-load',
        label: 'Boiler Firing Rate',
        value: `${round((tc.lpSteamFlow_tph / Math.max(0.1, blrDesignSteam_tph)) * 100, 0)}%`,
        limit: '25% – 100% MCR',
        severity: tc.lpSteamFlow_tph > blrDesignSteam_tph ? 'warning' : 'ok',
        caseId: cid,
        detail: basis.heatPumpEnabled
          ? `Reduced ${basis.heatPumpShare_pct}% via Heat Pump HP-301.`
          : 'Supplying 100% of reboiler steam duty.',
      },
    ];
    equipment.push({
      id: 'BLR-201',
      tag: getTag('BLR-201'),
      name: DEFAULT_NODE_SPECS['BLR-201'].name,
      kind: 'boiler',
      subPackage: getPkg('BLR-201'),
      position: getPos('BLR-201'),
      pfdPos: DEFAULT_NODE_SPECS['BLR-201'].pfdPos,
      material: getMat('BLR-201'),
      designPressure_bara: 6.0,
      designTemp_C: 185,
      operatingPressure_bara: 3.5,
      operatingTemp_C: 139,
      duty_MW: round(tc.lpSteamDuty_MW, 2),
      power_kW: 45,
      governingCase: 'TURNUP_120',
      governingReason: `120% net steam (${blrDesignSteam_tph} t/h MCR) sizes boiler skid.`,
      capex_kUSD: round(320 + blrDesignSteam_tph * 36, 0),
      geometry: {
        length_m: blrLen_m,
        width_m: 3.4,
        height_m: 3.8,
        boundingBox: { width: blrLen_m, height: 6.5, depth: 3.6 },
      },
      parameters: {
        'LP Steam Export': `${round(tc.lpSteamFlow_tph, 2)} t/h`,
        'Design MCR': `${blrDesignSteam_tph} t/h`,
        'Thermal Output': `${round(tc.lpSteamDuty_MW, 2)} MWth`,
      },
      formulas: [
        {
          name: 'LP Steam Demand',
          expression: 'm_stm = (Q_reb - Q_HP) / λ_stm',
          result: `${round(tc.lpSteamFlow_tph, 2)} t/h`,
          governingCase: 'TURNUP_120',
        },
      ],
      checks: blrChecks,
      hasBypassValve: true,
      hasControlLoop: true,
      insulation: true,
      instruments: ['FT-201', 'PT-201', 'PCV-201'],
      nozzleCount: 4,
      status: worstSeverity(blrChecks),
    });

    // 18. V-201 Condensate Skid
    equipment.push({
      id: 'V-201',
      tag: getTag('V-201'),
      name: DEFAULT_NODE_SPECS['V-201'].name,
      kind: 'vessel',
      subPackage: getPkg('V-201'),
      position: getPos('V-201'),
      pfdPos: DEFAULT_NODE_SPECS['V-201'].pfdPos,
      material: getMat('V-201'),
      designPressure_bara: 5.0,
      designTemp_C: 160,
      operatingPressure_bara: 2.2,
      operatingTemp_C: 123,
      duty_MW: 0,
      power_kW: 12,
      governingCase: 'TURNUP_120',
      governingReason: 'Sized for 120% condensate return surge.',
      capex_kUSD: 115,
      geometry: {
        diameter_m: 1.4,
        length_m: 3.4,
        boundingBox: { width: 3.4, height: 2.2, depth: 1.8 },
      },
      parameters: {
        'Condensate Return': `${round(tc.lpSteamFlow_tph, 2)} t/h`,
        'Return Temp': '123 °C',
      },
      formulas: [
        {
          name: 'Condensate Balance',
          expression: 'm_cond = m_stm',
          result: `${round(tc.lpSteamFlow_tph, 2)} t/h`,
          governingCase: 'TURNUP_120',
        },
      ],
      checks: [
        {
          id: 'v201-ok',
          label: 'Level Control',
          value: '55% Normal',
          limit: '20% – 80%',
          severity: 'ok',
          caseId: cid,
          detail: 'Closed-loop hot condensate recovery.',
        },
      ],
      hasBypassValve: false,
      hasControlLoop: true,
      insulation: true,
      instruments: ['LT-202', 'LCV-202'],
      nozzleCount: 3,
      status: 'ok',
    });

    // 19. HP-301 Industrial Heat Pump
    const hpChecks: DesignCheck[] = [
      {
        id: 'hp-status',
        label: 'Heat Pump State',
        value: !basis.heatPumpEnabled
          ? 'BYPASSED'
          : isCWFail
          ? 'TRIPPED'
          : `ONLINE (COP ${basis.heatPumpCOP})`,
        limit: 'COP ≥ 2.5',
        severity: isCWFail && basis.heatPumpEnabled ? 'warning' : 'ok',
        caseId: cid,
        detail: !basis.heatPumpEnabled
          ? 'Disabled — full reboiler duty shifted to BLR-201.'
          : `Upgrades ${round(tc.heatPumpWasteHeat_MW, 2)} MWth waste heat to ${round(tc.heatPumpDuty_MW, 2)} MWth LP steam.`,
      },
    ];
    equipment.push({
      id: 'HP-301',
      tag: getTag('HP-301'),
      name: DEFAULT_NODE_SPECS['HP-301'].name,
      kind: 'heatpump',
      subPackage: getPkg('HP-301'),
      position: getPos('HP-301'),
      pfdPos: DEFAULT_NODE_SPECS['HP-301'].pfdPos,
      material: getMat('HP-301'),
      designPressure_bara: 6.0,
      designTemp_C: 165,
      operatingPressure_bara: 3.5,
      operatingTemp_C: 140,
      duty_MW: round(tc.heatPumpDuty_MW, 2),
      power_kW: round(tc.heatPumpWork_MW * 1000, 1),
      governingCase: 'TURNUP_120',
      governingReason: basis.heatPumpEnabled
        ? `120% heat upgrade (${hpDesignDuty_MW} MWth) sizes compressor skid.`
        : 'Currently bypassed in Design Basis.',
      capex_kUSD: basis.heatPumpEnabled ? round(450 + hpDesignDuty_MW * 310, 0) : 0,
      geometry: {
        length_m: hpLen_m,
        width_m: 3.2,
        height_m: 3.4,
        boundingBox: { width: hpLen_m, height: 3.5, depth: 3.4 },
      },
      parameters: {
        'Thermal Output': `${round(tc.heatPumpDuty_MW, 2)} MWth`,
        'Waste Heat Credit': `${round(tc.heatPumpWasteHeat_MW, 2)} MWth`,
        'Compressor Power': `${round(tc.heatPumpWork_MW * 1000, 0)} kWe`,
      },
      formulas: [
        {
          name: 'Heat Pump Work',
          expression: 'W_comp = Q_HP / COP',
          result: `${round(tc.heatPumpWork_MW, 2)} MWe`,
          governingCase: 'TURNUP_120',
        },
      ],
      checks: hpChecks,
      hasBypassValve: true,
      hasControlLoop: true,
      insulation: true,
      instruments: ['FT-301', 'PT-301', 'VFD-301'],
      nozzleCount: 4,
      status: worstSeverity(hpChecks),
    });

    // 20. CT-401 Cooling Tower
    const ctChecks: DesignCheck[] = [
      {
        id: 'ct-op',
        label: 'Cooling Tower Cells',
        value: isCWFail ? 'OFFLINE (TRIP)' : `${ctCells} Cells (${round(tc.totalCoolingDuty_MW, 1)} MWth)`,
        limit: `≤ ${round(ctDesignDuty_MW, 1)} MWth`,
        severity: isCWFail ? 'critical' : 'ok',
        caseId: cid,
        detail: isCWFail
          ? 'Cooling water circulation lost!'
          : `Includes Capture Core + CO₂ ${isLiq ? 'Chiller/Comp' : 'Intercoolers'} minus Heat Pump credit.`,
      },
    ];
    equipment.push({
      id: 'CT-401',
      tag: getTag('CT-401'),
      name: DEFAULT_NODE_SPECS['CT-401'].name,
      kind: 'coolingtower',
      subPackage: getPkg('CT-401'),
      position: getPos('CT-401'),
      pfdPos: DEFAULT_NODE_SPECS['CT-401'].pfdPos,
      material: getMat('CT-401'),
      designPressure_bara: 1.01,
      designTemp_C: 55,
      operatingPressure_bara: 1.01,
      operatingTemp_C: basis.cwSupplyTemp_C + basis.cwDeltaT_C,
      duty_MW: round(tc.totalCoolingDuty_MW, 2),
      power_kW: round(tc.ctFanPower_kW, 1),
      governingCase: 'TURNUP_120',
      governingReason: `120% net cooling (${round(ctDesignDuty_MW, 1)} MWth) sets ${ctCells} modular FRP cells.`,
      capex_kUSD: round(220 + ctCells * 195, 0),
      geometry: {
        cells: ctCells,
        width_m: ctWidth_m,
        length_m: 4.4,
        height_m: 5.4,
        boundingBox: { width: ctWidth_m, height: 6.2, depth: 4.6 },
      },
      parameters: {
        'Modular Cells': `${ctCells} cells`,
        'Total Cooling': `${round(tc.totalCoolingDuty_MW, 2)} MWth`,
        'CW Flow': `${round(tc.cwFlow_m3h, 0)} m³/h`,
        'Make-Up Water': `${round(tc.cwMakeup_m3h, 1)} m³/h`,
      },
      formulas: [
        {
          name: 'CW Circulation',
          expression: 'V_CW = Q_cool / (ρ · Cp · ΔT_CW)',
          result: `${round(tc.cwFlow_m3h, 0)} m³/h`,
          governingCase: 'TURNUP_120',
        },
      ],
      checks: ctChecks,
      hasBypassValve: false,
      hasControlLoop: true,
      insulation: false,
      instruments: ['TT-401', 'LT-401', 'VFD-401'],
      nozzleCount: 3,
      status: worstSeverity(ctChecks),
    });

    // 21. P-401 CW Circulation Pumps
    const p401Checks: DesignCheck[] = [
      {
        id: 'p401-trip',
        label: 'CW Pump Status',
        value: isCWFail ? 'TRIPPED (0 m³/h)' : `${round(tc.cwFlow_m3h, 0)} m³/h`,
        limit: '2×50% + 1 Standby',
        severity: isCWFail ? 'critical' : 'ok',
        caseId: cid,
        detail: isCWFail ? 'Total CW circulation failure initiating event.' : 'Normal header 4.2 bara.',
      },
    ];
    equipment.push({
      id: 'P-401',
      tag: getTag('P-401'),
      name: DEFAULT_NODE_SPECS['P-401'].name,
      kind: 'pump',
      subPackage: getPkg('P-401'),
      position: getPos('P-401'),
      pfdPos: DEFAULT_NODE_SPECS['P-401'].pfdPos,
      material: getMat('P-401'),
      designPressure_bara: 7.0,
      designTemp_C: 55,
      operatingPressure_bara: isCWFail ? 1.0 : 4.2,
      operatingTemp_C: basis.cwSupplyTemp_C,
      duty_MW: 0,
      power_kW: round(tc.cwPumpPower_kW, 1),
      governingCase: 'TURNUP_120',
      governingReason: `120% CW flow (${round(t120.cwFlow_m3h, 0)} m³/h) governs pump skid.`,
      capex_kUSD: round(95 + t120.cwPumpPower_kW * 0.95, 0),
      geometry: {
        length_m: 2.8,
        width_m: 1.6,
        height_m: 1.3,
        boundingBox: { width: 2.8, height: 1.4, depth: 1.8 },
      },
      parameters: {
        'CW Flow': `${round(tc.cwFlow_m3h, 0)} m³/h`,
        'Pump Power': `${round(tc.cwPumpPower_kW, 1)} kW`,
      },
      formulas: [
        {
          name: 'CW Pump Power',
          expression: 'P_CW = (V_CW · ρ · g · H) / η',
          result: `${round(tc.cwPumpPower_kW, 1)} kW`,
          governingCase: 'TURNUP_120',
        },
      ],
      checks: p401Checks,
      hasBypassValve: false,
      hasControlLoop: true,
      insulation: false,
      instruments: ['PT-402', 'FT-402'],
      nozzleCount: 2,
      status: worstSeverity(p401Checks),
    });

    // 22. TK-501 Amine Storage Tank
    equipment.push({
      id: 'TK-501',
      tag: getTag('TK-501'),
      name: DEFAULT_NODE_SPECS['TK-501'].name,
      kind: 'tank',
      subPackage: getPkg('TK-501'),
      position: getPos('TK-501'),
      pfdPos: DEFAULT_NODE_SPECS['TK-501'].pfdPos,
      material: getMat('TK-501'),
      designPressure_bara: 1.05,
      designTemp_C: 65,
      operatingPressure_bara: 1.02,
      operatingTemp_C: 25,
      duty_MW: 0,
      power_kW: 5,
      governingCase: 'NOMINAL',
      governingReason: `14-day solvent make-up + system drain sets ${tkVol_m3} m³.`,
      capex_kUSD: round(95 + tkVol_m3 * 1.4, 0),
      geometry: {
        diameter_m: tkD_m,
        height_m: tkH_m,
        boundingBox: { width: tkD_m + 0.6, height: tkH_m, depth: tkD_m + 0.6 },
      },
      parameters: {
        'Tank Volume': `${tkVol_m3} m³`,
        'D × H': `${tkD_m} × ${tkH_m} m`,
      },
      formulas: [
        {
          name: 'Inventory Volume',
          expression: 'V_tank = max(45, 0.32 · m_lean)',
          result: `${tkVol_m3} m³`,
          governingCase: 'NOMINAL',
        },
      ],
      checks: [
        {
          id: 'tk-n2',
          label: 'N₂ Blanket',
          value: '+20 mbar',
          limit: '10 – 40 mbar',
          severity: 'ok',
          caseId: cid,
          detail: 'Prevents oxidative amine degradation.',
        },
      ],
      hasBypassValve: false,
      hasControlLoop: true,
      insulation: false,
      instruments: ['LT-501', 'PCV-501'],
      nozzleCount: 4,
      status: 'ok',
    });

    // 23. SWG-501 Electrical Substation & MCC
    const swgLoadPct = round(((tc.totalPower_kW / 0.85) / swgDesign_kVA) * 100, 1);
    const swgChecks: DesignCheck[] = [
      {
        id: 'swg-load',
        label: 'Transformer Loading',
        value: `${swgLoadPct}% (${round(tc.totalPower_kW / 1000, 2)} MWe)`,
        limit: '≤ 95% Rated kVA',
        severity: swgLoadPct > 95 ? 'warning' : 'ok',
        caseId: cid,
        detail: `Feeds Capture Core + Heat Pump + CO₂ Compressor (${swgDesign_kVA} kVA).`,
      },
    ];
    equipment.push({
      id: 'SWG-501',
      tag: getTag('SWG-501'),
      name: DEFAULT_NODE_SPECS['SWG-501'].name,
      kind: 'substation',
      subPackage: getPkg('SWG-501'),
      position: getPos('SWG-501'),
      pfdPos: DEFAULT_NODE_SPECS['SWG-501'].pfdPos,
      material: getMat('SWG-501'),
      designPressure_bara: 1.01,
      designTemp_C: 45,
      operatingPressure_bara: 1.01,
      operatingTemp_C: 24,
      duty_MW: 0,
      power_kW: round(tc.totalPower_kW, 1),
      governingCase: 'TURNUP_120',
      governingReason: `120% full CCUS load (${round(t120.totalPower_kW, 0)} kWe) sets ${swgDesign_kVA} kVA.`,
      capex_kUSD: round(260 + swgDesign_kVA * 0.14, 0),
      geometry: {
        length_m: 6.4,
        width_m: 3.4,
        height_m: 3.2,
        boundingBox: { width: 6.4, height: 3.4, depth: 3.6 },
      },
      parameters: {
        'Total Plant Power': `${round(tc.totalPower_kW, 0)} kWe`,
        'Rated Transformer': `${swgDesign_kVA} kVA`,
        'Loading': `${swgLoadPct}%`,
      },
      formulas: [
        {
          name: 'Substation Rating',
          expression: 'S_tx = (ΣP_120 · margin) / cos φ',
          result: `${swgDesign_kVA} kVA`,
          governingCase: 'TURNUP_120',
        },
      ],
      checks: swgChecks,
      hasBypassValve: false,
      hasControlLoop: false,
      insulation: false,
      instruments: ['EI-501', 'DCS-UPS'],
      nozzleCount: 0,
      status: worstSeverity(swgChecks),
    });

    const eqMap = Object.fromEntries(equipment.map((e) => [e.id, e])) as Record<string, EquipmentNode>;

    // Build hydraulically sized + 3D routed + B31.3 stress-checked StreamEdges
    const buildStream = (cfg: {
      id: string;
      serviceCode: string;
      name: string;
      fromId: string;
      toId: string;
      phase: FluidPhase;
      pipeSpec: string;
      massFlow_tph: number;
      density_kgm3: number;
      designMassFlow_tph: number;
      targetVel_ms: number;
      maxVel_ms: number;
      temp_C: number;
      pressure_bara: number;
      co2_wtPct: number;
      h2o_wtPct: number;
      amine_wtPct: number;
      enthalpy_MW: number;
      isReliefLine?: boolean;
      activeInCase?: boolean;
      controlValveTag?: string;
      defaultInsulation_mm?: number;
    }): StreamEdge => {
      const fromEq = eqMap[cfg.fromId];
      const toEq = eqMap[cfg.toId];
      const rov = routeOverrides[cfg.id];

      const { waypoints, length_m, elbowCount, hasExpansionLoop } = buildPipeWaypoints(
        cfg.id,
        fromEq,
        toEq,
        cfg.isReliefLine ?? false,
        rov
      );

      const designVol_m3s = Math.max(0.005, (cfg.designMassFlow_tph * 1000) / (3600 * cfg.density_kgm3));
      const reqDia_m = Math.sqrt((4 * designVol_m3s) / (Math.PI * cfg.targetVel_ms));
      const nps = selectStandardNPS(reqDia_m, cfg.phase === 'Gas' || cfg.phase === 'Steam' ? 4 : 2);
      const dn = npsToDN(nps);
      const actualID_m = nps * 0.0254 * 0.94;
      const pipeArea_m2 = (Math.PI * actualID_m * actualID_m) / 4;

      const volFlow_m3h = (cfg.massFlow_tph * 1000) / cfg.density_kgm3;
      const velocity_ms = round((volFlow_m3h / 3600) / pipeArea_m2, 2);

      const frictionFactor = cfg.phase === 'Gas' || cfg.phase === 'Steam' ? 0.016 : 0.019;
      const fittingsMult = 1 + elbowCount * 0.08;
      const dp_Pa =
        frictionFactor * (length_m / actualID_m) * (0.5 * cfg.density_kgm3 * velocity_ms * velocity_ms) * fittingsMult;
      const pressureDrop_bar = round(dp_Pa / 1e5, 3);

      const supports = buildPipeSupports(cfg.id, waypoints, nps, cfg.temp_C, rov);
      const stress = evaluatePipeStress({
        streamId: cfg.id,
        pipeSpec: cfg.pipeSpec,
        nps,
        temp_C: cfg.temp_C,
        pressure_bara: cfg.pressure_bara,
        length_m,
        waypoints,
        supports,
        hasExpansionLoop,
      });

      const insulation_mm =
        rov?.insulation_mm ??
        cfg.defaultInsulation_mm ??
        (cfg.temp_C > 80 || cfg.temp_C < 0 ? 50 : 0);

      const isTiePoint = fromEq.subPackage !== toEq.subPackage;
      const other_wtPct = round(Math.max(0, 100 - cfg.co2_wtPct - cfg.h2o_wtPct - cfg.amine_wtPct), 1);

      let status: CheckSeverity = 'ok';
      if ((cfg.isReliefLine && cfg.activeInCase) || velocity_ms > cfg.maxVel_ms * 1.15 || stress.status === 'critical') {
        status = 'critical';
      } else if (velocity_ms > cfg.maxVel_ms || stress.status === 'warning') {
        status = 'warning';
      }

      return {
        id: cfg.id,
        lineNumber: `100-${cfg.serviceCode}-${nps}"-${cfg.pipeSpec}`,
        name: cfg.name,
        fromId: cfg.fromId,
        toId: cfg.toId,
        phase: cfg.phase,
        pipeSpec: cfg.pipeSpec,
        nominalSize_in: nps,
        nominalDN: dn,
        insulation_mm,
        massFlow_tph: round(cfg.massFlow_tph, 2),
        volFlow_m3h: round(volFlow_m3h, 0),
        temp_C: round(cfg.temp_C, 1),
        pressure_bara: round(cfg.pressure_bara, 2),
        velocity_ms,
        pressureDrop_bar,
        length_m,
        elbowCount,
        waypoints,
        supports,
        hasExpansionLoop,
        stress,
        co2_wtPct: round(cfg.co2_wtPct, 1),
        h2o_wtPct: round(cfg.h2o_wtPct, 1),
        amine_wtPct: round(cfg.amine_wtPct, 1),
        other_wtPct,
        enthalpy_MW: round(cfg.enthalpy_MW, 2),
        isTiePoint,
        isReliefLine: cfg.isReliefLine,
        activeInCase: cfg.activeInCase ?? cfg.massFlow_tph > 0.01,
        status,
        controlValveTag: cfg.controlValveTag,
      };
    };

    const streams: StreamEdge[] = [
      buildStream({
        id: 'S-01',
        serviceCode: 'FG',
        name: 'Boosted Flue Gas to DCC',
        fromId: 'B-101',
        toId: 'C-101',
        phase: 'Gas',
        pipeSpec: 'SS316L-150',
        massFlow_tph: tc.flueGasIn_tph,
        density_kgm3: 1.02,
        designMassFlow_tph: t120.flueGasIn_tph,
        targetVel_ms: 21,
        maxVel_ms: 26,
        temp_C: basis.flueGasTemp_C + 14,
        pressure_bara: 1.15,
        co2_wtPct: basis.flueGasCO2_wtPct,
        h2o_wtPct: 7.5,
        amine_wtPct: 0,
        enthalpy_MW: (tc.flueGasIn_tph * 1.08 * (basis.flueGasTemp_C + 14)) / 3600,
      }),
      buildStream({
        id: 'S-02',
        serviceCode: 'FG',
        name: 'Cooled Flue Gas to Absorber',
        fromId: 'C-101',
        toId: 'C-102',
        phase: 'Gas',
        pipeSpec: 'SS316L-150',
        massFlow_tph: tc.flueGasAfterDCC_tph,
        density_kgm3: 1.15,
        designMassFlow_tph: t120.flueGasAfterDCC_tph,
        targetVel_ms: 20,
        maxVel_ms: 25,
        temp_C: isCWFail ? 68 : 40,
        pressure_bara: 1.1,
        co2_wtPct: basis.flueGasCO2_wtPct * 1.03,
        h2o_wtPct: 4.4,
        amine_wtPct: 0,
        enthalpy_MW: (tc.flueGasAfterDCC_tph * 1.05 * (isCWFail ? 68 : 40)) / 3600,
      }),
      buildStream({
        id: 'S-03',
        serviceCode: 'RA',
        name: 'Rich Amine to Pump P-101',
        fromId: 'C-102',
        toId: 'P-101',
        phase: 'Liquid',
        pipeSpec: 'SS316L-150',
        massFlow_tph: tc.richPumpFlow_tph,
        density_kgm3: 1085,
        designMassFlow_tph: t120.richAmine_tph,
        targetVel_ms: 1.6,
        maxVel_ms: 2.2,
        temp_C: tc.absorberTempBot_C,
        pressure_bara: 1.4,
        co2_wtPct: 9.2,
        h2o_wtPct: 63.6,
        amine_wtPct: 27.2,
        enthalpy_MW: (tc.richPumpFlow_tph * 3.75 * tc.absorberTempBot_C) / 3600,
        controlValveTag: 'LCV-102',
      }),
      buildStream({
        id: 'S-04',
        serviceCode: 'RA',
        name: 'Pressurized Rich Amine to Cross-HX',
        fromId: 'P-101',
        toId: 'E-101',
        phase: 'Liquid',
        pipeSpec: 'SS316L-150',
        massFlow_tph: tc.richAmine_tph,
        density_kgm3: 1085,
        designMassFlow_tph: t120.richAmine_tph,
        targetVel_ms: 2.3,
        maxVel_ms: 3.0,
        temp_C: tc.absorberTempBot_C + 0.5,
        pressure_bara: 5.6,
        co2_wtPct: 9.2,
        h2o_wtPct: 63.6,
        amine_wtPct: 27.2,
        enthalpy_MW: (tc.richAmine_tph * 3.75 * tc.absorberTempBot_C) / 3600,
        controlValveTag: 'FCV-103',
      }),
      buildStream({
        id: 'S-05',
        serviceCode: 'RA',
        name: 'Hot Rich Amine to Stripper',
        fromId: 'E-101',
        toId: 'C-103',
        phase: 'Two-Phase',
        pipeSpec: 'SS316L-150',
        massFlow_tph: tc.richAmine_tph,
        density_kgm3: 980,
        designMassFlow_tph: t120.richAmine_tph,
        targetVel_ms: 2.1,
        maxVel_ms: 2.8,
        temp_C: tc.stripperTempBot_C - basis.crossApproachDT_C,
        pressure_bara: tc.stripperP_bara + 0.5,
        co2_wtPct: 9.2,
        h2o_wtPct: 63.6,
        amine_wtPct: 27.2,
        enthalpy_MW: (tc.richAmine_tph * 3.75 * (tc.stripperTempBot_C - basis.crossApproachDT_C)) / 3600,
      }),
      buildStream({
        id: 'S-06',
        serviceCode: 'RB',
        name: 'Stripper Reboiler Boil-Up Loop',
        fromId: 'C-103',
        toId: 'E-102',
        phase: 'Two-Phase',
        pipeSpec: 'SS316L-150',
        massFlow_tph: tc.leanAmine_tph * 0.45,
        density_kgm3: 720,
        designMassFlow_tph: t120.leanAmine_tph * 0.45,
        targetVel_ms: 1.8,
        maxVel_ms: 2.6,
        temp_C: tc.stripperTempBot_C,
        pressure_bara: tc.stripperP_bara + 0.25,
        co2_wtPct: 4.5,
        h2o_wtPct: 66.9,
        amine_wtPct: 28.6,
        enthalpy_MW: tc.reboilerDuty_MW,
      }),
      buildStream({
        id: 'S-07',
        serviceCode: 'CG',
        name: 'Stripper Overhead Wet CO₂ Vapor',
        fromId: 'C-103',
        toId: 'E-103',
        phase: 'Gas',
        pipeSpec: 'SS316L-150',
        massFlow_tph: tc.co2Captured_tph * 1.85,
        density_kgm3: 1.9,
        designMassFlow_tph: t120.co2Captured_tph * 1.85,
        targetVel_ms: 19,
        maxVel_ms: 25,
        temp_C: tc.stripperTempTop_C,
        pressure_bara: tc.stripperP_bara,
        co2_wtPct: 54.1,
        h2o_wtPct: 45.9,
        amine_wtPct: 0,
        enthalpy_MW: tc.condenserDuty_MW + 2.5,
      }),
      buildStream({
        id: 'S-08',
        serviceCode: 'CG',
        name: 'Condensed Overhead to Reflux Drum',
        fromId: 'E-103',
        toId: 'V-101',
        phase: 'Two-Phase',
        pipeSpec: 'SS316L-150',
        massFlow_tph: tc.co2Captured_tph * 1.85,
        density_kgm3: 4.5,
        designMassFlow_tph: t120.co2Captured_tph * 1.85,
        targetVel_ms: 14,
        maxVel_ms: 20,
        temp_C: tc.co2ProductTemp_C,
        pressure_bara: tc.stripperP_bara - 0.1,
        co2_wtPct: 54.1,
        h2o_wtPct: 45.9,
        amine_wtPct: 0,
        enthalpy_MW: 1.8,
        controlValveTag: 'PCV-105',
      }),
      buildStream({
        id: 'S-09',
        serviceCode: 'LA',
        name: 'Hot Lean Amine to Lean Pump',
        fromId: 'C-103',
        toId: 'P-102',
        phase: 'Liquid',
        pipeSpec: 'SS316L-150',
        massFlow_tph: tc.leanAmine_tph,
        density_kgm3: 1030,
        designMassFlow_tph: t120.leanAmine_tph,
        targetVel_ms: 1.7,
        maxVel_ms: 2.3,
        temp_C: tc.stripperTempBot_C,
        pressure_bara: tc.stripperP_bara + 0.35,
        co2_wtPct: 4.5,
        h2o_wtPct: 66.9,
        amine_wtPct: 28.6,
        enthalpy_MW: (tc.leanAmine_tph * 3.75 * tc.stripperTempBot_C) / 3600,
        controlValveTag: 'LCV-105',
      }),
      buildStream({
        id: 'S-10',
        serviceCode: 'LA',
        name: 'Hot Lean Amine to Cross-HX',
        fromId: 'P-102',
        toId: 'E-101',
        phase: 'Liquid',
        pipeSpec: 'SS316L-150',
        massFlow_tph: tc.leanAmine_tph,
        density_kgm3: 1030,
        designMassFlow_tph: t120.leanAmine_tph,
        targetVel_ms: 2.3,
        maxVel_ms: 3.0,
        temp_C: tc.stripperTempBot_C + 0.4,
        pressure_bara: 6.2,
        co2_wtPct: 4.5,
        h2o_wtPct: 66.9,
        amine_wtPct: 28.6,
        enthalpy_MW: (tc.leanAmine_tph * 3.75 * tc.stripperTempBot_C) / 3600,
      }),
      buildStream({
        id: 'S-11',
        serviceCode: 'LA',
        name: 'Warm Lean Amine to Trim Cooler',
        fromId: 'E-101',
        toId: 'E-104',
        phase: 'Liquid',
        pipeSpec: 'SS316L-150',
        massFlow_tph: tc.leanAmine_tph,
        density_kgm3: 1060,
        designMassFlow_tph: t120.leanAmine_tph,
        targetVel_ms: 2.2,
        maxVel_ms: 3.0,
        temp_C: 61,
        pressure_bara: 4.9,
        co2_wtPct: 4.5,
        h2o_wtPct: 66.9,
        amine_wtPct: 28.6,
        enthalpy_MW: (tc.leanAmine_tph * 3.75 * 61) / 3600,
      }),
      buildStream({
        id: 'S-12',
        serviceCode: 'LA',
        name: 'Cooled Lean Amine to Absorber',
        fromId: 'E-104',
        toId: 'C-102',
        phase: 'Liquid',
        pipeSpec: 'SS316L-150',
        massFlow_tph: tc.leanAmine_tph,
        density_kgm3: 1075,
        designMassFlow_tph: t120.leanAmine_tph,
        targetVel_ms: 2.2,
        maxVel_ms: 3.0,
        temp_C: isCWFail ? 66 : 40,
        pressure_bara: 3.8,
        co2_wtPct: 4.5,
        h2o_wtPct: 66.9,
        amine_wtPct: 28.6,
        enthalpy_MW: (tc.leanAmine_tph * 3.75 * (isCWFail ? 66 : 40)) / 3600,
        controlValveTag: 'TCV-110',
      }),
      // Cross-Package Steam, Heat Pump, Cooling & Utilities
      buildStream({
        id: 'S-13',
        serviceCode: 'LPS',
        name: 'LP Steam Supply to Reboiler',
        fromId: 'BLR-201',
        toId: 'E-102',
        phase: 'Steam',
        pipeSpec: 'CS150',
        massFlow_tph: tc.lpSteamFlow_tph,
        density_kgm3: 1.9,
        designMassFlow_tph: Math.max(4, t120.lpSteamFlow_tph),
        targetVel_ms: 26,
        maxVel_ms: 34,
        temp_C: 139,
        pressure_bara: 3.5,
        co2_wtPct: 0,
        h2o_wtPct: 100,
        amine_wtPct: 0,
        enthalpy_MW: tc.lpSteamDuty_MW,
        controlValveTag: 'TCV-106',
        defaultInsulation_mm: 65,
      }),
      buildStream({
        id: 'S-14',
        serviceCode: 'SC',
        name: 'Steam Condensate Return',
        fromId: 'E-102',
        toId: 'V-201',
        phase: 'Liquid',
        pipeSpec: 'CS150',
        massFlow_tph: tc.lpSteamFlow_tph,
        density_kgm3: 940,
        designMassFlow_tph: Math.max(4, t120.lpSteamFlow_tph),
        targetVel_ms: 1.6,
        maxVel_ms: 2.4,
        temp_C: 123,
        pressure_bara: 2.4,
        co2_wtPct: 0,
        h2o_wtPct: 100,
        amine_wtPct: 0,
        enthalpy_MW: (tc.lpSteamFlow_tph * 4.2 * 123) / 3600,
        controlValveTag: 'LCV-106',
      }),
      buildStream({
        id: 'S-15',
        serviceCode: 'HPS',
        name: 'Heat Pump Upgraded Steam to Reboiler',
        fromId: 'HP-301',
        toId: 'E-102',
        phase: 'Steam',
        pipeSpec: 'SS304L-150',
        massFlow_tph: (tc.heatPumpDuty_MW * 3600) / 2148,
        density_kgm3: 1.9,
        designMassFlow_tph: Math.max(3, (t120.heatPumpDuty_MW * 3600) / 2148),
        targetVel_ms: 25,
        maxVel_ms: 34,
        temp_C: 140,
        pressure_bara: 3.5,
        co2_wtPct: 0,
        h2o_wtPct: 100,
        amine_wtPct: 0,
        enthalpy_MW: tc.heatPumpDuty_MW,
        activeInCase: basis.heatPumpEnabled && tc.heatPumpDuty_MW > 0.05,
        defaultInsulation_mm: 65,
      }),
      buildStream({
        id: 'S-16',
        serviceCode: 'WH',
        name: 'Waste Heat Recovery to Heat Pump',
        fromId: 'E-103',
        toId: 'HP-301',
        phase: 'Utility',
        pipeSpec: 'SS304L-150',
        massFlow_tph: basis.heatPumpEnabled ? (tc.heatPumpWasteHeat_MW * 3600) / (4.18 * 15) : 0,
        density_kgm3: 970,
        designMassFlow_tph: Math.max(30, (t120.heatPumpWasteHeat_MW * 3600) / (4.18 * 15)),
        targetVel_ms: 2.0,
        maxVel_ms: 2.8,
        temp_C: 88,
        pressure_bara: 3.0,
        co2_wtPct: 0,
        h2o_wtPct: 100,
        amine_wtPct: 0,
        enthalpy_MW: tc.heatPumpWasteHeat_MW,
        activeInCase: basis.heatPumpEnabled && tc.heatPumpWasteHeat_MW > 0.05,
      }),
      buildStream({
        id: 'S-17',
        serviceCode: 'CWS',
        name: 'Cooling Water Supply Header',
        fromId: 'P-401',
        toId: 'E-104',
        phase: 'Utility',
        pipeSpec: 'CS150-LINED',
        massFlow_tph: tc.cwFlow_m3h,
        density_kgm3: 996,
        designMassFlow_tph: Math.max(100, t120.cwFlow_m3h),
        targetVel_ms: 2.4,
        maxVel_ms: 3.2,
        temp_C: basis.cwSupplyTemp_C,
        pressure_bara: isCWFail ? 1.0 : 4.2,
        co2_wtPct: 0,
        h2o_wtPct: 100,
        amine_wtPct: 0,
        enthalpy_MW: tc.totalCoolingDuty_MW,
        activeInCase: !isCWFail,
      }),
      buildStream({
        id: 'S-18',
        serviceCode: 'CWR',
        name: 'Cooling Water Return to Tower',
        fromId: 'C-101',
        toId: 'CT-401',
        phase: 'Utility',
        pipeSpec: 'CS150-LINED',
        massFlow_tph: tc.cwFlow_m3h,
        density_kgm3: 993,
        designMassFlow_tph: Math.max(100, t120.cwFlow_m3h),
        targetVel_ms: 2.4,
        maxVel_ms: 3.2,
        temp_C: basis.cwSupplyTemp_C + basis.cwDeltaT_C,
        pressure_bara: isCWFail ? 1.0 : 2.1,
        co2_wtPct: 0,
        h2o_wtPct: 100,
        amine_wtPct: 0,
        enthalpy_MW: tc.totalCoolingDuty_MW,
        activeInCase: !isCWFail,
      }),
      buildStream({
        id: 'S-19',
        serviceCode: 'AM',
        name: 'Amine Make-Up Feed',
        fromId: 'TK-501',
        toId: 'P-102',
        phase: 'Liquid',
        pipeSpec: 'SS304L-150',
        massFlow_tph: round(tc.co2Captured_tph * 0.004, 3),
        density_kgm3: 1020,
        designMassFlow_tph: 12,
        targetVel_ms: 1.2,
        maxVel_ms: 2.0,
        temp_C: 25,
        pressure_bara: 2.5,
        co2_wtPct: 0,
        h2o_wtPct: 70,
        amine_wtPct: 30,
        enthalpy_MW: 0.01,
      }),
      buildStream({
        id: 'S-20',
        serviceCode: 'RV',
        name: 'Stripper PSV Relief Discharge',
        fromId: 'C-103',
        toId: 'PSV-103',
        phase: 'Gas',
        pipeSpec: 'SS316L-300',
        massFlow_tph: tc.psvReliefLoad_tph,
        density_kgm3: 3.1,
        designMassFlow_tph: Math.max(10, maxPsvLoad_tph),
        targetVel_ms: 35,
        maxVel_ms: 60,
        temp_C: tc.psvReliefTemp_C,
        pressure_bara: tc.psvRelievingP_bara,
        co2_wtPct: 48,
        h2o_wtPct: 52,
        amine_wtPct: 0,
        enthalpy_MW: (tc.psvReliefLoad_tph * 2200) / 3600,
        isReliefLine: true,
        activeInCase: tc.psvActive,
      }),
      // --- PKG 6: Dual-Mode CO₂ Conditioning Streams (S-21 .. S-24) ---
      buildStream({
        id: 'S-21',
        serviceCode: 'CO2W',
        name: 'Wet CO₂ Feed to Compressor K-601',
        fromId: 'V-101',
        toId: 'K-601',
        phase: 'Gas',
        pipeSpec: 'SS316L-150',
        massFlow_tph: tc.compTripped ? 0 : tc.co2Product_tph,
        density_kgm3: 3.1,
        designMassFlow_tph: t120.co2Captured_tph * 1.02,
        targetVel_ms: 18,
        maxVel_ms: 25,
        temp_C: tc.co2ProductTemp_C,
        pressure_bara: round(tc.stripperP_bara - 0.15, 2),
        co2_wtPct: 97.6,
        h2o_wtPct: 2.4,
        amine_wtPct: 0,
        enthalpy_MW: 0.9,
        activeInCase: !tc.compTripped,
        controlValveTag: 'ASV-601',
      }),
      buildStream({
        id: 'S-22',
        serviceCode: 'CO2C',
        name: isLiq ? 'Compressed CO₂ (17 bara) to Dryer' : 'Compressed CO₂ (85 bara) to Dryer',
        fromId: 'K-601',
        toId: 'D-601',
        phase: isLiq ? 'Gas' : 'Dense-Phase',
        pipeSpec: isLiq ? 'SS316L-300' : 'SS316L-900',
        massFlow_tph: tc.co2ExportFlow_tph,
        density_kgm3: isLiq ? 32 : 420,
        designMassFlow_tph: t120.co2Captured_tph,
        targetVel_ms: isLiq ? 14 : 2.6,
        maxVel_ms: isLiq ? 22 : 4.0,
        temp_C: isCWFail ? 125 : 44,
        pressure_bara: isLiq ? 17 : 85,
        co2_wtPct: 99.6,
        h2o_wtPct: 0.4,
        amine_wtPct: 0,
        enthalpy_MW: tc.co2CompPower_kW / 1000,
        activeInCase: !tc.compTripped,
      }),
      buildStream({
        id: 'S-23',
        serviceCode: 'CO2D',
        name: isLiq ? 'Dry CO₂ to Cryo Liquefier E-605' : 'Dry CO₂ to Dense-Phase Pump P-601',
        fromId: 'D-601',
        toId: 'U-601',
        phase: isLiq ? 'Gas' : 'Dense-Phase',
        pipeSpec: isLiq ? 'LTCS-300' : 'CS-900',
        massFlow_tph: tc.co2ExportFlow_tph,
        density_kgm3: isLiq ? 33 : 620,
        designMassFlow_tph: t120.co2Captured_tph,
        targetVel_ms: isLiq ? 14 : 2.2,
        maxVel_ms: isLiq ? 20 : 3.5,
        temp_C: 36,
        pressure_bara: isLiq ? 16.5 : 84,
        co2_wtPct: 99.9,
        h2o_wtPct: 0.0,
        amine_wtPct: 0,
        enthalpy_MW: 0.5,
        activeInCase: !tc.compTripped,
      }),
      buildStream({
        id: 'S-24',
        serviceCode: isLiq ? 'LCO2' : 'PCO2',
        name: isLiq
          ? 'Cryogenic Liquid CO₂ (-28°C) to Bullets'
          : `Dense-Phase CO₂ (${basis.pipelineExportP_bara} bara) Export`,
        fromId: 'U-601',
        toId: 'V-602',
        phase: tc.co2ExportPhase,
        pipeSpec: isLiq ? 'LTCS-300' : 'CS-900',
        massFlow_tph: tc.co2ExportFlow_tph,
        density_kgm3: isLiq ? 1065 : 760,
        designMassFlow_tph: t120.co2Captured_tph,
        targetVel_ms: 2.1,
        maxVel_ms: 3.2,
        temp_C: tc.co2ExportT_C,
        pressure_bara: tc.co2ExportP_bara,
        co2_wtPct: 99.9,
        h2o_wtPct: 0.0,
        amine_wtPct: 0,
        enthalpy_MW: tc.co2CondCooling_MW,
        activeInCase: !tc.compTripped,
        controlValveTag: isLiq ? 'TCV-605' : 'ESDV-605',
        defaultInsulation_mm: isLiq ? 80 : 0,
      }),
    ];

    // Real-Time 3D Hard & Soft Clash Detection!
    const clashes = detectPlantClashes(equipment, streams);

    // Auto-extract Battery-Limit Tie-Points wherever a stream crosses Sub-Package boundaries
    const tiePoints: TiePoint[] = [];
    let tpCounter = 1;
    for (const s of streams) {
      const fromEq = eqMap[s.fromId];
      const toEq = eqMap[s.toId];
      if (fromEq.subPackage !== toEq.subPackage) {
        const tpId = `TP-${String(tpCounter++).padStart(2, '0')}`;
        s.isTiePoint = true;
        s.tiePointId = tpId;
        const midPt = s.waypoints[Math.floor(s.waypoints.length / 2)] ?? {
          x: round((fromEq.position.x + toEq.position.x) / 2, 1),
          y: 3.2,
          z: round((fromEq.position.z + toEq.position.z) / 2, 1),
        };
        tiePoints.push({
          id: tpId,
          streamId: s.id,
          lineNumber: s.lineNumber,
          fluid: s.name,
          fromPackage: fromEq.subPackage,
          toPackage: toEq.subPackage,
          fromTag: fromEq.tag,
          toTag: toEq.tag,
          nominalSize_in: s.nominalSize_in,
          flangeRating: s.pipeSpec.includes('900')
            ? 'ASME 900# RTJ'
            : s.pipeSpec.includes('300')
            ? 'ASME 300# RF'
            : 'ASME 150# RF',
          nominalFlow_tph: s.massFlow_tph,
          maxFlow_tph: round(s.massFlow_tph * 1.25, 2),
          designPressure_bara: Math.max(fromEq.designPressure_bara, toEq.designPressure_bara),
          designTemp_C: Math.max(fromEq.designTemp_C, toEq.designTemp_C),
          coord3D: midPt,
        });
      }
    }

    // Build Sub-Package Summaries
    const packages: SubPackageSummary[] = SUB_PACKAGE_LIST.map((pid) => {
      const meta = SUB_PACKAGE_META[pid];
      const pkgEq = equipment.filter((e) => e.subPackage === pid);

      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      let maxY = 4;

      for (const eq of pkgEq) {
        const hw = eq.geometry.boundingBox.width / 2 + 1.2;
        const hd = eq.geometry.boundingBox.depth / 2 + 1.2;
        minX = Math.min(minX, eq.position.x - hw);
        maxX = Math.max(maxX, eq.position.x + hw);
        minZ = Math.min(minZ, eq.position.z - hd);
        maxZ = Math.max(maxZ, eq.position.z + hd);
        maxY = Math.max(maxY, eq.position.y + eq.geometry.boundingBox.height + 0.8);
      }

      if (pkgEq.length === 0) {
        minX = 0;
        maxX = 0;
        minZ = 0;
        maxZ = 0;
        maxY = 0;
      }

      const footprint_m2 = round(Math.max(0, (maxX - minX) * (maxZ - minZ)), 1);
      const volume_m3 = round(footprint_m2 * maxY, 0);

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
        totalCapex_kUSD: round(pkgEq.reduce((acc, e) => acc + e.capex_kUSD, 0), 0),
        totalPower_kW: round(
          pkgEq.filter((e) => e.kind !== 'substation').reduce((acc, e) => acc + e.power_kW, 0),
          1
        ),
        totalThermalDuty_MW: round(pkgEq.reduce((acc, e) => acc + e.duty_MW, 0), 2),
        envelope3D: {
          minX: round(minX, 1),
          maxX: round(maxX, 1),
          minZ: round(minZ, 1),
          maxZ: round(maxZ, 1),
          maxY: round(maxY, 1),
          footprint_m2,
          volume_m3,
        },
        ioCount: pkgEq.reduce((acc, e) => acc + e.instruments.length * 2, 0),
      };
    });

    const totalEquipCapex_kUSD = equipment.reduce((s, e) => s + e.capex_kUSD, 0);
    const totalCapex_MUSD = round((totalEquipCapex_kUSD * 3.1) / 1000, 2);

    const allChecks = equipment.flatMap((e) => e.checks);
    const warningCount =
      allChecks.filter((c) => c.severity === 'warning').length +
      streams.filter((s) => s.status === 'warning').length;
    const criticalCount =
      allChecks.filter((c) => c.severity === 'critical').length +
      streams.filter((s) => s.status === 'critical').length;

    const hardClashCount = clashes.filter((c) => c.severity === 'hard').length;
    const softClashCount = clashes.filter((c) => c.severity === 'soft').length;
    const maxStressRatio = round(
      Math.max(...streams.map((s) => s.stress.governingRatio), 0),
      2
    );
    const overstressedLineCount = streams.filter((s) => s.stress.governingRatio > 1.0).length;

    const kpis: PlantKPIs = {
      co2Captured_tph: round(tc.co2Captured_tph, 2),
      co2Captured_tpd: round(tc.co2Captured_tph * 24, 1),
      captureEfficiency_pct: round(
        (tc.co2Captured_tph / Math.max(0.01, tc.flueGasIn_tph * (basis.flueGasCO2_wtPct / 100))) * 100,
        1
      ),
      reboilerDuty_MW: round(tc.reboilerDuty_MW, 2),
      lpSteamFlow_tph: round(tc.lpSteamFlow_tph, 2),
      steamSavedByHP_pct:
        basis.heatPumpEnabled && tc.reboilerDuty_MW > 0
          ? round((tc.heatPumpDuty_MW / tc.reboilerDuty_MW) * 100, 1)
          : 0,
      heatPumpDuty_MW: round(tc.heatPumpDuty_MW, 2),
      coolingDuty_MW: round(tc.totalCoolingDuty_MW, 2),
      cwCirculation_m3h: round(tc.cwFlow_m3h, 0),
      cwMakeup_m3h: round(tc.cwMakeup_m3h, 1),
      totalPower_MW: round(tc.totalPower_kW / 1000, 2),
      co2CondPower_MW: round((tc.co2CompPower_kW + tc.co2CondStagePower_kW) / 1000, 2),
      specificReboilerDuty_GJpt: round(
        basis.specificReboilerDuty_GJpt + (basis.crossApproachDT_C - 10) * 0.045,
        2
      ),
      totalCapex_MUSD,
      psvReliefLoad_tph: round(tc.psvReliefLoad_tph, 2),
      psvOrificeLetter: psvOrifice.letter,
      warningCount,
      criticalCount,
      hardClashCount,
      softClashCount,
      maxStressRatio,
      overstressedLineCount,
    };

    return {
      caseId: cid,
      equipment,
      streams,
      tiePoints,
      packages,
      clashes,
      kpis,
    };
  };

  const allCases = {} as Record<OperatingCaseId, SolvedCaseSnapshot>;
  for (const c of OPERATING_CASES) {
    allCases[c.id] = buildSnapshot(c.id);
  }

  return {
    plantId: 'AMINE_CO2CCS',
    plantCode: 'Amine-CO2CCS',
    plantTitle: 'Post-Combustion Amine CO₂ Capture & CCUS Plant',
    feedLabel: `${basis.flueGasFlow_tph} t/h Flue Gas (${basis.flueGasCO2_wtPct}% CO₂)`,
    productLabel: `${allCases[activeCaseId].kpis.co2Captured_tpd} TPD CO₂`,
    caseDefinitions: OPERATING_CASES,
    basis,
    activeCaseId,
    active: allCases[activeCaseId],
    allCases,
  };
}
