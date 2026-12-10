import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DECIPHER_SECONDS,
  DOLL_HEIGHT,
  annihilationAllowed,
  bodyStoppedByNuke,
  canCarry,
  decipherReady,
  decipherTick,
  hoverPadAt,
  hoverPoint,
  lookingAtPoint,
  meteorScale,
  meteorShrinkCount,
  meteorStoneGeometry,
  nukeContact,
  strongRadiation,
} from './worldprops.js';

test('the meteor stays full size at the first morning and shrinks after each later 08:00', () => {
  assert.equal(meteorShrinkCount(8 * 3600), 0);
  assert.equal(meteorShrinkCount(8 * 3600 + 86400 - 1), 0);
  assert.equal(meteorShrinkCount(8 * 3600 + 86400), 1);
  assert.equal(meteorShrinkCount(8 * 3600 + 2 * 86400), 2);
  assert.ok(Math.abs(meteorScale(8 * 3600 + 86400) - 0.9) < 1e-9);
  assert.ok(Math.abs(meteorScale(8 * 3600 + 2 * 86400) - 0.81) < 1e-9);
});

test('the meteor is a little taller than the doll and wider at the base', () => {
  const geom = meteorStoneGeometry();
  const box = geom.boundingBox;
  const height = box.max.y - box.min.y;
  assert.ok(height > DOLL_HEIGHT, `height ${height}`);
  assert.ok(height < 1.45, `height ${height}`);
  let bottom = 0;
  let top = 0;
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    const span = Math.hypot(pos.getX(i), pos.getZ(i));
    if (y < height * 0.35) bottom = Math.max(bottom, span);
    if (y > height * 0.7) top = Math.max(top, span);
  }
  assert.ok(bottom > top);
  assert.ok(bottom * 2 > 0.6);
});

test('decipher time accumulates only while watching and succeeds after four hours', () => {
  assert.equal(lookingAtPoint([0, 1, 0], [0, 0, 1], [0, 1, 2]), true);
  assert.equal(lookingAtPoint([0, 1, 0], [0, 0, 1], [0, 1, -2]), false);
  const start = decipherTick(0, true, 100, null);
  assert.equal(start.progress, 0);
  const hour = decipherTick(start.progress, true, 100 + 3600, start.last);
  assert.equal(hour.progress, 3600);
  const paused = decipherTick(hour.progress, false, 100 + 7200, hour.last);
  assert.equal(paused.progress, 3600);
  assert.equal(paused.last, null);
  assert.equal(decipherReady(DECIPHER_SECONDS - 1), false);
  assert.equal(decipherReady(DECIPHER_SECONDS), true);
});

test('strong radiation is the whole third floor and every corridor', () => {
  assert.equal(strongRadiation(7.5, 2.5, 10.5), true);
  assert.equal(strongRadiation(2.5, 12.5, 12), true);
  assert.equal(strongRadiation(2.5, 7.5, 0.5), true);
  assert.equal(strongRadiation(17.5, 7.5, 6), true);
  assert.equal(strongRadiation(2.5, 2.5, 0.5), false);
  assert.equal(strongRadiation(2.5, 12.5, 6), false);
});

test('brought real objects do not annihilate or merge with each other', () => {
  assert.equal(annihilationAllowed('real', 'anchor'), true);
  assert.equal(annihilationAllowed('real', 'real'), false);
  assert.equal(annihilationAllowed('anchor', 'anchor'), false);
  assert.equal(annihilationAllowed('anchor', 'real'), false);
});

test('carried metal stays within the 90 kilogram body', () => {
  assert.equal(canCarry([], 'seal'), true);
  assert.equal(canCarry(['seal'], 'key'), true);
  assert.equal(canCarry([], 'nuke'), true);
  assert.equal(canCarry(['nuke', 'pot'], 'seal'), true);
  assert.equal(canCarry([], 'lamp'), true);
  assert.equal(canCarry(['lamp', 'pot'], 'key'), true);
  // Tower 1号 is 65 kg (130 斤); four shells (72 kg) exceed that limit.
  assert.equal(canCarry(['shell', 'shell', 'shell'], 'shell', 65), false);
  assert.equal(canCarry(['shell', 'shell', 'shell'], 'shell', 90), true);
});

test('the nuke shell is hollow and only the core is solid', () => {
  assert.equal(nukeContact(1), null);
  assert.equal(nukeContact(0.7), 'shell');
  assert.equal(nukeContact(0.4), null);
  assert.equal(nukeContact(0.2), 'core');
  assert.equal(bodyStoppedByNuke('shell', 0, 0.2), false);
  assert.equal(bodyStoppedByNuke('core', 0, 0.2), true);
  assert.equal(bodyStoppedByNuke('core', 0.2, 0.2), false);
});

test('hover pads sit in the middle of rooms 1-1, 1-4 and 1-5', () => {
  assert.equal(hoverPoint('1-2左'), null);
  assert.deepEqual(hoverPoint('1-4'), { x: 17.5, z: 12.5, y: 0.72 });
  assert.equal(hoverPoint('1-1').x, 17.5);
  assert.equal(hoverPoint('1-5').z, 12.5);
  assert.ok(hoverPoint('1-5').y < 0.9, 'hover height stays below the doll head');
});

test('metal hovers only inside the white square, not elsewhere in the room', () => {
  const pad = hoverPoint('1-4');
  assert.equal(hoverPadAt(pad.x, pad.z, 0).label, '1-4');
  assert.equal(hoverPadAt(pad.x + 1.04, pad.z, 0.7).label, '1-4');
  assert.equal(hoverPadAt(pad.x + 1.04, pad.z + 1.04, 0).label, '1-4');
  assert.equal(hoverPadAt(pad.x + 1.2, pad.z, 0), null);
  assert.equal(hoverPadAt(pad.x, pad.z, 6), null);
  assert.equal(hoverPadAt(2.5, 7.5, 0), null);
});
