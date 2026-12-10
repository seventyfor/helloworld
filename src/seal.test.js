import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLOCK_START,
  SEAL_CIRCLE,
  anchorMoment,
  facingArrow,
  clockSeconds,
  formatClock,
  inGreenCircle,
  nextSealPhase,
  reduceSealState,
  replayBodiesSolid,
  replayLocalT,
  sealRecordLanes,
} from './seal.js';

test('a set clock accepts hours and minutes, and seconds default to zero', () => {
  assert.equal(formatClock(clockSeconds(9, 5)), '09:05:00');
  assert.equal(formatClock(clockSeconds(9, 5, 31)), '09:05:31');
  assert.equal(formatClock(clockSeconds(8, 0) + 60), '08:01:00');
  assert.equal(formatClock(clockSeconds(8, 0) + 60 * 60), '09:00:00');
});

test('the seal clock shows hours, minutes and seconds from 08:00:00', () => {
  assert.equal(formatClock(CLOCK_START), '08:00:00');
  assert.equal(formatClock(CLOCK_START + 91), '08:01:31');
  assert.equal(formatClock(CLOCK_START + 16 * 3600), '00:00:00');
});

test('the anchor clock lags by the gap between the brand and the trigger', () => {
  const brand = CLOCK_START;
  const trigger = 12 * 3600;
  assert.equal(anchorMoment(trigger, brand, trigger), brand);
  assert.equal(anchorMoment(trigger + 30, brand, trigger), brand + 30);
  assert.equal(replayLocalT(trigger, brand, trigger), 0);
  assert.equal(replayLocalT(trigger + 30, brand, trigger), 30);
  assert.equal(replayLocalT(trigger + 3600, brand, trigger), 3600);
});

test('the replay doll follows the anchor clock instead of the live player', () => {
  const brand = CLOCK_START;
  const trigger = 12 * 3600;
  const snapshot = {
    doors: [],
    walker: { x: 1, y: 0, z: 2, yaw: 0, pitch: 0 },
  };
  const events = [
    { t: trigger - brand, type: 'walker', x: 9, y: 0, z: 4, yaw: 1, pitch: 0 },
  ];
  const atTrigger = reduceSealState(snapshot, events, replayLocalT(trigger, brand, trigger));
  assert.equal(atTrigger.walker.x, 1);
  const later = reduceSealState(snapshot, events, replayLocalT(trigger + (trigger - brand), brand, trigger));
  assert.equal(later.walker.x, 9);
});

test('only the circle on corridor 1-II enables the door controls', () => {
  assert.equal(inGreenCircle(SEAL_CIRCLE.x, SEAL_CIRCLE.z, 0), true);
  assert.equal(inGreenCircle(SEAL_CIRCLE.x + 0.4, SEAL_CIRCLE.z, 0.2), true);
  assert.equal(inGreenCircle(SEAL_CIRCLE.x + 0.7, SEAL_CIRCLE.z, 0), false);
  assert.equal(inGreenCircle(SEAL_CIRCLE.x, SEAL_CIRCLE.z, 5), false);
});

test('branding needs the inside of the door and a look at the arrow', () => {
  const arrow = [0, 2.4, 4.7];
  const inside = [0, 0, -1];
  assert.equal(facingArrow([0, 1.5, 2.4], [0, 0.2, 1], arrow, inside), true);
  assert.equal(facingArrow([0, 1.5, 6.2], [0, 0, -1], arrow, inside), false);
  assert.equal(facingArrow([0, 1.5, 2.4], [1, 0, 0], arrow, inside), false);
});

test('the anchor replays the branded state and then the later events', () => {
  const snapshot = {
    doors: [{ id: '1-2', open: false, arrowEast: false, seal: 'green' }],
    walker: { x: 1, y: 0, z: 2, yaw: 0, pitch: 0 },
  };
  const events = [
    { t: 10, type: 'door', id: '1-2', open: true },
    { t: 20, type: 'seal', id: '1-2', seal: 'red' },
    { t: 20, type: 'arrow', id: '1-2', east: true },
    { t: 30, type: 'walker', x: 4, y: 0, z: 2, yaw: 1, pitch: 0 },
  ];
  const start = reduceSealState(snapshot, events, 0);
  assert.equal(start.doors[0].open, false);
  assert.equal(start.doors[0].seal, 'green');
  assert.equal(start.walker.x, 1);
  const mid = reduceSealState(snapshot, events, 15);
  assert.equal(mid.doors[0].open, true);
  assert.equal(mid.doors[0].seal, 'green');
  const later = reduceSealState(snapshot, events, 30);
  assert.equal(later.doors[0].seal, 'red');
  assert.equal(later.doors[0].arrowEast, true);
  assert.equal(later.walker.x, 4);
  assert.equal(snapshot.doors[0].seal, 'green');
});

test('tower door open/close events replay onto the sealed tower snapshot', () => {
  const snapshot = {
    doors: [],
    towerDoors: [
      { floor: 1, ring: 'inner', isHatch: false, open: false },
      { floor: 1, ring: 'outer', isHatch: false, open: true },
    ],
  };
  const events = [
    { t: 5, type: 'tower-door', floor: 1, ring: 'inner', isHatch: false, open: true },
    { t: 12, type: 'tower-door', floor: 1, ring: 'outer', isHatch: false, open: false },
  ];
  const start = reduceSealState(snapshot, events, 0);
  assert.equal(start.towerDoors.find((d) => d.ring === 'inner').open, false);
  assert.equal(start.towerDoors.find((d) => d.ring === 'outer').open, true);
  const mid = reduceSealState(snapshot, events, 6);
  assert.equal(mid.towerDoors.find((d) => d.ring === 'inner').open, true);
  assert.equal(mid.towerDoors.find((d) => d.ring === 'outer').open, true);
  const later = reduceSealState(snapshot, events, 20);
  assert.equal(later.towerDoors.find((d) => d.ring === 'inner').open, true);
  assert.equal(later.towerDoors.find((d) => d.ring === 'outer').open, false);
});

test('the replay doll vanishes in the anchor and returns at the exit spot', () => {
  const snapshot = {
    doors: [],
    walker: { x: 1, y: 0, z: 2, yaw: 0, pitch: 0 },
  };
  const events = [
    { t: 5, type: 'presence', visible: false },
    { t: 12, type: 'presence', visible: true, x: 8, y: 0, z: 3, yaw: 1, pitch: 0 },
  ];
  assert.notEqual(reduceSealState(snapshot, events, 4).walker.visible, false);
  assert.equal(reduceSealState(snapshot, events, 6).walker.visible, false);
  const back = reduceSealState(snapshot, events, 12);
  assert.equal(back.walker.visible, true);
  assert.equal(back.walker.x, 8);
  assert.equal(back.walker.z, 3);
});

test('carried items are replayed on the anchor timeline', () => {
  const snapshot = {
    doors: [],
    walker: null,
    items: { seal: { x: 1, y: 1.5, z: 2, carried: false } },
  };
  const events = [
    { t: 4, type: 'item', id: 'seal', x: 3, y: 1.5, z: 2, carried: true },
  ];
  assert.equal(reduceSealState(snapshot, events, 1).items.seal.carried, false);
  const later = reduceSealState(snapshot, events, 4);
  assert.equal(later.items.seal.carried, true);
  assert.equal(later.items.seal.x, 3);
  assert.equal(snapshot.items.seal.x, 1);
});

test('doors, hatches, the shell, pods and barriers replay without changing the record', () => {
  const snapshot = {
    doors: [{ id: '1-1', open: false, hatchOpen: false }],
    walker: null,
    shell: { x: 1, y: 0.6, z: 2, split: false },
    pods: [{ i: 0, open: false }],
    barriers: [{ i: 0, x: 3, y: 0.1, z: 4, form: 'ball', carried: false, host: null, trapped: false }],
  };
  const events = [
    { t: 5, type: 'hatch', id: '1-1', open: true },
    { t: 6, type: 'shell', x: 2, y: 0.6, z: 2, split: true },
    { t: 7, type: 'pod', i: 0, open: true },
    { t: 8, type: 'barrier', i: 0, x: 5, y: 0.1, z: 4, form: 'film', carried: false, host: 'nuke-shell', trapped: false },
  ];
  const early = reduceSealState(snapshot, events, 0);
  assert.equal(early.doors[0].hatchOpen, false);
  assert.equal(early.shell.split, false);
  const later = reduceSealState(snapshot, events, 8);
  assert.equal(later.doors[0].hatchOpen, true);
  assert.equal(later.doors[0].open, false);
  assert.equal(later.shell.x, 2);
  assert.equal(later.shell.split, true);
  assert.equal(later.pods[0].open, true);
  assert.equal(later.barriers[0].form, 'film');
  assert.equal(later.barriers[0].host, 'nuke-shell');
  assert.equal(snapshot.shell.split, false);
  assert.equal(snapshot.pods[0].open, false);
});

test('replay bodies are images in prep-in; solids once inside the anchor world', () => {
  // prep-in: still in reality — even if looking at anchor, bodies are images.
  assert.equal(replayBodiesSolid('prep-in', true), false);
  assert.equal(replayBodiesSolid('prep-in', false), false);
  assert.equal(replayBodiesSolid('in', false), false);
  // 锚入期 / 锚出准备期 inside anchor: rigid solids that shove the player.
  assert.equal(replayBodiesSolid('in', true), true);
  assert.equal(replayBodiesSolid('prep-out', true), true);
});

test('seal phases only move forward', () => {
  assert.equal(nextSealPhase('prep-in'), 'in');
  assert.equal(nextSealPhase('in'), 'prep-out');
  assert.equal(nextSealPhase('prep-out'), 'reality');
  assert.equal(nextSealPhase('reality'), null);
});

test('until 锚出, live keeps receiving reality events; next brand records in parallel', () => {
  assert.deepEqual(sealRecordLanes({ branded: true, nextBrandAt: 0 }), ['events']);
  assert.deepEqual(
    sealRecordLanes({ branded: true, nextBrandAt: 100, live: { brandAt: 1, events: [] } }),
    ['live', 'next'],
  );
  assert.deepEqual(sealRecordLanes({ branded: false, nextBrandAt: 0 }), []);
  assert.deepEqual(sealRecordLanes({ branded: false, nextBrandAt: 50 }), ['next']);
});
