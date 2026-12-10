import * as THREE from 'three';
import {
  MAIN_WEST_X, TOWER_BASE_Y, TOWER_CENTER_X, TOWER_CENTER_Z, TOWER_RADIUS, WELL_RADIUS,
  clampOutsideTowerShell,
} from './tower.js';

/** Building footprint after mx mirror: east x=0, west x=MAIN_WEST_X, south z=0, north z=15. */
export const BUILDING_EAST_X = 0;
export const BUILDING_WEST_X = MAIN_WEST_X; // 20
export const BUILDING_SOUTH_Z = 0;
export const BUILDING_NORTH_Z = 15;
export const WEST_GATE_X = BUILDING_WEST_X;
export const WEST_GATE_Z = 7.5;
export const EAST_GATE_X = BUILDING_EAST_X;
export const EAST_GATE_Z = 7.5;

/** East flat ends 5 m past the east gate, then cliff / sea. */
export const GROUND_EAST_X = EAST_GATE_X - 5; // -5
/** West flat ends 75 m past the well's west rim. */
export const WELL_WEST_X = TOWER_CENTER_X + WELL_RADIUS; // 70
export const WELL_EAST_X = TOWER_CENTER_X - WELL_RADIUS; // 40
export const GROUND_WEST_X = WELL_WEST_X + 75; // 145
/** N/S extents measured from the west gate center. */
export const GROUND_NORTH_Z = WEST_GATE_Z + 75; // 82.5
export const GROUND_SOUTH_Z = WEST_GATE_Z - 75; // -67.5
/** Dirt | grass split: 15 m west of the west gate. */
export const GROUND_SPLIT_X = WEST_GATE_X + 15; // 35

/** Tall enough to screen first-person eye height when packed densely. */
export const GRASS_HEIGHT = 1.35;
/** Mean spacing (m) of grass clumps on the east lawn — dense enough to block sightlines. */
export const GRASS_STEP = 0.22;

export function outdoorExtents() {
  return {
    east: GROUND_EAST_X,
    west: GROUND_WEST_X,
    south: GROUND_SOUTH_Z,
    north: GROUND_NORTH_Z,
    split: GROUND_SPLIT_X,
    wellEast: WELL_EAST_X,
    wellWest: WELL_WEST_X,
  };
}

export function pointOnOutdoorGround(x, z, pad = 0) {
  return x >= GROUND_EAST_X + pad
    && x <= GROUND_WEST_X - pad
    && z >= GROUND_SOUTH_Z + pad
    && z <= GROUND_NORTH_Z - pad;
}

/** Outside the well cylinder (plan), on the outdoor deck. */
export function pointOutsideWell(x, z, margin = 0.35) {
  const dx = x - TOWER_CENTER_X;
  const dz = z - TOWER_CENTER_Z;
  return Math.hypot(dx, dz) >= WELL_RADIUS + margin;
}

export function pointInWell(x, z, margin = 0) {
  const dx = x - TOWER_CENTER_X;
  const dz = z - TOWER_CENTER_Z;
  return Math.hypot(dx, dz) < WELL_RADIUS - margin;
}

/** Clamp to yard bounds only — the well shaft stays open (no push-out). */
export function clampToOutdoor(x, z, bodyR = 0.2) {
  const nx = Math.max(GROUND_EAST_X + bodyR, Math.min(GROUND_WEST_X - bodyR, x));
  const nz = Math.max(GROUND_SOUTH_Z + bodyR, Math.min(GROUND_NORTH_Z - bodyR, z));
  return { x: nx, z: nz };
}

/**
 * Free move inside the open well: stay between the tower shell and the well wall.
 * Outer shell is impassable from outside.
 */
export function slideInWell(x, z, dx, dz, bodyR = 0.2) {
  let nx = x + dx;
  let nz = z + dz;
  const maxR = WELL_RADIUS - bodyR - 0.05;
  const pushed = clampOutsideTowerShell(nx, nz, bodyR);
  nx = pushed.x;
  nz = pushed.z;
  const ddx = nx - TOWER_CENTER_X;
  const ddz = nz - TOWER_CENTER_Z;
  const r = Math.hypot(ddx, ddz) || 1;
  if (r > maxR) {
    nx = TOWER_CENTER_X + (ddx / r) * maxR;
    nz = TOWER_CENTER_Z + (ddz / r) * maxR;
  }
  return { x: nx, z: nz, y: TOWER_BASE_Y };
}

function makeGroundPlane(x0, x1, z0, z1, y, color, markSolid) {
  const w = Math.abs(x1 - x0);
  const d = Math.abs(z1 - z0);
  const geo = new THREE.PlaneGeometry(w, d, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  mesh.receiveShadow = true;
  markSolid?.(mesh);
  mesh.raycast = () => {};
  return mesh;
}

/** Rectangular deck with a circular well cutout (open air above the shaft). */
function makeGroundWithWellHole(x0, x1, z0, z1, y, color, markSolid) {
  const shape = new THREE.Shape();
  shape.moveTo(x0, z0);
  shape.lineTo(x1, z0);
  shape.lineTo(x1, z1);
  shape.lineTo(x0, z1);
  shape.closePath();

  const hole = new THREE.Path();
  const seg = 64;
  // CW hole so ShapeGeometry cuts correctly.
  for (let i = 0; i <= seg; i += 1) {
    const a = -((i / seg) * Math.PI * 2);
    const hx = TOWER_CENTER_X + Math.cos(a) * WELL_RADIUS;
    const hz = TOWER_CENTER_Z + Math.sin(a) * WELL_RADIUS;
    if (i === 0) hole.moveTo(hx, hz);
    else hole.lineTo(hx, hz);
  }
  shape.holes.push(hole);

  const geo = new THREE.ShapeGeometry(shape, 24);
  // Shape XY → world XZ.
  geo.rotateX(Math.PI / 2);
  const mat = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = y;
  mesh.receiveShadow = true;
  markSolid?.(mesh);
  mesh.raycast = () => {};
  return mesh;
}

/**
 * Dense instanced tall grass on the east lawn.
 * Grid + jitter packing so first-person sightlines are blocked by foliage.
 */
function makeGrassField(root, markSolid) {
  const x0 = GROUND_EAST_X;
  const x1 = GROUND_SPLIT_X;
  const z0 = GROUND_SOUTH_Z;
  const z1 = GROUND_NORTH_Z;
  const step = GRASS_STEP;
  const nx = Math.max(1, Math.ceil((x1 - x0) / step));
  const nz = Math.max(1, Math.ceil((z1 - z0) / step));
  // Two blades per cell (slight offset) → fuller clumps without a finer grid.
  const perCell = 2;
  const capacity = nx * nz * perCell;
  const blade = new THREE.ConeGeometry(0.07, GRASS_HEIGHT, 5);
  blade.translate(0, GRASS_HEIGHT / 2, 0);
  const mat = new THREE.MeshLambertMaterial({
    color: 0x3f9e4a,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.InstancedMesh(blade, mat, capacity);
  const dummy = new THREE.Object3D();
  let i = 0;
  for (let ix = 0; ix < nx; ix += 1) {
    for (let iz = 0; iz < nz; iz += 1) {
      const baseX = x0 + (ix + 0.5) * step + (Math.random() - 0.5) * step * 0.85;
      const baseZ = z0 + (iz + 0.5) * step + (Math.random() - 0.5) * step * 0.85;
      const inBuilding = baseX >= BUILDING_EAST_X - 0.35 && baseX <= BUILDING_WEST_X + 0.35
        && baseZ >= BUILDING_SOUTH_Z - 0.35 && baseZ <= BUILDING_NORTH_Z + 0.35;
      if (inBuilding) continue;
      if (!pointOutsideWell(baseX, baseZ, 0.7)) continue;
      for (let k = 0; k < perCell && i < capacity; k += 1) {
        const x = baseX + (Math.random() - 0.5) * step * 0.45;
        const z = baseZ + (Math.random() - 0.5) * step * 0.45;
        dummy.position.set(x, 0, z);
        dummy.rotation.y = Math.random() * Math.PI * 2;
        dummy.rotation.x = (Math.random() - 0.5) * 0.18;
        dummy.rotation.z = (Math.random() - 0.5) * 0.18;
        const s = 0.85 + Math.random() * 0.55;
        dummy.scale.set(0.75 + Math.random() * 0.5, s, 0.75 + Math.random() * 0.5);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        i += 1;
      }
    }
  }
  mesh.count = i;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  markSolid?.(mesh);
  mesh.raycast = () => {};
  root.add(mesh);
  return mesh;
}

function makeSeaAndCliff(root, markSolid) {
  const cliff = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 18, GROUND_NORTH_Z - GROUND_SOUTH_Z + 4),
    new THREE.MeshLambertMaterial({ color: 0x6a6258 }),
  );
  cliff.position.set(GROUND_EAST_X - 1.0, -9, (GROUND_SOUTH_Z + GROUND_NORTH_Z) / 2);
  markSolid?.(cliff);
  cliff.raycast = () => {};
  root.add(cliff);

  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(80, GROUND_NORTH_Z - GROUND_SOUTH_Z + 40),
    new THREE.MeshLambertMaterial({
      color: 0x1c6ea8,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(GROUND_EAST_X - 42, -0.35, (GROUND_SOUTH_Z + GROUND_NORTH_Z) / 2);
  markSolid?.(sea);
  sea.raycast = () => {};
  root.add(sea);
  return { cliff, sea };
}

/** Spawn just outside the west gate, facing west (+X). */
export function outdoorWestGateSpawn() {
  return {
    x: WEST_GATE_X + 1.4,
    y: 0,
    z: WEST_GATE_Z,
    yaw: -Math.PI / 2, // look toward +X (west)
  };
}

/** Scatter colorful stones across the west dirt plot. */
function makeWestDirtStones(root, markSolid) {
  const colors = [
    0xc2b280, 0x8b7355, 0x5c6b7a, 0xa67c52, 0xd4c4a8,
    0x6e8b3d, 0xb85c38, 0x4a5568, 0xd9a066, 0x7d5a7a,
    0x3d7ea6, 0xc9a227, 0x8fbc8f, 0xcd853f, 0x708090,
  ];
  const count = 420;
  const geos = [
    new THREE.DodecahedronGeometry(1, 0),
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.TetrahedronGeometry(1, 0),
    new THREE.BoxGeometry(1.2, 0.7, 1),
  ];
  const mats = colors.map((c) => new THREE.MeshLambertMaterial({ color: c }));
  const dummy = new THREE.Object3D();
  let placed = 0;
  for (let n = 0; n < count * 5 && placed < count; n += 1) {
    const x = GROUND_SPLIT_X + Math.random() * (GROUND_WEST_X - GROUND_SPLIT_X);
    const z = GROUND_SOUTH_Z + Math.random() * (GROUND_NORTH_Z - GROUND_SOUTH_Z);
    if (!pointOutsideWell(x, z, 1.1)) continue;
    // Keep clear of the west gate approach and drawbridge landing.
    if (Math.hypot(x - WEST_GATE_X, z - WEST_GATE_Z) < 3.2) continue;
    if (Math.abs(z - TOWER_CENTER_Z) < 1.4 && x > WELL_WEST_X - 2.5 && x < WELL_WEST_X + 3) continue;
    const geo = geos[placed % geos.length];
    const mat = mats[placed % mats.length];
    const mesh = new THREE.Mesh(geo, mat);
    const s = 0.08 + Math.random() * 0.55;
    dummy.position.set(x, s * 0.28, z);
    dummy.rotation.set(Math.random() * 1.2, Math.random() * Math.PI * 2, Math.random() * 0.8);
    dummy.scale.set(
      s * (0.7 + Math.random() * 0.7),
      s * (0.45 + Math.random() * 0.7),
      s * (0.7 + Math.random() * 0.7),
    );
    dummy.updateMatrix();
    mesh.applyMatrix4(dummy.matrix);
    markSolid?.(mesh);
    mesh.raycast = () => {};
    root.add(mesh);
    placed += 1;
  }
  return placed;
}

/**
 * Build the outdoor ground, sea/cliff, grass and west-dirt stones.
 * Well cylinder is cut open — no deck over the shaft.
 */
export function createOutdoorEnvironment({ markSolid } = {}) {
  const root = new THREE.Group();
  root.name = 'outdoor-grounds';

  // West dirt with open well cutout.
  root.add(makeGroundWithWellHole(
    GROUND_SPLIT_X, GROUND_WEST_X,
    GROUND_SOUTH_Z, GROUND_NORTH_Z,
    -0.02, 0x8b6b45, markSolid,
  ));
  // East grass bed (no well here).
  root.add(makeGroundPlane(
    GROUND_EAST_X, GROUND_SPLIT_X,
    GROUND_SOUTH_Z, GROUND_NORTH_Z,
    -0.02, 0x4f7a3a, markSolid,
  ));
  makeGrassField(root, markSolid);
  makeWestDirtStones(root, markSolid);
  makeSeaAndCliff(root, markSolid);

  return { root, extents: outdoorExtents() };
}
