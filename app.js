// Entry point: wires the screens together and starts the app. Each part lives in ui/*.js.
import { LANGS, detectLang } from './i18n/index.js';
import { S, leaveHooks, loadEnglish, render, screens, setLang } from './ui/core.js';
import { renderHome, renderLesson } from './ui/home.js';
import { renderOnboard } from './ui/onboard.js';
import { renderProgress } from './ui/progress.js';
import { renderRecord, stopCamera } from './ui/record.js';
import { renderResult } from './ui/result.js';
import { renderSettings } from './ui/settings.js';
import { renderPlan, renderRun } from './ui/training.js';

/* ---------- start ---------- */
Object.assign(screens, { onboard: renderOnboard, plan: renderPlan, run: renderRun, home: renderHome, lesson: renderLesson,
  record: renderRecord, result: renderResult, progress: renderProgress, settings: renderSettings });
leaveHooks.push((from, to) => { if (from === 'record' && to !== 'record') stopCamera(); });
await loadEnglish();
await setLang(S.settings.lang && LANGS[S.settings.lang] ? S.settings.lang : detectLang());
render();
