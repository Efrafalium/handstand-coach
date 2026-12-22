// Monthly cycle screen + session runner with timer
import { LESSONS } from '../lessons.js';
import { entryForExercise, sketchUrl } from '../library.js';
import { EXERCISES, WEEKS, cycleWeek, sessionFor, timerPhases } from '../plan.js';
import { $, EN, S, T, app, esc, go, level, render, save, t, timers } from './core.js';
import { say } from './record.js';

/* ---------- training cycle ---------- */
export const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const todayISO = () => isoDate(new Date());
export const mondayISO = () => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoDate(d); };
export const WK = ['wkEntries', 'wkLine', 'wkShapes', 'wkEndurance'];
export const PHASE = { warmup: 'phaseWarmup', prep: 'phasePrep', main: 'phaseMain', cool: 'phaseCool' };
export const EXT = (id) => ({ ...(EN.exercises?.[id] || {}), ...(T.exercises?.[id] || {}) });
export function planState() {
  if (!S.plan.start) { S.plan.start = mondayISO(); save(); }
  const cyc = cycleWeek(S.plan.start);
  const ov = S.plan.override?.date === todayISO() ? S.plan.override.week : null;
  return { cyc, week: ov ?? cyc, overridden: ov != null && ov !== cyc };
}
export const planLevel = () => (S.plan.level !== 'auto' ? S.plan.level : S.current >= LESSONS.findIndex((l) => l.id === 'free10') ? 'adv' : 'base');
export function doseText(d) {
  if (d.time) return d.time >= 60 ? t('doseTime', { m: Math.round(d.time / 60) }) : t('doseSec', { s: d.time });
  if (d.ladder) return t('doseLadder', { l: d.ladder.join(' – ') });
  const x = d.sec ? t('doseSetsSec', { s: d.sets, sec: d.sec }) : t('doseSetsReps', { s: d.sets, r: d.reps });
  return d.side ? `${x} ${t('perSide')}` : x;
}
export function blockList(blocks) {
  let last = '';
  return blocks.map((b) => {
    const head = b.phase !== last ? `<div class="phase-h">${esc(t(PHASE[b.phase]))}</div>` : '';
    last = b.phase;
    const ex = EXERCISES[b.id];
    return `${head}<div class="blk"><span>${ex.camera ? '📷 ' : ''}${esc(EXT(b.id).name)}</span><span class="spacer"></span><span class="small muted">${esc(doseText(ex.dose))}</span></div>`;
  }).join('');
}

export function renderPlan() {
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

export function renderRun() {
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
  const b = ses.blocks[r.idx], ex = EXERCISES[b.id], tx = EXT(b.id), phases = timerPhases(ex.dose), sk = entryForExercise(b.id);
  const last = r.idx === ses.blocks.length - 1;
  app.innerHTML = `
    <button class="ghost" id="back">← ${esc(t('planEnd'))}</button>
    <div class="small muted" style="margin-top:10px">${esc(t('runStep', { i: r.idx + 1, n: ses.blocks.length }))} · ${esc(t(PHASE[b.phase]))} · ${esc(t(WK[r.week]))}</div>
    <div class="bar" style="margin:6px 0 12px"><i style="width:${Math.round((r.idx / ses.blocks.length) * 100)}%;background:var(--accent)"></i></div>
    <h1>${esc(tx.name)}</h1>
    <span class="pill">${esc(doseText(ex.dose))}</span>
    ${sk ? `<img src="${esc(sketchUrl(sk))}" alt="${esc(tx.name)}" class="sketch-big">` : ''}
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
    if (timers.run) { clearInterval(timers.run); timers.run = null; tgo.textContent = t('runTimer'); return; }
    tgo.textContent = t('timerStop');
    let pi = -1, end = 0;
    const startPhase = (i) => {
      pi = i; const p = phases[i]; end = performance.now() + p.sec * 1000;
      $('#tlabel').textContent = `${t(p.kind === 'work' ? 'timerWork' : 'timerRest')}${p.sets > 1 ? ' · ' + t('timerSet', { i: p.set, n: p.sets }) : ''}`;
      say(t(p.kind === 'work' ? 'timerWork' : 'timerRest'));
    };
    startPhase(0);
    timers.run = setInterval(() => {
      const left = Math.max(0, Math.ceil((end - performance.now()) / 1000));
      const tv = $('#tval'); if (!tv) return clearInterval(timers.run);
      tv.textContent = left;
      if (left > 0) return;
      if (pi + 1 < phases.length) startPhase(pi + 1);
      else { clearInterval(timers.run); timers.run = null; $('#tlabel').textContent = t('timerDone'); say(t('timerDone')); tgo.textContent = t('runTimer'); }
    }, 200);
  };
}
