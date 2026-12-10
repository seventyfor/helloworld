import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  INNER_RING_R, OUTER_RING_R, TOWER_BASE_Y, TOWER_CENTER_X, TOWER_CENTER_Z,
  TOWER_FLOOR_H, TOWER_FLOORS, pointOn,
} from './tower.js';
import {
  listTowerRegions, overlappingTowerRegions, parseTowerRegionLabel, towerRegionAt,
  towerRegionLabel, towerRegionSpot, TOWER_ZONES,
} from './towerRegions.js';

test('each floor has four flash regions', () => {
  const all = listTowerRegions();
  assert.equal(all.length, TOWER_FLOORS * TOWER_ZONES.length);
  assert.equal(towerRegionLabel(3, 'platform'), '3-平台');
  assert.deepEqual(parseTowerRegionLabel('7-楼道'), { floor: 7, zone: 'corridor', label: '7-楼道' });
});

test('region classification splits inner / outer / corridor / platform', () => {
  const y = TOWER_BASE_Y + 2 * TOWER_FLOOR_H;
  const inner = towerRegionAt(TOWER_CENTER_X, TOWER_CENTER_Z, y);
  assert.equal(inner.zone, 'inner');
  assert.equal(inner.label, '3-内圈');

  const outer = towerRegionAt(
    TOWER_CENTER_X,
    TOWER_CENTER_Z - (INNER_RING_R + OUTER_RING_R) * 0.5,
    y,
  );
  assert.equal(outer.zone, 'outer');

  const platform = towerRegionSpot(2, 'platform');
  const atPlat = towerRegionAt(platform.x, platform.z, platform.y + 0.2);
  assert.equal(atPlat.zone, 'platform');

  const corridor = towerRegionSpot(2, 'corridor');
  const atCor = towerRegionAt(corridor.x, corridor.z, corridor.y);
  assert.equal(atCor.zone, 'corridor');
});

test('flash spots land in the requested zone', () => {
  for (const zone of TOWER_ZONES) {
    const spot = towerRegionSpot(1, zone);
    const hit = towerRegionAt(spot.x, spot.z, spot.y + 0.05);
    assert.equal(hit?.zone, zone, zone);
    assert.equal(hit?.floor, 1);
  }
});

test('tower overlap keeps inner and outer distinct from corridor kernels', () => {
  const id = new THREE.Matrix4();
  const rows = overlappingTowerRegions(id, id);
  assert.ok(rows.some((r) => r.realRoom === '内圈' && r.anchorRoom === '内圈'));
  assert.ok(rows.some((r) => r.realRoom === '外圈' && r.anchorRoom === '外圈'));
  assert.ok(rows.some((r) => r.realRoom === '楼道' && r.anchorRoom === '楼道'));
  assert.ok(rows.some((r) => r.realRoom === '平台' && r.anchorRoom === '平台'));
  // Same-floor corridor must not claim the inner-room pairing.
  assert.equal(
    rows.filter((r) => r.realFloor === 1 && r.realRoom === '楼道' && r.anchorRoom === '内圈').length,
    0,
  );
});
