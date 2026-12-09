import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { keepLargestCorridorMatch, labelCounterparts, mapPairedPosition, overlappingRooms, transferTarget } from './rooms.js';

test('each corridor keeps only the region it overlaps the most', () => {
  const { rows } = keepLargestCorridorMatch([
    { realFloor: 1, realRoom: 'I', anchorFloor: 1, anchorRoom: 4, volume: 10 },
    { realFloor: 1, realRoom: 'I', anchorFloor: 1, anchorRoom: 5, volume: 40 },
    { realFloor: 1, realRoom: 'II', anchorFloor: 1, anchorRoom: 5, volume: 30 },
    { realFloor: 1, realRoom: 'II', anchorFloor: 1, anchorRoom: 6, volume: 20 },
    { realFloor: 1, realRoom: 1, anchorFloor: 1, anchorRoom: 1, volume: 100 },
  ]);
  const corridors = rows.filter((row) => row.realRoom === 'I' || row.realRoom === 'II');
  assert.deepEqual(
    corridors.map((row) => [row.realRoom, row.anchorRoom]).sort(),
    [['I', 5], ['II', 6]],
  );
  assert.ok(rows.some((row) => row.realRoom === 1 && row.anchorRoom === 1));
});

test('coincident buildings pair each 5 metre cell with itself', () => {
  const rows = overlappingRooms(new THREE.Matrix4(), new THREE.Matrix4());
  const pairs = rows.filter((row) => row.extent === '对应');
  assert.equal(pairs.length, 36);
  assert.ok(pairs.every((row) => row.realFloor === row.anchorFloor && row.realRoom === row.anchorRoom));
  assert.ok(pairs.some((row) => row.realRoom === '2左'));
  assert.ok(pairs.some((row) => row.realRoom === '2右'));
  assert.ok(pairs.some((row) => row.realRoom === 'I' && row.anchorRoom === 'I'));
  assert.ok(pairs.some((row) => row.realRoom === 'IV' && row.anchorRoom === 'IV'));
  assert.equal(rows.filter((row) => row.extent === '在外').length, 0);
});

test('a partial shift keeps each cell paired with itself', () => {
  const nudged = new THREE.Matrix4().makeTranslation(1, 0, 0);
  const pairs = overlappingRooms(new THREE.Matrix4(), nudged).filter((row) => row.extent === '对应');
  assert.equal(pairs.length, 36);
  assert.ok(pairs.every((row) => row.realFloor === row.anchorFloor && row.realRoom === row.anchorRoom));
});

test('a separated anchor lists every space as outside', () => {
  const away = new THREE.Matrix4().makeTranslation(80, 0, 0);
  const rows = overlappingRooms(new THREE.Matrix4(), away);
  assert.ok(rows.length >= 72);
  assert.ok(rows.every((row) => row.extent === '在外'));
  assert.ok(rows.some((row) => row.realRoom === '2左' && row.anchorRoom == null));
  assert.ok(rows.some((row) => row.anchorRoom === '2右' && row.realRoom == null));
});

test('room 2 west and east are separate cells', () => {
  const rows = overlappingRooms(new THREE.Matrix4(), new THREE.Matrix4());
  assert.equal(labelCounterparts(rows, 1, '2左', false), '1-2左');
  assert.equal(labelCounterparts(rows, 1, '2右', false), '1-2右');
  assert.deepEqual(transferTarget(rows, 1, '2左', false), { floor: 1, room: '2左' });
  assert.deepEqual(
    transferTarget([{ realFloor: 1, realRoom: 7, anchorFloor: 1, anchorRoom: 7 }], 1, '7', false),
    { floor: 1, room: 7 },
  );
  assert.deepEqual(
    transferTarget([{ realFloor: 1, realRoom: 7, anchorFloor: 1, anchorRoom: 7 }], 1, '7', true),
    { floor: 1, room: 7 },
  );
  assert.deepEqual(transferTarget(rows, 1, '2右', false), { floor: 1, room: '2右' });
});

test('paired transfer keeps the relative coordinates inside the matched cell', () => {
  // Layout coords: room 4 is x 0..5, room 5 is x 5..10 (north strip).
  const same = mapPairedPosition(2.2, 12.1, 4, 4, 2);
  assert.ok(same);
  assert.ok(Math.abs(same.x - 2.2) < 1e-9);
  assert.ok(Math.abs(same.z - 12.1) < 1e-9);
  assert.equal(same.y, 5);
  const shifted = mapPairedPosition(2.5, 12.5, 4, 5, 2);
  assert.ok(shifted);
  assert.ok(Math.abs(shifted.x - 7.5) < 1e-9);
  assert.ok(Math.abs(shifted.z - 12.5) < 1e-9);
});
