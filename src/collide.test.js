import test from 'node:test';
import assert from 'node:assert/strict';
import { circleHits, blockersForFloor, dropTowardFloor } from './collide.js';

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

test('gravity drops onto the floor underfoot and through empty space', () => {
  assert.equal(dropTowardFloor(5, true, 1), 5);
  assert.ok(dropTowardFloor(7, true, 0.1) < 7);
  assert.ok(dropTowardFloor(7, true, 0.1) >= 5);
  assert.ok(dropTowardFloor(2, false, 0.5) < 2);
});

test('the middle of a room is not inside a wall', () => {
  const segs = blockersForFloor(1, []);
  assert.equal(circleHits(10, 2.5, segs), false);
  assert.equal(circleHits(10, 7.5, segs), false);
  assert.equal(circleHits(0.1, 7.5, segs), true);
});
