import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DECIPHER_SECONDS,
  decipherProgress,
  annihilationAllowed,
  bodyStoppedByNuke,
  canCarry,
  hoverPadAt,
  hoverPoint,
  inDecipherCircle,
  meteorScale,
  meteorShrinkCount,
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

test('deciphering only advances inside the circle and can be skipped forward', () => {
  assert.equal(inDecipherCircle(12.5, 2.5, 10), true);
  assert.equal(inDecipherCircle(12.5, 4.2, 10), false);
  assert.equal(inDecipherCircle(12.5, 2.5, 5), false);
  const start = decipherProgress(0, true, 100, null);
  assert.equal(start.progress, 0);
  const hour = decipherProgress(start.progress, true, 100 + 3600, start.last);
  assert.equal(hour.progress, 3600);
  const paused = decipherProgress(hour.progress, false, 100 + 7200, hour.last);
  assert.equal(paused.progress, 3600);
  assert.equal(paused.last, null);
  const done = decipherProgress(DECIPHER_SECONDS - 10, true, 5000, 5000 - 100);
  assert.equal(done.done, true);
  assert.equal(done.progress, DECIPHER_SECONDS);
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
  assert.deepEqual(hoverPoint('1-4'), { x: 17.5, z: 12.5, y: 1.55 });
  assert.equal(hoverPoint('1-1').x, 17.5);
  assert.equal(hoverPoint('1-5').z, 12.5);
});

test('metal hovers only inside the white circle, not elsewhere in the room', () => {
  const pad = hoverPoint('1-4');
  assert.equal(hoverPadAt(pad.x, pad.z, 0).label, '1-4');
  assert.equal(hoverPadAt(pad.x + 1.04, pad.z, 1.2).label, '1-4');
  assert.equal(hoverPadAt(pad.x + 1.2, pad.z, 0), null);
  assert.equal(hoverPadAt(pad.x, pad.z, 6), null);
  assert.equal(hoverPadAt(2.5, 7.5, 0), null);
});
