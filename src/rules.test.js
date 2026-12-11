import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DOLLS, OUTDOOR_DOLLS, TOWER_DOLLS, canToggleDoor, canToggleHatch, canToggleSideGate,
  dollById, dollsForCast, door13Open,
  forcedOpen, isOutdoorDoll, isTowerDoll, lastSignalAt, segmentHitsSphere,
} from './rules.js';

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
  // 2-5 outside explore: normally open, any doll may open/close.
  assert.equal(forcedOpen('2-5', { open: true, doll: 'bolchi' }), null);
  assert.equal(forcedOpen('2-5', { open: true, doll: 'deepak' }), null);
  assert.equal(canToggleDoor('2-5', true, { open: false, doll: 'bolchi' }).ok, true);
  assert.equal(canToggleDoor('2-5', false, { open: true, doll: 'cecilia' }).ok, true);
  // 2-5 in floor-2 explore: only Deepak / André; others get slammed shut if open.
  assert.equal(canToggleDoor('2-5', true, { open: false, doll: 'andre', exploreFloor2: true }).ok, true);
  assert.equal(canToggleDoor('2-5', true, { open: false, doll: 'deepak', exploreFloor2: true }).ok, true);
  assert.equal(canToggleDoor('2-5', true, { open: false, doll: 'bolchi', exploreFloor2: true }).ok, false);
  assert.equal(forcedOpen('2-5', { open: true, doll: 'bolchi', exploreFloor2: true }), false);
  assert.equal(forcedOpen('2-5', { open: true, doll: 'andre', exploreFloor2: true }), null);
  assert.equal(canToggleHatch('2-5', { doll: 'andre', exploreFloor2: true }).ok, true);
  assert.equal(canToggleHatch('2-5', { doll: 'cecilia', exploreFloor2: true }).ok, false);
  assert.equal(canToggleHatch('2-5', { doll: 'cecilia' }).ok, true);
  assert.equal(canToggleDoor('1-1', false, { open: true }).ok, true);
  assert.equal(canToggleDoor('1-4', true, { open: false }).ok, true);
  assert.equal(canToggleDoor('1-7', false, { open: true }).ok, true);
  assert.equal(canToggleDoor('2-1', true, { open: false, doll: 'andre' }).ok, true);
  assert.equal(canToggleDoor('2-1', true, { open: false, doll: 'deepak' }).ok, false);
  assert.equal(canToggleHatch('2-1', { doll: 'andre' }).ok, true);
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
  assert.ok(DOLLS.some((doll) => doll.id === 'andre' && doll.room === '2-1'));
});

test('tower cast has nine striped short-hair dolls with rising weight', () => {
  assert.equal(TOWER_DOLLS.length, 9);
  assert.equal(dollsForCast(true).length, 9);
  assert.equal(dollsForCast(false).length, DOLLS.length);
  TOWER_DOLLS.forEach((doll, i) => {
    const n = i + 1;
    assert.equal(doll.id, `tower${n}`);
    assert.equal(doll.name, `${n}号`);
    assert.equal(doll.towerFloor, n);
    assert.equal(doll.bodyJin, 130 + i * 5);
    assert.equal(doll.bodyKg, doll.bodyJin * 0.5);
    assert.equal(doll.female, n <= 4);
    assert.equal(doll.hairLong, false);
    assert.equal(doll.striped, true);
    assert.equal(doll.cast, 'tower');
    assert.equal(isTowerDoll(doll.id), true);
    assert.equal(dollById(doll.id).id, doll.id);
  });
  assert.equal(isTowerDoll('bolchi'), false);
});

test('a barrier film blocks a sight line that crosses it', () => {
  assert.equal(segmentHitsSphere(0, 0, 0, 2, 0, 0, 1, 0, 0, 0.2), true);
  assert.equal(segmentHitsSphere(0, 0, 0, 2, 0, 0, 1, 1, 0, 0.2), false);
});

test('jailer wears a grey police uniform and alone can open side gates', () => {
  assert.equal(OUTDOOR_DOLLS.length, 1);
  const jailer = dollById('jailer');
  assert.equal(jailer.name, '新狱卒');
  assert.equal(jailer.hat, 'police');
  assert.equal(jailer.striped, false);
  assert.equal(jailer.outdoor, true);
  assert.equal(jailer.bodyJin, 140);
  assert.equal(jailer.bodyKg, 70);
  assert.equal(jailer.cast, 'jailer');
  assert.equal(isOutdoorDoll('jailer'), true);
  assert.equal(canToggleSideGate('jailer'), true);
  assert.equal(canToggleSideGate('bolchi'), false);
  assert.equal(canToggleSideGate('tower1'), false);
  assert.equal(dollsForCast(false, true)[0].id, 'jailer');
});
