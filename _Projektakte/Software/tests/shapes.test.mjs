import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyShape, shapeTimeline } from '../shapes.js';

// Upright handstand, image coordinates (y down): hands at the bottom, legs up. Torso = 0.25.
function pose({ kneeL, kneeR, ankleL, ankleR, hipY = 0.5, wristY = 0.9 }) {
  const lms = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }));
  const set = (i, [x, y]) => { lms[i] = { x, y, visibility: 1 }; };
  set(0, [0.5, 0.88]);
  set(11, [0.47, 0.75]); set(12, [0.53, 0.75]);
  set(15, [0.47, wristY]); set(16, [0.53, wristY]);
  set(13, [0.47, 0.82]); set(14, [0.53, 0.82]);
  set(23, [0.47, hipY]); set(24, [0.53, hipY]);
  set(25, kneeL); set(26, kneeR); set(27, ankleL); set(28, ankleR);
  return lms;
}
const straight = pose({ kneeL: [0.47, 0.35], kneeR: [0.53, 0.35], ankleL: [0.47, 0.2], ankleR: [0.53, 0.2] });
const tuck = pose({ kneeL: [0.47, 0.38], kneeR: [0.53, 0.38], ankleL: [0.47, 0.5], ankleR: [0.53, 0.5] });
const diamond = pose({ kneeL: [0.35, 0.38], kneeR: [0.65, 0.38], ankleL: [0.48, 0.47], ankleR: [0.52, 0.47] });
const straddle = pose({ kneeL: [0.33, 0.35], kneeR: [0.67, 0.35], ankleL: [0.2, 0.2], ankleR: [0.8, 0.2] });
const stag = pose({ kneeL: [0.47, 0.35], kneeR: [0.53, 0.36], ankleL: [0.47, 0.2], ankleR: [0.62, 0.36] });
const pike = pose({ kneeL: [0.6, 0.5], kneeR: [0.6, 0.5], ankleL: [0.75, 0.5], ankleR: [0.75, 0.5] });

test('classifies each figure', () => {
  const cases = { straight, tuck, diamond, straddle, stag, pike };
  for (const [name, lms] of Object.entries(cases)) {
    const r = classifyShape(lms, 1);
    assert.equal(r.shape, name);
    assert.ok(r.confidence > 0.3 && r.confidence <= 1);
  }
});

test('not inverted or missing body → null', () => {
  const standing = pose({ kneeL: [0.47, 0.6], kneeR: [0.53, 0.6], ankleL: [0.47, 0.7], ankleR: [0.53, 0.7], hipY: 0.9, wristY: 0.5 });
  assert.equal(classifyShape(standing, 1).shape, null);
  assert.equal(classifyShape(null).shape, null);
  const hidden = structuredClone(straight); hidden[25].visibility = 0.1;
  assert.equal(classifyShape(hidden, 1).shape, null);
});

test('timeline smooths flicker and merges segments', () => {
  const frames = [];
  for (let i = 0; i < 90; i++) {
    const t = i / 30;
    let shape = t < 1.5 ? 'tuck' : 'straight';
    if (i === 10 || i === 60) shape = 'stag'; // single-frame glitches
    if (i === 30) shape = null;
    frames.push({ t, shape });
  }
  const seg = shapeTimeline(frames);
  assert.deepEqual(seg.map((s) => s.shape), ['tuck', 'straight']);
  assert.ok(Math.abs(seg[0].to - 1.5) < 0.2 && Math.abs(seg[1].from - 1.5) < 0.2);
});
