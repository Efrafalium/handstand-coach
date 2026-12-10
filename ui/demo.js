// Demo athlete (simulated landmarks, no camera)
import { $, t } from './core.js';

/* ---------- demo: simulated athlete (no camera) ---------- */
export const DEMO_FULL_LEN = 10.6, DEMO_PIKE_LEN = 7.5;
export const DEMO_ASPECT = 16 / 9;
export const STAND = { w: [0, -0.47], e: [0, -0.37], s: [0, -0.27], nose: [0.03, -0.34], h: [0, 0], k: [0, 0.18], a: [0, 0.35] };
export const PIKE_START = { w: [0, .92], e: [-.01, .84], s: [0, .76], nose: [-.04, .78], h: [.17, .62], k: [.26, .52], a: [.34, .45] };
export const PIKE_END = { w: [0, .92], e: [0, .82], s: [.03, .72], nose: [-.03, .78], h: [.02, .46], k: [.18, .45], a: [.34, .45] };
// Tuck press keyframes (x relative to the hands, the athlete faces −x).
export const DEMO_CROUCH = { w: [0, .92], e: [-.005, .84], s: [-.01, .76], nose: [-.05, .79], h: [.16, .68], k: [.04, .73], a: [.2, .92] };
export const DEMO_TUCK_LIFT = { w: [0, .92], e: [-.05, .84], s: [-.09, .76], nose: [-.13, .8], h: [.08, .63], k: [-.03, .62], a: [.1, .7] };
export const DEMO_TUCK_OPEN = { w: [0, .92], e: [-.04, .84], s: [-.08, .75], nose: [-.12, .79], h: [.07, .57], k: [0, .46], a: [.1, .32] };
export const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
export const lerp = (a, b, f) => a + (b - a) * f;
export function toLandmarks(P) {
  const lms = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.1 }));
  const put = (name, ids) => ids.forEach((i) => { lms[i] = { x: 0.5 + P[name][0] / DEMO_ASPECT, y: P[name][1], visibility: 0.95 }; });
  put('nose', [0]); put('s', [11, 12]); put('e', [13, 14]); put('w', [15, 16]);
  put('h', [23, 24]); put('k', [25, 26]); put('a', [27, 28]);
  return lms;
}
export function demoLandmarks(time, mode) {
  if (mode === 'pike') {
    const f = ease((time - 0.8) / 1.4) * (1 - ease((time - 6.2) / 1.0));
    const sway = Math.sin(time * 2.2) * 0.008 * f;
    const P = {};
    for (const k in PIKE_START) P[k] = [lerp(PIKE_START[k][0], PIKE_END[k][0], f) + (k === 'h' || k === 's' ? sway : 0), lerp(PIKE_START[k][1], PIKE_END[k][1], f)];
    return toLandmarks(P);
  }
  // Tuck press: crouch → lean → (legs open a bit too early = compression fault) → handstand with faults → tuck down.
  const sway = Math.sin(time * 2.6) * 0.02 + Math.sin(time * 6.1) * 0.005;
  const fault = { h: -0.095 + sway, k: -0.07 + sway * 1.3, a: -0.005 + sway * 1.6, s: -0.065 + sway * 0.3, e: -0.032 + sway * 0.15, nose: -0.06 };
  const HS = {};
  for (const k in STAND) HS[k] = [-STAND[k][0] + (fault[k] ?? 0), 0.45 - STAND[k][1]];
  const keys = [[0, DEMO_CROUCH], [0.8, DEMO_CROUCH], [1.9, DEMO_TUCK_LIFT], [2.5, DEMO_TUCK_OPEN], [3.5, HS], [8.0, HS], [9.1, DEMO_TUCK_LIFT], [9.9, DEMO_CROUCH], [DEMO_FULL_LEN, DEMO_CROUCH]];
  let j = keys.findIndex((k, n) => n < keys.length - 1 && time <= keys[n + 1][0]);
  if (j < 0) j = keys.length - 2;
  const [t0, A] = keys[j], [t1, B] = keys[j + 1], f = ease((time - t0) / (t1 - t0 || 1));
  const P = {};
  for (const k in A) P[k] = [lerp(A[k][0], B[k][0], f), lerp(A[k][1], B[k][1], f)];
  return toLandmarks(P);
}
export function drawDemoScene(c, w, h, mode) {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#2a2420'); g.addColorStop(1, '#14110f');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = '#3a322b'; c.fillRect(0, h * 0.935, w, h * 0.065);
  if (mode === 'pike') { c.fillStyle = '#5a4a3c'; c.fillRect(w * (0.5 + 0.28 / DEMO_ASPECT), h * 0.47, w * 0.14, h * 0.465); }
  c.fillStyle = 'rgba(255,255,255,.45)'; c.font = `${Math.round(h / 28)}px system-ui, sans-serif`;
  c.fillText(t('demoCanvas'), w * 0.03, h * 0.9);
}
// Someone walks through the picture during the hold (closer to the camera → bigger). The analysis must ignore them.
export function demoPasserby(time, mode) {
  if (mode !== 'full' || time < 4.6 || time > 6.6) return [];
  const x0 = lerp(-0.75, 0.75, (time - 4.6) / 2), step = Math.sin(time * 9) * 0.05, P = {};
  const swing = { a: step * 2, k: step, e: -step * 0.8, w: -step * 1.6, nose: 0.04 };
  const arms = { e: -0.15, w: -0.03 }; // arms hanging down while walking
  for (const k in STAND) P[k] = [x0 + (STAND[k][0] + (swing[k] ?? 0)) * 1.7, 0.5 + (arms[k] ?? STAND[k][1]) * 1.7];
  return [toLandmarks(P)];
}
