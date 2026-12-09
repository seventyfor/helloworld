import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  geometryVolume,
  keySolidGeometry,
  packGeometry,
  samePlace,
  subtractGeometry,
  unpackGeometry,
} from './solid.js';

test('subtraction stays in the target local space and removes only the overlap', () => {
  const sphere = new THREE.SphereGeometry(0.15, 24, 16);
  const bite = new THREE.BoxGeometry(0.08, 0.08, 0.08);
  const placed = new THREE.Matrix4().makeTranslation(1, 2, 3);
  const cut = subtractGeometry(sphere, placed, bite, placed);
  const box = cut.boundingBox;
  assert.ok(box.min.x > -0.16 && box.max.x < 0.16);
  assert.ok(box.min.y > -0.16 && box.max.y < 0.16);
  const before = geometryVolume(sphere);
  const after = geometryVolume(cut);
  assert.equal(cut.groups.length, 0);
  assert.ok(after < before - 0.0004);
  assert.ok(after > before * 0.9);
});

test('a hollow pot casts its cavity into a smaller solid, like a mold', () => {
  const pot = new THREE.SphereGeometry(0.15, 28, 18);
  const nuke = new THREE.SphereGeometry(0.1, 24, 16);
  const key = keySolidGeometry();
  const identity = new THREE.Matrix4();
  const hollowPot = subtractGeometry(pot, identity, key, identity);
  const cast = subtractGeometry(nuke, identity, hollowPot, identity);
  const nukeVolume = geometryVolume(nuke);
  const castVolume = geometryVolume(cast);
  const keyVolume = geometryVolume(key);
  assert.ok(geometryVolume(hollowPot) < geometryVolume(pot));
  assert.ok(castVolume < nukeVolume * 0.35, `expected a small remainder, got ${castVolume} of ${nukeVolume}`);
  assert.ok(castVolume > keyVolume * 0.2, `expected a key-shaped remainder, got ${castVolume} of ${keyVolume}`);
});

test('packed geometry round-trips and coincident copies are not carved', () => {
  const key = keySolidGeometry();
  const restored = unpackGeometry(packGeometry(key));
  assert.equal(restored.attributes.position.count, key.attributes.position.count);
  assert.equal(samePlace(0.01), true);
  assert.equal(samePlace(0.2), false);
});
