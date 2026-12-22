// Live voice coach: a pure state machine (no DOM, no speech). Feed it once per analysed frame, speak what it returns.
//   const coach = createCoach({ lesson, lang });
//   const cue = coach.onFrame(t, metrics, shape);   // → { key, text } | null
//   const end = coach.onAttemptEnd(result);         // → { key, text }
import { THRESHOLDS, passesLesson, scoreRange } from './analysis.js';
import { coachStrings, fillText, shapeName } from './i18n/coach.js';

export const COACH_T = {
  cooldown: 3,        // s between two cues
  grace: 0.8,         // s in position before any cue
  speed: 0.25,        // body lengths / s over 0.5 s: faster = hectic
  swayStd: 0.06,      // std-dev of hip x over 1.5 s (body lengths)
  fastChanges: 2,     // this many stable shape changes within fastWin s = too fast
  fastWin: 1.5,
  wrongShapeSec: 1.0, // wrong shape this long → correction
  shapeHoldSec: 0.8,  // expected shape this long → announcement
  lineWin: 1.0,       // s of metrics for line cues
  lineBelow: 60,      // median score under this → cue
  goodScore: 75,
  badScore: 40,
  hecticEnd: 3,       // this many "slower" cues in one attempt = hectic attempt
};

const median = (a) => { const v = a.filter((x) => x != null).sort((x, y) => x - y); return v.length ? v[v.length >> 1] : null; };
const stdev = (a) => {
  if (a.length < 2) return 0;
  const mu = a.reduce((s, x) => s + x, 0) / a.length;
  return Math.sqrt(a.reduce((s, x) => s + (x - mu) ** 2, 0) / a.length);
};

export function createCoach({ lesson = {}, lang = 'en' } = {}) {
  const S = coachStrings(lang);
  const T = COACH_T;
  const expected = lesson.shape || null;
  const mode = lesson.mode || 'full';
  const shapeSec = lesson.test?.shapeSec ?? 0;
  const lineKeys = mode === 'pike' ? [] : ['shoulder', 'elbow', 'line', 'stack', ...(!expected || expected === 'straight' ? ['knee'] : [])];
  let st;
  const reset = () => {
    st = {
      hist: [], shapes: [], stable: null, stableSince: 0, changes: [], inSince: null, lastIn: -1,
      lastCueT: -Infinity, lastKey: null, announced: null, slowerCount: 0, shapeBest: 0,
    };
  };
  reset();

  const cue = (key, text, t) => { st.lastCueT = t; st.lastKey = key; return { key, text }; };
  const canSpeak = (key, t) => t - st.lastCueT >= T.cooldown && key !== st.lastKey;

  function posAt(t) { // sample of the history closest to time t
    let best = null;
    for (const h of st.hist) if (!best || Math.abs(h.t - t) < Math.abs(best.t - t)) best = h;
    return best;
  }

  function onFrame(t, m, shape = null) {
    const inPos = m && (mode === 'pike' ? m.hipsUp : m.feetUp);
    if (!inPos) {
      if (st.lastIn >= 0 && t - st.lastIn > THRESHOLDS.maxGapSec) { st.inSince = null; st.hist = []; st.shapes = []; st.stable = null; st.announced = null; }
      return null;
    }
    if (st.inSince == null || t - st.lastIn > THRESHOLDS.maxGapSec) { st.inSince = t; st.hist = []; }
    st.lastIn = t;
    const p = m.points;
    st.hist.push({ t, hx: m.hipX, hy: p.h.y / m.bodyLen, ax: p.a.x / m.bodyLen, ay: p.a.y / m.bodyLen, m });
    while (st.hist.length && st.hist[0].t < t - 2) st.hist.shift();

    // stable shape = majority of the last 0.6 s
    st.shapes.push({ t, shape });
    while (st.shapes.length && st.shapes[0].t < t - 0.6) st.shapes.shift();
    const votes = {};
    for (const s of st.shapes) if (s.shape) votes[s.shape] = (votes[s.shape] || 0) + 1;
    const top = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
    const stable = top && top[1] >= st.shapes.length * 0.5 ? top[0] : st.stable;
    if (stable !== st.stable) {
      if (st.stable && stable) st.changes.push(t);
      st.stable = stable; st.stableSince = t; st.announced = null;
    }
    st.changes = st.changes.filter((c) => c > t - T.fastWin);
    const held = st.stable ? t - st.stableSince : 0;
    if (expected && st.stable === expected) st.shapeBest = Math.max(st.shapeBest, held);

    if (t - st.inSince < T.grace || t - st.lastCueT < T.cooldown) return null;

    // 1. too fast / hectic
    const prev = posAt(t - 0.5);
    let hectic = st.changes.length >= T.fastChanges;
    if (prev && t - prev.t >= 0.35) {
      const dt = t - prev.t, cur = st.hist[st.hist.length - 1];
      const hipV = Math.hypot(cur.hx - prev.hx, cur.hy - prev.hy) / dt;
      const ankV = Math.hypot(cur.ax - prev.ax, cur.ay - prev.ay) / dt;
      if (Math.max(hipV, ankV * 0.7) > T.speed) hectic = true;
    }
    const win = st.hist.filter((h) => h.t >= t - 1.5);
    if (win.length > 8 && win[win.length - 1].t - win[0].t > 1.0 && stdev(win.map((h) => h.hx)) > T.swayStd) hectic = true;
    if (hectic && canSpeak('slower', t)) { st.slowerCount++; return cue('slower', S.slower, t); }

    // 2. figure: announce when reached, correct when wrong
    if (expected && st.stable) {
      if (st.stable === expected) {
        if (held >= T.shapeHoldSec && st.announced !== expected && canSpeak('hold', t)) {
          st.announced = expected;
          return cue('hold', fillText(S.hold, { shape: shapeName(lang, expected) }), t);
        }
      } else if (held >= T.wrongShapeSec && canSpeak('to_' + expected, t)) {
        return cue('to_' + expected, S.to[expected], t);
      }
    }

    // 3. line (only when the figure is not wrong): median score of the last second
    const recent = st.hist.filter((h) => h.t >= t - T.lineWin);
    if (!(expected && st.stable && st.stable !== expected) && recent.length > 5 && recent[0].t <= t - T.lineWin * 0.7) {
      const ms = recent.map((h) => h.m);
      const med = (k) => median(ms.map((x) => x[k]));
      const score = {
        elbow: scoreRange(med('elbow'), THRESHOLDS.elbow),
        shoulder: scoreRange(med('shoulder'), THRESHOLDS.shoulder),
        line: scoreRange(Math.abs(med('lineDev') ?? 0), THRESHOLDS.line),
        stack: scoreRange(Math.abs(med('stackDev') ?? 0), THRESHOLDS.stack),
        knee: scoreRange(med('knee'), THRESHOLDS.knee),
      };
      const worst = lineKeys.filter((k) => score[k] != null && score[k] < T.lineBelow).sort((a, b) => score[a] - score[b]);
      for (const k of worst) {
        const key = k === 'line' ? (med('lineDev') > 0 ? 'archy' : 'piked') : k;
        if (canSpeak('line_' + key, t)) return cue('line_' + key, S.line[key], t);
      }
    }
    return null;
  }

  /** @param {object} result analyseAttempt() result */
  function onAttemptEnd(result) {
    const need = lesson.test?.holdSec ?? 2;
    const passed = lesson.test ? passesLesson(lesson, result) : false;
    const holdOk = result.bestHold >= need;
    const shapeOk = !expected || !shapeSec || st.shapeBest >= shapeSec;
    const ov = result.overall ?? 0;
    const hectic = st.slowerCount >= T.hecticEnd;
    let out;
    if (!result.bestHold || ov < T.badScore || hectic && ov < T.goodScore) {
      out = { key: 'rest', text: S.rest };
    } else if ((passed || (holdOk && ov >= T.goodScore)) && shapeOk) {
      out = { key: 'good', text: S.good };
    } else {
      let fix;
      if (!shapeOk) fix = S.to[expected];
      else {
        const c = result.cues?.[0];
        const key = c ? (c.key === 'line' ? ((result.measures?.lineDev ?? 0) > 0 ? 'archy' : 'piked') : c.key) : null;
        fix = key && S.line[key] ? S.line[key] : S.slower;
      }
      out = { key: 'fix', text: fillText(S.fixAgain, { fix }) };
    }
    return out;
  }

  return { onFrame, onAttemptEnd, reset, get stats() { return { slowerCount: st.slowerCount, shapeBest: st.shapeBest, stable: st.stable }; } };
}
