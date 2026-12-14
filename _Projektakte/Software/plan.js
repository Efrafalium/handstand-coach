// Monthly training cycle: 4 weeks, one focus each. Every session = warm-up → prep → practice → cool-down, 20–35 min.
// Texts live in i18n (exercises.<id>.name/how, wk* keys). Doses are starting points; the athlete can always pick another focus.

// dose: time (s) | sets + reps | sets + sec (+ rest) | ladder [s…] (+ rest); side = per side; camera = opens the camera analysis.
export const EXERCISES = {
  // warm-up (all weeks, ~6 min)
  wristCircles: { min: 1, dose: { time: 60 } },
  wristRocks: { min: 1, dose: { time: 60 } },
  shoulderCircles: { min: 1, dose: { time: 60 } },
  catCow: { min: 1, dose: { time: 60 } },
  scapPush: { min: 2, dose: { sets: 2, reps: 10 } },
  // week 1: entries
  lungeKick: { min: 3, dose: { sets: 2, reps: 5, side: true } },
  bailPractice: { min: 2, dose: { sets: 1, reps: 5, side: true } },
  compressionLifts: { min: 3, dose: { sets: 3, reps: 10 } },
  plancheLean: { min: 3, dose: { sets: 3, sec: 20, rest: 30 } },
  pressNegatives: { min: 3, dose: { sets: 5, sec: 5, rest: 30 } },
  boxPress: { min: 3, dose: { sets: 3, reps: 3 } },
  camKick: { min: 10, camera: true, dose: { time: 600 } },
  camPress: { min: 10, camera: true, dose: { time: 600 } },
  // week 2: line
  hollowHold: { min: 3, dose: { sets: 3, sec: 30, rest: 30 } },
  hollowRock: { min: 2, dose: { sets: 2, reps: 15 } },
  wallShoulder: { min: 2, dose: { sets: 2, sec: 45, rest: 15 } },
  chestWallLine: { min: 5, dose: { sets: 4, sec: 40, rest: 40 } },
  camLine: { min: 8, camera: true, dose: { time: 480 } },
  // week 3: shapes & balance
  tuckCompression: { min: 2, dose: { sets: 3, reps: 8 } },
  pancake: { min: 2, dose: { time: 120 } },
  floatingToes: { min: 4, dose: { sets: 6, sec: 8, rest: 30 } },
  smallPackage: { min: 3, dose: { sets: 5, sec: 8, rest: 30 } },
  stagHold: { min: 3, dose: { sets: 3, sec: 10, rest: 30, side: true } },
  camShapes: { min: 8, camera: true, dose: { time: 480 } },
  // week 4: endurance
  wallWarmHold: { min: 2, dose: { sets: 2, sec: 30, rest: 30 } },
  ladder: { min: 6, dose: { ladder: [20, 30, 40, 30, 20], rest: 40 } },
  camEndurance: { min: 10, camera: true, dose: { time: 600 } },
  // cool-down (all weeks)
  forearmStretch: { min: 1, dose: { time: 60 } },
  childShoulder: { min: 1, dose: { time: 60 } },
};

export const WARMUP = ['wristCircles', 'wristRocks', 'shoulderCircles', 'catCow', 'scapPush'];
export const COOLDOWN = ['forearmStretch', 'childShoulder'];

// prep/main: one list, or { base, adv } by level (adv = freestanding handstand, i.e. from the "Freestanding 10 s" lesson on).
export const WEEKS = [
  { id: 'entries', prep: { base: ['lungeKick', 'bailPractice', 'hollowHold'], adv: ['compressionLifts', 'plancheLean', 'pressNegatives'] },
    main: { base: ['camKick'], adv: ['boxPress', 'camPress'] } },
  { id: 'line', prep: ['hollowHold', 'hollowRock', 'wallShoulder'], main: ['chestWallLine', 'camLine'] },
  { id: 'shapes', prep: ['tuckCompression', 'pancake', 'wallShoulder'], main: ['floatingToes', 'smallPackage', 'stagHold', 'camShapes'] },
  { id: 'endurance', prep: ['hollowHold', 'wallWarmHold'], main: ['ladder', 'camEndurance'] },
];

const pick = (x, level) => (Array.isArray(x) ? x : x[level] || x.base);

/** Blocks of one session: [{ id, phase }] plus its length in minutes. */
export function sessionFor(weekIdx, level = 'base') {
  const w = WEEKS[weekIdx];
  const blocks = [
    ...WARMUP.map((id) => ({ id, phase: 'warmup' })),
    ...pick(w.prep, level).map((id) => ({ id, phase: 'prep' })),
    ...pick(w.main, level).map((id) => ({ id, phase: 'main' })),
    ...COOLDOWN.map((id) => ({ id, phase: 'cool' })),
  ];
  return { week: w.id, blocks, minutes: blocks.reduce((m, b) => m + EXERCISES[b.id].min, 0) };
}

/** Week of the cycle (0–3) for a date, counted from the cycle start. */
export function cycleWeek(startISO, now = new Date()) {
  const start = new Date(startISO + 'T00:00:00');
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.floor((today - start) / 86400000);
  return ((Math.floor(Math.max(0, days) / 7) % 4) + 4) % 4;
}

/** Timer phases for a block: [{ kind: 'work'|'rest', sec, set, sets }]. Empty = no timer (reps). */
export function timerPhases(dose) {
  if (dose.time) return [{ kind: 'work', sec: dose.time, set: 1, sets: 1 }];
  const list = dose.ladder || (dose.sec ? Array(dose.sets * (dose.side ? 2 : 1)).fill(dose.sec) : null);
  if (!list) return [];
  const out = [];
  list.forEach((sec, i) => {
    out.push({ kind: 'work', sec, set: i + 1, sets: list.length });
    if (i < list.length - 1 && dose.rest) out.push({ kind: 'rest', sec: dose.rest, set: i + 1, sets: list.length });
  });
  return out;
}
