// Camera / video recording, live analysis, voice + beeps
import { pickAthlete } from '../tracking.js';
import { createCoach } from '../coach.js';
import { classifyShape } from '../shapes.js';
import { shapeName } from '../i18n/coach.js';
import { analyseFront, frontMetrics, unpackLms } from '../front.js';
import { ENTRY_T, THRESHOLDS, analyseAttempt, frameMetrics, passesLesson } from '../analysis.js';
import { $, L, MAX_REC_SEC, MAX_SESSION_SEC, S, T, app, backTo, esc, go, lessonAt, render, route, save, t } from './core.js';
import { DEMO_ASPECT, DEMO_FULL_LEN, DEMO_PIKE_LEN, demoFront, demoLandmarks, demoPasserby, drawDemoScene } from './demo.js';
import { drawInset } from './duo.js';
import { duoActive, link, onLink, send, toHostMs } from './link.js';
import { WORST, composeSnap, drawGhost, drawLine, drawPose } from './draw.js';
import { markPassed } from './home.js';
import { getLandmarker, nextTs } from './pose.js';
import { ring } from './result.js';
import { canRecordVideo, startRecorder, stopRecorder, videoStore } from './video.js';

/* ---------- recording / analysing ---------- */
export let rec = null; // active session state
export function stopCamera() {
  if (!rec) return;
  rec.stopped = true;
  rec.unsub?.();
  try { rec.recorder?.state !== 'inactive' && rec.recorder?.stop(); } catch {}
  rec.stream?.getTracks().forEach((tr) => tr.stop());
  if (rec.objectUrl) URL.revokeObjectURL(rec.objectUrl);
  window.speechSynthesis?.cancel();
  rec = null;
}

export let audioCtx = null;
export function beep(freq = 880, dur = 0.12) {
  try {
    audioCtx = audioCtx || new AudioContext();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = freq; g.gain.value = 0.15;
    o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + dur);
  } catch {}
}
export function say(text) {
  if (!S.settings.voice || !('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = T.speech || 'en-US';
  const v = speechSynthesis.getVoices().find((x) => x.lang?.toLowerCase().startsWith(u.lang.slice(0, 2).toLowerCase()));
  if (v) u.voice = v;
  u.rate = 1.1; speechSynthesis.speak(u);
}

export async function renderRecord() {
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
      <div id="shape" style="position:absolute;left:8px;bottom:8px;padding:2px 10px;border-radius:12px;background:rgba(0,0,0,.55);color:#fff;font-size:.9rem;display:none"></div>
      <div class="count hidden" id="count"></div>
    </div>
    ${duoActive() ? `<p class="small"><span class="pill">${esc(t('duoActiveNote', { n: link.demo ? t('duoDemoPartner') : link.name }))}</span></p>` : ''}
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
  const coachLang = document.documentElement.lang || S.settings.lang || 'en';
  const coach = createCoach({ lesson: l, lang: coachLang });
  let runStart = null, lastIn = -1, holdNow = 0, lastSpoken = 0, t0 = 0, lastSnapT = -1;

  // Two-camera mode: the partner's front-view skeletons, put on this device's recording clock.
  const duo = duoActive();
  if (duo) {
    session.front = []; session.lastFront = null;
    session.unsub = onLink((m) => {
      if (m.type !== 'f') return;
      const lms = unpackLms(m.l);
      session.lastFront = { lms, aspect: m.a };
      if (session.recording && !isDemo) session.front.push({ t: (toHostMs(m.t) - t0) / 1000, f: frontMetrics(lms, m.a) });
    });
  }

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
    const poses = override ? [...(session.demoExtra?.(time) || []), override] : lm.detectForVideo(vid, nextTs()).landmarks || [];
    const pick = pickAthlete(poses, session.track, time, VW() / VH());
    session.track = pick.track;
    const lms = pick.lms;
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (isDemo) drawDemoScene(ctx, cv.width, cv.height, mode);
    const aspect = VW() / VH();
    const m = lms ? frameMetrics(lms, aspect) : null;
    const ok = inPos(m);
    for (const other of pick.ignored) drawGhost(ctx, other, cv.width, cv.height);
    if (lms) { drawPose(ctx, lms, cv.width, cv.height, ok); if (ok) drawLine(ctx, m, cv.width, cv.height, aspect); }
    if (duo) {
      if (isDemo) {
        const fl = demoFront(time, mode);
        session.lastFront = { lms: fl, aspect: DEMO_ASPECT };
        if (session.recording) session.front.push({ t: time, f: frontMetrics(fl, DEMO_ASPECT) });
      }
      drawInset(ctx, session.lastFront?.lms, session.lastFront?.aspect || 9 / 16, t('duoFrontLabel'));
    }
    if (session.recorder) { // session video: camera frame + skeleton overlay
      const rc = session.recCanvas, rctx = rc.getContext('2d');
      if (rc.width !== cv.width) { rc.width = cv.width; rc.height = cv.height; }
      if (!isDemo) rctx.drawImage(vid, 0, 0, rc.width, rc.height); rctx.drawImage(cv, 0, 0);
    }

    const dot = $('#dot'), stat = $('#stat');
    if (!dot) return;
    const shape = lms && m ? classifyShape(lms, aspect).shape : null;
    const shapeEl = $('#shape');
    if (shapeEl) { shapeEl.style.display = ok && shape ? '' : 'none'; if (ok && shape) shapeEl.textContent = shapeName(coachLang, shape); }
    if (session.recording) {
      session.frames.push({ t: time, m, shape });
      if (!isFile) { const cue = coach.onFrame(time, m, shape); if (cue) say(cue.text); }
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
    if (duo) send({ type: 'rec', on: false });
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
      front: duo ? analyseFront(session.front, best) || { none: true } : undefined,
    };
    if (videoBlob && videoBlob.size) {
      try { await videoStore.put(attempt.id, videoBlob); attempt.video = videoBlob.type || 'video/webm'; } catch {}
    }
    S.attempts.push(attempt);
    if (passed) markPassed(route.i);
    save();
    if (!isFile) say(coach.onAttemptEnd(result).text);
    else if (passed) say(t('voicePassed'));
    go('result', { i: route.i, attemptId: attempt.id });
  }

  if (isDemo) {
    $('#ph').remove();
    $('#hint').textContent = t('demoHint');
    session.demoExtra = (time) => demoPasserby(time, mode);
    processFrame(0, demoLandmarks(0, mode)); // first frame as a preview
    session.recording = false;
    await new Promise((res) => { $('#go').onclick = res; });
    if (session.stopped) return;
    $('#go').classList.add('hidden');
    session.frames = []; session.snaps = []; coach.reset(); if (duo) session.front = [];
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
    t0 = performance.now(); session.frames = []; session.snaps = []; coach.reset(); session.recording = true;
    if (duo) { session.front = []; send({ type: 'rec', on: true }); }
    if ($('#recVideo')?.checked) startRecorder(session);
    $('#recVideo')?.closest('label')?.classList.add('hidden');
    $('#stop').classList.remove('hidden');
    $('#stop').onclick = finish;
  };
}
