import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frontMetrics, analyseFront, calibrate, packLms, unpackLms } from '../front.js';
import { demoFront, demoCalib, DEMO_ASPECT } from '../demo-poses.js';

const A = DEMO_ASPECT;

test('front view of the demo hold: inverted, leaning a few degrees, measures in range', () => {
  const f = frontMetrics(demoFront(5, 'full'), A);
  assert.ok(f.inverted);
  assert.ok(f.tilt > 1 && f.tilt < 8, `tilt ${f.tilt}`);
  assert.ok(f.shoulderLevel < 0.01);
  assert.ok(f.legsApart > 0.3 && f.legsApart < 0.6, `legs ${f.legsApart}`);
  assert.ok(Math.abs(f.handWidth - 1.07) < 0.05, `hands ${f.handWidth}`);
});

test('analyseFront scores the steady middle of the hold, standing frames do not count', () => {
  const frames = [];
  for (let t = 0; t <= 10.6; t += 1 / 30) frames.push({ t, f: frontMetrics(demoFront(t, 'full'), A) });
  const r = analyseFront(frames, { start: 3.5, end: 8 });
  assert.ok(r && r.frames > 50);
  assert.ok(r.checks.tilt > 30 && r.checks.tilt < 100, `tilt score ${r.checks.tilt}`);
  assert.equal(r.checks.level, 100);
  assert.ok(r.overall > 50 && r.overall < 100);
  assert.equal(analyseFront(frames, null), null);
  assert.equal(analyseFront(frames, { start: 0, end: 1.5 }), null, 'no handstand → no front result');
});

test('a clear lean to one side scores low and becomes a cue', () => {
  const frames = [];
  for (let t = 4; t <= 7; t += 1 / 30) {
    const lms = demoFront(t, 'full');
    const baseY = lms[15].y;
    lms.forEach((p) => { p.x += (baseY - p.y) * Math.tan(0.25) / A; }); // +14°
    frames.push({ t, f: frontMetrics(lms, A) });
  }
  const r = analyseFront(frames, { start: 4, end: 7 });
  assert.equal(r.checks.tilt, 0);
  assert.equal(r.cues[0].key, 'tilt');
});

test('calibration: arms down and turned away fails; facing the front camera with arms up passes', () => {
  const early = demoCalib(0.5);
  const a = calibrate({ lms: early.side, aspect: A }, { lms: early.front, aspect: A });
  assert.equal(a.ok, false);
  assert.equal(a.checks.armsUp, false);
  assert.ok(a.angle > 25, `angle ${a.angle}`);
  const late = demoCalib(5);
  const b = calibrate({ lms: late.side, aspect: A }, { lms: late.front, aspect: A });
  assert.ok(b.ok, JSON.stringify(b.checks));
  assert.ok(b.angle <= 8, `angle ${b.angle}`);
});

test('calibration notices swapped cameras and a missing partner', () => {
  const v = demoCalib(5);
  const s = calibrate({ lms: v.front, aspect: A }, { lms: v.side, aspect: A });
  assert.ok(s.swapped); assert.equal(s.ok, false);
  const n = calibrate({ lms: v.side, aspect: A }, null);
  assert.equal(n.checks.seen, false); assert.equal(n.ok, false);
});

test('landmark packing keeps 4 decimals', () => {
  const lms = demoFront(5, 'full');
  const back = unpackLms(JSON.parse(JSON.stringify(packLms(lms))));
  assert.ok(Math.abs(back[11].x - lms[11].x) < 1e-4);
  assert.equal(back.length, 33);
});
