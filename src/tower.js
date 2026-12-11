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

/**
 * Three.js CylinderGeometry uses x=sinθ, z=cosθ (θ=0 at +Z).
 * Plan angles in this file use x=cos a, z=sin a (a=0 at +X).
 */
export function toCylinderTheta(planAngle) {
  return Math.PI / 2 - planAngle;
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

/** True inside the tower cylinder (plan + elevation), where radiation does not apply. */
export function pointInTower(x, z, y = TOWER_BASE_Y + 1) {
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(y)) return false;
  if (y < TOWER_BASE_Y - 2 || y > TOWER_TOP_Y + 5) return false;
  return radiusOf(x, z) <= TOWER_RADIUS + 0.35;
}

/** Strictly inside the outer stone shell (no exterior pad). Used for locomotion. */
export function pointInsideTowerShell(x, z, y = TOWER_BASE_Y + 1) {
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(y)) return false;
  if (y < TOWER_BASE_Y - 2 || y > TOWER_TOP_Y + 5) return false;
  return radiusOf(x, z) < TOWER_RADIUS - 0.02;
}

/**
 * Impassable outer shell from the outside: push the body out to
 * TOWER_RADIUS + body clearance. West-gate entry is teleport-only.
 */
export function clampOutsideTowerShell(x, z, bodyR = BODY_PAD) {
  const minR = TOWER_RADIUS + bodyR + 0.05;
  const dx = x - TOWER_CENTER_X;
  const dz = z - TOWER_CENTER_Z;
  const r = Math.hypot(dx, dz);
  if (r >= minR) return { x, z };
  if (r < 1e-9) return { x: TOWER_CENTER_X + minR, z: TOWER_CENTER_Z };
  return {
    x: TOWER_CENTER_X + (dx / r) * minR,
    z: TOWER_CENTER_Z + (dz / r) * minR,
  };
}

/** Standing on / just above the roof terrace deck. */
export function isOnRoofDeck(y) {
  return Number.isFinite(y) && y >= TOWER_TOP_Y - 0.35;
}

/** Spawn on the roof terrace near the south hatch (free roam). */
export function roofTerracePoint() {
  const { rMid } = towerAnnulusRadii();
  // Slightly inward from the hatch leaf so the feet sit on the solid deck.
  const p = pointOn(TOWER_CENTER_X, TOWER_CENTER_Z, Math.max(INNER_RING_R + 0.4, rMid - 0.6), SOUTH);
  return { x: p.x, y: TOWER_TOP_Y, z: p.z, yaw: 0 };
}

/** Corridor stand under the closed roof hatch (floor-9 → roof ramp). */
export function hatchCorridorPoint() {
  const { rMid } = towerAnnulusRadii();
  const { aStart, span } = stairAngleSpan();
  const t = 0.82;
  const ang = aStart + span * t;
  const p = pointOn(TOWER_CENTER_X, TOWER_CENTER_Z, rMid, ang);
  const y9 = TOWER_BASE_Y + (TOWER_FLOORS - 1) * TOWER_FLOOR_H;
  return {
    x: p.x,
    y: y9 + t * (TOWER_TOP_Y - y9),
    z: p.z,
    ang,
    yaw: stairYawAt(ang, true),
  };
}

/**
 * Near the roof hatch for keyboard / proximity interact.
 * - Closed: under the ceiling on the floor-9→roof ramp tip.
 * - Open / roof: on the terrace near the south hatch leaf / arrival.
 */
export function nearTowerRoofHatch(x, z, y, hatchOpen = false) {
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(y)) return false;
  if (isOnRoofDeck(y)) {
    const { rMid } = towerAnnulusRadii();
    const r = radiusOf(x, z);
    if (r > TOWER_RADIUS + 0.4) return false;
    // Hatch is the south deck opening; arrival spawn sits slightly inward of it.
    const hatchXZ = {
      x: TOWER_CENTER_X + Math.cos(SOUTH) * rMid,
      z: TOWER_CENTER_Z + Math.sin(SOUTH) * rMid,
    };
    const arrive = roofTerracePoint();
    const ang = Math.abs(normalizeAngle(angleOf(x, z) - SOUTH));
    return ang <= landingHalfAngle() + 0.45
      || Math.hypot(x - hatchXZ.x, z - hatchXZ.z) <= 2.8
      || Math.hypot(x - arrive.x, z - arrive.z) <= 2.2;
  }
  const y9 = TOWER_BASE_Y + (TOWER_FLOORS - 1) * TOWER_FLOOR_H;
  if (y < y9 + 0.35 * (TOWER_TOP_Y - y9) - 0.2) return false;
  const state = towerStairState(x, z, y, hatchOpen);
  if (!(state.onStairs || state.inAnnulus) || state.onLanding) return false;
  const t = rampParam(state.ang);
  if (t == null) return false;
  return t >= 0.72;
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
  // Convert plan angles → CylinderGeometry θ so the cutout sits on the real door.
  const cStart = toCylinderTheta(doorA0);
  const cLength = Math.PI * 2 - half * 2;

  // Lower band with door opening.
  root.add(makeTube(radius, y0, lintel, material, markSolid, SEG, cStart, cLength));
  // Upper band: full ring, UV seam aligned to the door center.
  if (y1 > lintel + 0.02) {
    root.add(makeTube(
      radius, lintel, y1, material, markSolid, SEG,
      toCylinderTheta(doorCenter), Math.PI * 2,
    ));
  }

  const j0 = pointOn(cx, cz, radius, doorA0);
  const j1 = pointOn(cx, cz, radius, doorA1);
  pushLine(wirePos, j0.x, y0, j0.z, j0.x, lintel, j0.z);
  pushLine(wirePos, j1.x, y0, j1.z, j1.x, lintel, j1.z);
  wirePos.push(...circlePositions(cx, lintel, cz, radius, 12, doorA0, doorA1));
  wirePos.push(...circlePositions(cx, y1, cz, radius, SEG));
  wirePos.push(...circlePositions(cx, y0, cz, radius, SEG, doorA1, doorA0 + Math.PI * 2));
  for (let i = 0; i < 8; i += 1) {
    const a = doorA1 + (cLength * (i + 0.5)) / 8;
    const p = pointOn(cx, cz, radius, a);
    pushLine(wirePos, p.x, y0, p.z, p.x, y1, p.z);
  }
  return { doorA0, doorA1, j0, j1, half };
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

/** Floor-branded storey number (烙印) for an outer-door landing. */
function makeLandingBrand(text, size) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  // Scorched disk — looks stamped into the platform.
  const g = ctx.createRadialGradient(128, 128, 24, 128, 128, 118);
  g.addColorStop(0, 'rgba(28, 16, 10, 0.95)');
  g.addColorStop(0.55, 'rgba(48, 30, 18, 0.88)');
  g.addColorStop(1, 'rgba(48, 30, 18, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(180, 140, 90, 0.55)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 128, 96, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#e8d2a8';
  ctx.font = '800 140px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 138);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshLambertMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
}

/** Visual diameter of the scorched floor-number brand on each landing. */
export function landingBrandSize() {
  const { r0, r1 } = towerAnnulusRadii();
  return Math.min(0.72, (r1 - r0) * 0.85);
}

/** Radius of the floor-label circle (stand here to use the outer door). */
export function landingBrandRadius() {
  return landingBrandSize() * 0.5;
}

/** World pose of the floor brand at a given storey (1..9). */
export function landingBrandPoint(floorNo) {
  const spot = landingCenterPoint(floorNo);
  return {
    x: spot.x,
    y: spot.y + 0.045,
    z: spot.z,
    floor: spot.floor,
  };
}

/** True when standing inside the scorched floor-number circle on that landing. */
export function pointInLandingBrand(x, z, floorNo) {
  const p = landingBrandPoint(floorNo);
  const r = landingBrandRadius();
  return Math.hypot(x - p.x, z - p.z) <= r + 0.04;
}

/** Stand point at the middle of an outer-door platform (feet on the deck). */
export function landingCenterPoint(floorNo) {
  const { rMid } = towerAnnulusRadii();
  const mid = pointOn(TOWER_CENTER_X, TOWER_CENTER_Z, rMid, SOUTH);
  const f = Math.max(1, Math.min(TOWER_FLOORS, Math.floor(floorNo) || 1));
  return {
    x: mid.x,
    y: TOWER_BASE_Y + (f - 1) * TOWER_FLOOR_H,
    z: mid.z,
    floor: f,
    yawUp: stairYawAt(SOUTH, true),
    yawDown: stairYawAt(SOUTH, false),
  };
}

/** Just inside the outer ring at the south door (floor disk side). */
export function outerDoorInsidePoint(floorNo) {
  const f = Math.max(1, Math.min(TOWER_FLOORS, Math.floor(floorNo) || 1));
  const p = pointOn(TOWER_CENTER_X, TOWER_CENTER_Z, OUTER_RING_R - 0.45, SOUTH);
  return {
    x: p.x,
    y: TOWER_BASE_Y + (f - 1) * TOWER_FLOOR_H,
    z: p.z,
    floor: f,
    yaw: Math.PI, // face south toward the outer door
  };
}

/**
 * Walk along the outer-door platform tangent while staying on the landing pad.
 * `facingUp` = current body facing; `forward` = Up (true) / Down (false).
 * Hitting the stair-edge sets leaveUp/leaveDown — caller may then start a stair run
 * only when travel matches facing (no walking onto stairs backwards).
 */
export function stepOnLanding(x, z, y, facingUp, forward, distance) {
  const { rMid } = towerAnnulusRadii();
  const { landHalf } = stairAngleSpan();
  const travelUp = forward ? !!facingUp : !facingUp;
  const dAng = (distance / Math.max(0.2, rMid)) * (travelUp ? 1 : -1);
  let ang = angleOf(x, z);
  // Prefer the south landing sector even if the feet are slightly off-angle.
  if (!isLandingAngle(ang)) ang = SOUTH;
  ang += dAng;
  let rel = normalizeAngle(ang - SOUTH);
  let leaveUp = false;
  let leaveDown = false;
  if (rel > landHalf) {
    leaveUp = true;
    rel = landHalf;
    ang = SOUTH + landHalf;
  } else if (rel < -landHalf) {
    leaveDown = true;
    rel = -landHalf;
    ang = SOUTH - landHalf;
  }
  const p = pointOn(TOWER_CENTER_X, TOWER_CENTER_Z, rMid, ang);
  return {
    x: p.x,
    z: p.z,
    y,
    ang,
    travelUp,
    leaveUp,
    leaveDown,
    atEdge: leaveUp || leaveDown,
  };
}

/**
 * Zero-thickness arched frame flush with the ring (same radius as the door).
 * Side jambs + lintel are flat arc strips — no radial depth.
 */
function addDoorArch({ root, cx, cz, radius, y0, doorCenter, material, markSolid }) {
  const half = doorHalfAngle(radius);
  const archH = DOOR_H + 0.35;
  const jambW = 0.08; // visual width along the arc; thickness = 0
  const jambA = (jambW / radius);
  const doorA0 = doorCenter - half;
  const doorA1 = doorCenter + half;
  const mat = material.clone();
  mat.side = THREE.DoubleSide;

  const mkStrip = (a0, a1, ya, yb, segs = 6) => {
    const positions = [];
    const uvs = [];
    const indices = [];
    pushArcStrip(positions, uvs, indices, radius, a0, a1, ya, yb, segs);
    // Arc strip is built about origin — shift onto the tower center.
    for (let i = 0; i < positions.length; i += 3) {
      positions[i] += cx;
      positions[i + 2] += cz;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    markSolid(mesh);
    mesh.raycast = () => {};
    root.add(mesh);
  };

  // Jambs sit just outside the leaf edges; lintel caps the arch above the opening.
  mkStrip(doorA0 - jambA, doorA0, y0, y0 + archH, 3);
  mkStrip(doorA1, doorA1 + jambA, y0, y0 + archH, 3);
  mkStrip(doorA0 - jambA, doorA1 + jambA, y0 + DOOR_H, y0 + archH, 10);
}

/** Append a cylindrical surface strip (about origin) into mesh buffers. */
function pushArcStrip(positions, uvs, indices, radius, a0, a1, y0, y1, aSegs = 8) {
  let vert = positions.length / 3;
  const span = a1 - a0;
  if (span < 1e-6 || y1 - y0 < 1e-6) return;
  for (let i = 0; i < aSegs; i += 1) {
    const t0 = i / aSegs;
    const t1 = (i + 1) / aSegs;
    const ang0 = a0 + span * t0;
    const ang1 = a0 + span * t1;
    const p0 = pointOn(0, 0, radius, ang0);
    const p1 = pointOn(0, 0, radius, ang1);
    positions.push(
      p0.x, y0, p0.z,
      p1.x, y0, p1.z,
      p1.x, y1, p1.z,
      p0.x, y1, p0.z,
    );
    uvs.push(t0, 0, t1, 0, t1, 1, t0, 1);
    indices.push(vert, vert + 1, vert + 2, vert, vert + 2, vert + 3);
    vert += 4;
  }
}

/**
 * Zero-thickness arc door flush with the ring. Optional feed cut (inner door only)
 * is an exact 30×30 cm opening at the bottom center, built into the same leaf.
 */
function makeArcDoorGeometry(radius, y0, doorA0, doorA1, feedCut) {
  const positions = [];
  const uvs = [];
  const indices = [];
  // Arc length FEED_WIN on the ring → half-angle so the hole is truly 30 cm wide.
  const feedHalfA = feedCut ? (FEED_WIN / 2) / radius : 0;
  const feedMid = (doorA0 + doorA1) / 2;
  const feedA0 = feedMid - feedHalfA;
  const feedA1 = feedMid + feedHalfA;
  const feedY1 = y0 + FEED_WIN;
  const yTop = y0 + DOOR_H;

  if (!feedCut) {
    pushArcStrip(positions, uvs, indices, radius, doorA0, doorA1, y0, yTop, 14);
  } else {
    // Left / right full-height jambs + top panel above the feed opening.
    pushArcStrip(positions, uvs, indices, radius, doorA0, feedA0, y0, yTop, 6);
    pushArcStrip(positions, uvs, indices, radius, feedA1, doorA1, y0, yTop, 6);
    pushArcStrip(positions, uvs, indices, radius, feedA0, feedA1, feedY1, yTop, 6);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return { geo, feedA0, feedA1, feedY1, feedMid };
}

/**
 * Arc door leaf (零厚度). Closed = flush with the ring; open swings inward.
 */
function makeRingDoor({
  cx, cz, radius, y0, doorCenter, floorNo, ring, material, markSolid, withFeed = false,
}) {
  const half = doorHalfAngle(radius);
  const doorA0 = doorCenter - half;
  const doorA1 = doorCenter + half;
  const j0 = pointOn(cx, cz, radius, doorA0);
  const j1 = pointOn(cx, cz, radius, doorA1);
  const mid = pointOn(cx, cz, radius, doorCenter);
  const inward = new THREE.Vector3(cx - mid.x, 0, cz - mid.z).normalize();

  const pivot = new THREE.Group();
  pivot.position.set(j0.x, 0, j0.z);

  const { geo } = makeArcDoorGeometry(
    radius, y0, doorA0, doorA1, withFeed,
  );
  // Shift geometry so hinge jamb (j0) is at local origin.
  const toLocal = (wx, wy, wz) => new THREE.Vector3(wx - j0.x, wy, wz - j0.z);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    pos.setXYZ(
      i,
      pos.getX(i) + cx - j0.x,
      pos.getY(i),
      pos.getZ(i) + cz - j0.z,
    );
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();

  const leafMat = material.clone();
  leafMat.side = THREE.DoubleSide;
  const leaf = new THREE.Mesh(geo, leafMat);
  markSolid(leaf);
  // Zero-thickness leaves cast ugly strip shadows across the feed cut.
  leaf.castShadow = false;
  pivot.add(leaf);

  const radial = new THREE.Vector3(mid.x - cx, 0, mid.z - cz).normalize();
  // Outer doors keep floor stamps. Inner feed doors skip them — the dark brown
  // plates sat right above the 送饭口 and read as a stray brown strip.
  if (!withFeed) {
    const stampW = 0.42;
    const midLocal = toLocal(mid.x, y0 + DOOR_H * 0.62, mid.z);
    const stampIn = makeDoorStamp(String(floorNo), stampW, stampW);
    stampIn.position.copy(midLocal).addScaledVector(radial, -0.01);
    stampIn.lookAt(
      stampIn.position.x - radial.x,
      stampIn.position.y,
      stampIn.position.z - radial.z,
    );
    markSolid(stampIn);
    stampIn.raycast = () => {};
    pivot.add(stampIn);
    const stampOut = makeDoorStamp(String(floorNo), stampW, stampW);
    stampOut.position.copy(midLocal).addScaledVector(radial, 0.01);
    stampOut.lookAt(
      stampOut.position.x + radial.x,
      stampOut.position.y,
      stampOut.position.z + radial.z,
    );
    markSolid(stampOut);
    stampOut.raycast = () => {};
    pivot.add(stampOut);
  }

  // Invisible pick volume(s) along the chord — never fill the feed opening.
  const chord = Math.hypot(j1.x - j0.x, j1.z - j0.z);
  const closedDir = new THREE.Vector3(j1.x - j0.x, 0, j1.z - j0.z).normalize();
  const pickMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  const mkPickBox = (width, height, localCenterY) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.18), pickMat);
    mesh.position.set(
      (j1.x + j0.x) / 2 - j0.x,
      localCenterY,
      (j1.z + j0.z) / 2 - j0.z,
    );
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), closedDir);
    return mesh;
  };
  let pick;
  if (withFeed) {
    // Left / right / top leave the feed hole visually open, but a thin full-chord
    // catcher still owns clicks so rays cannot pass through to a door behind
    // (prep-in pad align often parks an outer-door image just behind the inner leaf).
    const feedW = FEED_WIN;
    const sideW = Math.max(0.08, (chord - feedW) / 2);
    const pickGroup = new THREE.Group();
    const left = mkPickBox(sideW, DOOR_H, y0 + DOOR_H / 2);
    left.position.addScaledVector(closedDir, -(feedW / 2 + sideW / 2));
    const right = mkPickBox(sideW, DOOR_H, y0 + DOOR_H / 2);
    right.position.addScaledVector(closedDir, feedW / 2 + sideW / 2);
    const topH = Math.max(0.1, DOOR_H - FEED_WIN);
    const top = mkPickBox(chord, topH, y0 + FEED_WIN + topH / 2);
    // Slightly toward the tower center so a player inside hits this before anything
    // parked just outside the leaf (pad-aligned outer-door image).
    const catcher = mkPickBox(chord, DOOR_H, y0 + DOOR_H / 2);
    catcher.position.addScaledVector(inward, 0.05);
    catcher.userData.feedClickCatcher = true;
    pickGroup.add(left, right, top, catcher);
    pick = pickGroup;
    pivot.add(pickGroup);
  } else {
    pick = mkPickBox(chord, DOOR_H, y0 + DOOR_H / 2);
    pivot.add(pick);
  }

  const openSign = Math.sign(
    new THREE.Vector3().crossVectors(closedDir, inward).y || 1,
  );
  const openAngle = openSign * (Math.PI * 0.55);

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
    withFeed: !!withFeed,
    y0,
    y1: y0 + DOOR_H,
  };
  leaf.userData.type = 'tower-door';
  leaf.userData.door = record;
  const tagPick = (obj) => {
    obj.userData.type = 'tower-door';
    obj.userData.door = record;
  };
  if (pick.isGroup) pick.children.forEach(tagPick);
  else tagPick(pick);
  return record;
}

export function setTowerDoorOpen(door, open) {
  if (!door) return false;
  door.open = !!open;
  if (door.isHatch) door.pivot.rotation.x = door.open ? door.openAngle : 0;
  else door.pivot.rotation.y = door.open ? door.openAngle : 0;
  return true;
}

/** Upward-opening roof hatch on the south annulus of the tower top. */
function makeRoofHatch({ cx, cz, y, material, markSolid }) {
  const half = landingHalfAngle() + 0.1;
  const { r0, r1 } = towerAnnulusRadii();
  const depth = r1 - r0;
  const chord = Math.max(1.1, 2 * ((r0 + r1) / 2) * Math.sin(half));
  const hinge = pointOn(cx, cz, r0, SOUTH);
  const pivot = new THREE.Group();
  pivot.position.set(hinge.x, y + 0.06, hinge.z);
  const tangent = new THREE.Vector3(-Math.sin(SOUTH), 0, Math.cos(SOUTH));
  const radial = new THREE.Vector3(Math.cos(SOUTH), 0, Math.sin(SOUTH));
  const basis = new THREE.Matrix4().makeBasis(
    tangent,
    new THREE.Vector3(0, 1, 0),
    radial,
  );
  pivot.quaternion.setFromRotationMatrix(basis);

  const leaf = new THREE.Mesh(
    new THREE.BoxGeometry(chord, 0.07, depth),
    material,
  );
  leaf.position.set(0, 0, depth / 2);
  markSolid(leaf);
  pivot.add(leaf);

  const stamp = makeDoorStamp('天', Math.min(0.45, chord * 0.4), Math.min(0.45, chord * 0.4));
  stamp.position.set(0, 0.045, depth / 2);
  stamp.rotation.x = -Math.PI / 2;
  markSolid(stamp);
  stamp.raycast = () => {};
  pivot.add(stamp);

  // Group: flat leaf pick + tall under-ceiling pick so stair players can aim up.
  const pick = new THREE.Group();
  const topPick = new THREE.Mesh(
    new THREE.BoxGeometry(chord, 0.25, depth),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  topPick.position.copy(leaf.position);
  const underPick = new THREE.Mesh(
    new THREE.BoxGeometry(chord * 1.05, 2.6, depth * 1.05),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  underPick.position.set(0, -1.2, depth / 2);
  pick.add(topPick, underPick);
  pivot.add(pick);

  const record = {
    id: 'tower-roof-hatch',
    floor: 9,
    ring: 'roof',
    isHatch: true,
    open: false,
    openAngle: -Math.PI * 0.58,
    pivot,
    leaf,
    pick,
    y0: y,
    y1: y + 0.2,
  };
  leaf.userData.type = 'tower-door';
  leaf.userData.door = record;
  topPick.userData.type = 'tower-door';
  topPick.userData.door = record;
  underPick.userData.type = 'tower-door';
  underPick.userData.door = record;
  return record;
}

export function stairAngleSpan() {
  const landHalf = landingHalfAngle();
  const aStart = SOUTH + landHalf;
  const aEnd = SOUTH - landHalf + Math.PI * 2;
  return { landHalf, aStart, aEnd, span: aEnd - aStart };
}

/** Extra plan-angle pad counted as still "on the landing" (must stay < stairExitPad). */
export const LANDING_ANGLE_SLOP = 0.03;
/** How far past aStart/aEnd a leave-from-landing step places the feet (must clear slop). */
export const STAIR_EXIT_PAD = 0.1;

export function isLandingAngle(ang) {
  return Math.abs(normalizeAngle(ang - SOUTH)) <= landingHalfAngle() + LANDING_ANGLE_SLOP;
}

/** 0..1 along the ascending helix, or null when standing in the landing sector. */
export function rampParam(ang) {
  const { aStart, span } = stairAngleSpan();
  let u = normalizeAngle(ang - aStart);
  if (u < 0) u += Math.PI * 2;
  if (u > span + 1e-4) return null;
  return Math.max(0, Math.min(1, u / span));
}

/**
 * Body yaw while on the stair annulus: tangent to the outer wall, facing travel.
 * Up = CCW along the cylinder; down reverses that tangent.
 * Matches lookLocal: forward = (-sin yaw, cos yaw).
 * Recompute from the live plan angle every frame so facing rotates around the helix
 * instead of staying fixed in world space.
 */
export function stairYawAt(ang, ascending) {
  const tx = ascending ? -Math.sin(ang) : Math.sin(ang);
  const tz = ascending ? Math.cos(ang) : -Math.cos(ang);
  return Math.atan2(-tx, tz);
}

/** Outer-ring tangent yaw at a world XZ point on the stair corridor. */
export function stairYawAtPoint(x, z, ascending) {
  return stairYawAt(angleOf(x, z), ascending);
}

/** Yaw from a horizontal step so the doll always faces the way it moves. */
export function yawFromStep(dx, dz, fallbackYaw = 0) {
  if (dx * dx + dz * dz < 1e-10) return fallbackYaw;
  return Math.atan2(-dx, dz);
}

/** Shortest-path step toward a target yaw (for continuous helix fine-tuning). */
export function approachYaw(current, target, maxStep) {
  let d = normalizeAngle(target - current);
  const lim = Math.max(0, maxStep);
  if (d > lim) d = lim;
  if (d < -lim) d = -lim;
  return current + d;
}

export function towerAnnulusRadii() {
  return { r0: OUTER_RING_R + 0.04, r1: TOWER_RADIUS - 0.06, rMid: (OUTER_RING_R + TOWER_RADIUS) / 2 };
}

/**
 * Build an annulus sector with our plan-angle convention (avoids RingGeometry Z flip).
 */
function makeAnnulusSectorMesh(cx, cz, r0, r1, a0, a1, y, material, markSolid, segs = 18) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const a = a0 + (a1 - a0) * t;
    const inner = pointOn(cx, cz, r0, a);
    const outer = pointOn(cx, cz, r1, a);
    positions.push(inner.x, y, inner.z, outer.x, y, outer.z);
    uvs.push(0, t * STEPS_PER_FLOOR * 0.25, 1, t * STEPS_PER_FLOOR * 0.25);
    if (i < segs) {
      const i0 = i * 2;
      indices.push(i0, i0 + 1, i0 + 3, i0, i0 + 3, i0 + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  markSolid(mesh);
  mesh.raycast = () => {};
  return mesh;
}

function makeHelixRampMesh(cx, cz, r0, r1, y0, y1, material, markSolid, wirePos, segs = 48) {
  const { aStart, aEnd, span } = stairAngleSpan();
  const rMid = (r0 + r1) / 2;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const a = aStart + span * t;
    const h = y0 + (y1 - y0) * t + 0.03;
    const inner = pointOn(cx, cz, r0, a);
    const outer = pointOn(cx, cz, r1, a);
    positions.push(inner.x, h, inner.z, outer.x, h, outer.z);
    const v = t * STEPS_PER_FLOOR;
    uvs.push(0, v, 1, v);
    if (i < segs) {
      const a0 = i * 2;
      indices.push(a0, a0 + 1, a0 + 3, a0, a0 + 3, a0 + 2);
    }
    if (i > 0 && wirePos) {
      const prevT = (i - 1) / segs;
      const prevA = aStart + span * prevT;
      const prevH = y0 + (y1 - y0) * prevT + 0.03;
      const prevMid = pointOn(cx, cz, rMid, prevA);
      const mid = pointOn(cx, cz, rMid, a);
      pushLine(wirePos, prevMid.x, prevH, prevMid.z, mid.x, h, mid.z);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  markSolid(mesh);
  mesh.raycast = () => {};
  return mesh;
}

/**
 * Spiral stair: continuous flat helix (stripe UVs for step look).
 * Landing only at the outer door; includes a 9→roof run.
 */
function addSpiralStairs({
  root, cx, cz, wirePos, material, markSolid,
}) {
  const { r0, r1 } = towerAnnulusRadii();
  const { landHalf } = stairAngleSpan();

  // Floors 1–9 landings + ramps 1→2 … 8→9, then 9→roof.
  for (let f = 0; f < TOWER_FLOORS; f += 1) {
    const y0 = TOWER_BASE_Y + f * TOWER_FLOOR_H;
    const floorNo = f + 1;
    const landing = makeAnnulusSectorMesh(
      cx, cz, r0, r1,
      SOUTH - landHalf, SOUTH + landHalf,
      y0 + 0.03, material, markSolid, 20,
    );
    root.add(landing);
    // Brand the storey number into the outer-door platform.
    {
      const brand = makeLandingBrand(String(floorNo), landingBrandSize());
      const pose = landingBrandPoint(floorNo);
      brand.position.set(pose.x, pose.y, pose.z);
      // Flat on the deck; number upright when looking from the floor toward the south door.
      brand.rotation.x = -Math.PI / 2;
      brand.rotation.z = Math.PI;
      brand.userData.landingFloor = floorNo;
      brand.userData.type = 'landing-brand';
      markSolid(brand);
      brand.raycast = () => {};
      root.add(brand);
    }
    wirePos.push(...circlePositions(cx, y0 + 0.03, cz, r0, 10, SOUTH - landHalf, SOUTH + landHalf));
    wirePos.push(...circlePositions(cx, y0 + 0.03, cz, r1, 10, SOUTH - landHalf, SOUTH + landHalf));
    const eastIn = pointOn(cx, cz, r0, SOUTH + landHalf);
    const eastOut = pointOn(cx, cz, r1, SOUTH + landHalf);
    const westIn = pointOn(cx, cz, r0, SOUTH - landHalf);
    const westOut = pointOn(cx, cz, r1, SOUTH - landHalf);
    pushLine(wirePos, eastIn.x, y0 + 0.03, eastIn.z, eastOut.x, y0 + 0.03, eastOut.z);
    pushLine(wirePos, westIn.x, y0 + 0.03, westIn.z, westOut.x, y0 + 0.03, westOut.z);

    const y1 = f < TOWER_FLOORS - 1
      ? y0 + TOWER_FLOOR_H
      : TOWER_TOP_Y;
    root.add(makeHelixRampMesh(cx, cz, r0, r1, y0, y1, material, markSolid, wirePos));
  }

  // Roof landing around the hatch (south sector on the roof deck).
  const roofLand = makeAnnulusSectorMesh(
    cx, cz, r0, r1,
    SOUTH - landHalf, SOUTH + landHalf,
    TOWER_TOP_Y + 0.03, material, markSolid, 20,
  );
  root.add(roofLand);
}

export function doorGapOpen(doors, ring, floorNo, ang) {
  const door = doors.find((d) => d.ring === ring && d.floor === floorNo);
  if (!door || !door.open) return false;
  return Math.abs(normalizeAngle(ang - door.doorCenter)) <= door.halfAngle + 0.04;
}

/**
 * Passive shove off closed ring doors (replay solids). Player cannot occupy
 * a closed door leaf / ring wall — gets pushed to the nearer free side.
 */
export function shoveFromTowerDoors(x, z, y, doors = [], bodyR = BODY_PAD) {
  if (isOnRoofDeck(y)) return { x, z, moved: false };
  const cx = TOWER_CENTER_X;
  const cz = TOWER_CENTER_Z;
  const floorNo = towerFloorNoAt(y);
  let px = x;
  let pz = z;
  let moved = false;
  for (const { r, ring } of [
    { r: INNER_RING_R, ring: 'inner' },
    { r: OUTER_RING_R, ring: 'outer' },
  ]) {
    const rad = radiusOf(px, pz, cx, cz);
    if (Math.abs(rad - r) > bodyR + 0.04) continue;
    const ang = angleOf(px, pz, cx, cz);
    if (doorGapOpen(doors, ring, floorNo, ang)) continue;
    const side = rad <= r ? -1 : 1;
    const keep = r + side * (bodyR + 0.03);
    px = cx + Math.cos(ang) * keep;
    pz = cz + Math.sin(ang) * keep;
    moved = true;
  }
  return { x: px, z: pz, moved };
}

function crossesRadius(rFrom, rTo, ringR, pad = BODY_PAD) {
  const lo = Math.min(rFrom, rTo);
  const hi = Math.max(rFrom, rTo);
  return lo < ringR + pad && hi > ringR - pad && Math.abs(rFrom - ringR) > 1e-6;
}

export function towerFloorNoAt(y) {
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
  // Roof terrace: free deck inside the shell — no inner/outer ring doors.
  if (isOnRoofDeck(walkY)) {
    const start = clampShell(x, z);
    const next = clampShell(start.x + dx, start.z + dz);
    return { x: next.x, z: next.z, blocked: false };
  }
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
 * Classify annulus / stair state for camera and movement.
 * hatchOpen: when false, the 9→roof ramp stops under the ceiling at the hatch.
 */
export function towerStairState(x, z, y, hatchOpen = false) {
  const cx = TOWER_CENTER_X;
  const cz = TOWER_CENTER_Z;
  const r = radiusOf(x, z, cx, cz);
  const ang = angleOf(x, z, cx, cz);
  const inAnnulus = r > OUTER_RING_R + 0.02 && r < TOWER_RADIUS - 0.02;
  const onLanding = inAnnulus && isLandingAngle(ang);
  const t = inAnnulus && !onLanding ? rampParam(ang) : null;
  const onRoof = y >= TOWER_TOP_Y - 0.2;
  const onStairs = inAnnulus && t != null;
  return {
    r,
    ang,
    inAnnulus,
    onLanding,
    onStairs,
    onRoof,
    t,
    yawUp: stairYawAt(ang, true),
    yawDown: stairYawAt(ang, false),
    hatchOpen: !!hatchOpen,
  };
}

/**
 * Walkable support height. Picks the surface nearest preferY so ascending and
 * descending both work. Floor 1 has no ramp below — its outer door sits on the
 * well floor with only an upward run; floor 9 continues to the roof (blocked
 * under the hatch when closed).
 */
export function towerSupportY(x, z, preferY = 0, hatchOpen = false) {
  const cx = TOWER_CENTER_X;
  const cz = TOWER_CENTER_Z;
  const r = radiusOf(x, z, cx, cz);
  const ang = angleOf(x, z, cx, cz);
  const maxR = TOWER_RADIUS - 0.02;

  if (r > maxR) return null;

  // Roof terrace is a solid deck: once up there, never fall into the stair helix.
  if (isOnRoofDeck(preferY)) return TOWER_TOP_Y;

  // Ignore surfaces more than ~½ storey away so floor-1 never snaps onto the
  // top of the 1→2 helix (the void under the upper ribbon stays non-walkable).
  const SNAP = TOWER_FLOOR_H * 0.55;
  const candidates = [];
  const consider = (y) => {
    if (Math.abs(y - preferY) <= SNAP) candidates.push(y);
  };

  // Interior slabs (through outer ring) + rooftop deck.
  if (r <= OUTER_RING_R + 0.02) {
    for (let f = 0; f < TOWER_FLOORS; f += 1) {
      consider(TOWER_BASE_Y + f * TOWER_FLOOR_H);
    }
  } else {
    // Annulus landings at each storey + roof landing.
    if (isLandingAngle(ang)) {
      for (let f = 0; f < TOWER_FLOORS; f += 1) {
        consider(TOWER_BASE_Y + f * TOWER_FLOOR_H);
      }
      consider(TOWER_TOP_Y);
    } else {
      const t = rampParam(ang);
      if (t != null) {
        // Ramps between storeys 1→2 … 8→9.
        for (let f = 0; f < TOWER_FLOORS - 1; f += 1) {
          const y0 = TOWER_BASE_Y + f * TOWER_FLOOR_H;
          consider(y0 + t * TOWER_FLOOR_H);
        }
        // Floor 9 → roof. Closed hatch stops under the ceiling near the top.
        const y9 = TOWER_BASE_Y + (TOWER_FLOORS - 1) * TOWER_FLOOR_H;
        let yRoof = y9 + t * (TOWER_TOP_Y - y9);
        if (!hatchOpen && t > 0.82) {
          yRoof = Math.min(yRoof, TOWER_TOP_Y - 0.18);
        } else if (hatchOpen && t > 0.9) {
          yRoof = TOWER_TOP_Y;
        }
        consider(yRoof);
      }
    }
  }

  // Rooftop deck once the hatch is open and the body is near/above the roof.
  if (hatchOpen && preferY >= TOWER_TOP_Y - 1.2) {
    consider(TOWER_TOP_Y);
  }

  if (!candidates.length) return null;

  let best = candidates[0];
  let bestDist = Math.abs(best - preferY);
  for (let i = 1; i < candidates.length; i += 1) {
    const d = Math.abs(candidates[i] - preferY);
    if (d < bestDist) {
      best = candidates[i];
      bestDist = d;
    }
  }
  // Floor 1: never drop below the first deck while inside the tower.
  const floor1 = TOWER_BASE_Y;
  if (best < floor1 - 0.01) best = floor1;
  return best;
}

export function dropTowardTower(x, z, y, dt, gravity = 12, hatchOpen = false) {
  const support = towerSupportY(x, z, y, hatchOpen);
  const fall = y - gravity * dt;
  if (support == null) return Math.max(TOWER_BASE_Y - 5, fall);
  if (y <= support + 0.06) return support;
  return Math.max(support, fall);
}

function rampBandForHeight(y, t, hatchOpen) {
  const y9 = TOWER_BASE_Y + (TOWER_FLOORS - 1) * TOWER_FLOOR_H;
  let bestF = 0;
  let bestD = Infinity;
  for (let f = 0; f < TOWER_FLOORS - 1; f += 1) {
    const yy = TOWER_BASE_Y + f * TOWER_FLOOR_H + t * TOWER_FLOOR_H;
    const d = Math.abs(yy - y);
    if (d < bestD) {
      bestD = d;
      bestF = f;
    }
  }
  let roofT = t;
  if (!hatchOpen && roofT > 0.82) roofT = 0.82;
  const yRoof = y9 + roofT * (TOWER_TOP_Y - y9);
  if (Math.abs(yRoof - y) <= bestD + 0.05) {
    return { y0: y9, y1: TOWER_TOP_Y, t: roofT, toRoof: true };
  }
  return {
    y0: TOWER_BASE_Y + bestF * TOWER_FLOOR_H,
    y1: TOWER_BASE_Y + (bestF + 1) * TOWER_FLOOR_H,
    t,
    toRoof: false,
  };
}

/** Advance along the helix by arc length; returns new x,z,y clamped to valid stair. */
export function stepAlongStair(x, z, y, ascending, distance, hatchOpen = false) {
  const cx = TOWER_CENTER_X;
  const cz = TOWER_CENTER_Z;
  const { rMid } = towerAnnulusRadii();
  const { aStart, span } = stairAngleSpan();
  const state = towerStairState(x, z, y, hatchOpen);
  let ang = state.ang;
  const dAng = (distance / Math.max(0.2, rMid)) * (ascending ? 1 : -1);

  if (state.onLanding || state.onRoof) {
    // Must clear LANDING_ANGLE_SLOP so the next frame is onStairs, not clamped back.
    ang = ascending ? aStart + STAIR_EXIT_PAD : aStart + span - STAIR_EXIT_PAD;
  } else {
    ang += dAng;
  }

  let t = rampParam(ang);
  if (t == null) {
    // Stop at the landing edge you walked onto — do not flash to platform center.
    const { landHalf } = stairAngleSpan();
    const edgeAng = ascending ? (SOUTH - landHalf) : (SOUTH + landHalf);
    const land = pointOn(cx, cz, rMid, edgeAng);
    const support = towerSupportY(land.x, land.z, y, hatchOpen);
    return {
      x: land.x, z: land.z, y: support ?? y, landed: true, ang: edgeAng,
      yaw: stairYawAt(edgeAng, ascending),
    };
  }

  const band = rampBandForHeight(y, t, hatchOpen);

  // Floor 1 has no downward stair past the well-floor landing — only up to 2.
  if (!ascending && band.y0 <= TOWER_BASE_Y + 1e-6 && (band.t < 0.05 || y <= TOWER_BASE_Y + 0.4)) {
    const { landHalf } = stairAngleSpan();
    const edgeAng = SOUTH + landHalf;
    const land = pointOn(cx, cz, rMid, edgeAng);
    return {
      x: land.x, z: land.z, y: TOWER_BASE_Y, landed: true, ang: edgeAng,
      yaw: stairYawAt(edgeAng, false),
    };
  }

  // Closed hatch: stop under the ceiling.
  if (band.toRoof && !hatchOpen && band.t >= 0.82) {
    const stopAng = aStart + span * 0.82;
    const p = pointOn(cx, cz, rMid, stopAng);
    return {
      x: p.x,
      z: p.z,
      y: band.y0 + 0.82 * (band.y1 - band.y0),
      landed: false,
      ang: stopAng,
      yaw: stairYawAt(stopAng, ascending),
      atHatch: true,
    };
  }

  const newAng = aStart + span * band.t;
  const p = pointOn(cx, cz, rMid, newAng);
  let newY = band.y0 + band.t * (band.y1 - band.y0);
  if (band.toRoof && hatchOpen && band.t > 0.97) newY = TOWER_TOP_Y;
  return {
    x: p.x,
    z: p.z,
    y: newY,
    landed: false,
    ang: newAng,
    yaw: stairYawAt(newAng, ascending),
    atHatch: band.toRoof && band.t > 0.75,
  };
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

  // Floors only inside the outer ring — stair annulus has landing only.
  for (let f = 0; f < TOWER_FLOORS; f += 1) {
    const y = TOWER_BASE_Y + f * TOWER_FLOOR_H;
    root.add(makeDisk(OUTER_RING_R - 0.02, y + (f === 0 ? 0.03 : 0.02), floorMat, markSolid));
  }

  // Roof / 天台 deck + upward hatch at the south stair arrival.
  root.add(makeDisk(TOWER_RADIUS - 0.02, TOWER_TOP_Y + 0.02, floorMat, markSolid));
  root.add(makeTube(TOWER_RADIUS + 0.08, TOWER_TOP_Y - 0.05, TOWER_TOP_Y + 0.15, bandMaterial, markSolid, SEG));
  const hatch = makeRoofHatch({
    cx, cz, y: TOWER_TOP_Y, material: leafMaterial, markSolid,
  });
  root.add(hatch.pivot);
  doors.push(hatch);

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
      withFeed: true,
    });
    root.add(innerDoor.pivot);
    doors.push(innerDoor);
    // Wire outline of the feed opening on the closed inner door.
    {
      const feedHalfA = (FEED_WIN / 2) / INNER_RING_R;
      const f0 = pointOn(cx, cz, INNER_RING_R, NORTH - feedHalfA);
      const f1 = pointOn(cx, cz, INNER_RING_R, NORTH + feedHalfA);
      pushLine(ringWire, f0.x, y0, f0.z, f1.x, y0, f1.z);
      pushLine(ringWire, f0.x, y0 + FEED_WIN, f0.z, f1.x, y0 + FEED_WIN, f1.z);
      pushLine(ringWire, f0.x, y0, f0.z, f0.x, y0 + FEED_WIN, f0.z);
      pushLine(ringWire, f1.x, y0, f1.z, f1.x, y0 + FEED_WIN, f1.z);
    }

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

    // Wire-mode floating label near the outer door (solid stamps ride on both door faces).
    const doorMid = pointOn(cx, cz, OUTER_RING_R, SOUTH);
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
