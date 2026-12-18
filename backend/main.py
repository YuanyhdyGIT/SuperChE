"""
SuperChE Phase 3 — FastAPI Engineering Compute & Interoperability Backend
Runs on http://127.0.0.1:8000 (proxied via Vite /api/*)
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Dict

import CoolProp.CoolProp as CP
from fastapi import Body, FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse, Response

from cad_exporters import generate_ifc43, generate_step_ap214
from excel_exporter import generate_master_excel_workbook
from interop_bridges import (
    generate_aspen_plus_inp,
    generate_dexpi_pid_xml,
    generate_dwsim_dwxmz,
    generate_hysys_automation_py,
    generate_hysys_hmb_xml,
    generate_hysys_hsc,
    parse_aspen_hysys_csv,
)
from thermo_engine import run_rigorous_validation

app = FastAPI(
    title="SuperChE Phase 3 Engineering Compute Engine",
    version="3.0.0",
    description="CoolProp Span-Wagner EOS, ISO STEP AP214, IFC 4.3 BIM, DEXPI 1.3 P&ID & Aspen Plus Bridges",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> Dict[str, Any]:
    return {
        "status": "online",
        "service": "SuperChE Python Compute Engine",
        "coolpropVersion": CP.get_global_param_string("version"),
        "capabilities": [
            "CoolProp Span-Wagner CO2 EOS",
            "IAPWS-95 Steam/Water",
            "ISO 10303-21 STEP AP214 B-Rep",
            "ISO 16739 IFC 4.3 Plant BIM",
            "DEXPI 1.3 P&ID XML",
            "DWSIM Native .dwxmz (Automation3 Engine)",
            "Aspen HYSYS V14 Native .hsc (COM Engine)",
            "Master 12-Sheet Excel Engineering Workbook (.XLSX)",
            "Aspen Plus .INP & CSV Sync",
        ],
    }


@app.post("/api/thermo/validate")
def thermo_validate(payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    return run_rigorous_validation(payload)


@app.post("/api/export/step")
def export_step(payload: Dict[str, Any] = Body(...)) -> Response:
    content = generate_step_ap214(payload)
    case_id = payload.get("activeCaseId", "NOMINAL")
    return Response(
        content=content,
        media_type="application/step",
        headers={"Content-Disposition": f'attachment; filename="SuperChE_3DPlant_{case_id}.stp"'},
    )


@app.post("/api/export/ifc")
def export_ifc(payload: Dict[str, Any] = Body(...)) -> Response:
    content = generate_ifc43(payload)
    case_id = payload.get("activeCaseId", "NOMINAL")
    return Response(
        content=content,
        media_type="application/x-step",
        headers={"Content-Disposition": f'attachment; filename="SuperChE_PlantBIM_{case_id}.ifc"'},
    )


@app.post("/api/export/dexpi")
def export_dexpi(payload: Dict[str, Any] = Body(...)) -> Response:
    content = generate_dexpi_pid_xml(payload)
    case_id = payload.get("activeCaseId", "NOMINAL")
    return Response(
        content=content,
        media_type="application/xml",
        headers={"Content-Disposition": f'attachment; filename="SuperChE_DEXPI13_PID_{case_id}.xml"'},
    )


@app.post("/api/export/aspen-inp")
def export_aspen_inp(payload: Dict[str, Any] = Body(...)) -> PlainTextResponse:
    content = generate_aspen_plus_inp(payload)
    plant_code = payload.get("plantCode", "SuperChE")
    case_id = payload.get("activeCaseId", "NOMINAL")
    return PlainTextResponse(
        content=content,
        headers={"Content-Disposition": f'attachment; filename="SuperChE_{plant_code}_{case_id}.inp"'},
    )


@app.post("/api/export/excel")
def export_master_excel(payload: Dict[str, Any] = Body(...)) -> Response:
    content = generate_master_excel_workbook(payload)
    model = payload.get("model", payload)
    plant_code = model.get("plantCode", "SuperChE")
    case_id = model.get("activeCaseId", "NOMINAL")
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f'attachment; filename="SuperChE_{plant_code}_{case_id}_Master_Summary.xlsx"'
        },
    )


@app.post("/api/export/dwsim")
def export_dwsim(payload: Dict[str, Any] = Body(...)) -> Response:
    content = generate_dwsim_dwxmz(payload)
    plant_code = payload.get("plantCode", "SuperChE")
    case_id = payload.get("activeCaseId", "NOMINAL")
    return Response(
        content=content,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="SuperChE_{plant_code}_{case_id}.dwxmz"'},
    )


@app.post("/api/export/hysys-hsc")
def export_hysys_hsc(payload: Dict[str, Any] = Body(...)) -> Response:
    content = generate_hysys_hsc(payload)
    plant_code = payload.get("plantCode", "SuperChE")
    case_id = payload.get("activeCaseId", "NOMINAL")
    return Response(
        content=content,
        media_type="application/octet-stream",
        headers={"Content-Disposition": f'attachment; filename="SuperChE_{plant_code}_{case_id}.hsc"'},
    )


@app.post("/api/export/hysys-script")
def export_hysys_script(payload: Dict[str, Any] = Body(...)) -> PlainTextResponse:
    content = generate_hysys_automation_py(payload)
    plant_code = payload.get("plantCode", "SuperChE")
    case_id = payload.get("activeCaseId", "NOMINAL")
    return PlainTextResponse(
        content=content,
        headers={"Content-Disposition": f'attachment; filename="SuperChE_{plant_code}_{case_id}_HYSYS.py"'},
    )


@app.post("/api/export/hysys-xml")
def export_hysys_xml(payload: Dict[str, Any] = Body(...)) -> Response:
    content = generate_hysys_hmb_xml(payload)
    plant_code = payload.get("plantCode", "SuperChE")
    case_id = payload.get("activeCaseId", "NOMINAL")
    return Response(
        content=content,
        media_type="application/xml",
        headers={"Content-Disposition": f'attachment; filename="SuperChE_{plant_code}_{case_id}_HYSYS_HMB.xml"'},
    )


@app.post("/api/import/aspen-csv")
async def import_aspen_csv(file: UploadFile = File(...)) -> Dict[str, Any]:
    raw = (await file.read()).decode("utf-8", errors="ignore")
    return parse_aspen_hysys_csv(raw)


@app.post("/api/import/aspen-csv-text")
def import_aspen_csv_text(body: Dict[str, str] = Body(...)) -> Dict[str, Any]:
    return parse_aspen_hysys_csv(body.get("csvText", ""))


# =============================================================================
# Bluebeam-Style PFD / P&ID Redline & Markup Persistence (Disk JSON)
# =============================================================================
MARKUPS_DIR = Path(__file__).resolve().parent.parent / "exports" / "markups"


ALLOWED_MARKUP_MODES = {"PFD", "PID", "PLOT_PLAN", "ELEVATION", "ISOMETRIC"}


def _markup_file_path(plant_code: str, mode: str) -> Path:
    safe_plant = re.sub(r"[^A-Za-z0-9_-]", "_", plant_code)[:48] or "SuperChE"
    m_up = mode.upper()
    safe_mode = m_up if m_up in ALLOWED_MARKUP_MODES else "PFD"
    MARKUPS_DIR.mkdir(parents=True, exist_ok=True)
    return MARKUPS_DIR / f"SuperChE_{safe_plant}_{safe_mode}_Markups.json"


@app.post("/api/markups/{plant_code}/{mode}")
def save_drawing_markups(plant_code: str, mode: str, payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    target = _markup_file_path(plant_code, mode)
    target.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return {
        "status": "saved",
        "path": str(target),
        "markupCount": len(payload.get("markups", [])),
    }


@app.get("/api/markups/{plant_code}/{mode}")
def load_drawing_markups(plant_code: str, mode: str) -> Dict[str, Any]:
    target = _markup_file_path(plant_code, mode)
    if not target.exists():
        return {"status": "empty", "markups": [], "eqPosOverrides": {}}
    try:
        return json.loads(target.read_text(encoding="utf-8"))
    except Exception:
        return {"status": "error", "markups": [], "eqPosOverrides": {}}
