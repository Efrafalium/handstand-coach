// Result screen: scores, entry analysis, fault snapshots with exercises
import { THRESHOLDS } from '../analysis.js';
import { LESSONS } from '../lessons.js';
import { $, FB, L, S, T, app, backTo, colorFor, esc, fill, fmtSec, go, lessonAt, render, route, save, t, unlocked } from './core.js';
import { FAULT_LESSON } from './draw.js';
import { pickFile } from './home.js';
import { videoStore } from './video.js';

export function cueText(key, m) {
  const f = FB(key);
  switch (key) {
    case 'line': return m.lineDev > 0 ? [f.cueArch, f.drillArch] : [f.cuePike, f.drillPike];
    case 'stack': return [m.stackDev > 0 ? f.cueAhead : f.cueBehind, f.drill];
    case 'pikeHip': return [m.hipAngle > 90 ? f.cueOpen : f.cueClosed, f.drill];
    default: return [f.cue, f.drill];
  }
}
export function entryCue(key, type) {
  const f = FB(key);
  if (key === 'compression' && type === 'tuck') return [f.cueTuck, f.drillTuck];
  return [f.cue, f.drill];
}
export function entryMeasure(key, m) {
  switch (key) {
    case 'compression': return t('mCompression', { v: Math.round(m.maxHip ?? 0) });
    case 'lean': return t('mLean', { v: Math.round((m.lean ?? 0) * 100) });
    case 'pressArms': return t('mPressArms', { v: Math.round(m.minElbow ?? 0) });
    case 'control': return t('mControl', { v: (m.liftSec ?? 0).toFixed(1) });
    default: return '';
  }
}
export function faultCard(key, img, cue, drill) {
  const li = LESSONS.findIndex((x) => x.id === FAULT_LESSON[key]);
  return `<div class="cue"><b>${esc(FB(key).name)}</b>
    ${img ? `<img class="snap fault" src="${img}" alt="${esc(FB(key).name)}"><div class="small muted">${esc(t('worstMoment'))}</div>` : ''}
    <div>${esc(cue)}</div><div class="drill">${esc(t('drill', { d: drill }))}</div>
    ${li >= 0 && unlocked(li) ? `<button class="small-btn" data-ex="${li}">${esc(t('openExercise', { l: L(LESSONS[li]).title }))}</button>` : ''}</div>`;
}
export const ENTRY_NAME = { kick: 'entryKick', tuck: 'entryTuck', straddle: 'entryStraddle', pike: 'entryPike' };
export function entrySection(a) {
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

/* ---------- result ---------- */
export function measureText(key, m) {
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
export function ring(v) {
  const r = 48, c = 2 * Math.PI * r, pct = (v ?? 0) / 100;
  return `<svg class="ring" viewBox="0 0 112 112" role="img" aria-label="${esc(t('overallScore'))} ${v ?? '–'}">
    <circle cx="56" cy="56" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="10"/>
    <circle cx="56" cy="56" r="${r}" fill="none" stroke="${colorFor(v ?? 0)}" stroke-width="10" stroke-linecap="round"
      stroke-dasharray="${c * pct} ${c}" transform="rotate(-90 56 56)"/>
    <text x="56" y="66" text-anchor="middle">${v ?? '–'}</text></svg>`;
}
// Two-camera mode: what the front camera saw during the hold.
const FRONT_KEYS = { tilt: 'fTilt', level: 'fLevel', legs: 'fLegs', hands: 'fHands' };
export function frontMeasure(k, m) {
  const r = (v) => Math.round(v * 10) / 10;
  if (k === 'tilt') return t('fTiltM', { v: r(Math.abs(m.tilt)) });
  if (k === 'level') return t('fLevelM', { v: Math.round(m.level * 100) });
  if (k === 'legs') return t('fLegsM', { v: r(m.legs) });
  return t('fHandsM', { v: r(m.hands) });
}
export function frontSection(a) {
  const f = a.front;
  if (!f) return '';
  if (f.none) return `<h2>${esc(t('frontTitle'))}</h2><p class="small muted">${esc(t('frontNone'))}</p>`;
  return `<h2>${esc(t('frontTitle'))}</h2>
    <div class="card row"><span class="pill">${esc(t('frontPill'))}</span><span class="spacer"></span>
      <b style="color:${colorFor(f.overall)}">${f.overall}</b>&nbsp;<span class="small muted">${esc(t('frontScore'))}</span></div>
    ${f.cues.map((c) => `<div class="cue"><b>${esc(t(FRONT_KEYS[c.key]))}</b><div>${esc(t(FRONT_KEYS[c.key] + 'Cue'))}</div></div>`).join('')}
    <div class="card checks">${Object.entries(f.checks).map(([k, v]) => `
      <div class="check"><div class="row"><b>${esc(t(FRONT_KEYS[k]))}</b><span class="spacer"></span><b style="color:${colorFor(v)}">${v}</b></div>
        <div class="small muted">${esc(frontMeasure(k, f.measures))}</div>
        <div class="bar"><i style="width:${v}%;background:${colorFor(v)}"></i></div></div>`).join('')}
    </div>`;
}

export function renderResult() {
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
    ${frontSection(a)}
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

export async function wireVideo(a) {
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
