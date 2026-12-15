# SuperChE `EPCScheduleEngine2` — Engineering Hours & Master Schedule Methodology

**Engine Module:** `src/engine/epcScheduleEngine2.ts`  
**UI Workspace:** `Schedule & Hrs` tab (`src/components/ScheduleHoursView.tsx`)  
**Excel Workbook Integration:** Sheet #15 — `14_Schedule_Eng_Hours` (`backend/excel_exporter.py`)  
**CSV Export:** `SuperChE_<PlantCode>_EPCScheduleEngine2.csv`

---

## 1. Purpose & Architectural Evolution

`EPCScheduleEngine2` is SuperChE's **true bottom-up EPCM norm-table engine** for estimating home-office engineering man-hours, staffing profiles (FTE), engineering cost, and integrated project schedules across all three industry stage-gate phases:

1. **FEL-2 (Select / Preliminary Design)** — AACE Class 4 ($\pm 20\text{--}30\%$) $\rightarrow$ **Gate 2**
2. **FEL-3 / FEED (Define / Basic Engineering)** — AACE Class 3 ($\pm 10\text{--}15\%$) $\rightarrow$ **Gate 3 / FID**
3. **Detail Engineering (Execute / EPC)** — Control Budget $\rightarrow$ **IFC, Mechanical Completion & Startup**

### Why Bottom-Up Norm Tables Beat `% of TIC` Heuristics

Traditional parametric EPC estimators rely on a top-down percentage of Total Installed Cost (e.g., $10\%\text{--}12\%$ of TIC) or a flat average number of hours per equipment tag. That approach fails badly across diverse chemical plants:

* A large-tonnage commodity unit (`Biogas-SAF`, $\$122.5\text{M}$ TIC, 21 major units) has high equipment steel cost ($Q^{0.65}$ scaling), so home-office engineering is typically **$6.5\%\text{--}11\%$ of TIC**.
* A compact, first-of-a-kind fine-chemical / specialty nano-materials unit (`Nano-Cu`, $\$22.8\text{M}$ TIC, 23 tagged units) still requires full P&IDs, Hastelloy C-276 metallurgy, Class I Div 1 ATEX design, 3× inertized centrifuges, 10 online analyzers, and IEC 61511 SIL-2 SIS logic—pushing home-office engineering to **$20\%\text{--}28\%$ of TIC**, which matches published AACE / IPA / Westney benchmarks for $\$15\text{--}30\text{M}$ specialty chemical facilities.

`EPCScheduleEngine2` eliminates top-down guesswork by inspecting every live object inside the active SuperChE Single Source of Truth (`SolvedPlantModel`):

* Every tagged **equipment unit** (`kind`, 3D geometry, thermal duty, shaft power, metallurgy, design $P/T$, vacuum, hazardous area)
* Every **3D piping stream** (NPS diameter tier, pipe spec/alloy/rating, 3D routed length, support count, ASME B31.3 stress / expansion loops)
* Every **instrument, control valve, analyzer & PSV** (ISA-5.1 category & IEC 61511 SIL rating)
* Every **electrical feeder** (`13.8 kV`, `4.16 kV`, `480 V`, `120 V UPS/SIS` $\times$ NEC/ATEX area classification)
* Every **modular vendor sub-package** and **battery-limit tie-point**

---

## 2. EPC Stage-Gate Guideline Matrix

All deliverables, milestones, cost estimate classes, and discipline stage splits are anchored to the standard three-stage chemical plant EPC framework:

| Attribute | FEL-2 (Select / Preliminary Design) | FEL-3 / FEED (Define / Basic Engineering) | Detail Engineering (Execute / EPC) |
| :--- | :--- | :--- | :--- |
| **Core Objective** | Evaluate alternatives and select one preferred concept. | Freeze scope and produce a control-grade design for Final Investment Decision (FID). | Translate basic design into Issued for Construction (IFC) documents. |
| **Cost Estimate** | AACE Class 4 ($\pm 20\%$ to $30\%$) | AACE Class 3 ($\pm 10\%$ to $15\%$) | Control budget (tracking actual commitments) |
| **Process (PFDs / P&IDs)** | Issued for Design (IFD) PFDs and H&MB; preliminary P&IDs. | Frozen PFDs and H&MB; HAZOP-reviewed P&IDs with line/instrument lists. | IFC P&IDs incorporating final vendor data and tie-in details. |
| **Equipment** | Major equipment sizing and process datasheets; budget quotes. | Purchase-ready datasheets for long-lead items; binding vendor bids. | Purchase orders issued; vendor drawing reviews (VDR) and shop fabrication. |
| **Piping & Layout** | Preliminary plot plan and major equipment arrangement. | Refined plot plan, 30%–60% 3D model, critical stress analysis, and MTOs. | 90%–100% 3D model, piping isometrics, pipe support details, and final MTOs. |
| **Safety & Risk** | Qualitative hazard identification (HAZID) and risk register. | Formal HAZOP, relief/flare sizing (PSVs), and hazardous area classification. | SIL verification, safety system logic programming, and pre-startup safety review (PSSR). |
| **Gate / Milestone** | **Gate 2:** Concept selection & approval to fund FEL-3. | **Gate 3 / FID:** Full project funding & EPC contract award. | **MC & Startup:** Mechanical completion, commissioning, and startup. |

---

## 3. Mathematical Architecture & Bottom-Up Roll-Up

`EPCScheduleEngine2` aggregates **seven physical norm modules** plus plant-wide integration studies directly into the **eight EPC engineering disciplines**, then partitions each discipline across FEL-2, FEL-3 / FEED, and Detail Engineering:

$$H_{\text{Total}} = \sum_{d \in \mathcal{D}} H_d, \quad \mathcal{D} = \{\text{PROC}, \text{MECH}, \text{PIPE}, \text{INST}, \text{SAFE}, \text{ELEC}, \text{CSA}, \text{PMCS}\}$$

Each discipline total $H_d$ is assembled from traceable norm sums (rounded to the nearest $10\text{ hrs}$):

1. **Process (`PROC`):**
   $$H_{\text{PROC}} = \sum_{i=1}^{N_{\text{eq}}} \left(H_{\text{eq},i} \cdot s^{\text{proc}}_i\right) + H_{\text{proc,plant}} + 0.25\, H_{\text{pkg}}$$
2. **Mechanical & Rotating Equipment (`MECH`):**
   $$H_{\text{MECH}} = \sum_{i=1}^{N_{\text{eq}}} \left(H_{\text{eq},i} \cdot s^{\text{mech}}_i\right) + 0.35\, H_{\text{pkg}}$$
3. **Piping, 3D CAD & Stress (`PIPE`):**
   $$H_{\text{PIPE}} = \sum_{j=1}^{N_{\text{line}}} H_{\text{pipe},j} + H_{\text{pipe,plant}} + 0.20\, H_{\text{pkg}}$$
4. **Instrumentation, Controls & DCS (`INST`):**
   $$H_{\text{INST}} = \sum_{k=1}^{N_{\text{inst}}} \left(H_{\text{inst},k} \cdot w^{\text{IC}}_k\right) + H_{\text{IC,plant}}$$
5. **Process Safety, HAZOP & SIL (`SAFE`):**
   $$H_{\text{SAFE}} = \sum_{i=1}^{N_{\text{eq}}} \left(H_{\text{eq},i} \cdot s^{\text{safe}}_i\right) + \sum_{k=1}^{N_{\text{inst}}} \left(H_{\text{inst},k} \cdot w^{\text{safe}}_k\right) + H_{\text{safe,plant}}$$
6. **Electrical Engineering (`ELEC`):**
   $$H_{\text{ELEC}} = 420 + \sum_{m=1}^{N_{\text{load}}} \left(H_{\text{bus},m} \cdot M_{\text{area},m}\right)$$
7. **Civil, Structural & Architectural (`CSA`):**
   $$H_{\text{CSA}} = \sum_{i=1}^{N_{\text{eq}}} \left(H_{\text{eq},i} \cdot s^{\text{csa}}_i\right) + H_{\text{csa,plant}}$$
8. **Project Management, Controls & Cost Estimating (`PMCS`):**
   $$H_{\text{PMCS}} = 0.085 \cdot \left(\sum_{d \neq \text{PMCS}} H_d\right) + 0.20\, H_{\text{pkg}}$$

---

## 4. Complete Engineering Norm Tables

### Table 1 — Equipment-Type Base Norms & Discipline Shares

Every tagged unit $i$ receives a base home-office norm $H_{\text{base},i}$ (calibrated at **Size Tier M, Carbon Steel, Standard Envelope**) and discipline distribution shares $(s^{\text{proc}}, s^{\text{mech}}, s^{\text{csa}}, s^{\text{safe}})$ summing to $1.00$:

$$H_{\text{eq},i} = \text{round}_{10}\!\left(H_{\text{base},i} \cdot M_{\text{size},i} \cdot M_{\text{met+env},i}\right)$$

| Equipment Norm Category | Base Hours ($H_{\text{base}}$) | Process Share | Mechanical Share | CSA Share | Safety Share |
| :--- | :---: | :---: | :---: | :---: | :---: |
| PEM Electrolyzer Package | 1,240 | 24% | 42% | 16% | 18% |
| Chemical / Catalytic Reactor | 1,180 | 34% | 40% | 12% | 14% |
| Multi-Stage Compressor / Vacuum Train | 1,080 | 20% | 52% | 16% | 12% |
| Steam Turbine Generator (STG) | 1,020 | 20% | 52% | 18% | 10% |
| Modular Solid-Amine TVSA Contactor Bank | 920 | 28% | 42% | 18% | 12% |
| Distillation / Absorption Column | 860 | 32% | 42% | 16% | 10% |
| Cryogenic Refrigeration / Liquefier | 820 | 26% | 46% | 14% | 14% |
| Industrial Heat Pump / Cryo Brine Chiller | 780 | 26% | 48% | 16% | 10% |
| ATEX Inertized Centrifuge (`CF-*`) | 760 | 24% | 50% | 14% | 12% |
| $\text{H}_2$ Vent Scrubber & Thermal Oxidizer | 740 | 28% | 38% | 14% | 20% |
| Packaged Steam Boiler | 720 | 24% | 46% | 16% | 14% |
| Electrical Substation / Pressurized E-House | 620 | 8% | 20% | 52% | 20% |
| Induced-Draft Cooling Tower | 580 | 20% | 42% | 30% | 8% |
| PSA / Membrane / Guard Bed Skid | 560 | 32% | 44% | 14% | 10% |
| Molecular Sieve Dehydration Skid | 540 | 30% | 44% | 14% | 12% |
| Ultrasonic Wash / 3-Phase Extractor (`M-*`) | 520 | 30% | 44% | 14% | 12% |
| Pressurized / Cryo Bullet Storage | 520 | 20% | 46% | 20% | 14% |
| Centrifugal Blower / Axial Fan Array | 460 | 22% | 50% | 20% | 8% |
| Kettle / Thermosiphon Reboiler | 440 | 30% | 48% | 14% | 8% |
| Process Heat Exchanger (TEMA / Plate) | 390 | 32% | 48% | 12% | 8% |
| Pressure Vessel / Separator / Prep Drum | 360 | 26% | 48% | 16% | 10% |
| Atmospheric / Cold Storage Tank | 340 | 20% | 44% | 26% | 10% |
| Air / Gas Prefilter Bank | 320 | 22% | 46% | 24% | 8% |
| Process Centrifugal / Metering Pump | 240 | 22% | 54% | 16% | 8% |
| Governing Safety Relief Assembly (PSV) | 180 | 25% | 25% | 5% | 45% |

*Individual equipment audit rows are also displayed by stage using the standard equipment-package split: **14% FEL-2 / 32% FEL-3 / 54% Detail**.*

---

### Table 2 — Equipment Size-Tier Multipliers ($M_{\text{size}}$)

Size tiers are assigned automatically from live 3D geometry, thermal duty ($\text{MW}_{\text{th}}$), or shaft power ($\text{kW}_e$):

| Size Tier | Multiplier ($M_{\text{size}}$) | Rotating / Power Equipment (`pump`, `compressor`, `blower`, `turbine`, `electrolyzer`) | Thermal Equipment (`exchanger`, `reboiler`, `boiler`, `heatpump`, `chiller`, `coolingtower`) | Vessels, Columns, Reactors, Tanks & Centrifuges |
| :---: | :---: | :--- | :--- | :--- |
| **S** (Small) | **0.80×** *(0.82× vessels)* | $< 45\text{ kW}_e$ | $< 0.5\text{ MW}_{\text{th}}$ | $D < 1.1\text{ m}$ and $V < 6\text{ m}^3$ |
| **M** (Medium) | **1.00×** | $45\text{--}499\text{ kW}_e$ | $0.5\text{--}4.99\text{ MW}_{\text{th}}$ | $1.1 \le D < 2.2\text{ m}$ or $6 \le V < 40\text{ m}^3$ |
| **L** (Large) | **1.25×** | $500\text{--}2,999\text{ kW}_e$ | $5.0\text{--}19.99\text{ MW}_{\text{th}}$ | $2.2 \le D < 4.0\text{ m}$ or $10 \le H < 20\text{ m}$ or $40 \le V < 200\text{ m}^3$ |
| **XL** (Mega) | **1.55×** | $\ge 3,000\text{ kW}_e$ | $\ge 20.0\text{ MW}_{\text{th}}$ | $D \ge 4.0\text{ m}$ or $H \ge 20\text{ m}$ or $V \ge 200\text{ m}^3$ |

---

### Table 3 — Metallurgy & Design-Envelope Multipliers ($M_{\text{met+env}}$)

$$M_{\text{met+env}} = M_{\text{alloy}} \times M_{\text{pressure}} \times M_{\text{temp}} \times M_{\text{vacuum}} \times M_{\text{haz}}$$

| Factor Category | Condition / Material Class | Multiplier | Engineering Justification |
| :--- | :--- | :---: | :--- |
| **Metallurgy ($M_{\text{alloy}}$)** | Carbon Steel (SA-516 Gr.70) | **1.00×** | Baseline ASME Sec. VIII Div. 1 design & WPS |
| | Austenitic Stainless (SS316L / SS304L) | **1.10×** | Chloride SCC review, ferrite control, pickling/passivation |
| | ATEX / Ex-Proof Enclosure | **1.18×** | IECEx / UL Class I certification & inertization sealing |
| | LTCS / Cryogenic Steel (SA-333 / SA-350) | **1.20×** | Charpy V-notch impact testing & MDMT cold-brittle check |
| | Duplex SS (2205) / Titanium | **1.22×** | Welding qualification, galvanic isolation & metallurgy review |
| | Chrome-Moly Alloy (2.25Cr-1Mo / CrMoV) | **1.25×** | PWHT, Nelson curve $\text{H}_2$ attack & creep rupture check |
| | Exotic Ni-Alloy (Hastelloy C-276, Inconel 625, Incoloy 800HT) | **1.35×** | Specialty mill specs, PMI 100%, complex cladding/weld overlay |
| **Pressure ($M_{\text{pressure}}$)** | Design Pressure $18 \le P_d < 40\text{ bara}$ | **1.07×** | Class 300# flanges, heavier nozzle reinforcement |
| | Design Pressure $P_d \ge 40\text{ bara}$ | **1.15×** | Class 600#/900# thick-wall ASME VIII & FEA nozzle loads |
| **Temperature ($M_{\text{temp}}$)** | Design Temp $T_d \ge 400\,^\circ\text{C}$ | **1.15×** | Refractory lining, thermal fatigue & differential expansion |
| | Operating Temp $T_{\text{op}} \le -5\,^\circ\text{C}$ | **1.10×** | Cryo insulation, cold-box vapor barrier & cooldown SOP |
| **Vacuum ($M_{\text{vacuum}}$)** | Operating Pressure $0 < P_{\text{op}} < 0.5\text{ bara}$ | **1.08×** | ASME UG-28 external pressure stiffening rings & vacuum seals |
| **Hazardous Area ($M_{\text{haz}}$)** | Class I Div 2 (Flammable Gas / Vapor, e.g., `Biogas-SAF`) | **1.05×** | Area boundary sealing, purging & grounded internals |
| | Class I Div 1, Group B ($\text{H}_2$ / Hexane / Toluene, `Nano-Cu`) | **1.10×** | Explosion-proof construction, $\text{N}_2$/Ar inerting, flame arrestors |

---

### Table 4 — Piping NPS-Tier, Pipe-Spec, Stress & 3D Length Norms

Every process stream $j$ in the 3D plant model is evaluated individually:

$$H_{\text{pipe},j} = \text{round}_{10}\!\left(H_{\text{NPS},j} \cdot M_{\text{spec},j} + H_{\text{stress},j} + 3.8\,L_j + 6.5\,N_{\text{sup},j}\right)$$

| Parameter | Tier / Condition | Norm Value | Scope Covered |
| :--- | :--- | :---: | :--- |
| **NPS Tier ($H_{\text{NPS}}$)** | Small Bore ($\le 3\text{"}$ NPS) | **165 hrs/line** | Line list, routing, 1–2 isometrics, basic supports |
| | Medium Bore ($4\text{"}\text{--}12\text{"}$ NPS) | **230 hrs/line** | 3D rack routing, valve access, tie-ins, full isometrics |
| | Large Bore ($14\text{"}\text{--}36\text{"}$ NPS) | **320 hrs/line** | Heavy wall/flange spec, crane access, multi-sheet isometrics |
| | Mega Duct / Header ($> 36\text{"}$ NPS) | **440 hrs/line** | Expansion joints, stiffened ducting, damper/turning-vane FEA |
| **Pipe Spec ($M_{\text{spec}}$)** | Carbon Steel 150# | **1.00×** | Standard B31.3 fluid service |
| | SS316L / Duplex / 300# | **1.12×** | Corrosion-resistant PMS, NDE 10–20% RT |
| | 600# / Cr-Mo / LTCS | **1.22×** | PWHT, 100% RT, cold-spring & heavy flange bolting |
| | 900# / Hastelloy C-276 / Incoloy | **1.32×** | Severe cyclic / lethal / exotic metallurgy PMS |
| **Stress Adder ($H_{\text{stress}}$)** | Standard B31.3 flexibility check | **+15 hrs/line** | Hand/spreadsheet flexibility check |
| | Critical Stress ($\text{ratio} > 0.65$ or Expansion Loop) | **+45 hrs/line** | CAESAR II 3D finite-element thermal/sustained/nozzle stress |
| **3D Run & Supports** | Routed 3D length $L_j$ (m) + support count $N_{\text{sup},j}$ | **3.8 h/m + 6.5 h/sup** | 3D model authoring, clash check, pipe-support detail sketches |

---

### Table 5 — SIL- & Category-Weighted Instrument & PSV Norms

Every tag $k$ in the live ISA-5.1 Instrument Index (`buildInstrumentIndex`) is weighted by safety integrity level and hardware complexity, then split between **I&C/DCS (`INST`)** and **Process Safety (`SAFE`)**:

| Instrument / Safety Category | SIL / Class | Unit Norm (hrs/tag) | `INST` Share | `SAFE` Share | Engineering Scope Included |
| :--- | :---: | :---: | :---: | :---: | :--- |
| Online Process Analyzers (SIL-2) | `SIL-2` | **185 hrs** | 65% | 35% | Sample conditioning, shelter, cal gas, SIS voting & PFDavg |
| Online Process Analyzers (BPCS / GC / $\text{O}_2$ / $\text{H}_2$ LEL) | `BPCS` | **155 hrs** | 100% | 0% | Sample conditioning system, analyzer shelter, calibration gas & Modbus |
| SIL-2 Safety Interlocks (ESDV / 2oo3 SIS Transmitters) | `SIL-2` | **145 hrs** | 65% | 35% | IEC 61511 SRS, LOPA/PFDavg verification, voting logic, SIS FAT |
| Safety Relief Valves (API 520 PSV / TSV) | `SIL-2` | **135 hrs** | 30% | 70% | API 520/521 relief calc, orifice datasheet, hydraulics & ZSO switch |
| SIL-1 Interlocks & Fast Anti-Surge Loops | `SIL-1` | **115 hrs** | 65% | 35% | SIL-1 verification, dynamic trip setpoints, solenoid & loop check |
| BPCS Modulating Control Valves (FCV/LCV/PCV/TCV) | `BPCS` | **105 hrs** | 100% | 0% | $C_v$ sizing (50%/100%/120%), noise/cavitation check, HART positioner |
| VFD / Motor Controls & Packaged BMS Interfaces | `BPCS` | **90 hrs** | 100% | 0% | Ethernet/IP & hardwired I/O mapping, VFD interlock schematic |
| Standard BPCS Field Transmitters (FT/PT/TT/LT/VT) | `BPCS` | **58 hrs** | 100% | 0% | ISA-5.1 datasheet, hook-up drawing, JB wiring & DCS faceplate |

---

### Table 6 — Electrical Bus & Hazardous-Area Norms

Every feeder $m$ in the live Electrical Single-Line Diagram & MCC Load List (`buildElectricalSld`) contributes to `ELEC` above a **$420\text{ hr}$** base substation/short-circuit/arc-flash/grounding core:

| Electrical Bus Tier | Base Feeder Norm ($H_{\text{bus}}$) | Unclassified ($M_{\text{area}}$) | Class I Div 2 ($M_{\text{area}}$) | Class I Div 1 ($M_{\text{area}}$) |
| :--- | :---: | :---: | :---: | :---: |
| `13.8kV MV Rectifier` (Electrolyzer / Main Tie) | **260 hrs/feeder** | 1.00× | 1.10× | 1.22× |
| `4.16kV MV Switchgear` (Large Compressors / Blowers) | **175 hrs/feeder** | 1.00× | 1.10× | 1.22× |
| `120V UPS / SIS` (DCS, SIS, Emergency Lighting) | **150 hrs/feeder** | 1.00× | 1.10× | 1.22× |
| `480V LV MCC` (Pumps, Fans, Skids, Heat Trace) | **85 hrs/feeder** | 1.00× | 1.10× | 1.22× |

---

### Table 7 — Sub-Package Interface & Plant-Wide Integration Norms

* **Sub-Package Modularization & Battery-Limit Tie-Points:**
  $$H_{\text{pkg},p} = \text{round}_{10}\!\left(280 + 65 \cdot N_{\text{TP},p}\right), \qquad H_{\text{pkg}} = \sum_{p=1}^{N_{\text{pkg}}} H_{\text{pkg},p}$$
  Distributed across `MECH` (35%), `PROC` (25%), `PIPE` (20%), and `PMCS` (20%) to cover technical bid evaluations (TBE), modular skid interface specifications, vendor kick-off meetings, and inter-package tie-point alignment.

* **Plant-Wide Engineering & Study Adders** (gently scaled via $S_{\text{plant}} = \left(\max(0.2,\ \text{TIC}/50)\right)^{0.38}$ and plant hazardous-area factor $M_{\text{haz,plant}} \in [1.00, 1.20]$):
  * $H_{\text{proc,plant}} = 1{,}400 \cdot S_{\text{plant}} \cdot M_{\text{haz,plant}}$ *(7-case H&MB, DWSIM/HYSYS simulation, master PFD/P&ID integration, SOPs)*
  * $H_{\text{pipe,plant}} = (650 + 45\,N_{\text{TP}}) \cdot S_{\text{plant}}$ *(Master plot plan, 30%/60%/90% 3D model reviews, tie-in register)*
  * $H_{\text{IC,plant}} = (750 + 110\,N_{\text{pkg}}) \cdot S_{\text{plant}}$ *(DCS/SIS network architecture, control narrative, FAT/SAT)*
  * $H_{\text{safe,plant}} = (950 + 45\,N_{\text{PSV}}) \cdot M_{\text{haz,plant}}$ *(HAZID, formal HAZOP facilitation, LOPA, NFPA 497 area classification, PSSR)*
  * $H_{\text{csa,plant}} = (1{,}200 + 2.2\,L_{\text{pipe,total}}) \cdot S_{\text{plant}}$ *(Geotechnical investigation, site drainage, main pipe-rack steel & paving)*

---

### Table 8 — Discipline Stage-Gate Splits & SuperChE Digital Acceleration

Each discipline's total home-office hours are split across **FEL-2 / FEL-3 / Detail** according to front-end vs. back-end execution profile, alongside the **SuperChE SSOT Digital Acceleration** savings factor (reflecting automated H&MB, DWSIM/HYSYS export, 3D-to-2D plot plan/PFD/P&ID synchronization, ASME VIII sizing, ISOGEN `.PCF` spool MTOs, and live Excel documentation):

| Discipline | Code | FEL-2 Share | FEL-3 / FEED Share | Detail Eng Share | SuperChE Hours Saved |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Process Engineering | `PROC` | 24% | 40% | 36% | **-42%** |
| Mechanical & Rotating Equipment | `MECH` | 14% | 30% | 56% | **-30%** |
| Piping, 3D CAD & Stress | `PIPE` | 8% | 22% | 70% | **-38%** |
| Instrumentation, Controls & DCS | `INST` | 8% | 24% | 68% | **-30%** |
| Process Safety, HAZOP & SIL | `SAFE` | 15% | 42% | 43% | **-22%** |
| Electrical Engineering | `ELEC` | 8% | 25% | 67% | **-28%** |
| Civil, Structural & Architectural | `CSA` | 7% | 20% | 73% | **-18%** |
| Project Mgmt, Controls & Cost Est. | `PMCS` | 15% | 28% | 57% | **-25%** |

*Blended Home-Office Rate:* Default **$\$145/\text{hr}$** (live user-editable from $\$60\text{--}\$350/\text{hr}$ in `Schedule & Hrs`).

---

## 5. Master Schedule Duration, Fast-Track Overlap & Critical-Path Equations

Project phase durations scale dynamically from the plant's reference EPC baseline profile using a constrained six-tenths-inspired schedule exponent ($\alpha = 0.16$) relative to reference TIC:

$$S_{\text{dur}} = \text{clamp}\!\left(\left(\frac{\text{TIC}}{\text{TIC}_{\text{ref}}}\right)^{0.16},\ 0.68,\ 1.25\right)$$

$$D_{\text{phase}} = D_{\text{phase,base}} \cdot S_{\text{dur}}$$

Integrated fast-track milestones follow standard EPCM overlap logic:

* **Gate 2:** $t_{\text{G2}} = D_{\text{FEL2}}$
* **Gate 3 / FID:** $t_{\text{FID}} = D_{\text{FEL2}} + D_{\text{FEL3}}$
* **Early Long-Lead Item (LLI) PO Release:** $t_{\text{proc,start}} = \max\!\left(D_{\text{FEL2}} + 0.65\,D_{\text{FEL3}},\ t_{\text{FID}} - 1.5\right)$
* **90% 3D Model Freeze / IFC Issue:** $t_{\text{IFC}} = t_{\text{FID}} + 0.72\,D_{\text{Detail}}$
* **Early Civil & Site Construction Mobilization:** $t_{\text{const,start}} = t_{\text{FID}} + 0.35\,D_{\text{Detail}}$
* **Mechanical Completion (MC):** $t_{\text{MC}} = \max\!\left(t_{\text{FID}} + D_{\text{Detail}},\ t_{\text{proc,start}} + D_{\text{proc}} + 2.0,\ t_{\text{const,start}} + D_{\text{const}}\right)$
* **Commercial Startup (RFSU):** $t_{\text{Startup}} = t_{\text{MC}} + D_{\text{comm}}$

**Staffing Profile (Peak FTE):**
$$\text{FTE}_{\text{peak},d} = \frac{\max\!\left(\frac{H_{\text{detail},d}}{D_{\text{Detail}}},\ \frac{H_{\text{FEL3},d}}{D_{\text{FEL3}}}\right) \times 1.30}{160\text{ hrs/mo}}, \qquad \text{FTE}_{\text{peak,plant}} = 0.82 \sum_{d \in \mathcal{D}} \text{FTE}_{\text{peak},d}$$
*(where $1.30$ is the Gaussian staffing-curve peak-to-average ratio and $0.82$ accounts for staggered peak timing across Process/Safety vs. Piping/CSA).*

---

## 6. Verified Live Benchmark Results — All 4 SuperChE Plants

All values below are verified directly from running `buildEpcScheduleReport2(model, 145)` against the default `NOMINAL` design basis of each plant.

### 6.1 Executive Cross-Plant Summary (Blended Rate = $\$145/\text{hr}$)

| SuperChE Plant | Nominal Basis | TIC ($\$M$) | Haz. Area Class ($M_{\text{haz}}$) | FEL-2 / FEED / Detail (mo) | Total to Startup | Traditional Eng. Hrs | SuperChE Hrs (Saved) | Eng. Cost ($\$M$ / % TIC) | Peak FTE |
| :--- | :--- | :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Amine-CO2CCS** | 499.5 TPD CO₂ (125 t/h FG) | 63.04 | Unclassified (1.00×) | 4.1 / 6.2 / 10.3 | **30.4 mo** | **47,970** | 33,100 (-31.0%) | \$6.96M (11.0%) | 20.5 |
| **Biogas-SAF** | 10,000 Nm³/h → 56.1 TPD SAF | 122.54 | Class I Div 2 (1.12×) | 5.1 / 8.1 / 13.2 | **38.2 mo** | **54,790** | 37,990 (-30.7%) | \$7.94M (6.5%) | 18.0 |
| **DAC-TSA** | 100 TPD DAC (450 ppmv Air) | 70.64 | Unclassified (1.03×) | 4.0 / 6.5 / 9.6 | **28.0 mo** | **46,220** | 31,980 (-30.8%) | \$6.70M (9.5%) | 20.6 |
| **Nano-Cu** | 100 kg/d Cu NP (3.1 nm) | 22.77 | Class I Div 1, Grp B (1.20×) | 3.5 / 5.5 / 8.5 | **24.0 mo** | **43,200** | 29,960 (-30.6%) | \$6.26M (27.5%) | 21.8 |

### 6.2 Bottom-Up Norm Driver Totals by Plant

| SuperChE Plant | Equipment Norms (Units = Hrs) | Piping NPS Norms (Lines / Len = Hrs) | SIL Instrument Norms (Tags = Hrs) | Electrical Norms (Hrs) | Sub-Package & Tie-Point Norms (Pkgs / TPs = Hrs) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Amine-CO2CCS** | 23 units = **16,410 h** | 24 lines / 363 m = **9,510 h** | 66 tags = **5,454 h** | **2,210 h** | 6 pkgs / 16 TPs = **2,730 h** |
| **Biogas-SAF** | 21 units = **23,020 h** | 21 lines / 335 m = **7,480 h** | 57 tags = **5,003 h** | **2,240 h** | 6 pkgs / 16 TPs = **2,740 h** |
| **DAC-TSA** | 23 units = **16,570 h** | 22 lines / 346 m = **8,620 h** | 63 tags = **4,757 h** | **1,610 h** | 6 pkgs / 16 TPs = **2,730 h** |
| **Nano-Cu** | 23 units = **16,210 h** | 22 lines / 369 m = **6,440 h** | 61 tags = **5,027 h** | **2,520 h** | 6 pkgs / 20 TPs = **3,000 h** |

### 6.3 Eight-Discipline Engineering Man-Hours Breakdown (Traditional EPCM Hours)

| Discipline (`Code`) | Amine-CO2CCS (hrs / %) | Biogas-SAF (hrs / %) | DAC-TSA (hrs / %) | Nano-Cu (hrs / %) |
| :--- | :---: | :---: | :---: | :---: |
| **Process Engineering** (`PROC`) | 6,460 (13.5%) | 9,080 (16.6%) | 6,360 (13.8%) | 6,330 (14.7%) |
| **Mechanical & Rotating** (`MECH`) | 8,350 (17.4%) | 11,010 (20.1%) | 8,410 (18.2%) | 8,090 (18.7%) |
| **Piping, 3D CAD & Stress** (`PIPE`) | 11,160 (23.3%) | 9,450 (17.2%) | 10,320 (22.3%) | 7,860 (18.2%) |
| **Instrumentation, Controls & DCS** (`INST`) | 6,660 (13.9%) | 6,650 (12.1%) | 6,080 (13.2%) | 5,780 (13.4%) |
| **Process Safety, HAZOP & SIL** (`SAFE`) | 3,690 (7.7%) | 4,980 (9.1%) | 3,920 (8.5%) | 4,390 (10.2%) |
| **Electrical Engineering** (`ELEC`) | 2,210 (4.6%) | 2,240 (4.1%) | 1,610 (3.5%) | 2,520 (5.8%) |
| **Civil, Structural & Arch.** (`CSA`) | 5,180 (10.8%) | 6,580 (12.0%) | 5,400 (11.7%) | 4,290 (9.9%) |
| **Project Mgmt & Controls** (`PMCS`) | 4,260 (8.9%) | 4,800 (8.8%) | 4,120 (8.9%) | 3,940 (9.1%) |
| **TOTAL HOME-OFFICE HOURS** | **47,970 (100%)** | **54,790 (100%)** | **46,220 (100%)** | **43,200 (100%)** |
| *Stage Split (FEL-2 / FEED / Detail)* | *5,870 / 13,480 / 28,620* | *7,120 / 15,920 / 31,750* | *5,750 / 13,070 / 27,400* | *5,490 / 12,510 / 25,200* |

### 6.4 Key Engineering Insights Revealed by `EPCScheduleEngine2`

1. **Amine-CO2CCS (`PIPE` = 23.3% #1):** Large-diameter flue gas ducting (2 mega-ducts averaging `63"` NPS) plus XL columns (`C-102` $\varnothing 4.8\text{m} \times 24.5\text{m}$ = `1,470 h`, `C-101` = `1,470 h`) and 98 bara compressor `K-601` (`1,700 h`) dominate hours.
2. **Biogas-SAF (`MECH` = 20.1% #1, `PROC` = 16.6%):** High-severity metallurgy and operating conditions drive the highest equipment norm total (`23,020 h`): `EL-601` 18 MW PEM Electrolyzer (`2,630 h`), `ST-501` 46 bara / $420\,^\circ\text{C}$ CrMoV STG (`2,610 h`), `R-201` Incoloy 800HT $960\,^\circ\text{C}$ ATR (`2,570 h`), `R-301` 2.25Cr-1Mo FT Reactor (`2,070 h`), and `R-401` 55 bara Hydrocracker (`2,050 h`).
3. **DAC-TSA (`PIPE` = 22.3% #1):** Three mega ambient-air inlet/exhaust ducts averaging `414"` equivalent NPS (`1,590 h` duct norm) plus dry-screw vacuum skid `VP-201` (`1,490 h`), vacuum desorption contactor `A-102` (`1,370 h`, `0.20 bara`), and export compressor `K-401` (`1,360 h`, `98 bara`).
4. **Nano-Cu (`SAFE` = 10.2% & `ELEC` = 5.8% — highest shares across all 4 plants):** Despite compact `S/M`-tier vessel sizes, **Class I Div 1, Group B (H₂ / Hexane / Toluene + ATEX)** (`1.20×`), `10` online process analyzers (`1,550 h`), `20` inter-package tie-points (`3,000 h`), Hastelloy C-276 reactor `R-201` (`1,760 h`), `0.15 bara` vacuum column `C-401` (`1,130 h`), Inconel 625 $\text{H}_2$ thermal oxidizer `V-501` (`1,100 h`), and three ATEX inertized centrifuges `CF-301..303` (`1,020 h` each) produce `43,200` engineering hours (`27.5%` of TIC), accurately reflecting real-world specialty chemical EPCM execution.

---

## 7. Integration & Verification in SuperChE

* **Interactive UI (`Schedule & Hrs` tab):** Displays 5 sub-tabs — *Master Schedule (Gantt) & Stages*, *8-Discipline Engineering Hours*, *Equipment & SIL Instrument Norms* (line-by-line audit tables), *FEL-2 / FEL-3 / Detail Guideline Matrix*, and *All 4 SuperChE Plants Comparison*, with live blended rate input (`$/hr`) and Traditional vs. SuperChE-Assisted toggle.
* **15-Sheet Master Excel Workbook (`exports/SuperChE_<Plant>_NOMINAL_Master_Summary.xlsx`):** Sheet #15 (`14_Schedule_Eng_Hours`) includes 7 formatted tables with live `=SUM(...)` Excel formulas covering Stage Summary, 8-Discipline Hours, Master Schedule Activities, Stage-Gate Guideline Matrix, Equipment-Type/Size-Tier/Metallurgy Norm Table, SIL-Weighted Instrument Norm Table, and Piping NPS / Sub-Package Norm Summary.
* **P6 / Norms CSV Export:** One-click export of the complete schedule, milestones, disciplines, and equipment/instrument/piping norm breakdown from `ScheduleHoursView.tsx`.
