import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NUKE_RAD_BLAST_SEC,
  POD_HEAL_SEC,
  STRONG_LETHAL_SEC,
  WEAK_LETHAL_SEC,
  canAct,
  freshVitals,
  nukeRadTick,
  radiationZone,
  tickPodHeal,
  tickRadiationExposure,
} from './radiation.js';

test('non-strong indoor spots are weak when the meteor radiates', () => {
  assert.equal(radiationZone(2.5, 2.5, 0.5, true), 'weak');
  assert.equal(radiationZone(7.5, 2.5, 10.5, true), 'strong');
  assert.equal(radiationZone(2.5, 7.5, 0.5, true), 'strong');
  assert.equal(radiationZone(2.5, 2.5, 0.5, false), null);
});

test('the high tower volume has no radiation', () => {
  // Tower world center X=55 → layout X = 20 - 55 = -35.
  assert.equal(radiationZone(-35, 7.5, -40, true), null);
  assert.equal(radiationZone(-35, 7.5, 0, true), null);
  assert.equal(radiationZone(-35, 7.5, 30, true), null);
  // Just outside the tower cylinder still uses the normal outdoor rule.
  assert.equal(radiationZone(-35, 7.5 + 8, 0, true), 'weak');
});

test('weak exposure empties health and reaches dying at 600 minutes', () => {
  let vitals = freshVitals();
  vitals = tickRadiationExposure(vitals, 'weak', WEAK_LETHAL_SEC, false);
  assert.equal(vitals.dying, true);
  assert.ok(vitals.health <= 1e-9);
  assert.ok(vitals.weakSec + 1e-6 >= WEAK_LETHAL_SEC);
});

test('strong exposure also advances weak time tenfold and kills at 60 minutes', () => {
  let vitals = freshVitals();
  vitals = tickRadiationExposure(vitals, 'strong', STRONG_LETHAL_SEC, false);
  assert.equal(vitals.dying, true);
  assert.ok(vitals.strongSec + 1e-6 >= STRONG_LETHAL_SEC);
  assert.ok(vitals.weakSec + 1e-6 >= STRONG_LETHAL_SEC * 10);
});

test('weak zones pause the strong exposure clock', () => {
  let vitals = freshVitals();
  vitals = tickRadiationExposure(vitals, 'strong', 30, false);
  const strong = vitals.strongSec;
  vitals = tickRadiationExposure(vitals, 'weak', 120, false);
  assert.equal(vitals.strongSec, strong);
  assert.ok(vitals.weakSec > 30 * 10);
});

test('a sealed pod blocks exposure', () => {
  let vitals = freshVitals();
  vitals = tickRadiationExposure(vitals, 'strong', 1000, true);
  assert.equal(vitals.strongSec, 0);
  assert.equal(vitals.weakSec, 0);
  assert.equal(vitals.health, 1);
});

test('eight hours in the own pod restores full health from dying', () => {
  let vitals = freshVitals();
  vitals.dying = true;
  vitals.health = 0;
  vitals.weakSec = WEAK_LETHAL_SEC;
  vitals = tickPodHeal(vitals, POD_HEAL_SEC, true);
  assert.equal(vitals.dying, false);
  assert.equal(vitals.health, 1);
  assert.equal(vitals.weakSec, 0);
  assert.equal(canAct(vitals), true);
});

test('an armed nuke under radiation detonates after one minute', () => {
  const early = nukeRadTick(true, true, 10, 20);
  assert.equal(early.blast, false);
  const late = nukeRadTick(true, true, early.seconds, 40);
  assert.equal(late.blast, true);
  assert.ok(late.seconds + 1e-9 >= NUKE_RAD_BLAST_SEC);
  const safe = nukeRadTick(true, false, 50, 20);
  assert.equal(safe.seconds, 0);
  assert.equal(safe.blast, false);
});
