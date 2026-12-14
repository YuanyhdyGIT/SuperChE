/**
 * SuperChE IFC-Readiness Engineering Engine (Upgrades #2 & #3)
 *   1. ASME Section VIII Div. 1 Pressure Vessel Shell/Head Thickness, MAWP, Hydrotest & MDMT
 *   2. Full-Plant API 520/521 Relief Device Register (PSV / TSV / PRV)
 *   3. IEC 61511 Safety Instrumented System (SIS) Cause & Effect (C&E) Matrix
 *   4. Electrical Single-Line Diagram (SLD) Sizing & NEC/IEC MCC Load Schedule
 *   5. ISOGEN / Alias Piping Component File (.PCF) Generator & Fabrication Spool BOM
 *
 * Works dynamically from SuperChE SSOT for BOTH Amine-CO2CCS and Biogas-SAF at any scale!
 */

import { SolvedPlantModel, StreamEdge, SubPackageId } from './types';

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

// =============================================================================
// 1. ASME SECTION VIII DIV. 1 MECHANICAL VESSEL SIZING & MDMT
// =============================================================================
export interface AsmeVesselCalc {
  tag: string;
  name: string;
  subPackage: SubPackageId;
  material: string;
  asmeSpec: string;
  designP_barg: number;
  designT_C: number;
  minDesignT_C: number; // MDMT
  allowableStress_MPa: number;
  jointEfficiency: number;
  corrosionAllowance_mm: number;
  diameter_mm: number;
  heightOrLen_mm: number;
  calcShellThk_mm: number;
  selectedShellThk_mm: number;
  selectedHeadThk_mm: number;
  mawp_barg: number;
  hydrotestP_barg: number;
  impactTestReq: boolean;
  pwhtReq: boolean;
  emptyWeight_t: number;
  operatingWeight_t: number;
  codeNotes: string;
}

const STD_PLATES_MM = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 32, 36, 40, 45, 50, 56, 63, 70, 80, 90, 100, 115, 130, 150];

function pickPlateThickness(req_mm: number, minStruct_mm = 6): number {
  const target = Math.max(minStruct_mm, req_mm);
  for (const t of STD_PLATES_MM) {
    if (t >= target) return t;
  }
  return Math.ceil(target / 10) * 10;
}

function getAsmeMaterialProps(material: string, designT_C: number): {
  spec: string;
  S_MPa: number;
  S_amb_MPa: number;
  ca_mm: number;
  density_kgm3: number;
  isCarbonSteel: boolean;
} {
  const m = material.toLowerCase();
  if (m.includes('hastelloy') || m.includes('c-276') || m.includes('c276')) {
    return { spec: 'SB-575 N10276 (Hastelloy C-276)', S_MPa: 188, S_amb_MPa: 188, ca_mm: 1.0, density_kgm3: 8890, isCarbonSteel: false };
  }
  if (m.includes('inconel') || m.includes('625')) {
    const S_hot = designT_C > 400 ? 180 : 206;
    return { spec: 'SB-443 N06625 (Inconel 625)', S_MPa: S_hot, S_amb_MPa: 206, ca_mm: 1.0, density_kgm3: 8440, isCarbonSteel: false };
  }
  if (m.includes('incoloy') || m.includes('800')) {
    const S_hot = designT_C > 800 ? 38 : designT_C > 650 ? 68 : 115;
    return { spec: 'SB-409 N08810 (Incoloy 800HT)', S_MPa: S_hot, S_amb_MPa: 138, ca_mm: 1.5, density_kgm3: 7940, isCarbonSteel: false };
  }
  if (m.includes('2.25cr') || m.includes('crmo') || m.includes('1.25cr')) {
    const S_hot = designT_C > 400 ? 118 : 138;
    return { spec: 'SA-387 Gr.22 Cl.2 (2.25Cr-1Mo)', S_MPa: S_hot, S_amb_MPa: 148, ca_mm: 3.0, density_kgm3: 7850, isCarbonSteel: true };
  }
  if (m.includes('duplex') || m.includes('2205')) {
    return { spec: 'SA-240 S32205 (Duplex 2205)', S_MPa: designT_C > 250 ? 172 : 185, S_amb_MPa: 190, ca_mm: 1.5, density_kgm3: 7805, isCarbonSteel: false };
  }
  if (m.includes('316') || m.includes('304') || m.includes('321') || m.includes('347') || m.includes('ss')) {
    const S_hot = designT_C > 350 ? 105 : designT_C > 200 ? 115 : 137;
    return { spec: 'SA-240 Type 316L Stainless', S_MPa: S_hot, S_amb_MPa: 138, ca_mm: 1.5, density_kgm3: 8000, isCarbonSteel: false };
  }
  if (m.includes('ltcs') || m.includes('333') || m.includes('350')) {
    return { spec: 'SA-516 Gr.70N / SA-333 Gr.6 (LTCS)', S_MPa: 138, S_amb_MPa: 138, ca_mm: 3.0, density_kgm3: 7850, isCarbonSteel: true };
  }
  // Default Carbon Steel SA-516 Gr.70
  const S_hot = designT_C > 350 ? 115 : 138;
  return { spec: 'SA-516 Gr.70 Normalized CS', S_MPa: S_hot, S_amb_MPa: 138, ca_mm: 3.0, density_kgm3: 7850, isCarbonSteel: true };
}

export function computeAsmeVessels(model: SolvedPlantModel): AsmeVesselCalc[] {
  const vesselKinds = new Set(['column', 'vessel', 'bullet', 'reactor', 'exchanger', 'reboiler', 'boiler', 'dryer', 'tank']);
  const isLiqCO2 = (model.plantId === 'AMINE_CO2CCS' || model.plantId === 'DAC_TSA') && model.basis.co2ExportMode === 'LIQUEFACTION_MINUS28C';
  const rows: AsmeVesselCalc[] = [];

  for (const eq of model.active.equipment) {
    if (!vesselKinds.has(eq.kind)) continue;

    const mat = getAsmeMaterialProps(eq.material, eq.designTemp_C);
    const designP_barg = Math.max(0.5, r2(eq.designPressure_bara - 1.013));
    const P_MPa = designP_barg * 0.1;

    // Diameter & tangent length in mm
    const D_mm = Math.round(Math.max(400, (eq.geometry.diameter_m ?? eq.geometry.width_m ?? 1.2) * 1000));
    const L_mm = Math.round(Math.max(1200, (eq.geometry.height_m ?? eq.geometry.length_m ?? 3.5) * 1000));
    const R_mm = D_mm / 2;

    // Joint Efficiency E: 1.0 (full RT) for high-pressure (>15 barg), lethal/H2/syngas, or cryogenic CO2; 0.85 spot RT otherwise
    const isCryoOrCO2JT =
      ((eq.tag === 'V-602' || eq.tag === 'D-601' || eq.tag === 'U-601') && model.plantId === 'AMINE_CO2CCS') ||
      ((eq.tag === 'V-402' || eq.tag === 'D-401' || eq.tag === 'P-401' || eq.tag === 'E-405') && model.plantId === 'DAC_TSA');
    const isNanoCuCold =
      model.plantId === 'NANO_CU' && (eq.tag === 'E-201' || eq.tag === 'V-202' || eq.tag === 'TK-301' || eq.tag === 'CH-501');
    const isHighRisk = designP_barg >= 15 || eq.kind === 'reactor' || isCryoOrCO2JT || isNanoCuCold;
    const E = isHighRisk ? 1.0 : 0.85;

    // ASME Sec VIII Div. 1 UG-27(c)(1) Cylindrical Shell & UG-32(d) 2:1 Ellipsoidal Head
    const denomShell = Math.max(10, mat.S_MPa * E - 0.6 * P_MPa);
    const denomHead = Math.max(10, 2 * mat.S_MPa * E - 0.2 * P_MPa);
    const tShellCalc = (P_MPa * R_mm) / denomShell + mat.ca_mm;
    const tHeadCalc = (P_MPa * D_mm) / denomHead + mat.ca_mm;

    // Minimum structural shell thickness for large columns (wind/seismic stability)
    const minStruct = D_mm >= 3000 ? 12 : D_mm >= 1800 ? 10 : 6;
    const tShellSel = pickPlateThickness(tShellCalc, minStruct);
    const tHeadSel = pickPlateThickness(tHeadCalc, minStruct);

    // Corroded MAWP (UG-27 back-calc)
    const tNet = Math.max(1, tShellSel - mat.ca_mm);
    const mawp_MPa = (mat.S_MPa * E * tNet) / (R_mm + 0.6 * tNet);
    const mawp_barg = r2(Math.max(designP_barg, mawp_MPa * 10));

    // UG-99 Hydrostatic Test Pressure = 1.3 * MAWP * (S_amb / S_design)
    const hydrotestP_barg = r2(1.3 * mawp_barg * (mat.S_amb_MPa / Math.max(10, mat.S_MPa)));

    // MDMT & UCS-66 / PWHT rules
    let mdmt_C = -20;
    if (isCryoOrCO2JT) mdmt_C = isLiqCO2 ? -46 : -56; // CO2 JT blowdown dry-ice envelope
    else if (isNanoCuCold) mdmt_C = -29; // -10 C quench / -20 C brine cold-service envelope
    else if (eq.kind === 'reactor') mdmt_C = -29;
    const impactTestReq = mat.isCarbonSteel && (mdmt_C <= -29 || tShellSel >= 32);
    const pwhtReq =
      (mat.isCarbonSteel && tShellSel >= 38) ||
      (eq.subPackage === 'CAPTURE' && mat.isCarbonSteel && eq.designTemp_C >= 80) || // Amine stress-corrosion cracking (API RP 945)
      eq.material.toLowerCase().includes('cr');

    // Empty & Operating Weight (shell + 2 heads + 35% internals/nozzles/skirt)
    const shellVol_m3 = Math.PI * (D_mm / 1000) * (L_mm / 1000) * (tShellSel / 1000);
    const headsVol_m3 = 2 * 1.084 * Math.pow(D_mm / 1000, 2) * (tHeadSel / 1000);
    const emptyWeight_t = r1(((shellVol_m3 + headsVol_m3) * mat.density_kgm3 * 1.35) / 1000);
    const internalVol_m3 = Math.PI * Math.pow(D_mm / 2000, 2) * (L_mm / 1000);
    const fillFrac = eq.kind === 'tank' || eq.kind === 'bullet' ? 0.85 : eq.kind === 'column' ? 0.25 : 0.4;
    const operatingWeight_t = r1(emptyWeight_t + internalVol_m3 * fillFrac * 0.95);

    const notes: string[] = [];
    if (E === 1.0) notes.push('100% RT (UW-11)');
    else notes.push('Spot RT');
    if (pwhtReq) notes.push('PWHT Req (API 945 / UCS-56)');
    if (impactTestReq) notes.push('Charpy Impact Test (UCS-66)');
    if (isCryoOrCO2JT) notes.push('CO₂ JT Brittle-Fracture Envelope');
    if (isNanoCuCold) notes.push('-10 °C Quench / -20 °C Brine Cold Service');

    rows.push({
      tag: eq.tag,
      name: eq.name,
      subPackage: eq.subPackage,
      material: eq.material,
      asmeSpec: mat.spec,
      designP_barg,
      designT_C: eq.designTemp_C,
      minDesignT_C: mdmt_C,
      allowableStress_MPa: mat.S_MPa,
      jointEfficiency: E,
      corrosionAllowance_mm: mat.ca_mm,
      diameter_mm: D_mm,
      heightOrLen_mm: L_mm,
      calcShellThk_mm: r2(tShellCalc),
      selectedShellThk_mm: tShellSel,
      selectedHeadThk_mm: tHeadSel,
      mawp_barg,
      hydrotestP_barg,
      impactTestReq,
      pwhtReq,
      emptyWeight_t,
      operatingWeight_t,
      codeNotes: notes.join(' · '),
    });
  }
  return rows;
}

// =============================================================================
// 2. FULL-PLANT API 520 / 521 RELIEF DEVICE REGISTER (PSV / TSV)
// =============================================================================
export interface ReliefDeviceRow {
  psvTag: string;
  protectedTag: string;
  protectedName: string;
  subPackage: SubPackageId;
  deviceType: 'Conventional PSV' | 'Balanced Bellows PSV' | 'Pilot-Operated PSV' | 'Thermal Relief TSV';
  governingCase: string;
  setPressure_barg: number;
  relievingP_bara: number;
  relievingT_C: number;
  fluidPhase: 'Gas / Vapor' | 'Two-Phase' | 'Liquid (Thermal)';
  reliefLoad_tph: number;
  reqArea_cm2: number;
  apiOrifice: string;
  inletOutletSize: string;
  dischargeTo: 'Flare Header' | 'Safe Atmospheric Vent' | 'Closed Drain / Sump';
  lockSpec: 'CSO Upstream / CSC Bypass';
}

const API526_ORIFICES: { letter: string; area_cm2: number; size: string }[] = [
  { letter: 'D', area_cm2: 0.71, size: '1"×2"' },
  { letter: 'E', area_cm2: 1.26, size: '1"×2"' },
  { letter: 'F', area_cm2: 1.98, size: '1.5"×2"' },
  { letter: 'G', area_cm2: 3.25, size: '1.5"×3"' },
  { letter: 'H', area_cm2: 5.06, size: '2"×3"' },
  { letter: 'J', area_cm2: 8.30, size: '3"×4"' },
  { letter: 'K', area_cm2: 11.86, size: '3"×4"' },
  { letter: 'L', area_cm2: 18.41, size: '4"×6"' },
  { letter: 'M', area_cm2: 23.23, size: '4"×6"' },
  { letter: 'N', area_cm2: 28.00, size: '4"×6"' },
  { letter: 'P', area_cm2: 41.16, size: '4"×6"' },
  { letter: 'Q', area_cm2: 71.29, size: '6"×8"' },
  { letter: 'R', area_cm2: 103.2, size: '6"×10"' },
  { letter: 'T', area_cm2: 167.7, size: '8"×10"' },
];

function pickApiOrifice(req_cm2: number): { letter: string; size: string } {
  for (const o of API526_ORIFICES) {
    if (o.area_cm2 >= req_cm2) return { letter: o.letter, size: o.size };
  }
  return { letter: '2×T', size: 'Dual 8"×10"' };
}

export function buildReliefRegister(model: SolvedPlantModel, vessels: AsmeVesselCalc[]): ReliefDeviceRow[] {
  const isSaf = model.plantId === 'BIOGAS_SAF';
  const isDac = model.plantId === 'DAC_TSA';
  const isNanoCu = model.plantId === 'NANO_CU';
  const nom = model.allCases.NOMINAL;
  const kpis = nom.kpis;
  const rows: ReliefDeviceRow[] = [];
  const scaleRef = isSaf
    ? Math.max(0.01, (model.basis.biogasFlow_Nm3h ?? 10000) / 10000)
    : isNanoCu
    ? Math.max(0.05, (model.basis.nanoCuTarget_kgd ?? 100) / 100)
    : Math.max(0.02, kpis.co2Captured_tpd / 500);

  let idx = 1;
  for (const v of vessels) {
    const eq = nom.equipment.find((e) => e.tag === v.tag);
    if (!eq) continue;

    // Determine governing API 521 case by equipment service
    let govCase = 'Pool Fire (API 521 Wetted Area)';
    let phase: ReliefDeviceRow['fluidPhase'] = 'Gas / Vapor';
    let load_tph = isNanoCu ? Math.max(0.08, 0.8 * Math.sqrt(scaleRef)) : Math.max(0.2, 4.5 * Math.sqrt(scaleRef));
    let mw = isSaf ? 22 : isNanoCu ? 42 : 44;
    let relT_C = Math.max(60, eq.operatingTemp_C + 25);
    let devType: ReliefDeviceRow['deviceType'] = 'Balanced Bellows PSV';
    let dest: ReliefDeviceRow['dischargeTo'] = isSaf || isNanoCu ? 'Flare Header' : 'Safe Atmospheric Vent';
    let overP = 1.1;

    if (eq.kind === 'exchanger') {
      govCase = 'HX Tube Rupture (API 521 10/13 Rule) / Blocked-In Thermal';
      phase = 'Liquid (Thermal)';
      devType = 'Thermal Relief TSV';
      load_tph = isNanoCu ? Math.max(0.06, 0.4 * scaleRef) : Math.max(0.15, 1.8 * scaleRef);
      dest = 'Closed Drain / Sump';
    } else if (eq.kind === 'column') {
      govCase =
        model.plantId === 'DAC_TSA'
          ? 'TVSA Desorption Steam Overpressure / Vacuum Break'
          : isNanoCu
          ? 'Vacuum Solvent Column CW Failure / Pool Fire'
          : eq.tag === 'C-103' || eq.tag === 'C-401'
          ? 'Cooling Water Failure + Reboiler Runaway'
          : 'Blocked Vapor Outlet';
      load_tph = isNanoCu ? Math.max(0.15, 1.4 * scaleRef) : Math.max(0.5, (eq.tag === 'C-103' ? 28 : 18) * scaleRef);
      overP = 1.1;
      devType = 'Pilot-Operated PSV';
    } else if (eq.kind === 'reactor') {
      govCase = isNanoCu
        ? 'Blocked H₂ Vent / Water-NaBH₄ Hydrolysis Overpressure'
        : eq.tag === 'R-301'
        ? 'FT Exothermic Runaway + Blocked Outlet'
        : 'ATR Steam/Gas Blocked Outlet';
      phase = 'Two-Phase';
      load_tph = isNanoCu ? Math.max(0.15, 1.8 * scaleRef) : Math.max(0.4, 22 * scaleRef);
      mw = isNanoCu ? 28 : 18;
      devType = 'Balanced Bellows PSV';
      dest = 'Flare Header';
    } else if (eq.kind === 'boiler' || eq.kind === 'reboiler') {
      govCase = 'Blocked Steam Outlet (ASME Sec I / VIII)';
      load_tph = Math.max(0.5, Math.max(kpis.lpSteamFlow_tph * 1.1, 10 * scaleRef));
      mw = 18;
      devType = 'Conventional PSV';
      dest = 'Safe Atmospheric Vent';
    } else if (eq.kind === 'bullet') {
      govCase = 'External Pool Fire (API 521 Q = 43.2 F A^0.82)';
      load_tph = Math.max(0.5, 12 * Math.pow(scaleRef, 0.7));
      overP = 1.21;
      devType = 'Pilot-Operated PSV';
    } else if (eq.kind === 'tank') {
      govCase = isNanoCu ? 'API 2000 Argon Blanket Regulator Fail / Pool Fire' : 'API 2000 Inbreathing / Outbreathing + Fire Vent';
      load_tph = isNanoCu ? Math.max(0.08, 0.6 * Math.sqrt(scaleRef)) : Math.max(0.2, 3.2 * Math.sqrt(scaleRef));
      devType = 'Conventional PSV';
      dest = isSaf || isNanoCu ? 'Flare Header' : 'Safe Atmospheric Vent';
    }

    const setP_barg = v.designP_barg;
    const relP_bara = r2(setP_barg * overP + 1.013);
    const T_K = relT_C + 273.15;

    // API 520 Part I Gas or Liquid Orifice Area (cm2)
    let reqArea_cm2 = 0.71;
    if (phase === 'Liquid (Thermal)') {
      const q_m3h = (load_tph * 1000) / 900;
      const dp_kPa = Math.max(50, (relP_bara - 1.5) * 100);
      reqArea_cm2 = Math.max(0.5, (11.78 * q_m3h * Math.sqrt(0.9 / dp_kPa)) / (0.65 * 0.9) / 10);
    } else {
      // Vapor API 520 SI: A(mm2) = 13160 * W(kg/h) * sqrt(T*Z/M) / (C * Kd * P1(kPa) * Kb * Kc)
      const area_mm2 = (13160 * (load_tph * 1000) * Math.sqrt((T_K * 0.95) / mw)) / (356 * 0.975 * (relP_bara * 100) * 0.9);
      reqArea_cm2 = Math.max(0.65, (area_mm2 / 100) * (phase === 'Two-Phase' ? 1.35 : 1.0));
    }

    const sel = pickApiOrifice(reqArea_cm2 * 1.15);
    const tagPrefix = devType === 'Thermal Relief TSV' ? 'TSV' : 'PSV';

    rows.push({
      psvTag: `${tagPrefix}-${String(100 + idx).padStart(3, '0')}`,
      protectedTag: v.tag,
      protectedName: v.name,
      subPackage: v.subPackage,
      deviceType: devType,
      governingCase: govCase,
      setPressure_barg: setP_barg,
      relievingP_bara: relP_bara,
      relievingT_C: Math.round(relT_C),
      fluidPhase: phase,
      reliefLoad_tph: r2(load_tph),
      reqArea_cm2: r2(reqArea_cm2),
      apiOrifice: sel.letter,
      inletOutletSize: sel.size,
      dischargeTo: dest,
      lockSpec: 'CSO Upstream / CSC Bypass',
    });
    idx++;
  }

  // Also add compressor discharge PSVs (API 521 blocked compressor discharge)
  for (const eq of nom.equipment.filter((e) => e.kind === 'compressor')) {
    const load_tph = Math.max(0.5, (isSaf ? 10 : 22) * scaleRef);
    const setP_barg = r2(eq.designPressure_bara - 1.013);
    const relP_bara = r2(setP_barg * 1.1 + 1.013);
    const area_cm2 = Math.max(
      0.8,
      ((13160 * (load_tph * 1000) * Math.sqrt((390 * 0.85) / (isSaf ? 26 : 44))) / (356 * 0.975 * (relP_bara * 100))) / 100
    );
    const sel = pickApiOrifice(area_cm2 * 1.15);
    rows.push({
      psvTag: `PSV-${eq.tag.replace(/[^0-9]/g, '') || '601'}`,
      protectedTag: eq.tag,
      protectedName: `${eq.name} Discharge`,
      subPackage: eq.subPackage,
      deviceType: 'Balanced Bellows PSV',
      governingCase: 'Blocked Compressor Discharge / Anti-Surge Fail',
      setPressure_barg: setP_barg,
      relievingP_bara: relP_bara,
      relievingT_C: Math.round(eq.designTemp_C),
      fluidPhase: 'Gas / Vapor',
      reliefLoad_tph: r2(load_tph),
      reqArea_cm2: r2(area_cm2),
      apiOrifice: sel.letter,
      inletOutletSize: sel.size,
      dischargeTo: isSaf ? 'Flare Header' : 'Safe Atmospheric Vent',
      lockSpec: 'CSO Upstream / CSC Bypass',
    });
  }

  return rows;
}

// =============================================================================
// 3. IEC 61511 CAUSE & EFFECT (C&E) SIL SAFETY INTERLOCK MATRIX
// =============================================================================
export interface CauseEffectRow {
  sifId: string;
  causeTag: string;
  causeDescription: string;
  setpoint: string;
  sil: 'SIL-1' | 'SIL-2' | 'SIL-3';
  voting: '1oo2' | '2oo3' | '1oo1';
  actions: Record<string, 'TRIP' | 'CLOSE' | 'OPEN' | 'ALARM' | ''>;
}

export interface CauseEffectMatrix {
  effects: { id: string; tag: string; label: string }[];
  rows: CauseEffectRow[];
}

export function buildCauseEffectMatrix(model: SolvedPlantModel): CauseEffectMatrix {
  if (model.plantId === 'NANO_CU') {
    const effects = [
      { id: 'P101', tag: 'P-101/P-102', label: 'Trip CuCl₂ & NaBH₄ Feeds' },
      { id: 'XV201', tag: 'XV-201', label: 'Max -20°C Brine Quench' },
      { id: 'XV601', tag: 'XV-601', label: 'Open Emergency Ar Purge' },
      { id: 'CF301', tag: 'CF-301..303', label: 'Trip Centrifuges & Sonic' },
      { id: 'C401', tag: 'XV-401', label: 'Cut Solvent Reboiler Heat' },
      { id: 'ESDV301', tag: 'ESDV-301', label: 'Isolate -5°C Product TK' },
      { id: 'DELUGE', tag: 'DEL-01', label: 'ATEX Foam Deluge / Horn' },
    ];
    return {
      effects,
      rows: [
        { sifId: 'SIF-01', causeTag: 'TAHH-201', causeDescription: 'Reactor R-201 Over-Temp (>52 °C Agglomeration / Boil-Up)', setpoint: '52 °C', sil: 'SIL-2', voting: '2oo3', actions: { P101: 'TRIP', XV201: 'OPEN', XV601: 'OPEN', CF301: '', C401: '', ESDV301: '', DELUGE: 'ALARM' } },
        { sifId: 'SIF-02', causeTag: 'PAHH-201', causeDescription: 'Reactor R-201 High-High Pressure (H₂ / Water Ingress)', setpoint: '4.8 bara', sil: 'SIL-2', voting: '2oo3', actions: { P101: 'TRIP', XV201: 'OPEN', XV601: 'OPEN', CF301: 'TRIP', C401: 'CLOSE', ESDV301: 'CLOSE', DELUGE: 'ALARM' } },
        { sifId: 'SIF-03', causeTag: 'AT-201 (O₂-HH)', causeDescription: 'Oxygen Ingress in R-201 / TK-301 (>50 ppmv O₂)', setpoint: '50 ppmv O₂', sil: 'SIL-2', voting: '1oo2', actions: { P101: 'TRIP', XV201: '', XV601: 'OPEN', CF301: 'TRIP', C401: '', ESDV301: 'CLOSE', DELUGE: 'ALARM' } },
        { sifId: 'SIF-04', causeTag: 'AT-501 (H₂ LEL)', causeDescription: 'Confirmed H₂ / Hexane LEL Gas Detection (≥25% LEL)', setpoint: '25% LEL', sil: 'SIL-2', voting: '2oo3', actions: { P101: 'TRIP', XV201: '', XV601: 'OPEN', CF301: 'TRIP', C401: 'CLOSE', ESDV301: 'CLOSE', DELUGE: 'OPEN' } },
        { sifId: 'SIF-05', causeTag: 'PALL-501', causeDescription: 'Cryo Brine Chiller CH-501 / CW Header Loss', setpoint: '1.8 bara', sil: 'SIL-1', voting: '1oo2', actions: { P101: 'TRIP', XV201: '', XV601: '', CF301: '', C401: 'CLOSE', ESDV301: '', DELUGE: 'ALARM' } },
        { sifId: 'SIF-06', causeTag: 'PALL-601', causeDescription: '99.999% UHP Argon Blanketing Header Low-Low Pressure', setpoint: '5.5 bara', sil: 'SIL-2', voting: '1oo2', actions: { P101: 'TRIP', XV201: '', XV601: 'OPEN', CF301: 'TRIP', C401: '', ESDV301: 'CLOSE', DELUGE: 'ALARM' } },
        { sifId: 'SIF-07', causeTag: 'ESD-PB-01', causeDescription: 'Plant Emergency Shutdown / Solvent Fire Detection', setpoint: 'Manual / UV-IR', sil: 'SIL-3', voting: '1oo1', actions: { P101: 'TRIP', XV201: 'OPEN', XV601: 'OPEN', CF301: 'TRIP', C401: 'CLOSE', ESDV301: 'CLOSE', DELUGE: 'OPEN' } },
      ],
    };
  }

  if (model.plantId === 'DAC_TSA') {
    const effects = [
      { id: 'B101', tag: 'B-101', label: 'Stop Air Fan Array' },
      { id: 'XV301', tag: 'XV-301', label: 'Cut Desorption Heat' },
      { id: 'VP201', tag: 'VP-201', label: 'Trip Vacuum Pumps' },
      { id: 'XV601', tag: 'XV-601', label: 'Open N₂ Inert Purge' },
      { id: 'K401', tag: 'K-401/U-401', label: 'Trip CO₂ Export Train' },
      { id: 'HP301', tag: 'HP-301', label: 'Trip Heat Pump' },
      { id: 'ESDV', tag: 'ESDV-402', label: 'Close Export Valve' },
    ];
    return {
      effects,
      rows: [
        { sifId: 'SIF-01', causeTag: 'TAHH-103', causeDescription: 'Sorbent Bank B Over-Temperature (Amine Oxidation Risk)', setpoint: '115 °C', sil: 'SIL-2', voting: '2oo3', actions: { B101: 'TRIP', XV301: 'CLOSE', VP201: 'TRIP', XV601: 'OPEN', K401: '', HP301: 'TRIP', ESDV: '' } },
        { sifId: 'SIF-02', causeTag: 'AT-103 (O₂-HH)', causeDescription: 'Vacuum Air Ingress During Hot Desorption (>0.5% O₂)', setpoint: '0.5% O₂', sil: 'SIL-2', voting: '1oo2', actions: { B101: '', XV301: 'CLOSE', VP201: 'TRIP', XV601: 'OPEN', K401: 'TRIP', HP301: 'TRIP', ESDV: '' } },
        { sifId: 'SIF-03', causeTag: 'PAHH-401', causeDescription: 'CO₂ Compressor K-401 High-High Discharge Pressure', setpoint: '95 bara', sil: 'SIL-2', voting: '2oo3', actions: { B101: '', XV301: '', VP201: 'TRIP', XV601: '', K401: 'TRIP', HP301: '', ESDV: 'CLOSE' } },
        { sifId: 'SIF-04', causeTag: 'LAHH-201', causeDescription: 'Water KO Drum V-201 High-High Level (Vacuum Pump Liquid)', setpoint: '85% L', sil: 'SIL-2', voting: '2oo3', actions: { B101: '', XV301: 'CLOSE', VP201: 'TRIP', XV601: '', K401: '', HP301: '', ESDV: '' } },
        { sifId: 'SIF-05', causeTag: 'TALL-402', causeDescription: 'CO₂ Export Line Low-Low Temp (JT Dry-Ice / Embrittlement)', setpoint: '-40 °C', sil: 'SIL-2', voting: '2oo3', actions: { B101: '', XV301: '', VP201: '', XV601: '', K401: 'TRIP', HP301: '', ESDV: 'CLOSE' } },
        { sifId: 'SIF-06', causeTag: 'PALL-501', causeDescription: 'Cooling Water Supply Header Total Loss', setpoint: '1.8 bara', sil: 'SIL-1', voting: '1oo2', actions: { B101: '', XV301: 'CLOSE', VP201: 'TRIP', XV601: '', K401: 'TRIP', HP301: 'TRIP', ESDV: '' } },
        { sifId: 'SIF-07', causeTag: 'ESD-PB-01', causeDescription: 'Plant Emergency Shutdown / CO₂ Area Asphyxiation', setpoint: 'Manual / 3% CO₂', sil: 'SIL-3', voting: '1oo1', actions: { B101: 'TRIP', XV301: 'CLOSE', VP201: 'TRIP', XV601: 'OPEN', K401: 'TRIP', HP301: 'TRIP', ESDV: 'CLOSE' } },
      ],
    };
  }

  if (model.plantId === 'BIOGAS_SAF') {
    const effects = [
      { id: 'XV101', tag: 'XV-101', label: 'Close Biogas Feed' },
      { id: 'K101', tag: 'K-101', label: 'Trip Biogas Comp.' },
      { id: 'R201', tag: 'XV-201', label: 'Cut Reformer O₂/Fuel' },
      { id: 'EL601', tag: 'EL-601', label: 'Trip PEM Electrolyzer' },
      { id: 'BDV301', tag: 'BDV-301', label: 'Open FT Flare Blowdown' },
      { id: 'P301', tag: 'P-301', label: 'Trip Wax Pump' },
      { id: 'DELUGE', tag: 'DEL-01', label: 'Fire Deluge / Horn' },
    ];
    return {
      effects,
      rows: [
        { sifId: 'SIF-01', causeTag: 'TAHH-301', causeDescription: 'FT Reactor R-301 Exothermic Runaway Temp', setpoint: '255 °C', sil: 'SIL-2', voting: '2oo3', actions: { XV101: 'CLOSE', K101: 'TRIP', R201: 'CLOSE', EL601: 'TRIP', BDV301: 'OPEN', P301: 'TRIP', DELUGE: 'ALARM' } },
        { sifId: 'SIF-02', causeTag: 'PAHH-301', causeDescription: 'FT Reactor R-301 High-High Pressure', setpoint: '29.5 bara', sil: 'SIL-2', voting: '2oo3', actions: { XV101: 'CLOSE', K101: 'TRIP', R201: 'CLOSE', EL601: 'TRIP', BDV301: 'OPEN', P301: '', DELUGE: 'ALARM' } },
        { sifId: 'SIF-03', causeTag: 'TAHH-201', causeDescription: 'ATR Reformer R-201 Over-Temperature', setpoint: '980 °C', sil: 'SIL-2', voting: '2oo3', actions: { XV101: 'CLOSE', K101: 'TRIP', R201: 'CLOSE', EL601: 'TRIP', BDV301: '', P301: '', DELUGE: 'ALARM' } },
        { sifId: 'SIF-04', causeTag: 'GD-HH-H2', causeDescription: 'Confirmed H₂ / Syngas LEL Gas Detection (≥40% LEL)', setpoint: '40% LEL', sil: 'SIL-2', voting: '2oo3', actions: { XV101: 'CLOSE', K101: 'TRIP', R201: 'CLOSE', EL601: 'TRIP', BDV301: 'OPEN', P301: 'TRIP', DELUGE: 'OPEN' } },
        { sifId: 'SIF-05', causeTag: 'PALL-501', causeDescription: 'Cooling Water Header Total Loss of Pressure', setpoint: '1.8 bara', sil: 'SIL-1', voting: '1oo2', actions: { XV101: 'CLOSE', K101: 'TRIP', R201: 'CLOSE', EL601: 'TRIP', BDV301: '', P301: 'TRIP', DELUGE: 'ALARM' } },
        { sifId: 'SIF-06', causeTag: 'LALL-301', causeDescription: 'FT Separator V-301 Low-Low Liquid (Gas Blowby)', setpoint: '15% L', sil: 'SIL-2', voting: '1oo2', actions: { XV101: '', K101: '', R201: '', EL601: '', BDV301: '', P301: 'TRIP', DELUGE: 'ALARM' } },
        { sifId: 'SIF-07', causeTag: 'ESD-PB-01', causeDescription: 'Plant Emergency Shutdown Pushbutton (CCR / Field)', setpoint: 'Manual', sil: 'SIL-3', voting: '1oo1', actions: { XV101: 'CLOSE', K101: 'TRIP', R201: 'CLOSE', EL601: 'TRIP', BDV301: 'OPEN', P301: 'TRIP', DELUGE: 'OPEN' } },
      ],
    };
  }

  const effects = [
    { id: 'XV101', tag: 'XV-101', label: 'Close Flue Gas Damper' },
    { id: 'B101', tag: 'B-101', label: 'Trip FG Blower' },
    { id: 'XV201', tag: 'XV-201', label: 'Cut LP Steam to E-102' },
    { id: 'HP301', tag: 'HP-301', label: 'Trip Heat Pump MVR' },
    { id: 'K601', tag: 'K-601/U-601', label: 'Trip CO₂ Comp./Pump' },
    { id: 'P101', tag: 'P-101/P-102', label: 'Trip Amine Pumps' },
    { id: 'BDV601', tag: 'BDV-601', label: 'Controlled CO₂ Vent' },
  ];
  return {
    effects,
    rows: [
      { sifId: 'SIF-01', causeTag: 'PAHH-103', causeDescription: 'Stripper C-103 High-High Pressure (Blocked Outlet)', setpoint: '3.2 bara', sil: 'SIL-2', voting: '2oo3', actions: { XV101: 'CLOSE', B101: 'TRIP', XV201: 'CLOSE', HP301: 'TRIP', K601: '', P101: '', BDV601: 'OPEN' } },
      { sifId: 'SIF-02', causeTag: 'PALL-401', causeDescription: 'Cooling Water Supply Header Failure', setpoint: '1.8 bara', sil: 'SIL-1', voting: '1oo2', actions: { XV101: 'CLOSE', B101: 'TRIP', XV201: 'CLOSE', HP301: 'TRIP', K601: 'TRIP', P101: '', BDV601: '' } },
      { sifId: 'SIF-03', causeTag: 'TAHH-102', causeDescription: 'Reboiler E-102 Tube Wall Over-Temp (MEA Degrad.)', setpoint: '138 °C', sil: 'SIL-1', voting: '1oo2', actions: { XV101: '', B101: '', XV201: 'CLOSE', HP301: 'TRIP', K601: '', P101: '', BDV601: '' } },
      { sifId: 'SIF-04', causeTag: 'LAHH-101', causeDescription: 'Reflux Drum V-101 High-High Liquid (Comp. Liquid Carryover)', setpoint: '85% L', sil: 'SIL-2', voting: '2oo3', actions: { XV101: '', B101: '', XV201: 'CLOSE', HP301: '', K601: 'TRIP', P101: '', BDV601: '' } },
      { sifId: 'SIF-05', causeTag: 'TALL-601', causeDescription: 'CO₂ Export Line Low-Low Temp (Dry-Ice / Brittle Fracture)', setpoint: '-40 °C', sil: 'SIL-2', voting: '2oo3', actions: { XV101: '', B101: '', XV201: '', HP301: '', K601: 'TRIP', P101: '', BDV601: 'CLOSE' } },
      { sifId: 'SIF-06', causeTag: 'LALL-102', causeDescription: 'Absorber C-102 Sump Low-Low Level (Pump Cavitation)', setpoint: '15% L', sil: 'SIL-1', voting: '1oo2', actions: { XV101: '', B101: '', XV201: '', HP301: '', K601: '', P101: 'TRIP', BDV601: '' } },
      { sifId: 'SIF-07', causeTag: 'ESD-PB-01', causeDescription: 'Plant-Wide Emergency Shutdown / CO₂ Asphyxiation Alarm', setpoint: 'Manual / 3% CO₂', sil: 'SIL-3', voting: '1oo1', actions: { XV101: 'CLOSE', B101: 'TRIP', XV201: 'CLOSE', HP301: 'TRIP', K601: 'TRIP', P101: 'TRIP', BDV601: 'OPEN' } },
    ],
  };
}

// =============================================================================
// 4. ELECTRICAL SINGLE-LINE DIAGRAM (SLD) & NEC/IEC MCC LOAD SCHEDULE
// =============================================================================
export interface ElectricalLoadRow {
  tag: string;
  name: string;
  subPackage: SubPackageId;
  bus: '13.8kV MV Rectifier' | '4.16kV MV Switchgear' | '480V LV MCC' | '120V UPS / SIS';
  voltage_V: number;
  shaftPower_kW: number;
  motorNameplate_kW: number;
  starterType: 'Thyristor Rectifier' | 'MV VFD' | 'LV VFD' | 'DOL Starter' | 'UPS Inverter';
  powerFactor: number;
  efficiency: number;
  fla_A: number;
  demand_kVA: number;
  cableSpec: string;
  hazAreaClass: string;
}

export interface ElectricalSldSummary {
  utilityTie_kV: number;
  mainTxRating_MVA: number;
  mvBusLoad_kW: number;
  lvBusLoad_kW: number;
  rectifierLoad_kW: number;
  generationOffset_kW: number;
  totalConnected_kW: number;
  totalDemand_kVA: number;
  peakPlantPower_MW: number;
  loads: ElectricalLoadRow[];
}

const STD_MOTOR_KW = [1.5, 3, 5.5, 7.5, 11, 15, 22, 30, 37, 45, 55, 75, 90, 110, 132, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000];

function pickStdMotor(shaft_kW: number): number {
  const req = Math.max(1.5, shaft_kW * 1.15);
  for (const m of STD_MOTOR_KW) {
    if (m >= req) return m;
  }
  return Math.ceil(req / 500) * 500;
}

function pickCable(fla_A: number, voltage_V: number): string {
  if (voltage_V >= 4000) return fla_A > 350 ? '2×(3C-500 kcmil) 5kV EPR/ARM' : '3C-4/0 AWG 5kV EPR/ARM';
  if (fla_A <= 25) return '3C-#12 AWG 600V XLPE/PVC';
  if (fla_A <= 55) return '3C-#6 AWG 600V XLPE/PVC';
  if (fla_A <= 110) return '3C-#2 AWG 600V XLPE/PVC';
  if (fla_A <= 220) return '3C-4/0 AWG 600V XLPE/PVC';
  return '2×(3C-350 kcmil) 600V XLPE/PVC';
}

export function buildElectricalSld(model: SolvedPlantModel): ElectricalSldSummary {
  const isSaf = model.plantId === 'BIOGAS_SAF';
  const isDac = model.plantId === 'DAC_TSA';
  const isNanoCu = model.plantId === 'NANO_CU';
  const t120 = model.allCases.TURNUP_120;
  const loads: ElectricalLoadRow[] = [];
  let genOffset_kW = 0;

  for (const eq of t120.equipment) {
    if (eq.kind === 'substation') continue;
    if (eq.kind === 'turbine') {
      genOffset_kW += Math.abs(eq.power_kW);
      continue;
    }
    const pwr = Math.max(0, eq.power_kW);
    if (pwr < 0.5) continue;

    let bus: ElectricalLoadRow['bus'] = '480V LV MCC';
    let voltage_V = 480;
    let starter: ElectricalLoadRow['starterType'] = 'LV VFD';
    let pf = 0.88;
    let eff = 0.94;
    let nameplate_kW = pickStdMotor(pwr);

    if (eq.kind === 'electrolyzer') {
      bus = '13.8kV MV Rectifier';
      voltage_V = 13800;
      starter = 'Thyristor Rectifier';
      pf = 0.96;
      eff = 0.97;
      nameplate_kW = Math.round(pwr * 1.05);
    } else if (pwr >= 250) {
      bus = '4.16kV MV Switchgear';
      voltage_V = 4160;
      starter = 'MV VFD';
      pf = 0.92;
      eff = 0.96;
    } else if (eq.kind === 'coolingtower' || eq.kind === 'pump') {
      starter = pwr >= 30 ? 'LV VFD' : 'DOL Starter';
    }

    const input_kW = pwr / eff;
    const demand_kVA = r1(input_kW / pf);
    const fla_A = r1((nameplate_kW * 1000) / (Math.sqrt(3) * voltage_V * pf * eff));
    const hazAreaClass = isSaf
      ? eq.subPackage === 'STEAM_POWER'
        ? 'Unclassified (Safe)'
        : 'Class I Div 2, Groups B/C/D (H₂/Syngas/HC)'
      : isNanoCu
      ? eq.subPackage === 'CHILL_COOL' && eq.tag === 'CT-501'
        ? 'Unclassified (Safe CW Area)'
        : 'Class I Div 1, Group B (H₂ / Hexane / Toluene)'
      : isDac
      ? 'Unclassified (Non-Flammable Air / CO₂)'
      : 'Unclassified (Non-Flammable CO₂/Amine)';

    loads.push({
      tag: eq.tag,
      name: eq.name,
      subPackage: eq.subPackage,
      bus,
      voltage_V,
      shaftPower_kW: r1(pwr),
      motorNameplate_kW: nameplate_kW,
      starterType: starter,
      powerFactor: pf,
      efficiency: eff,
      fla_A,
      demand_kVA,
      cableSpec: pickCable(fla_A, voltage_V),
      hazAreaClass,
    });
  }

  // Always include DCS / SIS / Analyzer UPS Load
  const ups_kW = isSaf ? 45 : isNanoCu ? 40 : 35;
  loads.push({
    tag: isDac || isNanoCu ? 'UPS-601' : 'UPS-501',
    name: 'DCS / SIS Safety PLC & Critical Analyzers UPS',
    subPackage: isSaf ? 'UTILITIES_H2' : isDac ? 'UTILITIES_DAC' : isNanoCu ? 'INERT_BOP' : 'UTILITIES',
    bus: '120V UPS / SIS',
    voltage_V: 480,
    shaftPower_kW: ups_kW,
    motorNameplate_kW: ups_kW * 1.25,
    starterType: 'UPS Inverter',
    powerFactor: 0.95,
    efficiency: 0.93,
    fla_A: r1((ups_kW * 1000) / (Math.sqrt(3) * 480 * 0.95)),
    demand_kVA: r1(ups_kW / 0.9),
    cableSpec: '3C-#2 AWG 600V Fire-Rated (2h)',
    hazAreaClass: 'Unclassified (Pressurized E-House)',
  });

  const rect_kW = r1(loads.filter((l) => l.bus === '13.8kV MV Rectifier').reduce((a, l) => a + l.shaftPower_kW, 0));
  const mv_kW = r1(loads.filter((l) => l.bus === '4.16kV MV Switchgear').reduce((a, l) => a + l.shaftPower_kW, 0));
  const lv_kW = r1(loads.filter((l) => l.bus === '480V LV MCC' || l.bus === '120V UPS / SIS').reduce((a, l) => a + l.shaftPower_kW, 0));
  const totalConnected_kW = r1(loads.reduce((a, l) => a + l.motorNameplate_kW, 0));
  const totalDemand_kVA = r1(loads.reduce((a, l) => a + l.demand_kVA, 0));
  const reqMVA = (totalDemand_kVA / 1000) * 1.25;
  const stdTxMVA = [0.5, 1.0, 2.5, 5.0, 7.5, 10.0, 15.0, 20.0, 25.0, 35.0, 50.0, 75.0];
  const mainTxRating_MVA = stdTxMVA.find((m) => m >= reqMVA) ?? Math.ceil(reqMVA / 10) * 10;

  return {
    utilityTie_kV: mainTxRating_MVA >= 15 ? 34.5 : 13.8,
    mainTxRating_MVA,
    mvBusLoad_kW: mv_kW,
    lvBusLoad_kW: lv_kW,
    rectifierLoad_kW: rect_kW,
    generationOffset_kW: r1(genOffset_kW),
    totalConnected_kW,
    totalDemand_kVA,
    peakPlantPower_MW: r2((rect_kW + mv_kW + lv_kW) / 1000),
    loads,
  };
}

// =============================================================================
// 5. ISOGEN / ALIAS .PCF PIPING ISOMETRIC GENERATOR & FABRICATION SPOOL BOM
// =============================================================================
export interface SpoolBomRow {
  streamId: string;
  lineNumber: string;
  pipeSpec: string;
  nps_in: number;
  schedule: string;
  length_m: number;
  spoolCount: number;
  elbows: number;
  flanges: number;
  gaskets: number;
  valves: number;
  supports: number;
  fieldWelds: number;
  shopWelds: number;
  insulation_mm: number;
}

export function buildSpoolBom(model: SolvedPlantModel): SpoolBomRow[] {
  return model.active.streams.map((st) => {
    const elbows = Math.max(0, st.waypoints.length - 2);
    const hasValve = Boolean(st.controlValveTag);
    const flanges = 2 + (hasValve ? 2 : 0) + (st.isTiePoint ? 2 : 0);
    const gaskets = Math.ceil(flanges / 2);
    const spoolCount = Math.max(1, Math.ceil(st.length_m / 9.0));
    const shopWelds = elbows * 2 + flanges;
    const fieldWelds = Math.max(2, spoolCount + (st.isTiePoint ? 1 : 0));
    const schedule = st.pipeSpec.includes('900')
      ? 'SCH 80S'
      : st.pipeSpec.includes('600')
      ? 'SCH 80'
      : st.pipeSpec.includes('300')
      ? 'SCH 40S'
      : 'SCH 40';

    return {
      streamId: st.id,
      lineNumber: st.lineNumber,
      pipeSpec: st.pipeSpec,
      nps_in: st.nominalSize_in,
      schedule,
      length_m: st.length_m,
      spoolCount,
      elbows,
      flanges,
      gaskets,
      valves: hasValve ? 1 : 0,
      supports: st.supports.length,
      fieldWelds,
      shopWelds,
      insulation_mm: st.insulation_mm,
    };
  });
}

function fmtPtMM(p: { x: number; y: number; z: number }): string {
  // ISOGEN PCF coordinates: East (X), North (Z), Elevation (Y) in millimeters
  return `${(p.x * 1000).toFixed(1)} ${(p.z * 1000).toFixed(1)} ${(p.y * 1000).toFixed(1)}`;
}

/**
 * Generates an industry-standard ISOGEN / Alias .PCF (Piping Component File)
 * importable into AutoCAD Plant 3D ISO, Intergraph Spoolgen, Smart Isometrics, and CAESAR II.
 */
export function generateIsogenPCF(model: SolvedPlantModel, streamFilterId?: string): string {
  const streams: StreamEdge[] = streamFilterId
    ? model.active.streams.filter((s) => s.id === streamFilterId)
    : model.active.streams;

  const lines: string[] = [
    'ISOGEN-FILES        ISOGEN.FLS',
    'UNITS-BORE          INCH',
    'UNITS-CO-ORDS       MM',
    'UNITS-WEIGHT        KGS',
    'UNITS-BOLT-DIA      MM',
    'UNITS-BOLT-LENGTH   MM',
    `PROJECT-IDENTIFIER  SUPERCHE-${model.plantCode.toUpperCase()}`,
    `AREA                ${model.plantCode}-${model.activeCaseId}`,
    '',
  ];

  const materials = new Map<string, string>();

  for (const st of streams) {
    const pts = st.waypoints;
    if (pts.length < 2) continue;
    const nps = st.nominalSize_in;
    const spec = st.pipeSpec;
    const rating = spec.includes('900') ? '900#' : spec.includes('600') ? '600#' : spec.includes('300') ? '300#' : '150#';
    const matName = spec.includes('INCOLOY')
      ? 'INCOLOY 800HT SEAMLESS'
      : spec.includes('SS')
      ? 'ASTM A312 TP316L SEAMLESS'
      : 'ASTM A106 GR.B SEAMLESS';

    const icPipe = `PIPE-${spec}-${nps}`;
    const icElbow = `ELB90-${spec}-${nps}`;
    const icFlange = `FLGWN-${spec}-${nps}`;
    const icGasket = `GSK-${rating}-${nps}`;
    const icValve = `CV-${spec}-${nps}`;
    materials.set(icPipe, `PIPE ${nps}" ${matName} (${spec})`);
    materials.set(icElbow, `ELBOW 90 DEG LR ${nps}" ${matName}`);
    materials.set(icFlange, `FLANGE WELD NECK ${nps}" ASME B16.5 ${rating} RF`);
    materials.set(icGasket, `GASKET SPIRAL WOUND ${nps}" ${rating} 316L/GRAPHITE`);
    if (st.controlValveTag) {
      materials.set(icValve, `CONTROL VALVE GLOBE ${nps}" ${rating} RF (${st.controlValveTag})`);
    }

    lines.push(`PIPELINE-REFERENCE  ${st.lineNumber}`);
    lines.push(`    PIPING-SPEC     ${spec}`);
    lines.push(`    DATE-DMY        ${new Date().toISOString().slice(0, 10)}`);
    lines.push(`    ATTRIBUTE1      ${st.id} - ${st.name}`);
    lines.push(`    ATTRIBUTE2      DESIGN T=${st.temp_C}C P=${st.pressure_bara}bara`);
    if (st.insulation_mm > 0) {
      lines.push(`    INSULATION-SPEC HOT-${st.insulation_mm}MM`);
    }

    // Start nozzle flange
    const pStart = pts[0];
    const pNext = pts[1];
    const flgLen = 0.12;
    const dx0 = pNext.x - pStart.x;
    const dy0 = pNext.y - pStart.y;
    const dz0 = pNext.z - pStart.z;
    const d0 = Math.sqrt(dx0 * dx0 + dy0 * dy0 + dz0 * dz0) || 1;
    const pFlangeEnd = {
      x: pStart.x + (dx0 / d0) * Math.min(flgLen, d0 * 0.25),
      y: pStart.y + (dy0 / d0) * Math.min(flgLen, d0 * 0.25),
      z: pStart.z + (dz0 / d0) * Math.min(flgLen, d0 * 0.25),
    };

    lines.push('FLANGE');
    lines.push(`    END-POINT       ${fmtPtMM(pStart)}  ${nps.toFixed(4)}`);
    lines.push(`    END-POINT       ${fmtPtMM(pFlangeEnd)}  ${nps.toFixed(4)}`);
    lines.push(`    SKEY            FLWN`);
    lines.push(`    ITEM-CODE       ${icFlange}`);
    lines.push(`    FABRICATION-ITEM`);
    lines.push('GASKET');
    lines.push(`    END-POINT       ${fmtPtMM(pStart)}  ${nps.toFixed(4)}`);
    lines.push(`    END-POINT       ${fmtPtMM(pStart)}  ${nps.toFixed(4)}`);
    lines.push(`    ITEM-CODE       ${icGasket}`);

    // Pipe segments & 90° Elbows along 3D waypoints
    let prevPt = pFlangeEnd;
    for (let i = 1; i < pts.length; i++) {
      const curr = pts[i];
      const isLast = i === pts.length - 1;

      if (!isLast) {
        const next = pts[i + 1];
        const elbowR = Math.min(0.45, Math.max(0.08, nps * 0.0254 * 1.5));
        const va = { x: curr.x - prevPt.x, y: curr.y - prevPt.y, z: curr.z - prevPt.z };
        const la = Math.sqrt(va.x * va.x + va.y * va.y + va.z * va.z) || 1;
        const vb = { x: next.x - curr.x, y: next.y - curr.y, z: next.z - curr.z };
        const lb = Math.sqrt(vb.x * vb.x + vb.y * vb.y + vb.z * vb.z) || 1;

        const cutA = Math.min(elbowR, la * 0.35);
        const cutB = Math.min(elbowR, lb * 0.35);
        const pBefore = {
          x: curr.x - (va.x / la) * cutA,
          y: curr.y - (va.y / la) * cutA,
          z: curr.z - (va.z / la) * cutA,
        };
        const pAfter = {
          x: curr.x + (vb.x / lb) * cutB,
          y: curr.y + (vb.y / lb) * cutB,
          z: curr.z + (vb.z / lb) * cutB,
        };

        lines.push('PIPE');
        lines.push(`    END-POINT       ${fmtPtMM(prevPt)}  ${nps.toFixed(4)}`);
        lines.push(`    END-POINT       ${fmtPtMM(pBefore)}  ${nps.toFixed(4)}`);
        lines.push(`    ITEM-CODE       ${icPipe}`);
        lines.push(`    FABRICATION-ITEM`);

        lines.push('ELBOW');
        lines.push(`    END-POINT       ${fmtPtMM(pBefore)}  ${nps.toFixed(4)}`);
        lines.push(`    END-POINT       ${fmtPtMM(pAfter)}  ${nps.toFixed(4)}`);
        lines.push(`    CENTRE-POINT    ${fmtPtMM(curr)}`);
        lines.push(`    SKEY            ELBW`);
        lines.push(`    ITEM-CODE       ${icElbow}`);
        lines.push(`    FABRICATION-ITEM`);

        prevPt = pAfter;
      } else {
        // Optional inline control valve midpoint on final segment
        if (st.controlValveTag) {
          const mid = {
            x: (prevPt.x + curr.x) / 2,
            y: (prevPt.y + curr.y) / 2,
            z: (prevPt.z + curr.z) / 2,
          };
          const vVec = { x: curr.x - prevPt.x, y: curr.y - prevPt.y, z: curr.z - prevPt.z };
          const vLen = Math.sqrt(vVec.x * vVec.x + vVec.y * vVec.y + vVec.z * vVec.z) || 1;
          const halfV = Math.min(0.2, vLen * 0.15);
          const v1 = { x: mid.x - (vVec.x / vLen) * halfV, y: mid.y - (vVec.y / vLen) * halfV, z: mid.z - (vVec.z / vLen) * halfV };
          const v2 = { x: mid.x + (vVec.x / vLen) * halfV, y: mid.y + (vVec.y / vLen) * halfV, z: mid.z + (vVec.z / vLen) * halfV };

          lines.push('PIPE');
          lines.push(`    END-POINT       ${fmtPtMM(prevPt)}  ${nps.toFixed(4)}`);
          lines.push(`    END-POINT       ${fmtPtMM(v1)}  ${nps.toFixed(4)}`);
          lines.push(`    ITEM-CODE       ${icPipe}`);
          lines.push(`    FABRICATION-ITEM`);

          lines.push('VALVE');
          lines.push(`    END-POINT       ${fmtPtMM(v1)}  ${nps.toFixed(4)}`);
          lines.push(`    END-POINT       ${fmtPtMM(v2)}  ${nps.toFixed(4)}`);
          lines.push(`    CENTRE-POINT    ${fmtPtMM(mid)}`);
          lines.push(`    SKEY            CVFL`);
          lines.push(`    TAG             ${st.controlValveTag}`);
          lines.push(`    ITEM-CODE       ${icValve}`);

          prevPt = v2;
        }

        lines.push('PIPE');
        lines.push(`    END-POINT       ${fmtPtMM(prevPt)}  ${nps.toFixed(4)}`);
        lines.push(`    END-POINT       ${fmtPtMM(curr)}  ${nps.toFixed(4)}`);
        lines.push(`    ITEM-CODE       ${icPipe}`);
        lines.push(`    FABRICATION-ITEM`);
      }
    }

    // Pipe supports along line
    for (const sup of st.supports) {
      lines.push('SUPPORT');
      lines.push(`    CO-ORDS         ${fmtPtMM(sup.position)}  ${nps.toFixed(4)}`);
      lines.push(`    SKEY            ${sup.type === 'ANCHOR' ? 'ANCH' : sup.type === 'GUIDE' ? 'GUID' : '01HG'}`);
      lines.push(`    TAG             ${sup.id}`);
    }
    lines.push('');
  }

  // Materials section
  lines.push('MATERIALS');
  for (const [code, desc] of materials.entries()) {
    lines.push(`ITEM-CODE           ${code}`);
    lines.push(`    DESCRIPTION     ${desc}`);
  }
  lines.push('');

  return lines.join('\n');
}

// =============================================================================
// 6. DOWNLOAD HELPERS (PCF & IFC CSV SCHEDULES)
// =============================================================================
function triggerDownload(content: string, filename: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function toCSV(headers: string[], rows: (string | number | boolean)[][]): string {
  return [headers, ...rows]
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    .join('\n');
}

export function downloadIsogenPCF(model: SolvedPlantModel, streamFilterId?: string): void {
  const pcf = generateIsogenPCF(model, streamFilterId);
  const suffix = streamFilterId ? `_${streamFilterId}` : '_ALL_LINES';
  triggerDownload(pcf, `SuperChE_${model.plantCode}_${model.activeCaseId}${suffix}.pcf`, 'text/plain;charset=utf-8;');
}

export function downloadAsmeVesselsCSV(model: SolvedPlantModel, rows: AsmeVesselCalc[]): void {
  const csv = toCSV(
    ['Tag', 'Equipment', 'SubPackage', 'ASME Spec', 'Design P (barg)', 'Design T (C)', 'MDMT (C)', 'S (MPa)', 'E', 'CA (mm)', 'ID (mm)', 'L/H (mm)', 'Calc t (mm)', 'Shell t (mm)', 'Head t (mm)', 'MAWP (barg)', 'Hydrotest (barg)', 'Impact Test', 'PWHT', 'Empty Wt (t)', 'Oper Wt (t)', 'Code Notes'],
    rows.map((v) => [v.tag, v.name, v.subPackage, v.asmeSpec, v.designP_barg, v.designT_C, v.minDesignT_C, v.allowableStress_MPa, v.jointEfficiency, v.corrosionAllowance_mm, v.diameter_mm, v.heightOrLen_mm, v.calcShellThk_mm, v.selectedShellThk_mm, v.selectedHeadThk_mm, v.mawp_barg, v.hydrotestP_barg, v.impactTestReq ? 'YES' : 'NO', v.pwhtReq ? 'YES' : 'NO', v.emptyWeight_t, v.operatingWeight_t, v.codeNotes])
  );
  triggerDownload(csv, `SuperChE_${model.plantCode}_ASME_VIII_Vessels.csv`, 'text/csv;charset=utf-8;');
}

export function downloadReliefRegisterCSV(model: SolvedPlantModel, rows: ReliefDeviceRow[]): void {
  const csv = toCSV(
    ['PSV/TSV Tag', 'Protected Equipment', 'Service', 'Type', 'Governing API 521 Case', 'Set P (barg)', 'Relieving P (bara)', 'Relieving T (C)', 'Phase', 'Relief Load (t/h)', 'Req Area (cm2)', 'API 526 Orifice', 'Flange Size', 'Discharge To', 'Lock Spec'],
    rows.map((r) => [r.psvTag, r.protectedTag, r.protectedName, r.deviceType, r.governingCase, r.setPressure_barg, r.relievingP_bara, r.relievingT_C, r.fluidPhase, r.reliefLoad_tph, r.reqArea_cm2, r.apiOrifice, r.inletOutletSize, r.dischargeTo, r.lockSpec])
  );
  triggerDownload(csv, `SuperChE_${model.plantCode}_API520_Relief_Register.csv`, 'text/csv;charset=utf-8;');
}

export function downloadElectricalLoadsCSV(model: SolvedPlantModel, sld: ElectricalSldSummary): void {
  const csv = toCSV(
    ['Tag', 'Equipment', 'SubPackage', 'Bus', 'Voltage (V)', 'Shaft Power (kW)', 'Motor Nameplate (kW)', 'Starter', 'PF', 'Eff', 'FLA (A)', 'Demand (kVA)', 'Cable Spec', 'NEC Area Class'],
    sld.loads.map((l) => [l.tag, l.name, l.subPackage, l.bus, l.voltage_V, l.shaftPower_kW, l.motorNameplate_kW, l.starterType, l.powerFactor, l.efficiency, l.fla_A, l.demand_kVA, l.cableSpec, l.hazAreaClass])
  );
  triggerDownload(csv, `SuperChE_${model.plantCode}_Electrical_Load_List.csv`, 'text/csv;charset=utf-8;');
}
