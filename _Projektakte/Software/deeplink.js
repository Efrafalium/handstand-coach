// Deep link: ?lesson=<coach id or Akro-Katalog id> → coach lesson id (or null).
import { LESSONS } from './lessons.js';

const CATALOG = {
  'hs.wrist-shoulder-prep': 'warmup', 'hs.hollow-body': 'hollow', 'hs.pike-hold-box': 'pike',
  'hs.chest-to-wall-handstand': 'wall', 'hs.kick-up': 'kickup', 'hs.heel-pull': 'heelpull',
  'hs.freestanding-10s': 'free10', 'hs.freestanding-30s': 'free30', 'hs.press': 'press',
};

export function lessonFromQuery(search) {
  const raw = new URLSearchParams(search || '').get('lesson');
  if (!raw) return null;
  const id = Object.hasOwn(CATALOG, raw) ? CATALOG[raw] : raw;
  return LESSONS.some((l) => l.id === id) ? id : null;
}
