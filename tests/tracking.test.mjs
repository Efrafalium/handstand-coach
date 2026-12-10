import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickAthlete, bodyOf } from '../tracking.js';
import { frameMetrics, analyseAttempt } from '../analysis.js';

const ASPECT = 16 / 9;
// simple side-view skeleton: centre (cx, cy) in picture units, torso length `size` (y units), upside down if hs
function person(cx, cy, size, hs = false) {
  const lms = Array.from({ length: 33 }, () => ({ x: cx, y: cy, z: 0, visibility: 0.9 }));
  const d = hs ? -1 : 1; // standing: shoulders above hips; handstand: shoulders below hips
  const put = (ids, dy) => ids.forEach((i) => { lms[i] = { x: cx, y: cy + d * dy * size, z: 0, visibility: 0.9 }; });
  put([0, 2, 5, 7, 8], -0.8); put([11, 12], -0.5); put([13, 14], -0.85); put([15, 16], -1.2); // arms overhead
  put([23, 24], 0.5); put([25, 26], 1.05); put([27, 28], 1.6);
  return lms;
}

test('first lock takes the big central person', () => {
  const r = pickAthlete([person(0.15, 0.5, 0.08), person(0.5, 0.5, 0.15)], null, 0, ASPECT);
  assert.equal(r.index, 1);
});

test('a passer-by in front of the camera (bigger) is ignored, athlete stays locked', () => {
  let tr = null;
  const athlete = person(0.5, 0.5, 0.15, true);
  for (let i = 0; i < 30; i++) tr = pickAthlete([athlete], tr, i / 30, ASPECT).track;
  // passer-by walks through, closer to the camera → much bigger; model lists them first
  for (let i = 0; i < 30; i++) {
    const x = 0.1 + i * 0.03;
    const r = pickAthlete([person(x, 0.5, 0.3), athlete], tr, 1 + i / 30, ASPECT);
    assert.equal(r.index, 1, `frame ${i}`); tr = r.track;
    assert.equal(r.ignored.length, 1);
  }
});

test('a passer-by at the same distance but far away in the picture is ignored', () => {
  let tr = null;
  const athlete = person(0.5, 0.5, 0.15, true);
  for (let i = 0; i < 10; i++) tr = pickAthlete([athlete], tr, i / 30, ASPECT).track;
  const r = pickAthlete([person(0.9, 0.5, 0.15)], tr, 0.4, ASPECT);
  assert.equal(r.index, -1, 'athlete hidden → nobody, not the other person');
});

test('after the athlete has been gone for a while, the lock is released', () => {
  let tr = pickAthlete([person(0.5, 0.5, 0.15)], null, 0, ASPECT).track;
  const r = pickAthlete([person(0.85, 0.5, 0.1)], tr, 5, ASPECT);
  assert.equal(r.index, 0);
});

test('a fast kick-up does not lose the athlete', () => {
  let tr = pickAthlete([person(0.5, 0.6, 0.15)], null, 0, ASPECT).track;
  // hips swing up ~1 torso length within 1/3 s
  for (let i = 1; i <= 10; i++) {
    const r = pickAthlete([person(0.5 + i * 0.01, 0.6 - i * 0.015, 0.15, i > 5)], tr, i / 30, ASPECT);
    assert.equal(r.index, 0, `frame ${i}`); tr = r.track;
  }
});

test('hold analysis is unchanged by someone walking through', () => {
  const frames = [];
  let tr = null;
  for (let i = 0; i < 150; i++) {
    const time = i / 30;
    const poses = [person(0.5, 0.5, 0.15, true)];
    if (i > 40 && i < 90) poses.unshift(person(0.05 + (i - 40) * 0.02, 0.45, 0.32)); // passer-by
    const r = pickAthlete(poses, tr, time, ASPECT); tr = r.track;
    frames.push({ t: time, m: r.lms ? frameMetrics(r.lms, ASPECT) : null });
  }
  const res = analyseAttempt(frames, 'full');
  assert.equal(res.holds.length, 1, 'one continuous hold');
  assert.ok(res.holds[0].duration > 4.5, `hold ${res.holds[0].duration}`);
});

test('hidden torso → no body', () => {
  const p = person(0.5, 0.5, 0.15); p[23].visibility = 0.1;
  assert.equal(bodyOf(p, ASPECT), null);
});

test('lock survives the clock restarting when recording starts', () => {
  let tr = null;
  for (let i = 0; i < 10; i++) tr = pickAthlete([person(0.5, 0.5, 0.15)], tr, 1000 + i / 30, ASPECT).track;
  const r = pickAthlete([person(0.1, 0.5, 0.3), person(0.5, 0.5, 0.15)], tr, 0, ASPECT);
  assert.equal(r.index, 1);
});
