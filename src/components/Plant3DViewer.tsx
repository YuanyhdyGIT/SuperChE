import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { getPackageColor } from '../engine/plantRegistry';
import {
  EquipmentNode,
  PipeRouteOverride,
  SolvedPlantModel,
  StreamEdge,
  SubPackageId,
} from '../engine/types';
import {
  AlertTriangle,
  Box,
  Compass,
  Eye,
  Flame,
  Gauge,
  Layers,
  Maximize2,
  ShieldAlert,
  Wrench,
} from 'lucide-react';

type ColorMode = 'service' | 'package' | 'status' | 'stress';

interface Plant3DViewerProps {
  model: SolvedPlantModel;
  selectedId: string | null;
  selectedType: 'equipment' | 'stream' | null;
  onSelectEquipment: (id: string) => void;
  onSelectStream: (id: string) => void;
  onUpdateRoute: (streamId: string, patch: Partial<PipeRouteOverride>) => void;
  routeOverrides: Record<string, PipeRouteOverride>;
  highlightPackage: SubPackageId | null;
}

function getStressColor(ratio: number): number {
  if (ratio > 1.0) return 0xef4444;
  if (ratio > 0.75) return 0xf97316;
  if (ratio > 0.45) return 0xfacc15;
  return 0x10b981;
}

function getStreamColor(stream: StreamEdge, mode: ColorMode, pkgColorHex: string): number {
  if (!stream.activeInCase) return 0x475569;
  if (mode === 'stress') {
    return getStressColor(stream.stress.governingRatio);
  }
  if (mode === 'status') {
    if (stream.status === 'critical') return 0xef4444;
    if (stream.status === 'warning') return 0xf59e0b;
    const tNorm = Math.max(0, Math.min(1, (stream.temp_C + 30) / 350));
    return new THREE.Color().setHSL(0.62 - tNorm * 0.62, 0.85, 0.52).getHex();
  }
  if (mode === 'package') {
    return new THREE.Color(pkgColorHex).getHex();
  }
  if (stream.isReliefLine) return 0xef4444;
  if (stream.phase === 'Hydrogen') return 0xc084fc;
  if (stream.phase === 'Syngas') return 0xf59e0b;
  if (stream.phase === 'Hydrocarbon') return 0xec4899;
  if (stream.phase === 'Cryo-Liquid') return 0x67e8f9;
  if (stream.phase === 'Dense-Phase') return 0xf472b6;
  if (stream.phase === 'Steam') return stream.id === 'S-15' ? 0xc084fc : 0xf97316;
  if (stream.phase === 'Gas') return stream.id.startsWith('S-2') ? 0xec4899 : stream.id.startsWith('S-07') ? 0x34d399 : 0x94a3b8;
  if (stream.phase === 'Utility') return stream.id === 'S-16' ? 0xa855f7 : 0x06b6d4;
  if (stream.lineNumber.includes('-RA-')) return 0x14b8a6;
  if (stream.lineNumber.includes('-LA-')) return 0x38bdf8;
  return 0x60a5fa;
}

function getEquipmentBaseColor(eq: EquipmentNode, mode: ColorMode, pkgColorHex: string): number {
  if (mode === 'status' || mode === 'stress') {
    if (eq.status === 'critical') return 0xdc2626;
    if (eq.status === 'warning') return 0xd97706;
    if (mode === 'stress') return 0x334155;
    const tNorm = Math.max(0, Math.min(1, (eq.operatingTemp_C + 30) / 350));
    return new THREE.Color().setHSL(0.58 - tNorm * 0.55, 0.55, 0.45).getHex();
  }
  if (mode === 'package') {
    return new THREE.Color(pkgColorHex).getHex();
  }
  switch (eq.kind) {
    case 'column':
      return 0xcbd5e1;
    case 'reactor':
      return 0x94a3b8;
    case 'turbine':
      return 0x0284c7;
    case 'electrolyzer':
      return 0x9333ea;
    case 'reboiler':
      return 0xd97706;
    case 'exchanger':
      return 0x64748b;
    case 'vessel':
      return 0x94a3b8;
    case 'pump':
      return 0x0284c7;
    case 'blower':
      return 0x475569;
    case 'boiler':
      return 0xea580c;
    case 'heatpump':
      return 0x9333ea;
    case 'coolingtower':
      return 0x0891b2;
    case 'tank':
      return 0x9ca3af;
    case 'substation':
      return 0x10b981;
    case 'compressor':
      return 0xdb2777;
    case 'dryer':
      return 0xcbd5e1;
    case 'chiller':
      return 0x06b6d4;
    case 'bullet':
      return 0xe2e8f0;
    case 'psv':
      return eq.status === 'critical' ? 0xef4444 : 0xfacc15;
    default:
      return 0x94a3b8;
  }
}

function buildEquipmentMesh(
  eq: EquipmentNode,
  pkgColorHex: string,
  mode: ColorMode,
  isSelected: boolean,
  isDimmed: boolean,
  isBypassed: boolean,
  fanRefs: THREE.Object3D[],
  beaconRefs: THREE.Object3D[]
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(eq.position.x, eq.position.y, eq.position.z);
  group.userData = { entityType: 'equipment', entityId: eq.id };

  const baseColor = isBypassed ? 0x334155 : getEquipmentBaseColor(eq, mode, pkgColorHex);
  const metalMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    metalness: eq.kind === 'coolingtower' || eq.kind === 'substation' ? 0.25 : 0.62,
    roughness: eq.kind === 'coolingtower' ? 0.65 : 0.32,
    emissive: isSelected
      ? new THREE.Color(0xfbbf24)
      : eq.status === 'critical'
      ? new THREE.Color(0x991b1b)
      : new THREE.Color(0x000000),
    emissiveIntensity: isSelected ? 0.35 : eq.status === 'critical' ? 0.3 : 0,
    transparent: isDimmed || isBypassed,
    opacity: isDimmed ? 0.25 : isBypassed ? 0.45 : 1,
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.7,
    roughness: 0.4,
    transparent: isDimmed,
    opacity: isDimmed ? 0.25 : 1,
  });

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.9,
    metalness: 0.05,
    transparent: isDimmed,
    opacity: isDimmed ? 0.25 : 1,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(pkgColorHex),
    metalness: 0.4,
    roughness: 0.4,
    transparent: isDimmed,
    opacity: isDimmed ? 0.25 : 1,
  });

  const tagMesh = (m: THREE.Object3D) => {
    m.userData = { entityType: 'equipment', entityId: eq.id };
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  if (eq.kind === 'column') {
    const D = eq.geometry.diameter_m ?? 2.5;
    const H = eq.geometry.height_m ?? 16;
    const R = D / 2;
    const pad = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(R + 0.55, R + 0.65, 0.45, 24), concreteMat));
    pad.position.y = 0.225;
    group.add(pad);

    const skirtH = 2.0;
    const skirt = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(R * 0.96, R * 1.02, skirtH, 24), darkSteelMat));
    skirt.position.y = 0.45 + skirtH / 2;
    group.add(skirt);

    const bodyH = Math.max(4, H - skirtH - D * 0.5);
    const shell = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(R, R, bodyH, 28), metalMat));
    shell.position.y = 0.45 + skirtH + bodyH / 2;
    group.add(shell);

    const dome = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(R, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), metalMat));
    dome.scale.set(1, 0.55, 1);
    dome.position.y = 0.45 + skirtH + bodyH;
    group.add(dome);

    const band = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(R + 0.04, R + 0.04, 0.7, 28), accentMat));
    band.position.y = 0.45 + skirtH + bodyH * 0.75;
    group.add(band);

    const platformCount = Math.max(2, Math.floor(H / 6.5));
    for (let i = 1; i <= platformCount; i++) {
      const py = (H * i) / (platformCount + 0.25);
      const plat = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(R + 0.65, R + 0.65, 0.12, 20), darkSteelMat));
      plat.position.y = py;
      group.add(plat);

      const rail = tagMesh(new THREE.Mesh(new THREE.TorusGeometry(R + 0.63, 0.035, 8, 24), accentMat));
      rail.rotation.x = Math.PI / 2;
      rail.position.y = py + 0.9;
      group.add(rail);
    }

    const ladder = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.14, H - 1.2, 0.42), darkSteelMat));
    ladder.position.set(R + 0.45, H / 2, 0);
    group.add(ladder);
  } else if (eq.kind === 'compressor') {
    const L = eq.geometry.length_m ?? 6.2;
    const W = eq.geometry.width_m ?? 3.6;
    const skid = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(L + 0.4, 0.35, W + 0.3), concreteMat));
    skid.position.y = 0.175;
    group.add(skid);

    // Bull-gearbox + motor housing
    const motor = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(L * 0.42, 2.0, W * 0.6), darkSteelMat));
    motor.position.set(-L * 0.25, 1.35, 0);
    group.add(motor);

    const gear = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(L * 0.35, 2.4, W * 0.68), metalMat));
    gear.position.set(L * 0.15, 1.55, 0);
    group.add(gear);

    // Intercooler shells mounted on skid
    for (const sz of [-W * 0.34, W * 0.34]) {
      const ic = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, L * 0.7, 18), accentMat));
      ic.rotation.z = Math.PI / 2;
      ic.position.set(0.2, 2.85, sz);
      group.add(ic);
    }
  } else if (eq.kind === 'dryer') {
    // Twin vertical 3A Molecular Sieve Towers + Skid
    const H = eq.geometry.height_m ?? 6.2;
    const R = (eq.geometry.diameter_m ?? 1.4) / 2;
    const skid = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.3, 2.2), concreteMat));
    skid.position.y = 0.15;
    group.add(skid);

    for (const sx of [-1.05, 1.05]) {
      const tower = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(R, R, H - 1.0, 22), metalMat));
      tower.position.set(sx, 0.3 + (H - 1.0) / 2, 0);
      group.add(tower);

      const cap = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(R, 18, 12), accentMat));
      cap.scale.set(1, 0.55, 1);
      cap.position.set(sx, 0.3 + H - 1.0, 0);
      group.add(cap);
    }
  } else if (eq.kind === 'chiller') {
    // Cryogenic CO2 Liquefier & NH3 Chiller Cold-Box Skid
    const L = eq.geometry.length_m ?? 5.2;
    const W = eq.geometry.width_m ?? 3.0;
    const skid = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(L + 0.3, 0.3, W + 0.3), darkSteelMat));
    skid.position.y = 0.15;
    group.add(skid);

    const coldBox = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(L * 0.52, 2.6, W * 0.8), metalMat));
    coldBox.position.set(-L * 0.18, 1.6, 0);
    group.add(coldBox);

    const nh3Comp = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, L * 0.38, 18), accentMat));
    nh3Comp.rotation.z = Math.PI / 2;
    nh3Comp.position.set(L * 0.25, 1.35, 0);
    group.add(nh3Comp);
  } else if (eq.kind === 'bullet') {
    // Twin Horizontal Refrigerated Cryogenic CO2 Bullet Tanks!
    const L = eq.geometry.length_m ?? 7.5;
    const R = (eq.geometry.diameter_m ?? 3.2) / 2;

    for (const sz of [-2.0, 2.0]) {
      for (const sx of [-L * 0.28, L * 0.28]) {
        const sad = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.4, R * 1.4), concreteMat));
        sad.position.set(sx, 0.7, sz);
        group.add(sad);
      }
      const cyl = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(R, R, L * 0.76, 24), metalMat));
      cyl.rotation.z = Math.PI / 2;
      cyl.position.set(0, 1.2 + R, sz);
      group.add(cyl);

      for (const ex of [-L * 0.38, L * 0.38]) {
        const head = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(R, 20, 14), metalMat));
        head.scale.set(0.55, 1, 1);
        head.position.set(ex, 1.2 + R, sz);
        group.add(head);
      }

      const stripe = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(R + 0.03, R + 0.03, 0.5, 24), accentMat));
      stripe.rotation.z = Math.PI / 2;
      stripe.position.set(0, 1.2 + R, sz);
      group.add(stripe);
    }
  } else if (eq.kind === 'reboiler') {
    const D = eq.geometry.diameter_m ?? 1.8;
    const L = eq.geometry.length_m ?? 6.0;
    const R = D / 2;
    for (const sx of [-L * 0.28, L * 0.28]) {
      const saddle = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.3, D * 0.95), concreteMat));
      saddle.position.set(sx, 0.65, 0);
      group.add(saddle);
    }
    const shell = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(R, R, L * 0.72, 24), metalMat));
    shell.rotation.z = Math.PI / 2;
    shell.position.set(-L * 0.08, 1.25 + R, 0);
    group.add(shell);

    const chan = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(R * 0.72, R * 0.72, L * 0.32, 20), darkSteelMat));
    chan.rotation.z = Math.PI / 2;
    chan.position.set(L * 0.36, 1.25 + R * 0.85, 0);
    group.add(chan);

    const dome = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.9, 14), accentMat));
    dome.position.set(-L * 0.15, 1.25 + D + 0.3, 0);
    group.add(dome);
  } else if (eq.kind === 'exchanger') {
    if (eq.material.includes('Plate')) {
      const L = eq.geometry.length_m ?? 3.5;
      const W = eq.geometry.width_m ?? 1.6;
      const H = eq.geometry.height_m ?? 2.4;
      const skid = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(L + 0.4, 0.25, W + 0.3), concreteMat));
      skid.position.y = 0.125;
      group.add(skid);
      for (const fx of [-L / 2 + 0.12, L / 2 - 0.12]) {
        const frame = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.22, H, W), accentMat));
        frame.position.set(fx, 0.25 + H / 2, 0);
        group.add(frame);
      }
      const pack = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(L - 0.5, H * 0.86, W * 0.84), metalMat));
      pack.position.set(0, 0.25 + H / 2, 0);
      group.add(pack);
    } else {
      const D = eq.geometry.diameter_m ?? 1.2;
      const L = eq.geometry.length_m ?? 4.8;
      const R = D / 2;
      for (const sx of [-L * 0.3, L * 0.3]) {
        const sad = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.1, D * 0.9), concreteMat));
        sad.position.set(sx, 0.55, 0);
        group.add(sad);
      }
      const shell = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(R, R, L, 22), metalMat));
      shell.rotation.z = Math.PI / 2;
      shell.position.y = 1.05 + R;
      group.add(shell);
    }
  } else if (eq.kind === 'vessel') {
    const D = eq.geometry.diameter_m ?? 1.4;
    const L = eq.geometry.length_m ?? 3.6;
    const R = D / 2;
    for (const sx of [-L * 0.28, L * 0.28]) {
      const sad = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.2, D * 0.9), concreteMat));
      sad.position.set(sx, 0.6, 0);
      group.add(sad);
    }
    const cyl = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(R, R, L * 0.85, 22), metalMat));
    cyl.rotation.z = Math.PI / 2;
    cyl.position.y = 1.15 + R;
    group.add(cyl);
    for (const sx of [-L * 0.425, L * 0.425]) {
      const head = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(R, 18, 12), metalMat));
      head.scale.set(0.5, 1, 1);
      head.position.set(sx, 1.15 + R, 0);
      group.add(head);
    }
  } else if (eq.kind === 'pump') {
    const skid = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 1.3), concreteMat));
    skid.position.y = 0.11;
    group.add(skid);
    const motor = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.95, 18), metalMat));
    motor.rotation.z = Math.PI / 2;
    motor.position.set(-0.4, 0.62, 0);
    group.add(motor);
    const volute = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.35, 18), accentMat));
    volute.rotation.x = Math.PI / 2;
    volute.position.set(0.55, 0.64, 0);
    group.add(volute);
  } else if (eq.kind === 'blower') {
    const base = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.3, 2.4), concreteMat));
    base.position.y = 0.15;
    group.add(base);
    const vol = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.85, 24), metalMat));
    vol.rotation.x = Math.PI / 2;
    vol.position.set(0.4, 1.35, 0);
    group.add(vol);
    const mot = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.1, 1.1), darkSteelMat));
    mot.position.set(-0.85, 0.9, 0);
    group.add(mot);
  } else if (eq.kind === 'boiler') {
    const L = eq.geometry.length_m ?? 5.5;
    const skid = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(L + 0.6, 0.32, 3.6), concreteMat));
    skid.position.y = 0.16;
    group.add(skid);
    const drum = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, L, 24), metalMat));
    drum.rotation.z = Math.PI / 2;
    drum.position.set(0, 2.0, 0);
    group.add(drum);
    const stack = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 5.2, 18), darkSteelMat));
    stack.position.set(L * 0.3, 4.4, 0);
    group.add(stack);
  } else if (eq.kind === 'heatpump') {
    const L = eq.geometry.length_m ?? 5.2;
    const skid = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(L + 0.4, 0.28, 3.4), darkSteelMat));
    skid.position.y = 0.14;
    group.add(skid);
    for (const sz of [-0.85, 0.85]) {
      const drum = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, L * 0.85, 20), metalMat));
      drum.rotation.z = Math.PI / 2;
      drum.position.set(0, 1.15, sz);
      group.add(drum);
    }
    const comp = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(L * 0.5, 1.25, 1.5), accentMat));
    comp.position.set(0, 2.4, 0);
    group.add(comp);
  } else if (eq.kind === 'coolingtower') {
    const cells = eq.geometry.cells ?? 3;
    const W = eq.geometry.width_m ?? cells * 3.6;
    const D = eq.geometry.length_m ?? 4.4;
    const H = eq.geometry.height_m ?? 5.4;
    const basin = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, 0.9, D + 0.6), concreteMat));
    basin.position.y = 0.45;
    group.add(basin);
    const casing = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(W, H - 0.9, D), metalMat));
    casing.position.y = 0.9 + (H - 0.9) / 2;
    group.add(casing);
    const cellW = W / cells;
    for (let i = 0; i < cells; i++) {
      const cx = -W / 2 + cellW * (i + 0.5);
      const shroud = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 1.15, 20, 1, true), darkSteelMat));
      shroud.position.set(cx, H + 0.55, 0);
      group.add(shroud);
      const fanGroup = new THREE.Group();
      fanGroup.position.set(cx, H + 0.55, 0);
      for (let b = 0; b < 4; b++) {
        const blade = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.06, 0.22), accentMat));
        blade.rotation.y = (b * Math.PI) / 4;
        fanGroup.add(blade);
      }
      group.add(fanGroup);
      if (eq.status !== 'critical') fanRefs.push(fanGroup);
    }
  } else if (eq.kind === 'tank') {
    const D = eq.geometry.diameter_m ?? 4.5;
    const H = eq.geometry.height_m ?? 6.0;
    const R = D / 2;
    const cyl = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 28), metalMat));
    cyl.position.y = 0.35 + H / 2;
    group.add(cyl);
    const cone = tagMesh(new THREE.Mesh(new THREE.ConeGeometry(R + 0.08, 0.95, 28), accentMat));
    cone.position.y = 0.35 + H + 0.475;
    group.add(cone);
  } else if (eq.kind === 'substation') {
    const L = eq.geometry.length_m ?? 6.4;
    const W = eq.geometry.width_m ?? 3.4;
    const H = eq.geometry.height_m ?? 3.2;
    const house = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(L * 0.72, H, W), metalMat));
    house.position.set(-L * 0.14, 0.35 + H / 2, 0);
    group.add(house);
    const tx = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(L * 0.22, H * 0.68, W * 0.68), darkSteelMat));
    tx.position.set(L * 0.36, 0.35 + (H * 0.68) / 2, 0);
    group.add(tx);
  } else if (eq.kind === 'reactor') {
    // Heavy-wall catalytic fixed-bed / multitubular reactor (ATR Reformer, FT Reactor, Hydrocracker)
    const D = eq.geometry.diameter_m ?? 2.4;
    const H = eq.geometry.height_m ?? 11.5;
    const R = D / 2;
    const pad = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(R + 0.6, R + 0.7, 0.5, 24), concreteMat));
    pad.position.y = 0.25;
    group.add(pad);

    const legs = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(R * 0.88, R * 0.95, 1.8, 20), darkSteelMat));
    legs.position.y = 1.4;
    group.add(legs);

    const bodyH = Math.max(4, H - 2.6);
    const body = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(R, R, bodyH, 28), metalMat));
    body.position.y = 2.3 + bodyH / 2;
    group.add(body);

    const dome = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(R, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), accentMat));
    dome.scale.set(1, 0.65, 1);
    dome.position.y = 2.3 + bodyH;
    group.add(dome);

    // Reactor cooling/catalyst bands
    for (const frac of [0.3, 0.65]) {
      const ring = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(R + 0.08, R + 0.08, 0.45, 28), accentMat));
      ring.position.y = 2.3 + bodyH * frac;
      group.add(ring);
    }
  } else if (eq.kind === 'turbine') {
    // Steam Turbine Generator Skid (ST-501)
    const L = eq.geometry.length_m ?? 5.4;
    const W = eq.geometry.width_m ?? 3.0;
    const base = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(L + 0.4, 0.4, W + 0.4), concreteMat));
    base.position.y = 0.2;
    group.add(base);

    const casing = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.15, L * 0.48, 20), metalMat));
    casing.rotation.z = Math.PI / 2;
    casing.position.set(-L * 0.2, 1.65, 0);
    group.add(casing);

    const gen = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(L * 0.42, 1.8, W * 0.68), accentMat));
    gen.position.set(L * 0.24, 1.45, 0);
    group.add(gen);
  } else if (eq.kind === 'electrolyzer') {
    // Modular Containerized PEM Green H2 Electrolyzer Stack Modules (EL-601)
    const L = eq.geometry.length_m ?? 7.5;
    const W = eq.geometry.width_m ?? 3.4;
    const H = eq.geometry.height_m ?? 3.4;
    const skid = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(L + 0.4, 0.3, W + 0.4), concreteMat));
    skid.position.y = 0.15;
    group.add(skid);

    const enclosure = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(L, H * 0.82, W), metalMat));
    enclosure.position.y = 0.3 + H * 0.41;
    group.add(enclosure);

    // PEM H2/O2 separator drums on top
    for (const sx of [-L * 0.24, L * 0.24]) {
      const drum = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, L * 0.36, 16), accentMat));
      drum.rotation.z = Math.PI / 2;
      drum.position.set(sx, 0.3 + H * 0.82 + 0.48, 0);
      group.add(drum);
    }
  } else if (eq.kind === 'psv') {
    const body = tagMesh(new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.15, 16), metalMat));
    body.position.y = 0.58;
    group.add(body);
    if (eq.status === 'critical') {
      const plume = tagMesh(
        new THREE.Mesh(
          new THREE.SphereGeometry(0.95, 16, 16),
          new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.75 })
        )
      );
      plume.position.y = 1.85;
      group.add(plume);
      beaconRefs.push(plume);
    }
  }

  if (isSelected) {
    const rad = Math.max(eq.geometry.boundingBox.width, eq.geometry.boundingBox.depth) * 0.68;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(rad, rad + 0.28, 36),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    group.add(ring);
  }

  return group;
}

function buildPipeFromWaypoints(
  stream: StreamEdge,
  pkgColorHex: string,
  mode: ColorMode,
  isSelected: boolean,
  isDimmed: boolean,
  showSupports: boolean
): THREE.Group {
  const group = new THREE.Group();
  const radius = Math.max(0.08, Math.min(0.44, (stream.nominalSize_in * 0.0254) / 2));
  const color = isSelected ? 0xfbbf24 : getStreamColor(stream, mode, pkgColorHex);

  const mat = new THREE.MeshStandardMaterial({
    color,
    metalness: 0.52,
    roughness: 0.32,
    emissive:
      isSelected || (mode === 'stress' && stream.stress.governingRatio > 1.0) || stream.status === 'critical'
        ? new THREE.Color(color)
        : new THREE.Color(0x000000),
    emissiveIntensity: isSelected ? 0.5 : 0.35,
    transparent: isDimmed || !stream.activeInCase,
    opacity: !stream.activeInCase ? 0.24 : isDimmed ? 0.2 : 1,
  });

  const up = new THREE.Vector3(0, 1, 0);
  const pts = stream.waypoints.map((w) => new THREE.Vector3(w.x, w.y, w.z));

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dist = a.distanceTo(b);
    if (dist < 0.05) continue;

    const seg = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, dist, 10), mat);
    seg.position.copy(a).add(b).multiplyScalar(0.5);
    const dir = new THREE.Vector3().subVectors(b, a).normalize();
    seg.quaternion.setFromUnitVectors(up, dir);
    seg.userData = { entityType: 'stream', entityId: stream.id };
    seg.castShadow = true;
    group.add(seg);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.15, 10, 10), mat);
    elbow.position.copy(b);
    elbow.userData = { entityType: 'stream', entityId: stream.id };
    group.add(elbow);
  }

  // Render 3D Pipe Supports (Anchors, Guides, Resting Shoes, Spring Hangers)!
  if (showSupports && stream.activeInCase && !isDimmed) {
    for (const sup of stream.supports) {
      const supColor =
        sup.type === 'ANCHOR'
          ? 0xef4444
          : sup.type === 'SPRING'
          ? 0x10b981
          : sup.type === 'GUIDE'
          ? 0x38bdf8
          : 0xfacc15;
      const supMat = new THREE.MeshStandardMaterial({ color: supColor, metalness: 0.6, roughness: 0.35 });

      if (sup.type === 'SPRING') {
        // Spring Hanger Can above pipe + vertical rod
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 8), supMat);
        rod.position.set(sup.position.x, sup.position.y + 0.7, sup.position.z);
        group.add(rod);
        const can = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.55, 10), supMat);
        can.position.set(sup.position.x, sup.position.y + 1.3, sup.position.z);
        group.add(can);
      } else {
        // Clamp collar + vertical stanchion steel leg to grade
        const collar = new THREE.Mesh(
          new THREE.BoxGeometry(radius * 2.8, radius * 2.6, radius * 2.8),
          supMat
        );
        collar.position.set(sup.position.x, sup.position.y, sup.position.z);
        group.add(collar);

        if (sup.position.y > 0.6) {
          const post = new THREE.Mesh(
            new THREE.BoxGeometry(0.12, sup.position.y, 0.12),
            new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5, roughness: 0.6 })
          );
          post.position.set(sup.position.x, sup.position.y / 2, sup.position.z);
          group.add(post);
        }
      }
    }
  }

  return group;
}

interface LabelOverlay {
  id: string;
  text: string;
  subText?: string;
  x: number;
  y: number;
  kind: 'equipment' | 'tiepoint' | 'clash';
  color: string;
  status?: string;
  visible: boolean;
}

export const Plant3DViewer: React.FC<Plant3DViewerProps> = ({
  model,
  selectedId,
  selectedType,
  onSelectEquipment,
  onSelectStream,
  onUpdateRoute,
  routeOverrides,
  highlightPackage,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [colorMode, setColorMode] = useState<ColorMode>('service');
  const [showEnvelopes, setShowEnvelopes] = useState(true);
  const [showTiePoints, setShowTiePoints] = useState(true);
  const [showSupports, setShowSupports] = useState(true);
  const [showClashes, setShowClashes] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [labels, setLabels] = useState<LabelOverlay[]>([]);

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const plantGroupRef = useRef<THREE.Group | null>(null);
  const fanRefs = useRef<THREE.Object3D[]>([]);
  const beaconRefs = useRef<THREE.Object3D[]>([]);
  const labelAnchorsRef = useRef<
    { id: string; text: string; subText?: string; pos: THREE.Vector3; kind: 'equipment' | 'tiepoint' | 'clash'; color: string; status?: string }[]
  >([]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1120);
    scene.fog = new THREE.FogExp2(0x0b1120, 0.0055);

    const camera = new THREE.PerspectiveCamera(
      44,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.2,
      350
    );
    camera.position.set(34, 28, 38);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = 6;
    controls.maxDistance = 140;
    controls.target.set(2, 3, -2);
    controls.update();
    controlsRef.current = controls;

    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.92));

    const sun = new THREE.DirectionalLight(0xffffff, 1.35);
    sun.position.set(36, 52, 30);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -45;
    sun.shadow.camera.right = 45;
    sun.shadow.camera.top = 40;
    sun.shadow.camera.bottom = -40;
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.45);
    rim.position.set(-34, 24, -28);
    scene.add(rim);

    // Concrete Plant Slab expanded for CCUS Conditioning Yard
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(66, 0.4, 48),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.92, metalness: 0.05 })
    );
    slab.position.set(2, -0.22, -2);
    slab.receiveShadow = true;
    scene.add(slab);

    const grid = new THREE.GridHelper(72, 36, 0x334155, 0x1e293b);
    grid.position.set(2, 0.01, -2);
    scene.add(grid);

    // Main Structural Pipe Rack
    const rackMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.5 });
    for (let x = -18; x <= 22; x += 8) {
      for (const z of [9.0, 11.2]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.4, 0.22), rackMat);
        col.position.set(x, 2.2, z);
        scene.add(col);
      }
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 2.4), rackMat);
      cross.position.set(x, 3.6, 10.1);
      scene.add(cross);
    }
    for (const z of [9.0, 11.2]) {
      const stringer = new THREE.Mesh(new THREE.BoxGeometry(40.4, 0.2, 0.2), rackMat);
      stringer.position.set(2, 3.6, z);
      scene.add(stringer);
    }

    const plantGroup = new THREE.Group();
    scene.add(plantGroup);
    plantGroupRef.current = plantGroup;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(plantGroup.children, true);
      for (const h of hits) {
        const ud = h.object.userData;
        if (ud?.entityType === 'equipment') {
          onSelectEquipment(ud.entityId);
          return;
        }
        if (ud?.entityType === 'stream') {
          onSelectStream(ud.entityId);
          return;
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let animId = 0;
    let frame = 0;
    const projVec = new THREE.Vector3();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();

      for (const fan of fanRefs.current) fan.rotation.y += 0.08;
      const pulse = 1 + 0.28 * Math.sin(performance.now() * 0.009);
      for (const b of beaconRefs.current) b.scale.setScalar(pulse);

      renderer.render(scene, camera);

      frame++;
      if (frame % 3 === 0 && container) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        const next: LabelOverlay[] = labelAnchorsRef.current.map((a) => {
          projVec.copy(a.pos).project(camera);
          const visible =
            projVec.z < 1 && projVec.x > -1.05 && projVec.x < 1.05 && projVec.y > -1.05 && projVec.y < 1.05;
          return {
            id: a.id,
            text: a.text,
            subText: a.subText,
            x: (projVec.x * 0.5 + 0.5) * w,
            y: (-projVec.y * 0.5 + 0.5) * h,
            kind: a.kind,
            color: a.color,
            status: a.status,
            visible,
          };
        });
        setLabels(next);
      }
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) container.removeChild(renderer.domElement);
    };
  }, []);

  useEffect(() => {
    const group = plantGroupRef.current;
    if (!group) return;

    while (group.children.length > 0) group.remove(group.children[0]);
    fanRefs.current = [];
    beaconRefs.current = [];
    const anchors: typeof labelAnchorsRef.current = [];

    const { equipment, streams, packages, tiePoints, clashes } = model.active;
    const eqMap = Object.fromEntries(equipment.map((e) => [e.id, e]));

    // 1. Equipment
    for (const eq of equipment) {
      const isSelected = selectedType === 'equipment' && selectedId === eq.id;
      const isDimmed = highlightPackage !== null && eq.subPackage !== highlightPackage;
      const isBypassed =
        (eq.id === 'HP-301' && !model.basis.heatPumpEnabled) ||
        (eq.id === 'EL-601' && !model.basis.greenH2BoostEnabled);
      const pkgCol = getPackageColor(model, eq.subPackage);
      group.add(
        buildEquipmentMesh(eq, pkgCol, colorMode, isSelected, isDimmed, isBypassed, fanRefs.current, beaconRefs.current)
      );

      anchors.push({
        id: eq.id,
        text: eq.tag,
        subText:
          eq.kind === 'column' || eq.kind === 'reactor'
            ? `Ø${eq.geometry.diameter_m}×${eq.geometry.height_m}m`
            : eq.duty_MW > 0
            ? `${eq.duty_MW} MW`
            : Math.abs(eq.power_kW) > 10
            ? `${Math.round(eq.power_kW)} kW`
            : undefined,
        pos: new THREE.Vector3(
          eq.position.x,
          eq.position.y + eq.geometry.boundingBox.height + 0.8,
          eq.position.z
        ),
        kind: 'equipment',
        color: pkgCol,
        status: eq.status,
      });
    }

    // 2. Detailed 3D Piping + Supports
    for (const s of streams) {
      const fromEq = eqMap[s.fromId];
      const toEq = eqMap[s.toId];
      if (!fromEq || !toEq) continue;
      const isSelected = selectedType === 'stream' && selectedId === s.id;
      const isDimmed =
        highlightPackage !== null &&
        fromEq.subPackage !== highlightPackage &&
        toEq.subPackage !== highlightPackage;
      group.add(buildPipeFromWaypoints(s, getPackageColor(model, fromEq.subPackage), colorMode, isSelected, isDimmed, showSupports));
    }

    // 3. Sub-Package 3D Keep-Out Envelopes
    if (showEnvelopes) {
      for (const pkg of packages) {
        if (pkg.equipmentIds.length === 0) continue;
        const { minX, maxX, minZ, maxZ, maxY } = pkg.envelope3D;
        const w = Math.max(2, maxX - minX);
        const d = Math.max(2, maxZ - minZ);
        const h = Math.max(3, maxY);
        const cx = (minX + maxX) / 2;
        const cz = (minZ + maxZ) / 2;
        const isFocused = highlightPackage === pkg.id;

        const wire = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)),
          new THREE.LineBasicMaterial({
            color: new THREE.Color(pkg.color),
            transparent: true,
            opacity: isFocused ? 0.95 : 0.42,
          })
        );
        wire.position.set(cx, h / 2, cz);
        group.add(wire);

        const zonePad = new THREE.Mesh(
          new THREE.PlaneGeometry(w, d),
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(pkg.color),
            transparent: true,
            opacity: isFocused ? 0.16 : 0.055,
            side: THREE.DoubleSide,
          })
        );
        zonePad.rotation.x = -Math.PI / 2;
        zonePad.position.set(cx, 0.03, cz);
        group.add(zonePad);
      }
    }

    // 4. Battery-Limit Tie-Points
    if (showTiePoints) {
      const tpGeo = new THREE.OctahedronGeometry(0.45, 0);
      const tpMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.65,
      });
      for (const tp of tiePoints) {
        const marker = new THREE.Mesh(tpGeo, tpMat);
        marker.position.set(tp.coord3D.x, tp.coord3D.y + 0.6, tp.coord3D.z);
        marker.userData = { entityType: 'stream', entityId: tp.streamId };
        group.add(marker);
        anchors.push({
          id: tp.id,
          text: tp.id,
          pos: new THREE.Vector3(tp.coord3D.x, tp.coord3D.y + 1.45, tp.coord3D.z),
          kind: 'tiepoint',
          color: '#facc15',
        });
      }
    }

    // 5. Real-Time 3D Clash Spheres!
    if (showClashes) {
      for (const cl of clashes) {
        const isHard = cl.severity === 'hard';
        const clashSphere = new THREE.Mesh(
          new THREE.SphereGeometry(isHard ? 0.65 : 0.48, 16, 16),
          new THREE.MeshBasicMaterial({
            color: isHard ? 0xef4444 : 0xf59e0b,
            transparent: true,
            opacity: isHard ? 0.78 : 0.55,
            wireframe: !isHard,
          })
        );
        clashSphere.position.set(cl.position.x, cl.position.y, cl.position.z);
        if (cl.fixableStreamId) {
          clashSphere.userData = { entityType: 'stream', entityId: cl.fixableStreamId };
        }
        group.add(clashSphere);
        if (isHard) beaconRefs.current.push(clashSphere);

        anchors.push({
          id: cl.id,
          text: `${cl.id} ${isHard ? 'HARD' : 'SOFT'}`,
          pos: new THREE.Vector3(cl.position.x, cl.position.y + 0.9, cl.position.z),
          kind: 'clash',
          color: isHard ? '#ef4444' : '#f59e0b',
        });
      }
    }

    labelAnchorsRef.current = anchors;
  }, [model, colorMode, showEnvelopes, showTiePoints, showSupports, showClashes, selectedId, selectedType, highlightPackage]);

  const flyToPoint = (x: number, y: number, z: number) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    cam.position.set(x + 9, y + 8, z + 11);
    ctrl.target.set(x, y, z);
    ctrl.update();
  };

  const setCameraPreset = (preset: 'iso' | 'top' | 'north' | 'focus') => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    if (preset === 'iso') {
      cam.position.set(34, 28, 38);
      ctrl.target.set(2, 3, -2);
    } else if (preset === 'top') {
      cam.position.set(2, 68, -1.5);
      ctrl.target.set(2, 0, -2);
    } else if (preset === 'north') {
      cam.position.set(2, 12, 54);
      ctrl.target.set(2, 6, -2);
    } else if (preset === 'focus' && selectedId) {
      const eq = model.active.equipment.find((e) => e.id === selectedId);
      if (eq) {
        flyToPoint(eq.position.x, eq.position.y + eq.geometry.boundingBox.height * 0.4, eq.position.z);
        return;
      }
      const st = model.active.streams.find((s) => s.id === selectedId);
      if (st && st.waypoints.length > 0) {
        const mid = st.waypoints[Math.floor(st.waypoints.length / 2)];
        flyToPoint(mid.x, mid.y, mid.z);
        return;
      }
    }
    ctrl.update();
  };

  const { clashes, streams } = model.active;
  const highStressStreams = [...streams]
    .filter((s) => s.activeInCase && s.stress.governingRatio >= 0.7)
    .sort((a, b) => b.stress.governingRatio - a.stress.governingRatio);

  const autoFixClash = (streamId: string) => {
    const cur = routeOverrides[streamId] ?? {};
    onUpdateRoute(streamId, {
      rackElevationOffset_m: (cur.rackElevationOffset_m ?? 0) + 0.9,
      lateralOffset_m: (cur.lateralOffset_m ?? 0) + 1.2,
    });
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-950 select-none">
      <div ref={mountRef} className="w-full h-full" />

      {/* Projected HTML Tag / Tie-Point / Clash Badges */}
      {showLabels && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {labels.map((l) =>
            !l.visible ? null : l.kind === 'tiepoint' ? (
              <div
                key={l.id}
                style={{ transform: `translate(${l.x}px, ${l.y}px) translate(-50%, -50%)` }}
                className="absolute px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/90 text-slate-950 shadow border border-amber-200"
              >
                {l.text}
              </div>
            ) : l.kind === 'clash' ? (
              <div
                key={l.id}
                style={{
                  transform: `translate(${l.x}px, ${l.y}px) translate(-50%, -100%)`,
                  backgroundColor: l.color,
                }}
                className="absolute px-1.5 py-0.5 rounded text-[9px] font-mono font-bold text-white shadow-lg border border-white/40"
              >
                {l.text}
              </div>
            ) : (
              <button
                key={l.id}
                onClick={() => onSelectEquipment(l.id)}
                style={{
                  transform: `translate(${l.x}px, ${l.y}px) translate(-50%, -100%)`,
                  borderColor: l.status === 'critical' ? '#ef4444' : selectedId === l.id ? '#fbbf24' : l.color,
                }}
                className={`pointer-events-auto absolute px-1.5 py-0.5 rounded text-[10px] font-mono leading-tight border backdrop-blur-sm transition-colors ${
                  selectedId === l.id
                    ? 'bg-amber-400 text-slate-950 font-bold shadow-lg'
                    : l.status === 'critical'
                    ? 'bg-red-950/90 text-red-200 font-bold animate-pulse'
                    : 'bg-slate-900/80 text-slate-100 hover:bg-slate-800'
                }`}
              >
                <div>{l.text}</div>
                {l.subText && <div className="text-[9px] opacity-80">{l.subText}</div>}
              </button>
            )
          )}
        </div>
      )}

      {/* Top-Left 3D CAD Toolbar */}
      <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5 bg-slate-900/90 backdrop-blur border border-slate-700/80 rounded-lg p-1.5 shadow-xl max-w-[70%]">
        <div className="flex items-center gap-1 pr-2 border-r border-slate-700">
          <button
            onClick={() => setColorMode('service')}
            className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 ${
              colorMode === 'service' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Layers className="w-3.5 h-3.5" /> Fluid
          </button>
          <button
            onClick={() => setColorMode('package')}
            className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 ${
              colorMode === 'package' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Box className="w-3.5 h-3.5" /> Packages
          </button>
          <button
            onClick={() => setColorMode('stress')}
            className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 ${
              colorMode === 'stress' ? 'bg-rose-600 text-white' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Gauge className="w-3.5 h-3.5" /> B31.3 Stress
          </button>
          <button
            onClick={() => setColorMode('status')}
            className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 ${
              colorMode === 'status' ? 'bg-amber-600 text-white' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Flame className="w-3.5 h-3.5" /> Thermal
          </button>
        </div>

        <button
          onClick={() => setShowSupports((v) => !v)}
          className={`px-2 py-1 rounded text-xs font-medium ${
            showSupports ? 'bg-slate-700 text-emerald-300' : 'text-slate-400 hover:bg-slate-800'
          }`}
        >
          Supports
        </button>
        <button
          onClick={() => setShowClashes((v) => !v)}
          className={`px-2 py-1 rounded text-xs font-medium ${
            showClashes ? 'bg-slate-700 text-red-300' : 'text-slate-400 hover:bg-slate-800'
          }`}
        >
          Clashes ({clashes.length})
        </button>
        <button
          onClick={() => setShowEnvelopes((v) => !v)}
          className={`px-2 py-1 rounded text-xs font-medium ${
            showEnvelopes ? 'bg-slate-700 text-cyan-300' : 'text-slate-400 hover:bg-slate-800'
          }`}
        >
          Envelopes
        </button>
        <button
          onClick={() => setShowTiePoints((v) => !v)}
          className={`px-2 py-1 rounded text-xs font-medium ${
            showTiePoints ? 'bg-slate-700 text-amber-300' : 'text-slate-400 hover:bg-slate-800'
          }`}
        >
          Tie-Pts
        </button>
        <button
          onClick={() => setShowLabels((v) => !v)}
          className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 ${
            showLabels ? 'bg-slate-700 text-slate-100' : 'text-slate-400 hover:bg-slate-800'
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Top-Right Camera Presets */}
      <div className="absolute top-3 right-3 flex items-center gap-1 bg-slate-900/90 backdrop-blur border border-slate-700/80 rounded-lg p-1.5 shadow-xl">
        <Compass className="w-3.5 h-3.5 text-slate-400 ml-1 mr-0.5" />
        <button onClick={() => setCameraPreset('iso')} className="px-2 py-1 rounded text-xs text-slate-200 hover:bg-slate-800">
          Iso 3D
        </button>
        <button onClick={() => setCameraPreset('top')} className="px-2 py-1 rounded text-xs text-slate-200 hover:bg-slate-800">
          Plan
        </button>
        <button onClick={() => setCameraPreset('north')} className="px-2 py-1 rounded text-xs text-slate-200 hover:bg-slate-800">
          Elev
        </button>
        {selectedId && (
          <button
            onClick={() => setCameraPreset('focus')}
            className="px-2 py-1 rounded text-xs bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 flex items-center gap-1"
          >
            <Maximize2 className="w-3 h-3" /> {selectedId}
          </button>
        )}
      </div>

      {/* Bottom-Right Interactive Clash & B31.3 Stress Inspector Drawer */}
      <div className="absolute bottom-3 right-3 flex flex-col items-end gap-2">
        {drawerOpen && (
          <div className="w-88 max-h-80 overflow-y-auto bg-slate-900/95 backdrop-blur border border-slate-700 rounded-xl shadow-2xl p-3 space-y-3 text-xs">
            {/* Clashes Section */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[11px] font-bold text-red-400 uppercase">
                <span className="flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" /> 3D Clash Detection ({clashes.length})
                </span>
                <span className="text-slate-500">Hard + Soft</span>
              </div>
              {clashes.length === 0 ? (
                <div className="text-[11px] text-emerald-400 bg-emerald-950/30 border border-emerald-900/50 rounded p-2">
                  Zero hard or soft piping/equipment clashes detected!
                </div>
              ) : (
                clashes.map((cl) => (
                  <div
                    key={cl.id}
                    className={`rounded-lg p-2 border space-y-1 ${
                      cl.severity === 'hard'
                        ? 'bg-red-950/40 border-red-800/80'
                        : 'bg-amber-950/30 border-amber-800/70'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className={cl.severity === 'hard' ? 'text-red-300 font-bold' : 'text-amber-300 font-bold'}>
                        {cl.id} · {cl.severity.toUpperCase()} ({Math.round(cl.clearance_m * 1000)} mm)
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => flyToPoint(cl.position.x, cl.position.y, cl.position.z)}
                          className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px]"
                        >
                          Focus
                        </button>
                        {cl.fixableStreamId && (
                          <button
                            onClick={() => autoFixClash(cl.fixableStreamId!)}
                            className="px-1.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px]"
                          >
                            Auto-Fix
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="text-[10px] text-slate-300">{cl.description}</div>
                  </div>
                ))
              )}
            </div>

            {/* B31.3 High Stress Piping Section */}
            <div className="space-y-1.5 pt-2 border-t border-slate-800">
              <div className="flex items-center justify-between font-mono text-[11px] font-bold text-amber-400 uppercase">
                <span className="flex items-center gap-1">
                  <Gauge className="w-3.5 h-3.5" /> ASME B31.3 / WRC-107 Watchlist ({highStressStreams.length})
                </span>
                <button
                  onClick={() => setColorMode('stress')}
                  className="text-[10px] text-cyan-300 underline"
                >
                  Heatmap
                </button>
              </div>
              {highStressStreams.length === 0 ? (
                <div className="text-[11px] text-emerald-400 bg-emerald-950/30 border border-emerald-900/50 rounded p-2">
                  All pipe runs below 70% ASME B31.3 allowable stress!
                </div>
              ) : (
                highStressStreams.slice(0, 6).map((s) => (
                  <div
                    key={s.id}
                    className="rounded-lg p-2 bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-2"
                  >
                    <button
                      onClick={() => onSelectStream(s.id)}
                      className="text-left min-w-0 flex-1"
                    >
                      <div className="font-mono text-[11px] font-bold text-slate-100">
                        {s.id} · {s.temp_C}°C{' '}
                        <span
                          className={
                            s.stress.governingRatio > 1.0 ? 'text-red-400' : 'text-amber-300'
                          }
                        >
                          ({Math.round(s.stress.governingRatio * 100)}% B31.3)
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        ΔL: {s.stress.thermalGrowth_mm}mm · Nozzle: {Math.round(s.stress.nozzleLoadRatio * 100)}%
                      </div>
                    </button>
                    {!s.hasExpansionLoop && (
                      <button
                        onClick={() => onUpdateRoute(s.id, { hasExpansionLoop: true })}
                        className="px-2 py-1 rounded bg-purple-600 hover:bg-purple-500 text-white text-[10px] font-mono shrink-0"
                      >
                        + U-Loop
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        <button
          onClick={() => setDrawerOpen((v) => !v)}
          className={`px-3 py-1.5 rounded-lg border text-xs font-mono font-semibold shadow-xl flex items-center gap-2 ${
            clashes.some((c) => c.severity === 'hard') || highStressStreams.some((s) => s.stress.governingRatio > 1.0)
              ? 'bg-red-950/90 border-red-500/70 text-red-200 hover:bg-red-900'
              : 'bg-slate-900/90 border-slate-700 text-cyan-300 hover:bg-slate-800'
          }`}
        >
          <Wrench className="w-3.5 h-3.5" />
          <span>
            CAD Check: {clashes.length} Clashes · Max B31.3 {Math.round(model.active.kpis.maxStressRatio * 100)}%
          </span>
        </button>
      </div>

      {/* Bottom-Left Controls Legend */}
      <div className="absolute bottom-3 left-3 bg-slate-900/85 backdrop-blur border border-slate-700/70 rounded-lg px-3 py-1.5 text-[11px] text-slate-300 flex items-center gap-3">
        <span className="font-semibold text-slate-100">Detailed Piping CAD</span>
        <span>Supports: <span className="text-red-400">Anchor</span> · <span className="text-sky-400">Guide</span> · <span className="text-amber-300">Shoe</span> · <span className="text-emerald-400">Spring</span></span>
      </div>
    </div>
  );
};
