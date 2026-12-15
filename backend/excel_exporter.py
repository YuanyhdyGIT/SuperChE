"""
SuperChE Master Plant Engineering Summary Workbook Exporter (.XLSX)
Generates a richly formatted, 12-sheet Microsoft Excel workbook containing ALL
engineering, process, 3D/piping, mechanical, safety, electrical, vendor, cost,
and TEA/LCA data for either Amine-CO2CCS or Biogas-SAF.
"""
from __future__ import annotations

import datetime
import io
from typing import Any, Dict, List, Optional

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

# Corporate EPC Styling Palette
NAVY_FILL = PatternFill("solid", fgColor="0F172A")
HDR_FILL = PatternFill("solid", fgColor="1E3A5F")
SUBHDR_FILL = PatternFill("solid", fgColor="E2E8F0")
ZEBRA_FILL = PatternFill("solid", fgColor="F8FAFC")
TOTAL_FILL = PatternFill("solid", fgColor="DBEAFE")
OK_FILL = PatternFill("solid", fgColor="DCFCE7")
WARN_FILL = PatternFill("solid", fgColor="FEF3C7")
CRIT_FILL = PatternFill("solid", fgColor="FEE2E2")
ACCENT_FILL = PatternFill("solid", fgColor="ECFEFF")

TITLE_FONT = Font(name="Calibri", size=14, bold=True, color="FFFFFF")
SUBTITLE_FONT = Font(name="Calibri", size=10, italic=True, color="CBD5E1")
SEC_FONT = Font(name="Calibri", size=11, bold=True, color="0F172A")
HDR_FONT = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
BODY_FONT = Font(name="Calibri", size=10, color="0F172A")
BOLD_FONT = Font(name="Calibri", size=10, bold=True, color="0F172A")
OK_FONT = Font(name="Calibri", size=10, bold=True, color="166534")
WARN_FONT = Font(name="Calibri", size=10, bold=True, color="92400E")
CRIT_FONT = Font(name="Calibri", size=10, bold=True, color="991B1B")

THIN_BORDER_SIDE = Side(style="thin", color="CBD5E1")
MED_NAVY_SIDE = Side(style="medium", color="1E3A5F")
CELL_BORDER = Border(left=THIN_BORDER_SIDE, right=THIN_BORDER_SIDE, top=THIN_BORDER_SIDE, bottom=THIN_BORDER_SIDE)
TOTAL_BORDER = Border(left=THIN_BORDER_SIDE, right=THIN_BORDER_SIDE, top=MED_NAVY_SIDE, bottom=MED_NAVY_SIDE)


def _banner(ws, title: str, subtitle: str, ncols: int) -> int:
    ncols = max(2, ncols)
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=ncols)
    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=ncols)
    c1 = ws.cell(1, 1, title)
    c1.font = TITLE_FONT
    c1.fill = NAVY_FILL
    c1.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[1].height = 28

    c2 = ws.cell(2, 1, subtitle)
    c2.font = SUBTITLE_FONT
    c2.fill = NAVY_FILL
    c2.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[2].height = 20
    return 4


def _section_header(ws, row: int, text: str, ncols: int) -> int:
    ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=max(2, ncols))
    c = ws.cell(row, 1, text)
    c.font = SEC_FONT
    c.fill = SUBHDR_FILL
    c.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[row].height = 22
    return row + 1


def _write_table(
    ws,
    start_row: int,
    headers: List[str],
    rows: List[List[Any]],
    num_formats: Optional[Dict[int, str]] = None,
    sum_cols: Optional[List[int]] = None,
    total_label: str = "TOTAL",
    freeze: bool = False,
) -> int:
    num_formats = num_formats or {}
    ws.row_dimensions[start_row].height = 24
    for col_idx, h in enumerate(headers, start=1):
        cell = ws.cell(start_row, col_idx, h)
        cell.font = HDR_FONT
        cell.fill = HDR_FILL
        cell.border = CELL_BORDER
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)

    cur_row = start_row + 1
    first_data_row = cur_row
    for r_i, row_vals in enumerate(rows):
        ws.row_dimensions[cur_row].height = 19
        is_zebra = r_i % 2 == 1
        for c_i, val in enumerate(row_vals, start=1):
            cell = ws.cell(cur_row, c_i, val)
            cell.font = BODY_FONT
            cell.border = CELL_BORDER
            if is_zebra:
                cell.fill = ZEBRA_FILL
            if isinstance(val, (int, float)) and not isinstance(val, bool):
                cell.alignment = Alignment(horizontal="right", vertical="center")
                if c_i in num_formats:
                    cell.number_format = num_formats[c_i]
            else:
                cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=False)
                sval = str(val).upper()
                if sval in ("CRITICAL", "YES - CRITICAL", "SIL-3", "TRIP", "CLOSE"):
                    cell.fill = CRIT_FILL
                    cell.font = CRIT_FONT
                    cell.alignment = Alignment(horizontal="center", vertical="center")
                elif sval in ("WARNING", "SIL-2", "OPEN", "HIGH"):
                    cell.fill = WARN_FILL
                    cell.font = WARN_FONT
                    cell.alignment = Alignment(horizontal="center", vertical="center")
                elif sval in ("OK", "PASS", "CLOSED"):
                    cell.fill = OK_FILL
                    cell.font = OK_FONT
                    cell.alignment = Alignment(horizontal="center", vertical="center")
        cur_row += 1

    last_data_row = cur_row - 1
    if sum_cols and last_data_row >= first_data_row:
        ws.row_dimensions[cur_row].height = 22
        for c_i in range(1, len(headers) + 1):
            cell = ws.cell(cur_row, c_i, "")
            cell.fill = TOTAL_FILL
            cell.font = BOLD_FONT
            cell.border = TOTAL_BORDER
            if c_i == 1:
                cell.value = total_label
                cell.alignment = Alignment(horizontal="left", vertical="center")
            elif c_i in sum_cols:
                col_ltr = get_column_letter(c_i)
                cell.value = f"=SUM({col_ltr}{first_data_row}:{col_ltr}{last_data_row})"
                cell.alignment = Alignment(horizontal="right", vertical="center")
                if c_i in num_formats:
                    cell.number_format = num_formats[c_i]
        cur_row += 1

    if freeze:
        ws.freeze_panes = f"A{start_row + 1}"
        if last_data_row >= first_data_row:
            ws.auto_filter.ref = f"A{start_row}:{get_column_letter(len(headers))}{last_data_row}"

    return cur_row + 1


def _autofit(ws, min_w: int = 10, max_w: int = 44) -> None:
    widths: Dict[int, int] = {}
    for row in ws.iter_rows(min_row=3, values_only=False):
        for cell in row:
            if cell.value is None:
                continue
            txt = str(cell.value)
            if txt.startswith("="):
                txt = "123,456.78"
            ln = max(len(line) for line in txt.split("\n"))
            widths[cell.column] = max(widths.get(cell.column, min_w), ln + 3)
    for col_idx, w in widths.items():
        ws.column_dimensions[get_column_letter(col_idx)].width = min(max_w, max(min_w, w))
    ws.views.sheetView[0].showGridLines = True


def generate_master_excel_workbook(payload: Dict[str, Any]) -> bytes:
    """Builds the complete 12-sheet SuperChE Master Engineering Summary Workbook (.xlsx)."""
    model: Dict[str, Any] = payload.get("model", payload)
    plant_id: str = model.get("plantId", "AMINE_CO2CCS")
    plant_code: str = model.get("plantCode", "Amine-CO2CCS")
    plant_title: str = model.get("plantTitle", f"SuperChE {plant_code} Plant")
    case_id: str = model.get("activeCaseId", "NOMINAL")
    basis: Dict[str, Any] = model.get("basis", {})
    active: Dict[str, Any] = model.get("active", {})
    all_cases: Dict[str, Any] = model.get("allCases", {})
    case_defs: List[Dict[str, Any]] = model.get("caseDefinitions", [])
    kpis: Dict[str, Any] = active.get("kpis", {})
    equipment: List[Dict[str, Any]] = active.get("equipment", [])
    streams: List[Dict[str, Any]] = active.get("streams", [])
    packages: List[Dict[str, Any]] = active.get("packages", [])
    tie_points: List[Dict[str, Any]] = active.get("tiePoints", [])
    clashes: List[Dict[str, Any]] = active.get("clashes", [])

    tea_basis: Dict[str, Any] = payload.get("teaBasis", {})
    tea: Dict[str, Any] = payload.get("teaLca", {})
    vessels: List[Dict[str, Any]] = payload.get("asmeVessels", [])
    reliefs: List[Dict[str, Any]] = payload.get("reliefs", [])
    ce_matrix: Dict[str, Any] = payload.get("ceMatrix", {})
    sld: Dict[str, Any] = payload.get("electricalSld", {})
    spool_bom: List[Dict[str, Any]] = payload.get("spoolBom", [])
    instruments: List[Dict[str, Any]] = payload.get("instruments", [])
    cost_est: Dict[str, Any] = payload.get("costEstimate", {})
    references: List[Dict[str, Any]] = payload.get("references", [])
    open_points: List[Dict[str, Any]] = payload.get("openPoints", [])
    final_review: Dict[str, Any] = payload.get("finalReview", {})
    epc_schedule: Dict[str, Any] = payload.get("epcSchedule", {})
    branch: Dict[str, Any] = payload.get("branch", {})

    is_saf = plant_id == "BIOGAS_SAF"
    is_dac = plant_id == "DAC_TSA"
    is_nanocu = plant_id == "NANO_CU"
    now_str = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
    rev_str = f"{branch.get('revCode', 'REV 0A')} ({branch.get('gate', 'IFR')})"
    banner_sub = f"SuperChE Digital Plant SSOT · Case: {case_id} · {rev_str} · Generated {now_str}"

    wb = Workbook()

    # =========================================================================
    # SHEET 00 (TAB #1): KEY PARAMETERS (PROCESS, KINETICS, CAPEX, OPEX, NPV, MSP @ 10% IRR)
    # =========================================================================
    ws_kp = wb.active
    ws_kp.title = "Key Parameters"
    r_kp = _banner(
        ws_kp,
        f"Key Parameters Summary — {plant_title}",
        f"{banner_sub} · Consolidated Process Conditions, Kinetics, CAPEX, OPEX, NPV & Minimum Selling Price @ 10% IRR",
        5,
    )

    def _write_kp_rows(start_r: int, rows_data: List[List[Any]], highlight_rows: Optional[Dict[int, tuple]] = None) -> int:
        highlight_rows = highlight_rows or {}
        cur = start_r
        for idx_r, rv in enumerate(rows_data):
            ws_kp.row_dimensions[cur].height = 20
            is_z = idx_r % 2 == 1
            for c_i, val in enumerate(rv, start=1):
                cell = ws_kp.cell(cur, c_i, val)
                cell.font = BODY_FONT
                cell.border = CELL_BORDER
                if is_z:
                    cell.fill = ZEBRA_FILL
                if c_i == 3 and (isinstance(val, (int, float)) or (isinstance(val, str) and val.startswith("="))):
                    cell.alignment = Alignment(horizontal="right", vertical="center")
                else:
                    cell.alignment = Alignment(horizontal="left", vertical="center")
            if idx_r in highlight_rows:
                fill_hl, font_hl, num_fmt = highlight_rows[idx_r]
                for c_i in range(1, 6):
                    ws_kp.cell(cur, c_i).fill = fill_hl
                    ws_kp.cell(cur, c_i).font = font_hl
                if num_fmt:
                    ws_kp.cell(cur, 3).number_format = num_fmt
            cur += 1
        return cur + 1

    # Table Header for Key Parameters
    kp_headers = ["Category", "Parameter", "Value", "Unit", "Basis / Formula / Literature Ref"]
    ws_kp.row_dimensions[r_kp].height = 24
    for c_i, h in enumerate(kp_headers, start=1):
        c = ws_kp.cell(r_kp, c_i, h)
        c.font = HDR_FONT
        c.fill = HDR_FILL
        c.border = CELL_BORDER
        c.alignment = Alignment(horizontal="center", vertical="center")
    ws_kp.freeze_panes = f"A{r_kp + 1}"
    r_kp += 1

    # --- SECTION 1: PROCESS CONDITIONS ---
    r_kp = _section_header(ws_kp, r_kp, "1. Process Conditions & Plant Operating Basis", 5)
    if is_nanocu:
        kgd = float(basis.get("nanoCuTarget_kgd", 100))
        rxn_t = float(basis.get("nanoCuReactionTemp_C", 40))
        q_t = float(basis.get("nanoCuQuenchTemp_C", -10))
        ratio = float(basis.get("nabh4ToCuRatio", 3.4))
        yld = float(basis.get("nanoCuYield_pct", 92))
        rec = float(basis.get("nanoCuSolventRecycle_pct", 92))
        mode = str(basis.get("nanoCuProductMode", "ORGANIC_INK"))
        proc_rows = [
            ["Process Target", "Nominal Nano-Cu Production Capacity", kgd, "kg/day", f"{round(kgd * 365 * 0.9, 0):,.0f} kg/yr @ 90% CF ({kpis.get('co2Captured_tph', 4.17)} kg/h)"],
            ["Feedstock Chemistry", "Copper Precursor & Reducing Agent Ratio", ratio, "mol NaBH₄/Cu", "CuCl₂·2H₂O + dry 2.0 M NaBH₄ in anhydrous triglyme (US 9,378,861 B2)"],
            ["Process Condition", "Isothermal Reduction Reactor Temp (R-201)", rxn_t, "°C", f"Rapid Cu(II)→NaBH₄ addition (<5 min); locks {kpis.get('specificReboilerDuty_GJpt', 3.1)} nm Cu(0) NPs"],
            ["Process Condition", "Cryogenic Quench Temperature (E-201 / V-202)", q_t, "°C", "Immediate 10-min quench arresting Ostwald ripening (-20 °C brine)"],
            ["Process Condition", "Cu Recovery Yield / Closed-Loop Solvent Recycle", f"{yld:g}% Yield / {rec:g}% Recycle", "%", "0.15 bara vacuum triglyme (C-401) + hexane/toluene (C-402) + 4A sieve"],
            ["Product Mode", "Final Product Formulation & Cold Storage (TK-301)", "Dry Metallic Cu Powder (94% Cu)" if mode == "DRY_POWDER" else "Organic Cu NP Ink (22% Cu, -5 °C Ar)", "spec", "XRD pure metallic Cu(0), zero Cu₂O/CuCl₂, positive 99.999% Ar"],
            ["Utilities", "Solvent Recovery Thermal Duty / Heating Steam", f"{kpis.get('reboilerDuty_MW', 0)} MWth / {kpis.get('lpSteamFlow_tph', 0)} t/h", "MW / t/h", "C-401 vacuum column (145 °C @ 0.15b) & C-402 wash column"],
            ["Utilities", "Cryo Quench Refrigeration Duty (CH-501)", round(float(kpis.get("heatPumpDuty_MW", 0)) * 1000, 1), "kWth", "-20 °C glycol-brine chiller serving E-201 & TK-301"],
            ["Utilities", "Total Electrical Power Demand (SWG-601)", round(float(kpis.get("totalPower_MW", 0)) * 1000, 1), "kWe", "Class I Div 1 Group B (H₂/Hexane) pressurized E-House"],
            ["Utilities", "Cooling Water Duty / Circulation (CT-501)", f"{kpis.get('coolingDuty_MW', 0)} MWth / {kpis.get('cwCirculation_m3h', 0)} m³/h", "MW / m³/h", f"Closed-loop CW ({basis.get('cwSupplyTemp_C', 28)} °C, ΔT {basis.get('cwDeltaT_C', 10)} °C)"],
            ["Operating Basis", "Plant Capacity Factor / Operating Hours", float(tea_basis.get("capacityFactor_pct", 90)), "%", f"{tea.get('operatingHours_yr', 7884)} h/yr (Design Margin +{basis.get('designMargin_pct', 15)}%)"],
        ]
    elif is_dac:
        is_liq = basis.get("co2ExportMode") == "LIQUEFACTION_MINUS28C"
        amb_ppm = float(basis.get("ambientCO2_ppm", 450))
        amb_t = float(basis.get("ambientTemp_C", 15))
        amb_rh = float(basis.get("ambientRH_pct", 75))
        dac_cap = float(basis.get("dacCaptureFrac_pct", 60))
        dac_heat = float(basis.get("dacThermalEnergy_GJpt", 8.0))
        proc_rows = [
            ["Process Target", "Nominal DAC CO₂ Removal Capacity", float(basis.get("dacTarget_tpd", 100)), "TPD", f"{round(float(basis.get('dacTarget_tpd', 100)) * 365 * 0.9 / 1000, 1)} ktCO₂/yr @ 90% CF"],
            ["Ambient Air", "Feedstock Ambient Air CO₂ Concentration", amb_ppm, "ppmv", "Atmospheric Air feedstock (0.0687 wt% CO₂ @ 450 ppmv)"],
            ["Ambient Air", "Design Ambient Air Temp / Relative Humidity", f"{amb_t:g} °C / {amb_rh:g}% RH", "°C / %", "Governs psychrometric moisture & atmospheric H₂O harvest"],
            ["Process Condition", "Design Air Contactor CO₂ Capture Efficiency", dac_cap, "%", "Ultra-low ΔP (180 Pa) axial fan array B-101"],
            ["Process Condition", "TVSA Regeneration Temperature (A-102)", float(basis.get("desorptionTemp_C", 95)), "°C", "Low-grade heat; <115 °C prevents solid-amine oxidation"],
            ["Process Condition", "TVSA Desorption Vacuum Pressure (VP-201)", float(basis.get("desorptionVac_bara", 0.2)), "bara", "Oil-free dry screw vacuum extraction skid"],
            ["Process Condition", "CO₂ Export Mode & Battery-Limit Spec", "Liquefaction (-28 °C / 15.5 bara)" if is_liq else f"Dense-Phase Pipeline ({basis.get('pipelineExportP_bara', 150)} bara / 38 °C)", "spec", "Dry <30 ppmv H₂O via 3A Mol-Sieve Dryer D-401"],
            ["Energy Integration", "High-Temp Heat Pump Electrification (HP-301)", "ENABLED (90% heat @ COP 2.8)" if basis.get("dacHeatPumpEnabled", True) else "BYPASSED (Waste Heat / Boiler)", "mode", "Upgrades condenser waste heat to 105 °C"],
            ["Utilities", "Desorption Thermal Duty / Specific Regen Duty", f"{kpis.get('reboilerDuty_MW', 0)} MWth ({dac_heat:g} GJ/tCO₂)", "MWth", f"Aux Trim Steam: {kpis.get('lpSteamFlow_tph', 0)} t/h"],
            ["Utilities", "Total Electrical Power Demand", float(kpis.get("totalPower_MW", 0)), "MWe", f"Base Electric: {basis.get('dacElecEnergy_kWhpt', 450)} kWh/t + HP"],
            ["Utilities", "Cooling Water Duty / Supply / ΔT", f"{kpis.get('coolingDuty_MW', 0)} MWth ({basis.get('cwSupplyTemp_C', 28)} °C, ΔT {basis.get('cwDeltaT_C', 10)} °C)", "MWth", "Atmospheric water harvest offsets CT make-up!"],
            ["Operating Basis", "Plant Capacity Factor / Operating Hours", float(tea_basis.get("capacityFactor_pct", 90)), "%", f"{tea.get('operatingHours_yr', 7884)} h/yr (Design Margin +{basis.get('designMargin_pct', 15)}%)"],
        ]
    elif is_saf:
        proc_rows = [
            ["Process Feed", "Raw Biogas Feed Flowrate", float(basis.get("biogasFlow_Nm3h", 10000)), "Nm³/h", "Nominal (100%) design basis"],
            ["Process Feed", "Biogas Methane (CH₄) Content", float(basis.get("biogasCH4_volPct", 60)), "vol%", "Balance ~39.5% CO₂ + 0.5% H₂O (Marchese 2020)"],
            ["Process Mode", "Hydrocracker Product Slate", str(basis.get("safProductMode", "MAX_SAF")), "mode", "MAX_SAF (72% Jet-A1) or MAX_DIESEL_SAF (52% SAF)"],
            ["Process Condition", "Biogas Compressor Discharge Pressure (K-101)", 26.0, "bara", "3-stage centrifugal w/ intercooling"],
            ["Process Condition", "ATR / Dry Reformer Outlet Temperature (R-201)", float(basis.get("reformerTemp_C", 880)), "°C", "Rostrup-Nielsen (2011) syngas reforming window"],
            ["Process Condition", "ATR / Dry Reformer Operating Pressure (R-201)", 24.5, "bara", "Upstream of 42 bara HP Steam WHB (E-201)"],
            ["Process Condition", "Cobalt FT Synthesis Reactor Temp / Press (R-301)", f"225 °C / {basis.get('ftPressure_bara', 22)} bara", "°C / bara", "Dry (2002) & de Klerk (2011) LTFT window"],
            ["Process Condition", "FT Wax Hydrocracker Temp / Press (R-401)", "350 °C / 45 bara", "°C / bara", "Isomerization & selective jet-range hydrocracking"],
            ["Process Condition", "Green H₂ PEM Electrolyzer Boost (EL-601)", float(basis.get("greenH2Boost_MW", 18)) if basis.get("greenH2BoostEnabled", True) else 0.0, "MWe", "Boosts carbon utilization from 39% -> 52%+"],
            ["Utilities", "Cooling Water Supply / Range ΔT", f"{basis.get('cwSupplyTemp_C', 28)} °C / ΔT {basis.get('cwDeltaT_C', 10)} °C", "°C", f"CW Circ: {kpis.get('cwCirculation_m3h', 0)} m³/h ({kpis.get('coolingDuty_MW', 0)} MWth)"],
            ["Plant Performance", "Nominal Jet-A1 SAF Output", float(kpis.get("co2Captured_tpd", 0)), "TPD", kpis.get("primaryProductValue", "")],
            ["Plant Performance", "Overall Carbon Utilization / LHV Efficiency", f"{kpis.get('captureEfficiency_pct', 0)}% C / {kpis.get('specificReboilerDuty_GJpt', 0)}% LHV", "%", "Biogas + Green H₂ to C5+ liquid fuels"],
            ["Plant Performance", "Net Electrical Power / Steam Gen (STG)", f"{kpis.get('totalPower_MW', 0)} MWe / {kpis.get('lpSteamFlow_tph', 0)} t/h", "MWe / t/h", "Net of Heat-Recovery Steam Turbine ST-501"],
            ["Operating Basis", "Plant Capacity Factor / Operating Hours", float(tea_basis.get("capacityFactor_pct", 90)), "%", f"{tea.get('operatingHours_yr', 7884)} h/yr (Design Margin +{basis.get('designMargin_pct', 15)}%)"],
        ]
    else:
        is_liq = basis.get("co2ExportMode") == "LIQUEFACTION_MINUS28C"
        proc_rows = [
            ["Process Feed", "Nominal Flue Gas Flowrate", float(basis.get("flueGasFlow_tph", 125)), "t/h", "Nominal (100%) design basis"],
            ["Process Feed", "Flue Gas CO₂ Concentration", float(basis.get("flueGasCO2_wtPct", 18.5)), "wt%", "Industrial point-source flue gas (NETL 2023)"],
            ["Process Feed", "Flue Gas Inlet Temperature / Pressure", f"{basis.get('flueGasTemp_C', 110)} °C / 1.05 bara", "°C / bara", "Quenched to 40 °C in Direct Contact Cooler C-101"],
            ["Process Target", "CO₂ Capture Efficiency Target", float(basis.get("captureTarget_pct", 90)), "%", f"Nominal Captured: {kpis.get('co2Captured_tpd', 500)} TPD ({kpis.get('co2Captured_tph', 20.8)} t/h)"],
            ["Process Condition", "Absorber Column Operating Temp / Press (C-102)", "44–52 °C / 1.10 bara", "°C / bara", "Counter-current structured packing (Mellapak 250Y)"],
            ["Process Condition", "Stripper Column Pressure / Reboiler Temp (C-103)", f"{basis.get('stripperPressure_bara', 1.9)} bara / ~120 °C", "bara / °C", "Maintained <122 °C to suppress MEA thermal degradation"],
            ["Process Condition", "CO₂ Export Mode & Battery-Limit Spec", "Liquefaction (-28 °C / 15.5 bara)" if is_liq else f"Dense-Phase Pipeline ({basis.get('pipelineExportP_bara', 150)} bara / 38 °C)", "spec", "Dry <30 ppmv H₂O via Mol-Sieve Dryer D-601"],
            ["Energy Integration", "MVR Heat Pump Enabled / Reboiler Share", f"{'YES' if basis.get('heatPumpEnabled', True) else 'NO'} ({basis.get('heatPumpShare_pct', 35)}% share)", "%", f"COP = {basis.get('heatPumpCOP', 3.2)}; saves {kpis.get('steamSavedByHP_pct', 0)}% LP steam"],
            ["Utilities", "Reboiler Duty / Net LP Steam Demand", f"{kpis.get('reboilerDuty_MW', 0)} MWth / {kpis.get('lpSteamFlow_tph', 0)} t/h", "MW / t/h", "3.5 bara saturated LP steam (T_sat = 138.9 °C)"],
            ["Utilities", "Total Electrical Power (incl. CO₂ Train)", float(kpis.get("totalPower_MW", 0)), "MWe", f"CO₂ Compression/Conditioning: {kpis.get('co2CondPower_MW', 0)} MWe"],
            ["Utilities", "Cooling Water Duty / Supply / ΔT", f"{kpis.get('coolingDuty_MW', 0)} MWth ({basis.get('cwSupplyTemp_C', 28)} °C, ΔT {basis.get('cwDeltaT_C', 10)} °C)", "MWth", f"CW Circulation: {kpis.get('cwCirculation_m3h', 0)} m³/h"],
            ["Operating Basis", "Plant Capacity Factor / Operating Hours", float(tea_basis.get("capacityFactor_pct", 90)), "%", f"{tea.get('operatingHours_yr', 7884)} h/yr (Design Margin +{basis.get('designMargin_pct', 15)}%)"],
        ]
    r_kp = _write_kp_rows(r_kp, proc_rows)

    # --- SECTION 2: KINETICS, MASS TRANSFER & THERMODYNAMIC PARAMETERS ---
    r_kp = _section_header(ws_kp, r_kp, "2. Reaction Kinetics, Mass Transfer & Thermodynamic Parameters", 5)
    if is_nanocu:
        kin_rows = [
            ["Reaction Stoichiometry", "Primary Liquid-Phase Reduction", "CuCl₂·2H₂O + NaBH₄ → Cu(0) + NaCl + NaBO₂ + H₂", "reaction", "US 9,378,861 B2 Ex. I; excess NaBH₄ quenched by DI H₂O in M-302"],
            ["Dual-Ligand System", "Capping Surfactants & Ratio", f"DBEDA + n-Nonylamine ({basis.get('nanoCuLigandRatio', 1.25)}:1 v/v)", "ligands", "Bidentate chelating + C9 steric barrier preventing oxidation (Kanninen 2008)"],
            ["Nucleation Kinetics", "Order of Addition & Mixing Time", "Cu(II) Solution → NaBH₄ Solution (< 5 min)", "protocol", "Burst nucleation at high supersaturation; total reaction 20 min"],
            ["Size-Temperature Law", "Particle Diameter vs. Reaction Temp", f"{kpis.get('specificReboilerDuty_GJpt', 3.1)} nm @ {basis.get('nanoCuReactionTemp_C', 40)} °C", "nm", "30–45 °C → 1–5 nm (100–150 °C fusion); 45–50 °C → 5–10 nm (150–200 °C)"],
            ["Reaction Enthalpy", "Exothermic Cu(II) Borohydride Reduction (ΔH_rxn)", -260.0, "kJ/mol Cu", "Removed isothermally via R-201 jacket & E-201 -10 °C quench"],
            ["Solid-Liquid Sep.", "3-Stage Inertized Centrifugation & Sonication", "1,000 RPM (20 / 10 min) · 20 kHz Ultrasonic", "unit op", "CF-301 (Triglyme), M-301/CF-302 (Hexane/DCHA), M-302/CF-303 (Toluene/H₂O)"],
            ["H₂ Safety Kinetics", "Stage-3 Excess NaBH₄ Hydrolysis Gas", "4 mol H₂ / mol excess NaBH₄ (<1 vol% in Ar)", "safety", "Continuous 99.999% Ar sweep to Thermal Oxidizer V-501 (99.9% DRE)"],
            ["Solvent Dehydration", "4A Molecular Sieve Recycled Triglyme Spec", "< 30 ppmw H₂O", "dryness", "Prevents premature NaBH₄ hydrolysis in V-102 (Karl-Fischer AT-404)"],
            ["Thermodynamics", "Property Package / EOS Basis", "NRTL / PRSV + CoolProp Helmholtz Solvents", "EOS", "Verified in CoolProp 8.1, DWSIM & Aspen HYSYS V14"],
        ]
    elif is_dac:
        kin_rows = [
            ["Sorbent Chemistry", "Solid Sorbent Material", "Amine-Functionalized Porous Monolith / Cellulose", "sorbent", "Climeworks / Svante / NETL 2022 solid-amine TVSA"],
            ["Adsorption Isotherm", "Isotherm Model", "Temperature-Dependent Toth + Water Co-Adsorption", "model", "Sabatino et al. (2021, Joule 5:2047)"],
            ["Sorbent Capacity", "Cyclic CO₂ Working Capacity (Δq)", float(basis.get("sorbentWorkingCap_molkg", 1.2)), "mol CO₂/kg", f"Effective swing between {float(basis.get('ambientCO2_ppm', 450)):g} ppm/{float(basis.get('ambientTemp_C', 15)):g}°C & {float(basis.get('desorptionVac_bara', 0.2)):g}b/{float(basis.get('desorptionTemp_C', 95)):g}°C"],
            ["Adsorption Kinetics", "Linear Driving Force (LDF) Rate Constant k_LDF", 0.0025, "s⁻¹", "Fast monolithic diffusion; low channel ΔP (180 Pa)"],
            ["Adsorption Kinetics", "Isosteric Heat of CO₂ Adsorption (ΔH_ads)", -70.0, "kJ/mol CO₂", "Chemisorption carbamate/bicarbonate (~1.59 GJ/tCO₂)"],
            ["Adsorption Kinetics", "Water Co-Adsorption Enthalpy (ΔH_H2O)", -46.0, "kJ/mol H₂O", f"Co-adsorbed H₂O at {float(basis.get('ambientRH_pct', 75)):g}% RH drives latent desorption load"],
            ["Cycle Timing", "Full TVSA Cycle Duration (Ads / Des / Cool)", f"{basis.get('sorbentCycle_min', 60)} min (35 / 15 / 10 min)", "min", "3-bank staggered operation for continuous CO₂ flow"],
            ["Sorbent Kinetics", "Activation Energy for Desorption (Ea_des)", 54.0, "kJ/mol", "Thermally driven carbamate bond cleavage at 95 °C"],
            ["Sorbent Degradation", "Sorbent Oxidative Degradation / Replacement", 1.8, "kg/tCO₂", "3-yr bed life; N₂ purge guard (V-601) when O₂>0.5%"],
            ["Specific Energy", "Specific Regeneration Duty / Electric Demand", f"{basis.get('dacThermalEnergy_GJpt', 8.0)} GJth/t | {basis.get('dacElecEnergy_kWhpt', 450)} kWhe/t", "GJ/t | kWh/t", "Solid-amine TVSA design basis (NETL 2022 / Sabatino 2021)"],
            ["Thermodynamics", "Property Package / EOS Basis", "Peng-Robinson / PRSV + Span-Wagner CO₂", "EOS", "Verified in CoolProp 8.1, DWSIM & Aspen HYSYS V14"],
        ]
    elif is_saf:
        kin_rows = [
            ["Reforming Kinetics", "ATR / Dry Reforming Catalyst", "Ni / MgAl₂O₄", "catalyst", "High coking resistance (Rostrup-Nielsen 2011)"],
            ["Reforming Kinetics", "CH₄ Reforming Activation Energy (Ea)", 106.0, "kJ/mol", "Xu & Froment (1989) LHHW intrinsic kinetics"],
            ["Reforming Kinetics", "Steam-to-Carbon (S/C) & Syngas H₂/CO Ratio", "S/C = 1.45 | H₂/CO = 2.05", "mol/mol", "Tuned for Cobalt LTFT stoichiometry"],
            ["FT Synthesis Kinetics", "Fischer-Tropsch Catalyst", "Co / Al₂O₃ (Pt-promoted)", "catalyst", "Low-Temperature FT (Dry 2002; de Klerk 2011)"],
            ["FT Synthesis Kinetics", "FT Activation Energy (Ea) / Reaction Enthalpy", "Ea = 95 kJ/mol | ΔH = -165 kJ/mol CO", "kJ/mol", "Yates & Satterfield (1991) Co-FT Langmuir-Hinshelwood"],
            ["FT Synthesis Kinetics", "FT Overall CO Conversion", float(basis.get("ftCOConversion_pct", 78)), "%", "User-editable design basis (w/ tailgas recycle)"],
            ["FT Synthesis Kinetics", "Anderson-Schulz-Flory Chain Growth (α_ASF)", 0.90, "dimensionless", "Maximizes C10–C24 wax/distillate for Jet-A1 yield"],
            ["FT Synthesis Kinetics", "FT Reactor Gas Hourly Space Velocity (GHSV)", 1800, "h⁻¹", "Multi-tubular fixed-bed boiling-water reactor R-301"],
            ["Hydrocracking Kinetics", "Wax Hydrocracking / Isomerization Catalyst", "Pt / SAPO-11 & Zeolite", "catalyst", "Mild hydrocracking (350 °C, 45 bara, LHSV = 1.5 h⁻¹)"],
            ["Hydrocracking Kinetics", "Jet-A1 SAF Mass Selectivity (C8–C16 Cut)", 72.0 if basis.get("safProductMode", "MAX_SAF") == "MAX_SAF" else 52.0, "wt%", "ASTM D7566 Annex A1 FT-SPK (Freeze Pt ≤ -47 °C)"],
            ["Electrolysis Kinetics", "PEM Electrolyzer Specific Energy / Eff.", "52 kWh/kg H₂ (65% LHV)", "kWh/kg", "IRENA (2022) PEM stack @ 2.0 A/cm², 28 bara"],
            ["Thermodynamics", "Property Package / EOS Basis", "PR-BM / PRSV + CoolProp", "EOS", "Verified in DWSIM (PR) & Aspen HYSYS V14 (PRSV)"],
        ]
    else:
        lean_l = float(basis.get("leanLoading", 0.22))
        rich_l = float(basis.get("richLoading", 0.48))
        kin_rows = [
            ["Solvent Chemistry", "Aqueous Amine Solvent Concentration (MEA)", float(basis.get("amineConc_wtPct", 30)), "wt%", "Industry benchmark monoethanolamine (NETL 2023)"],
            ["Solvent Loading", "Lean Amine CO₂ Loading (α_L)", lean_l, "mol CO₂/mol MEA", "Stripper bottoms equilibrium (1.9 bara / 120 °C)"],
            ["Solvent Loading", "Rich Amine CO₂ Loading (α_R)", rich_l, "mol CO₂/mol MEA", "Absorber sump outlet (52 °C / 1.1 bara)"],
            ["Solvent Loading", "Net Cyclic Capacity (Δα = α_R - α_L)", round(rich_l - lean_l, 3), "mol/mol", "Governs amine circulation rate & pump/HX sizing"],
            ["Reaction Kinetics", "MEA–CO₂ Zwitterion Rate Constant k₂ (40 °C)", 7600, "m³/(kmol·s)", "Versteeg et al. (1996); fast pseudo-first-order regime"],
            ["Reaction Kinetics", "MEA–CO₂ Activation Energy (Ea)", 41.2, "kJ/mol", "Arrhenius temperature dependence (Rochelle 2009)"],
            ["Reaction Kinetics", "Heat of CO₂ Absorption in 30 wt% MEA (ΔH_abs)", -85.0, "kJ/mol CO₂", "Exothermic carbamate formation (~1.93 GJ/tCO₂)"],
            ["Thermal / Mass Trans.", "Specific Reboiler Duty (SRD)", float(basis.get("specificReboilerDuty_GJpt", 3.2)), "GJ/tCO₂", "Base SRD adjusted for Cross-HX approach ΔT"],
            ["Thermal / Mass Trans.", "Rich/Lean Cross-HX Approach ΔT (E-101)", float(basis.get("crossApproachDT_C", 10)), "°C", "Plate-and-frame HX (U = 1.85 kW/m²·K)"],
            ["Mass Transfer", "Structured Packing HETP / Specific Area", "HETP 0.85 m | 250 m²/m³", "Mellapak 250Y", "C-102 Absorber & C-103 Stripper packing basis"],
            ["Solvent Degradation", "MEA Make-Up / Oxidative Degradation Rate", 1.5, "kg MEA/tCO₂", "Thermal reclaiming + caustic neutralization"],
            ["Thermodynamics", "Property Package / EOS Basis", "ENRTL-RK / NRTL + Span-Wagner CO₂", "EOS", "Verified in CoolProp 8.1, DWSIM & Aspen HYSYS V14"],
        ]
    r_kp = _write_kp_rows(r_kp, kin_rows)

    # --- SECTION 3: CAPEX SUMMARY ---
    r_kp = _section_header(ws_kp, r_kp, "3. Capital Expenditure (CAPEX — AACE Class 3 / Class 2)", 5)
    capex_M = float(tea.get("effectiveCapex_MUSD", kpis.get("totalCapex_MUSD", 0)))
    pec_M = round(sum(float(e.get("capex_kUSD", 0)) for e in equipment) / 1000.0, 2)
    direct_c3_M = round(float(cost_est.get("directTotal_c3", 0)) / 1000.0, 2)
    indirect_c3_M = round(float(cost_est.get("indirectTotal_c3", 0)) / 1000.0, 2)
    conting_c3_M = round(float(cost_est.get("contingency_c3", 0)) / 1000.0, 2)
    c2_M = float(cost_est.get("totalCapex_c2_MUSD", capex_M))
    annual_out = max(1.0, float(tea.get("annualPrimaryOutput", 1)))
    spec_capex = (
        round((capex_M * 1e6) / max(1.0, float(kpis.get("co2Captured_tpd", 100))), 0)
        if is_nanocu
        else round((capex_M * 1e6) / max(1.0, float(kpis.get("co2Captured_tpd", 1))), 0)
        if not is_saf
        else round((capex_M * 1e6) / annual_out, 2)
    )

    capex_start = r_kp
    capex_rows = [
        ["CAPEX", "Purchased Equipment Cost (PEC)", pec_M, "$M USD", "Sum of all sized equipment items (Sheet 05)"],
        ["CAPEX", "Total Direct Field Costs (Class 3)", direct_c3_M, "$M USD", "Equipment + piping + civil + E&I installation"],
        ["CAPEX", "Indirects (EPCM, CM, Freight — Class 3)", indirect_c3_M, "$M USD", "Engineering, procurement & construction mgmt"],
        ["CAPEX", "Project Contingency (20% Class 3)", conting_c3_M, "$M USD", "AACE Class 3 (-20% / +30%) allowance"],
        ["CAPEX", "Total Installed Cost (TIC — Effective TEA CAPEX)", capex_M, "$M USD", f"AACE Class 2 MTO Ref: ${c2_M}M USD"],
        ["CAPEX", "Specific Capital Intensity", spec_capex, "$/(kg/d)" if is_nanocu else ("$/(gal/yr)" if is_saf else "$/TPD"), "Normalized installed capital intensity"],
    ]
    r_kp = _write_kp_rows(r_kp, capex_rows, highlight_rows={4: (TOTAL_FILL, BOLD_FONT, "$#,##0.00")})
    row_capex_tic = capex_start + 4  # Exact Excel row holding Effective TIC CAPEX ($M)

    # --- SECTION 4: OPEX SUMMARY (WITH LIVE EXCEL =SUM FORMULA) ---
    r_kp = _section_header(ws_kp, r_kp, "4. Operating Expenditure (OPEX — Fixed & Variable)", 5)
    fom_M = float(tea.get("annualFixedOpex_MUSD", 0))
    vopex_M = float(tea.get("annualVarOpex_MUSD", 0))
    cb_map = {c.get("id", ""): float(c.get("annual_MUSD", 0)) for c in tea.get("costBreakdown", [])}
    coprod_credit_M = cb_map.get("coprod", 0.0)  # already negative for SAF
    ts_M = cb_map.get("ts", 0.0) if not is_saf else 0.0

    opex_start = r_kp
    if is_nanocu:
        opex_rows = [
            ["OPEX — Fixed", f"Fixed O&M, ATEX Maintenance & QA/QC Lab ({tea_basis.get('fixedOmPctCapex', 5)}% TIC/yr)", fom_M, "$M/yr", "Includes XRD/TEM batch QC, operators & insurance"],
            ["OPEX — Variable", f"Anhydrous NaBH₄ Reducing Agent (${tea_basis.get('nabh4Price_USD_kg', 48)}/kg)", cb_map.get("nabh4", 0.0), "$M/yr", f"{basis.get('nabh4ToCuRatio', 3.4)}:1 molar ratio vs CuCl₂"],
            ["OPEX — Variable", "Dual-Amine Ligands & Makeup Organic Solvents", cb_map.get("ligands", 0.0), "$M/yr", f"DBEDA/Nonylamine/DCHA + Triglyme/Hexane/Toluene ({basis.get('nanoCuSolventRecycle_pct', 92)}% rec.)"],
            ["OPEX — Variable", f"CuCl₂·2H₂O Precursor Salt (${tea_basis.get('cucl2Price_USD_kg', 6.5)}/kg)", cb_map.get("cucl2", 0.0), "$M/yr", f"Stoichiometric copper feed ({basis.get('nanoCuYield_pct', 92)}% Cu yield)"],
            ["OPEX — Variable", "Power, Cryo Chiller, Steam, UHP Argon & Brine Disposal", cb_map.get("util", 0.0), "$M/yr", f"${tea_basis.get('electricityPrice_USD_MWh', 75)}/MWh + closed-loop Ar & NaCl/NaBO₂ brine"],
            ["OPEX — Total", "Total Annual Nano-Cu Manufacturing OPEX", f"=SUM(C{opex_start}:C{opex_start + 4})", "$M/yr", "Live Excel =SUM() of Fixed + Variable Nano-Cu OPEX"],
        ]
        row_net_opex = opex_start + 5
        hl_opex = {5: (TOTAL_FILL, BOLD_FONT, "$#,##0.00")}
    elif is_saf:
        opex_rows = [
            ["OPEX — Fixed", f"Fixed O&M, Maintenance & Labor ({tea_basis.get('fixedOmPctCapex', 4)}% TIC/yr)", fom_M, "$M/yr", "Includes operators, maintenance, insurance & taxes"],
            ["OPEX — Variable", f"Biogas Feedstock (${tea_basis.get('biogasPrice_USD_MMBtu', 7)}/MMBtu)", cb_map.get("biogas", 0.0), "$M/yr", "Raw biogas LHV feedstock purchase"],
            ["OPEX — Variable", f"Electricity — PEM H₂ & Plant (${tea_basis.get('electricityPrice_USD_MWh', 45)}/MWh)", cb_map.get("elec", 0.0), "$M/yr", "Net of Steam Turbine ST-501 power generation"],
            ["OPEX — Variable", "Catalysts, Chemicals & Make-Up Water", cb_map.get("cat", 0.0), "$M/yr", "Co-FT, Ni reformer, hydrocracking catalysts & water"],
            ["OPEX — Co-Product", "Renewable Diesel & Bio-Naphtha Revenue Credit", coprod_credit_M, "$M/yr", f"Diesel ${tea_basis.get('dieselPrice_USD_gal', 3.6)}/gal · Naphtha ${tea_basis.get('naphthaPrice_USD_gal', 2.5)}/gal"],
            ["OPEX — Total", "Total Net Annual OPEX (After Co-Product Credits)", f"=SUM(C{opex_start}:C{opex_start + 4})", "$M/yr", "Live Excel =SUM() of Fixed + Variable + Co-Products"],
        ]
        row_net_opex = opex_start + 5
        hl_opex = {5: (TOTAL_FILL, BOLD_FONT, "$#,##0.00")}
    elif is_dac:
        opex_rows = [
            ["OPEX — Fixed", f"Fixed O&M & Module Maintenance ({tea_basis.get('fixedOmPctCapex', 4)}% TIC/yr)", fom_M, "$M/yr", "Modular contactor maintenance, labor, insurance"],
            ["OPEX — Variable", f"Electricity — Fans, Vacuum, HP & CO₂ Comp (${tea_basis.get('electricityPrice_USD_MWh', 45)}/MWh)", cb_map.get("elec", 0.0), "$M/yr", "Low-carbon renewable PPA power supply"],
            ["OPEX — Variable", f"Aux Trim Boiler / Thermal Steam (${tea_basis.get('naturalGasPrice_USD_MMBtu', 4.5)}/MMBtu NG)", cb_map.get("steam", 0.0), "$M/yr", "Backup/trim desorption heat when HP < 100%"],
            ["OPEX — Variable", "Solid-Amine Sorbent Replacement ($38/tCO₂)", cb_map.get("chem", 0.0), "$M/yr", "~1.8 kg sorbent/tCO₂ (3-year replacement cycle)"],
            ["OPEX — Total", "Total Annual Gate DAC Removal OPEX", f"=SUM(C{opex_start}:C{opex_start + 3})", "$M/yr", "Live Excel =SUM() of Fixed + Variable DAC OPEX"],
            ["OPEX — T&S", f"CO₂ Class VI Transport & Storage (${tea_basis.get('co2TransportStorage_USD_tCO2', 15)}/tCO₂)", ts_M, "$M/yr", "Permanent geological sequestration fee"],
        ]
        row_net_opex = opex_start + 4
        hl_opex = {4: (TOTAL_FILL, BOLD_FONT, "$#,##0.00")}
    else:
        opex_rows = [
            ["OPEX — Fixed", f"Fixed O&M, Maintenance & Labor ({tea_basis.get('fixedOmPctCapex', 4)}% TIC/yr)", fom_M, "$M/yr", "Includes operators, maintenance, insurance & taxes"],
            ["OPEX — Variable", f"LP Steam / Boiler Fuel (${tea_basis.get('naturalGasPrice_USD_MMBtu', 4.5)}/MMBtu NG)", cb_map.get("steam", 0.0), "$M/yr", "Reboiler thermal duty net of MVR Heat Pump"],
            ["OPEX — Variable", f"Plant Electricity (${tea_basis.get('electricityPrice_USD_MWh', 65)}/MWh)", cb_map.get("elec", 0.0), "$M/yr", "Blower, pumps, heat pump, CO₂ compressor & CT fans"],
            ["OPEX — Variable", "MEA Solvent Make-Up, Chemicals & Water", cb_map.get("chem", 0.0), "$M/yr", "1.5 kg MEA/tCO₂ + inhibitors + CW make-up"],
            ["OPEX — Total", "Total Annual Gate Capture OPEX", f"=SUM(C{opex_start}:C{opex_start + 3})", "$M/yr", "Live Excel =SUM() of Fixed + Variable capture OPEX"],
            ["OPEX — T&S", f"CO₂ Transport & Storage Fee (${tea_basis.get('co2TransportStorage_USD_tCO2', 12)}/tCO₂)", ts_M, "$M/yr", "Optional pipeline transport & saline storage"],
        ]
        row_net_opex = opex_start + 4
        hl_opex = {4: (TOTAL_FILL, BOLD_FONT, "$#,##0.00")}
    r_kp = _write_kp_rows(r_kp, opex_rows, highlight_rows=hl_opex)

    # --- SECTION 5: PROFITABILITY, NPV & MINIMUM SELLING PRICE (MSP) @ 10% IRR (LIVE EXCEL FORMULAS!) ---
    r_kp = _section_header(ws_kp, r_kp, "5. Financial Economics, NPV & Minimum Selling Price (MSP) @ 10% IRR", 5)
    fin_start = r_kp
    unit_lbl = tea.get("primaryMetricUnit", "$/kg Cu NP" if is_nanocu else ("$/gal" if is_saf else "$/tCO₂"))
    life_yr = int(tea_basis.get("projectLifetime_yr", 15 if is_nanocu else 20))
    tax_dec = round(float(tea_basis.get("taxRate_pct", 21.0)) / 100.0, 4)
    wacc_dec = round(float(tea_basis.get("discountRate_pct", 8.0)) / 100.0, 4)
    credit_unit = 0.0 if is_nanocu else (float(tea_basis.get("safCredit45Z_USD_gal", 1.5)) if is_saf else float(tea_basis.get("credit45Q_USD_tCO2", 85.0)))
    ts_unit = 0.0 if (is_saf or is_nanocu) else float(tea_basis.get("co2TransportStorage_USD_tCO2", 12.0))

    # Row offsets from fin_start:
    # +0: Annual Primary Output (tCO2/yr or gal/yr)
    # +1: Target IRR (10.0%)
    # +2: Project Lifetime (yr)
    # +3: Corporate Tax Rate (%)
    # +4: WACC / Base Discount Rate (%)
    # +5: Policy Tax Credit (45Q $/tCO2 or 45Z $/gal)
    # +6: Capital Recovery Factor (CRF @ 10% IRR) — live formula
    # +7: Annual Depreciation ($M/yr) — live formula
    # +8: Required After-Tax Cash Flow @ 10% IRR ($M/yr) — live formula
    # +9: Required Annual Revenue @ 10% IRR ($M/yr) — live formula
    # +10: MINIMUM SELLING PRICE @ 10% IRR (After-Tax, Unsubsidized) — live formula!
    # +11: MINIMUM SELLING PRICE @ 10% IRR (After-Tax, Net of Credits) — live formula!
    # +12: Levelized Cost @ Base WACC (Gross)
    # +13: Project NPV @ Base WACC ($M)
    # +14: Project NPV @ 10% Discount Rate ($M)
    # +15: Project IRR (%) at Reference Market/45Q Price
    # +16: Simple / Discounted Payback (yr)
    r_out = fin_start + 0
    r_irr = fin_start + 1
    r_life = fin_start + 2
    r_tax = fin_start + 3
    r_wacc = fin_start + 4
    r_cred = fin_start + 5
    r_crf10 = fin_start + 6
    r_depr = fin_start + 7
    r_reqcf = fin_start + 8
    r_reqrev = fin_start + 9
    r_msp10 = fin_start + 10

    fin_rows = [
        ["Production", "Annual Primary Output", annual_out, "kg Cu NP/yr" if is_nanocu else ("gal SAF/yr" if is_saf else "tCO₂/yr"), tea.get("annualPrimaryOutputLabel", "")],
        ["Financial Basis", "Target Hurdle IRR (Editable in Excel)", 0.10, "%", "10.0% after-tax real IRR hurdle rate"],
        ["Financial Basis", "Project Economic Lifetime", life_yr, "years", "Straight-line depreciation over operating life"],
        ["Financial Basis", "Corporate Income Tax Rate", tax_dec, "%", "Used in exact after-tax MSP @ 10% IRR solver"],
        ["Financial Basis", "Base WACC / Discount Rate", wacc_dec, "%", "Base case NPV discount rate"],
        ["Policy Credit", "Direct Subsidy / Tax Credit" if is_nanocu else ("IRA 45Z / LCFS Credit" if is_saf else "IRA 45Q / Carbon Credit"), credit_unit, unit_lbl, "None assumed for Nano-Cu commercial pricing" if is_nanocu else "Federal/state clean fuel or carbon storage credit"],
        ["DCF Solver", "Capital Recovery Factor (CRF @ Target IRR)", f"=(C{r_irr}*(1+C{r_irr})^C{r_life})/((1+C{r_irr})^C{r_life}-1)", "1/yr", "Live Excel formula: r(1+r)^N / ((1+r)^N - 1)"],
        ["DCF Solver", "Annual Straight-Line Depreciation", f"=C{row_capex_tic}/C{r_life}", "$M/yr", "Live Excel formula: TIC / Lifetime"],
        ["DCF Solver", "Required Annual After-Tax Cash Flow @ 10% IRR", f"=C{row_capex_tic}*C{r_crf10}", "$M/yr", "Live Excel formula: TIC × CRF(10%) => NPV(10%)=0"],
        ["DCF Solver", "Required Annual Pre-Tax Revenue @ 10% IRR", f"=C{row_net_opex}+(C{r_reqcf}-C{r_depr}*C{r_tax})/(1-C{r_tax})", "$M/yr", "Exact after-tax DCF breakeven revenue"],
        ["HEADLINE TEA", "MINIMUM SELLING PRICE @ 10% IRR (Gross / Unsubsidized)", f"=(C{r_reqrev}*1000000)/C{r_out}", unit_lbl, f"Exact after-tax breakeven price for 10% IRR (App: ${tea.get('mspAt10PctIRR_Gross', 0):.2f})"],
        ["HEADLINE TEA", "MINIMUM SELLING PRICE @ 10% IRR (Net of Credits)", f"=C{r_msp10}+{ts_unit}-C{r_cred}", unit_lbl, f"After {'no credits (pure market)' if is_nanocu else ('45Z/LCFS' if is_saf else 'T&S + 45Q')} (App: ${tea.get('mspAt10PctIRR_Net', 0):.2f})"],
        ["HEADLINE TEA", f"{tea.get('primaryMetricLabel', 'Levelized Cost')} @ {tea_basis.get('discountRate_pct', 8)}% WACC (Gross)", float(tea.get("primaryMetricGross", 0)), unit_lbl, f"Net @ WACC: ${tea.get('primaryMetricNet', 0):.2f} {unit_lbl}"],
        ["Profitability", f"Project NPV @ {tea_basis.get('discountRate_pct', 8)}% WACC", float(tea.get("npv_MUSD", 0)), "$M USD", f"At {'$' + str(tea_basis.get('nanoCuSellingPrice_USD_kg', 350)) + '/kg Nano-Cu' if is_nanocu else ('$' + str(tea_basis.get('safMarketPrice_USD_gal', 6.5)) + '/gal SAF' if is_saf else '$' + str(tea_basis.get('credit45Q_USD_tCO2', 85)) + '/t 45Q')}"],
        ["Profitability", "Project NPV @ 10.0% Discount Rate", float(tea.get("npvAt10Pct_MUSD", 0)), "$M USD", "Net Present Value evaluated at 10% hurdle rate"],
        ["Profitability", "Project After-Tax IRR", (float(tea.get("irr_pct")) / 100.0) if tea.get("irr_pct") is not None else "Negative", "%", "Internal Rate of Return at reference pricing"],
        ["Profitability", "Simple / Discounted Payback Period", f"{tea.get('simplePayback_yr') or '>Life'} / {tea.get('discountedPayback_yr') or '>Life'}", "years", f"Annual Net Operating CF: ${tea.get('annualNetOperatingCF_MUSD', 0)}M/yr"],
    ]
    r_kp = _write_kp_rows(
        r_kp,
        fin_rows,
        highlight_rows={
            0: (ZEBRA_FILL, BOLD_FONT, "#,##0"),
            1: (ACCENT_FILL, BOLD_FONT, "0.0%"),
            3: (ACCENT_FILL, BODY_FONT, "0.0%"),
            4: (ACCENT_FILL, BODY_FONT, "0.0%"),
            5: (ZEBRA_FILL, BODY_FONT, "$#,##0.00"),
            6: (ZEBRA_FILL, BODY_FONT, "0.0000"),
            7: (ZEBRA_FILL, BODY_FONT, "$#,##0.00"),
            8: (ZEBRA_FILL, BODY_FONT, "$#,##0.00"),
            9: (ZEBRA_FILL, BODY_FONT, "$#,##0.00"),
            10: (OK_FILL, OK_FONT, "$#,##0.00"),
            11: (OK_FILL, OK_FONT, "$#,##0.00"),
            12: (TOTAL_FILL, BOLD_FONT, "$#,##0.00"),
            13: (TOTAL_FILL, BOLD_FONT, "$#,##0.00"),
            14: (ZEBRA_FILL, BOLD_FONT, "$#,##0.00"),
            15: (ZEBRA_FILL, BOLD_FONT, "0.0%") if tea.get("irr_pct") is not None else (WARN_FILL, WARN_FONT, None),
        },
    )

    # --- SECTION 6: LCA & CLIMATE IMPACT SUMMARY ---
    r_kp = _section_header(ws_kp, r_kp, "6. Life Cycle Assessment (LCA) & Regulatory Qualification", 5)
    lca_kp_rows = [
        ["LCA", tea.get("lcaMetricLabel", "Carbon Intensity"), float(tea.get("lcaMetricValue", 0)), tea.get("lcaMetricUnit", ""), f"Baseline: {tea.get('lcaBaselineValue', 0)} {tea.get('lcaMetricUnit', '')}"],
        ["LCA", "GHG Reduction / Net Capture Efficiency", float(tea.get("ghgReduction_pct", 0)) / 100.0, "%", tea.get("complianceBadge", "")],
        ["LCA", "Annual Net CO₂e Abated", float(tea.get("annualNetAbatement_ktCO2e", 0)), "ktCO₂e/yr", "Net climate benefit after Scope 1+2+3 emissions"],
        ["LCA", "Carbon Abatement Cost", float(tea.get("abatementCost_USD_tCO2e", 0)), "$/tCO₂e", "Cost per net metric ton CO₂e avoided"],
    ]
    _write_kp_rows(
        r_kp,
        lca_kp_rows,
        highlight_rows={
            1: (OK_FILL if tea.get("compliancePass") else WARN_FILL, OK_FONT if tea.get("compliancePass") else WARN_FONT, "0.0%"),
            3: (ZEBRA_FILL, BOLD_FONT, "$#,##0.00"),
        },
    )
    _autofit(ws_kp, max_w=56)

    # =========================================================================
    # SHEET 01: EXECUTIVE SUMMARY
    # =========================================================================
    ws1 = wb.create_sheet("01_Executive_Summary")
    r = _banner(ws1, f"SuperChE Master Engineering Summary — {plant_title}", banner_sub, 6)

    r = _section_header(ws1, r, "1. Plant Identification & Governing Performance KPIs", 6)
    summary_rows = [
        ["Plant Code / Process", plant_code, "Active Operating Case", case_id, "Revision / Gate", rev_str],
        ["Feed Basis", model.get("feedLabel", ""), "Product Basis", model.get("productLabel", ""), "Equipment / Streams", f"{len(equipment)} eq / {len(streams)} streams"],
        [
            "Primary Product" if (is_saf or is_nanocu) else "CO₂ Captured (Nominal)",
            kpis.get("primaryProductValue", f"{kpis.get('co2Captured_tpd', 0)} {'kg/d' if is_nanocu else 'TPD'}") if (is_saf or is_nanocu) else f"{kpis.get('co2Captured_tpd', 0)} TPD ({kpis.get('co2Captured_tph', 0)} t/h)",
            "Cu Yield / Capture Eff.",
            f"{kpis.get('captureEfficiency_pct', 0)}%",
            "Thermal Duty / Steam",
            f"{kpis.get('reboilerDuty_MW', 0)} MWth · {kpis.get('lpSteamFlow_tph', 0)} t/h",
        ],
        [
            "Net Electrical Power",
            f"{kpis.get('totalPower_MW', 0)} MWe",
            "Cooling Water Duty / Flow",
            f"{kpis.get('coolingDuty_MW', 0)} MWth · {kpis.get('cwCirculation_m3h', 0)} m³/h",
            "Main Transformer (125%)",
            f"{sld.get('mainTxRating_MVA', 0)} MVA @ {sld.get('utilityTie_kV', 13.8)} kV",
        ],
        [
            "Effective TIC CAPEX",
            f"${tea.get('effectiveCapex_MUSD', kpis.get('totalCapex_MUSD', 0))}M USD",
            "3D Clashes (Hard / Soft)",
            f"{kpis.get('hardClashCount', 0)} Hard / {kpis.get('softClashCount', 0)} Soft",
            "Max ASME B31.3 Stress",
            f"{round(float(kpis.get('maxStressRatio', 0)) * 100)}%",
        ],
    ]
    r = _write_table(ws1, r, ["Parameter", "Value", "Parameter", "Value", "Parameter", "Value"], summary_rows)

    if tea:
        r = _section_header(ws1, r, "2. Headline Techno-Economic (TEA) & Life Cycle Assessment (LCA) Results", 6)
        tea_sum_rows = [
            [tea.get("primaryMetricLabel", "Primary TEA"), f"${tea.get('primaryMetricGross', 0):.2f} {tea.get('primaryMetricUnit', '')}", "Net (After Policy Credits)", f"${tea.get('primaryMetricNet', 0):.2f} {tea.get('primaryMetricUnit', '')}", "Secondary TEA Metric", tea.get("secondaryMetricValue", "")],
            ["NPV (at WACC)", f"${tea.get('npv_MUSD', 0)}M USD", "Internal Rate of Return", f"{tea.get('irr_pct')}%" if tea.get("irr_pct") is not None else "N/A", "Simple / Disc. Payback", f"{tea.get('simplePayback_yr') or '>Life'} / {tea.get('discountedPayback_yr') or '>Life'} yr"],
            [tea.get("lcaMetricLabel", "Carbon Intensity"), f"{tea.get('lcaMetricValue', 0)} {tea.get('lcaMetricUnit', '')}", "GHG Reduction / Net Eff.", f"{tea.get('ghgReduction_pct', 0)}%", "Annual Net CO₂e Abated", f"{tea.get('annualNetAbatement_ktCO2e', 0)} ktCO₂e/yr"],
            ["Compliance Qualification", tea.get("complianceBadge", ""), "Abatement Cost", f"${tea.get('abatementCost_USD_tCO2e', 0)} /tCO₂e", "Annual Primary Output", tea.get("annualPrimaryOutputLabel", "")],
        ]
        r = _write_table(ws1, r, ["TEA / LCA Metric", "Result", "TEA / LCA Metric", "Result", "TEA / LCA Metric", "Result"], tea_sum_rows)

    r = _section_header(ws1, r, "3. Workbook Navigation Index (15 Integrated Engineering Sheets — See 'Key Parameters' Tab #1)", 6)
    toc_rows = [
        ["Key Parameters", "Consolidated Process Conditions, Kinetics, CAPEX, OPEX, NPV & MSP @ 10% IRR", "08_Relief_PSV_CE_SIL", f"Full-plant API 520/521 Relief Register ({len(reliefs)} PSVs) & IEC 61511 C&E Matrix"],
        ["01_Executive_Summary", "Executive KPIs, TEA/LCA headline results & Workbook TOC", "09_Electrical_SLD_MCC", f"Electrical SLD sizing & NEC/IEC MCC Load List ({len(sld.get('loads', []))} feeders)"],
        ["02_Design_Basis_Refs", f"Editable Design Basis parameters & {len(references)} peer-reviewed literature refs", "10_Piping_Spool_BOM", f"3D Piping Spool Fabrication BOM, welds, supports & B31.3 stress ({len(spool_bom)} lines)"],
        ["03_HMB_Active_Case", f"Detailed Heat & Material Balance ({len(streams)} streams) for {case_id}", "11_Instruments_Valves", f"Instrument, Control Valve & Analyzer Index ({len(instruments)} tags + Open Points)"],
        ["04_HMB_7Case_Matrix", "7-Case Design Envelope (50%, 100%, 120% & 4 Safety Relief cases)", "12_TEA_LCA_Economics", "Full Cost Breakdown, LCA Waterfall, ±25% Tornado, 20-yr Cash Flow & Class 3/2 Cost"],
        ["05_Equipment_List", f"Master Mechanical Equipment Schedule ({len(equipment)} units + CAPEX totals)", "13_Final_Reviews_Perrys", "Perry's Handbook Final Reviews: HMB Closure, Equipment Sizing, LMTD ≥ 5°C & ΔP < 20%"],
        ["06_SubPackages_Vendors", f"{len(packages)} Smart Vendor Sub-Packages & {len(tie_points)} Battery-Limit Tie-Points", "14_Schedule_Eng_Hours", "FEL-2 / FEL-3 (FEED) / Detail Eng Master Schedule, Milestones & 8-Discipline Hours"],
        ["07_ASME_VIII_Vessels", f"ASME Sec. VIII Div. 1 shell/head thickness, MAWP & MDMT ({len(vessels)} vessels)", "", ""],
    ]
    _write_table(ws1, r, ["Sheet Tab", "Contents", "Sheet Tab", "Contents"], toc_rows)
    _autofit(ws1)

    # =========================================================================
    # SHEET 02: DESIGN BASIS & LITERATURE REFERENCES
    # =========================================================================
    ws2 = wb.create_sheet("02_Design_Basis_Refs")
    r = _banner(ws2, f"Design Basis Parameters & Peer-Reviewed Literature References — {plant_code}", banner_sub, 4)
    r = _section_header(ws2, r, f"1. Active Parametric Design Basis ({plant_code} User-Editable Inputs)", 4)
    if is_nanocu:
        allowed_basis_keys = [
            "nanoCuTarget_kgd", "nabh4ToCuRatio", "nanoCuReactionTemp_C",
            "nanoCuQuenchTemp_C", "nanoCuYield_pct", "nanoCuSolventRecycle_pct",
            "nanoCuLigandRatio", "nanoCuProductMode", "cwSupplyTemp_C",
            "cwDeltaT_C", "designMargin_pct",
        ]
    elif is_dac:
        allowed_basis_keys = [
            "dacTarget_tpd", "ambientCO2_ppm", "ambientTemp_C", "ambientRH_pct",
            "dacCaptureFrac_pct", "desorptionTemp_C", "desorptionVac_bara",
            "sorbentCycle_min", "sorbentWorkingCap_molkg", "dacThermalEnergy_GJpt",
            "dacElecEnergy_kWhpt", "dacHeatPumpEnabled", "co2ExportMode",
            "pipelineExportP_bara", "cwSupplyTemp_C", "cwDeltaT_C", "designMargin_pct",
        ]
    elif is_saf:
        allowed_basis_keys = [
            "biogasFlow_Nm3h", "biogasCH4_volPct", "reformerTemp_C", "ftPressure_bara",
            "ftCOConversion_pct", "greenH2BoostEnabled", "greenH2Boost_MW",
            "safProductMode", "cwSupplyTemp_C", "cwDeltaT_C", "designMargin_pct",
        ]
    else:
        allowed_basis_keys = [
            "flueGasFlow_tph", "flueGasCO2_wtPct", "flueGasTemp_C", "captureTarget_pct",
            "amineConc_wtPct", "leanLoading", "richLoading", "crossApproachDT_C",
            "specificReboilerDuty_GJpt", "heatPumpEnabled", "heatPumpShare_pct",
            "heatPumpCOP", "stripperPressure_bara", "co2ExportMode",
            "pipelineExportP_bara", "cwSupplyTemp_C", "cwDeltaT_C", "designMargin_pct",
        ]
    basis_rows = [
        [k, basis[k], type(basis[k]).__name__, f"Active {plant_code} SSOT Parameter"]
        for k in allowed_basis_keys
        if k in basis
    ]
    r = _write_table(ws2, r, ["Parameter Key", "Configured Value", "Type", "Source"], basis_rows)

    r = _section_header(ws2, r, "2. Literature References Backing Default Process Settings", 4)
    ref_rows = [
        [ref.get("refId", ""), ref.get("citation", ""), ref.get("parametersBacked", ""), ref.get("defaultValuesSummary", "")]
        for ref in references
    ]
    _write_table(ws2, r, ["Ref ID", "Peer-Reviewed / Standard Citation", "Parameters Backed", "Default Values"], ref_rows)
    _autofit(ws2, max_w=60)

    # =========================================================================
    # SHEET 03: HMB ACTIVE CASE
    # =========================================================================
    ws3 = wb.create_sheet("03_HMB_Active_Case")
    r = _banner(ws3, f"Heat & Material Balance (HMB) — {plant_code} [{case_id}]", banner_sub, 18)
    hmb_headers = [
        "Stream ID", "Service", "Line Number", "From", "To", "Phase", "NPS (in)", "Pipe Spec",
        "Mass Flow (t/h)", "Vol Flow (m³/h)", "Temp (°C)", "Press (bara)", "Velocity (m/s)",
        "3D Len (m)", "ΔP (bar)", "B31.3 Stress %", "Enthalpy (MW)", "Status",
    ]
    hmb_rows = []
    for st in streams:
        stress_pct = round(float(st.get("stress", {}).get("governingRatio", 0)) * 100, 1)
        hmb_rows.append([
            st.get("id", ""), st.get("name", ""), st.get("lineNumber", ""), st.get("fromId", ""), st.get("toId", ""),
            st.get("phase", ""), st.get("nominalSize_in", 0), st.get("pipeSpec", ""),
            st.get("massFlow_tph", 0), st.get("volFlow_m3h", 0), st.get("temp_C", 0), st.get("pressure_bara", 0),
            st.get("velocity_ms", 0), st.get("length_m", 0), st.get("pressureDrop_bar", 0), stress_pct,
            st.get("enthalpy_MW", 0), str(st.get("status", "ok")).upper(),
        ])
    _write_table(
        ws3, r, hmb_headers, hmb_rows,
        num_formats={9: "#,##0.00", 10: "#,##0.0", 11: "0.0", 12: "0.00", 13: "0.00", 14: "0.0", 15: "0.000", 16: "0.0", 17: "0.00"},
        sum_cols=[14],
        total_label="TOTAL 3D PIPE RUN",
        freeze=True,
    )
    _autofit(ws3)

    # =========================================================================
    # SHEET 04: 7-CASE DESIGN ENVELOPE MATRIX
    # =========================================================================
    ws4 = wb.create_sheet("04_HMB_7Case_Matrix")
    r = _banner(ws4, f"7-Case Multi-Operating Envelope Matrix — {plant_code}", banner_sub, 10)
    r = _section_header(ws4, r, "1. Plant-Wide KPI Comparison Across All 7 Operating & Safety Cases", 10)
    case_headers = ["Case Code", "Operating Case", "Category", "Load Factor", "Product (kg/d)" if is_nanocu else "Product (TPD)", "Eff (%)", "Thermal (MW)", "Power (MWe)", "Cooling (MW)", "PSV Relief (t/h)"]
    case_rows = []
    for cd in case_defs:
        cid = cd.get("id", "")
        ck = all_cases.get(cid, {}).get("kpis", {})
        case_rows.append([
            cd.get("code", cid), cd.get("label", cid), str(cd.get("category", "")).upper(),
            cd.get("loadFactor", 1.0), ck.get("co2Captured_tpd", 0), ck.get("captureEfficiency_pct", 0),
            ck.get("reboilerDuty_MW", 0), ck.get("totalPower_MW", 0), ck.get("coolingDuty_MW", 0),
            ck.get("psvReliefLoad_tph", 0),
        ])
    r = _write_table(ws4, r, case_headers, case_rows, num_formats={4: "0.00", 5: "#,##0.0", 6: "0.0", 7: "0.00", 8: "0.00", 9: "0.00", 10: "0.00"})

    r = _section_header(ws4, r, "2. Stream Mass Flow (t/h) & Temp (°C) Swing Matrix (50% vs 100% vs 120% vs CW Failure)", 10)
    s50 = {s["id"]: s for s in all_cases.get("TURNDOWN_50", {}).get("streams", [])}
    s100 = all_cases.get("NOMINAL", {}).get("streams", [])
    s120 = {s["id"]: s for s in all_cases.get("TURNUP_120", {}).get("streams", [])}
    scw = {s["id"]: s for s in all_cases.get("SAFETY_CW_FAILURE", {}).get("streams", [])}
    swing_headers = ["Stream ID", "Service", "50% Flow (t/h)", "50% T (°C)", "100% Flow (t/h)", "100% T (°C)", "120% Flow (t/h)", "120% T (°C)", "CW Fail Flow (t/h)", "CW Fail T (°C)"]
    swing_rows = []
    for st in s100:
        sid = st["id"]
        swing_rows.append([
            sid, st.get("name", ""),
            s50.get(sid, {}).get("massFlow_tph", 0), s50.get(sid, {}).get("temp_C", 0),
            st.get("massFlow_tph", 0), st.get("temp_C", 0),
            s120.get(sid, {}).get("massFlow_tph", 0), s120.get(sid, {}).get("temp_C", 0),
            scw.get(sid, {}).get("massFlow_tph", 0), scw.get(sid, {}).get("temp_C", 0),
        ])
    _write_table(ws4, r, swing_headers, swing_rows, num_formats={3: "0.00", 4: "0.0", 5: "0.00", 6: "0.0", 7: "0.00", 8: "0.0", 9: "0.00", 10: "0.0"})
    _autofit(ws4)

    # =========================================================================
    # SHEET 05: EQUIPMENT LIST
    # =========================================================================
    ws5 = wb.create_sheet("05_Equipment_List")
    r = _banner(ws5, f"Master Mechanical Equipment List — {plant_code} [{case_id}]", banner_sub, 15)
    eq_headers = [
        "Tag", "Equipment Name", "Type", "Sub-Package", "Material (MOC)",
        "Design P (bara)", "Design T (°C)", "Oper P (bara)", "Oper T (°C)",
        "Thermal Duty (MW)", "Shaft Power (kW)", "Dia/W (m)", "H/Len (m)",
        "Equip CAPEX ($kUSD)", "Status",
    ]
    eq_rows = []
    for eq in equipment:
        g = eq.get("geometry", {})
        eq_rows.append([
            eq.get("tag", eq.get("id", "")), eq.get("name", ""), eq.get("kind", ""), eq.get("subPackage", ""),
            eq.get("material", ""), eq.get("designPressure_bara", 0), eq.get("designTemp_C", 0),
            eq.get("operatingPressure_bara", 0), eq.get("operatingTemp_C", 0),
            eq.get("duty_MW", 0), eq.get("power_kW", 0),
            g.get("diameter_m", g.get("width_m", 0)), g.get("height_m", g.get("length_m", 0)),
            eq.get("capex_kUSD", 0), str(eq.get("status", "ok")).upper(),
        ])
    _write_table(
        ws5, r, eq_headers, eq_rows,
        num_formats={6: "0.0", 7: "0.0", 8: "0.0", 9: "0.0", 10: "0.00", 11: "#,##0.0", 12: "0.00", 13: "0.00", 14: "$#,##0"},
        sum_cols=[10, 11, 14],
        total_label="PLANT EQUIPMENT TOTAL",
        freeze=True,
    )
    _autofit(ws5)

    # =========================================================================
    # SHEET 06: SUB-PACKAGES, VENDORS & BATTERY-LIMIT TIE-POINTS
    # =========================================================================
    ws6 = wb.create_sheet("06_SubPackages_Vendors")
    r = _banner(ws6, f"Smart EPC Sub-Packages, Vendor Assignments & Tie-Points — {plant_code}", banner_sub, 9)
    r = _section_header(ws6, r, "1. Sub-Package Divisions & Vendor Assignments", 9)
    pkg_headers = ["Package ID", "Package Name", "Selected Vendor", "Equip Count", "Footprint (m²)", "I/O Points", "Power (kW)", "Thermal Duty (MW)", "PEC CAPEX ($kUSD)"]
    pkg_rows = []
    for p in packages:
        pkg_rows.append([
            p.get("id", ""), p.get("name", ""), p.get("selectedVendor", ""),
            len(p.get("equipmentIds", [])), p.get("envelope3D", {}).get("footprint_m2", 0),
            p.get("ioCount", 0), p.get("totalPower_kW", 0), p.get("totalThermalDuty_MW", 0), p.get("totalCapex_kUSD", 0),
        ])
    r = _write_table(
        ws6, r, pkg_headers, pkg_rows,
        num_formats={5: "#,##0.0", 6: "#,##0", 7: "#,##0.0", 8: "0.00", 9: "$#,##0"},
        sum_cols=[4, 5, 6, 7, 8, 9],
        total_label="TOTAL ALL PACKAGES",
    )

    r = _section_header(ws6, r, f"2. Battery-Limit Tie-Point Schedule ({len(tie_points)} Inter-Package Interfaces)", 9)
    tp_headers = ["Tie-Point", "Stream", "Line Number", "Fluid Service", "From Pkg (Tag)", "To Pkg (Tag)", "NPS / Flange", "Nom / Max Flow (t/h)", "Design P / T"]
    tp_rows = [
        [
            tp.get("id", ""), tp.get("streamId", ""), tp.get("lineNumber", ""), tp.get("fluid", ""),
            f"{tp.get('fromPackage', '')} ({tp.get('fromTag', '')})",
            f"{tp.get('toPackage', '')} ({tp.get('toTag', '')})",
            f"{tp.get('nominalSize_in', '')}\" {tp.get('flangeRating', '')}",
            f"{tp.get('nominalFlow_tph', 0)} / {tp.get('maxFlow_tph', 0)}",
            f"{tp.get('designPressure_bara', 0)} bara / {tp.get('designTemp_C', 0)} °C",
        ]
        for tp in tie_points
    ]
    _write_table(ws6, r, tp_headers, tp_rows)
    _autofit(ws6)

    # =========================================================================
    # SHEET 07: ASME SECTION VIII DIV. 1 VESSELS
    # =========================================================================
    ws7 = wb.create_sheet("07_ASME_VIII_Vessels")
    r = _banner(ws7, f"ASME Section VIII Div. 1 Vessel Mechanical Sizing & MDMT — {plant_code}", banner_sub, 16)
    v_headers = [
        "Tag", "Equipment Name", "ASME Material Spec", "Design P (barg)", "Design T (°C)", "MDMT (°C)",
        "S (MPa)", "Joint E", "CA (mm)", "ID (mm)", "Length/H (mm)", "Shell t (mm)", "Head t (mm)",
        "MAWP (barg)", "Hydrotest (barg)", "Empty / Oper Wt (t)",
    ]
    v_rows = [
        [
            v.get("tag", ""), v.get("name", ""), v.get("asmeSpec", ""), v.get("designP_barg", 0),
            v.get("designT_C", 0), v.get("minDesignT_C", -20), v.get("allowableStress_MPa", 0),
            v.get("jointEfficiency", 0.85), v.get("corrosionAllowance_mm", 3), v.get("diameter_mm", 0),
            v.get("heightOrLen_mm", 0), v.get("selectedShellThk_mm", 0), v.get("selectedHeadThk_mm", 0),
            v.get("mawp_barg", 0), v.get("hydrotestP_barg", 0), v.get("emptyWeight_t", 0),
        ]
        for v in vessels
    ]
    _write_table(
        ws7, r, v_headers, v_rows,
        num_formats={4: "0.00", 5: "0.0", 6: "0.0", 8: "0.00", 10: "#,##0", 11: "#,##0", 14: "0.00", 15: "0.00", 16: "#,##0.0"},
        sum_cols=[16],
        total_label="TOTAL EMPTY STEEL (t)",
        freeze=True,
    )
    _autofit(ws7)

    # =========================================================================
    # SHEET 08: API 520 RELIEF REGISTER & IEC 61511 C&E MATRIX
    # =========================================================================
    ws8 = wb.create_sheet("08_Relief_PSV_CE_SIL")
    r = _banner(ws8, f"Full-Plant API 520/521 Relief Register & IEC 61511 C&E Matrix — {plant_code}", banner_sub, 11)
    r = _section_header(ws8, r, f"1. API 520 / 521 Relief Device Schedule ({len(reliefs)} PSV / TSV Devices)", 11)
    rel_headers = ["PSV/TSV Tag", "Protected Tag", "Protected Equipment", "Device Type", "Governing API 521 Case", "Set P (barg)", "Rel. P (bara)", "Load (t/h)", "Req Area (cm²)", "API Orifice (Size)", "Discharge Destination"]
    rel_rows = [
        [
            rel.get("psvTag", ""), rel.get("protectedTag", ""), rel.get("protectedName", ""),
            rel.get("deviceType", ""), rel.get("governingCase", ""), rel.get("setPressure_barg", 0),
            rel.get("relievingP_bara", 0), rel.get("reliefLoad_tph", 0), rel.get("reqArea_cm2", 0),
            f"{rel.get('apiOrifice', '')} ({rel.get('inletOutletSize', '')})", rel.get("dischargeTo", ""),
        ]
        for rel in reliefs
    ]
    r = _write_table(ws8, r, rel_headers, rel_rows, num_formats={6: "0.00", 7: "0.00", 8: "0.00", 9: "0.00"})

    effects = ce_matrix.get("effects", [])
    ce_rows_data = ce_matrix.get("rows", [])
    if effects and ce_rows_data:
        r = _section_header(ws8, r, "2. IEC 61511 Safety Instrumented System (SIS) Cause & Effect Matrix", 4 + len(effects))
        ce_headers = ["SIF ID", "Cause Tag & Description", "Setpoint", "SIL / Voting"] + [f"{e.get('tag', '')}\n{e.get('label', '')}" for e in effects]
        ce_rows = []
        for row in ce_rows_data:
            acts = row.get("actions", {})
            ce_rows.append(
                [row.get("sifId", ""), f"{row.get('causeTag', '')} — {row.get('causeDescription', '')}", row.get("setpoint", ""), f"{row.get('sil', '')} ({row.get('voting', '')})"]
                + [acts.get(e.get("id", ""), "") for e in effects]
            )
        _write_table(ws8, r, ce_headers, ce_rows)
    _autofit(ws8)

    # =========================================================================
    # SHEET 09: ELECTRICAL SLD & MCC LOAD LIST
    # =========================================================================
    ws9 = wb.create_sheet("09_Electrical_SLD_MCC")
    r = _banner(ws9, f"Electrical Single-Line Summary & NEC/IEC MCC Load Schedule — {plant_code}", banner_sub, 12)
    r = _section_header(ws9, r, "1. Substation & Transformer Sizing Basis (120% Peak Case)", 12)
    sld_sum = [[
        f"{sld.get('utilityTie_kV', 13.8)} kV", f"{sld.get('mainTxRating_MVA', 0)} MVA",
        sld.get("rectifierLoad_kW", 0), sld.get("mvBusLoad_kW", 0), sld.get("lvBusLoad_kW", 0),
        sld.get("generationOffset_kW", 0), sld.get("totalDemand_kVA", 0), sld.get("peakPlantPower_MW", 0),
    ]]
    r = _write_table(
        ws9, r,
        ["Utility Tie", "Main TX-01", "13.8kV Rectifier (kW)", "4.16kV MV Bus (kW)", "480V LV Bus (kW)", "STG Offset (kW)", "Total Demand (kVA)", "Peak Power (MWe)"],
        sld_sum,
    )

    r = _section_header(ws9, r, "2. Complete MCC & Switchgear Feeder Load List", 12)
    el_headers = ["Tag", "Equipment / Load", "Sub-Package", "Bus", "Voltage (V)", "Starter", "Shaft (kW)", "Motor (kW)", "FLA (A)", "Demand (kVA)", "Power Cable", "NEC Area Class"]
    el_rows = [
        [
            l.get("tag", ""), l.get("name", ""), l.get("subPackage", ""), l.get("bus", ""),
            l.get("voltage_V", 480), l.get("starterType", ""), l.get("shaftPower_kW", 0),
            l.get("motorNameplate_kW", 0), l.get("fla_A", 0), l.get("demand_kVA", 0),
            l.get("cableSpec", ""), l.get("hazAreaClass", ""),
        ]
        for l in sld.get("loads", [])
    ]
    _write_table(
        ws9, r, el_headers, el_rows,
        num_formats={5: "#,##0", 7: "#,##0.0", 8: "#,##0.0", 9: "#,##0.0", 10: "#,##0.0"},
        sum_cols=[7, 8, 10],
        total_label="TOTAL ELECTRICAL LOAD",
        freeze=True,
    )
    _autofit(ws9)

    # =========================================================================
    # SHEET 10: PIPING SPOOL BOM & 3D CLASH AUDIT
    # =========================================================================
    ws10 = wb.create_sheet("10_Piping_Spool_BOM")
    r = _banner(ws10, f"3D Piping Fabrication Spool BOM & Clash Audit — {plant_code}", banner_sub, 13)
    r = _section_header(ws10, r, f"1. Piping Spool & Weld Fabrication MTO ({len(spool_bom)} Lines)", 13)
    bom_headers = ["Stream ID", "Line Number", "Pipe Spec", "Schedule", "NPS (in)", "3D Len (m)", "Spools", "Elbows", "Flanges", "Gaskets", "Supports", "Shop Welds", "Field Welds"]
    bom_rows = [
        [
            b.get("streamId", ""), b.get("lineNumber", ""), b.get("pipeSpec", ""), b.get("schedule", ""),
            b.get("nps_in", 0), b.get("length_m", 0), b.get("spoolCount", 0), b.get("elbows", 0),
            b.get("flanges", 0), b.get("gaskets", 0), b.get("supports", 0), b.get("shopWelds", 0), b.get("fieldWelds", 0),
        ]
        for b in spool_bom
    ]
    r = _write_table(
        ws10, r, bom_headers, bom_rows,
        num_formats={6: "#,##0.0"},
        sum_cols=[6, 7, 8, 9, 10, 11, 12, 13],
        total_label="TOTAL PIPING MTO",
        freeze=True,
    )

    if clashes:
        r = _section_header(ws10, r, f"2. Active 3D Spatial Clash Detection Log ({len(clashes)} Items)", 13)
        cl_headers = ["Clash ID", "Severity", "Object A", "Object B", "Clearance (m)", "3D Coord (X,Y,Z)", "Description"]
        cl_rows = [
            [
                c.get("id", ""), str(c.get("severity", "")).upper(), c.get("itemA", ""), c.get("itemB", ""),
                c.get("clearance_m", 0), f"({c.get('position', {}).get('x', 0)}, {c.get('position', {}).get('y', 0)}, {c.get('position', {}).get('z', 0)})",
                c.get("description", ""),
            ]
            for c in clashes
        ]
        _write_table(ws10, r, cl_headers, cl_rows)
    _autofit(ws10)

    # =========================================================================
    # SHEET 11: INSTRUMENTS, CONTROL VALVES & OPEN POINTS
    # =========================================================================
    ws11 = wb.create_sheet("11_Instruments_Valves")
    r = _banner(ws11, f"Instrument Index, Control Valves & Engineering Open Points — {plant_code}", banner_sub, 10)
    r = _section_header(ws11, r, f"1. Instrument & Control Valve Index ({len(instruments)} Tags)", 10)
    inst_headers = ["Tag", "Category", "Service", "Equipment", "Sub-Package", "Line Number", "Normal Condition", "Fail Action", "I/O Type", "SIL Rating"]
    inst_rows = [
        [
            i.get("tag", ""), i.get("category", ""), i.get("service", ""), i.get("equipmentTag", ""),
            i.get("subPackage", ""), i.get("lineNumber", ""), i.get("normalCondition", ""),
            i.get("failAction", ""), i.get("ioType", ""), i.get("silRating", ""),
        ]
        for i in instruments
    ]
    r = _write_table(ws11, r, inst_headers, inst_rows, freeze=True)

    if open_points:
        r = _section_header(ws11, r, f"2. Engineering Open Points & Gaps Register ({len(open_points)} Items)", 10)
        op_headers = ["ID", "Discipline", "Priority", "Status", "Target Gate", "Title", "Detail", "Owner"]
        op_rows = [
            [o.get("id", ""), o.get("discipline", ""), str(o.get("priority", "")).upper(), o.get("status", ""), o.get("targetGate", ""), o.get("title", ""), o.get("detail", ""), o.get("owner", "")]
            for o in open_points
        ]
        _write_table(ws11, r, op_headers, op_rows)
    _autofit(ws11, max_w=50)

    # =========================================================================
    # SHEET 12: TEA / LCA ECONOMICS & AACE CLASS 3/2 COST ESTIMATE
    # =========================================================================
    ws12 = wb.create_sheet("12_TEA_LCA_Economics")
    r = _banner(ws12, f"Techno-Economic Analysis (TEA), LCA & AACE Class 3/2 Cost — {plant_code}", banner_sub, 6)

    if tea:
        r = _section_header(ws12, r, f"1. Levelized Cost Breakdown ({tea.get('primaryMetricUnit', '')}) & Annual Cash Flows", 6)
        cb_headers = ["Cost / Credit Component", "Type", "Annual ($M/yr)", f"Unit Cost ({tea.get('primaryMetricUnit', '')})"]
        cb_rows = [
            [c.get("label", ""), "Credit" if c.get("isCredit") else "Cost", c.get("annual_MUSD", 0), c.get("unitCost", 0)]
            for c in tea.get("costBreakdown", [])
        ]
        r = _write_table(ws12, r, cb_headers, cb_rows, num_formats={3: "$#,##0.00", 4: "$#,##0.00"}, sum_cols=[3, 4], total_label="NET LEVELIZED COST")

        r = _section_header(ws12, r, f"2. Life Cycle Assessment (LCA) Breakdown ({tea.get('lcaMetricUnit', '')})", 6)
        lca_headers = ["Emission Stage / Scope", f"Intensity ({tea.get('lcaMetricUnit', '')})", "Annual (ktCO₂e/yr)"]
        lca_rows = [[l.get("label", ""), l.get("value", 0), l.get("annual_ktCO2e", 0)] for l in tea.get("lcaBreakdown", [])]
        r = _write_table(ws12, r, lca_headers, lca_rows, num_formats={2: "0.0", 3: "0.00"}, sum_cols=[2, 3], total_label="TOTAL LCA EMISSIONS")

        r = _section_header(ws12, r, f"3. ±25% Sensitivity Tornado Ranking ({tea.get('primaryMetricUnit', '')})", 6)
        sens_headers = ["Parameter", "Low Case", "Low Metric", "Base Metric", "High Case", "High Metric / Swing"]
        sens_rows = [
            [s.get("parameter", ""), s.get("lowLabel", ""), s.get("lowMetric", 0), s.get("baseMetric", 0), s.get("highLabel", ""), f"{s.get('highMetric', 0)} (Δ${s.get('swing', 0)})"]
            for s in tea.get("sensitivity", [])
        ]
        r = _write_table(ws12, r, sens_headers, sens_rows, num_formats={3: "$#,##0.00", 4: "$#,##0.00"})

        r = _section_header(ws12, r, "4. TEA & LCA Assumptions Used", 6)
        if is_nanocu:
            skip_tb = {
                "biogasPrice_USD_MMBtu", "biogasFeedstockCI_gCO2e_MJ", "safMarketPrice_USD_gal",
                "safCredit45Z_USD_gal", "dieselPrice_USD_gal", "naphthaPrice_USD_gal",
                "credit45Q_USD_tCO2", "co2TransportStorage_USD_tCO2",
            }
        elif is_saf:
            skip_tb = {"credit45Q_USD_tCO2", "co2TransportStorage_USD_tCO2", "nanoCuSellingPrice_USD_kg", "nabh4Price_USD_kg", "cucl2Price_USD_kg"}
        else:
            skip_tb = {
                "biogasPrice_USD_MMBtu", "biogasFeedstockCI_gCO2e_MJ", "safMarketPrice_USD_gal",
                "safCredit45Z_USD_gal", "dieselPrice_USD_gal", "naphthaPrice_USD_gal",
                "nanoCuSellingPrice_USD_kg", "nabh4Price_USD_kg", "cucl2Price_USD_kg",
            }
        tb_rows = [[k, v] for k, v in tea_basis.items() if k not in skip_tb]
        r = _write_table(ws12, r, ["TEA/LCA Input Parameter", "Value"], tb_rows)

    if cost_est and cost_est.get("lines"):
        r = _section_header(ws12, r, "5. AACE Class 3 (-20%/+30%) & Class 2 (-15%/+20%) CAPEX Estimate ($kUSD)", 6)
        ce_cost_headers = ["WBS", "Cost Category", "Basis", "Class 3 ($kUSD)", "Class 2 ($kUSD)"]
        ce_cost_rows = [
            [ln.get("wbs", ""), ln.get("category", ""), ln.get("basis", ""), ln.get("class3_kUSD", 0), ln.get("class2_kUSD", 0)]
            for ln in cost_est.get("lines", [])
        ]
        _write_table(ws12, r, ce_cost_headers, ce_cost_rows, num_formats={4: "$#,##0", 5: "$#,##0"}, sum_cols=[4, 5], total_label="TOTAL DIRECT/INDIRECT CAPEX")

    _autofit(ws12)

    # =========================================================================
    # SHEET 13: FINAL REVIEWS & PERRY'S HANDBOOK SIZING CALCULATIONS
    # =========================================================================
    ws13 = wb.create_sheet("13_Final_Reviews_Perrys")
    fr_status = final_review.get("overallStatus", "PASS")
    fr_score = final_review.get("overallScore_pct", 100)
    r = _banner(
        ws13,
        f"Final Reviews & Perry's Handbook Sizing Calculations — {plant_code} [{case_id}]",
        f"{banner_sub} · Gate Status: {fr_status} ({fr_score}%) · HMB Feed Δ: {final_review.get('hmbFeedstockDeltaPct', 0)}% · Min LMTD: {final_review.get('minLmtd_C', 'N/A')} °C (≥5°C) · Max Pipe ΔP/P_op: {final_review.get('maxPipeDpPct', 'N/A')}% (<20%)",
        14,
    )

    fr_hmb = final_review.get("hmbChecks", [])
    if fr_hmb:
        r = _section_header(ws13, r, "1. FIRST-GATE HMB CHECK — Feedstock Flow Rate vs. Plant Capacity & Mass/Energy Closure", 14)
        hmbc_headers = ["ID", "Category", "HMB Check Name", "Stoichiometric / Balance Formula", "HMB Value", "Design Target", "Delta (%)", "Tol (%)", "Status"]
        hmbc_rows = [
            [
                c.get("id", ""), c.get("category", ""), c.get("checkName", ""), c.get("formulaBasis", ""),
                c.get("hmbValue", ""), c.get("designBasisTarget", ""), c.get("deltaPct", 0), c.get("tolerancePct", 2.0),
                c.get("status", "PASS"),
            ]
            for c in fr_hmb
        ]
        r = _write_table(ws13, r, hmbc_headers, hmbc_rows, num_formats={7: "0.00", 8: "0.0"})

    fr_steps = final_review.get("steps", [])
    if fr_steps:
        r = _section_header(ws13, r, "2. Step-by-Step Engineering Review Gate Summary (Perry's Chemical Engineers' Handbook 9th Ed.)", 14)
        st_headers = ["Step", "Review Gate Title", "Perry's Reference", "Pass", "Warn", "Fail", "Status", "Review Summary"]
        st_rows = [
            [
                f"Step {s.get('stepNumber', '')}", s.get("title", ""), s.get("perrysRef", ""),
                s.get("passCount", 0), s.get("warnCount", 0), s.get("failCount", 0),
                s.get("status", "PASS"), s.get("summaryText", ""),
            ]
            for s in fr_steps
        ]
        r = _write_table(ws13, r, st_headers, st_rows)

    fr_hx = final_review.get("hxCalcs", [])
    if fr_hx:
        r = _section_header(ws13, r, "3. Heat Exchanger Sizing & LMTD ≥ 5.0 °C Verification (Perry's Ch. 11)", 14)
        hx_headers = [
            "Tag", "Service / Type", "Duty (MW)", "T_h,in (°C)", "T_h,out (°C)", "T_c,in (°C)", "T_c,out (°C)",
            "LMTD (°C)", "Ft", "U (W/m²·K)", "Calc Area (m²)", "Design Area (m²)", "ΔP / P_op (%)", "Status",
        ]
        hx_rows = [
            [
                h.get("tag", ""), h.get("serviceType", ""), h.get("duty_MW", 0),
                h.get("tHotIn_C", 0), h.get("tHotOut_C", 0), h.get("tColdIn_C", 0), h.get("tColdOut_C", 0),
                h.get("lmtd_C", 0), h.get("ftFactor", 0), h.get("uOverall_Wm2K", 0),
                h.get("calcArea_m2", 0), h.get("designArea_m2", 0), h.get("dpPctOfOpP", 0), h.get("status", "PASS"),
            ]
            for h in fr_hx
        ]
        r = _write_table(
            ws13, r, hx_headers, hx_rows,
            num_formats={3: "0.00", 4: "0.0", 5: "0.0", 6: "0.0", 7: "0.0", 8: "0.00", 9: "0.00", 10: "#,##0", 11: "#,##0.0", 12: "#,##0.0", 13: "0.0"},
        )

    fr_eq = final_review.get("equipmentCalcs", [])
    if fr_eq:
        r = _section_header(ws13, r, "4. Major Equipment Sizing Calculations (Perry's Ch. 10, 14, 16, 18 & 19)", 14)
        eqc_headers = [
            "Tag", "Equipment", "Perry's Sizing Method", "Formula / Calculation", "Calculated Metric",
            "Selected Size", "Perry's Criterion", "Op P (bara)", "Est ΔP (bar)", "ΔP / P_op (%)", "Status",
        ]
        eqc_rows = [
            [
                e.get("tag", ""), e.get("name", ""), e.get("sizingMethod", ""), e.get("formulaUsed", ""),
                e.get("calculatedValue", ""), e.get("selectedSize", ""), e.get("perrysCriterion", ""),
                e.get("opPressure_bara", 0), e.get("estDeltaP_bar", 0), e.get("dpPctOfOpP", 0), e.get("status", "PASS"),
            ]
            for e in fr_eq
        ]
        r = _write_table(ws13, r, eqc_headers, eqc_rows, num_formats={8: "0.00", 9: "0.000", 10: "0.0"})

    fr_pipe = final_review.get("pipingCalcs", [])
    if fr_pipe:
        r = _section_header(ws13, r, "5. Piping Sizing & Darcy-Weisbach Hydraulics Review — ΔP < 20% of P_op (Perry's Ch. 6)", 14)
        pc_headers = [
            "Stream", "Line Number", "Service", "Phase", "NPS (in)", "D_opt (in)", "Vel (m/s)",
            "Eros. Vel (m/s)", "Re", "Moody f", "Op P (bara)", "Calc ΔP (bar)", "ΔP / P_op (%)", "Status",
        ]
        pc_rows = [
            [
                p.get("streamId", ""), p.get("lineNumber", ""), p.get("service", ""), p.get("phase", ""),
                p.get("selectedNPS_in", 0), p.get("economicNPS_in", 0), p.get("velocity_ms", 0),
                p.get("erosionalVel_ms", 0), p.get("reynolds", 0), p.get("frictionFactor", 0),
                p.get("opPressure_bara", 0), p.get("calcDeltaP_bar", 0), p.get("dpPctOfOpP", 0), p.get("status", "PASS"),
            ]
            for p in fr_pipe
        ]
        _write_table(
            ws13, r, pc_headers, pc_rows,
            num_formats={5: "0", 6: "0", 7: "0.00", 8: "0.0", 9: "#,##0", 10: "0.0000", 11: "0.00", 12: "0.000", 13: "0.00"},
        )
    _autofit(ws13, max_w=48)

    # =========================================================================
    # SHEET 14: EPC MASTER SCHEDULE & DISCIPLINE ENGINEERING MAN-HOURS (EPCScheduleEngine2)
    # =========================================================================
    ws14 = wb.create_sheet("14_Schedule_Eng_Hours")
    sch_dur = epc_schedule.get("totalDurationToStartupMonths", 0)
    sch_hrs = epc_schedule.get("totalEngineeringHours", 0)
    sch_sc_hrs = epc_schedule.get("superCheAssistedHours", 0)
    sch_cost = epc_schedule.get("totalEngineeringCost_MUSD", 0)
    sch_pct = epc_schedule.get("engCostPctOfTic", 0)
    sch_eng_ver = epc_schedule.get("engineVersion", "EPCScheduleEngine2")
    sch_haz = epc_schedule.get("hazAreaClass", "")
    r = _banner(
        ws14,
        f"EPC Master Schedule & Bottom-Up Norm Engineering Hours ({sch_eng_ver}) — {plant_code}",
        f"{banner_sub} · Startup: {sch_dur} mo | Total Eng: {sch_hrs:,} hrs (SuperChE: {sch_sc_hrs:,} hrs) | Cost: ${sch_cost}M ({sch_pct}% TIC) | {sch_haz}",
        12,
    )

    sch_stages = epc_schedule.get("stages", [])
    if sch_stages:
        r = _section_header(ws14, r, "1. EPC Stage-Gate Schedule & Man-Hour Summary (FEL-2 → FEL-3 / FEED → Detail Engineering)", 12)
        stg_headers = [
            "Stage", "Cost Estimate Class", "Start (Mo)", "End (Mo)", "Duration (Mo)",
            "Traditional Hours", "SuperChE Hours", "% Eng Share", "Avg FTE", "Cost ($M)",
        ]
        stg_rows = [
            [
                s.get("title", ""), s.get("costEstimateClass", ""), s.get("startMonth", 0), s.get("endMonth", 0),
                s.get("durationMonths", 0), s.get("totalHours", 0), s.get("superCheHours", 0),
                s.get("pctOfEngHours", 0), s.get("avgFte", 0), s.get("cost_MUSD", 0),
            ]
            for s in sch_stages
        ]
        r = _write_table(
            ws14, r, stg_headers, stg_rows,
            num_formats={3: "0.0", 4: "0.0", 5: "0.0", 6: "#,##0", 7: "#,##0", 8: "0.0", 9: "0.0", 10: "$#,##0.00"},
            sum_cols=[5, 6, 7, 10],
            total_label="TOTAL HOME-OFFICE ENG.",
        )

    sch_discs = epc_schedule.get("disciplines", [])
    if sch_discs:
        r = _section_header(ws14, r, "2. Engineering Man-Hours by Discipline (FEL-2, FEL-3 / FEED & Detail Engineering)", 12)
        disc_headers = [
            "Discipline", "Code", "FEL-2 (hrs)", "FEL-3 / FEED (hrs)", "Detail Eng (hrs)",
            "Total Hours", "SuperChE Hrs", "% Share", "Peak FTE", "Cost ($kUSD)",
        ]
        disc_rows = [
            [
                d.get("discipline", ""), d.get("code", ""), d.get("fel2_hrs", 0), d.get("fel3_hrs", 0),
                d.get("detail_hrs", 0), d.get("total_hrs", 0), d.get("superCheAssisted_hrs", 0),
                d.get("pctOfTotal", 0), d.get("peakFte", 0), d.get("cost_kUSD", 0),
            ]
            for d in sch_discs
        ]
        r = _write_table(
            ws14, r, disc_headers, disc_rows,
            num_formats={3: "#,##0", 4: "#,##0", 5: "#,##0", 6: "#,##0", 7: "#,##0", 8: "0.0", 9: "0.0", 10: "$#,##0"},
            sum_cols=[3, 4, 5, 6, 7, 10],
            total_label="TOTAL DISCIPLINE HOURS",
            freeze=True,
        )

    sch_acts = epc_schedule.get("activities", [])
    if sch_acts:
        r = _section_header(ws14, r, "3. Integrated EPC Master Schedule Activities & Critical-Path Milestones (Months)", 12)
        act_headers = ["ID", "EPC Phase", "Activity Description", "Start (Mo)", "End (Mo)", "Duration (Mo)", "Critical Path", "Key Deliverables"]
        act_rows = [
            [
                a.get("id", ""), a.get("phase", ""), a.get("name", ""), a.get("startMonth", 0),
                a.get("endMonth", 0), a.get("durationMonths", 0), "YES" if a.get("isCriticalPath") else "NO",
                a.get("deliverableSummary", ""),
            ]
            for a in sch_acts
        ]
        r = _write_table(ws14, r, act_headers, act_rows, num_formats={4: "0.0", 5: "0.0", 6: "0.0"})

    sch_guide = epc_schedule.get("guidelineMatrix", [])
    if sch_guide:
        r = _section_header(ws14, r, "4. Stage-Gate Deliverable Guideline Matrix (FEL-2 vs. FEL-3 / FEED vs. Detail Engineering)", 12)
        gd_headers = ["Attribute", "FEL-2 (Select / Preliminary Design)", "FEL-3 / FEED (Define / Basic Engineering)", "Detail Engineering (Execute / EPC)", f"Live {plant_code} SSOT Scope"]
        gd_rows = [
            [g.get("attribute", ""), g.get("fel2", ""), g.get("fel3", ""), g.get("detail", ""), g.get("plantLiveScope", "")]
            for g in sch_guide
        ]
        r = _write_table(ws14, r, gd_headers, gd_rows)

    eq_norms = epc_schedule.get("equipmentNorms", [])
    if eq_norms:
        r = _section_header(ws14, r, f"5. EPCScheduleEngine2 — Equipment-Type, Size-Tier & Metallurgy Norm Table ({len(eq_norms)} Tagged Units)", 12)
        eqn_headers = [
            "Tag", "Equipment Name", "Sub-Package", "Norm Category", "Base Hrs",
            "Size Tier", "Size Metric", "Size Mult", "Metallurgy / Envelope",
            "Met/Env Mult", "FEL-2 / FEED / Detail", "Total Equip Hrs",
        ]
        eqn_rows = [
            [
                e.get("tag", ""), e.get("name", ""), e.get("subPackage", ""), e.get("normCategory", ""),
                e.get("baseNorm_hrs", 0), e.get("sizeTier", "M"), e.get("sizeMetric", ""),
                e.get("sizeMult", 1.0), f"{e.get('metallurgyClass', '')} ({e.get('envFlags', '')})",
                e.get("metEnvMult", 1.0),
                f"{e.get('fel2_hrs', 0)} / {e.get('fel3_hrs', 0)} / {e.get('detail_hrs', 0)}",
                e.get("totalEquip_hrs", 0),
            ]
            for e in eq_norms
        ]
        r = _write_table(
            ws14, r, eqn_headers, eqn_rows,
            num_formats={5: "#,##0", 8: "0.00", 10: "0.00", 12: "#,##0"},
            sum_cols=[5, 12],
            total_label="TOTAL EQUIPMENT NORM HOURS",
        )

    inst_norms = epc_schedule.get("instrumentNorms", [])
    if inst_norms:
        r = _section_header(ws14, r, "6. EPCScheduleEngine2 — SIL- & Category-Weighted Instrument & PSV Norm Table", 12)
        in_headers = [
            "Instrument / Safety Category", "SIL / Class", "Count", "Unit Norm (hrs)",
            "FEL-2 (hrs)", "FEL-3 / FEED (hrs)", "Detail Eng (hrs)", "Total Loop Hrs", "Engineering Scope",
        ]
        in_rows = [
            [
                i.get("category", ""), i.get("silClass", ""), i.get("count", 0), i.get("unitNorm_hrs", 0),
                i.get("fel2_hrs", 0), i.get("fel3_hrs", 0), i.get("detail_hrs", 0),
                i.get("total_hrs", 0), i.get("scopeNote", ""),
            ]
            for i in inst_norms
        ]
        r = _write_table(
            ws14, r, in_headers, in_rows,
            num_formats={3: "#,##0", 4: "#,##0", 5: "#,##0", 6: "#,##0", 7: "#,##0", 8: "#,##0"},
            sum_cols=[3, 5, 6, 7, 8],
            total_label="TOTAL INSTRUMENT & SIL NORM HOURS",
        )

    pipe_norms = epc_schedule.get("pipingNorms", [])
    if pipe_norms:
        r = _section_header(ws14, r, "7. EPCScheduleEngine2 — Piping NPS-Tier & Sub-Package Interface Norm Summary", 12)
        pn_headers = ["Piping NPS Size Tier", "Line Count", "3D Length (m)", "Avg NPS (in)", "Base/Line (hrs)", "Total Piping Norm Hrs"]
        pn_rows = [
            [p.get("tierLabel", ""), p.get("lineCount", 0), p.get("totalLength_m", 0), p.get("avgNps_in", 0), p.get("baseLineNorm_hrs", 0), p.get("total_hrs", 0)]
            for p in pipe_norms
        ]
        r = _write_table(
            ws14, r, pn_headers, pn_rows,
            num_formats={2: "#,##0", 3: "#,##0.0", 4: "0.0", 5: "#,##0", 6: "#,##0"},
            sum_cols=[2, 3, 6],
            total_label="TOTAL PIPING LINE NORMS",
        )

    pkg_norms = epc_schedule.get("packageNorms", [])
    if pkg_norms:
        pk_headers = ["Package ID", "Sub-Package Name", "Equipment Units", "Tie-Points", "Equip Norm Hrs", "Pkg Interface & Coord Hrs", "Total Direct Pkg Hrs"]
        pk_rows = [
            [pk.get("pkgId", ""), pk.get("shortName", ""), pk.get("equipCount", 0), pk.get("tiePointCount", 0), pk.get("equipNorm_hrs", 0), pk.get("pkgCoord_hrs", 0), pk.get("totalPkgDirect_hrs", 0)]
            for pk in pkg_norms
        ]
        _write_table(
            ws14, r, pk_headers, pk_rows,
            num_formats={3: "#,##0", 4: "#,##0", 5: "#,##0", 6: "#,##0", 7: "#,##0"},
            sum_cols=[3, 4, 5, 6, 7],
            total_label="TOTAL SUB-PACKAGE NORMS",
        )

    _autofit(ws14, max_w=52)

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
