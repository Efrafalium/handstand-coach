import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, startLessonFromAnswers } from '../lessons.js';

const SHAPES = ['straight', 'tuck', 'diamond', 'straddle', 'stag'];

test('lesson ids are unique', () => {
  const ids = LESSONS.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('every lesson is complete', () => {
  for (const l of LESSONS) {
    for (const f of ['title', 'level', 'goal', 'drill']) assert.ok(l[f], `${l.id}.${f}`);
    assert.ok(l.steps.length && l.cues.length, `${l.id} steps/cues`);
    assert.ok(l.test || l.selfCheck, `${l.id} needs test or selfCheck`);
    if (l.mode) assert.ok(l.test && l.testText && l.camera, `${l.id}: camera lesson needs test, testText, camera`);
    else assert.ok(l.selfCheck, `${l.id} selfCheck`);
  }
});

test('shape fields are valid and only on full-body camera lessons', () => {
  for (const l of LESSONS) {
    if (!l.shape) continue;
    assert.ok(SHAPES.includes(l.shape), `${l.id} shape ${l.shape}`);
    assert.equal(l.mode, 'full', `${l.id} shape needs mode full`);
    if (l.test.shapeSec != null) assert.ok(l.test.shapeSec > 0 && l.test.shapeSec <= l.test.holdSec, `${l.id} shapeSec`);
  }
  for (const s of SHAPES) assert.ok(LESSONS.some((l) => l.shape === s), `a lesson for shape ${s}`);
});

test('no roll content yet', () => {
  for (const l of LESSONS) {
    const text = JSON.stringify([l.title, l.goal, l.steps, l.cues, l.drill]);
    assert.ok(!/\broll/i.test(text), `${l.id} mentions rolls`);
  }
});

test('onboarding start indices point at the intended lessons', () => {
  const id = (a) => LESSONS[startLessonFromAnswers(a)].id;
  assert.equal(id({ pain: 'yes' }), 'warmup');
  assert.equal(id({ free: '10' }), 'free30');
  assert.equal(id({ free: 'few' }), 'heelpull');
  assert.equal(id({ wall: 'yes', kick: 'yes' }), 'heelpull');
  assert.equal(id({ wall: 'yes' }), 'kickup');
  assert.equal(id({ pike: 'yes' }), 'wall');
  assert.equal(id({ plank: 'yes' }), 'pike');
  assert.equal(id({}), 'warmup');
});
