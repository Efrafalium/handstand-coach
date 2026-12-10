import { frameMetrics, analyseAttempt, passesLesson, THRESHOLDS, ENTRY_T } from './analysis.js';
import { LESSONS, startLessonFromAnswers } from './lessons.js';
import { LANGS, loadLang, detectLang } from './i18n/index.js';
import { EXERCISES, WEEKS, sessionFor, cycleWeek, timerPhases } from './plan.js';

const MODEL = { lite: './models/pose_landmarker_lite.task', full: './models/pose_landmarker_full.task' };
const MAX_REC_SEC = 120;
const MAX_SESSION_SEC = 600; // free training: up to 10 min

/* ---------- storage ---------- */
const KEY = 'handstand-coach.v1';
const defaults = { onboarded: false, answers: {}, current: 0, passed: {}, attempts: [], settings: { model: 'lite', voice: true, lang: null },
  plan: { start: null, override: null, level: 'auto', log: [], run: null } };
function load() {
  try {
    const s = { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
    s.settings = { ...defaults.settings, ...s.settings };
    s.plan = { ...structuredClone(defaults.plan), ...s.plan };
    return s;
  } catch { return structuredClone(defaults); }
}
let S = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch { // storage full: drop old snapshots and retry
    S.attempts.forEach((a, i) => { if (i < S.attempts.length - 5) { delete a.snapshot; delete a.faultSnaps; if (a.entry) delete a.entry.snaps; } });
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {}
  }
}

/* ---------- i18n ---------- */
let T = null, EN = null;
const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '') : s);
const t = (key, vars) => fill(T.ui[key] ?? EN.ui[key] ?? key, vars);
const level = (lv) => T.levels?.[lv] ?? lv;
const L = (l) => (l.id === 'session'
  ? { ...l, title: t('sessionTitle'), camera: t('sessionCamera'), goal: t('sessionSub') }
  : { ...l, ...(T.lessons?.[l.id] || {}) }); // lesson with translated texts (English fallback = lessons.js)
// Free training session: camera analysis of every handstand, no pass test. Index -1 everywhere.
const SESSION = { id: 'session', mode: 'full', level: '', steps: [], cues: [] };
const lessonAt = (i) => (i === -1 ? SESSION : LESSONS[i]);
const backTo = (i) => (i !== -1 ? go('lesson', { i }) : S.plan.run && !S.plan.run.done ? go('run') : go('home'));
const Q = (key) => T.questions?.[key] ?? EN.questions[key];
const FB = (key) => ({ ...EN.feedback[key], ...(T.feedback?.[key] || {}) });
function cueText(key, m) {
  const f = FB(key);
  switch (key) {
    case 'line': return m.lineDev > 0 ? [f.cueArch, f.drillArch] : [f.cuePike, f.drillPike];
    case 'stack': return [m.stackDev > 0 ? f.cueAhead : f.cueBehind, f.drill];
    case 'pikeHip': return [m.hipAngle > 90 ? f.cueOpen : f.cueClosed, f.drill];
    default: return [f.cue, f.drill];
  }
}
function entryCue(key, type) {
  const f = FB(key);
  if (key === 'compression' && type === 'tuck') return [f.cueTuck, f.drillTuck];
  return [f.cue, f.drill];
}
function entryMeasure(key, m) {
  switch (key) {
    case 'compression': return t('mCompression', { v: Math.round(m.maxHip ?? 0) });
    case 'lean': return t('mLean', { v: Math.round((m.lean ?? 0) * 100) });
    case 'pressArms': return t('mPressArms', { v: Math.round(m.minElbow ?? 0) });
    case 'control': return t('mControl', { v: (m.liftSec ?? 0).toFixed(1) });
    default: return '';
  }
}
function faultCard(key, img, cue, drill) {
  const li = LESSONS.findIndex((x) => x.id === FAULT_LESSON[key]);
  return `<div class="cue"><b>${esc(FB(key).name)}</b>
    ${img ? `<img class="snap fault" src="${img}" alt="${esc(FB(key).name)}"><div class="small muted">${esc(t('worstMoment'))}</div>` : ''}
    <div>${esc(cue)}</div><div class="drill">${esc(t('drill', { d: drill }))}</div>
    ${li >= 0 && unlocked(li) ? `<button class="small-btn" data-ex="${li}">${esc(t('openExercise', { l: L(LESSONS[li]).title }))}</button>` : ''}</div>`;
}
const ENTRY_NAME = { kick: 'entryKick', tuck: 'entryTuck', straddle: 'entryStraddle', pike: 'entryPike' };
function entrySection(a) {
  if (a.lessonId !== 'session' && !LESSONS.find((x) => x.id === a.lessonId)?.mode) return '';
  const e = a.entry;
  if (!e) return a.holds ? `<h2>${esc(t('entryTitle'))}</h2><p class="small muted">${esc(t('entryNone'))}</p>` : '';
  const head = `<h2>${esc(t('entryTitle'))}</h2>
    <div class="card row"><span class="pill">${esc(t(ENTRY_NAME[e.type]))}</span><span class="spacer"></span>
      ${e.overall != null ? `<b style="color:${colorFor(e.overall)}">${e.overall}</b>&nbsp;<span class="small muted">${esc(t('entryScore'))}</span>` : ''}</div>`;
  if (e.type === 'kick') return head + `<p class="small muted">${esc(t('entryKickNote'))}</p>`;
  return head + `
    <div class="card checks">${Object.entries(e.checks).map(([k, v]) => `
      <div class="check"><div class="row"><b>${esc(FB(k).name)}</b><span class="spacer"></span><b style="color:${colorFor(v)}">${v}</b></div>
        <div class="small muted">${esc(entryMeasure(k, e.measures))}</div>
        <div class="bar"><i style="width:${v}%;background:${colorFor(v)}"></i></div></div>`).join('')}</div>
    ${e.cues.length ? e.cues.map((c) => { const [cue, drill] = entryCue(c.key, e.type); return faultCard(c.key, e.snaps?.[c.key], cue, drill); }).join('')
      : `<div class="cue"><b>${esc(t('entryCleanTitle'))}</b><div>${esc(t('entryClean'))}</div></div>`}`;
}

async function setLang(code) {
  T = await loadLang(code);
  S.settings.lang = code; save();
  document.documentElement.lang = code;
  document.querySelectorAll('#tabs button').forEach((b) => {
    b.textContent = t({ plan: 'tabPlan', home: 'tabLessons', progress: 'tabProgress', settings: 'tabSettings' }[b.dataset.go]);
  });
}
const langSelect = (id) => `<select id="${id}" aria-label="${esc(t('language'))}">${Object.entries(LANGS)
  .map(([c, n]) => `<option value="${c}" ${c === S.settings.lang ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
function bindLangSelect(id) {
  const el = document.getElementById(id);
  if (el) el.onchange = async (e) => { await setLang(e.target.value); render(); };
}

/* ---------- helpers ---------- */
const $ = (sel, el = document) => el.querySelector(sel);
const app = $('#app');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtSec = (s) => `${s.toFixed(1)} s`;
const colorFor = (v) => (v >= 80 ? 'var(--good)' : v >= 55 ? 'var(--mid)' : 'var(--bad)');
const unlocked = (i) => i <= S.current;

let route = { name: S.onboarded ? 'plan' : 'onboard' };
let runTimerId = null;
function go(name, params = {}) {
  if (route.name === 'record' && name !== 'record') stopCamera();
  clearInterval(runTimerId); runTimerId = null;
  route = { name, ...params };
  render();
  window.scrollTo(0, 0);
}
document.getElementById('tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-go]');
  if (b) go(b.dataset.go);
});

function render() {
  $('#tabs').classList.toggle('hidden', route.name === 'onboard');
  const tab = route.name === 'run' ? 'plan' : route.name;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.go === tab));
  ({ onboard: renderOnboard, plan: renderPlan, run: renderRun, home: renderHome, lesson: renderLesson, record: renderRecord,
     result: renderResult, progress: renderProgress, settings: renderSettings })[route.name]();
}

/* ---------- onboarding ---------- */
const QUESTION_KEYS = [
  ['pain', ['no', 'yes']], ['plank', ['yes', 'no']], ['pike', ['yes', 'no']],
  ['wall', ['yes', 'no']], ['kick', ['yes', 'no']], ['free', ['none', 'few', '10']],
];
let onboardStep = 0;
function renderOnboard() {
  if (onboardStep === 0) {
    app.innerHTML = `
      <div class="row" style="justify-content:flex-end">${langSelect('obLang')}</div>
      <h1>${esc(t('obTitle'))}</h1>
      <p>${esc(t('obIntro'))}</p>
      <div class="card">
        <h3>${esc(t('obHow'))}</h3>
        <ul class="steps"><li>${esc(t('obHow1'))}</li><li>${esc(t('obHow2'))}</li><li>${esc(t('obHow3'))}</li></ul>
      </div>
      <div class="card small muted"><b>${esc(t('safetyLabel'))}</b> ${esc(t('obSafety'))}</div>
      <button class="primary block" id="startOb">${esc(t('start'))}</button>`;
    bindLangSelect('obLang');
    $('#startOb').onclick = () => { onboardStep = 1; render(); };
    return;
  }
  const [key, optKeys] = QUESTION_KEYS[onboardStep - 1];
  const q = Q(key);
  app.innerHTML = `
    <p class="tag">${esc(t('qOf', { n: onboardStep, total: QUESTION_KEYS.length }))}</p>
    <h1>${esc(q.q)}</h1>
    <div class="opts">${optKeys.map((v) => `<button data-v="${v}" class="${S.answers[key] === v ? 'sel' : ''}">${esc(q.opts[v])}</button>`).join('')}</div>
    <div class="row" style="margin-top:16px"><button class="ghost" id="back">${esc(t('back'))}</button></div>`;
  $('#back').onclick = () => { onboardStep--; render(); };
  app.querySelectorAll('.opts button').forEach((b) => b.onclick = () => {
    S.answers[key] = b.dataset.v;
    // Skip questions that cannot change the result.
    if (['plank', 'pike', 'wall'].includes(key) && b.dataset.v === 'no') return finishOnboard();
    if (key === 'pain' && b.dataset.v === 'yes') return finishOnboard();
    if (onboardStep >= QUESTION_KEYS.length) return finishOnboard();
    onboardStep++; render();
  });
}
function finishOnboard() {
  const start = startLessonFromAnswers(S.answers);
  S.current = Math.max(S.current, start);
  for (let i = 0; i < start; i++) S.passed[LESSONS[i].id] = S.passed[LESSONS[i].id] || 'skipped';
  S.onboarded = true; save();
  onboardStep = 0;
  go('plan');
}

/* ---------- training cycle ---------- */
const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const todayISO = () => isoDate(new Date());
const mondayISO = () => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoDate(d); };
const WK = ['wkEntries', 'wkLine', 'wkShapes', 'wkEndurance'];
const PHASE = { warmup: 'phaseWarmup', prep: 'phasePrep', main: 'phaseMain', cool: 'phaseCool' };
const EXT = (id) => ({ ...(EN.exercises?.[id] || {}), ...(T.exercises?.[id] || {}) });
function planState() {
  if (!S.plan.start) { S.plan.start = mondayISO(); save(); }
  const cyc = cycleWeek(S.plan.start);
  const ov = S.plan.override?.date === todayISO() ? S.plan.override.week : null;
  return { cyc, week: ov ?? cyc, overridden: ov != null && ov !== cyc };
}
const planLevel = () => (S.plan.level !== 'auto' ? S.plan.level : S.current >= LESSONS.findIndex((l) => l.id === 'free10') ? 'adv' : 'base');
function doseText(d) {
  if (d.time) return d.time >= 60 ? t('doseTime', { m: Math.round(d.time / 60) }) : t('doseSec', { s: d.time });
  if (d.ladder) return t('doseLadder', { l: d.ladder.join(' – ') });
  const x = d.sec ? t('doseSetsSec', { s: d.sets, sec: d.sec }) : t('doseSetsReps', { s: d.sets, r: d.reps });
  return d.side ? `${x} ${t('perSide')}` : x;
}
function blockList(blocks) {
  let last = '';
  return blocks.map((b) => {
    const head = b.phase !== last ? `<div class="phase-h">${esc(t(PHASE[b.phase]))}</div>` : '';
    last = b.phase;
    const ex = EXERCISES[b.id];
    return `${head}<div class="blk"><span>${ex.camera ? '📷 ' : ''}${esc(EXT(b.id).name)}</span><span class="spacer"></span><span class="small muted">${esc(doseText(ex.dose))}</span></div>`;
  }).join('');
}

function renderPlan() {
  const ps = planState(), lvl = planLevel(), ses = sessionFor(ps.week, lvl);
  const thisWeek = S.plan.log.filter((x) => x.date >= mondayISO()).length;
  const running = S.plan.run && !S.plan.run.done && S.plan.run.date === todayISO();
  app.innerHTML = `
    <h1>${esc(t('planTitle'))}</h1>
    <p class="muted">${esc(t('planSub'))}</p>
    <div class="card cam">
      <div class="small muted">${esc(ps.overridden ? t('planOverride') : t('planWeek', { n: ps.week + 1 }))}</div>
      <h2 style="margin:4px 0">${esc(t(WK[ps.week]))}</h2>
      <p class="small muted">${esc(t(WK[ps.week] + 'Sub'))}</p>
      <div class="row wrap" style="margin-bottom:10px"><span class="pill">${esc(t('planMinutes', { m: ses.minutes }))}</span>
        <span class="pill">${esc(t(lvl === 'adv' ? 'planLevelAdv' : 'planLevelBase'))}</span></div>
      <button class="primary block" id="planGo">${esc(t(running ? 'planContinue' : 'planStart'))}</button>
    </div>
    <h2>${esc(t('planToday'))}</h2>
    <div class="card">${blockList(ses.blocks)}</div>
    <h2>${esc(t('planChange'))}</h2>
    <p class="small muted">${esc(t('planPickHint'))}</p>
    <div class="wk-pick">${WEEKS.map((w, i) => `<button data-wk="${i}" class="${i === ps.week ? 'on' : ''}">
      <b>${esc(t(WK[i]))}</b><br><span class="small muted">${esc(t(i === ps.cyc ? 'planCycleNow' : 'planWeekN', { n: i + 1 }))}</span></button>`).join('')}</div>
    <div class="row wrap" style="margin-top:12px">
      <button class="ghost" id="lvl">${esc(t('planToggleLevel'))}</button>
      <button class="ghost" id="restart">${esc(t('planRestart'))}</button>
    </div>
    <p class="small muted" style="margin-top:12px">${esc(t('planDoneCount', { n: thisWeek }))}</p>`;
  $('#planGo').onclick = () => {
    if (!running) S.plan.run = { week: ps.week, level: lvl, idx: 0, date: todayISO(), done: false };
    save(); go('run');
  };
  app.querySelectorAll('[data-wk]').forEach((b) => (b.onclick = () => {
    const w = +b.dataset.wk;
    S.plan.override = w === ps.cyc ? null : { date: todayISO(), week: w };
    save(); render();
  }));
  $('#lvl').onclick = () => { S.plan.level = lvl === 'adv' ? 'base' : 'adv'; save(); render(); };
  $('#restart').onclick = () => { S.plan.start = mondayISO(); S.plan.override = null; save(); render(); };
}

function renderRun() {
  const r = S.plan.run;
  if (!r) return go('plan');
  const ses = sessionFor(r.week, r.level);
  if (r.done) {
    app.innerHTML = `<h1>${esc(t('runDone'))}</h1>
      <div class="banner pass">${esc(t('runDoneText', { m: ses.minutes, w: t(WK[r.week]) }))}</div>
      <button class="primary" id="toPlan">${esc(t('planTitle'))}</button>`;
    $('#toPlan').onclick = () => { S.plan.run = null; save(); go('plan'); };
    return;
  }
  const b = ses.blocks[r.idx], ex = EXERCISES[b.id], tx = EXT(b.id), phases = timerPhases(ex.dose);
  const last = r.idx === ses.blocks.length - 1;
  app.innerHTML = `
    <button class="ghost" id="back">← ${esc(t('planEnd'))}</button>
    <div class="small muted" style="margin-top:10px">${esc(t('runStep', { i: r.idx + 1, n: ses.blocks.length }))} · ${esc(t(PHASE[b.phase]))} · ${esc(t(WK[r.week]))}</div>
    <div class="bar" style="margin:6px 0 12px"><i style="width:${Math.round((r.idx / ses.blocks.length) * 100)}%;background:var(--accent)"></i></div>
    <h1>${esc(tx.name)}</h1>
    <span class="pill">${esc(doseText(ex.dose))}</span>
    <p>${esc(tx.how)}</p>
    ${phases.length && !ex.camera ? `<div class="card" style="text-align:center">
      <div class="small muted" id="tlabel">${esc(t('timerReady'))}</div>
      <div class="timer-big" id="tval">${phases[0].sec}</div>
      <button class="primary" id="tgo">${esc(t('runTimer'))}</button></div>` : ''}
    ${ex.camera ? `<button class="primary block" id="cam">📷 ${esc(t('runCamera'))}</button>` : ''}
    <div class="row" style="margin-top:16px">
      <button id="prev" ${r.idx === 0 ? 'disabled' : ''}>${esc(t('runPrev'))}</button>
      <span class="spacer"></span>
      <button class="${ex.camera ? '' : 'primary'}" id="next">${esc(t(last ? 'runFinish' : 'runNext'))}</button>
    </div>
    ${r.idx + 1 < ses.blocks.length ? `<p class="small muted" style="margin-top:12px">${esc(t('runUpNext', { x: EXT(ses.blocks[r.idx + 1].id).name }))}</p>` : ''}`;
  $('#back').onclick = () => go('plan');
  $('#prev').onclick = () => { r.idx = Math.max(0, r.idx - 1); save(); render(); };
  $('#next').onclick = () => {
    if (last) { r.done = true; S.plan.log.push({ date: todayISO(), week: r.week, min: ses.minutes }); }
    else r.idx += 1;
    save(); render(); window.scrollTo(0, 0);
  };
  if (ex.camera) $('#cam').onclick = () => go('record', { i: -1, source: 'camera' });
  const tgo = $('#tgo');
  if (tgo) tgo.onclick = () => {
    if (runTimerId) { clearInterval(runTimerId); runTimerId = null; tgo.textContent = t('runTimer'); return; }
    tgo.textContent = t('timerStop');
    let pi = -1, end = 0;
    const startPhase = (i) => {
      pi = i; const p = phases[i]; end = performance.now() + p.sec * 1000;
      $('#tlabel').textContent = `${t(p.kind === 'work' ? 'timerWork' : 'timerRest')}${p.sets > 1 ? ' · ' + t('timerSet', { i: p.set, n: p.sets }) : ''}`;
      say(t(p.kind === 'work' ? 'timerWork' : 'timerRest'));
    };
    startPhase(0);
    runTimerId = setInterval(() => {
      const left = Math.max(0, Math.ceil((end - performance.now()) / 1000));
      const tv = $('#tval'); if (!tv) return clearInterval(runTimerId);
      tv.textContent = left;
      if (left > 0) return;
      if (pi + 1 < phases.length) startPhase(pi + 1);
      else { clearInterval(runTimerId); runTimerId = null; $('#tlabel').textContent = t('timerDone'); say(t('timerDone')); tgo.textContent = t('runTimer'); }
    }, 200);
  };
}

/* ---------- home: lesson path ---------- */
const isStandalone = () => !!window.__NATIVE_APP__ || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function renderHome() {
  const cur = L(LESSONS[Math.min(S.current, LESSONS.length - 1)]);
  app.innerHTML = `
    ${S.answers.pain === 'yes' ? `<div class="banner warn">${esc(t('painNote'))}</div>` : ''}
    <p class="tag">${esc(t('nextUp'))}</p>
    <div class="card">
      <span class="tag">${esc(level(cur.level))}</span>
      <h2 style="margin-top:4px">${esc(cur.title)}</h2>
      <p class="muted">${esc(cur.goal)}</p>
      <button class="primary block" id="openCur">${esc(t('openLesson'))}</button>
    </div>
    <div class="card cam">
      <b>${esc(t('sessionTitle'))}</b>
      <p class="small muted">${esc(t('sessionSub'))}</p>
      <button class="primary block" id="sessionBtn">${esc(t('sessionBtn'))}</button>
    </div>
    ${!isStandalone() ? `<div class="card small"><b>${esc(t('installLabel'))}</b> ${esc(t('installText'))}</div>` : ''}
    <div class="card row"><div><b>${esc(t('demoTitle'))}</b><div class="small muted">${esc(t('demoSub'))}</div></div>
      <button id="demoHome">${esc(t('demoBtn'))}</button></div>
    <h2>${esc(t('yourPath'))}</h2>
    <ul class="path">${LESSONS.map((raw, i) => {
      const l = L(raw);
      const done = S.passed[l.id];
      const cls = done ? 'done' : i === S.current ? 'current' : unlocked(i) ? '' : 'locked';
      return `<li class="${cls}" data-i="${i}"><span class="dot">${done ? '✓' : i + 1}</span>
        <div><b>${esc(l.title)}</b><div class="small muted">${esc(level(l.level))} · ${esc(t(l.mode ? 'cameraCheck' : 'selfCheck'))}${done === 'skipped' ? ' · ' + esc(t('skipped')) : ''}</div></div></li>`;
    }).join('')}</ul>`;
  $('#openCur').onclick = () => go('lesson', { i: Math.min(S.current, LESSONS.length - 1) });
  $('#sessionBtn').onclick = () => go('record', { i: -1, source: 'camera' });
  $('#demoHome').onclick = () => go('record', { i: LESSONS.findIndex((l) => l.id === 'wall'), source: 'demo' });
  app.querySelectorAll('.path li').forEach((li) => li.onclick = () => {
    const i = +li.dataset.i;
    if (unlocked(i)) go('lesson', { i });
  });
}

/* ---------- lesson ---------- */
function renderLesson() {
  const l = L(lessonAt(route.i));
  const best = S.attempts.filter((a) => a.lessonId === l.id && a.source !== 'demo').sort((a, b) => (b.overall ?? 0) - (a.overall ?? 0))[0];
  app.innerHTML = `
    <button class="ghost" id="back">${esc(t('backLessons'))}</button>
    <p class="tag" style="margin-top:12px">${esc(t('lessonN', { n: route.i + 1 }))} · ${esc(level(l.level))}</p>
    <h1>${esc(l.title)}</h1>
    <p>${esc(l.goal)}</p>
    ${l.safety ? `<div class="banner warn">${esc(l.safety)}</div>` : ''}
    <div class="card"><h3>${esc(t('howTo'))}</h3><ul class="steps">${l.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>
    <div class="card"><h3>${esc(t('cues'))}</h3><ul class="steps">${l.cues.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
      <p class="small muted">${esc(t('drill', { d: l.drill }))}</p></div>
    <div class="card"><h3>${esc(t('passTest'))}</h3><p>${esc(l.mode ? l.testText : l.selfCheck)}</p>
      ${S.passed[l.id] === true ? `<span class="pill ok">${esc(t('passed'))}</span>` : ''}
      ${best ? `<p class="small muted">${esc(t('bestSoFar', { s: best.overall ?? '–', h: fmtSec(best.bestHold) }))}</p>` : ''}</div>
    ${l.mode ? `
      <div class="card small"><b>${esc(t('cameraSetup'))}</b> ${esc(l.camera)}</div>
      <button class="block" id="demo">${esc(t('demoLessonBtn'))}</button>
      <div style="height:8px"></div>
      <button class="primary block" id="rec">${esc(t('recBtn'))}</button>
      <div style="height:8px"></div>
      <button class="block" id="cap">${esc(t('capBtn'))}</button>
      <div style="height:8px"></div>
      <button class="block" id="upl">${esc(t('uplBtn'))}</button>
      <p class="small muted">${esc(t('recNote'))}</p>`
    : `<button class="primary block" id="done">${esc(t(S.passed[l.id] === true ? 'doneAgain' : 'markDone'))}</button>`}`;
  $('#back').onclick = () => go('home');
  if (l.mode) {
    $('#rec').onclick = () => go('record', { i: route.i, source: 'camera' });
    $('#upl').onclick = () => pickFile(route.i);
    $('#demo').onclick = () => go('record', { i: route.i, source: 'demo' });
    $('#cap').onclick = () => pickFile(route.i, '#captureInput');
  } else {
    $('#done').onclick = () => { markPassed(route.i); go('home'); };
  }
}
function markPassed(i) {
  S.passed[LESSONS[i].id] = true;
  S.current = Math.max(S.current, Math.min(i + 1, LESSONS.length - 1));
  save();
}
function pickFile(i, sel = '#fileInput') {
  const inp = $(sel);
  inp.value = '';
  inp.onchange = () => { if (inp.files[0]) go('record', { i, source: 'file', file: inp.files[0] }); };
  inp.click();
}

/* ---------- pose model ---------- */
let landmarker = null, landmarkerKind = null, visionMod = null;
let lastTs = 0;
const nextTs = () => (lastTs = Math.max(lastTs + 1, performance.now()));
async function getLandmarker() {
  const kind = S.settings.model;
  if (landmarker && landmarkerKind === kind) return landmarker;
  $('#modelState').textContent = t('modelLoading');
  visionMod = visionMod || await import('./vision_bundle.mjs'); // self-hosted (MediaPipe Tasks Vision 0.10.21)
  const { FilesetResolver, PoseLandmarker } = visionMod;
  const fileset = await FilesetResolver.forVisionTasks(new URL('./wasm', location.href).href); // self-hosted runtime
  const opts = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL[kind], delegate },
    runningMode: 'VIDEO', numPoses: 1,
    minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
  try { landmarker = await PoseLandmarker.createFromOptions(fileset, opts('GPU')); }
  catch { landmarker = await PoseLandmarker.createFromOptions(fileset, opts('CPU')); }
  landmarkerKind = kind;
  $('#modelState').textContent = '';
  return landmarker;
}

/* ---------- drawing ---------- */
const BONES = [[11, 13], [13, 15], [12, 14], [14, 16], [11, 12], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
function drawPose(ctx, lms, w, h, inPos) {
  ctx.lineWidth = Math.max(3, w / 220);
  ctx.strokeStyle = inPos ? '#51cf66' : '#ffd43b';
  ctx.fillStyle = '#fff';
  for (const [a, b] of BONES) {
    if ((lms[a].visibility ?? 1) < 0.3 || (lms[b].visibility ?? 1) < 0.3) continue;
    ctx.beginPath(); ctx.moveTo(lms[a].x * w, lms[a].y * h); ctx.lineTo(lms[b].x * w, lms[b].y * h); ctx.stroke();
  }
  drawHead(ctx, lms, w, h);
  for (const i of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    if ((lms[i].visibility ?? 1) < 0.3) continue;
    ctx.beginPath(); ctx.arc(lms[i].x * w, lms[i].y * h, ctx.lineWidth * 1.2, 0, Math.PI * 2); ctx.fill();
  }
}
// Head: a circle around the visible face points (nose, eyes, ears), joined to the shoulders by a neck.
function drawHead(ctx, lms, w, h) {
  const vis = (p) => p && (p.visibility ?? 1) >= 0.3;
  const face = [0, 2, 5, 7, 8].map((i) => lms[i]).filter(vis);
  const sl = lms[11], sr = lms[12];
  if (!face.length || !(vis(sl) || vis(sr))) return;
  const fx = (face.reduce((a, p) => a + p.x, 0) / face.length) * w;
  const fy = (face.reduce((a, p) => a + p.y, 0) / face.length) * h;
  const mx = ((sl.x + sr.x) / 2) * w, my = ((sl.y + sr.y) / 2) * h;
  const neck = Math.hypot(fx - mx, fy - my) || 1;
  let r = neck * 0.42;
  if (vis(lms[7]) && vis(lms[8])) r = Math.max(r, Math.hypot((lms[7].x - lms[8].x) * w, (lms[7].y - lms[8].y) * h) * 0.75);
  r = Math.max(r, ctx.lineWidth * 3);
  if (neck > r) {
    ctx.beginPath(); ctx.moveTo(mx, my);
    ctx.lineTo(fx - ((fx - mx) / neck) * r, fy - ((fy - my) / neck) * r); ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(fx, fy, r, 0, Math.PI * 2); ctx.stroke();
}

// Fault snapshot: mark the faulty joint or line in red on a frame that already has the skeleton.
const FAULT_RED = '#ff3b30';
function drawFault(g, key, m, w, h, map) {
  if (!m?.points) return;
  const P = map || ((p) => [p.x * h, p.y * h]); // metric x is scaled by the video aspect, so x·h gives pixels
  const { s, e, w: wr, h: hip, k, a } = m.points;
  const lw = Math.max(4, w / 80);
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  const seg = (...pts) => {
    g.strokeStyle = FAULT_RED; g.lineWidth = lw; g.beginPath();
    pts.forEach((p, i) => { const [x, y] = P(p); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
  };
  const ref = (p1, p2) => {
    g.setLineDash([lw * 2, lw * 1.5]); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = lw * 0.6;
    g.beginPath(); g.moveTo(...P(p1)); g.lineTo(...P(p2)); g.stroke(); g.setLineDash([]);
  };
  const ring = (p) => {
    const [x, y] = P(p); g.strokeStyle = FAULT_RED; g.lineWidth = lw * 0.7;
    g.beginPath(); g.arc(x, y, lw * 3.2, 0, Math.PI * 2); g.stroke();
  };
  const label = (p, text) => {
    const [x, y] = P(p), fs = Math.round(Math.max(14, w / 14));
    g.font = `700 ${fs}px -apple-system, system-ui, sans-serif`;
    const tw = g.measureText(text).width, pad = fs * 0.35, bw = tw + pad * 2, bh = fs * 1.4;
    let bx = x + lw * 4.5; if (bx + bw > w - 4) bx = x - lw * 4.5 - bw; bx = Math.max(4, bx);
    const by = Math.min(Math.max(y - bh / 2, 4), h - bh - 4);
    g.fillStyle = FAULT_RED; g.beginPath(); g.roundRect(bx, by, bw, bh, bh / 3); g.fill();
    g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, bx + pad, by + bh / 2);
  };
  const deg = (v) => (v == null ? '' : ` ${Math.round(v)}°`);
  const name = FB(key).name;
  switch (key) {
    case 'elbow': seg(s, e, wr); ring(e); label(e, name + deg(m.elbow)); break;
    case 'knee': seg(hip, k, a); ring(k); label(k, name + deg(m.knee)); break;
    case 'shoulder': seg(wr, s, hip); ring(s); label(s, name + deg(m.shoulder)); break;
    case 'pikeHip': seg(s, hip, k); ring(hip); label(hip, name + deg(m.hipAngle)); break;
    case 'line': {
      ref(s, a);
      const dy = a.y - s.y, q = { x: Math.abs(dy) > 1e-6 ? s.x + ((hip.y - s.y) / dy) * (a.x - s.x) : s.x, y: hip.y };
      seg(hip, q); ring(hip); label(hip, name); break;
    }
    case 'stack': ref(wr, { x: wr.x, y: Math.min(s.y, hip.y, a.y) }); seg(s, { x: wr.x, y: s.y }); ring(s); label(s, name); break;
    case 'vertical': ref(wr, { x: wr.x, y: a.y }); seg(wr, a); label(a, name + deg(m.verticalDeg)); break;
    case 'sway': ring(hip); label(hip, name); break;
    case 'compression': seg(s, hip, k); if (m.knee != null && m.knee < 150) seg(hip, k, a); ring(hip); label(hip, name + deg(m.hipAngle)); break;
    case 'pressArms': seg(s, e, wr); ring(e); label(e, name + deg(m.elbow)); break;
    case 'lean': ref(wr, { x: wr.x, y: Math.min(s.y, hip.y) - 0.05 }); seg(s, { x: wr.x, y: s.y }); ring(s); label(s, name); break;
  }
  g.restore();
}
// Which snapshot shows a fault most clearly: higher value = worse. M = median measures of the hold.
const WORST = {
  elbow: (m) => -(m.elbow ?? 180),
  knee: (m) => (m.knee == null ? -Infinity : -m.knee),
  shoulder: (m) => -(m.shoulder ?? 180),
  line: (m, M) => Math.sign(M.lineDev || 1) * m.lineDev,
  stack: (m, M) => Math.sign(M.stackDev || 1) * m.stackDev,
  vertical: (m) => m.verticalDeg,
  sway: (m, M, meanHip) => Math.abs(m.hipX - meanHip),
  pikeHip: (m) => (m.hipAngle == null ? -Infinity : Math.abs(m.hipAngle - 90)),
};
// Lesson in the path that trains each fault.
const FAULT_LESSON = { compression: 'press', lean: 'press', pressArms: 'press', control: 'press', elbow: 'wall', knee: 'wall', shoulder: 'warmup', line: 'hollow', stack: 'wall', vertical: 'wall', sway: 'heelpull', pikeHip: 'pike' };
const loadImg = (url) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
// Crop to the body (people filmed from 3–4 m are small), then draw skeleton and fault mark on top.
async function composeSnap(snap, key) {
  const img = await loadImg(snap.url);
  const W = img.width, H = img.height;
  const pts = snap.lms.filter((p) => p && (p.visibility ?? 1) >= 0.3).map((p) => [p.x * W, p.y * H]);
  let x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0]));
  let y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1]));
  const pad = 0.3 * Math.max(x1 - x0, y1 - y0, 40);
  x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
  const grow = (a0, a1, min) => { const d = (min - (a1 - a0)) / 2; return d > 0 ? [a0 - d, a1 + d] : [a0, a1]; };
  [x0, x1] = grow(x0, x1, (y1 - y0) * 0.65); // not too thin: room for labels
  [y0, y1] = grow(y0, y1, (x1 - x0) * 0.65);
  const fit = (a0, a1, max) => { const len = Math.min(a1 - a0, max); a0 = Math.max(0, Math.min(a0, max - len)); return [a0, a0 + len]; };
  [x0, x1] = fit(x0, x1, W); [y0, y1] = fit(y0, y1, H);
  const cw = x1 - x0, ch = y1 - y0, sc = 560 / Math.max(cw, ch);
  const c = document.createElement('canvas'); c.width = Math.round(cw * sc); c.height = Math.round(ch * sc);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.drawImage(img, x0, y0, cw, ch, 0, 0, c.width, c.height);
  const lms = snap.lms.map((p) => p && { ...p, x: (p.x * W - x0) / cw, y: (p.y * H - y0) / ch });
  drawPose(g, lms, c.width, c.height, true);
  if (key) drawFault(g, key, snap.m, c.width, c.height, (p) => [(p.x * H - x0) * sc, (p.y * H - y0) * sc]);
  return c.toDataURL('image/jpeg', 0.8);
}

function drawLine(ctx, m, w, h, aspect) {
  // dashed reference: vertical line up from the hands
  if (!m) return;
  const { w: wr, a } = m.points;
  ctx.save(); ctx.setLineDash([8, 8]); ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo((wr.x / aspect) * w, wr.y * h); ctx.lineTo((wr.x / aspect) * w, a.y * h - 20); ctx.stroke();
  ctx.restore();
}

/* ---------- demo: simulated athlete (no camera) ---------- */
const DEMO_FULL_LEN = 10.6, DEMO_PIKE_LEN = 7.5;
const DEMO_ASPECT = 16 / 9;
const STAND = { w: [0, -0.47], e: [0, -0.37], s: [0, -0.27], nose: [0.03, -0.34], h: [0, 0], k: [0, 0.18], a: [0, 0.35] };
const PIKE_START = { w: [0, .92], e: [-.01, .84], s: [0, .76], nose: [-.04, .78], h: [.17, .62], k: [.26, .52], a: [.34, .45] };
const PIKE_END = { w: [0, .92], e: [0, .82], s: [.03, .72], nose: [-.03, .78], h: [.02, .46], k: [.18, .45], a: [.34, .45] };
// Tuck press keyframes (x relative to the hands, the athlete faces −x).
const DEMO_CROUCH = { w: [0, .92], e: [-.005, .84], s: [-.01, .76], nose: [-.05, .79], h: [.16, .68], k: [.04, .73], a: [.2, .92] };
const DEMO_TUCK_LIFT = { w: [0, .92], e: [-.05, .84], s: [-.09, .76], nose: [-.13, .8], h: [.08, .63], k: [-.03, .62], a: [.1, .7] };
const DEMO_TUCK_OPEN = { w: [0, .92], e: [-.04, .84], s: [-.08, .75], nose: [-.12, .79], h: [.07, .57], k: [0, .46], a: [.1, .32] };
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const lerp = (a, b, f) => a + (b - a) * f;
function toLandmarks(P) {
  const lms = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.1 }));
  const put = (name, ids) => ids.forEach((i) => { lms[i] = { x: 0.5 + P[name][0] / DEMO_ASPECT, y: P[name][1], visibility: 0.95 }; });
  put('nose', [0]); put('s', [11, 12]); put('e', [13, 14]); put('w', [15, 16]);
  put('h', [23, 24]); put('k', [25, 26]); put('a', [27, 28]);
  return lms;
}
function demoLandmarks(time, mode) {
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
function drawDemoScene(c, w, h, mode) {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#2a2420'); g.addColorStop(1, '#14110f');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = '#3a322b'; c.fillRect(0, h * 0.935, w, h * 0.065);
  if (mode === 'pike') { c.fillStyle = '#5a4a3c'; c.fillRect(w * (0.5 + 0.28 / DEMO_ASPECT), h * 0.47, w * 0.14, h * 0.465); }
  c.fillStyle = 'rgba(255,255,255,.45)'; c.font = `${Math.round(h / 28)}px system-ui, sans-serif`;
  c.fillText(t('demoCanvas'), w * 0.03, h * 0.9);
}

/* ---------- session video: MediaRecorder + IndexedDB ---------- */
const VIDEO_TYPES = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
const pickVideoType = () => VIDEO_TYPES.find((ty) => window.MediaRecorder?.isTypeSupported?.(ty)) || '';
const canRecordVideo = () => !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream);
function startRecorder(session) {
  if (!canRecordVideo()) return;
  try {
    session.recCanvas = document.createElement('canvas');
    session.recCanvas.width = session.recCanvas.height = 2;
    const stream = session.recCanvas.captureStream(30);
    const type = pickVideoType();
    session.recorder = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 2_500_000 } : undefined);
    session.chunks = [];
    session.recorder.ondataavailable = (e) => { if (e.data?.size) session.chunks.push(e.data); };
    session.recorder.start(1000);
  } catch { session.recorder = null; }
}
function stopRecorder(session) {
  const r = session.recorder;
  if (!r || r.state === 'inactive') return Promise.resolve(null);
  return new Promise((res) => {
    r.onstop = () => res(new Blob(session.chunks, { type: r.mimeType || 'video/webm' }));
    try { r.stop(); } catch { res(null); }
  });
}
const videoStore = (() => {
  const MAX_VIDEOS = 10;
  const open = () => new Promise((res, rej) => {
    const q = indexedDB.open('handstand-coach-videos', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('videos');
    q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
  });
  const tx = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const tr = db.transaction('videos', mode), st = tr.objectStore('videos');
      const out = fn(st);
      tr.oncomplete = () => res(out?.result ?? out); tr.onerror = () => rej(tr.error);
    });
  };
  return {
    get: (id) => tx('readonly', (st) => st.get(id)),
    del: (id) => tx('readwrite', (st) => st.delete(id)),
    async put(id, blob) {
      await tx('readwrite', (st) => st.put(blob, id));
      const keys = (await tx('readonly', (st) => st.getAllKeys())).sort((a, b) => a - b);
      for (const k of keys.slice(0, Math.max(0, keys.length - MAX_VIDEOS))) {
        await this.del(k);
        const old = S.attempts.find((x) => x.id === k); if (old) delete old.video;
      }
    },
  };
})();

/* ---------- recording / analysing ---------- */
let rec = null; // active session state
function stopCamera() {
  if (!rec) return;
  rec.stopped = true;
  try { rec.recorder?.state !== 'inactive' && rec.recorder?.stop(); } catch {}
  rec.stream?.getTracks().forEach((tr) => tr.stop());
  if (rec.objectUrl) URL.revokeObjectURL(rec.objectUrl);
  window.speechSynthesis?.cancel();
  rec = null;
}

let audioCtx = null;
function beep(freq = 880, dur = 0.12) {
  try {
    audioCtx = audioCtx || new AudioContext();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = freq; g.gain.value = 0.15;
    o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + dur);
  } catch {}
}
function say(text) {
  if (!S.settings.voice || !('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = T.speech || 'en-US';
  const v = speechSynthesis.getVoices().find((x) => x.lang?.toLowerCase().startsWith(u.lang.slice(0, 2).toLowerCase()));
  if (v) u.voice = v;
  u.rate = 1.1; speechSynthesis.speak(u);
}

async function renderRecord() {
  const l = L(lessonAt(route.i));
  const isFile = route.source === 'file';
  const isDemo = route.source === 'demo';
  app.innerHTML = `
    <div class="row"><button class="ghost" id="back">← ${esc(l.title)}</button></div>
    <div class="stage" id="stage">
      <video id="vid" playsinline muted></video>
      <canvas id="cv"></canvas>
      <div class="placeholder" id="ph">${esc(t(isDemo ? 'startingDemo' : isFile ? 'loadingVideo' : 'startingCamera'))}</div>
      <div class="hud"><span class="status-dot" id="dot"></span><span id="stat">${esc(t('loading'))}</span><span class="big" id="timer"></span></div>
      <div class="count hidden" id="count"></div>
    </div>
    <p class="small muted" id="hint">${esc(l.camera)}</p>
    <div class="row wrap" id="controls">
      ${isDemo ? `<button class="primary" id="go">${esc(t('start'))}</button>` : ''}
      ${isFile || isDemo ? '' : `<button class="primary" id="go" disabled>${esc(t('startCountdown'))}</button>
      <button id="flip">${esc(t('switchCamera'))}</button>`}
      <button id="stop" class="hidden">${esc(t('stopAnalyse'))}</button>
    </div>
    ${isFile ? '' : `<label class="card row toggle"><input type="checkbox" id="recVideo" ${S.settings.saveVideo ? 'checked' : ''}>
      <span><b>${esc(t('recVideo'))}</b><br><span class="small muted">${esc(t(canRecordVideo() ? 'recVideoSub' : 'videoNoSupport'))}</span></span></label>`}
    ${!isFile && !isDemo && !window.isSecureContext ? `<div class="banner warn">${esc(t('needHttps'))}</div>` : ''}`;
  $('#back').onclick = () => backTo(route.i);
  const rv = $('#recVideo');
  if (rv) { rv.disabled = !canRecordVideo(); rv.onchange = () => { S.settings.saveVideo = rv.checked; save(); }; }

  const vid = $('#vid'), cv = $('#cv'), ctx = cv.getContext('2d');
  const session = rec = { frames: [], snaps: [], recording: false, stopped: false, facing: route.facing || 'environment' };
  const mode = l.mode;
  const inPos = (m) => m && (mode === 'pike' ? m.hipsUp : m.feetUp);

  let lm;
  if (!isDemo) {
    try { lm = await getLandmarker(); }
    catch (err) { $('#ph').textContent = t('modelFail', { e: err.message }); return; }
  }
  if (session.stopped) return;

  // live hold tracking
  let runStart = null, lastIn = -1, holdNow = 0, lastSpoken = 0, t0 = 0, lastSnapT = -1;

  const VW = () => (isDemo ? 1280 : vid.videoWidth), VH = () => (isDemo ? 720 : vid.videoHeight);
  // Stage follows the real video shape: a phone held upright gives a tall (portrait) view, no black bars.
  const fitStage = () => {
    const w = VW(), h = VH();
    if (!w || !h) return;
    const st = $('#stage');
    st.style.setProperty('--ar', `${w} / ${h}`);
    st.style.setProperty('--arn', String(w / h));
  };
  if (isDemo) fitStage();
  else { vid.addEventListener('loadedmetadata', fitStage); vid.addEventListener('resize', fitStage); }
  const snapCanvas = document.createElement('canvas');
  function takeSnap(lms, time, m) {
    const w = 480, h = Math.round((w * VH()) / VW());
    snapCanvas.width = w; snapCanvas.height = h;
    const c = snapCanvas.getContext('2d');
    if (isDemo) drawDemoScene(c, w, h, mode); else c.drawImage(vid, 0, 0, w, h);
    session.snaps.push({ t: time, url: snapCanvas.toDataURL('image/jpeg', 0.75), lms, m });
    if (session.snaps.length > 600) session.snaps.splice(0, session.snaps.length - 600);
  }

  // The ring buffer only holds the last ~2.5 min: keep the snapshots of the longest hold (and its entry) apart.
  function keepRun(start, end) {
    if (end - start <= (session.keptDur ?? 0)) return;
    session.keptDur = end - start;
    session.kept = session.snaps.filter((x) => x.t >= start - ENTRY_T.lookBackSec && x.t <= end);
  }

  function processFrame(time, override) {
    if (!VW()) return;
    if (cv.width !== VW()) { cv.width = VW(); cv.height = VH(); }
    const lms = override ?? lm.detectForVideo(vid, nextTs()).landmarks?.[0];
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (isDemo) drawDemoScene(ctx, cv.width, cv.height, mode);
    const aspect = VW() / VH();
    const m = lms ? frameMetrics(lms, aspect) : null;
    const ok = inPos(m);
    if (lms) { drawPose(ctx, lms, cv.width, cv.height, ok); if (ok) drawLine(ctx, m, cv.width, cv.height, aspect); }
    if (session.recorder) { // session video: camera frame + skeleton overlay
      const rc = session.recCanvas, rctx = rc.getContext('2d');
      if (rc.width !== cv.width) { rc.width = cv.width; rc.height = cv.height; }
      if (!isDemo) rctx.drawImage(vid, 0, 0, rc.width, rc.height); rctx.drawImage(cv, 0, 0);
    }

    const dot = $('#dot'), stat = $('#stat');
    if (!dot) return;
    if (session.recording) {
      session.frames.push({ t: time, m });
      if (lms && time - lastSnapT >= 0.25) { takeSnap(lms, time, m); lastSnapT = time; }
      if (ok) {
        if (runStart == null || time - lastIn > THRESHOLDS.maxGapSec) runStart = time;
        lastIn = time; holdNow = time - runStart;
        const s5 = Math.floor(holdNow / 5) * 5;
        if (s5 > lastSpoken) { lastSpoken = s5; say(String(s5)); }
      } else if (time - lastIn > THRESHOLDS.maxGapSec) {
        if (runStart != null) keepRun(runStart, lastIn);
        runStart = null; holdNow = 0; lastSpoken = 0;
      }
      dot.className = 'status-dot ' + (ok ? 'inpos' : 'rec');
      stat.textContent = t(ok ? 'stHolding' : lms ? 'stRecording' : 'stRecNobody');
      $('#timer').textContent = ok ? holdNow.toFixed(1) : '';
    } else {
      dot.className = 'status-dot ' + (ok ? 'inpos' : lms ? 'found' : '');
      stat.textContent = t(ok ? 'stInPos' : lms ? 'stFound' : 'stLooking');
    }
  }

  async function finish() {
    if (session.stopped || session.finishing) return;
    session.finishing = true;
    session.recording = false;
    const videoBlob = await stopRecorder(session);
    if (runStart != null) keepRun(runStart, lastIn);
    const seen = new Set(session.snaps.map((x) => x.t));
    const allSnaps = [...(session.kept || []).filter((x) => !seen.has(x.t)), ...session.snaps].sort((a, b) => a.t - b.t);
    const result = analyseAttempt(session.frames, mode);
    const best = result.holds.reduce((b, h) => (!b || h.duration > b.duration ? h : b), null);
    let snapshot = null;
    const faultSnaps = {};
    if (best && allSnaps.length) {
      // Only the steady middle of the longest hold, like the scoring.
      const inHold = allSnaps.filter((x) => x.m && x.t >= best.start && x.t <= best.end);
      const cut = (best.end - best.start) * 0.15;
      let cand = inHold.filter((x) => x.t >= best.start + cut && x.t <= best.end - cut);
      if (!cand.length) cand = inHold;
      if (cand.length) {
        const mid = (best.start + best.end) / 2;
        try { snapshot = await composeSnap(cand.reduce((b, x) => (Math.abs(x.t - mid) < Math.abs(b.t - mid) ? x : b)), null); } catch {}
        const meanHip = cand.reduce((acc, x) => acc + x.m.hipX, 0) / cand.length;
        for (const c of result.cues) {
          const f = WORST[c.key];
          if (!f) continue;
          const worst = cand.reduce((b, x) => (f(x.m, result.measures, meanHip) > f(b.m, result.measures, meanHip) ? x : b));
          try { faultSnaps[c.key] = await composeSnap(worst, c.key); } catch {}
        }
      }
    }
    // Entry snapshots: the moment that shows each entry fault best.
    let entry = null;
    if (result.entry) {
      const e = result.entry, esnaps = {};
      for (const c of e.cues) {
        const tw = e.worstT[c.key];
        if (tw == null) continue;
        const near = allSnaps.filter((x) => x.m && Math.abs(x.t - tw) <= 0.4);
        if (!near.length) continue;
        try { esnaps[c.key] = await composeSnap(near.reduce((b, x) => (Math.abs(x.t - tw) < Math.abs(b.t - tw) ? x : b)), c.key); } catch {}
      }
      entry = { type: e.type, overall: e.overall, checks: e.checks, measures: e.measures, cues: e.cues, snaps: Object.keys(esnaps).length ? esnaps : undefined };
    }
    const passed = !isDemo && passesLesson(l, result);
    const attempt = {
      id: Date.now(), lessonId: l.id, date: new Date().toISOString(), source: route.source,
      overall: result.overall, bestHold: result.bestHold, holds: result.holds.length,
      checks: result.checks, measures: result.measures,
      cues: result.cues.map(({ key, score }) => ({ key, score })), // texts are built at display time, in the current language
      passed, detectedRatio: result.totalFrames ? result.detectedFrames / result.totalFrames : 0, snapshot,
      faultSnaps: Object.keys(faultSnaps).length ? faultSnaps : undefined,
      entry: entry || undefined,
    };
    if (videoBlob && videoBlob.size) {
      try { await videoStore.put(attempt.id, videoBlob); attempt.video = videoBlob.type || 'video/webm'; } catch {}
    }
    S.attempts.push(attempt);
    if (passed) markPassed(route.i);
    save();
    if (passed) say(t('voicePassed'));
    go('result', { i: route.i, attemptId: attempt.id });
  }

  if (isDemo) {
    $('#ph').remove();
    $('#hint').textContent = t('demoHint');
    processFrame(0, demoLandmarks(0, mode)); // first frame as a preview
    session.recording = false;
    await new Promise((res) => { $('#go').onclick = res; });
    if (session.stopped) return;
    $('#go').classList.add('hidden');
    session.frames = []; session.snaps = [];
    session.recording = true;
    if ($('#recVideo')?.checked) startRecorder(session);
    $('#recVideo')?.closest('label')?.classList.add('hidden');
    const start = performance.now();
    const len = mode === 'pike' ? DEMO_PIKE_LEN : DEMO_FULL_LEN;
    let simT = 0; // simulated clock at a fixed 30 fps, so a throttled tab still gets every frame
    const tick = () => {
      if (session.stopped) return;
      const time = (performance.now() - start) / 1000;
      while (simT <= Math.min(time, len)) { processFrame(simT, demoLandmarks(simT, mode)); simT += 1 / 30; }
      if (time >= len) return finish();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return;
  }

  if (isFile) {
    session.objectUrl = URL.createObjectURL(route.file);
    vid.src = session.objectUrl;
    await new Promise((r, j) => { vid.onloadeddata = r; vid.onerror = () => j(new Error(t('videoFormat'))); })
      .catch((e) => { $('#ph').textContent = e.message; session.stopped = true; });
    if (session.stopped) return;
    $('#ph').remove();
    session.recording = true;
    $('#stop').classList.remove('hidden');
    $('#stop').textContent = t('stopSoFar');
    $('#stop').onclick = finish;
    $('#hint').textContent = t('analysingVideo');
    vid.onended = finish;
    const useRvfc = 'requestVideoFrameCallback' in vid;
    let lastMedia = -1;
    const step = (now, meta) => {
      if (session.stopped || vid.ended) return;
      const time = meta ? meta.mediaTime : vid.currentTime;
      if (time !== lastMedia) { lastMedia = time; processFrame(time); }
      $('#timer').textContent = `${Math.round((vid.currentTime / (vid.duration || 1)) * 100)} %`;
      useRvfc ? vid.requestVideoFrameCallback(step) : requestAnimationFrame(() => step());
    };
    await vid.play();
    useRvfc ? vid.requestVideoFrameCallback(step) : requestAnimationFrame(() => step());
    return;
  }

  // live camera
  $('#stage').classList.toggle('mirror', session.facing === 'user');
  try {
    session.stream = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: session.facing, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
  } catch {
    $('#ph').textContent = t('noCamera');
    return;
  }
  if (session.stopped) { session.stream.getTracks().forEach((tr) => tr.stop()); return; }
  vid.srcObject = session.stream;
  await vid.play();
  $('#ph').remove();
  $('#go').disabled = false;
  $('#flip').onclick = () => { stopCamera(); route.facing = session.facing === 'user' ? 'environment' : 'user'; render(); };

  let lastVT = -1;
  const loop = () => {
    if (session.stopped) return;
    if (vid.readyState >= 2 && vid.currentTime !== lastVT) {
      lastVT = vid.currentTime;
      processFrame((performance.now() - t0) / 1000);
      if (session.recording && (performance.now() - t0) / 1000 > (route.i === -1 ? MAX_SESSION_SEC : MAX_REC_SEC)) finish();
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  $('#go').onclick = async () => {
    $('#go').classList.add('hidden'); $('#flip').classList.add('hidden');
    const c = $('#count'); c.classList.remove('hidden');
    for (let n = 5; n > 0; n--) {
      if (session.stopped) return;
      c.textContent = n; beep(660); await new Promise((r) => setTimeout(r, 1000));
    }
    c.classList.add('hidden'); beep(1100, 0.3); say(t('voiceGo'));
    t0 = performance.now(); session.frames = []; session.snaps = []; session.recording = true;
    if ($('#recVideo')?.checked) startRecorder(session);
    $('#recVideo')?.closest('label')?.classList.add('hidden');
    $('#stop').classList.remove('hidden');
    $('#stop').onclick = finish;
  };
}

/* ---------- result ---------- */
function measureText(key, m) {
  const r = (x, d = 0) => (x == null ? '–' : x.toFixed(d));
  switch (key) {
    case 'elbow': return t('mElbow', { v: r(m.elbow) });
    case 'knee': return m.knee == null ? t('mKneeNA') : t('mKnee', { v: r(m.knee) });
    case 'shoulder': return t('mShoulder', { v: r(m.shoulder) });
    case 'line': return t(m.lineDev > 0 ? 'mArch' : 'mPike', { v: r(Math.abs(m.lineDev ?? 0) * 100) });
    case 'stack': return t(m.stackDev > 0 ? 'mAhead' : 'mBehind', { v: r(Math.abs(m.stackDev ?? 0) * 100) });
    case 'vertical': return t('mVertical', { v: r(m.verticalDeg) });
    case 'sway': return t('mSway', { v: r((m.sway ?? 0) * 100, 1) });
    case 'pikeHip': return t('mPikeHip', { v: r(m.hipAngle) });
    default: return '';
  }
}
function ring(v) {
  const r = 48, c = 2 * Math.PI * r, pct = (v ?? 0) / 100;
  return `<svg class="ring" viewBox="0 0 112 112" role="img" aria-label="${esc(t('overallScore'))} ${v ?? '–'}">
    <circle cx="56" cy="56" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="10"/>
    <circle cx="56" cy="56" r="${r}" fill="none" stroke="${colorFor(v ?? 0)}" stroke-width="10" stroke-linecap="round"
      stroke-dasharray="${c * pct} ${c}" transform="rotate(-90 56 56)"/>
    <text x="56" y="66" text-anchor="middle">${v ?? '–'}</text></svg>`;
}
function renderResult() {
  const l = L(lessonAt(route.i));
  const a = S.attempts.find((x) => x.id === route.attemptId);
  if (!a) return backTo(route.i);
  const noHold = a.holds === 0;
  const isDemo = a.source === 'demo';
  app.innerHTML = `
    <button class="ghost" id="back">← ${esc(l.title)}</button>
    <h1>${esc(t(isDemo ? 'demoAnalysis' : 'yourAttempt'))}</h1>
    ${isDemo ? `<div class="banner warn">${esc(t('demoBanner'))}</div>` : ''}
    ${a.passed ? `<div class="banner pass">${esc(t('passBanner', { t: l.testText }))}</div>` : ''}
    ${noHold ? `<div class="banner warn">${esc(t(l.mode === 'pike' ? 'noHoldPike' : 'noHoldHs', { s: THRESHOLDS.minHoldSec }))}
      ${esc(t(a.detectedRatio < 0.5 ? 'hardToSee' : 'holdLonger'))}</div>` : `
    <div class="card score-wrap">${ring(a.overall)}
      <div><b>${esc(t('overallScore'))}</b><p class="small muted">${esc(t('overallSub'))}</p></div></div>
    <div class="stats">
      <div><b>${fmtSec(a.bestHold)}</b><span>${esc(t('longestHold'))}</span></div>
      <div><b>${a.holds}</b><span>${esc(t('holds'))}</span></div>
      <div><b>${Math.round(a.detectedRatio * 100)}%</b><span>${esc(t('framesTracked'))}</span></div>
    </div>
    <h2>${esc(t('focusOn'))}</h2>
    ${a.cues.length ? a.cues.map((c) => {
      const [cue, drill] = cueText(c.key, a.measures);
      return faultCard(c.key, a.faultSnaps?.[c.key], cue, drill);
    }).join('')
      : `<div class="cue"><b>${esc(t('cleanTitle'))}</b><div>${esc(t('cleanText'))}</div></div>`}
    <h2>${esc(t('checks'))}</h2>
    <div class="card checks">${Object.entries(a.checks).map(([k, v]) => `
      <div class="check"><div class="row"><b>${esc(FB(k).name)}</b><span class="spacer"></span><b style="color:${colorFor(v)}">${v}</b></div>
        <div class="small muted">${esc(measureText(k, a.measures))}</div>
        <div class="bar"><i style="width:${v}%;background:${colorFor(v)}"></i></div></div>`).join('')}
    </div>
    ${entrySection(a)}
    ${a.snapshot ? `<h2>${esc(t('snapTitle'))}</h2><img class="snap" src="${a.snapshot}" alt="${esc(t('snapAlt'))}">` : ''}`}
    ${a.video ? `<h2>${esc(t('videoTitle'))}</h2><video class="snap" id="sessVid" controls playsinline></video>
      <div class="row wrap" style="margin-top:8px"><button id="vSave">${esc(t('videoSave'))}</button>
      ${navigator.canShare && !window.__NATIVE_APP__ ? `<button id="vShare">${esc(t('videoShare'))}</button>` : ''}<button class="ghost" id="vDel">${esc(t('videoDelete'))}</button></div>` : ''}
    <div class="row wrap" style="margin-top:16px">
      <button class="primary" id="again">${esc(t('tryAgain'))}</button>
      <button id="lesson">${esc(t(route.i !== -1 ? 'backToLesson' : S.plan.run && !S.plan.run.done ? 'runBackToSession' : 'backHome'))}</button>
    </div>
    <p class="small muted" style="margin-top:16px">${esc(t('disclaimer'))}</p>`;
  $('#back').onclick = () => backTo(route.i);
  $('#lesson').onclick = () => backTo(route.i);
  app.querySelectorAll('[data-ex]').forEach((b) => (b.onclick = () => go('lesson', { i: +b.dataset.ex })));
  if (a.video) wireVideo(a);
  $('#again').onclick = () => (a.source === 'file' ? pickFile(route.i) : go('record', { i: route.i, source: isDemo ? 'demo' : 'camera' }));
}

async function wireVideo(a) {
  let blob = null;
  try { blob = await videoStore.get(a.id); } catch {}
  const v = $('#sessVid');
  if (!v) return;
  if (!blob) { delete a.video; save(); return render(); }
  const url = URL.createObjectURL(blob);
  v.src = url;
  const ext = (blob.type || '').includes('mp4') ? 'mp4' : 'webm';
  const name = `handstand-${new Date(a.date).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.${ext}`;
  $('#vSave').onclick = () => { const link = document.createElement('a'); link.href = url; link.download = name; document.body.append(link); link.click(); link.remove(); };
  const sh = $('#vShare');
  if (sh) sh.onclick = async () => {
    const file = new File([blob], name, { type: blob.type });
    try { if (navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: name }); } catch {}
  };
  $('#vDel').onclick = async () => { try { await videoStore.del(a.id); } catch {} delete a.video; save(); URL.revokeObjectURL(url); render(); };
}

/* ---------- progress ---------- */
let progLesson = null;
function chart(atts) {
  if (atts.length < 2) return `<p class="small muted">${esc(t('chartNeedTwo'))}</p>`;
  const W = 600, H = 160, P = 24, n = atts.length;
  const maxHold = Math.max(...atts.map((a) => a.bestHold), 5);
  const x = (i) => P + (i * (W - 2 * P)) / (n - 1);
  const y = (v) => H - P - (v / 100) * (H - 2 * P);
  const pts = atts.map((a, i) => `${x(i)},${y(a.overall ?? 0)}`).join(' ');
  const bw = Math.max(4, (W - 2 * P) / n / 2);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(t('chartLegend', { m: maxHold.toFixed(0) }))}">
    ${[0, 50, 100].map((v) => `<line class="grid" x1="${P}" x2="${W - P}" y1="${y(v)}" y2="${y(v)}"/><text x="2" y="${y(v) + 3}">${v}</text>`).join('')}
    ${atts.map((a, i) => `<rect class="holdbar" x="${x(i) - bw / 2}" width="${bw}" y="${H - P - (a.bestHold / maxHold) * (H - 2 * P)}" height="${(a.bestHold / maxHold) * (H - 2 * P)}"/>`).join('')}
    <polyline class="score" points="${pts}"/></svg>
    <p class="small muted">${esc(t('chartLegend', { m: maxHold.toFixed(0) }))}</p>`;
}
function renderProgress() {
  const real = S.attempts.filter((a) => a.source !== 'demo');
  const camLessons = [SESSION, ...LESSONS.filter((l) => l.mode)].map(L);
  const withData = camLessons.filter((l) => real.some((a) => a.lessonId === l.id));
  progLesson = progLesson || withData.at(-1)?.id || camLessons[0].id;
  const atts = real.filter((a) => a.lessonId === progLesson);
  const passedCount = LESSONS.filter((l) => S.passed[l.id] === true).length;
  const bestHs = Math.max(0, ...real.filter((a) => a.lessonId === 'session' || LESSONS.find((l) => l.id === a.lessonId)?.mode === 'full').map((a) => a.bestHold));
  app.innerHTML = `
    <h1>${esc(t('progress'))}</h1>
    <div class="stats">
      <div><b>${passedCount}/${LESSONS.length}</b><span>${esc(t('lessonsPassed'))}</span></div>
      <div><b>${real.length}</b><span>${esc(t('attempts'))}</span></div>
      <div><b>${fmtSec(bestHs)}</b><span>${esc(t('bestHandstand'))}</span></div>
    </div>
    <div class="card">
      <select id="pl">${camLessons.map((l) => `<option value="${l.id}" ${l.id === progLesson ? 'selected' : ''}>${esc(l.title)}</option>`).join('')}</select>
      ${chart(atts)}
    </div>
    ${atts.length ? `<table class="hist"><tr><th>${esc(t('thDate'))}</th><th>${esc(t('thScore'))}</th><th>${esc(t('thHold'))}</th><th>${esc(t('thFix'))}</th></tr>
      ${atts.slice().reverse().map((a) => `<tr data-id="${a.id}" style="cursor:pointer"><td>${new Date(a.date).toLocaleDateString(S.settings.lang)}</td>
        <td>${a.overall ?? '–'}${a.passed ? ' ✓' : ''}</td><td>${fmtSec(a.bestHold)}</td><td class="small">${esc(a.cues[0] ? FB(a.cues[0].key).name : '–')}</td></tr>`).join('')}</table>`
      : `<p class="muted">${esc(t('noAttempts'))}</p>`}`;
  $('#pl').onchange = (e) => { progLesson = e.target.value; render(); };
  app.querySelectorAll('tr[data-id]').forEach((tr) => tr.onclick = () => {
    const a = real.find((x) => x.id === +tr.dataset.id);
    go('result', { i: LESSONS.findIndex((l) => l.id === a.lessonId), attemptId: a.id });
  });
}

/* ---------- settings ---------- */
function renderSettings() {
  app.innerHTML = `
    <h1>${esc(t('settings'))}</h1>
    <div class="card"><h3>${esc(t('language'))}</h3>${langSelect('setLang')}</div>
    <div class="card">
      <h3>${esc(t('poseModel'))}</h3>
      <p class="small muted">${esc(t('poseModelSub'))}</p>
      <select id="model"><option value="lite">${esc(t('modelFast'))}</option><option value="full">${esc(t('modelAccurate'))}</option></select>
    </div>
    <div class="card row"><div><h3>${esc(t('voiceCount'))}</h3><p class="small muted">${esc(t('voiceSub'))}</p></div><span class="spacer"></span>
      <input type="checkbox" id="voice" style="width:24px;height:24px" aria-label="${esc(t('voiceCount'))}"></div>
    <div class="card">
      <h3>${esc(t('startOver'))}</h3><p class="small muted">${esc(t('startOverSub'))}</p>
      <div class="row wrap"><button id="redo">${esc(t('redo'))}</button><button id="reset">${esc(t('reset'))}</button></div>
    </div>
    <div class="card small muted">
      <b>${esc(t('privacyLabel'))}</b> ${esc(t('privacy'))}<br><br>
      <b>${esc(t('safetyLabel'))}</b> ${esc(t('safetyShort'))}
    </div>`;
  bindLangSelect('setLang');
  $('#model').value = S.settings.model;
  $('#voice').checked = S.settings.voice;
  $('#model').onchange = (e) => { S.settings.model = e.target.value; save(); };
  $('#voice').onchange = (e) => { S.settings.voice = e.target.checked; save(); };
  $('#redo').onclick = () => { S.onboarded = false; save(); onboardStep = 0; go('onboard'); };
  $('#reset').onclick = (e) => {
    // in-page confirm (browser dialogs are blocked in some embeds)
    if (e.target.dataset.armed !== '1') {
      e.target.dataset.armed = '1'; e.target.textContent = t('resetConfirm');
      e.target.style.background = 'var(--bad)'; e.target.style.color = '#fff';
      return;
    }
    const lang = S.settings.lang;
    S = structuredClone(defaults); S.settings.lang = lang; save(); onboardStep = 0; go('onboard');
  };
}

/* ---------- start ---------- */
EN = await loadLang('en');
await setLang(S.settings.lang && LANGS[S.settings.lang] ? S.settings.lang : detectLang());
render();
