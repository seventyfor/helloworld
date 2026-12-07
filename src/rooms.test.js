import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { overlappingRooms } from './rooms.js';

test('coincident buildings pair each room and corridor segment with itself', () => {
  const rows = overlappingRooms(new THREE.Matrix4(), new THREE.Matrix4());
  assert.equal(rows.length, 33);
  assert.ok(rows.every((row) => row.full));
  assert.ok(rows.every((row) => row.realFloor === row.anchorFloor && row.realRoom === row.anchorRoom));
  const corridor = rows.filter((row) => row.realRoom === 'a' && row.realFloor === 1);
  assert.deepEqual(corridor.map((row) => row.anchorRoom), ['a']);
});

test('a separated anchor has no room pairs', () => {
  const away = new THREE.Matrix4().makeTranslation(80, 0, 0);
  assert.equal(overlappingRooms(new THREE.Matrix4(), away).length, 0);
});
