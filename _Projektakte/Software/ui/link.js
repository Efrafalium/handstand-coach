// Two-camera link: the native phone-to-phone connection (iOS app), or a simulated partner in the browser demo.
// Host = the device that analyses (side view). Partner = the front camera; it runs its own pose model
// and only sends skeleton points. Clocks differ per device, so the host measures the offset (ping/pong).

export const link = {
  role: null,         // 'host' | 'partner' | null
  state: 'off',       // off | searching | connecting | connected | disconnected
  peers: [],          // partner side: hosts nearby [{id, name}]
  name: '',           // the other device
  demo: false,
  offset: 0,          // partner clock − host clock, in ms
  rtt: null,
  calib: null,        // last calibration result (host)
  error: '',
};
const listeners = new Set();
export const onLink = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = (m) => listeners.forEach((fn) => { try { fn(m); } catch (e) { console.error(e); } });

const bridge = () => window.webkit?.messageHandlers?.peer;
export const hasNative = () => !!bridge();
const post = (o) => bridge()?.postMessage(o);

export function send(msg, reliable = true) {
  if (link.state !== 'connected' || link.demo) return;
  post({ cmd: 'send', data: JSON.stringify(msg), reliable });
}

export function startHost() { Object.assign(link, { role: 'host', state: 'searching', demo: false, peers: [], name: '', error: '', calib: null }); post({ cmd: 'host' }); emit({ type: 'change' }); }
export function startPartner() { Object.assign(link, { role: 'partner', state: 'searching', demo: false, peers: [], name: '', error: '' }); post({ cmd: 'join' }); emit({ type: 'change' }); }
export function connectTo(id) { link.state = 'connecting'; post({ cmd: 'connect', id }); emit({ type: 'change' }); }
export function startDemo() { Object.assign(link, { role: 'host', state: 'connected', demo: true, name: 'Demo', offset: 0, rtt: 0, calib: null }); emit({ type: 'change' }); }
export function stopLink() {
  if (!link.demo) post({ cmd: 'stop' });
  Object.assign(link, { role: null, state: 'off', demo: false, peers: [], name: '', calib: null });
  emit({ type: 'change' });
}
export const duoActive = () => link.role === 'host' && link.state === 'connected';

// Host → partner clock: keep the ping with the shortest round trip (least disturbed by Wi-Fi delays).
let best = null;
function syncClock() {
  best = null;
  for (let n = 0; n < 12; n++) setTimeout(() => send({ type: 'ping', a: performance.now() }), n * 150);
}
export const toHostMs = (partnerMs) => partnerMs - link.offset;

window.__peerEvent = (e) => {
  if (e.type === 'found') { if (!link.peers.some((p) => p.id === e.id)) link.peers.push({ id: e.id, name: e.name }); }
  else if (e.type === 'lost') link.peers = link.peers.filter((p) => p.id !== e.id);
  else if (e.type === 'error') link.error = e.message;
  else if (e.type === 'state') {
    link.state = e.state; link.name = e.name || link.name;
    if (e.state === 'connected' && link.role === 'host') syncClock();
  } else if (e.type === 'msg') {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.type === 'ping') return send({ type: 'pong', a: m.a, b: performance.now() });
    if (m.type === 'pong') {
      const c = performance.now(), rtt = c - m.a;
      if (!best || rtt < best.rtt) { best = { rtt, offset: m.b - (m.a + c) / 2 }; link.offset = best.offset; link.rtt = Math.round(rtt); }
      return emit({ type: 'change' });
    }
    return emit(m);
  }
  emit({ type: 'change' });
};
