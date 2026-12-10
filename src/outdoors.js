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

/** West rim of the well (bridge seats flush into the dirt collar). */
export function drawbridgeWestAnchor() {
  return { x: WELL_WEST_X, y: 0, z: TOWER_CENTER_Z };
}

/** Tower west outer face (bridge seats flush against the shell). */
export function drawbridgeTowerAnchor() {
  return {
    x: TOWER_CENTER_X + TOWER_RADIUS,
    y: towerGateDeckY(),
    z: TOWER_CENTER_Z,
  };
}

export function drawbridgeStandNearGate() {
  const bounds = drawbridgeWalkBounds(0.2);
  return {
    x: bounds.minX + 0.35,
    y: bounds.deckY,
    z: bounds.z,
    yaw: Math.PI / 2,
  };
}

export function drawbridgeStandNearRim() {
  const bounds = drawbridgeWalkBounds(0.2);
  return {
    x: bounds.maxX - 0.25,
    y: bounds.deckY,
    z: bounds.z,
    yaw: -Math.PI / 2,
  };
}

/**
 * Walkable deck only — flush from tower outer face to well rim.
 * Never extends inside the tower cylinder or past the west rim onto dirt.
 */
export function drawbridgeWalkBounds(bodyR = 0.2) {
  const towerFace = TOWER_CENTER_X + TOWER_RADIUS;
  const rim = WELL_WEST_X;
  return {
    // Keep a full body radius outside the tower shell so outdoor mode
    // never flips into pointInTower / dropTowardTower.
    minX: towerFace + bodyR + 0.22,
    maxX: rim - 0.04,
    z: TOWER_CENTER_Z,
    halfW: 0.62,
    deckY: 0.18,
  };
}

/** True only when standing on the deck near ground level (not down in the well). */
export function pointOnDrawbridge(x, z, bodyR = 0.2, y = 0) {
  if (Number.isFinite(y) && y < -1.0) return false;
  const b = drawbridgeWalkBounds(bodyR);
  return x >= b.minX - 0.02 && x <= b.maxX + 0.02 && Math.abs(z - b.z) <= b.halfW + 0.04;
}

/** Standing on west dirt just off the rim (left the bridge). */
export function pointAtDrawbridgeExit(x, z, y = 0) {
  if (Number.isFinite(y) && y < -1.0) return false;
  return x >= WELL_WEST_X - 0.02 && Math.abs(z - TOWER_CENTER_Z) <= 1.4;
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

export function climbRopeLadder(y, dy, speed = 4.8) {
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

/**
 * Flush timber drawbridge: no side rails.
 * West end beds into the well rim; east end beds against the tower shell.
 */
export function createDrawbridge({ markSolid, markVisual } = {}) {
  const a = drawbridgeWestAnchor();
  const b = drawbridgeTowerAnchor();
  const group = new THREE.Group();
  group.name = 'drawbridge';
  // Overlap both ends slightly so there is no visible / walkable gap.
  const x0 = b.x - 0.06;
  const x1 = a.x + 0.08;
  const len = Math.abs(x1 - x0);
  const midX = (x0 + x1) / 2;
  const midZ = a.z;
  const deckW = 1.28;
  const wood = new THREE.MeshLambertMaterial({ color: 0x7a5530 });
  const darkWood = new THREE.MeshLambertMaterial({ color: 0x4f351c });
  const stone = new THREE.MeshLambertMaterial({ color: 0x6e6860 });
  const iron = new THREE.MeshLambertMaterial({ color: 0x3a3a3a });

  // Low stone sill flush with the well rim (no tall abutment walls).
  const sill = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, deckW + 0.35), stone);
  sill.position.set(a.x - 0.05, 0.02, midZ);
  markSolid?.(sill);
  group.add(sill);

  // Thin bearing ledge against the tower face.
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, deckW + 0.2), stone);
  ledge.position.set(b.x + 0.02, 0.02, midZ);
  markSolid?.(ledge);
  group.add(ledge);

  // Continuous under-beam, flush end-to-end (kept low so legs stay visible).
  const beam = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, deckW + 0.08), darkWood);
  beam.position.set(midX, 0.02, midZ);
  markSolid?.(beam);
  group.add(beam);

  // Planks covering the full span with tight joints.
  const plankN = Math.max(10, Math.round(len / 0.42));
  for (let i = 0; i < plankN; i += 1) {
    const t = (i + 0.5) / plankN;
    const x = x0 + (x1 - x0) * t;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, deckW), wood);
    plank.position.set(x, 0.085, midZ);
    markSolid?.(plank);
    group.add(plank);
  }

  // Iron hinge strap tight to the tower shell.
  const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, deckW + 0.12), iron);
  hinge.position.set(b.x + 0.01, 0.14, midZ);
  markSolid?.(hinge);
  group.add(hinge);

  // Tower west exterior gate — flush in the shell opening.
  const gateW = 1.15;
  const gateH = 2.2;
  const gate = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, gateH, gateW),
    new THREE.MeshLambertMaterial({ color: 0xa88448 }),
  );
  gate.position.set(b.x + 0.06, b.y + gateH / 2, b.z);
  gate.userData = { type: 'tower-west-gate', open: false };
  markSolid?.(gate);
  markVisual?.(gate);
  group.add(gate);

  const frameMat = new THREE.MeshLambertMaterial({ color: 0x5c4630 });
  for (const [dx, dy, dz, sx, sy, sz] of [
    [0.06, gateH / 2, -(gateW / 2 + 0.07), 0.14, gateH + 0.16, 0.12],
    [0.06, gateH / 2, gateW / 2 + 0.07, 0.14, gateH + 0.16, 0.12],
    [0.06, gateH + 0.06, 0, 0.14, 0.12, gateW + 0.26],
  ]) {
    const part = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), frameMat);
    part.position.set(b.x + dx, b.y + dy, b.z + dz);
    markSolid?.(part);
    group.add(part);
  }

  const pick = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, gateH, gateW + 0.2),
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
