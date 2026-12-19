"""
SuperChE Verified Aspen HYSYS V14 COM Case Builder (DAC-TSA — NOMINAL)
Requires: Windows with Aspen HYSYS V14 installed + `pip install pywin32`
Run: python SuperChE_HYSYS_Builder.py  -> Builds and saves native .hsc case!
"""
import os
import win32com.client as win32

PLANT_NAME = "SuperChE_DAC-TSA_NOMINAL"
FLUID_PACKAGE = "NRTL"
COMPONENTS = ['CO2', 'H2O', 'MEAmine', 'Nitrogen', 'Oxygen']

# (Tag, Description, Temp_C, Pressure_kPa, MassFlow_kgs, MassFractions)
STREAMS = [
    ("S-01", "Ambient Air Intake Duct (450 ppmv, 75% RH)", 15.0, 101.0, 2808.4917, [0.000687, 0.00787, 0.0, 0.87247, 0.118973]),
    ("S-02", "Fan Discharge Air Duct to TVSA Bank A", 16.0, 101.0, 2808.4917, [0.000687, 0.00787, 0.0, 0.87247, 0.118973]),
    ("S-03", "Loaded Sorbent Bank Switch (A → B)", 22.0, 101.0, 3.675, [0.4, 0.58, 0.0, 0.0176, 0.0024]),
    ("S-04", "Regenerated Sorbent Cooling (B → C)", 95.0, 50.0, 0.8222, [0.05, 0.95, 0.0, 0.0, 0.0]),
    ("S-05", "Vacuum Desorption Wet CO₂ (0.20 bara)", 95.0, 20.0, 3.675, [0.4, 0.59, 0.0, 0.0088, 0.0012]),
    ("S-06", "Condensed Two-Phase CO₂/H₂O to KO Drum", 35.0, 20.0, 3.675, [0.4, 0.59, 0.0, 0.0088, 0.0012]),
    ("S-07", "Saturated CO₂ Gas to Vacuum Pump VP-201", 35.0, 20.0, 1.2028, [0.95, 0.04, 0.0, 0.0088, 0.0012]),
    ("S-08", "Harvested Atmospheric Water to TK-601", 35.0, 150.0, 2.5167, [0.001, 0.999, 0.0, 0.0, 0.0]),
    ("S-09", "Vacuum Discharge CO₂ to Aftercooler", 72.0, 115.0, 1.2028, [0.95, 0.04, 0.0, 0.0088, 0.0012]),
    ("S-10", "Cooled Raw CO₂ to Compressor K-401", 38.0, 112.0, 1.1806, [0.97, 0.02, 0.0, 0.0088, 0.0012]),
    ("S-11", "Compressed CO₂ (85b) to Dryer D-401", 38.0, 8500.0, 1.1694, [0.985, 0.005, 0.0, 0.0088, 0.0012]),
    ("S-12", "Dry CO₂ to Dense-Phase Pump P-401", 38.0, 8400.0, 1.1583, [0.998, 0.0, 0.0, 0.00176, 0.00024]),
    ("S-13", "Dense-Phase CO₂ (150b) Export", 38.0, 15000.0, 1.1583, [0.998, 0.0, 0.0, 0.00176, 0.00024]),
    ("S-14", "CO₂ Compression Relief to PSV-401", 65.0, 18150.0, 0.001, [0.99, 0.005, 0.0, 0.0044, 0.0006]),
    ("S-15", "Heat Pump Upgraded 105°C Steam to TES", 105.0, 125.0, 3.7028, [0.0, 1.0, 0.0, 0.0, 0.0]),
    ("S-16", "Auxiliary Trim Boiler LP Steam to TES", 127.0, 250.0, 0.4111, [0.0, 1.0, 0.0, 0.0, 0.0]),
    ("S-17", "TES Hot Thermal Supply to Manifold E-301", 103.0, 180.0, 4.1139, [0.0, 1.0, 0.0, 0.0, 0.0]),
    ("S-18", "95°C Desorption Heating to TVSA Bank B", 103.0, 160.0, 4.1139, [0.0, 1.0, 0.0, 0.0, 0.0]),
    ("S-19", "Condenser Waste Heat to Heat Pump HP-301", 45.0, 300.0, 67.2833, [0.0, 1.0, 0.0, 0.0, 0.0]),
    ("S-20", "Cooling Water Supply Header to Condensers", 28.0, 420.0, 149.5167, [0.0, 1.0, 0.0, 0.0, 0.0]),
    ("S-21", "Cooling Water Return from E-202 to CT-501", 38.0, 210.0, 149.5167, [0.0, 1.0, 0.0, 0.0, 0.0]),
    ("S-22", "N₂ Oxidation Protection Purge to Bank B", 25.0, 800.0, 0.0139, [0.0, 0.0, 0.0, 0.88, 0.12]),
]

# (Tag, Kind, Description, ThermalDuty_MW, ShaftPower_kW)
UNIT_OPS = [
    ("F-101", "vessel", "Ambient Air Intake Prefilter Bank", 0, 0),
    ("B-101", "blower", "Air Contactor Axial Fan Array", 0, 545.8),
    ("A-101", "column", "TVSA Contactor Bank A (Adsorption)", 0, 0),
    ("A-102", "column", "TVSA Contactor Bank B (Desorption)", 9.26, 0),
    ("A-103", "column", "TVSA Contactor Bank C (Cool/Purge)", 2.31, 0),
    ("E-201", "exchanger", "Desorption Overhead Steam Condenser", 5.09, 0),
    ("V-201", "vessel", "Atmospheric Water / CO₂ KO Drum", 0, 0),
    ("VP-201", "compressor", "Dry Screw Vacuum Pump Skid (0.20b)", 0, 525),
    ("E-202", "exchanger", "Vacuum Discharge Aftercooler", 0.39, 0),
    ("HP-301", "heatpump", "High-Temp Heat Pump (105 °C, COP 2.8)", 8.33, 2976.2),
    ("BLR-301", "boiler", "Auxiliary LP Steam / Trim Boiler", 0.93, 0),
    ("TK-301", "tank", "Hot Water Thermal Storage (TES)", 0, 0),
    ("E-301", "reboiler", "Sorbent Bed Thermal Manifold HX", 9.26, 0),
    ("K-401", "compressor", "Multi-Stage CO₂ Compressor", 0, 450),
    ("D-401", "dryer", "Mol-Sieve CO₂ Dryer (<30 ppmv H₂O)", 0, 0),
    ("P-401", "pump", "Dense-Phase CO₂ Export Pump (150b)", 0, 66.7),
    ("V-402", "vessel", "CO₂ Export Surge Drum / Bullets", 0, 0),
    ("PSV-401", "psv", "CO₂ Train Safety Relief Valve", 0, 0),
    ("CT-501", "coolingtower", "Induced-Draft Cooling Tower", 6.26, 90.7),
    ("P-501", "pump", "CW Circulation Pump Skid", 0, 56.4),
    ("TK-601", "tank", "Atmospheric Water Harvest Tank", 0, 0),
    ("V-601", "vessel", "N₂ Purge & Oxidation Guard Skid", 0, 12),
    ("SWG-601", "substation", "MV/LV Renewable Substation E-House", 0, 4710.8),
]

MONIKER_MAP = {
    "pump": "pumpop", "blower": "compressor", "compressor": "compressor",
    "turbine": "expandop", "exchanger": "heatexop", "reboiler": "heaterop",
    "boiler": "heaterop", "heatpump": "heaterop", "chiller": "coolerop",
    "coolingtower": "coolerop", "psv": "valveop", "reactor": "flashtank",
    "electrolyzer": "flashtank", "column": "flashtank", "vessel": "flashtank",
    "dryer": "flashtank", "bullet": "flashtank", "tank": "tankop",
}

def build_hysys_case():
    app = win32.Dispatch("HYSYS.Application")
    app.Visible = True
    case = app.SimulationCases.Add()
    basis = case.BasisManager
    fp = basis.FluidPackages.Add()
    fp.PropertyPackageName = FLUID_PACKAGE
    for c in COMPONENTS:
        fp.Components.Add(c)
    basis.EndBasisChange()

    flowsheet = case.Flowsheet
    mat_streams = flowsheet.MaterialStreams
    for tag, desc, t_c, p_kpa, m_kgs, fracs in STREAMS:
        st = mat_streams.Add(tag)
        st.Temperature.Value = t_c
        st.Pressure.Value = p_kpa
        st.MassFlow.Value = m_kgs
        st.ComponentMassFractionValue = fracs

    ops = flowsheet.Operations
    for tag, kind, name, duty, pwr in UNIT_OPS:
        if kind == "substation":
            continue
        try:
            ops.Add(tag, MONIKER_MAP.get(kind, "tankop"))
        except Exception:
            pass

    ss = ops.Add("SuperChE_Equipment_HMB", "spreadsheetop")
    ss.Cell("A1").CellText = "Tag"
    ss.Cell("B1").CellText = "Equipment"
    ss.Cell("C1").CellText = "Duty (MW)"
    ss.Cell("D1").CellText = "Power (kW)"
    for idx, (tag, kind, name, duty, pwr) in enumerate(UNIT_OPS, start=2):
        ss.Cell(f"A{idx}").CellText = tag
        ss.Cell(f"B{idx}").CellText = name
        ss.Cell(f"C{idx}").CellValue = duty
        ss.Cell(f"D{idx}").CellValue = pwr

    out_path = os.path.abspath(f"{PLANT_NAME}.hsc")
    case.SaveAs(out_path)
    print(f"Saved Aspen HYSYS case to: {out_path}")

if __name__ == "__main__":
    build_hysys_case()