import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MATCH_LEVELS,
  buildMatchDeck,
  ensureHourCodes,
  flipMatchCard,
  hourCountFromProgress,
  makeDecipherHex,
  resolveMatchPair,
  rewardSecondsForLevel,
} from './match.js';

test('match levels award 60 / 120 / 240 minutes', () => {
  assert.equal(MATCH_LEVELS.length, 3);
  assert.equal(rewardSecondsForLevel('easy'), 60 * 60);
  assert.equal(rewardSecondsForLevel('normal'), 120 * 60);
  assert.equal(rewardSecondsForLevel('hard'), 240 * 60);
});

test('deck sizes are 2x2 / 4x4 / 6x6 with paired animals', () => {
  const tiny = buildMatchDeck(2, () => 0);
  assert.equal(tiny.length, 4);
  const animals = new Set(tiny.map((card) => card.animal));
  assert.equal(animals.size, 2);
  assert.equal(buildMatchDeck(4, () => 0).length, 16);
  assert.equal(buildMatchDeck(6, () => 0).length, 36);
});

test('only two cards may be open, matching clears them', () => {
  const deck = [
    { id: 0, animal: '🐶', flipped: false, matched: false },
    { id: 1, animal: '🐱', flipped: false, matched: false },
    { id: 2, animal: '🐶', flipped: false, matched: false },
    { id: 3, animal: '🐱', flipped: false, matched: false },
  ];
  const one = flipMatchCard(deck, 0);
  assert.equal(one.opened.length, 1);
  const two = flipMatchCard(one.cards, 2);
  assert.equal(two.opened.length, 2);
  const blocked = flipMatchCard(two.cards, 1);
  assert.equal(blocked.changed, false);
  const resolved = resolveMatchPair(two.cards);
  assert.equal(resolved.matched, true);
  assert.equal(resolved.cards.filter((card) => card.matched).length, 2);
});

test('hex codes appear only on whole hours', () => {
  assert.equal(hourCountFromProgress(3599), 0);
  assert.equal(hourCountFromProgress(3600), 1);
  assert.equal(hourCountFromProgress(7200), 2);
  let n = 0;
  const rand = () => {
    n += 0.01;
    return n % 1;
  };
  const first = ensureHourCodes([], 3600, rand);
  assert.equal(first.length, 1);
  assert.equal(first[0].length, 32);
  assert.match(first[0], /^[0-9a-f]{32}$/);
  const same = ensureHourCodes(first, 7199, rand);
  assert.deepEqual(same, first);
  const more = ensureHourCodes(first, 7200, rand);
  assert.equal(more.length, 2);
  assert.equal(more[0], first[0]);
  assert.equal(makeDecipherHex(() => 0).length, 32);
});
