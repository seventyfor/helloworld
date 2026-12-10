import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { applyVisualVisibility } from './visibility.js';

test('hiding a floor keeps occlusion meshes and drops visible parts', () => {
  const root = new THREE.Group();
  const lines = new THREE.Object3D();
  lines.userData.visual = true;
  const occ = new THREE.Mesh();
  occ.userData.occ = true;
  root.add(lines, occ);

  applyVisualVisibility(root, false);
  assert.equal(root.visible, true);
  assert.equal(lines.visible, false);
  assert.equal(occ.visible, true);

  applyVisualVisibility(root, true);
  assert.equal(lines.visible, true);
  assert.equal(occ.visible, true);
});

test('pick volumes stay clickable when a floor look is hidden', () => {
  const root = new THREE.Group();
  const pick = new THREE.Object3D();
  pick.userData.visual = true;
  pick.userData.kind = 'pick';
  root.add(pick);
  applyVisualVisibility(root, false, true);
  assert.equal(pick.visible, true);
});

test('solid mode swaps wire drawings for textured surfaces', () => {
  const root = new THREE.Group();
  const wire = new THREE.Object3D();
  wire.userData.visual = true;
  wire.userData.kind = 'wire';
  const solid = new THREE.Mesh();
  solid.userData.visual = true;
  solid.userData.kind = 'solid';
  root.add(wire, solid);

  applyVisualVisibility(root, true, true);
  assert.equal(wire.visible, false);
  assert.equal(solid.visible, true);

  applyVisualVisibility(root, true, false);
  assert.equal(wire.visible, true);
  assert.equal(solid.visible, false);
});

test('surface doors stay opaque in both wire and real modes', () => {
  const root = new THREE.Group();
  const door = new THREE.Mesh();
  door.userData.visual = true;
  door.userData.kind = 'surface';
  root.add(door);

  applyVisualVisibility(root, true, false);
  assert.equal(door.visible, true);
  applyVisualVisibility(root, true, true);
  assert.equal(door.visible, true);
  applyVisualVisibility(root, false, true);
  assert.equal(door.visible, false);
});
