import {
  CheckSeverity,
  ClashItem,
  EquipmentNode,
  PipeRouteOverride,
  PipeStressResult,
  PipeSupport,
  PipeSupportType,
  StreamEdge,
  Vec3,
} from './types';

function r(n: number, d = 2): number {
  const f = Math.pow(10, d);
  return Math.round(n * f) / f;
}

function dist3(a: Vec3, b: Vec3): number {
  return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
}

function lerp3(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: r(a.x + (b.x - a.x) * t, 2),
    y: r(a.y + (b.y - a.y) * t, 2),
    z: r(a.z + (b.z - a.z) * t, 2),
  };
}

/**
 * Computes exact 3D orthogonal pipe waypoints between two equipment nodes,
 * applying any manual route offsets, rack elevation shifts, or Thermal Expansion U-Loops.
 */
export function buildPipeWaypoints(
  streamId: string,
  fromEq: EquipmentNode,
  toEq: EquipmentNode,
  isReliefLine: boolean,
  override?: PipeRouteOverride
): { waypoints: Vec3[]; length_m: number; elbowCount: number; hasExpansionLoop: boolean } {
  if (override?.customWaypoints && override.customWaypoints.length >= 2) {
    const pts = override.customWaypoints;
    let len = 0;
    for (let i = 0; i < pts.length - 1; i++) len += dist3(pts[i], pts[i + 1]);
    return {
      waypoints: pts,
      length_m: r(Math.max(2, len), 1),
      elbowCount: Math.max(0, pts.length - 2),
      hasExpansionLoop: override.hasExpansionLoop ?? false,
    };
  }

  const idx = parseInt(streamId.replace('S-', ''), 10) || 1;
  const startY =
    fromEq.kind === 'column'
      ? Math.min(fromEq.geometry.height_m ? fromEq.geometry.height_m * 0.55 : 4, 7.5)
      : fromEq.position.y + Math.min(2.2, fromEq.geometry.boundingBox.height * 0.65);

  const endY =
    toEq.kind === 'psv'
      ? toEq.position.y + 0.3
      : toEq.kind === 'column'
      ? Math.min(toEq.geometry.height_m ? toEq.geometry.height_m * 0.65 : 5, 8.5)
      : toEq.position.y + Math.min(2.2, toEq.geometry.boundingBox.height * 0.65);

  const rackOffset = override?.rackElevationOffset_m ?? 0;
  const latOffset = override?.lateralOffset_m ?? 0;
  const baseRackY = isReliefLine ? Math.max(startY, endY) : 2.7 + (idx % 5) * 0.58;
  const rackY = r(Math.max(1.2, baseRackY + rackOffset), 2);
  const midX = r((fromEq.position.x + toEq.position.x) / 2 + ((idx % 3) - 1) * 0.75 + latOffset, 2);

  const rawPts: Vec3[] = [
    { x: fromEq.position.x, y: r(startY, 2), z: fromEq.position.z },
    { x: fromEq.position.x, y: rackY, z: fromEq.position.z },
    { x: midX, y: rackY, z: fromEq.position.z },
    { x: midX, y: rackY, z: toEq.position.z },
    { x: toEq.position.x, y: rackY, z: toEq.position.z },
    { x: toEq.position.x, y: r(endY, 2), z: toEq.position.z },
  ];

  // Clean degenerate duplicate points
  const pts: Vec3[] = [rawPts[0]];
  for (let i = 1; i < rawPts.length; i++) {
    if (dist3(pts[pts.length - 1], rawPts[i]) > 0.15) {
      pts.push(rawPts[i]);
    }
  }

  // Insert a real 3D Thermal Expansion U-Loop on the longest horizontal segment if enabled!
  const hasExpansionLoop = override?.hasExpansionLoop ?? false;
  if (hasExpansionLoop && pts.length >= 3) {
    let bestSeg = 1;
    let bestLen = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (Math.abs(a.y - b.y) < 0.05) {
        const l = dist3(a, b);
        if (l > bestLen) {
          bestLen = l;
          bestSeg = i;
        }
      }
    }
    if (bestLen >= 2.2) {
      const a = pts[bestSeg];
      const b = pts[bestSeg + 1];
      const p1 = lerp3(a, b, 0.32);
      const p4 = lerp3(a, b, 0.68);
      // Offset loop upward (+1.8m) or laterally (+2.0m) perpendicular to segment
      const isAlongX = Math.abs(b.x - a.x) >= Math.abs(b.z - a.z);
      const loopDepth = 2.0;
      const p2: Vec3 = isAlongX
        ? { x: p1.x, y: r(p1.y + loopDepth, 2), z: p1.z }
        : { x: r(p1.x + loopDepth, 2), y: p1.y, z: p1.z };
      const p3: Vec3 = isAlongX
        ? { x: p4.x, y: r(p4.y + loopDepth, 2), z: p4.z }
        : { x: r(p4.x + loopDepth, 2), y: p4.y, z: p4.z };
      pts.splice(bestSeg + 1, 0, p1, p2, p3, p4);
    }
  }

  let totalLen = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    totalLen += dist3(pts[i], pts[i + 1]);
  }

  return {
    waypoints: pts,
    length_m: r(Math.max(2.5, totalLen), 1),
    elbowCount: Math.max(0, pts.length - 2),
    hasExpansionLoop,
  };
}

/**
 * Generates baseline pipe supports (Resting Shoes / Guides / Spring Hangers) plus user-added supports.
 */
export function buildPipeSupports(
  streamId: string,
  waypoints: Vec3[],
  nps: number,
  temp_C: number,
  override?: PipeRouteOverride
): PipeSupport[] {
  const supports: PipeSupport[] = [];
  const unitWeight_kNm = Math.max(0.25, nps * 0.14); // approx steel + fluid + insulation kN/m
  const isHotOrCryo = Math.abs(temp_C - 21) > 70;

  let supIdx = 1;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const segLen = dist3(a, b);
    const isHoriz = Math.abs(a.y - b.y) < 0.08;
    if (isHoriz && segLen >= 4.0) {
      const count = Math.max(1, Math.floor(segLen / 5.5));
      for (let k = 1; k <= count; k++) {
        const t = k / (count + 1);
        const type: PipeSupportType =
          isHotOrCryo && k === 1 ? 'SPRING' : k % 2 === 0 ? 'GUIDE' : 'SHOE';
        supports.push({
          id: `${streamId}-SUP-${supIdx++}`,
          streamId,
          type,
          position: lerp3(a, b, t),
          segmentIndex: i,
          t,
          load_kN: r(unitWeight_kNm * (segLen / (count + 1)), 1),
        });
      }
    }
  }

  // Add user-placed custom supports
  if (override?.extraSupports) {
    for (const ex of override.extraSupports) {
      const segIdx = Math.min(Math.max(0, ex.segmentIndex), Math.max(0, waypoints.length - 2));
      const a = waypoints[segIdx];
      const b = waypoints[segIdx + 1];
      if (!a || !b) continue;
      supports.push({
        id: `${streamId}-SUP-${supIdx++}`,
        streamId,
        type: ex.type,
        position: lerp3(a, b, ex.t),
        segmentIndex: segIdx,
        t: ex.t,
        load_kN: r(unitWeight_kNm * 3.5, 1),
      });
    }
  }

  return supports;
}

/**
 * Analytical ASME B31.3 Piping Stress & WRC-107 Nozzle Load Screening Engine.
 * Responds live to operating temperature (including -28°C cryo & 140°C steam),
 * pressure, pipe schedule, 3D span between supports, U-loops, and Anchor vs Spring supports.
 */
export function evaluatePipeStress(params: {
  streamId: string;
  pipeSpec: string;
  nps: number;
  temp_C: number;
  pressure_bara: number;
  length_m: number;
  waypoints: Vec3[];
  supports: PipeSupport[];
  hasExpansionLoop: boolean;
}): PipeStressResult {
  const { streamId, pipeSpec, nps, temp_C, pressure_bara, length_m, waypoints, supports, hasExpansionLoop } = params;

  const isSS = pipeSpec.includes('SS') || pipeSpec.includes('LTCS');
  const is900 = pipeSpec.includes('900');
  const is300 = pipeSpec.includes('300');

  // Thermal expansion coefficient alpha (10^-6 / °C) & Young's Modulus E (MPa)
  const alpha = isSS ? 16.5e-6 : 11.7e-6;
  const E_MPa = isSS ? 193000 : 200000;
  const deltaT = temp_C - 21; // relative to 21°C installation ambient
  const thermalGrowth_mm = r(alpha * length_m * deltaT * 1000, 1);

  // Pipe geometry (OD & wall thickness from schedule)
  const OD_mm = nps * 25.4 + (nps >= 14 ? 0 : 12);
  const wall_mm =
    nps > 60 && pressure_bara < 3.0
      ? Math.min(18.0, 6.0 + nps * 0.02) // Large low-pressure air/flue-gas fabricated plate duct wall
      : is900
      ? Math.max(9.5, Math.min(65, nps * 1.45))
      : is300
      ? Math.max(6.0, Math.min(45, nps * 0.72))
      : Math.max(4.5, Math.min(28, nps * 0.45));
  const ID_mm = Math.max(20, OD_mm - 2 * wall_mm);
  const Z_mm3 = (Math.PI * (Math.pow(OD_mm, 4) - Math.pow(ID_mm, 4))) / (32 * OD_mm);

  // Compute maximum unsupported horizontal span
  let maxSpan_m = 3.0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    if (Math.abs(a.y - b.y) < 0.08) {
      const segLen = dist3(a, b);
      const segSups = supports.filter((s) => s.segmentIndex === i).length;
      const span = segLen / (segSups + 1);
      if (span > maxSpan_m) maxSpan_m = span;
    }
  }
  const allowableSpan_m = r(Math.min(10.5, 3.2 + Math.sqrt(nps) * 1.35), 1);

  // ASME B31.3 Allowable Stresses (MPa)
  const Sc_MPa = isSS ? 138 : 138;
  const Sh_MPa = isSS
    ? temp_C > 120
      ? 124
      : 135
    : temp_C > 120
    ? 126
    : 138;
  const SA_MPa = r(1.25 * Sc_MPa + 0.25 * Sh_MPa, 1); // ~206 MPa (f=1.0)

  // 1. Sustained Stress S_L = P_gauge*D/(4*t) + 0.75*i*M_w/Z
  const isLargeLpDuct = nps > 60 && pressure_bara < 3.0;
  const P_MPa = Math.max(0.01, pressure_bara - 1.013) * 0.1;
  const axialPressureStress = (P_MPa * OD_mm) / (4 * wall_mm);
  const w_Nmm = isLargeLpDuct ? Math.max(2.0, nps * 0.04) : Math.max(0.25, nps * 0.14); // N/mm
  const Mw_Nmm = (w_Nmm * Math.pow(maxSpan_m * 1000, 2)) / 10;
  const bendingSustained = (0.75 * 1.35 * Mw_Nmm) / Math.max(1000, Z_mm3);
  const sustainedStress_MPa = r(axialPressureStress + bendingSustained, 1);
  const sustainedRatio = r(sustainedStress_MPa / Sh_MPa, 2);

  // 2. Thermal Expansion Stress S_E (Guided Cantilever approximation; large LP ducts use EJMA/SMACNA expansion joints)
  const anchorCount = supports.filter((s) => s.type === 'ANCHOR').length;
  const springCount = supports.filter((s) => s.type === 'SPRING').length;
  const baseLeg_m = Math.max(2.2, length_m * 0.22);
  const effectiveLeg_m =
    (hasExpansionLoop ? baseLeg_m * 1.85 : baseLeg_m) *
    (1 + springCount * 0.12) /
    (1 + anchorCount * 0.35);

  const absDelta_mm = Math.abs(thermalGrowth_mm);
  // ASME B31.3 elbow SIF ~ 1.65; guided cantilever: S_E = i * (3 * E * OD * delta) / (2 * L_eff^2)
  const ductFlexFactor = isLargeLpDuct ? 0.05 : 1.0;
  const rawExpansion =
    (ductFlexFactor * 1.65 * 3 * E_MPa * OD_mm * absDelta_mm) / (2 * Math.pow(effectiveLeg_m * 1000, 2));
  // Clamp to realistic upper scale while remaining strictly responsive to U-loops & supports
  const expansionStress_MPa = r(Math.min(340, rawExpansion), 1);
  const expansionRatio = r(expansionStress_MPa / SA_MPa, 2);

  // 3. WRC-107 / API Nozzle Load Screening Ratio
  const nozzleLoadRatio = r(
    Math.min(
      1.65,
      expansionRatio * 0.88 + (pressure_bara > 70 ? 0.15 : 0.05) + anchorCount * 0.12 - (hasExpansionLoop ? 0.22 : 0)
    ),
    2
  );

  const governingRatio = r(Math.max(sustainedRatio, expansionRatio, nozzleLoadRatio), 2);

  let status: CheckSeverity = 'ok';
  let recommendation = 'Passes ASME B31.3 sustained, thermal expansion, and WRC-107 nozzle checks.';

  if (governingRatio > 1.0) {
    status = 'critical';
    recommendation =
      expansionRatio >= sustainedRatio
        ? `Overstressed thermally (${expansionStress_MPa} MPa > ${SA_MPa} MPa). Insert Thermal Expansion U-Loop or add Spring Hanger.`
        : `Excessive pipe span (${r(maxSpan_m, 1)}m) or pressure stress. Add Resting Shoe / Guide support.`;
  } else if (governingRatio > 0.75) {
    status = 'warning';
    recommendation =
      nozzleLoadRatio > 0.75
        ? 'Nozzle thermal reaction approaching WRC-107 limit — consider adding a Thermal U-Loop or Spring Hanger.'
        : 'Operating above 75% B31.3 stress utilization; monitor thermal growth.';
  }

  return {
    streamId,
    thermalGrowth_mm,
    sustainedStress_MPa,
    allowableHot_MPa: Sh_MPa,
    sustainedRatio,
    expansionStress_MPa,
    allowableExpansion_MPa: SA_MPa,
    expansionRatio,
    nozzleLoadRatio: Math.max(0.05, nozzleLoadRatio),
    maxSpan_m: r(maxSpan_m, 1),
    allowableSpan_m,
    governingRatio,
    status,
    recommendation,
  };
}

// Minimum 3D distance between two line segments P1-P2 and Q1-Q2
function segmentToSegmentDist(
  p1: Vec3,
  p2: Vec3,
  q1: Vec3,
  q2: Vec3
): { dist: number; mid: Vec3 } {
  const ux = p2.x - p1.x;
  const uy = p2.y - p1.y;
  const uz = p2.z - p1.z;
  const vx = q2.x - q1.x;
  const vy = q2.y - q1.y;
  const vz = q2.z - q1.z;
  const wx = p1.x - q1.x;
  const wy = p1.y - q1.y;
  const wz = p1.z - q1.z;

  const a = ux * ux + uy * uy + uz * uz;
  const b = ux * vx + uy * vy + uz * vz;
  const c = vx * vx + vy * vy + vz * vz;
  const d = ux * wx + uy * wy + uz * wz;
  const e = vx * wx + vy * wy + vz * wz;
  const D = a * c - b * b;

  let sc: number;
  let tc: number;

  if (D < 1e-6) {
    sc = 0;
    tc = b > c ? d / b : e / Math.max(1e-6, c);
  } else {
    sc = (b * e - c * d) / D;
    tc = (a * e - b * d) / D;
  }

  sc = Math.max(0, Math.min(1, sc));
  tc = Math.max(0, Math.min(1, tc));

  const cp: Vec3 = { x: p1.x + sc * ux, y: p1.y + sc * uy, z: p1.z + sc * uz };
  const cq: Vec3 = { x: q1.x + tc * vx, y: q1.y + tc * vy, z: q1.z + tc * vz };

  return {
    dist: dist3(cp, cq),
    mid: { x: r((cp.x + cq.x) / 2, 2), y: r((cp.y + cq.y) / 2, 2), z: r((cp.z + cq.z) / 2, 2) },
  };
}

// Minimum distance from segment to an Axis-Aligned Bounding Box (AABB)
function segmentToBoxDist(
  a: Vec3,
  b: Vec3,
  boxMin: Vec3,
  boxMax: Vec3
): { dist: number; point: Vec3 } {
  // Sample 7 points along segment for fast, deterministic AABB clearance check
  let bestDist = Infinity;
  let bestPt = a;
  for (let k = 0; k <= 6; k++) {
    const t = k / 6;
    const px = a.x + (b.x - a.x) * t;
    const py = a.y + (b.y - a.y) * t;
    const pz = a.z + (b.z - a.z) * t;

    const cx = Math.max(boxMin.x, Math.min(px, boxMax.x));
    const cy = Math.max(boxMin.y, Math.min(py, boxMax.y));
    const cz = Math.max(boxMin.z, Math.min(pz, boxMax.z));

    const d = Math.hypot(px - cx, py - cy, pz - cz);
    if (d < bestDist) {
      bestDist = d;
      bestPt = { x: r(px, 2), y: r(py, 2), z: r(pz, 2) };
    }
  }
  return { dist: bestDist, point: bestPt };
}

/**
 * Real-Time 3D Clash Detection across all Pipe Runs and Equipment Envelopes.
 * Detects both Hard Clashes (solid interference) and Soft Clashes (clearance < 0.18m).
 */
export function detectPlantClashes(
  equipment: EquipmentNode[],
  streams: StreamEdge[]
): ClashItem[] {
  const clashes: ClashItem[] = [];
  let clashCounter = 1;

  const pipeRadius = (s: StreamEdge) =>
    Math.max(0.08, Math.min(0.85, (s.nominalSize_in * 0.0254) / 2)) + s.insulation_mm / 1000;

  // 1. Pipe-to-Pipe Hard & Soft Clash Check
  for (let i = 0; i < streams.length; i++) {
    const sA = streams[i];
    if (!sA.activeInCase) continue;
    const rA = pipeRadius(sA);

    for (let j = i + 1; j < streams.length; j++) {
      const sB = streams[j];
      if (!sB.activeInCase) continue;
      // Ignore pipes sharing an endpoint nozzle on the same small skid to avoid nozzle false positives
      const shareNode =
        sA.fromId === sB.fromId ||
        sA.fromId === sB.toId ||
        sA.toId === sB.fromId ||
        sA.toId === sB.toId;

      const rB = pipeRadius(sB);
      let worstClearance = Infinity;
      let worstMid: Vec3 | null = null;

      // Skip first/last riser segments if sharing a vessel
      const startI = shareNode ? 1 : 0;
      const endI = shareNode ? Math.max(1, sA.waypoints.length - 2) : sA.waypoints.length - 1;
      const startJ = shareNode ? 1 : 0;
      const endJ = shareNode ? Math.max(1, sB.waypoints.length - 2) : sB.waypoints.length - 1;

      for (let si = startI; si < endI; si++) {
        for (let sj = startJ; sj < endJ; sj++) {
          const res = segmentToSegmentDist(
            sA.waypoints[si],
            sA.waypoints[si + 1],
            sB.waypoints[sj],
            sB.waypoints[sj + 1]
          );
          const clearance = res.dist - (rA + rB);
          if (clearance < worstClearance) {
            worstClearance = clearance;
            worstMid = res.mid;
          }
        }
      }

      if (worstMid && worstClearance < 0.16) {
        const isHard = worstClearance < 0.0;
        clashes.push({
          id: `CL-${String(clashCounter++).padStart(2, '0')}`,
          severity: isHard ? 'hard' : 'soft',
          entityAId: sA.id,
          entityAType: 'stream',
          entityBId: sB.id,
          entityBType: 'stream',
          position: worstMid,
          clearance_m: r(worstClearance, 2),
          description: isHard
            ? `Hard pipe interference between ${sA.id} (${sA.nominalSize_in}") and ${sB.id} (${sB.nominalSize_in}")`
            : `Insufficient flange/insulation clearance (${r(worstClearance * 1000, 0)} mm < 160 mm) between ${sA.id} & ${sB.id}`,
          fixableStreamId: sB.id,
        });
      }
    }
  }

  // 2. Pipe-to-Non-Connected Equipment Shell Clash Check
  for (const s of streams) {
    if (!s.activeInCase) continue;
    const rad = pipeRadius(s);
    for (const eq of equipment) {
      if (eq.id === s.fromId || eq.id === s.toId || eq.kind === 'psv') continue;
      const hw = eq.geometry.boundingBox.width / 2;
      const hd = eq.geometry.boundingBox.depth / 2;
      const boxMin: Vec3 = {
        x: eq.position.x - hw,
        y: eq.position.y,
        z: eq.position.z - hd,
      };
      const boxMax: Vec3 = {
        x: eq.position.x + hw,
        y: eq.position.y + eq.geometry.boundingBox.height,
        z: eq.position.z + hd,
      };

      let bestClear = Infinity;
      let bestPt: Vec3 | null = null;
      for (let i = 0; i < s.waypoints.length - 1; i++) {
        const res = segmentToBoxDist(s.waypoints[i], s.waypoints[i + 1], boxMin, boxMax);
        const clear = res.dist - rad;
        if (clear < bestClear) {
          bestClear = clear;
          bestPt = res.point;
        }
      }

      if (bestPt && bestClear < 0.25) {
        const isHard = bestClear < 0.0;
        clashes.push({
          id: `CL-${String(clashCounter++).padStart(2, '0')}`,
          severity: isHard ? 'hard' : 'soft',
          entityAId: s.id,
          entityAType: 'stream',
          entityBId: eq.id,
          entityBType: 'equipment',
          position: bestPt,
          clearance_m: r(bestClear, 2),
          description: isHard
            ? `Pipe ${s.id} collides directly with ${eq.tag} (${eq.name})`
            : `Pipe ${s.id} intrudes into ${eq.tag} maintenance clearance zone (${r(bestClear * 1000, 0)} mm)`,
          fixableStreamId: s.id,
        });
      }
    }
  }

  return clashes;
}
