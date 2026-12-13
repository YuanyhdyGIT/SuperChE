import { getCaseDef } from './plantRegistry';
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

export interface LiteratureRef {
  refId: string;
  citation: string;
  parametersBacked: string;
  defaultValuesSummary: string;
}

export function buildDesignBasisReferences(model: SolvedPlantModel): LiteratureRef[] {
  if (model.plantId === 'DAC_TSA') {
    return [
      {
        refId: 'Ref-1',
        citation: 'U.S. DOE / NETL (2022), "Direct Air Capture Case Studies: Sorbent System", DOE/NETL-2021/2865 (Updated 2022).',
        parametersBacked: 'Solid-amine TVSA contactor array, desorption temperature/vacuum, thermal/electric duty & Class 3 CAPEX basis',
        defaultValuesSummary: 'Ambient air 450 ppmv CO₂ (15 °C, 75% RH), 95 °C / 0.20 bara TVSA, 8.0 GJth/tCO₂ regen duty, 450 kWhe/tCO₂, 150 bara CO₂ export',
      },
      {
        refId: 'Ref-2',
        citation: 'Sabatino, F., Grimm, A., Gallucci, F., van Sint Annaland, M., Kramer, G. J., & Gazzani, M. (2021), "A comparative energy and costs assessment and optimization for direct air capture technologies", Joule 5(8), 2047–2076.',
        parametersBacked: 'Solid-sorbent working capacity, TVSA cycle duration, Toth isotherm & LDF adsorption kinetics, ΔH_ads',
        defaultValuesSummary: 'Solid-amine working capacity 1.20 mol/kg, 60 min cycle, ΔH_ads = -70 kJ/mol, 60% design capture efficiency',
      },
      {
        refId: 'Ref-3',
        citation: 'Beuttler, C., Charles, L., & Wurzbacher, J. (2019), "The Role of Direct Air Capture in Mitigation of Anthropogenic Greenhouse Gas Emissions", Frontiers in Climate 1, 10.',
        parametersBacked: 'Modular Climeworks-style air contactor sizing, low-ΔP axial fans (180 Pa) & atmospheric co-product water harvest',
        defaultValuesSummary: '~500 tCO₂/yr per collector module, ~2.18 t H₂O harvested per tCO₂ @ 15 °C / 75% RH (higher humid-air water co-adsorption)',
      },
      {
        refId: 'Ref-4',
        citation: 'Deutz, S., & Bardow, A. (2021), "Life-cycle assessment of an industrial direct air capture process based on temperature–vacuum swing adsorption", Nature Energy 6, 203–213.',
        parametersBacked: 'Cradle-to-grave DAC LCA, sorbent replacement rate, renewable electricity CI requirement (>85% net removal)',
        defaultValuesSummary: 'Sorbent degradation ~1.8 kg/tCO₂ (~22 kgCO₂e/tCO₂), >85% net removal with renewable PPA (<50 gCO₂e/kWh)',
      },
      {
        refId: 'Ref-5',
        citation: 'Fasihi, M., Efimova, O., & Breyer, C. (2019), "Techno-economic assessment of CO₂ direct air capture plants", J. Cleaner Production 224, 957–980; & U.S. IRA Section 45Q ($180/tCO₂ DAC storage).',
        parametersBacked: 'High-temperature heat pump electrification (COP 2.8), LCOD benchmark & 45Q DAC storage incentive',
        defaultValuesSummary: 'LCOD $250–$450/tCO₂ (100 TPD FOAK→NOAK), US IRA 45Q DAC storage credit = $180/tCO₂',
      },
    ];
  }

  if (model.plantId === 'BIOGAS_SAF') {
    return [
      {
        refId: 'Ref-1',
        citation: 'ASTM International (2024), ASTM D7566-24: Standard Specification for Aviation Turbine Fuel Containing Synthesized Hydrocarbons — Annex A1 (FT-SPK).',
        parametersBacked: 'SAF Jet-A1 product density, freeze point, and 50% blend specification',
        defaultValuesSummary: 'Density 0.76 kg/L, Freeze Pt ≤ -47 °C, 14-day batch certification holdup (TK-401)',
      },
      {
        refId: 'Ref-2',
        citation: 'Marchese, M., Giglio, E., Santarelli, M., & Lanzini, A. (2020), "Energy performance of Power-to-Liquid applications integrating biogas upgrading, RWGS, electrolysis and Fischer-Tropsch synthesis", Energy Conversion and Management: X, 6, 100041.',
        parametersBacked: 'Raw biogas CH₄/CO₂ ratio, deep H₂S/siloxane polishing, Green H₂ carbon utilization boost',
        defaultValuesSummary: '60% CH₄ / 40% CO₂ feed, H₂S < 0.1 ppmv, Siloxanes < 0.01 mg/m³, Carbon Eff. 39% → 52% w/ H₂',
      },
      {
        refId: 'Ref-3',
        citation: 'Dry, M. E. (2002), "The Fischer-Tropsch process: 1950–2000", Catalysis Today 71(3–4), 227–241; and de Klerk, A. (2011), Fischer-Tropsch Refining, Wiley-VCH.',
        parametersBacked: 'Cobalt LTFT operating window, H₂/CO ratio, CO conversion, hydrocracking/isomerization slate',
        defaultValuesSummary: 'FT 225 °C / 22 bara, H₂/CO = 2.05, 78% CO conv., 20 bara boiling-water steam; HCU 350 °C / 45 bara (72% SAF cut)',
      },
      {
        refId: 'Ref-4',
        citation: 'Rostrup-Nielsen, J. R., & Christiansen, L. J. (2011), Concepts in Syngas Manufacture, Imperial College Press.',
        parametersBacked: 'Catalytic Dry/Steam Autothermal Reforming temperature, pressure & syngas WHB quench',
        defaultValuesSummary: 'Reformer 880 °C / 24.5 bara, 42 bara HP Steam WHB rapid quench to 260 °C (metal dusting control)',
      },
      {
        refId: 'Ref-5',
        citation: 'NREL / U.S. DOE (2023), Sustainable Aviation Fuel State-of-Industry Report; IRENA (2022), Green Hydrogen Cost Reduction; API STD 520/521 & ASME B31.3.',
        parametersBacked: 'PEM electrolyzer efficiency, overall LHV yield, MESP benchmark & +15% mechanical design margin',
        defaultValuesSummary: 'PEM 52 kWh/kg H₂, 49–52% LHV thermal efficiency, MESP $4.50–$6.00/gal, 50%–120% load envelope (+15% margin)',
      },
    ];
  }

  return [
    {
      refId: 'Ref-1',
      citation: 'U.S. DOE / NETL (2023), Cost and Performance Baseline for Fossil Energy Plants, Vol. 1 (DOE/NETL-2023/4320).',
      parametersBacked: '90% capture target, 30 wt% MEA solvent baseline, DCC quench temp & 150 bara dense-phase CO₂ pipeline spec',
      defaultValuesSummary: '90% capture, 40 °C absorber inlet, 150 bara / 38 °C export, < 30 ppmv H₂O dehydration spec',
    },
    {
      refId: 'Ref-2',
      citation: 'Rochelle, G. T. (2009), "Amine Scrubbing for CO₂ Capture", Science 325(5948), 1652–1654.',
      parametersBacked: 'MEA lean/rich cyclic CO₂ loading, stripper operating pressure & specific reboiler thermal duty',
      defaultValuesSummary: '30 wt% MEA, α_lean = 0.22, α_rich = 0.48 mol CO₂/mol MEA, Stripper 1.9 bara / 120 °C, SRD 3.20 GJ/tCO₂',
    },
    {
      refId: 'Ref-3',
      citation: 'IEAGHG (2020), Ship Transport of CO₂ (Report 2020-02); Al Baroudi, H. et al. (2021), Applied Energy 287, 116510.',
      parametersBacked: 'Medium-pressure ship/truck CO₂ liquefaction conditions & cryogenic bullet storage buffer',
      defaultValuesSummary: 'Liquefaction -28 °C / 15.5 bara (ρ = 1,067 kg/m³), 48-hour refrigerated LTCS bullet holdup (V-602A/B)',
    },
    {
      refId: 'Ref-4',
      citation: 'Karimi, M., Hillestad, M., & Svendsen, H. F. (2011), "Capital costs and energy considerations of different alternative stripper configurations for post-combustion CO₂ capture", Chem. Eng. Res. Des. 89(8), 1229–1236.',
      parametersBacked: 'Lean/rich plate cross-exchanger approach ΔT & industrial heat pump / MVR steam upgrading',
      defaultValuesSummary: 'Cross-HX ΔT = 10 °C (U = 1,850 W/m²·K), Heat Pump COP = 3.2 supplying 35% of reboiler duty',
    },
    {
      refId: 'Ref-5',
      citation: 'API STD 520/521/526, ASME BPVC Sec. VIII Div. 1, ASME B31.3, & GPSA Engineering Data Book (14th Ed.).',
      parametersBacked: 'Turndown/turn-up envelope, mechanical design margins, cooling water range & relief orifice sizing',
      defaultValuesSummary: '50% turndown / 120% turn-up + 15% design margin, CW 28 → 38 °C (ΔT = 10 K), 3.5 bara LP steam',
    },
  ];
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
      const isSafPsv = model.plantId === 'BIOGAS_SAF';
      const isDacPsv = model.plantId === 'DAC_TSA';
      rows.push({
        tag: eq.tag,
        category: 'Safety Valve',
        service: isDacPsv
          ? `CO₂ Compression & Export Overpressure Protection — API 526 Orifice "${model.active.kpis.psvOrificeLetter}"`
          : isSafPsv
          ? `FT Reactor Overpressure Protection — API 526 Orifice "${model.active.kpis.psvOrificeLetter}"`
          : `Stripper Overpressure Protection — API 526 Orifice "${model.active.kpis.psvOrificeLetter}"`,
        equipmentTag: isDacPsv ? 'K-401' : isSafPsv ? 'R-301' : 'C-103',
        subPackage: eq.subPackage,
        lineNumber: linkedStream?.lineNumber ?? (isDacPsv ? '300-RV-6"-SS316L-600' : '100-RV-10"-SS316L-300'),
        normalCondition: `Set ${eq.designPressure_bara} bara · Max ${model.allCases.SAFETY_BLOCKED_OUTLET.kpis.psvReliefLoad_tph} t/h`,
        failAction: 'Spring Lift @ 100% MAWP',
        ioType: isDacPsv ? 'Mech + ZS-401' : isSafPsv ? 'Mech + ZSO-301' : 'Mech + ZSO-103',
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

  // Annual OPEX & Unit Economics (LCOC $/tCO2 for Amine-CO2CCS | LCOD $/tCO2 for DAC-TSA | MESP $/gal for Biogas-SAF)
  const opHours = 8000;
  const isSaf = model.plantId === 'BIOGAS_SAF';
  const isDac = model.plantId === 'DAC_TSA';
  const annualizedCapex_kUSD = totalCapex_c2_MUSD * 1000 * 0.094;

  let annualOpex_kUSD = 0;
  let lcoc_USD_per_tCO2 = 0;
  let opexBreakdown: { item: string; annual_kUSD: number; perTonne_USD: number; basis: string }[] = [];

  if (isDac) {
    const annualCO2_t = Math.max(1, nomKpi.co2Captured_tph * opHours);
    const elecCost_kUSD = Math.round((nomKpi.totalPower_MW * 1000 * opHours * 0.045) / 1000);
    const auxSteam_kUSD = Math.round((nomKpi.lpSteamFlow_tph * opHours * 14) / 1000);
    const sorbentCost_kUSD = Math.round((annualCO2_t * 38.0) / 1000);
    const maintLabor_kUSD = Math.round(totalCapex_c2_MUSD * 1000 * 0.04 + 650);
    annualOpex_kUSD = elecCost_kUSD + auxSteam_kUSD + sorbentCost_kUSD + maintLabor_kUSD;
    lcoc_USD_per_tCO2 = r(((annualOpex_kUSD + annualizedCapex_kUSD) * 1000) / annualCO2_t, 2);
    opexBreakdown = [
      { item: 'Renewable Electricity (Fans, Vacuum, HP-301 & CO₂ Train)', annual_kUSD: elecCost_kUSD, perTonne_USD: r((elecCost_kUSD * 1000) / annualCO2_t, 2), basis: `${nomKpi.totalPower_MW} MWe @ $45/MWh PPA · 8,000 h/yr` },
      { item: 'Solid-Amine Sorbent Replacement (3-yr Bed Life)', annual_kUSD: sorbentCost_kUSD, perTonne_USD: r((sorbentCost_kUSD * 1000) / annualCO2_t, 2), basis: `1.8 kg solid amine/tCO₂ (~$38/tCO₂, NETL 2022)` },
      { item: 'Aux Trim Boiler Steam (BLR-301)', annual_kUSD: auxSteam_kUSD, perTonne_USD: r((auxSteam_kUSD * 1000) / annualCO2_t, 2), basis: `${nomKpi.lpSteamFlow_tph} t/h trim steam @ $14/t (net of HP-301)` },
      { item: 'Modular Contactor Maintenance, Spares & Operations Labor', annual_kUSD: maintLabor_kUSD, perTonne_USD: r((maintLabor_kUSD * 1000) / annualCO2_t, 2), basis: `4.0% CAPEX/yr + automated TVSA shift supervision` },
    ];
  } else if (isSaf) {
    // Biogas feedstock ($5.5/MMBtu ~ $0.19/Nm3 CH4) + Green Electricity ($55/MWh) + Catalyst/Water + Maint/Labor
    const annualSafGal = Math.max(1, (nomKpi.co2Captured_tph * 1315.8 * opHours) / 3.78541);
    const biogasFeed_kUSD = Math.round(((model.basis.biogasFlow_Nm3h ?? 10000) * ((model.basis.biogasCH4_volPct ?? 60) / 100) * opHours * 0.19) / 1000);
    const greenElec_kUSD = Math.round((nomKpi.totalPower_MW * 1000 * opHours * 0.055) / 1000);
    const catChem_kUSD = Math.round((nomKpi.cwMakeup_m3h * opHours * 1.4 + nomKpi.co2Captured_tph * opHours * 42) / 1000);
    const maintLabor_kUSD = Math.round(totalCapex_c2_MUSD * 1000 * 0.035 + 1450);
    annualOpex_kUSD = biogasFeed_kUSD + greenElec_kUSD + catChem_kUSD + maintLabor_kUSD;
    // Store MESP ($/gal SAF) in lcoc_USD_per_tCO2 field (displayed with plant-aware unit!)
    lcoc_USD_per_tCO2 = r(((annualOpex_kUSD + annualizedCapex_kUSD) * 1000) / annualSafGal, 2);
    opexBreakdown = [
      { item: 'Raw Biogas Feedstock', annual_kUSD: biogasFeed_kUSD, perTonne_USD: r((biogasFeed_kUSD * 1000) / annualSafGal, 2), basis: `${(model.basis.biogasFlow_Nm3h ?? 10000).toLocaleString()} Nm³/h @ $0.19/Nm³ CH₄ · 8,000 h/yr` },
      { item: 'Net Renewable Electricity (incl. PEM H₂)', annual_kUSD: greenElec_kUSD, perTonne_USD: r((greenElec_kUSD * 1000) / annualSafGal, 2), basis: `${nomKpi.totalPower_MW} MWe net @ $55/MWh (after STG credit)` },
      { item: 'FT Cobalt & Hydrocracker Catalysts / Water', annual_kUSD: catChem_kUSD, perTonne_USD: r((catChem_kUSD * 1000) / annualSafGal, 2), basis: `Catalyst replacement + ${nomKpi.cwMakeup_m3h} m³/h CW makeup` },
      { item: 'Maintenance, Spares & 24/7 Operations Labor', annual_kUSD: maintLabor_kUSD, perTonne_USD: r((maintLabor_kUSD * 1000) / annualSafGal, 2), basis: `3.5% CAPEX/yr + refinery shift crew` },
    ];
  } else {
    const annualCO2_t = Math.max(1, nomKpi.co2Captured_tph * opHours);
    const elecCost_kUSD = Math.round((nomKpi.totalPower_MW * 1000 * opHours * 0.065) / 1000);
    const steamFuel_kUSD = Math.round((nomKpi.lpSteamFlow_tph * opHours * 18) / 1000);
    const waterChem_kUSD = Math.round(
      (nomKpi.cwMakeup_m3h * opHours * 1.4 + nomKpi.co2Captured_tph * 0.0018 * opHours * 2400) / 1000
    );
    const maintLabor_kUSD = Math.round(totalCapex_c2_MUSD * 1000 * 0.032 + 1150);
    annualOpex_kUSD = elecCost_kUSD + steamFuel_kUSD + waterChem_kUSD + maintLabor_kUSD;
    lcoc_USD_per_tCO2 = r(((annualOpex_kUSD + annualizedCapex_kUSD) * 1000) / annualCO2_t, 2);
    opexBreakdown = [
      { item: 'LP Steam Generation Fuel', annual_kUSD: steamFuel_kUSD, perTonne_USD: r((steamFuel_kUSD * 1000) / annualCO2_t, 2), basis: `${nomKpi.lpSteamFlow_tph} t/h @ $18/t · 8,000 h/yr` },
      { item: 'Plant Electrical Power', annual_kUSD: elecCost_kUSD, perTonne_USD: r((elecCost_kUSD * 1000) / annualCO2_t, 2), basis: `${nomKpi.totalPower_MW} MWe @ $65/MWh · 8,000 h/yr` },
      { item: 'Solvent Make-Up, Cooling Water & Chemicals', annual_kUSD: waterChem_kUSD, perTonne_USD: r((waterChem_kUSD * 1000) / annualCO2_t, 2), basis: `MEA makeup + ${nomKpi.cwMakeup_m3h} m³/h CW makeup` },
      { item: 'Maintenance, Spares & Operations Labor', annual_kUSD: maintLabor_kUSD, perTonne_USD: r((maintLabor_kUSD * 1000) / annualCO2_t, 2), basis: `3.2% CAPEX/yr + 24/7 shift operators` },
    ];
  }
  const annualOpex_MUSD = r(annualOpex_kUSD / 1000, 2);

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
    opexBreakdown,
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

  if (model.plantId === 'DAC_TSA') {
    if (model.basis.dacHeatPumpEnabled) {
      items.push({
        id: 'OP-03',
        discipline: 'Process',
        priority: 'Medium',
        status: 'In Review',
        title: 'Confirm High-Temp Heat Pump HP-301 / TES TK-301 Cyclic Desorption Handover',
        detail: `HP-301 supplies 90% of ${model.allCases.NOMINAL.kpis.reboilerDuty_MW} MWth TVSA desorption heat (${model.basis.dacThermalEnergy_GJpt ?? 8.0} GJ/tCO₂). Verify TES buffer sizing across 60-min staggered contactor cycling.`,
        owner: 'Thermal Integration Lead',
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
        title: 'Confirm Site Ambient Air Particulate (PM2.5), SOx/NOx & Seasonal Humidity Envelope',
        detail: `Design basis uses ${model.basis.ambientCO2_ppm ?? 450} ppmv CO₂, ${model.basis.ambientTemp_C ?? 15} °C, ${model.basis.ambientRH_pct ?? 75}% RH ambient air. Verify local dust/acid gas levels upstream of F-101 to protect solid-amine sorbent 3-year life.`,
        owner: 'DAC Process Lead',
        targetGate: 'IFR',
      },
      {
        id: 'OP-05',
        discipline: 'Safety / HSE',
        priority: 'High',
        status: 'Open',
        title: isLiq
          ? 'Solid-Amine Oxidation (O₂ Ingress @ 95 °C) & -28 °C Liquid CO₂ Embrittlement Study'
          : `Solid-Amine Oxidation N₂ Purge (V-601) & ${model.basis.pipelineExportP_bara} bara Dense-Phase CO₂ Blowdown Study`,
        detail: 'Confirm SIL-2 interlock timing for TAHH-103 (>115 °C) and AT-103 (>0.5% O₂) triggering N₂ purge XV-601, plus Joule-Thomson cold-embrittlement MDMT (-56 °C) downstream of K-401/V-402.',
        owner: 'Process Safety / HSE Lead',
        targetGate: 'IFA',
      },
      {
        id: 'OP-06',
        discipline: 'Commercial',
        priority: 'Medium',
        status: 'In Review',
        title: 'Freeze Battery-Limit Tie-Points (TP-01..TP-08) for TVSA, Vacuum & Heat Pump RFQs',
        detail: 'Issue Tie-Point schedule (150#/300#/900# flanges) across Solid-Amine Contactor Array, Dry Screw Vacuum Skid (0.20 bara), Heat Pump HP-301, and CO₂ Export Train.',
        owner: 'Package Manager',
        targetGate: 'IFA',
      },
      {
        id: 'OP-07',
        discipline: 'Electrical / I&C',
        priority: 'Medium',
        status: 'Open',
        title: 'Confirm Low-Carbon Renewable PPA (<50 gCO₂e/kWh) & SWG-601 Switchgear Tie-In',
        detail: `Substation SWG-601 feeds ${model.allCases.TURNUP_120.kpis.totalPower_MW} MWe peak load; verify renewable PPA carbon intensity to preserve >85% LCA net removal for IRA 45Q ($180/t) & Frontier/Puro CDR certification.`,
        owner: 'Electrical & Sustainability Lead',
        targetGate: 'IFA',
      }
    );
    return items;
  }

  if (model.plantId === 'BIOGAS_SAF') {
    items.push(
      {
        id: 'OP-03',
        discipline: 'Process',
        priority: 'High',
        status: 'Open',
        title: 'Confirm Raw Biogas Siloxane & H₂S Peak Composition Upstream of V-101',
        detail: 'Cobalt FT catalyst in R-301 tolerates < 0.1 ppmv total sulfur and < 0.01 mg/m³ siloxanes. Confirm biogas feedstock analysis.',
        owner: 'Feedstock Interface Lead',
        targetGate: 'IFR',
      },
      {
        id: 'OP-04',
        discipline: 'Safety / HSE',
        priority: 'High',
        status: 'Open',
        title: 'Hazardous Area Classification (ATEX Zone 1/2) for Syngas, H₂ & Jet-A1 Zones',
        detail: 'Verify blast/dispersion distances around Reformer R-201, PEM Electrolyzer EL-601, FT Reactor R-301, and SAF Storage TK-401.',
        owner: 'Process Safety Lead',
        targetGate: 'IFA',
      },
      {
        id: 'OP-05',
        discipline: 'Commercial',
        priority: 'Medium',
        status: 'In Review',
        title: 'ASTM D7566 Annex A1 FT-SPK Batch Certification & Blending Terminal Interface',
        detail: 'Confirm Jet-A1 50% blend logistics, freeze-point spec (-47 °C), and 14-day certification tankage TK-401.',
        owner: 'Offtake & Quality Lead',
        targetGate: 'IFA',
      }
    );
    return items;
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

  if (model.plantId === 'DAC_TSA') {
    return [
      {
        id: 'GAP-01',
        area: 'Dynamic Cyclic TVSA Solid-Amine Breakthrough & Toth Isotherm Validation',
        currentState: `Calibrated parametric TVSA HMB (${model.basis.ambientCO2_ppm ?? 450} ppmv, ${model.basis.ambientTemp_C ?? 15} °C, ${model.basis.ambientRH_pct ?? 75}% RH, ${model.basis.dacCaptureFrac_pct ?? 60}% capture, ${model.basis.dacThermalEnergy_GJpt ?? 8.0} GJ/tCO₂) live in browser.`,
        targetForClass3: 'Validate cyclic adsorption/desorption & water co-adsorption against pilot monolith breakthrough curves.',
        targetForClass2: 'Vendor-guaranteed solid-amine working capacity (1.20 mol/kg), ΔP (≤180 Pa), and 3-year oxidative stability warranty.',
        readinessPct: 70,
        severity: 'High',
      },
      {
        id: 'GAP-02',
        area: '3D Piping Clash Closure & Vacuum / Dense-Phase CO₂ Stress (ASME B31.3)',
        currentState: clashClear && stressClear
          ? 'All hard clashes cleared and B31.3 screening stress ≤ 100% in browser.'
          : `${model.active.kpis.hardClashCount} hard clashes & max B31.3 ${Math.round(model.active.kpis.maxStressRatio * 100)}% active.`,
        targetForClass3: 'Zero hard clashes; vacuum manifold (0.20 bara) buckling & 900# CO₂ stress screening passed.',
        targetForClass2: 'Full CAESAR II nozzle load sign-off with vacuum pump VP-201 & CO₂ compressor K-401 OEM allowables.',
        readinessPct: clashClear && stressClear ? 84 : 55,
        severity: clashClear && stressClear ? 'Low' : 'High',
      },
      {
        id: 'GAP-03',
        area: 'Modular Contactor Array Geotechnical, Wind-Load & Air Recirculation CFD',
        currentState: 'Modular 3-bank TVSA footprint laid out on flat grade with axial fan array B-101.',
        targetForClass3: 'Site CFD study to prevent CO₂-depleted exhaust recirculation back into F-101 air intakes.',
        targetForClass2: 'PE-stamped modular foundations, seismic anchoring & compressor pedestal drawings.',
        readinessPct: 45,
        severity: 'High',
      },
      {
        id: 'GAP-04',
        area: 'Formal HAZOP, LOPA & SIL Verification (IEC 61511)',
        currentState: 'DAC-specific 7×7 C&E SIL matrix (TAHH-103, AT-103 O₂ N₂ purge, PSV-401) generated.',
        targetForClass3: 'Facilitated HAZOP covering vacuum O₂ ingress, sorbent hot-spots, and dense-phase CO₂ release.',
        targetForClass2: 'Completed LOPA, SRS (Safety Requirements Spec) & certified PSV-401 relief datasheets.',
        readinessPct: 64,
        severity: 'Medium',
      },
      {
        id: 'GAP-05',
        area: 'Binding Sub-Package Vendor Proposals & Commercial Bid Tabulation',
        currentState: '6 modular DAC sub-packages scoped with RFQ Markdown bundles & 8 Battery-Limit Tie-Points.',
        targetForClass3: 'Budgetary OEM quotes for Solid-Amine Contactors, Dry Screw Vacuum Pumps, High-Temp Heat Pump & CO₂ Train.',
        targetForClass2: 'Firm binding vendor quotes (±5%) with GA drawings, weights & tie-point loads.',
        readinessPct: 58,
        severity: 'Medium',
      },
      {
        id: 'GAP-06',
        area: 'MRV Certification, Class VI Storage Tie-In & Simulator Handover',
        currentState: 'Live 13-sheet Excel, 4-component ambient-air DWSIM .dwxmz, Aspen HYSYS .hsc, ISOGEN .PCF & DXF operational.',
        targetForClass3: 'ISO 14064 / Puro.earth / Frontier MRV metering protocol on custody meter FT-402.',
        targetForClass2: 'Signed Class VI sequestration pipeline/transport agreement & certified IFC fabrication handover.',
        readinessPct: 72,
        severity: 'Low',
      },
    ];
  }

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
  const refs = buildDesignBasisReferences(model);

  return [
    `# SuperChE Master Engineering Documentation Package — ${model.plantCode}`,
    `**Project**: ${model.plantTitle}  `,
    `**Revision**: ${branch.revCode} (${branch.gate}) · **Branch**: \`${branch.name}\`  `,
    `**Feedstock**: ${model.feedLabel} · **Product**: ${model.productLabel}  `,
    `**Generated Live From**: SuperChE Single-Source-of-Truth Digital Plant Graph`,
    ``,
    `---`,
    `## 1. Design Basis Memorandum (DBM)`,
    ...(model.plantId === 'DAC_TSA'
      ? [
          `- **Ambient Air Feedstock**: ${model.feedLabel} (0.0687 wt% CO₂, 0.787 wt% H₂O, 76.04 wt% N₂, 23.10 wt% O₂ @ 450 ppmv / 15 °C / 75% RH)`,
          `- **DAC CO₂ Removal Target**: ${basis.dacTarget_tpd ?? 100} TPD nominal (${kNom.co2Captured_tph} t/h) @ **${basis.dacCaptureFrac_pct ?? 60}%** design capture efficiency`,
          `- **Solid Sorbent System**: Amine-functionalized porous monolith (Working capacity ${basis.sorbentWorkingCap_molkg ?? 1.2} mol CO₂/kg, ${basis.sorbentCycle_min ?? 60}-min 3-bank TVSA cycle)`,
          `- **TVSA Regeneration & Heat Integration**: ${basis.desorptionTemp_C ?? 95} °C / ${basis.desorptionVac_bara ?? 0.2} bara · Specific Regen Duty **${basis.dacThermalEnergy_GJpt ?? 8.0} GJ/tCO₂** (${kNom.reboilerDuty_MW} MWth); Heat Pump HP-301 ${basis.dacHeatPumpEnabled ? 'ON (90% heat @ COP 2.8)' : 'OFF (Waste Heat / Trim Boiler)'}`,
          `- **CO₂ Export & Co-Product Water**: ${isLiq ? 'Ship/Truck Liquefaction (-28 °C / 15.5 bara)' : `Dense-Phase Pipeline (${basis.pipelineExportP_bara} bara / 38 °C)`} · Co-Product H₂O Harvest: ${kNom.primaryProductValue}`,
        ]
      : model.plantId === 'BIOGAS_SAF'
      ? [
          `- **Raw Biogas Feed**: ${(basis.biogasFlow_Nm3h ?? 10000).toLocaleString()} Nm³/h (${basis.biogasCH4_volPct ?? 60} vol% CH₄)`,
          `- **SAF Output**: ${kNom.primaryProductValue ?? `${kNom.co2Captured_tpd} TPD`} (ASTM D7566 Annex A1 FT-SPK)`,
          `- **Reformer / FT Conditions**: ATR Reformer ${basis.reformerTemp_C ?? 880} °C · Cobalt FT ${basis.ftPressure_bara ?? 22} bara (${basis.ftCOConversion_pct ?? 78}% CO conv.)`,
          `- **Green H₂ e-SAF Boost**: ${basis.greenH2BoostEnabled ? `ENABLED (${basis.greenH2Boost_MW ?? 18} MWe PEM Electrolyzer)` : 'BYPASSED (Standalone Biogas-Only)'}`,
          `- **Product Slate**: ${(basis.safProductMode ?? 'MAX_SAF') === 'MAX_SAF' ? 'Max SAF (72% Jet-A1 / 16% RD / 12% Naphtha)' : 'Balanced (52% SAF / 36% RD / 12% Naphtha)'}`,
        ]
      : [
          `- **Nominal Flue Gas Feed**: ${basis.flueGasFlow_tph} t/h @ ${basis.flueGasTemp_C} °C, ${basis.flueGasCO2_wtPct} wt% CO₂`,
          `- **CO₂ Capture Target**: ${basis.captureTarget_pct}% (${kNom.co2Captured_tph} t/h = **${kNom.co2Captured_tpd} TPD** nominal)`,
          `- **Solvent System**: ${basis.amineConc_wtPct} wt% aqueous MEA (Lean ${basis.leanLoading}, Rich ${basis.richLoading})`,
          `- **Thermal Integration**: SRD ${kNom.specificReboilerDuty_GJpt} GJ/tCO₂; Heat Pump ${basis.heatPumpEnabled ? `ON (${basis.heatPumpShare_pct}%, COP ${basis.heatPumpCOP})` : 'OFF'}`,
          `- **CO₂ Export**: ${isLiq ? 'Ship/Truck Liquefaction (-28 °C / 15.5 bara)' : `Pipeline Dense-Phase (${basis.pipelineExportP_bara} bara / 38 °C)`}`,
        ]),
    ``,
    `### Literature References for Default Process Parameters`,
    ...refs.map((rItem) => `- **[${rItem.refId}]** ${rItem.citation}  \n  *Default Basis*: ${rItem.defaultValuesSummary}`),
    ``,
    `## 2. Process Description`,
    model.plantId === 'DAC_TSA'
      ? `Ambient air (${model.feedLabel}) passes through intake prefilters **F-101** and ultra-low-ΔP axial fans **B-101** into a 3-bank cycling solid-amine TVSA contactor array (**A-101** Adsorption, **A-102** Desorption, **A-103** Cooling/Heat Recovery) capturing **${basis.dacCaptureFrac_pct ?? 60}%** of inlet CO₂ (**${kNom.co2Captured_tpd} TPD**). During desorption, **A-102** is sealed, evacuated to **${basis.desorptionVac_bara ?? 0.2} bara** by Dry Screw Vacuum Pumps **VP-201**, and heated to **${basis.desorptionTemp_C ?? 95} °C** (${kNom.reboilerDuty_MW} MWth, **${basis.dacThermalEnergy_GJpt ?? 8.0} GJ/tCO₂**) via Thermal Manifold **E-301** supplied by High-Temp Heat Pump **HP-301**, TES Tank **TK-301**, and Auxiliary Trim Boiler **BLR-301**. Desorbed wet CO₂ condenses co-adsorbed atmospheric water in **E-201** and **V-201** (harvesting distilled-grade water into **TK-601**), passes through **VP-201** and Aftercooler **E-202**, and enters **K-401**, 3A Mol-Sieve Dryer **D-401** (<30 ppmv H₂O), and ${isLiq ? `-28 °C liquefaction (**E-405**) & bullets (**V-402**)` : `Dense-Phase Export Pump **P-401** (${basis.pipelineExportP_bara} bara) & Surge/Custody Skid **V-402**`}. Nitrogen Skid **V-601** protects hot solid-amine beds against O₂ oxidation.`
      : model.plantId === 'BIOGAS_SAF'
      ? `Raw biogas (${model.feedLabel}) is boosted by **B-101**, purified of H₂S (<0.1 ppmv) and siloxanes in **V-101**, conditioned in **C-101**, and compressed to 26 bara by **K-101**. Catalytic Dry/Steam Reformer **R-201** (${basis.reformerTemp_C ?? 880} °C) converts biogas${basis.greenH2BoostEnabled ? ` plus green H₂/O₂ from **EL-601** (${basis.greenH2Boost_MW} MWe)` : ''} into H₂/CO=2.05 syngas. Waste Heat Boiler **E-201** generates 42 bara HP steam. Cobalt FT Reactor **R-301** converts syngas into syncrude/wax while generating 20 bara MP steam, driving Steam Turbine **ST-501**. Hydrocracker **R-401** and Fractionator **C-401** upgrade FT wax into drop-in ASTM D7566 Jet-A1 SAF stored in **TK-401**.`
      : `Flue gas (${basis.flueGasFlow_tph} t/h at ${basis.flueGasTemp_C} °C) is boosted by **B-101**, quenched in **C-101**, and scrubbed in CO₂ Absorber **C-102** (${basis.captureTarget_pct}% capture, **${kNom.co2Captured_tpd} TPD**). Rich amine passes through **P-101** and Cross-HX **E-101** into Stripper **C-103** (${basis.stripperPressure_bara} bara). Reboiler **E-102** (${kNom.reboilerDuty_MW} MWth) uses LP steam from **BLR-201**${basis.heatPumpEnabled ? ` and Heat Pump **HP-301**` : ''}. Wet CO₂ enters **PKG 6** (**K-601**, **D-601**) for ${isLiq ? `-28 °C liquefaction in **E-605** & bullets **V-602A/B**` : `${basis.pipelineExportP_bara} bara pipeline export via **P-601**`}.`,
    ``,
    `## 3. Master Equipment List (${active.equipment.length} Units)`,
    `| Tag | Equipment | Package | Vendor | Material | Design P/T | Duty/Power | Governing Case | Est. PEC ($k) |`,
    `| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | ---: |`,
    ...active.equipment.map((e) => `| **${e.tag}** | ${e.name} | ${e.subPackage} | ${active.packages.find(p=>p.id===e.subPackage)?.selectedVendor ?? ''} | ${e.material} | ${e.designPressure_bara}b / ${e.designTemp_C}°C | ${e.duty_MW > 0 ? e.duty_MW + ' MWth' : e.power_kW + ' kWe'} | ${getCaseDef(model, e.governingCase).code} | ${e.capex_kUSD} |`),
    ``,
    `## 4. Instrument & Control Valves Index (${inst.length} Tagged Devices)`,
    `| Tag | Category | Equipment | Line # | Normal Process | Fail Action | I/O | SIL |`,
    `| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |`,
    ...inst.map((i) => `| **${i.tag}** | ${i.category} | ${i.equipmentTag} | \`${i.lineNumber}\` | ${i.normalCondition} | ${i.failAction} | ${i.ioType} | ${i.silRating} |`),
    ``,
    `## 5. Process Control Narrative`,
    model.plantId === 'DAC_TSA'
      ? `- **3-Bank TVSA Sequencing & Air Fan Control**: DCS PLC orchestrates staggered Adsorption (**A-101**), Vacuum Desorption (**A-102**), and Cooling (**A-103**) across a ${basis.sorbentCycle_min ?? 60}-min cycle; **B-101** VFDs modulate air flow for **${basis.dacCaptureFrac_pct ?? 60}%** capture via **AT-101/AT-102**.\n- **Sorbent Oxidation Guard (SIL-2)**: **TAHH-103** (>115 °C) or **AT-103** (>0.5% O₂ during hot desorption) immediately isolates heating manifold **TCV-301** and opens **XV-601** for N₂ inert purge from **V-601**.\n- **Vacuum, Heat Pump & CO₂ Export**: **PIC-202** holds **${basis.desorptionVac_bara ?? 0.2} bara** on **VP-201**; **HP-301** charges TES **TK-301** (lead) with **BLR-301** trim; **AT-401** trips **ESDV-402** if CO₂ moisture >30 ppmv H₂O.`
      : model.plantId === 'BIOGAS_SAF'
      ? `- **Biogas Feed & H₂/CO Ratio**: FT-101 & AT-201 maintain syngas H₂/CO = 2.05 across 50%–120% load.\n- **FT Reactor Isothermal Control**: TCV-301 modulates 20 bara boiling-water steam drum pressure to hold Cobalt FT bed at 225 °C.\n- **Hydrocracker & Fractionator**: FCV-401 proportions PSA H₂ into R-401; C-401 cut-point control guarantees ASTM D7566 flash/freeze specs.`
      : `- **Load & L/G Ratio Control**: FT-101 feeds forward to FCV-103 / VFD-109.\n- **Turndown Protection**: Below 58% flow, P-101 min-flow spillback opens.\n- **Stripper & CO₂ Train**: PT-105 → PCV-105, TT-105 → TCV-106 + HP-301, ASV-601 anti-surge.`,
    ``,
    `## 6. Utilities Consumption Balance (50% / 100% / 120%)`,
    `| Utility | 50% Turndown | 100% Nominal | 120% Turn-Up |`,
    `| :--- | ---: | ---: | ---: |`,
    `| ${model.plantId === 'BIOGAS_SAF' ? 'Steam Recovery Gen' : model.plantId === 'DAC_TSA' ? 'Aux Trim Steam (BLR-301)' : 'LP Steam Demand'} | ${k50.lpSteamFlow_tph} t/h | ${kNom.lpSteamFlow_tph} t/h | ${k120.lpSteamFlow_tph} t/h |`,
    `| Net Electrical Power | ${k50.totalPower_MW} MWe | ${kNom.totalPower_MW} MWe | ${k120.totalPower_MW} MWe |`,
    `| Cooling Water Circ. | ${k50.cwCirculation_m3h} m³/h | ${kNom.cwCirculation_m3h} m³/h | ${k120.cwCirculation_m3h} m³/h |`,
    `| CW Make-Up Water | ${k50.cwMakeup_m3h} m³/h | ${kNom.cwMakeup_m3h} m³/h | ${k120.cwMakeup_m3h} m³/h |`,
    ``,
    `## 7. Process Safety, Relief Sizing & HAZOP`,
    `- **Governing Relief Valve**: ${model.plantId === 'BIOGAS_SAF' ? 'PSV-301 on FT Reactor R-301' : model.plantId === 'DAC_TSA' ? 'PSV-401 on CO₂ Compression Train K-401 (plus SIL-2 Sorbent Oxidation N₂ Purge V-601)' : 'PSV-103 on Stripper C-103'} → **API 526 Orifice "${kNom.psvOrificeLetter}"** (Peak ${allCases.SAFETY_BLOCKED_OUTLET.kpis.psvReliefLoad_tph} t/h).`,
    ``,
    `## 8. Cost Estimation — AACE Class 3 vs Class 2`,
    `| WBS | Cost Category | AACE Class 3 (FEED, $k) | AACE Class 2 (MTO, $k) |`,
    `| :--- | :--- | ---: | ---: |`,
    ...cost.lines.map((l) => `| ${l.wbs} | ${l.category} | $${l.class3_kUSD.toLocaleString()} | $${l.class2_kUSD.toLocaleString()} |`),
    `| **TOTAL** | **Total Installed Cost (TIC)** | **$${cost.totalCapex_c3_MUSD}M ($${cost.c3Low_MUSD}M–$${cost.c3High_MUSD}M)** | **$${cost.totalCapex_c2_MUSD}M ($${cost.c2Low_MUSD}M–$${cost.c2High_MUSD}M)** |`,
    ``,
    `**Annual OPEX**: $${cost.annualOpex_MUSD}M/yr · **${model.plantId === 'BIOGAS_SAF' ? 'Minimum SAF Selling Price (MESP)' : model.plantId === 'DAC_TSA' ? 'Levelized Cost of DAC (LCOD)' : 'Levelized Cost of Capture (LCOC)'}**: **$${cost.lcoc_USD_per_tCO2}${model.plantId === 'BIOGAS_SAF' ? '/gal SAF' : '/tCO₂'}**`,
    ``,
    `## 9. Open Points Register (${openPoints.length} Items)`,
    ...openPoints.map((o) => `- **[${o.id} | ${o.priority} | ${o.status} | Gate: ${o.targetGate}]** (${o.discipline}) ${o.title} — ${o.detail}`),
    ``,
    `## 10. Engineering Gaps Register`,
    ...gaps.map((g) => `- **[${g.id} | ${g.readinessPct}% Ready]** ${g.area}: ${g.currentState} → *Class 2 Target*: ${g.targetForClass2}`),
    ``,
    `## 11. Operations SOPs`,
    model.plantId === 'DAC_TSA'
      ? `- **SOP-01 Cold Start-Up**: Verify **SWG-601**, N₂ Guard **V-601** (8.5 bara), and Cooling Water **CT-501/P-501**; charge TES **TK-301** to 105 °C via **HP-301/BLR-301**; start axial air fans **B-101** across Adsorption Bank **A-101**; pull vacuum to **${basis.desorptionVac_bara ?? 0.2} bara** on **VP-201**; align **K-401/D-401** and open CO₂ export **V-402**.\n- **SOP-02 Normal Steady-State Cycling**: Hold ${basis.sorbentCycle_min ?? 60}-min staggered TVSA cycle, ${basis.desorptionTemp_C ?? 95} °C desorption (<115 °C oxidation limit), <30 ppmv H₂O at **D-401**, and route distilled atmospheric water from **V-201** to **TK-601**.\n- **SOP-03 Renewable Curtailment (50%) / Humid Summer (120%)**: Shed modular contactor banks cleanly during 50% wind/solar curtailment; monitor **E-201** condensate load and **VP-201** capacity during high-RH summer peaks.\n- **SOP-04 Planned Shutdown**: Finish active desorption cycle, cool solid-amine beds to <45 °C under vacuum/N₂ blanket before opening air dampers, unload **K-401**, close **ESDV-402**.\n- **SOP-05 Emergency ESD**: On vacuum loss/O₂ ingress (**AT-103** >0.5% O₂) or bed high temp (**TAHH-103** >115 °C), immediately cut **HP-301/BLR-301**, inject N₂ purge via **XV-601** from **V-601**, trip **K-401**, and verify **PSV-401** integrity.`
      : model.plantId === 'BIOGAS_SAF'
      ? `- **SOP-01 Cold Start-Up**: Establish CW (**CT-501/P-501**), purge **R-201/R-301** with N₂, heat Reformer **R-201** to 880 °C, align biogas via **B-101/V-101/K-101**, initiate FT boiling-water steam drum on **R-301**, start **ST-501**, bring **R-401/C-401** on spec.\n- **SOP-02 Normal Operation**: Hold H₂/CO=2.05, FT bed 225 °C, sulfur <0.1 ppmv, SAF freeze point <-47 °C.\n- **SOP-03 Turndown (50%) / Turn-Up (120%)**: Ramp biogas ≤2%/min; maintain **K-101** anti-surge and **R-301** cooling stability.\n- **SOP-04 Shutdown**: Isolate biogas feed, steam-purge **R-201**, flush hot wax lines from **V-301/P-301**.\n- **SOP-05 Emergency ESD**: On FT runaway (**PAH-301**) or CW loss (**PAL-503**), trip **K-101/EL-601**, isolate syngas feed, relieve via **PSV-301** to flare.`
      : `- **SOP-01 Cold Start-Up**: Establish CW, fill MEA loop, warm **C-103**, start **B-101**, align **HP-301** & **K-601**.\n- **SOP-02 Normal Operation**: Hold 40 °C absorber/lean temp, ${basis.stripperPressure_bara} bara stripper, <25 ppmv H₂O export.\n- **SOP-03 Turndown (50%) / Turn-Up (120%)**: Ramp ≤3%/min; verify **P-101** min-flow & **K-601** anti-surge.\n- **SOP-04 Shutdown**: Unload **K-601**, ramp down **HP-301/BLR-201**, circulate amine until <60 °C.\n- **SOP-05 Emergency ESD**: Trip **BLR-201/HP-301/K-601**, verify **PSV-103** reseats cleanly.`,
  ].join('\n');
}
