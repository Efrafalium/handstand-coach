// Athlete lock: when several people are in the picture, keep analysing the person who trains.
// The pose model may see up to 3 people. We lock onto one and then only accept the person who
//  - stays the same size (torso length ≈ distance to the camera – someone walking closer or further away looks bigger/smaller), and
//  - moves continuously (no jump across the picture between two frames).
// Anyone else is ignored. If the athlete is hidden, the frame counts as "nobody" instead of switching person.

export const TRACK_T = {
  sizeRatio: [0.65, 1.55],   // allowed torso-length change vs. the locked athlete
  baseJump: 0.6,             // allowed centre jump per frame, in torso lengths …
  speed: 8,                  // … plus this many torso lengths per second (fast kick-ups)
  resetSec: 2.5,             // athlete gone this long → lock again on whoever is there
  minVis: 0.4,               // torso points must be at least this visible
  smooth: 0.3,               // how fast the locked size/position follow the athlete
};

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Torso centre and torso length of one pose (x scaled by aspect so distances are square). Null if the torso is not visible. */
export function bodyOf(lms, aspect = 16 / 9) {
  if (!lms) return null;
  const pts = [11, 12, 23, 24].map((i) => lms[i]);
  if (pts.some((p) => !p || (p.visibility ?? 1) < TRACK_T.minVis)) return null;
  const s = mid(pts[0], pts[1]), h = mid(pts[2], pts[3]);
  const size = Math.hypot((s.x - h.x) * aspect, s.y - h.y);
  if (!(size > 0.02)) return null;
  return { x: ((s.x + h.x) / 2) * aspect, y: (s.y + h.y) / 2, size };
}

/**
 * Choose the athlete among the detected poses.
 * @param poses  array of landmark lists (0–3 people)
 * @param track  state from the previous call (or null)
 * @param time   seconds
 * @returns { index, lms, track, ignored } – index -1 / lms null when the athlete is not visible.
 */
export function pickAthlete(poses, track, time, aspect = 16 / 9) {
  const bodies = (poses || []).map((p) => bodyOf(p, aspect));
  const T = TRACK_T;
  if (track && time < track.lastT) track = { ...track, lastT: time }; // clock restarted (recording started): keep the lock
  let tr = track && time - track.lastT <= T.resetSec ? track : null;
  let best = -1;
  if (!tr) {
    // first lock: the biggest, most central person (the athlete sets up in front of the camera)
    let bestScore = -Infinity;
    bodies.forEach((b, i) => {
      if (!b) return;
      const score = b.size - 0.5 * Math.abs(b.x - aspect / 2) * b.size;
      if (score > bestScore) { bestScore = score; best = i; }
    });
  } else {
    const dt = Math.max(0, time - tr.lastT);
    const maxJump = T.baseJump + T.speed * dt;
    let bestCost = Infinity;
    bodies.forEach((b, i) => {
      if (!b) return;
      const ratio = b.size / tr.size;
      if (ratio < T.sizeRatio[0] || ratio > T.sizeRatio[1]) return;
      const jump = Math.hypot(b.x - tr.x, b.y - tr.y) / tr.size;
      if (jump > maxJump) return;
      const cost = jump + 2 * Math.abs(Math.log(ratio));
      if (cost < bestCost) { bestCost = cost; best = i; }
    });
  }
  const ignored = (poses || []).filter((p, i) => i !== best && p);
  if (best < 0) return { index: -1, lms: null, track: tr, ignored };
  const b = bodies[best];
  const k = tr ? T.smooth : 1;
  const next = tr
    ? { x: tr.x + (b.x - tr.x) * 0.8, y: tr.y + (b.y - tr.y) * 0.8, size: tr.size + (b.size - tr.size) * k, lastT: time }
    : { ...b, lastT: time };
  return { index: best, lms: poses[best], track: next, ignored };
}
