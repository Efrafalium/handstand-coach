import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  frameMetrics, detectHolds, analyseAttempt, angleDeg, scoreRange, passesLesson, LM,
} from '../analysis.js';

// Build 33 landmarks from a side-view skeleton (person faces +x, i.e. nose right of shoulders).
function pose(p) {
  const lms = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
  const set = (name, l, r) => { lms[l] = { ...p[name], visibility: 0.95 }; lms[r] = { ...p[name], visibility: 0.95 }; };
  lms[LM.nose] = { ...p.nose, visibility: 0.95 };
  set('s', LM.lShoulder, LM.rShoulder);
  set('e', LM.lElbow, LM.rElbow);
  set('w', LM.lWrist, LM.rWrist);
  set('h', LM.lHip, LM.rHip);
  set('k', LM.lKnee, LM.rKnee);
  set('a', LM.lAnkle, LM.rAnkle);
  return lms;
}

const PERFECT = {
  w: { x: 0.5, y: 0.92 }, e: { x: 0.5, y: 0.82 }, s: { x: 0.5, y: 0.72 }, nose: { x: 0.53, y: 0.77 },
  h: { x: 0.5, y: 0.47 }, k: { x: 0.5, y: 0.3 }, a: { x: 0.5, y: 0.12 },
};
const BANANA = { ...PERFECT, h: { x: 0.57, y: 0.47 }, k: { x: 0.55, y: 0.3 }, a: { x: 0.47, y: 0.13 } };
const BENT = { ...PERFECT, e: { x: 0.56, y: 0.82 } };
const PIKE_HOLD = {
  w: { x: 0.5, y: 0.92 }, e: { x: 0.5, y: 0.82 }, s: { x: 0.5, y: 0.72 }, nose: { x: 0.53, y: 0.78 },
  h: { x: 0.5, y: 0.45 }, k: { x: 0.33, y: 0.45 }, a: { x: 0.16, y: 0.45 },
};
const STANDING = {
  a: { x: 0.5, y: 0.92 }, k: { x: 0.5, y: 0.75 }, h: { x: 0.5, y: 0.57 }, s: { x: 0.5, y: 0.3 },
  e: { x: 0.5, y: 0.42 }, w: { x: 0.5, y: 0.52 }, nose: { x: 0.52, y: 0.22 },
};

const clip = (p, sec, fps = 30, jitter = 0) =>
  Array.from({ length: Math.round(sec * fps) }, (_, i) => {
    const q = structuredClone(p);
    if (jitter) for (const k of ['h', 'k', 'a']) q[k].x += Math.sin(i / 3) * jitter;
    return { t: i / fps, m: frameMetrics(pose(q), 1) };
  });

test('angle helper', () => {
  assert.equal(Math.round(angleDeg({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 })), 90);
  assert.equal(Math.round(angleDeg({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 0, y: -1 })), 180);
});

test('scoreRange handles both directions and clamps', () => {
  assert.equal(scoreRange(180, [172, 150]), 100);
  assert.equal(scoreRange(161, [172, 150]), 50);
  assert.equal(scoreRange(100, [172, 150]), 0);
  assert.equal(scoreRange(0.01, [0.03, 0.15]), 100);
  assert.equal(scoreRange(0.09, [0.03, 0.15]), 50);
});

test('perfect handstand frame measures as straight and stacked', () => {
  const m = frameMetrics(pose(PERFECT), 1);
  assert.ok(m.feetUp);
  assert.ok(m.elbow > 178 && m.shoulder > 178);
  assert.ok(Math.abs(m.lineDev) < 0.01);
  assert.ok(m.verticalDeg < 1);
});

test('standing person is not inverted', () => {
  const m = frameMetrics(pose(STANDING), 1);
  assert.equal(m.hipsUp, false);
  assert.equal(m.feetUp, false);
});

test('banana back is detected as arch (positive line deviation)', () => {
  const m = frameMetrics(pose(BANANA), 1);
  assert.ok(m.lineDev > 0.08, `lineDev ${m.lineDev}`);
  const r = analyseAttempt(clip(BANANA, 3));
  assert.ok(r.checks.line < 50);
  assert.equal(r.cues[0].key, 'line');
  assert.match(r.cues[0].cue, /arching/);
});

test('mirrored banana (facing left) is still an arch', () => {
  const mir = Object.fromEntries(Object.entries(BANANA).map(([k, v]) => [k, { x: 1 - v.x, y: v.y }]));
  assert.ok(frameMetrics(pose(mir), 1).lineDev > 0.08);
});

test('bent elbows lower the elbow score and produce an elbow cue', () => {
  const r = analyseAttempt(clip(BENT, 3));
  assert.ok(r.checks.elbow < 60, `elbow ${r.checks.elbow}`);
  assert.ok(r.cues.some((c) => c.key === 'elbow'));
});

test('perfect attempt scores high with no cues', () => {
  const r = analyseAttempt(clip(PERFECT, 5));
  assert.ok(Math.abs(r.bestHold - 5) < 0.1);
  assert.ok(r.overall >= 95, `overall ${r.overall}`);
  assert.equal(r.cues.length, 0);
});

test('sway is measured during the hold', () => {
  const steady = analyseAttempt(clip(PERFECT, 4));
  const wobbly = analyseAttempt(clip(PERFECT, 4, 30, 0.05));
  assert.ok(wobbly.checks.sway < steady.checks.sway);
});

test('holds: gaps are bridged, short bursts ignored, separate holds counted', () => {
  const up = clip(PERFECT, 2);
  const down = clip(STANDING, 1).map((f) => ({ ...f, t: f.t + 2 }));
  const gap = up.map((f) => ({ ...f, t: f.t + 3 })).filter((f, i) => i < 20 || i > 25); // 0.2 s dropout
  const burst = clip(PERFECT, 0.5).map((f) => ({ ...f, t: f.t + 6 }));
  const holds = detectHolds([...up, ...down, ...gap, ...burst]);
  assert.equal(holds.length, 2);
  assert.ok(holds[1].duration > 1.9);
});

test('pike hold mode', () => {
  const r = analyseAttempt(clip(PIKE_HOLD, 3), 'pike');
  assert.ok(r.bestHold > 2.9);
  assert.ok(r.overall >= 90, `overall ${r.overall}`);
  assert.equal(analyseAttempt(clip(PIKE_HOLD, 3), 'full').bestHold, 0);
});

test('distance from camera does not change scores', () => {
  const small = Object.fromEntries(Object.entries(BANANA).map(([k, v]) => [k, { x: 0.5 + (v.x - 0.5) * 0.4, y: 0.5 + (v.y - 0.5) * 0.4 }]));
  const a = analyseAttempt(clip(BANANA, 3)).checks.line;
  const b = analyseAttempt(clip(small, 3)).checks.line;
  assert.equal(a, b);
});

test('lesson pass test', () => {
  const r = analyseAttempt(clip(PERFECT, 5));
  assert.ok(passesLesson({ test: { holdSec: 5 - 0.1, minScore: 70 } }, r));
  assert.equal(passesLesson({ test: { holdSec: 10 } }, r), false);
});
