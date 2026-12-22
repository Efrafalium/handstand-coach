import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCoach } from '../coach.js';

const metric = (t, o = {}) => ({
  feetUp: true, hipsUp: true, bodyLen: 1, hipX: o.hx ?? 0.5, elbow: 178, shoulder: 178, lineDev: 0, stackDev: 0, knee: 178,
  points: { h: { x: o.hx ?? 0.5, y: 0.4 }, a: { x: o.ax ?? 0.5, y: 0.1 } }, ...o.m,
});
function run(coach, secs, fn, shape = 'straight', t0 = 0) {
  const cues = [];
  for (let t = t0; t < t0 + secs; t += 1 / 30) { const c = coach.onFrame(t, metric(t, fn?.(t) || {}), shape); if (c) cues.push({ t, ...c }); }
  return cues;
}

test('calm hold: no "slower"', () => {
  const cues = run(createCoach({ lesson: {}, lang: 'de' }), 6);
  assert.ok(!cues.some((c) => c.key === 'slower'));
});

test('fast movement → "Langsamer", cooldown ≥ 3 s, never the same cue back to back', () => {
  const coach = createCoach({ lesson: {}, lang: 'de' });
  const cues = run(coach, 12, (t) => ({ hx: 0.5 + 0.2 * Math.sin(t * 8), ax: 0.5 + 0.3 * Math.sin(t * 8) }));
  assert.ok(cues.length >= 1);
  assert.match(cues[0].text, /Langsamer/);
  for (let i = 1; i < cues.length; i++) {
    assert.ok(cues[i].t - cues[i - 1].t >= 3 - 1e-6, 'cooldown');
    assert.notEqual(cues[i].key, cues[i - 1].key);
  }
});

test('expected shape reached → announced; wrong shape → correction', () => {
  const ok = run(createCoach({ lesson: { shape: 'tuck' }, lang: 'de' }), 4, null, 'tuck');
  assert.equal(ok[0].text, 'Päckchen – halten');
  const bad = run(createCoach({ lesson: { shape: 'straight' }, lang: 'de' }), 4, null, 'straddle');
  assert.equal(bad[0].text, 'Beine zusammen und strecken');
});

test('line fault (open shoulders) is coached', () => {
  const cues = run(createCoach({ lesson: {}, lang: 'de' }), 4, () => ({ m: { shoulder: 140 } }));
  assert.equal(cues[0].text, 'Schultern öffnen');
});

test('attempt end: good → noch eine Runde, mediocre → fix + noch eine, bad → Pause', () => {
  const lesson = { test: { holdSec: 5, minScore: 70 } };
  const good = createCoach({ lesson, lang: 'de' }).onAttemptEnd({ bestHold: 8, overall: 90, holds: [{}], cues: [], measures: {} });
  assert.equal(good.text, 'Gut! Noch eine Runde');
  const mid = createCoach({ lesson, lang: 'de' }).onAttemptEnd({ bestHold: 3, overall: 60, holds: [{}], cues: [{ key: 'shoulder' }], measures: {} });
  assert.equal(mid.text, 'Schultern öffnen. Noch eine Runde');
  const bad = createCoach({ lesson, lang: 'de' }).onAttemptEnd({ bestHold: 0, overall: null, holds: [], cues: [], measures: {} });
  assert.equal(bad.text, 'Pause, dann ruhiger');
  assert.match(createCoach({ lesson, lang: 'en' }).onAttemptEnd({ bestHold: 8, overall: 90, holds: [{}], cues: [], measures: {} }).text, /one more round/i);
  assert.match(createCoach({ lesson, lang: 'fr' }).onAttemptEnd({ bestHold: 8, overall: 90, holds: [{}], cues: [], measures: {} }).text, /one more round/i);
});
