// Session video: MediaRecorder + IndexedDB store
import { S } from './core.js';

/* ---------- session video: MediaRecorder + IndexedDB ---------- */
export const VIDEO_TYPES = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
export const pickVideoType = () => VIDEO_TYPES.find((ty) => window.MediaRecorder?.isTypeSupported?.(ty)) || '';
export const canRecordVideo = () => !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream);
export function startRecorder(session) {
  if (!canRecordVideo()) return;
  try {
    session.recCanvas = document.createElement('canvas');
    session.recCanvas.width = session.recCanvas.height = 2;
    const stream = session.recCanvas.captureStream(30);
    const type = pickVideoType();
    session.recorder = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 2_500_000 } : undefined);
    session.chunks = [];
    session.recorder.ondataavailable = (e) => { if (e.data?.size) session.chunks.push(e.data); };
    session.recorder.start(1000);
  } catch { session.recorder = null; }
}
export function stopRecorder(session) {
  const r = session.recorder;
  if (!r || r.state === 'inactive') return Promise.resolve(null);
  return new Promise((res) => {
    r.onstop = () => res(new Blob(session.chunks, { type: r.mimeType || 'video/webm' }));
    try { r.stop(); } catch { res(null); }
  });
}
export const videoStore = (() => {
  const MAX_VIDEOS = 10;
  const open = () => new Promise((res, rej) => {
    const q = indexedDB.open('handstand-coach-videos', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('videos');
    q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
  });
  const tx = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const tr = db.transaction('videos', mode), st = tr.objectStore('videos');
      const out = fn(st);
      tr.oncomplete = () => res(out?.result ?? out); tr.onerror = () => rej(tr.error);
    });
  };
  return {
    get: (id) => tx('readonly', (st) => st.get(id)),
    del: (id) => tx('readwrite', (st) => st.delete(id)),
    async put(id, blob) {
      await tx('readwrite', (st) => st.put(blob, id));
      const keys = (await tx('readonly', (st) => st.getAllKeys())).sort((a, b) => a - b);
      for (const k of keys.slice(0, Math.max(0, keys.length - MAX_VIDEOS))) {
        await this.del(k);
        const old = S.attempts.find((x) => x.id === k); if (old) delete old.video;
      }
    },
  };
})();
