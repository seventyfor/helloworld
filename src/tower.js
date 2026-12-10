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

/** Well bottom / tower base elevation. */
export const TOWER_BASE_Y = -WELL_DEPTH;
/** Tower roof elevation (extends 40 m above ground). */
export const TOWER_TOP_Y = TOWER_BASE_Y + TOWER_HEIGHT;

const SEG = 64;
const NORTH = Math.PI / 2;
const SOUTH = -Math.PI / 2;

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

function pointOn(cx, cz, r, angle) {
  return {
    x: cx + Math.cos(angle) * r,
    z: cz + Math.sin(angle) * r,
  };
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
  const h = y1 - y0;
  const geo = new THREE.CylinderGeometry(
    radius, radius, h, segments, 1, true, thetaStart, thetaLength,
  );
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(TOWER_CENTER_X, (y0 + y1) / 2, TOWER_CENTER_Z);
  markSolid(mesh);
  mesh.raycast = () => {};
  return mesh;
}

function doorHalfAngle(radius) {
  return (DOOR_ARC_LEN / radius) / 2;
}

/** Zero-thickness cylindrical wall with an arc door cutout. */
function addRingWall({
  root, cx, cz, radius, y0, y1, doorCenter, wirePos, material, markSolid, markWire,
}) {
  const half = doorHalfAngle(radius);
  const doorA0 = doorCenter - half;
  const doorA1 = doorCenter + half;
  // Wall is everything except the door sector.
  const thetaStart = doorA1;
  const thetaLength = Math.PI * 2 - (doorA1 - doorA0);
  root.add(makeTube(radius, y0, y1, material, markSolid, SEG, thetaStart, thetaLength));

  const j0 = pointOn(cx, cz, radius, doorA0);
  const j1 = pointOn(cx, cz, radius, doorA1);
  // Jambs
  pushLine(wirePos, j0.x, y0, j0.z, j0.x, y0 + DOOR_H, j0.z);
  pushLine(wirePos, j1.x, y0, j1.z, j1.x, y0 + DOOR_H, j1.z);
  // Door head (straight chord + slight arc samples)
  wirePos.push(...circlePositions(cx, y0 + DOOR_H, cz, radius, 12, doorA0, doorA1));
  // Wall top / bottom arcs (excluding door gap on bottom only at door)
  wirePos.push(...circlePositions(cx, y1, cz, radius, SEG));
  wirePos.push(...circlePositions(cx, y0, cz, radius, SEG, doorA1, doorA0 + Math.PI * 2));
  // Vertical samples on solid wall
  for (let i = 0; i < 8; i += 1) {
    const a = thetaStart + (thetaLength * (i + 0.5)) / 8;
    const p = pointOn(cx, cz, radius, a);
    pushLine(wirePos, p.x, y0, p.z, p.x, y1, p.z);
  }
  return { doorA0, doorA1, j0, j1 };
}

function addFeedWindow({ root, cx, cz, radius, y0, doorCenter, wirePos, material, markSolid }) {
  const half = FEED_WIN / 2;
  // Flat plate on the ring, flush with the floor, centered under the north door.
  const ang = doorCenter;
  const mid = pointOn(cx, cz, radius, ang);
  const tangent = new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang));
  const normal = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
  const geo = new THREE.PlaneGeometry(FEED_WIN, FEED_WIN);
  const mesh = new THREE.Mesh(geo, material);
  // Plane faces along +Z by default; aim outward normal.
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  mesh.position.set(mid.x, y0 + half, mid.z);
  markSolid(mesh);
  mesh.raycast = () => {};
  root.add(mesh);

  // Wire rectangle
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
  ctx.fillStyle = 'rgba(20, 28, 36, 0.88)';
  ctx.fillRect(16, 16, 96, 96);
  ctx.fillStyle = '#f2f6fb';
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

/**
 * Spiral stair in the annulus between outer ring and tower shell.
 * Ascending is counterclockwise; descending is clockwise.
 * Landings flatten at each floor's south outer door.
 */
function addSpiralStairs({
  root, cx, cz, wirePos, material, markSolid,
}) {
  const r0 = OUTER_RING_R + 0.08;
  const r1 = TOWER_RADIUS - 0.08;
  const rMid = (r0 + r1) / 2;
  const stepsPerFloor = 24;
  const landingHalf = doorHalfAngle(OUTER_RING_R) + 0.12;

  for (let f = 0; f < TOWER_FLOORS; f += 1) {
    const y0 = TOWER_BASE_Y + f * TOWER_FLOOR_H;
    const y1 = y0 + TOWER_FLOOR_H;

    // Flat landing at this floor, south outer door.
    const landGeo = new THREE.RingGeometry(r0, r1, 16, 1, SOUTH - landingHalf, landingHalf * 2);
    landGeo.rotateX(-Math.PI / 2);
    const landing = new THREE.Mesh(landGeo, material);
    landing.position.set(cx, y0 + 0.04, cz);
    markSolid(landing);
    landing.raycast = () => {};
    root.add(landing);
    wirePos.push(...circlePositions(cx, y0 + 0.04, cz, r0, 10, SOUTH - landingHalf, SOUTH + landingHalf));
    wirePos.push(...circlePositions(cx, y0 + 0.04, cz, r1, 10, SOUTH - landingHalf, SOUTH + landingHalf));

    if (f === TOWER_FLOORS - 1) continue;

    // Helix from this landing up to the next: one full CCW turn while rising.
    // Start just east of south door, end just west of south door at next floor.
    const aStart = SOUTH + landingHalf;
    const aEnd = SOUTH + landingHalf + Math.PI * 2;
    for (let s = 0; s < stepsPerFloor; s += 1) {
      const t0 = s / stepsPerFloor;
      const t1 = (s + 1) / stepsPerFloor;
      const a0 = aStart + (aEnd - aStart) * t0;
      const a1 = aStart + (aEnd - aStart) * t1;
      const h0 = y0 + TOWER_FLOOR_H * t0;
      const h1 = y0 + TOWER_FLOOR_H * t1;
      const p0 = pointOn(cx, cz, rMid, a0);
      const p1 = pointOn(cx, cz, rMid, a1);
      const inner0 = pointOn(cx, cz, r0, a0);
      const outer0 = pointOn(cx, cz, r1, a0);
      const inner1 = pointOn(cx, cz, r0, a1);
      const outer1 = pointOn(cx, cz, r1, a1);

      // Step tread as a thin quad
      const tread = new THREE.BufferGeometry();
      const verts = new Float32Array([
        inner0.x, h0 + 0.03, inner0.z,
        outer0.x, h0 + 0.03, outer0.z,
        outer1.x, h1 + 0.03, outer1.z,
        inner0.x, h0 + 0.03, inner0.z,
        outer1.x, h1 + 0.03, outer1.z,
        inner1.x, h1 + 0.03, inner1.z,
      ]);
      tread.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      tread.computeVertexNormals();
      const treadMesh = new THREE.Mesh(tread, material);
      markSolid(treadMesh);
      treadMesh.raycast = () => {};
      root.add(treadMesh);

      pushLine(wirePos, p0.x, h0, p0.z, p1.x, h1, p1.z);
      pushLine(wirePos, inner0.x, h0, inner0.z, outer0.x, h0, outer0.z);
    }
  }
}

/**
 * Deep well + nine-storey cylindrical tower west of the main building.
 * Wire edges for outline mode; solid surfaces for 真实模式.
 */
export function createTowerComplex({
  solidLineMat,
  dashLineMat,
  wallMat,
  floorMat,
  wellMat,
  ringMat,
  stairMat,
  markWire,
  markSolid,
}) {
  const root = new THREE.Group();
  root.name = 'tower-complex';

  const cx = TOWER_CENTER_X;
  const cz = TOWER_CENTER_Z;
  const ringMaterial = ringMat || wallMat;
  const stepMaterial = stairMat || floorMat;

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

  // --- Tower outer shell + floor slabs ---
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
  for (let f = 0; f <= TOWER_FLOORS; f += 1) {
    const y = TOWER_BASE_Y + f * TOWER_FLOOR_H;
    root.add(makeDisk(TOWER_RADIUS - 0.02, y + (f === 0 ? 0.03 : 0.02), floorMat, markSolid));
  }

  // --- Per-floor inner / outer rings, doors, feed window, labels ---
  const ringWire = [];
  const labelSpecs = [];
  for (let f = 0; f < TOWER_FLOORS; f += 1) {
    const y0 = TOWER_BASE_Y + f * TOWER_FLOOR_H;
    const y1 = y0 + TOWER_FLOOR_H;
    const floorNo = f + 1;

    // Inner ring Ø3 m, north arc door + feed window
    addRingWall({
      root, cx, cz,
      radius: INNER_RING_R,
      y0, y1,
      doorCenter: NORTH,
      wirePos: ringWire,
      material: ringMaterial,
      markSolid,
      markWire,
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

    // Outer ring Ø9 m, south arc door + floor number on the door
    addRingWall({
      root, cx, cz,
      radius: OUTER_RING_R,
      y0, y1,
      doorCenter: SOUTH,
      wirePos: ringWire,
      material: ringMaterial,
      markSolid,
      markWire,
    });

    const doorMid = pointOn(cx, cz, OUTER_RING_R, SOUTH);
    const stamp = makeDoorStamp(String(floorNo), 0.55, 0.55);
    stamp.position.set(doorMid.x, y0 + DOOR_H * 0.62, doorMid.z);
    // Face outward (south = -Z)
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

  // Spiral stair in the 外圈↔外墙 annulus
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
