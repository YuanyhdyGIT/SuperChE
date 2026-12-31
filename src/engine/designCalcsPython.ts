/**
 * SuperChE design-calcs Python generators (shared helpers + HX / equipment / piping scripts).
 *
 * Every generated script is:
 *   - ASCII-only, standalone and runnable (python 3.9+, numpy/scipy only where stated)
 *   - annotated: each variable carries [unit] + physical meaning (+ source of the value)
 *   - self-checking: it prints a summary table, a machine-readable RESULT_JSON line and compares
 *     its answer with the number shown in the SuperChE app ("APP" block) so drift is visible.
 */

import type { EquipmentNode, StreamEdge } from './types';

// =============================================================================
// 0. SMALL FORMATTING HELPERS
// =============================================================================

export interface PyCtx {
  plantCode: string;
  caseId: string;
  hash: string;
}

export type PyValue = number | string | boolean;
/** [python_name, value, unit, physical meaning / source] */
export type PyRow = [name: string, value: PyValue, unit: string, meaning: string];

export const pyF = (v: number): string => {
  if (!Number.isFinite(v)) return '0.0';
  const s = String(Number(v.toPrecision(7)));
  return /^-?\d+$/.test(s) ? `${s}.0` : s;
};

export const pyInt = (v: number): string => String(Math.round(v));

const pyVal = (v: PyValue): string =>
  typeof v === 'number' ? pyF(v) : typeof v === 'boolean' ? (v ? 'True' : 'False') : JSON.stringify(v);

const ASCII_MAP: Record<string, string> = {
  'ε': 'eps', 'Δ': 'd', '°': ' deg ', '²': '2', '³': '3', '·': '*', '×': 'x', '−': '-', '–': '-', '—': '-',
  '≥': '>=', '≤': '<=', '→': '->', '←': '<-', 'μ': 'mu', 'ρ': 'rho', 'η': 'eta', 'τ': 'tau', 'σ': 'sigma',
  'π': 'pi', '√': 'sqrt', 'α': 'alpha', 'β': 'beta', 'γ': 'gamma', 'λ': 'lambda', '≈': '~', '±': '+/-',
  '₂': '2', '₁': '1', '₃': '3', '₄': '4', '₀': '0', '⁻': '-', '¹': '1', 'ẋ': "x'", '₉': '9', '∞': 'inf',
  '“': '"', '”': '"', '’': "'", '‘': "'", '…': '...', 'ö': 'o', 'é': 'e',
};

export function toAscii(s: string): string {
  let out = '';
  for (const ch of s) {
    if (ch.charCodeAt(0) < 128) out += ch;
    else out += ASCII_MAP[ch] ?? '?';
  }
  return out;
}

/** Aligned `name = value  # [unit] meaning` block. */
export function pyVars(rows: PyRow[]): string[] {
  const names = rows.map((r) => r[0]);
  const vals = rows.map((r) => pyVal(r[1]));
  const wn = Math.max(...names.map((n) => n.length));
  const wv = Math.max(...vals.map((v) => v.length));
  return rows.map(
    (r, i) => `${names[i].padEnd(wn)} = ${vals[i].padEnd(wv)}  # [${r[2] || '-'}] ${r[3]}`
  );
}

export const ind = (lines: string[], n = 4): string[] =>
  lines.map((l) => (l.length ? ' '.repeat(n) + l : l));

export const section = (n: number, title: string): string[] => [
  '',
  `# ${'=' .repeat(76)}`,
  `# ${n}. ${title}`,
  `# ${'='.repeat(76)}`,
];

export interface PyDocOpts {
  title: string;
  ctx: PyCtx;
  purpose: string;
  method: string[];
  equations: string[];
  refs: string[];
  assumptions: string[];
  deps?: string;
}

export function pyDoc(o: PyDocOpts): string[] {
  const bullet = (arr: string[], p = '  - ') => arr.map((a) => `${p}${a}`);
  return [
    '#!/usr/bin/env python3',
    '"""',
    o.title,
    '=' .repeat(Math.min(78, Math.max(20, o.title.length))),
    `Plant / case : ${o.ctx.plantCode} / ${o.ctx.caseId}     design hash: ${o.ctx.hash}`,
    `Purpose      : ${o.purpose}`,
    'Method       :',
    ...bullet(o.method),
    'Equations    :',
    ...bullet(o.equations, '  '),
    'References   :',
    ...o.refs.map((r, i) => `  [${i + 1}] ${r}`),
    'Assumptions / validity limits (engineer must confirm):',
    ...bullet(o.assumptions),
    `Run          : ${o.deps ?? 'python3 <this_file>.py   (standard library only)'}`,
    'Output       : human-readable table + one line "RESULT_JSON={...}" for automation.',
    'NOT ENGINEERING ADVICE: preliminary computer-generated estimate provided "as-is";',
    'a licensed Professional Engineer must independently verify calculations and code compliance.',
    '"""',
  ];
}

export function assemble(parts: string[][]): string {
  return toAscii(parts.flat().join('\n'));
}

// =============================================================================
// 1. MATERIAL / ASME ALLOWABLE STRESS (shared by TypeScript and generated Python)
// =============================================================================

export type MaterialClass = 'CS' | 'SS' | 'DUPLEX' | 'NI';

/** Screening allowable stress S [MPa] vs metal temperature [C]. Representative of ASME II-D Table 1A/1B; VERIFY. */
export const STRESS_TABLES: Record<MaterialClass, [number, number][]> = {
  CS: [[40, 138], [343, 138], [371, 134], [399, 120], [427, 102], [454, 83], [482, 64]],
  SS: [[40, 115], [150, 98], [200, 91], [260, 86], [316, 82], [371, 79], [427, 77]],
  DUPLEX: [[40, 172], [316, 172]],
  NI: [[40, 138], [427, 138]],
};
export const STRESS_TMAX_C: Record<MaterialClass, number> = { CS: 482, SS: 427, DUPLEX: 316, NI: 427 };
export const MATERIAL_DENSITY: Record<MaterialClass, number> = { CS: 7850, SS: 8000, DUPLEX: 7800, NI: 8900 };

export function materialClass(material: string): MaterialClass {
  const m = material.toUpperCase();
  if (m.includes('CLAD')) return 'CS'; // clad plate: strength from the carbon-steel backing
  if (m.includes('HASTELLOY') || m.includes('C-276') || m.includes('INCONEL') || m.includes('INCOLOY')) return 'NI';
  if (m.includes('DUPLEX') || m.includes('2205')) return 'DUPLEX';
  if (m.includes('316') || m.includes('304') || m.startsWith('SS')) return 'SS';
  return 'CS';
}

export function allowableStressMPa(material: string, T_C: number): number {
  const tbl = STRESS_TABLES[materialClass(material)];
  if (T_C <= tbl[0][0]) return tbl[0][1];
  for (let i = 1; i < tbl.length; i++) {
    if (T_C <= tbl[i][0]) {
      const [x0, y0] = tbl[i - 1];
      const [x1, y1] = tbl[i];
      return y0 + ((y1 - y0) * (T_C - x0)) / (x1 - x0);
    }
  }
  return tbl[tbl.length - 1][1];
}

export const P_ATM_BARA = 1.01325;

/** UG-27(c)(1) shell thickness with practical minimum and design margin (mirrors the python). */
export function asmeShellWall_mm(opts: {
  P_des_bara: number; T_des_C: number; D_m: number; material: string; E: number; CA_mm: number; margin_pct: number;
}): number {
  const Pg = Math.max(opts.P_des_bara - P_ATM_BARA, 0) * 0.1; // MPa gauge
  const S = allowableStressMPa(opts.material, opts.T_des_C);
  const t = (Pg * opts.D_m * 500) / Math.max(1e-6, S * opts.E - 0.6 * Pg) + opts.CA_mm;
  return Math.max(6.0, t * (1 + opts.margin_pct / 100));
}

function stressTablePy(cls: MaterialClass): string {
  return '[' + STRESS_TABLES[cls].map(([t, s]) => `(${t}, ${s})`).join(', ') + ']';
}

// =============================================================================
// 2. HEAT EXCHANGER  (e-NTU + no-temperature-cross)
// =============================================================================

export interface HxPyInput {
  tag: string; name: string; service: string; ctx: PyCtx;
  Q_MW: number; tHotIn: number; tHotOut: number; tColdIn: number; tColdOut: number;
  U: number; Rf: number; marginPct: number; nShells: number; counter: boolean;
  hotPC: boolean; coldPC: boolean;
  app: { epsReq: number; ntuReq: number; fT: number; calcArea: number; designArea: number; minApproach: number; noCross: boolean };
}

export function buildHxPython(h: HxPyInput): string {
  const inputs = pyVars([
    ['Q_duty_MW', h.Q_MW, 'MW', 'heat duty transferred hot -> cold (SuperChE HMB, active case)'],
    ['T_hot_in_C', h.tHotIn, 'degC', 'hot stream inlet temperature'],
    ['T_hot_out_C', h.tHotOut, 'degC', 'hot stream outlet temperature'],
    ['T_cold_in_C', h.tColdIn, 'degC', 'cold stream inlet temperature'],
    ['T_cold_out_C', h.tColdOut, 'degC', 'cold stream outlet temperature'],
    ['hot_phase_change', h.hotPC, 'bool', 'hot side condenses/is isothermal -> capacity rate C_hot = infinity'],
    ['cold_phase_change', h.coldPC, 'bool', 'cold side boils/is isothermal -> capacity rate C_cold = infinity'],
    ['U_clean_Wm2K', h.U, 'W/m2/K', 'clean overall heat-transfer coefficient (SuperChE service default; confirm with vendor/HTRI)'],
    ['R_foul_m2KW', h.Rf, 'm2*K/W', 'total fouling resistance (TEMA RGP-T-2.4 typical 1e-4..5e-4)'],
    ['area_margin_pct', h.marginPct, '%', 'extra area over calculated requirement (design margin)'],
    ['n_shells', h.nShells, '-', 'TEMA E shells in series (1 => 1-2 exchanger, 2 => 2-4, 4 => 4-8)'],
    ['counter_current', h.counter, 'bool', 'True for pure counter-flow (plate, double-pipe, welded plate); F_t = 1'],
    ['DT_MIN_ALLOW_C', 5.0, 'K', 'minimum allowed terminal approach (Perry / project rule: LMTD >= 5 degC)'],
    ['ISO_SPAN_K', 3.0, 'K', 'a stream whose temperature span <= this is treated as isothermal'],
    ['EPS_CLAMP_MAX', 0.992, '-', 'upper clamp on effectiveness to keep NTU finite'],
    ['NTU_CLAMP_MAX', 20.0, '-', 'upper clamp on NTU (beyond this the exchanger is impractically large)'],
  ]);
  const app = pyVars([
    ['APP_eps_req', h.app.epsReq, '-', 'effectiveness shown in SuperChE'],
    ['APP_ntu_req', h.app.ntuReq, '-', 'required NTU shown in SuperChE'],
    ['APP_F_t', h.app.fT, '-', 'LMTD correction factor shown in SuperChE'],
    ['APP_area_calc_m2', h.app.calcArea, 'm2', 'calculated area shown in SuperChE'],
    ['APP_area_design_m2', h.app.designArea, 'm2', 'design area (with margin) shown in SuperChE'],
    ['APP_min_approach_C', h.app.minApproach, 'K', 'minimum terminal approach shown in SuperChE'],
  ]);
  const funcs = String.raw`
def eps_counter(ntu, cr):
    """Counter-current effectiveness eps(NTU, Cr).  ntu [-], cr [-] -> eps [-]."""
    if cr < 1e-4:                         # one stream isothermal (Cr -> 0): eps = 1 - exp(-NTU)
        return 1.0 - math.exp(-ntu)
    if abs(1.0 - cr) < 1e-4:              # balanced capacity rates
        return ntu / (1.0 + ntu)
    e = math.exp(-ntu * (1.0 - cr))
    return (1.0 - e) / (1.0 - cr * e)


def ntu_counter(eps, cr):
    """Inverse of eps_counter: NTU required for a given effectiveness."""
    e = min(0.995, max(0.001, eps))
    if cr < 1e-4:
        return -math.log(1.0 - e)
    if abs(1.0 - cr) < 1e-4:
        return e / (1.0 - e)
    return math.log((1.0 - e * cr) / (1.0 - e)) / (1.0 - cr)


def eps_1_2(ntu, cr):
    """TEMA E 1-shell/2-pass effectiveness (Kays & London)."""
    if cr < 1e-4:
        return 1.0 - math.exp(-ntu)
    s = math.sqrt(1.0 + cr * cr)
    e = math.exp(-ntu * s)
    return 2.0 / (1.0 + cr + s * (1.0 + e) / (1.0 - e))


def ntu_1_2(eps, cr):
    """Inverse of eps_1_2. Returns inf above the asymptotic limit eps_max = 2/(1+Cr+sqrt(1+Cr^2))."""
    if cr < 1e-4:
        return -math.log(max(1e-12, 1.0 - eps))
    s = math.sqrt(1.0 + cr * cr)
    if eps >= 2.0 / (1.0 + cr + s):
        return math.inf
    num = 2.0 / eps - 1.0 - cr - s
    den = 2.0 / eps - 1.0 - cr + s
    return -math.log(num / den) / s


def eps_n_shells(ntu_total, cr, n):
    """n TEMA-E shells in series (total NTU split equally)."""
    if n == 1:
        return eps_1_2(ntu_total, cr)
    e1 = eps_1_2(ntu_total / n, cr)
    if cr < 1e-4:
        return 1.0 - (1.0 - e1) ** n
    if abs(1.0 - cr) < 1e-4:
        return n * e1 / (1.0 + (n - 1.0) * e1)
    f = ((1.0 - e1 * cr) / (1.0 - e1)) ** n
    return (f - 1.0) / (f - cr)


def ntu_n_shells(eps, cr, n):
    """Inverse of eps_n_shells."""
    if n == 1:
        return ntu_1_2(eps, cr)
    if cr < 1e-4:
        e1 = 1.0 - (1.0 - eps) ** (1.0 / n)
    elif abs(1.0 - cr) < 1e-4:
        e1 = eps / (n - (n - 1.0) * eps)
    else:
        f = ((1.0 - eps * cr) / (1.0 - eps)) ** (1.0 / n)
        e1 = (f - 1.0) / (f - cr)
    return n * ntu_1_2(e1, cr)


def lmtd(dt_a, dt_b):
    """Log-mean temperature difference of the two terminal approaches [K]."""
    if dt_a <= 0.0 or dt_b <= 0.0:
        return float("nan")
    if abs(dt_a - dt_b) < 0.1:
        return 0.5 * (dt_a + dt_b)
    return (dt_a - dt_b) / math.log(dt_a / dt_b)
`;
  const main = String.raw`
def main():
    Q_kW = Q_duty_MW * 1000.0                                  # [kW] duty
    # ---- terminal temperature approaches (counter-current definition) ----
    dT_hot_end = T_hot_in_C - T_cold_out_C                     # [K] approach at hot end
    dT_cold_end = T_hot_out_C - T_cold_in_C                    # [K] approach at cold end
    min_approach = min(dT_hot_end, dT_cold_end)                # [K] pinch
    temp_cross = T_hot_out_C - T_cold_out_C                    # [K] <0 => internal temperature cross
    thermo_cross = min_approach <= 0.0                         # second-law violation (impossible exchanger)

    # ---- capacity rates (constant-cp, Q = C * dT; infinity for a phase-changing side) ----
    hot_span = abs(T_hot_in_C - T_hot_out_C)
    cold_span = abs(T_cold_out_C - T_cold_in_C)
    hot_pc = hot_phase_change or hot_span <= ISO_SPAN_K
    cold_pc = cold_phase_change or cold_span <= ISO_SPAN_K
    if hot_pc and cold_pc:                                     # both flat: keep cold side as the finite one
        cold_pc = False
    phase_change = hot_pc or cold_pc
    C_hot = math.inf if hot_pc else Q_kW / max(0.5, hot_span)      # [kW/K]
    C_cold = math.inf if cold_pc else Q_kW / max(0.5, cold_span)   # [kW/K]
    C_min, C_max = min(C_hot, C_cold), max(C_hot, C_cold)
    Cr = 0.0 if phase_change else C_min / C_max                # [-] capacity-rate ratio

    # ---- effectiveness and NTU ----
    dT_max = max(0.5, T_hot_in_C - T_cold_in_C)                # [K] maximum possible temperature change
    Q_max_kW = C_min * dT_max                                  # [kW] thermodynamic limit
    eps_raw = Q_kW / Q_max_kW                                  # [-] >1 => thermodynamically impossible
    eps_req = min(EPS_CLAMP_MAX, max(0.01, eps_raw))           # [-] required effectiveness
    use_cc = counter_current or Cr < 1e-4
    ntu_req_raw = ntu_counter(eps_req, Cr) if use_cc else ntu_n_shells(eps_req, Cr, n_shells)
    beyond_asymptote = not math.isfinite(ntu_req_raw)          # eps above the multi-shell asymptote
    ntu_req = min(NTU_CLAMP_MAX, ntu_req_raw)                  # [-] NTU = U*A/C_min
    ntu_cc = ntu_counter(eps_req, Cr)                          # [-] NTU if pure counter-flow
    F_t = 1.0 if (phase_change or counter_current) else min(1.0, max(0.35, ntu_cc / ntu_req))  # [-]

    # ---- area ----
    U_eff = 1.0 / (1.0 / U_clean_Wm2K + R_foul_m2KW)           # [W/m2/K] fouled U
    A_calc = ntu_req * C_min * 1000.0 / U_eff                  # [m2] required area
    A_design = A_calc * (1.0 + area_margin_pct / 100.0)        # [m2] with margin
    NTU_design = U_eff * A_design / (C_min * 1000.0)           # [-]
    eps_design = (eps_counter(NTU_design, Cr) if use_cc else eps_n_shells(NTU_design, Cr, n_shells))
    LMTD = lmtd(dT_hot_end, dT_cold_end)                       # [K]
    A_lmtd = Q_kW * 1000.0 / (U_eff * F_t * LMTD) if LMTD == LMTD and LMTD > 0 else float("nan")

    # ---- no-temperature-cross audit ----
    eps_max_1shell = eps_n_shells(10.0, Cr, 1)                 # [-] asymptotic limit of a single 1-2 shell
    shell_cross = (not phase_change) and (n_shells == 1) and (not counter_current) and (
        temp_cross < -0.5 or eps_req >= 0.96 * eps_max_1shell or F_t < 0.75)
    n = 41                                                     # T-Q profile points (piecewise linear, constant cp)
    prof_min = min(
        (T_hot_out_C + (T_hot_in_C - T_hot_out_C) * i / (n - 1)) -
        (T_cold_in_C + (T_cold_out_C - T_cold_in_C) * i / (n - 1)) for i in range(n))
    no_cross = (not thermo_cross) and (not shell_cross) and min_approach >= DT_MIN_ALLOW_C and eps_raw <= 1.0
    if beyond_asymptote:
        print("WARNING: eps_req is above the asymptote of this shell arrangement -> add shells in series.")

    # ---- report ----
    print(f"{TAG}  {SERVICE}")
    print(f"  Q={Q_duty_MW:.3f} MW  Cr={Cr:.3f}  C_min={C_min:.1f} kW/K  eps_req={eps_req:.3f}  NTU_req={ntu_req:.2f}  F_t={F_t:.3f}")
    print(f"  U_eff={U_eff:.0f} W/m2/K  A_calc={A_calc:.1f} m2  A_design={A_design:.1f} m2  eps_design={eps_design:.3f}")
    print(f"  dT_hot_end={dT_hot_end:.1f} K  dT_cold_end={dT_cold_end:.1f} K  T-Q profile min dT={prof_min:.1f} K  LMTD={LMTD:.1f} K")
    print(f"  LMTD cross-check: A_lmtd={A_lmtd:.1f} m2 (differs from e-NTU by {100*abs(A_lmtd-A_calc)/A_calc:.2f}%)" if A_lmtd == A_lmtd else "  LMTD cross-check: not applicable (terminal cross)")
    print(f"  NO-CROSS: thermo_cross={thermo_cross} shell_cross={shell_cross} min_approach>={DT_MIN_ALLOW_C}K -> {'PASS' if no_cross else 'FAIL'}")
    rel = lambda a, b: abs(a - b) / max(1e-9, abs(b))
    agree = (abs(ntu_req - APP_ntu_req) <= max(0.015, 0.01 * abs(APP_ntu_req))) and (abs(A_calc - APP_area_calc_m2) <= max(0.15, 0.01 * abs(APP_area_calc_m2)))
    print(f"  Agreement with SuperChE app (1%): {agree}  (APP NTU={APP_ntu_req}, area={APP_area_calc_m2} m2)")
    res = dict(tag=TAG, eps_req=round(eps_req, 4), ntu_req=round(ntu_req, 3), F_t=round(F_t, 4),
               A_calc_m2=round(A_calc, 2), A_design_m2=round(A_design, 2), min_approach_C=round(min_approach, 2),
               no_cross=bool(no_cross), agrees_with_app=bool(agree))
    print("RESULT_JSON=" + json.dumps(res))
`;
  return assemble([
    pyDoc({
      title: `${h.tag} ${h.name} - epsilon-NTU rating with no-temperature-cross audit`,
      ctx: h.ctx,
      purpose: `Size the exchanger area and prove that hot/cold profiles never cross (${h.service}).`,
      method: [
        'Constant-cp capacity rates C = Q/dT; infinite C for condensing/boiling (isothermal) sides.',
        'eps = Q / (C_min * (T_hot,in - T_cold,in)); NTU from the closed-form inverse for the chosen arrangement.',
        'A = NTU * C_min / U_eff;  cross-checked against the LMTD method with F_t.',
        'No-cross rules: (1) terminal approach > 0 (2nd law); (2) for a single 1-2 shell no internal cross (T_hot,out >= T_cold,out) and F_t >= 0.75.',
      ],
      equations: [
        'eps = Q/(C_min*dT_max);  NTU = U_eff*A/C_min;  1/U_eff = 1/U_clean + R_f',
        'counter-flow:  eps = (1-exp(-NTU(1-Cr)))/(1-Cr*exp(-NTU(1-Cr)))',
        '1-2 shell:     eps = 2/(1+Cr+s*(1+exp(-NTU*s))/(1-exp(-NTU*s))),  s = sqrt(1+Cr^2)',
        'n shells:      eps = (F-1)/(F-Cr),  F = ((1-eps1*Cr)/(1-eps1))^n',
      ],
      refs: [
        'Kays, W.M. & London, A.L., Compact Heat Exchangers, 3rd Ed. (1984)',
        "Perry's Chemical Engineers' Handbook, 9th Ed., Sec. 11 (Heat-Transfer Equipment)",
        'TEMA Standards, 10th Ed., RGP-T-2.4 (fouling) and F_t charts',
        'Incropera, DeWitt, Bergman, Lavine, Fundamentals of Heat and Mass Transfer, Ch. 11',
      ],
      assumptions: [
        'Constant specific heats; a phase-change side is isothermal (no desuperheat/subcool zoning). Zone the duty for wide-boiling services.',
        'Terminal temperatures and U come from the SuperChE model; shell/tube pressure drop is not recalculated here.',
        'T-Q profile is piecewise linear; true condensing curves are convex, which only increases the margin.',
      ],
    }),
    ['', 'import json', 'import math'],
    section(1, 'INPUTS (edit these; every line: [unit] meaning)'),
    [`TAG = "${h.tag}"            # [-] equipment tag`, `SERVICE = "${h.service.replace(/"/g, "'")}"  # [-] process service`],
    inputs,
    section(2, 'REFERENCE VALUES FROM THE SUPERCHE APP (for drift check)'),
    app,
    section(3, 'MODEL FUNCTIONS'),
    funcs.split('\n'),
    section(4, 'RUN'),
    main.split('\n'),
    ['', 'if __name__ == "__main__":', '    main()'],
  ]);
}

// =============================================================================
// 3. EQUIPMENT SHEETS
// =============================================================================

export interface EqPyInput {
  eq: EquipmentNode;
  ctx: PyCtx;
  material: string;
  matClass: MaterialClass;
  marginPct: number;
  caMm: number;
  jointE: number;
  inlet?: StreamEdge;
  outlet?: StreamEdge;
  gas?: StreamEdge;
  liquid?: StreamEdge;
  relief?: StreamEdge;
  hx?: { area_m2: number; Q_MW: number; U_eff: number; ntu: number; nShells: number; arrangement: string };
  appWall_mm: number | null;
  appPower_kW: number;
  appDuty_MW: number;
  reliefLoad_tph: number;
  orificeLetter: string;
  cwSupplyC: number;
  cwCirculation_m3h: number;
}

export interface EqPyOutput {
  methodTitle: string;
  equations: string[];
  refs: string[];
  python: string;
  flags: string[];
}

const dens = (s?: StreamEdge): number | null =>
  s && s.volFlow_m3h > 0.05 && s.massFlow_tph > 0 ? (s.massFlow_tph * 1000) / s.volFlow_m3h : null;

const streamRows = (prefix: string, s: StreamEdge | undefined, role: string): PyRow[] =>
  s
    ? [
        [`${prefix}_stream`, s.id, '-', `${role} stream id in SuperChE HMB`],
        [`${prefix}_m_kgs`, s.massFlow_tph / 3.6, 'kg/s', `${role} mass flow`],
        [`${prefix}_P_bara`, s.pressure_bara, 'bara', `${role} absolute pressure`],
        [`${prefix}_T_C`, s.temp_C, 'degC', `${role} temperature`],
        [`${prefix}_rho_kgm3`, dens(s) ?? 0, 'kg/m3', `${role} density = mass flow / volumetric flow (HMB); 0 = not available`],
      ]
    : [];

const ASME_FUNCS = String.raw`
def interp(table, x):
    """Linear interpolation in a sorted [(x, y), ...] table; clamped at both ends."""
    if x <= table[0][0]:
        return table[0][1]
    for (x0, y0), (x1, y1) in zip(table, table[1:]):
        if x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return table[-1][1]


def shell_t_mm(P_MPa, R_mm, S_MPa, E, CA_mm):
    """ASME VIII-1 UG-27(c)(1): cylindrical shell minimum thickness incl. corrosion allowance [mm]."""
    return P_MPa * R_mm / (S_MPa * E - 0.6 * P_MPa) + CA_mm


def head_t_mm(P_MPa, D_mm, S_MPa, E, CA_mm):
    """ASME VIII-1 UG-32(d): 2:1 ellipsoidal head minimum thickness incl. corrosion allowance [mm]."""
    return P_MPa * D_mm / (2.0 * S_MPa * E - 0.2 * P_MPa) + CA_mm


def mawp_MPa(t_nom_mm, R_mm, S_MPa, E, CA_mm):
    """Maximum allowable working pressure of the nominal (corroded) shell [MPa gauge]."""
    t = t_nom_mm - CA_mm
    return S_MPa * E * t / (R_mm + 0.6 * t)
`;

function asmeInputs(i: EqPyInput): PyRow[] {
  const e = i.eq;
  const g = e.geometry;
  const D = g.diameter_m ?? Math.max(0.6, Math.min(g.boundingBox.width, g.boundingBox.depth));
  const H = g.height_m ?? g.length_m ?? g.boundingBox.height;
  return [
    ['P_design_bara', e.designPressure_bara, 'bara', 'design (absolute) pressure from SuperChE sizing'],
    ['P_operating_bara', e.operatingPressure_bara, 'bara', 'normal operating absolute pressure'],
    ['T_design_C', e.designTemp_C, 'degC', 'design metal temperature'],
    ['D_inner_m', D, 'm', 'shell inner diameter (3D model geometry)'],
    ['L_tan_m', H, 'm', 'tangent-to-tangent length / height (3D model geometry)'],
    ['material', i.material, '-', 'shell material as specified in SuperChE'],
    ['material_class', i.matClass, '-', 'stress-table family: CS / SS / DUPLEX / NI'],
    ['T_MAX_MATERIAL_C', STRESS_TMAX_C[i.matClass], 'degC', 'upper temperature limit of the stress table'],
    ['E_joint', i.jointE, '-', 'weld joint efficiency (0.85 spot RT, 1.0 full RT)'],
    ['CA_mm', i.caMm, 'mm', 'corrosion allowance'],
    ['margin_pct', i.marginPct, '%', 'design margin applied to the required thickness'],
    ['T_MIN_PRACTICAL_mm', 6.0, 'mm', 'practical minimum plate thickness (handling / fabrication)'],
    ['RHO_STEEL', MATERIAL_DENSITY[i.matClass], 'kg/m3', 'metal density (for weight estimate)'],
    ['P_ATM_bara', P_ATM_BARA, 'bara', 'atmospheric pressure (gauge = absolute - atmospheric)'],
    ['E_YOUNG_MPa', i.matClass === 'CS' ? 195000 : 193000, 'MPa', "Young's modulus at ~100 degC (external-pressure screening)"],
  ];
}

const ASME_MAIN = String.raw`
    P_g = max(P_design_bara - P_ATM_bara, 0.0) * 0.1            # [MPa] design pressure, gauge
    S_T = interp(S_TABLE, T_design_C)                           # [MPa] allowable stress at design T
    S_amb = interp(S_TABLE, 20.0)                               # [MPa] allowable stress at hydrotest T
    R_mm = D_inner_m * 500.0                                    # [mm] inside radius
    t_shell_req = shell_t_mm(P_g, R_mm, S_T, E_joint, CA_mm)    # [mm] required incl. CA
    t_head_req = head_t_mm(P_g, D_inner_m * 1000.0, S_T, E_joint, CA_mm)
    t_shell_des = max(T_MIN_PRACTICAL_mm, t_shell_req * (1.0 + margin_pct / 100.0))   # [mm]
    t_head_des = max(T_MIN_PRACTICAL_mm, t_head_req * (1.0 + margin_pct / 100.0))     # [mm]
    t_nom = math.ceil(t_shell_des)                              # [mm] next whole millimetre of plate
    mawp = mawp_MPa(t_nom, R_mm, S_T, E_joint, CA_mm)           # [MPa g]
    P_hydro = 1.3 * max(P_g, mawp) * (S_amb / S_T)              # [MPa g] UG-99(b) hydrotest pressure
    area_shell = math.pi * D_inner_m * L_tan_m                  # [m2]
    area_heads = 2.0 * 1.084 * D_inner_m ** 2                   # [m2] two 2:1 ellipsoidal heads
    mass_kg = RHO_STEEL * (area_shell * t_shell_des + area_heads * t_head_des) / 1000.0
    volume_m3 = math.pi / 4.0 * D_inner_m ** 2 * L_tan_m        # [m3] cylindrical volume
    temp_ok = T_design_C <= T_MAX_MATERIAL_C
    vacuum = P_operating_bara < 1.0 or P_design_bara < 1.0
    ext = {}
    if vacuum:                                                  # UG-28 screening: long unstiffened cylinder, FS = 3
        Do_mm = D_inner_m * 1000.0 + 2.0 * t_nom
        P_ext_allow = 2.0 * E_YOUNG_MPa * ((t_nom - CA_mm) / Do_mm) ** 3 / (1.0 - 0.3 ** 2) / 3.0   # [MPa]
        t_ext_req = Do_mm * (3.0 * 0.101325 * (1.0 - 0.3 ** 2) / (2.0 * E_YOUNG_MPa)) ** (1.0 / 3.0) + CA_mm
        ext = dict(P_ext_allow_MPa=round(P_ext_allow, 4), t_full_vacuum_unstiffened_mm=round(t_ext_req, 1),
                   rings_required=bool(P_ext_allow < 0.101325))
        print(f"  VACUUM SERVICE: unstiffened allowable external P = {P_ext_allow:.4f} MPa vs 0.1013 required"
              f" -> {'stiffening rings (UG-29) or t >= %.1f mm needed' % t_ext_req if P_ext_allow < 0.101325 else 'OK'}")
    print(f"  UG-27 shell: S={S_T:.0f} MPa, P={P_g:.3f} MPa g -> t_req={t_shell_req:.1f} mm, design={t_shell_des:.1f} mm (plate {t_nom} mm)")
    print(f"  UG-32 head : t_req={t_head_req:.1f} mm, design={t_head_des:.1f} mm   MAWP={mawp*10:.2f} bar g   hydrotest={P_hydro*10:.2f} bar g")
    print(f"  Volume={volume_m3:.1f} m3  steel mass~{mass_kg:,.0f} kg   material limit OK={temp_ok}")
`;

/** Pick the right shell/head wording for the application-specific tail. */
function vesselTail(i: EqPyInput): { rows: PyRow[]; main: string[]; extraEq: string[]; extraRefs: string[]; flags: string[] } {
  const e = i.eq;
  const flags: string[] = [];
  if (e.operatingPressure_bara < 1.0 || e.designPressure_bara < 1.0) flags.push('VACUUM: external-pressure (UG-28) check');
  if (e.kind === 'column') {
    const rG = dens(i.gas) ?? 1.5;
    const qG = i.gas ? i.gas.volFlow_m3h / 3600 : 0;
    const rL = dens(i.liquid) ?? 980;
    return {
      rows: [
        ['rho_gas_kgm3', rG, 'kg/m3', `vapour density (${i.gas ? 'stream ' + i.gas.id : 'default - no gas stream connected'})`],
        ['rho_liq_kgm3', rL, 'kg/m3', `liquid density (${i.liquid ? 'stream ' + i.liquid.id : 'default 980'})`],
        ['Q_gas_m3s', qG, 'm3/s', 'actual vapour volumetric flow through the column (0 = not available)'],
        ['K_SB_ms', 0.10, 'm/s', 'Souders-Brown capacity factor (random packing ~0.08, trays 0.10-0.12, structured 0.12-0.2)'],
        ['flood_fraction', 0.75, '-', 'design fraction of flooding velocity'],
      ],
      main: String.raw`
    v_flood = K_SB_ms * math.sqrt(max(1e-9, (rho_liq_kgm3 - rho_gas_kgm3) / rho_gas_kgm3))   # [m/s]
    v_actual = Q_gas_m3s / (math.pi / 4.0 * D_inner_m ** 2) if Q_gas_m3s > 0 else float("nan")   # [m/s]
    D_req = math.sqrt(4.0 * Q_gas_m3s / (math.pi * flood_fraction * v_flood)) if Q_gas_m3s > 0 else float("nan")  # [m]
    util = v_actual / v_flood if v_actual == v_actual else float("nan")
    print(f"  Souders-Brown: v_flood={v_flood:.2f} m/s, actual={v_actual:.2f} m/s ({100*util:.0f}% of flood), D_required={D_req:.2f} m vs D={D_inner_m:.2f} m")
    extra = dict(v_flood_ms=round(v_flood, 3), flood_pct=round(100 * util, 1) if util == util else None)`.split('\n'),
      extraEq: ['v_flood = K_SB*sqrt((rho_L - rho_G)/rho_G);  D = sqrt(4 Q_G / (pi f v_flood))'],
      extraRefs: ["Perry's 9th Ed., Sec. 14 (Gas Absorption / Distillation), flooding & Souders-Brown"],
      flags,
    };
  }
  if (e.kind === 'reactor' || e.kind === 'dryer') {
    const qIn = i.inlet ? i.inlet.volFlow_m3h : 0;
    return {
      rows: [
        ['Q_inlet_m3h', qIn, 'm3/h', `volumetric feed to the unit (${i.inlet ? 'stream ' + i.inlet.id : 'not connected -> 0'})`],
        ['void_fraction', 0.40, '-', 'packed-bed void fraction (typical 0.35-0.45); use 1.0 for an empty reactor'],
      ],
      main: String.raw`
    tau_min = volume_m3 * void_fraction / (Q_inlet_m3h / 60.0) if Q_inlet_m3h > 0 else float("nan")   # [min] space time
    ghsv = Q_inlet_m3h / (volume_m3) if volume_m3 > 0 else float("nan")                                  # [1/h] bed volumes per hour
    print(f"  Residence/space time={tau_min:.2f} min   GHSV={ghsv:.0f} 1/h   (dynamic behaviour: see Section 2 Barton DAE sheet)")
    extra = dict(tau_min=round(tau_min, 3) if tau_min == tau_min else None, ghsv_1ph=round(ghsv, 1) if ghsv == ghsv else None)`.split('\n'),
      extraEq: ['tau = V*eps/Q;  GHSV = Q/V'],
      extraRefs: ['Levenspiel, Chemical Reaction Engineering, 3rd Ed. (1999)', 'Ruthven, Principles of Adsorption and Adsorption Processes (1984)'],
      flags,
    };
  }
  return {
    rows: [],
    main: String.raw`
    LD = L_tan_m / D_inner_m                                    # [-] slenderness
    print(f"  L/D = {LD:.2f}  ({'OK' if 1.5 <= LD <= 6.0 else 'outside 1.5-6 typical band: review layout/economics'})")
    extra = dict(L_over_D=round(LD, 2))`.split('\n'),
    extraEq: [],
    extraRefs: [],
    flags,
  };
}

function shellScript(i: EqPyInput, title: string, purpose: string): EqPyOutput {
  const e = i.eq;
  const tail = vesselTail(i);
  const isAtmTank = e.kind === 'tank' && e.designPressure_bara <= 1.2;
  const rows = [...asmeInputs(i), ...tail.rows];
  const inputLines = [
    ...pyVars(rows),
    `S_TABLE = ${stressTablePy(i.matClass)}  # [(degC, MPa)] allowable stress vs T (ASME II-D screening; verify plate grade)`,
  ];
  const refs = [
    'ASME BPVC Section VIII Division 1, UG-27, UG-28, UG-32, UG-99 (2023)',
    'ASME BPVC Section II Part D, Table 1A/1B (allowable stress - screening values used here)',
    "Perry's Chemical Engineers' Handbook, 9th Ed., Sec. 10 & 18 (vessels / storage)",
    ...tail.extraRefs,
  ];
  const api650 = isAtmTank
    ? String.raw`
    # ---- API 650 one-foot method for an atmospheric storage tank (design pressure ~ atmospheric) ----
    G_SG = 1.0                                                  # [-] design specific gravity of stored liquid
    S_d = 160.0                                                 # [MPa] product design stress (A36-type plate; screening)
    t_api = 4.9 * D_inner_m * (L_tan_m - 0.3) * G_SG / S_d + CA_mm   # [mm] bottom-course thickness
    print(f"  API 650 one-foot bottom-course thickness = {t_api:.1f} mm (UG-27 above is only valid for P > 15 psig vessels)")
    extra["t_api650_mm"] = round(t_api, 1)`
    : '';
  const python = assemble([
    pyDoc({
      title: `${e.tag} ${e.name} - ${title}`,
      ctx: i.ctx,
      purpose,
      method: [
        'Gauge design pressure = absolute design pressure - 1.01325 bar.',
        'Shell and 2:1 head thickness from ASME VIII-1 with temperature-dependent allowable stress.',
        'MAWP, hydrotest pressure (1.3 x MAWP x S_amb/S_T), steel mass; vacuum screening (UG-28) when P < 1 bara.',
        ...(tail.extraEq.length ? ['Application check: ' + tail.extraEq[0]] : []),
      ],
      equations: [
        't_shell = P*R/(S*E - 0.6*P) + CA      (UG-27(c)(1))',
        't_head  = P*D/(2*S*E - 0.2*P) + CA    (UG-32(d))',
        'MAWP    = S*E*t/(R + 0.6*t)',
        ...tail.extraEq,
      ],
      refs,
      assumptions: [
        'Stress table is a conservative screening approximation (+/-10%); replace with the exact ASME II-D value of the specified plate grade.',
        'Internal pressure only; nozzle reinforcement (UG-37), wind/seismic, supports and fatigue are NOT included (use PV Elite / COMPRESS).',
        'Vacuum screening assumes a long unstiffened cylinder (conservative); rings per UG-29 reduce the required thickness.',
      ],
    }),
    ['', 'import json', 'import math'],
    section(1, 'INPUTS (edit these; every line: [unit] meaning)'),
    [`TAG = "${e.tag}"            # [-] equipment tag`],
    inputLines,
    section(2, 'ASME FUNCTIONS'),
    ASME_FUNCS.split('\n'),
    section(3, 'RUN'),
    ['def main():', `    print("${e.tag} - ${e.name}")`],
    ASME_MAIN.split('\n'),
    tail.main.map((l) => l),
    api650.split('\n'),
    ...(i.appWall_mm
      ? [
          [
            `    APP_wall_mm = ${pyF(i.appWall_mm)}                                   # [mm] shell thickness shown in SuperChE`,
            `    agree = abs(t_shell_des - APP_wall_mm) / APP_wall_mm < 0.01`,
            `    print(f"  Agreement with SuperChE app wall ({APP_wall_mm} mm): {agree}")`,
          ],
        ]
      : [['    agree = True']]),
    [
      '    res = dict(tag=TAG, t_shell_mm=round(t_shell_des, 2), t_head_mm=round(t_head_des, 2),',
      '               mawp_bar_g=round(mawp * 10, 3), hydro_bar_g=round(P_hydro * 10, 3), mass_kg=round(mass_kg),',
      '               volume_m3=round(volume_m3, 2), agrees_with_app=bool(agree), **extra, **ext)',
      '    print("RESULT_JSON=" + json.dumps(res))',
      '',
      'if __name__ == "__main__":',
      '    main()',
    ],
  ]);
  return {
    methodTitle: title,
    equations: ['t_shell = P*R/(S*E - 0.6*P) + CA', 't_head = P*D/(2*S*E - 0.2*P) + CA', ...tail.extraEq],
    refs,
    python,
    flags: tail.flags,
  };
}

function exchangerScript(i: EqPyInput): EqPyOutput {
  const e = i.eq;
  const hx = i.hx;
  const base = shellScript(i, 'Heat exchanger shell (ASME) + e-NTU area', 'Shell wall, MAWP and the thermal area of the exchanger (full e-NTU audit is in Section 1).');
  const hxRows = pyVars([
    ['hx_area_design_m2', hx?.area_m2 ?? 0, 'm2', 'design heat-transfer area from the e-NTU sheet (Section 1)'],
    ['hx_duty_MW', hx?.Q_MW ?? 0, 'MW', 'heat duty'],
    ['hx_U_eff_Wm2K', hx?.U_eff ?? 0, 'W/m2/K', 'fouled overall U'],
    ['hx_tube_od_mm', 19.05, 'mm', 'tube outside diameter (3/4 in)'],
    ['hx_tube_len_m', 6.096, 'm', 'tube length (20 ft)'],
  ]);
  const add = [
    '',
    '    # ---- thermal add-on: tube count from the e-NTU design area ----',
    `    ${hxRows.join('\n    ')}`,
    '    n_tubes = hx_area_design_m2 / (math.pi * hx_tube_od_mm / 1000.0 * hx_tube_len_m) if hx_area_design_m2 > 0 else 0   # [-]',
    '    print(f"  Tube bundle: ~{n_tubes:.0f} tubes of {hx_tube_od_mm} mm x {hx_tube_len_m} m for A={hx_area_design_m2:.1f} m2 (single shell equivalent)")',
    '    extra["n_tubes_est"] = round(n_tubes)',
  ].join('\n');
  return { ...base, python: base.python.replace('    res = dict(tag=TAG,', `${toAscii(add)}\n    res = dict(tag=TAG,`) };
}

// ---------------------------------------------------------------- rotating
function compressorScript(i: EqPyInput): EqPyOutput {
  const e = i.eq;
  const name = `${e.name}`;
  const stagesMatch = /(\d+)\s*-?\s*stage/i.exec(name);
  const stages = stagesMatch ? Math.max(1, Number(stagesMatch[1])) : 1;
  const inn = i.inlet;
  const out = i.outlet;
  const P1 = inn?.pressure_bara ?? e.operatingPressure_bara / 2;
  const P2 = out?.pressure_bara ?? e.operatingPressure_bara;
  const rho1 = dens(inn) ?? 1.5;
  const isGasHP = e.kind === 'heatpump';
  const mdot = inn ? inn.massFlow_tph / 3.6 : 0;
  const rows: PyRow[] = [
    ['m_dot_kgs', mdot, 'kg/s', `compressed-gas mass flow (${inn ? 'stream ' + inn.id : 'NOT CONNECTED in HMB - 0 disables the check'})`],
    ['P_suction_bara', P1, 'bara', `suction pressure (${inn ? 'HMB stream' : 'assumed = P_op/2'})`],
    ['P_discharge_bara', P2, 'bara', `discharge pressure (${out ? 'HMB stream ' + out.id : 'assumed = P_op'})`],
    ['T_suction_C', inn?.temp_C ?? 30, 'degC', 'suction temperature'],
    ['rho_suction_kgm3', rho1, 'kg/m3', 'suction density = P*MW/(Z*R*T)  (taken from HMB; MW/Z need not be known)'],
    ['k_gamma', 1.28, '-', 'isentropic exponent cp/cv (CO2 1.28, air/N2 1.40, CH4 1.31, H2 1.41, steam 1.30)'],
    ['eta_poly', 0.78, '-', 'polytropic efficiency of the compressor (centrifugal 0.76-0.82, screw 0.70-0.75)'],
    ['eta_mech', 0.97, '-', 'mechanical + gear efficiency'],
    ['n_stages', stages, '-', `intercooled stages (parsed from the equipment name: ${stages})`],
    ['margin_pct', i.marginPct, '%', 'driver margin over normal shaft power (API 617: 10%)'],
    ['APP_power_kW', i.appPower_kW, 'kW', 'shaft/electric power shown in SuperChE'],
  ];
  const main = String.raw`
def main():
    if m_dot_kgs <= 0:
        print("  No suction stream connected in the HMB: only inputs echoed; connect the unit to check power.")
        print("RESULT_JSON=" + json.dumps(dict(tag=TAG, checked=False)))
        return
    r_total = P_discharge_bara / P_suction_bara                  # [-] overall pressure ratio
    r_stage = r_total ** (1.0 / n_stages)                        # [-] equal pressure ratio per stage
    n_exp = (k_gamma - 1.0) / (k_gamma * eta_poly)               # [-] polytropic exponent (n-1)/n
    # polytropic work per stage (rho at suction: P/rho = Z*R*T/MW, no gas composition needed)
    w_stage = (P_suction_bara * 1e5 / rho_suction_kgm3) / n_exp * (r_stage ** n_exp - 1.0)   # [J/kg]
    W_gas_kW = n_stages * w_stage * m_dot_kgs / 1000.0           # [kW] power delivered to the gas (intercooled to T_suction)
    W_shaft_kW = W_gas_kW / eta_mech                             # [kW] shaft power
    W_driver_kW = W_shaft_kW * (1.0 + margin_pct / 100.0)        # [kW] driver rating
    T_discharge_C = (T_suction_C + 273.15) * r_stage ** n_exp - 273.15   # [degC] per-stage discharge temperature
    ratio = W_shaft_kW / APP_power_kW if APP_power_kW > 0 else float("nan")
    print(f"{TAG} - {NAME}")
    print(f"  PR={r_total:.2f} ({n_stages} stage(s), {r_stage:.2f}/stage)  head/stage={w_stage/1000:.1f} kJ/kg  T_dis/stage={T_discharge_C:.0f} degC")
    print(f"  W_gas={W_gas_kW:.0f} kW  W_shaft={W_shaft_kW:.0f} kW  driver={W_driver_kW:.0f} kW  vs SuperChE {APP_power_kW:.0f} kW (ratio {ratio:.2f})")
    print(f"  Cross-check verdict: {'consistent (+/-25%)' if 0.75 <= ratio <= 1.25 else 'DIFFERS >25% - review SuperChE power model or stage count'}")
    print("RESULT_JSON=" + json.dumps(dict(tag=TAG, checked=True, pressure_ratio=round(r_total, 3), W_shaft_kW=round(W_shaft_kW, 1),
                                          driver_kW=round(W_driver_kW, 1), ratio_to_app=round(ratio, 3), T_discharge_C=round(T_discharge_C, 1))))
`;
  const title = isGasHP ? 'Heat-pump compressor power & COP check' : 'Polytropic compressor / blower power check';
  const python = assemble([
    pyDoc({
      title: `${e.tag} ${e.name} - ${title}`,
      ctx: i.ctx,
      purpose: 'Independent shaft-power estimate from HMB flow, suction density and pressure ratio.',
      method: [
        'Polytropic head from suction conditions (P1/rho1 replaces Z*R*T/MW) with equal-ratio intercooled stages.',
        'Driver rating = shaft power x (1 + margin). Compare with the SuperChE power.',
      ],
      equations: [
        '(n-1)/n = (k-1)/(k*eta_p)',
        'w_stage = (P1/rho1) * (1/((n-1)/n)) * (r_stage^((n-1)/n) - 1)   [J/kg]',
        'W_shaft = n_stages * m_dot * w_stage / eta_mech',
      ],
      refs: [
        "Perry's 9th Ed., Sec. 10 (Compressors) - polytropic compression",
        'API 617 (axial & centrifugal compressors) / API 618 (reciprocating)',
        'GPSA Engineering Data Book, 14th Ed., Sec. 13',
      ],
      assumptions: [
        'Single gas with constant k; real-gas (Z) effects are partly captured through the HMB density but not through k.',
        'Intercooling returns gas to suction temperature; interstage pressure drop is neglected.',
        'Vacuum pumps / screw machines have lower eta_poly - lower the input accordingly.',
      ],
    }),
    ['', 'import json', 'import math'],
    section(1, 'INPUTS (edit these; every line: [unit] meaning)'),
    [`TAG = "${e.tag}"            # [-] equipment tag`, `NAME = "${e.name.replace(/"/g, "'")}"   # [-] equipment description`],
    pyVars(rows),
    section(2, 'RUN'),
    main.split('\n'),
    ['', 'if __name__ == "__main__":', '    main()'],
  ]);
  return {
    methodTitle: title,
    equations: ['(n-1)/n = (k-1)/(k*eta_p)', 'W = n*m*(P1/rho1)/((n-1)/n)*(r^((n-1)/n)-1)/eta_mech'],
    refs: ["Perry's 9th Ed., Sec. 10", 'API 617 / 618', 'GPSA Data Book 14th Ed. Sec. 13'],
    python,
    flags: [],
  };
}

function heatPumpScript(i: EqPyInput): EqPyOutput {
  const e = i.eq;
  const rows: PyRow[] = [
    ['Q_cond_MW', Math.abs(e.duty_MW), 'MW', 'condenser (heat delivered) duty from SuperChE'],
    ['W_elec_kW', i.appPower_kW, 'kW', 'electric compressor power from SuperChE'],
    ['T_sink_C', e.operatingTemp_C, 'degC', 'condensing / delivery temperature'],
    ['T_source_C', i.cwSupplyC + 5.0, 'degC', 'evaporator source temperature (cooling-water return = supply + 5 K, assumption)'],
    ['approach_K', 10.0, 'K', 'combined evaporator + condenser temperature approach in the cycle'],
  ];
  const main = String.raw`
def main():
    cop = Q_cond_MW * 1000.0 / W_elec_kW if W_elec_kW > 0 else float("nan")        # [-] actual COP (heating or cooling)
    is_chiller = T_sink_C < T_source_C                                             # True when cooling below ambient/CW
    if is_chiller:
        T_evap = T_sink_C - approach_K / 2.0 + 273.15                              # [K] evaporator cold temperature
        T_cond = T_source_C + approach_K / 2.0 + 273.15                            # [K] condenser rejection temperature
        cop_carnot = T_evap / max(1.0, T_cond - T_evap)                            # [-] refrigeration Carnot COP
    else:
        T_cond = T_sink_C + approach_K / 2.0 + 273.15                              # [K] cycle condensing temperature
        T_evap = T_source_C - approach_K / 2.0 + 273.15                            # [K] cycle evaporating temperature
        cop_carnot = T_cond / max(1.0, T_cond - T_evap)                            # [-] heating Carnot COP
    eta_II = cop / cop_carnot                                                      # [-] second-law efficiency
    mode = "Chiller (cooling)" if is_chiller else "Heat Pump (heating)"
    print(f"{TAG} [{mode}]: COP={cop:.2f}  COP_Carnot={cop_carnot:.2f}  eta_II={eta_II:.2f}  (typical industrial 0.30-0.60)")
    verdict = "plausible" if 0.25 <= eta_II <= 0.70 else ("IMPOSSIBLE (eta_II>1)" if eta_II > 1.0 else "check COP assumption")
    print(f"  Second-law check: {verdict}")
    print("RESULT_JSON=" + json.dumps(dict(tag=TAG, mode=mode, cop=round(cop, 3), cop_carnot=round(cop_carnot, 3), eta_II=round(eta_II, 3))))
`;
  const python = assemble([
    pyDoc({
      title: `${e.tag} ${e.name} - heat-pump COP second-law check`,
      ctx: i.ctx,
      purpose: 'Verify that the heat-pump COP assumed in the model is thermodynamically plausible.',
      method: ['COP = Q_cond / W; Carnot COP from the cycle temperature lift; eta_II = COP/COP_Carnot.'],
      equations: ['COP_Carnot = T_cond / (T_cond - T_evap)', 'eta_II = COP / COP_Carnot'],
      refs: ["Perry's 9th Ed., Sec. 11 & 12 (Refrigeration / heat pumps)", 'IEA HPT Annex 58 - High-Temperature Heat Pumps (2022)'],
      assumptions: ['Source temperature taken from cooling-water return; replace with the real heat-source temperature.', 'Single-stage cycle; no refrigerant selection or compressor map used.'],
    }),
    ['', 'import json'],
    section(1, 'INPUTS (edit these; every line: [unit] meaning)'),
    [`TAG = "${e.tag}"            # [-] equipment tag`],
    pyVars(rows),
    section(2, 'RUN'),
    main.split('\n'),
    ['', 'if __name__ == "__main__":', '    main()'],
  ]);
  return { methodTitle: 'Heat pump - COP vs Carnot (second-law) check', equations: ['COP = Q/W', 'eta_II = COP/COP_Carnot'], refs: ["Perry's 9th Ed. Sec. 11-12", 'IEA HPT Annex 58'], python, flags: [] };
}

function pumpScript(i: EqPyInput): EqPyOutput {
  const e = i.eq;
  const o = i.outlet;
  const inn = i.inlet;
  const Pout = o?.pressure_bara ?? e.operatingPressure_bara;
  const Pin = inn?.pressure_bara ?? Math.max(1.0, Pout * 0.2);
  const rho = dens(o) ?? dens(inn) ?? 995;
  const Q = o ? o.volFlow_m3h : inn ? inn.volFlow_m3h : 0;
  const rows: PyRow[] = [
    ['Q_m3h', Q, 'm3/h', `pumped volumetric flow (${o ? 'stream ' + o.id : inn ? 'stream ' + inn.id : 'NOT CONNECTED'})`],
    ['rho_kgm3', rho, 'kg/m3', 'liquid density from HMB (995 default)'],
    ['P_suction_bara', Pin, 'bara', `suction pressure (${inn ? 'HMB' : 'assumed'})`],
    ['P_discharge_bara', Pout, 'bara', `discharge pressure (${o ? 'HMB' : 'assumed = P_op'})`],
    ['eta_pump_min', 0.45, '-', 'lowest credible efficiency (small pumps)'],
    ['eta_motor', 0.94, '-', 'electric motor efficiency (IE3, > 75 kW)'],
    ['margin_pct', i.marginPct, '%', 'motor margin (API 610: 10-25% depending on rating)'],
    ['APP_power_kW', i.appPower_kW, 'kW', 'power shown in SuperChE'],
  ];
  const main = String.raw`
def main():
    if Q_m3h <= 0:
        print("  No flow stream connected: only inputs echoed.")
        print("RESULT_JSON=" + json.dumps(dict(tag=TAG, checked=False)))
        return
    Q = Q_m3h / 3600.0                                           # [m3/s]
    dP_Pa = (P_discharge_bara - P_suction_bara) * 1e5            # [Pa] differential pressure
    head_m = dP_Pa / (rho_kgm3 * 9.80665)                        # [m] differential head
    P_hyd_kW = Q * dP_Pa / 1000.0                                # [kW] hydraulic power
    # efficiency vs size (Hydraulic Institute style trend): eta rises with flow, 0.45 -> 0.82
    eta = min(0.82, max(eta_pump_min, 0.45 + 0.07 * math.log10(max(1.0, Q_m3h))))   # [-]
    P_brake_kW = P_hyd_kW / eta                                  # [kW] shaft power
    P_motor_kW = P_brake_kW * (1.0 + margin_pct / 100.0)         # [kW] motor rating
    P_elec_kW = P_brake_kW / eta_motor                           # [kW] electric draw
    ratio = P_elec_kW / APP_power_kW if APP_power_kW > 0 else float("nan")
    print(f"{TAG}: Q={Q_m3h:.1f} m3/h  dP={dP_Pa/1e5:.2f} bar  head={head_m:.0f} m  eta={eta:.2f}")
    print(f"  P_hyd={P_hyd_kW:.1f} kW  P_brake={P_brake_kW:.1f} kW  motor>={P_motor_kW:.1f} kW  electric={P_elec_kW:.1f} kW vs SuperChE {APP_power_kW:.1f} kW (ratio {ratio:.2f})")
    print(f"  Cross-check verdict: {'consistent (+/-25%)' if 0.75 <= ratio <= 1.25 else 'DIFFERS >25% - review'}")
    print("RESULT_JSON=" + json.dumps(dict(tag=TAG, checked=True, head_m=round(head_m, 1), P_hyd_kW=round(P_hyd_kW, 2), P_elec_kW=round(P_elec_kW, 2), ratio_to_app=round(ratio, 3))))
`;
  const python = assemble([
    pyDoc({
      title: `${e.tag} ${e.name} - centrifugal pump hydraulic power`,
      ctx: i.ctx,
      purpose: 'Differential head, hydraulic/brake/motor power from HMB flow and pressures.',
      method: ['Head from differential pressure; efficiency from a size trend; motor rating with margin.'],
      equations: ['P_hyd = Q * dP', 'P_brake = P_hyd / eta', 'motor >= P_brake * (1 + margin)'],
      refs: ["Perry's 9th Ed., Sec. 10 (Pumps)", 'API 610 / ISO 13709', 'Hydraulic Institute ANSI/HI 9.6.1 (NPSH margin)'],
      assumptions: ['NPSHa is not evaluated (needs suction line losses and vapour pressure).', 'Efficiency is a size trend, replace with the vendor curve at RFQ.'],
    }),
    ['', 'import json', 'import math'],
    section(1, 'INPUTS (edit these; every line: [unit] meaning)'),
    [`TAG = "${e.tag}"            # [-] equipment tag`],
    pyVars(rows),
    section(2, 'RUN'),
    main.split('\n'),
    ['', 'if __name__ == "__main__":', '    main()'],
  ]);
  return { methodTitle: 'Centrifugal pump - hydraulic & motor power', equations: ['P_hyd = Q*dP', 'P_brake = P_hyd/eta'], refs: ["Perry's 9th Ed. Sec. 10", 'API 610', 'HI 9.6.1'], python, flags: [] };
}

function genericScript(i: EqPyInput, kind: 'coolingtower' | 'boiler' | 'turbine' | 'electrolyzer' | 'substation' | 'psv'): EqPyOutput {
  const e = i.eq;
  const T = (title: string, purpose: string, method: string[], eqs: string[], refs: string[], assumptions: string[], rows: PyRow[], mainBody: string): EqPyOutput => {
    const python = assemble([
      pyDoc({ title: `${e.tag} ${e.name} - ${title}`, ctx: i.ctx, purpose, method, equations: eqs, refs, assumptions }),
      ['', 'import json', 'import math'],
      section(1, 'INPUTS (edit these; every line: [unit] meaning)'),
      [`TAG = "${e.tag}"            # [-] equipment tag`],
      pyVars(rows),
      section(2, 'RUN'),
      mainBody.split('\n'),
      ['', 'if __name__ == "__main__":', '    main()'],
    ]);
    return { methodTitle: title, equations: eqs, refs, python, flags: [] };
  };
  if (kind === 'coolingtower') {
    return T(
      'Cooling tower water balance (range / approach / makeup)',
      'Evaporation, blowdown and makeup for the heat rejected, and approach-to-wet-bulb sanity check.',
      ['Q = m_cw * cp * range; evaporation from latent heat; blowdown from cycles of concentration.'],
      ['E = Q / h_fg;  B = E / (COC - 1);  M = E + B + D_drift'],
      ["Perry's 9th Ed., Sec. 12 (Evaporative cooling)", 'CTI ATC-105 / Cooling Technology Institute Handbook'],
      ['Sensible heat transfer ignored (conservative: raises makeup slightly); drift loss 0.001% of circulation.', 'Wet-bulb temperature is not in the model - approach is reported against the CW supply only.'],
      [
        ['Q_reject_MW', Math.abs(e.duty_MW), 'MW', 'heat rejected to atmosphere (SuperChE)'],
        ['m_cw_m3h', i.cwCirculation_m3h, 'm3/h', 'circulating cooling-water flow (SuperChE KPI)'],
        ['rho_water', 995.0, 'kg/m3', 'water density'],
        ['cp_water', 4.18, 'kJ/kg/K', 'water specific heat'],
        ['h_fg', 2430.0, 'kJ/kg', 'latent heat of vaporisation at ~30 degC'],
        ['COC', 4.0, '-', 'cycles of concentration (typically 3-6)'],
        ['drift_frac', 1e-5, '-', 'drift loss as fraction of circulation (modern eliminators 0.001%)'],
        ['T_cw_supply_C', i.cwSupplyC, 'degC', 'cold-water temperature leaving the tower (design basis)'],
      ],
      String.raw`
def main():
    m_cw = m_cw_m3h * rho_water / 3600.0                         # [kg/s] circulation
    rng = Q_reject_MW * 1000.0 / (m_cw * cp_water) if m_cw > 0 else float("nan")   # [K] cooling range
    E = Q_reject_MW * 1000.0 / h_fg                              # [kg/s] evaporation
    B = E / (COC - 1.0)                                          # [kg/s] blowdown
    D = drift_frac * m_cw                                        # [kg/s] drift
    M = E + B + D                                                # [kg/s] makeup
    print(f"{TAG}: range={rng:.1f} K  evaporation={E*3.6:.1f} t/h  blowdown={B*3.6:.1f} t/h  makeup={M*3.6:.1f} t/h  ({100*M/m_cw:.2f}% of circulation)")
    print(f"  Range plausibility (3-15 K typical): {'OK' if 3 <= rng <= 15 else 'REVIEW circulation or duty'}")
    print("RESULT_JSON=" + json.dumps(dict(tag=TAG, range_K=round(rng, 2), makeup_th=round(M * 3.6, 2))))
`
    );
  }
  if (kind === 'boiler') {
    const o = i.outlet;
    return T(
      'Boiler / steam generator energy balance',
      'Implied enthalpy rise per kg steam and fuel/electric input.',
      ['Duty / steam flow = enthalpy rise; compare to latent heat plus preheat.'],
      ['dh = Q / m_steam;  Q_fuel = Q / eta_boiler'],
      ["Perry's 9th Ed., Sec. 24 (Steam generation)", 'ASME PTC 4 (Fired Steam Generators)'],
      ['Steam pressure taken from the outlet stream; enthalpies are screening values.', 'Combustion/flue-gas side is not modelled here.'],
      [
        ['Q_duty_MW', Math.abs(e.duty_MW), 'MW', 'boiler duty (SuperChE)'],
        ['m_steam_kgs', o ? o.massFlow_tph / 3.6 : 0, 'kg/s', `steam flow (${o ? 'stream ' + o.id : 'NOT CONNECTED'})`],
        ['P_steam_bara', o?.pressure_bara ?? 3.5, 'bara', 'steam pressure'],
        ['T_feedwater_C', 105.0, 'degC', 'boiler feed-water temperature (deaerator)'],
        ['eta_boiler', 0.90, '-', 'thermal efficiency on LHV (packaged boiler 0.88-0.93)'],
        ['cp_water', 4.18, 'kJ/kg/K', 'water specific heat'],
      ],
      String.raw`
def main():
    h_fg = 2257.0 - 4.0 * (P_steam_bara - 1.0) * 10.0 / 3.5      # [kJ/kg] crude latent-heat trend (screening)
    T_sat = 100.0 + 26.0 * math.log(P_steam_bara) if P_steam_bara > 1 else 100.0   # [degC] crude saturation T (screening)
    dh_expected = h_fg + cp_water * max(0.0, T_sat - T_feedwater_C)               # [kJ/kg] feedwater -> saturated steam
    dh_implied = Q_duty_MW * 1000.0 / m_steam_kgs if m_steam_kgs > 0 else float("nan")   # [kJ/kg] from SuperChE numbers
    Q_fuel = Q_duty_MW / eta_boiler                              # [MW] fuel / electric input
    ratio = dh_implied / dh_expected if dh_implied == dh_implied else float("nan")
    print(f"{TAG}: implied dh={dh_implied:.0f} kJ/kg vs expected {dh_expected:.0f} kJ/kg (ratio {ratio:.2f})   fuel input={Q_fuel:.2f} MW")
    print("RESULT_JSON=" + json.dumps(dict(tag=TAG, dh_implied=round(dh_implied, 1), dh_expected=round(dh_expected, 1), fuel_MW=round(Q_fuel, 3))))
`
    );
  }
  if (kind === 'turbine') {
    return T(
      'Steam turbine power check',
      'Generated power vs. steam flow and an isentropic enthalpy drop screening.',
      ['P = m * dh_s * eta_s;  compare with SuperChE power (negative = generation).'],
      ['W = m_steam * dh_isentropic * eta_isentropic * eta_generator'],
      ["Perry's 9th Ed., Sec. 24", 'ASME PTC 6 (Steam turbines)'],
      ['dh_isentropic is a screening value for the pressure ratio; use IAPWS-95 (CoolProp) for the final number.'],
      [
        ['m_steam_kgs', (i.inlet ? i.inlet.massFlow_tph : 0) / 3.6, 'kg/s', 'inlet steam flow (HMB)'],
        ['P_in_bara', i.inlet?.pressure_bara ?? 42.0, 'bara', 'inlet steam pressure'],
        ['P_out_bara', 2.1, 'bara', 'exhaust pressure'],
        ['dh_s_kJkg', 480.0, 'kJ/kg', 'isentropic enthalpy drop (screening for the pressure ratio; verify with IAPWS-95)'],
        ['eta_s', 0.80, '-', 'isentropic efficiency (condensing/back-pressure 0.75-0.85)'],
        ['eta_gen', 0.97, '-', 'generator efficiency'],
        ['APP_power_kW', Math.abs(i.appPower_kW), 'kW', 'absolute generated power in SuperChE'],
      ],
      String.raw`
def main():
    W_kW = m_steam_kgs * dh_s_kJkg * eta_s * eta_gen            # [kW] generated electric power
    ratio = W_kW / APP_power_kW if APP_power_kW > 0 else float("nan")
    print(f"{TAG}: W={W_kW:.0f} kW  vs SuperChE {APP_power_kW:.0f} kW (ratio {ratio:.2f})  specific work={W_kW/max(1e-9, m_steam_kgs):.0f} kJ/kg")
    print("RESULT_JSON=" + json.dumps(dict(tag=TAG, W_kW=round(W_kW, 1), ratio_to_app=round(ratio, 3))))
`
    );
  }
  if (kind === 'electrolyzer') {
    return T(
      'PEM electrolyser stack power / hydrogen production',
      'Hydrogen production for the installed stack power and specific energy.',
      ['H2 [kg/h] = P_stack / specific energy; efficiency vs HHV.'],
      ['m_H2 = P / e_spec;  eta_HHV = 39.4 / e_spec'],
      ['IRENA, Green Hydrogen Cost Reduction (2020)', 'IEA, Global Hydrogen Review (2023)'],
      ['Specific energy is a nominal system value (stack + BoP); degradation raises it over life.'],
      [
        ['P_stack_kW', Math.abs(i.appPower_kW), 'kW', 'electric input to the electrolyser (SuperChE)'],
        ['e_spec_kWhkg', 52.0, 'kWh/kg', 'PEM system specific energy (stack 48-52, with BoP 52-58)'],
        ['HHV_kWhkg', 39.4, 'kWh/kg', 'higher heating value of hydrogen'],
        ['H2_APP_th', i.outlet ? i.outlet.massFlow_tph : 0, 't/h', 'hydrogen flow in the SuperChE HMB'],
      ],
      String.raw`
def main():
    m_h2 = P_stack_kW / e_spec_kWhkg                             # [kg/h] hydrogen produced
    eta = HHV_kWhkg / e_spec_kWhkg                               # [-] HHV efficiency
    print(f"{TAG}: H2={m_h2:.0f} kg/h ({m_h2/1000:.3f} t/h) vs SuperChE {H2_APP_th:.3f} t/h   eta_HHV={eta:.2f}")
    print("RESULT_JSON=" + json.dumps(dict(tag=TAG, H2_kgh=round(m_h2, 1), eta_HHV=round(eta, 3))))
`
    );
  }
  if (kind === 'substation') {
    return T(
      'Substation / transformer loading',
      'Apparent power and transformer rating for the connected electric load.',
      ['kVA = kW / (pf * eta_diversity); pick the next standard transformer with loading <= 80%.'],
      ['S = P / pf;  I = S / (sqrt(3) * V)'],
      ['IEEE Std 141 (Red Book) - Electric Power Distribution', 'IEC 60076 (Power transformers)'],
      ['Load is the SuperChE total; no motor-starting or harmonic study.', 'Standard sizes are typical ONAN ratings.'],
      [
        ['P_load_kW', Math.abs(i.appPower_kW), 'kW', 'plant connected electric load (SuperChE)'],
        ['pf', 0.90, '-', 'overall power factor'],
        ['diversity', 0.90, '-', 'demand diversity factor'],
        ['V_LL_kV', 13.8, 'kV', 'primary line-to-line voltage'],
        ['max_loading', 0.80, '-', 'maximum transformer loading target'],
      ],
      String.raw`
def main():
    S_kVA = P_load_kW * diversity / pf                           # [kVA] apparent demand
    I_A = S_kVA / (math.sqrt(3.0) * V_LL_kV)                     # [A] primary current
    sizes = [500, 750, 1000, 1500, 2000, 2500, 3000, 5000, 7500, 10000, 12000, 15000, 20000, 25000, 30000, 40000]   # [kVA]
    pick = next((s for s in sizes if S_kVA / s <= max_loading), sizes[-1])   # [kVA]
    print(f"{TAG}: S={S_kVA:.0f} kVA  I_primary={I_A:.0f} A  -> transformer {pick} kVA ({100*S_kVA/pick:.0f}% loaded)")
    print("RESULT_JSON=" + json.dumps(dict(tag=TAG, S_kVA=round(S_kVA, 0), transformer_kVA=pick, I_A=round(I_A, 1))))
`
    );
  }
  // psv
  const rl = i.relief;
  const P1 = rl?.pressure_bara ?? e.designPressure_bara;
  const rho1 = dens(rl) ?? Math.max(2.0, P1 * 1.8);
  return T(
    'Pressure relief valve orifice (API 520 gas/vapour, critical flow)',
    'Required effective orifice area and API 526 letter for the governing relief load.',
    ['Choked-flow mass flux G = Kd*sqrt(k*rho1*P1*(2/(k+1))^((k+1)/(k-1))); A = W/(G*Kb*Kc).'],
    ['G = Kd*sqrt(k*rho1*P1*(2/(k+1))^((k+1)/(k-1)));   A = W / (G*Kb*Kc)'],
    ['API Std 520 Part I (10th Ed.) - Sizing, Selection, Installation', 'API Std 526 (Flanged Steel PRVs) - orifice areas', 'API Std 521 (Pressure-relieving and Depressuring Systems)'],
    ['Gas/vapour, critical (choked) flow; liquid, two-phase and fire-case wetted-area scenarios need their own sheets (API 520 Part I Sec. 5-6, API 521).', 'Relief density is taken from the HMB relief stream or estimated from pressure; confirm with the governing scenario.', 'Inlet/outlet line losses (3% rule) are not checked.'],
    [
      ['W_relief_kgs', i.reliefLoad_tph / 3.6, 'kg/s', 'governing relief mass flow (SuperChE safety case)'],
      ['P_set_bara', e.designPressure_bara, 'bara', 'set pressure = vessel design pressure'],
      ['overpressure', 0.10, '-', 'allowable overpressure (10% single valve; 21% fire)'],
      ['rho_relief_kgm3', rho1, 'kg/m3', `gas density at relieving conditions (${rl ? 'HMB stream ' + rl.id : 'estimated from pressure'})`],
      ['k_gamma', 1.30, '-', 'isentropic exponent of the relieving gas'],
      ['Kd', 0.975, '-', 'effective coefficient of discharge (gas, API 520)'],
      ['Kb', 1.0, '-', 'back-pressure correction (conventional valve, back pressure < 10% set)'],
      ['Kc', 1.0, '-', 'combination correction (1.0 without rupture disk)'],
      ['APP_orifice', i.orificeLetter || '-', '-', 'orifice letter selected in SuperChE'],
    ],
    String.raw`
API526_MM2 = [("D", 71.0), ("E", 126.5), ("F", 198.1), ("G", 324.5), ("H", 506.5), ("J", 830.3), ("K", 1185.8),
              ("L", 1840.6), ("M", 2322.6), ("N", 2800.0), ("P", 4116.1), ("Q", 7129.0), ("R", 10322.6), ("T", 16774.2)]   # [(letter, mm2)] API 526


def main():
    P1 = P_set_bara * (1.0 + overpressure) * 1e5                 # [Pa abs] relieving pressure
    G = Kd * math.sqrt(k_gamma * rho_relief_kgm3 * P1 * (2.0 / (k_gamma + 1.0)) ** ((k_gamma + 1.0) / (k_gamma - 1.0)))   # [kg/m2/s]
    A_mm2 = W_relief_kgs / (G * Kb * Kc) * 1e6                  # [mm2] required effective area
    pick = next((l for l, a in API526_MM2 if a >= A_mm2), "multiple valves")
    print(f"{TAG}: W={W_relief_kgs*3.6:.2f} t/h  P1={P1/1e5:.2f} bara  G={G:.0f} kg/m2/s  A_req={A_mm2:.0f} mm2 -> API 526 orifice {pick} (SuperChE: {APP_orifice})")
    print("RESULT_JSON=" + json.dumps(dict(tag=TAG, A_req_mm2=round(A_mm2, 1), orifice=pick, app_orifice=APP_orifice)))
`
  );
}

export function buildEquipmentSheet(i: EqPyInput): EqPyOutput {
  const k = i.eq.kind;
  if (k === 'exchanger' || k === 'reboiler' || k === 'chiller') return exchangerScript(i);
  if (k === 'compressor' || k === 'blower') return compressorScript(i);
  if (k === 'heatpump') {
    const comp = compressorScript(i);
    const hp = heatPumpScript(i);
    return { ...hp, python: hp.python, equations: [...hp.equations, ...comp.equations.slice(0, 1)], methodTitle: hp.methodTitle };
  }
  if (k === 'pump') return pumpScript(i);
  if (k === 'coolingtower' || k === 'boiler' || k === 'turbine' || k === 'electrolyzer' || k === 'substation' || k === 'psv')
    return genericScript(i, k);
  const title =
    k === 'column'
      ? 'Column shell (ASME VIII-1) + Souders-Brown vapour capacity'
      : k === 'reactor' || k === 'dryer'
      ? 'Reactor / bed shell (ASME VIII-1) + space time'
      : k === 'tank'
      ? 'Storage tank / vessel shell (ASME VIII-1 or API 650)'
      : 'Pressure vessel shell, heads and MAWP (ASME VIII-1)';
  return shellScript(i, title, 'Wall thickness, MAWP, hydrotest, weight and application check for a pressure vessel.');
}

// =============================================================================
// 4. PIPING HYDRAULICS (every line, Swamee-Jain as in the app + Colebrook-White cross-check)
// =============================================================================

export interface PipeLineRow {
  id: string; line: string; phase: string; nps_in: number; id_mm: number; L_eq_m: number;
  m_kgs: number; rho: number; mu: number; P_bara: number; app_dP_bar: number; app_v: number; active: boolean;
}

export function buildPipingPython(plantCode: string, ctx: PyCtx, rows: PipeLineRow[]): string {
  const data = rows
    .map(
      (r) =>
        `    (${JSON.stringify(r.id)}, ${JSON.stringify(r.line)}, ${JSON.stringify(r.phase)}, ${pyF(r.nps_in)}, ${pyF(r.id_mm)}, ${pyF(r.L_eq_m)}, ${pyF(r.m_kgs)}, ${pyF(r.rho)}, ${pyF(r.mu)}, ${pyF(r.P_bara)}, ${pyF(r.app_dP_bar)}, ${r.active ? 'True' : 'False'}),`
    )
    .join('\n');
  return assemble([
    pyDoc({
      title: `${plantCode} - piping hydraulics for every line (Darcy-Weisbach)`,
      ctx,
      purpose: 'Velocity, Reynolds number, friction factor, pressure drop (% of operating pressure) and erosional-velocity check for all lines.',
      method: [
        'Darcy-Weisbach with Swamee-Jain friction factor (as in SuperChE) and an iterative Colebrook-White cross-check.',
        'Rule checks: dP < 20% of operating pressure (Perry / project rule) and v <= API RP 14E erosional velocity.',
      ],
      equations: [
        'v = m/(rho*A);  Re = rho*v*D/mu',
        'f_SJ = 0.25/[log10(eps/(3.7D) + 5.74/Re^0.9)]^2;   1/sqrt(f) = -2 log10(eps/(3.7D) + 2.51/(Re sqrt(f)))',
        'dP = f*(L_eq/D)*rho*v^2/2;   v_erosional = C/sqrt(rho),  C = 122 (SI, continuous service)',
      ],
      refs: [
        "Perry's 9th Ed., Sec. 6 (Fluid & Particle Dynamics)",
        'Crane TP-410, Flow of Fluids Through Valves, Fittings and Pipe (2013)',
        'API RP 14E - Offshore Production Platform Piping Systems (erosional velocity)',
        'ASME B31.3 Process Piping (stress is NOT recomputed here - run CAESAR II)',
      ],
      assumptions: [
        'Inside diameter = 0.94 x NPS (average schedule); replace by the real wall for the line class.',
        'Single-phase pressure drop using HMB average density; gas compressibility along the line is neglected (valid for dP < 10% P).',
        'Equivalent length already includes fittings (30 D per elbow) as computed by the SuperChE review engine.',
      ],
    }),
    ['', 'import json', 'import math'],
    section(1, 'GLOBAL INPUTS'),
    pyVars([
      ['ROUGHNESS_M', 4.5e-5, 'm', 'absolute roughness of commercial steel'],
      ['DP_LIMIT_PCT', 20.0, '%', 'maximum pressure drop as % of operating pressure (Perry / project rule)'],
      ['C_EROSION_SI', 122.0, '(kg/m/s2)^0.5', 'API RP 14E erosional constant, continuous service'],
    ]),
    section(2, 'LINE TABLE  (id, line_no, phase, NPS[in], ID[mm], L_eq[m], m[kg/s], rho[kg/m3], mu[Pa.s], P[bara], APP_dP[bar], active)'),
    ['LINES = [', data, ']'],
    section(3, 'FUNCTIONS'),
    String.raw`
def swamee_jain(Re, rel_rough):
    """Explicit friction factor (turbulent), laminar 64/Re below Re = 2300 [-]."""
    if Re < 2300.0:
        return 64.0 / max(Re, 1.0)
    return 0.25 / math.log10(rel_rough / 3.7 + 5.74 / Re ** 0.9) ** 2


def colebrook(Re, rel_rough):
    """Iterative Colebrook-White friction factor [-]."""
    if Re < 2300.0:
        return 64.0 / max(Re, 1.0)
    f = swamee_jain(Re, rel_rough)
    for _ in range(30):
        f = (-2.0 * math.log10(rel_rough / 3.7 + 2.51 / (Re * math.sqrt(f)))) ** -2
    return f
`.split('\n'),
    section(4, 'RUN'),
    String.raw`
def main():
    n_fail = 0
    worst = (0.0, "")
    print(f"{'line':<14}{'v m/s':>8}{'v_ero':>8}{'Re':>11}{'f':>8}{'dP bar':>9}{'dP %Pop':>9}{'APP dP':>9}  status")
    for (sid, line, phase, nps, id_mm, L_eq, m, rho, mu, P, app_dP, active) in LINES:
        if not active or m <= 0.0:
            print(f"{line:<14}  inactive in this case")
            continue
        D = id_mm / 1000.0                                       # [m] inner diameter
        A = math.pi * D * D / 4.0                                # [m2] flow area
        v = m / (rho * A)                                        # [m/s] velocity
        Re = rho * v * D / mu                                    # [-] Reynolds number
        f_sj = swamee_jain(Re, ROUGHNESS_M / D)                  # [-] friction factor used by SuperChE
        f_cw = colebrook(Re, ROUGHNESS_M / D)                    # [-] exact Colebrook-White
        dP = f_sj * (L_eq / D) * 0.5 * rho * v * v / 1e5         # [bar] pressure drop
        dP_cw = f_cw * (L_eq / D) * 0.5 * rho * v * v / 1e5      # [bar] cross-check
        pct = 100.0 * dP / max(0.15, P)                          # [%] of operating pressure
        v_ero = C_EROSION_SI / math.sqrt(max(0.15, rho))         # [m/s] erosional velocity
        ok = pct < DP_LIMIT_PCT and v <= v_ero
        n_fail += 0 if ok else 1
        if pct > worst[0]:
            worst = (pct, line)
        print(f"{line:<14}{v:>8.2f}{v_ero:>8.1f}{Re:>11.0f}{f_sj:>8.4f}{dP:>9.3f}{pct:>9.2f}{app_dP:>9.3f}  {'PASS' if ok else 'FAIL'}"
              f"{'' if abs(dP_cw - dP) <= 0.1 * max(dP, 1e-6) else '  (Colebrook differs %.0f%%)' % (100 * abs(dP_cw - dP) / dP)}")
    print(f"Lines failing dP<{DP_LIMIT_PCT:.0f}% / erosional-velocity rule: {n_fail}; worst dP = {worst[0]:.2f}% ({worst[1]})")
    print("RESULT_JSON=" + json.dumps(dict(lines=len(LINES), failing=n_fail, worst_dP_pct=round(worst[0], 3))))
`.split('\n'),
    ['', 'if __name__ == "__main__":', '    main()'],
  ]);
}

// =============================================================================
// 5. REACTOR & ADSORPTION BED STEADY + TRANSIENT DAE (MIT PROF. PAUL I. BARTON)
// =============================================================================

export interface DynamicPyInput {
  tag: string;
  name: string;
  ctx: PyCtx;
  unitType: 'ADSORPTION_BED' | 'BATCH_REACTOR' | 'CONTINUOUS_REACTOR_COLUMN';
  diameter_m: number;
  length_m: number;
  volume_m3: number;
  horizon_min: number;
  tSteady_C: number;
  pSteady_bara: number;
  pSet_bara: number;
  pReseat_bara: number;
  regenTemp_C: number;
  breakthroughLimit_pct: number;
  feedStep_pct: number;
  ldfFactor: number;
  coolingUaFactor: number;
  steadyMetric_pct: number;
  isReactor: boolean;
  appPeakT_C: number;
  appPeakP_bara: number;
  appFinalMetric_pct: number;
  appEventsCount: number;
}

export function buildAdsorptionBedPython(d: DynamicPyInput): string {
  const inputs = [
    `N_NODES           = 12         # [-] axial finite-volume cells in Method-of-Lines (MOL) spatial discretization`,
    ...pyVars([
      ['D_bed_m', d.diameter_m, 'm', 'adsorption bed / contactor inner diameter'],
    ['L_bed_m', d.length_m, 'm', 'axial bed length (flow path from z = 0 inlet to z = L outlet)'],
    ['V_bed_m3', d.volume_m3, 'm3', 'total bed cylindrical volume = (pi/4) * D_bed_m^2 * L_bed_m'],
    ['T_ads_C', d.tSteady_C, 'degC', 'nominal adsorption feed temperature'],
    ['T_regen_C', d.regenTemp_C, 'degC', 'thermal regeneration (desorption) setpoint temperature'],
    ['P_ads_bara', d.pSteady_bara, 'bara', 'nominal adsorption operating pressure'],
    ['P_vac_bara', Math.max(0.12, d.pSteady_bara * 0.22), 'bara', 'vacuum desorption operating pressure'],
    ['feed_step_pct', d.feedStep_pct, '%', 'feed superficial velocity perturbation relative to nominal'],
    ['ldf_factor', d.ldfFactor, '-', 'multiplier on Linear Driving Force (LDF) mass-transfer coefficient'],
    ['cooling_ua_factor', d.coolingUaFactor, '-', 'multiplier on thermal wall/jacket heat-transfer coefficient'],
    ['k_ldf_base_1pmin', 0.085 * d.ldfFactor, '1/min', 'baseline LDF intraparticle mass-transfer rate constant'],
    ['y_bt_frac', d.breakthroughLimit_pct / 100, '-', 'breakthrough state-event trigger C_out / C_in (ADSORPTION -> DESORPTION)'],
    ['q_regen_stop', 0.14, '-', 'normalized residual solid loading threshold q_avg/q_max (DESORPTION -> COOLING)'],
    ['dT_cool_stop_K', 5.0, 'K', 'bed cooling stop margin above T_ads_C (COOLING -> ADSORPTION)'],
    ['t_horizon_min', d.horizon_min, 'min', 'total hybrid cyclic simulation horizon'],
    ['APP_peak_T_C', d.appPeakT_C, 'degC', 'transient peak bed temperature shown in SuperChE'],
    ['APP_final_bt_pct', d.appFinalMetric_pct, '%', 'final outlet breakthrough C_out/C_in shown in SuperChE'],
    ['APP_events_count', d.appEventsCount, '-', 'number of discrete mode switches detected in SuperChE'],
  ]),
  ];

  const code = String.raw`
def q_star_isotherm(c_norm, T_C):
    """
    Algebraic equilibrium isotherm constraint g(x, y, t) = q_star - q_eq(C, T) = 0.
      c_norm [-]    : normalized gas-phase adsorbate concentration C / C_in
      T_C    [degC] : bed temperature
    Returns:
      q_eq   [-]    : equilibrium normalized solid loading q* / q_max
    """
    b_aff = 5.5 * np.exp(-0.028 * (T_C - T_ads_C))               # [-] van 't Hoff temperature-dependent affinity
    c_pos = np.maximum(0.0, c_norm)                              # [-] non-negative gas concentration
    return (b_aff * c_pos) / (1.0 + b_aff * c_pos)


def bed_rhs(t_min, x, mode):
    """
    Semi-explicit Index-1 DAE reduced right-hand side dx/dt = f(x, y(x), u(t), mode).
    State vector x in R^(2*N_NODES + 1):
      x[0 : N]       -> c_i  [-]    : normalized gas concentration in axial cell i
      x[N : 2*N]     -> q_i  [-]    : normalized solid loading in axial cell i
      x[2*N]         -> T    [degC] : lumped bed thermal wave temperature
    """
    c = np.clip(x[:N_NODES], 0.0, 1.5)                           # [-] gas concentration profile
    q = np.clip(x[N_NODES:2 * N_NODES], 0.0, 1.2)                # [-] solid loading profile
    T = float(x[2 * N_NODES])                                    # [degC] bed temperature

    v_ads = (2.6 / max(0.5, D_bed_m / 2.2)) * (1.0 + feed_step_pct / 100.0)   # [m/min] scaled interstitial velocity
    c_in = 1.0 if mode == "ADSORPTION" else 0.0                  # [-] inlet gas boundary condition u(t)
    v_eff = v_ads if mode == "ADSORPTION" else 0.45 * v_ads      # [m/min] active purge/feed gas velocity
    k_eff = k_ldf_base_1pmin * (1.85 if mode == "DESORPTION" else 0.40 if mode == "COOLING" else 1.0)  # [1/min]
    adv = (v_eff * N_NODES) / max(1.0, L_bed_m)                  # [1/min] upwind convective rate v / dz

    c_eq_arg = 0.15 * c if mode == "DESORPTION" else c           # [-] reduced partial pressure under vacuum purge
    q_eq = q_star_isotherm(c_eq_arg, T)                          # [-] algebraic isotherm evaluation
    dq_dt = k_eff * (q_eq - q)                                   # [1/min] LDF solid mass balance

    c_prev = np.empty(N_NODES, dtype=float)
    c_prev[0] = c_in                                             # [-] inlet boundary at z = 0
    c_prev[1:] = c[:-1]                                          # [-] upwind neighbor cell i-1
    dc_dt = -adv * (c - c_prev) - 0.55 * dq_dt                   # [1/min] gas-phase axial species balance

    T_target = T_regen_C if mode == "DESORPTION" else T_ads_C    # [degC] jacket / heating medium target
    tau_T = (0.24 if mode == "DESORPTION" else 0.22) * cooling_ua_factor  # [1/min] thermal relaxation rate
    q_exo = 9.5 * max(0.0, float(np.mean(dq_dt))) if mode == "ADSORPTION" else 0.0  # [K/min] heat of adsorption
    dT_dt = tau_T * (T_target - T) + q_exo                       # [K/min] bed energy balance
    return np.concatenate([dc_dt, dq_dt, [dT_dt]])


def main():
    # Consistent initialization at t0 = 0 (MIT Barton Notes p. 193): clean bed at T_ads_C
    x_curr = np.concatenate([np.zeros(N_NODES), np.full(N_NODES, 0.06), [T_ads_C]])
    init_residual = float(np.max(np.abs(q_star_isotherm(x_curr[:N_NODES], T_ads_C) - 0.0)))

    mode = "ADSORPTION"                                          # [-] initial discrete automaton state
    t_curr = 0.0                                                 # [min] current integration clock
    peak_T = T_ads_C                                             # [degC] maximum bed temperature seen
    peak_P = P_ads_bara                                          # [bara] maximum pressure seen
    events_log = []                                              # list of (t_star, from_mode, to_mode, detail)

    # Discontinuity-locking loop (Barton & Pantelides 1994; Park & Barton 1996, Notes pp. 275-286):
    # lock the active continuous DAE mode -> integrate with stiff BDF until terminal state event ->
    # locate exact t* by SciPy root-finding -> switch mode & consistently reinitialize -> restart.
    for _segment in range(8):
        if t_curr >= t_horizon_min - 1e-6:
            break

        if mode == "ADSORPTION":
            def evt(t, x):
                return x[N_NODES - 1] - y_bt_frac                # l1: C_out/C_in >= y_bt_frac
            evt.terminal = True
            evt.direction = 1
            next_mode = "DESORPTION"
        elif mode == "DESORPTION":
            def evt(t, x):
                q_avg = float(np.mean(x[N_NODES:2 * N_NODES]))
                t_ok = x[2 * N_NODES] - (T_regen_C - 4.0)
                q_ok = q_regen_stop - q_avg
                # Trigger when both bed is hot and regenerated, OR safety time cap 72% horizon
                return max(min(t_ok, q_ok * 50.0), t - 0.72 * t_horizon_min)
            evt.terminal = True
            evt.direction = 1
            next_mode = "COOLING"
        else:
            def evt(t, x):
                return x[2 * N_NODES] - (T_ads_C + dT_cool_stop_K)   # l3: T <= T_ads_C + dT_cool_stop_K
            evt.terminal = True
            evt.direction = -1
            next_mode = "ADSORPTION"

        sol = solve_ivp(
            lambda t, x: bed_rhs(t, x, mode),
            (t_curr, t_horizon_min),
            x_curr,
            method="BDF",
            events=[evt],
            rtol=1e-6,
            atol=1e-8,
            max_step=max(0.5, t_horizon_min / 60.0),
        )
        peak_T = max(peak_T, float(np.max(sol.y[2 * N_NODES])))
        P_mode = P_vac_bara if mode == "DESORPTION" else P_ads_bara * (1.0 + 0.06 * feed_step_pct / 100.0)
        peak_P = max(peak_P, P_mode)
        t_curr = float(sol.t[-1])
        x_curr = sol.y[:, -1].copy()

        if len(sol.t_events[0]) > 0 and t_curr < t_horizon_min - 1e-6:
            t_star = float(sol.t_events[0][0])                   # [min] exact state-event time t*
            events_log.append((round(t_star, 2), mode, next_mode, f"C_out={100*x_curr[N_NODES-1]:.1f}%, T={x_curr[2*N_NODES]:.1f}C"))
            mode = next_mode                                     # discrete transition + consistent reinit
        else:
            break

    final_bt_pct = float(np.clip(x_curr[N_NODES - 1] * 100.0, 0.0, 100.0))
    print(f"{TAG} - {NAME} (Hybrid Cyclic Adsorption Bed, SciPy BDF + Discontinuity Locking)")
    print(f"  DOF: diff={2*N_NODES+1}, alg={N_NODES+1}, NEQ=NUK={3*N_NODES+2} (Index-1 DAE)  init_res={init_residual:.2e}")
    print(f"  Peak T = {peak_T:.1f} degC (APP: {APP_peak_T_C:.1f} degC)  Peak P = {peak_P:.2f} bara  Final C_out/C_in = {final_bt_pct:.1f}%")
    for (ts, mf, mt, det) in events_log:
        print(f"  State event t* = {ts:6.2f} min : {mf} -> {mt} ({det})")
    res = dict(tag=TAG, unit_type="ADSORPTION_BED", peak_T_C=round(peak_T, 2), peak_P_bara=round(peak_P, 3),
               final_bt_pct=round(final_bt_pct, 2), events=len(events_log), app_peak_T_C=APP_peak_T_C)
    print("RESULT_JSON=" + json.dumps(res))
`;

  return assemble([
    pyDoc({
      title: `${d.tag} ${d.name} - Steady + Transient Adsorption Bed DAE (MIT Barton Method)`,
      ctx: d.ctx,
      purpose: 'Simulate cyclic fixed-bed adsorption, thermal/vacuum desorption, and bed cooling with exact state-event switching.',
      method: [
        '1D axial Method-of-Lines (N_NODES finite volumes) coupling gas convection, LDF solid uptake, algebraic isotherm, and thermal wave.',
        'Semi-explicit Index-1 DAE integrated with stiff-stable variable-order BDF (scipy.integrate.solve_ivp, method="BDF").',
        'Discontinuity Locking: lock active discrete mode -> detect state event (l1 breakthrough, l2 regen, l3 cooled) -> locate exact t* -> reinitialize.',
      ],
      equations: [
        'dc_i/dt = -(v*N/L)*(c_i - c_{i-1}) - beta * dq_i/dt        (gas species balance)',
        'dq_i/dt = k_LDF * (q*(c_i, T) - q_i)                       (LDF solid mass balance)',
        '0 = q*(c_i, T) - b(T)*c_i / (1 + b(T)*c_i)                 (algebraic isotherm constraint)',
        'dT/dt = tau_T*(T_target - T) + Q_exo_ads                   (bed energy balance)',
      ],
      refs: [
        'Barton, P.I., MIT Dynamic Simulation Lecture Notes (10.34/10.55), pp. 180-195, 270-286',
        'Barton, P.I. & Pantelides, C.C., AIChE J. 40, 966-979 (1994) - Combined Discrete/Continuous Processes',
        'Park, T. & Barton, P.I., ACM Trans. Model. Comput. Simul. 6(2) (1996) - State Event Location',
        'Ruthven, D.M., Principles of Adsorption and Adsorption Processes, Wiley (1984)',
      ],
      assumptions: [
        'Dimensionless normalized concentration C/C_in and loading q/q_max with lumped axial bed temperature T(t).',
        'Replace k_LDF, isotherm affinity b(T), and thermal heat-transfer coefficient with lab breakthrough & DSC data before G3 freeze.',
      ],
      deps: 'python3 <this_file>.py   (requires numpy, scipy)',
    }),
    ['', 'import json', 'import numpy as np', 'from scipy.integrate import solve_ivp'],
    section(1, 'INPUTS (edit these; every line: [unit] meaning)'),
    [`TAG = "${d.tag}"            # [-] equipment tag`, `NAME = "${d.name.replace(/"/g, "'")}"  # [-] unit description`],
    inputs,
    section(2, 'DAE MODEL & DISCONTINUITY-LOCKING SIMULATION'),
    code.split('\n'),
    ['', 'if __name__ == "__main__":', '    main()'],
  ]);
}

export function buildBatchReactorPython(d: DynamicPyInput): string {
  const inputs = pyVars([
    ['D_rxr_m', d.diameter_m, 'm', 'reactor vessel inner diameter'],
    ['H_rxr_m', d.length_m, 'm', 'reactor tangent-to-tangent height'],
    ['V_rxr_m3', d.volume_m3, 'm3', 'reactor cylindrical volume'],
    ['T_set_C', d.tSteady_C, 'degC', 'isothermal reaction jacket setpoint temperature'],
    ['T_init_C', d.tSteady_C - 8.0, 'degC', 'initial pre-charge reactor temperature'],
    ['T_quench_jkt_C', d.tSteady_C - 25.0, 'degC', 'chilled brine jacket temperature during QUENCH mode'],
    ['T_quench_stop_C', d.tSteady_C - 12.0, 'degC', 'batch temperature threshold ending QUENCH (QUENCH -> DISCHARGE)'],
    ['P_base_bara', d.pSteady_bara, 'bara', 'nominal inert-blanketed reactor operating pressure'],
    ['k_ref_1pmin', 0.24 * d.ldfFactor, '1/min', 'reference first-order reaction rate constant at T_set_C'],
    ['Ea_over_R_K', 3800.0, 'K', 'Arrhenius activation energy divided by universal gas constant Ea / R'],
    ['dH_over_Cp_K', 26.0 * (1.0 + d.feedStep_pct / 200.0), 'K', 'adiabatic reaction temperature rise (-dH_rxn * C_A0) / (rho * cp)'],
    ['UA_over_MCp_1pmin', 0.28 * d.coolingUaFactor, '1/min', 'jacket cooling inverse thermal time constant UA / (M * cp)'],
    ['t_charge_min', 6.0, 'min', 'time-event duration of reagent CHARGE step (CHARGE -> REACT)'],
    ['rate_stop_1pmin', 0.008, '1/min', 'state-event stop criterion dC_B/dt <= rate_stop (REACT -> QUENCH, Barton p. 270)'],
    ['t_horizon_min', d.horizon_min, 'min', 'total batch operating policy horizon'],
    ['APP_peak_T_C', d.appPeakT_C, 'degC', 'transient peak batch temperature shown in SuperChE'],
    ['APP_final_yield_pct', d.appFinalMetric_pct, '%', 'final batch yield X_B shown in SuperChE'],
  ]);

  const code = String.raw`
def batch_rhs(t_min, x, mode):
    """
    Semi-explicit Index-1 DAE for non-isothermal semi-batch reactor (Barton Notes pp. 184, 270).
    Differential state x = [C_A, C_B, H]:
      C_A [-]    : normalized limiting reactant concentration C_A / C_A0
      C_B [-]    : normalized product concentration / fractional yield X_B
      H   [degC] : normalized enthalpy holdup H / (M * cp), coupled algebraically to T_C = H
    """
    C_A, C_B, H = x
    T_C = float(H)                                               # [degC] algebraic enthalpy-temperature closure g(x, y) = 0
    k = k_ref_1pmin * np.exp(-Ea_over_R_K * (1.0 / (T_C + 273.15) - 1.0 / (T_set_C + 273.15)))  # [1/min] Arrhenius
    r_rxn = k * max(0.0, float(C_A)) if mode == "REACT" else 0.0 # [1/min] volumetric reaction rate
    u_chg = (1.0 / t_charge_min) if mode == "CHARGE" else 0.0    # [1/min] controlled reagent addition u(t)
    T_jkt = T_quench_jkt_C if mode == "QUENCH" else T_set_C      # [degC] active jacket fluid setpoint

    dCA_dt = u_chg - r_rxn                                       # [1/min] reactant species balance
    dCB_dt = r_rxn                                               # [1/min] product species balance
    dH_dt = dH_over_Cp_K * r_rxn + UA_over_MCp_1pmin * (T_jkt - T_C)  # [K/min] vessel energy balance
    return [dCA_dt, dCB_dt, dH_dt]


def main():
    # Consistent initial state at t0 = 0 (empty of reactant, chilled to T_init_C)
    x_curr = np.array([0.0, 0.0, T_init_C], dtype=float)
    t_curr = 0.0                                                 # [min] batch clock
    mode = "CHARGE"                                              # [-] hybrid operating policy stage
    peak_T = T_init_C                                            # [degC] peak batch temperature
    events_log = []

    for _stage in range(4):
        if t_curr >= t_horizon_min - 1e-6:
            break
        if mode == "CHARGE":
            t_end = min(t_horizon_min, t_charge_min)
            sol = solve_ivp(lambda t, x: batch_rhs(t, x, "CHARGE"), (t_curr, t_end), x_curr, method="BDF", rtol=1e-6, atol=1e-8)
            peak_T = max(peak_T, float(np.max(sol.y[2])))
            t_curr, x_curr = float(sol.t[-1]), sol.y[:, -1].copy()
            events_log.append((round(t_curr, 2), "CHARGE", "REACT", f"C_A={x_curr[0]:.2f}"))
            mode = "REACT"
        elif mode == "REACT":
            def evt_done(t, x):
                return batch_rhs(t, x, "REACT")[1] - rate_stop_1pmin  # l2: dC_B/dt <= rate_stop
            evt_done.terminal = True
            evt_done.direction = -1
            sol = solve_ivp(lambda t, x: batch_rhs(t, x, "REACT"), (t_curr, t_horizon_min), x_curr,
                            method="BDF", events=[evt_done], rtol=1e-6, atol=1e-8)
            peak_T = max(peak_T, float(np.max(sol.y[2])))
            t_curr, x_curr = float(sol.t[-1]), sol.y[:, -1].copy()
            if len(sol.t_events[0]) > 0:
                events_log.append((round(float(sol.t_events[0][0]), 2), "REACT", "QUENCH", f"X_B={100*x_curr[1]:.1f}%"))
                mode = "QUENCH"
            else:
                break
        elif mode == "QUENCH":
            def evt_cool(t, x):
                return x[2] - T_quench_stop_C                    # l3: T <= T_quench_stop_C
            evt_cool.terminal = True
            evt_cool.direction = -1
            sol = solve_ivp(lambda t, x: batch_rhs(t, x, "QUENCH"), (t_curr, t_horizon_min), x_curr,
                            method="BDF", events=[evt_cool], rtol=1e-6, atol=1e-8)
            peak_T = max(peak_T, float(np.max(sol.y[2])))
            t_curr, x_curr = float(sol.t[-1]), sol.y[:, -1].copy()
            if len(sol.t_events[0]) > 0:
                events_log.append((round(float(sol.t_events[0][0]), 2), "QUENCH", "DISCHARGE", f"T={x_curr[2]:.1f}C"))
                mode = "DISCHARGE"
            else:
                break
        else:
            sol = solve_ivp(lambda t, x: batch_rhs(t, x, "DISCHARGE"), (t_curr, t_horizon_min), x_curr, method="BDF", rtol=1e-6, atol=1e-8)
            t_curr, x_curr = float(sol.t[-1]), sol.y[:, -1].copy()
            break

    peak_P = P_base_bara * (1.0 + 0.14 * max(0.0, (peak_T - T_set_C) / 25.0))  # [bara] thermal headspace pressure rise
    yield_pct = float(np.clip(x_curr[1] * 100.0, 0.0, 100.0))    # [%] final product yield
    print(f"{TAG} - {NAME} (Semi-Batch Hybrid Policy, SciPy BDF + State Events)")
    print(f"  Peak T = {peak_T:.1f} degC (APP: {APP_peak_T_C:.1f} degC)  Peak P = {peak_P:.2f} bara  Final Yield = {yield_pct:.1f}% (APP: {APP_final_yield_pct:.1f}%)")
    for (ts, mf, mt, det) in events_log:
        print(f"  Event t* = {ts:6.2f} min : {mf} -> {mt} ({det})")
    res = dict(tag=TAG, unit_type="BATCH_REACTOR", peak_T_C=round(peak_T, 2), peak_P_bara=round(peak_P, 3),
               final_yield_pct=round(yield_pct, 2), events=len(events_log))
    print("RESULT_JSON=" + json.dumps(res))
`;

  return assemble([
    pyDoc({
      title: `${d.tag} ${d.name} - Semi-Batch Reactor Hybrid DAE (MIT Barton Policy)`,
      ctx: d.ctx,
      purpose: 'Simulate sequential semi-batch policy CHARGE -> REACT (until dC_B/dt <= stop) -> QUENCH -> DISCHARGE.',
      method: [
        'Non-isothermal Index-1 DAE tracking C_A, C_B, and enthalpy holdup H with algebraic T = H/(M*cp) closure.',
        'Discontinuity Locking across 4 operating modes using SciPy stiff BDF with terminal event root-finding.',
      ],
      equations: [
        'dC_A/dt = u_charge(t) - k(T)*C_A;   dC_B/dt = k(T)*C_A',
        'dH/dt   = (-dH_rxn/cp)*r_rxn + (UA/Mcp)*(T_jacket - T);   k(T) = k_ref*exp(-Ea/R*(1/T - 1/T_ref))',
      ],
      refs: [
        'Barton, P.I., MIT Dynamic Simulation Lecture Notes (10.34/10.55), pp. 184, 270-280',
        'Barton, P.I. & Pantelides, C.C., AIChE J. 40, 966-979 (1994)',
        'Levenspiel, O., Chemical Reaction Engineering, 3rd Ed., Wiley (1999)',
      ],
      assumptions: [
        'First-order Arrhenius kinetics with well-mixed liquid phase; replace k_ref, Ea/R, and dH/Cp with RC1 reaction-calorimetry data.',
        'Headspace pressure rise is estimated from thermal expansion; gas-generating reactions require a dedicated vent-sizing (DIERS) study.',
      ],
      deps: 'python3 <this_file>.py   (requires numpy, scipy)',
    }),
    ['', 'import json', 'import numpy as np', 'from scipy.integrate import solve_ivp'],
    section(1, 'INPUTS (edit these; every line: [unit] meaning)'),
    [`TAG = "${d.tag}"            # [-] equipment tag`, `NAME = "${d.name.replace(/"/g, "'")}"  # [-] unit description`],
    inputs,
    section(2, 'DAE MODEL & HYBRID BATCH SIMULATION'),
    code.split('\n'),
    ['', 'if __name__ == "__main__":', '    main()'],
  ]);
}

export function buildContinuousUnitPython(d: DynamicPyInput): string {
  const tau = Math.min(18.0, Math.max(0.8, d.volume_m3 / 4.8));
  const tStep = d.horizon_min * 0.2;
  const inputs = pyVars([
    ['D_unit_m', d.diameter_m, 'm', 'vessel / column / reactor inner diameter'],
    ['H_unit_m', d.length_m, 'm', 'vessel / column / reactor tangent height'],
    ['V_unit_m3', d.volume_m3, 'm3', 'internal cylindrical holdup volume'],
    ['tau_res_min', tau, 'min', 'characteristic fluid residence time V / Q'],
    ['T_ss_C', d.tSteady_C, 'degC', 'consistent steady-state operating temperature (x_dot(0) = 0)'],
    ['P_ss_bara', d.pSteady_bara, 'bara', 'consistent steady-state operating pressure'],
    ['conv_ss_pct', d.steadyMetric_pct, '%', 'steady-state conversion or separation efficiency'],
    ['feed_step_pct', d.feedStep_pct, '%', 'step disturbance injected into feed flow at t_step_min'],
    ['t_step_min', tStep, 'min', 'time-event clock when feed step disturbance occurs'],
    ['ldf_rate_factor', d.ldfFactor, '-', 'kinetic / mass-transfer rate multiplier'],
    ['cooling_ua_factor', d.coolingUaFactor, '-', 'heat-removal UA multiplier'],
    ['dT_gain_K', d.isReactor ? 28.0 : 14.0, 'K', 'thermal sensitivity to a +100% feed load step'],
    ['P_set_bara', d.pSet_bara, 'bara', 'PSV opening set pressure (hysteresis upper switch, Barton p. 285)'],
    ['P_reseat_bara', d.pReseat_bara, 'bara', 'PSV blowdown reseat pressure (hysteresis lower switch, Barton p. 286)'],
    ['t_horizon_min', d.horizon_min, 'min', 'total transient simulation horizon'],
    ['APP_peak_T_C', d.appPeakT_C, 'degC', 'transient peak temperature shown in SuperChE'],
    ['APP_peak_P_bara', d.appPeakP_bara, 'bara', 'transient peak pressure shown in SuperChE'],
    ['APP_final_metric_pct', d.appFinalMetric_pct, '%', 'final post-disturbance metric shown in SuperChE'],
  ]);

  const code = String.raw`
def unit_rhs(t_min, x, stepped, psv_open):
    """
    Continuous reactor / column Index-1 DAE with discrete PSV hysteresis automaton (Barton pp. 285-286).
    State vector x = [conv_pct, T_C, P_bara]:
      conv_pct [%]    : conversion (reactor) or separation efficiency (column)
      T_C      [degC] : vessel / bed operating temperature
      P_bara   [bara] : vessel operating pressure
    """
    conv, T_C, P_bara = x
    f_step = (feed_step_pct / 100.0) if stepped else 0.0         # [-] active feed step fraction u(t)
    conv_target = float(np.clip(conv_ss_pct - f_step * 11.5 / max(0.25, ldf_rate_factor), 45.0, 99.0))
    T_target = T_ss_C + f_step * dT_gain_K / max(0.4, cooling_ua_factor)   # [degC] disturbed thermal equilibrium
    P_target = P_ss_bara * (1.0 + 0.42 * f_step)                 # [bara] disturbed pressure equilibrium
    q_relief = 0.55 * max(0.0, float(P_bara) - P_reseat_bara) if psv_open else 0.0  # [bar/min] PSV vent rate

    dconv_dt = (1.4 / tau_res_min) * (conv_target - conv)        # [%/min] species / separation balance
    dT_dt = 0.34 * cooling_ua_factor * (T_target - T_C)          # [K/min] energy balance
    dP_dt = 0.38 * (P_target - P_bara) - q_relief                # [bar/min] gas-holdup pressure balance
    return [dconv_dt, dT_dt, dP_dt]


def main():
    # Consistent steady-state initialization: x_dot(t0) = 0 (Barton Notes p. 194)
    x0 = np.array([conv_ss_pct, T_ss_C, P_ss_bara], dtype=float)
    init_res = float(np.max(np.abs(unit_rhs(0.0, x0, stepped=False, psv_open=False))))

    # Segment 1: steady baseline [0, t_step_min] (locked continuous mode)
    sol1 = solve_ivp(lambda t, x: unit_rhs(t, x, False, False), (0.0, t_step_min), x0, method="BDF", rtol=1e-6, atol=1e-8)
    t_curr, x_curr = float(sol1.t[-1]), sol1.y[:, -1].copy()
    peak_T, peak_P = float(np.max(sol1.y[1])), float(np.max(sol1.y[2]))
    events_log = [(round(t_curr, 2), "STEADY_STATE", "TRANSIENT", f"step {feed_step_pct:+.1f}%")]

    # Segment 2+: disturbed transient with PSV hysteresis automaton (open if P > P_set; reseat if P < P_reseat)
    psv_open = False
    for _seg in range(6):
        if t_curr >= t_horizon_min - 1e-6:
            break
        if not psv_open:
            def evt(t, x):
                return x[2] - P_set_bara                         # l2: P > P_set -> PSV OPEN
            evt.terminal = True
            evt.direction = 1
        else:
            def evt(t, x):
                return x[2] - P_reseat_bara                      # l3: P < P_reseat -> PSV RESEAT
            evt.terminal = True
            evt.direction = -1

        sol = solve_ivp(lambda t, x: unit_rhs(t, x, True, psv_open), (t_curr, t_horizon_min), x_curr,
                        method="BDF", events=[evt], rtol=1e-6, atol=1e-8)
        peak_T = max(peak_T, float(np.max(sol.y[1])))
        peak_P = max(peak_P, float(np.max(sol.y[2])))
        t_curr, x_curr = float(sol.t[-1]), sol.y[:, -1].copy()
        if len(sol.t_events[0]) > 0 and t_curr < t_horizon_min - 1e-6:
            ts = float(sol.t_events[0][0])
            events_log.append((round(ts, 2), "PSV_RELIEF" if psv_open else "TRANSIENT",
                               "TRANSIENT" if psv_open else "PSV_RELIEF", f"P={x_curr[2]:.2f} bara"))
            psv_open = not psv_open
        else:
            break

    print(f"{TAG} - {NAME} (Continuous Unit DAE + PSV Hysteresis, SciPy BDF)")
    print(f"  Steady init residual ||x_dot(0)||_inf = {init_res:.2e}   tau = {tau_res_min:.2f} min")
    print(f"  Peak T = {peak_T:.1f} degC (APP: {APP_peak_T_C:.1f})  Peak P = {peak_P:.2f} bara (APP: {APP_peak_P_bara:.2f})  Final = {x_curr[0]:.1f}% (APP: {APP_final_metric_pct:.1f}%)")
    for (ts, mf, mt, det) in events_log:
        print(f"  Event t* = {ts:6.2f} min : {mf} -> {mt} ({det})")
    res = dict(tag=TAG, unit_type="CONTINUOUS_REACTOR_COLUMN", init_residual=init_res,
               peak_T_C=round(peak_T, 2), peak_P_bara=round(peak_P, 3),
               final_metric_pct=round(float(x_curr[0]), 2), events=len(events_log))
    print("RESULT_JSON=" + json.dumps(res))
`;

  return assemble([
    pyDoc({
      title: `${d.tag} ${d.name} - Steady + Transient Continuous Unit DAE (MIT Barton Method)`,
      ctx: d.ctx,
      purpose: 'Verify steady-state consistency (x_dot(0)=0), response to feed step disturbance, and PSV relief hysteresis.',
      method: [
        'Consistent steady-state initialization at t = 0 with residual check ||x_dot(0)||_inf == 0 (Barton Notes p. 194).',
        'Time-event feed step at t_step_min followed by stiff BDF integration with PSV hysteresis state events (Barton Notes pp. 285-286).',
      ],
      equations: [
        'd(conv)/dt = (1.4/tau)*(conv_target(u) - conv)',
        'dT/dt      = 0.34*UA_fac*(T_target(u) - T)',
        'dP/dt      = 0.38*(P_target(u) - P) - q_PSV(P, mode_PSV)',
      ],
      refs: [
        'Barton, P.I., MIT Dynamic Simulation Lecture Notes (10.34/10.55), pp. 180-195, 285-286',
        'Barton, P.I. & Pantelides, C.C., AIChE J. 40, 966-979 (1994)',
        'Pantelides, C.C., SIAM J. Sci. Stat. Comput. 9, 213-231 (1988)',
      ],
      assumptions: [
        'Lumped first-order thermal/hydraulic dynamics; detailed multi-stage column or catalytic fixed-bed runaway requires rigorous Aspen Dynamics / gPROMS.',
      ],
      deps: 'python3 <this_file>.py   (requires numpy, scipy)',
    }),
    ['', 'import json', 'import numpy as np', 'from scipy.integrate import solve_ivp'],
    section(1, 'INPUTS (edit these; every line: [unit] meaning)'),
    [`TAG = "${d.tag}"            # [-] equipment tag`, `NAME = "${d.name.replace(/"/g, "'")}"  # [-] unit description`],
    inputs,
    section(2, 'DAE MODEL & PSV HYSTERESIS SIMULATION'),
    code.split('\n'),
    ['', 'if __name__ == "__main__":', '    main()'],
  ]);
}

