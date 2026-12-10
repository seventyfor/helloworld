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

/** Well bottom / tower base elevation. */
export const TOWER_BASE_Y = -WELL_DEPTH;
/** Tower roof elevation (extends 40 m above ground). */
export const TOWER_TOP_Y = TOWER_BASE_Y + TOWER_HEIGHT;

const SEG = 48;

function circlePositions(cx, y, cz, r, segments = SEG) {
  const pos = [];
  for (let i = 0; i < segments; i += 1) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    pos.push(
      cx + Math.cos(a0) * r, y, cz + Math.sin(a0) * r,
      cx + Math.cos(a1) * r, y, cz + Math.sin(a1) * r,
    );
  }
  return pos;
}

function pushLine(pos, ax, ay, az, bx, by, bz) {
  pos.push(ax, ay, az, bx, by, bz);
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

function makeTube(radius, y0, y1, material, markSolid, segments = SEG) {
  const h = y1 - y0;
  const geo = new THREE.CylinderGeometry(radius, radius, h, segments, 1, true);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(TOWER_CENTER_X, (y0 + y1) / 2, TOWER_CENTER_Z);
  markSolid(mesh);
  mesh.raycast = () => {};
  return mesh;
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
  markWire,
  markSolid,
}) {
  const root = new THREE.Group();
  root.name = 'tower-complex';

  const cx = TOWER_CENTER_X;
  const cz = TOWER_CENTER_Z;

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

  // --- Wireframe: tower floor rings + verticals + roof ---
  const towerWire = [];
  for (let f = 0; f <= TOWER_FLOORS; f += 1) {
    const y = TOWER_BASE_Y + f * TOWER_FLOOR_H;
    towerWire.push(...circlePositions(cx, y, cz, TOWER_RADIUS));
  }
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const x = cx + Math.cos(a) * TOWER_RADIUS;
    const z = cz + Math.sin(a) * TOWER_RADIUS;
    pushLine(towerWire, x, TOWER_BASE_Y, z, x, TOWER_TOP_Y, z);
  }
  const towerSolidLine = makeLine(towerWire, solidLineMat, markWire);
  const towerDashLine = makeLine(towerWire, dashLineMat, markWire);
  if (towerSolidLine) root.add(towerSolidLine);
  if (towerDashLine) root.add(towerDashLine);

  // --- Solids: well shaft + bottom (DoubleSide materials show the inner face) ---
  root.add(makeTube(WELL_RADIUS, TOWER_BASE_Y, 0, wellMat, markSolid));
  root.add(makeDisk(WELL_RADIUS, TOWER_BASE_Y + 0.02, wellMat, markSolid));

  // Ground collar: thin ring marking the well mouth on y=0.
  const collarGeo = new THREE.RingGeometry(WELL_RADIUS - 0.05, WELL_RADIUS + 0.8, SEG);
  collarGeo.rotateX(-Math.PI / 2);
  const collar = new THREE.Mesh(collarGeo, wellMat);
  collar.position.set(cx, 0.02, cz);
  markSolid(collar);
  collar.raycast = () => {};
  root.add(collar);

  // --- Solids: tower shell + floor slabs ---
  root.add(makeTube(TOWER_RADIUS, TOWER_BASE_Y, TOWER_TOP_Y, wallMat, markSolid));
  for (let f = 0; f <= TOWER_FLOORS; f += 1) {
    const y = TOWER_BASE_Y + f * TOWER_FLOOR_H;
    // Slight inset so wall and slab don't z-fight.
    root.add(makeDisk(TOWER_RADIUS - 0.02, y + (f === 0 ? 0.03 : 0.02), floorMat, markSolid));
  }

  // Floor labels (CSS2D-friendly data; main.js attaches CSS2DObject).
  const labelSpecs = [];
  for (let f = 0; f < TOWER_FLOORS; f += 1) {
    const y0 = TOWER_BASE_Y + f * TOWER_FLOOR_H;
    const y1 = y0 + TOWER_FLOOR_H;
    labelSpecs.push({
      text: `塔${f + 1}`,
      floor: f + 1,
      position: new THREE.Vector3(cx, (y0 + y1) / 2, cz),
    });
  }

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
    },
  };
}
