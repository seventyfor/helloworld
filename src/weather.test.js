import test from 'node:test';
import assert from 'node:assert/strict';
import {
  weatherKindAt, solarAltitude, isDaytime, WEATHER_KINDS, WEATHER_LABEL,
} from './weather.js';
import {
  CLOCK_START, DAY_SECONDS, formatWorldDateTime, moonPhase01, worldDateTime,
  worldSecondsAtTimeOfDay, WORLD_EPOCH_YEAR,
} from './seal.js';

test('world clock starts 2426-01-01 08:00:00', () => {
  assert.equal(formatWorldDateTime(CLOCK_START), '2426-01-01 08:00:00');
  const p = worldDateTime(CLOCK_START);
  assert.equal(p.year, WORLD_EPOCH_YEAR);
  assert.equal(p.month, 1);
  assert.equal(p.day, 1);
  assert.equal(p.hour, 8);
});

test('world clock advances past midnight into the next calendar day', () => {
  const next = worldDateTime(CLOCK_START + 16 * 3600);
  assert.equal(formatWorldDateTime(CLOCK_START + 16 * 3600), '2426-01-02 00:00:00');
  assert.equal(next.day, 2);
  assert.equal(next.hour, 0);
});

test('setting time of day keeps the current calendar day', () => {
  const later = CLOCK_START + 3 * DAY_SECONDS + 10 * 3600; // day 4, 10:00 if from midnight… 
  // CLOCK_START is day0 08:00; +3 days + (10:00 - 08:00) = day3 10:00
  const base = CLOCK_START + 3 * DAY_SECONDS;
  const atTen = worldSecondsAtTimeOfDay(base, 10, 30, 0);
  const p = worldDateTime(atTen);
  assert.equal(p.day, 4); // Jan 1 + 3 days = Jan 4
  assert.equal(p.hour, 10);
  assert.equal(p.minute, 30);
});

test('sunrise and sunset bracket 06:00–18:00', () => {
  assert.ok(solarAltitude(6 * 3600) < 0.05);
  assert.ok(solarAltitude(12 * 3600) > 0.95);
  assert.ok(solarAltitude(18 * 3600) < 0.05);
  assert.ok(solarAltitude(0) < 0);
  assert.ok(solarAltitude(21 * 3600) < 0);
  assert.equal(isDaytime(8 * 3600), true);
  assert.equal(isDaytime(22 * 3600), false);
});

test('moon phase is new near day 1 and full near day 15', () => {
  assert.ok(moonPhase01(2426, 1, 1) < 0.05);
  assert.ok(Math.abs(moonPhase01(2426, 1, 16) - 0.5) < 0.05);
  assert.ok(moonPhase01(2426, 2, 1) < 0.05);
});

test('weather kinds roll deterministically and cover all types', () => {
  const seen = new Set();
  for (let i = 0; i < 80; i += 1) {
    seen.add(weatherKindAt(i * 3 * 3600));
  }
  for (const k of WEATHER_KINDS) {
    assert.ok(seen.has(k), `missing weather ${k}`);
    assert.ok(WEATHER_LABEL[k]);
  }
  assert.equal(weatherKindAt(0), weatherKindAt(100));
  assert.equal(weatherKindAt(0), weatherKindAt(3 * 3600 - 1));
});
