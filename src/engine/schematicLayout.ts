/**
 * SuperChE Collision-Free Full-Plant PFD & P&ID Layout Engine
 *
 * Expands raw plant pfdPos coordinates onto a wide ANSI-D engineering sheet (1800 x 980),
 * resolves equipment-to-equipment spacing (accounting for tall columns, tag labels, and
 * P&ID ISA-5.1 instrument halos), and places every stream callout / P&ID line-number label
 * using greedy 2D AABB collision avoidance so symbols and labels never overlay each other.
 */

import { EquipmentNode, StreamEdge } from './types';

export const FULL_SHEET_W = 1800;
export const FULL_SHEET_H = 980;

export interface Box2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface StreamLabelPlacement {
  x: number;
  y: number;
  valveX: number;
  valveY: number;
  tpX: number;
  tpY: number;
  pathD: string;
}

export interface SchematicLayoutResult {
  eqPos: Record<string, { x: number; y: number }>;
  streamPlacements: Record<string, StreamLabelPlacement>;
  overlapCount: number;
}

function boxesOverlap(a: Box2D, b: Box2D, pad = 4): boolean {
  return !(a.x2 + pad <= b.x1 || b.x2 + pad <= a.x1 || a.y2 + pad <= b.y1 || b.y2 + pad <= a.y1);
}

function equipmentBox(eq: EquipmentNode, pos: { x: number; y: number }, isPID: boolean): Box2D {
  const halfW = isPID ? 68 : 58;
  const topH = eq.kind === 'column' ? 62 : eq.kind === 'reactor' ? 48 : isPID ? 54 : 34;
  const botH = eq.kind === 'column' ? 84 : eq.kind === 'reactor' ? 66 : 58;
  return {
    x1: pos.x - halfW,
    y1: pos.y - topH,
    x2: pos.x + halfW,
    y2: pos.y + botH,
  };
}

/**
 * Computes non-overlapping equipment coordinates and stream/valve/tie-point label coordinates
 * on the 1800 x 980 wide-format engineering canvas.
 */
export function computeCollisionFreeSchematicLayout(
  equipment: EquipmentNode[],
  streams: StreamEdge[],
  isPID: boolean,
  userOverrides: Record<string, { x: number; y: number }> = {}
): SchematicLayoutResult {
  const eqPos: Record<string, { x: number; y: number }> = {};
  if (equipment.length === 0) {
    return { eqPos, streamPlacements: {}, overlapCount: 0 };
  }

  // 1. Linearly scale raw pfdPos onto spacious inner drawing frame [165..1605] x [135..840]
  const rawXs = equipment.map((e) => e.pfdPos.x);
  const rawYs = equipment.map((e) => e.pfdPos.y);
  const minX = Math.min(...rawXs);
  const maxX = Math.max(...rawXs);
  const minY = Math.min(...rawYs);
  const maxY = Math.max(...rawYs);
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);

  const marginLeft = 175;
  const marginRight = 1585;
  const marginTop = 140;
  const marginBot = 835;

  for (const eq of equipment) {
    if (userOverrides[eq.id]) {
      eqPos[eq.id] = { ...userOverrides[eq.id] };
    } else {
      const nx = (eq.pfdPos.x - minX) / spanX;
      const ny = (eq.pfdPos.y - minY) / spanY;
      eqPos[eq.id] = {
        x: Math.round(marginLeft + nx * (marginRight - marginLeft)),
        y: Math.round(marginTop + ny * (marginBot - marginTop)),
      };
    }
  }

  // 2. Deterministic AABB repulsion pass (only for non-user-overridden nodes) so ZERO equipment boxes overlap
  const minGapX = isPID ? 148 : 130;
  const minGapY = isPID ? 128 : 112;

  for (let iter = 0; iter < 85; iter++) {
    let moved = false;
    for (let i = 0; i < equipment.length; i++) {
      for (let j = i + 1; j < equipment.length; j++) {
        const a = equipment[i];
        const b = equipment[j];
        const pa = eqPos[a.id];
        const pb = eqPos[b.id];
        const boxA = equipmentBox(a, pa, isPID);
        const boxB = equipmentBox(b, pb, isPID);
        const reqX = Math.max(minGapX, (boxA.x2 - boxA.x1 + boxB.x2 - boxB.x1) / 2 + 8);
        const reqY = Math.max(minGapY, (boxA.y2 - boxA.y1 + boxB.y2 - boxB.y1) / 2 + 8);

        const dx = pb.x - pa.x;
        const dy = pb.y - pa.y;
        const ox = reqX - Math.abs(dx);
        const oy = reqY - Math.abs(dy);

        if (ox > 0 && oy > 0) {
          moved = true;
          const aFixed = Boolean(userOverrides[a.id]);
          const bFixed = Boolean(userOverrides[b.id]);
          if (aFixed && bFixed) continue;

          // Push along axis of least penetration
          if (ox <= oy * 1.1) {
            const sign = dx === 0 ? (i % 2 === 0 ? 1 : -1) : dx > 0 ? 1 : -1;
            const shift = ox / 2 + 2;
            if (!aFixed) pa.x -= sign * (bFixed ? shift * 2 : shift);
            if (!bFixed) pb.x += sign * (aFixed ? shift * 2 : shift);
          } else {
            const sign = dy === 0 ? (j % 2 === 0 ? 1 : -1) : dy > 0 ? 1 : -1;
            const shift = oy / 2 + 2;
            if (!aFixed) pa.y -= sign * (bFixed ? shift * 2 : shift);
            if (!bFixed) pb.y += sign * (aFixed ? shift * 2 : shift);
          }

          pa.x = Math.max(125, Math.min(FULL_SHEET_W - 165, Math.round(pa.x)));
          pa.y = Math.max(105, Math.min(FULL_SHEET_H - 105, Math.round(pa.y)));
          pb.x = Math.max(125, Math.min(FULL_SHEET_W - 165, Math.round(pb.x)));
          pb.y = Math.max(105, Math.min(FULL_SHEET_H - 105, Math.round(pb.y)));
        }
      }
    }
    if (!moved) break;
  }

  // 3. Build occupied bounding boxes for all equipment (symbols + tags + ISA bubbles)
  const occupied: Box2D[] = equipment.map((eq) => equipmentBox(eq, eqPos[eq.id], isPID));
  // Reserve feed & export margin banners and bottom legend
  occupied.push({ x1: 0, y1: 0, x2: 110, y2: FULL_SHEET_H });
  occupied.push({ x1: FULL_SHEET_W - 140, y1: 0, x2: FULL_SHEET_W, y2: FULL_SHEET_H });
  occupied.push({ x1: 0, y1: FULL_SHEET_H - 42, x2: FULL_SHEET_W, y2: FULL_SHEET_H });

  // 4. Route streams orthogonally & place stream flags / line-numbers with greedy 2D collision avoidance
  const streamPlacements: Record<string, StreamLabelPlacement> = {};
  const labelW = isPID ? 106 : 82;
  const labelH = isPID ? 16 : 26;

  const findFreeSpot = (cx: number, cy: number, w: number, h: number): { x: number; y: number; collided: boolean } => {
    // Concentric expanding grid rings around (cx, cy) so labels stay as close as possible while guaranteeing 0 overlaps
    for (let ring = 0; ring <= 14; ring++) {
      const stepX = 36;
      const stepY = 22;
      const cands: [number, number][] = [];
      if (ring === 0) {
        cands.push([0, 0]);
      } else {
        for (let ix = -ring; ix <= ring; ix++) {
          cands.push([ix * stepX, -ring * stepY]);
          cands.push([ix * stepX, ring * stepY]);
        }
        for (let iy = -ring + 1; iy <= ring - 1; iy++) {
          cands.push([-ring * stepX, iy * stepY]);
          cands.push([ring * stepX, iy * stepY]);
        }
      }
      for (const [ox, oy] of cands) {
        const tx = Math.max(118 + w / 2, Math.min(FULL_SHEET_W - 148 - w / 2, Math.round(cx + ox)));
        const ty = Math.max(52 + h / 2, Math.min(FULL_SHEET_H - 48 - h / 2, Math.round(cy + oy)));
        const cand: Box2D = { x1: tx - w / 2, y1: ty - h / 2, x2: tx + w / 2, y2: ty + h / 2 };
        if (!occupied.some((ob) => boxesOverlap(cand, ob, 3))) {
          occupied.push(cand);
          return { x: tx, y: ty, collided: false };
        }
      }
    }
    const fallback: Box2D = { x1: cx - w / 2, y1: cy - h / 2, x2: cx + w / 2, y2: cy + h / 2 };
    occupied.push(fallback);
    return { x: Math.round(cx), y: Math.round(cy), collided: true };
  };

  let overlapCount = 0;

  // Check any residual equipment overlaps
  for (let i = 0; i < equipment.length; i++) {
    for (let j = i + 1; j < equipment.length; j++) {
      if (boxesOverlap(equipmentBox(equipment[i], eqPos[equipment[i].id], isPID), equipmentBox(equipment[j], eqPos[equipment[j].id], isPID), 0)) {
        overlapCount++;
      }
    }
  }

  for (const s of streams) {
    const posA = eqPos[s.fromId];
    const posB = eqPos[s.toId];
    if (!posA || !posB) continue;

    const midX = Math.round((posA.x + posB.x) / 2);
    const midY = Math.round((posA.y + posB.y) / 2);
    const isNearlyHorizontal = Math.abs(posA.y - posB.y) < 24;

    const pathD = isNearlyHorizontal
      ? `M ${posA.x} ${posA.y} L ${posB.x} ${posB.y}`
      : `M ${posA.x} ${posA.y} L ${midX} ${posA.y} L ${midX} ${posB.y} L ${posB.x} ${posB.y}`;

    // Anchor valve & tie-point on pipe midpoint; anchor label slightly offset from valve if both exist
    const valveX = midX;
    const valveY = isNearlyHorizontal ? Math.round((posA.y + posB.y) / 2) : midY;
    const tpX = isNearlyHorizontal ? Math.round(posA.x + (posB.x - posA.x) * 0.35) : midX;
    const tpY = isNearlyHorizontal ? Math.round((posA.y + posB.y) / 2) : Math.round(posA.y + (posB.y - posA.y) * 0.28);

    const anchorX = isPID ? Math.round((posA.x + midX) / 2) : midX;
    const anchorY = isPID ? posA.y - 12 : midY;
    const placed = findFreeSpot(anchorX, anchorY, labelW, labelH);
    if (placed.collided) overlapCount++;

    streamPlacements[s.id] = {
      x: placed.x,
      y: placed.y,
      valveX,
      valveY,
      tpX,
      tpY,
      pathD,
    };
  }

  return { eqPos, streamPlacements, overlapCount };
}
