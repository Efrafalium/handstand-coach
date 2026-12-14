// MediaPipe pose model loader
import { $, MODEL, S, t } from './core.js';

/* ---------- pose model ---------- */
export let landmarker = null, landmarkerKind = null, visionMod = null;
export let lastTs = 0;
export const nextTs = () => (lastTs = Math.max(lastTs + 1, performance.now()));
export async function getLandmarker() {
  const kind = S.settings.model;
  if (landmarker && landmarkerKind === kind) return landmarker;
  $('#modelState').textContent = t('modelLoading');
  visionMod = visionMod || await import('../vision_bundle.mjs'); // self-hosted (MediaPipe Tasks Vision 0.10.21)
  const { FilesetResolver, PoseLandmarker } = visionMod;
  const fileset = await FilesetResolver.forVisionTasks(new URL('./wasm', location.href).href); // self-hosted runtime
  const opts = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL[kind], delegate },
    runningMode: 'VIDEO', numPoses: 3, // several people may be in the picture; tracking.js keeps the athlete
    minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
  try { landmarker = await PoseLandmarker.createFromOptions(fileset, opts('GPU')); }
  catch { landmarker = await PoseLandmarker.createFromOptions(fileset, opts('CPU')); }
  landmarkerKind = kind;
  $('#modelState').textContent = '';
  return landmarker;
}
