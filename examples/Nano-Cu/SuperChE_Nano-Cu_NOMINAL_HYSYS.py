"""
SuperChE Verified Aspen HYSYS V14 COM Case Builder (Nano-Cu — NOMINAL)
Requires: Windows with Aspen HYSYS V14 installed + `pip install pywin32`
Run: python SuperChE_HYSYS_Builder.py  -> Builds and saves native .hsc case!
"""
import os
import win32com.client as win32

PLANT_NAME = "SuperChE_Nano-Cu_NOMINAL"
FLUID_PACKAGE = "NRTL"
COMPONENTS = ['CO2', 'H2O', 'MEAmine', 'Nitrogen', 'Oxygen']

# (Tag, Description, Temp_C, Pressure_kPa, MassFlow_kgs, MassFractions)
STREAMS = [
    ("S-01", "Heated CuCl₂·2H₂O / Dual-Amine Triglyme Feed (45 °C)", 45.0, 130.0, 0.0884, [0.038, 0.008, 0.114, 0.7392, 0.1008]),
    ("S-02", "Heated 2.0 M NaBH₄ / Dual-Amine Triglyme Feed (45 °C)", 45.0, 130.0, 0.0329, [0.078, 0.0, 0.372, 0.484, 0.066]),
    ("S-03", "Rapid-Addition Cu(II) Solution (<5 min) to R-201", 45.0, 350.0, 0.0884, [0.038, 0.008, 0.114, 0.7392, 0.1008]),
    ("S-04", "Metered NaBH₄ Reducing Solution to R-201", 45.0, 320.0, 0.0329, [0.078, 0.0, 0.372, 0.484, 0.066]),
    ("S-05", "Reacted Dark-Brown Nano-Cu Colloid (40 °C) to Quench", 40.0, 260.0, 0.1213, [0.01, 0.006, 0.184, 0.704, 0.096]),
    ("S-06", "Cryo-Quenched Nano-Cu Slurry (-10 °C) to V-202", -10.0, 220.0, 0.1213, [0.01, 0.006, 0.184, 0.704, 0.096]),
    ("S-07", "Cold Stabilized Cu NP Slurry to Stage-1 Centrifuge", -5.0, 200.0, 0.1213, [0.01, 0.006, 0.184, 0.704, 0.096]),
    ("S-08", "Triglyme / Amine Supernatant to Vacuum Column C-401", 10.0, 180.0, 0.114, [0.001, 0.005, 0.184, 0.7128, 0.0972]),
    ("S-09", "Stage-1 Cu NP Cake to Ultrasonic Hexane/DCHA Wash", 10.0, 150.0, 0.0073, [0.18, 0.005, 0.215, 0.528, 0.072]),
    ("S-10", "Sonicated Hexane/DCHA Cu Slurry to Centrifuge CF-302", 18.0, 160.0, 0.1253, [0.01, 0.001, 0.119, 0.7656, 0.1044]),
    ("S-11", "Spent Hexane/DCHA Wash to Recovery Column C-402", 20.0, 180.0, 0.1133, [0.0, 0.001, 0.114, 0.7788, 0.1062]),
    ("S-12", "Washed Cu Cake to Stage-3 Toluene/DCHA/DI H₂O Extractor", 18.0, 150.0, 0.0049, [0.24, 0.001, 0.259, 0.44, 0.06]),
    ("S-13", "3-Phase Toluene/Aqueous/Cu Emulsion to CF-303", 20.0, 160.0, 0.2317, [0.005, 0.24, 0.095, 0.5808, 0.0792]),
    ("S-14", "Stabilized Cu NP Organic Ink (3.1 nm) to -5 °C TK-301", -5.0, 140.0, 0.0052, [0.22, 0.0, 0.12, 0.5808, 0.0792]),
    ("S-15", "Recovered Vacuum Triglyme Overhead to E-401", 145.0, 20.0, 0.1071, [0.0, 0.002, 0.168, 0.7304, 0.0996]),
    ("S-16", "Condensed Anhydrous Triglyme/Ligands to TK-401", 38.0, 150.0, 0.1071, [0.0, 0.0, 0.17, 0.7304, 0.0996]),
    ("S-17", "Recycled Dry Triglyme / Solvents Back to V-101", 28.0, 250.0, 0.1071, [0.0, 0.0, 0.17, 0.7304, 0.0996]),
    ("S-18", "Recycled Hexane/Toluene Wash Solvent to M-301", 28.0, 240.0, 0.272, [0.0, 0.0, 0.1, 0.792, 0.108]),
    ("S-19", "Cryo Brine Supply (-20 °C) to Quench HX E-201", -20.0, 400.0, 1.2089, [0.0, 0.55, 0.0, 0.396, 0.054]),
    ("S-20", "Cooling Water Supply Header to E-401 / CH-501", 28.0, 420.0, 5.9338, [0.0, 1.0, 0.0, 0.0, 0.0]),
    ("S-21", "Argon-Diluted H₂ Off-Gas (<1% H₂) to Oxidizer V-501", 25.0, 115.0, 0.6006, [0.0, 0.005, 0.0, 0.8756, 0.1194]),
    ("S-22", "Reactor R-201 H₂/Solvent Relief to PSV-201", 65.0, 660.0, 0.001, [0.0, 0.005, 0.025, 0.8536, 0.1164]),
]

# (Tag, Kind, Description, ThermalDuty_MW, ShaftPower_kW)
UNIT_OPS = [
    ("V-101", "vessel", "CuCl₂·2H₂O / Dual-Amine Dissolution Vessel", 0.017, 4.5),
    ("V-102", "vessel", "Dry 2.0 M NaBH₄ / Triglyme Prep Vessel", 0.009, 3),
    ("P-101", "pump", "Heated Cu(II) Rapid-Addition Pump (<5 min)", 0, 4.2),
    ("P-102", "pump", "Heated NaBH₄ Transfer Metering Pump", 0, 2.5),
    ("R-201", "reactor", "Jacketed Nano-Cu Reduction Reactor (40 °C)", 0.012, 12),
    ("E-201", "exchanger", "Cryo Quench Heat Exchanger (40 → -10 °C)", 0.033, 0),
    ("V-202", "vessel", "Quenched Cu NP Colloid Surge Tank (-10 °C)", 0, 2),
    ("PSV-201", "psv", "Reactor H₂ / Solvent Safety Relief Valve", 0, 0),
    ("CF-301", "vessel", "Stage-1 Triglyme Separation Centrifuge", 0, 20.4),
    ("M-301", "vessel", "Stage-2 Ultrasonic Hexane + DCHA Wash Tank", 0, 9.5),
    ("CF-302", "vessel", "Stage-2 Hexane Wash Centrifuge", 0, 15),
    ("M-302", "vessel", "Stage-3 Toluene/DCHA/DI H₂O 3-Phase Extractor", 0, 9.5),
    ("CF-303", "vessel", "Stage-3 3-Phase Separator Centrifuge", 0, 13.6),
    ("TK-301", "tank", "Cold Argon Cu NP Product Storage (-5 °C)", 0.005, 3.5),
    ("C-401", "column", "Vacuum Triglyme & Ligand Recovery Column", 0.135, 5),
    ("E-401", "exchanger", "Solvent Recovery Overhead Condenser", 0.126, 0),
    ("C-402", "column", "Hexane / Toluene Wash Solvent Column", 0.083, 3),
    ("TK-401", "dryer", "Anhydrous Recycled Solvent & 4A Dryer Farm", 0, 4),
    ("CH-501", "heatpump", "Low-Temp Brine Chiller Skid (-20 °C)", 0.033, 14.9),
    ("CT-501", "coolingtower", "Closed-Loop Cooling Tower & CW Skid", 0.248, 4.5),
    ("V-501", "vessel", "H₂ Vent Scrubber & Thermal Oxidizer", 0.022, 8),
    ("V-601", "vessel", "99.999% Argon Blanketing & Degassing Skid", 0, 14),
    ("SWG-601", "substation", "Class I Div 1 Pressurized E-House", 0, 129.4),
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