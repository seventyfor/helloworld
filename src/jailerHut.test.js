import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HUT_CENTER_X, HUT_CENTER_Z, HUT_H, HUT_SIZE, hutBounds,
  jailerHutView, jailerHutWallSegments, pointInJailerHut, slideJailerHut,
} from './jailerHut.js';

test('jailer hut is a 5×5×5 cube south of the main building', () => {
  assert.equal(HUT_SIZE, 5);
  assert.equal(HUT_H, 5);
  assert.equal(HUT_CENTER_X, 10);
  assert.equal(HUT_CENTER_Z, -15);
  const b = hutBounds();
  assert.equal(b.x1 - b.x0, 5);
  assert.equal(b.z1 - b.z0, 5);
  assert.ok(b.z1 < 0);
});

test('hut perspective looks at the hut from the north (door side)', () => {
  const view = jailerHutView();
  assert.ok(view.pos[2] > HUT_CENTER_Z, 'camera should sit north of the hut');
  assert.deepEqual(view.target.slice(0, 1), [HUT_CENTER_X]);
  assert.equal(view.target[2], HUT_CENTER_Z);
});

test('closed door blocks the north doorway; open door lets the jailer through', () => {
  const midX = HUT_CENTER_X;
  const zDoor = hutBounds().z1;
  // Walk into the closed doorway from outside.
  const blocked = slideJailerHut(midX, zDoor + 0.35, 0, -1.2, false, 0.18);
  assert.ok(blocked.z >= zDoor - 0.05, `closed door should stop entry, got z=${blocked.z}`);
  assert.equal(pointInJailerHut(blocked.x, blocked.z), false);
  const opened = slideJailerHut(midX, zDoor + 0.35, 0, -1.2, true, 0.18);
  assert.ok(opened.z < zDoor - 0.15, `open door should allow entry, got z=${opened.z}`);
  assert.equal(pointInJailerHut(opened.x, opened.z), true);
});

test('side walls stay solid even when the door is open', () => {
  const b = hutBounds();
  const hit = slideJailerHut(b.x1 + 0.5, HUT_CENTER_Z, -1.5, 0, true, 0.18);
  assert.ok(hit.x >= b.x1 - 0.05, `east wall should block, got x=${hit.x}`);
  assert.equal(pointInJailerHut(hit.x, hit.z), false);
  const segs = jailerHutWallSegments(true);
  assert.ok(segs.length >= 5);
});
