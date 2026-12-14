// Progress screen with chart
import { LESSONS } from '../lessons.js';
import { $, FB, L, S, SESSION, app, esc, fmtSec, go, render, t } from './core.js';

/* ---------- progress ---------- */
export let progLesson = null;
export function chart(atts) {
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
export function renderProgress() {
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
