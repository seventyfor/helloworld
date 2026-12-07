import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { overlappingRooms } from './rooms.js';

test('coincident buildings pair each room with itself', () => {
  const rows = overlappingRooms(new THREE.Matrix4(), new THREE.Matrix4());
  assert.equal(rows.length, 21);
  assert.ok(rows.every((row) => row.full));
  assert.ok(rows.every((row) => row.realFloor === row.anchorFloor && row.realRoom === row.anchorRoom));
});

test('a separated anchor has no room pairs', () => {
  const away = new THREE.Matrix4().makeTranslation(80, 0, 0);
  assert.equal(overlappingRooms(new THREE.Matrix4(), away).length, 0);
});
