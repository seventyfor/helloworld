import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { labelCounterparts, overlappingRooms, transferTarget } from './rooms.js';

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
