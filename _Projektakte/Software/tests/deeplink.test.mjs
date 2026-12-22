import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lessonFromQuery } from '../deeplink.js';

test('coach ids pass through', () => {
  assert.equal(lessonFromQuery('?lesson=kickup'), 'kickup');
  assert.equal(lessonFromQuery('?a=1&lesson=press'), 'press');
});
test('Akro catalog ids are mapped', () => {
  const m = { 'hs.wrist-shoulder-prep': 'warmup', 'hs.hollow-body': 'hollow', 'hs.pike-hold-box': 'pike',
    'hs.chest-to-wall-handstand': 'wall', 'hs.kick-up': 'kickup', 'hs.heel-pull': 'heelpull',
    'hs.freestanding-10s': 'free10', 'hs.freestanding-30s': 'free30', 'hs.press': 'press' };
  for (const [k, v] of Object.entries(m)) assert.equal(lessonFromQuery(`?lesson=${k}`), v);
});
test('unknown or missing → null', () => {
  for (const s of ['', '?lesson=nope', '?lesson=', '?x=1', '?lesson=hs.unknown', '?lesson=constructor', undefined])
    assert.equal(lessonFromQuery(s), null);
});
