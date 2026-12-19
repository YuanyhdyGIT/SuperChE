# SuperChE Master Engineering Documentation Package — Nano-Cu
**Project**: Nano Copper Particles — CuCl₂ / NaBH₄ Dual-Amine Synthesis Plant  
**Revision**: Rev 2.0 (IFA) · **Branch**: `Issued Reference Example`  
**Feedstock**: 12.2 kg/h CuCl₂·2H₂O + 9.2 kg/h NaBH₄ (Triglyme / Ar) · **Product**: 100 kg/d Cu NPs (3.1 nm)  
**Generated Live From**: SuperChE Single-Source-of-Truth Digital Plant Graph

---
## 1. Design Basis Memorandum (DBM)
- **Patent & Reaction Basis**: U.S. Patent 9,378,861 B2 — Wet-chemical reduction of **CuCl₂·2H₂O** with dry **2.0 M NaBH₄** (3.4:1 mol/mol) in anhydrous degassed triglyme with bidentate **N,N'-di-tert-butylethylenediamine (DBEDA)** + **n-nonylamine** dual-ligand capping under **99.999% Argon**.
- **Nominal Production Capacity**: **100 kg/day** (4.17 kg/h) metallic Cu(0) nanoparticles at **92%** Cu yield.
- **Particle Size & Fusion Control**: Isothermal reaction at **40 °C** (rapid Cu-into-NaBH₄ addition <5 min) producing **3.1 nm** monodisperse Cu(0) NPs, quenched rapidly to **-10 °C** in E-201.
- **Work-Up & Closed-Loop Solvent Recovery**: 3-stage ATEX centrifugation (1,000 RPM) + 20 kHz ultrasonic Hexane/DCHA & Toluene/DCHA/DI H₂O extraction; **92%** vacuum solvent recovery (C-401 @ 0.15 bara, C-402, 4A Dryer TK-401).
- **Final Product & Cold Storage**: **Stabilized Organic Cu NP Ink Dispersion (22 wt% Cu in Toluene/DCHA)** stored under Argon at **-5 °C** in TK-301.

### Literature References for Default Process Parameters
- **[Ref-1]** Zinn, A. A., & Lu, P. P. (2016), "Nanoparticle Composition and Methods of Making the Same", U.S. Patent 9,378,861 B2, Lockheed Martin Corporation (Jun. 28, 2016).  
  *Default Basis*: NaBH₄:CuCl₂ = 3.4:1 mol/mol, 40 °C → 3.1 nm Cu(0) NPs (~118 °C fusion), rapid Cu-to-NaBH₄ addition (<5 min), -10 °C quench, 1,000 RPM centrifugation
- **[Ref-2]** Kanninen, P., Johans, C., Merta, J., & Kontturi, K. (2008), "Influence of ligand structure on the stability and oxidation of copper nanoparticles", J. Colloid Interface Sci. 318(1), 88–95.  
  *Default Basis*: Bidentate DBEDA + C9 n-nonylamine ligand ratio 1.25:1, UHP 99.999% Argon blanket preventing Cu₂O/CuO formation (XRD pure metallic Cu)
- **[Ref-3]** Mott, D., Galkowski, J., Wang, L., Luo, J., & Zhong, C.-J. (2007), "Synthesis of Size-Controlled and Shaped Copper Nanoparticles", Langmuir 23(10), 5740–5745.  
  *Default Basis*: 30–45 °C → 1–5 nm (100–150 °C fusion); 45–50 °C → 5–10 nm (150–200 °C fusion); rapid quench arrests Ostwald ripening
- **[Ref-4]** Magdassi, S., Grouchko, M., & Kamyshny, A. (2010), "Copper Nanoparticles for Printed Electronics: Routes Towards Achieving Oxidation Stability", Materials 3(9), 4626–4638.  
  *Default Basis*: 22 wt% metallic Cu(0) organic ink dispersion (or 94 wt% dry powder), RoHS lead-free low-T sintering (<150 °C) for flexible electronics
- **[Ref-5]** Perry’s Chemical Engineers’ Handbook (9th Ed.), Ch. 14/18/19; API STD 520/521; NFPA 497 (Class I Div 1 Group B H₂/Hexane/Toluene); Pourzahedi & Eckelman (2015) Nano-Ag LCA.  
  *Default Basis*: 92% closed-loop solvent recovery, 4A mol-sieve (<30 ppm H₂O), H₂/Ar vent to TOX V-501 (99.9% DRE), >65% GHG reduction vs. Ag nanopaste

## 2. Process Description
**CuCl₂·2H₂O** is dissolved with **DBEDA** and **n-nonylamine** in anhydrous degassed triglyme at **45 °C** under Argon in Hastelloy vessel **V-101** (forming a dark-blue Cu(II) amine complex), while dry **2.0 M NaBH₄** is prepared with dual amines in triglyme at **45 °C** in **V-102**. Per **US 9,378,861 B2**, heated Cu(II) solution is pumped rapidly (<5 min) by **P-101** into the NaBH₄ solution inside jacketed Hastelloy reactor **R-201** held at **40 °C** for 20 min, nucleating monodisperse **3.1 nm** metallic Cu(0) nanoparticles (**100 kg/d**). The dark-brown colloid is immediately cryo-quenched to **-10 °C** in **E-201** (served by -20 °C Brine Chiller **CH-501**) and held 10 min in **V-202** to arrest Ostwald ripening. Stage-1 Ex-Proof Centrifuge **CF-301** (1,000 RPM) separates clear triglyme/amine supernatant to Vacuum Column **C-401** (0.15 bara / 145 °C) & 4A Dryer **TK-401** (92% recycle). The Cu NP cake undergoes Stage-2 ultrasonic Hexane/DCHA washing (**M-301/CF-302**) and Stage-3 Toluene/DCHA/degassed DI Water 3-phase extraction (**M-302/CF-303**), safely quenching excess NaBH₄ (diluting H₂ <1 vol% in Argon sweep to Thermal Oxidizer **V-501**), separating NaCl/NaBO₂ aqueous brine, and routing pure metallic Cu(0) product to **-5 °C** Argon-blanketed freezer storage **TK-301**.

## 3. Master Equipment List (23 Units)
| Tag | Equipment | Package | Vendor | Material | Design P/T | Duty/Power | Governing Case | Est. PEC ($k) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | ---: |
| **V-101** | CuCl₂·2H₂O / Dual-Amine Dissolution Vessel | FEED_PREP | De Dietrich / Pfaudler Hastelloy C-276 Prep Skid | Hastelloy C-276 | 4b / 90°C | 0.017 MWth | CASE-120 | 420 |
| **V-102** | Dry 2.0 M NaBH₄ / Triglyme Prep Vessel | FEED_PREP | De Dietrich / Pfaudler Hastelloy C-276 Prep Skid | SS316L / PTFE | 4b / 90°C | 0.009 MWth | CASE-120 | 290 |
| **P-101** | Heated Cu(II) Rapid-Addition Pump (<5 min) | FEED_PREP | De Dietrich / Pfaudler Hastelloy C-276 Prep Skid | Hastelloy C-276 | 8b / 90°C | 4.2 kWe | CASE-120 | 85 |
| **P-102** | Heated NaBH₄ Transfer Metering Pump | FEED_PREP | De Dietrich / Pfaudler Hastelloy C-276 Prep Skid | SS316L Mag-Drive | 8b / 90°C | 2.5 kWe | CASE-120 | 68 |
| **R-201** | Jacketed Nano-Cu Reduction Reactor (40 °C) | NANO_REACT | EKATO / Corning Precision Jacketed Reactor + Quench | Hastelloy C-276 | 6b / 120°C | 0.012 MWth | CASE-120 | 780 |
| **E-201** | Cryo Quench Heat Exchanger (40 → -10 °C) | NANO_REACT | EKATO / Corning Precision Jacketed Reactor + Quench | SS316L Plate/Spiral | 8b / 90°C | 0.033 MWth | CASE-120 | 195 |
| **V-202** | Quenched Cu NP Colloid Surge Tank (-10 °C) | NANO_REACT | EKATO / Corning Precision Jacketed Reactor + Quench | SS316L Insulated | 5b / 80°C | 2 kWe | CASE-100 | 165 |
| **PSV-201** | Reactor H₂ / Solvent Safety Relief Valve | NANO_REACT | EKATO / Corning Precision Jacketed Reactor + Quench | Hastelloy C-276 | 6b / 140°C | 0 kWe | SAFE-FIRE | 48 |
| **CF-301** | Stage-1 Triglyme Separation Centrifuge | PURIFY_WASH | GEA Westfalia Ex-Proof Centrifuge + Hielscher Sonication | Duplex SS / Ex-Proof | 3b / 80°C | 20.4 kWe | CASE-120 | 440 |
| **M-301** | Stage-2 Ultrasonic Hexane + DCHA Wash Tank | PURIFY_WASH | GEA Westfalia Ex-Proof Centrifuge + Hielscher Sonication | SS316L / Ti Horn | 3.5b / 80°C | 9.5 kWe | CASE-120 | 230 |
| **CF-302** | Stage-2 Hexane Wash Centrifuge | PURIFY_WASH | GEA Westfalia Ex-Proof Centrifuge + Hielscher Sonication | Duplex SS / Ex-Proof | 3b / 80°C | 15 kWe | CASE-120 | 390 |
| **M-302** | Stage-3 Toluene/DCHA/DI H₂O 3-Phase Extractor | PURIFY_WASH | GEA Westfalia Ex-Proof Centrifuge + Hielscher Sonication | Hastelloy C-276 | 4.5b / 80°C | 9.5 kWe | CASE-120 | 310 |
| **CF-303** | Stage-3 3-Phase Separator Centrifuge | PURIFY_WASH | GEA Westfalia Ex-Proof Centrifuge + Hielscher Sonication | Duplex SS / Ex-Proof | 3b / 80°C | 13.6 kWe | CASE-120 | 460 |
| **TK-301** | Cold Argon Cu NP Product Storage (-5 °C) | PURIFY_WASH | GEA Westfalia Ex-Proof Centrifuge + Hielscher Sonication | SS316L Cold-Jacket | 2.5b / 50°C | 0.005 MWth | CASE-100 | 240 |
| **C-401** | Vacuum Triglyme & Ligand Recovery Column | SOLVENT_REC | Sulzer Chemtech Vacuum Distillation + 4A Mol-Sieve | SS316L Struct. Pack | 2.5b / 220°C | 0.135 MWth | CASE-120 | 520 |
| **E-401** | Solvent Recovery Overhead Condenser | SOLVENT_REC | Sulzer Chemtech Vacuum Distillation + 4A Mol-Sieve | SS316L | 5b / 190°C | 0.126 MWth | CASE-120 | 160 |
| **C-402** | Hexane / Toluene Wash Solvent Column | SOLVENT_REC | Sulzer Chemtech Vacuum Distillation + 4A Mol-Sieve | SS316L | 3.5b / 150°C | 0.083 MWth | CASE-120 | 440 |
| **TK-401** | Anhydrous Recycled Solvent & 4A Dryer Farm | SOLVENT_REC | Sulzer Chemtech Vacuum Distillation + 4A Mol-Sieve | SS304L / 4A Sieve | 3.5b / 80°C | 4 kWe | SAFE-FIRE | 270 |
| **CH-501** | Low-Temp Brine Chiller Skid (-20 °C) | CHILL_COOL | Johnson Controls / Frick Brine Chiller + John Zink TOX | CS / Glycol-Brine | 12b / 60°C | 0.033 MWth | CASE-120 | 380 |
| **CT-501** | Closed-Loop Cooling Tower & CW Skid | CHILL_COOL | Johnson Controls / Frick Brine Chiller + John Zink TOX | FRP / SS316L | 2b / 55°C | 0.248 MWth | CASE-120 | 220 |
| **V-501** | H₂ Vent Scrubber & Thermal Oxidizer | CHILL_COOL | Johnson Controls / Frick Brine Chiller + John Zink TOX | Inconel 625 / CS | 4b / 350°C | 0.022 MWth | SAFE-H2 | 295 |
| **V-601** | 99.999% Argon Blanketing & Degassing Skid | INERT_BOP | Linde / Air Products UHP Argon + Eaton Ex-Proof E-House | SS304L Cryo / CS | 16b / 50°C | 14 kWe | SAFE-AR | 260 |
| **SWG-601** | Class I Div 1 Pressurized E-House | INERT_BOP | Linde / Air Products UHP Argon + Eaton Ex-Proof E-House | ATEX Pressurized | 1b / 45°C | 129.4 kWe | CASE-120 | 340 |

## 4. Instrument & Control Valves Index (61 Tagged Devices)
| Tag | Category | Equipment | Line # | Normal Process | Fail Action | I/O | SIL |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **AT-101 (O₂)** | Analyzer | V-101 | `400-CU-2"-HC276-150` | 45°C · 1.25 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-102 (H₂O)** | Analyzer | V-102 | `400-BH-2"-SS316L-150` | 45°C · 1.25 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-201 (O₂/H₂)** | Analyzer | R-201 | `400-CU-2"-HC276-150` | 40°C · 1.35 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-301 (O₂)** | Analyzer | CF-301 | `400-NP-2"-SS316L-150` | 5°C · 1.15 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-303 (H₂ LEL)** | Analyzer | M-302 | `400-NP-2"-HC276-150` | 20°C · 1.2 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-304 (Cond.)** | Analyzer | CF-303 | `400-NP-2"-HC276-150` | 18°C · 1.15 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-305 (O₂)** | Analyzer | TK-301 | `400-PRD-2"-SS316L-150` | -5°C · 1.15 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-404 (H₂O)** | Analyzer | TK-401 | `400-SOL-2"-SS316L-150` | 28°C · 1.3 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-501 (H₂ LEL SIL-2)** | Analyzer | V-501 | `400-H2V-10"-SS316L-150` | 180°C · 1.05 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **AT-601 (O₂)** | Analyzer | V-601 | `Equipment Mounted` | 20°C · 10 bara | Hold Last / Alarm | AI / Modbus | BPCS |
| **ESDV-301** | Control Valve | CF-303 | `400-PRD-2"-SS316L-150` | 0.0189 t/h · -5°C · 1.4 bara | Fail Closed (FC) | DO + 2×DI (ZSC/ZSO) | SIL-2 |
| **FCV-401** | Control Valve | TK-401 | `400-SOL-2"-SS316L-150` | 0.3856 t/h · 28°C · 2.5 bara | Fail Closed (FC) | AO (4-20mA HART) | BPCS |
| **FIC-101** | Transmitter | P-101 | `400-CU-2"-HC276-150` | 0.3183 t/h · 45°C · 3.5 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **FIC-102** | Transmitter | P-102 | `400-BH-2"-SS316L-150` | 0.1183 t/h · 45°C · 3.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **JI-601** | Transmitter | SWG-601 | `Equipment Mounted` | 25°C · 1 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LCV-202** | Control Valve | V-202 | `400-NP-2"-SS316L-150` | 0.4366 t/h · -5°C · 2 bara | Fail Closed (FC) | AO (4-20mA HART) | BPCS |
| **LI-202** | Transmitter | V-202 | `400-NP-2"-SS316L-150` | -10°C · 1.25 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LI-302** | Transmitter | M-301 | `400-NP-2"-SS316L-150` | 18°C · 1.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LI-305** | Transmitter | TK-301 | `400-PRD-2"-SS316L-150` | -5°C · 1.15 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LI-404** | Transmitter | TK-401 | `400-SOL-2"-SS316L-150` | 28°C · 1.3 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LI-502** | Transmitter | CT-501 | `400-CWS-3"-CS150-LINED` | 28°C · 1.01 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LIC-101** | Transmitter | V-101 | `400-CU-2"-HC276-150` | 45°C · 1.25 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LIC-102** | Transmitter | V-102 | `400-BH-2"-SS316L-150` | 45°C · 1.25 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LIC-401** | Transmitter | C-401 | `400-SOL-2"-SS316L-150` | 145°C · 0.15 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **LIC-403** | Transmitter | C-402 | `400-SOL-2"-SS316L-150` | 92°C · 1.15 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PAHH-201 (SIL-2)** | Drive / Switch | R-201 | `400-CU-2"-HC276-150` | 40°C · 1.35 bara | De-Energize to Trip | SIS AI/DI | SIL-2 |
| **PALL-501 (SIL-1)** | Drive / Switch | CH-501 | `400-BRN-2"-CS150` | -20°C · 4.5 bara | De-Energize to Trip | SIS AI/DI | SIL-2 |
| **PALL-601 (SIL-2)** | Drive / Switch | V-601 | `Equipment Mounted` | 20°C · 10 bara | De-Energize to Trip | SIS AI/DI | SIL-2 |
| **PDI-201** | Transmitter | E-201 | `400-NP-2"-HC276-150` | -10°C · 2.5 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PDI-601** | Transmitter | SWG-601 | `Equipment Mounted` | 25°C · 1 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PI-101** | Transmitter | V-101 | `400-CU-2"-HC276-150` | 45°C · 1.25 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PI-103** | Transmitter | P-101 | `400-CU-2"-HC276-150` | 45°C · 3.5 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PI-104** | Transmitter | P-102 | `400-BH-2"-SS316L-150` | 45°C · 3.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PI-205** | Transmitter | PSV-201 | `400-RV-6"-HC276-300` | 65°C · 6.6 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PI-303** | Transmitter | M-302 | `400-NP-2"-HC276-150` | 20°C · 1.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PI-402** | Transmitter | E-401 | `400-SOL-4"-SS316L-150` | 42°C · 0.15 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PI-601** | Transmitter | V-601 | `Equipment Mounted` | 20°C · 10 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PIC-401** | Transmitter | C-401 | `400-SOL-2"-SS316L-150` | 145°C · 0.15 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PIC-403** | Transmitter | C-402 | `400-SOL-2"-SS316L-150` | 92°C · 1.15 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **PSV-201** | Safety Valve | R-201 | `400-RV-6"-HC276-300` | Set 6 bara · Max 0.15 t/h | Spring Lift @ 100% MAWP | Mech + ZS-201 | SIL-2 |
| **SI-301** | Transmitter | CF-301 | `400-NP-2"-SS316L-150` | 5°C · 1.15 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **SI-302** | Transmitter | CF-302 | `400-NP-2"-SS316L-150` | 18°C · 1.15 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **SI-303** | Transmitter | CF-303 | `400-NP-2"-HC276-150` | 18°C · 1.15 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TAHH-201 (SIL-2)** | Transmitter | R-201 | `400-CU-2"-HC276-150` | 40°C · 1.35 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TI-203** | Transmitter | V-202 | `400-NP-2"-SS316L-150` | -10°C · 1.25 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TI-302** | Transmitter | M-301 | `400-NP-2"-SS316L-150` | 18°C · 1.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TI-303** | Transmitter | M-302 | `400-NP-2"-HC276-150` | 20°C · 1.2 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TI-305** | Transmitter | TK-301 | `400-PRD-2"-SS316L-150` | -5°C · 1.15 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TI-402** | Transmitter | E-401 | `400-SOL-4"-SS316L-150` | 42°C · 0.15 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TI-502** | Transmitter | CT-501 | `400-CWS-3"-CS150-LINED` | 28°C · 1.01 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TI-503** | Transmitter | V-501 | `400-H2V-10"-SS316L-150` | 180°C · 1.05 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TIC-101** | Transmitter | V-101 | `400-CU-2"-HC276-150` | 45°C · 1.25 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TIC-102** | Transmitter | V-102 | `400-BH-2"-SS316L-150` | 45°C · 1.25 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TIC-201** | Transmitter | R-201 | `400-CU-2"-HC276-150` | 40°C · 1.35 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TIC-202** | Transmitter | E-201 | `400-NP-2"-HC276-150` | -10°C · 2.5 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TIC-401** | Transmitter | C-401 | `400-SOL-2"-SS316L-150` | 145°C · 0.15 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TIC-403** | Transmitter | C-402 | `400-SOL-2"-SS316L-150` | 92°C · 1.15 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **TIC-501** | Transmitter | CH-501 | `400-BRN-2"-CS150` | -20°C · 4.5 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **VI-301** | Transmitter | CF-301 | `400-NP-2"-SS316L-150` | 5°C · 1.15 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **VI-302** | Transmitter | CF-302 | `400-NP-2"-SS316L-150` | 18°C · 1.15 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |
| **ZS-201** | Transmitter | PSV-201 | `400-RV-6"-HC276-300` | 65°C · 6.6 bara | Upscale Burnout | AI (4-20mA HART) | BPCS |

## 5. Process Control Narrative
- **Order-of-Addition & Isothermal Nucleation Control**: Batch/continuous DCS sequencer interlocks **P-102** (NaBH₄ pre-charge) prior to rapid **P-101** Cu(II) injection (<5 min); cascade **TIC-201** modulates -20 °C brine to hold **R-201** at **40 °C** (±0.5 °C) for exact **3.1 nm** sizing.
- **Cryo Quench & H₂ / O₂ Safety Interlocks (SIL-2)**: **TAHH-201** (>52 °C), **PAHH-201** (>4.8 bara), **AT-201** (>50 ppmv O₂), **PALL-601** (low Argon), or **AT-501** (≥25% H₂/Hexane LEL) trip **P-101/P-102**, maximize -20 °C quench, and flood emergency Argon purge **XV-601**.
- **Solvent Recovery & Anhydrous Guard**: **PIC-401** holds **0.15 bara** on **C-401** (≤170 °C bottoms); online Karl-Fischer analyzer **AT-404** blocks recycle **FCV-401** if moisture exceeds 30 ppmw H₂O.

## 6. Utilities Consumption Balance (50% / 100% / 120%)
| Utility | 50% Turndown | 100% Nominal | 120% Turn-Up |
| :--- | ---: | ---: | ---: |
| Solvent Recovery Heating Steam | 0.18 t/h | 0.36 t/h | 0.43 t/h |
| Net Electrical Power | 0.089 MWe | 0.129 MWe | 0.145 MWe |
| Cooling Water Circ. | 11.6 m³/h | 21.4 m³/h | 25.3 m³/h |
| CW Make-Up Water | 0.25 m³/h | 0.45 m³/h | 0.54 m³/h |

## 7. Process Safety, Relief Sizing & HAZOP
- **Governing Relief Valve**: PSV-201 on Nano-Cu Reduction Reactor R-201 (plus H₂ Oxidizer V-501 & Class I Div 1 Argon Inerting V-601) → **API 526 Orifice "H"** (Peak 0.15 t/h).

## 8. Cost Estimation — AACE Class 3 vs Class 2
| WBS | Cost Category | AACE Class 3 (FEED, $k) | AACE Class 2 (MTO, $k) |
| :--- | :--- | ---: | ---: |
| 100 | Purchased Process Equipment & Vendor Skids (PEC) | $7,006 | $7,216 |
| 200 | Process & Utility Piping (Materials + Fab + Erection) | $2,943 | $3,508 |
| 300 | Civil, Concrete Slabs & Heavy Equipment Foundations | $1,261 | $2,297 |
| 400 | Structural Steel, Pipe Rack & Service Platforms | $1,121 | $1,082 |
| 500 | Electrical, Instrumentation, DCS & SIS | $1,962 | $1,435 |
| 600 | Thermal/Cryogenic Insulation, Coating & Fireproofing | $631 | $831 |
| 700 | Modular Rigging, Heavy Lift & Commissioning Labor | $2,382 | $3,042 |
| **TOTAL** | **Total Installed Cost (TIC)** | **$25.75M ($20.6M–$33.48M)** | **$26.05M ($22.14M–$31.26M)** |

**Annual OPEX**: $6.86M/yr · **Levelized Cost of Nano-Cu**: **$296.87/kg Cu NP**

## 9. Open Points Register (5 Items)
- **[OP-03 | High | Open | Gate: IFR]** (Process) Validate Rapid CuCl₂-into-NaBH₄ Mixing Time (<5 min) at Commercial Scale in R-201 — US 9,378,861 B2 requires rapid addition of heated 45 °C CuCl₂·2H₂O/ligand solution into NaBH₄/triglyme while holding R-201 isothermal at 40 °C to lock 3.1 nm monodisperse Cu NPs.
- **[OP-04 | High | Open | Gate: IFA]** (Safety / HSE) Hazardous Area (Class I Div 1 Group B) & Stage-3 DI Water NaBH₄ Quench H₂ Relief Study — Confirm DI water quenching of excess NaBH₄ in M-302 maintains H₂ < 1.0 vol% (<25% LEL) in Argon sweep to V-501 and verify PSV-201 relief load for accidental water ingress into R-201/V-102.
- **[OP-05 | High | In Review | Gate: IFR]** (Process) Verify Anhydrous Moisture Spec (<30 ppm H₂O) on Recycled Triglyme / Amine Stream S-17 — Closed-loop 0.15 bara vacuum recovery (92%) and 4A molecular-sieve dryer TK-401 must prevent residual water from hydrolyzing 2.0 M NaBH₄ in V-102.
- **[OP-06 | Medium | Open | Gate: IFA]** (Mechanical) Confirm Hastelloy C-276 Chloride Metallurgy & -29 °C Cold-Service MDMT on E-201 / V-202 / TK-301 — Verify pitting/crevice resistance for 45 °C CuCl₂·2H₂O chloride solutions in V-101/P-101/R-201/M-302 and -29 °C MDMT on -10 °C cryo quench & -5 °C storage units.
- **[OP-07 | Medium | In Review | Gate: IFC]** (Commercial) Qualification Testing (XRD, TEM, Sintering Resistivity) for Electronics OEM Offtake — Confirm zero Cu₂O/CuCl₂ peaks by XRD, 1–5 nm size distribution by TEM, and bulk-like electrical conductivity after <150 °C low-T fusion for Organic Ink customers.

## 10. Engineering Gaps Register
- **[GAP-01 | 72% Ready]** Scale-Up Micro-Mixing & Nucleation Kinetics Validation (US 9,378,861 B2): Calibrated parametric HMB (100 kg/d, 40 °C → 3.1 nm, 3.4:1 NaBH₄:Cu) live in browser. → *Class 2 Target*: Full-scale reactor vendor guarantee on particle size distribution (1–5 nm, PDI < 0.15) & XRD Cu(0) purity.
- **[GAP-02 | 86% Ready]** 3D Piping Clash Closure, Cold-Quench Insulation & B31.3 Stress: All hard clashes cleared and B31.3 screening stress ≤ 100% in browser. → *Class 2 Target*: Full CAESAR II nozzle check on Hastelloy R-201, Centrifuges CF-301..303 & Vacuum Column C-401.
- **[GAP-03 | 68% Ready]** Formal HAZOP, Class I Div 1 Group B Area Classification & SIL Verification: Nano-Cu 7×7 IEC 61511 C&E Matrix (TAHH-201, PAHH-201, AT-201 O₂, AT-501 H₂ LEL, PALL-601 Ar) generated. → *Class 2 Target*: Completed LOPA, SRS, NFPA 497 drawings & certified API 520 PSV-201 relief datasheets.
- **[GAP-04 | 64% Ready]** Closed-Loop Vacuum Solvent & Dual-Amine Ligand Recovery Pilot Trial: 0.15 bara Vacuum Column C-401 & 4A Mol-Sieve TK-401 modeled for 92% recovery. → *Class 2 Target*: Vendor-guaranteed <30 ppmw H₂O anhydrous recycle spec for multi-campaign reuse.
- **[GAP-05 | 60% Ready]** Binding ATEX Sub-Package OEM Proposals & Cleanroom Packaging Interface: 6 modular fine-chemical packages scoped with RFQ bundles & Battery-Limit Tie-Points. → *Class 2 Target*: Firm binding vendor quotes (±5%) with ATEX certificates, GA drawings & tie-point loads.
- **[GAP-06 | 74% Ready]** Aqueous NaCl/NaBO₂ Brine Treatment & Simulator Handover: Live 14-sheet Master Excel, CoolProp validation, DWSIM .dwxmz, Aspen HYSYS .hsc, ISOGEN .PCF & DXF operational. → *Class 2 Target*: Certified IFC fabrication package & ISO 9001 electronic-materials batch QC handover.

## 11. Operations SOPs
- **SOP-01 Inertization & Cold Start-Up**: Purge **V-101/V-102/R-201/CF-301..303/TK-301** with 99.999% Argon from **V-601** until **AT-201** reads <20 ppmv O₂; verify moisture <30 ppmw H₂O on **AT-404**; start -20 °C Brine Chiller **CH-501**, CW **CT-501**, and H₂ Oxidizer **V-501**; dissolve CuCl₂·2H₂O/DBEDA/nonylamine in **V-101** (45 °C, 2 h) and dry 2.0 M NaBH₄ in **V-102** (45 °C, 1 h); pre-charge **R-201** with NaBH₄ before initiating rapid **P-101** Cu(II) injection (<5 min).
- **SOP-02 Normal Steady-State Operation**: Maintain **R-201** at **40 °C** (color progression: dark purple → cloudy white → yellow-brown → dark brown), quench to **-10 °C** in **E-201/V-202**, run 1,000 RPM centrifugation & 20 kHz sonication (**CF-301/M-301/CF-302/M-302/CF-303**), and confirm pure metallic Cu(0) by inline/lab XRD before -5 °C storage in **TK-301**.
- **SOP-03 Turndown (50%) / Peak Campaign (120%)**: Maintain **P-101** rapid-addition velocity (<5 min) at 50% specialty batch size; verify **CH-501** brine capacity and **V-501** Argon dilution (<1% H₂) at 120% peak campaign.
- **SOP-04 Planned Shutdown**: Stop **P-101** first, allow complete 20-min reaction & -10 °C quench, flush **M-301/M-302** with degassed solvent, hold **TK-301** at -5 °C under positive Argon, and cool vacuum column **C-401** under Argon.
- **SOP-05 Emergency ESD (H₂ / Chiller / O₂ Ingress)**: On **TAHH-201** (>52 °C), **PAHH-201** (>4.8 bara), **AT-501** (≥25% LEL), or **AT-201** (>50 ppmv O₂), immediately trip **P-101/P-102**, maximize -20 °C brine to **R-201/E-201**, open emergency Argon purge **XV-601**, isolate **ESDV-301**, and verify **PSV-201** relief to **V-501**.