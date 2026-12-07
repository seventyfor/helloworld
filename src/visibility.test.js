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
