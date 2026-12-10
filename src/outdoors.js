import * as THREE from 'three';
import {
  TOWER_BASE_Y, TOWER_CENTER_X, TOWER_CENTER_Z, TOWER_FLOOR_H, TOWER_RADIUS,
} from './tower.js';
import { WELL_EAST_X, WELL_WEST_X } from './grounds.js';

/**
 * 9×4-digit outer-door codes concatenated → 36-digit west drawbridge gate.
 * (Trailing digits in the design note were dropped to keep exactly 36.)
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

/** Floor 6 deck height (= ground). */
export const TOWER_GATE_FLOOR = 6;
export function towerGateDeckY() {
  return TOWER_BASE_Y + (TOWER_GATE_FLOOR - 1) * TOWER_FLOOR_H;
}

/** West rim of the well (drawbridge start). */
export function drawbridgeWestAnchor() {
  return {
    x: WELL_WEST_X,
    y: 0,
    z: TOWER_CENTER_Z,
  };
}

/** Tower west wall attachment at floor 6. */
export function drawbridgeTowerAnchor() {
  const y = towerGateDeckY();
  return {
    x: TOWER_CENTER_X + TOWER_RADIUS,
    y,
    z: TOWER_CENTER_Z,
  };
}

/** Stand on the bridge near the tower gate. */
export function drawbridgeStandNearGate() {
  const a = drawbridgeWestAnchor();
  const b = drawbridgeTowerAnchor();
  return {
    x: a.x * 0.35 + b.x * 0.65,
    y: 0,
    z: a.z,
    yaw: Math.PI / 2, // face tower (−X / east in layout? +X is west, face −X toward tower center from west rim → yaw)
  };
}

/** Stand on the bridge near the well rim. */
export function drawbridgeStandNearRim() {
  const a = drawbridgeWestAnchor();
  return {
    x: a.x - 1.2,
    y: 0,
    z: a.z,
    yaw: Math.PI / 2,
  };
}

export function pointOnDrawbridge(x, z, pad = 0.55) {
  const a = drawbridgeWestAnchor();
  const b = drawbridgeTowerAnchor();
  const minX = Math.min(a.x, b.x) - pad;
  const maxX = Math.max(a.x, b.x) + pad;
  return x >= minX && x <= maxX && Math.abs(z - a.z) <= 0.85 + pad;
}

/** East rim rope ladder: ground ↔ well bottom along +X? East is −X from center. */
export function ropeLadderPath() {
  const rim = {
    x: WELL_EAST_X,
    z: TOWER_CENTER_Z,
  };
  return {
    x: rim.x,
    z: rim.z,
    yTop: 0,
    yBottom: TOWER_BASE_Y,
  };
}

export function nearRopeLadder(x, z, y, radius = 1.1) {
  const path = ropeLadderPath();
  if (Math.hypot(x - path.x, z - path.z) > radius) return false;
  return y >= path.yBottom - 0.4 && y <= path.yTop + 0.6;
}

export function climbRopeLadder(y, dy, speed = 1.6) {
  const path = ropeLadderPath();
  const next = Math.max(path.yBottom, Math.min(path.yTop, y + dy * speed));
  return {
    x: path.x,
    z: path.z,
    y: next,
    atTop: next >= path.yTop - 0.05,
    atBottom: next <= path.yBottom + 0.05,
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

export function createDrawbridge({ markSolid, markVisual } = {}) {
  const a = drawbridgeWestAnchor();
  const b = drawbridgeTowerAnchor();
  const group = new THREE.Group();
  group.name = 'drawbridge';
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const midX = (a.x + b.x) / 2;
  const midZ = (a.z + b.z) / 2;
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(len, 0.12, 1.5),
    new THREE.MeshLambertMaterial({ color: 0x7a5a32 }),
  );
  deck.position.set(midX, 0.06, midZ);
  markSolid?.(deck);
  group.add(deck);
  const railMat = new THREE.MeshLambertMaterial({ color: 0x5a4030 });
  for (const side of [-0.72, 0.72]) {
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(len, 0.55, 0.08),
      railMat,
    );
    rail.position.set(midX, 0.35, midZ + side);
    markSolid?.(rail);
    group.add(rail);
  }
  // Tower west exterior gate leaf (floor 6).
  const gateW = 1.15;
  const gateH = 2.15;
  const gate = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, gateH, gateW),
    new THREE.MeshLambertMaterial({ color: 0xb08a4a }),
  );
  gate.position.set(b.x + 0.08, b.y + gateH / 2, b.z);
  gate.userData = { type: 'tower-west-gate', open: false };
  markSolid?.(gate);
  markVisual?.(gate);
  group.add(gate);
  const pick = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, gateH, gateW + 0.2),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  pick.position.copy(gate.position);
  pick.userData = { type: 'tower-west-gate', gate };
  markVisual?.(pick);
  group.add(pick);
  return { group, pick, gate, deck };
}

/** Face yaw helpers kept for outdoor spawn consistency. */
export function outdoorLookWestYaw() {
  return -Math.PI / 2;
}

export function outdoorLookEastYaw() {
  return Math.PI / 2;
}
