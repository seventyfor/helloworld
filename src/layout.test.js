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

test('the ground-floor 1-2 door stays the full 5 metre leaf', () => {
  const span = openingSpan(doorPlacement(0, room(2)));
  assert.deepEqual(span, [5, 10]);
});

test('a wall point belongs to one room and can name that room', () => {
  const region = regionAt(5, 2.5);
  assert.equal(region.id, '2');
  assert.equal(regionAt(2.5, 7.5).id, 'a');
  assert.equal(regionAt(-1, 2), null);
});

test('a foot position reports the room or corridor under it', () => {
  assert.equal(areaLabel(10, 2.5, 5), '2-2');
  assert.equal(areaLabel(2.5, 7.5, 0), '1-a');
  assert.equal(areaLabel(17.5, 12.5, 10.2), '3-7');
  assert.equal(areaLabel(2.5, 5, 0), '1-a');
  assert.equal(areaLabel(-1, 7, 0), '楼外');
});

test('place labels sit on the floor center of that room or corridor', () => {
  const spots = placeSpots();
  const room = spots.find((spot) => spot.value === '2-2');
  const corridor = spots.find((spot) => spot.value === '1-a');
  assert.deepEqual([room.x, room.z, room.floor], [10, 2.5, 2]);
  assert.deepEqual([corridor.x, corridor.z, corridor.floor], [2.5, 7.5, 1]);
  assert.equal(spots.length, 33);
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
