// Lesson path (home) and lesson detail
import { CATALOG } from '../catalog.js';
import { LESSONS } from '../lessons.js';
import { entryForLesson, sketchUrl } from '../library.js';
import { $, L, S, app, esc, fmtSec, go, lessonAt, level, route, save, t, unlocked } from './core.js';
import { rec } from './record.js';
import { duoActive, link } from './link.js';

/* ---------- home: lesson path ---------- */
export const isStandalone = () => !!window.__NATIVE_APP__ || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export function renderHome() {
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
    <div class="card row"><div><b>${esc(t('duoTitle'))}</b><div class="small muted">${esc(duoActive()
      ? t('duoActiveNote', { n: link.demo ? t('duoDemoPartner') : link.name }) : t('duoCardSub'))}</div></div>
      <button id="duoBtn">${esc(t(duoActive() ? 'duoOpen' : 'duoStart'))}</button></div>
    <div class="card row"><div><b>${esc(t('libHomeTitle', { n: CATALOG.length }))}</b><div class="small muted">${esc(t('libHomeSub'))}</div></div>
      <button id="libBtn">${esc(t('libHomeBtn'))}</button></div>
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
  $('#libBtn').onclick = () => go('library');
  $('#duoBtn').onclick = () => go('duo');
  $('#demoHome').onclick = () => go('record', { i: LESSONS.findIndex((l) => l.id === 'wall'), source: 'demo' });
  app.querySelectorAll('.path li').forEach((li) => li.onclick = () => {
    const i = +li.dataset.i;
    if (unlocked(i)) go('lesson', { i });
  });
}

/* ---------- lesson ---------- */
export function renderLesson() {
  const l = L(lessonAt(route.i));
  const best = S.attempts.filter((a) => a.lessonId === l.id && a.source !== 'demo').sort((a, b) => (b.overall ?? 0) - (a.overall ?? 0))[0];
  const sk = entryForLesson(l.id);
  app.innerHTML = `
    <button class="ghost" id="back">${esc(t('backLessons'))}</button>
    <p class="tag" style="margin-top:12px">${esc(t('lessonN', { n: route.i + 1 }))} · ${esc(level(l.level))}</p>
    <h1>${esc(l.title)}</h1>
    ${sk ? `<img src="${esc(sketchUrl(sk))}" alt="${esc(l.title)}" class="sketch-big">` : ''}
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
export function markPassed(i) {
  S.passed[LESSONS[i].id] = true;
  S.current = Math.max(S.current, Math.min(i + 1, LESSONS.length - 1));
  save();
}
export function pickFile(i, sel = '#fileInput') {
  const inp = $(sel);
  inp.value = '';
  inp.onchange = () => { if (inp.files[0]) go('record', { i, source: 'file', file: inp.files[0] }); };
  inp.click();
}
