"""
SuperChE Phase 3 — Commercial P&ID & Process Simulator Interoperability Bridges
  1. DEXPI 1.3 / ProteusXML P&ID Export (Autodesk Plant 3D / AVEVA / Hexagon SmartPlant P&ID)
  2. Aspen Plus (.INP) Keyword Input Generator (ENRTL-RK + PR-BM CCUS flowsheet)
  3. Aspen Plus / Aspen HYSYS Stream Summary CSV Importer (round-trip sync into SuperChE Design Basis)
"""
from __future__ import annotations

import csv
import datetime
import io
import xml.etree.ElementTree as ET
from typing import Any, Dict, List


def generate_dexpi_pid_xml(payload: Dict[str, Any]) -> str:
    """Generates a standards-compliant DEXPI 1.3 / ProteusXML P&ID exchange file."""
    active = payload.get("active", {})
    equipment: List[Dict[str, Any]] = active.get("equipment", [])
    streams: List[Dict[str, Any]] = active.get("streams", [])
    now = datetime.datetime.now(datetime.timezone.utc)

    root = ET.Element("PlantModel", {
        "xmlns:xsi": "http://www.w3.org/2001/XMLSchema-instance",
        "SchemaVersion": "4.1.1",
        "OriginatingSystem": "SuperChE Digital Plant Platform",
        "ProjectName": "SuperChE_CO2_Capture_CCUS",
        "Date": now.strftime("%Y-%m-%d"),
        "Time": now.strftime("%H:%M:%S"),
    })

    plant_info = ET.SubElement(root, "PlantInformation", {
        "SchemaVersion": "4.1.1",
        "OriginatingSystem": "SuperChE",
        "Date": now.strftime("%Y-%m-%d"),
        "Time": now.strftime("%H:%M:%S"),
        "Is3D": "no",
        "Units": "Metre",
    })
    ET.SubElement(plant_info, "UnitsOfMeasure", {
        "Distance": "Millimetre",
        "Pressure": "Bar",
        "Temperature": "DegreeCelsius",
    })

    # Equipment nodes with DEXPI ComponentClass mappings + Nozzles + GenericAttributes
    dexpi_class_map = {
        "column": "PackedColumn",
        "exchanger": "PlateHeatExchanger",
        "reboiler": "KettleReboiler",
        "vessel": "HorizontalVessel",
        "bullet": "HorizontalPressureVessel",
        "pump": "CentrifugalPump",
        "blower": "CentrifugalBlower",
        "compressor": "CentrifugalCompressor",
        "boiler": "SteamBoiler",
        "heatpump": "HeatPumpPackage",
        "coolingtower": "CoolingTower",
        "tank": "FixedRoofTank",
        "dryer": "AdsorptionDryer",
        "chiller": "RefrigerationChiller",
        "psv": "SpringLoadedSafetyValve",
        "substation": "ElectricalSubstation",
    }

    for eq in equipment:
        tag = str(eq.get("tag", eq.get("id", "EQ")))
        eq_el = ET.SubElement(root, "Equipment", {
            "ID": f"EQ_{eq['id']}",
            "TagName": tag,
            "ComponentName": str(eq.get("name", "")),
            "ComponentClass": dexpi_class_map.get(eq.get("kind", ""), "ProcessEquipment"),
            "ComponentClassURI": f"http://data.posccaesar.org/rdl/{dexpi_class_map.get(eq.get('kind', ''), 'RDS445094')}",
        })
        pfd = eq.get("pfdPos", {"x": 100, "y": 100})
        pos_el = ET.SubElement(eq_el, "Position")
        ET.SubElement(pos_el, "Location", {"X": str(pfd["x"]), "Y": str(pfd["y"]), "Z": "0"})

        attrs = ET.SubElement(eq_el, "GenericAttributes", {"Number": "7", "Set": "DexpiAttributes"})
        for k, v in [
            ("SubPackage", eq.get("subPackage", "")),
            ("MaterialOfConstruction", eq.get("material", "")),
            ("UpperLimitDesignPressure_bara", eq.get("designPressure_bara", "")),
            ("UpperLimitDesignTemperature_C", eq.get("designTemp_C", "")),
            ("ThermalDuty_MW", eq.get("duty_MW", 0)),
            ("ShaftPower_kW", eq.get("power_kW", 0)),
            ("GoverningCase", eq.get("governingCase", "")),
        ]:
            ET.SubElement(attrs, "GenericAttribute", {"Name": k, "Value": str(v), "Format": "string"})

        # Add Nozzles
        for n in range(1, min(5, int(eq.get("nozzleCount", 2))) + 1):
            ET.SubElement(eq_el, "Nozzle", {
                "ID": f"NOZ_{eq['id']}_N{n}",
                "TagName": f"{tag}-N{n}",
                "ComponentClass": "Nozzle",
            })

    # Piping Network Systems & Segments (including Tie-Points and Inline Control Valves)
    eq_map = {e["id"]: e for e in equipment}
    for st in streams:
        pns = ET.SubElement(root, "PipingNetworkSystem", {
            "ID": f"PNS_{st['id']}",
            "TagName": str(st.get("lineNumber", st["id"])),
            "ComponentClass": "PipingNetworkSystem",
        })
        attrs = ET.SubElement(pns, "GenericAttributes", {"Number": "6", "Set": "DexpiAttributes"})
        for k, v in [
            ("StreamID", st["id"]),
            ("NominalDiameter_in", st.get("nominalSize_in", "")),
            ("PipingClassCode", st.get("pipeSpec", "")),
            ("FluidPhase", st.get("phase", "")),
            ("OperatingTemp_C", st.get("temp_C", "")),
            ("BatteryLimitTiePoint", st.get("tiePointId") or "NONE"),
        ]:
            ET.SubElement(attrs, "GenericAttribute", {"Name": k, "Value": str(v), "Format": "string"})

        seg = ET.SubElement(pns, "PipingNetworkSegment", {
            "ID": f"SEG_{st['id']}",
            "ComponentClass": "PipingNetworkSegment",
        })
        ET.SubElement(seg, "Connection", {
            "FromID": f"EQ_{st['fromId']}",
            "ToID": f"EQ_{st['toId']}",
        })
        from_p = eq_map.get(st["fromId"], {}).get("pfdPos", {"x": 0, "y": 0})
        to_p = eq_map.get(st["toId"], {}).get("pfdPos", {"x": 100, "y": 100})
        cl = ET.SubElement(seg, "CenterLine", {"NumPoints": "2"})
        ET.SubElement(cl, "Coordinate", {"X": str(from_p["x"]), "Y": str(from_p["y"]), "Z": "0"})
        ET.SubElement(cl, "Coordinate", {"X": str(to_p["x"]), "Y": str(to_p["y"]), "Z": "0"})

        if st.get("controlValveTag"):
            ET.SubElement(seg, "PipingComponent", {
                "ID": f"CV_{st['controlValveTag']}",
                "TagName": str(st["controlValveTag"]),
                "ComponentClass": "GlobeControlValve",
            })

    ET.indent(root, space="  ")
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + ET.tostring(root, encoding="unicode")


def generate_aspen_plus_inp(payload: Dict[str, Any]) -> str:
    """
    Exports a valid Aspen Plus Keyword Input File (.INP) configured with
    ENRTL-RK (for Amine Capture) and PR-BM / Span-Wagner conditions for CCUS.
    """
    basis = payload.get("basis", {})
    active = payload.get("active", {})
    kpis = active.get("kpis", {})
    is_liq = basis.get("co2ExportMode") == "LIQUEFACTION_MINUS28C"

    fg_tph = float(basis.get("flueGasFlow_tph", 125))
    co2_wt = float(basis.get("flueGasCO2_wtPct", 18.5)) / 100.0
    h2o_wt = 0.075
    n2_wt = round(max(0.4, 1.0 - co2_wt - h2o_wt - 0.04), 4)
    o2_wt = 0.04
    fg_temp = float(basis.get("flueGasTemp_C", 110))
    strip_p = float(basis.get("stripperPressure_bara", 1.9))
    exp_p = float(basis.get("pipelineExportP_bara", 150))

    lines = [
        "; =====================================================================",
        "; SuperChE Auto-Generated Aspen Plus Input File (.INP)",
        f"; Plant Basis: {fg_tph} t/h Flue Gas | {basis.get('captureTarget_pct', 90)}% Capture ({kpis.get('co2Captured_tpd', 500)} TPD)",
        f"; CO2 Export Mode: {'Liquefaction (-28 C / 15.5 bara)' if is_liq else f'Pipeline Dense-Phase ({exp_p} bara)'}",
        "; =====================================================================",
        "",
        "TITLE 'SuperChE Post-Combustion Amine CO2 Capture & CCUS Plant'",
        "",
        "IN-UNITS MET PRESSURE=bar TEMPERATURE=C DELTA-T=C FLOW='tonne/hr'",
        "",
        "COMPONENTS",
        "    CO2 CO2 /",
        "    H2O H2O /",
        "    MEA C2H7NO /",
        "    N2 N2 /",
        "    O2 O2",
        "",
        "PROPERTIES ENRTL-RK",
        "    PROPERTIES PR-BM",
        "",
        "FLOWSHEET",
        "    BLOCK B-101 IN=FLUEGAS OUT=S-01",
        "    BLOCK C-101 IN=S-01 OUT=S-02 DCC-COND",
        "    BLOCK C-102 IN=S-02 S-12 OUT=TREATED S-03",
        "    BLOCK P-101 IN=S-03 OUT=S-04",
        "    BLOCK E-101 IN=S-04 S-10 OUT=S-05 S-11",
        "    BLOCK C-103 IN=S-05 OUT=S-07 S-09",
        "    BLOCK E-103 IN=S-07 OUT=S-08",
        "    BLOCK V-101 IN=S-08 OUT=S-21 REFLUX",
        "    BLOCK P-102 IN=S-09 OUT=S-10",
        "    BLOCK E-104 IN=S-11 OUT=S-12",
        "    BLOCK K-601 IN=S-21 OUT=S-22",
        "    BLOCK D-601 IN=S-22 OUT=S-23 H2O-REM",
        f"    BLOCK {'E-605' if is_liq else 'P-601'} IN=S-23 OUT=S-24",
        "",
        "STREAM FLUEGAS",
        f"    SUBSTREAM MIXED TEMP={fg_temp} PRES=1.05 MASS-FLOW={fg_tph}",
        f"    MASS-FRAC CO2 {co2_wt:.4f} / H2O {h2o_wt:.4f} / N2 {n2_wt:.4f} / O2 {o2_wt:.4f}",
        "",
        "BLOCK B-101 COMPR",
        "    PARAM TYPE=ISENTROPIC PRES=1.15 SEFF=0.78",
        "",
        "BLOCK C-101 FLASH2",
        "    PARAM TEMP=40.0 PRES=1.10",
        "",
        "BLOCK C-102 RADFRAC",
        "    PARAM NSTAGE=20 ALGORITHM=STANDARD MAXOL=50",
        "    FEEDS S-02 20 / S-12 1",
        "    PRODUCTS TREATED 1 V / S-03 20 L",
        "    P-SPEC 1 1.05 / 20 1.10",
        "",
        "BLOCK P-101 PUMP",
        "    PARAM PRES=5.6 EFF=0.76",
        "",
        "BLOCK E-101 HEATX",
        f"    PARAM T-HOT=61.0 DELT-MIN={basis.get('crossApproachDT_C', 10)}",
        "",
        "BLOCK C-103 RADFRAC",
        "    PARAM NSTAGE=16 CONDENSER=PARTIAL-V REBOILER=KETTLE",
        "    FEEDS S-05 4",
        "    PRODUCTS S-07 1 V / S-09 16 L",
        f"    P-SPEC 1 {strip_p}",
        f"    COL-SPECS QN={round(float(kpis.get('reboilerDuty_MW', 18.5)) * 1000, 1)} <kW>",
        "",
        "BLOCK K-601 MCOMPR",
        f"    PARAM NSTAGE={2 if is_liq else 4} TYPE=ISENTROPIC PRES={17.0 if is_liq else 85.0} SEFF=0.80",
        "    COOLER-SPECS 1 TEMP=38.0 / 2 TEMP=38.0",
        "    PROPERTIES PR-BM",
        "",
        "BLOCK D-601 SEP",
        "    FRAC STREAM=H2O-REM SUBSTREAM=MIXED COMPS=H2O FRACS=0.999",
        "",
        f"BLOCK {'E-605 HEATER' if is_liq else 'P-601 PUMP'}",
        (
            "    PARAM TEMP=-28.0 PRES=15.5\n    PROPERTIES PR-BM"
            if is_liq
            else f"    PARAM PRES={exp_p} EFF=0.76\n    PROPERTIES PR-BM"
        ),
        "",
        "END",
    ]
    return "\n".join(lines)


def parse_aspen_hysys_csv(csv_text: str) -> Dict[str, Any]:
    """
    Parses an uploaded Aspen Plus / HYSYS stream summary CSV and extracts
    matched stream conditions + suggested DesignBasis sync patch for SuperChE.
    Accepts flexible column names: Stream / Stream_ID, MassFlow / Mass_Flow_tph, Temp_C, Pressure_bara, CO2_wtPct.
    """
    reader = csv.DictReader(io.StringIO(csv_text.strip()))
    parsed_streams: List[Dict[str, Any]] = []
    basis_patch: Dict[str, Any] = {}

    for row in reader:
        norm = {k.strip().lower(): (v or "").strip() for k, v in row.items() if k}
        sid = norm.get("stream_id") or norm.get("stream") or norm.get("id") or ""
        if not sid:
            continue

        def fval(*keys: str) -> float | None:
            for k in keys:
                if k in norm and norm[k] != "":
                    try:
                        return float(norm[k])
                    except ValueError:
                        pass
            return None

        mass = fval("massflow_tph", "mass_flow_tph", "massflow", "mass_tph", "flow_tph")
        temp = fval("temp_c", "temperature_c", "temp", "t_c")
        pres = fval("pressure_bara", "pres_bara", "pressure", "p_bara")
        co2 = fval("co2_wtpct", "co2_pct", "co2")

        entry = {
            "streamId": sid.upper(),
            "massFlow_tph": mass,
            "temp_C": temp,
            "pressure_bara": pres,
            "co2_wtPct": co2,
        }
        parsed_streams.append(entry)

        # Auto-map key Aspen/HYSYS boundary streams straight back to SuperChE DesignBasis!
        u = sid.upper()
        if u in ("S-01", "FLUEGAS", "FG-IN"):
            if mass and 40 <= mass <= 400:
                basis_patch["flueGasFlow_tph"] = round(mass, 1)
            if temp and 50 <= temp <= 220:
                basis_patch["flueGasTemp_C"] = round(temp, 1)
            if co2 and 4 <= co2 <= 35:
                basis_patch["flueGasCO2_wtPct"] = round(co2, 1)
        elif u in ("S-07", "STRIP-OVHD", "CO2-OVHD"):
            if pres and 1.2 <= pres <= 3.5:
                basis_patch["stripperPressure_bara"] = round(pres, 2)
        elif u in ("S-24", "CO2-EXPORT", "PRODUCT"):
            if temp is not None and temp < 0:
                basis_patch["co2ExportMode"] = "LIQUEFACTION_MINUS28C"
            elif pres and pres >= 100:
                basis_patch["co2ExportMode"] = "PIPELINE_150BAR"
                basis_patch["pipelineExportP_bara"] = round(min(180, max(110, pres)), 0)

    return {
        "importedCount": len(parsed_streams),
        "streams": parsed_streams,
        "suggestedBasisPatch": basis_patch,
    }
