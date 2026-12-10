import * as THREE from 'three';
import {
  TOWER_BASE_Y, TOWER_CENTER_X, TOWER_CENTER_Z, TOWER_FLOOR_H, TOWER_RADIUS,
} from './tower.js';
import { WELL_EAST_X, WELL_WEST_X } from './grounds.js';

/**
 * 9×4-digit outer-door codes concatenated → 36-digit west drawbridge gate.
 */
export const TOWER_OUTER_FLOOR_CODES = [
  '7384', // 1
  '9261', // 2
  '5083', // 3
  '7462', // 4
  '9104', // 5
  '7362', // 6
  '8195', // 7
  '8472', // 8
  '6301', // 9
];

export const TOWER_WEST_GATE_CODE = TOWER_OUTER_FLOOR_CODES.join('');

export function outerDoorCodeForFloor(floorNo) {
  const n = Number(floorNo);
  if (!Number.isFinite(n) || n < 1 || n > 9) return null;
  return TOWER_OUTER_FLOOR_CODES[n - 1];
}

export function normalizeCodeDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

export function codesMatch(input, expected) {
  return normalizeCodeDigits(input) === normalizeCodeDigits(expected);
}

export const TOWER_GATE_FLOOR = 6;
export function towerGateDeckY() {
  return TOWER_BASE_Y + (TOWER_GATE_FLOOR - 1) * TOWER_FLOOR_H;
}

export function drawbridgeWestAnchor() {
  return { x: WELL_WEST_X, y: 0, z: TOWER_CENTER_Z };
}

export function drawbridgeTowerAnchor() {
  return {
    x: TOWER_CENTER_X + TOWER_RADIUS,
    y: towerGateDeckY(),
    z: TOWER_CENTER_Z,
  };
}

/** Stand on the bridge near the tower gate. */
export function drawbridgeStandNearGate() {
  const a = drawbridgeWestAnchor();
  const b = drawbridgeTowerAnchor();
  return {
    x: a.x * 0.28 + b.x * 0.72,
    y: 0,
    z: a.z,
    yaw: Math.PI / 2,
  };
}

/** Stand on the bridge near the well rim (ready to step onto west dirt). */
export function drawbridgeStandNearRim() {
  const a = drawbridgeWestAnchor();
  return {
    x: a.x - 0.35,
    y: 0,
    z: a.z,
    yaw: -Math.PI / 2,
  };
}

/** Full walkable bridge span, including a short step-off pad onto west ground. */
export function drawbridgeWalkBounds(pad = 0.35) {
  const a = drawbridgeWestAnchor();
  const b = drawbridgeTowerAnchor();
  return {
    minX: Math.min(a.x, b.x) - pad,
    // Allow walking west past the rim onto the dirt.
    maxX: Math.max(a.x, b.x) + 1.6,
    z: a.z,
    halfW: 0.78,
  };
}

export function pointOnDrawbridge(x, z, pad = 0.35) {
  const b = drawbridgeWalkBounds(pad);
  return x >= b.minX && x <= b.maxX && Math.abs(z - b.z) <= b.halfW + pad;
}

/** True when standing on the west step-off, free to leave onto dirt. */
export function pointAtDrawbridgeExit(x, z) {
  const a = drawbridgeWestAnchor();
  return x >= a.x - 0.15 && x <= a.x + 1.55 && Math.abs(z - a.z) <= 1.1;
}

export function ropeLadderPath() {
  return {
    x: WELL_EAST_X,
    z: TOWER_CENTER_Z,
    yTop: 0,
    yBottom: TOWER_BASE_Y,
  };
}

export function nearRopeLadder(x, z, y, radius = 1.25) {
  const path = ropeLadderPath();
  if (Math.hypot(x - path.x, z - path.z) > radius) return false;
  return y >= path.yBottom - 0.5 && y <= path.yTop + 0.7;
}

export function climbRopeLadder(y, dy, speed = 1.6) {
  const path = ropeLadderPath();
  const next = Math.max(path.yBottom, Math.min(path.yTop, y + dy * speed));
  return {
    x: path.x,
    z: path.z,
    y: next,
    atTop: next >= path.yTop - 0.08,
    atBottom: next <= path.yBottom + 0.08,
  };
}

export function createRopeLadder({ markSolid, markVisual } = {}) {
  const path = ropeLadderPath();
  const group = new THREE.Group();
  group.name = 'rope-ladder';
  const h = path.yTop - path.yBottom;
  const ropeMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2e });
  const rungMat = new THREE.MeshLambertMaterial({ color: 0x8d6a3e });
  for (const side of [-0.22, 0.22]) {
    const rail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, h, 6),
      ropeMat,
    );
    rail.position.set(path.x, (path.yTop + path.yBottom) / 2, path.z + side);
    markSolid?.(rail);
    group.add(rail);
  }
  const steps = Math.max(12, Math.round(h / 1.15));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const y = path.yBottom + t * h;
    const rung = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.04, 0.5),
      rungMat,
    );
    rung.position.set(path.x, y, path.z);
    markSolid?.(rung);
    group.add(rung);
  }
  const pick = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, h, 0.7),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  pick.position.set(path.x, (path.yTop + path.yBottom) / 2, path.z);
  pick.userData = { type: 'rope-ladder' };
  markVisual?.(pick);
  group.add(pick);
  return { group, pick, path };
}

/** Sturdier timber drawbridge with posts, cables, planks, and abutments. */
export function createDrawbridge({ markSolid, markVisual } = {}) {
  const a = drawbridgeWestAnchor();
  const b = drawbridgeTowerAnchor();
  const group = new THREE.Group();
  group.name = 'drawbridge';
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const midX = (a.x + b.x) / 2;
  const midZ = (a.z + b.z) / 2;
  const wood = new THREE.MeshLambertMaterial({ color: 0x7a5530 });
  const darkWood = new THREE.MeshLambertMaterial({ color: 0x4f351c });
  const ropeMat = new THREE.MeshLambertMaterial({ color: 0x9a7a4a });
  const stone = new THREE.MeshLambertMaterial({ color: 0x7a756c });
  const iron = new THREE.MeshLambertMaterial({ color: 0x3a3a3a });

  // Stone abutments at both ends.
  for (const [x, deep] of [[a.x + 0.35, true], [b.x - 0.15, false]]) {
    const abut = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, deep ? 1.35 : 1.1, 2.4),
      stone,
    );
    abut.position.set(x, deep ? 0.35 : 0.45, midZ);
    markSolid?.(abut);
    group.add(abut);
  }

  // Main deck beam.
  const beam = new THREE.Mesh(new THREE.BoxGeometry(len, 0.18, 1.7), darkWood);
  beam.position.set(midX, 0.05, midZ);
  markSolid?.(beam);
  group.add(beam);

  // Plank strips across the span.
  const plankN = Math.max(8, Math.round(len / 0.55));
  for (let i = 0; i < plankN; i += 1) {
    const t = (i + 0.5) / plankN;
    const x = a.x + (b.x - a.x) * t;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 1.55), wood);
    plank.position.set(x, 0.14, midZ);
    markSolid?.(plank);
    group.add(plank);
  }

  // Side rails + upright posts.
  for (const side of [-0.82, 0.82]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(len * 0.96, 0.1, 0.1), darkWood);
    rail.position.set(midX, 0.78, midZ + side);
    markSolid?.(rail);
    group.add(rail);
    const low = new THREE.Mesh(new THREE.BoxGeometry(len * 0.96, 0.08, 0.08), darkWood);
    low.position.set(midX, 0.42, midZ + side);
    markSolid?.(low);
    group.add(low);
    for (let i = 0; i <= 6; i += 1) {
      const t = i / 6;
      const x = a.x + (b.x - a.x) * t;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.85, 0.1), wood);
      post.position.set(x, 0.5, midZ + side);
      markSolid?.(post);
      group.add(post);
    }
  }

  // Suspension cables from tall posts on the west rim to mid-span.
  for (const side of [-0.7, 0.7]) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.6, 8), darkWood);
    mast.position.set(a.x + 0.2, 1.3, midZ + side);
    markSolid?.(mast);
    group.add(mast);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len * 0.72, 6), ropeMat);
    cable.position.set(midX * 0.55 + a.x * 0.45, 1.55, midZ + side * 0.85);
    const ang = Math.atan2(0.9, len * 0.55);
    cable.rotation.z = -ang;
    markSolid?.(cable);
    group.add(cable);
  }

  // Iron hinge band on the tower end.
  const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 1.85), iron);
  hinge.position.set(b.x + 0.02, 0.16, midZ);
  markSolid?.(hinge);
  group.add(hinge);

  // Tower west exterior gate leaf (floor 6).
  const gateW = 1.2;
  const gateH = 2.25;
  const gate = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, gateH, gateW),
    new THREE.MeshLambertMaterial({ color: 0xa88448 }),
  );
  gate.position.set(b.x + 0.12, b.y + gateH / 2, b.z);
  gate.userData = { type: 'tower-west-gate', open: false };
  markSolid?.(gate);
  markVisual?.(gate);
  group.add(gate);
  // Frame around the gate.
  const frameMat = new THREE.MeshLambertMaterial({ color: 0x5c4630 });
  for (const [dx, dy, dz, sx, sy, sz] of [
    [0.12, gateH / 2, -(gateW / 2 + 0.08), 0.18, gateH + 0.2, 0.16],
    [0.12, gateH / 2, gateW / 2 + 0.08, 0.18, gateH + 0.2, 0.16],
    [0.12, gateH + 0.08, 0, 0.18, 0.16, gateW + 0.32],
  ]) {
    const part = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), frameMat);
    part.position.set(b.x + dx, b.y + dy, b.z + dz);
    markSolid?.(part);
    group.add(part);
  }
  const pick = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, gateH, gateW + 0.25),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  pick.position.copy(gate.position);
  pick.userData = { type: 'tower-west-gate', gate };
  markVisual?.(pick);
  group.add(pick);
  return { group, pick, gate };
}

export function outdoorLookWestYaw() {
  return -Math.PI / 2;
}

export function outdoorLookEastYaw() {
  return Math.PI / 2;
}
