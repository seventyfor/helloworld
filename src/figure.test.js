import test from 'node:test';
import assert from 'node:assert/strict';
import { figureExtent, figureParts } from './figure.js';

test('the block figure stands on the floor with a head and a front', () => {
  const extent = figureExtent();
  const parts = figureParts();
  assert.ok(Math.abs(extent.min) < 0.001);
  assert.ok(Math.abs(extent.max - 1.86) < 0.02);
  assert.ok(parts.some((part) => part.role === 'head'));
  assert.ok(parts.some((part) => part.role === 'torso'));
  assert.ok(parts.every((part) => part.hz > 0));
});
