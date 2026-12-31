# SuperChE User Manual

**SuperChE** is a parametric, physics-first digital chemical plant engineering platform unifying **3D Plant CAD**, **Bidirectional PFD / P&ID / 2D Drawings**, **SuperChart P&ID Studio**, **Multi-Case HMB Simulation**, **TEA / LCA Economics**, **FEED/EPC Documentation**, **EPCScheduleEngine2**, and **Verification Depth & 12-Family MDR Governance**.

> **Governance Notice:** SuperChE accelerates conceptual design, FEED, RFQ preparation, and verification workflows from a single source of truth. **No AI system may autonomously issue PE-stamped IFC (Issued for Construction) packages.** Formal HAZOP/LOPA, geotechnical/civil/electrical studies, certified final vendor drawings, and licensed Professional Engineer (PE) stamps remain mandatory prior to construction release.

---

## Table of Contents

1. [Overview & Reference Plants](#1-overview--reference-plants)
2. [Installation & Quick Start](#2-installation--quick-start)
3. [Workspace Layout & Navigation](#3-workspace-layout--navigation)
4. [Guide to All 16 Workspace Tabs](#4-guide-to-all-16-workspace-tabs)
   - [4.1 3D Plant CAD](#41-3d-plant-cad)
   - [4.2 PFD & P&ID](#42-pfd--pid)
   - [4.3 PFD-AI & PID-AI](#43-pfd-ai--pid-ai)
   - [4.4 SuperChart (P&ID Studio + PDF Import + SuperChart AI)](#44-superchart-pid-studio--pdf-import--superchart-ai)
   - [4.5 2D CAD](#45-2d-cad)
   - [4.6 Packages (Vendor Sub-Packages)](#46-packages-vendor-sub-packages)
   - [4.7 HMB Cases (7-Case Envelope)](#47-hmb-cases-7-case-envelope)
   - [4.8 TEA / LCA](#48-tea--lca)
   - [4.9 IFC Pack](#49-ifc-pack)
   - [4.10 Docs & FEED (Sections 01–12)](#410-docs--feed-sections-0112)
   - [4.11 Schedule & Hrs (EPCScheduleEngine2)](#411-schedule--hrs-epcscheduleengine2)
   - [4.12 Final Reviews (Perry's 5-Step Audit & Verification Depth)](#412-final-reviews-perrys-5-step-audit--verification-depth)
   - [4.13 Compute & CAD (CoolProp, DWSIM, HYSYS, STEP, IFC, DEXPI)](#413-compute--cad-coolprop-dwsim-hysys-step-ifc-dexpi)
   - [4.14 Revisions (Engineering Branches)](#414-revisions-engineering-branches)
5. [Master Export Reference Table](#5-master-export-reference-table)
6. [Recommended End-to-End Workflow](#6-recommended-end-to-end-workflow)
7. [Troubleshooting & FAQ](#7-troubleshooting--faq)

---

## 1. Overview & Reference Plants

SuperChE ships with **four flagship public reference plants**, all switchable from the Plant Selector in the top header bar. Every capacity preset is user-editable via sliders or direct keyboard entry.

| Plant Code | Process Technology | Default Capacity (Editable) | Core Unit Operations | Primary TEA / Product Metric |
| :--- | :--- | :--- | :--- | :--- |
| **`Amine-CO2CCS`** | Post-Combustion Amine CO₂ Capture & Dual-Mode CCUS | 500 TPD CO₂ (presets: 250 / 500 / 1,000 TPD) | Direct contact cooler, absorber, amine stripper, industrial heat pump, dense-phase 150 bara pipeline or -28 °C liquefaction | `$/tCO₂` captured, LCOC, NPV, IRR |
| **`Biogas-SAF`** | Biogas-to-Sustainable Aviation Fuel (ASTM D7566 Jet-A1) | 10,000 Nm³/h biogas | Dry/steam ATR reforming, cobalt Fischer–Tropsch synthesis, wax hydrocracking, Jet-A1 fractionation, optional PEM green H₂ boost | `$/gal` SAF MESP @ 10% IRR, CI |
| **`DAC-TSA`** | Direct Air Capture (Solid-Amine TSA / TVSA) | Ambient air at 450 ppm CO₂, 15 °C, 75% RH (60% capture eff., 8 GJ/tCO₂ regen) | Modular air contactor banks, solid-amine TVSA regen skids, vacuum/condensing knockout, CO₂ compression & dehydration | `$/tCO₂` captured, net avoided CO₂ |
| **`Nano-Cu`** | Nano Copper Particle Synthesis (CuCl₂ + NaBH₄) | Continuous/batch nanoparticle capacity (editable) | Controlled precipitation reactor, solvent recovery, filtration/washing, drying & inert packaging, off-gas H₂ handling | `$/kg` Nano-Cu, particle size (nm) |

> **Single Source of Truth (SSOT):** Changing any Design Basis parameter, equipment override, pipe route override, or operating case immediately recalculates HMB streams, equipment sizing, Perry's hydraulic/LMTD checks, 3D geometry & clash detection, ASME B31.3 stress, TEA/LCA economics, `EPCScheduleEngine2` hours, 12-Family MDR status, and the deterministic Input Hash (`SHA-FNV-XXXXXXXX`).

---

## 2. Installation & Quick Start

### Prerequisites

| Component | Requirement | Notes |
| :--- | :--- | :--- |
| **Node.js** | v18+ (LTS recommended) | Required for React 19 / Vite 6 frontend |
| **npm** | v9+ | Installed with Node.js |
| **Python** | 3.11+ (optional) | Required only for the **Compute & CAD** backend (`CoolProp` EOS, native `.dwxmz` / `.inp` / `.stp` / `.ifc` generators) |
| **Browser** | Modern Chromium, Edge, Firefox, or Safari | WebGL required for the 3D Plant CAD viewport |

### Step 1: Start the Frontend (Required)

```bash
npm install
npm run dev
```

Open **http://localhost:5173/** in your browser. All core engineering views, 3D CAD, PFD/P&ID, `SuperChart` (including client-side PDF graph import and `SuperChart AI`), TEA/LCA, `EPCScheduleEngine2`, Perry's Final Reviews, Verification Depth & MDR, and Excel/DXF/PCF/CSV/MD/HTML exports run directly in the browser.

### Step 2: Start the Python Compute Backend (Optional — Rigorous EOS & Enterprise CAD)

On **Windows (PowerShell)**:

```powershell
python -m venv backend/.venv
backend\.venv\Scripts\pip install -r backend/requirements.txt
backend\.venv\Scripts\python -m uvicorn main:app --app-dir backend --host 127.0.0.1 --port 8000
```

On **macOS / Linux**:

```bash
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
backend/.venv/bin/python -m uvicorn main:app --app-dir backend --host 127.0.0.1 --port 8000
```

Vite automatically proxies all `/api/*` requests from port `5173` to `http://127.0.0.1:8000`. Check backend connectivity inside the **`Compute & CAD`** tab.

---

## 3. Workspace Layout & Navigation

SuperChE uses a consistent five-zone CAD engineering layout:

| Screen Zone | Location | Purpose |
| :--- | :--- | :--- |
| **Top Header Bar** | Top edge | SuperChE logo, **Plant Selector**, revision/maturity badge, **16 Workspace Tabs**, **7-Case Operating Selector**, **`Manual`** button (opens this manual in-app), and **`Export`** dropdown menu. |
| **Live KPI Telemetry Ribbon** | Below header | Real-time plant output, thermal/steam duty, electric power, cooling duty, effective CAPEX, TEA headline metric, and 3D clash / B31.3 stress indicators. Clicking metrics jumps directly to the relevant tab. |
| **Design Basis Sidebar** | Left panel | Editable capacity presets (**Reset** supported), parameter sliders with **direct numeric keyboard entry** (accepting custom out-of-range values), process mode selectors, and Perry's gate alerts. |
| **Center Workspace** | Main canvas | Displays whichever of the 16 Workspace Tabs is active (3D scene, PFD/P&ID, `SuperChart`, tables, reports, Gantt, etc.). |
| **Parametric Inspector** | Right panel | Inspects the currently selected **equipment unit** or **process stream** with live overrides (dimensions, material, duty, pressure drop, 3D routing offsets) and quick jump links. *(Auto-hidden in `SuperChart` to maximize studio canvas space.)* |

### Tips for Editing Inputs
- **Direct entry:** Click inside any numeric input box next to a slider to type an exact value (for example, `20` TPD for `Amine-CO2CCS`, `10` Nm³/h for `Biogas-SAF`, or custom feed composition).
- **Custom capacity presets:** Editable preset buttons let you test plant scaling rapidly and reset back to factory baselines with one click.
- **Operating Case Switching:** Use the top-right dropdown (`[NOM]`, `[TD50]`, `[TU120]`, `[S-01]`..`[S-04]`) at any time to evaluate every view under Turndown, Turn-Up, or Safety Events.

---

## 4. Guide to All 16 Workspace Tabs

### 4.1 3D Plant CAD

Interactive Three.js digital twin of the active plant synchronized with live sizing equations.

- **Color Visualization Modes:** Switch between **Fluid**, **Sub-Package**, **Thermal**, and **ASME B31.3 Stress** color coding.
- **Pipe Supports & Expansion Loops:** Add or inspect 3D pipe supports (`Anchor`, `Guide`, `Shoe`, `Spring Hanger`) and insert one-click **3D Thermal Expansion U-Loops** on high-stress lines.
- **Spatial Clash Detection:** Continuously reports **Hard Clashes** (equipment/piping collisions) and **Soft Clashes** (clearance/maintenance envelope violations) with **Auto-Fix** routing adjustments.
- **Nozzle Load Screening:** Analytical **ASME B31.3** and **WRC-107** nozzle stress ratio checks update live as you edit routes or temperatures.
- **Selection:** Click any vessel, heat exchanger, compressor, or pipe run to open its parameters and routing overrides in the right **Parametric Inspector**.

### 4.2 PFD & P&ID

Bidirectional ANSI-D (`1800 × 980`) **Process Flow Diagram (PFD)** and **Piping & Instrumentation Diagram (P&ID)** views with clean, collision-free equipment symbols and non-overlapping tags.

- **Drawing Themes:** Switch background style between **Black**, **Navy**, **Gray**, and **White** to match CAD dark rooms or printable markups.
- **Interactive Redline & Markup Toolbar:**
  - Smooth **Zoom In / Out / Fit** and **Pan**.
  - Markup tools: freehand **Pen**, **Arrow / Leader**, **Callout Note**, **Revision Cloud**, **Highlight**, and **Review Stamps** (`APPROVED`, `HOLD`, `CHECKED`, `REVISE`).
  - **Save / Restore / Clear** markups and export annotated diagrams as **`.SVG`**.

### 4.3 PFD-AI & PID-AI

Subsystem-level semantic knowledge graphs designed for fast engineering interrogation and AI-ready data exchange.

- Filter by **Sub-Package / Subsystem** to isolate unit operations, utility loops, and control relationships.
- Ask **natural-language engineering questions** (e.g., upstream/downstream dependencies, relief paths, instrumentation linked to a vessel, utility consumers).
- Inspect node/edge metadata and export the knowledge graph in **`.JSON`** or **Cypher** format for external graph databases.

### 4.4 SuperChart (P&ID Studio + PDF Import + SuperChart AI)

A full interactive engineering diagramming studio combining standardized P&ID CAD symbols with AI-assisted drafting.

- **ISO 10628 & ISA-5.1 Stencil Library:** Drag-and-drop vessels, columns, reactors, heat exchangers, pumps, compressors, valves, control valves, PSVs, instrument bubbles, and process/utility blocks onto the canvas.
- **Magnetic Ports & Orthogonal Routing:** Connect equipment nozzles and instruments with automatic orthogonal snapping, line styles (process, utility, electrical, pneumatic/signal), line tags, and flow arrows.
- **Live Plant Import:** Pull the active SuperChE plant's equipment, streams, and tags directly into an editable `SuperChart` drawing.
- **PDF Drawing Graph Import:**
  - Import external engineering **`.PDF`** drawings entirely client-side (no file leaves your machine).
  - Choose page number, adjust background rendering scale/opacity, and use **Auto-Tag Extraction** to detect equipment/instrument labels and vector geometry onto an editable layer.
- **`SuperChart AI` Assistant Panel:**
  - **Build a Diagram:** Generate structured P&ID or block-flow layouts from a plain-English description.
  - **Agentic Process Design:** Multi-step synthesis of equipment, interconnecting lines, and design metadata.
  - **Ask Questions / Brainstorm Ideas:** Review topology, missing isolation, or debottlenecking ideas against the active canvas.
  - **One-Click Engineering Actions:** **Auto-Add Control Loops** (ISA-5.1 transmitters, controllers, control valves) and **Auto-Add PSVs** (pressure relief valves with set-pressure annotations).
- **Live Engineering Lists & Export:** Dynamically synchronized **Equipment List**, **Line List**, and **Instrument / I/O List** tabs inside the studio, plus **`.SVG`** and **`.JSON`** export/import.

### 4.5 2D CAD

Auto-projected fabrication and layout drawings synchronized with the 3D plant model:

- **Plot Plan (General Arrangement / GA)** with equipment footprints, coordinates, and battery limits.
- **North Elevation** showing vessel heights, pipe rack tiers, and overhead clearances.
- **30° Piping Isometrics + Bill of Materials (BOM)** with spool lengths, diameters, fittings, and line specs.
- Direct **AutoCAD R12 `.DXF`** and **`.SVG`** export.

### 4.6 Packages (Vendor Sub-Packages)

Modular decomposition of the plant into **6 smart procurement sub-packages**:

- **Core Process (`CORE`)**
- **Product / CO₂ Conditioning (`CO2_COND`)**
- **LP Steam / Thermal (`STEAM`)**
- **Industrial Heat Pump (`HEATPUMP`)**
- **Cooling Tower (`COOLING`)**
- **Utilities & Balance of Plant (`UTILITIES`)**

Select qualified vendors per package, inspect auto-extracted **Battery-Limit Tie-Points (`TP-01`..`TP-08`)** and 3D keep-out envelopes, and download per-package **Vendor RFQ Specifications (`.MD`)**.

### 4.7 HMB Cases (7-Case Envelope)

Full Heat & Material Balance table covering **7 simultaneous operating states**:

| Case Code | Operating Case | Purpose |
| :--- | :--- | :--- |
| **`NOM`** | Nominal (100%) | Design basis rating and normal sizing |
| **`TD50`** | Turndown (50%) | Low-load hydraulics, minimum velocity & control valve rangeability |
| **`TU120`** | Turn-Up (120%) | Peak hydraulic capacity, flood/ΔP margins & motor sizing |
| **`S-01`..`S-04`** | 4 Safety / Upset Events | Blocked outlet, cooling water failure, API 521 fire case, compressor/equipment trip |

Review mass flow, molar flow, temperature, pressure, vapor fraction, duty, and composition across every stream; export all 7 cases with **All-Cases HMB (`.CSV`)**.

### 4.8 TEA / LCA

Live Techno-Economic Analysis (TEA) and Life-Cycle Assessment (LCA) synced to plant CAPEX, utility duties, and product throughput.

- Edit financial and utility assumptions (capacity factor, electricity price, fuel/steam price, discount rate, plant life, tax/credit incentives, feedstock cost).
- Review **CAPEX**, **Fixed/Variable OPEX**, **NPV**, **IRR**, and **Minimum Selling Price / Levelized Cost @ 10% IRR** (`$/tCO₂` captured, `$/gal` SAF, or `$/kg` Nano-Cu).
- Inspect **Carbon Intensity (CI)**, Scope 1/2/3 breakdowns, and net GHG reduction %.
- Export full economics and assumptions via **TEA & LCA Summary (`.CSV`)**.

### 4.9 IFC Pack

Discipline-level detailed engineering deliverables supporting progression toward Issued for Construction (IFC):

- **ASME Sec. VIII Div. 1** vessel shell/head wall thickness and MAWP calculations.
- **API 520 / 521** Pressure Safety Valve (PSV) sizing register and orifice selection.
- **IEC 61511** Safety Instrumented System (SIS) Cause & Effect matrix and SIL tiers.
- **NEC / IEC** electrical load list, Motor Control Center (MCC) schedule, and Single-Line Diagram (SLD) summary.
- One-click **ISOGEN Piping Component File (`.PCF`)** spool export for piping fabrication tools.

### 4.10 Docs & FEED (Sections 01–12)

Auto-generated **12-Section engineering documentation suite** updated in real time as plant inputs change:

- **Sections 01–11 (Live FEED Book):**
  1. Design Basis Memorandum (DBM) *with peer-reviewed literature references*
  2. Process Description
  3. Master Equipment List
  4. ISA-5.1 Instrument & Control Valve Index
  5. Process Control Narrative
  6. Utilities Summary
  7. Process Safety & HAZOP Basis
  8. AACE Class 3 (FEED) & Class 2 (3D MTO) Cost Estimation
  9. Open Points Register
  10. Engineering Gaps Register
  11. 5 Operations SOPs (Cold Start-Up, Normal, Turndown/Turn-Up Ramp, Shutdown, Emergency/ESD)
- **Section 12 (Plant-as-Code `.md` Repository Suite):**
  - Displays the plant's 6 controlled Plant-as-Code Markdown documents with a **crisp native HTML Table Renderer** (aligned columns, borders, numeric formatting).
  - Toggle between **HTML View** and **Raw Markdown**.
  - Export individual files as standalone printable **`.HTML`** or raw **`.MD`**.

### 4.11 Schedule & Hrs (`EPCScheduleEngine2`)

Norm-based EPC engineering hour and schedule estimator documented in `EPC.md`:

- Calculates discipline engineering hours using **equipment-type, size-tier, metallurgy factor, and SIL-weighted instrument norm tables**.
- Displays discipline breakdowns (Process, Piping, Mechanical, Civil/Structural, Electrical, I&C, HSE, Project Management).
- Generates an **EPC Gantt Timeline**, **Long-Lead Item (LLI)** procurement milestones, and downloadable methodology documentation.

### 4.12 Final Reviews (Perry's 5-Step Audit & Verification Depth)

Combines classical chemical engineering QA/QC with structured verification governance across four sub-views.

#### A. Perry's 9th Ed. 5-Step Audit
1. **Step 1 — HMB Consistency:** Verifies feedstock flow rate matches plant capacity and checks overall/species mass closure.
2. **Step 2 — Equipment & Heat Exchanger Sizing:** Checks vessel residence times, column hydraulics, and verifies **`LMTD >= 5.0 °C`** across exchangers.
3. **Step 3 — Piping Hydraulics:** Enforces **`ΔP < 20% of P_op`** and reasonable velocities (max NPS extended up to **`600"`** for ultra-large air/flue-gas ducts).
4. **Step 4 — 3D Clash & B31.3 Stress:** Confirms zero hard spatial clashes and thermal stress ratios `<= 100%`.
5. **Step 5 — Discipline Sign-Off:** Interactive status cycling (`PENDING → APPROVED → HOLD`) synced with the **Step Review Gate Bar** shown at the top of engineering tabs.

#### B. Verification Depth (`VERIFICATION` sub-tab)
- **Evidence Provenance Ladder (`D / R / C / A / T / U / V / M`):** Tags every major figure honestly by evidence class (`D` Design Basis, `R` Rigorous/Parametric Model, `C` Checked Calculation, `A` Allowance/Factored Estimate, `T` Theoretical/Literature Target, `U` Unverified/Hold, `V` Validated Reference, `M` Measured Lab/Pilot Data — never falsely claiming `M`-level data when none is uploaded).
- **Deterministic Input Hash (`SHA-FNV-XXXXXXXX`):** Computes a live fingerprint of plant inputs; supports **Freeze Baseline** and warns **STALE** whenever any input drifts from the frozen baseline.
- **Gross vs. Delivered vs. Net Avoided Accounting:** Explicitly separates gross capture/production, retention-adjusted delivered product, Scope 2 parasitic power emissions, and thermal fuel emissions.
- **Conservation Residuals & 7-Case Regression Suite:** Quantifies closure deltas and tracks pass rate across all 7 operating cases.
- **Tag & Unit Conflict Audit:** Flags duplicate tags or inconsistent engineering units.

#### C. Stage-Gates (`STAGE_GATES` sub-tab)
- Evaluates 5 Go/No-Go gates: **`G1` (Basis & Audit)**, **`G2` (Solver & FEED Baseline)**, **`G3` (Independent Verification & Pilot Data)**, **`G4` (Conditional Commercial Freeze)**, and **`FID / IFC` (Always `NO-GO` inside software)**.
- Includes a 6-row **AI-Assisted Execution & Quality KPI Scorecard**.

#### D. 12-Family Master Deliverable Register (`MDR` sub-tab)
- Organizes project deliverables into **12 standard families** (`DB`, `CAL`, `PFD`, `PID`, `DS`, `ME`, `PI`, `EI`, `SC`, `RFQ`, `OM`, `PM` — mapped toward 350 commercial target positions).
- Enforces **`HOLD_BLOCKED`** locks on deliverables tied to unresolved critical holds.
- Supports **Independent Human Checker Sign-Off** (`D0 → A0` revision promotion).
- Exports the full MDR to **`.CSV`** or **`.MD`**.

### 4.13 Compute & CAD (CoolProp, DWSIM, HYSYS, STEP, IFC, DEXPI)

Requires the optional Python FastAPI backend (`http://127.0.0.1:8000`).

- **CoolProp EOS Validation:** Rigorous thermodynamic checks (Span–Wagner CO₂, Methane, H₂, n-Dodecane SAF, IAPWS-95 Steam/Water) and Joule–Thomson blowdown flash screening.
- **Process Simulator Interop:** Generate native **DWSIM (`.dwxmz`)**, **Aspen HYSYS COM builder (`.py`) & 7-Case HMB (`.xml`)**, **Aspen Plus (`.inp`)**, and import **Aspen/HYSYS Stream `.CSV`** tables.
- **3D & P&ID Enterprise CAD:** Export exact **ISO 10303-21 STEP AP214 (`.stp`)** B-Rep solids, **ISO 16739 IFC 4.3 (`.ifc`)** BIM, and **DEXPI 1.3 P&ID (`.xml`)**.

### 4.14 Revisions (Engineering Branches)

Git-style version control for plant design alternatives:

- Checkout or create **design branches** (e.g., comparing pipeline compression vs. liquefaction, or heat-pump vs. direct steam cases).
- Commit current parameters, equipment overrides, route overrides, and vendor choices to the active branch.
- Promote branch maturity gates: **`WIP → IFR → IFA → IFC`**.
- View side-by-side **Redline Diffs** showing every changed KPI, parameter, and cost delta between branches.

---

## 5. Master Export Reference Table

| Export Format | Description | Where to Trigger |
| :--- | :--- | :--- |
| **Master Plant Excel (`.XLSX`)** | 15-sheet workbook incl. **`Key Parameters`** (process, kinetics, OPEX, CAPEX, NPV, MESP @ 10% IRR) | Top Bar → **Export** |
| **Full 11-Doc FEED Book (`.MD`)** | Complete live FEED documentation book in Markdown | Top Bar → **Export** |
| **Plant-as-Code Docs (`.HTML` / `.MD`)** | Standalone printable HTML tables or raw `.MD` for Section 12 docs | **Docs & FEED** → Section 12 |
| **User Manual (`.HTML` / `.MD`)** | Printable HTML or Markdown copy of this manual | Top Bar → **Manual** |
| **ISOGEN Piping Isometrics (`.PCF`)** | Spool/isometric piping fabrication component file | Top Bar → **Export** / **IFC Pack** |
| **2D Plot Plan (`.DXF`)** | AutoCAD R12 compatible Plot Plan & GA | Top Bar → **Export** / **2D CAD** |
| **All-Cases HMB (`.CSV`)** | Complete 7-case stream table | Top Bar → **Export** / **HMB Cases** |
| **Equipment List (`.CSV`)** | Sized equipment register with duties, specs & materials | Top Bar → **Export** |
| **Instruments & Valves (`.CSV`)** | ISA-5.1 index, control valves & I/O count | Top Bar → **Export** |
| **TEA & LCA Summary (`.CSV`)** | Economic basis, CAPEX/OPEX, NPV, IRR, MESP & CI | Top Bar → **Export** / **TEA / LCA** |
| **Cost Class 3 & 2 (`.CSV`)** | Factored Class 3 & 3D MTO Class 2 cost breakdown | Top Bar → **Export** |
| **MDR Register (`.CSV` / `.MD`)** | 12-Family Master Deliverable Register with HOLDs & revisions | **Final Reviews** → **MDR** |
| **Annotated PFD / P&ID / 2D / Studio (`.SVG`)** | Vector graphics with redlines or `SuperChart` schematics | **PFD**, **P&ID**, **2D CAD**, **SuperChart** |
| **Plant Semantic Graph / Studio (`.JSON`)** | Full structured JSON snapshot or Cypher export | Top Bar → **Export** / **PFD-AI** / **SuperChart** |
| **DWSIM / HYSYS / Aspen (`.dwxmz`, `.py`, `.xml`, `.inp`)** | Process simulation files via Python backend | **Compute & CAD** |
| **STEP / IFC / DEXPI (`.stp`, `.ifc`, `.xml`)** | Exact B-Rep 3D CAD, BIM & smart P&ID exchange | **Compute & CAD** |

---

## 6. Recommended End-to-End Workflow

1. **Select Plant & Set Design Basis:** Choose one of the 4 reference plants from the top bar, set target capacity (preset or direct entry), and tune process conditions in the left **Design Basis Sidebar**.
2. **Verify 7-Case HMB:** Open **`HMB Cases`** and cycle through `NOM`, `TD50`, `TU120`, and Safety Cases `S-01`..`S-04` to confirm flow and duty envelopes.
3. **Review 3D Layout, Clashes & Stress:** In **`3D Plant CAD`**, switch to **ASME B31.3 Stress** mode, inspect any hard/soft clashes, run **Auto-Fix**, and add expansion loops/supports where required.
4. **Draft & Annotate Diagrams:** Inspect **`PFD`**, **`P&ID`**, **`PFD-AI`**, **`PID-AI`**, and **`2D CAD`**; switch themes or add review redlines. For custom edits, PDF imports, or AI-assisted loop/PSV additions, open **`SuperChart`**.
5. **Configure Sub-Packages & Economics:** In **`Packages`**, choose vendors and inspect Tie-Points. In **`TEA / LCA`**, adjust local electricity/fuel/capital parameters and review `$/tCO₂`, `$/gal`, or `$/kg`.
6. **Run Verification & Stage-Gates:** Open **`Final Reviews`**:
   - Resolve any `FAIL` items in **Perry's 5-Step Audit** (`LMTD >= 5.0 °C`, `ΔP < 20% P_op`, HMB closure).
   - Check **`VERIFICATION`** evidence tags and click **Freeze Baseline** to lock the Input Hash.
   - Review **`STAGE_GATES`** (`G1–G4`) and sign off checked deliverables in **`MDR`** (while leaving unresolved holds as `HOLD_BLOCKED`).
7. **Export Engineering Package:** Download the **15-Sheet Master Excel (`.XLSX`)**, **Full FEED Book (`.MD`)**, **`.DXF`**, **`.PCF`**, **`.CSV`**, and (with backend running) **CoolProp / DWSIM / HYSYS / STEP / IFC / DEXPI** files.
8. **Advance to External PE Review (Pre-IFC):** Issue RFQ packages with conditional holds, collect binding vendor Certified Final Data (CFD), complete external HAZOP/LOPA, geotech, civil, and ETAP studies, and obtain licensed **PE stamp** outside SuperChE prior to IFC release.

---

## 7. Troubleshooting & FAQ

### Changes don't appear after an update
Perform a hard browser refresh (**`Ctrl + F5`** on Windows/Linux, **`Cmd + Shift + R`** on macOS) so cached JS/CSS bundles reload.

### `Compute & CAD` shows Backend Offline
Verify the FastAPI server is running on port `8000` (`http://127.0.0.1:8000/docs`) and that `backend/requirements.txt` packages (including `CoolProp`) are installed inside `backend/.venv`.

### How do I reset all plant parameters back to defaults?
- Click **`Reset`** inside the Design Basis Sidebar to restore default parameters for the active plant, **or**
- Reload the page / clear browser site data if you want to discard temporary UI/session state.

### My PDF import in `SuperChart` looks faint or blank
- Confirm the file is a valid, unencrypted **`.PDF`** (scanned raster PDFs render visually as background images, whereas vector/text PDFs enable automatic equipment/instrument tag extraction).
- Adjust the background opacity slider and page selector inside the **`SuperChart`** PDF Import drawer.

### Why is `FID / IFC` always marked `NO-GO` inside SuperChE?
By design and engineering ethics, software tools cannot replace binding vendor Certified Final Data (CFD), site geotechnical/structural calculations, ETAP arc-flash/short-circuit studies, formal multi-discipline HAZOP/LOPA approval, or a licensed **Professional Engineer (PE) stamp**. SuperChE enforces this gate honestly so FEED/RFQ packages are never misrepresented as IFC-ready.

### Why do I see `0` `M`-level measured data points?
In the `VERIFICATION` evidence ladder, **`M`** is strictly reserved for calibrated **Measured** lab, bench, or pilot datasets. Until real experimental datasets are uploaded and verified, SuperChE reports `0` `M`-level entries rather than conflating modeled (`R`/`T`) values with measured performance.

---

*SuperChE — Parametric Digital Plant Engineering Platform · Maintained at [github.com/YuanyhdyGIT/SuperChE](https://github.com/YuanyhdyGIT/SuperChE)*
