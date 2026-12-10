// Two-camera mode: the front view (second device) and the camera calibration.
// The side camera sees the body line; the front camera sees what the side cannot:
// leaning left/right, uneven shoulders or hips, legs apart, hands too wide or narrow.
// Distances are in "torso lengths" (shoulder centre to hip centre), x is scaled by the picture's aspect ratio.

const P = { nose: 0, lSh: 11, rSh: 12, lWr: 15, rWr: 16, lHip: 23, rHip: 24, lAn: 27, rAn: 28 };
const KEY_POINTS = [0, 11, 12, 15, 16, 23, 24, 27, 28];

export const FRONT_T = {
  minVis: 0.4,
  tilt: [4, 12],        // degrees off vertical: fine … bad
  level: [0.06, 0.18],  // shoulder / hip height difference, in torso lengths
  legs: [0.25, 0.8],    // ankle gap, in shoulder widths
  hands: [1.05, 1.6],   // hand gap, in shoulder widths: fine up to … bad from (too narrow below 0.7)
  handsNarrow: 0.7,
  minFrames: 5,
};

export const CALIB_T = {
  margin: 0.03,     // every key point this far inside the picture
  level: 6,         // degrees: body axis vertical = camera upright
  frontMin: 0.45,   // shoulder width / torso when facing the camera
  maxAngle: 20,     // degrees off the ideal 90° set-up
};

const vis = (p) => (p?.visibility ?? 1) >= FRONT_T.minVis;
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b, k) => Math.hypot((a.x - b.x) * k, a.y - b.y);
const ramp = (v, [ok, bad]) => Math.round(100 * Math.max(0, Math.min(1, (bad - v) / (bad - ok))));
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };

// Shared body measures of one frame (either view). null when the torso is not visible.
export function bodyMeasures(lms, aspect = 1) {
  if (!lms || ![P.lSh, P.rSh, P.lHip, P.rHip].every((i) => vis(lms[i]))) return null;
  const sh = mid(lms[P.lSh], lms[P.rSh]), hip = mid(lms[P.lHip], lms[P.rHip]);
  const torso = dist(sh, hip, aspect);
  if (torso < 0.02) return null;
  return { sh, hip, torso, shoulderW: dist(lms[P.lSh], lms[P.rSh], aspect) / torso };
}

// Angle of the line bottom→top off vertical, in degrees (signed: + = the top leans to picture-right).
const offVertical = (bottom, top, aspect) => (Math.atan2((top.x - bottom.x) * aspect, bottom.y - top.y) * 180) / Math.PI;

// One front-view frame.
export function frontMetrics(lms, aspect = 1) {
  const b = bodyMeasures(lms, aspect);
  if (!b) return null;
  const hands = vis(lms[P.lWr]) && vis(lms[P.rWr]) ? mid(lms[P.lWr], lms[P.rWr]) : null;
  const feet = vis(lms[P.lAn]) && vis(lms[P.rAn]) ? mid(lms[P.lAn], lms[P.rAn]) : null;
  const inverted = b.hip.y < b.sh.y && (!feet || feet.y < b.hip.y);
  const shW = dist(lms[P.lSh], lms[P.rSh], aspect) || 1e-6;
  // In a handstand the base is the hands: lean = line hands → feet (or shoulders → hips) off vertical.
  const base = hands || b.sh, top = feet || b.hip;
  return {
    inverted,
    tilt: offVertical(base, top, aspect),
    shoulderLevel: Math.abs(lms[P.lSh].y - lms[P.rSh].y) / b.torso,
    hipLevel: Math.abs(lms[P.lHip].y - lms[P.rHip].y) / b.torso,
    legsApart: feet ? dist(lms[P.lAn], lms[P.rAn], aspect) / shW : null,
    handWidth: hands ? dist(lms[P.lWr], lms[P.rWr], aspect) / shW : null,
    shoulderW: b.shoulderW,
  };
}

// Front checks for a hold. frames: [{t, f}] with f = frontMetrics(...) on the host's recording clock.
// hold: {start, end} from the side analysis; only its steady middle counts, like the side score.
export function analyseFront(frames, hold) {
  if (!hold) return null;
  const cut = (hold.end - hold.start) * 0.15;
  let sel = frames.filter((x) => x.f?.inverted && x.t >= hold.start + cut && x.t <= hold.end - cut);
  if (sel.length < FRONT_T.minFrames) sel = frames.filter((x) => x.f?.inverted && x.t >= hold.start && x.t <= hold.end);
  if (sel.length < FRONT_T.minFrames) return null;
  const pick = (k) => median(sel.map((x) => x.f[k]).filter((v) => v != null));
  const measures = {
    tilt: pick('tilt'), level: Math.max(pick('shoulderLevel') ?? 0, pick('hipLevel') ?? 0),
    legs: pick('legsApart'), hands: pick('handWidth'),
  };
  const checks = { tilt: ramp(Math.abs(measures.tilt), FRONT_T.tilt), level: ramp(measures.level, FRONT_T.level) };
  if (measures.legs != null) checks.legs = ramp(measures.legs, FRONT_T.legs);
  if (measures.hands != null) {
    checks.hands = measures.hands < FRONT_T.handsNarrow
      ? ramp(FRONT_T.handsNarrow - measures.hands + FRONT_T.hands[0], FRONT_T.hands)
      : ramp(measures.hands, FRONT_T.hands);
  }
  const vals = Object.values(checks);
  const overall = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  const cues = Object.entries(checks).filter(([, v]) => v < 70).sort((a, b) => a[1] - b[1]).map(([key, score]) => ({ key, score }));
  return { overall, checks, measures, cues, frames: sel.length };
}

/* ---------- calibration ---------- */
// The athlete stands facing the FRONT camera with both arms straight up (about as tall as a handstand) for a moment.
// side / front: { lms, aspect } of the latest frame from each camera (or null).
export function calibrate(side, front) {
  const view = (v) => {
    if (!v?.lms) return null;
    const { lms, aspect } = v, b = bodyMeasures(lms, aspect);
    if (!b) return null;
    const inside = KEY_POINTS.every((i) => vis(lms[i]) && lms[i].x > CALIB_T.margin && lms[i].x < 1 - CALIB_T.margin
      && lms[i].y > CALIB_T.margin && lms[i].y < 1 - CALIB_T.margin);
    const armsUp = vis(lms[P.lWr]) && vis(lms[P.rWr]) && lms[P.lWr].y < lms[P.nose].y && lms[P.rWr].y < lms[P.nose].y;
    const feet = vis(lms[P.lAn]) && vis(lms[P.rAn]) ? mid(lms[P.lAn], lms[P.rAn]) : b.hip;
    return { inside, armsUp, lean: Math.abs(offVertical(feet, b.sh, aspect)), shoulderW: b.shoulderW };
  };
  const s = view(side), f = view(front);
  const checks = {
    seen: !!(s && f),
    body: !!(s?.inside && f?.inside),
    armsUp: !!(s?.armsUp && f?.armsUp),
    level: !!(s && f && s.lean < CALIB_T.level && f.lean < CALIB_T.level),
  };
  // Facing the front camera, the shoulders look wide there and narrow from the side.
  // If the cameras are exactly 90° apart: front width = W·cos α, side width = W·sin α → α = how far the set-up is off.
  let angle = null, swapped = false;
  if (s && f) {
    angle = (Math.atan2(s.shoulderW, f.shoulderW) * 180) / Math.PI;
    swapped = s.shoulderW > f.shoulderW && s.shoulderW >= CALIB_T.frontMin;
    checks.angle = !swapped && f.shoulderW >= CALIB_T.frontMin && angle <= CALIB_T.maxAngle;
  } else checks.angle = false;
  return { ok: Object.values(checks).every(Boolean), checks, angle: angle == null ? null : Math.round(angle), swapped, side: s, front: f };
}

// Compact landmark transport: [x, y, visibility] rounded, 33 points ≈ 0.6 kB per frame.
export const packLms = (lms) => lms.map((p) => [Math.round(p.x * 1e4) / 1e4, Math.round(p.y * 1e4) / 1e4, Math.round((p.visibility ?? 1) * 100) / 100]);
export const unpackLms = (arr) => arr.map(([x, y, v]) => ({ x, y, visibility: v }));
