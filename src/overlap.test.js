import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { boundsOf, overlapGeometry } from './overlap.js';

function matrixAt(x, y, z, rotationY = 0) {
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3(x, y, z);
  const quaternion = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotationY);
  matrix.compose(position, quaternion, new THREE.Vector3(1, 1, 1));
  return matrix;
}

test('identical buildings overlap as the whole box', () => {
  const hit = overlapGeometry(new THREE.Matrix4(), new THREE.Matrix4());
  assert.ok(hit);
  const box = boundsOf(hit.positions);
  assert.ok(Math.abs(box.min.x) < 1e-3);
  assert.ok(Math.abs(box.max.x - 20) < 1e-3);
  assert.ok(Math.abs(box.min.y) < 1e-3);
  assert.ok(Math.abs(box.max.y - 15) < 1e-3);
  assert.ok(Math.abs(box.min.z) < 1e-3);
  assert.ok(Math.abs(box.max.z - 15) < 1e-3);
});

test('separated buildings have no overlap', () => {
  assert.equal(overlapGeometry(new THREE.Matrix4(), matrixAt(40, 0, 0)), null);
});

test('a 10 metre shift keeps the overlapping half', () => {
  const hit = overlapGeometry(new THREE.Matrix4(), matrixAt(10, 0, 0));
  assert.ok(hit);
  const box = boundsOf(hit.positions);
  assert.ok(Math.abs(box.min.x - 10) < 1e-2);
  assert.ok(Math.abs(box.max.x - 20) < 1e-2);
  assert.ok(box.max.y - box.min.y > 14);
});

test('a rotated building still reports an overlap', () => {
  const pivot = new THREE.Matrix4().makeTranslation(10, 0, 7.5);
  const spin = new THREE.Matrix4().makeRotationY(Math.PI / 2);
  const back = new THREE.Matrix4().makeTranslation(-10, 0, -7.5);
  const rotated = new THREE.Matrix4().multiplyMatrices(pivot, spin).multiply(back);
  const hit = overlapGeometry(new THREE.Matrix4(), rotated);
  assert.ok(hit);
  assert.ok(hit.edges.length >= 6);
});
