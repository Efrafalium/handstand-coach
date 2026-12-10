// Onboarding questions → start lesson
import { LESSONS, startLessonFromAnswers } from '../lessons.js';
import { $, Q, S, app, bindLangSelect, esc, go, langSelect, render, save, t } from './core.js';

/* ---------- onboarding ---------- */
export const QUESTION_KEYS = [
  ['pain', ['no', 'yes']], ['plank', ['yes', 'no']], ['pike', ['yes', 'no']],
  ['wall', ['yes', 'no']], ['kick', ['yes', 'no']], ['free', ['none', 'few', '10']],
];
export let onboardStep = 0;
export function resetOnboard() { onboardStep = 0; }
export function renderOnboard() {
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
export function finishOnboard() {
  const start = startLessonFromAnswers(S.answers);
  S.current = Math.max(S.current, start);
  for (let i = 0; i < start; i++) S.passed[LESSONS[i].id] = S.passed[LESSONS[i].id] || 'skipped';
  S.onboarded = true; save();
  onboardStep = 0;
  go('plan');
}
