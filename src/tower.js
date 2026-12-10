import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';

/** World X of the three-storey building's west face (after mx mirror). */
export const MAIN_WEST_X = 20;

/** 35 m further west of that face; well / tower share this plan center. */
export const TOWER_CENTER_X = MAIN_WEST_X + 35;
export const TOWER_CENTER_Z = 7.5;

export const WELL_DEPTH = 50;
export const WELL_DIAMETER = 30;
export const WELL_RADIUS = WELL_DIAMETER / 2;

export const TOWER_FLOORS = 9;
export const TOWER_FLOOR_H = 10;
export const TOWER_HEIGHT = TOWER_FLOORS * TOWER_FLOOR_H;
export const TOWER_DIAMETER = 10;
export const TOWER_RADIUS = TOWER_DIAMETER / 2;

/** Inner / outer rings (zero thickness). */
export const INNER_RING_R = 1.5; // Ø 3 m
export const OUTER_RING_R = 4.5; // Ø 9 m
export const DOOR_H = 2;
export const DOOR_ARC_LEN = 1;
export const FEED_WIN = 0.3;
export const STEPS_PER_FLOOR = 20;

/** Well bottom / tower base elevation. */
export const TOWER_BASE_Y = -WELL_DEPTH;
/** Tower roof elevation (extends 40 m above ground). */
export const TOWER_TOP_Y = TOWER_BASE_Y + TOWER_HEIGHT;

export const NORTH = Math.PI / 2;
export const SOUTH = -Math.PI / 2;

const SEG = 64;
const BODY_PAD = 0.18;

function circlePositions(cx, y, cz, r, segments = SEG, a0 = 0, a1 = Math.PI * 2) {
  const pos = [];
  const span = a1 - a0;
  const n = Math.max(3, Math.ceil(segments * Math.abs(span) / (Math.PI * 2)));
  for (let i = 0; i < n; i += 1) {
    const t0 = a0 + (span * i) / n;
    const t1 = a0 + (span * (i + 1)) / n;
    pos.push(
      cx + Math.cos(t0) * r, y, cz + Math.sin(t0) * r,
      cx + Math.cos(t1) * r, y, cz + Math.sin(t1) * r,
    );
  }
  return pos;
}

function pushLine(pos, ax, ay, az, bx, by, bz) {
  pos.push(ax, ay, az, bx, by, bz);
}

export function pointOn(cx, cz, r, angle) {
  return {
    x: cx + Math.cos(angle) * r,
    z: cz + Math.sin(angle) * r,
  };
}

export function doorHalfAngle(radius) {
  return (DOOR_ARC_LEN / radius) / 2;
}

export function landingHalfAngle() {
  return doorHalfAngle(OUTER_RING_R) + 0.14;
}

export function normalizeAngle(a) {
  let x = a;
  while (x <= -Math.PI) x += Math.PI * 2;
  while (x > Math.PI) x -= Math.PI * 2;
  return x;
}

export function angleOf(x, z, cx = TOWER_CENTER_X, cz = TOWER_CENTER_Z) {
  return Math.atan2(z - cz, x - cx);
}

export function radiusOf(x, z, cx = TOWER_CENTER_X, cz = TOWER_CENTER_Z) {
  return Math.hypot(x - cx, z - cz);
}

function makeLine(pos, mat, markWire) {
  if (pos.length < 6) return null;
  const geo = new LineSegmentsGeometry();
  geo.setPositions(pos);
  const line = new LineSegments2(geo, mat);
  line.computeLineDistances();
  markWire(line);
  return line;
}

function makeDisk(radius, y, material, markSolid, segments = SEG) {
  const geo = new THREE.CircleGeometry(radius, segments);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(TOWER_CENTER_X, y, TOWER_CENTER_Z);
  markSolid(mesh);
  mesh.raycast = () => {};
  return mesh;
}

function makeTube(radius, y0, y1, material, markSolid, segments = SEG, thetaStart = 0, thetaLength = Math.PI * 2) {
  const h = Math.max(0.01, y1 - y0);
  const geo = new THREE.CylinderGeometry(
    radius, radius, h, segments, 1, true, thetaStart, thetaLength,
  );
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(TOWER_CENTER_X, (y0 + y1) / 2, TOWER_CENTER_Z);
  markSolid(mesh);
  mesh.raycast = () => {};
  return mesh;
}

/** Cylindrical wall: door cut only for DOOR_H; solid band above the lintel. */
function addRingWall({
  root, cx, cz, radius, y0, y1, doorCenter, wirePos, material, markSolid,
}) {
  const half = doorHalfAngle(radius);
  const doorA0 = doorCenter - half;
  const doorA1 = doorCenter + half;
  const lintel = y0 + DOOR_H;
  const thetaStart = doorA1;
  const thetaLength = Math.PI * 2 - (doorA1 - doorA0);

  // Lower band with door opening.
  root.add(makeTube(radius, y0, lintel, material, markSolid, SEG, thetaStart, thetaLength));
  // Upper band: full ring above the door.
  if (y1 > lintel + 0.02) {
    root.add(makeTube(radius, lintel, y1, material, markSolid, SEG));
  }

  const j0 = pointOn(cx, cz, radius, doorA0);
  const j1 = pointOn(cx, cz, radius, doorA1);
  pushLine(wirePos, j0.x, y0, j0.z, j0.x, lintel, j0.z);
  pushLine(wirePos, j1.x, y0, j1.z, j1.x, lintel, j1.z);
  wirePos.push(...circlePositions(cx, lintel, cz, radius, 12, doorA0, doorA1));
  wirePos.push(...circlePositions(cx, y1, cz, radius, SEG));
  wirePos.push(...circlePositions(cx, y0, cz, radius, SEG, doorA1, doorA0 + Math.PI * 2));
  for (let i = 0; i < 8; i += 1) {
    const a = thetaStart + (thetaLength * (i + 0.5)) / 8;
    const p = pointOn(cx, cz, radius, a);
    pushLine(wirePos, p.x, y0, p.z, p.x, y1, p.z);
  }
  return { doorA0, doorA1, j0, j1, half };
}

function addFeedWindow({ root, cx, cz, radius, y0, doorCenter, wirePos, material, markSolid }) {
  const half = FEED_WIN / 2;
  const ang = doorCenter;
  const mid = pointOn(cx, cz, radius, ang);
  const tangent = new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang));
  const normal = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
  const geo = new THREE.PlaneGeometry(FEED_WIN, FEED_WIN);
  const mesh = new THREE.Mesh(geo, material);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  mesh.position.set(mid.x, y0 + half, mid.z);
  markSolid(mesh);
  mesh.raycast = () => {};
  root.add(mesh);

  const c = [
    mid.x + tangent.x * -half,
    mid.z + tangent.z * -half,
    mid.x + tangent.x * half,
    mid.z + tangent.z * half,
  ];
  pushLine(wirePos, c[0], y0, c[1], c[2], y0, c[3]);
  pushLine(wirePos, c[0], y0 + FEED_WIN, c[1], c[2], y0 + FEED_WIN, c[3]);
  pushLine(wirePos, c[0], y0, c[1], c[0], y0 + FEED_WIN, c[1]);
  pushLine(wirePos, c[2], y0, c[3], c[2], y0 + FEED_WIN, c[3]);
}

function makeDoorStamp(text, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(42, 28, 18, 0.92)';
  ctx.fillRect(16, 16, 96, 96);
  ctx.strokeStyle = '#d4b483';
  ctx.lineWidth = 6;
  ctx.strokeRect(22, 22, 84, 84);
  ctx.fillStyle = '#f4e6c8';
  ctx.font = '700 72px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 68);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshLambertMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
}

/** European arched stone frame around an arc door. */
function addDoorArch({ root, cx, cz, radius, y0, doorCenter, material, markSolid }) {
  const half = doorHalfAngle(radius);
  const archH = DOOR_H + 0.35;
  const frameR0 = radius - 0.02;
  const frameR1 = radius + 0.04;
  // Side posts
  for (const side of [-1, 1]) {
    const a = doorCenter + side * half;
    const p = pointOn(cx, cz, radius, a);
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, archH, 0.14),
      material,
    );
    post.position.set(p.x, y0 + archH / 2, p.z);
    post.rotation.y = -a + Math.PI / 2;
    markSolid(post);
    post.raycast = () => {};
    root.add(post);
  }
  // Curved lintel band
  const lintel = makeTube(
    (frameR0 + frameR1) / 2,
    y0 + DOOR_H,
    y0 + archH,
    material,
    markSolid,
    16,
    doorCenter - half - 0.04,
    half * 2 + 0.08,
  );
  root.add(lintel);
}

/**
 * Chord door leaf on a ring. Closed = blocks opening; open swings inward ~95°.
 */
function makeRingDoor({
  cx, cz, radius, y0, doorCenter, floorNo, ring, material, markSolid,
}) {
  const half = doorHalfAngle(radius);
  const doorA0 = doorCenter - half;
  const doorA1 = doorCenter + half;
  const j0 = pointOn(cx, cz, radius, doorA0);
  const j1 = pointOn(cx, cz, radius, doorA1);
  const chord = Math.hypot(j1.x - j0.x, j1.z - j0.z);
  const mid = pointOn(cx, cz, radius, doorCenter);
  const inward = new THREE.Vector3(cx - mid.x, 0, cz - mid.z).normalize();
  const tangent = new THREE.Vector3(-Math.sin(doorCenter), 0, Math.cos(doorCenter));

  const pivot = new THREE.Group();
  pivot.position.set(j0.x, y0, j0.z);
  // Local +X along the closed leaf toward j1.
  const closedDir = new THREE.Vector3(j1.x - j0.x, 0, j1.z - j0.z).normalize();
  const basis = new THREE.Matrix4().makeBasis(
    closedDir,
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3().crossVectors(closedDir, new THREE.Vector3(0, 1, 0)).normalize(),
  );
  pivot.quaternion.setFromRotationMatrix(basis);

  const leaf = new THREE.Mesh(
    new THREE.BoxGeometry(chord, DOOR_H - 0.04, 0.06),
    material,
  );
  leaf.position.set(chord / 2, (DOOR_H - 0.04) / 2, 0);
  markSolid(leaf);
  pivot.add(leaf);

  // Invisible pick volume (slightly thicker).
  const pick = new THREE.Mesh(
    new THREE.BoxGeometry(chord, DOOR_H, 0.2),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  pick.position.copy(leaf.position);
  pivot.add(pick);

  // Open swings inward (toward tower center).
  const openSign = Math.sign(
    new THREE.Vector3().crossVectors(closedDir, inward).y || 1,
  );
  const openAngle = openSign * (Math.PI * 0.52);

  const record = {
    id: `tower-${ring}-${floorNo}`,
    floor: floorNo,
    ring,
    radius,
    doorCenter,
    halfAngle: half,
    open: false,
    openAngle,
    pivot,
    leaf,
    pick,
    y0,
    y1: y0 + DOOR_H,
  };
  leaf.userData.type = 'tower-door';
  leaf.userData.door = record;
  pick.userData.type = 'tower-door';
  pick.userData.door = record;
  // Keep a tiny inward bias so the closed leaf sits just inside the ring.
  pivot.position.addScaledVector(inward, 0.02);
  pivot.position.addScaledVector(tangent, 0);

  return record;
}

export function setTowerDoorOpen(door, open) {
  if (!door) return false;
  door.open = !!open;
  door.pivot.rotation.y = door.open ? door.openAngle : 0;
  return true;
}

/**
 * Spiral stair in the annulus between outer ring and tower shell.
 * Flat landing only at the outer door; both ends join the stair run.
 * Visual box steps; walk height snaps to each tread.
 */
function addSpiralStairs({
  root, cx, cz, wirePos, material, markSolid,
}) {
  const r0 = OUTER_RING_R + 0.04;
  const r1 = TOWER_RADIUS - 0.06;
  const rMid = (r0 + r1) / 2;
  const landHalf = landingHalfAngle();
  const treadDepth = r1 - r0;
  const stepRise = TOWER_FLOOR_H / STEPS_PER_FLOOR;

  for (let f = 0; f < TOWER_FLOORS; f += 1) {
    const y0 = TOWER_BASE_Y + f * TOWER_FLOOR_H;

    // Landing only at the south outer door sector.
    const landGeo = new THREE.RingGeometry(
      r0, r1, 20, 1, SOUTH - landHalf, landHalf * 2,
    );
    landGeo.rotateX(-Math.PI / 2);
    const landing = new THREE.Mesh(landGeo, material);
    landing.position.set(cx, y0 + 0.03, cz);
    markSolid(landing);
    landing.raycast = () => {};
    root.add(landing);
    wirePos.push(...circlePositions(cx, y0 + 0.03, cz, r0, 10, SOUTH - landHalf, SOUTH + landHalf));
    wirePos.push(...circlePositions(cx, y0 + 0.03, cz, r1, 10, SOUTH - landHalf, SOUTH + landHalf));
    // Radial edges of the landing (join seams).
    const east = pointOn(cx, cz, rMid, SOUTH + landHalf);
    const west = pointOn(cx, cz, rMid, SOUTH - landHalf);
    const eastIn = pointOn(cx, cz, r0, SOUTH + landHalf);
    const eastOut = pointOn(cx, cz, r1, SOUTH + landHalf);
    const westIn = pointOn(cx, cz, r0, SOUTH - landHalf);
    const westOut = pointOn(cx, cz, r1, SOUTH - landHalf);
    pushLine(wirePos, eastIn.x, y0 + 0.03, eastIn.z, eastOut.x, y0 + 0.03, eastOut.z);
    pushLine(wirePos, westIn.x, y0 + 0.03, westIn.z, westOut.x, y0 + 0.03, westOut.z);

    if (f === TOWER_FLOORS - 1) continue;

    // Ascend CCW from east landing edge up to west landing edge of next floor.
    const aStart = SOUTH + landHalf;
    const aEnd = SOUTH - landHalf + Math.PI * 2;
    const span = aEnd - aStart;
    for (let s = 0; s < STEPS_PER_FLOOR; s += 1) {
      const t0 = s / STEPS_PER_FLOOR;
      const t1 = (s + 1) / STEPS_PER_FLOOR;
      const a0 = aStart + span * t0;
      const a1 = aStart + span * t1;
      const aMid = (a0 + a1) / 2;
      const h = y0 + stepRise * (s + 1);
      // Flat tread plate
      const treadGeo = new THREE.RingGeometry(r0, r1, 4, 1, a0, a1 - a0);
      treadGeo.rotateX(-Math.PI / 2);
      const tread = new THREE.Mesh(treadGeo, material);
      tread.position.set(cx, h, cz);
      markSolid(tread);
      tread.raycast = () => {};
      root.add(tread);
      // Vertical riser under the outer edge of this tread
      const riserH = stepRise;
      const riser = new THREE.Mesh(
        new THREE.BoxGeometry(treadDepth * 0.92, riserH, 0.04),
        material,
      );
      const rim = pointOn(cx, cz, rMid, a0);
      riser.position.set(rim.x, h - riserH / 2, rim.z);
      riser.rotation.y = -a0;
      markSolid(riser);
      riser.raycast = () => {};
      root.add(riser);

      const p0 = pointOn(cx, cz, rMid, a0);
      const p1 = pointOn(cx, cz, rMid, a1);
      pushLine(wirePos, p0.x, h, p0.z, p1.x, h, p1.z);
      const inner = pointOn(cx, cz, r0, aMid);
      const outer = pointOn(cx, cz, r1, aMid);
      pushLine(wirePos, inner.x, h, inner.z, outer.x, h, outer.z);
    }
    // Explicit seam lines from landing corners into first/last tread
    pushLine(wirePos, east.x, y0 + 0.03, east.z, east.x, y0 + stepRise, east.z);
    const topWest = pointOn(cx, cz, rMid, aEnd);
    pushLine(
      wirePos,
      topWest.x, y0 + TOWER_FLOOR_H, topWest.z,
      west.x, y0 + TOWER_FLOOR_H + 0.03, west.z,
    );
  }
}

function doorGapOpen(doors, ring, floorNo, ang) {
  const door = doors.find((d) => d.ring === ring && d.floor === floorNo);
  if (!door || !door.open) return false;
  return Math.abs(normalizeAngle(ang - door.doorCenter)) <= door.halfAngle + 0.04;
}

function crossesRadius(rFrom, rTo, ringR, pad = BODY_PAD) {
  const lo = Math.min(rFrom, rTo);
  const hi = Math.max(rFrom, rTo);
  return lo < ringR + pad && hi > ringR - pad && Math.abs(rFrom - ringR) > 1e-6;
}

function towerFloorNoAt(y) {
  return Math.max(
    1,
    Math.min(TOWER_FLOORS, Math.floor((y - TOWER_BASE_Y + 0.35) / TOWER_FLOOR_H) + 1),
  );
}

/**
 * Horizontal slide inside the tower: outer shell, outer ring and inner ring
 * are solid except through open doors on the walker's floor.
 */
export function slideTower(x, z, dx, dz, doors = [], bodyR = BODY_PAD, walkY = TOWER_BASE_Y) {
  const cx = TOWER_CENTER_X;
  const cz = TOWER_CENTER_Z;
  const floorNo = towerFloorNoAt(walkY);
  const maxR = TOWER_RADIUS - bodyR - 0.04;
  const clampShell = (px, pz) => {
    const r = radiusOf(px, pz, cx, cz);
    if (r <= maxR || r < 1e-9) return { x: px, z: pz };
    return {
      x: cx + ((px - cx) / r) * maxR,
      z: cz + ((pz - cz) / r) * maxR,
    };
  };
  // Keep an already-outside body from staying beyond the shell.
  const start = clampShell(x, z);
  const tryMove = (px, pz, mx, mz) => {
    const nx = px + mx;
    const nz = pz + mz;
    const r0 = radiusOf(px, pz, cx, cz);
    const raw = clampShell(nx, nz);
    const r1 = radiusOf(raw.x, raw.z, cx, cz);
    const ang = angleOf(raw.x, raw.z, cx, cz);

    const rings = [
      { r: INNER_RING_R, ring: 'inner' },
      { r: OUTER_RING_R, ring: 'outer' },
    ];
    for (const { r, ring } of rings) {
      if (!crossesRadius(r0, r1, r, bodyR)) continue;
      if (doorGapOpen(doors, ring, floorNo, ang)) continue;
      // Snap just this side of the ring, keeping approach side.
      const side = r0 <= r ? -1 : 1;
      const keep = r + side * (bodyR + 0.02);
      const a = angleOf(px, pz, cx, cz);
      return {
        x: cx + Math.cos(a) * keep,
        z: cz + Math.sin(a) * keep,
        blocked: true,
      };
    }
    return { x: raw.x, z: raw.z, blocked: false };
  };

  const cur = tryMove(start.x, start.z, dx, dz);
  if (!cur.blocked) return cur;
  const xOnly = tryMove(start.x, start.z, dx, 0);
  if (!xOnly.blocked) return xOnly;
  const zOnly = tryMove(start.x, start.z, 0, dz);
  if (!zOnly.blocked) return zOnly;
  return { x: start.x, z: start.z, blocked: true };
}

/**
 * Walkable support height at (x,z). Floors fill the disk inside the outer ring;
 * the stair annulus only has the outer-door landing + stepped spiral.
 */
export function towerSupportY(x, z, preferY = 0) {
  const cx = TOWER_CENTER_X;
  const cz = TOWER_CENTER_Z;
  const r = radiusOf(x, z, cx, cz);
  const ang = angleOf(x, z, cx, cz);
  const landHalf = landingHalfAngle();
  const maxR = TOWER_RADIUS - 0.02;

  if (r > maxR) return null;

  // Inside / on the outer ring: storey slabs.
  if (r <= OUTER_RING_R + 0.02) {
    let best = null;
    for (let f = 0; f <= TOWER_FLOORS; f += 1) {
      const y = TOWER_BASE_Y + f * TOWER_FLOOR_H;
      if (y <= preferY + 0.55 && (best == null || y > best)) best = y;
    }
    return best;
  }

  // Annulus between outer ring and shell: landing or stair tread.
  // Prefer the band nearest preferY.
  let band = Math.floor((preferY - TOWER_BASE_Y) / TOWER_FLOOR_H);
  band = Math.max(0, Math.min(TOWER_FLOORS - 1, band));

  for (const f of [band, band - 1, band + 1]) {
    if (f < 0 || f >= TOWER_FLOORS) continue;
    const y0 = TOWER_BASE_Y + f * TOWER_FLOOR_H;
    const onLanding = Math.abs(normalizeAngle(ang - SOUTH)) <= landHalf + 0.02;
    if (onLanding && preferY <= y0 + 1.2 && preferY >= y0 - 0.6) {
      return y0;
    }
    if (f >= TOWER_FLOORS - 1) continue;
    if (onLanding) continue;

    const aStart = SOUTH + landHalf;
    const aEnd = SOUTH - landHalf + Math.PI * 2;
    const span = aEnd - aStart;
    let u = normalizeAngle(ang - aStart);
    if (u < 0) u += Math.PI * 2;
    if (u > span + 0.05) continue;
    u = Math.max(0, Math.min(span, u));
    const t = u / span;
    const step = Math.min(STEPS_PER_FLOOR - 1, Math.floor(t * STEPS_PER_FLOOR));
    const y = y0 + ((step + 1) / STEPS_PER_FLOOR) * TOWER_FLOOR_H;
    if (preferY <= y + 1.4 && preferY >= y0 - 0.4) return y;
  }

  // Fallback: nearest landing underfoot.
  let best = null;
  for (let f = 0; f < TOWER_FLOORS; f += 1) {
    const y0 = TOWER_BASE_Y + f * TOWER_FLOOR_H;
    if (Math.abs(normalizeAngle(ang - SOUTH)) <= landHalf + 0.02) {
      if (y0 <= preferY + 0.8 && (best == null || y0 > best)) best = y0;
    }
  }
  return best;
}

export function dropTowardTower(x, z, y, dt, gravity = 12) {
  const support = towerSupportY(x, z, y);
  const fall = y - gravity * dt;
  if (support == null) return Math.max(TOWER_BASE_Y - 5, fall);
  if (y <= support + 0.06) return support;
  return Math.max(support, fall);
}

/**
 * Deep well + nine-storey cylindrical tower west of the main building.
 * Wire edges for outline mode; solid European surfaces for 真实模式.
 */
export function createTowerComplex({
  solidLineMat,
  dashLineMat,
  wallMat,
  floorMat,
  wellMat,
  ringMat,
  stairMat,
  doorMat,
  trimMat,
  markWire,
  markSolid,
}) {
  const root = new THREE.Group();
  root.name = 'tower-complex';

  const cx = TOWER_CENTER_X;
  const cz = TOWER_CENTER_Z;
  const ringMaterial = ringMat || wallMat;
  const stepMaterial = stairMat || floorMat;
  const leafMaterial = doorMat || ringMaterial;
  const bandMaterial = trimMat || wallMat;
  const doors = [];

  // --- Wireframe: well rim, shaft rings, bottom, verticals ---
  const wellWire = [];
  wellWire.push(...circlePositions(cx, 0, cz, WELL_RADIUS));
  wellWire.push(...circlePositions(cx, TOWER_BASE_Y, cz, WELL_RADIUS));
  for (let k = 1; k < 5; k += 1) {
    const y = TOWER_BASE_Y + (WELL_DEPTH * k) / 5;
    wellWire.push(...circlePositions(cx, y, cz, WELL_RADIUS));
  }
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const x = cx + Math.cos(a) * WELL_RADIUS;
    const z = cz + Math.sin(a) * WELL_RADIUS;
    pushLine(wellWire, x, 0, z, x, TOWER_BASE_Y, z);
  }
  const wellSolidLine = makeLine(wellWire, solidLineMat, markWire);
  const wellDashLine = makeLine(wellWire, dashLineMat, markWire);
  if (wellSolidLine) root.add(wellSolidLine);
  if (wellDashLine) root.add(wellDashLine);

  // --- Solids: well shaft + bottom ---
  root.add(makeTube(WELL_RADIUS, TOWER_BASE_Y, 0, wellMat, markSolid));
  root.add(makeDisk(WELL_RADIUS, TOWER_BASE_Y + 0.02, wellMat, markSolid));

  const collarGeo = new THREE.RingGeometry(WELL_RADIUS - 0.05, WELL_RADIUS + 0.8, SEG);
  collarGeo.rotateX(-Math.PI / 2);
  const collar = new THREE.Mesh(collarGeo, wellMat);
  collar.position.set(cx, 0.02, cz);
  markSolid(collar);
  collar.raycast = () => {};
  root.add(collar);

  // --- Tower outer shell (European stone cylinder) ---
  const towerWire = [];
  for (let f = 0; f <= TOWER_FLOORS; f += 1) {
    const y = TOWER_BASE_Y + f * TOWER_FLOOR_H;
    towerWire.push(...circlePositions(cx, y, cz, TOWER_RADIUS));
  }
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const p = pointOn(cx, cz, TOWER_RADIUS, a);
    pushLine(towerWire, p.x, TOWER_BASE_Y, p.z, p.x, TOWER_TOP_Y, p.z);
  }
  root.add(makeTube(TOWER_RADIUS, TOWER_BASE_Y, TOWER_TOP_Y, wallMat, markSolid));

  // String courses / cornice bands every floor (欧式腰线).
  for (let f = 0; f <= TOWER_FLOORS; f += 1) {
    const y = TOWER_BASE_Y + f * TOWER_FLOOR_H;
    const band = makeTube(TOWER_RADIUS + 0.06, y - 0.08, y + 0.12, bandMaterial, markSolid, SEG);
    root.add(band);
  }
  // Roof cornice disk (no full interior floor in the stair annulus).
  root.add(makeDisk(TOWER_RADIUS + 0.1, TOWER_TOP_Y + 0.05, bandMaterial, markSolid));

  // Floors only inside the outer ring — stair annulus has landing only.
  for (let f = 0; f <= TOWER_FLOORS; f += 1) {
    const y = TOWER_BASE_Y + f * TOWER_FLOOR_H;
    root.add(makeDisk(OUTER_RING_R - 0.02, y + (f === 0 ? 0.03 : 0.02), floorMat, markSolid));
  }

  // --- Per-floor inner / outer rings, doors, feed window, labels ---
  const ringWire = [];
  const labelSpecs = [];
  for (let f = 0; f < TOWER_FLOORS; f += 1) {
    const y0 = TOWER_BASE_Y + f * TOWER_FLOOR_H;
    const y1 = y0 + TOWER_FLOOR_H;
    const floorNo = f + 1;

    addRingWall({
      root, cx, cz,
      radius: INNER_RING_R,
      y0, y1,
      doorCenter: NORTH,
      wirePos: ringWire,
      material: ringMaterial,
      markSolid,
    });
    addFeedWindow({
      root, cx, cz,
      radius: INNER_RING_R,
      y0,
      doorCenter: NORTH,
      wirePos: ringWire,
      material: ringMaterial,
      markSolid,
    });
    addDoorArch({
      root, cx, cz,
      radius: INNER_RING_R,
      y0,
      doorCenter: NORTH,
      material: bandMaterial,
      markSolid,
    });

    const innerDoor = makeRingDoor({
      cx, cz,
      radius: INNER_RING_R,
      y0,
      doorCenter: NORTH,
      floorNo,
      ring: 'inner',
      material: leafMaterial,
      markSolid,
    });
    root.add(innerDoor.pivot);
    doors.push(innerDoor);

    addRingWall({
      root, cx, cz,
      radius: OUTER_RING_R,
      y0, y1,
      doorCenter: SOUTH,
      wirePos: ringWire,
      material: ringMaterial,
      markSolid,
    });
    addDoorArch({
      root, cx, cz,
      radius: OUTER_RING_R,
      y0,
      doorCenter: SOUTH,
      material: bandMaterial,
      markSolid,
    });

    const outerDoor = makeRingDoor({
      cx, cz,
      radius: OUTER_RING_R,
      y0,
      doorCenter: SOUTH,
      floorNo,
      ring: 'outer',
      material: leafMaterial,
      markSolid,
    });
    root.add(outerDoor.pivot);
    doors.push(outerDoor);

    const doorMid = pointOn(cx, cz, OUTER_RING_R, SOUTH);
    const stamp = makeDoorStamp(String(floorNo), 0.55, 0.55);
    stamp.position.set(doorMid.x, y0 + DOOR_H * 0.62, doorMid.z);
    stamp.lookAt(doorMid.x, y0 + DOOR_H * 0.62, doorMid.z - 1);
    markSolid(stamp);
    stamp.raycast = () => {};
    root.add(stamp);

    labelSpecs.push({
      text: String(floorNo),
      floor: floorNo,
      position: new THREE.Vector3(doorMid.x, y0 + DOOR_H * 0.62, doorMid.z - 0.05),
    });
  }

  const stairWire = [];
  addSpiralStairs({
    root, cx, cz,
    wirePos: stairWire,
    material: stepMaterial,
    markSolid,
  });

  const towerSolidLine = makeLine(towerWire, solidLineMat, markWire);
  const towerDashLine = makeLine(towerWire, dashLineMat, markWire);
  if (towerSolidLine) root.add(towerSolidLine);
  if (towerDashLine) root.add(towerDashLine);

  const ringSolidLine = makeLine(ringWire, solidLineMat, markWire);
  const ringDashLine = makeLine(ringWire, dashLineMat, markWire);
  if (ringSolidLine) root.add(ringSolidLine);
  if (ringDashLine) root.add(ringDashLine);

  const stairSolidLine = makeLine(stairWire, solidLineMat, markWire);
  const stairDashLine = makeLine(stairWire, dashLineMat, markWire);
  if (stairSolidLine) root.add(stairSolidLine);
  if (stairDashLine) root.add(stairDashLine);

  return {
    root,
    labelSpecs,
    doors,
    center: { x: cx, z: cz },
    well: { depth: WELL_DEPTH, radius: WELL_RADIUS },
    tower: {
      floors: TOWER_FLOORS,
      floorH: TOWER_FLOOR_H,
      height: TOWER_HEIGHT,
      radius: TOWER_RADIUS,
      baseY: TOWER_BASE_Y,
      topY: TOWER_TOP_Y,
      innerRingR: INNER_RING_R,
      outerRingR: OUTER_RING_R,
    },
  };
}
