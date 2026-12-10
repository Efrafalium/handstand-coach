// Demo athlete (simulated landmarks, no camera): poses in ../demo-poses.js, the backdrop here
import { t } from './core.js';
import { DEMO_ASPECT } from '../demo-poses.js';
export * from '../demo-poses.js';

export function drawDemoScene(c, w, h, mode) {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#2a2420'); g.addColorStop(1, '#14110f');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = '#3a322b'; c.fillRect(0, h * 0.935, w, h * 0.065);
  if (mode === 'pike') { c.fillStyle = '#5a4a3c'; c.fillRect(w * (0.5 + 0.28 / DEMO_ASPECT), h * 0.47, w * 0.14, h * 0.465); }
  c.fillStyle = 'rgba(255,255,255,.45)'; c.font = `${Math.round(h / 28)}px system-ui, sans-serif`;
  c.fillText(t('demoCanvas'), w * 0.03, h * 0.9);
}
