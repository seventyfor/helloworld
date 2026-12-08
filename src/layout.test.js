import test from 'node:test';
import assert from 'node:assert/strict';
import { ROOMS, areaLabel, doorPlacement, openingSpan, placeSpots, regionAt, wallMarkX } from './layout.js';

const room = (n) => ROOMS.find((item) => item.room === n);

test('floors 2 and 3 of room 2 line up with room 5', () => {
  const south = room(2);
  const north = room(5);
  for (const floor of [1, 2]) {
    assert.deepEqual(
      openingSpan(doorPlacement(floor, south)),
      openingSpan(doorPlacement(floor, north)),
    );
  }
});

test('the ground-floor room 6 door is 1.3 metres wide', () => {
  const span = openingSpan(doorPlacement(0, room(6)));
  assert.ok(Math.abs(span[1] - span[0] - 1.3) < 1e-6);
});

test('the ground-floor 1-2 door stays the full 5 metre leaf', () => {
  const span = openingSpan(doorPlacement(0, room(2)));
  assert.deepEqual(span, [5, 10]);
});

test('a wall point belongs to one 5 metre cell', () => {
  assert.equal(regionAt(5, 2.5).id, '2左');
  assert.equal(regionAt(12.5, 2.5).id, '2右');
  assert.equal(regionAt(2.5, 7.5).id, 'I');
  assert.equal(regionAt(7.5, 7.5).id, 'II');
  assert.equal(regionAt(12.5, 7.5).id, 'III');
  assert.equal(regionAt(17.5, 7.5).id, 'IV');
  assert.equal(regionAt(-1, 2), null);
});

test('a body center reports the 5 metre cell it stands in', () => {
  assert.equal(areaLabel(7.5, 2.5, 0.5), '1-2左');
  assert.equal(areaLabel(12.5, 2.5, 5.5), '2-2右');
  assert.equal(areaLabel(2.5, 7.5, 0.5), '1-I');
  assert.equal(areaLabel(7.5, 7.5, 5.5), '2-II');
  assert.equal(areaLabel(12.5, 7.5, 10.5), '3-III');
  assert.equal(areaLabel(17.5, 7.5, 0.5), '1-IV');
  assert.equal(areaLabel(17.5, 12.5, 10.5), '3-7');
  assert.equal(areaLabel(2.5, 5, 0.5), '1-I');
  assert.equal(areaLabel(-1, 7, 0.5), '楼外');
});

test('place labels sit on the center of each 5 metre cell', () => {
  const spots = placeSpots();
  const west = spots.find((spot) => spot.value === '2-2左');
  const east = spots.find((spot) => spot.value === '2-2右');
  const corridor = spots.find((spot) => spot.value === '1-I');
  assert.deepEqual([west.x, west.z, west.floor], [7.5, 2.5, 2]);
  assert.deepEqual([east.x, east.z, east.floor], [12.5, 2.5, 2]);
  assert.deepEqual([corridor.x, corridor.z, corridor.floor], [2.5, 7.5, 1]);
  assert.equal(spots.length, 36);
});

test('the ground-floor room 2 mark sits on the solid wall beside the wide door', () => {
  const room = ROOMS.find((item) => item.room === 2);
  const mark = wallMarkX(room, openingSpan(doorPlacement(0, room)));
  assert.ok(mark > 10 && mark < 15);
});

test('upper room 2 doors moved west of the old 9.5..10.5 opening', () => {
  const span = openingSpan(doorPlacement(1, room(2)));
  assert.ok(span[1] < 10.5);
  assert.ok(Math.abs(span[1] - span[0] - 1.1) < 1e-6);
});
