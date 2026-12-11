import { CASE_MAP, SUB_PACKAGE_META } from './constants';
import { EngineeringBranch, SolvedPlantModel, SubPackageId } from './types';

function r(n: number, d = 2): number {
  const f = Math.pow(10, d);
  return Math.round(n * f) / f;
}

export interface InstrumentRow {
  tag: string;
  category: 'Transmitter' | 'Control Valve' | 'Safety Valve' | 'Drive / Switch' | 'Analyzer';
  service: string;
  equipmentTag: string;
  subPackage: SubPackageId;
  lineNumber: string;
  normalCondition: string;
  failAction: string;
  ioType: string;
  silRating: 'BPCS' | 'SIL-1' | 'SIL-2';
}

export interface CostEstimateLine {
  wbs: string;
  category: string;
  basis: string;
  class3_kUSD: number;
  class2_kUSD: number;
}

export interface CostEstimateSummary {
  lines: CostEstimateLine[];
  directTotal_c3: number;
  directTotal_c2: number;
  indirectTotal_c3: number;
  indirectTotal_c2: number;
  contingency_c3: number;
  contingency_c2: number;
  totalCapex_c3_MUSD: number;
  totalCapex_c2_MUSD: number;
  c3Low_MUSD: number;
  c3High_MUSD: number;
  c2Low_MUSD: number;
  c2High_MUSD: number;
  annualOpex_MUSD: number;
  lcoc_USD_per_tCO2: number;
  opexBreakdown: { item: string; annual_kUSD: number; perTonne_USD: number; basis: string }[];
  mtoSummary: {
    totalPipeLength_m: number;
    totalElbows: number;
    totalSupports: number;
    totalPlotArea_m2: number;
    totalIOPoints: number;
    equipmentCount: number;
  };
}

export interface OpenPointItem {
  id: string;
  discipline: 'Process' | 'Piping / CAD' | 'Mechanical' | 'Safety / HSE' | 'Electrical / I&C' | 'Commercial';
  priority: 'High' | 'Medium' | 'Low';
  status: 'Open' | 'In Review' | 'Closed';
  title: string;
  detail: string;
  owner: string;
  targetGate: 'IFR' | 'IFA' | 'IFC';
  autoTriggered?: boolean;
}

export interface GapItem {
  id: string;
  area: string;
  currentState: string;
  targetForClass3: string;
  targetForClass2: string;
  readinessPct: number;
  severity: 'High' | 'Medium' | 'Low';
}

/**
 * Auto-extracts the complete ISA-5.1 Instrument & Control Valve Index directly from the live Plant Graph.
 */
export function buildInstrumentIndex(model: SolvedPlantModel): InstrumentRow[] {
  const { equipment, streams } = model.active;
  const rows: InstrumentRow[] = [];
  const seen = new Set<string>();

  const inferMeta = (
    tag: string
  ): {
    category: InstrumentRow['category'];
    desc: string;
    failAction: string;
    ioType: string;
    silRating: InstrumentRow['silRating'];
  } => {
    const prefix = tag.split('-')[0];
    if (prefix.startsWith('PSV')) {
      return { category: 'Safety Valve', desc: 'Spring-Loaded Pressure Relief Valve (API 520)', failAction: 'Self-Actuated Relief', ioType: 'Mech / ZSO', silRating: 'SIL-2' };
    }
    if (prefix.startsWith('ESDV')) {
      return { category: 'Control Valve', desc: 'Emergency Shutdown Valve (Tight Shutoff)', failAction: 'Fail Closed (FC)', ioType: 'DO + 2×DI (ZSC/ZSO)', silRating: 'SIL-2' };
    }
    if (prefix.startsWith('ASV')) {
      return { category: 'Control Valve', desc: 'Fast-Acting Anti-Surge Recycle Valve (<1.5s)', failAction: 'Fail Open (FO)', ioType: 'AO + DI', silRating: 'SIL-1' };
    }
    if (prefix.endsWith('CV')) {
      const fluid =
        prefix === 'FCV' ? 'Flow Control Valve' :
        prefix === 'LCV' ? 'Level Control Valve' :
        prefix === 'PCV' ? 'Pressure Control Valve' : 'Temperature Control Valve';
      return {
        category: 'Control Valve',
        desc: `Modulating ${fluid} (Smart Positioner)`,
        failAction: prefix === 'TCV' || prefix === 'PCV' ? 'Fail Open (FO)' : 'Fail Closed (FC)',
        ioType: 'AO (4-20mA HART)',
        silRating: 'BPCS',
      };
    }
    if (prefix.startsWith('AT')) {
      return { category: 'Analyzer', desc: 'Online Process Analyzer (CO₂ / H₂O Dewpoint)', failAction: 'Hold Last / Alarm', ioType: 'AI / Modbus', silRating: 'BPCS' };
    }
    if (prefix.startsWith('VFD') || prefix.startsWith('BMS') || prefix.startsWith('EI') || prefix.startsWith('DCS')) {
      return { category: 'Drive / Switch', desc: 'Motor VFD / Packaged Controller Interface', failAction: 'Trip / Safe Stop', ioType: 'Ethernet/IP + DI/DO', silRating: prefix === 'BMS' ? 'SIL-2' : 'BPCS' };
    }
    if (prefix.startsWith('PAH') || prefix.startsWith('PAL') || prefix.startsWith('ZSO') || prefix.startsWith('PZT')) {
      return { category: 'Drive / Switch', desc: 'Safety Interlock Switch / High-Low Trip', failAction: 'De-Energize to Trip', ioType: 'SIS AI/DI', silRating: 'SIL-2' };
    }
    const txDesc =
      prefix.startsWith('FT') ? 'Mass / Coriolis Flow Transmitter' :
      prefix.startsWith('PT') ? 'Gauge Pressure Transmitter' :
      prefix.startsWith('PDT') ? 'Differential Pressure Transmitter' :
      prefix.startsWith('LT') ? 'Guided-Wave Radar Level Transmitter' :
      prefix.startsWith('VT') ? 'Bently-Nevada Vibration Probe' : 'RTD Temperature Transmitter';
    return { category: 'Transmitter', desc: txDesc, failAction: 'Upscale Burnout', ioType: 'AI (4-20mA HART)', silRating: 'BPCS' };
  };

  // 1. Control valves attached to streams
  for (const s of streams) {
    if (!s.controlValveTag) continue;
    const tag = s.controlValveTag;
    if (seen.has(tag)) continue;
    seen.add(tag);
    const eq = equipment.find((e) => e.id === s.fromId) ?? equipment[0];
    const meta = inferMeta(tag);
    rows.push({
      tag,
      category: meta.category,
      service: `${meta.desc} — ${s.name}`,
      equipmentTag: eq.tag,
      subPackage: eq.subPackage,
      lineNumber: s.lineNumber,
      normalCondition: `${s.massFlow_tph} t/h · ${s.temp_C}°C · ${s.pressure_bara} bara`,
      failAction: meta.failAction,
      ioType: meta.ioType,
      silRating: meta.silRating,
    });
  }

  // 2. Instruments attached to equipment
  for (const eq of equipment) {
    const linkedStream = streams.find((s) => s.fromId === eq.id || s.toId === eq.id);
    if (eq.kind === 'psv' && !seen.has(eq.tag)) {
      seen.add(eq.tag);
      rows.push({
        tag: eq.tag,
        category: 'Safety Valve',
        service: `Stripper Overpressure Protection — API 526 Orifice "${model.active.kpis.psvOrificeLetter}"`,
        equipmentTag: 'C-103',
        subPackage: eq.subPackage,
        lineNumber: linkedStream?.lineNumber ?? '100-RV-10"-SS316L-300',
        normalCondition: `Set ${eq.designPressure_bara} bara · Max ${model.allCases.SAFETY_BLOCKED_OUTLET.kpis.psvReliefLoad_tph} t/h`,
        failAction: 'Spring Lift @ 100% MAWP',
        ioType: 'Mech + ZSO-103',
        silRating: 'SIL-2',
      });
    }
    for (const inst of eq.instruments) {
      if (seen.has(inst)) continue;
      seen.add(inst);
      const meta = inferMeta(inst);
      rows.push({
        tag: inst,
        category: meta.category,
        service: `${meta.desc} on ${eq.name}`,
        equipmentTag: eq.tag,
        subPackage: eq.subPackage,
        lineNumber: linkedStream?.lineNumber ?? 'Equipment Mounted',
        normalCondition: `${eq.operatingTemp_C}°C · ${eq.operatingPressure_bara} bara`,
        failAction: meta.failAction,
        ioType: meta.ioType,
        silRating: meta.silRating,
      });
    }
  }

  return rows.sort((a, b) => a.tag.localeCompare(b.tag));
}

/**
 * Generates live AACE Class 3 (-20%/+30% FEED) and AACE Class 2 (-15%/+20% Bottom-Up MTO) Cost Estimates + OPEX/LCOC.
 */
export function buildCostEstimate(model: SolvedPlantModel): CostEstimateSummary {
  const { equipment, streams, packages, kpis } = model.active;
  const nomKpi = model.allCases.NOMINAL.kpis;

  const pec_kUSD = equipment.reduce((sum, e) => sum + e.capex_kUSD, 0);
  const totalPipeLength_m = r(streams.reduce((sum, s) => sum + s.length_m, 0), 1);
  const totalElbows = streams.reduce((sum, s) => sum + s.elbowCount, 0);
  const totalSupports = streams.reduce((sum, s) => sum + s.supports.length, 0);
  const totalPlotArea_m2 = r(packages.reduce((sum, p) => sum + p.envelope3D.footprint_m2, 0), 0);
  const totalIOPoints = packages.reduce((sum, p) => sum + p.ioCount, 0);

  // Class 3 (Factored Lang/Hand Method) vs Class 2 (3D MTO Bottom-Up + Firm Vendor Quotes)
  const equip_c3 = Math.round(pec_kUSD);
  const equip_c2 = Math.round(pec_kUSD * 1.03); // vendor firm quote refinement (+3% packaging/FAT)

  // Piping: Class 3 uses 42% of PEC; Class 2 uses 3D-extracted alloy pipe length, elbows, flanges, valves, supports + labor!
  const piping_c3 = Math.round(pec_kUSD * 0.42);
  const pipeMto_kUSD = streams.reduce((sum, s) => {
    const ratePerM =
      s.pipeSpec.includes('900') ? 2.4 :
      s.pipeSpec.includes('LTCS') ? 1.85 :
      s.pipeSpec.includes('SS316') ? 1.45 : 0.85;
    const diaMult = Math.max(0.6, s.nominalSize_in / 8);
    const lineCost =
      s.length_m * ratePerM * diaMult +
      s.elbowCount * 0.65 * diaMult +
      s.supports.length * 1.15 +
      (s.controlValveTag ? 18 : 4);
    return sum + lineCost;
  }, 0);
  // Add installation & testing labor multiplier + headers/small bore allowance
  const piping_c2 = Math.round(pipeMto_kUSD * 4.8 + pec_kUSD * 0.14);

  // Civil, Foundations & Site Prep: Class 3 = 18% PEC; Class 2 = plot area & heavy vessel foundations
  const civil_c3 = Math.round(pec_kUSD * 0.18);
  const civil_c2 = Math.round(totalPlotArea_m2 * 0.95 + equipment.length * 48);

  // Structural Steel & Pipe Rack
  const steel_c3 = Math.round(pec_kUSD * 0.16);
  const steel_c2 = Math.round(totalSupports * 3.8 + equipment.filter((e) => e.kind === 'column').length * 240 + 480);

  // Electrical & Instrumentation (E&I / DCS / SIS)
  const ei_c3 = Math.round(pec_kUSD * 0.28);
  const ei_c2 = Math.round(totalIOPoints * 6.8 + nomKpi.totalPower_MW * 310 + 620);

  // Insulation, Painting & Fireproofing
  const insul_c3 = Math.round(pec_kUSD * 0.09);
  const insulatedPipeM = streams.filter((s) => s.insulation_mm > 0).reduce((a, s) => a + s.length_m, 0);
  const insul_c2 = Math.round(insulatedPipeM * 1.1 + equipment.filter((e) => e.insulation).length * 42 + 160);

  // Construction Labor & Rigging (Modular installation)
  const install_c3 = Math.round(pec_kUSD * 0.34);
  const install_c2 = Math.round(pec_kUSD * 0.31 + packages.length * 145);

  const lines: CostEstimateLine[] = [
    {
      wbs: '100',
      category: 'Purchased Process Equipment & Vendor Skids (PEC)',
      basis: `${equipment.length} tagged units across ${packages.length} modular packages`,
      class3_kUSD: equip_c3,
      class2_kUSD: equip_c2,
    },
    {
      wbs: '200',
      category: 'Process & Utility Piping (Materials + Fab + Erection)',
      basis: `3D MTO: ${totalPipeLength_m} m pipe, ${totalElbows} elbows, ${totalSupports} supports`,
      class3_kUSD: piping_c3,
      class2_kUSD: piping_c2,
    },
    {
      wbs: '300',
      category: 'Civil, Concrete Slabs & Heavy Equipment Foundations',
      basis: `${totalPlotArea_m2} m² plot footprint + column/compressor pedestals`,
      class3_kUSD: civil_c3,
      class2_kUSD: civil_c2,
    },
    {
      wbs: '400',
      category: 'Structural Steel, Pipe Rack & Service Platforms',
      basis: `Main E-W pipe rack + column access platforms + support steel`,
      class3_kUSD: steel_c3,
      class2_kUSD: steel_c2,
    },
    {
      wbs: '500',
      category: 'Electrical, Instrumentation, DCS & SIS',
      basis: `${totalIOPoints} I/O pts + ${nomKpi.totalPower_MW} MWe substation distribution`,
      class3_kUSD: ei_c3,
      class2_kUSD: ei_c2,
    },
    {
      wbs: '600',
      category: 'Thermal/Cryogenic Insulation, Coating & Fireproofing',
      basis: `${r(insulatedPipeM, 0)} m insulated pipe + hot/cryo vessel jackets`,
      class3_kUSD: insul_c3,
      class2_kUSD: insul_c2,
    },
    {
      wbs: '700',
      category: 'Modular Rigging, Heavy Lift & Commissioning Labor',
      basis: `${packages.length} vendor skid deliveries, hydrotest & loop checks`,
      class3_kUSD: install_c3,
      class2_kUSD: install_c2,
    },
  ];

  const directTotal_c3 = lines.reduce((s, l) => s + l.class3_kUSD, 0);
  const directTotal_c2 = lines.reduce((s, l) => s + l.class2_kUSD, 0);

  // EPCM, Construction Management, Freight, Insurance, Vendor Reps
  const indirectTotal_c3 = Math.round(directTotal_c3 * 0.24);
  const indirectTotal_c2 = Math.round(directTotal_c2 * 0.22);

  // Contingency: AACE Class 3 = 20%; AACE Class 2 = 10%
  const contingency_c3 = Math.round((directTotal_c3 + indirectTotal_c3) * 0.20);
  const contingency_c2 = Math.round((directTotal_c2 + indirectTotal_c2) * 0.10);

  const totalCapex_c3_MUSD = r((directTotal_c3 + indirectTotal_c3 + contingency_c3) / 1000, 2);
  const totalCapex_c2_MUSD = r((directTotal_c2 + indirectTotal_c2 + contingency_c2) / 1000, 2);

  // Annual OPEX & LCOC (8,000 operating hours/yr, CRF = 0.094 for 15 yr @ 7%)
  const opHours = 8000;
  const annualCO2_t = Math.max(1, nomKpi.co2Captured_tph * opHours);
  const elecCost_kUSD = Math.round(nomKpi.totalPower_MW * 1000 * opHours * 0.065 / 1000); // $65/MWh
  const steamFuel_kUSD = Math.round(nomKpi.lpSteamFlow_tph * opHours * 18 / 1000); // $18/t LP steam fuel
  const waterChem_kUSD = Math.round(
    (nomKpi.cwMakeup_m3h * opHours * 1.4 + nomKpi.co2Captured_tph * 0.0018 * opHours * 2400) / 1000
  );
  const maintLabor_kUSD = Math.round(totalCapex_c2_MUSD * 1000 * 0.032 + 1150); // 3.2% CAPEX maint + operators
  const annualOpex_kUSD = elecCost_kUSD + steamFuel_kUSD + waterChem_kUSD + maintLabor_kUSD;
  const annualOpex_MUSD = r(annualOpex_kUSD / 1000, 2);
  const annualizedCapex_kUSD = totalCapex_c2_MUSD * 1000 * 0.094;
  const lcoc_USD_per_tCO2 = r((annualOpex_kUSD + annualizedCapex_kUSD) * 1000 / annualCO2_t, 2);

  return {
    lines,
    directTotal_c3,
    directTotal_c2,
    indirectTotal_c3,
    indirectTotal_c2,
    contingency_c3,
    contingency_c2,
    totalCapex_c3_MUSD,
    totalCapex_c2_MUSD,
    c3Low_MUSD: r(totalCapex_c3_MUSD * 0.8, 2),
    c3High_MUSD: r(totalCapex_c3_MUSD * 1.3, 2),
    c2Low_MUSD: r(totalCapex_c2_MUSD * 0.85, 2),
    c2High_MUSD: r(totalCapex_c2_MUSD * 1.2, 2),
    annualOpex_MUSD,
    lcoc_USD_per_tCO2,
    opexBreakdown: [
      { item: 'LP Steam Generation Fuel', annual_kUSD: steamFuel_kUSD, perTonne_USD: r((steamFuel_kUSD * 1000) / annualCO2_t, 2), basis: `${nomKpi.lpSteamFlow_tph} t/h @ $18/t · 8,000 h/yr` },
      { item: 'Plant Electrical Power', annual_kUSD: elecCost_kUSD, perTonne_USD: r((elecCost_kUSD * 1000) / annualCO2_t, 2), basis: `${nomKpi.totalPower_MW} MWe @ $65/MWh · 8,000 h/yr` },
      { item: 'Solvent Make-Up, Cooling Water & Chemicals', annual_kUSD: waterChem_kUSD, perTonne_USD: r((waterChem_kUSD * 1000) / annualCO2_t, 2), basis: `MEA makeup + ${nomKpi.cwMakeup_m3h} m³/h CW makeup` },
      { item: 'Maintenance, Spares & Operations Labor', annual_kUSD: maintLabor_kUSD, perTonne_USD: r((maintLabor_kUSD * 1000) / annualCO2_t, 2), basis: `3.2% CAPEX/yr + 24/7 shift operators` },
    ],
    mtoSummary: {
      totalPipeLength_m,
      totalElbows,
      totalSupports,
      totalPlotArea_m2,
      totalIOPoints,
      equipmentCount: equipment.length,
    },
  };
}

/**
 * Generates dynamic Open Points driven directly by live 3D/HMB/Stress/Package findings.
 */
export function buildDefaultOpenPoints(model: SolvedPlantModel): OpenPointItem[] {
  const { kpis } = model.active;
  const isLiq = model.basis.co2ExportMode === 'LIQUEFACTION_MINUS28C';
  const items: OpenPointItem[] = [];

  if (kpis.hardClashCount > 0 || kpis.softClashCount > 0) {
    items.push({
      id: 'OP-01',
      discipline: 'Piping / CAD',
      priority: 'High',
      status: 'Open',
      title: `Resolve ${kpis.hardClashCount} Hard & ${kpis.softClashCount} Soft 3D Piping Clashes`,
      detail: '3D Clash Detection engine flagged pipe-to-pipe and clearance interferences. Use 3D CAD Auto-Fix or re-route rack elevations before IFA issue.',
      owner: 'Lead Piping Engineer',
      targetGate: 'IFA',
      autoTriggered: true,
    });
  }

  if (kpis.maxStressRatio > 1.0) {
    items.push({
      id: 'OP-02',
      discipline: 'Mechanical',
      priority: 'High',
      status: 'Open',
      title: `ASME B31.3 Thermal Stress Exceeds 100% (${Math.round(kpis.maxStressRatio * 100)}%)`,
      detail: `${kpis.overstressedLineCount} line(s) exceed allowable displacement stress range S_A. Insert 3D Thermal Expansion U-Loop or convert anchors to spring hangers.`,
      owner: 'Piping Stress Specialist',
      targetGate: 'IFA',
      autoTriggered: true,
    });
  }

  if (model.basis.heatPumpEnabled) {
    items.push({
      id: 'OP-03',
      discipline: 'Process',
      priority: 'Medium',
      status: 'In Review',
      title: 'Confirm Heat Pump HP-301 / Boiler BLR-201 Lead-Lag Steam Control Interface',
      detail: `HP-301 supplies ${model.basis.heatPumpShare_pct}% of Reboiler E-102 duty. Confirm dynamic turndown handover and steam desuperheating at 50% load.`,
      owner: 'Process Control Lead',
      targetGate: 'IFR',
      autoTriggered: true,
    });
  }

  items.push(
    {
      id: 'OP-04',
      discipline: 'Process',
      priority: 'High',
      status: 'Open',
      title: 'Flue Gas SOx / NOx / Particulate Trace Specification Confirmation',
      detail: 'Verify host flue gas SO₂ < 10 ppmv upstream of C-101 DCC to prevent irreversible amine heat-stable salt (HSS) accumulation.',
      owner: 'Host Site Interface Lead',
      targetGate: 'IFR',
    },
    {
      id: 'OP-05',
      discipline: 'Safety / HSE',
      priority: 'High',
      status: 'Open',
      title: isLiq
        ? 'NH₃ Refrigeration Chiller (E-605) Toxic Dispersion & Relief Study'
        : `Dense-Phase CO₂ (${model.basis.pipelineExportP_bara} bara) Blowdown & Cold Embrittlement Study`,
      detail: isLiq
        ? 'Complete toxic NH₃ leak dispersion modeling and gas detector placement around PKG 6 Liquefaction yard.'
        : 'Confirm Joule-Thomson depressurization temperatures (-78°C dry ice risk) and LTCS metallurgy downstream of ESDV-605.',
      owner: 'Process Safety / HSE Lead',
      targetGate: 'IFA',
    },
    {
      id: 'OP-06',
      discipline: 'Commercial',
      priority: 'Medium',
      status: 'In Review',
      title: 'Freeze Battery-Limit Tie-Point Coordinates (TP-01..TP-08) for Vendor RFQs',
      detail: 'Issue formal Tie-Point schedule with flange classes (150#/300#/900#) to Steam, Heat Pump, Cooling Tower, and CO₂ Compressor OEMs.',
      owner: 'Package Manager',
      targetGate: 'IFA',
    },
    {
      id: 'OP-07',
      discipline: 'Electrical / I&C',
      priority: 'Medium',
      status: 'Open',
      title: 'Confirm 11 kV Utility Grid Interconnection & Harmonic Filter Spec',
      detail: `Substation SWG-501 feeds ${model.allCases.TURNUP_120.kpis.totalPower_MW} MWe peak load including large VFD motors (K-601, HP-301, B-101).`,
      owner: 'Electrical Lead',
      targetGate: 'IFA',
    }
  );

  return items;
}

/**
 * Engineering Gaps & FEED / Class-2 Readiness Assessment.
 */
export function buildEngineeringGaps(model: SolvedPlantModel): GapItem[] {
  const clashClear = model.active.kpis.hardClashCount === 0;
  const stressClear = model.active.kpis.maxStressRatio <= 1.0;

  return [
    {
      id: 'GAP-01',
      area: 'Rigorous Electrolyte VLE & Rate-Based Column Simulation',
      currentState: 'Calibrated parametric HMB & NTU/Souders-Brown correlations live in browser.',
      targetForClass3: 'Validate against Aspen Plus eNRTL / IDAES rate-based absorber & stripper model.',
      targetForClass2: 'Vendor-guaranteed solvent degradation, nitrosamine wash & aerosol emissions curve.',
      readinessPct: 68,
      severity: 'High',
    },
    {
      id: 'GAP-02',
      area: '3D Piping Clash Closure & Certified Nozzle Stress (WRC-107 / CAESAR II)',
      currentState: clashClear && stressClear
        ? 'All hard clashes cleared and B31.3 screening stress ≤ 100% in browser.'
        : `${model.active.kpis.hardClashCount} hard clashes & max B31.3 ${Math.round(model.active.kpis.maxStressRatio * 100)}% active.`,
      targetForClass3: 'Zero hard clashes in critical lines (>6"); B31.3 screening passed.',
      targetForClass2: 'Full CAESAR II / FEA nozzle load sign-off with OEM certified compressor/pump allowables.',
      readinessPct: clashClear && stressClear ? 82 : 52,
      severity: clashClear && stressClear ? 'Low' : 'High',
    },
    {
      id: 'GAP-03',
      area: 'Geotechnical Soil Report, Seismic & Wind Load Structural Design',
      currentState: 'Generic concrete pads & pipe rack geometry assumed on flat grade.',
      targetForClass3: 'Preliminary soil bearing capacity & wind load sizing for tall Absorber C-102.',
      targetForClass2: 'PE-stamped piling/foundation drawings & dynamic compressor skid foundation.',
      readinessPct: 35,
      severity: 'High',
    },
    {
      id: 'GAP-04',
      area: 'Formal HAZOP, LOPA & SIL Verification (IEC 61511)',
      currentState: 'Preliminary HAZOP nodes, SIF matrix & API 520 PSV-103 sizing generated.',
      targetForClass3: 'Facilitated multi-discipline HAZOP workshop & preliminary SIL assignment.',
      targetForClass2: 'Completed LOPA, SRS (Safety Requirements Spec) & firewater hydraulic network.',
      readinessPct: 60,
      severity: 'Medium',
    },
    {
      id: 'GAP-05',
      area: 'Firm Sub-Package Vendor Proposals & Commercial Bid Tabulation',
      currentState: '6 modular sub-packages scoped with RFQ Markdown bundles & 8 Tie-Points.',
      targetForClass3: 'Budgetary OEM quotes for CO₂ Compressor, Heat Pump, Boiler & Cooling Tower.',
      targetForClass2: 'Firm binding vendor quotes (±5%) with GA drawings, weights & tie-point loads.',
      readinessPct: 55,
      severity: 'Medium',
    },
    {
      id: 'GAP-06',
      area: 'Exact B-Rep CAD & Commercial Simulator Round-Trip (STEP / DEXPI / Aspen)',
      currentState: 'Live AutoCAD R12 DXF, SVG, CSV & Plant Graph JSON exports operational.',
      targetForClass3: 'DEXPI 1.3 P&ID XML export & Aspen stream table validation bridge.',
      targetForClass2: 'Native OpenCASCADE STEP/IFC fabrication handover models for EPC detailers.',
      readinessPct: 65,
      severity: 'Low',
    },
  ];
}

/**
 * Compiles ALL 11 live engineering documents into one downloadable Master FEED/EPC Markdown Book!
 */
export function buildMasterDocumentationMarkdown(
  model: SolvedPlantModel,
  branch: EngineeringBranch,
  openPoints: OpenPointItem[]
): string {
  const { basis, active, allCases } = model;
  const kNom = allCases.NOMINAL.kpis;
  const k50 = allCases.TURNDOWN_50.kpis;
  const k120 = allCases.TURNUP_120.kpis;
  const isLiq = basis.co2ExportMode === 'LIQUEFACTION_MINUS28C';
  const inst = buildInstrumentIndex(model);
  const cost = buildCostEstimate(model);
  const gaps = buildEngineeringGaps(model);

  return [
    `# SuperChE Master Engineering Documentation Package`,
    `**Project**: Post-Combustion CO₂ Capture & CCUS Plant (${kNom.co2Captured_tpd} TPD Nominal)  `,
    `**Revision**: ${branch.revCode} (${branch.gate}) · **Branch**: \`${branch.name}\`  `,
    `**Export Configuration**: ${isLiq ? 'Ship/Truck Cryogenic Liquefaction (-28 °C / 15.5 bara)' : `Pipeline Dense-Phase Export (${basis.pipelineExportP_bara} bara / 38 °C)`}  `,
    `**Generated Live From**: SuperChE Single-Source-of-Truth Digital Plant Graph`,
    ``,
    `---`,
    `## 1. Design Basis Memorandum (DBM)`,
    `- **Nominal Flue Gas Feed**: ${basis.flueGasFlow_tph} t/h @ ${basis.flueGasTemp_C} °C, ${basis.flueGasCO2_wtPct} wt% CO₂`,
    `- **CO₂ Capture Target**: ${basis.captureTarget_pct}% (${kNom.co2Captured_tph} t/h = **${kNom.co2Captured_tpd} TPD** nominal; ${k50.co2Captured_tpd} TPD @ 50% turndown; ${k120.co2Captured_tpd} TPD @ 120% turn-up)`,
    `- **Solvent System**: ${basis.amineConc_wtPct} wt% aqueous MEA (Lean loading ${basis.leanLoading}, Rich loading ${basis.richLoading} mol CO₂/mol MEA)`,
    `- **Thermal Integration**: Specific Reboiler Duty ${kNom.specificReboilerDuty_GJpt} GJ/tCO₂; Heat Pump HP-301 ${basis.heatPumpEnabled ? `ENABLED (${basis.heatPumpShare_pct}% reboiler share, COP ${basis.heatPumpCOP})` : 'BYPASSED (100% LP Steam)'}`,
    `- **Cooling Water Basis**: Supply ${basis.cwSupplyTemp_C} °C / Return ${basis.cwSupplyTemp_C + basis.cwDeltaT_C} °C (ΔT = ${basis.cwDeltaT_C} K)`,
    `- **Design Margin**: +${basis.designMargin_pct}% over 120% hydraulic/thermal peak`,
    `- **Governing Codes**: ASME Sec. VIII Div. 1, ASME B31.3, API 520/521/526, API 610/617, ISA-5.1, IEC 61511`,
    ``,
    `## 2. Process Description`,
    `Flue gas (${basis.flueGasFlow_tph} t/h at ${basis.flueGasTemp_C} °C) is boosted by **B-101** and quenched to 40 °C in Direct Contact Cooler **C-101**. Cooled gas rises counter-currently through CO₂ Absorber **C-102** (Ø${active.equipment.find(e=>e.id==='C-102')?.geometry.diameter_m}m × ${active.equipment.find(e=>e.id==='C-102')?.geometry.height_m}m), where ${basis.captureTarget_pct}% of CO₂ is chemically absorbed into lean MEA solvent. Rich amine is pumped by **P-101** through Lean/Rich Cross-Exchanger **E-101** (${basis.crossApproachDT_C} °C approach) into Stripper **C-103** (${basis.stripperPressure_bara} bara). Kettle Reboiler **E-102** supplies ${kNom.reboilerDuty_MW} MWth using LP Steam from **BLR-201** (${kNom.lpSteamFlow_tph} t/h)${basis.heatPumpEnabled ? ` supplemented by Industrial Heat Pump **HP-301** (${kNom.heatPumpDuty_MW} MWth)` : ''}. Wet CO₂ exits Reflux Drum **V-101** at Tie-Point **TP-08** into **PKG 6 (CO₂ Conditioning)**, where **K-601** compresses and **D-601** dehydrates CO₂ to <25 ppmv H₂O before ${isLiq ? `cryogenic liquefaction at -28 °C in **E-605** and 48h bullet storage in **V-602A/B**` : `dense-phase pumping to ${basis.pipelineExportP_bara} bara in **P-601** and fiscal metering in **MS-602**`}.`,
    ``,
    `## 3. Master Equipment List (${active.equipment.length} Units)`,
    `| Tag | Equipment | Package | Vendor | Material | Design P/T | Duty/Power | Governing Case | Est. PEC ($k) |`,
    `| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | ---: |`,
    ...active.equipment.map((e) => `| **${e.tag}** | ${e.name} | ${e.subPackage} | ${active.packages.find(p=>p.id===e.subPackage)?.selectedVendor ?? ''} | ${e.material} | ${e.designPressure_bara}b / ${e.designTemp_C}°C | ${e.duty_MW > 0 ? e.duty_MW + ' MWth' : e.power_kW + ' kWe'} | ${CASE_MAP[e.governingCase].code} | ${e.capex_kUSD} |`),
    ``,
    `## 4. Instrument & Control Valves Index (${inst.length} Tagged Devices)`,
    `| Tag | Category | Equipment | Line # | Normal Process | Fail Action | I/O | SIL |`,
    `| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |`,
    ...inst.map((i) => `| **${i.tag}** | ${i.category} | ${i.equipmentTag} | \`${i.lineNumber}\` | ${i.normalCondition} | ${i.failAction} | ${i.ioType} | ${i.silRating} |`),
    ``,
    `## 5. Process Control Narrative`,
    `- **Load & L/G Ratio Control**: Flue gas rate (**FT-101**) feeds forward to Rich/Lean Amine flow controllers (**FCV-103**, **VFD-109**) maintaining optimal L/G ratio across 50%–120% load.`,
    `- **Turndown Anti-Cavitation**: Below 58% nominal amine rate, **FCV-101/103** opens minimum-flow spillback to **C-102** sump.`,
    `- **Stripper Pressure & Heat Split**: **PT-105** cascades to **PCV-105**; Stripper bottom temperature **TT-105** modulates LP steam (**TCV-106**) while **HP-301** runs base-loaded on waste heat recovery.`,
    `- **CO₂ Compression Protection**: **ASV-601** provides <1.5s anti-surge protection on **K-601**; **ESDV-605/606** isolates export on trip.`,
    ``,
    `## 6. Utilities Consumption Balance (50% / 100% / 120%)`,
    `| Utility | 50% Turndown | 100% Nominal | 120% Turn-Up | Design Rating |`,
    `| :--- | ---: | ---: | ---: | :--- |`,
    `| LP Steam (3.5 bara) | ${k50.lpSteamFlow_tph} t/h | ${kNom.lpSteamFlow_tph} t/h | ${k120.lpSteamFlow_tph} t/h | Boiler BLR-201 (+${basis.designMargin_pct}%) |`,
    `| Electrical Power | ${k50.totalPower_MW} MWe | ${kNom.totalPower_MW} MWe | ${k120.totalPower_MW} MWe | Substation SWG-501 (${active.equipment.find(e=>e.id==='SWG-501')?.parameters['Rated Transformer']}) |`,
    `| Cooling Water Circ. | ${k50.cwCirculation_m3h} m³/h | ${kNom.cwCirculation_m3h} m³/h | ${k120.cwCirculation_m3h} m³/h | Cooling Tower CT-401 (${active.equipment.find(e=>e.id==='CT-401')?.geometry.cells} cells) |`,
    `| CW Make-Up Water | ${k50.cwMakeup_m3h} m³/h | ${kNom.cwMakeup_m3h} m³/h | ${k120.cwMakeup_m3h} m³/h | Evap + Blowdown (COC=4) |`,
    ``,
    `## 7. Process Safety, Relief Sizing & HAZOP`,
    `- **Governing Relief Case**: Blocked Stripper Outlet (${allCases.SAFETY_BLOCKED_OUTLET.kpis.psvReliefLoad_tph} t/h) vs CW Failure (${allCases.SAFETY_CW_FAILURE.kpis.psvReliefLoad_tph} t/h) vs Compressor Trip (${allCases.SAFETY_COMP_TRIP.kpis.psvReliefLoad_tph} t/h) vs API 521 Fire (${allCases.SAFETY_FIRE.kpis.psvReliefLoad_tph} t/h) → **PSV-103 API 526 Orifice "${kNom.psvOrificeLetter}"**.`,
    `- **SIS Interlocks**: PAH-105 trips BLR-201 fuel & HP-301; PAL-402 (CW Loss) trips K-601 & cuts reboiler heat input to 20% standby.`,
    ``,
    `## 8. Cost Estimation — AACE Class 3 vs Class 2`,
    `| WBS | Cost Category | AACE Class 3 (FEED, $k) | AACE Class 2 (MTO, $k) |`,
    `| :--- | :--- | ---: | ---: |`,
    ...cost.lines.map((l) => `| ${l.wbs} | ${l.category} | $${l.class3_kUSD.toLocaleString()} | $${l.class2_kUSD.toLocaleString()} |`),
    `| — | **Direct Field Costs** | **$${cost.directTotal_c3.toLocaleString()}** | **$${cost.directTotal_c2.toLocaleString()}** |`,
    `| — | Indirects (EPCM, CM, Freight) | $${cost.indirectTotal_c3.toLocaleString()} | $${cost.indirectTotal_c2.toLocaleString()} |`,
    `| — | Contingency (20% C3 / 10% C2) | $${cost.contingency_c3.toLocaleString()} | $${cost.contingency_c2.toLocaleString()} |`,
    `| **TOTAL** | **Total Installed Cost (TIC)** | **$${cost.totalCapex_c3_MUSD}M ($${cost.c3Low_MUSD}M–$${cost.c3High_MUSD}M)** | **$${cost.totalCapex_c2_MUSD}M ($${cost.c2Low_MUSD}M–$${cost.c2High_MUSD}M)** |`,
    ``,
    `**Annual OPEX**: $${cost.annualOpex_MUSD}M/yr · **Levelized Cost of Capture (LCOC)**: **$${cost.lcoc_USD_per_tCO2}/tCO₂**`,
    ``,
    `## 9. Open Points Register (${openPoints.length} Items)`,
    ...openPoints.map((o) => `- **[${o.id} | ${o.priority} | ${o.status} | Gate: ${o.targetGate}]** (${o.discipline}) ${o.title} — ${o.detail}`),
    ``,
    `## 10. Engineering Gaps Register`,
    ...gaps.map((g) => `- **[${g.id} | ${g.readinessPct}% Ready]** ${g.area}: ${g.currentState} → *Class 2 Target*: ${g.targetForClass2}`),
    ``,
    `## 11. Operations SOPs`,
    `- **SOP-01 Cold Start-Up**: Establish CW (**CT-401/P-401**), fill amine loop from **TK-501**, circulate cold via **P-101/P-102**, warm **C-103** with **BLR-201** at 2 °C/min, introduce flue gas via **B-101**, bring **HP-301** online, start **K-601** on anti-surge recycle, align export.`,
    `- **SOP-02 Normal Operation**: Maintain C-102 inlet at 40 °C, lean amine return at 40 °C, Stripper at ${basis.stripperPressure_bara} bara, outlet CO₂ H₂O <25 ppmv.`,
    `- **SOP-03 Turndown (50%) / Turn-Up (120%)**: Ramp flue gas ≤3%/min; verify **P-101** min-flow recycle opens below 58% and **K-601** IGV/anti-surge tracks smoothly.`,
    `- **SOP-04 Planned Shutdown**: Unload **K-601** & isolate **ESDV**, ramp down **HP-301** & **BLR-201**, keep amine circulating until **C-103** cools <60 °C, maintain N₂ blanket on **TK-501**.`,
    `- **SOP-05 Emergency Shutdown (ESD)**: On CW loss (**PAL-402**) or overpressure (**PAH-105**), trip **BLR-201/HP-301/K-601**, bypass flue gas upstream of **B-101**, verify **PSV-103** reseats cleanly.`,
  ].join('\n');
}
