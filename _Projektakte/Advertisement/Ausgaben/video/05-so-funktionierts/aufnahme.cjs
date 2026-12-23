// Aufnahme für Video 05 „So funktioniert's“: bedient die echte App im Demo-Modus und speichert
// Einzelbilder + Zeitmarken. Danach: Einzelbilder → aufnahme.mp4 (siehe Werkzeug video/LIESMICH.md).
// Start: App lokal ausliefern (cd _Projektakte/Software && python3 -m http.server 8765), dann
//        node aufnahme.cjs <ausgabe-ordner> [url]
const { chromium } = require('playwright');
const fs0 = require('fs');
(async () => {
  const out = process.argv[2];
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  fs0.mkdirSync(out + '/frames', { recursive: true });
  const cdp = await ctx.newCDPSession(p); const fs = require('fs'); const frames = []; let n = 0;
  cdp.on('Page.screencastFrame', async (f) => { const file = `frames/${String(n++).padStart(5, '0')}.jpg`; fs.writeFileSync(out + '/' + file, Buffer.from(f.data, 'base64')); frames.push({ file, t: f.metadata.timestamp }); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1 });
  const t0 = Date.now(); const box = async (sel) => { const r = await p.$eval(sel, (e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }).catch(() => null); return r; }; const marks = []; const mark = (n) => { marks.push({ name: n, t: (Date.now() - t0) / 1000 }); console.log(n, marks.at(-1).t); };
  await p.addInitScript(() => { if (!sessionStorage.getItem('init')) { sessionStorage.setItem('init', '1'); localStorage.setItem('handstand-coach.v1', JSON.stringify({ onboarded: true, settings: { lang: 'de', voice: false, model: 'lite' } })); }
    document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.zoom = '2.5'; }); });
  await p.goto(process.argv[3] || 'http://localhost:8765/');
  await p.waitForTimeout(800);
  await p.click('[data-go=home]'); await p.waitForTimeout(500);
  mark('lektionen'); await p.waitForTimeout(2500);
  // Achtung: beim Scrollen erscheint die Karte „Zwei-Kamera-Modus“ (nicht getestet) – das Drehbuch nimmt nur 1,5–3,7 s
  await p.mouse.wheel(0, 300); await p.waitForTimeout(1200); await p.mouse.wheel(0, -300); await p.waitForTimeout(600);
  await p.click('#demoHome'); await p.waitForTimeout(2000);
  marks.push({ name: 'demo-flaeche', box: await box('canvas') });
  mark('demo-start'); await p.click('#go');
  try { await p.waitForSelector('#again', { timeout: 25000 }); }
  catch { mark('stopp'); await p.click('#stop'); await p.waitForSelector('#again', { timeout: 30000 }); }
  mark('ergebnis'); await p.waitForTimeout(2500);
  for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, 350); await p.waitForTimeout(1300); }
  mark('ergebnis-ende');
  await p.click('[data-go=home]'); await p.waitForTimeout(700);
  await p.click('#libBtn'); await p.waitForTimeout(600); mark('katalog');
  for (let i = 0; i < 3; i++) { await p.mouse.wheel(0, 400); await p.waitForTimeout(1000); }
  mark('katalog-ende');
  await p.waitForTimeout(300); await cdp.send('Page.stopScreencast');
  const start = t0 / 1000; frames.forEach((f) => { f.t = +(f.t - start).toFixed(3); });
  fs.writeFileSync(out + '/marks.json', JSON.stringify({ viewport: { w: 1080, h: 1920 }, zoom: 2.5, marks, frames }, null, 1));
  await p.close(); await ctx.close();
  await b.close();
})();
