/**
 * SuperChart PDF Graph Importer (powered by Mozilla pdfjs-dist, 100% client-side).
 * - Renders any multi-page PFD / P&ID / engineering PDF drawing onto the SuperChart canvas as a crisp underlay.
 * - Scans vector PDF text items with (x, y) coordinates to auto-detect ISO 10628 equipment, valves,
 *   and ISA-5.1 instrument tags so users can convert PDF drawings into editable SuperChart graphs.
 */

import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  SUPERCHART_STENCILS,
  SuperChartCategory,
  SuperChartNode,
  SuperChartPdfUnderlay,
  SuperChartSymbolType,
} from './superChartModel';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfImportResult {
  underlay: SuperChartPdfUnderlay;
  extractedNodes: SuperChartNode[];
  totalTextItems: number;
}

const TAG_REGEX = /\b(?:[0-9]-)?(?:PSV|ESDV|FCV|PCV|TCV|LCV|PAHH|TAHH|LAHH|PALL|TALL|LALL|FIC|PIC|TIC|LIC|FT|PT|TT|LT|AT|BLR|PKG|HX|CT|TK|HP|VP|CF|AC|C|V|R|E|P|K|B|D|T|M|S)-\d{2,4}[A-Z]?\b/g;

function classifyExtractedTag(tag: string): {
  symbol: SuperChartSymbolType;
  category: SuperChartCategory;
  name: string;
} {
  const clean = tag.replace(/^[0-9]-/, '').toUpperCase();
  const prefix = clean.split('-')[0];

  if (prefix === 'PSV') return { symbol: 'psv', category: 'VALVES_SAFETY', name: `Safety Relief Valve ${tag}` };
  if (prefix === 'ESDV') return { symbol: 'esdv', category: 'VALVES_SAFETY', name: `Emergency Shutoff ${tag}` };
  if (/^(FCV|PCV|TCV|LCV)$/.test(prefix)) return { symbol: 'control_valve', category: 'VALVES_SAFETY', name: `Control Valve ${tag}` };
  if (/^(PAHH|TAHH|LAHH|PALL|TALL|LALL)$/.test(prefix)) return { symbol: 'inst_sis', category: 'INSTRUMENTS', name: `SIS Interlock ${tag}` };
  if (/^(FIC|PIC|TIC|LIC)$/.test(prefix)) return { symbol: 'inst_dcs', category: 'INSTRUMENTS', name: `DCS Controller ${tag}` };
  if (/^(FT|PT|TT|LT|AT)$/.test(prefix)) return { symbol: 'inst_field', category: 'INSTRUMENTS', name: `Field Transmitter ${tag}` };
  if (prefix === 'HX' || prefix === 'E' || prefix === 'AC') return { symbol: 'exchanger', category: 'EQUIPMENT', name: `Heat Exchanger ${tag}` };
  if (prefix === 'C') return { symbol: 'column', category: 'EQUIPMENT', name: `Column / Tower ${tag}` };
  if (prefix === 'R') return { symbol: 'reactor', category: 'EQUIPMENT', name: `Reactor ${tag}` };
  if (prefix === 'P') return { symbol: 'pump', category: 'EQUIPMENT', name: `Pump ${tag}` };
  if (prefix === 'K' || prefix === 'VP' || prefix === 'HP') return { symbol: 'compressor', category: 'EQUIPMENT', name: `Compressor / Vac ${tag}` };
  if (prefix === 'B') return { symbol: 'blower', category: 'EQUIPMENT', name: `Blower / Fan ${tag}` };
  if (prefix === 'D') return { symbol: 'dryer', category: 'EQUIPMENT', name: `Dryer / Drum ${tag}` };
  if (prefix === 'TK' || prefix === 'T') return { symbol: 'tank', category: 'EQUIPMENT', name: `Storage Tank ${tag}` };
  if (prefix === 'BLR') return { symbol: 'boiler', category: 'EQUIPMENT', name: `Boiler / Heater ${tag}` };
  if (prefix === 'CT') return { symbol: 'coolingtower', category: 'EQUIPMENT', name: `Cooling Tower ${tag}` };
  if (prefix === 'PKG') return { symbol: 'package', category: 'EQUIPMENT', name: `Package Unit ${tag}` };
  return { symbol: 'vessel', category: 'EQUIPMENT', name: `Vessel / Adsorber ${tag}` };
}

/**
 * Renders a PDF page into a crisp SuperChart underlay and extracts engineering tag nodes.
 */
export async function renderPdfPageForSuperChart(
  pdfBytes: ArrayBuffer,
  fileName: string,
  pageNumber = 1,
  plantCode = 'PDF'
): Promise<PdfImportResult> {
  // Clone bytes so repeated page switches don't fail on detached ArrayBuffer
  const dataCopy = new Uint8Array(pdfBytes.slice(0));
  const loadingTask = pdfjsLib.getDocument({ data: dataCopy });
  const pdfDoc = await loadingTask.promise;
  const totalPages = pdfDoc.numPages;
  const safePage = Math.max(1, Math.min(totalPages, pageNumber));
  const page = await pdfDoc.getPage(safePage);

  // Target ~1400px canvas width for crisp engineering readability without huge memory
  const baseViewport = page.getViewport({ scale: 1.0 });
  const targetWidth = 1400;
  const displayScale = Math.max(0.8, Math.min(2.4, targetWidth / Math.max(200, baseViewport.width)));
  const renderScale = Math.min(3.0, displayScale * 1.5);

  const displayVp = page.getViewport({ scale: displayScale });
  const renderVp = page.getViewport({ scale: renderScale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(renderVp.width);
  canvas.height = Math.round(renderVp.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to initialize 2D canvas context for PDF rendering.');
  }

  // White background for transparent engineering PDFs
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvasContext: ctx,
    viewport: renderVp,
    canvas,
  }).promise;

  const dataUrl = canvas.toDataURL('image/png');
  const offsetX = 40;
  const offsetY = 40;

  // Extract vector text items & auto-detect ISO/ISA equipment & instrument tags
  const textContent = await page.getTextContent();
  const seenTags = new Set<string>();
  const extractedNodes: SuperChartNode[] = [];

  for (const item of textContent.items) {
    if (!('str' in item) || typeof item.str !== 'string') continue;
    const rawStr = item.str.trim();
    if (!rawStr) continue;
    const matches = rawStr.match(TAG_REGEX);
    if (!matches) continue;

    // Transform PDF coordinates (origin bottom-left) to SuperChart canvas coordinates (origin top-left)
    const tx = pdfjsLib.Util.transform(displayVp.transform, item.transform);
    const canvasX = offsetX + tx[4];
    const canvasY = offsetY + tx[5];

    for (const tag of matches) {
      if (seenTags.has(tag)) continue;
      // Skip pure stream numbers like S-101 when placing equipment nodes
      if (/^S-\d+/.test(tag)) continue;
      seenTags.add(tag);

      const cls = classifyExtractedTag(tag);
      const stencil = SUPERCHART_STENCILS.find((s) => s.symbol === cls.symbol) ?? SUPERCHART_STENCILS[1];
      extractedNodes.push({
        id: `PDF-${tag}-${extractedNodes.length}`,
        symbol: cls.symbol,
        category: cls.category,
        tag,
        name: cls.name,
        x: Math.max(20, Math.round((canvasX - stencil.defaultW / 2) / 20) * 20),
        y: Math.max(20, Math.round((canvasY - stencil.defaultH / 2) / 20) * 20),
        w: stencil.defaultW,
        h: stencil.defaultH,
        subPackage: plantCode,
        color: stencil.defaultColor,
        material: cls.category === 'INSTRUMENTS' ? '316L Wetted' : 'TBD (From PDF)',
        designP_bara: 10,
        designT_C: 100,
        duty_MW: 0,
        power_kW: 0,
        silRating: cls.symbol === 'inst_sis' || cls.symbol === 'psv' || cls.symbol === 'esdv' ? 'SIL-2' : 'BPCS',
        ioType: cls.category === 'INSTRUMENTS' ? '4-20mA (PDF)' : 'N/A',
        notes: `Auto-extracted from ${fileName} (p.${safePage})`,
      });
    }
  }

  return {
    underlay: {
      fileName,
      pageNumber: safePage,
      totalPages,
      dataUrl,
      x: offsetX,
      y: offsetY,
      width: Math.round(displayVp.width),
      height: Math.round(displayVp.height),
      opacity: 0.85,
      visible: true,
    },
    extractedNodes,
    totalTextItems: textContent.items.length,
  };
}
