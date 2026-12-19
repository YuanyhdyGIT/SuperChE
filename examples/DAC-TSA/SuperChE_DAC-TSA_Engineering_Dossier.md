# SuperChE Master Engineering Documentation Package — DAC-TSA
**Project**: Direct Air Capture — Solid-Sorbent TVSA Plant  
**Revision**: Rev 2.0 (IFA) · **Branch**: `Issued Reference Example`  
**Feedstock**: 7,859k Nm³/h Air (450 ppmv CO₂, 15 °C, 75% RH) · **Product**: 100 TPD CO₂ Removed  
**Generated Live From**: SuperChE Single-Source-of-Truth Digital Plant Graph

---
## 1. Design Basis Memorandum (DBM)
- **Ambient Air Feedstock**: 7,859k Nm³/h Air (450 ppmv CO₂, 15 °C, 75% RH) (0.0687 wt% CO₂, 0.787 wt% H₂O, 76.04 wt% N₂, 23.10 wt% O₂ @ 450 ppmv / 15 °C / 75% RH)
- **DAC CO₂ Removal Target**: 100 TPD nominal (4.17 t/h) @ **60%** design capture efficiency
- **Solid Sorbent System**: Amine-functionalized porous monolith (Working capacity 1.2 mol CO₂/kg, 60-min 3-bank TVSA cycle)
- **TVSA Regeneration & Heat Integration**: 95 °C / 0.2 bara · Specific Regen Duty **8 GJ/tCO₂** (9.26 MWth); Heat Pump HP-301 ON (90% heat @ COP 2.8)
- **CO₂ Export & Co-Product Water**: Dense-Phase Pipeline (150 bara / 38 °C) · Co-Product H₂O Harvest: 100 TPD CO₂ (+218 m³/d H₂O)

### Literature References for Default Process Parameters
- **[Ref-1]** U.S. DOE / NETL (2022), "Direct Air Capture Case Studies: Sorbent System", DOE/NETL-2021/2865 (Updated 2022).  
  *Default Basis*: Ambient air 450 ppmv CO₂ (15 °C, 75% RH), 95 °C / 0.20 bara TVSA, 8.0 GJth/tCO₂ regen duty, 450 kWhe/tCO₂, 150 bara CO₂ export
- **[Ref-2]** Sabatino, F., Grimm, A., Gallucci, F., van Sint Annaland, M., Kramer, G. J., & Gazzani, M. (2021), "A comparative energy and costs assessment and optimization for direct air capture technologies", Joule 5(8), 2047–2076.  
  *Default Basis*: Solid-amine working capacity 1.20 mol/kg, 60 min cycle, ΔH_ads = -70 kJ/mol, 60% design capture efficiency
- **[Ref-3]** Beuttler, C., Charles, L., & Wurzbacher, J. (2019), "The Role of Direct Air Capture in Mitigation of Anthropogenic Greenhouse Gas Emissions", Frontiers in Climate 1, 10.  
  *Default Basis*: ~500 tCO₂/yr per collector module, ~2.18 t H₂O harvested per tCO₂ @ 15 °C / 75% RH (higher humid-air water co-adsorption)
- **[Ref-4]** Deutz, S., & Bardow, A. (2021), "Life-cycle assessment of an industrial direct air capture process based on temperature–vacuum swing adsorption", Nature Energy 6, 203–213.  
  *Default Basis*: Sorbent degradation ~1.8 kg/tCO₂ (~22 kgCO₂e/tCO₂), >85% net removal with renewable PPA (<50 gCO₂e/kWh)
- **[Ref-5]** Fasihi, M., Efimova, O., & Breyer, C. (2019), "Techno-economic assessment of CO₂ direct air capture plants", J. Cleaner Production 224, 957–980; & U.S. IRA Section 45Q ($180/tCO₂ DAC storage).  
  *Default Basis*: LCOD $250–$450/tCO₂ (100 TPD FOAK→NOAK), US IRA 45Q DAC storage credit = $180/tCO₂

## 2. Process Description
Ambient air (7,859k Nm³/h Air (450 ppmv CO₂, 15 °C, 75% RH)) passes through intake prefilters **F-101** and ultra-low-ΔP axial fans **B-101** into a 3-bank cycling solid-amine TVSA contactor array (**A-101** Adsorption, **A-102** Desorption, **A-103** Cooling/Heat Recovery) capturing **60%** of inlet CO₂ (**100 TPD**). During desorption, **A-102** is sealed, evacuated to **0.2 bara** by Dry Screw Vacuum Pumps **VP-201**, and heated to **95 °C** (9.26 MWth, **8 GJ/tCO₂**) via Thermal Manifold **E-301** supplied by High-Temp Heat Pump **HP-301**, TES Tank **TK-301**, and Auxiliary Trim Boiler **BLR-301**. Desorbed wet CO₂ condenses co-adsorbed atmospheric water in **E-201** and **V-201** (harvesting distilled-grade water into **TK-601**), passes through **VP-201** and Aftercooler **E-202**, and enters **K-401**, 3A Mol-Sieve Dryer **D-401** (<30 ppmv H₂O), and Dense-Phase Export Pump **P-401** (150 bara) & Surge/Custody Skid **V-402**. Nitrogen Skid **V-601** protects hot solid-amine beds against O₂ oxidation.

## 3. Master Equipment List (23 Units)
| Tag | Equipment | Package | Vendor | Material | Design P/T | Duty/Power | Governing Case | Est. PEC ($k) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | ---: |
| **F-101** | Ambient Air Intake Prefilter Bank | AIR_CONTACT | Climeworks / Svante Modular Solid-Amine TVSA | Galv. Steel / HEPA | 1.5b / 60°C | 0 kWe | CASE-120 | 340 |
| **B-101** | Air Contactor Axial Fan Array | AIR_CONTACT | Climeworks / Svante Modular Solid-Amine TVSA | FRP / Al-Mg Alloy | 1.5b / 60°C | 545.8 kWe | CASE-120 | 920 |
| **A-101** | TVSA Contactor Bank A (Adsorption) | AIR_CONTACT | Climeworks / Svante Modular Solid-Amine TVSA | SS304L / Solid Amine | 2b / 130°C | 0 kWe | CASE-100 | 4850 |
| **A-102** | TVSA Contactor Bank B (Desorption) | AIR_CONTACT | Climeworks / Svante Modular Solid-Amine TVSA | SS316L / Solid Amine | 2.5b / 135°C | 9.26 MWth | CASE-120 | 4850 |
| **A-103** | TVSA Contactor Bank C (Cool/Purge) | AIR_CONTACT | Climeworks / Svante Modular Solid-Amine TVSA | SS304L / Solid Amine | 2b / 130°C | 2.31 MWth | CASE-120 | 4850 |
| **E-201** | Desorption Overhead Steam Condenser | VACUUM_DESORB | Busch / Edwards Dry Screw Vacuum + Alfa Laval | SS316L Plate/Tube | 3.5b / 130°C | 5.09 MWth | CASE-120 | 680 |
| **V-201** | Atmospheric Water / CO₂ KO Drum | VACUUM_DESORB | Busch / Edwards Dry Screw Vacuum + Alfa Laval | SS316L | 3.5b / 120°C | 0 kWe | CASE-120 | 310 |
| **VP-201** | Dry Screw Vacuum Pump Skid (0.20b) | VACUUM_DESORB | Busch / Edwards Dry Screw Vacuum + Alfa Laval | SS316L / PTFE Coat | 5b / 130°C | 525 kWe | CASE-120 | 1650 |
| **E-202** | Vacuum Discharge Aftercooler | VACUUM_DESORB | Busch / Edwards Dry Screw Vacuum + Alfa Laval | SS316L | 5b / 130°C | 0.39 MWth | CASE-120 | 240 |
| **HP-301** | High-Temp Heat Pump (105 °C, COP 2.8) | THERMAL_HP | Siemens / MAN High-Temp Heat Pump + TES Buffer | Duplex SS / CS | 12b / 145°C | 8.33 MWth | CASE-120 | 2450 |
| **BLR-301** | Auxiliary LP Steam / Trim Boiler | THERMAL_HP | Siemens / MAN High-Temp Heat Pump + TES Buffer | SA-516 Gr.70 CS | 6b / 165°C | 0.93 MWth | CASE-120 | 620 |
| **TK-301** | Hot Water Thermal Storage (TES) | THERMAL_HP | Siemens / MAN High-Temp Heat Pump + TES Buffer | SS304L Insulated | 3b / 120°C | 0 kWe | CASE-100 | 380 |
| **E-301** | Sorbent Bed Thermal Manifold HX | THERMAL_HP | Siemens / MAN High-Temp Heat Pump + TES Buffer | SS316L | 6b / 145°C | 9.26 MWth | CASE-120 | 520 |
| **K-401** | Multi-Stage CO₂ Compressor | CO2_PURIFY | MAN Energy / Baker Hughes Integrally Geared CO₂ Train | SS316L / 17-4PH | 98b / 155°C | 450 kWe | CASE-120 | 1850 |
| **D-401** | Mol-Sieve CO₂ Dryer (<30 ppmv H₂O) | CO2_PURIFY | MAN Energy / Baker Hughes Integrally Geared CO₂ Train | SA-516 Gr.70 / 3A | 98b / 65°C | 0 kWe | CASE-120 | 460 |
| **P-401** | Dense-Phase CO₂ Export Pump (150b) | CO2_PURIFY | MAN Energy / Baker Hughes Integrally Geared CO₂ Train | Duplex 2205 | 173b / 75°C | 66.7 kWe | CASE-120 | 540 |
| **V-402** | CO₂ Export Surge Drum / Bullets | CO2_PURIFY | MAN Energy / Baker Hughes Integrally Geared CO₂ Train | LTCS SA-333 Gr.6 | 173b / 50°C | 0 kWe | SAFE-FIRE | 320 |
| **PSV-401** | CO₂ Train Safety Relief Valve | CO2_PURIFY | MAN Energy / Baker Hughes Integrally Geared CO₂ Train | SS316L / Inconel | 165b / 140°C | 0 kWe | SAFE-FIRE | 55 |
| **CT-501** | Induced-Draft Cooling Tower | COOLING_WATER | SPX Marley Induced-Draft Cooling Tower | FRP Structural | 1.5b / 55°C | 6.26 MWth | CASE-120 | 560 |
| **P-501** | CW Circulation Pump Skid | COOLING_WATER | SPX Marley Induced-Draft Cooling Tower | Cast Iron / SS Imp. | 6.5b / 55°C | 56.4 kWe | CASE-120 | 145 |
| **TK-601** | Atmospheric Water Harvest Tank | UTILITIES_DAC | ABB / Schneider Renewable E-House + Air Liquide N₂ | SS304L | 1.5b / 60°C | 0 kWe | CASE-120 | 220 |
| **V-601** | N₂ Purge & Oxidation Guard Skid | UTILITIES_DAC | ABB / Schneider Renewable E-House + Air Liquide N₂ | SA-516 Gr.70 CS | 12b / 50°C | 12 kWe | SAFE-VAC | 210 |
| **SWG-601** | MV/LV Renewable Substation E-House | UTILITIES_DAC | ABB / Schneider Renewable E-House + Air Liquide N₂ | NEMA 3R E-House | 1b / 45°C | 4710.8 kWe | CASE-120 | 680 |

## 4. Instrument & Control Valves Index (63 Tagged Devices)
| Tag | Category | Equipment | Line # | Normal Process | Fail Action | I/O | SIL |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **ASV-401** | Control Valve | K-401 | `300-CO2-10"-SS316L-150` | 118°C · 85 bara | Fail Open (FO) | AO + DI | SIL-1 |
| **AT-101 (CO₂ ppm)** | Analyzer | F-101 | `300-AIR-600"-CS150` | 15°C · 1.01 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-102 (CO₂ Out)** | Analyzer | A-101 | `300-AIR-600"-CS150` | 18°C · 1.01 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-103 (O₂)** | Analyzer | A-102 | `300-CYC-24"-SS316L-150` | 95°C · 0.2 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-401 (H₂O)** | Analyzer | D-401 | `300-CO2-2"-SS316L-600` | 38°C · 84 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-501** | Analyzer | CT-501 | `300-CWR-14"-CS150-LINED` | 28°C · 1.01 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-601 (pH/Cond)** | Analyzer | TK-601 | `300-H2O-3"-SS304L-150` | 35°C · 1.05 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **EI-601** | Drive / Switch | SWG-601 | `Equipment Mounted` | 25°C · 1 bara | Trip / Safe Stop | Ethernet/IP + DI/DO | BPCS |
| **ESDV-402** | Control Valve | P-401 | `300-CO2-2"-SS316L-900` | 4.17 t/h · 38°C · 150 bara | Fail Closed (FC) | DO + 2×DI (ZSC/ZSO) | SIL-2 |
| **FI-304** | Transmitter | E-301 | `300-HTF-24"-CS150` | 103°C · 2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **FIC-302** | Transmitter | BLR-301 | `300-STM-6"-CS150` | 127°C · 2.5 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **FT-402 (Custody)** | Transmitter | V-402 | `300-CO2-2"-SS316L-900` | 38°C · 150 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **JI-301** | Transmitter | HP-301 | `300-STM-24"-CS150` | 105°C · 1.4 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **JI-601** | Transmitter | SWG-601 | `Equipment Mounted` | 25°C · 1 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LAHH-201 (SIL-2)** | Transmitter | V-201 | `300-DES-12"-SS316L-150` | 35°C · 0.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LALL-302** | Transmitter | BLR-301 | `300-STM-6"-CS150` | 127°C · 2.5 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LCV-201** | Control Valve | V-201 | `300-H2O-3"-SS304L-150` | 9.06 t/h · 35°C · 1.5 bara | Fail Closed (FC) | AO (4-20mA HART) | BPCS |
| **LIC-201** | Transmitter | V-201 | `300-DES-12"-SS316L-150` | 35°C · 0.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LT-301** | Transmitter | TK-301 | `300-STM-24"-CS150` | 102°C · 1.8 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LT-402** | Transmitter | V-402 | `300-CO2-2"-SS316L-900` | 38°C · 150 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LT-501** | Transmitter | CT-501 | `300-CWR-14"-CS150-LINED` | 28°C · 1.01 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LT-601** | Transmitter | TK-601 | `300-H2O-3"-SS304L-150` | 35°C · 1.05 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PAHH-401 (SIL-2)** | Drive / Switch | K-401 | `300-CO2-10"-SS316L-150` | 118°C · 85 bara | De-Energize to Trip | SIS AI/DI | SIL-2 |
| **PALL-501 (SIL-1)** | Drive / Switch | P-501 | `300-CWS-14"-CS150-LINED` | 28°C · 4.2 bara | De-Energize to Trip | SIS AI/DI | SIL-2 |
| **PDI-101** | Transmitter | F-101 | `300-AIR-600"-CS150` | 15°C · 1.01 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PDI-102** | Transmitter | A-101 | `300-AIR-600"-CS150` | 18°C · 1.01 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PDI-401** | Transmitter | D-401 | `300-CO2-2"-SS316L-600` | 38°C · 84 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PI-102** | Transmitter | B-101 | `300-AIR-600"-CS150` | 16°C · 1.015 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PI-104** | Transmitter | A-103 | `300-CYC-14"-SS316L-150` | 42°C · 0.95 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PI-201** | Transmitter | V-201 | `300-DES-12"-SS316L-150` | 35°C · 0.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PI-301** | Transmitter | HP-301 | `300-STM-24"-CS150` | 105°C · 1.4 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PI-403** | Transmitter | V-402 | `300-CO2-2"-SS316L-900` | 38°C · 150 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PI-404** | Transmitter | PSV-401 | `300-RV-2"-SS316L-600` | 65°C · 181.50000000000003 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PI-501** | Transmitter | P-501 | `300-CWS-14"-CS150-LINED` | 28°C · 4.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PI-601** | Transmitter | V-601 | `300-N2-6"-CS150` | 25°C · 8.5 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PIC-103** | Transmitter | A-102 | `300-CYC-24"-SS316L-150` | 95°C · 0.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PIC-202** | Transmitter | V-201 | `300-CO2-24"-SS316L-150` | 4.33 t/h · 35°C · 0.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PIC-302** | Transmitter | BLR-301 | `300-STM-6"-CS150` | 127°C · 2.5 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PIC-401** | Transmitter | K-401 | `300-CO2-10"-SS316L-150` | 118°C · 85 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PIC-402** | Transmitter | P-401 | `300-CO2-2"-SS316L-600` | 38°C · 150 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PSV-401** | Safety Valve | K-401 | `300-RV-2"-SS316L-600` | Set 165 bara · Max 4.79 t/h | Spring Lift @ 100% MAWP | Mech + ZS-401 | SIL-2 |
| **TAHH-103 (SIL-2)** | Transmitter | A-102 | `300-CYC-24"-SS316L-150` | 95°C · 0.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TALL-402 (SIL-2)** | Transmitter | P-401 | `300-CO2-2"-SS316L-600` | 38°C · 150 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TCV-301** | Control Valve | TK-301 | `300-HTF-24"-CS150` | 14.81 t/h · 103°C · 1.8 bara | Fail Open (FO) | AO (4-20mA HART) | BPCS |
| **TI-101** | Transmitter | F-101 | `300-AIR-600"-CS150` | 15°C · 1.01 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TI-102** | Transmitter | A-101 | `300-AIR-600"-CS150` | 18°C · 1.01 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TI-104** | Transmitter | A-103 | `300-CYC-14"-SS316L-150` | 42°C · 0.95 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TI-201** | Transmitter | E-201 | `300-DES-42"-SS316L-150` | 35°C · 0.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TI-202** | Transmitter | VP-201 | `300-CO2-24"-SS316L-150` | 72°C · 1.15 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TI-203** | Transmitter | E-202 | `300-CO2-10"-SS316L-150` | 38°C · 1.12 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TI-303** | Transmitter | TK-301 | `300-STM-24"-CS150` | 102°C · 1.8 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TI-402** | Transmitter | P-401 | `300-CO2-2"-SS316L-600` | 38°C · 150 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TI-501** | Transmitter | CT-501 | `300-CWR-14"-CS150-LINED` | 28°C · 1.01 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TIC-103** | Transmitter | A-102 | `300-CYC-24"-SS316L-150` | 95°C · 0.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TIC-201** | Transmitter | E-201 | `300-DES-42"-SS316L-150` | 35°C · 0.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TIC-301** | Transmitter | HP-301 | `300-STM-24"-CS150` | 105°C · 1.4 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TIC-304** | Transmitter | E-301 | `300-HTF-24"-CS150` | 103°C · 2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **VI-201** | Transmitter | VP-201 | `300-CO2-24"-SS316L-150` | 72°C · 1.15 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **XI-101** | Transmitter | B-101 | `300-AIR-600"-CS150` | 16°C · 1.015 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **XV-104** | Transmitter | A-103 | `300-CYC-14"-SS316L-150` | 42°C · 0.95 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **XV-601** | Transmitter | V-601 | `300-N2-6"-CS150` | 0.05 t/h · 25°C · 8 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **ZI-101** | Transmitter | B-101 | `300-AIR-600"-CS150` | 16°C · 1.015 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **ZS-401** | Transmitter | PSV-401 | `300-RV-2"-SS316L-600` | 65°C · 181.50000000000003 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |

## 5. Process Control Narrative
- **3-Bank TVSA Sequencing & Air Fan Control**: DCS PLC orchestrates staggered Adsorption (**A-101**), Vacuum Desorption (**A-102**), and Cooling (**A-103**) across a 60-min cycle; **B-101** VFDs modulate air flow for **60%** capture via **AT-101/AT-102**.
- **Sorbent Oxidation Guard (SIL-2)**: **TAHH-103** (>115 °C) or **AT-103** (>0.5% O₂ during hot desorption) immediately isolates heating manifold **TCV-301** and opens **XV-601** for N₂ inert purge from **V-601**.
- **Vacuum, Heat Pump & CO₂ Export**: **PIC-202** holds **0.2 bara** on **VP-201**; **HP-301** charges TES **TK-301** (lead) with **BLR-301** trim; **AT-401** trips **ESDV-402** if CO₂ moisture >30 ppmv H₂O.

## 6. Utilities Consumption Balance (50% / 100% / 120%)
| Utility | 50% Turndown | 100% Nominal | 120% Turn-Up |
| :--- | ---: | ---: | ---: |
| Aux Trim Steam (BLR-301) | 0.74 t/h | 1.48 t/h | 1.78 t/h |
| Net Electrical Power | 2.36 MWe | 4.71 MWe | 5.65 MWe |
| Cooling Water Circ. | 269 m³/h | 538 m³/h | 646 m³/h |
| CW Make-Up Water | 5.7 m³/h | 11.5 m³/h | 13.7 m³/h |

## 7. Process Safety, Relief Sizing & HAZOP
- **Governing Relief Valve**: PSV-401 on CO₂ Compression Train K-401 (plus SIL-2 Sorbent Oxidation N₂ Purge V-601) → **API 526 Orifice "E"** (Peak 4.79 t/h).

## 8. Cost Estimation — AACE Class 3 vs Class 2
| WBS | Cost Category | AACE Class 3 (FEED, $k) | AACE Class 2 (MTO, $k) |
| :--- | :--- | ---: | ---: |
| 100 | Purchased Process Equipment & Vendor Skids (PEC) | $27,700 | $28,531 |
| 200 | Process & Utility Piping (Materials + Fab + Erection) | $11,634 | $16,055 |
| 300 | Civil, Concrete Slabs & Heavy Equipment Foundations | $4,986 | $2,236 |
| 400 | Structural Steel, Pipe Rack & Service Platforms | $4,432 | $1,322 |
| 500 | Electrical, Instrumentation, DCS & SIS | $7,756 | $2,883 |
| 600 | Thermal/Cryogenic Insulation, Coating & Fireproofing | $2,493 | $797 |
| 700 | Modular Rigging, Heavy Lift & Commissioning Labor | $9,418 | $9,457 |
| **TOTAL** | **Total Installed Cost (TIC)** | **$101.81M ($81.45M–$132.35M)** | **$82.24M ($69.9M–$98.69M)** |

**Annual OPEX**: $7.07M/yr · **Levelized Cost of DAC (LCOD)**: **$443.66/tCO₂**

## 9. Open Points Register (7 Items)
- **[OP-01 | High | Open | Gate: IFA]** (Piping / CAD) Resolve 12 Hard & 4 Soft 3D Piping Clashes — 3D Clash Detection engine flagged pipe-to-pipe and clearance interferences. Use 3D CAD Auto-Fix or re-route rack elevations before IFA issue.
- **[OP-02 | High | Open | Gate: IFA]** (Mechanical) ASME B31.3 Thermal Stress Exceeds 100% (165%) — 4 line(s) exceed allowable displacement stress range S_A. Insert 3D Thermal Expansion U-Loop or convert anchors to spring hangers.
- **[OP-03 | Medium | In Review | Gate: IFR]** (Process) Confirm High-Temp Heat Pump HP-301 / TES TK-301 Cyclic Desorption Handover — HP-301 supplies 90% of 9.26 MWth TVSA desorption heat (8 GJ/tCO₂). Verify TES buffer sizing across 60-min staggered contactor cycling.
- **[OP-04 | High | Open | Gate: IFR]** (Process) Confirm Site Ambient Air Particulate (PM2.5), SOx/NOx & Seasonal Humidity Envelope — Design basis uses 450 ppmv CO₂, 15 °C, 75% RH ambient air. Verify local dust/acid gas levels upstream of F-101 to protect solid-amine sorbent 3-year life.
- **[OP-05 | High | Open | Gate: IFA]** (Safety / HSE) Solid-Amine Oxidation N₂ Purge (V-601) & 150 bara Dense-Phase CO₂ Blowdown Study — Confirm SIL-2 interlock timing for TAHH-103 (>115 °C) and AT-103 (>0.5% O₂) triggering N₂ purge XV-601, plus Joule-Thomson cold-embrittlement MDMT (-56 °C) downstream of K-401/V-402.
- **[OP-06 | Medium | In Review | Gate: IFA]** (Commercial) Freeze Battery-Limit Tie-Points (TP-01..TP-08) for TVSA, Vacuum & Heat Pump RFQs — Issue Tie-Point schedule (150#/300#/900# flanges) across Solid-Amine Contactor Array, Dry Screw Vacuum Skid (0.20 bara), Heat Pump HP-301, and CO₂ Export Train.
- **[OP-07 | Medium | Open | Gate: IFA]** (Electrical / I&C) Confirm Low-Carbon Renewable PPA (<50 gCO₂e/kWh) & SWG-601 Switchgear Tie-In — Substation SWG-601 feeds 5.65 MWe peak load; verify renewable PPA carbon intensity to preserve >85% LCA net removal for IRA 45Q ($180/t) & Frontier/Puro CDR certification.

## 10. Engineering Gaps Register
- **[GAP-01 | 70% Ready]** Dynamic Cyclic TVSA Solid-Amine Breakthrough & Toth Isotherm Validation: Calibrated parametric TVSA HMB (450 ppmv, 15 °C, 75% RH, 60% capture, 8 GJ/tCO₂) live in browser. → *Class 2 Target*: Vendor-guaranteed solid-amine working capacity (1.20 mol/kg), ΔP (≤180 Pa), and 3-year oxidative stability warranty.
- **[GAP-02 | 55% Ready]** 3D Piping Clash Closure & Vacuum / Dense-Phase CO₂ Stress (ASME B31.3): 12 hard clashes & max B31.3 165% active. → *Class 2 Target*: Full CAESAR II nozzle load sign-off with vacuum pump VP-201 & CO₂ compressor K-401 OEM allowables.
- **[GAP-03 | 45% Ready]** Modular Contactor Array Geotechnical, Wind-Load & Air Recirculation CFD: Modular 3-bank TVSA footprint laid out on flat grade with axial fan array B-101. → *Class 2 Target*: PE-stamped modular foundations, seismic anchoring & compressor pedestal drawings.
- **[GAP-04 | 64% Ready]** Formal HAZOP, LOPA & SIL Verification (IEC 61511): DAC-specific 7×7 C&E SIL matrix (TAHH-103, AT-103 O₂ N₂ purge, PSV-401) generated. → *Class 2 Target*: Completed LOPA, SRS (Safety Requirements Spec) & certified PSV-401 relief datasheets.
- **[GAP-05 | 58% Ready]** Binding Sub-Package Vendor Proposals & Commercial Bid Tabulation: 6 modular DAC sub-packages scoped with RFQ Markdown bundles & 8 Battery-Limit Tie-Points. → *Class 2 Target*: Firm binding vendor quotes (±5%) with GA drawings, weights & tie-point loads.
- **[GAP-06 | 72% Ready]** MRV Certification, Class VI Storage Tie-In & Simulator Handover: Live 13-sheet Excel, 4-component ambient-air DWSIM .dwxmz, Aspen HYSYS .hsc, ISOGEN .PCF & DXF operational. → *Class 2 Target*: Signed Class VI sequestration pipeline/transport agreement & certified IFC fabrication handover.

## 11. Operations SOPs
- **SOP-01 Cold Start-Up**: Verify **SWG-601**, N₂ Guard **V-601** (8.5 bara), and Cooling Water **CT-501/P-501**; charge TES **TK-301** to 105 °C via **HP-301/BLR-301**; start axial air fans **B-101** across Adsorption Bank **A-101**; pull vacuum to **0.2 bara** on **VP-201**; align **K-401/D-401** and open CO₂ export **V-402**.
- **SOP-02 Normal Steady-State Cycling**: Hold 60-min staggered TVSA cycle, 95 °C desorption (<115 °C oxidation limit), <30 ppmv H₂O at **D-401**, and route distilled atmospheric water from **V-201** to **TK-601**.
- **SOP-03 Renewable Curtailment (50%) / Humid Summer (120%)**: Shed modular contactor banks cleanly during 50% wind/solar curtailment; monitor **E-201** condensate load and **VP-201** capacity during high-RH summer peaks.
- **SOP-04 Planned Shutdown**: Finish active desorption cycle, cool solid-amine beds to <45 °C under vacuum/N₂ blanket before opening air dampers, unload **K-401**, close **ESDV-402**.
- **SOP-05 Emergency ESD**: On vacuum loss/O₂ ingress (**AT-103** >0.5% O₂) or bed high temp (**TAHH-103** >115 °C), immediately cut **HP-301/BLR-301**, inject N₂ purge via **XV-601** from **V-601**, trip **K-401**, and verify **PSV-401** integrity.