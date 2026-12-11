# SuperChE — Parametric Chemical Plant Digital Engineering Platform

**SuperChE** is a web-based, process-and-physics-first digital plant engineering platform uniting **Parametric 3D CAD**, **Bidirectional PFD / P&ID / 2D Drawings**, **Smart Vendor Sub-Packages**, **Multi-Case HMB Simulation**, **Live FEED/EPC Documentation**, and a **Python CoolProp + Exact CAD/Simulator Compute Engine**.

Flagship Reference Plants (switchable in-app):
- **`Amine-CO2CCS`**: 500 TPD Post-Combustion Amine CO₂ Capture & Dual-Mode CCUS (150 bara Dense-Phase Pipeline ↔ -28 °C Ship/Truck Liquefaction + Industrial Heat Pump).
- **`Biogas-SAF`**: 10,000 Nm³/h Biogas-to-Sustainable Aviation Fuel (Dry/Steam ATR Reforming + Cobalt Fischer–Tropsch + Wax Hydrocracking + ASTM D7566 Jet-A1 Fractionation + Optional PEM Green H₂ e-SAF Boost).

---

## Key Capabilities

1. **Parametric & Functional Components (Direct User-Entered Inputs)**
   - Every Design Basis parameter supports both range sliders and direct numerical keyboard entry (including custom out-of-range engineering values) driving live sizing equations and 3D geometry across both plants.
   - Real-time design constraint checks across all 7 active operating states.

2. **Bidirectional 3D Plant CAD ↔ PFD ↔ P&ID ↔ 2D CAD Drawings**
   - Interactive **Three.js 3D Digital Plant** with fluid, sub-package, thermal, and **ASME B31.3 Stress** color modes.
   - Detailed in-browser piping CAD: 3D pipe supports (`Anchor`, `Guide`, `Shoe`, `Spring Hanger`), one-click **3D Thermal Expansion U-Loop** insertion, real-time **Hard & Soft 3D Clash Detection** with Auto-Fix, and analytical **ASME B31.3 & WRC-107** nozzle load screening.
   - Synchronized **PFD**, **ISA-5.1 P&ID**, and auto-projected **2D Plot Plan (GA)**, **North Elevation**, and **30° Piping Isometrics + BOM** with **AutoCAD R12 `.DXF`** and `.SVG` export.

3. **Smart Sub-Package Divisions & Vendor Management**
   - Partitions the plant into 6 modular scopes: **Capture Core (`CORE`)**, **CO₂ Compression & Conditioning (`CO2_COND`)**, **LP Steam (`STEAM`)**, **Industrial Heat Pump (`HEATPUMP`)**, **Cooling Tower (`COOLING`)**, and **Utilities & BoP (`UTILITIES`)**.
   - Auto-extracts **Battery-Limit Tie-Points (`TP-01`..`TP-08`)**, 3D keep-out envelopes, and per-package **Vendor RFQ Specifications (`.md`)**.

4. **Multi-Case HMB Process Model & Revision Branching**
   - Live 7-case envelope: **Nominal (100%)**, **Turndown (50%)**, **Turn-Up (120%)**, and 4 Safety Events (**Blocked Stripper Outlet**, **Cooling Water Failure**, **API 521 Fire Case**, **CO₂ Compressor Trip**).
   - Git-style Engineering Revision Branching (`opt-a-pipeline-150bar`, `opt-b-liquefaction-ship`, `opt-c-no-heatpump-steam`), `WIP → IFR → IFA → IFC` maturity gates, and side-by-side Redline Diff.

5. **Live 11-Document FEED / EPC Engineering Suite**
   - Auto-generated Design Basis (DBM) **with peer-reviewed literature references**, Process Description, Master Equipment List, ISA-5.1 Instrument & Control Valve Index, Process Control Narrative, Utilities Summary, Process Safety & HAZOP, **AACE Class 3 (FEED) & Class 2 (3D MTO) Cost Estimation + LCOC / SAF MESP**, Open Points Register, Engineering Gaps, and 5 Operations SOPs.

6. **Python Rigorous Compute & Enterprise Interop Backend (Phase 3)**
   - **FastAPI + CoolProp (Span–Wagner CO₂, Methane, H₂, n-Dodecane SAF & IAPWS-95 Steam/Water)** validation + Joule–Thomson safety blowdown flash checks.
   - **DWSIM Native Simulation (`.dwxmz`)**, **Aspen HYSYS COM Case Builder (`.py`) & 7-Case HMB (`.xml`)**, **Aspen Plus (`.inp`)**, and **Aspen/HYSYS Stream CSV** round-trip import.
   - Exact **ISO 10303-21 STEP AP214 (`.stp`)** B-Rep 3D solids, **ISO 16739 IFC 4.3 (`.ifc`)** Plant BIM, and **DEXPI 1.3 P&ID (`.xml`)**.

---

## Quick Start

### 1. Frontend (React + TypeScript + Vite + Three.js)
```bash
npm install
npm run dev
```
Open **http://localhost:5173/**.

### 2. Python Rigorous Compute Backend (FastAPI + CoolProp)
```bash
python -m venv backend/.venv
backend/.venv/Scripts/pip install -r backend/requirements.txt
backend/.venv/Scripts/python -m uvicorn main:app --app-dir backend --host 127.0.0.1 --port 8000
```
Vite automatically proxies `/api/*` requests to `http://127.0.0.1:8000`.
