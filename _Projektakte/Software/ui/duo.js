// Two-camera mode: pick a role, connect the two devices, calibrate the set-up.
// Host (side camera) analyses. Partner (front camera) runs its own pose model and sends only skeleton points.
import { calibrate, packLms, unpackLms } from '../front.js';
import { pickAthlete } from '../tracking.js';
import { $, app, esc, go, render, route, t } from './core.js';
import { DEMO_ASPECT, demoCalib, drawDemoScene } from './demo.js';
import { drawGhost, drawPose } from './draw.js';
import { connectTo, duoActive, hasNative, link, onLink, send, startDemo, startHost, startPartner, stopLink, toHostMs } from './link.js';
import { getLandmarker, nextTs } from './pose.js';

let cam = null; // running camera / demo loop of this screen
export function stopDuoCam() {
  if (!cam) return;
  cam.stopped = true;
  cam.stream?.getTracks().forEach((tr) => tr.stop());
  cam.unsub?.();
  cam = null;
}

// Small picture of the other camera, top right of a canvas.
export function drawInset(ctx, lms, aspect, label) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const h = H * 0.34, w = Math.min(W * 0.4, h * aspect), x = W - w - W * 0.02, y = H - h - H * 0.02; // bottom right: the timer sits top right
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1; ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = `${Math.round(h / 11)}px system-ui, sans-serif`;
  ctx.fillText(label, x + 6, y + h / 9);
  if (lms) { ctx.translate(x, y); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip(); drawPose(ctx, lms, w, h, true); }
  ctx.restore();
}

const SETUP_SVG = `<svg viewBox="0 0 220 150" class="duo-svg" aria-hidden="true">
  <circle cx="110" cy="60" r="16" fill="none" stroke="currentColor" stroke-width="3"/>
  <line x1="94" y1="60" x2="126" y2="60" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>
  <rect x="28" y="50" width="22" height="20" rx="4" fill="var(--accent)"/><text x="34" y="92" font-size="13" font-weight="700" fill="currentColor">A</text>
  <rect x="99" y="118" width="22" height="20" rx="4" fill="var(--accent)"/><text x="128" y="133" font-size="13" font-weight="700" fill="currentColor">B</text>
  <path d="M50 60 H90 M110 118 V80" stroke="currentColor" stroke-dasharray="4 4" fill="none"/>
  <path d="M62 60 v12 h12" fill="none" stroke="currentColor"/><text x="66" y="86" font-size="10" fill="currentColor">90°</text></svg>`;

export function renderDuo() {
  stopDuoCam();
  if (!link.role) return renderPick();
  if (link.state !== 'connected') return renderConnecting();
  return link.role === 'host' ? renderCalib() : renderPartner();
}

function renderPick() {
  const native = hasNative();
  app.innerHTML = `
    <button class="ghost" id="back">← ${esc(t('backHome'))}</button>
    <h1>${esc(t('duoTitle'))}</h1>
    <p class="muted">${esc(t('duoSub'))}</p>
    <div class="card">${SETUP_SVG}<ul class="steps small">
      <li>${esc(t('duoStep1'))}</li><li>${esc(t('duoStep2'))}</li><li>${esc(t('duoStep3'))}</li></ul></div>
    ${native ? '' : `<div class="banner warn">${esc(t('duoAppOnly'))}</div>`}
    <button class="primary block" id="host" ${native ? '' : 'disabled'}>${esc(t('duoHost'))}</button>
    <p class="small muted">${esc(t('duoHostSub'))}</p>
    <button class="block" id="partner" ${native ? '' : 'disabled'}>${esc(t('duoPartner'))}</button>
    <p class="small muted">${esc(t('duoPartnerSub'))}</p>
    <div class="card row"><div><b>${esc(t('demoTitle'))}</b><div class="small muted">${esc(t('duoDemoSub'))}</div></div>
      <button id="demo">${esc(t('demoBtn'))}</button></div>`;
  $('#back').onclick = () => go('home');
  $('#host').onclick = () => { startHost(); render(); };
  $('#partner').onclick = () => { startPartner(); render(); };
  $('#demo').onclick = () => { startDemo(); render(); };
}

function renderConnecting() {
  const host = link.role === 'host';
  app.innerHTML = `
    <h1>${esc(t('duoTitle'))}</h1>
    <div class="card"><b>${esc(t(host ? 'duoWaiting' : 'duoSearching'))}</b>
      <p class="small muted">${esc(t(host ? 'duoWaitingSub' : 'duoSearchingSub'))}</p>
      ${host ? '' : `<div id="peers">${link.peers.map((p) => `<button class="block" data-id="${esc(p.id)}">${esc(p.name)}</button>`).join('')
        || `<p class="small muted">…</p>`}</div>`}
      ${link.state === 'connecting' ? `<p class="small">${esc(t('duoConnecting'))}</p>` : ''}
      ${link.state === 'disconnected' ? `<div class="banner warn">${esc(t('duoLost'))}</div>` : ''}
      ${link.error ? `<div class="banner warn">${esc(link.error)}</div>` : ''}</div>
    <button class="ghost" id="cancel">${esc(t('duoCancel'))}</button>`;
  app.querySelectorAll('[data-id]').forEach((b) => (b.onclick = () => connectTo(b.dataset.id)));
  $('#cancel').onclick = () => { stopLink(); render(); };
  cam = { stopped: false, unsub: onLink((m) => { if (m.type === 'change' && route.name === 'duo') render(); }) };
}

const CHECKS = ['seen', 'body', 'armsUp', 'level', 'angle'];
function checkList(c) {
  return CHECKS.map((k) => {
    const ok = c?.checks?.[k];
    let txt = t('calib_' + k);
    if (k === 'angle' && c?.swapped) txt = t('calibSwapped');
    else if (k === 'angle' && c?.angle != null) txt += ` (${t('calibOff', { v: c.angle })})`;
    return `<li class="${ok ? 'ok' : ''}">${ok ? '✓' : '○'} ${esc(txt)}</li>`;
  }).join('');
}

// Camera (or demo) loop: cb(lms or null, aspect, poses) per new frame.
async function startCamLoop(vid, cv, onFrame, demoFrame) {
  const me = cam;
  if (demoFrame) {
    cv.width = 1280; cv.height = 720;
    $('#stage').style.setProperty('--ar', '16 / 9'); $('#stage').style.setProperty('--arn', String(16 / 9));
    const start = performance.now();
    const tick = () => { if (me.stopped) return; onFrame(demoFrame((performance.now() - start) / 1000), DEMO_ASPECT, true); requestAnimationFrame(tick); };
    $('#ph')?.remove(); requestAnimationFrame(tick);
    return;
  }
  let lm;
  try { lm = await getLandmarker(); } catch (err) { $('#ph').textContent = t('modelFail', { e: err.message }); return; }
  try { me.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } }); }
  catch { $('#ph').textContent = t('noCamera'); return; }
  if (me.stopped) { me.stream.getTracks().forEach((tr) => tr.stop()); return; }
  vid.srcObject = me.stream; await vid.play(); $('#ph')?.remove();
  const fit = () => { const st = $('#stage'); if (!st || !vid.videoWidth) return; st.style.setProperty('--ar', `${vid.videoWidth} / ${vid.videoHeight}`); st.style.setProperty('--arn', String(vid.videoWidth / vid.videoHeight)); };
  fit(); vid.addEventListener('resize', fit);
  let lastVT = -1, track = null;
  const loop = () => {
    if (me.stopped) return;
    if (vid.readyState >= 2 && vid.currentTime !== lastVT) {
      lastVT = vid.currentTime;
      if (cv.width !== vid.videoWidth) { cv.width = vid.videoWidth; cv.height = vid.videoHeight; }
      const aspect = vid.videoWidth / vid.videoHeight;
      const pick = pickAthlete(lm.detectForVideo(vid, nextTs()).landmarks || [], track, performance.now() / 1000, aspect);
      track = pick.track;
      onFrame(pick.lms, aspect, false, pick.ignored);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

const stageHtml = (ph) => `<div class="stage" id="stage"><video id="vid" playsinline muted></video><canvas id="cv"></canvas>
  <div class="placeholder" id="ph">${esc(ph)}</div></div>`;

// Host: side camera live + the partner's skeleton; checks the set-up until it holds for a moment.
function renderCalib() {
  app.innerHTML = `
    <div class="row"><button class="ghost" id="leave">← ${esc(t('backHome'))}</button><span class="spacer"></span>
      <span class="pill">${esc(t('duoWith', { n: link.demo ? t('duoDemoPartner') : link.name }))}</span></div>
    <h1>${esc(t('calibTitle'))}</h1>
    <p class="muted">${esc(t('calibHow'))}</p>
    ${stageHtml(t(link.demo ? 'startingDemo' : 'startingCamera'))}
    <ul class="calib" id="checks">${checkList(link.calib)}</ul>
    <div class="banner pass hidden" id="done">${esc(t('calibDone'))}</div>
    <div class="row wrap">
      <button class="primary" id="train" ${link.calib?.ok ? '' : 'disabled'}>${esc(t('duoTrain'))}</button>
      <button id="lessons" ${link.calib?.ok ? '' : 'disabled'}>${esc(t('duoLessons'))}</button>
      <button class="ghost" id="skip">${esc(t('calibSkip'))}</button>
    </div>
    <button class="ghost" id="disc">${esc(t('duoDisconnect'))}</button>`;
  cam = { stopped: false };
  const vid = $('#vid'), cv = $('#cv'), ctx = cv.getContext('2d');
  let front = null, okSince = null;
  const enable = (on) => { $('#train').disabled = !on; $('#lessons').disabled = !on; };
  if (link.calib?.ok) { $('#done').classList.remove('hidden'); }
  cam.unsub = onLink((m) => {
    if (m.type === 'f') front = { lms: unpackLms(m.l), aspect: m.a, at: performance.now() };
    else if (m.type === 'change' && link.state !== 'connected') render();
  });
  const demoFrame = link.demo ? (time) => { const d = demoCalib(time); front = { lms: d.front, aspect: DEMO_ASPECT, at: performance.now() }; return d.side; } : null;
  startCamLoop(vid, cv, (lms, aspect, isDemo, ignored = []) => {
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (isDemo) drawDemoScene(ctx, cv.width, cv.height, 'full');
    if (front && performance.now() - front.at > 1000) front = null; // partner silent: no picture
    const c = calibrate(lms ? { lms, aspect } : null, front);
    ignored.forEach((o) => drawGhost(ctx, o, cv.width, cv.height));
    if (lms) drawPose(ctx, lms, cv.width, cv.height, c.ok);
    drawInset(ctx, front?.lms, front?.aspect || 9 / 16, t('duoFrontLabel'));
    // Needs to hold for 1.5 s, then stays calibrated.
    if (c.ok) okSince ??= performance.now(); else okSince = null;
    const done = link.calib?.ok || (okSince && performance.now() - okSince > 1500);
    link.calib = done ? { ...c, ok: true } : c;
    $('#checks').innerHTML = checkList(done ? { ...c, checks: Object.fromEntries(CHECKS.map((k) => [k, true])) } : c);
    if (done) { $('#done').classList.remove('hidden'); enable(true); }
    send({ type: 'calib', ok: !!done, checks: c.checks, angle: c.angle, swapped: c.swapped });
  }, demoFrame);
  $('#train').onclick = () => go('record', { i: -1, source: link.demo ? 'demo' : 'camera' });
  $('#lessons').onclick = () => go('home');
  $('#skip').onclick = () => { link.calib = { ok: true, skipped: true }; go('home'); };
  $('#leave').onclick = () => go('home');
  $('#disc').onclick = () => { stopLink(); go('home'); };
}

// Partner: front camera. Runs the pose model, sends the athlete's skeleton ~30×/s, shows what the host reports.
function renderPartner() {
  app.innerHTML = `
    <div class="row"><span class="pill">${esc(t('duoWith', { n: link.name }))}</span></div>
    <h1>${esc(t('duoFrontTitle'))}</h1>
    <p class="muted">${esc(t('duoFrontHow'))}</p>
    ${stageHtml(t('startingCamera'))}
    <div class="card"><b id="pstat">${esc(t('duoSending'))}</b><ul class="calib small" id="checks"></ul></div>
    <button class="ghost" id="disc">${esc(t('duoDisconnect'))}</button>`;
  cam = { stopped: false };
  const vid = $('#vid'), cv = $('#cv'), ctx = cv.getContext('2d');
  cam.unsub = onLink((m) => {
    if (m.type === 'calib') $('#checks').innerHTML = m.ok ? `<li class="ok">✓ ${esc(t('calibDone'))}</li>` : checkList(m);
    else if (m.type === 'rec') $('#pstat').textContent = t(m.on ? 'duoRecOn' : 'duoSending');
    else if (m.type === 'change' && link.state !== 'connected') render();
  });
  startCamLoop(vid, cv, (lms, aspect, _demo, ignored = []) => {
    ctx.clearRect(0, 0, cv.width, cv.height);
    ignored.forEach((o) => drawGhost(ctx, o, cv.width, cv.height));
    if (lms) { drawPose(ctx, lms, cv.width, cv.height, true); send({ type: 'f', t: performance.now(), l: packLms(lms), a: aspect }, false); }
  });
  $('#disc').onclick = () => { stopLink(); go('home'); };
}

export { duoActive, toHostMs };
