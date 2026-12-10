import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INNER_RING_R, TOWER_BASE_Y, TOWER_CENTER_X, TOWER_CENTER_Z, TOWER_FLOOR_H,
} from './tower.js';
import {
  TOWER_SEAL_DIRS, TOWER_SEAL_EDGE_INSET, TOWER_SEAL_SLOTS, TOWER_SEAL_SPOT_R,
  listTowerSealPads, nextTowerSealDir, towerSealPadPose, towerSealYawForDir,
} from './towerSeal.js';

test('each floor has five seal pads: center + four edges', () => {
  const pads = listTowerSealPads();
  assert.equal(pads.length, 9 * 5);
  const f3 = pads.filter((p) => p.floor === 3);
  assert.deepEqual(f3.map((p) => p.slot).sort(), [...TOWER_SEAL_SLOTS].sort());
});

test('edge pads sit inside the inner ring against the wall', () => {
  for (const slot of ['north', 'east', 'south', 'west']) {
    const p = towerSealPadPose(1, slot);
    const r = Math.hypot(p.x - TOWER_CENTER_X, p.z - TOWER_CENTER_Z);
    assert.ok(r < INNER_RING_R - 0.01);
    assert.ok(r > INNER_RING_R - 0.12, 'edge spots hug the wall');
    assert.ok(Math.abs(r - (INNER_RING_R - TOWER_SEAL_EDGE_INSET)) < 1e-6);
  }
  const c = towerSealPadPose(2, 'center');
  assert.ok(Math.hypot(c.x - TOWER_CENTER_X, c.z - TOWER_CENTER_Z) < 1e-9);
  assert.equal(c.y, TOWER_BASE_Y + TOWER_FLOOR_H + 0.035);
});

test('brand spots are tiny white circles', () => {
  assert.ok(TOWER_SEAL_SPOT_R <= 0.04);
  assert.ok(TOWER_SEAL_EDGE_INSET <= 0.06);
});

test('seal directions cycle and map to yaw', () => {
  assert.equal(nextTowerSealDir('north'), 'east');
  assert.equal(nextTowerSealDir('west'), 'north');
  for (const dir of TOWER_SEAL_DIRS) {
    const yaw = towerSealYawForDir(dir);
    assert.ok(Number.isFinite(yaw));
  }
});
