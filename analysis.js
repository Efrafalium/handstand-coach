// Handstand Coach – pose analysis (pure functions, no DOM).
// Input: MediaPipe Pose Landmarker landmarks (33 points, normalized x/y in [0,1], visibility).
// All thresholds live in THRESHOLDS and are estimates from coaching practice: tune them with real videos.

export const LM = {
  nose: 0,
  lShoulder: 11, rShoulder: 12, lElbow: 13, rElbow: 14, lWrist: 15, rWrist: 16,
  lHip: 23, rHip: 24, lKnee: 25, rKnee: 26, lAnkle: 27, rAnkle: 28,
};

// [good, bad]: value at "good" or better scores 100, at "bad" or worse scores 0, linear in between.
export const THRESHOLDS = {
  elbow: [172, 150],        // elbow angle in degrees (180 = locked)
  knee: [172, 145],         // knee angle in degrees
  shoulder: [172, 145],     // hip–shoulder–wrist angle (180 = fully open shoulders)
  line: [0.03, 0.15],       // |hip offset from shoulder–ankle line| / body length
  stack: [0.05, 0.25],      // |shoulder x − wrist x| / body length (shoulders over hands)
  vertical: [4, 20],        // deviation of the wrist→ankle line from vertical, degrees
  sway: [0.015, 0.08],      // std-dev of hip x during a hold / body length
  pikeHip: [15, 45],        // pike hold: |hip angle − 90°|
  minVisibility: 0.5,
  minHoldSec: 1.0,          // shorter inverted bursts are not counted as holds
  maxGapSec: 0.35,          // tolerated detection dropouts inside a hold
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function scoreRange(value, [good, bad]) {
  if (value == null || Number.isNaN(value)) return null;
  if (good > bad) return Math.round(clamp((value - bad) / (good - bad), 0, 1) * 100);
  return Math.round(clamp((bad - value) / (bad - good), 0, 1) * 100);
}

export function angleDeg(a, b, c) {
  const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y;
  const n = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (!n) return null;
  return (Math.acos(clamp((v1x * v2x + v1y * v2y) / n, -1, 1)) * 180) / Math.PI;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Visibility-weighted merge of the left/right landmark. In a side view both sides overlap,
// so merging reduces noise while trusting the less occluded side more.
function joint(lms, l, r, aspect) {
  const A = lms[l], B = lms[r];
  const va = A?.visibility ?? 1, vb = B?.visibility ?? 1;
  const w = va + vb || 1;
  return {
    x: ((A.x * va + B.x * vb) / w) * aspect, // x scaled so both axes share one unit (image height)
    y: (A.y * va + B.y * vb) / w,
    v: Math.max(va, vb),
  };
}

/**
 * Measure one frame.
 * @param {Array} lms 33 landmarks
 * @param {number} aspect video width / height
 * @returns {object|null} metrics, or null when the body is not usable
 */
export function frameMetrics(lms, aspect = 1) {
  if (!lms || lms.length < 29) return null;
  const s = joint(lms, LM.lShoulder, LM.rShoulder, aspect);
  const e = joint(lms, LM.lElbow, LM.rElbow, aspect);
  const w = joint(lms, LM.lWrist, LM.rWrist, aspect);
  const h = joint(lms, LM.lHip, LM.rHip, aspect);
  const k = joint(lms, LM.lKnee, LM.rKnee, aspect);
  const a = joint(lms, LM.lAnkle, LM.rAnkle, aspect);
  const nose = { x: lms[LM.nose].x * aspect, y: lms[LM.nose].y };
  const core = [s, w, h];
  if (core.some((p) => p.v < THRESHOLDS.minVisibility)) return null;

  const bodyLen = dist(w, s) + dist(s, h) + dist(h, a); // hands → feet, robust to camera distance
  if (bodyLen < 0.05) return null;

  // Image y grows downwards: "above" means smaller y.
  const hipsUp = h.y < s.y - 0.15 * bodyLen && w.y > s.y - 0.02;
  const feetUp = hipsUp && a.y < h.y - 0.1 * bodyLen;

  // Which way the person faces (belly side): the face is on the front of the body.
  const front = Math.sign(nose.x - (s.x + w.x) / 2) || 1;

  // Signed hip offset from the shoulder→ankle line, positive towards the belly = arch (banana).
  let lineDev = 0;
  const dy = a.y - s.y;
  if (Math.abs(dy) > 1e-6) {
    const xOnLine = s.x + ((h.y - s.y) / dy) * (a.x - s.x);
    lineDev = ((h.x - xOnLine) * front) / bodyLen;
  }

  const verticalDeg = (Math.atan2(Math.abs(a.x - w.x), Math.abs(w.y - a.y)) * 180) / Math.PI;

  return {
    hipsUp,
    feetUp,
    elbow: angleDeg(s, e, w),
    knee: k.v >= THRESHOLDS.minVisibility && a.v >= THRESHOLDS.minVisibility ? angleDeg(h, k, a) : null,
    shoulder: angleDeg(h, s, w),
    hipAngle: angleDeg(s, h, k),
    lineDev, // + arch, − pike
    stackDev: ((s.x - w.x) * front) / bodyLen, // + shoulders past hands towards the belly (planche lean)
    hipOverShoulder: ((h.x - s.x) * front) / bodyLen,
    verticalDeg,
    hipX: h.x / bodyLen,
    bodyLen,
    points: { s, e, w, h, k, a },
  };
}

/**
 * Find holds: runs of frames in the target position.
 * @param {Array<{t:number, m:object|null}>} frames t in seconds
 * @param {'full'|'pike'} mode
 */
export function detectHolds(frames, mode = 'full') {
  const inPos = (m) => m && (mode === 'pike' ? m.hipsUp : m.feetUp);
  const holds = [];
  let cur = null;
  for (const f of frames) {
    if (inPos(f.m)) {
      if (cur && f.t - cur.lastT <= THRESHOLDS.maxGapSec) {
        cur.end = f.t; cur.lastT = f.t; cur.frames.push(f);
      } else {
        if (cur) holds.push(cur);
        cur = { start: f.t, end: f.t, lastT: f.t, frames: [f] };
      }
    }
  }
  if (cur) holds.push(cur);
  return holds
    .map(({ start, end, frames }) => ({ start, end, duration: end - start, frames }))
    .filter((h) => h.duration >= THRESHOLDS.minHoldSec);
}

const median = (arr) => {
  const v = arr.filter((x) => x != null && !Number.isNaN(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
const stdev = (arr) => {
  if (arr.length < 2) return 0;
  const mu = arr.reduce((a, b) => a + b, 0) / arr.length;
  return Math.sqrt(arr.reduce((a, b) => a + (b - mu) ** 2, 0) / arr.length);
};

// Which checks apply per position, and how much each counts for the overall score.
export const CHECKS = {
  full: { elbow: 2, shoulder: 2, line: 2, stack: 1.5, knee: 1, vertical: 1, sway: 1 },
  pike: { elbow: 2, shoulder: 2, stack: 2, pikeHip: 1 },
};

/**
 * Analyse a whole attempt.
 * @returns {{holds, bestHold, checks, overall, measures, cues}}
 */
export function analyseAttempt(frames, mode = 'full') {
  const holds = detectHolds(frames, mode);
  const longest = holds.reduce((b, h) => (!b || h.duration > b.duration ? h : b), null);
  const result = {
    mode,
    holds: holds.map(({ start, end, duration }) => ({ start, end, duration })),
    bestHold: longest ? longest.duration : 0,
    totalFrames: frames.length,
    detectedFrames: frames.filter((f) => f.m).length,
    checks: {},
    measures: {},
    overall: null,
    cues: [],
  };
  if (!longest) return result;

  // Judge the steadiest part: drop the first and last 15 % of the longest hold (entry/exit).
  const fr = longest.frames;
  const cut = Math.floor(fr.length * 0.15);
  const core = (fr.length > 6 ? fr.slice(cut, fr.length - cut) : fr).map((f) => f.m);

  const m = {
    elbow: median(core.map((x) => x.elbow)),
    knee: median(core.map((x) => x.knee)),
    shoulder: median(core.map((x) => x.shoulder)),
    lineDev: median(core.map((x) => x.lineDev)),
    stackDev: median(core.map((x) => x.stackDev)),
    verticalDeg: median(core.map((x) => x.verticalDeg)),
    hipAngle: median(core.map((x) => x.hipAngle)),
    sway: stdev(core.map((x) => x.hipX)),
  };
  result.measures = m;

  const raw = {
    elbow: scoreRange(m.elbow, THRESHOLDS.elbow),
    knee: scoreRange(m.knee, THRESHOLDS.knee),
    shoulder: scoreRange(m.shoulder, THRESHOLDS.shoulder),
    line: scoreRange(Math.abs(m.lineDev ?? 0), THRESHOLDS.line),
    stack: scoreRange(Math.abs(m.stackDev ?? 0), THRESHOLDS.stack),
    vertical: scoreRange(m.verticalDeg, THRESHOLDS.vertical),
    sway: scoreRange(m.sway, THRESHOLDS.sway),
    pikeHip: m.hipAngle == null ? null : scoreRange(Math.abs(m.hipAngle - 90), THRESHOLDS.pikeHip),
  };

  let sum = 0, wsum = 0;
  for (const [key, weight] of Object.entries(CHECKS[mode])) {
    if (raw[key] == null) continue;
    result.checks[key] = raw[key];
    sum += raw[key] * weight;
    wsum += weight;
  }
  result.overall = wsum ? Math.round(sum / wsum) : null;
  result.cues = pickCues(result);
  return result;
}

// Feedback library: per check, a cue chosen by the direction of the fault, and a drill.
export const FEEDBACK = {
  elbow: {
    name: 'Elbow lockout',
    cue: () => 'Lock your elbows: push the floor away and squeeze the inner elbows forward.',
    drill: 'Wall plank shoulder taps with locked arms, 3 × 30 s',
  },
  knee: {
    name: 'Straight legs',
    cue: () => 'Straighten your knees and squeeze your thighs together, toes pointed.',
    drill: 'Lying hollow hold with squeezed legs, 3 × 20 s',
  },
  shoulder: {
    name: 'Open shoulders',
    cue: () => 'Open your shoulders fully: push tall, ears between your arms, as if reaching for the ceiling with your feet.',
    drill: 'Wall shoulder-flexion stretch + pike shrugs, 3 × 10',
  },
  line: {
    name: 'Body line',
    cue: (r) => (r.measures.lineDev > 0
      ? 'You are arching (banana back). Tuck your ribs in, squeeze your glutes and tilt the pelvis into a hollow.'
      : 'Your hips are piked. Push the hips up and open them until the body forms one line.'),
    drill: (r) => (r.measures.lineDev > 0
      ? 'Chest-to-wall hollow holds, 4 × 20 s'
      : 'Chest-to-wall hold, walking hands closer each set, 4 × 20 s'),
  },
  stack: {
    name: 'Shoulders over hands',
    cue: (r) => (r.measures.stackDev > 0
      ? 'Your shoulders lean past your hands. Push tall and bring the shoulders back over the wrists.'
      : 'Your shoulders sit behind your hands. Shift your weight into the fingers until the shoulders stack over the wrists.'),
    drill: 'Chest-to-wall hold with hands one hand-width from the wall, 3 × 30 s',
  },
  vertical: {
    name: 'Vertical stack',
    cue: () => 'Stack hands, shoulders, hips and feet over one point. Check the line in the video.',
    drill: 'Back-to-wall hold, peeling heels off the wall, 5 × 10 s',
  },
  sway: {
    name: 'Steadiness',
    cue: () => 'Steer the balance with your fingers and the heel of your hand, not with your hips or legs.',
    drill: 'Heel pulls off the wall: balance 3–5 s at a time, 10 reps',
  },
  pikeHip: {
    name: 'Pike angle',
    cue: (r) => (r.measures.hipAngle > 90
      ? 'Walk your feet closer so the torso is vertical over your hands.'
      : 'Walk your hands back a little: aim for a 90° angle at the hips.'),
    drill: 'Pike hold on a box, 3 × 30 s',
  },
};

export function pickCues(result, n = 3) {
  const val = (v, r) => (typeof v === 'function' ? v(r) : v);
  return Object.entries(result.checks)
    .filter(([, s]) => s < 85)
    .sort((a, b) => a[1] - b[1])
    .slice(0, n)
    .map(([key, score]) => ({
      key, score,
      name: FEEDBACK[key].name,
      cue: val(FEEDBACK[key].cue, result),
      drill: val(FEEDBACK[key].drill, result),
    }));
}

/** Pass test of a lesson against an analysed attempt. */
export function passesLesson(lesson, result) {
  if (!lesson.test) return false;
  const t = lesson.test;
  if (t.holdSec && result.bestHold < t.holdSec) return false;
  if (t.holds && result.holds.length < t.holds) return false;
  if (t.minScore && (result.overall ?? 0) < t.minScore) return false;
  return true;
}
