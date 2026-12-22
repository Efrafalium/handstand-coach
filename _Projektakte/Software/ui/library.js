// Exercise library (shared catalogue, same entries as OpenHandstand) and entry detail
import { CATALOG } from '../catalog.js';
import { AREAS, groupByArea, pick, sketchUrl } from '../library.js';
import { LESSONS } from '../lessons.js';
import { $, S, app, esc, go, route, t } from './core.js';

const AREA_KEY = Object.fromEntries(AREAS.map((a) => [a, 'area' + a[0].toUpperCase() + a.slice(1)]));
const lang = () => S.settings.lang || 'en';

// practice is free text: short ones ("4 × 20–30 s") work as a dose, long ones (test criteria) only on the detail screen.
const SHORT = 24;
const practice = (e) => pick(e.practice, lang()) || '';
function dose(e) {
  const p = practice(e);
  if (p && p.length <= SHORT) return p;
  const d = e.dose;
  if (!d) return '';
  let x;
  if (d.ladder) x = t('doseLadder', { l: d.ladder.join(' – ') });
  else if (d.sets && d.time) x = t('doseSetsSec', { s: d.sets, sec: d.time });
  else if (d.time) x = d.time >= 60 ? t('doseTime', { m: Math.round(d.time / 60) }) : t('doseSec', { s: d.time });
  else if (d.sec) x = t('doseSetsSec', { s: d.sets, sec: d.sec });
  else if (d.reps) x = t('doseSetsReps', { s: d.sets, r: d.reps });
  else return '';
  return d.side ? `${x} ${t('perSide')}` : x;
}

export function renderLibrary() {
  app.innerHTML = `
    <button class="ghost" id="back">${esc(t('libBack'))}</button>
    <h1 style="margin-top:12px">${esc(t('libTitle'))} · ${CATALOG.length}</h1>
    <p class="muted">${esc(t('libSub'))}</p>
    ${groupByArea().map((g) => `<h2>${esc(t(AREA_KEY[g.area]))}</h2>
      <div class="card">${g.items.map((e) => `<div class="blk lib-row" data-id="${esc(e.id)}" role="button" tabindex="0">
        <img src="${esc(sketchUrl(e))}" alt="" loading="lazy" width="50" height="50" class="sketch-thumb">
        <span class="lib-name">${esc(pick(e.name, lang()))}</span><span class="spacer"></span>
        <span class="small muted">${esc(dose(e))}</span></div>`).join('')}</div>`).join('')}`;
  $('#back').onclick = () => go('home');
  const y = route.scroll || 0;
  if (y) window.scrollTo(0, y);
  const open = (el) => go('entry', { id: el.dataset.id, scroll: window.scrollY });
  app.querySelectorAll('.lib-row').forEach((el) => {
    el.onclick = () => open(el);
    el.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); open(el); } };
  });
}

export function renderEntry() {
  const e = CATALOG.find((x) => x.id === route.id);
  if (!e) return go('library');
  const l = lang(), name = pick(e.name, l), list = (k) => pick(e[k], l) || [];
  const lessonIdx = e.lesson ? LESSONS.findIndex((x) => x.id === e.lesson) : -1;
  const block = (key, items) => (items.length ? `<div class="card"><h3>${esc(t(key))}</h3><ul class="steps">${items.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>` : '');
  app.innerHTML = `
    <button class="ghost" id="back">${esc(t('libBackList'))}</button>
    <p class="tag" style="margin-top:12px">${esc(t(AREA_KEY[e.area]))}</p>
    <h1>${esc(name)}</h1>
    <img src="${esc(sketchUrl(e))}" alt="${esc(name)}" class="sketch-big">
    ${dose(e) ? `<p><span class="pill">${esc(dose(e))}</span></p>` : ''}
    ${pick(e.description, l) ? `<p>${esc(pick(e.description, l))}</p>` : ''}
    ${practice(e).length > SHORT ? `<p>${esc(practice(e))}</p>` : ''}
    ${pick(e.safety, l) ? `<div class="banner warn">${esc(pick(e.safety, l))}</div>` : ''}
    ${block('howTo', list('steps'))}
    ${block('cues', list('cues'))}
    ${lessonIdx >= 0 ? `<button class="primary block" id="lesson">${esc(t('libOpenLesson'))}</button>` : ''}`;
  $('#back').onclick = () => go('library', { scroll: route.scroll });
  if (lessonIdx >= 0) $('#lesson').onclick = () => go('lesson', { i: lessonIdx });
}
