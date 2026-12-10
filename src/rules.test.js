import test from 'node:test';
import assert from 'node:assert/strict';
import { DOLLS, canToggleDoor, door13Open, forcedOpen, lastSignalAt, segmentHitsSphere } from './rules.js';

test('the meteor calls home at 08:00:01 and then every 48 hours', () => {
  assert.equal(lastSignalAt(8 * 3600), null);
  assert.equal(lastSignalAt(8 * 3600 + 1), 8 * 3600 + 1);
  assert.equal(lastSignalAt(8 * 3600 + 1 + 48 * 3600), 8 * 3600 + 1 + 48 * 3600);
  assert.equal(door13Open(8 * 3600), false);
  assert.equal(door13Open(8 * 3600 + 1), true);
  assert.equal(door13Open(24 * 3600), false);
  assert.equal(door13Open(8 * 3600 + 1 + 48 * 3600), true);
});

test('floor doors follow who may open them', () => {
  assert.equal(forcedOpen('1-1', {}), null);
  assert.equal(forcedOpen('3-7', {}), false);
  assert.equal(forcedOpen('2-5', {}), null);
  assert.equal(canToggleDoor('1-1', false, { open: true }).ok, true);
  assert.equal(canToggleDoor('1-4', true, { open: false }).ok, true);
  assert.equal(canToggleDoor('1-7', false, { open: true }).ok, true);
  assert.equal(canToggleDoor('2-5', true, { open: false }).ok, true);
  assert.equal(canToggleDoor('1-5', true, { metalOn15: false }).ok, false);
  assert.equal(canToggleDoor('1-5', true, { metalOn15: true }).ok, true);
  assert.equal(canToggleDoor('2-4', true, { doll: 'cecilia' }).ok, false);
  assert.equal(canToggleDoor('2-4', true, { doll: 'bolchi' }).ok, true);
  assert.equal(forcedOpen('2-4', { open: true, doll: 'bolchi', dollInRoom: false }), null);
  assert.equal(canToggleDoor('3-2', true, { holdingKey: true, keyGone: false, viaKeyUse: false }).ok, false);
  const key = canToggleDoor('3-2', true, {
    holdingKey: true, keyGone: false, viaKeyUse: true, near32: true, open: false,
  });
  assert.equal(key.ok, true);
  assert.equal(key.consumeKey, true);
  assert.equal(canToggleDoor('3-2', true, {
    holdingKey: true, keyGone: false, viaKeyUse: true, near32: false, open: false,
  }).ok, false);
  assert.equal(canToggleDoor('3-2', true, { holdingKey: false, keyGone: true, locked32: true }).ok, false);
  assert.equal(forcedOpen('3-2', { open32At: 0, seconds: 10 * 60 }), false);
  assert.equal(canToggleDoor('1-6', true, { side: 'in', dollUsed16: false, open: false }).ok, false);
  assert.equal(canToggleDoor('1-6', true, { side: 'in', dollUsed16: false, open: false }).message.includes('内侧'), true);
  assert.equal(canToggleDoor('1-6', true, { side: 'out', dollUsed16: false, open: false, open16At: null }).ok, true);
  assert.equal(canToggleDoor('1-6', true, { side: 'out', dollUsed16: true, open: false }).ok, false);
  const close16 = canToggleDoor('1-6', false, { side: 'in', open: true, dollUsed16: false });
  assert.equal(close16.ok, true);
  assert.equal(close16.lock16, true);
  assert.equal(forcedOpen('1-6', { open16At: 0, seconds: 10 * 60 }), false);
});

test('men and Fina have short hair, Cecilia and Echo have long hair', () => {
  for (const doll of DOLLS) {
    const long = doll.id === 'cecilia' || doll.id === 'echo';
    assert.equal(doll.hairLong, long, doll.name);
  }
});

test('a barrier film blocks a sight line that crosses it', () => {
  assert.equal(segmentHitsSphere(0, 1, 0, 0, 1, 4, 0, 1, 2, 0.5), true);
  assert.equal(segmentHitsSphere(0, 1, 0, 0, 1, 4, 3, 1, 2, 0.5), false);
});
