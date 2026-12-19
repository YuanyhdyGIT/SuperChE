/**
 * SuperChE PFD-AI — Subsystem PFD & HMB Knowledge Graph (pfd-to-kg) & Process Reasoning Engine
 *
 * Companion to PID-AI (inspired by ScottDuncanAI.com):
 * Converts any Sub-Package / Subsystem PFD into a 3-Layer Process & HMB Knowledge Graph:
 *   Layer 1: Mass Flow & Stream Conditions (Equipment, OPCs, Mass Flow t/h, T, P, Phase)
 *   Layer 2: Energy, Duty & Utility Balance (Heating MWth, Cooling MWth, Power kWe)
 *   Layer 3: Operating Envelope Sensitivity (50% Turndown vs. Nominal vs. 120% Turnup)
 */

import { EquipmentNode, SolvedPlantModel, StreamEdge, SubPackageSummary } from './types';

export type PfdKgLayer = 'MASS_FLOW' | 'ENERGY_DUTY' | 'CASE_SENSITIVITY';

export interface PfdKgNode {
  id: string;
  tag: string;
  label: string;
  nodeType: 'EQUIPMENT' | 'OPC_IN' | 'OPC_OUT' | 'UTILITY_SINK';
  layer: PfdKgLayer;
  subPackage: string;
  metadata: Record<string, string | number>;
}

export interface PfdKgEdge {
  id: string;
  source: string;
  target: string;
  relation: 'MASS_FLOW' | 'TIE_POINT_IN' | 'TIE_POINT_OUT' | 'HEAT_IN' | 'HEAT_OUT' | 'POWER_DRAW' | 'POWER_GEN';
  layer: PfdKgLayer;
  streamId?: string;
  label: string;
  detail: string;
}

export interface PfdOpc {
  id: string;
  direction: 'IN' | 'OUT';
  stream: StreamEdge;
  tiePointId: string;
  remotePackage: string;
  remoteTag: string;
  localEquipmentId: string;
}

export interface CaseComparisonRow {
  caseId: string;
  label: string;
  massIn_tph: number;
  massOut_tph: number;
  heating_MW: number;
  cooling_MW: number;
  power_kW: number;
  maxVel_ms: number;
}

export interface PfdKnowledgeGraph {
  schema: 'superche-pfd-kg/v1';
  plantId: string;
  plantCode: string;
  plantTitle: string;
  activeCaseId: string;
  subsystemId: string;
  subsystemName: string;
  subsystemSummary: SubPackageSummary | null;
  generatedAt: string;

  equipment: EquipmentNode[];
  internalStreams: StreamEdge[];
  incomingOPCs: PfdOpc[];
  outgoingOPCs: PfdOpc[];
  nodes: PfdKgNode[];
  edges: PfdKgEdge[];
  caseComparison: CaseComparisonRow[];

  balance: {
    massIn_tph: number;
    massOut_tph: number;
    heating_MW: number;
    cooling_MW: number;
    netPower_kW: number;
    maxTemp_C: number;
    maxPress_bara: number;
  };

  stats: {
    equipmentCount: number;
    internalStreamCount: number;
    opcCount: number;
    nodeCount: number;
    edgeCount: number;
  };
}

export interface PfdAiQueryResult {
  intent:
    | 'MASS_ENERGY_BALANCE'
    | 'ENERGY_HOTSPOTS'
    | 'CASE_SENSITIVITY'
    | 'UPSTREAM'
    | 'DOWNSTREAM'
    | 'BOTTLENECK'
    | 'UTILITIES'
    | 'OVERVIEW';
  title: string;
  answerMarkdown: string;
  matchedTriples: PfdKgEdge[];
  highlightEquipmentIds: string[];
  highlightStreamIds: string[];
  followUps: string[];
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

export function buildSubsystemPfdGraph(
  model: SolvedPlantModel,
  subsystemId: string
): PfdKnowledgeGraph {
  const { equipment: allEq, streams: allStreams, packages } = model.active;
  const allEqMap = Object.fromEntries(allEq.map((e) => [e.id, e]));
  const isAll = subsystemId === 'ALL';
  const pkgSummary = isAll ? null : packages.find((p) => p.id === subsystemId) ?? null;

  const subEq = isAll ? allEq : allEq.filter((e) => e.subPackage === subsystemId);
  const subEqIds = new Set(subEq.map((e) => e.id));

  const internalStreams: StreamEdge[] = [];
  const incomingOPCs: PfdOpc[] = [];
  const outgoingOPCs: PfdOpc[] = [];

  for (const s of allStreams) {
    const fromIn = subEqIds.has(s.fromId);
    const toIn = subEqIds.has(s.toId);
    if (fromIn && toIn) {
      internalStreams.push(s);
    } else if (!fromIn && toIn) {
      const rem = allEqMap[s.fromId];
      incomingOPCs.push({
        id: `OPC-IN-${s.id}`,
        direction: 'IN',
        stream: s,
        tiePointId: s.tiePointId ?? `IN-${s.id}`,
        remotePackage: rem?.subPackage ?? 'BATTERY_LIMIT',
        remoteTag: rem?.tag ?? s.fromId,
        localEquipmentId: s.toId,
      });
    } else if (fromIn && !toIn) {
      const rem = allEqMap[s.toId];
      outgoingOPCs.push({
        id: `OPC-OUT-${s.id}`,
        direction: 'OUT',
        stream: s,
        tiePointId: s.tiePointId ?? `OUT-${s.id}`,
        remotePackage: rem?.subPackage ?? 'BATTERY_LIMIT',
        remoteTag: rem?.tag ?? s.toId,
        localEquipmentId: s.fromId,
      });
    }
  }

  const nodes: PfdKgNode[] = [];
  const edges: PfdKgEdge[] = [];
  const seen = new Set<string>();
  const addNode = (n: PfdKgNode) => {
    if (seen.has(n.id)) return;
    seen.add(n.id);
    nodes.push(n);
  };

  let heating_MW = 0;
  let cooling_MW = 0;
  let netPower_kW = 0;

  for (const eq of subEq) {
    addNode({
      id: eq.id,
      tag: eq.tag,
      label: eq.name,
      nodeType: 'EQUIPMENT',
      layer: 'MASS_FLOW',
      subPackage: eq.subPackage,
      metadata: {
        kind: eq.kind,
        temp_C: eq.operatingTemp_C,
        press_bara: eq.operatingPressure_bara,
        duty_MW: eq.duty_MW,
        power_kW: eq.power_kW,
      },
    });

    if (Math.abs(eq.duty_MW) >= 0.01) {
      const isCool = eq.kind === 'coolingtower' || eq.kind === 'chiller' || eq.name.toLowerCase().includes('cool') || eq.name.toLowerCase().includes('condens');
      if (isCool) {
        cooling_MW += Math.abs(eq.duty_MW);
        addNode({ id: 'UTIL-COOLING', tag: 'CW / CHILL', label: 'Cooling Utility Sink', nodeType: 'UTILITY_SINK', layer: 'ENERGY_DUTY', subPackage: 'UTILITIES', metadata: {} });
        edges.push({
          id: `E-COOL-${eq.id}`,
          source: eq.id,
          target: 'UTIL-COOLING',
          relation: 'HEAT_OUT',
          layer: 'ENERGY_DUTY',
          label: `${r2(Math.abs(eq.duty_MW))} MWth`,
          detail: `${eq.tag} (${eq.name}) rejects ${r2(Math.abs(eq.duty_MW))} MWth heat @ ${eq.operatingTemp_C}°C`,
        });
      } else {
        heating_MW += Math.abs(eq.duty_MW);
        addNode({ id: 'UTIL-HEAT', tag: 'STEAM / HEAT', label: 'Thermal Energy Supply', nodeType: 'UTILITY_SINK', layer: 'ENERGY_DUTY', subPackage: 'UTILITIES', metadata: {} });
        edges.push({
          id: `E-HEAT-${eq.id}`,
          source: 'UTIL-HEAT',
          target: eq.id,
          relation: 'HEAT_IN',
          layer: 'ENERGY_DUTY',
          label: `${r2(Math.abs(eq.duty_MW))} MWth`,
          detail: `${eq.tag} (${eq.name}) exchanges ${r2(Math.abs(eq.duty_MW))} MWth thermal duty @ ${eq.operatingTemp_C}°C`,
        });
      }
    }

    if (Math.abs(eq.power_kW) >= 1) {
      const isGen = eq.kind === 'turbine';
      netPower_kW += isGen ? -Math.abs(eq.power_kW) : Math.abs(eq.power_kW);
      addNode({ id: 'UTIL-ELEC', tag: 'ELEC BUS', label: 'Plant Electrical Bus', nodeType: 'UTILITY_SINK', layer: 'ENERGY_DUTY', subPackage: 'UTILITIES', metadata: {} });
      edges.push({
        id: `E-PWR-${eq.id}`,
        source: isGen ? eq.id : 'UTIL-ELEC',
        target: isGen ? 'UTIL-ELEC' : eq.id,
        relation: isGen ? 'POWER_GEN' : 'POWER_DRAW',
        layer: 'ENERGY_DUTY',
        label: `${Math.round(Math.abs(eq.power_kW))} kWe`,
        detail: `${eq.tag} (${eq.name}) ${isGen ? 'generates' : 'draws'} ${Math.round(Math.abs(eq.power_kW))} kWe`,
      });
    }
  }

  for (const s of internalStreams) {
    edges.push({
      id: `E-MFLOW-${s.id}`,
      source: s.fromId,
      target: s.toId,
      relation: 'MASS_FLOW',
      layer: 'MASS_FLOW',
      streamId: s.id,
      label: `${s.id} (${s.massFlow_tph} t/h)`,
      detail: `${s.name} · ${s.massFlow_tph} t/h @ ${s.temp_C}°C, ${s.pressure_bara} bara (${s.phase}, ${s.velocity_ms} m/s)`,
    });
  }

  for (const opc of incomingOPCs) {
    addNode({
      id: opc.id,
      tag: opc.tiePointId,
      label: `From ${opc.remotePackage} (${opc.remoteTag})`,
      nodeType: 'OPC_IN',
      layer: 'MASS_FLOW',
      subPackage: opc.remotePackage,
      metadata: { massFlow_tph: opc.stream.massFlow_tph, temp_C: opc.stream.temp_C, press_bara: opc.stream.pressure_bara },
    });
    edges.push({
      id: `E-IN-${opc.stream.id}`,
      source: opc.id,
      target: opc.localEquipmentId,
      relation: 'TIE_POINT_IN',
      layer: 'MASS_FLOW',
      streamId: opc.stream.id,
      label: `${opc.tiePointId} (${opc.stream.massFlow_tph} t/h)`,
      detail: `Inlet ${opc.stream.id} (${opc.stream.name}) from ${opc.remotePackage}: ${opc.stream.massFlow_tph} t/h @ ${opc.stream.temp_C}°C, ${opc.stream.pressure_bara} bara`,
    });
  }

  for (const opc of outgoingOPCs) {
    addNode({
      id: opc.id,
      tag: opc.tiePointId,
      label: `To ${opc.remotePackage} (${opc.remoteTag})`,
      nodeType: 'OPC_OUT',
      layer: 'MASS_FLOW',
      subPackage: opc.remotePackage,
      metadata: { massFlow_tph: opc.stream.massFlow_tph, temp_C: opc.stream.temp_C, press_bara: opc.stream.pressure_bara },
    });
    edges.push({
      id: `E-OUT-${opc.stream.id}`,
      source: opc.localEquipmentId,
      target: opc.id,
      relation: 'TIE_POINT_OUT',
      layer: 'MASS_FLOW',
      streamId: opc.stream.id,
      label: `${opc.tiePointId} (${opc.stream.massFlow_tph} t/h)`,
      detail: `Outlet ${opc.stream.id} (${opc.stream.name}) to ${opc.remotePackage}: ${opc.stream.massFlow_tph} t/h @ ${opc.stream.temp_C}°C, ${opc.stream.pressure_bara} bara`,
    });
  }

  // Layer 3: 50% Turndown vs. Nominal vs. 120% Turnup Sensitivity
  const caseList: { id: 'TURNDOWN_50' | 'NOMINAL' | 'TURNUP_120'; label: string }[] = [
    { id: 'TURNDOWN_50', label: '50% Turndown' },
    { id: 'NOMINAL', label: '100% Nominal' },
    { id: 'TURNUP_120', label: '120% Turnup' },
  ];

  const caseComparison: CaseComparisonRow[] = caseList.map(({ id, label }) => {
    const cs = model.allCases[id];
    const eqs = isAll ? cs.equipment : cs.equipment.filter((e) => e.subPackage === subsystemId);
    const ids = new Set(eqs.map((e) => e.id));
    let mIn = 0;
    let mOut = 0;
    let maxV = 0;
    for (const s of cs.streams) {
      const fi = ids.has(s.fromId);
      const ti = ids.has(s.toId);
      if (fi || ti) maxV = Math.max(maxV, s.velocity_ms);
      if (!fi && ti) mIn += s.massFlow_tph;
      if (fi && !ti) mOut += s.massFlow_tph;
    }
    let hMW = 0;
    let cMW = 0;
    let pKW = 0;
    for (const e of eqs) {
      const isCool = e.kind === 'coolingtower' || e.kind === 'chiller' || e.name.toLowerCase().includes('cool') || e.name.toLowerCase().includes('condens');
      if (isCool) cMW += Math.abs(e.duty_MW);
      else hMW += Math.abs(e.duty_MW);
      pKW += e.kind === 'turbine' ? -Math.abs(e.power_kW) : Math.abs(e.power_kW);
    }
    return {
      caseId: id,
      label,
      massIn_tph: r1(mIn),
      massOut_tph: r1(mOut),
      heating_MW: r2(hMW),
      cooling_MW: r2(cMW),
      power_kW: Math.round(pKW),
      maxVel_ms: r1(maxV),
    };
  });

  const massIn_tph = r1(incomingOPCs.reduce((a, o) => a + o.stream.massFlow_tph, 0));
  const massOut_tph = r1(outgoingOPCs.reduce((a, o) => a + o.stream.massFlow_tph, 0));

  return {
    schema: 'superche-pfd-kg/v1',
    plantId: model.plantId,
    plantCode: model.plantCode,
    plantTitle: model.plantTitle,
    activeCaseId: model.activeCaseId,
    subsystemId,
    subsystemName: isAll ? `Full Plant (${model.plantCode})` : pkgSummary?.name ?? subsystemId,
    subsystemSummary: pkgSummary,
    generatedAt: new Date().toISOString(),
    equipment: subEq,
    internalStreams,
    incomingOPCs,
    outgoingOPCs,
    nodes,
    edges,
    caseComparison,
    balance: {
      massIn_tph,
      massOut_tph,
      heating_MW: r2(heating_MW),
      cooling_MW: r2(cooling_MW),
      netPower_kW: Math.round(netPower_kW),
      maxTemp_C: Math.max(0, ...subEq.map((e) => e.operatingTemp_C)),
      maxPress_bara: Math.max(0, ...subEq.map((e) => e.operatingPressure_bara)),
    },
    stats: {
      equipmentCount: subEq.length,
      internalStreamCount: internalStreams.length,
      opcCount: incomingOPCs.length + outgoingOPCs.length,
      nodeCount: nodes.length,
      edgeCount: edges.length,
    },
  };
}

export function getSuggestedPfdPrompts(kg: PfdKnowledgeGraph): string[] {
  const eq0 = kg.equipment[0]?.tag ?? 'C-102';
  const eqMid = kg.equipment[Math.min(1, kg.equipment.length - 1)]?.tag ?? eq0;
  return [
    `What is the mass & energy balance of ${kg.subsystemId}?`,
    `Where are the largest heat duty & power consumers in ${kg.subsystemId}?`,
    `Compare 50% turndown vs 120% turnup for ${kg.subsystemId}`,
    `What feeds ${eqMid} and at what T, P, and flow?`,
    `Identify hydraulic & thermal bottlenecks in ${kg.subsystemId}`,
    `Show all utility & battery-limit streams for ${kg.subsystemId}`,
  ];
}

export function queryPfdKnowledgeGraph(
  kg: PfdKnowledgeGraph,
  rawQuestion: string
): PfdAiQueryResult {
  const ql = rawQuestion.trim().toLowerCase();
  const nodeMap = Object.fromEntries(kg.nodes.map((n) => [n.id, n]));
  const mentionedEq = kg.equipment.find(
    (e) => ql.includes(e.tag.toLowerCase()) || ql.includes(e.id.toLowerCase())
  );

  // 1. MASS & ENERGY BALANCE
  if (ql.includes('balance') || ql.includes('hmb') || ql.includes('mass')) {
    const inStr = kg.incomingOPCs.map((o) => `${o.stream.id} (${o.stream.massFlow_tph} t/h)`).join(', ') || 'Internal feed';
    const outStr = kg.outgoingOPCs.map((o) => `${o.stream.id} (${o.stream.massFlow_tph} t/h)`).join(', ') || 'Internal discharge';
    return {
      intent: 'MASS_ENERGY_BALANCE',
      title: `HMB Mass & Energy Balance — ${kg.subsystemName}`,
      answerMarkdown:
        `**Subsystem Envelope (${kg.activeCaseId}):**\n` +
        `- **Boundary Mass In:** ${kg.balance.massIn_tph} t/h (${inStr})\n` +
        `- **Boundary Mass Out:** ${kg.balance.massOut_tph} t/h (${outStr})\n` +
        `- **Process Heating Duty:** ${kg.balance.heating_MW} MWth\n` +
        `- **Process Cooling Rejection:** ${kg.balance.cooling_MW} MWth\n` +
        `- **Net Electrical Power:** ${kg.balance.netPower_kW.toLocaleString()} kWe\n` +
        `- **Peak Operating Envelope:** ${kg.balance.maxTemp_C} °C / ${kg.balance.maxPress_bara} bara`,
      matchedTriples: kg.edges.slice(0, 12),
      highlightEquipmentIds: kg.equipment.map((e) => e.id),
      highlightStreamIds: [...kg.internalStreams.map((s) => s.id), ...kg.incomingOPCs.map((o) => o.stream.id), ...kg.outgoingOPCs.map((o) => o.stream.id)],
      followUps: [`Where are the largest heat duty & power consumers in ${kg.subsystemId}?`, `Compare 50% turndown vs 120% turnup for ${kg.subsystemId}`],
    };
  }

  // 2. ENERGY & POWER HOTSPOTS
  if (ql.includes('heat') || ql.includes('duty') || ql.includes('power') || ql.includes('energy') || ql.includes('largest') || ql.includes('biggest')) {
    const byDuty = [...kg.equipment].filter((e) => Math.abs(e.duty_MW) > 0.01).sort((a, b) => Math.abs(b.duty_MW) - Math.abs(a.duty_MW));
    const byPower = [...kg.equipment].filter((e) => Math.abs(e.power_kW) >= 1).sort((a, b) => Math.abs(b.power_kW) - Math.abs(a.power_kW));
    const dutyLines = byDuty.slice(0, 4).map((e) => `- **${e.tag} (${e.name})**: ${r2(Math.abs(e.duty_MW))} MWth @ ${e.operatingTemp_C}°C`);
    const pwrLines = byPower.slice(0, 4).map((e) => `- **${e.tag} (${e.name})**: ${Math.round(Math.abs(e.power_kW)).toLocaleString()} kWe (${e.kind === 'turbine' ? 'Generated' : 'Consumed'})`);
    const topIds = Array.from(new Set([...byDuty.slice(0, 2), ...byPower.slice(0, 2)].map((e) => e.id)));
    return {
      intent: 'ENERGY_HOTSPOTS',
      title: `Top Thermal Duty & Electrical Power Drivers — ${kg.subsystemName}`,
      answerMarkdown:
        `**Top Thermal Units (Total Heat ${kg.balance.heating_MW} MWth / Cool ${kg.balance.cooling_MW} MWth):**\n${dutyLines.join('\n') || '- None'}\n\n` +
        `**Top Electrical Loads (Net ${kg.balance.netPower_kW.toLocaleString()} kWe):**\n${pwrLines.join('\n') || '- None'}`,
      matchedTriples: kg.edges.filter((e) => e.layer === 'ENERGY_DUTY'),
      highlightEquipmentIds: topIds,
      highlightStreamIds: [],
      followUps: [`Compare 50% turndown vs 120% turnup for ${kg.subsystemId}`, `Identify hydraulic & thermal bottlenecks in ${kg.subsystemId}`],
    };
  }

  // 3. TURNDOWN 50% VS TURNUP 120%
  if (ql.includes('turndown') || ql.includes('turnup') || ql.includes('50%') || ql.includes('120%') || ql.includes('compare') || ql.includes('case')) {
    const rows = kg.caseComparison.map(
      (c) => `- **${c.label}**: In ${c.massIn_tph} t/h | Heat ${c.heating_MW} MWth | Cool ${c.cooling_MW} MWth | Power ${c.power_kW.toLocaleString()} kWe | Max Vel ${c.maxVel_ms} m/s`
    );
    return {
      intent: 'CASE_SENSITIVITY',
      title: `50% Turndown vs. 100% Nominal vs. 120% Turnup — ${kg.subsystemName}`,
      answerMarkdown: `Live HMB operating-envelope sensitivity across all 3 throughput cases:\n\n${rows.join('\n')}`,
      matchedTriples: kg.edges.filter((e) => e.layer === 'MASS_FLOW').slice(0, 8),
      highlightEquipmentIds: kg.equipment.map((e) => e.id),
      highlightStreamIds: kg.internalStreams.map((s) => s.id),
      followUps: [`Identify hydraulic & thermal bottlenecks in ${kg.subsystemId}`],
    };
  }

  // 4. BOTTLENECKS / DEBOTTLENECKING
  if (ql.includes('bottleneck') || ql.includes('stress') || ql.includes('velocity') || ql.includes('limit') || ql.includes('debottleneck')) {
    const allSubStreams = [...kg.internalStreams, ...kg.incomingOPCs.map((o) => o.stream), ...kg.outgoingOPCs.map((o) => o.stream)];
    const highVel = [...allSubStreams].sort((a, b) => b.velocity_ms - a.velocity_ms).slice(0, 3);
    const highStress = [...allSubStreams].sort((a, b) => b.stress.governingRatio - a.stress.governingRatio).slice(0, 3);
    const warnEq = kg.equipment.filter((e) => e.status !== 'ok');

    const lines = [
      `**Highest Velocity Lines (120% Turnup Check):**`,
      ...highVel.map((s) => `- **${s.id} (${s.nominalSize_in}" ${s.phase})**: ${s.velocity_ms} m/s · ΔP = ${s.pressureDrop_bar} bar (${s.name})`),
      `\n**Highest ASME B31.3 Pipe Stress Ratios:**`,
      ...highStress.map((s) => `- **${s.id}**: ${Math.round(s.stress.governingRatio * 100)}% allowable (ΔL = ${s.stress.thermalGrowth_mm} mm)`),
      `\n**Equipment Design Alerts:** ${warnEq.length === 0 ? 'All units OK at current case.' : warnEq.map((e) => `${e.tag} (${e.status})`).join(', ')}`,
    ];
    return {
      intent: 'BOTTLENECK',
      title: `Hydraulic & Thermal Bottleneck Screening — ${kg.subsystemName}`,
      answerMarkdown: lines.join('\n'),
      matchedTriples: kg.edges.filter((e) => highVel.some((s) => s.id === e.streamId)),
      highlightEquipmentIds: warnEq.map((e) => e.id),
      highlightStreamIds: highVel.map((s) => s.id),
      followUps: [`What is the mass & energy balance of ${kg.subsystemId}?`],
    };
  }

  // 5. UPSTREAM / DOWNSTREAM FLOW TRACE
  if (ql.includes('feed') || ql.includes('upstream') || ql.includes('downstream') || ql.includes('go to') || mentionedEq) {
    const target = mentionedEq ?? kg.equipment[Math.min(1, kg.equipment.length - 1)] ?? kg.equipment[0];
    const isDown = ql.includes('downstream') || ql.includes('go to') || ql.includes('outlet');
    const flowEdges = kg.edges.filter((e) => e.layer === 'MASS_FLOW');
    const matched = flowEdges.filter((e) => (isDown ? e.source === target?.id : e.target === target?.id));
    const lines =
      matched.length === 0
        ? [`- No direct ${isDown ? 'downstream' : 'upstream'} streams inside \`${kg.subsystemId}\` for **${target?.tag}**.`]
        : matched.map((e) => `- **${nodeMap[e.source]?.tag ?? e.source}** → **${nodeMap[e.target]?.tag ?? e.target}**: ${e.detail}`);
    return {
      intent: isDown ? 'DOWNSTREAM' : 'UPSTREAM',
      title: `${isDown ? 'Downstream' : 'Upstream'} HMB Flow Trace — ${target?.tag ?? kg.subsystemId}`,
      answerMarkdown: `Process streams ${isDown ? 'leaving' : 'feeding'} **${target?.tag} (${target?.name})**:\n\n${lines.join('\n')}`,
      matchedTriples: matched,
      highlightEquipmentIds: target ? [target.id] : [],
      highlightStreamIds: matched.map((e) => e.streamId).filter(Boolean) as string[],
      followUps: [`What is the mass & energy balance of ${kg.subsystemId}?`],
    };
  }

  // 6. UTILITIES & TIE-POINTS
  if (ql.includes('utilit') || ql.includes('tie') || ql.includes('steam') || ql.includes('boundary')) {
    const inLines = kg.incomingOPCs.map((o) => `- **IN ${o.tiePointId}** (${o.stream.id}): ${o.stream.massFlow_tph} t/h @ ${o.stream.temp_C}°C, ${o.stream.pressure_bara}b from ${o.remotePackage}`);
    const outLines = kg.outgoingOPCs.map((o) => `- **OUT ${o.tiePointId}** (${o.stream.id}): ${o.stream.massFlow_tph} t/h @ ${o.stream.temp_C}°C, ${o.stream.pressure_bara}b to ${o.remotePackage}`);
    return {
      intent: 'UTILITIES',
      title: `Utility & Battery-Limit Interface Summary — ${kg.subsystemName}`,
      answerMarkdown:
        `**Incoming Tie-Points (${kg.incomingOPCs.length}):**\n${inLines.join('\n') || '- None'}\n\n` +
        `**Outgoing Tie-Points (${kg.outgoingOPCs.length}):**\n${outLines.join('\n') || '- None'}\n\n` +
        `**Utilities:** Heating ${kg.balance.heating_MW} MWth · Cooling ${kg.balance.cooling_MW} MWth · Net Power ${kg.balance.netPower_kW.toLocaleString()} kWe.`,
      matchedTriples: kg.edges.filter((e) => e.relation === 'TIE_POINT_IN' || e.relation === 'TIE_POINT_OUT' || e.layer === 'ENERGY_DUTY'),
      highlightEquipmentIds: kg.equipment.map((e) => e.id),
      highlightStreamIds: [...kg.incomingOPCs.map((o) => o.stream.id), ...kg.outgoingOPCs.map((o) => o.stream.id)],
      followUps: [`Compare 50% turndown vs 120% turnup for ${kg.subsystemId}`],
    };
  }

  return {
    intent: 'OVERVIEW',
    title: `Subsystem PFD HMB Summary — ${kg.subsystemName}`,
    answerMarkdown:
      `**${kg.subsystemName}** (${kg.plantCode} · ${kg.activeCaseId}):\n` +
      `- ${kg.stats.equipmentCount} equipment units, ${kg.stats.internalStreamCount} internal streams, ${kg.stats.opcCount} battery-limit OPCs.\n` +
      `- Mass In/Out: ${kg.balance.massIn_tph} / ${kg.balance.massOut_tph} t/h · Heat: ${kg.balance.heating_MW} MWth · Cool: ${kg.balance.cooling_MW} MWth · Power: ${kg.balance.netPower_kW.toLocaleString()} kWe.`,
    matchedTriples: kg.edges.slice(0, 10),
    highlightEquipmentIds: kg.equipment.map((e) => e.id),
    highlightStreamIds: kg.internalStreams.map((s) => s.id),
    followUps: getSuggestedPfdPrompts(kg).slice(0, 3),
  };
}

export function exportPfdGraphJSON(kg: PfdKnowledgeGraph): void {
  const blob = new Blob([JSON.stringify(kg, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SuperChE_${kg.plantCode}_${kg.subsystemId}_PFD_KnowledgeGraph.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportPfdGraphCypher(kg: PfdKnowledgeGraph): void {
  const esc = (s: string) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const lines = [
    `// SuperChE PFD-AI HMB Knowledge Graph (Neo4j Cypher)`,
    `// Plant: ${kg.plantCode} | Subsystem: ${kg.subsystemId} | Case: ${kg.activeCaseId}`,
    ...kg.nodes.map(
      (n) => `MERGE (n_${n.id.replace(/[^A-Za-z0-9_]/g, '_')}:${n.nodeType} {id: '${esc(n.id)}', tag: '${esc(n.tag)}', label: '${esc(n.label)}', layer: '${n.layer}'});`
    ),
    ...kg.edges.map(
      (e) => `MATCH (a {id: '${esc(e.source)}'}), (b {id: '${esc(e.target)}'}) MERGE (a)-[:${e.relation} {label: '${esc(e.label)}', detail: '${esc(e.detail)}'}]->(b);`
    ),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SuperChE_${kg.plantCode}_${kg.subsystemId}_PFD_KG.cypher`;
  a.click();
  URL.revokeObjectURL(url);
}

export function buildPfdClaudeContext(kg: PfdKnowledgeGraph): string {
  const nodeMap = Object.fromEntries(kg.nodes.map((n) => [n.id, n]));
  return [
    `# SuperChE Subsystem PFD HMB Knowledge Graph (${kg.plantCode} · ${kg.subsystemId})`,
    `Balance: Mass In ${kg.balance.massIn_tph} t/h | Out ${kg.balance.massOut_tph} t/h | Heat ${kg.balance.heating_MW} MWth | Cool ${kg.balance.cooling_MW} MWth | Power ${kg.balance.netPower_kW} kWe`,
    ``,
    `## Mass Flow Triples`,
    ...kg.edges.filter((e) => e.layer === 'MASS_FLOW').map((e) => `- (${nodeMap[e.source]?.tag ?? e.source}) -[:${e.relation}]-> (${nodeMap[e.target]?.tag ?? e.target}) | ${e.detail}`),
    ``,
    `## Energy & Utility Triples`,
    ...kg.edges.filter((e) => e.layer === 'ENERGY_DUTY').map((e) => `- (${nodeMap[e.source]?.tag ?? e.source}) -[:${e.relation}]-> (${nodeMap[e.target]?.tag ?? e.target}) | ${e.detail}`),
  ].join('\n');
}
