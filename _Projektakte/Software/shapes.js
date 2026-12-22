// Handstand figure recognition from pose landmarks (pure functions, no DOM).
// Shapes: straight, tuck, diamond, straddle, stag, pike. Thresholds are estimates: tune with real videos.
// Limits: in a pure side view both legs overlap, so straddle (legs sideways) and diamond (knees sideways) are
// hard to see; they are only recognised where the legs/knees really spread in the picture (angled or front view).
import { LM, angleDeg } from './analysis.js';

export const SHAPE_T = {
  minVis: 0.4,
  bent: 125,        // both knees below this = legs folded (tuck / diamond)
  oneBent: 135,     // stag: bent leg below this …
  straightKnee: 160, // … while the other is above this
  straddle: 0.8,    // ankle gap / torso length for straddle (straight legs)
  together: 0.4,    // ankle gap / torso length: feet together (diamond needs this)
  diamondKnees: 0.5, // knee gap / torso length: knees apart
  pike: 135,        // shoulder–hip–knee angle below this with straight legs = pike
  smoothSec: 0.5,
};

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/**
 * @param {Array} lms 33 landmarks
 * @param {number} aspect video width / height
 * @returns {{shape: string|null, confidence: number}}
 */
export function classifyShape(lms, aspect = 1) {
  const none = { shape: null, confidence: 0 };
  if (!lms || lms.length < 29) return none;
  const need = [LM.lShoulder, LM.rShoulder, LM.lHip, LM.rHip, LM.lKnee, LM.rKnee, LM.lAnkle, LM.rAnkle, LM.lWrist, LM.rWrist];
  if (need.some((i) => (lms[i]?.visibility ?? 1) < SHAPE_T.minVis)) return none;
  const P = (i) => ({ x: lms[i].x * aspect, y: lms[i].y });
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const sh = mid(P(LM.lShoulder), P(LM.rShoulder)), hip = mid(P(LM.lHip), P(LM.rHip));
  const wr = mid(P(LM.lWrist), P(LM.rWrist));
  const torso = d(sh, hip);
  if (torso < 0.02) return none;
  // Inverted: hands below the hips and the hips above the shoulders.
  if (!(wr.y > hip.y + 0.1 * torso && hip.y < sh.y)) return none;

  const kL = angleDeg(P(LM.lHip), P(LM.lKnee), P(LM.lAnkle));
  const kR = angleDeg(P(LM.rHip), P(LM.rKnee), P(LM.rAnkle));
  if (kL == null || kR == null) return none;
  const kMin = Math.min(kL, kR), kMax = Math.max(kL, kR);
  const knees = mid(P(LM.lKnee), P(LM.rKnee));
  const hipAngle = angleDeg(sh, hip, knees);
  const ankleGap = d(P(LM.lAnkle), P(LM.rAnkle)) / torso;
  const kneeGap = d(P(LM.lKnee), P(LM.rKnee)) / torso;
  const T = SHAPE_T;

  if (kMax < T.bent) {
    const diamond = kneeGap > T.diamondKnees && ankleGap < Math.max(T.together, kneeGap * 0.6);
    return { shape: diamond ? 'diamond' : 'tuck', confidence: clamp01((T.bent - kMax) / 50 + 0.4) };
  }
  if (kMin < T.oneBent && kMax > T.straightKnee) return { shape: 'stag', confidence: clamp01((T.straightKnee - kMin) / 60 + 0.3) };
  if (kMin < T.oneBent) return { shape: null, confidence: 0 }; // in between: unclear
  if (ankleGap > T.straddle) return { shape: 'straddle', confidence: clamp01((ankleGap - T.straddle) / 0.6 + 0.5) };
  if (hipAngle != null && hipAngle < T.pike) return { shape: 'pike', confidence: clamp01((T.pike - hipAngle) / 40 + 0.4) };
  return { shape: 'straight', confidence: clamp01((kMin - 135) / 40 * 0.5 + 0.5) };
}

/**
 * Smooth per-frame shapes (majority over ±smoothSec/2) and merge them into segments.
 * @param {Array<{t:number, shape:string|null}>} frames
 * @returns {Array<{shape:string, from:number, to:number}>}
 */
export function shapeTimeline(frames, smoothSec = SHAPE_T.smoothSec) {
  const out = [];
  const h = smoothSec / 2;
  let lo = 0;
  for (let i = 0; i < frames.length; i++) {
    while (frames[lo].t < frames[i].t - h) lo++;
    const votes = {};
    for (let j = lo; j < frames.length && frames[j].t <= frames[i].t + h; j++) {
      const s = frames[j].shape;
      if (s) votes[s] = (votes[s] || 0) + 1;
    }
    let best = null, n = 0;
    for (const [s, c] of Object.entries(votes)) if (c > n || (c === n && s === frames[i].shape)) { best = s; n = c; }
    if (!best) continue;
    const last = out[out.length - 1];
    if (last && last.shape === best) last.to = frames[i].t;
    else out.push({ shape: best, from: frames[i].t, to: frames[i].t });
  }
  return out;
}
