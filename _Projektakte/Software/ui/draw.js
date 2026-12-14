// Skeleton, head, fault markings, snapshot composing
import { $, FB } from './core.js';
import { ring } from './result.js';

/* ---------- drawing ---------- */
export const BONES = [[11, 13], [13, 15], [12, 14], [14, 16], [11, 12], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
export function drawPose(ctx, lms, w, h, inPos) {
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
// Other people in the picture (ignored by the analysis): thin grey skeleton.
export function drawGhost(ctx, lms, w, h) {
  ctx.save();
  ctx.lineWidth = Math.max(2, w / 300); ctx.strokeStyle = 'rgba(210,210,210,.6)'; ctx.setLineDash([8, 6]);
  for (const [a, b] of BONES) {
    if ((lms[a].visibility ?? 1) < 0.3 || (lms[b].visibility ?? 1) < 0.3) continue;
    ctx.beginPath(); ctx.moveTo(lms[a].x * w, lms[a].y * h); ctx.lineTo(lms[b].x * w, lms[b].y * h); ctx.stroke();
  }
  if ((lms[0].visibility ?? 1) >= 0.3) { ctx.beginPath(); ctx.arc(lms[0].x * w, lms[0].y * h, w / 60, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
}
// Head: a circle around the visible face points (nose, eyes, ears), joined to the shoulders by a neck.
export function drawHead(ctx, lms, w, h) {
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
export const FAULT_RED = '#ff3b30';
export function drawFault(g, key, m, w, h, map) {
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
export const WORST = {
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
export const FAULT_LESSON = { compression: 'press', lean: 'press', pressArms: 'press', control: 'press', elbow: 'wall', knee: 'wall', shoulder: 'warmup', line: 'hollow', stack: 'wall', vertical: 'wall', sway: 'heelpull', pikeHip: 'pike' };
export const loadImg = (url) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
// Crop to the body (people filmed from 3–4 m are small), then draw skeleton and fault mark on top.
export async function composeSnap(snap, key) {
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

export function drawLine(ctx, m, w, h, aspect) {
  // dashed reference: vertical line up from the hands
  if (!m) return;
  const { w: wr, a } = m.points;
  ctx.save(); ctx.setLineDash([8, 8]); ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo((wr.x / aspect) * w, wr.y * h); ctx.lineTo((wr.x / aspect) * w, a.y * h - 20); ctx.stroke();
  ctx.restore();
}
