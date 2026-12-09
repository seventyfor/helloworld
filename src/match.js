export const MATCH_ANIMALS = [
  '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨',
  '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🐦',
];

export const MATCH_LEVELS = [
  { id: 'easy', label: '简单', size: 2, rewardMin: 60 },
  { id: 'normal', label: '普通', size: 4, rewardMin: 120 },
  { id: 'hard', label: '困难', size: 6, rewardMin: 240 },
];

// Full meteor ciphertext. Each whole decipher hour reveals the next 32 hex chars.
export const METEOR_CIPHER_HEX = '466174652077726f746520746865207363726970742e2049206a75737420666f72676f7420616c6c206d79206c696e657320616e642061642d6c69626265642e';
export const METEOR_PHRASE = 'Fate wrote the script. I just forgot all my lines and ad-libbed.';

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

export function hexToAscii(hex) {
  const clean = String(hex || '').replace(/[^0-9a-f]/gi, '');
  let out = '';
  for (let i = 0; i + 1 < clean.length; i += 2) {
    out += String.fromCharCode(parseInt(clean.slice(i, i + 2), 16));
  }
  return out;
}

export function cipherChunkForHour(hourIndex) {
  const start = hourIndex * 32;
  if (start >= METEOR_CIPHER_HEX.length) return null;
  return METEOR_CIPHER_HEX.slice(start, Math.min(start + 32, METEOR_CIPHER_HEX.length));
}

// Full hours only: 1h → 1 code, 1h59m → still 1 code.
export function hourCountFromProgress(seconds) {
  return Math.max(0, Math.floor(Math.max(0, seconds) / 3600));
}

export function ensureHourCodes(_codes, seconds) {
  const need = hourCountFromProgress(seconds);
  const next = [];
  for (let i = 0; i < need; i += 1) {
    const chunk = cipherChunkForHour(i);
    if (!chunk) break;
    next.push(chunk);
  }
  return next;
}

export function rewardSecondsForLevel(levelId) {
  return matchLevelById(levelId).rewardMin * 60;
}

export function phraseSilencesMeteor(input) {
  return String(input ?? '') === METEOR_PHRASE;
}
