import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { keepLargestCorridorMatch, labelCounterparts, overlappingRooms, transferTarget } from './rooms.js';

test('each corridor keeps only the region it overlaps the most', () => {
  const { rows } = keepLargestCorridorMatch([
    { realFloor: 1, realRoom: 'a', anchorFloor: 1, anchorRoom: 4, volume: 10 },
    { realFloor: 1, realRoom: 'a', anchorFloor: 1, anchorRoom: 5, volume: 40 },
    { realFloor: 1, realRoom: 'b', anchorFloor: 1, anchorRoom: 5, volume: 30 },
    { realFloor: 1, realRoom: 'b', anchorFloor: 1, anchorRoom: 6, volume: 20 },
    { realFloor: 1, realRoom: 1, anchorFloor: 1, anchorRoom: 1, volume: 100 },
  ]);
  const corridors = rows.filter((row) => row.realRoom === 'a' || row.realRoom === 'b');
  assert.deepEqual(
    corridors.map((row) => [row.realRoom, row.anchorRoom]).sort(),
    [['a', 5], ['b', 6]],
  );
  assert.ok(rows.some((row) => row.realRoom === 1 && row.anchorRoom === 1));
});

test('coincident buildings pair each room and corridor segment with itself', () => {
  const rows = overlappingRooms(new THREE.Matrix4(), new THREE.Matrix4());
  assert.equal(rows.length, 33);
  assert.ok(rows.every((row) => row.full));
  assert.ok(rows.every((row) => row.realFloor === row.anchorFloor && row.realRoom === row.anchorRoom));
  const corridor = rows.filter((row) => row.realRoom === 'a' && row.realFloor === 1);
  assert.deepEqual(corridor.map((row) => row.anchorRoom), ['a']);
});

test('a separated anchor lists every space as outside', () => {
  const away = new THREE.Matrix4().makeTranslation(80, 0, 0);
  const rows = overlappingRooms(new THREE.Matrix4(), away);
  assert.ok(rows.length >= 66);
  assert.ok(rows.every((row) => row.extent === '在外'));
  assert.ok(rows.some((row) => row.realRoom === 2 && row.anchorRoom == null));
  assert.ok(rows.some((row) => row.anchorRoom === 2 && row.realRoom == null));
});

test('room 2 overlap on one side is marked partial left or right', () => {
  const shifted = new THREE.Matrix4().makeTranslation(5, 0, 0);
  const rows = overlappingRooms(new THREE.Matrix4(), shifted);
  const room2 = rows.filter((row) => row.realRoom === 2 && row.anchorRoom != null);
  assert.ok(room2.some((row) => row.extent === '部分右'));
  assert.ok(room2.some((row) => row.extent.includes('部分左') && row.extent.includes('部分右')));
  assert.ok(rows.some((row) => row.extent === '在外'));
  assert.equal(labelCounterparts(rows, 1, 2, false), '1-2右 1-3右');
  assert.equal(labelCounterparts(rows, 1, 1, false), '1-2左');
  assert.deepEqual(transferTarget(rows, 1, 2, 7, false), { floor: 1, room: 2, side: '右' });
  assert.deepEqual(transferTarget(rows, 1, 2, 12, false), { floor: 1, room: 3, side: '' });
  assert.deepEqual(transferTarget(rows, 1, 1, 2.5, false), { floor: 1, room: 2, side: '左' });
});
