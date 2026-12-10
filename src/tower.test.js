import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INNER_RING_R, NORTH, OUTER_RING_R, SOUTH, TOWER_BASE_Y, TOWER_CENTER_X, TOWER_CENTER_Z,
  TOWER_FLOOR_H, TOWER_RADIUS, dropTowardTower, landingHalfAngle, setTowerDoorOpen,
  slideTower, toCylinderTheta, towerFloorNoAt, towerSupportY,
} from './tower.js';

test('tower rings block crossing unless the matching door is open', () => {
  const y = TOWER_BASE_Y;
  const doors = [{
    ring: 'inner',
    floor: 1,
    doorCenter: Math.PI / 2,
    halfAngle: 0.2,
    open: false,
  }];
  // Walk outward across the inner ring near +Z (north door), door closed.
  const inside = TOWER_CENTER_Z + INNER_RING_R - 0.4;
  const blocked = slideTower(
    TOWER_CENTER_X, inside,
    0, 0.8,
    doors, 0.18, y,
  );
  assert.ok(Math.hypot(blocked.x - TOWER_CENTER_X, blocked.z - TOWER_CENTER_Z) < INNER_RING_R + 0.05);

  doors[0].open = true;
  const openMove = slideTower(
    TOWER_CENTER_X, inside,
    0, 0.8,
    doors, 0.18, y,
  );
  assert.ok(openMove.z > inside + 0.3);
});

test('outer shell clamps the walker inside the tower', () => {
  const y = TOWER_BASE_Y;
  const r = TOWER_RADIUS - 0.05;
  const x = TOWER_CENTER_X + r;
  const moved = slideTower(x, TOWER_CENTER_Z, 1, 0, [], 0.18, y);
  assert.ok(Math.hypot(moved.x - TOWER_CENTER_X, moved.z - TOWER_CENTER_Z) <= TOWER_RADIUS - 0.18);
});

test('support is a floor disk inside the outer ring and a landing only at the outer door', () => {
  const y0 = TOWER_BASE_Y;
  const inner = towerSupportY(TOWER_CENTER_X, TOWER_CENTER_Z, y0 + 0.2);
  assert.equal(inner, y0);

  const landHalf = landingHalfAngle();
  const landR = (OUTER_RING_R + TOWER_RADIUS) / 2;
  const landX = TOWER_CENTER_X + Math.cos(SOUTH) * landR;
  const landZ = TOWER_CENTER_Z + Math.sin(SOUTH) * landR;
  assert.equal(towerSupportY(landX, landZ, y0 + 0.2), y0);

  // Opposite side of the annulus (north) has no platform at floor height.
  const northX = TOWER_CENTER_X + Math.cos(Math.PI / 2) * landR;
  const northZ = TOWER_CENTER_Z + Math.sin(Math.PI / 2) * landR;
  const northY = towerSupportY(northX, northZ, y0 + 0.2);
  assert.notEqual(northY, y0);
});

test('cylinder theta puts north/south doors on +Z/−Z', () => {
  // CylinderGeometry: θ=0 → +Z, θ=π → −Z.
  assert.ok(Math.abs(toCylinderTheta(NORTH)) < 1e-9);
  assert.ok(Math.abs(toCylinderTheta(SOUTH) - Math.PI) < 1e-9);
});

test('stairs provide continuous ramp support between landings', () => {
  const y0 = TOWER_BASE_Y;
  const landHalf = landingHalfAngle();
  const aStart = SOUTH + landHalf + 0.4;
  const r = (OUTER_RING_R + TOWER_RADIUS) / 2;
  const x = TOWER_CENTER_X + Math.cos(aStart) * r;
  const z = TOWER_CENTER_Z + Math.sin(aStart) * r;
  const y = towerSupportY(x, z, y0 + 1);
  assert.ok(y != null);
  assert.ok(y > y0);
  assert.ok(y < y0 + TOWER_FLOOR_H);
  // Not snapped to discrete tread plateaus — continuous helix.
  const span = (SOUTH - landHalf + Math.PI * 2) - (SOUTH + landHalf);
  let u = aStart - (SOUTH + landHalf);
  if (u < 0) u += Math.PI * 2;
  const expected = y0 + (u / span) * TOWER_FLOOR_H;
  assert.ok(Math.abs(y - expected) < 0.05);
});

test('towerFloorNoAt follows absolute deck elevation', () => {
  assert.equal(towerFloorNoAt(TOWER_BASE_Y + 0.1), 1);
  assert.equal(towerFloorNoAt(TOWER_BASE_Y + TOWER_FLOOR_H + 0.1), 2);
  assert.equal(towerFloorNoAt(TOWER_BASE_Y + 8 * TOWER_FLOOR_H + 0.1), 9);
});

test('opening a tower door flips its pivot flag', () => {
  const door = { open: false, openAngle: 1, pivot: { rotation: { y: 0 } } };
  setTowerDoorOpen(door, true);
  assert.equal(door.open, true);
  assert.equal(door.pivot.rotation.y, 1);
  setTowerDoorOpen(door, false);
  assert.equal(door.open, false);
  assert.equal(door.pivot.rotation.y, 0);
});

test('gravity settles onto tower support', () => {
  const y = dropTowardTower(TOWER_CENTER_X, TOWER_CENTER_Z, TOWER_BASE_Y + 2, 0.5);
  assert.equal(y, TOWER_BASE_Y);
});
