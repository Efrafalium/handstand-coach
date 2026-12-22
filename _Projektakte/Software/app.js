// Entry point: wires the screens together and starts the app. Each part lives in ui/*.js.
import { LANGS, detectLang } from './i18n/index.js';
import { S, go, leaveHooks, loadEnglish, render, screens, setLang } from './ui/core.js';
import { lessonFromQuery } from './deeplink.js';
import { LESSONS } from './lessons.js';
import { renderDuo, stopDuoCam } from './ui/duo.js';
import { renderHome, renderLesson } from './ui/home.js';
import { renderOnboard } from './ui/onboard.js';
import { renderProgress } from './ui/progress.js';
import { renderRecord, stopCamera } from './ui/record.js';
import { renderResult } from './ui/result.js';
import { renderSettings } from './ui/settings.js';
import { renderEntry, renderLibrary } from './ui/library.js';
import { renderPlan, renderRun } from './ui/training.js';

/* ---------- start ---------- */
Object.assign(screens, { onboard: renderOnboard, plan: renderPlan, run: renderRun, home: renderHome, lesson: renderLesson,
  duo: renderDuo, record: renderRecord, result: renderResult, progress: renderProgress, settings: renderSettings,
  library: renderLibrary, entry: renderEntry });
leaveHooks.push((from, to) => {
  if (from === 'record' && to !== 'record') stopCamera();
  if (from === 'duo') stopDuoCam();
});
await loadEnglish();
await setLang(S.settings.lang && LANGS[S.settings.lang] ? S.settings.lang : detectLang());
render();
// Deep link ?lesson=<id>: open that lesson (same screen as tapping its card), then drop the parameter.
const deepLesson = lessonFromQuery(location.search);
if (new URLSearchParams(location.search).has('lesson')) {
  const u = new URL(location.href);
  u.searchParams.delete('lesson');
  history.replaceState(history.state, '', u.pathname + u.search + u.hash);
}
if (deepLesson) go('lesson', { i: LESSONS.findIndex((l) => l.id === deepLesson) });
