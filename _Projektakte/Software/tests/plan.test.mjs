import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEEKS, EXERCISES, sessionFor, cycleWeek, timerPhases } from '../plan.js';

test('every session of the cycle lasts 20–35 min and has all four phases', () => {
  for (let w = 0; w < WEEKS.length; w++) for (const level of ['base', 'adv']) {
    const s = sessionFor(w, level);
    assert.ok(s.minutes >= 20 && s.minutes <= 35, `${s.week}/${level}: ${s.minutes} min`);
    for (const ph of ['warmup', 'prep', 'main', 'cool']) assert.ok(s.blocks.some((b) => b.phase === ph), `${s.week} ${ph}`);
    assert.ok(s.blocks.some((b) => EXERCISES[b.id].camera), `${s.week} has a camera block`);
    for (const b of s.blocks) assert.ok(EXERCISES[b.id], b.id);
  }
});

test('cycle weeks follow the calendar and wrap after 4 weeks', () => {
  const d = (s) => new Date(s + 'T12:00:00');
  assert.equal(cycleWeek('2026-12-07', d('2026-12-07')), 0);
  assert.equal(cycleWeek('2026-12-07', d('2026-12-13')), 0);
  assert.equal(cycleWeek('2026-12-07', d('2026-12-14')), 1);
  assert.equal(cycleWeek('2026-12-07', d('2026-12-28')), 3);
  assert.equal(cycleWeek('2026-12-07', d('2027-01-04')), 0);
});

test('timer phases: sets with rest, per side, ladder', () => {
  assert.equal(timerPhases({ sets: 3, reps: 10 }).length, 0);
  assert.deepEqual(timerPhases({ time: 60 }).map((p) => p.sec), [60]);
  assert.deepEqual(timerPhases({ sets: 2, sec: 30, rest: 15 }).map((p) => `${p.kind}${p.sec}`), ['work30', 'rest15', 'work30']);
  assert.equal(timerPhases({ sets: 3, sec: 10, rest: 30, side: true }).filter((p) => p.kind === 'work').length, 6);
  assert.deepEqual(timerPhases({ ladder: [20, 30], rest: 40 }).map((p) => p.sec), [20, 40, 30]);
});
