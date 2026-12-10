import test from 'node:test';
import assert from 'node:assert/strict';
import {
  circleHits, blockersForFloor, dropTowardFloor, resolveLanding, shoveFromCircle,
  shoveFromSegments, slide, slideSegments, SIDE_GATE_W, SIDE_GATE_Z, stepIntoRegion,
  yawWithClearance,
} from './collide.js';

const room1 = {
  floor: 0,
  hingeX: 15,
  hingeZ: 5,
  closedDirX: 1,
  leafW: 1,
  open: false,
  openAngle: Math.PI / 2,
};

test('a shell 1.2 metres wide cannot use a door narrower than that', () => {
  const wide = {
    floor: 0, hingeX: 5, hingeZ: 10, closedDirX: 1, leafW: 1.28, width: 1.3,
    open: true, openAngle: -Math.PI / 2,
  };
  const narrow = { ...wide, leafW: 1.08, width: 1.1 };
  const center = 5 + 1.28 / 2;
  assert.equal(circleHits(center, 10, blockersForFloor(0, [narrow], { minOpening: 1.2 }), 0.6), true);
  assert.equal(circleHits(center, 10, blockersForFloor(0, [wide], { minOpening: 1.2 }), 0.6), false);
});

test('a kinematic body shoves the doll and stays where it is', () => {
  const shoved = shoveFromCircle(0.2, 0, 0, 0, 1);
  assert.ok(shoved.pushed);
  assert.ok(Math.hypot(shoved.x, shoved.z) >= 1 - 1e-6);
  const clear = shoveFromCircle(2, 0, 0, 0, 1);
  assert.equal(clear.pushed, false);
  assert.equal(clear.x, 2);
  const door = shoveFromSegments(15.5, 5.02, blockersForFloor(0, [room1]), 0.18);
  assert.ok(door.pushed);
  assert.equal(circleHits(door.x, door.z, blockersForFloor(0, [room1])), false);
});

test('a closed door blocks its opening and an open door swings clear', () => {
  const closed = blockersForFloor(0, [room1]);
  assert.equal(circleHits(15.5, 5.12, closed), true);
  const open = blockersForFloor(0, [{ ...room1, open: true }]);
  assert.equal(circleHits(15.5, 5.12, open), false);
  assert.equal(circleHits(15, 4.5, open), true);
  assert.equal(circleHits(14.2, 4.5, closed), false);
});

test('ground-floor rooms 1 and 2 connect through the full-height opening', () => {
  const walls = blockersForFloor(0, []);
  assert.equal(circleHits(15, 2.5, walls), false);
  assert.equal(circleHits(15, 0.1, walls), true);
  assert.equal(circleHits(15, 0.8, walls), false);
  assert.equal(circleHits(15, 4.2, walls), false);
  assert.equal(circleHits(15, 4.9, walls), true);
  assert.equal(circleHits(15, 2.5, blockersForFloor(1, [])), true);
  let x = 16.2;
  let z = 2.5;
  for (let i = 0; i < 20; i += 1) {
    const next = slide(x, z, -0.2, 0, 0, []);
    x = next.x;
    z = next.z;
  }
  assert.ok(x < 14, `expected to walk from room 1 into room 2, still at x=${x}`);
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

test('a point inside a wall is moved toward the center of that same room', () => {
  const doorless = stepIntoRegion(5, 2.5, 1, [], { x0: 5, x1: 15, z0: 0, z1: 5 });
  assert.equal(doorless.moved, true);
  assert.ok(doorless.x > 5 && doorless.x < 15);
  assert.ok(doorless.z > 0 && doorless.z < 5);
  const clear = stepIntoRegion(10, 2.5, 1, [], { x0: 5, x1: 15, z0: 0, z1: 5 });
  assert.equal(clear.moved, false);
  assert.equal(clear.x, 10);
});

test('a facing into a wall turns toward the open room', () => {
  const yaw = yawWithClearance(15.25, 2.5, Math.PI / 2, 1, [], { x: 17.5, z: 2.5 });
  assert.ok(-Math.sin(yaw) > 0);
});

test('gravity drops onto the floor underfoot and through empty space', () => {
  assert.equal(dropTowardFloor(5, true, 1), 5);
  assert.ok(dropTowardFloor(7, true, 0.1) < 7);
  assert.ok(dropTowardFloor(7, true, 0.1) >= 5);
  assert.ok(dropTowardFloor(2, false, 0.5) < 2);
});

test('outside gravity does not snap a falling body up to y=0', () => {
  const mid = dropTowardFloor(-10, false, 0.1);
  assert.ok(mid < -10, `expected to keep falling, got ${mid}`);
  assert.ok(mid > -30);
  // Deep fall bottoms out at the outdoor clamp, not floor 0.
  assert.equal(dropTowardFloor(-40, false, 1), -30);
});

test('a landing keeps the exact spot, even when it sits in a wall', () => {
  const open = resolveLanding(10, 2.5, 6.2);
  assert.equal(open.ok, true);
  assert.deepEqual([open.x, open.z, open.y], [10, 2.5, 5]);
  const buried = resolveLanding(10, 5, 5);
  assert.equal(buried.ok, true);
  assert.deepEqual([buried.x, buried.z, buried.y], [10, 5, 5]);
  assert.equal(resolveLanding(25, 2, 5).ok, false);
  assert.equal(resolveLanding(10, 2.5, -3).reason, 'outside');
});

test('the middle of a room is not inside a wall', () => {
  const segs = blockersForFloor(1, []);
  assert.equal(circleHits(10, 2.5, segs), false);
  assert.equal(circleHits(10, 7.5, segs), false);
  assert.equal(circleHits(0.1, 7.5, segs), true);
});

test('closed side gates block the east/west openings; open gates allow transit', () => {
  // World X: 0 = east, 20 = west.
  const closed = blockersForFloor(0, [], { sideGates: { west: false, east: false } });
  assert.equal(circleHits(0.05, SIDE_GATE_Z, closed), true);
  assert.equal(circleHits(19.95, SIDE_GATE_Z, closed), true);
  const opened = blockersForFloor(0, [], { sideGates: { west: true, east: true } });
  assert.equal(circleHits(0.05, SIDE_GATE_Z, opened), false);
  assert.equal(circleHits(19.95, SIDE_GATE_Z, opened), false);
  // Still solid away from the gate span.
  assert.equal(circleHits(0.05, 1.0, opened), true);
  assert.ok(SIDE_GATE_W >= 2);
  let x = -0.4;
  let z = SIDE_GATE_Z;
  for (let i = 0; i < 20; i += 1) {
    const next = slideSegments(x, z, 0.2, 0, opened, 0.18);
    x = next.x;
    z = next.z;
  }
  assert.ok(x > 0.5, `expected to walk in through the open east gate, still at x=${x}`);
});

test('open side gates allow indoor slide to exit past the building AABB', () => {
  const opts = { sideGates: { west: true, east: true }, allowSideExit: true };
  let x = 19.5;
  let z = SIDE_GATE_Z;
  for (let i = 0; i < 20; i += 1) {
    const next = slide(x, z, 0.2, 0, 0, [], opts);
    x = next.x;
    z = next.z;
  }
  assert.ok(x > 20, `expected to walk out the open west gate, still at x=${x}`);
  // Closed gates still clamp inside.
  const stuck = slide(19.5, SIDE_GATE_Z, 0.5, 0, 0, [], {
    sideGates: { west: false, east: false },
    allowSideExit: true,
  });
  assert.ok(stuck.x < 20, `closed west gate should not exit, got x=${stuck.x}`);
});
