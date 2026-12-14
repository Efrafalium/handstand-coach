// Shared state, storage, i18n helpers, routing
import { LANGS, loadLang } from '../i18n/index.js';
import { LESSONS } from '../lessons.js';

export const MODEL = { lite: './models/pose_landmarker_lite.task', full: './models/pose_landmarker_full.task' };
export const MAX_REC_SEC = 120;
export const MAX_SESSION_SEC = 600; // free training: up to 10 min

/* ---------- storage ---------- */
export const KEY = 'handstand-coach.v1';
export const defaults = { onboarded: false, answers: {}, current: 0, passed: {}, attempts: [], settings: { model: 'lite', voice: true, lang: null },
  plan: { start: null, override: null, level: 'auto', log: [], run: null } };
export function load() {
  try {
    const s = { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
    s.settings = { ...defaults.settings, ...s.settings };
    s.plan = { ...structuredClone(defaults.plan), ...s.plan };
    return s;
  } catch { return structuredClone(defaults); }
}
export let S = load();
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch { // storage full: drop old snapshots and retry
    S.attempts.forEach((a, i) => { if (i < S.attempts.length - 5) { delete a.snapshot; delete a.faultSnaps; if (a.entry) delete a.entry.snaps; } });
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {}
  }
}

export function resetState(lang) { S = structuredClone(defaults); S.settings.lang = lang; save(); }

/* ---------- i18n ---------- */
export let T = null, EN = null;
export async function loadEnglish() { EN = await loadLang('en'); }
export const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '') : s);
export const t = (key, vars) => fill(T.ui[key] ?? EN.ui[key] ?? key, vars);
export const level = (lv) => T.levels?.[lv] ?? lv;
export const L = (l) => (l.id === 'session'
  ? { ...l, title: t('sessionTitle'), camera: t('sessionCamera'), goal: t('sessionSub') }
  : { ...l, ...(T.lessons?.[l.id] || {}) }); // lesson with translated texts (English fallback = lessons.js)
// Free training session: camera analysis of every handstand, no pass test. Index -1 everywhere.
export const SESSION = { id: 'session', mode: 'full', level: '', steps: [], cues: [] };
export const lessonAt = (i) => (i === -1 ? SESSION : LESSONS[i]);
export const backTo = (i) => (i !== -1 ? go('lesson', { i }) : S.plan.run && !S.plan.run.done ? go('run') : go('home'));
export const Q = (key) => T.questions?.[key] ?? EN.questions[key];
export const FB = (key) => ({ ...EN.feedback[key], ...(T.feedback?.[key] || {}) });
export async function setLang(code) {
  T = await loadLang(code);
  S.settings.lang = code; save();
  document.documentElement.lang = code;
  document.querySelectorAll('#tabs button').forEach((b) => {
    b.textContent = t({ plan: 'tabPlan', home: 'tabLessons', progress: 'tabProgress', settings: 'tabSettings' }[b.dataset.go]);
  });
}
export const langSelect = (id) => `<select id="${id}" aria-label="${esc(t('language'))}">${Object.entries(LANGS)
  .map(([c, n]) => `<option value="${c}" ${c === S.settings.lang ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
export function bindLangSelect(id) {
  const el = document.getElementById(id);
  if (el) el.onchange = async (e) => { await setLang(e.target.value); render(); };
}

/* ---------- helpers ---------- */
export const $ = (sel, el = document) => el.querySelector(sel);
export const app = $('#app');
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const fmtSec = (s) => `${s.toFixed(1)} s`;
export const colorFor = (v) => (v >= 80 ? 'var(--good)' : v >= 55 ? 'var(--mid)' : 'var(--bad)');
export const unlocked = (i) => i <= S.current;

export let route = { name: S.onboarded ? 'plan' : 'onboard' };
export const timers = { run: null };
export const leaveHooks = [];
export const screens = {};
export function go(name, params = {}) {
  leaveHooks.forEach((f) => f(route.name, name));
  clearInterval(timers.run); timers.run = null;
  route = { name, ...params };
  render();
  window.scrollTo(0, 0);
}
document.getElementById('tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-go]');
  if (b) go(b.dataset.go);
});

export function render() {
  $('#tabs').classList.toggle('hidden', route.name === 'onboard');
  const tab = route.name === 'run' ? 'plan' : route.name;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.go === tab));
  screens[route.name]();
}
