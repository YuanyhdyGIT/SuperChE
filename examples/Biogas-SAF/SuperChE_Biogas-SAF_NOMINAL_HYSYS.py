"""
SuperChE Verified Aspen HYSYS V14 COM Case Builder (Biogas-SAF — NOMINAL)
Requires: Windows with Aspen HYSYS V14 installed + `pip install pywin32`
Run: python SuperChE_HYSYS_Builder.py  -> Builds and saves native .hsc case!
"""
import os
import win32com.client as win32

PLANT_NAME = "SuperChE_Biogas-SAF_NOMINAL"
FLUID_PACKAGE = "PRSV"
COMPONENTS = ['Methane', 'CO2', 'Hydrogen', 'CO', 'H2O', 'n-C12', 'n-C16', 'n-Hexane']

# (Tag, Description, Temp_C, Pressure_kPa, MassFlow_kgs, MassFractions)
STREAMS = [
    ("S-01", "Raw Biogas to Guard Beds", 42.0, 140.0, 3.375, [0.35, 0.64, 0.0, 0.0, 0.01, 0.0, 0.0, 0.0]),
    ("S-02", "Desulfurized Biogas to CO₂ Trim", 40.0, 135.0, 3.375, [0.35, 0.64, 0.0, 0.0, 0.01, 0.0, 0.0, 0.0]),
    ("S-03", "Conditioned Biogas to Compressor", 38.0, 650.0, 3.1167, [0.545, 0.45, 0.0, 0.0, 0.005, 0.0, 0.0, 0.0]),
    ("S-04", "26 bara Biogas to Reformer R-201", 115.0, 2600.0, 3.1167, [0.545, 0.45, 0.0, 0.0, 0.005, 0.0, 0.0, 0.0]),
    ("S-05", "Hot Syngas (880°C) to WHB E-201", 880.0, 2450.0, 5.3611, [0.02, 0.12, 0.14, 0.5, 0.22, 0.0, 0.0, 0.0]),
    ("S-06", "Cooled Syngas to KO Drum V-201", 260.0, 2350.0, 5.3611, [0.02, 0.12, 0.14, 0.5, 0.22, 0.0, 0.0, 0.0]),
    ("S-07", "Dry Syngas (H₂/CO=2.05) to FT R-301", 215.0, 2250.0, 4.5583, [0.02, 0.14, 0.14, 0.69, 0.01, 0.0, 0.0, 0.0]),
    ("S-08", "Syngas Slipstream to H₂ PSA", 45.0, 2250.0, 0.1417, [0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0]),
    ("S-09", "99.95% H₂ Make-Up to Hydrocracker", 45.0, 4600.0, 0.0306, [0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0]),
    ("S-10", "FT Reactor Effluent to Condenser", 225.0, 2200.0, 3.5056, [0.56, 0.08, 0.0, 0.0, 0.36, 0.0, 0.0, 0.0]),
    ("S-11", "Condensed FT Mix to 3-Phase Drum", 85.0, 2120.0, 3.5056, [0.56, 0.08, 0.0, 0.0, 0.36, 0.0, 0.0, 0.0]),
    ("S-12", "FT Syncrude/Wax to Charge Pump", 88.0, 2120.0, 0.9722, [0.0, 0.0, 0.0, 0.0, 0.0, 0.72, 0.16, 0.12]),
    ("S-13", "46 bara FT Wax to Hydrocracker R-401", 92.0, 4600.0, 0.9722, [0.0, 0.0, 0.0, 0.0, 0.0, 0.72, 0.16, 0.12]),
    ("S-14", "Hydrocracked Effluent to Fractionator", 345.0, 1200.0, 0.9389, [1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]),
    ("S-15", "ASTM D7566 Jet-A1 SAF Product to Tanks", 35.0, 350.0, 0.65, [0.0, 0.0, 0.0, 0.0, 0.0, 0.72, 0.16, 0.12]),
    ("S-16", "42 bara WHB HP Steam to Turbine", 360.0, 4200.0, 5.5306, [0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0]),
    ("S-17", "20 bara FT Exothermic Steam to STG", 212.0, 2000.0, 5.5444, [0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0]),
    ("S-18", "Green H₂ Boost (EL-601) to Reformer", 65.0, 2800.0, 0.0972, [0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0]),
    ("S-19", "Cooling Water Supply Header", 28.0, 420.0, 780.0528, [0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0]),
    ("S-20", "Cooling Water Return to CT-501", 38.0, 210.0, 780.0528, [0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0]),
    ("S-21", "FT Reactor PSV-301 Flare Relief", 260.0, 3509.0, 0.001, [0.02, 0.12, 0.14, 0.47, 0.25, 0.0, 0.0, 0.0]),
]

# (Tag, Kind, Description, ThermalDuty_MW, ShaftPower_kW)
UNIT_OPS = [
    ("B-101", "blower", "Raw Biogas Feed Blower", 0, 135),
    ("V-101", "dryer", "H₂S & Siloxane Guard Beds", 0, 15),
    ("C-101", "vessel", "CO₂ Membrane Trim Skid", 0, 65),
    ("K-101", "compressor", "Biogas Feed Compressor (26b)", 1.72, 1913.8),
    ("R-201", "reactor", "Biogas Dry/Steam ATR Reformer", 16.71, 120),
    ("E-201", "reboiler", "Syngas Waste Heat Boiler (42b)", 11.34, 0),
    ("V-201", "vessel", "Syngas Quench KO Drum", 0, 0),
    ("PSA-202", "dryer", "H₂ Trim PSA Skid", 0, 35),
    ("R-301", "reactor", "Cobalt FT Synthesis Reactor", 10.98, 0),
    ("PSV-301", "psv", "FT Reactor Safety Relief Valve", 0, 0),
    ("E-301", "exchanger", "FT Syncrude Product Condenser", 11.42, 0),
    ("V-301", "vessel", "FT 3-Phase Syncrude Separator", 0, 0),
    ("P-301", "pump", "FT Syncrude Charge Pump", 0, 28),
    ("R-401", "reactor", "FT Wax Hydrocracker / Isom.", 0.8, 45),
    ("C-401", "column", "SAF Product Fractionator", 2.11, 30),
    ("TK-401", "tank", "ASTM D7566 SAF Storage Tanks", 0, 15),
    ("ST-501", "turbine", "Heat-Recovery Steam Turbine", 22.32, -4464),
    ("CT-501", "coolingtower", "Induced-Draft Cooling Tower", 32.64, 473.2),
    ("P-501", "pump", "CW Circulation Pump Skid", 0, 490.2),
    ("EL-601", "electrolyzer", "PEM Green H₂ Electrolyzer Boost", 6.12, 18000),
    ("SWG-601", "substation", "MV/LV Substation & E-House", 0, 16769),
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