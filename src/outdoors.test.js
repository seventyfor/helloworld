import test from 'node:test';
import assert from 'node:assert/strict';
import {
  drawbridgeStandNearGate, drawbridgeStandNearRim, drawbridgeWalkBounds, pointOnDrawbridge,
} from './outdoors.js';

test('west-gate exit spot stands on the drawbridge deck, not below it', () => {
  const bounds = drawbridgeWalkBounds(0.2);
  const spot = drawbridgeStandNearGate();
  assert.equal(spot.y, bounds.deckY);
  assert.ok(pointOnDrawbridge(spot.x, spot.z, 0.2, spot.y));
  const rim = drawbridgeStandNearRim();
  assert.equal(rim.y, bounds.deckY);
  assert.ok(pointOnDrawbridge(rim.x, rim.z, 0.2, rim.y));
});
