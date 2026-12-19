/**
 * SuperChE Bluebeam-Style PFD / P&ID Redline & Markup Engine
 * Supports: Pen, Highlighter, Revision Cloud, Leader Callout, Arrow, Rect, Ellipse, Text, Engineering Stamp
 * Persists per (plantId, mode) to localStorage + backend disk JSON + SVG / High-Res PNG / CSV export.
 */

export type MarkupTool =
  | 'SELECT'
  | 'PAN'
  | 'MOVE_EQ'
  | 'PEN'
  | 'HIGHLIGHTER'
  | 'CLOUD'
  | 'CALLOUT'
  | 'ARROW'
  | 'RECT'
  | 'ELLIPSE'
  | 'TEXT'
  | 'STAMP'
  | 'ERASER';

export type MarkupStatus = 'OPEN' | 'ACCEPTED' | 'REJECTED' | 'CLOSED';

export type StampPresetId = 'HOLD' | 'IFR' | 'HAZOP' | 'IFA' | 'IFC' | 'ASBUILT';

export interface StampPreset {
  id: StampPresetId;
  label: string;
  sublabel: string;
  color: string;
}

export const STAMP_PRESETS: StampPreset[] = [
  { id: 'HOLD', label: 'HOLD', sublabel: 'DO NOT FABRICATE', color: '#ef4444' },
  { id: 'IFR', label: 'FOR REVIEW (IFR)', sublabel: 'CHECK & REDLINE', color: '#f59e0b' },
  { id: 'HAZOP', label: 'HAZOP ACTION', sublabel: 'SAFETY CRITICAL', color: '#f43f5e' },
  { id: 'IFA', label: 'APPROVED (IFA)', sublabel: 'PROCESS VERIFIED', color: '#10b981' },
  { id: 'IFC', label: 'ISSUED FOR CONST.', sublabel: 'IFC RELEASE', color: '#06b6d4' },
  { id: 'ASBUILT', label: 'AS-BUILT', sublabel: 'FIELD VERIFIED', color: '#a855f7' },
];

export const REDLINE_COLORS = [
  { name: 'Bluebeam Red', hex: '#ef4444' },
  { name: 'Mark-Up Yellow', hex: '#facc15' },
  { name: 'Process Cyan', hex: '#38bdf8' },
  { name: 'Approved Green', hex: '#10b981' },
  { name: 'Review Orange', hex: '#f97316' },
  { name: 'Comment Magenta', hex: '#ec4899' },
  { name: 'Crisp White', hex: '#f8fafc' },
];

export interface Point2D {
  x: number;
  y: number;
}

export interface RedlineMarkup {
  id: string;
  type: 'PEN' | 'HIGHLIGHTER' | 'CLOUD' | 'CALLOUT' | 'ARROW' | 'RECT' | 'ELLIPSE' | 'TEXT' | 'STAMP';
  color: string;
  strokeWidth: number;
  opacity: number;
  // Geometry in SVG coordinate space (1180 x 640)
  points?: Point2D[];      // PEN / HIGHLIGHTER
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  text?: string;           // CALLOUT / TEXT / CLOUD tag
  stampId?: StampPresetId; // STAMP
  // Bluebeam Review Metadata
  author: string;
  status: MarkupStatus;
  comment: string;
  createdAt: string;
}

export type MarkupSheetMode = 'PFD' | 'PID' | 'PLOT_PLAN' | 'ELEVATION' | 'ISOMETRIC';

export interface SavedDrawingMarkupBundle {
  version: '1.0';
  plantId: string;
  plantCode: string;
  mode: MarkupSheetMode;
  savedAt: string;
  markups: RedlineMarkup[];
  eqPosOverrides: Record<string, Point2D>;
}

/**
 * Generates an authentic Bluebeam-style scalloped Revision Cloud SVG path
 * around the rectangle (x, y, w, h).
 */
export function buildRevisionCloudPath(x1: number, y1: number, x2: number, y2: number): string {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  const w = Math.max(24, maxX - minX);
  const h = Math.max(20, maxY - minY);

  const arcLen = Math.max(12, Math.min(20, Math.min(w, h) / 2.2));
  const nx = Math.max(2, Math.round(w / arcLen));
  const ny = Math.max(2, Math.round(h / arcLen));
  const dx = w / nx;
  const dy = h / ny;
  const rx = dx * 0.62;
  const ry = dy * 0.62;

  const cmds: string[] = [`M ${minX.toFixed(1)} ${minY.toFixed(1)}`];

  // Top edge (left -> right), arcs bulge outward (up)
  for (let i = 0; i < nx; i++) {
    const tx = minX + (i + 1) * dx;
    cmds.push(`A ${rx.toFixed(1)} ${(dx * 0.55).toFixed(1)} 0 0 1 ${tx.toFixed(1)} ${minY.toFixed(1)}`);
  }
  // Right edge (top -> bottom), arcs bulge outward (right)
  for (let i = 0; i < ny; i++) {
    const ty = minY + (i + 1) * dy;
    cmds.push(`A ${(dy * 0.55).toFixed(1)} ${ry.toFixed(1)} 0 0 1 ${maxX.toFixed(1)} ${ty.toFixed(1)}`);
  }
  // Bottom edge (right -> left), arcs bulge outward (down)
  for (let i = 0; i < nx; i++) {
    const tx = maxX - (i + 1) * dx;
    cmds.push(`A ${rx.toFixed(1)} ${(dx * 0.55).toFixed(1)} 0 0 1 ${tx.toFixed(1)} ${maxY.toFixed(1)}`);
  }
  // Left edge (bottom -> top), arcs bulge outward (left)
  for (let i = 0; i < ny; i++) {
    const ty = maxY - (i + 1) * dy;
    cmds.push(`A ${(dy * 0.55).toFixed(1)} ${ry.toFixed(1)} 0 0 1 ${minX.toFixed(1)} ${ty.toFixed(1)}`);
  }
  cmds.push('Z');
  return cmds.join(' ');
}

/**
 * Translate a markup by (dx, dy) in SVG coordinates (for dragging selected markups).
 */
export function translateMarkup(m: RedlineMarkup, dx: number, dy: number): RedlineMarkup {
  return {
    ...m,
    points: m.points ? m.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) : undefined,
    x1: m.x1 !== undefined ? m.x1 + dx : undefined,
    y1: m.y1 !== undefined ? m.y1 + dy : undefined,
    x2: m.x2 !== undefined ? m.x2 + dx : undefined,
    y2: m.y2 !== undefined ? m.y2 + dy : undefined,
  };
}

export function getStorageKey(plantId: string, mode: MarkupSheetMode): string {
  return `superche_redlines_v1_${plantId}_${mode}`;
}

export function loadMarkupsFromLocal(plantId: string, mode: MarkupSheetMode): SavedDrawingMarkupBundle | null {
  try {
    const raw = localStorage.getItem(getStorageKey(plantId, mode));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedDrawingMarkupBundle;
    if (!Array.isArray(parsed.markups)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveMarkupsToLocal(bundle: SavedDrawingMarkupBundle): void {
  try {
    localStorage.setItem(getStorageKey(bundle.plantId, bundle.mode), JSON.stringify(bundle));
  } catch {
    // ignore storage quota error
  }
}

export async function saveMarkupsToBackend(bundle: SavedDrawingMarkupBundle): Promise<boolean> {
  try {
    const res = await fetch(`/api/markups/${encodeURIComponent(bundle.plantCode)}/${bundle.mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bundle),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function loadMarkupsFromBackend(
  plantCode: string,
  mode: MarkupSheetMode
): Promise<SavedDrawingMarkupBundle | null> {
  try {
    const res = await fetch(`/api/markups/${encodeURIComponent(plantCode)}/${mode}`);
    if (!res.ok) return null;
    const data = await res.json();
    if (data && Array.isArray(data.markups)) return data as SavedDrawingMarkupBundle;
    return null;
  } catch {
    return null;
  }
}

export function exportMarkupsJSON(bundle: SavedDrawingMarkupBundle): void {
  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SuperChE_${bundle.plantCode}_${bundle.mode}_Redlines.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportMarkupsCSV(bundle: SavedDrawingMarkupBundle): void {
  const headers = ['Markup ID', 'Plant', 'Sheet', 'Type', 'Status', 'Author', 'Label / Text', 'Comment', 'Coords', 'Created At'];
  const rows = bundle.markups.map((m) => {
    const coord =
      m.x1 !== undefined && m.y1 !== undefined
        ? `(${Math.round(m.x1)}, ${Math.round(m.y1)})`
        : m.points && m.points.length > 0
        ? `(${Math.round(m.points[0].x)}, ${Math.round(m.points[0].y)})`
        : '';
    return [
      m.id,
      bundle.plantCode,
      bundle.mode,
      m.type,
      m.status,
      m.author,
      m.text ?? m.stampId ?? '',
      m.comment ?? '',
      coord,
      m.createdAt,
    ];
  });
  const csv = [headers, ...rows]
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SuperChE_${bundle.plantCode}_${bundle.mode}_Markups_Punchlist.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Exports a clean, flattened SVG (resetting zoom/pan wrapper so the full sheet + all redlines export cleanly).
 */
export function exportCleanRedlinedSVG(
  svgEl: SVGSVGElement,
  filename: string,
  width = 1180,
  height = 640
): void {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  const vp = clone.querySelector('[data-viewport-transform="true"]');
  if (vp) vp.setAttribute('transform', 'translate(0, 0) scale(1)');
  // Remove interactive selection handles if present
  clone.querySelectorAll('[data-editor-ui="true"]').forEach((n) => n.remove());

  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(clone);
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Exports a crisp 2x High-Resolution PNG with all redlines flattened onto the drawing.
 */
export function exportCleanRedlinedPNG(
  svgEl: SVGSVGElement,
  filename: string,
  width = 1180,
  height = 640,
  bgColor = '#070d19'
): void {
  const outW = width * 2;
  const outH = height * 2;
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
  clone.setAttribute('width', String(outW));
  clone.setAttribute('height', String(outH));
  const vp = clone.querySelector('[data-viewport-transform="true"]');
  if (vp) vp.setAttribute('transform', 'translate(0, 0) scale(1)');
  clone.querySelectorAll('[data-editor-ui="true"]').forEach((n) => n.remove());

  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(clone);
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = filename;
      a.click();
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}
