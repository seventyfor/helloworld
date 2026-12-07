import test from 'node:test';
import assert from 'node:assert/strict';
import { circleHits, blockersForFloor, dropTowardFloor, resolveLanding, slide } from './collide.js';

const room1 = {
  floor: 0,
  hingeX: 15,
  hingeZ: 5,
  closedDirX: 1,
  leafW: 1,
  open: false,
  openAngle: Math.PI / 2,
};

test('a closed door blocks its opening and an open door swings clear', () => {
  const closed = blockersForFloor(0, [room1]);
  assert.equal(circleHits(15.5, 5.12, closed), true);
  const open = blockersForFloor(0, [{ ...room1, open: true }]);
  assert.equal(circleHits(15.5, 5.12, open), false);
  assert.equal(circleHits(15, 4.5, open), true);
  assert.equal(circleHits(15, 4.5, closed), false);
});

test('an open sideways door still lets the body through the opening', () => {
  const door = {
    floor: 0, hingeX: 15, hingeZ: 5, closedDirX: 1, leafW: 1.08, open: true, openAngle: Math.PI / 2,
  };
  let x = 15.54;
  let z = 6.2;
  for (let i = 0; i < 20; i += 1) {
    const next = slide(x, z, 0, -0.2, 0, [door]);
    x = next.x;
    z = next.z;
  }
  assert.ok(z < 4.5, `expected to pass the sideways door, still at z=${z}`);
});

test('gravity drops onto the floor underfoot and through empty space', () => {
  assert.equal(dropTowardFloor(5, true, 1), 5);
  assert.ok(dropTowardFloor(7, true, 0.1) < 7);
  assert.ok(dropTowardFloor(7, true, 0.1) >= 5);
  assert.ok(dropTowardFloor(2, false, 0.5) < 2);
});

test('a landing inside a wall is nudged, and one outside the building is refused', () => {
  const open = resolveLanding(10, 2.5, 6.2, []);
  assert.equal(open.ok, true);
  assert.equal(open.nudged, false);
  assert.equal(open.y, 5);
  const buried = resolveLanding(10, 5, 5, []);
  assert.equal(buried.ok, true);
  assert.equal(buried.nudged, true);
  assert.ok(Math.hypot(buried.x - 10, buried.z - 5) < 1.25);
  assert.equal(circleHits(buried.x, buried.z, blockersForFloor(1, [])), false);
  assert.equal(resolveLanding(25, 2, 5, []).ok, false);
  assert.equal(resolveLanding(10, 2.5, -3, []).reason, 'outside');
});

test('the middle of a room is not inside a wall', () => {
  const segs = blockersForFloor(1, []);
  assert.equal(circleHits(10, 2.5, segs), false);
  assert.equal(circleHits(10, 7.5, segs), false);
  assert.equal(circleHits(0.1, 7.5, segs), true);
});
