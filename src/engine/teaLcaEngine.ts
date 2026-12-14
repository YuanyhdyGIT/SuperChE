/**
 * SuperChE Techno-Economic Analysis (TEA) & Life Cycle Assessment (LCA) Engine
 * Supports BOTH:
 *   1. Amine-CO2CCS -> LCOC ($/tCO2 captured & avoided), Net Capture Efficiency, 45Q NPV/IRR
 *   2. Biogas-SAF   -> MFSP / LCOF ($/gal & $/L Jet-A1 SAF), CORSIA/GREET Well-to-Wake CI (gCO2e/MJ)
 *
 * Methodology References:
 *   - NETL (2022) Cost & Performance Baseline for Fossil Energy Plants Rev. 4a (Q1 2022)
 *   - IEA (2023) CCUS in Clean Energy Transitions — Levelized Cost of Capture
 *   - NREL / DOE BETO (2023) Sustainable Aviation Fuel TEA (FT-SPK & e-SAF MFSP)
 *   - ICAO CORSIA (2024) & Argonne GREET 2023 Well-to-Wake Aviation Fuel LCA (89.0 gCO2e/MJ fossil baseline)
 *   - US IRA Sections 45Q ($85/tCO2 storage) & 45Z Clean Fuel Production Credit
 */

import { SolvedPlantModel } from './types';

export interface TeaLcaBasis {
  // Financial Basis
  discountRate_pct: number;       // WACC / real discount rate (%)
  projectLifetime_yr: number;     // Economic operating lifetime (years)
  capacityFactor_pct: number;     // Plant availability / capacity factor (%)
  fixedOmPctCapex: number;        // Annual Fixed O&M (% of TIC/yr)
  taxRate_pct: number;            // Corporate income tax rate (%)

  // Utility & Feedstock Prices
  electricityPrice_USD_MWh: number;
  naturalGasPrice_USD_MMBtu: number;
  biogasPrice_USD_MMBtu: number;
  waterChemPrice_USD_1000m3: number;

  // CO2CCS Revenue & Policy
  credit45Q_USD_tCO2: number;            // 45Q / Carbon credit ($/tCO2)
  co2TransportStorage_USD_tCO2: number;  // Optional T&S fee ($/tCO2)

  // Biogas-SAF Product Prices & Policy
  safMarketPrice_USD_gal: number;        // Reference Jet-A1 SAF selling price ($/gal)
  safCredit45Z_USD_gal: number;          // IRA 45Z + LCFS / RIN credit ($/gal)
  dieselPrice_USD_gal: number;           // Renewable Diesel co-product price ($/gal)
  naphthaPrice_USD_gal: number;          // Bio-Naphtha co-product price ($/gal)

  // Nano-Cu Synthesis Prices (US 9,378,861 B2)
  nanoCuSellingPrice_USD_kg?: number;    // Target Cu NP ink/powder market price ($/kg; ref $350/kg vs $1,000,000/kg Ag/Au)
  nabh4Price_USD_kg?: number;            // Anhydrous NaBH4 bulk reducing agent price ($/kg)
  cucl2Price_USD_kg?: number;            // CuCl2·2H2O precursor price ($/kg)

  // LCA Emission Factors
  gridCI_gCO2e_kWh: number;              // Electricity carbon intensity (gCO2e/kWh)
  boilerFuelCI_gCO2e_MJ: number;         // Steam boiler fuel CI (gCO2e/MJ LHV, NG = 56.1)
  biogasFeedstockCI_gCO2e_MJ: number;    // Biogas feedstock upstream CI (gCO2e/MJ; Dairy RNG = -120, Landfill = +12)
  embodiedCapexCI_kgCO2e_kUSD: number;   // Steel/concrete embodied carbon (kgCO2e per $1k TIC)
}

export const DEFAULT_TEA_LCA_BASIS_CO2: TeaLcaBasis = {
  discountRate_pct: 8.0,
  projectLifetime_yr: 20,
  capacityFactor_pct: 90.0,
  fixedOmPctCapex: 4.0,
  taxRate_pct: 21.0,
  electricityPrice_USD_MWh: 65,
  naturalGasPrice_USD_MMBtu: 4.5,
  biogasPrice_USD_MMBtu: 7.0,
  waterChemPrice_USD_1000m3: 35,
  credit45Q_USD_tCO2: 85,
  co2TransportStorage_USD_tCO2: 12,
  safMarketPrice_USD_gal: 6.5,
  safCredit45Z_USD_gal: 1.5,
  dieselPrice_USD_gal: 3.6,
  naphthaPrice_USD_gal: 2.5,
  gridCI_gCO2e_kWh: 350,
  boilerFuelCI_gCO2e_MJ: 56.1,
  biogasFeedstockCI_gCO2e_MJ: 12.0,
  embodiedCapexCI_kgCO2e_kUSD: 180,
};

export const DEFAULT_TEA_LCA_BASIS_SAF: TeaLcaBasis = {
  ...DEFAULT_TEA_LCA_BASIS_CO2,
  electricityPrice_USD_MWh: 45, // Renewable wind/solar PPA for Green H2 e-SAF
  gridCI_gCO2e_kWh: 25,         // Low-carbon renewable PPA required for CORSIA/45Z compliance
  biogasFeedstockCI_gCO2e_MJ: 10.0,
  safCredit45Z_USD_gal: 1.5,
};

export const DEFAULT_TEA_LCA_BASIS_DAC: TeaLcaBasis = {
  ...DEFAULT_TEA_LCA_BASIS_CO2,
  electricityPrice_USD_MWh: 45,   // Renewable wind/solar/geothermal PPA for net-negative DAC
  gridCI_gCO2e_kWh: 20,           // Low-carbon renewable power (essential for >85% net removal!)
  credit45Q_USD_tCO2: 180,        // US IRA Section 45Q DAC Geological Storage ($180/tCO2)
  co2TransportStorage_USD_tCO2: 15,
  fixedOmPctCapex: 4.0,
};

export const DEFAULT_TEA_LCA_BASIS_NANOCU: TeaLcaBasis = {
  ...DEFAULT_TEA_LCA_BASIS_CO2,
  discountRate_pct: 8.0,
  projectLifetime_yr: 15,         // Fine-chemical / electronic materials plant economic life
  capacityFactor_pct: 90.0,
  fixedOmPctCapex: 5.0,           // Higher QA/QC, ATEX & cleanroom labor
  electricityPrice_USD_MWh: 75,
  gridCI_gCO2e_kWh: 220,
  nanoCuSellingPrice_USD_kg: 350, // $0.35/g vs $1,000/g Ag/Au nano-ink benchmark (US 9,378,861 B2 Col. 5)
  nabh4Price_USD_kg: 48,          // Industrial bulk anhydrous NaBH4 ($48/kg)
  cucl2Price_USD_kg: 6.5,         // Industrial CuCl2·2H2O ($6.50/kg)
};

export interface CostComponentItem {
  id: string;
  label: string;
  annual_MUSD: number;
  unitCost: number; // $/tCO2 or $/gal
  color: string;
  isCredit?: boolean;
}

export interface LcaComponentItem {
  id: string;
  label: string;
  value: number;      // kgCO2e/tCO2 (CO2 plant) or gCO2e/MJ (SAF plant)
  annual_ktCO2e: number;
  color: string;
}

export interface SensitivityBar {
  parameter: string;
  lowLabel: string;
  highLabel: string;
  lowMetric: number;
  highMetric: number;
  baseMetric: number;
  swing: number;
}

export interface CashFlowPoint {
  year: number;
  cashFlow_MUSD: number;
  cumCashFlow_MUSD: number;
  cumDiscounted_MUSD: number;
}

export interface TeaLcaResult {
  plantId: 'AMINE_CO2CCS' | 'BIOGAS_SAF' | 'DAC_TSA' | 'NANO_CU';
  plantCode: string;

  // Headline TEA Metrics
  primaryMetricLabel: string;          // "Levelized Cost of Capture (LCOC)" or "Minimum SAF Selling Price (MFSP)"
  primaryMetricUnit: string;           // "$/tCO₂" or "$/gal"
  primaryMetricGross: number;          // Gross $/tCO2 captured OR Gross $/gal SAF (at WACC)
  primaryMetricNet: number;            // Net $/tCO2 (after 45Q) OR Net $/gal (after 45Z/LCFS)
  mspAt10PctIRR_Gross: number;         // Exact after-tax Minimum Selling Price @ 10% IRR (unsubsidized)
  mspAt10PctIRR_Net: number;           // Exact after-tax Minimum Selling Price @ 10% IRR (net of 45Q/45Z credits)
  npvAt10Pct_MUSD: number;             // Project NPV evaluated at 10% discount rate ($M)
  secondaryMetricLabel: string;        // "Cost of CO₂ Avoided" or "SAF Cost per Liter"
  secondaryMetricValue: string;        // e.g. "$94.2 /tCO₂ avoided" or "$1.42 /L ($1,778/t)"

  // Full-Chain / Reference Economics
  effectiveCapex_MUSD: number;         // Scale-adjusted TIC ($M)
  annualizedCapex_MUSD: number;
  annualFixedOpex_MUSD: number;
  annualVarOpex_MUSD: number;
  annualCreditsRevenue_MUSD: number;
  annualGrossRevenue_MUSD: number;
  annualNetOperatingCF_MUSD: number;
  crf: number;
  operatingHours_yr: number;

  // Annual Production / Capture
  annualPrimaryOutput: number;         // tCO2/yr (CO2 plant) OR gal SAF/yr (SAF plant)
  annualPrimaryOutputLabel: string;
  annualCoProductText: string;

  // Profitability
  npv_MUSD: number;
  irr_pct: number | null;
  simplePayback_yr: number | null;
  discountedPayback_yr: number | null;

  // Breakdowns
  costBreakdown: CostComponentItem[];

  // Headline LCA Metrics
  lcaMetricLabel: string;              // "Net Carbon Intensity" or "Well-to-Wake CI (CORSIA)"
  lcaMetricUnit: string;               // "kgCO₂e/tCO₂" or "gCO₂e/MJ"
  lcaMetricValue: number;
  lcaBaselineValue: number;            // 1000 kg/tCO2 or 89.0 gCO2e/MJ fossil jet
  ghgReduction_pct: number;            // Net capture efficiency (%) OR GHG reduction vs Fossil Jet (%)
  annualNetAbatement_ktCO2e: number;   // Net ktCO2e/yr avoided
  abatementCost_USD_tCO2e: number;     // $/tCO2e avoided
  complianceBadge: string;
  compliancePass: boolean;
  lcaBreakdown: LcaComponentItem[];

  // Sensitivity Tornado & Cash Flow Curve
  sensitivity: SensitivityBar[];
  cashFlows: CashFlowPoint[];
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

function computeCRF(ratePct: number, years: number): number {
  const r = Math.max(0.001, ratePct / 100);
  const n = Math.max(1, years);
  const p = Math.pow(1 + r, n);
  return (r * p) / (p - 1);
}

/**
 * Exact after-tax Minimum Selling Price (MSP) required to achieve a target IRR (e.g. 10.0%)
 * over project lifetime N with straight-line depreciation and corporate tax rate.
 * Satisfies NPV(targetIRR) = 0 exactly.
 */
function computeMspAtTargetIRR(
  capexM: number,
  annualNetOpexM: number,
  annualOutputUnits: number,
  years: number,
  taxRatePct: number,
  targetIrrPct = 10.0
): number {
  const crfTarget = computeCRF(targetIrrPct, years);
  const reqAnnualAfterTaxCF_M = capexM * crfTarget;
  const deprM = capexM / Math.max(1, years);
  const tax = Math.max(0, Math.min(0.6, taxRatePct / 100));
  const reqEbitdaM = (reqAnnualAfterTaxCF_M - deprM * tax) / Math.max(0.1, 1 - tax);
  const reqAnnualRevM = annualNetOpexM + reqEbitdaM;
  return (reqAnnualRevM * 1e6) / Math.max(1e-6, annualOutputUnits);
}

function computeNpvAtRate(capexM: number, annualCF_M: number, years: number, ratePct: number): number {
  const r = Math.max(0.001, ratePct / 100);
  let npv = -capexM;
  for (let yr = 1; yr <= years; yr++) {
    npv += annualCF_M / Math.pow(1 + r, yr);
  }
  return r2(npv);
}

function computeIRR(capexM: number, annualCF: number, years: number): number | null {
  if (capexM <= 0 || annualCF <= 0) return null;
  if (annualCF * years <= capexM) return null;
  let lo = -0.2;
  let hi = 2.0;
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    let npv = -capexM;
    for (let yr = 1; yr <= years; yr++) {
      npv += annualCF / Math.pow(1 + mid, yr);
    }
    if (npv > 0) lo = mid;
    else hi = mid;
  }
  return r1(((lo + hi) / 2) * 100);
}

function evaluateCore(model: SolvedPlantModel, tea: TeaLcaBasis): Omit<TeaLcaResult, 'sensitivity'> {
  const isSaf = model.plantId === 'BIOGAS_SAF';
  const isDac = model.plantId === 'DAC_TSA';
  const isNanoCu = model.plantId === 'NANO_CU';
  const nom = model.allCases.NOMINAL;
  const kpis = nom.kpis;
  const basis = model.basis;

  const hoursYr = 8760 * (Math.max(10, Math.min(100, tea.capacityFactor_pct)) / 100);
  const crf = computeCRF(tea.discountRate_pct, tea.projectLifetime_yr);
  const r = Math.max(0.001, tea.discountRate_pct / 100);
  const n = Math.max(1, Math.round(tea.projectLifetime_yr));

  if (isNanoCu) {
    // =========================================================================
    // 0b. NANO-CU (US 9,378,861 B2): $/kg & $/g Cu NPs vs $1,000/g Ag/Au Ink
    // =========================================================================
    const cuNp_kgh = Math.max(0.01, kpis.co2Captured_tph); // PlantKPIs stores kg/h Cu NPs for NANO_CU
    const cuNp_kgd = cuNp_kgh * 24;
    const annualCu_kg = cuNp_kgh * hoursYr;
    const yieldFrac = Math.max(0.6, Math.min(0.99, (basis.nanoCuYield_pct ?? 92) / 100));
    const nabh4Ratio = Math.max(2.1, Math.min(6.0, basis.nabh4ToCuRatio ?? 3.4));
    const solvRecFrac = Math.max(0.5, Math.min(0.98, (basis.nanoCuSolventRecycle_pct ?? 92) / 100));

    const effectiveCapex_M = r2(kpis.totalCapex_MUSD);
    const annualizedCapex_M = effectiveCapex_M * crf;
    const fixedOm_M = effectiveCapex_M * (tea.fixedOmPctCapex / 100);

    // Stoichiometric raw material consumption (kg/kg Cu NP produced)
    const cucl2_per_kgCu = (170.48 / 63.546) / yieldFrac;          // ~2.916 kg CuCl2·2H2O / kg Cu
    const nabh4_per_kgCu = ((37.83 / 63.546) * nabh4Ratio) / yieldFrac; // ~2.200 kg NaBH4 / kg Cu
    const cucl2Price = tea.cucl2Price_USD_kg ?? 6.5;
    const nabh4Price = tea.nabh4Price_USD_kg ?? 48.0;
    const sellingPrice = tea.nanoCuSellingPrice_USD_kg ?? 350.0;

    const annualCuCl2_M = (annualCu_kg * cucl2_per_kgCu * cucl2Price) / 1e6;
    const annualNaBH4_M = (annualCu_kg * nabh4_per_kgCu * nabh4Price) / 1e6;

    // Dual-amine ligands (DBEDA + n-nonylamine + DCHA): 0.12 kg/kg bound shell + (1-recycle)*2.4 kg/kg makeup @ $85/kg
    // Makeup organic solvents (triglyme + hexane + toluene): (1-recycle)*16 kg/kg @ $4.20/kg
    const ligandMakeup_kg_per_kgCu = 0.12 + 2.4 * (1 - solvRecFrac);
    const solventMakeup_kg_per_kgCu = 16.0 * (1 - solvRecFrac);
    const annualLigandSolvent_M = (annualCu_kg * (ligandMakeup_kg_per_kgCu * 85.0 + solventMakeup_kg_per_kgCu * 4.2)) / 1e6;

    // Utilities: Electricity (chiller + centrifuges + sonication + Ar), Aux Steam, UHP Ar makeup (~2.8 kg/kg Cu @ $1.60/kg), Brine waste ($0.35/kg)
    const steamCost_USD_t = (2.27 / 0.85) * tea.naturalGasPrice_USD_MMBtu + 2.2;
    const annualElec_M = (kpis.totalPower_MW * hoursYr * tea.electricityPrice_USD_MWh) / 1e6;
    const annualSteam_M = (kpis.lpSteamFlow_tph * hoursYr * steamCost_USD_t) / 1e6;
    const annualArWaste_M = (annualCu_kg * (2.8 * 1.60 + 5.2 * 0.35)) / 1e6;
    const annualUtilities_M = annualElec_M + annualSteam_M + annualArWaste_M;

    const annualVarOpex_M = annualCuCl2_M + annualNaBH4_M + annualLigandSolvent_M + annualUtilities_M;
    const totalAnnualCost_M = annualizedCapex_M + fixedOm_M + annualVarOpex_M;
    const lcoCu_USD_kg = (totalAnnualCost_M * 1e6) / annualCu_kg;
    const lcoCu_USD_g = lcoCu_USD_kg / 1000;

    // LCA: Cradle-to-Gate Carbon Intensity (kgCO2e/kg Cu NP) vs Silver Nanopaste Baseline (195 kgCO2e/kg, Pourzahedi & Eckelman 2015)
    const precursorCI = cucl2_per_kgCu * 2.4 + nabh4_per_kgCu * 11.8; // CuCl2 + industrial NaBH4 synthesis
    const solventLigandCI = ligandMakeup_kg_per_kgCu * 6.5 + solventMakeup_kg_per_kgCu * 2.8;
    const boilerFuel_MJ_hr = (kpis.lpSteamFlow_tph * 2180) / 0.85;
    const energyCI = (kpis.totalPower_MW * tea.gridCI_gCO2e_kWh + boilerFuel_MJ_hr * (tea.boilerFuelCI_gCO2e_MJ / 1000)) / cuNp_kgh;
    const embodiedCI = (effectiveCapex_M * 1000 * tea.embodiedCapexCI_kgCO2e_kUSD) / (n * annualCu_kg);
    const totalCI_kgPerKg = precursorCI + solventLigandCI + energyCI + embodiedCI;
    const silverBaselineCI = 195.0; // kgCO2e / kg Ag nanopaste displaced
    const ghgReduction_pct = r1(((silverBaselineCI - totalCI_kgPerKg) / silverBaselineCI) * 100);
    const annualNetAbatement_kt = ((silverBaselineCI - totalCI_kgPerKg) * annualCu_kg) / 1e6; // kg -> kt

    // Financial Cash Flow (Revenue = Nano-Cu Ink/Powder sales)
    const annualGrossRevenue_M = (annualCu_kg * sellingPrice) / 1e6;
    const annualCashOpex_M = fixedOm_M + annualVarOpex_M;
    const ebitda_M = annualGrossRevenue_M - annualCashOpex_M;
    const depr_M = effectiveCapex_M / n;
    const taxable_M = Math.max(0, ebitda_M - depr_M);
    const annualNetCF_M = ebitda_M - taxable_M * (tea.taxRate_pct / 100);

    const cashFlows: CashFlowPoint[] = [
      { year: 0, cashFlow_MUSD: -r2(effectiveCapex_M), cumCashFlow_MUSD: -r2(effectiveCapex_M), cumDiscounted_MUSD: -r2(effectiveCapex_M) },
    ];
    let cumCF = -effectiveCapex_M;
    let cumDisc = -effectiveCapex_M;
    let simplePayback: number | null = null;
    let discPayback: number | null = null;
    for (let yr = 1; yr <= n; yr++) {
      const prevCum = cumCF;
      const prevDisc = cumDisc;
      const discCF = annualNetCF_M / Math.pow(1 + r, yr);
      cumCF += annualNetCF_M;
      cumDisc += discCF;
      if (simplePayback === null && cumCF >= 0 && annualNetCF_M > 0) {
        simplePayback = r1(yr - 1 + Math.abs(prevCum) / annualNetCF_M);
      }
      if (discPayback === null && cumDisc >= 0 && discCF > 0) {
        discPayback = r1(yr - 1 + Math.abs(prevDisc) / discCF);
      }
      cashFlows.push({
        year: yr,
        cashFlow_MUSD: r2(annualNetCF_M),
        cumCashFlow_MUSD: r2(cumCF),
        cumDiscounted_MUSD: r2(cumDisc),
      });
    }

    const costBreakdown: CostComponentItem[] = [
      { id: 'nabh4', label: 'NaBH₄ Reducing Agent', annual_MUSD: r2(annualNaBH4_M), unitCost: r2((annualNaBH4_M * 1e6) / annualCu_kg), color: '#f97316' },
      { id: 'capex', label: 'Annualized CAPEX (ATEX Skid)', annual_MUSD: r2(annualizedCapex_M), unitCost: r2((annualizedCapex_M * 1e6) / annualCu_kg), color: '#3b82f6' },
      { id: 'ligands', label: 'Dual Ligands & Makeup Solvents', annual_MUSD: r2(annualLigandSolvent_M), unitCost: r2((annualLigandSolvent_M * 1e6) / annualCu_kg), color: '#ec4899' },
      { id: 'fom', label: 'Fixed O&M, QA/QC & Labor', annual_MUSD: r2(fixedOm_M), unitCost: r2((fixedOm_M * 1e6) / annualCu_kg), color: '#8b5cf6' },
      { id: 'cucl2', label: 'CuCl₂·2H₂O Precursor', annual_MUSD: r2(annualCuCl2_M), unitCost: r2((annualCuCl2_M * 1e6) / annualCu_kg), color: '#06b6d4' },
      { id: 'util', label: 'Power, Chiller, Argon & Brine', annual_MUSD: r2(annualUtilities_M), unitCost: r2((annualUtilities_M * 1e6) / annualCu_kg), color: '#eab308' },
    ];

    const lcaBreakdown: LcaComponentItem[] = [
      { id: 'prec', label: 'CuCl₂ & NaBH₄ Precursors', value: r1(precursorCI), annual_ktCO2e: r3((precursorCI * annualCu_kg) / 1e6), color: '#f97316' },
      { id: 'solv', label: 'Makeup Ligands & Solvents', value: r1(solventLigandCI), annual_ktCO2e: r3((solventLigandCI * annualCu_kg) / 1e6), color: '#ec4899' },
      { id: 'eng', label: 'Chiller, Centrifuges & Steam', value: r1(energyCI), annual_ktCO2e: r3((energyCI * annualCu_kg) / 1e6), color: '#eab308' },
      { id: 'emb', label: 'Embodied Plant CAPEX', value: r1(embodiedCI), annual_ktCO2e: r3((embodiedCI * annualCu_kg) / 1e6), color: '#64748b' },
    ];

    const msp10Gross = computeMspAtTargetIRR(effectiveCapex_M, fixedOm_M + annualVarOpex_M, annualCu_kg, n, tea.taxRate_pct, 10.0);
    const npv10 = computeNpvAtRate(effectiveCapex_M, annualNetCF_M, n, 10.0);

    return {
      plantId: 'NANO_CU',
      plantCode: model.plantCode,
      primaryMetricLabel: 'Levelized Cost of Nano-Cu',
      primaryMetricUnit: '$/kg Cu NP',
      primaryMetricGross: r2(lcoCu_USD_kg),
      primaryMetricNet: r2(lcoCu_USD_kg),
      mspAt10PctIRR_Gross: r2(msp10Gross),
      mspAt10PctIRR_Net: r2(msp10Gross),
      npvAt10Pct_MUSD: npv10,
      secondaryMetricLabel: 'Unit Cost per Gram vs. Ag/Au Nano-Ink',
      secondaryMetricValue: `$${r3(lcoCu_USD_g)} /g Cu NP (99.97% below $1,000/g Ag/Au benchmark — US 9,378,861 B2)`,
      effectiveCapex_MUSD: effectiveCapex_M,
      annualizedCapex_MUSD: r2(annualizedCapex_M),
      annualFixedOpex_MUSD: r2(fixedOm_M),
      annualVarOpex_MUSD: r2(annualVarOpex_M),
      annualCreditsRevenue_MUSD: 0,
      annualGrossRevenue_MUSD: r2(annualGrossRevenue_M),
      annualNetOperatingCF_MUSD: r2(annualNetCF_M),
      crf: r4(crf),
      operatingHours_yr: Math.round(hoursYr),
      annualPrimaryOutput: Math.round(annualCu_kg),
      annualPrimaryOutputLabel: `${Math.round(annualCu_kg).toLocaleString()} kg/yr (${r1(cuNp_kgd)} kg/d)`,
      annualCoProductText: `${kpis.specificReboilerDuty_GJpt} nm Cu(0) · ${basis.nanoCuSolventRecycle_pct ?? 92}% Solvent Recycle · ${(basis.nanoCuProductMode ?? 'ORGANIC_INK') === 'DRY_POWDER' ? 'Dry Powder' : 'Organic Ink (-5°C)'}`,
      npv_MUSD: r2(cumDisc),
      irr_pct: computeIRR(effectiveCapex_M, annualNetCF_M, n),
      simplePayback_yr: simplePayback,
      discountedPayback_yr: discPayback,
      costBreakdown,
      lcaMetricLabel: 'Cradle-to-Gate Nano-Cu Carbon Intensity',
      lcaMetricUnit: 'kgCO₂e/kg Cu',
      lcaMetricValue: r1(totalCI_kgPerKg),
      lcaBaselineValue: silverBaselineCI,
      ghgReduction_pct,
      annualNetAbatement_ktCO2e: r2(annualNetAbatement_kt),
      abatementCost_USD_tCO2e: r1(((lcoCu_USD_kg - 850) / Math.max(0.01, (silverBaselineCI - totalCI_kgPerKg) / 1000))),
      complianceBadge: ghgReduction_pct >= 65 ? 'RoHS Lead-Free & ≥65% Lower CI vs. Silver Nanopaste' : 'Improve Solvent Recycle / Grid CI',
      compliancePass: ghgReduction_pct >= 65,
      lcaBreakdown,
      cashFlows,
    };
  }

  if (isDac) {
    // =========================================================================
    // 0. DAC-TSA: LCOD ($/tCO2 Removed), Net Removal Efficiency, 45Q DAC ($180/t)
    // =========================================================================
    const co2Tph = Math.max(0.0001, kpis.co2Captured_tph);
    const co2Tpd = co2Tph * 24;
    const annualCO2_t = co2Tph * hoursYr;

    // Six-tenths scale adjustment for small pilot units (<20 TPD)
    const rawCapex_M = kpis.totalCapex_MUSD;
    const effectiveCapex_M =
      co2Tpd < 20
        ? r2(Math.min(rawCapex_M, 68.0 * Math.pow(Math.max(0.5, co2Tpd) / 100, 0.65)))
        : rawCapex_M;

    const annualizedCapex_M = effectiveCapex_M * crf;
    const fixedOm_M = effectiveCapex_M * (tea.fixedOmPctCapex / 100);

    // Variable OPEX: Aux Steam (when Heat Pump OFF or trim) + Electricity (Air Fans + Vacuum + HP + CO2 Comp) + Sorbent Replacement
    const steamCost_USD_t = (2.27 / 0.85) * tea.naturalGasPrice_USD_MMBtu + 2.2;
    const annualSteam_M = (kpis.lpSteamFlow_tph * hoursYr * steamCost_USD_t) / 1e6;
    const annualElec_M = (kpis.totalPower_MW * hoursYr * tea.electricityPrice_USD_MWh) / 1e6;

    // Solid-amine sorbent replacement (~1.8 kg/tCO2 degraded/replaced @ $22/kg = ~$39.6/tCO2 per NETL 2022 / Fasihi 2019)
    const sorbentCost_USD_tCO2 = 38.0;
    const annualSorbent_M = (annualCO2_t * sorbentCost_USD_tCO2) / 1e6;
    const annualTS_M = (annualCO2_t * tea.co2TransportStorage_USD_tCO2) / 1e6;

    const annualVarOpex_M = annualSteam_M + annualElec_M + annualSorbent_M;
    const totalCaptureAnnual_M = annualizedCapex_M + fixedOm_M + annualVarOpex_M;

    const lcodGross = (totalCaptureAnnual_M * 1e6) / annualCO2_t; // $/tCO2 removed (gate)
    const lcodFullChain = lcodGross + tea.co2TransportStorage_USD_tCO2;
    const lcodNet = lcodFullChain - tea.credit45Q_USD_tCO2;

    // LCA: Scope 1 (Aux Boiler Steam) + Scope 2 (Electricity) + Scope 3 (Sorbent Mfg ~22 kg/t + Embodied CAPEX)
    const boilerFuel_MJ_hr = (kpis.lpSteamFlow_tph * 2250) / 0.85;
    const scope1_kg_tCO2 = (boilerFuel_MJ_hr * (tea.boilerFuelCI_gCO2e_MJ / 1000)) / co2Tph;
    const scope2_kg_tCO2 = (kpis.totalPower_MW * tea.gridCI_gCO2e_kWh) / co2Tph;
    const sorbent_kg_tCO2 = 22.0; // Solid-amine sorbent synthesis & disposal (Deutz & Bardow 2021, Nature Energy)
    const embodied_kg_tCO2 =
      (effectiveCapex_M * 1000 * tea.embodiedCapexCI_kgCO2e_kUSD) / (n * annualCO2_t);

    const totalEmitted_kg_tCO2 = scope1_kg_tCO2 + scope2_kg_tCO2 + sorbent_kg_tCO2 + embodied_kg_tCO2;
    const netRemovalFrac = Math.max(0.05, 1 - totalEmitted_kg_tCO2 / 1000);
    const netRemovalEff_pct = r1(netRemovalFrac * 100);
    const annualNetAbatement_kt = (annualCO2_t * netRemovalFrac) / 1000;
    const lcodNetRemoved = lcodGross / netRemovalFrac;

    // Financial Cash Flow (Revenue = 45Q DAC / CDR credit)
    const annualGrossRevenue_M = (annualCO2_t * tea.credit45Q_USD_tCO2) / 1e6;
    const annualCashOpex_M = fixedOm_M + annualVarOpex_M + annualTS_M;
    const ebitda_M = annualGrossRevenue_M - annualCashOpex_M;
    const depr_M = effectiveCapex_M / n;
    const taxable_M = Math.max(0, ebitda_M - depr_M);
    const annualNetCF_M = ebitda_M - taxable_M * (tea.taxRate_pct / 100);

    const cashFlows: CashFlowPoint[] = [
      { year: 0, cashFlow_MUSD: -r2(effectiveCapex_M), cumCashFlow_MUSD: -r2(effectiveCapex_M), cumDiscounted_MUSD: -r2(effectiveCapex_M) },
    ];
    let cumCF = -effectiveCapex_M;
    let cumDisc = -effectiveCapex_M;
    let simplePayback: number | null = null;
    let discPayback: number | null = null;
    for (let yr = 1; yr <= n; yr++) {
      const prevCum = cumCF;
      const prevDisc = cumDisc;
      const discCF = annualNetCF_M / Math.pow(1 + r, yr);
      cumCF += annualNetCF_M;
      cumDisc += discCF;
      if (simplePayback === null && cumCF >= 0 && annualNetCF_M > 0) {
        simplePayback = r1(yr - 1 + Math.abs(prevCum) / annualNetCF_M);
      }
      if (discPayback === null && cumDisc >= 0 && discCF > 0) {
        discPayback = r1(yr - 1 + Math.abs(prevDisc) / discCF);
      }
      cashFlows.push({
        year: yr,
        cashFlow_MUSD: r2(annualNetCF_M),
        cumCashFlow_MUSD: r2(cumCF),
        cumDiscounted_MUSD: r2(cumDisc),
      });
    }

    const costBreakdown: CostComponentItem[] = [
      { id: 'capex', label: 'Annualized CAPEX (Contactors+BoP)', annual_MUSD: r2(annualizedCapex_M), unitCost: r2((annualizedCapex_M * 1e6) / annualCO2_t), color: '#3b82f6' },
      { id: 'elec', label: 'Electricity (Fans+Vac+HP+Comp)', annual_MUSD: r2(annualElec_M), unitCost: r2((annualElec_M * 1e6) / annualCO2_t), color: '#eab308' },
      { id: 'steam', label: 'Aux Thermal / Trim Steam', annual_MUSD: r2(annualSteam_M), unitCost: r2((annualSteam_M * 1e6) / annualCO2_t), color: '#f97316' },
      { id: 'chem', label: 'Solid-Amine Sorbent Replacement', annual_MUSD: r2(annualSorbent_M), unitCost: r2((annualSorbent_M * 1e6) / annualCO2_t), color: '#06b6d4' },
      { id: 'fom', label: 'Fixed O&M & Maintenance', annual_MUSD: r2(fixedOm_M), unitCost: r2((fixedOm_M * 1e6) / annualCO2_t), color: '#8b5cf6' },
      ...(tea.co2TransportStorage_USD_tCO2 > 0
        ? [{ id: 'ts', label: 'CO₂ Class VI T&S Fee', annual_MUSD: r2(annualTS_M), unitCost: r2(tea.co2TransportStorage_USD_tCO2), color: '#ec4899' }]
        : []),
      ...(tea.credit45Q_USD_tCO2 > 0
        ? [{ id: '45q', label: 'IRA 45Q DAC / CDR Credit', annual_MUSD: -r2(annualGrossRevenue_M), unitCost: -r2(tea.credit45Q_USD_tCO2), color: '#10b981', isCredit: true }]
        : []),
    ];

    const lcaBreakdown: LcaComponentItem[] = [
      { id: 's1', label: 'Scope 1 — Aux Trim Boiler Steam', value: r1(scope1_kg_tCO2), annual_ktCO2e: r2((scope1_kg_tCO2 * annualCO2_t) / 1e6), color: '#f97316' },
      { id: 's2', label: 'Scope 2 — Electricity (Fans/Vac/HP)', value: r1(scope2_kg_tCO2), annual_ktCO2e: r2((scope2_kg_tCO2 * annualCO2_t) / 1e6), color: '#eab308' },
      { id: 's3c', label: 'Scope 3 — Sorbent Mfg & Disposal', value: r1(sorbent_kg_tCO2), annual_ktCO2e: r2((sorbent_kg_tCO2 * annualCO2_t) / 1e6), color: '#06b6d4' },
      { id: 's3e', label: 'Scope 3 — Embodied Plant CAPEX', value: r1(embodied_kg_tCO2), annual_ktCO2e: r2((embodied_kg_tCO2 * annualCO2_t) / 1e6), color: '#64748b' },
    ];

    const msp10Gross = computeMspAtTargetIRR(effectiveCapex_M, fixedOm_M + annualVarOpex_M, annualCO2_t, n, tea.taxRate_pct, 10.0);
    const msp10Net = msp10Gross + tea.co2TransportStorage_USD_tCO2 - tea.credit45Q_USD_tCO2;
    const npv10 = computeNpvAtRate(effectiveCapex_M, annualNetCF_M, n, 10.0);

    return {
      plantId: 'DAC_TSA',
      plantCode: model.plantCode,
      primaryMetricLabel: 'Levelized Cost of DAC (LCOD)',
      primaryMetricUnit: '$/tCO₂',
      primaryMetricGross: r2(lcodGross),
      primaryMetricNet: r2(lcodNet),
      mspAt10PctIRR_Gross: r2(msp10Gross),
      mspAt10PctIRR_Net: r2(msp10Net),
      npvAt10Pct_MUSD: npv10,
      secondaryMetricLabel: 'Cost per Net Tonne Removed (LCA-Adjusted)',
      secondaryMetricValue: `$${r2(lcodNetRemoved)} /tCO₂ net removed (Full-Chain: $${r2(lcodFullChain)}/t)`,
      effectiveCapex_MUSD: effectiveCapex_M,
      annualizedCapex_MUSD: r2(annualizedCapex_M),
      annualFixedOpex_MUSD: r2(fixedOm_M),
      annualVarOpex_MUSD: r2(annualVarOpex_M),
      annualCreditsRevenue_MUSD: r2(annualGrossRevenue_M),
      annualGrossRevenue_MUSD: r2(annualGrossRevenue_M),
      annualNetOperatingCF_MUSD: r2(annualNetCF_M),
      crf: r4(crf),
      operatingHours_yr: Math.round(hoursYr),
      annualPrimaryOutput: Math.round(annualCO2_t),
      annualPrimaryOutputLabel: `${Math.round(annualCO2_t).toLocaleString()} tCO₂/yr (${r1(co2Tpd)} TPD)`,
      annualCoProductText: basis.dacHeatPumpEnabled
        ? `Electrified HP (COP ~2.8) + Net Atmospheric Water Producer`
        : 'Waste Heat / Steam Driven + Net Water Producer',
      npv_MUSD: r2(cumDisc),
      irr_pct: computeIRR(effectiveCapex_M, annualNetCF_M, n),
      simplePayback_yr: simplePayback,
      discountedPayback_yr: discPayback,
      costBreakdown,
      lcaMetricLabel: 'DAC Carbon Footprint Penalty',
      lcaMetricUnit: 'kgCO₂e/tCO₂',
      lcaMetricValue: r1(totalEmitted_kg_tCO2),
      lcaBaselineValue: 1000,
      ghgReduction_pct: netRemovalEff_pct,
      annualNetAbatement_ktCO2e: r2(annualNetAbatement_kt),
      abatementCost_USD_tCO2e: r2(lcodNetRemoved),
      complianceBadge: netRemovalEff_pct >= 80 ? '45Q DAC ($180/t) & Puro/Frontier CDR Qualified' : 'High Grid CI — Use Renewable PPA (<50 g/kWh)',
      compliancePass: netRemovalEff_pct >= 80,
      lcaBreakdown,
      cashFlows,
    };
  }

  if (!isSaf) {
    // =========================================================================
    // 1. AMINE-CO2CCS: $/tCO2 Captured, $/tCO2 Avoided, Scope 1+2+3 LCA
    // =========================================================================
    const co2Tph = Math.max(0.001, kpis.co2Captured_tph);
    const co2Tpd = co2Tph * 24;
    const annualCO2_t = co2Tph * hoursYr;

    // Six-tenths scale adjustment below 150 TPD so pilot plants (e.g. 20 TPD) reflect realistic modular skid CAPEX
    const rawCapex_M = kpis.totalCapex_MUSD;
    const effectiveCapex_M =
      co2Tpd < 150
        ? r2(Math.min(rawCapex_M, 52.0 * Math.pow(Math.max(0.5, co2Tpd) / 500, 0.6)))
        : rawCapex_M;

    const annualizedCapex_M = effectiveCapex_M * crf;
    const fixedOm_M = effectiveCapex_M * (tea.fixedOmPctCapex / 100);

    // Variable OPEX components
    // LP Steam: latent+sensible ~2.27 MMBtu/t steam / 0.85 boiler eff + $2.2/t BFW treatment
    const steamCost_USD_t = (2.27 / 0.85) * tea.naturalGasPrice_USD_MMBtu + 2.2;
    const annualSteam_M = (kpis.lpSteamFlow_tph * hoursYr * steamCost_USD_t) / 1e6;

    // Electricity (Blower + Pumps + Heat Pump + CO2 Compressor/Chiller + CT Fans)
    const annualElec_M = (kpis.totalPower_MW * hoursYr * tea.electricityPrice_USD_MWh) / 1e6;

    // MEA Solvent Make-up (~1.5 kg MEA/tCO2 @ $2.40/kg + NaOH/inhibitors/reclaimer disposal ~$1.20/tCO2)
    const solventChem_USD_tCO2 = 1.5 * 2.4 + 1.2;
    const annualSolvent_M = (annualCO2_t * solventChem_USD_tCO2) / 1e6;

    // Cooling Water Make-Up
    const annualWater_M = ((kpis.cwMakeup_m3h * hoursYr) / 1000) * (tea.waterChemPrice_USD_1000m3 / 1e6);

    // Transport & Storage (optional full-chain cost)
    const annualTS_M = (annualCO2_t * tea.co2TransportStorage_USD_tCO2) / 1e6;

    const annualVarOpex_M = annualSteam_M + annualElec_M + annualSolvent_M + annualWater_M;
    const totalCaptureAnnual_M = annualizedCapex_M + fixedOm_M + annualVarOpex_M;

    const lcocGross = (totalCaptureAnnual_M * 1e6) / annualCO2_t; // $/tCO2 captured (gate)
    const lcocFullChain = lcocGross + tea.co2TransportStorage_USD_tCO2;
    const lcocNet = lcocFullChain - tea.credit45Q_USD_tCO2;

    // --- LCA: Scope 1 (Steam Boiler Fuel) + Scope 2 (Grid Power) + Solvent/Embodied ---
    // LP Steam thermal input (MJ/h): lpSteamFlow_tph * 2148 MJ/t / 0.85 boiler eff
    const boilerFuel_MJ_hr = (kpis.lpSteamFlow_tph * 2148) / 0.85;
    const scope1_kg_tCO2 = (boilerFuel_MJ_hr * (tea.boilerFuelCI_gCO2e_MJ / 1000)) / co2Tph;

    // Scope 2 Electricity: totalPower_MW * 1000 kW * (gridCI g/kWh / 1000 kg/g) / co2Tph
    const scope2_kg_tCO2 = (kpis.totalPower_MW * tea.gridCI_gCO2e_kWh) / co2Tph;

    // Solvent Upstream & Reclaimer Waste (~5.4 kgCO2e/kg MEA * 1.5 kg/tCO2 + 4 kg/tCO2 chemicals)
    const solvent_kg_tCO2 = 1.5 * 5.4 + 4.0;

    // Embodied CAPEX Carbon amortized over project life
    const embodied_kg_tCO2 =
      (effectiveCapex_M * 1000 * tea.embodiedCapexCI_kgCO2e_kUSD) / (n * annualCO2_t);

    const totalEmitted_kg_tCO2 = scope1_kg_tCO2 + scope2_kg_tCO2 + solvent_kg_tCO2 + embodied_kg_tCO2;
    const netCaptureFrac = Math.max(0.05, 1 - totalEmitted_kg_tCO2 / 1000);
    const netCaptureEff_pct = r1(netCaptureFrac * 100);
    const annualNetAbatement_kt = (annualCO2_t * netCaptureFrac) / 1000;
    const lcocAvoided = lcocGross / netCaptureFrac;

    // Financial Cash Flow (Revenue = 45Q credit * annualCO2_t; Costs = Opex + T&S)
    const annualGrossRevenue_M = (annualCO2_t * tea.credit45Q_USD_tCO2) / 1e6;
    const annualCashOpex_M = fixedOm_M + annualVarOpex_M + annualTS_M;
    const ebitda_M = annualGrossRevenue_M - annualCashOpex_M;
    const depr_M = effectiveCapex_M / n;
    const taxable_M = Math.max(0, ebitda_M - depr_M);
    const annualNetCF_M = ebitda_M - taxable_M * (tea.taxRate_pct / 100);

    const cashFlows: CashFlowPoint[] = [
      { year: 0, cashFlow_MUSD: -r2(effectiveCapex_M), cumCashFlow_MUSD: -r2(effectiveCapex_M), cumDiscounted_MUSD: -r2(effectiveCapex_M) },
    ];
    let cumCF = -effectiveCapex_M;
    let cumDisc = -effectiveCapex_M;
    let simplePayback: number | null = null;
    let discPayback: number | null = null;
    for (let yr = 1; yr <= n; yr++) {
      const prevCum = cumCF;
      const prevDisc = cumDisc;
      const discCF = annualNetCF_M / Math.pow(1 + r, yr);
      cumCF += annualNetCF_M;
      cumDisc += discCF;
      if (simplePayback === null && cumCF >= 0 && annualNetCF_M > 0) {
        simplePayback = r1(yr - 1 + Math.abs(prevCum) / annualNetCF_M);
      }
      if (discPayback === null && cumDisc >= 0 && discCF > 0) {
        discPayback = r1(yr - 1 + Math.abs(prevDisc) / discCF);
      }
      cashFlows.push({
        year: yr,
        cashFlow_MUSD: r2(annualNetCF_M),
        cumCashFlow_MUSD: r2(cumCF),
        cumDiscounted_MUSD: r2(cumDisc),
      });
    }

    const costBreakdown: CostComponentItem[] = [
      { id: 'capex', label: 'Annualized CAPEX', annual_MUSD: r2(annualizedCapex_M), unitCost: r2((annualizedCapex_M * 1e6) / annualCO2_t), color: '#3b82f6' },
      { id: 'steam', label: 'LP Steam / Thermal', annual_MUSD: r2(annualSteam_M), unitCost: r2((annualSteam_M * 1e6) / annualCO2_t), color: '#f97316' },
      { id: 'elec', label: 'Electricity (Power)', annual_MUSD: r2(annualElec_M), unitCost: r2((annualElec_M * 1e6) / annualCO2_t), color: '#eab308' },
      { id: 'chem', label: 'MEA Solvent & Water', annual_MUSD: r2(annualSolvent_M + annualWater_M), unitCost: r2(((annualSolvent_M + annualWater_M) * 1e6) / annualCO2_t), color: '#06b6d4' },
      { id: 'fom', label: 'Fixed O&M & Labor', annual_MUSD: r2(fixedOm_M), unitCost: r2((fixedOm_M * 1e6) / annualCO2_t), color: '#8b5cf6' },
      ...(tea.co2TransportStorage_USD_tCO2 > 0
        ? [{ id: 'ts', label: 'CO₂ T&S (Optional)', annual_MUSD: r2(annualTS_M), unitCost: r2(tea.co2TransportStorage_USD_tCO2), color: '#ec4899' }]
        : []),
      ...(tea.credit45Q_USD_tCO2 > 0
        ? [{ id: '45q', label: 'IRA 45Q / Carbon Credit', annual_MUSD: -r2(annualGrossRevenue_M), unitCost: -r2(tea.credit45Q_USD_tCO2), color: '#10b981', isCredit: true }]
        : []),
    ];

    const lcaBreakdown: LcaComponentItem[] = [
      { id: 's1', label: 'Scope 1 — Boiler LP Steam', value: r1(scope1_kg_tCO2), annual_ktCO2e: r2((scope1_kg_tCO2 * annualCO2_t) / 1e6), color: '#f97316' },
      { id: 's2', label: 'Scope 2 — Plant Electricity', value: r1(scope2_kg_tCO2), annual_ktCO2e: r2((scope2_kg_tCO2 * annualCO2_t) / 1e6), color: '#eab308' },
      { id: 's3c', label: 'Scope 3 — MEA & Chemicals', value: r1(solvent_kg_tCO2), annual_ktCO2e: r2((solvent_kg_tCO2 * annualCO2_t) / 1e6), color: '#06b6d4' },
      { id: 's3e', label: 'Scope 3 — Embodied CAPEX', value: r1(embodied_kg_tCO2), annual_ktCO2e: r2((embodied_kg_tCO2 * annualCO2_t) / 1e6), color: '#64748b' },
    ];

    // Exact After-Tax Minimum CO2 Capture Price @ 10% IRR (gate capture vs full-chain net of 45Q)
    const msp10Gross = computeMspAtTargetIRR(
      effectiveCapex_M,
      fixedOm_M + annualVarOpex_M,
      annualCO2_t,
      n,
      tea.taxRate_pct,
      10.0
    );
    const msp10Net = msp10Gross + tea.co2TransportStorage_USD_tCO2 - tea.credit45Q_USD_tCO2;
    const npv10 = computeNpvAtRate(effectiveCapex_M, annualNetCF_M, n, 10.0);

    return {
      plantId: 'AMINE_CO2CCS',
      plantCode: model.plantCode,
      primaryMetricLabel: 'Levelized Cost of Capture (LCOC)',
      primaryMetricUnit: '$/tCO₂',
      primaryMetricGross: r2(lcocGross),
      primaryMetricNet: r2(lcocNet),
      mspAt10PctIRR_Gross: r2(msp10Gross),
      mspAt10PctIRR_Net: r2(msp10Net),
      npvAt10Pct_MUSD: npv10,
      secondaryMetricLabel: 'CO₂ Avoided Cost (LCA-Adjusted)',
      secondaryMetricValue: `$${r2(lcocAvoided)} /tCO₂ avoided (Full-Chain: $${r2(lcocFullChain)}/t)`,
      effectiveCapex_MUSD: effectiveCapex_M,
      annualizedCapex_MUSD: r2(annualizedCapex_M),
      annualFixedOpex_MUSD: r2(fixedOm_M),
      annualVarOpex_MUSD: r2(annualVarOpex_M),
      annualCreditsRevenue_MUSD: r2(annualGrossRevenue_M),
      annualGrossRevenue_MUSD: r2(annualGrossRevenue_M),
      annualNetOperatingCF_MUSD: r2(annualNetCF_M),
      crf: r4(crf),
      operatingHours_yr: Math.round(hoursYr),
      annualPrimaryOutput: Math.round(annualCO2_t),
      annualPrimaryOutputLabel: `${Math.round(annualCO2_t).toLocaleString()} tCO₂/yr (${r1(co2Tpd)} TPD)`,
      annualCoProductText: basis.heatPumpEnabled
        ? `Heat Pump MVR saves ${kpis.steamSavedByHP_pct}% LP steam`
        : 'Heat Pump OFF (100% LP Steam Reboiler)',
      npv_MUSD: r2(cumDisc),
      irr_pct: computeIRR(effectiveCapex_M, annualNetCF_M, n),
      simplePayback_yr: simplePayback,
      discountedPayback_yr: discPayback,
      costBreakdown,
      lcaMetricLabel: 'Capture Energy & Upstream Penalty',
      lcaMetricUnit: 'kgCO₂e/tCO₂',
      lcaMetricValue: r1(totalEmitted_kg_tCO2),
      lcaBaselineValue: 1000,
      ghgReduction_pct: netCaptureEff_pct,
      annualNetAbatement_ktCO2e: r2(annualNetAbatement_kt),
      abatementCost_USD_tCO2e: r2(lcocAvoided),
      complianceBadge: netCaptureEff_pct >= 75 ? '45Q / ISO 27916 Net-Negative Qualified' : 'High Grid/Steam CI — Switch to Low-C Power',
      compliancePass: netCaptureEff_pct >= 75,
      lcaBreakdown,
      cashFlows,
    };
  }

  // ===========================================================================
  // 2. BIOGAS-SAF: MFSP ($/gal Jet-A1 SAF), CORSIA / GREET Well-to-Wake CI
  // ===========================================================================
  const biogas_Nm3h = Math.max(1, basis.biogasFlow_Nm3h ?? 10000);
  const ch4Frac = (basis.biogasCH4_volPct ?? 60) / 100;
  const maxSafMode = (basis.safProductMode ?? 'MAX_SAF') === 'MAX_SAF';

  // Exact SAF, Diesel & Naphtha hourly/annual volumes (Jet-A1 density = 0.760 kg/L, 3.78541 L/gal)
  const saf_tph = Math.max(1e-5, kpis.co2Captured_tph); // PlantKPIs stores safJet_tph here for BIOGAS_SAF
  const safShare = maxSafMode ? 0.72 : 0.52;
  const dieselShare = maxSafMode ? 0.16 : 0.36;
  const naphthaShare = 0.12;
  const totalLiq_tph = saf_tph / safShare;
  const diesel_tph = totalLiq_tph * dieselShare;
  const naphtha_tph = totalLiq_tph * naphthaShare;

  const saf_L_hr = (saf_tph * 1000) / 0.76;
  const saf_gal_hr = saf_L_hr / 3.78541;
  const diesel_gal_hr = ((diesel_tph * 1000) / 0.78) / 3.78541;
  const naphtha_gal_hr = ((naphtha_tph * 1000) / 0.69) / 3.78541;

  const annualSaf_gal = saf_gal_hr * hoursYr;
  const annualSaf_L = saf_L_hr * hoursYr;
  const annualSaf_t = saf_tph * hoursYr;
  const annualDiesel_gal = diesel_gal_hr * hoursYr;
  const annualNaphtha_gal = naphtha_gal_hr * hoursYr;

  // Six-tenths scale adjustment below 2,000 Nm3/h so pilot skids (e.g. 10 Nm3/h) have realistic skid CAPEX
  const rawCapex_M = kpis.totalCapex_MUSD;
  const effectiveCapex_M =
    biogas_Nm3h < 2000
      ? r2(Math.min(rawCapex_M, 110.0 * Math.pow(Math.max(1, biogas_Nm3h) / 10000, 0.6)))
      : rawCapex_M;

  const annualizedCapex_M = effectiveCapex_M * crf;
  const fixedOm_M = effectiveCapex_M * (tea.fixedOmPctCapex / 100);

  // Variable OPEX
  // Biogas LHV: 35.8 MJ/Nm3 CH4 -> 1 MMBtu = 1055.06 MJ
  const biogasLHV_MJ_hr = biogas_Nm3h * ch4Frac * 35.8;
  const biogas_MMBtu_hr = biogasLHV_MJ_hr / 1055.06;
  const annualBiogas_M = (biogas_MMBtu_hr * hoursYr * tea.biogasPrice_USD_MMBtu) / 1e6;

  // Net Electricity (includes Green H2 PEM Electrolyzer + Compressors - Steam Turbine power credit!)
  const annualElec_M = (kpis.totalPower_MW * hoursYr * tea.electricityPrice_USD_MWh) / 1e6;

  // Catalysts & Chemicals (Co-FT catalyst, Ni reformer, hydrocracking, guard beds, PSA media ~ $0.38/gal total liquid)
  const totalLiq_gal_yr = annualSaf_gal + annualDiesel_gal + annualNaphtha_gal;
  const annualCatalyst_M = (totalLiq_gal_yr * 0.36) / 1e6;

  // Cooling + Demin Water (including PEM Electrolyzer feed water)
  const annualWater_M = ((kpis.cwMakeup_m3h * hoursYr) / 1000) * (tea.waterChemPrice_USD_1000m3 / 1e6);

  // Co-Product Revenue Credits (Renewable Diesel + Bio-Naphtha)
  const annualCoProduct_M = (annualDiesel_gal * tea.dieselPrice_USD_gal + annualNaphtha_gal * tea.naphthaPrice_USD_gal) / 1e6;

  // Policy Credits (45Z + LCFS / RIN on SAF)
  const annualPolicyCredit_M = (annualSaf_gal * tea.safCredit45Z_USD_gal) / 1e6;

  const annualVarOpex_M = annualBiogas_M + annualElec_M + annualCatalyst_M + annualWater_M;
  const netCostBeforePolicy_M = annualizedCapex_M + fixedOm_M + annualVarOpex_M - annualCoProduct_M;

  const mfspGross_gal = (netCostBeforePolicy_M * 1e6) / annualSaf_gal; // $/gal Jet-A1 SAF (unsubsidized)
  const mfspNet_gal = mfspGross_gal - tea.safCredit45Z_USD_gal;         // $/gal Jet-A1 SAF (after 45Z/LCFS)
  const mfspGross_L = mfspGross_gal / 3.78541;
  const mfspGross_t = (netCostBeforePolicy_M * 1e6) / Math.max(1e-6, annualSaf_t);

  // --- LCA: Well-to-Wake Carbon Intensity (gCO2e/MJ, Energy-Allocated across SAF + Diesel + Naphtha) ---
  // Total fuel energy output (MJ/hr): SAF 43.8 MJ/kg, Diesel 43.2 MJ/kg, Naphtha 44.0 MJ/kg
  const totalFuelEnergy_MJ_hr = Math.max(
    0.001,
    saf_tph * 43800 + diesel_tph * 43200 + naphtha_tph * 44000
  );
  const annualFuelEnergy_MJ = totalFuelEnergy_MJ_hr * hoursYr;

  // 1. Biogas Feedstock Upstream CI (energy-allocated)
  const feedCI_gMJ = (biogasLHV_MJ_hr * tea.biogasFeedstockCI_gCO2e_MJ) / totalFuelEnergy_MJ_hr;

  // 2. Electricity CI (PEM Electrolyzer + Plant Net Power)
  // kpis.totalPower_MW * 1000 kW * gridCI gCO2e/kWh / totalFuelEnergy_MJ_hr
  const elecCI_gMJ = (kpis.totalPower_MW * 1000 * tea.gridCI_gCO2e_kWh) / totalFuelEnergy_MJ_hr;

  // 3. Process Catalysts, Transport & Distribution (GREET FT-SPK standard ~ 2.4 gCO2e/MJ)
  const chemDistCI_gMJ = 2.4;

  // 4. Embodied CAPEX Carbon amortized over project life
  const embodiedCI_gMJ =
    (effectiveCapex_M * 1000 * tea.embodiedCapexCI_kgCO2e_kUSD * 1000) / (n * annualFuelEnergy_MJ);

  // 5. Biogenic Tailpipe Combustion = 0 gCO2e/MJ (biogenic carbon closed loop per CORSIA/GREET)
  const totalWtW_CI = feedCI_gMJ + elecCI_gMJ + chemDistCI_gMJ + embodiedCI_gMJ;
  const fossilBaselineCI = 89.0; // ICAO CORSIA Fossil Jet-A1 (gCO2e/MJ)
  const ghgReduction_pct = r1(((fossilBaselineCI - totalWtW_CI) / fossilBaselineCI) * 100);

  // Annual Net CO2e Abated vs Fossil Jet/Diesel/Naphtha displaced
  const annualNetAbatement_kt = ((fossilBaselineCI - totalWtW_CI) * annualFuelEnergy_MJ) / 1e9; // g -> kt (1e9 g/kt)
  // Abatement Cost ($/tCO2e) relative to conventional Jet-A1 ($2.80/gal fossil jet benchmark)
  const fossilJetRef_gal = 2.8;
  const safMJ_per_gal = 126.0; // ~43.8 MJ/kg * 0.76 kg/L * 3.78541 L/gal
  const avoidedT_per_gal = Math.max(1e-5, ((fossilBaselineCI - totalWtW_CI) * safMJ_per_gal) / 1e6);
  const abatementCost_tCO2e = (mfspGross_gal - fossilJetRef_gal) / avoidedT_per_gal;

  // Financial Cash Flow (Revenue = SAF sales + Co-products + 45Z/LCFS credit)
  const annualSafSales_M = (annualSaf_gal * tea.safMarketPrice_USD_gal) / 1e6;
  const annualGrossRevenue_M = annualSafSales_M + annualCoProduct_M + annualPolicyCredit_M;
  const annualCashOpex_M = fixedOm_M + annualVarOpex_M;
  const ebitda_M = annualGrossRevenue_M - annualCashOpex_M;
  const depr_M = effectiveCapex_M / n;
  const taxable_M = Math.max(0, ebitda_M - depr_M);
  const annualNetCF_M = ebitda_M - taxable_M * (tea.taxRate_pct / 100);

  const cashFlows: CashFlowPoint[] = [
    { year: 0, cashFlow_MUSD: -r2(effectiveCapex_M), cumCashFlow_MUSD: -r2(effectiveCapex_M), cumDiscounted_MUSD: -r2(effectiveCapex_M) },
  ];
  let cumCF = -effectiveCapex_M;
  let cumDisc = -effectiveCapex_M;
  let simplePayback: number | null = null;
  let discPayback: number | null = null;
  for (let yr = 1; yr <= n; yr++) {
    const prevCum = cumCF;
    const prevDisc = cumDisc;
    const discCF = annualNetCF_M / Math.pow(1 + r, yr);
    cumCF += annualNetCF_M;
    cumDisc += discCF;
    if (simplePayback === null && cumCF >= 0 && annualNetCF_M > 0) {
      simplePayback = r1(yr - 1 + Math.abs(prevCum) / annualNetCF_M);
    }
    if (discPayback === null && cumDisc >= 0 && discCF > 0) {
      discPayback = r1(yr - 1 + Math.abs(prevDisc) / discCF);
    }
    cashFlows.push({
      year: yr,
      cashFlow_MUSD: r2(annualNetCF_M),
      cumCashFlow_MUSD: r2(cumCF),
      cumDiscounted_MUSD: r2(cumDisc),
    });
  }

  const costBreakdown: CostComponentItem[] = [
    { id: 'capex', label: 'Annualized CAPEX', annual_MUSD: r2(annualizedCapex_M), unitCost: r2((annualizedCapex_M * 1e6) / annualSaf_gal), color: '#3b82f6' },
    { id: 'biogas', label: 'Biogas Feedstock', annual_MUSD: r2(annualBiogas_M), unitCost: r2((annualBiogas_M * 1e6) / annualSaf_gal), color: '#10b981' },
    { id: 'elec', label: 'Electricity (PEM + BoP)', annual_MUSD: r2(annualElec_M), unitCost: r2((annualElec_M * 1e6) / annualSaf_gal), color: '#eab308' },
    { id: 'cat', label: 'Catalysts & Utilities', annual_MUSD: r2(annualCatalyst_M + annualWater_M), unitCost: r2(((annualCatalyst_M + annualWater_M) * 1e6) / annualSaf_gal), color: '#06b6d4' },
    { id: 'fom', label: 'Fixed O&M & Labor', annual_MUSD: r2(fixedOm_M), unitCost: r2((fixedOm_M * 1e6) / annualSaf_gal), color: '#8b5cf6' },
    { id: 'coprod', label: 'Diesel + Naphtha Credit', annual_MUSD: -r2(annualCoProduct_M), unitCost: -r2((annualCoProduct_M * 1e6) / annualSaf_gal), color: '#14b8a6', isCredit: true },
    ...(tea.safCredit45Z_USD_gal > 0
      ? [{ id: '45z', label: '45Z / LCFS Credit', annual_MUSD: -r2(annualPolicyCredit_M), unitCost: -r2(tea.safCredit45Z_USD_gal), color: '#22c55e', isCredit: true }]
      : []),
  ];

  const lcaBreakdown: LcaComponentItem[] = [
    { id: 'feed', label: 'Biogas Upstream / Avoided CH₄', value: r1(feedCI_gMJ), annual_ktCO2e: r2((feedCI_gMJ * annualFuelEnergy_MJ) / 1e9), color: feedCI_gMJ < 0 ? '#10b981' : '#f97316' },
    { id: 'elec', label: 'Electricity (PEM H₂ & Plant)', value: r1(elecCI_gMJ), annual_ktCO2e: r2((elecCI_gMJ * annualFuelEnergy_MJ) / 1e9), color: '#eab308' },
    { id: 'chem', label: 'Catalysts, Upgrading & T&D', value: r1(chemDistCI_gMJ), annual_ktCO2e: r2((chemDistCI_gMJ * annualFuelEnergy_MJ) / 1e9), color: '#06b6d4' },
    { id: 'emb', label: 'Embodied CAPEX Carbon', value: r1(embodiedCI_gMJ), annual_ktCO2e: r2((embodiedCI_gMJ * annualFuelEnergy_MJ) / 1e9), color: '#64748b' },
  ];

  const corsiaPass = ghgReduction_pct >= 50;

  // Exact After-Tax Minimum SAF Selling Price @ 10% IRR (net of Diesel/Naphtha co-products)
  const msp10Gross = computeMspAtTargetIRR(
    effectiveCapex_M,
    fixedOm_M + annualVarOpex_M - annualCoProduct_M,
    annualSaf_gal,
    n,
    tea.taxRate_pct,
    10.0
  );
  const msp10Net = msp10Gross - tea.safCredit45Z_USD_gal;
  const npv10 = computeNpvAtRate(effectiveCapex_M, annualNetCF_M, n, 10.0);

  return {
    plantId: 'BIOGAS_SAF',
    plantCode: model.plantCode,
    primaryMetricLabel: 'Minimum SAF Selling Price (MFSP)',
    primaryMetricUnit: '$/gal',
    primaryMetricGross: r2(mfspGross_gal),
    primaryMetricNet: r2(mfspNet_gal),
    mspAt10PctIRR_Gross: r2(msp10Gross),
    mspAt10PctIRR_Net: r2(msp10Net),
    npvAt10Pct_MUSD: npv10,
    secondaryMetricLabel: 'Volumetric & Mass SAF Cost',
    secondaryMetricValue: `$${r2(mfspGross_L)} /L · $${Math.round(mfspGross_t).toLocaleString()} /t SAF`,
    effectiveCapex_MUSD: effectiveCapex_M,
    annualizedCapex_MUSD: r2(annualizedCapex_M),
    annualFixedOpex_MUSD: r2(fixedOm_M),
    annualVarOpex_MUSD: r2(annualVarOpex_M),
    annualCreditsRevenue_MUSD: r2(annualPolicyCredit_M + annualCoProduct_M),
    annualGrossRevenue_MUSD: r2(annualGrossRevenue_M),
    annualNetOperatingCF_MUSD: r2(annualNetCF_M),
    crf: r4(crf),
    operatingHours_yr: Math.round(hoursYr),
    annualPrimaryOutput: Math.round(annualSaf_gal),
    annualPrimaryOutputLabel:
      annualSaf_gal >= 1e5
        ? `${r2(annualSaf_gal / 1e6)}M gal/yr (${r2(annualSaf_L / 1e6)}M L/yr)`
        : `${Math.round(annualSaf_gal).toLocaleString()} gal/yr (${Math.round(annualSaf_L).toLocaleString()} L/yr)`,
    annualCoProductText: `Co-products: ${annualDiesel_gal >= 1e5 ? `${r2(annualDiesel_gal / 1e6)}M` : Math.round(annualDiesel_gal).toLocaleString()} gal/yr RD + ${annualNaphtha_gal >= 1e5 ? `${r2(annualNaphtha_gal / 1e6)}M` : Math.round(annualNaphtha_gal).toLocaleString()} gal/yr Naphtha`,
    npv_MUSD: r2(cumDisc),
    irr_pct: computeIRR(effectiveCapex_M, annualNetCF_M, n),
    simplePayback_yr: simplePayback,
    discountedPayback_yr: discPayback,
    costBreakdown,
    lcaMetricLabel: 'Well-to-Wake Carbon Intensity',
    lcaMetricUnit: 'gCO₂e/MJ',
    lcaMetricValue: r1(totalWtW_CI),
    lcaBaselineValue: fossilBaselineCI,
    ghgReduction_pct,
    annualNetAbatement_ktCO2e: r2(annualNetAbatement_kt),
    abatementCost_USD_tCO2e: r1(abatementCost_tCO2e),
    complianceBadge:
      ghgReduction_pct >= 70
        ? 'CORSIA + IRA 45Z + EU ReFuelEU Qualified (≥70% GHG Cut)'
        : corsiaPass
        ? 'CORSIA + ASTM D7566 Eligible (≥50% GHG Cut)'
        : 'Below 50% GHG Cut — Lower Grid CI for PEM H₂',
    compliancePass: corsiaPass,
    lcaBreakdown,
    cashFlows,
  };
}

function r4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

/**
 * Full TEA/LCA calculation including live ±25% Sensitivity Tornado ranking!
 */
export function computeTeaLca(model: SolvedPlantModel, tea: TeaLcaBasis): TeaLcaResult {
  const base = evaluateCore(model, tea);
  const isSaf = model.plantId === 'BIOGAS_SAF';
  const isNanoCu = model.plantId === 'NANO_CU';

  // Helper to perturb CAPEX by cloning model nominal capex lightly
  const evalWithCapexScale = (factor: number) => {
    const scaledModel: SolvedPlantModel = {
      ...model,
      allCases: {
        ...model.allCases,
        NOMINAL: {
          ...model.allCases.NOMINAL,
          kpis: {
            ...model.allCases.NOMINAL.kpis,
            totalCapex_MUSD: model.allCases.NOMINAL.kpis.totalCapex_MUSD * factor,
          },
        },
      },
    };
    const res = evaluateCore(scaledModel, tea);
    // Also scale pilot-adjusted capex proportionally if pilot clamp was active
    const deltaCapex = (base.effectiveCapex_MUSD * (factor - 1) * base.crf * 1e6) / Math.max(1, base.annualPrimaryOutput);
    const deltaFom = (base.effectiveCapex_MUSD * (factor - 1) * (tea.fixedOmPctCapex / 100) * 1e6) / Math.max(1, base.annualPrimaryOutput);
    if (Math.abs(res.effectiveCapex_MUSD - base.effectiveCapex_MUSD) < 1e-4) {
      return r2(base.primaryMetricGross + deltaCapex + deltaFom);
    }
    return res.primaryMetricGross;
  };

  const cases: { name: string; lowLbl: string; highLbl: string; lowVal: number; highVal: number }[] = [
    {
      name: 'CAPEX / TIC (±25%)',
      lowLbl: '-25% CAPEX',
      highLbl: '+25% CAPEX',
      lowVal: evalWithCapexScale(0.75),
      highVal: evalWithCapexScale(1.25),
    },
    {
      name: 'Electricity Price (±25%)',
      lowLbl: `$${r1(tea.electricityPrice_USD_MWh * 0.75)}/MWh`,
      highLbl: `$${r1(tea.electricityPrice_USD_MWh * 1.25)}/MWh`,
      lowVal: evaluateCore(model, { ...tea, electricityPrice_USD_MWh: tea.electricityPrice_USD_MWh * 0.75 }).primaryMetricGross,
      highVal: evaluateCore(model, { ...tea, electricityPrice_USD_MWh: tea.electricityPrice_USD_MWh * 1.25 }).primaryMetricGross,
    },
    isSaf
      ? {
          name: 'Biogas Feedstock (±25%)',
          lowLbl: `$${r2(tea.biogasPrice_USD_MMBtu * 0.75)}/MMBtu`,
          highLbl: `$${r2(tea.biogasPrice_USD_MMBtu * 1.25)}/MMBtu`,
          lowVal: evaluateCore(model, { ...tea, biogasPrice_USD_MMBtu: tea.biogasPrice_USD_MMBtu * 0.75 }).primaryMetricGross,
          highVal: evaluateCore(model, { ...tea, biogasPrice_USD_MMBtu: tea.biogasPrice_USD_MMBtu * 1.25 }).primaryMetricGross,
        }
      : isNanoCu
      ? {
          name: 'NaBH₄ Reagent Price (±25%)',
          lowLbl: `$${r1((tea.nabh4Price_USD_kg ?? 48) * 0.75)}/kg`,
          highLbl: `$${r1((tea.nabh4Price_USD_kg ?? 48) * 1.25)}/kg`,
          lowVal: evaluateCore(model, { ...tea, nabh4Price_USD_kg: (tea.nabh4Price_USD_kg ?? 48) * 0.75 }).primaryMetricGross,
          highVal: evaluateCore(model, { ...tea, nabh4Price_USD_kg: (tea.nabh4Price_USD_kg ?? 48) * 1.25 }).primaryMetricGross,
        }
      : {
          name: 'Natural Gas / Steam (±25%)',
          lowLbl: `$${r2(tea.naturalGasPrice_USD_MMBtu * 0.75)}/MMBtu`,
          highLbl: `$${r2(tea.naturalGasPrice_USD_MMBtu * 1.25)}/MMBtu`,
          lowVal: evaluateCore(model, { ...tea, naturalGasPrice_USD_MMBtu: tea.naturalGasPrice_USD_MMBtu * 0.75 }).primaryMetricGross,
          highVal: evaluateCore(model, { ...tea, naturalGasPrice_USD_MMBtu: tea.naturalGasPrice_USD_MMBtu * 1.25 }).primaryMetricGross,
        },
    {
      name: 'Capacity Factor (±10% abs)',
      lowLbl: `${Math.min(98, tea.capacityFactor_pct + 8)}% CF`,
      highLbl: `${Math.max(50, tea.capacityFactor_pct - 10)}% CF`,
      lowVal: evaluateCore(model, { ...tea, capacityFactor_pct: Math.min(98, tea.capacityFactor_pct + 8) }).primaryMetricGross,
      highVal: evaluateCore(model, { ...tea, capacityFactor_pct: Math.max(50, tea.capacityFactor_pct - 10) }).primaryMetricGross,
    },
    {
      name: 'WACC / Discount Rate (±25%)',
      lowLbl: `${r1(tea.discountRate_pct * 0.75)}% WACC`,
      highLbl: `${r1(tea.discountRate_pct * 1.25)}% WACC`,
      lowVal: evaluateCore(model, { ...tea, discountRate_pct: tea.discountRate_pct * 0.75 }).primaryMetricGross,
      highVal: evaluateCore(model, { ...tea, discountRate_pct: tea.discountRate_pct * 1.25 }).primaryMetricGross,
    },
    {
      name: 'Fixed O&M % CAPEX (±25%)',
      lowLbl: `${r1(tea.fixedOmPctCapex * 0.75)}%/yr`,
      highLbl: `${r1(tea.fixedOmPctCapex * 1.25)}%/yr`,
      lowVal: evaluateCore(model, { ...tea, fixedOmPctCapex: tea.fixedOmPctCapex * 0.75 }).primaryMetricGross,
      highVal: evaluateCore(model, { ...tea, fixedOmPctCapex: tea.fixedOmPctCapex * 1.25 }).primaryMetricGross,
    },
  ];

  const sensitivity: SensitivityBar[] = cases
    .map((c) => ({
      parameter: c.name,
      lowLabel: c.lowLbl,
      highLabel: c.highLbl,
      lowMetric: c.lowVal,
      highMetric: c.highVal,
      baseMetric: base.primaryMetricGross,
      swing: r2(Math.abs(c.highVal - c.lowVal)),
    }))
    .sort((a, b) => b.swing - a.swing);

  return {
    ...base,
    sensitivity,
  };
}

export function exportTeaLcaCSV(res: TeaLcaResult, tea: TeaLcaBasis): void {
  const rows: string[][] = [
    ['SuperChE TEA & LCA Summary Report', res.plantCode],
    [],
    ['HEADLINE METRICS', 'Value', 'Unit'],
    [res.primaryMetricLabel + ' (Gross @ WACC)', String(res.primaryMetricGross), res.primaryMetricUnit],
    [res.primaryMetricLabel + ' (Net @ WACC)', String(res.primaryMetricNet), res.primaryMetricUnit],
    ['Minimum Selling Price @ 10% IRR (After-Tax Gross)', String(res.mspAt10PctIRR_Gross), res.primaryMetricUnit],
    ['Minimum Selling Price @ 10% IRR (After-Tax Net)', String(res.mspAt10PctIRR_Net), res.primaryMetricUnit],
    ['NPV @ 10% Discount Rate', String(res.npvAt10Pct_MUSD), '$M USD'],
    [res.secondaryMetricLabel, res.secondaryMetricValue, ''],
    ['Total Installed Cost (TIC)', String(res.effectiveCapex_MUSD), '$M USD'],
    ['NPV (at ' + tea.discountRate_pct + '% WACC)', String(res.npv_MUSD), '$M USD'],
    ['IRR', res.irr_pct !== null ? String(res.irr_pct) : 'N/A', '%'],
    ['Simple Payback', res.simplePayback_yr !== null ? String(res.simplePayback_yr) : 'N/A', 'years'],
    [res.lcaMetricLabel, String(res.lcaMetricValue), res.lcaMetricUnit],
    ['GHG Reduction / Net Capture Eff.', String(res.ghgReduction_pct), '%'],
    ['Annual Net CO2e Abated', String(res.annualNetAbatement_ktCO2e), 'ktCO2e/yr'],
    ['Abatement Cost', String(res.abatementCost_USD_tCO2e), '$/tCO2e'],
    [],
    ['COST BREAKDOWN', 'Annual ($M/yr)', `Unit Cost (${res.primaryMetricUnit})`],
    ...res.costBreakdown.map((c) => [c.label, String(c.annual_MUSD), String(c.unitCost)]),
    [],
    ['LCA BREAKDOWN', `Intensity (${res.lcaMetricUnit})`, 'Annual (ktCO2e/yr)'],
    ...res.lcaBreakdown.map((l) => [l.label, String(l.value), String(l.annual_ktCO2e)]),
    [],
    ['SENSITIVITY TORNADO', 'Low Case', 'High Case', `Swing (${res.primaryMetricUnit})`],
    ...res.sensitivity.map((s) => [s.parameter, `${s.lowLabel}: ${s.lowMetric}`, `${s.highLabel}: ${s.highMetric}`, String(s.swing)]),
  ];

  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SuperChE_${res.plantCode}_TEA_LCA.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
