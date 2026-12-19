# SuperChE Master Engineering Documentation Package — Amine-CO2CCS
**Project**: Post-Combustion Amine CO₂ Capture & CCUS Plant  
**Revision**: Rev 2.0 (IFA) · **Branch**: `Issued Reference Example`  
**Feedstock**: 125 t/h Flue Gas (18.5% CO₂) · **Product**: 499.5 TPD CO₂  
**Generated Live From**: SuperChE Single-Source-of-Truth Digital Plant Graph

---
## 1. Design Basis Memorandum (DBM)
- **Nominal Flue Gas Feed**: 125 t/h @ 110 °C, 18.5 wt% CO₂
- **CO₂ Capture Target**: 90% (20.81 t/h = **499.5 TPD** nominal)
- **Solvent System**: 30 wt% aqueous MEA (Lean 0.22, Rich 0.48)
- **Thermal Integration**: SRD 3.2 GJ/tCO₂; Heat Pump ON (35%, COP 3.2)
- **CO₂ Export**: Pipeline Dense-Phase (150 bara / 38 °C)

### Literature References for Default Process Parameters
- **[Ref-1]** U.S. DOE / NETL (2023), Cost and Performance Baseline for Fossil Energy Plants, Vol. 1 (DOE/NETL-2023/4320).  
  *Default Basis*: 90% capture, 40 °C absorber inlet, 150 bara / 38 °C export, < 30 ppmv H₂O dehydration spec
- **[Ref-2]** Rochelle, G. T. (2009), "Amine Scrubbing for CO₂ Capture", Science 325(5948), 1652–1654.  
  *Default Basis*: 30 wt% MEA, α_lean = 0.22, α_rich = 0.48 mol CO₂/mol MEA, Stripper 1.9 bara / 120 °C, SRD 3.20 GJ/tCO₂
- **[Ref-3]** IEAGHG (2020), Ship Transport of CO₂ (Report 2020-02); Al Baroudi, H. et al. (2021), Applied Energy 287, 116510.  
  *Default Basis*: Liquefaction -28 °C / 15.5 bara (ρ = 1,067 kg/m³), 48-hour refrigerated LTCS bullet holdup (V-602A/B)
- **[Ref-4]** Karimi, M., Hillestad, M., & Svendsen, H. F. (2011), "Capital costs and energy considerations of different alternative stripper configurations for post-combustion CO₂ capture", Chem. Eng. Res. Des. 89(8), 1229–1236.  
  *Default Basis*: Cross-HX ΔT = 10 °C (U = 1,850 W/m²·K), Heat Pump COP = 3.2 supplying 35% of reboiler duty
- **[Ref-5]** API STD 520/521/526, ASME BPVC Sec. VIII Div. 1, ASME B31.3, & GPSA Engineering Data Book (14th Ed.).  
  *Default Basis*: 50% turndown / 120% turn-up + 15% design margin, CW 28 → 38 °C (ΔT = 10 K), 3.5 bara LP steam

## 2. Process Description
Flue gas (125 t/h at 110 °C) is boosted by **B-101**, quenched in **C-101**, and scrubbed in CO₂ Absorber **C-102** (90% capture, **499.5 TPD**). Rich amine passes through **P-101** and Cross-HX **E-101** into Stripper **C-103** (1.9 bara). Reboiler **E-102** (18.5 MWth) uses LP steam from **BLR-201** and Heat Pump **HP-301**. Wet CO₂ enters **PKG 6** (**K-601**, **D-601**) for 150 bara pipeline export via **P-601**.

## 3. Master Equipment List (23 Units)
| Tag | Equipment | Package | Vendor | Material | Design P/T | Duty/Power | Governing Case | Est. PEC ($k) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | ---: |
| **B-101** | Flue Gas Booster Blower | CORE | Aker-Style Modular Capture EPC | SS316L | 1.5b / 145°C | 614.7 kWe | CASE-120 | 742 |
| **C-101** | Direct Contact Cooler (DCC) | CORE | Aker-Style Modular Capture EPC | SS316L / FRP | 1.5b / 140°C | 5.14 MWth | CASE-120 | 973 |
| **C-102** | CO₂ Absorber Column | CORE | Aker-Style Modular Capture EPC | SS316L Clad | 1.5b / 95°C | 0 kWe | CASE-120 | 3839 |
| **P-101** | Rich Amine Circulation Pump | CORE | Aker-Style Modular Capture EPC | SS316L | 9b / 95°C | 70.3 kWe | CASE-120 | 185 |
| **E-101** | Lean/Rich Cross Heat Exchanger | CORE | Aker-Style Modular Capture EPC | SS316L Plate | 9b / 150°C | 24.69 MWth | CASE-120 | 727 |
| **C-103** | Amine Stripper / Regenerator | CORE | Aker-Style Modular Capture EPC | SS316L | 3.52b / 155°C | 0 kWe | SAFE-BO | 1610 |
| **PSV-103** | Stripper Pressure Safety Valve | CORE | Aker-Style Modular Capture EPC | SS316L / Inconel | 3.52b / 165°C | 0 kWe | SAFE-BO | 42 |
| **E-102** | Stripper Kettle Reboiler | CORE | Aker-Style Modular Capture EPC | SS316L / CS Shell | 5.5b / 165°C | 18.5 MWth | CASE-120 | 684 |
| **E-103** | Stripper Overhead Condenser | CORE | Aker-Style Modular Capture EPC | SS316L | 3.52b / 150°C | 11.34 MWth | CASE-120 | 345 |
| **V-101** | Stripper Reflux Drum | CORE | Aker-Style Modular Capture EPC | SS316L | 3.52b / 135°C | 0 kWe | CASE-120 | 170 |
| **P-102** | Lean Amine Booster Pump | CORE | Aker-Style Modular Capture EPC | SS316L | 9.5b / 145°C | 77.9 kWe | CASE-120 | 200 |
| **E-104** | Lean Amine Trim Cooler | CORE | Aker-Style Modular Capture EPC | SS316L Plate | 9b / 110°C | 7.63 MWth | CASE-120 | 207 |
| **K-601** | 4-Stage Integrally Geared CO₂ Compressor | CO2_COND | MAN Energy Solutions / Baker Hughes CO₂ Train | SS316L / 17-4PH | 98b / 160°C | 1.4 MWth | CASE-120 | 1891 |
| **D-601** | CO₂ Mol-Sieve Dehydration Skid | CO2_COND | MAN Energy Solutions / Baker Hughes CO₂ Train | SA-516 / SS304L | 98b / 260°C | 0.35 MWth | CASE-120 | 590 |
| **P-601** | Dense-Phase CO₂ Booster Pump (900#) | CO2_COND | MAN Energy Solutions / Baker Hughes CO₂ Train | Duplex 2205 (900#) | 168b / 85°C | 0.2 MWth | CASE-120 | 324 |
| **MS-602** | Pipeline Custody Metering & ESDV Skid | CO2_COND | MAN Energy Solutions / Baker Hughes CO₂ Train | Duplex 2205 (900#) | 168b / 65°C | 5 kWe | CASE-100 | 195 |
| **BLR-201** | LP Steam Boiler / Letdown Skid | STEAM | Cleaver-Brooks / Bosch Industrial Steam | SA-516 Gr.70 CS | 6b / 185°C | 12.03 MWth | CASE-120 | 1303 |
| **V-201** | Condensate Recovery Skid | STEAM | Cleaver-Brooks / Bosch Industrial Steam | SA-516 Gr.70 CS | 5b / 160°C | 12 kWe | CASE-120 | 115 |
| **HP-301** | Industrial Heat Pump (MVR) | HEATPUMP | MAN / Siemens Industrial Heat Pump | Duplex SS / CS | 6b / 165°C | 6.48 MWth | CASE-120 | 3175 |
| **CT-401** | Induced-Draft Cooling Tower | COOLING | SPX Marley / Evapco Modular FRP | FRP Structural | 1.01b / 55°C | 21.26 MWth | CASE-120 | 1000 |
| **P-401** | CW Circulation Pump Skid | COOLING | SPX Marley / Evapco Modular FRP | Cast Iron / SS Imp. | 7b / 55°C | 211.8 kWe | CASE-120 | 333 |
| **TK-501** | Amine Make-Up & Storage Tank | UTILITIES | Schneider / ABB E-House + Tankage | SS304L | 1.05b / 65°C | 5 kWe | CASE-100 | 269 |
| **SWG-501** | Electrical Substation & MCC | UTILITIES | Schneider / ABB E-House + Tankage | NEMA 3R E-House | 1.01b / 45°C | 4809.3 kWe | CASE-120 | 1415 |

## 4. Instrument & Control Valves Index (66 Tagged Devices)
| Tag | Category | Equipment | Line # | Normal Process | Fail Action | I/O | SIL |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **ASV-601** | Control Valve | V-101 | `100-CO2W-16"-SS316L-150` | 21.23 t/h · 42°C · 1.75 bara | Fail Open (FO) | AO + DI | SIL-1 |
| **AT-102** | Analyzer | C-102 | `100-FG-60"-SS316L-150` | 52°C · 1.08 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-108** | Analyzer | V-101 | `100-CG-20"-SS316L-150` | 42°C · 1.8 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-602** | Analyzer | D-601 | `100-CO2C-4"-SS316L-900` | 40°C · 84 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-606** | Analyzer | MS-602 | `100-PCO2-3"-CS-900` | 38°C · 150 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **DCS-UPS** | Drive / Switch | SWG-501 | `Equipment Mounted` | 24°C · 1.01 bara | Trip / Safe Stop | Ethernet/IP + DI/DO | BPCS |
| **EI-501** | Drive / Switch | SWG-501 | `Equipment Mounted` | 24°C · 1.01 bara | Trip / Safe Stop | Ethernet/IP + DI/DO | BPCS |
| **ESDV-605** | Control Valve | P-601 | `100-PCO2-3"-CS-900` | 20.81 t/h · 38°C · 150 bara | Fail Closed (FC) | DO + 2×DI (ZSC/ZSO) | SIL-2 |
| **ESDV-606** | Control Valve | MS-602 | `100-PCO2-3"-CS-900` | 38°C · 150 bara | Fail Closed (FC) | DO + 2×DI (ZSC/ZSO) | SIL-2 |
| **FCV-103** | Control Valve | P-101 | `100-RA-12"-SS316L-150` | 408.74 t/h · 52.5°C · 5.6 bara | Fail Closed (FC) | AO (4-20mA HART) | BPCS |
| **FT-101** | Transmitter | B-101 | `100-FG-66"-SS316L-150` | 124°C · 1.15 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **FT-103** | Transmitter | P-101 | `100-RA-14"-SS316L-150` | 52°C · 5.6 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **FT-106** | Transmitter | E-102 | `100-RB-10"-SS316L-150` | 139°C · 3.5 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **FT-108** | Transmitter | V-101 | `100-CG-20"-SS316L-150` | 42°C · 1.8 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **FT-109** | Transmitter | P-102 | `100-LA-12"-SS316L-150` | 120°C · 6.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **FT-201** | Transmitter | BLR-201 | `100-LPS-18"-CS150` | 139°C · 3.5 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **FT-301** | Transmitter | HP-301 | `100-HPS-14"-SS304L-150` | 140°C · 3.5 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **FT-402** | Transmitter | P-401 | `100-CWS-24"-CS150-LINED` | 28°C · 4.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **FT-601** | Transmitter | K-601 | `100-CO2W-16"-SS316L-150` | 48°C · 85 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **FT-605** | Transmitter | P-601 | `100-CO2D-4"-CS-900` | 38°C · 150 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **FT-606** | Transmitter | MS-602 | `100-PCO2-3"-CS-900` | 38°C · 150 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LCV-101** | Control Valve | C-101 | `100-FG-66"-SS316L-150` | 40°C · 1.12 bara | Fail Closed (FC) | AO (4-20mA HART) | BPCS |
| **LCV-102** | Control Valve | C-102 | `100-RA-14"-SS316L-150` | 408.74 t/h · 52°C · 1.4 bara | Fail Closed (FC) | AO (4-20mA HART) | BPCS |
| **LCV-105** | Control Valve | C-103 | `100-LA-12"-SS316L-150` | 387.93 t/h · 120°C · 2.25 bara | Fail Closed (FC) | AO (4-20mA HART) | BPCS |
| **LCV-106** | Control Valve | E-102 | `100-SC-3"-CS150` | 20.15 t/h · 123°C · 2.4 bara | Fail Closed (FC) | AO (4-20mA HART) | BPCS |
| **LCV-202** | Control Valve | V-201 | `100-SC-3"-CS150` | 123°C · 2.2 bara | Fail Closed (FC) | AO (4-20mA HART) | BPCS |
| **LT-101** | Transmitter | C-101 | `100-FG-66"-SS316L-150` | 40°C · 1.12 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LT-102** | Transmitter | C-102 | `100-FG-60"-SS316L-150` | 52°C · 1.08 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LT-105** | Transmitter | C-103 | `100-RA-12"-SS316L-150` | 120°C · 1.9 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LT-106** | Transmitter | E-102 | `100-RB-10"-SS316L-150` | 139°C · 3.5 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LT-108** | Transmitter | V-101 | `100-CG-20"-SS316L-150` | 42°C · 1.8 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LT-202** | Transmitter | V-201 | `100-SC-3"-CS150` | 123°C · 2.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LT-401** | Transmitter | CT-401 | `100-CWR-24"-CS150-LINED` | 38°C · 1.01 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LT-501** | Transmitter | TK-501 | `100-AM-3"-SS304L-150` | 25°C · 1.02 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PAH-105** | Drive / Switch | C-103 | `100-RA-12"-SS316L-150` | 120°C · 1.9 bara | De-Energize to Trip | SIS AI/DI | SIL-2 |
| **PCV-105** | Control Valve | E-103 | `100-CG-20"-SS316L-150` | 38.5 t/h · 42°C · 1.8 bara | Fail Open (FO) | AO (4-20mA HART) | BPCS |
| **PCV-201** | Control Valve | BLR-201 | `100-LPS-18"-CS150` | 139°C · 3.5 bara | Fail Open (FO) | AO (4-20mA HART) | BPCS |
| **PCV-501** | Control Valve | TK-501 | `100-AM-3"-SS304L-150` | 25°C · 1.02 bara | Fail Open (FO) | AO (4-20mA HART) | BPCS |
| **PDT-102** | Transmitter | C-102 | `100-FG-60"-SS316L-150` | 52°C · 1.08 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PDT-602** | Transmitter | D-601 | `100-CO2C-4"-SS316L-900` | 40°C · 84 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PSV-103** | Safety Valve | C-103 | `100-RV-16"-SS316L-300` | Set 3.52 bara · Max 40.49 t/h | Spring Lift @ 100% MAWP | Mech + ZSO-103 | SIL-2 |
| **PT-101** | Transmitter | B-101 | `100-FG-66"-SS316L-150` | 124°C · 1.15 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PT-103** | Transmitter | P-101 | `100-RA-14"-SS316L-150` | 52°C · 5.6 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PT-105** | Transmitter | C-103 | `100-RA-12"-SS316L-150` | 120°C · 1.9 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PT-109** | Transmitter | P-102 | `100-LA-12"-SS316L-150` | 120°C · 6.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PT-201** | Transmitter | BLR-201 | `100-LPS-18"-CS150` | 139°C · 3.5 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PT-301** | Transmitter | HP-301 | `100-HPS-14"-SS304L-150` | 140°C · 3.5 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PT-402** | Transmitter | P-401 | `100-CWS-24"-CS150-LINED` | 28°C · 4.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PT-601** | Transmitter | K-601 | `100-CO2W-16"-SS316L-150` | 48°C · 85 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PT-605** | Transmitter | P-601 | `100-CO2D-4"-CS-900` | 38°C · 150 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TCV-106** | Control Valve | BLR-201 | `100-LPS-18"-CS150` | 20.15 t/h · 139°C · 3.5 bara | Fail Open (FO) | AO (4-20mA HART) | BPCS |
| **TCV-107** | Control Valve | E-103 | `100-CG-30"-SS316L-150` | 42°C · 1.9 bara | Fail Open (FO) | AO (4-20mA HART) | BPCS |
| **TCV-110** | Control Valve | E-104 | `100-LA-12"-SS316L-150` | 387.93 t/h · 40°C · 3.8 bara | Fail Open (FO) | AO (4-20mA HART) | BPCS |
| **TT-102** | Transmitter | C-101 | `100-FG-66"-SS316L-150` | 40°C · 1.12 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TT-104A** | Transmitter | E-101 | `100-RA-12"-SS316L-150` | 110°C · 4.8 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TT-104B** | Transmitter | E-101 | `100-RA-12"-SS316L-150` | 110°C · 4.8 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TT-107** | Transmitter | E-103 | `100-CG-30"-SS316L-150` | 42°C · 1.9 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TT-110** | Transmitter | E-104 | `100-LA-12"-SS316L-150` | 40°C · 4.5 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TT-401** | Transmitter | CT-401 | `100-CWR-24"-CS150-LINED` | 38°C · 1.01 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TT-602** | Transmitter | D-601 | `100-CO2C-4"-SS316L-900` | 40°C · 84 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **VFD-101** | Drive / Switch | B-101 | `100-FG-66"-SS316L-150` | 124°C · 1.15 bara | Trip / Safe Stop | Ethernet/IP + DI/DO | BPCS |
| **VFD-109** | Drive / Switch | P-102 | `100-LA-12"-SS316L-150` | 120°C · 6.2 bara | Trip / Safe Stop | Ethernet/IP + DI/DO | BPCS |
| **VFD-301** | Drive / Switch | HP-301 | `100-HPS-14"-SS304L-150` | 140°C · 3.5 bara | Trip / Safe Stop | Ethernet/IP + DI/DO | BPCS |
| **VFD-401** | Drive / Switch | CT-401 | `100-CWR-24"-CS150-LINED` | 38°C · 1.01 bara | Trip / Safe Stop | Ethernet/IP + DI/DO | BPCS |
| **VT-601** | Transmitter | K-601 | `100-CO2W-16"-SS316L-150` | 48°C · 85 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **ZSO-103** | Drive / Switch | PSV-103 | `100-RV-16"-SS316L-300` | 120°C · 3.8665000000000003 bara | De-Energize to Trip | SIS AI/DI | SIL-2 |

## 5. Process Control Narrative
- **Load & L/G Ratio Control**: FT-101 feeds forward to FCV-103 / VFD-109.
- **Turndown Protection**: Below 58% flow, P-101 min-flow spillback opens.
- **Stripper & CO₂ Train**: PT-105 → PCV-105, TT-105 → TCV-106 + HP-301, ASV-601 anti-surge.

## 6. Utilities Consumption Balance (50% / 100% / 120%)
| Utility | 50% Turndown | 100% Nominal | 120% Turn-Up |
| :--- | ---: | ---: | ---: |
| LP Steam Demand | 10.21 t/h | 20.15 t/h | 23.78 t/h |
| Net Electrical Power | 2.27 MWe | 4.81 MWe | 5.99 MWe |
| Cooling Water Circ. | 924 m³/h | 1829 m³/h | 2167 m³/h |
| CW Make-Up Water | 19.7 m³/h | 38.9 m³/h | 46.1 m³/h |

## 7. Process Safety, Relief Sizing & HAZOP
- **Governing Relief Valve**: PSV-103 on Stripper C-103 → **API 526 Orifice "T"** (Peak 40.49 t/h).

## 8. Cost Estimation — AACE Class 3 vs Class 2
| WBS | Cost Category | AACE Class 3 (FEED, $k) | AACE Class 2 (MTO, $k) |
| :--- | :--- | ---: | ---: |
| 100 | Purchased Process Equipment & Vendor Skids (PEC) | $20,334 | $20,944 |
| 200 | Process & Utility Piping (Materials + Fab + Erection) | $8,540 | $9,472 |
| 300 | Civil, Concrete Slabs & Heavy Equipment Foundations | $3,660 | $2,569 |
| 400 | Structural Steel, Pipe Rack & Service Platforms | $3,253 | $1,299 |
| 500 | Electrical, Instrumentation, DCS & SIS | $5,694 | $2,954 |
| 600 | Thermal/Cryogenic Insulation, Coating & Fireproofing | $1,830 | $722 |
| 700 | Modular Rigging, Heavy Lift & Commissioning Labor | $6,914 | $7,174 |
| **TOTAL** | **Total Installed Cost (TIC)** | **$74.74M ($59.79M–$97.16M)** | **$60.57M ($51.48M–$72.68M)** |

**Annual OPEX**: $9.65M/yr · **Levelized Cost of Capture (LCOC)**: **$92.14/tCO₂**

## 9. Open Points Register (7 Items)
- **[OP-01 | High | Open | Gate: IFA]** (Piping / CAD) Resolve 9 Hard & 1 Soft 3D Piping Clashes — 3D Clash Detection engine flagged pipe-to-pipe and clearance interferences. Use 3D CAD Auto-Fix or re-route rack elevations before IFA issue.
- **[OP-02 | High | Open | Gate: IFA]** (Mechanical) ASME B31.3 Thermal Stress Exceeds 100% (167%) — 8 line(s) exceed allowable displacement stress range S_A. Insert 3D Thermal Expansion U-Loop or convert anchors to spring hangers.
- **[OP-03 | Medium | In Review | Gate: IFR]** (Process) Confirm Heat Pump HP-301 / Boiler BLR-201 Lead-Lag Steam Control Interface — HP-301 supplies 35% of Reboiler E-102 duty. Confirm dynamic turndown handover and steam desuperheating at 50% load.
- **[OP-04 | High | Open | Gate: IFR]** (Process) Flue Gas SOx / NOx / Particulate Trace Specification Confirmation — Verify host flue gas SO₂ < 10 ppmv upstream of C-101 DCC to prevent irreversible amine heat-stable salt (HSS) accumulation.
- **[OP-05 | High | Open | Gate: IFA]** (Safety / HSE) Dense-Phase CO₂ (150 bara) Blowdown & Cold Embrittlement Study — Confirm Joule-Thomson depressurization temperatures (-78°C dry ice risk) and LTCS metallurgy downstream of ESDV-605.
- **[OP-06 | Medium | In Review | Gate: IFA]** (Commercial) Freeze Battery-Limit Tie-Point Coordinates (TP-01..TP-08) for Vendor RFQs — Issue formal Tie-Point schedule with flange classes (150#/300#/900#) to Steam, Heat Pump, Cooling Tower, and CO₂ Compressor OEMs.
- **[OP-07 | Medium | Open | Gate: IFA]** (Electrical / I&C) Confirm 11 kV Utility Grid Interconnection & Harmonic Filter Spec — Substation SWG-501 feeds 5.99 MWe peak load including large VFD motors (K-601, HP-301, B-101).

## 10. Engineering Gaps Register
- **[GAP-01 | 68% Ready]** Rigorous Electrolyte VLE & Rate-Based Column Simulation: Calibrated parametric HMB & NTU/Souders-Brown correlations live in browser. → *Class 2 Target*: Vendor-guaranteed solvent degradation, nitrosamine wash & aerosol emissions curve.
- **[GAP-02 | 52% Ready]** 3D Piping Clash Closure & Certified Nozzle Stress (WRC-107 / CAESAR II): 9 hard clashes & max B31.3 167% active. → *Class 2 Target*: Full CAESAR II / FEA nozzle load sign-off with OEM certified compressor/pump allowables.
- **[GAP-03 | 35% Ready]** Geotechnical Soil Report, Seismic & Wind Load Structural Design: Generic concrete pads & pipe rack geometry assumed on flat grade. → *Class 2 Target*: PE-stamped piling/foundation drawings & dynamic compressor skid foundation.
- **[GAP-04 | 60% Ready]** Formal HAZOP, LOPA & SIL Verification (IEC 61511): Preliminary HAZOP nodes, SIF matrix & API 520 PSV-103 sizing generated. → *Class 2 Target*: Completed LOPA, SRS (Safety Requirements Spec) & firewater hydraulic network.
- **[GAP-05 | 55% Ready]** Firm Sub-Package Vendor Proposals & Commercial Bid Tabulation: 6 modular sub-packages scoped with RFQ Markdown bundles & 8 Tie-Points. → *Class 2 Target*: Firm binding vendor quotes (±5%) with GA drawings, weights & tie-point loads.
- **[GAP-06 | 65% Ready]** Exact B-Rep CAD & Commercial Simulator Round-Trip (STEP / DEXPI / Aspen): Live AutoCAD R12 DXF, SVG, CSV & Plant Graph JSON exports operational. → *Class 2 Target*: Native OpenCASCADE STEP/IFC fabrication handover models for EPC detailers.

## 11. Operations SOPs
- **SOP-01 Cold Start-Up**: Establish CW, fill MEA loop, warm **C-103**, start **B-101**, align **HP-301** & **K-601**.
- **SOP-02 Normal Operation**: Hold 40 °C absorber/lean temp, 1.9 bara stripper, <25 ppmv H₂O export.
- **SOP-03 Turndown (50%) / Turn-Up (120%)**: Ramp ≤3%/min; verify **P-101** min-flow & **K-601** anti-surge.
- **SOP-04 Shutdown**: Unload **K-601**, ramp down **HP-301/BLR-201**, circulate amine until <60 °C.
- **SOP-05 Emergency ESD**: Trip **BLR-201/HP-301/K-601**, verify **PSV-103** reseats cleanly.