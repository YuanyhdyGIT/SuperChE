/**
 * SuperChE PID-AI — Subsystem P&ID Knowledge Graph (pid-to-kg) & AI Reasoning Engine
 *
 * Inspired by ScottDuncanAI.com (P&ID-to-Knowledge-Graph & Industrial AI Troubleshooting):
 * Converts any SuperChE Sub-Package / Subsystem P&ID into a 3-Layer Process Knowledge Graph:
 *   Layer 1: Process Flow Graph   (Equipment, Valves, Pipes, Battery-Limit Off-Page Connectors)
 *   Layer 2: Measurement Graph    (ISA-5.1 Transmitters -> Measured Variable & Host Tag)
 *   Layer 3: Control & Safety     (Sensor -> DCS Controller -> Final Element + API 520 PSV + IEC 61511 SIS)
 *
 * Supports deterministic graph-traversal Q&A (upstream/downstream, transmitters, control loops,
 * trip/failure RCA, tie-points, HAZOP guidewords) with live P&ID path highlighting, plus
 * LLM/MCP-ready JSON and Neo4j Cypher exports.
 */

import { buildInstrumentIndex, InstrumentRow } from './docGenerator';
import {
  buildCauseEffectMatrix,
  buildReliefRegister,
  computeAsmeVessels,
  ReliefDeviceRow,
} from './ifcEngineeringEngine';
import { EquipmentNode, SolvedPlantModel, StreamEdge, SubPackageSummary } from './types';

export type KgLayer = 'PROCESS_FLOW' | 'MEASUREMENT' | 'CONTROL_SAFETY';

export type KgNodeType =
  | 'EQUIPMENT'
  | 'OPC_IN'
  | 'OPC_OUT'
  | 'TRANSMITTER'
  | 'CONTROLLER'
  | 'FINAL_ELEMENT'
  | 'PSV'
  | 'SIS_INTERLOCK';

export interface KgNode {
  id: string;
  tag: string;
  label: string;
  nodeType: KgNodeType;
  layer: KgLayer;
  subPackage: string;
  metadata: Record<string, string | number | boolean>;
}

export type KgRelation =
  | 'FEEDS'
  | 'TIE_POINT_IN'
  | 'TIE_POINT_OUT'
  | 'MEASURES'
  | 'SENDS_SIGNAL'
  | 'MANIPULATES'
  | 'PROTECTS_RELIEF'
  | 'TRIPS_INTERLOCK';

export interface KgEdge {
  id: string;
  source: string;
  target: string;
  relation: KgRelation;
  layer: KgLayer;
  streamId?: string;
  label: string;
  detail: string;
}

export interface ControlLoopRecord {
  loopId: string;
  variable: string;
  sensorTag: string;
  controllerTag: string;
  finalElementTag: string;
  hostEquipmentTag: string;
  streamId?: string;
  failAction: string;
  silRating: string;
  ioType: string;
  description: string;
}

export interface OffPageConnector {
  id: string;
  direction: 'IN' | 'OUT';
  stream: StreamEdge;
  tiePointId: string;
  remotePackage: string;
  remoteTag: string;
  localEquipmentId: string;
}

export interface PidKnowledgeGraph {
  schema: 'superche-pid-kg/v1';
  plantId: string;
  plantCode: string;
  plantTitle: string;
  activeCaseId: string;
  subsystemId: string;
  subsystemName: string;
  subsystemSummary: SubPackageSummary | null;
  generatedAt: string;

  // Filtered Subsystem Entities
  equipment: EquipmentNode[];
  internalStreams: StreamEdge[];
  incomingOPCs: OffPageConnector[];
  outgoingOPCs: OffPageConnector[];
  instruments: InstrumentRow[];
  reliefDevices: ReliefDeviceRow[];
  controlLoops: ControlLoopRecord[];

  // 3-Layer Knowledge Graph
  nodes: KgNode[];
  edges: KgEdge[];

  // Stats
  stats: {
    equipmentCount: number;
    internalStreamCount: number;
    opcCount: number;
    instrumentCount: number;
    controlLoopCount: number;
    psvCount: number;
    sisCount: number;
    nodeCount: number;
    edgeCount: number;
  };
}

export interface PidAiQueryResult {
  intent:
    | 'UPSTREAM'
    | 'DOWNSTREAM'
    | 'INSTRUMENTS'
    | 'CONTROL_LOOPS'
    | 'FAILURE_RCA'
    | 'TIE_POINTS'
    | 'HAZOP'
    | 'TAG_SUMMARY'
    | 'SUBSYSTEM_OVERVIEW';
  title: string;
  answerMarkdown: string;
  matchedTriples: KgEdge[];
  highlightEquipmentIds: string[];
  highlightStreamIds: string[];
  highlightLoopIds: string[];
  followUps: string[];
}

function inferControllerTag(sensorTag: string): { controller: string; variable: string } {
  const parts = sensorTag.split('-');
  const prefix = (parts[0] || 'PT').toUpperCase();
  const num = parts.slice(1).join('-') || '101';
  if (prefix.startsWith('FT') || prefix.startsWith('FI')) return { controller: `FIC-${num}`, variable: 'Flow' };
  if (prefix.startsWith('PT') || prefix.startsWith('PI') || prefix.startsWith('PD'))
    return { controller: `PIC-${num}`, variable: 'Pressure' };
  if (prefix.startsWith('TT') || prefix.startsWith('TI')) return { controller: `TIC-${num}`, variable: 'Temperature' };
  if (prefix.startsWith('LT') || prefix.startsWith('LI')) return { controller: `LIC-${num}`, variable: 'Level' };
  if (prefix.startsWith('AT') || prefix.startsWith('AI')) return { controller: `AIC-${num}`, variable: 'Composition / Analyzer' };
  if (prefix.startsWith('VT') || prefix.startsWith('ST')) return { controller: `SIC-${num}`, variable: 'Speed / Vibration' };
  return { controller: `UIC-${num}`, variable: 'Process Variable' };
}

/**
 * Builds the 3-Layer Process Knowledge Graph (Process Flow + Measurement + Control/Safety)
 * for a chosen Sub-Package / Subsystem (or 'ALL').
 */
export function buildSubsystemKnowledgeGraph(
  model: SolvedPlantModel,
  subsystemId: string
): PidKnowledgeGraph {
  const { equipment: allEq, streams: allStreams, packages } = model.active;
  const allEqMap = Object.fromEntries(allEq.map((e) => [e.id, e]));
  const isAll = subsystemId === 'ALL';
  const pkgSummary = isAll ? null : packages.find((p) => p.id === subsystemId) ?? null;

  const subEq = isAll ? allEq : allEq.filter((e) => e.subPackage === subsystemId);
  const subEqIds = new Set(subEq.map((e) => e.id));
  const subEqTags = new Set(subEq.map((e) => e.tag));

  const internalStreams: StreamEdge[] = [];
  const incomingOPCs: OffPageConnector[] = [];
  const outgoingOPCs: OffPageConnector[] = [];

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

  // Pull live ISA-5.1 Instruments, ASME/API 520 PSVs, and IEC 61511 C&E Matrix
  const allInstruments = buildInstrumentIndex(model);
  const subInstruments = isAll
    ? allInstruments
    : allInstruments.filter(
        (inst) => inst.subPackage === subsystemId || subEqTags.has(inst.equipmentTag)
      );

  const vessels = computeAsmeVessels(model);
  const allReliefs = buildReliefRegister(model, vessels);
  const subReliefs = isAll
    ? allReliefs
    : allReliefs.filter((r) => subEqTags.has(r.protectedTag));

  const ceMatrix = buildCauseEffectMatrix(model);

  // Assemble Knowledge Graph Nodes & Edges
  const nodes: KgNode[] = [];
  const edges: KgEdge[] = [];
  const nodeIds = new Set<string>();

  const addNode = (n: KgNode) => {
    if (nodeIds.has(n.id)) return;
    nodeIds.add(n.id);
    nodes.push(n);
  };

  // LAYER 1: EQUIPMENT + PROCESS FLOW + OFF-PAGE CONNECTORS
  for (const eq of subEq) {
    addNode({
      id: eq.id,
      tag: eq.tag,
      label: eq.name,
      nodeType: eq.kind === 'psv' ? 'PSV' : 'EQUIPMENT',
      layer: 'PROCESS_FLOW',
      subPackage: eq.subPackage,
      metadata: {
        kind: eq.kind,
        material: eq.material,
        operatingTemp_C: eq.operatingTemp_C,
        operatingPressure_bara: eq.operatingPressure_bara,
        designPressure_bara: eq.designPressure_bara,
        duty_MW: eq.duty_MW,
        power_kW: eq.power_kW,
        status: eq.status,
      },
    });
  }

  for (const s of internalStreams) {
    edges.push({
      id: `E-FLOW-${s.id}`,
      source: s.fromId,
      target: s.toId,
      relation: 'FEEDS',
      layer: 'PROCESS_FLOW',
      streamId: s.id,
      label: `${s.id} (${s.nominalSize_in}")`,
      detail: `${s.name} · ${s.lineNumber} · ${s.massFlow_tph} t/h @ ${s.temp_C}°C, ${s.pressure_bara} bara (${s.phase})`,
    });
  }

  for (const opc of incomingOPCs) {
    addNode({
      id: opc.id,
      tag: opc.tiePointId,
      label: `From ${opc.remotePackage} (${opc.remoteTag})`,
      nodeType: 'OPC_IN',
      layer: 'PROCESS_FLOW',
      subPackage: opc.remotePackage,
      metadata: {
        streamId: opc.stream.id,
        lineNumber: opc.stream.lineNumber,
        massFlow_tph: opc.stream.massFlow_tph,
        temp_C: opc.stream.temp_C,
        pressure_bara: opc.stream.pressure_bara,
      },
    });
    edges.push({
      id: `E-OPC-IN-${opc.stream.id}`,
      source: opc.id,
      target: opc.localEquipmentId,
      relation: 'TIE_POINT_IN',
      layer: 'PROCESS_FLOW',
      streamId: opc.stream.id,
      label: `${opc.tiePointId} (${opc.stream.id})`,
      detail: `Incoming tie-point from ${opc.remotePackage} (${opc.remoteTag}) · ${opc.stream.massFlow_tph} t/h @ ${opc.stream.temp_C}°C, ${opc.stream.pressure_bara} bara`,
    });
  }

  for (const opc of outgoingOPCs) {
    addNode({
      id: opc.id,
      tag: opc.tiePointId,
      label: `To ${opc.remotePackage} (${opc.remoteTag})`,
      nodeType: 'OPC_OUT',
      layer: 'PROCESS_FLOW',
      subPackage: opc.remotePackage,
      metadata: {
        streamId: opc.stream.id,
        lineNumber: opc.stream.lineNumber,
        massFlow_tph: opc.stream.massFlow_tph,
        temp_C: opc.stream.temp_C,
        pressure_bara: opc.stream.pressure_bara,
      },
    });
    edges.push({
      id: `E-OPC-OUT-${opc.stream.id}`,
      source: opc.localEquipmentId,
      target: opc.id,
      relation: 'TIE_POINT_OUT',
      layer: 'PROCESS_FLOW',
      streamId: opc.stream.id,
      label: `${opc.tiePointId} (${opc.stream.id})`,
      detail: `Outgoing tie-point to ${opc.remotePackage} (${opc.remoteTag}) · ${opc.stream.massFlow_tph} t/h @ ${opc.stream.temp_C}°C, ${opc.stream.pressure_bara} bara`,
    });
  }

  // LAYER 2 & LAYER 3: INSTRUMENTS, CONTROL LOOPS, PSVs & SIS INTERLOCKS
  const controlLoops: ControlLoopRecord[] = [];
  const controlValvesByEq = new Map<string, { valveTag: string; stream?: StreamEdge; inst?: InstrumentRow }>();

  for (const s of [...internalStreams, ...incomingOPCs.map((o) => o.stream), ...outgoingOPCs.map((o) => o.stream)]) {
    if (s.controlValveTag) {
      const host = subEqIds.has(s.fromId) ? s.fromId : s.toId;
      controlValvesByEq.set(host, { valveTag: s.controlValveTag, stream: s });
    }
  }

  for (const inst of subInstruments) {
    const hostEq = subEq.find((e) => e.tag === inst.equipmentTag) ?? subEq[0];
    const hostId = hostEq?.id ?? inst.equipmentTag;

    if (inst.category === 'Control Valve' || inst.category === 'Drive / Switch') {
      addNode({
        id: `FE-${inst.tag}`,
        tag: inst.tag,
        label: inst.service,
        nodeType: 'FINAL_ELEMENT',
        layer: 'CONTROL_SAFETY',
        subPackage: inst.subPackage,
        metadata: {
          category: inst.category,
          failAction: inst.failAction,
          silRating: inst.silRating,
          ioType: inst.ioType,
          lineNumber: inst.lineNumber,
        },
      });
      if (!controlValvesByEq.has(hostId)) {
        controlValvesByEq.set(hostId, { valveTag: inst.tag, inst });
      }
      continue;
    }

    if (inst.category === 'Safety Valve') {
      addNode({
        id: `PSV-${inst.tag}`,
        tag: inst.tag,
        label: inst.service,
        nodeType: 'PSV',
        layer: 'CONTROL_SAFETY',
        subPackage: inst.subPackage,
        metadata: {
          silRating: inst.silRating,
          failAction: inst.failAction,
          normalCondition: inst.normalCondition,
        },
      });
      edges.push({
        id: `E-PSV-${inst.tag}`,
        source: `PSV-${inst.tag}`,
        target: hostId,
        relation: 'PROTECTS_RELIEF',
        layer: 'CONTROL_SAFETY',
        label: `API 520 Relief`,
        detail: `${inst.tag} protects ${hostEq?.tag ?? hostId} (${inst.normalCondition})`,
      });
      continue;
    }

    // Standard Transmitter / Analyzer -> Layer 2 Measurement
    const txId = `TX-${inst.tag}`;
    addNode({
      id: txId,
      tag: inst.tag,
      label: inst.service,
      nodeType: 'TRANSMITTER',
      layer: 'MEASUREMENT',
      subPackage: inst.subPackage,
      metadata: {
        category: inst.category,
        silRating: inst.silRating,
        ioType: inst.ioType,
        normalCondition: inst.normalCondition,
      },
    });
    edges.push({
      id: `E-MEAS-${inst.tag}`,
      source: txId,
      target: hostId,
      relation: 'MEASURES',
      layer: 'MEASUREMENT',
      label: inst.category === 'Analyzer' ? 'Analyzes' : 'Measures',
      detail: `${inst.tag} (${inst.ioType}, ${inst.silRating}) measures ${inst.service} on ${hostEq?.tag ?? hostId} (${inst.normalCondition})`,
    });

    // Pair transmitter with DCS Controller & Final Control Element when applicable
    const pairedCv = controlValvesByEq.get(hostId);
    const isSil = inst.silRating === 'SIL-1' || inst.silRating === 'SIL-2';
    if (pairedCv || isSil) {
      const { controller, variable } = inferControllerTag(inst.tag);
      const ctrlTag = isSil ? `SIS-${inst.tag.split('-')[1] ?? '01'}` : controller;
      const ctrlId = `CTRL-${ctrlTag}`;
      const feTag = pairedCv?.valveTag ?? (isSil ? `ESDV-${hostEq?.tag ?? '01'}` : `VFD-${hostEq?.tag ?? '01'}`);
      const feId = `FE-${feTag}`;

      addNode({
        id: ctrlId,
        tag: ctrlTag,
        label: isSil ? `SIS Logic Solver (${inst.silRating})` : `DCS ${variable} Controller`,
        nodeType: isSil ? 'SIS_INTERLOCK' : 'CONTROLLER',
        layer: 'CONTROL_SAFETY',
        subPackage: inst.subPackage,
        metadata: { silRating: inst.silRating, variable },
      });
      addNode({
        id: feId,
        tag: feTag,
        label: pairedCv?.stream ? `Modulates ${pairedCv.stream.name}` : `Actuates ${hostEq?.name ?? hostId}`,
        nodeType: 'FINAL_ELEMENT',
        layer: 'CONTROL_SAFETY',
        subPackage: inst.subPackage,
        metadata: { failAction: pairedCv?.inst?.failAction ?? (isSil ? 'Fail-Close (FC)' : 'Fail-Last (FL)') },
      });

      edges.push({
        id: `E-SIG-${inst.tag}-${ctrlTag}`,
        source: txId,
        target: ctrlId,
        relation: 'SENDS_SIGNAL',
        layer: 'CONTROL_SAFETY',
        label: inst.ioType,
        detail: `${inst.tag} transmits ${variable} signal (${inst.ioType}) to ${ctrlTag}`,
      });
      edges.push({
        id: `E-MANIP-${ctrlTag}-${feTag}`,
        source: ctrlId,
        target: feId,
        relation: isSil ? 'TRIPS_INTERLOCK' : 'MANIPULATES',
        layer: 'CONTROL_SAFETY',
        streamId: pairedCv?.stream?.id,
        label: isSil ? `Trips (${inst.silRating})` : 'Controls',
        detail: `${ctrlTag} ${isSil ? 'trips' : 'manipulates'} ${feTag} on ${hostEq?.tag ?? hostId}`,
      });

      controlLoops.push({
        loopId: `LOOP-${String(controlLoops.length + 1).padStart(2, '0')}`,
        variable,
        sensorTag: inst.tag,
        controllerTag: ctrlTag,
        finalElementTag: feTag,
        hostEquipmentTag: hostEq?.tag ?? hostId,
        streamId: pairedCv?.stream?.id,
        failAction: pairedCv?.inst?.failAction ?? (isSil ? 'Fail-Close (FC)' : 'Fail-Safe'),
        silRating: inst.silRating,
        ioType: inst.ioType,
        description: `${inst.tag} → ${ctrlTag} → ${feTag} (${inst.service})`,
      });
    }
  }

  // Add API 520 Relief Register devices not already added
  for (const rel of subReliefs) {
    const psvId = `PSV-${rel.psvTag}`;
    const targetEq = subEq.find((e) => e.tag === rel.protectedTag);
    if (!nodeIds.has(psvId) && targetEq) {
      addNode({
        id: psvId,
        tag: rel.psvTag,
        label: `API 520 ${rel.apiOrifice} Relief (${rel.setPressure_barg} barg)`,
        nodeType: 'PSV',
        layer: 'CONTROL_SAFETY',
        subPackage: targetEq.subPackage,
        metadata: {
          setPressure_barg: rel.setPressure_barg,
          reliefLoad_tph: rel.reliefLoad_tph,
          apiOrifice: rel.apiOrifice,
          governingCase: rel.governingCase,
          dischargeTo: rel.dischargeTo,
        },
      });
      edges.push({
        id: `E-REL-${rel.psvTag}`,
        source: psvId,
        target: targetEq.id,
        relation: 'PROTECTS_RELIEF',
        layer: 'CONTROL_SAFETY',
        label: `Set ${rel.setPressure_barg} barg (${rel.apiOrifice})`,
        detail: `${rel.psvTag} protects ${rel.protectedTag} against ${rel.governingCase} (${rel.reliefLoad_tph} t/h -> ${rel.dischargeTo})`,
      });
    }
  }

  // Add IEC 61511 C&E Matrix SIFs that affect equipment in this subsystem
  let sisCount = 0;
  for (const sif of ceMatrix.rows) {
    const matchesSub =
      isAll ||
      subEq.some(
        (e) =>
          sif.causeTag.includes(e.tag.split('-')[1] ?? '___') ||
          sif.causeDescription.toLowerCase().includes(e.tag.toLowerCase()) ||
          sif.causeDescription.toLowerCase().includes(e.name.split(' ')[0].toLowerCase())
      );
    if (!matchesSub) continue;
    sisCount += 1;
    const sifNodeId = `SIF-${sif.sifId}`;
    addNode({
      id: sifNodeId,
      tag: sif.sifId,
      label: `${sif.causeTag}: ${sif.causeDescription}`,
      nodeType: 'SIS_INTERLOCK',
      layer: 'CONTROL_SAFETY',
      subPackage: subsystemId,
      metadata: { sil: sif.sil, voting: sif.voting, setpoint: sif.setpoint },
    });
    const hostEq = subEq.find((e) => sif.causeDescription.toLowerCase().includes(e.tag.toLowerCase())) ?? subEq[0];
    if (hostEq) {
      edges.push({
        id: `E-SIF-${sif.sifId}-${hostEq.id}`,
        source: sifNodeId,
        target: hostEq.id,
        relation: 'TRIPS_INTERLOCK',
        layer: 'CONTROL_SAFETY',
        label: `${sif.sil} (${sif.voting})`,
        detail: `${sif.sifId} (${sif.causeTag} @ ${sif.setpoint}) trips safety interlocks on ${hostEq.tag}`,
      });
    }
  }

  return {
    schema: 'superche-pid-kg/v1',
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
    instruments: subInstruments,
    reliefDevices: subReliefs,
    controlLoops,
    nodes,
    edges,
    stats: {
      equipmentCount: subEq.length,
      internalStreamCount: internalStreams.length,
      opcCount: incomingOPCs.length + outgoingOPCs.length,
      instrumentCount: subInstruments.length,
      controlLoopCount: controlLoops.length,
      psvCount: subReliefs.length,
      sisCount,
      nodeCount: nodes.length,
      edgeCount: edges.length,
    },
  };
}

/**
 * Generates contextual ScottDuncanAI-style quick-query chips using real tags from the active subsystem.
 */
export function getSuggestedPrompts(kg: PidKnowledgeGraph): string[] {
  const eq0 = kg.equipment[0]?.tag ?? 'C-102';
  const eqMid = kg.equipment[Math.min(1, kg.equipment.length - 1)]?.tag ?? eq0;
  const eqLast = kg.equipment[kg.equipment.length - 1]?.tag ?? eq0;
  const loop0 = kg.controlLoops[0]?.controllerTag ?? kg.controlLoops[0]?.finalElementTag;

  const prompts = [
    `What feeds ${eqMid}?`,
    `What is downstream of ${eq0}?`,
    `Which transmitters & instruments sit on ${eqMid}?`,
    loop0 ? `What does ${loop0} control and what is its fail action?` : `Show all control loops in this subsystem`,
    `What happens if ${eqLast} trips or fails? (RCA & safety interlocks)`,
    `Run a HAZOP guideword check (No Flow / High Pressure) for ${kg.subsystemId}`,
  ];
  return prompts;
}

/**
 * Deterministic Graph-Reasoning PID-AI Query Engine.
 * Traces real Knowledge Graph paths and returns structured answers + SVG highlight sets.
 */
export function queryPidKnowledgeGraph(
  kg: PidKnowledgeGraph,
  model: SolvedPlantModel,
  rawQuestion: string
): PidAiQueryResult {
  const q = rawQuestion.trim();
  const ql = q.toLowerCase();

  // Detect any referenced equipment, stream, instrument, or controller tag in the question
  const mentionedEq = kg.equipment.find(
    (e) => ql.includes(e.tag.toLowerCase()) || ql.includes(e.id.toLowerCase()) || ql.includes(e.name.toLowerCase().slice(0, 14))
  );
  const mentionedLoop = kg.controlLoops.find(
    (l) =>
      ql.includes(l.controllerTag.toLowerCase()) ||
      ql.includes(l.sensorTag.toLowerCase()) ||
      ql.includes(l.finalElementTag.toLowerCase())
  );

  // Build adjacency maps over Layer 1 process flow
  const flowEdges = kg.edges.filter((e) => e.layer === 'PROCESS_FLOW');
  const nodeMap = Object.fromEntries(kg.nodes.map((n) => [n.id, n]));

  const bfsFlow = (startId: string, dir: 'UP' | 'DOWN') => {
    const visitedNodes = new Set<string>([startId]);
    const matchedEdges: KgEdge[] = [];
    const queue = [startId];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const e of flowEdges) {
        const match = dir === 'UP' ? e.target === curr : e.source === curr;
        if (!match) continue;
        matchedEdges.push(e);
        const next = dir === 'UP' ? e.source : e.target;
        if (!visitedNodes.has(next)) {
          visitedNodes.add(next);
          queue.push(next);
        }
      }
    }
    return { visitedNodes: Array.from(visitedNodes), matchedEdges };
  };

  // 1. UPSTREAM QUERY ("What feeds X?")
  if (ql.includes('feed') || ql.includes('upstream') || ql.includes('inlet') || ql.includes('supply') || ql.includes('before')) {
    const target = mentionedEq ?? kg.equipment[Math.min(1, kg.equipment.length - 1)] ?? kg.equipment[0];
    if (target) {
      const { visitedNodes, matchedEdges } = bfsFlow(target.id, 'UP');
      const eqIds = visitedNodes.filter((id) => kg.equipment.some((e) => e.id === id));
      const streamIds = matchedEdges.map((e) => e.streamId).filter(Boolean) as string[];
      const lines =
        matchedEdges.length === 0
          ? [`- **${target.tag} (${target.name})** is a boundary inlet unit with no upstream equipment inside \`${kg.subsystemId}\`.`]
          : matchedEdges.map(
              (e) =>
                `- **${nodeMap[e.source]?.tag ?? e.source}** —[\`${e.relation}\` · ${e.label}]→ **${nodeMap[e.target]?.tag ?? e.target}**: ${e.detail}`
            );
      return {
        intent: 'UPSTREAM',
        title: `Upstream Flow Trace → ${target.tag} (${target.name})`,
        answerMarkdown: `Traced **${matchedEdges.length} upstream flow edge(s)** feeding **${target.tag}** in subsystem \`${kg.subsystemId}\`:\n\n${lines.join('\n')}`,
        matchedTriples: matchedEdges,
        highlightEquipmentIds: eqIds,
        highlightStreamIds: streamIds,
        highlightLoopIds: [],
        followUps: [`What is downstream of ${target.tag}?`, `Which transmitters sit on ${target.tag}?`],
      };
    }
  }

  // 2. DOWNSTREAM QUERY ("What is downstream of X?")
  if (ql.includes('downstream') || ql.includes('outlet') || ql.includes('go to') || ql.includes('goes to') || ql.includes('after')) {
    const target = mentionedEq ?? kg.equipment[0];
    if (target) {
      const { visitedNodes, matchedEdges } = bfsFlow(target.id, 'DOWN');
      const eqIds = visitedNodes.filter((id) => kg.equipment.some((e) => e.id === id));
      const streamIds = matchedEdges.map((e) => e.streamId).filter(Boolean) as string[];
      const lines =
        matchedEdges.length === 0
          ? [`- **${target.tag}** discharges directly to plant battery limit / export.`]
          : matchedEdges.map(
              (e) =>
                `- **${nodeMap[e.source]?.tag ?? e.source}** —[\`${e.relation}\` · ${e.label}]→ **${nodeMap[e.target]?.tag ?? e.target}**: ${e.detail}`
            );
      return {
        intent: 'DOWNSTREAM',
        title: `Downstream Flow Trace ← ${target.tag} (${target.name})`,
        answerMarkdown: `Traced **${matchedEdges.length} downstream flow edge(s)** leaving **${target.tag}**:\n\n${lines.join('\n')}`,
        matchedTriples: matchedEdges,
        highlightEquipmentIds: eqIds,
        highlightStreamIds: streamIds,
        highlightLoopIds: [],
        followUps: [`What happens if ${target.tag} trips or fails?`, `Show all tie-points in ${kg.subsystemId}`],
      };
    }
  }

  // 3. CONTROL LOOPS / MANIPULATION QUERY
  if (mentionedLoop || ql.includes('control') || ql.includes('manipulat') || ql.includes('loop') || ql.includes('valve') || ql.includes('vfd')) {
    const loops = mentionedLoop
      ? [mentionedLoop]
      : mentionedEq
      ? kg.controlLoops.filter((l) => l.hostEquipmentTag === mentionedEq.tag)
      : kg.controlLoops;
    const matchedEdges = kg.edges.filter(
      (e) =>
        e.layer === 'CONTROL_SAFETY' &&
        loops.some((l) => e.detail.includes(l.controllerTag) || e.detail.includes(l.finalElementTag))
    );
    const lines =
      loops.length === 0
        ? [`No active closed-loop controllers mapped directly to ${mentionedEq?.tag ?? kg.subsystemId}.`]
        : loops.map(
            (l) =>
              `- **${l.loopId} (${l.variable})**: \`${l.sensorTag}\` → **${l.controllerTag}** → \`${l.finalElementTag}\` on **${l.hostEquipmentTag}** | Fail: **${l.failAction}** | Class: **${l.silRating}** (${l.ioType})`
          );
    return {
      intent: 'CONTROL_LOOPS',
      title: mentionedLoop ? `Control Loop Trace: ${mentionedLoop.controllerTag}` : `ISA-5.1 Control Loops — ${kg.subsystemName}`,
      answerMarkdown: `Identified **${loops.length} control / interlock loop(s)** in Layer 3 Knowledge Graph:\n\n${lines.join('\n')}`,
      matchedTriples: matchedEdges,
      highlightEquipmentIds: loops.map((l) => kg.equipment.find((e) => e.tag === l.hostEquipmentTag)?.id).filter(Boolean) as string[],
      highlightStreamIds: loops.map((l) => l.streamId).filter(Boolean) as string[],
      highlightLoopIds: loops.map((l) => l.loopId),
      followUps: [`Show all transmitters in ${kg.subsystemId}`, `Run a HAZOP guideword check for ${kg.subsystemId}`],
    };
  }

  // 4. FAILURE / TRIP / ROOT-CAUSE ANALYSIS (RCA)
  if (ql.includes('trip') || ql.includes('fail') || ql.includes('rca') || ql.includes('root cause') || ql.includes('upset') || ql.includes('interlock') || ql.includes('psv') || ql.includes('relief')) {
    const target = mentionedEq ?? kg.equipment[kg.equipment.length - 1] ?? kg.equipment[0];
    const down = target ? bfsFlow(target.id, 'DOWN') : { visitedNodes: [], matchedEdges: [] };
    const rels = target ? kg.reliefDevices.filter((r) => r.protectedTag === target.tag) : kg.reliefDevices;
    const sisEdges = kg.edges.filter((e) => e.relation === 'TRIPS_INTERLOCK' || e.relation === 'PROTECTS_RELIEF');

    const impactLines = [
      `**1. Process Impact (${target?.tag ?? kg.subsystemId} Trip / Blocked Outlet):**`,
      down.matchedEdges.length > 0
        ? `- Loss of flow / pressure excursion propagates to **${down.matchedEdges.length} downstream path(s)**: ${down.matchedEdges.map((e) => nodeMap[e.target]?.tag ?? e.target).join(', ')}.`
        : `- Discharge terminates at subsystem battery limit; upstream pressure will rise until relief or SIS trip.`,
      `\n**2. API 520 / 521 Relief Protection (${rels.length} device(s)):**`,
      ...(rels.length > 0
        ? rels.map(
            (r) =>
              `- **${r.psvTag}** (Orifice \`${r.apiOrifice}\`, Set **${r.setPressure_barg} barg**) relieves **${r.reliefLoad_tph} t/h** (${r.governingCase}) → ${r.dischargeTo}.`
          )
        : [`- Protected by subsystem header relief (${kg.reliefDevices[0]?.psvTag ?? 'Main Header PSV'}).`]),
      `\n**3. IEC 61511 Safety Interlocks (${sisEdges.filter((e) => e.relation === 'TRIPS_INTERLOCK').length} active links):**`,
      ...sisEdges
        .filter((e) => e.relation === 'TRIPS_INTERLOCK')
        .slice(0, 5)
        .map((e) => `- **${e.label}**: ${e.detail}`),
    ];

    return {
      intent: 'FAILURE_RCA',
      title: `Root-Cause & Safety Impact Analysis — ${target?.tag ?? kg.subsystemName}`,
      answerMarkdown: impactLines.join('\n'),
      matchedTriples: [...down.matchedEdges, ...sisEdges].slice(0, 12),
      highlightEquipmentIds: Array.from(new Set([target?.id, ...down.visitedNodes].filter((id): id is string => !!id && kg.equipment.some((e) => e.id === id)))),
      highlightStreamIds: down.matchedEdges.map((e) => e.streamId).filter(Boolean) as string[],
      highlightLoopIds: kg.controlLoops.filter((l) => l.silRating !== 'BPCS').map((l) => l.loopId),
      followUps: [`Run a HAZOP guideword check for ${kg.subsystemId}`, `What feeds ${target?.tag ?? 'this unit'}?`],
    };
  }

  // 5. HAZOP GUIDEWORD CHECK
  if (ql.includes('hazop') || ql.includes('guideword') || ql.includes('no flow') || ql.includes('high pressure')) {
    const psvList = kg.reliefDevices.map((r) => `${r.psvTag} (${r.setPressure_barg} barg)`).join(', ') || 'Header PSV';
    const silTags = kg.instruments.filter((i) => i.silRating !== 'BPCS').map((i) => `${i.tag} (${i.silRating})`).join(', ') || 'DCS High/Low Alarms';
    const firstEq = kg.equipment[0];
    const hazopText = [
      `Automated **HAZOP Guideword Screening** for Node **${kg.subsystemName}** (${kg.stats.equipmentCount} units, ${model.plantCode}):`,
      `- **NO / LOW FLOW** → *Cause:* Pump/blower trip or FCV fail-close on \`${firstEq?.tag ?? 'inlet'}\`. *Consequence:* Downstream starvation, dry-run or overheating. *Safeguards:* ${silTags}.`,
      `- **HIGH PRESSURE** → *Cause:* Blocked outlet valve, cooling-water failure, or thermal runaway. *Consequence:* Overpressure above MAWP. *Safeguards:* API 520 Relief **${psvList}** + SIL-2 ESDV trip.`,
      `- **HIGH TEMPERATURE** → *Cause:* Loss of cooling medium or excess reboiler/reaction heat. *Consequence:* Thermal degradation, solvent boil-off, or metallurgy limit breach. *Safeguards:* High-high TT interlock & bypass/quench SOP.`,
      `- **REVERSE FLOW / CONTAMINATION** → *Cause:* Downstream pressure surge across tie-points (${kg.stats.opcCount} OPCs). *Safeguards:* Check valves at pump/compressor discharge & battery-limit isolation.`,
    ].join('\n');

    return {
      intent: 'HAZOP',
      title: `AI HAZOP Guideword Screening — ${kg.subsystemName}`,
      answerMarkdown: hazopText,
      matchedTriples: kg.edges.filter((e) => e.layer === 'CONTROL_SAFETY').slice(0, 10),
      highlightEquipmentIds: kg.equipment.map((e) => e.id),
      highlightStreamIds: kg.internalStreams.map((s) => s.id),
      highlightLoopIds: kg.controlLoops.map((l) => l.loopId),
      followUps: [`Show all battery-limit tie-points in ${kg.subsystemId}`, `Show all control loops in ${kg.subsystemId}`],
    };
  }

  // 6. TRANSMITTERS & INSTRUMENTS
  if (ql.includes('transmitter') || ql.includes('instrument') || ql.includes('sensor') || ql.includes('analyzer')) {
    const insts = mentionedEq
      ? kg.instruments.filter((i) => i.equipmentTag === mentionedEq.tag)
      : kg.instruments;
    const measEdges = kg.edges.filter(
      (e) => e.layer === 'MEASUREMENT' && (!mentionedEq || e.target === mentionedEq.id)
    );
    const lines =
      insts.length === 0
        ? [`No instruments directly tagged on ${mentionedEq?.tag ?? kg.subsystemId}.`]
        : insts.map(
            (i) =>
              `- **${i.tag}** (${i.category}, \`${i.silRating}\`) on **${i.equipmentTag}**: ${i.service} · Normal: ${i.normalCondition} · I/O: ${i.ioType}`
          );
    return {
      intent: 'INSTRUMENTS',
      title: `Measurement Layer (${insts.length} Tags) — ${mentionedEq?.tag ?? kg.subsystemName}`,
      answerMarkdown: `Found **${insts.length} ISA-5.1 instrument tag(s)** in Layer 2 Measurement Graph:\n\n${lines.join('\n')}`,
      matchedTriples: measEdges.slice(0, 12),
      highlightEquipmentIds: mentionedEq ? [mentionedEq.id] : kg.equipment.map((e) => e.id),
      highlightStreamIds: [],
      highlightLoopIds: [],
      followUps: [`Show all control loops in ${kg.subsystemId}`, `What feeds ${mentionedEq?.tag ?? kg.equipment[0]?.tag ?? 'this unit'}?`],
    };
  }

  // 7. BATTERY-LIMIT TIE-POINTS / OFF-PAGE CONNECTORS
  if (ql.includes('tie') || ql.includes('opc') || ql.includes('off-page') || ql.includes('boundary') || ql.includes('interface')) {
    const opcEdges = kg.edges.filter((e) => e.relation === 'TIE_POINT_IN' || e.relation === 'TIE_POINT_OUT');
    const inLines = kg.incomingOPCs.map(
      (o) => `- **IN ← ${o.tiePointId}** (\`${o.stream.id}\` · ${o.stream.lineNumber}): From **${o.remotePackage} (${o.remoteTag})** → **${o.localEquipmentId}** · ${o.stream.massFlow_tph} t/h @ ${o.stream.temp_C}°C, ${o.stream.pressure_bara} bara`
    );
    const outLines = kg.outgoingOPCs.map(
      (o) => `- **OUT → ${o.tiePointId}** (\`${o.stream.id}\` · ${o.stream.lineNumber}): From **${o.localEquipmentId}** → **${o.remotePackage} (${o.remoteTag})** · ${o.stream.massFlow_tph} t/h @ ${o.stream.temp_C}°C, ${o.stream.pressure_bara} bara`
    );
    return {
      intent: 'TIE_POINTS',
      title: `Battery-Limit Tie-Points & Off-Page Connectors (${kg.stats.opcCount})`,
      answerMarkdown:
        `**Incoming Tie-Points (${kg.incomingOPCs.length}):**\n${inLines.join('\n') || '- None (Internal / Source)'}\n\n` +
        `**Outgoing Tie-Points (${kg.outgoingOPCs.length}):**\n${outLines.join('\n') || '- None (Internal / Sink)'}`,
      matchedTriples: opcEdges,
      highlightEquipmentIds: [
        ...kg.incomingOPCs.map((o) => o.localEquipmentId),
        ...kg.outgoingOPCs.map((o) => o.localEquipmentId),
      ],
      highlightStreamIds: [
        ...kg.incomingOPCs.map((o) => o.stream.id),
        ...kg.outgoingOPCs.map((o) => o.stream.id),
      ],
      highlightLoopIds: [],
      followUps: [`Run a HAZOP guideword check for ${kg.subsystemId}`],
    };
  }

  // 8. SPECIFIC TAG SUMMARY OR SUBSYSTEM OVERVIEW
  if (mentionedEq) {
    const connected = kg.edges.filter((e) => e.source === mentionedEq.id || e.target === mentionedEq.id);
    const lines = connected.map(
      (e) => `- **${nodeMap[e.source]?.tag ?? e.source}** —[\`${e.relation}\`]→ **${nodeMap[e.target]?.tag ?? e.target}**: ${e.detail}`
    );
    return {
      intent: 'TAG_SUMMARY',
      title: `Knowledge Graph Neighborhood — ${mentionedEq.tag} (${mentionedEq.name})`,
      answerMarkdown:
        `**${mentionedEq.tag}** (${mentionedEq.kind}, ${mentionedEq.material}, Op: ${mentionedEq.operatingTemp_C}°C / ${mentionedEq.operatingPressure_bara} bara, Design: ${mentionedEq.designPressure_bara} bara) has **${connected.length} graph relation(s)**:\n\n${lines.join('\n')}`,
      matchedTriples: connected,
      highlightEquipmentIds: [mentionedEq.id],
      highlightStreamIds: connected.map((e) => e.streamId).filter(Boolean) as string[],
      highlightLoopIds: [],
      followUps: [`What feeds ${mentionedEq.tag}?`, `What happens if ${mentionedEq.tag} trips?`],
    };
  }

  return {
    intent: 'SUBSYSTEM_OVERVIEW',
    title: `Subsystem P&ID Knowledge Graph Summary — ${kg.subsystemName}`,
    answerMarkdown:
      `Subsystem **${kg.subsystemName}** (\`${kg.subsystemId}\`) in **${kg.plantCode}** contains:\n` +
      `- **Layer 1 (Process Flow):** ${kg.stats.equipmentCount} tagged units, ${kg.stats.internalStreamCount} internal lines, ${kg.stats.opcCount} battery-limit tie-point OPCs.\n` +
      `- **Layer 2 (Measurements):** ${kg.stats.instrumentCount} ISA-5.1 transmitters, analyzers & valves.\n` +
      `- **Layer 3 (Control & Safety):** ${kg.stats.controlLoopCount} closed control/SIS loops, ${kg.stats.psvCount} API 520 PSVs, ${kg.stats.sisCount} IEC 61511 SIF interlocks.\n` +
      `- **Graph Size:** ${kg.stats.nodeCount} nodes & ${kg.stats.edgeCount} directed semantic triples.\n\n` +
      `Ask a specific question such as *"What feeds ${kg.equipment[0]?.tag ?? 'C-102'}?"* or click a prompt chip above.`,
    matchedTriples: kg.edges.slice(0, 10),
    highlightEquipmentIds: kg.equipment.map((e) => e.id),
    highlightStreamIds: kg.internalStreams.map((s) => s.id),
    highlightLoopIds: [],
    followUps: getSuggestedPrompts(kg).slice(0, 3),
  };
}

/**
 * Exports pid-to-kg compatible JSON Knowledge Graph for Claude / MCP / Python NetworkX.
 */
export function exportKnowledgeGraphJSON(kg: PidKnowledgeGraph): void {
  const payload = {
    schema: kg.schema,
    plant: { id: kg.plantId, code: kg.plantCode, title: kg.plantTitle, case: kg.activeCaseId },
    subsystem: { id: kg.subsystemId, name: kg.subsystemName },
    generatedAt: kg.generatedAt,
    stats: kg.stats,
    nodes: kg.nodes,
    edges: kg.edges,
    controlLoops: kg.controlLoops,
    triples: kg.edges.map((e) => ({
      subject: e.source,
      predicate: e.relation,
      object: e.target,
      layer: e.layer,
      detail: e.detail,
    })),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SuperChE_${kg.plantCode}_${kg.subsystemId}_PID_KnowledgeGraph.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Exports a Neo4j Cypher script (.cypher) so the Subsystem P&ID Knowledge Graph loads directly into Neo4j.
 */
export function exportKnowledgeGraphCypher(kg: PidKnowledgeGraph): void {
  const esc = (s: string) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const lines: string[] = [
    `// SuperChE PID-AI Knowledge Graph (Neo4j Cypher)`,
    `// Plant: ${kg.plantCode} | Subsystem: ${kg.subsystemId} (${kg.subsystemName}) | Case: ${kg.activeCaseId}`,
    `// Generated: ${kg.generatedAt}`,
    ``,
    `// 1. Nodes (${kg.nodes.length})`,
  ];
  for (const n of kg.nodes) {
    lines.push(
      `MERGE (n_${n.id.replace(/[^A-Za-z0-9_]/g, '_')}:${n.nodeType} {id: '${esc(n.id)}', tag: '${esc(n.tag)}', label: '${esc(n.label)}', layer: '${n.layer}', subsystem: '${esc(n.subPackage)}'});`
    );
  }
  lines.push(``, `// 2. Semantic Relationships (${kg.edges.length})`);
  for (const e of kg.edges) {
    lines.push(
      `MATCH (a {id: '${esc(e.source)}'}), (b {id: '${esc(e.target)}'}) MERGE (a)-[:${e.relation} {label: '${esc(e.label)}', layer: '${e.layer}', detail: '${esc(e.detail)}'}]->(b);`
    );
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SuperChE_${kg.plantCode}_${kg.subsystemId}_PID_KG.cypher`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Builds a clean Markdown LLM prompt context block (Claude / MCP / ScottDuncanAI pid-to-kg style).
 */
export function buildClaudePromptContext(kg: PidKnowledgeGraph): string {
  const nodeMap = Object.fromEntries(kg.nodes.map((n) => [n.id, n]));
  const flow = kg.edges
    .filter((e) => e.layer === 'PROCESS_FLOW')
    .map((e) => `- (${nodeMap[e.source]?.tag ?? e.source}) -[:${e.relation}]-> (${nodeMap[e.target]?.tag ?? e.target}) | ${e.detail}`)
    .join('\n');
  const meas = kg.edges
    .filter((e) => e.layer === 'MEASUREMENT')
    .map((e) => `- (${nodeMap[e.source]?.tag ?? e.source}) -[:${e.relation}]-> (${nodeMap[e.target]?.tag ?? e.target}) | ${e.detail}`)
    .join('\n');
  const ctrl = kg.controlLoops
    .map((l) => `- ${l.loopId}: ${l.sensorTag} -> ${l.controllerTag} -> ${l.finalElementTag} (Host: ${l.hostEquipmentTag}, Fail: ${l.failAction}, ${l.silRating})`)
    .join('\n');

  return [
    `# SuperChE Subsystem P&ID Knowledge Graph (${kg.plantCode} · ${kg.subsystemId})`,
    `Subsystem: ${kg.subsystemName} | Case: ${kg.activeCaseId}`,
    `Stats: ${kg.stats.equipmentCount} units, ${kg.stats.internalStreamCount} internal lines, ${kg.stats.opcCount} tie-points, ${kg.stats.instrumentCount} instruments, ${kg.stats.controlLoopCount} control loops, ${kg.stats.psvCount} PSVs.`,
    ``,
    `## Layer 1 — Process Flow Triples`,
    flow || '(none)',
    ``,
    `## Layer 2 — Measurement Triples`,
    meas || '(none)',
    ``,
    `## Layer 3 — Control & Safety Loops`,
    ctrl || '(none)',
  ].join('\n');
}
