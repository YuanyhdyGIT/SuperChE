# SuperChE Master Engineering Documentation Package — Biogas-SAF
**Project**: Biogas-to-Sustainable Aviation Fuel (Bio-FT SAF) Plant  
**Revision**: Rev 2.0 (IFA) · **Branch**: `Issued Reference Example`  
**Feedstock**: 10,000 Nm³/h Biogas (60% CH₄) · **Product**: 73,816 L/d SAF  
**Generated Live From**: SuperChE Single-Source-of-Truth Digital Plant Graph

---
## 1. Design Basis Memorandum (DBM)
- **Raw Biogas Feed**: 10,000 Nm³/h (60 vol% CH₄)
- **SAF Output**: 73,788 L/d (56.1 TPD) (ASTM D7566 Annex A1 FT-SPK)
- **Reformer / FT Conditions**: ATR Reformer 880 °C · Cobalt FT 22 bara (78% CO conv.)
- **Green H₂ e-SAF Boost**: ENABLED (18 MWe PEM Electrolyzer)
- **Product Slate**: Max SAF (72% Jet-A1 / 16% RD / 12% Naphtha)

### Literature References for Default Process Parameters
- **[Ref-1]** ASTM International (2024), ASTM D7566-24: Standard Specification for Aviation Turbine Fuel Containing Synthesized Hydrocarbons — Annex A1 (FT-SPK).  
  *Default Basis*: Density 0.76 kg/L, Freeze Pt ≤ -47 °C, 14-day batch certification holdup (TK-401)
- **[Ref-2]** Marchese, M., Giglio, E., Santarelli, M., & Lanzini, A. (2020), "Energy performance of Power-to-Liquid applications integrating biogas upgrading, RWGS, electrolysis and Fischer-Tropsch synthesis", Energy Conversion and Management: X, 6, 100041.  
  *Default Basis*: 60% CH₄ / 40% CO₂ feed, H₂S < 0.1 ppmv, Siloxanes < 0.01 mg/m³, Carbon Eff. 39% → 52% w/ H₂
- **[Ref-3]** Dry, M. E. (2002), "The Fischer-Tropsch process: 1950–2000", Catalysis Today 71(3–4), 227–241; and de Klerk, A. (2011), Fischer-Tropsch Refining, Wiley-VCH.  
  *Default Basis*: FT 225 °C / 22 bara, H₂/CO = 2.05, 78% CO conv., 20 bara boiling-water steam; HCU 350 °C / 45 bara (72% SAF cut)
- **[Ref-4]** Rostrup-Nielsen, J. R., & Christiansen, L. J. (2011), Concepts in Syngas Manufacture, Imperial College Press.  
  *Default Basis*: Reformer 880 °C / 24.5 bara, 42 bara HP Steam WHB rapid quench to 260 °C (metal dusting control)
- **[Ref-5]** NREL / U.S. DOE (2023), Sustainable Aviation Fuel State-of-Industry Report; IRENA (2022), Green Hydrogen Cost Reduction; API STD 520/521 & ASME B31.3.  
  *Default Basis*: PEM 52 kWh/kg H₂, 49–52% LHV thermal efficiency, MESP $4.50–$6.00/gal, 50%–120% load envelope (+15% margin)

## 2. Process Description
Raw biogas (10,000 Nm³/h Biogas (60% CH₄)) is boosted by **B-101**, purified of H₂S (<0.1 ppmv) and siloxanes in **V-101**, conditioned in **C-101**, and compressed to 26 bara by **K-101**. Catalytic Dry/Steam Reformer **R-201** (880 °C) converts biogas plus green H₂/O₂ from **EL-601** (18 MWe) into H₂/CO=2.05 syngas. Waste Heat Boiler **E-201** generates 42 bara HP steam. Cobalt FT Reactor **R-301** converts syngas into syncrude/wax while generating 20 bara MP steam, driving Steam Turbine **ST-501**. Hydrocracker **R-401** and Fractionator **C-401** upgrade FT wax into drop-in ASTM D7566 Jet-A1 SAF stored in **TK-401**.

## 3. Master Equipment List (21 Units)
| Tag | Equipment | Package | Vendor | Material | Design P/T | Duty/Power | Governing Case | Est. PEC ($k) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | ---: |
| **B-101** | Raw Biogas Feed Blower | BIOGAS_CLEAN | DMT / Bright Biomethane Skid | SS316L | 2b / 85°C | 135 kWe | CASE-120 | 225 |
| **V-101** | H₂S & Siloxane Guard Beds | BIOGAS_CLEAN | DMT / Bright Biomethane Skid | SS316L / Carbon | 3b / 90°C | 15 kWe | CASE-120 | 445 |
| **C-101** | CO₂ Membrane Trim Skid | BIOGAS_CLEAN | DMT / Bright Biomethane Skid | SS316L / Polyimide | 10b / 75°C | 65 kWe | CASE-120 | 520 |
| **K-101** | Biogas Feed Compressor (26b) | BIOGAS_CLEAN | DMT / Bright Biomethane Skid | SS316L / 17-4PH | 32b / 165°C | 1.72 MWth | CASE-120 | 1882 |
| **R-201** | Biogas Dry/Steam ATR Reformer | SYNGAS_REF | Topsoe eREACT / ATR Modular Reformer | Incoloy 800HT / Refract. | 30b / 960°C | 16.71 MWth | CASE-120 | 3300 |
| **E-201** | Syngas Waste Heat Boiler (42b) | SYNGAS_REF | Topsoe eREACT / ATR Modular Reformer | 1.25Cr-0.5Mo / SS321 | 48b / 450°C | 11.34 MWth | CASE-120 | 1233 |
| **V-201** | Syngas Quench KO Drum | SYNGAS_REF | Topsoe eREACT / ATR Modular Reformer | SS316L | 30b / 150°C | 0 kWe | CASE-120 | 145 |
| **PSA-202** | H₂ Trim PSA Skid | SYNGAS_REF | Topsoe eREACT / ATR Modular Reformer | SA-516 Gr.70 CS | 30b / 80°C | 35 kWe | CASE-120 | 400 |
| **R-301** | Cobalt FT Synthesis Reactor | FT_SYNTH | Velocys / Ineratec Modular Cobalt FT | 2.25Cr-1Mo Clad | 31.9b / 290°C | 10.98 MWth | SAFE-FTRUN | 5008 |
| **PSV-301** | FT Reactor Safety Relief Valve | FT_SYNTH | Velocys / Ineratec Modular Cobalt FT | Inconel 625 | 31.9b / 310°C | 0 kWe | SAFE-FTRUN | 58 |
| **E-301** | FT Syncrude Product Condenser | FT_SYNTH | Velocys / Ineratec Modular Cobalt FT | SS316L | 31.9b / 250°C | 11.42 MWth | CASE-120 | 280 |
| **V-301** | FT 3-Phase Syncrude Separator | FT_SYNTH | Velocys / Ineratec Modular Cobalt FT | SS316L | 31.9b / 160°C | 0 kWe | CASE-120 | 205 |
| **P-301** | FT Syncrude Charge Pump | FT_SYNTH | Velocys / Ineratec Modular Cobalt FT | SS316L (API 610) | 55b / 150°C | 28 kWe | CASE-120 | 95 |
| **R-401** | FT Wax Hydrocracker / Isom. | SAF_UPGRADE | Honeywell UOP / Axens FT-SPK Skid | 2.25Cr-1Mo / SS347 | 55b / 410°C | 0.8 MWth | CASE-120 | 2279 |
| **C-401** | SAF Product Fractionator | SAF_UPGRADE | Honeywell UOP / Axens FT-SPK Skid | SA-516 / SS410 Trays | 6b / 340°C | 2.11 MWth | CASE-120 | 1718 |
| **TK-401** | ASTM D7566 SAF Storage Tanks | SAF_UPGRADE | Honeywell UOP / Axens FT-SPK Skid | CS Epoxy-Lined | 1.05b / 60°C | 15 kWe | CASE-100 | 881 |
| **ST-501** | Heat-Recovery Steam Turbine | STEAM_POWER | Siemens SST-150 + SPX Marley Tower | CrMoV Alloy Steel | 46b / 420°C | 22.32 MWth | CASE-120 | 3221 |
| **CT-501** | Induced-Draft Cooling Tower | STEAM_POWER | Siemens SST-150 + SPX Marley Tower | FRP Structural | 1.01b / 55°C | 32.64 MWth | CASE-120 | 1390 |
| **P-501** | CW Circulation Pump Skid | STEAM_POWER | Siemens SST-150 + SPX Marley Tower | Cast Iron / SS Imp. | 7b / 55°C | 490.2 kWe | CASE-120 | 536 |
| **EL-601** | PEM Green H₂ Electrolyzer Boost | UTILITIES_H2 | Nel / Plug PEM Electrolyzer + ABB E-House | Ti / PEM Stacks | 32b / 85°C | 6.12 MWth | CASE-120 | 12240 |
| **SWG-601** | MV/LV Substation & E-House | UTILITIES_H2 | Nel / Plug PEM Electrolyzer + ABB E-House | NEMA 3R E-House | 1.01b / 45°C | 16769 kWe | CASE-120 | 4115 |

## 4. Instrument & Control Valves Index (57 Tagged Devices)
| Tag | Category | Equipment | Line # | Normal Process | Fail Action | I/O | SIL |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **ASV-104** | Control Valve | K-101 | `200-BG-6"-SS316L-300` | 11.22 t/h · 115°C · 26 bara | Fail Open (FO) | AO + DI | SIL-1 |
| **AT-101** | Analyzer | V-101 | `200-BG-18"-SS316L-150` | 40°C · 1.35 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-102** | Analyzer | C-101 | `200-BG-18"-SS316L-150` | 38°C · 6.5 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-201** | Analyzer | R-201 | `200-BG-6"-SS316L-300` | 880°C · 24.5 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-204** | Analyzer | PSA-202 | `200-H2-2"-SS316L-300` | 42°C · 22.5 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-402** | Analyzer | C-401 | `200-SAF-2"-SS316L-300` | 245°C · 2.2 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-405** | Analyzer | TK-401 | `200-SAF-3"-CS150` | 32°C · 1.02 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-601** | Analyzer | EL-601 | `200-H2G-3"-SS316L-300` | 65°C · 28 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **BMS-201** | Drive / Switch | R-201 | `200-BG-6"-SS316L-300` | 880°C · 24.5 bara | Trip / Safe Stop | Ethernet/IP + DI/DO | SIL-2 |
| **DCS-UPS** | Drive / Switch | SWG-601 | `Equipment Mounted` | 24°C · 1.01 bara | Trip / Safe Stop | Ethernet/IP + DI/DO | BPCS |
| **EI-601** | Drive / Switch | EL-601 | `200-H2G-3"-SS316L-300` | 65°C · 28 bara | Trip / Safe Stop | Ethernet/IP + DI/DO | BPCS |
| **EI-602** | Drive / Switch | SWG-601 | `Equipment Mounted` | 24°C · 1.01 bara | Trip / Safe Stop | Ethernet/IP + DI/DO | BPCS |
| **FCV-401** | Control Valve | PSA-202 | `200-H2-2"-SS316L-600` | 0.11 t/h · 45°C · 46 bara | Fail Closed (FC) | AO (4-20mA HART) | BPCS |
| **FT-101** | Transmitter | B-101 | `200-BG-18"-SS316L-150` | 42°C · 1.4 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **FT-104** | Transmitter | K-101 | `200-BG-10"-SS316L-150` | 115°C · 26 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **FT-204** | Transmitter | PSA-202 | `200-H2-2"-SS316L-300` | 42°C · 22.5 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **FT-304** | Transmitter | P-301 | `200-SYN-3"-SS316L-300` | 90°C · 46 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **FT-601** | Transmitter | EL-601 | `200-H2G-3"-SS316L-300` | 65°C · 28 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LCV-203** | Control Valve | V-201 | `200-SYN-10"-SS316L-300` | 45°C · 23 bara | Fail Closed (FC) | AO (4-20mA HART) | BPCS |
| **LCV-303** | Control Valve | V-301 | `200-SYN-3"-SS316L-300` | 3.5 t/h · 88°C · 21.2 bara | Fail Closed (FC) | AO (4-20mA HART) | BPCS |
| **LT-202** | Transmitter | E-201 | `200-SYN-14"-INCOLOY-300` | 260°C · 42 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LT-203** | Transmitter | V-201 | `200-SYN-10"-SS316L-300` | 45°C · 23 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LT-303** | Transmitter | V-301 | `200-FT-6"-SS316L-300` | 85°C · 21.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LT-402** | Transmitter | C-401 | `200-SAF-2"-SS316L-300` | 245°C · 2.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LT-405** | Transmitter | TK-401 | `200-SAF-3"-CS150` | 32°C · 1.02 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LT-502** | Transmitter | CT-501 | `200-CWR-30"-CS150-LINED` | 38°C · 1.01 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PAH-301** | Drive / Switch | R-301 | `200-SYN-8"-SS316L-300` | 225°C · 22 bara | De-Energize to Trip | SIS AI/DI | SIL-2 |
| **PAL-503** | Drive / Switch | P-501 | `200-CWS-30"-CS150-LINED` | 28°C · 4.2 bara | De-Energize to Trip | SIS AI/DI | SIL-2 |
| **PCV-102** | Control Valve | C-101 | `200-BG-18"-SS316L-150` | 38°C · 6.5 bara | Fail Open (FO) | AO (4-20mA HART) | BPCS |
| **PCV-303** | Control Valve | V-301 | `200-FT-6"-SS316L-300` | 85°C · 21.2 bara | Fail Open (FO) | AO (4-20mA HART) | BPCS |
| **PCV-501** | Control Valve | E-201 | `200-HPS-6"-CS300` | 19.91 t/h · 360°C · 42 bara | Fail Open (FO) | AO (4-20mA HART) | BPCS |
| **PDT-101** | Transmitter | V-101 | `200-BG-18"-SS316L-150` | 40°C · 1.35 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PSV-301** | Safety Valve | R-301 | `200-RV-6"-SS316L-600` | Set 31.9 bara · Max 30.6 t/h | Spring Lift @ 100% MAWP | Mech + ZSO-301 | SIL-2 |
| **PT-101** | Transmitter | B-101 | `200-BG-18"-SS316L-150` | 42°C · 1.4 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PT-104** | Transmitter | K-101 | `200-BG-10"-SS316L-150` | 115°C · 26 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PT-201** | Transmitter | R-201 | `200-BG-6"-SS316L-300` | 880°C · 24.5 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PT-202** | Transmitter | E-201 | `200-SYN-14"-INCOLOY-300` | 260°C · 42 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PT-301** | Transmitter | R-301 | `200-SYN-8"-SS316L-300` | 225°C · 22 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PT-304** | Transmitter | P-301 | `200-SYN-3"-SS316L-300` | 90°C · 46 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PT-401** | Transmitter | R-401 | `200-H2-2"-SS316L-600` | 350°C · 45 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PT-402** | Transmitter | C-401 | `200-SAF-2"-SS316L-300` | 245°C · 2.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PT-501** | Transmitter | ST-501 | `200-HPS-6"-CS300` | 360°C · 40 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PT-503** | Transmitter | P-501 | `200-CWS-30"-CS150-LINED` | 28°C · 4.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TCV-301** | Control Valve | R-301 | `200-SYN-8"-SS316L-300` | 225°C · 22 bara | Fail Open (FO) | AO (4-20mA HART) | BPCS |
| **TCV-302** | Control Valve | R-301 | `200-FT-6"-SS316L-300` | 12.62 t/h · 225°C · 22 bara | Fail Open (FO) | AO (4-20mA HART) | BPCS |
| **TT-201A/B** | Transmitter | R-201 | `200-BG-6"-SS316L-300` | 880°C · 24.5 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TT-202** | Transmitter | E-201 | `200-SYN-14"-INCOLOY-300` | 260°C · 42 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TT-301A/B** | Transmitter | R-301 | `200-SYN-8"-SS316L-300` | 225°C · 22 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TT-302** | Transmitter | E-301 | `200-FT-6"-SS316L-300` | 85°C · 21.5 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TT-401A/B** | Transmitter | R-401 | `200-H2-2"-SS316L-600` | 350°C · 45 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TT-402** | Transmitter | C-401 | `200-SAF-2"-SS316L-300` | 245°C · 2.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TT-502** | Transmitter | CT-501 | `200-CWR-30"-CS150-LINED` | 38°C · 1.01 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **VFD-101** | Drive / Switch | B-101 | `200-BG-18"-SS316L-150` | 42°C · 1.4 bara | Trip / Safe Stop | Ethernet/IP + DI/DO | BPCS |
| **VFD-502** | Drive / Switch | CT-501 | `200-CWR-30"-CS150-LINED` | 38°C · 1.01 bara | Trip / Safe Stop | Ethernet/IP + DI/DO | BPCS |
| **VT-104** | Transmitter | K-101 | `200-BG-10"-SS316L-150` | 115°C · 26 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **VT-501** | Transmitter | ST-501 | `200-HPS-6"-CS300` | 360°C · 40 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **ZSO-301** | Drive / Switch | PSV-301 | `200-RV-6"-SS316L-600` | 260°C · 35.1 bara | De-Energize to Trip | SIS AI/DI | SIL-2 |

## 5. Process Control Narrative
- **Biogas Feed & H₂/CO Ratio**: FT-101 & AT-201 maintain syngas H₂/CO = 2.05 across 50%–120% load.
- **FT Reactor Isothermal Control**: TCV-301 modulates 20 bara boiling-water steam drum pressure to hold Cobalt FT bed at 225 °C.
- **Hydrocracker & Fractionator**: FCV-401 proportions PSA H₂ into R-401; C-401 cut-point control guarantees ASTM D7566 flash/freeze specs.

## 6. Utilities Consumption Balance (50% / 100% / 120%)
| Utility | 50% Turndown | 100% Nominal | 120% Turn-Up |
| :--- | ---: | ---: | ---: |
| Steam Recovery Gen | 19.6 t/h | 39.2 t/h | 47 t/h |
| Net Electrical Power | 8.58 MWe | 16.77 MWe | 20.05 MWe |
| Cooling Water Circ. | 1404 m³/h | 2808 m³/h | 3370 m³/h |
| CW Make-Up Water | 29.9 m³/h | 59.8 m³/h | 71.7 m³/h |

## 7. Process Safety, Relief Sizing & HAZOP
- **Governing Relief Valve**: PSV-301 on FT Reactor R-301 → **API 526 Orifice "M"** (Peak 30.6 t/h).

## 8. Cost Estimation — AACE Class 3 vs Class 2
| WBS | Cost Category | AACE Class 3 (FEED, $k) | AACE Class 2 (MTO, $k) |
| :--- | :--- | ---: | ---: |
| 100 | Purchased Process Equipment & Vendor Skids (PEC) | $40,176 | $41,381 |
| 200 | Process & Utility Piping (Materials + Fab + Erection) | $16,874 | $9,141 |
| 300 | Civil, Concrete Slabs & Heavy Equipment Foundations | $7,232 | $2,071 |
| 400 | Structural Steel, Pipe Rack & Service Platforms | $6,428 | $826 |
| 500 | Electrical, Instrumentation, DCS & SIS | $11,249 | $6,580 |
| 600 | Thermal/Cryogenic Insulation, Coating & Fireproofing | $3,616 | $683 |
| 700 | Modular Rigging, Heavy Lift & Commissioning Labor | $13,660 | $13,325 |
| **TOTAL** | **Total Installed Cost (TIC)** | **$147.66M ($118.13M–$191.96M)** | **$99.32M ($84.42M–$119.18M)** |

**Annual OPEX**: $22.88M/yr · **Minimum SAF Selling Price (MESP)**: **$4.95/gal SAF**

## 9. Open Points Register (5 Items)
- **[OP-01 | High | Open | Gate: IFA]** (Piping / CAD) Resolve 10 Hard & 2 Soft 3D Piping Clashes — 3D Clash Detection engine flagged pipe-to-pipe and clearance interferences. Use 3D CAD Auto-Fix or re-route rack elevations before IFA issue.
- **[OP-02 | High | Open | Gate: IFA]** (Mechanical) ASME B31.3 Thermal Stress Exceeds 100% (167%) — 4 line(s) exceed allowable displacement stress range S_A. Insert 3D Thermal Expansion U-Loop or convert anchors to spring hangers.
- **[OP-03 | High | Open | Gate: IFR]** (Process) Confirm Raw Biogas Siloxane & H₂S Peak Composition Upstream of V-101 — Cobalt FT catalyst in R-301 tolerates < 0.1 ppmv total sulfur and < 0.01 mg/m³ siloxanes. Confirm biogas feedstock analysis.
- **[OP-04 | High | Open | Gate: IFA]** (Safety / HSE) Hazardous Area Classification (ATEX Zone 1/2) for Syngas, H₂ & Jet-A1 Zones — Verify blast/dispersion distances around Reformer R-201, PEM Electrolyzer EL-601, FT Reactor R-301, and SAF Storage TK-401.
- **[OP-05 | Medium | In Review | Gate: IFA]** (Commercial) ASTM D7566 Annex A1 FT-SPK Batch Certification & Blending Terminal Interface — Confirm Jet-A1 50% blend logistics, freeze-point spec (-47 °C), and 14-day certification tankage TK-401.

## 10. Engineering Gaps Register
- **[GAP-01 | 68% Ready]** Rigorous Electrolyte VLE & Rate-Based Column Simulation: Calibrated parametric HMB & NTU/Souders-Brown correlations live in browser. → *Class 2 Target*: Vendor-guaranteed solvent degradation, nitrosamine wash & aerosol emissions curve.
- **[GAP-02 | 52% Ready]** 3D Piping Clash Closure & Certified Nozzle Stress (WRC-107 / CAESAR II): 10 hard clashes & max B31.3 167% active. → *Class 2 Target*: Full CAESAR II / FEA nozzle load sign-off with OEM certified compressor/pump allowables.
- **[GAP-03 | 35% Ready]** Geotechnical Soil Report, Seismic & Wind Load Structural Design: Generic concrete pads & pipe rack geometry assumed on flat grade. → *Class 2 Target*: PE-stamped piling/foundation drawings & dynamic compressor skid foundation.
- **[GAP-04 | 60% Ready]** Formal HAZOP, LOPA & SIL Verification (IEC 61511): Preliminary HAZOP nodes, SIF matrix & API 520 PSV-103 sizing generated. → *Class 2 Target*: Completed LOPA, SRS (Safety Requirements Spec) & firewater hydraulic network.
- **[GAP-05 | 55% Ready]** Firm Sub-Package Vendor Proposals & Commercial Bid Tabulation: 6 modular sub-packages scoped with RFQ Markdown bundles & 8 Tie-Points. → *Class 2 Target*: Firm binding vendor quotes (±5%) with GA drawings, weights & tie-point loads.
- **[GAP-06 | 65% Ready]** Exact B-Rep CAD & Commercial Simulator Round-Trip (STEP / DEXPI / Aspen): Live AutoCAD R12 DXF, SVG, CSV & Plant Graph JSON exports operational. → *Class 2 Target*: Native OpenCASCADE STEP/IFC fabrication handover models for EPC detailers.

## 11. Operations SOPs
- **SOP-01 Cold Start-Up**: Establish CW (**CT-501/P-501**), purge **R-201/R-301** with N₂, heat Reformer **R-201** to 880 °C, align biogas via **B-101/V-101/K-101**, initiate FT boiling-water steam drum on **R-301**, start **ST-501**, bring **R-401/C-401** on spec.
- **SOP-02 Normal Operation**: Hold H₂/CO=2.05, FT bed 225 °C, sulfur <0.1 ppmv, SAF freeze point <-47 °C.
- **SOP-03 Turndown (50%) / Turn-Up (120%)**: Ramp biogas ≤2%/min; maintain **K-101** anti-surge and **R-301** cooling stability.
- **SOP-04 Shutdown**: Isolate biogas feed, steam-purge **R-201**, flush hot wax lines from **V-301/P-301**.
- **SOP-05 Emergency ESD**: On FT runaway (**PAH-301**) or CW loss (**PAL-503**), trip **K-101/EL-601**, isolate syngas feed, relieve via **PSV-301** to flare.