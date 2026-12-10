import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GROUND_EAST_X, GROUND_WEST_X, GROUND_NORTH_Z, GROUND_SOUTH_Z, GROUND_SPLIT_X,
  WELL_EAST_X, WELL_WEST_X, WEST_GATE_X, WEST_GATE_Z, EAST_GATE_X,
  EAST_GATE_Z, EAST_TERRAIN_KINDS, GRASS_HEIGHT, GRASS_STEP,
  clampToOutdoor, eastTerrainHeight, eastTerrainKind, outdoorGroundHeight,
  outdoorWestGateSpawn, pointOnOutdoorGround, slideInWell,
} from './grounds.js';
import {
  TOWER_OUTER_FLOOR_CODES, TOWER_WEST_GATE_CODE, codesMatch, outerDoorCodeForFloor,
} from './outdoors.js';
import { TOWER_CENTER_X, TOWER_CENTER_Z, TOWER_RADIUS } from './tower.js';

test('outdoor extents match the design distances', () => {
  assert.equal(GROUND_EAST_X, EAST_GATE_X - 5);
  assert.equal(GROUND_WEST_X, WELL_WEST_X + 75);
  assert.equal(GROUND_NORTH_Z, WEST_GATE_Z + 75);
  assert.equal(GROUND_SOUTH_Z, WEST_GATE_Z - 75);
  assert.equal(GROUND_SPLIT_X, WEST_GATE_X + 15);
  assert.ok(WELL_EAST_X < WELL_WEST_X);
});

test('east lawn grass is tall and densely spaced enough to screen view', () => {
  assert.ok(GRASS_HEIGHT >= 1.2);
  assert.ok(GRASS_STEP <= 0.25);
});

test('east yard has irregular multi-biome coverage and uneven height', () => {
  const seen = new Set();
  let minH = Infinity;
  let maxH = -Infinity;
  for (let i = 0; i < 500; i += 1) {
    const x = GROUND_EAST_X + 1 + (i % 40) * ((GROUND_SPLIT_X - GROUND_EAST_X - 2) / 40);
    const z = GROUND_SOUTH_Z + 2 + Math.floor(i / 40) * ((GROUND_NORTH_Z - GROUND_SOUTH_Z - 4) / 13);
    const kind = eastTerrainKind(x, z);
    if (kind) seen.add(kind);
    const h = eastTerrainHeight(x, z);
    minH = Math.min(minH, h);
    maxH = Math.max(maxH, h);
  }
  for (const k of EAST_TERRAIN_KINDS) {
    assert.ok(seen.has(k), `missing biome ${k}`);
  }
  assert.ok(maxH - minH > 0.2, 'east yard should be uneven');
  // Gate approach stays walkable / nearly flat.
  assert.ok(Math.abs(outdoorGroundHeight(EAST_GATE_X - 1.2, EAST_GATE_Z)) < 0.08);
  // West dirt remains flat.
  assert.equal(outdoorGroundHeight(GROUND_SPLIT_X + 5, WEST_GATE_Z), 0);
});

test('west gate spawn sits just outside on the dirt side', () => {
  const spot = outdoorWestGateSpawn();
  assert.ok(spot.x > WEST_GATE_X);
  assert.ok(spot.x < GROUND_SPLIT_X);
  assert.equal(pointOnOutdoorGround(spot.x, spot.z), true);
});

test('clamp keeps yard bounds but leaves the well open', () => {
  const mid = clampToOutdoor(55, 7.5, 0.2);
  assert.equal(mid.x, 55);
  assert.equal(mid.z, 7.5);
  const west = clampToOutdoor(200, 7.5, 0.2);
  assert.ok(west.x < 200);
});

test('36-digit west gate code is nine outer-door codes joined', () => {
  assert.equal(TOWER_OUTER_FLOOR_CODES.length, 9);
  assert.equal(TOWER_WEST_GATE_CODE.length, 36);
  assert.equal(TOWER_WEST_GATE_CODE, TOWER_OUTER_FLOOR_CODES.join(''));
  assert.equal(outerDoorCodeForFloor(1), '7384');
  assert.equal(outerDoorCodeForFloor(9), '6301');
  assert.equal(codesMatch('7384', '7384'), true);
  assert.equal(codesMatch('73 84', '7384'), true);
});

test('well-floor slide cannot walk through the tower outer shell', () => {
  const bodyR = 0.18;
  const startR = TOWER_RADIUS + bodyR + 0.4;
  const x0 = TOWER_CENTER_X + startR;
  const z0 = TOWER_CENTER_Z;
  let x = x0;
  let z = z0;
  for (let i = 0; i < 30; i += 1) {
    const next = slideInWell(x, z, -0.25, 0, bodyR);
    x = next.x;
    z = next.z;
  }
  const r = Math.hypot(x - TOWER_CENTER_X, z - TOWER_CENTER_Z);
  assert.ok(r >= TOWER_RADIUS + bodyR + 0.04, `walked into shell, r=${r}`);
});
