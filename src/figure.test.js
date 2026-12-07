import test from 'node:test';
import assert from 'node:assert/strict';
import { figureExtent, figureParts } from './figure.js';

test('the figure stands on the floor and is about 1.9 metres tall', () => {
  const extent = figureExtent();
  assert.ok(Math.abs(extent.min) < 0.001);
  assert.ok(Math.abs(extent.max - 1.9) < 0.02);
  assert.ok(figureParts().some((part) => part.name === 'head'));
  assert.ok(figureParts().some((part) => part.name.startsWith('foot')));
});
