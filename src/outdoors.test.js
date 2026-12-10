import test from 'node:test';
import assert from 'node:assert/strict';
import {
  drawbridgeStandNearGate, drawbridgeStandNearRim, drawbridgeWalkBounds, pointOnDrawbridge,
} from './outdoors.js';
import { WELL_WEST_X } from './grounds.js';
import { pointInWell } from './grounds.js';

test('west-gate exit spot stands on the drawbridge deck, not below it', () => {
  const bounds = drawbridgeWalkBounds(0.2);
  const spot = drawbridgeStandNearGate();
  assert.equal(spot.y, bounds.deckY);
  assert.ok(pointOnDrawbridge(spot.x, spot.z, 0.2, spot.y));
  const rim = drawbridgeStandNearRim();
  assert.equal(rim.y, bounds.deckY);
  assert.ok(pointOnDrawbridge(rim.x, rim.z, 0.2, rim.y));
});

test('west rim of the drawbridge opens onto dirt past the well wall', () => {
  const bodyR = 0.18;
  const bounds = drawbridgeWalkBounds(bodyR);
  assert.ok(bounds.maxX < WELL_WEST_X);
  // A short step west from the rim must clear the well (no slideInWell pull-back).
  const stepX = WELL_WEST_X + bodyR + 0.08;
  assert.equal(pointInWell(stepX, bounds.z, bodyR), false);
  assert.equal(pointOnDrawbridge(stepX, bounds.z, bodyR, bounds.deckY), false);
});
