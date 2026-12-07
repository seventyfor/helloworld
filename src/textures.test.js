import test from 'node:test';
import assert from 'node:assert/strict';
import { TEX_SIZE, texturePixels } from './textures.js';

function checksum(style, part) {
  const data = texturePixels(style, part);
  let n = 0;
  for (let i = 0; i < data.length; i += 17) n = (n + data[i] * (i + 3)) % 1000003;
  return n;
}

test('each floor style and the cosmic overlap look different', () => {
  const styles = ['medieval', 'japanese', 'chinese', 'scifi'];
  const parts = ['wall', 'floor', 'ceiling', 'doorOut', 'doorIn', 'corridorFloor', 'corridorWall'];
  const seen = new Set();
  for (const style of styles) {
    for (const part of parts) {
      const data = texturePixels(style, part);
      assert.equal(data.length, TEX_SIZE * TEX_SIZE * 4);
      const id = `${style}:${part}:${checksum(style, part)}`;
      assert.equal(seen.has(checksum(style, part)), false, id);
      seen.add(checksum(style, part));
    }
  }
});
