import * as THREE from 'three';

/** Single-room Chinese-style jailer hut, 15 m south of the main building's south face. */
export const HUT_CENTER_X = 10;
export const HUT_CENTER_Z = -15;
export const HUT_SIZE = 5.2;
export const HUT_WALL_H = 2.8;
export const HUT_FLOOR_Y = 0.12;

export function jailerHutSpawn() {
  // Just outside the north door, facing the three-storey building (+Z).
  return {
    x: HUT_CENTER_X,
    y: 0,
    z: HUT_CENTER_Z + HUT_SIZE / 2 + 1.15,
    yaw: 0,
  };
}

export function jailerHutView() {
  return {
    pos: [HUT_CENTER_X - 7, 9, HUT_CENTER_Z - 9],
    target: [HUT_CENTER_X, 1.6, HUT_CENTER_Z],
  };
}

function box(w, h, d, color, x, y, z, markSolid, group) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshLambertMaterial({ color }),
  );
  mesh.position.set(x, y, z);
  markSolid?.(mesh);
  group.add(mesh);
  return mesh;
}

/**
 * Compact 中式古风 single room: raised stone base, red pillars, white walls,
 * dark timber frame, grey tiled gable roof, north-facing door toward the prison.
 */
export function createJailerHut({ markSolid, markVisual } = {}) {
  const group = new THREE.Group();
  group.name = 'jailer-hut';
  group.position.set(HUT_CENTER_X, 0, HUT_CENTER_Z);

  const half = HUT_SIZE / 2;
  const wood = 0x4a321c;
  const red = 0x8b1e1e;
  const plaster = 0xf3e6c8;
  const tile = 0x5a5f66;
  const stone = 0x7a756c;
  const gold = 0xc2a35a;

  // Raised stone platform.
  box(HUT_SIZE + 0.9, 0.28, HUT_SIZE + 0.9, stone, 0, 0.14, 0, markSolid, group);
  box(HUT_SIZE + 0.35, 0.12, HUT_SIZE + 0.35, 0x6b6660, 0, 0.3, 0, markSolid, group);

  const floorY = HUT_FLOOR_Y + 0.28;
  // Floor boards.
  box(HUT_SIZE - 0.15, 0.08, HUT_SIZE - 0.15, 0x6b4a2e, 0, floorY, 0, markSolid, group);

  // Four corner pillars.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(0.22, HUT_WALL_H, 0.22, red,
        sx * (half - 0.2), floorY + HUT_WALL_H / 2, sz * (half - 0.2),
        markSolid, group);
    }
  }

  // Walls (with north door opening).
  const wallT = 0.12;
  const wallY = floorY + HUT_WALL_H / 2;
  // South / East / West solid walls.
  box(HUT_SIZE - 0.3, HUT_WALL_H, wallT, plaster, 0, wallY, -half + wallT / 2, markSolid, group);
  box(wallT, HUT_WALL_H, HUT_SIZE - 0.3, plaster, half - wallT / 2, wallY, 0, markSolid, group);
  box(wallT, HUT_WALL_H, HUT_SIZE - 0.3, plaster, -(half - wallT / 2), wallY, 0, markSolid, group);
  // North wall with door gap (~1.1 m).
  const doorW = 1.15;
  const wing = (HUT_SIZE - 0.3 - doorW) / 2;
  box(wing, HUT_WALL_H, wallT, plaster, -(doorW / 2 + wing / 2), wallY, half - wallT / 2, markSolid, group);
  box(wing, HUT_WALL_H, wallT, plaster, doorW / 2 + wing / 2, wallY, half - wallT / 2, markSolid, group);
  // Lintel over the door.
  box(doorW + 0.2, 0.22, wallT + 0.04, wood, 0, floorY + HUT_WALL_H - 0.2, half - wallT / 2, markSolid, group);

  // Timber door leaf (slightly ajar).
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(doorW * 0.92, HUT_WALL_H - 0.35, 0.06),
    new THREE.MeshLambertMaterial({ color: 0x5c3317 }),
  );
  door.position.set(-doorW * 0.35, floorY + (HUT_WALL_H - 0.35) / 2, half + 0.02);
  door.rotation.y = -0.35;
  markSolid?.(door);
  group.add(door);
  // Door studs.
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 2; c += 1) {
      const stud = new THREE.Mesh(
        new THREE.SphereGeometry(0.035, 8, 6),
        new THREE.MeshLambertMaterial({ color: gold }),
      );
      stud.position.set(-0.18 + c * 0.22, -0.55 + r * 0.55, 0.04);
      door.add(stud);
      markSolid?.(stud);
    }
  }

  // Window lattices on east/west.
  for (const sx of [-1, 1]) {
    box(0.04, 0.9, 0.9, wood, sx * (half - 0.02), floorY + 1.55, 0, markSolid, group);
    for (let i = -1; i <= 1; i += 1) {
      box(0.03, 0.85, 0.03, wood, sx * (half - 0.02), floorY + 1.55, i * 0.28, markSolid, group);
      box(0.03, 0.03, 0.85, wood, sx * (half - 0.02), floorY + 1.55 + i * 0.28, 0, markSolid, group);
    }
  }

  // Eaves beam.
  box(HUT_SIZE + 0.55, 0.16, HUT_SIZE + 0.55, wood, 0, floorY + HUT_WALL_H + 0.05, 0, markSolid, group);

  // Grey tiled gable roof (two slabs).
  const roofLen = HUT_SIZE + 1.1;
  const roofW = half + 0.55;
  const roofH = 1.35;
  for (const side of [-1, 1]) {
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(roofLen, 0.1, roofW * 1.15),
      new THREE.MeshLambertMaterial({ color: tile }),
    );
    slab.position.set(0, floorY + HUT_WALL_H + 0.55, side * (roofW * 0.42));
    slab.rotation.x = side * 0.48;
    markSolid?.(slab);
    group.add(slab);
  }
  // Ridge.
  box(roofLen + 0.15, 0.18, 0.22, 0x3f4348, 0, floorY + HUT_WALL_H + roofH * 0.72, 0, markSolid, group);
  // Ridge ends.
  for (const sx of [-1, 1]) {
    box(0.25, 0.35, 0.35, tile, sx * (roofLen / 2 - 0.1), floorY + HUT_WALL_H + roofH * 0.72, 0, markSolid, group);
  }

  // Simple interior plank bed + table for a single room feel.
  box(1.9, 0.35, 0.85, 0x6b4a2e, -1.2, floorY + 0.25, -1.3, markSolid, group);
  box(0.7, 0.55, 0.7, wood, 1.3, floorY + 0.35, -1.2, markSolid, group);

  // Name plaque above door.
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(1.0, 0.28, 0.05),
    new THREE.MeshLambertMaterial({ color: 0x3a1d0f }),
  );
  plaque.position.set(0, floorY + HUT_WALL_H - 0.55, half + 0.08);
  markSolid?.(plaque);
  group.add(plaque);

  const pick = new THREE.Mesh(
    new THREE.BoxGeometry(HUT_SIZE + 1, HUT_WALL_H + 2, HUT_SIZE + 1),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  pick.position.set(0, floorY + 1.5, 0);
  pick.userData = { type: 'jailer-hut' };
  markVisual?.(pick);
  group.add(pick);

  return {
    group,
    pick,
    spawn: jailerHutSpawn(),
    view: jailerHutView(),
  };
}
