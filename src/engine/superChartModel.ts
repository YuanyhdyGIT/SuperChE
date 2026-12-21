/**
 * SuperChart Engine — Model-Driven P&ID Database (ISO 10628 & ISA-5.1)
 * with Interactive Drag-and-Drop Canvas, Magnetic Ports & Smart Orthogonal Routing.
 */

import { computeCollisionFreeSchematicLayout } from './schematicLayout';
import { EquipmentKind, SolvedPlantModel, SubPackageId } from './types';

export type SuperChartCategory = 'EQUIPMENT' | 'VALVES_SAFETY' | 'INSTRUMENTS' | 'ANNOTATION';

export type SuperChartSymbolType =
  | 'column'
  | 'vessel'
  | 'reactor'
  | 'exchanger'
  | 'pump'
  | 'compressor'
  | 'blower'
  | 'tank'
  | 'dryer'
  | 'boiler'
  | 'coolingtower'
  | 'package'
  | 'control_valve'
  | 'gate_valve'
  | 'check_valve'
  | 'psv'
  | 'esdv'
  | 'inst_field'
  | 'inst_dcs'
  | 'inst_sis'
  | 'tie_point'
  | 'text_box';

export type SuperChartEdgeKind =
  | 'PROCESS_PIPE'
  | 'UTILITY_PIPE'
  | 'INSTRUMENT_SIGNAL'
  | 'PNEUMATIC_SIGNAL'
  | 'INTERLOCK_TRIP';

export type PortSide = 'N' | 'E' | 'S' | 'W';

export interface SuperChartNode {
  id: string;
  symbol: SuperChartSymbolType;
  category: SuperChartCategory;
  tag: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  subPackage: string;
  color: string;
  // Model-driven engineering database attributes
  material: string;
  designP_bara: number;
  designT_C: number;
  duty_MW: number;
  power_kW: number;
  silRating: 'BPCS' | 'SIL-1' | 'SIL-2' | 'SIL-3';
  ioType: string;
  notes: string;
}

export interface SuperChartEdge {
  id: string;
  kind: SuperChartEdgeKind;
  fromNodeId: string;
  fromPort: PortSide;
  toNodeId: string;
  toPort: PortSide;
  lineNumber: string;
  service: string;
  nps_in: number;
  pipeSpec: string;
  flow_tph: number;
  temp_C: number;
  pressure_bara: number;
}

export interface SuperChartPdfUnderlay {
  fileName: string;
  pageNumber: number;
  totalPages: number;
  dataUrl: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  visible: boolean;
}

export interface SuperChartDoc {
  version: '1.0';
  title: string;
  plantCode: string;
  updatedAt: string;
  nodes: SuperChartNode[];
  edges: SuperChartEdge[];
  pdfUnderlay?: SuperChartPdfUnderlay;
}

export interface StencilDef {
  symbol: SuperChartSymbolType;
  category: SuperChartCategory;
  label: string;
  defaultTagPrefix: string;
  defaultW: number;
  defaultH: number;
  defaultColor: string;
  standardRef: string;
}

export const SUPERCHART_STENCILS: StencilDef[] = [
  // ISO 10628 Equipment
  { symbol: 'column', category: 'EQUIPMENT', label: 'Column / Tower', defaultTagPrefix: 'C', defaultW: 64, defaultH: 120, defaultColor: '#3b82f6', standardRef: 'ISO 10628-2' },
  { symbol: 'vessel', category: 'EQUIPMENT', label: 'Vessel / Drum', defaultTagPrefix: 'V', defaultW: 84, defaultH: 52, defaultColor: '#06b6d4', standardRef: 'ISO 10628-2' },
  { symbol: 'reactor', category: 'EQUIPMENT', label: 'Reactor', defaultTagPrefix: 'R', defaultW: 72, defaultH: 104, defaultColor: '#f59e0b', standardRef: 'ISO 10628-2' },
  { symbol: 'exchanger', category: 'EQUIPMENT', label: 'Heat Exchanger', defaultTagPrefix: 'E', defaultW: 64, defaultH: 64, defaultColor: '#38bdf8', standardRef: 'ISO 10628-2' },
  { symbol: 'pump', category: 'EQUIPMENT', label: 'Centrifugal Pump', defaultTagPrefix: 'P', defaultW: 54, defaultH: 54, defaultColor: '#10b981', standardRef: 'ISO 10628-2' },
  { symbol: 'compressor', category: 'EQUIPMENT', label: 'Compressor', defaultTagPrefix: 'K', defaultW: 76, defaultH: 58, defaultColor: '#a855f7', standardRef: 'ISO 10628-2' },
  { symbol: 'blower', category: 'EQUIPMENT', label: 'Blower / Fan', defaultTagPrefix: 'B', defaultW: 58, defaultH: 58, defaultColor: '#60a5fa', standardRef: 'ISO 10628-2' },
  { symbol: 'dryer', category: 'EQUIPMENT', label: 'Adsorber / Dryer', defaultTagPrefix: 'D', defaultW: 68, defaultH: 96, defaultColor: '#14b8a6', standardRef: 'ISO 10628-2' },
  { symbol: 'tank', category: 'EQUIPMENT', label: 'Storage Tank', defaultTagPrefix: 'TK', defaultW: 84, defaultH: 76, defaultColor: '#22c55e', standardRef: 'ISO 10628-2' },
  { symbol: 'boiler', category: 'EQUIPMENT', label: 'Boiler / Furnace', defaultTagPrefix: 'BLR', defaultW: 84, defaultH: 70, defaultColor: '#f97316', standardRef: 'ISO 10628-2' },
  { symbol: 'coolingtower', category: 'EQUIPMENT', label: 'Cooling Tower', defaultTagPrefix: 'CT', defaultW: 84, defaultH: 74, defaultColor: '#0ea5e9', standardRef: 'ISO 10628-2' },
  { symbol: 'package', category: 'EQUIPMENT', label: 'Vendor Package Skid', defaultTagPrefix: 'PKG', defaultW: 96, defaultH: 60, defaultColor: '#8b5cf6', standardRef: 'ISO 10628-2' },

  // Valves & Safety
  { symbol: 'control_valve', category: 'VALVES_SAFETY', label: 'Control Valve (CV)', defaultTagPrefix: 'FCV', defaultW: 48, defaultH: 48, defaultColor: '#f59e0b', standardRef: 'ISA-5.1' },
  { symbol: 'gate_valve', category: 'VALVES_SAFETY', label: 'Isolation Valve', defaultTagPrefix: 'XV', defaultW: 44, defaultH: 36, defaultColor: '#94a3b8', standardRef: 'ISO 10628-2' },
  { symbol: 'check_valve', category: 'VALVES_SAFETY', label: 'Check Valve', defaultTagPrefix: 'CV', defaultW: 44, defaultH: 36, defaultColor: '#94a3b8', standardRef: 'ISO 10628-2' },
  { symbol: 'psv', category: 'VALVES_SAFETY', label: 'Safety Relief (PSV)', defaultTagPrefix: 'PSV', defaultW: 48, defaultH: 52, defaultColor: '#ef4444', standardRef: 'API 520' },
  { symbol: 'esdv', category: 'VALVES_SAFETY', label: 'Shutoff Valve (ESDV)', defaultTagPrefix: 'ESDV', defaultW: 50, defaultH: 48, defaultColor: '#f43f5e', standardRef: 'IEC 61511' },

  // ISA-5.1 Instrumentation
  { symbol: 'inst_field', category: 'INSTRUMENTS', label: 'Field Transmitter', defaultTagPrefix: 'PT', defaultW: 44, defaultH: 44, defaultColor: '#22d3ee', standardRef: 'ISA-5.1' },
  { symbol: 'inst_dcs', category: 'INSTRUMENTS', label: 'DCS Controller', defaultTagPrefix: 'PIC', defaultW: 46, defaultH: 46, defaultColor: '#38bdf8', standardRef: 'ISA-5.1' },
  { symbol: 'inst_sis', category: 'INSTRUMENTS', label: 'SIS Interlock (SIL)', defaultTagPrefix: 'PAHH', defaultW: 48, defaultH: 48, defaultColor: '#ef4444', standardRef: 'ISA-5.1 / SIL' },

  // Annotations & Connectors
  { symbol: 'tie_point', category: 'ANNOTATION', label: 'Battery Limit / TP', defaultTagPrefix: 'TP', defaultW: 72, defaultH: 34, defaultColor: '#eab308', standardRef: 'P&ID BL' },
  { symbol: 'text_box', category: 'ANNOTATION', label: 'Engineering Note', defaultTagPrefix: 'NOTE', defaultW: 150, defaultH: 56, defaultColor: '#64748b', standardRef: 'Note' },
];

export function getPortCoords(node: SuperChartNode, port: PortSide): { x: number; y: number } {
  const cx = node.x + node.w / 2;
  const cy = node.y + node.h / 2;
  if (port === 'N') return { x: cx, y: node.y };
  if (port === 'S') return { x: cx, y: node.y + node.h };
  if (port === 'W') return { x: node.x, y: cy };
  return { x: node.x + node.w, y: cy };
}

/**
 * Smart orthogonal path generator between two magnetic ports.
 */
export function buildOrthogonalPath(
  fromNode: SuperChartNode,
  fromPort: PortSide,
  toNode: SuperChartNode,
  toPort: PortSide
): { pathD: string; midX: number; midY: number } {
  const p1 = getPortCoords(fromNode, fromPort);
  const p2 = getPortCoords(toNode, toPort);
  const stub = 24;

  const s1 = {
    x: p1.x + (fromPort === 'E' ? stub : fromPort === 'W' ? -stub : 0),
    y: p1.y + (fromPort === 'S' ? stub : fromPort === 'N' ? -stub : 0),
  };
  const s2 = {
    x: p2.x + (toPort === 'E' ? stub : toPort === 'W' ? -stub : 0),
    y: p2.y + (toPort === 'S' ? stub : toPort === 'N' ? -stub : 0),
  };

  const pts: { x: number; y: number }[] = [p1, s1];
  const fromHoriz = fromPort === 'E' || fromPort === 'W';
  const toHoriz = toPort === 'E' || toPort === 'W';

  if (fromHoriz && toHoriz) {
    const midX = (s1.x + s2.x) / 2;
    pts.push({ x: midX, y: s1.y }, { x: midX, y: s2.y });
  } else if (!fromHoriz && !toHoriz) {
    const midY = (s1.y + s2.y) / 2;
    pts.push({ x: s1.x, y: midY }, { x: s2.x, y: midY });
  } else if (fromHoriz && !toHoriz) {
    pts.push({ x: s2.x, y: s1.y });
  } else {
    pts.push({ x: s1.x, y: s2.y });
  }
  pts.push(s2, p2);

  const pathD = pts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${Math.round(pt.x)} ${Math.round(pt.y)}`).join(' ');
  const midIdx = Math.floor(pts.length / 2);
  const a = pts[Math.max(0, midIdx - 1)];
  const b = pts[Math.min(pts.length - 1, midIdx)];
  return {
    pathD,
    midX: Math.round((a.x + b.x) / 2),
    midY: Math.round((a.y + b.y) / 2),
  };
}

function mapEquipmentKind(kind: EquipmentKind): SuperChartSymbolType {
  if (kind === 'column') return 'column';
  if (kind === 'reactor') return 'reactor';
  if (kind === 'exchanger') return 'exchanger';
  if (kind === 'pump') return 'pump';
  if (kind === 'compressor' || kind === 'heatpump') return 'compressor';
  if (kind === 'blower') return 'blower';
  if (kind === 'dryer') return 'dryer';
  if (kind === 'tank') return 'tank';
  if (kind === 'boiler') return 'boiler';
  if (kind === 'coolingtower') return 'coolingtower';
  if (kind === 'vessel') return 'vessel';
  return 'package';
}

/**
 * Imports the active SuperChE plant (Full Plant or single Sub-Package) directly into
 * a live editable SuperChart P&ID canvas document!
 */
export function importPlantToSuperChart(
  model: SolvedPlantModel,
  pkgFilter: SubPackageId | 'ALL' = 'ALL',
  includeInstruments = true
): SuperChartDoc {
  const snap = model.active;
  const eqs = pkgFilter === 'ALL'
    ? snap.equipment
    : snap.equipment.filter((e) => e.subPackage === pkgFilter);
  const eqIdSet = new Set(eqs.map((e) => e.id));
  const streams = snap.streams.filter((s) => eqIdSet.has(s.fromId) && eqIdSet.has(s.toId));

  const layout = computeCollisionFreeSchematicLayout(eqs, streams, true);
  const pkgColorMap = Object.fromEntries(snap.packages.map((p) => [p.id, p.color]));

  const nodes: SuperChartNode[] = [];
  const edges: SuperChartEdge[] = [];

  // 1. Place ISO 10628 Equipment Nodes
  for (const eq of eqs) {
    const sym = mapEquipmentKind(eq.kind);
    const stencil = SUPERCHART_STENCILS.find((s) => s.symbol === sym) ?? SUPERCHART_STENCILS[1];
    const pos = layout.eqPos[eq.id] ?? { x: eq.pfdPos.x * 1.4, y: eq.pfdPos.y * 1.3 };
    const x = Math.round((pos.x - stencil.defaultW / 2) / 20) * 20;
    const y = Math.round((pos.y - stencil.defaultH / 2) / 20) * 20;

    nodes.push({
      id: eq.id,
      symbol: sym,
      category: 'EQUIPMENT',
      tag: eq.tag,
      name: eq.name,
      x: Math.max(40, x),
      y: Math.max(60, y),
      w: stencil.defaultW,
      h: stencil.defaultH,
      subPackage: eq.subPackage,
      color: pkgColorMap[eq.subPackage] ?? stencil.defaultColor,
      material: eq.material,
      designP_bara: eq.designPressure_bara,
      designT_C: eq.designTemp_C,
      duty_MW: eq.duty_MW,
      power_kW: eq.power_kW,
      silRating: 'BPCS',
      ioType: `${eq.instruments.length} loops`,
      notes: eq.governingReason || '',
    });

    // Optional ISA-5.1 Instrument Bubbles tethered above equipment
    if (includeInstruments && eq.instruments.length > 0) {
      const shownInst = eq.instruments.slice(0, pkgFilter === 'ALL' ? 1 : 3);
      shownInst.forEach((instTag, iIdx) => {
        const cleanTag = instTag.split(' ')[0];
        const isSis = /HH|LL|ESD|PSV|SIL/i.test(instTag);
        const isCtrl = /IC|CV/i.test(cleanTag);
        const instId = `INST-${eq.id}-${iIdx}`;
        const ix = Math.max(20, x + iIdx * 54);
        const iy = Math.max(20, y - 64);
        nodes.push({
          id: instId,
          symbol: isSis ? 'inst_sis' : isCtrl ? 'inst_dcs' : 'inst_field',
          category: 'INSTRUMENTS',
          tag: cleanTag,
          name: `${eq.tag} ${instTag}`,
          x: ix,
          y: iy,
          w: 44,
          h: 44,
          subPackage: eq.subPackage,
          color: isSis ? '#ef4444' : isCtrl ? '#38bdf8' : '#22d3ee',
          material: '316L Wetted',
          designP_bara: eq.designPressure_bara,
          designT_C: eq.designTemp_C,
          duty_MW: 0,
          power_kW: 0,
          silRating: isSis ? 'SIL-2' : 'BPCS',
          ioType: isSis ? 'DI/DO (SIS)' : isCtrl ? 'AI/AO (4-20mA)' : 'AI (4-20mA)',
          notes: `Connected to ${eq.tag}`,
        });
        edges.push({
          id: `SIG-${instId}`,
          kind: isSis ? 'INTERLOCK_TRIP' : 'INSTRUMENT_SIGNAL',
          fromNodeId: eq.id,
          fromPort: 'N',
          toNodeId: instId,
          toPort: 'S',
          lineNumber: `${cleanTag}-SIG`,
          service: isSis ? 'SIS Interlock' : '4-20mA HART',
          nps_in: 0,
          pipeSpec: 'INST',
          flow_tph: 0,
          temp_C: eq.operatingTemp_C,
          pressure_bara: eq.operatingPressure_bara,
        });
      });
    }
  }

  // 2. Place Process & Utility Pipe Connectors
  const nodeMap = Object.fromEntries(nodes.map((n) => [n.id, n]));
  for (const st of streams) {
    const a = nodeMap[st.fromId];
    const b = nodeMap[st.toId];
    if (!a || !b) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    let fromPort: PortSide = 'E';
    let toPort: PortSide = 'W';
    if (Math.abs(dx) >= Math.abs(dy)) {
      fromPort = dx >= 0 ? 'E' : 'W';
      toPort = dx >= 0 ? 'W' : 'E';
    } else {
      fromPort = dy >= 0 ? 'S' : 'N';
      toPort = dy >= 0 ? 'N' : 'S';
    }
    const isUtil = /CW|water|steam|condensate|air|argon|nitrogen/i.test(st.name);
    edges.push({
      id: st.id,
      kind: isUtil ? 'UTILITY_PIPE' : 'PROCESS_PIPE',
      fromNodeId: st.fromId,
      fromPort,
      toNodeId: st.toId,
      toPort,
      lineNumber: st.lineNumber,
      service: st.name,
      nps_in: st.nominalSize_in,
      pipeSpec: st.pipeSpec,
      flow_tph: st.massFlow_tph,
      temp_C: st.temp_C,
      pressure_bara: st.pressure_bara,
    });
  }

  return {
    version: '1.0',
    title: `${model.plantCode} — ${pkgFilter === 'ALL' ? 'Full Plant P&ID' : `${pkgFilter} Subsystem P&ID`}`,
    plantCode: model.plantCode,
    updatedAt: new Date().toISOString(),
    nodes,
    edges,
  };
}

/**
 * Generates a quick-start Pump + HX + Control Loop P&ID template.
 */
export function buildQuickLoopTemplate(plantCode: string): SuperChartDoc {
  return {
    version: '1.0',
    title: `${plantCode} — Quick Process & Control Loop Template`,
    plantCode,
    updatedAt: new Date().toISOString(),
    nodes: [
      { id: 'n1', symbol: 'vessel', category: 'EQUIPMENT', tag: 'V-101', name: 'Feed Surge Drum', x: 120, y: 260, w: 84, h: 52, subPackage: 'PROCESS', color: '#06b6d4', material: 'SA-516 Gr.70', designP_bara: 6, designT_C: 90, duty_MW: 0, power_kW: 0, silRating: 'BPCS', ioType: '2 loops', notes: '' },
      { id: 'n2', symbol: 'pump', category: 'EQUIPMENT', tag: 'P-101', name: 'Feed Charge Pump', x: 300, y: 260, w: 54, h: 54, subPackage: 'PROCESS', color: '#10b981', material: '316L SS', designP_bara: 12, designT_C: 90, duty_MW: 0, power_kW: 45, silRating: 'BPCS', ioType: '1 loop', notes: '' },
      { id: 'n3', symbol: 'control_valve', category: 'VALVES_SAFETY', tag: 'FCV-101', name: 'Feed Flow Control Valve', x: 460, y: 260, w: 48, h: 48, subPackage: 'PROCESS', color: '#f59e0b', material: '316L SS', designP_bara: 12, designT_C: 90, duty_MW: 0, power_kW: 0, silRating: 'BPCS', ioType: 'AO (4-20mA)', notes: 'Fail-Closed' },
      { id: 'n4', symbol: 'exchanger', category: 'EQUIPMENT', tag: 'E-101', name: 'Feed Preheater', x: 620, y: 254, w: 64, h: 64, subPackage: 'PROCESS', color: '#38bdf8', material: '316L SS', designP_bara: 12, designT_C: 160, duty_MW: 4.5, power_kW: 0, silRating: 'BPCS', ioType: '1 loop', notes: '' },
      { id: 'n5', symbol: 'inst_dcs', category: 'INSTRUMENTS', tag: 'FIC-101', name: 'Feed Flow Controller', x: 462, y: 140, w: 46, h: 46, subPackage: 'PROCESS', color: '#38bdf8', material: 'DCS', designP_bara: 0, designT_C: 0, duty_MW: 0, power_kW: 0, silRating: 'BPCS', ioType: 'AI/AO', notes: 'PID Cascade' },
      { id: 'n6', symbol: 'inst_sis', category: 'INSTRUMENTS', tag: 'PAHH-101', name: 'High-High Pressure Trip', x: 140, y: 140, w: 48, h: 48, subPackage: 'PROCESS', color: '#ef4444', material: 'SIS', designP_bara: 6, designT_C: 90, duty_MW: 0, power_kW: 0, silRating: 'SIL-2', ioType: 'DI/DO (SIS)', notes: 'Trips P-101' },
      { id: 'n7', symbol: 'psv', category: 'VALVES_SAFETY', tag: 'PSV-101', name: 'Drum Relief Valve', x: 220, y: 140, w: 48, h: 52, subPackage: 'PROCESS', color: '#ef4444', material: '316L SS', designP_bara: 6, designT_C: 90, duty_MW: 0, power_kW: 0, silRating: 'SIL-2', ioType: 'Mechanical', notes: 'API 520 Set @ 6 bara' },
    ],
    edges: [
      { id: 'e1', kind: 'PROCESS_PIPE', fromNodeId: 'n1', fromPort: 'E', toNodeId: 'n2', toPort: 'W', lineNumber: '101-P-8"-SS316L-150', service: 'Feed Suction', nps_in: 8, pipeSpec: 'SS316L-150', flow_tph: 120, temp_C: 40, pressure_bara: 1.5 },
      { id: 'e2', kind: 'PROCESS_PIPE', fromNodeId: 'n2', fromPort: 'E', toNodeId: 'n3', toPort: 'W', lineNumber: '102-P-6"-SS316L-150', service: 'Pump Discharge', nps_in: 6, pipeSpec: 'SS316L-150', flow_tph: 120, temp_C: 41, pressure_bara: 8.5 },
      { id: 'e3', kind: 'PROCESS_PIPE', fromNodeId: 'n3', fromPort: 'E', toNodeId: 'n4', toPort: 'W', lineNumber: '103-P-6"-SS316L-150', service: 'Controlled Feed', nps_in: 6, pipeSpec: 'SS316L-150', flow_tph: 120, temp_C: 41, pressure_bara: 7.5 },
      { id: 'e4', kind: 'INSTRUMENT_SIGNAL', fromNodeId: 'n5', fromPort: 'S', toNodeId: 'n3', toPort: 'N', lineNumber: 'FIC-101-OUT', service: '4-20mA Control', nps_in: 0, pipeSpec: 'INST', flow_tph: 0, temp_C: 0, pressure_bara: 0 },
      { id: 'e5', kind: 'INTERLOCK_TRIP', fromNodeId: 'n6', fromPort: 'S', toNodeId: 'n1', toPort: 'N', lineNumber: 'PAHH-101-SIS', service: 'SIL-2 Trip', nps_in: 0, pipeSpec: 'SIS', flow_tph: 0, temp_C: 0, pressure_bara: 0 },
      { id: 'e6', kind: 'UTILITY_PIPE', fromNodeId: 'n1', fromPort: 'N', toNodeId: 'n7', toPort: 'S', lineNumber: '101-RL-4"-CS-150', service: 'Relief Header', nps_in: 4, pipeSpec: 'CS-150', flow_tph: 12, temp_C: 90, pressure_bara: 6.0 },
    ],
  };
}

/**
 * Exports automated SuperChart Equipment List + Line List + I/O List as a single CSV bundle.
 */
export function exportSuperChartListsCSV(doc: SuperChartDoc): void {
  const rows: string[] = [
    `# SuperChart Model-Driven Engineering Lists — ${doc.title}`,
    '',
    '=== EQUIPMENT & VALVES LIST ===',
    'Tag,Name,Category,Symbol,SubPackage,Material,Design_P_bara,Design_T_C,Duty_MW,Power_kW,SIL,Notes',
  ];
  for (const n of doc.nodes.filter((x) => x.category === 'EQUIPMENT' || x.category === 'VALVES_SAFETY')) {
    rows.push(
      `"${n.tag}","${n.name}","${n.category}","${n.symbol}","${n.subPackage}","${n.material}",${n.designP_bara},${n.designT_C},${n.duty_MW},${n.power_kW},"${n.silRating}","${n.notes.replace(/"/g, '""')}"`
    );
  }
  rows.push('', '=== LINE & SIGNAL LIST ===', 'LineNumber,Kind,FromTag,ToTag,Service,NPS_in,Spec,Flow_tph,Temp_C,Pressure_bara');
  const nMap = Object.fromEntries(doc.nodes.map((n) => [n.id, n]));
  for (const e of doc.edges) {
    rows.push(
      `"${e.lineNumber}","${e.kind}","${nMap[e.fromNodeId]?.tag ?? e.fromNodeId}","${nMap[e.toNodeId]?.tag ?? e.toNodeId}","${e.service}",${e.nps_in},"${e.pipeSpec}",${e.flow_tph},${e.temp_C},${e.pressure_bara}`
    );
  }
  rows.push('', '=== ISA-5.1 INSTRUMENT & I/O LIST ===', 'Tag,Name,Symbol,SubPackage,IO_Type,SIL_Rating,Notes');
  for (const n of doc.nodes.filter((x) => x.category === 'INSTRUMENTS')) {
    rows.push(
      `"${n.tag}","${n.name}","${n.symbol}","${n.subPackage}","${n.ioType}","${n.silRating}","${n.notes.replace(/"/g, '""')}"`
    );
  }
  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SuperChart_${doc.plantCode}_Lists.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
