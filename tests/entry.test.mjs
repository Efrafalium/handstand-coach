import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyseAttempt, passesLesson, LM } from '../analysis.js';

// Side-view skeleton; a2 = optional second ankle (legs split).
function pose(p) {
  const lms = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
  const set = (name, l, r) => { lms[l] = { ...p[name], visibility: 0.95 }; lms[r] = { ...p[name], visibility: 0.95 }; };
  lms[LM.nose] = { ...(p.nose || { x: p.s.x - 0.04, y: p.s.y + 0.04 }), visibility: 0.95 };
  set('s', LM.lShoulder, LM.rShoulder); set('e', LM.lElbow, LM.rElbow); set('w', LM.lWrist, LM.rWrist);
  set('h', LM.lHip, LM.rHip); set('k', LM.lKnee, LM.rKnee); set('a', LM.lAnkle, LM.rAnkle);
  if (p.a2) lms[LM.rAnkle] = { ...p.a2, visibility: 0.95 };
  return lms;
}
const P = (o) => Object.fromEntries(Object.entries(o).map(([k, [x, y]]) => [k, { x, y }]));
const HS = P({ w: [0.5, 0.92], e: [0.5, 0.82], s: [0.5, 0.72], nose: [0.47, 0.77], h: [0.5, 0.47], k: [0.5, 0.3], a: [0.5, 0.12] });
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
// Keyframes [[t, pose]] → frames at 30 fps, analysed like the app does.
function run(keys, mode = 'full') {
  const end = keys.at(-1)[0], frames = [];
  for (let i = 0; i <= Math.round(end * 30); i++) {
    const t = i / 30;
    let j = keys.findIndex((k, n) => n < keys.length - 1 && t >= k[0] && t <= keys[n + 1][0]);
    if (j < 0) j = keys.length - 2;
    const [t0, A] = keys[j], [t1, B] = keys[j + 1];
    const f = ease((t - t0) / (t1 - t0 || 1)), q = {};
    for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
      const a = A[k] || A.a, b = B[k] || B.a;
      q[k] = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
    frames.push({ t, lms: pose(q) });
  }
  return analyseAttempt(frames.map(({ t, lms }) => ({ t, m: frameMetricsFor(lms) })), mode);
}
import { frameMetrics } from '../analysis.js';
const frameMetricsFor = (lms) => frameMetrics(lms, 1);

const CROUCH = P({ w: [0.5, 0.92], e: [0.495, 0.84], s: [0.49, 0.76], h: [0.66, 0.68], k: [0.54, 0.73], a: [0.7, 0.92] });
const TUCK_LIFT = P({ w: [0.5, 0.92], e: [0.45, 0.84], s: [0.41, 0.76], h: [0.58, 0.63], k: [0.47, 0.62], a: [0.6, 0.7] });
const TUCK_STACK = P({ w: [0.5, 0.92], e: [0.475, 0.83], s: [0.45, 0.74], h: [0.5, 0.52], k: [0.4, 0.58], a: [0.55, 0.55] });
const TUCK_LOST = P({ w: [0.5, 0.92], e: [0.46, 0.84], s: [0.42, 0.75], h: [0.57, 0.57], k: [0.5, 0.46], a: [0.6, 0.32] });

const PIKE_START = P({ w: [0.5, 0.92], e: [0.46, 0.84], s: [0.42, 0.76], h: [0.62, 0.58], k: [0.7, 0.75], a: [0.78, 0.92] });
const PIKE_LIFT = P({ w: [0.5, 0.92], e: [0.455, 0.84], s: [0.41, 0.76], h: [0.58, 0.53], k: [0.66, 0.66], a: [0.73, 0.8] });
const PIKE_STACK = P({ w: [0.5, 0.92], e: [0.475, 0.83], s: [0.45, 0.74], h: [0.5, 0.5], k: [0.6, 0.52], a: [0.7, 0.54] });
// Straddle seen from the side: legs point sideways, so they look much shorter.
const short = (p, f) => ({ ...p, k: { x: p.h.x + (p.k.x - p.h.x) * f, y: p.h.y + (p.k.y - p.h.y) * f }, a: { x: p.h.x + (p.a.x - p.h.x) * f, y: p.h.y + (p.a.y - p.h.y) * f } });

test('tuck press with compression held: tuck, high compression score', () => {
  const r = run([[0, CROUCH], [0.5, CROUCH], [1.7, TUCK_LIFT], [2.9, TUCK_STACK], [3.7, HS], [7, HS]]);
  assert.equal(r.entry?.type, 'tuck');
  assert.ok(r.entry.checks.compression >= 85, JSON.stringify(r.entry));
  assert.ok(r.entry.checks.pressArms >= 85);
  assert.ok(r.entry.checks.control >= 85, JSON.stringify(r.entry.measures));
});

test('tuck press that opens the legs before the hips are stacked: compression fault', () => {
  const r = run([[0, CROUCH], [0.5, CROUCH], [1.7, TUCK_LIFT], [2.3, TUCK_LOST], [3.3, HS], [7, HS]]);
  assert.equal(r.entry?.type, 'tuck');
  assert.ok(r.entry.checks.compression < 60, JSON.stringify(r.entry));
  assert.equal(r.entry.cues[0].key, 'compression');
  assert.ok(r.entry.worstT.compression > 1.7 && r.entry.worstT.compression < 3.3);
});

test('pike press is recognised as pike', () => {
  const r = run([[0, PIKE_START], [0.5, PIKE_START], [1.6, PIKE_LIFT], [2.8, PIKE_STACK], [3.8, HS], [7, HS]]);
  assert.equal(r.entry?.type, 'pike');
  assert.ok(r.entry.checks.compression >= 70, JSON.stringify(r.entry));
});

test('straddle press (legs foreshortened from the side) is recognised as straddle', () => {
  // Start: feet on the floor beside the hands, legs only shortened sideways.
  const startX = { ...PIKE_START, k: { ...PIKE_START.k, x: 0.62 + 0.08 * 0.4 }, a: { ...PIKE_START.a, x: 0.62 + 0.16 * 0.4 } };
  const r = run([[0, startX], [0.5, startX], [1.6, short(PIKE_LIFT, 0.5)], [2.8, short(PIKE_STACK, 0.5)], [3.8, HS], [7, HS]]);
  assert.equal(r.entry?.type, 'straddle', JSON.stringify(r.entry));
});

test('kick-up (legs split at take-off) is recognised as kick, without press score', () => {
  const kick = { ...PIKE_START, a2: PIKE_START.a };
  const split = { ...PIKE_LIFT, a: { x: 0.78, y: 0.92 }, a2: { x: 0.6, y: 0.45 } };
  const r = run([[0, kick], [0.5, kick], [1.0, split], [1.6, HS], [5, HS]]);
  assert.equal(r.entry?.type, 'kick');
  assert.equal(r.entry.overall, null);
});

test('jumping up in 0.3 s scores low on control', () => {
  const r = run([[0, CROUCH], [0.5, CROUCH], [0.65, TUCK_LIFT], [0.8, TUCK_STACK], [1.1, HS], [5, HS]]);
  assert.ok(r.entry && r.entry.checks.control < 40, JSON.stringify(r.entry?.measures));
});

test('press lesson needs a press entry with enough score', () => {
  const lesson = { test: { holdSec: 2, entryScore: 60 } };
  const good = run([[0, CROUCH], [0.5, CROUCH], [1.7, TUCK_LIFT], [2.9, TUCK_STACK], [3.7, HS], [7, HS]]);
  const kick = run([[0, { ...PIKE_START, a2: PIKE_START.a }], [0.5, { ...PIKE_START, a2: PIKE_START.a }], [1.0, { ...PIKE_LIFT, a: { x: 0.78, y: 0.92 }, a2: { x: 0.6, y: 0.45 } }], [1.6, HS], [5, HS]]);
  assert.ok(passesLesson(lesson, good));
  assert.ok(!passesLesson(lesson, kick));
});
