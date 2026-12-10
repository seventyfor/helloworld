import * as THREE from 'three';
import {
  MAIN_WEST_X, TOWER_CENTER_X, TOWER_CENTER_Z, WELL_RADIUS,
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

export const GRASS_HEIGHT = 1.0;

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

export function clampToOutdoor(x, z, bodyR = 0.2) {
  let nx = Math.max(GROUND_EAST_X + bodyR, Math.min(GROUND_WEST_X - bodyR, x));
  let nz = Math.max(GROUND_SOUTH_Z + bodyR, Math.min(GROUND_NORTH_Z - bodyR, z));
  const dx = nx - TOWER_CENTER_X;
  const dz = nz - TOWER_CENTER_Z;
  const r = Math.hypot(dx, dz);
  const minR = WELL_RADIUS + bodyR;
  if (r < minR && r > 1e-6) {
    nx = TOWER_CENTER_X + (dx / r) * minR;
    nz = TOWER_CENTER_Z + (dz / r) * minR;
  } else if (r < minR) {
    nx = TOWER_CENTER_X + minR;
    nz = TOWER_CENTER_Z;
  }
  return { x: nx, z: nz };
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

/** Instanced tall grass (east plot only). Kept modest for performance. */
function makeGrassField(root, markSolid) {
  const blade = new THREE.ConeGeometry(0.035, GRASS_HEIGHT, 4);
  blade.translate(0, GRASS_HEIGHT / 2, 0);
  const mat = new THREE.MeshLambertMaterial({ color: 0x3f9e4a });
  const count = 2200;
  const mesh = new THREE.InstancedMesh(blade, mat, count);
  const dummy = new THREE.Object3D();
  let i = 0;
  // Skip building footprint and the well disk.
  for (let n = 0; n < count * 4 && i < count; n += 1) {
    const x = GROUND_EAST_X + Math.random() * (GROUND_SPLIT_X - GROUND_EAST_X);
    const z = GROUND_SOUTH_Z + Math.random() * (GROUND_NORTH_Z - GROUND_SOUTH_Z);
    const inBuilding = x >= BUILDING_EAST_X - 0.2 && x <= BUILDING_WEST_X + 0.2
      && z >= BUILDING_SOUTH_Z - 0.2 && z <= BUILDING_NORTH_Z + 0.2;
    if (inBuilding) continue;
    if (!pointOutsideWell(x, z, 0.6)) continue;
    dummy.position.set(x, 0, z);
    dummy.rotation.y = Math.random() * Math.PI * 2;
    const s = 0.75 + Math.random() * 0.55;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    i += 1;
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

/**
 * Build the outdoor ground, sea/cliff, and grass into a scene group.
 * Does not include rope ladder / drawbridge (those hang off the well).
 */
export function createOutdoorEnvironment({ markSolid } = {}) {
  const root = new THREE.Group();
  root.name = 'outdoor-grounds';

  // West dirt (split → west rim).
  root.add(makeGroundPlane(
    GROUND_SPLIT_X, GROUND_WEST_X,
    GROUND_SOUTH_Z, GROUND_NORTH_Z,
    -0.02, 0x8b6b45, markSolid,
  ));
  // East grass bed (east rim → split), under the blades.
  root.add(makeGroundPlane(
    GROUND_EAST_X, GROUND_SPLIT_X,
    GROUND_SOUTH_Z, GROUND_NORTH_Z,
    -0.02, 0x4f7a3a, markSolid,
  ));
  makeGrassField(root, markSolid);
  makeSeaAndCliff(root, markSolid);

  return { root, extents: outdoorExtents() };
}
