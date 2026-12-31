# SuperChE — Parametric Chemical Plant Digital Engineering Platform

> **📘 Documentation:** Read the complete **[SuperChE User Manual (`USER_MANUAL.md`)](./USER_MANUAL.md)** — also accessible anytime inside the app via the **`Manual`** button in the top header bar.
>
> **⚠️ "Not Engineering Advice" Disclaimer & Terms of Service:** Outputs are preliminary computer-generated estimates provided **"as-is."** SuperChE enforces a **mandatory click-through banner before any CAD or report download**, and a licensed Professional Engineer must independently verify all calculations and code compliance prior to fabrication.

**SuperChE** is a web-based, process-and-physics-first digital plant engineering platform uniting **Parametric 3D CAD**, **Bidirectional PFD / P&ID / 2D Drawings**, **SuperChart P&ID Studio + PDF Import + SuperChart AI**, **Smart Vendor Sub-Packages**, **Multi-Case HMB Simulation**, **TEA / LCA**, **EPCScheduleEngine2**, **Verification Depth & 12-Family MDR Governance**, **Live FEED/EPC Documentation**, and a **Python CoolProp + Exact CAD/Simulator Compute Engine**.

Flagship Public Reference Plants (switchable in-app):
- **`Amine-CO2CCS`**: 500 TPD Post-Combustion Amine CO₂ Capture & Dual-Mode CCUS (150 bara Dense-Phase Pipeline ↔ -28 °C Ship/Truck Liquefaction + Industrial Heat Pump).
- **`Biogas-SAF`**: 10,000 Nm³/h Biogas-to-Sustainable Aviation Fuel (Dry/Steam ATR Reforming + Cobalt Fischer–Tropsch + Wax Hydrocracking + ASTM D7566 Jet-A1 Fractionation + Optional PEM Green H₂ e-SAF Boost).
- **`DAC-TSA`**: Direct Air Capture using solid-amine sorbent TVSA (450 ppm CO₂ ambient air at 15 °C / 75% RH, 60% capture efficiency, 8 GJ/tCO₂ specific regeneration duty).
- **`Nano-Cu`**: Nano Copper particle synthesis process (CuCl₂ + NaBH₄ reaction) with solvent recovery, filtration, drying, and particle-size control.

---

## Key Capabilities

1. **Parametric & Functional Components (Direct User-Entered Inputs)**
   - Every Design Basis parameter supports both range sliders and direct numerical keyboard entry (including custom editable capacity presets) driving live sizing equations and 3D geometry across all plants.
   - Real-time design constraint checks across all 7 active operating states.

2. **Bidirectional 3D Plant CAD ↔ PFD ↔ P&ID ↔ 2D CAD Drawings**
   - Interactive **Three.js 3D Digital Plant** with fluid, sub-package, thermal, and **ASME B31.3 Stress** color modes, 3D pipe supports (`Anchor`, `Guide`, `Shoe`, `Spring Hanger`), one-click **3D Thermal Expansion U-Loop** insertion, real-time **Hard & Soft 3D Clash Detection** with Auto-Fix, and analytical **ASME B31.3 & WRC-107** nozzle load screening.
   - Synchronized **PFD**, **ISA-5.1 P&ID** (with Black/Navy/Gray/White themes and interactive zoom/redline/stamp markup tools), **`PFD-AI` / `PID-AI`** subsystem knowledge graphs, and auto-projected **2D Plot Plan (GA)**, **North Elevation**, and **30° Piping Isometrics + BOM** with **AutoCAD R12 `.DXF`** and **`.SVG`** export.

3. **`SuperChart` P&ID Studio + PDF Graph Import + `SuperChart AI`**
   - Interactive P&ID studio with ISO 10628 & ISA-5.1 stencils, magnetic connection ports, orthogonal routing, Live Plant Import, and live Equipment/Line/I/O lists.
   - Client-side **PDF Drawing Graph Import** with automatic tag extraction and **`SuperChart AI`** (Build a Diagram, Agentic Process Design, Ask Questions, Brainstorm, Auto-Add Control Loops, Auto-Add PSVs).

4. **Smart Sub-Package Divisions & Vendor Management**
   - Partitions each plant into 6 modular scopes (`CORE`, `CO2_COND`, `STEAM`, `HEATPUMP`, `COOLING`, `UTILITIES`), auto-extracting **Battery-Limit Tie-Points (`TP-01`..`TP-08`)**, 3D keep-out envelopes, and per-package **Vendor RFQ Specifications (`.md`)**.

5. **Multi-Case HMB, TEA / LCA & Revision Branching**
   - Live 7-case envelope (**Nominal 100%**, **Turndown 50%**, **Turn-Up 120%**, and **4 Safety Events**), live **TEA/LCA** (`$/tCO₂`, `$/gal`, `$/kg`, NPV, IRR, carbon intensity), **15-Sheet Master Plant Excel (`.XLSX`)** with **`Key Parameters`**, and Git-style engineering revision branching (`WIP → IFR → IFA → IFC`).

6. **Live 12-Section FEED / EPC Docs, Plant-as-Code & `EPCScheduleEngine2`**
   - Auto-generated 11-document FEED book (DBM with literature references, Process Description, Equipment List, ISA-5.1 Index, Control Narrative, Utilities, Safety/HAZOP, AACE Class 3 & Class 2 Cost Estimates, Open Points, Gaps, 5 SOPs) + **Section 12 Plant-as-Code (`.md`)** suite rendered in-app as formatted **HTML tables** with standalone `.HTML`/`.MD` download.
   - **`EPCScheduleEngine2`** norm-based engineering hours (equipment-type, size-tier, metallurgy, and SIL-weighted instrument norms), Gantt schedule, and Long-Lead Items.

7. **Final Reviews, Verification Depth & 12-Family MDR Governance**
   - **Perry's 9th Ed. 5-Step Audit** (HMB closure, `LMTD ≥ 5.0 °C`, pipe `ΔP < 20% P_op` up to `600"` NPS, 3D clashes & B31.3 stress, sign-off gates).
   - **Verification Depth**: `D/R/C/A/T/U/V/M` Evidence Provenance Ladder, deterministic Input Hash (`SHA-FNV-XXXXXXXX`) Freeze/Stale tracker, Gross vs. Delivered vs. Net Avoided accounting, conservation residuals & 7-case regression, **`G1–IFC` Stage-Gates** (`FID/IFC` strictly requires external PE sign-off), and **12-Family MDR** (`DB`, `CAL`, `PFD`, `PID`, `DS`, `ME`, `PI`, `EI`, `SC`, `RFQ`, `OM`, `PM`) with `HOLD_BLOCKED` locks, independent checker sign-offs, and `.CSV`/`.MD` export.

8. **Python Rigorous Compute & Enterprise Interop Backend**
   - **FastAPI + CoolProp** EOS validation + Joule–Thomson blowdown flash checks.
   - **DWSIM (`.dwxmz`)**, **Aspen HYSYS (`.py`/`.xml`)**, **Aspen Plus (`.inp`)**, **STEP AP214 (`.stp`)**, **IFC 4.3 (`.ifc`)**, **DEXPI 1.3 (`.xml`)**, and **ISOGEN (`.PCF`)**.

---

## Quick Start

### 1. Frontend (React + TypeScript + Vite + Three.js)
```bash
npm install
npm run dev
```
Open **http://localhost:5173/** and click **`Manual`** in the top bar for the full interactive guide.

### 2. Python Rigorous Compute Backend (Optional — FastAPI + CoolProp)
```powershell
python -m venv backend/.venv
backend\.venv\Scripts\pip install -r backend/requirements.txt
backend\.venv\Scripts\python -m uvicorn main:app --app-dir backend --host 127.0.0.1 --port 8000
```
Vite automatically proxies `/api/*` requests to `http://127.0.0.1:8000`.
