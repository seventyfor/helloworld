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
/** Mean spacing (m) of grass clumps on grass patches. */
export const GRASS_STEP = 0.22;

/** East-yard surface kinds (irregular blobs, not stripes). */
export const EAST_TERRAIN_KINDS = ['grass', 'sand', 'mud', 'rock'];

const TERRAIN_COLOR = {
  grass: new THREE.Color(0x4f7a3a),
  sand: new THREE.Color(0xc2b280),
  mud: new THREE.Color(0x5c4030),
  rock: new THREE.Color(0x7a7e86),
};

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

export function pointOnEastYard(x, z, pad = 0) {
  return x >= GROUND_EAST_X + pad
    && x <= GROUND_SPLIT_X - pad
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

function fract(n) {
  return n - Math.floor(n);
}

function hash2(x, z) {
  return fract(Math.sin(x * 127.1 + z * 311.7) * 43758.5453123);
}

function smoothNoise(x, z) {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fx = x - x0;
  const fz = z - z0;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(x0, z0);
  const b = hash2(x0 + 1, z0);
  const c = hash2(x0, z0 + 1);
  const d = hash2(x0 + 1, z0 + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x, z, octaves = 4) {
  let v = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < octaves; i += 1) {
    v += a * smoothNoise(x * f, z * f);
    a *= 0.5;
    f *= 2.03;
  }
  return v;
}

/** 1 = keep flat (building / east-gate approach); 0 = full relief. */
export function eastFlatBlend(x, z) {
  if (x >= BUILDING_EAST_X - 0.55 && x <= BUILDING_WEST_X + 0.55
    && z >= BUILDING_SOUTH_Z - 0.55 && z <= BUILDING_NORTH_Z + 0.55) {
    return 1;
  }
  let b = 0;
  const gateDist = Math.hypot(x - EAST_GATE_X, z - EAST_GATE_Z);
  if (gateDist < 4.5) b = Math.max(b, 1 - gateDist / 4.5);
  if (x > GROUND_SPLIT_X - 2.2) b = Math.max(b, (x - (GROUND_SPLIT_X - 2.2)) / 2.2);
  if (x < GROUND_EAST_X + 1.2) b = Math.max(b, 1 - (x - GROUND_EAST_X) / 1.2);
  return Math.min(1, Math.max(0, b));
}

/**
 * Irregular east-yard biome. Uses warped noise so patches are blotchy, not striped.
 * @returns {'grass'|'sand'|'mud'|'rock'|null}
 */
export function eastTerrainKind(x, z) {
  if (!pointOnEastYard(x, z, -0.01)) return null;
  if (eastFlatBlend(x, z) > 0.92) return 'grass';
  const warp = fbm(x * 0.045 + 2.4, z * 0.045 - 1.1, 3);
  const wx = x * 0.068 + warp * 4.5;
  const wz = z * 0.068 - warp * 3.8;
  const n = fbm(wx + 3.1, wz - 1.7, 4);
  const m = fbm(x * 0.11 - 8.2, z * 0.095 + 2.2, 3);
  const t = n * 0.62 + m * 0.38;
  if (t < 0.30) return 'sand';
  if (t < 0.44) return 'mud';
  if (t < 0.60) return 'rock';
  return 'grass';
}

/** East-yard surface height (meters). West dirt stays 0. */
export function eastTerrainHeight(x, z) {
  if (!pointOnEastYard(x, z, -0.01)) return 0;
  const flat = eastFlatBlend(x, z);
  if (flat >= 0.999) return 0;
  let h = (fbm(x * 0.11 + 0.7, z * 0.11 - 0.3, 4) - 0.38) * 0.9;
  h += (fbm(x * 0.33 + 9.1, z * 0.31 - 4.4, 3) - 0.42) * 0.28;
  const kind = eastTerrainKind(x, z);
  if (kind === 'rock') h += 0.08 + fbm(x * 0.55, z * 0.55, 2) * 0.42;
  else if (kind === 'sand') h *= 0.5;
  else if (kind === 'mud') h = h * 0.35 - 0.05;
  else h *= 0.75;
  return h * (1 - flat);
}

/** Walkable outdoor deck height (east relief + west flat). */
export function outdoorGroundHeight(x, z) {
  if (x <= GROUND_SPLIT_X + 0.01) return eastTerrainHeight(x, z);
  return 0;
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

/** Uneven east yard: displaced mesh + vertex colors for sand/mud/rock/grass. */
function makeEastTerrain(root, markSolid) {
  const w = GROUND_SPLIT_X - GROUND_EAST_X;
  const d = GROUND_NORTH_Z - GROUND_SOUTH_Z;
  const segX = 80;
  const segZ = 140;
  const geo = new THREE.PlaneGeometry(w, d, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cx = (GROUND_EAST_X + GROUND_SPLIT_X) / 2;
  const cz = (GROUND_SOUTH_Z + GROUND_NORTH_Z) / 2;
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i) + cx;
    const z = pos.getZ(i) + cz;
    const h = eastTerrainHeight(x, z);
    pos.setY(i, h);
    const kind = eastTerrainKind(x, z) || 'grass';
    tmp.copy(TERRAIN_COLOR[kind] || TERRAIN_COLOR.grass);
    // Slight per-vertex tint so patches are not flat paint.
    const tint = 0.88 + hash2(x * 0.7, z * 0.7) * 0.24;
    colors[i * 3] = tmp.r * tint;
    colors[i * 3 + 1] = tmp.g * tint;
    colors[i * 3 + 2] = tmp.b * tint;
  }
  pos.needsUpdate = true;
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(cx, 0, cz);
  mesh.receiveShadow = true;
  markSolid?.(mesh);
  mesh.raycast = () => {};
  root.add(mesh);
  return mesh;
}

function eastClearForProp(x, z) {
  if (!pointOnEastYard(x, z, 0.4)) return false;
  if (eastFlatBlend(x, z) > 0.55) return false;
  const inBuilding = x >= BUILDING_EAST_X - 0.8 && x <= BUILDING_WEST_X + 0.8
    && z >= BUILDING_SOUTH_Z - 0.8 && z <= BUILDING_NORTH_Z + 0.8;
  if (inBuilding) return false;
  if (!pointOutsideWell(x, z, 0.8)) return false;
  return true;
}

/**
 * Dense grass only on grass (and sparse mud fringe) so other biomes stay visible.
 */
function makeGrassField(root, markSolid) {
  const x0 = GROUND_EAST_X;
  const x1 = GROUND_SPLIT_X;
  const z0 = GROUND_SOUTH_Z;
  const z1 = GROUND_NORTH_Z;
  const step = GRASS_STEP;
  const nx = Math.max(1, Math.ceil((x1 - x0) / step));
  const nz = Math.max(1, Math.ceil((z1 - z0) / step));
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
      const baseX = x0 + (ix + 0.5) * step + (hash2(ix, iz) - 0.5) * step * 0.85;
      const baseZ = z0 + (iz + 0.5) * step + (hash2(iz, ix + 3) - 0.5) * step * 0.85;
      const kind = eastTerrainKind(baseX, baseZ);
      if (kind === 'sand' || kind === 'rock') continue;
      if (kind === 'mud' && hash2(ix * 0.3, iz * 0.3) > 0.18) continue;
      if (kind !== 'grass' && kind !== 'mud') continue;
      const inBuilding = baseX >= BUILDING_EAST_X - 0.35 && baseX <= BUILDING_WEST_X + 0.35
        && baseZ >= BUILDING_SOUTH_Z - 0.35 && baseZ <= BUILDING_NORTH_Z + 0.35;
      if (inBuilding) continue;
      if (eastFlatBlend(baseX, baseZ) > 0.75) continue;
      if (!pointOutsideWell(baseX, baseZ, 0.7)) continue;
      const groundY = eastTerrainHeight(baseX, baseZ);
      for (let k = 0; k < perCell && i < capacity; k += 1) {
        const x = baseX + (hash2(ix + k * 17, iz + 9) - 0.5) * step * 0.45;
        const z = baseZ + (hash2(iz + k * 13, ix + 5) - 0.5) * step * 0.45;
        dummy.position.set(x, eastTerrainHeight(x, z) || groundY, z);
        dummy.rotation.y = hash2(ix + k, iz) * Math.PI * 2;
        dummy.rotation.x = (hash2(iz, ix + k) - 0.5) * 0.18;
        dummy.rotation.z = (hash2(ix + 2, iz + k) - 0.5) * 0.18;
        const s = 0.85 + hash2(k + 1, ix + iz) * 0.55;
        dummy.scale.set(
          0.75 + hash2(ix, k + 3) * 0.5,
          s,
          0.75 + hash2(iz, k + 7) * 0.5,
        );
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

function finishProp(mesh, markSolid) {
  markSolid?.(mesh);
  mesh.raycast = () => {};
  mesh.castShadow = false;
  mesh.receiveShadow = true;
}

function makeDeadWood(x, z, y, seed) {
  const group = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: 0x5a3d22 });
  const len = 0.7 + hash2(seed, 1) * 1.6;
  const r = 0.05 + hash2(seed, 2) * 0.09;
  const log = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, len, 6), wood);
  log.rotation.z = Math.PI / 2 + (hash2(seed, 3) - 0.5) * 0.4;
  log.rotation.y = hash2(seed, 4) * Math.PI * 2;
  log.position.y = r * 0.9;
  group.add(log);
  if (hash2(seed, 5) > 0.45) {
    const branch = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.35, r * 0.45, len * 0.45, 5),
      wood,
    );
    branch.position.set(len * 0.15, r * 1.2, 0);
    branch.rotation.z = 0.7 + hash2(seed, 6) * 0.6;
    group.add(branch);
  }
  group.position.set(x, y, z);
  group.rotation.y = hash2(seed, 7) * Math.PI * 2;
  return group;
}

function makePlasticTrash(x, z, y, seed) {
  const group = new THREE.Group();
  const colors = [0xe85d4c, 0x3aa0d8, 0xf0d24b, 0xffffff, 0x2f2f2f, 0x7dcf6b];
  const c = colors[Math.floor(hash2(seed, 1) * colors.length) % colors.length];
  const mat = new THREE.MeshLambertMaterial({ color: c });
  const style = Math.floor(hash2(seed, 2) * 3);
  let mesh;
  if (style === 0) {
    mesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.28), mat);
    mesh.position.y = 0.03;
  } else if (style === 1) {
    mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 8), mat);
    mesh.rotation.z = Math.PI / 2;
    mesh.position.y = 0.05;
  } else {
    mesh = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), mat);
    mesh.scale.set(1.2, 0.45, 1);
    mesh.position.y = 0.035;
  }
  group.add(mesh);
  group.position.set(x, y, z);
  group.rotation.y = hash2(seed, 3) * Math.PI * 2;
  group.rotation.x = (hash2(seed, 4) - 0.5) * 0.5;
  return group;
}

function makeScrapElectronics(x, z, y, seed) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0x3a3f48 });
  const accent = new THREE.MeshLambertMaterial({
    color: hash2(seed, 1) > 0.5 ? 0x5ec8ff : 0x8fd96a,
  });
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.28 + hash2(seed, 2) * 0.35, 0.05, 0.2 + hash2(seed, 3) * 0.25),
    bodyMat,
  );
  board.position.y = 0.03;
  group.add(board);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.02), accent);
  panel.position.set(0.02, 0.08, 0.08);
  group.add(panel);
  if (hash2(seed, 4) > 0.4) {
    const ant = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.25 + hash2(seed, 5) * 0.3, 5),
      new THREE.MeshLambertMaterial({ color: 0xb0b6c0 }),
    );
    ant.position.set(-0.08, 0.18, -0.04);
    group.add(ant);
  }
  if (hash2(seed, 6) > 0.55) {
    const dial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.02, 8),
      new THREE.MeshLambertMaterial({ color: 0xd4d4d4 }),
    );
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0.08, 0.07, -0.02);
    group.add(dial);
  }
  group.position.set(x, y, z);
  group.rotation.y = hash2(seed, 7) * Math.PI * 2;
  group.rotation.z = (hash2(seed, 8) - 0.5) * 0.35;
  return group;
}

function makeAnimalBones(x, z, y, seed) {
  const group = new THREE.Group();
  const boneMat = new THREE.MeshLambertMaterial({ color: 0xe8dfc8 });
  const long = 0.25 + hash2(seed, 1) * 0.45;
  const bone = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.025, long, 3, 6),
    boneMat,
  );
  bone.rotation.z = Math.PI / 2 + (hash2(seed, 2) - 0.5) * 0.5;
  bone.position.y = 0.03;
  group.add(bone);
  if (hash2(seed, 3) > 0.35) {
    const joint = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), boneMat);
    joint.position.set(long * 0.45, 0.04, 0);
    group.add(joint);
  }
  if (hash2(seed, 4) > 0.5) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(0.1, 0.012, 4, 8, Math.PI),
      boneMat,
    );
    rib.rotation.x = Math.PI / 2;
    rib.position.set(-0.05, 0.05, 0.05);
    group.add(rib);
  }
  group.position.set(x, y, z);
  group.rotation.y = hash2(seed, 5) * Math.PI * 2;
  return group;
}

function makeRockChunk(x, z, y, seed) {
  const geos = [
    new THREE.DodecahedronGeometry(1, 0),
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.TetrahedronGeometry(1, 0),
  ];
  const colors = [0x8a8f98, 0x6b6560, 0x9aa0a8, 0x5c5854, 0xa8a29a];
  const mesh = new THREE.Mesh(
    geos[Math.floor(hash2(seed, 1) * geos.length) % geos.length],
    new THREE.MeshLambertMaterial({
      color: colors[Math.floor(hash2(seed, 2) * colors.length) % colors.length],
    }),
  );
  const s = 0.12 + hash2(seed, 3) * 0.55;
  mesh.position.set(x, y + s * 0.25, z);
  mesh.rotation.set(hash2(seed, 4) * 1.2, hash2(seed, 5) * Math.PI * 2, hash2(seed, 6) * 0.8);
  mesh.scale.set(
    s * (0.7 + hash2(seed, 7) * 0.7),
    s * (0.4 + hash2(seed, 8) * 0.7),
    s * (0.7 + hash2(seed, 9) * 0.7),
  );
  return mesh;
}

/**
 * Scatter dead wood, plastic trash, scrap electronics, bones and extra rocks
 * in irregular clusters (not a uniform lattice).
 */
function makeEastDebris(root, markSolid) {
  const counts = {
    wood: 0,
    plastic: 0,
    scrap: 0,
    bone: 0,
    rock: 0,
  };
  const targets = {
    wood: 95,
    plastic: 120,
    scrap: 70,
    bone: 85,
    rock: 160,
  };
  // Candidate samples with jittered cells → irregular accept/reject + cluster boost.
  const step = 1.55;
  const nx = Math.ceil((GROUND_SPLIT_X - GROUND_EAST_X) / step);
  const nz = Math.ceil((GROUND_NORTH_Z - GROUND_SOUTH_Z) / step);
  let seed = 0;
  for (let ix = 0; ix < nx; ix += 1) {
    for (let iz = 0; iz < nz; iz += 1) {
      seed += 1;
      // Skip many cells → sparse irregular coverage.
      if (hash2(ix * 1.7, iz * 2.3) < 0.52) continue;
      const cluster = hash2(ix * 0.2, iz * 0.2) > 0.78;
      const nInCell = cluster ? 2 + Math.floor(hash2(iz, ix) * 3) : 1;
      for (let k = 0; k < nInCell; k += 1) {
        const x = GROUND_EAST_X + (ix + hash2(seed + k, ix)) * step
          + (hash2(seed, k + 3) - 0.5) * step;
        const z = GROUND_SOUTH_Z + (iz + hash2(iz, seed + k)) * step
          + (hash2(k + 9, seed) - 0.5) * step;
        if (!eastClearForProp(x, z)) continue;
        const kind = eastTerrainKind(x, z);
        const y = eastTerrainHeight(x, z);
        const roll = hash2(seed + k * 11, ix + iz);
        let type = null;
        // Biome-biased but still mixed so distributions stay irregular.
        if (kind === 'rock') {
          if (roll < 0.55) type = 'rock';
          else if (roll < 0.7) type = 'bone';
          else if (roll < 0.85) type = 'scrap';
          else type = 'wood';
        } else if (kind === 'sand') {
          if (roll < 0.35) type = 'plastic';
          else if (roll < 0.55) type = 'bone';
          else if (roll < 0.75) type = 'scrap';
          else if (roll < 0.9) type = 'wood';
          else type = 'rock';
        } else if (kind === 'mud') {
          if (roll < 0.3) type = 'wood';
          else if (roll < 0.55) type = 'plastic';
          else if (roll < 0.75) type = 'bone';
          else if (roll < 0.9) type = 'scrap';
          else type = 'rock';
        } else {
          // grass
          if (roll < 0.25) type = 'wood';
          else if (roll < 0.45) type = 'plastic';
          else if (roll < 0.6) type = 'scrap';
          else if (roll < 0.78) type = 'bone';
          else type = 'rock';
        }
        if (!type || counts[type] >= targets[type]) continue;
        let mesh = null;
        const s = seed * 17 + k * 31 + ix * 3 + iz;
        if (type === 'wood') mesh = makeDeadWood(x, z, y, s);
        else if (type === 'plastic') mesh = makePlasticTrash(x, z, y, s);
        else if (type === 'scrap') mesh = makeScrapElectronics(x, z, y, s);
        else if (type === 'bone') mesh = makeAnimalBones(x, z, y, s);
        else mesh = makeRockChunk(x, z, y, s);
        finishProp(mesh, markSolid);
        root.add(mesh);
        counts[type] += 1;
      }
    }
  }
  return counts;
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
  // East yard: uneven multi-biome terrain (replaces flat green plane).
  makeEastTerrain(root, markSolid);
  makeGrassField(root, markSolid);
  makeEastDebris(root, markSolid);
  makeWestDirtStones(root, markSolid);
  makeSeaAndCliff(root, markSolid);

  return { root, extents: outdoorExtents() };
}
