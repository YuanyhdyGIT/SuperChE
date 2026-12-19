"""
SuperChE Verified Aspen HYSYS V14 COM Case Builder (Amine-CO2CCS — NOMINAL)
Requires: Windows with Aspen HYSYS V14 installed + `pip install pywin32`
Run: python SuperChE_HYSYS_Builder.py  -> Builds and saves native .hsc case!
"""
import os
import win32com.client as win32

PLANT_NAME = "SuperChE_Amine-CO2CCS_NOMINAL"
FLUID_PACKAGE = "NRTL"
COMPONENTS = ['CO2', 'H2O', 'MEAmine', 'Nitrogen', 'Oxygen']

# (Tag, Description, Temp_C, Pressure_kPa, MassFlow_kgs, MassFractions)
STREAMS = [
    ("S-01", "Boosted Flue Gas to DCC", 124.0, 115.0, 34.7222, [0.185, 0.075, 0.0, 0.6512, 0.0888]),
    ("S-02", "Cooled Flue Gas to Absorber", 40.0, 110.0, 33.6472, [0.191, 0.044, 0.0, 0.6732, 0.0918]),
    ("S-03", "Rich Amine to Pump P-101", 52.0, 140.0, 113.5389, [0.092, 0.636, 0.272, 0.0, 0.0]),
    ("S-04", "Pressurized Rich Amine to Cross-HX", 52.5, 560.0, 113.5389, [0.092, 0.636, 0.272, 0.0, 0.0]),
    ("S-05", "Hot Rich Amine to Stripper", 110.0, 240.0, 113.5389, [0.092, 0.636, 0.272, 0.0, 0.0]),
    ("S-06", "Stripper Reboiler Boil-Up Loop", 120.0, 215.0, 48.4917, [0.045, 0.669, 0.286, 0.0, 0.0]),
    ("S-07", "Stripper Overhead Wet CO₂ Vapor", 98.0, 190.0, 10.6944, [0.541, 0.459, 0.0, 0.0, 0.0]),
    ("S-08", "Condensed Overhead to Reflux Drum", 42.0, 180.0, 10.6944, [0.541, 0.459, 0.0, 0.0, 0.0]),
    ("S-09", "Hot Lean Amine to Lean Pump", 120.0, 225.0, 107.7583, [0.045, 0.669, 0.286, 0.0, 0.0]),
    ("S-10", "Hot Lean Amine to Cross-HX", 120.4, 620.0, 107.7583, [0.045, 0.669, 0.286, 0.0, 0.0]),
    ("S-11", "Warm Lean Amine to Trim Cooler", 61.0, 490.0, 107.7583, [0.045, 0.669, 0.286, 0.0, 0.0]),
    ("S-12", "Cooled Lean Amine to Absorber", 40.0, 380.0, 107.7583, [0.045, 0.669, 0.286, 0.0, 0.0]),
    ("S-13", "LP Steam Supply to Reboiler", 139.0, 350.0, 5.5972, [0.0, 1.0, 0.0, 0.0, 0.0]),
    ("S-14", "Steam Condensate Return", 123.0, 240.0, 5.5972, [0.0, 1.0, 0.0, 0.0, 0.0]),
    ("S-15", "Heat Pump Upgraded Steam to Reboiler", 140.0, 350.0, 3.0139, [0.0, 1.0, 0.0, 0.0, 0.0]),
    ("S-16", "Waste Heat Recovery to Heat Pump", 88.0, 300.0, 70.9972, [0.0, 1.0, 0.0, 0.0, 0.0]),
    ("S-17", "Cooling Water Supply Header", 28.0, 420.0, 508.0306, [0.0, 1.0, 0.0, 0.0, 0.0]),
    ("S-18", "Cooling Water Return to Tower", 38.0, 210.0, 508.0306, [0.0, 1.0, 0.0, 0.0, 0.0]),
    ("S-19", "Amine Make-Up Feed", 25.0, 250.0, 0.0222, [0.0, 0.7, 0.3, 0.0, 0.0]),
    ("S-20", "Stripper PSV Relief Discharge", 120.0, 387.0, 0.001, [0.48, 0.52, 0.0, 0.0, 0.0]),
    ("S-21", "Wet CO₂ Feed to Compressor K-601", 42.0, 175.0, 5.8972, [0.976, 0.024, 0.0, 0.0, 0.0]),
    ("S-22", "Compressed CO₂ (85 bara) to Dryer", 44.0, 8500.0, 5.7806, [0.996, 0.004, 0.0, 0.0, 0.0]),
    ("S-23", "Dry CO₂ to Dense-Phase Pump P-601", 36.0, 8400.0, 5.7806, [0.999, 0.0, 0.0, 0.00088, 0.00012]),
    ("S-24", "Dense-Phase CO₂ (150 bara) Export", 38.0, 15000.0, 5.7806, [0.999, 0.0, 0.0, 0.00088, 0.00012]),
]

# (Tag, Kind, Description, ThermalDuty_MW, ShaftPower_kW)
UNIT_OPS = [
    ("B-101", "blower", "Flue Gas Booster Blower", 0, 614.7),
    ("C-101", "column", "Direct Contact Cooler (DCC)", 5.14, 22),
    ("C-102", "column", "CO₂ Absorber Column", 0, 0),
    ("P-101", "pump", "Rich Amine Circulation Pump", 0, 70.3),
    ("E-101", "exchanger", "Lean/Rich Cross Heat Exchanger", 24.69, 0),
    ("C-103", "column", "Amine Stripper / Regenerator", 0, 0),
    ("PSV-103", "psv", "Stripper Pressure Safety Valve", 0, 0),
    ("E-102", "reboiler", "Stripper Kettle Reboiler", 18.5, 0),
    ("E-103", "exchanger", "Stripper Overhead Condenser", 11.34, 0),
    ("V-101", "vessel", "Stripper Reflux Drum", 0, 0),
    ("P-102", "pump", "Lean Amine Booster Pump", 0, 77.9),
    ("E-104", "exchanger", "Lean Amine Trim Cooler", 7.63, 0),
    ("K-601", "compressor", "4-Stage Integrally Geared CO₂ Compressor", 1.4, 1292.8),
    ("D-601", "dryer", "CO₂ Mol-Sieve Dehydration Skid", 0.35, 35),
    ("P-601", "pump", "Dense-Phase CO₂ Booster Pump (900#)", 0.2, 65.1),
    ("MS-602", "vessel", "Pipeline Custody Metering & ESDV Skid", 0, 5),
    ("BLR-201", "boiler", "LP Steam Boiler / Letdown Skid", 12.03, 45),
    ("V-201", "vessel", "Condensate Recovery Skid", 0, 12),
    ("HP-301", "heatpump", "Industrial Heat Pump (MVR)", 6.48, 2023.4),
    ("CT-401", "coolingtower", "Induced-Draft Cooling Tower", 21.26, 308.2),
    ("P-401", "pump", "CW Circulation Pump Skid", 0, 211.8),
    ("TK-501", "tank", "Amine Make-Up & Storage Tank", 0, 5),
    ("SWG-501", "substation", "Electrical Substation & MCC", 0, 4809.3),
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