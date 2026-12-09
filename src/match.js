export const MATCH_ANIMALS = [
  '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨',
  '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🐦',
];

export const MATCH_LEVELS = [
  { id: 'easy', label: '简单', size: 2, rewardMin: 60 },
  { id: 'normal', label: '普通', size: 4, rewardMin: 120 },
  { id: 'hard', label: '困难', size: 6, rewardMin: 240 },
];

export function matchLevelById(id) {
  return MATCH_LEVELS.find((level) => level.id === id) || MATCH_LEVELS[0];
}

export function shuffleInPlace(list, rand = Math.random) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

export function buildMatchDeck(size, rand = Math.random) {
  const pairs = (size * size) / 2;
  if (!Number.isInteger(pairs) || pairs < 1 || pairs > MATCH_ANIMALS.length) {
    throw new Error(`unsupported match size ${size}`);
  }
  const animals = MATCH_ANIMALS.slice(0, pairs);
  const deck = [];
  animals.forEach((animal, index) => {
    deck.push({ id: index * 2, animal, flipped: false, matched: false });
    deck.push({ id: index * 2 + 1, animal, flipped: false, matched: false });
  });
  return shuffleInPlace(deck, rand);
}

export function flipMatchCard(cards, index) {
  if (index < 0 || index >= cards.length) return { cards, opened: [], changed: false };
  const card = cards[index];
  if (!card || card.matched || card.flipped) return { cards, opened: openIndexes(cards), changed: false };
  const opened = openIndexes(cards);
  if (opened.length >= 2) return { cards, opened, changed: false };
  const next = cards.map((item, i) => (i === index ? { ...item, flipped: true } : item));
  return { cards: next, opened: openIndexes(next), changed: true };
}

export function resolveMatchPair(cards) {
  const opened = openIndexes(cards);
  if (opened.length < 2) return { cards, matched: false, cleared: false, pending: opened.length === 1 };
  const [a, b] = opened;
  const same = cards[a].animal === cards[b].animal;
  const next = cards.map((item, i) => {
    if (i !== a && i !== b) return item;
    if (same) return { ...item, matched: true, flipped: true };
    return { ...item, flipped: false };
  });
  return {
    cards: next,
    matched: same,
    cleared: next.every((item) => item.matched),
    pending: false,
  };
}

export function openIndexes(cards) {
  return cards.reduce((list, card, index) => {
    if (card.flipped && !card.matched) list.push(index);
    return list;
  }, []);
}

export function makeDecipherHex(rand = Math.random) {
  let out = '';
  for (let i = 0; i < 32; i += 1) {
    out += Math.floor(rand() * 16).toString(16);
  }
  return out;
}

// Full hours only: 1h → 1 code, 1h59m → still 1 code.
export function hourCountFromProgress(seconds) {
  return Math.max(0, Math.floor(Math.max(0, seconds) / 3600));
}

export function ensureHourCodes(codes, seconds, rand = Math.random) {
  const need = hourCountFromProgress(seconds);
  const next = Array.isArray(codes) ? codes.slice(0, need) : [];
  while (next.length < need) next.push(makeDecipherHex(rand));
  return next;
}

export function rewardSecondsForLevel(levelId) {
  return matchLevelById(levelId).rewardMin * 60;
}
