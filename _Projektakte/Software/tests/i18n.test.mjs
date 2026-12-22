import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LANGS } from '../i18n/index.js';
import { LESSONS } from '../lessons.js';
import { EXERCISES } from '../plan.js';

const en = (await import('../i18n/en.js')).default;
const vars = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join(',');

for (const code of Object.keys(LANGS).filter((c) => c !== 'en')) {
  test(`${code}: complete and consistent with English`, async () => {
    const T = (await import(`../i18n/${code}.js`)).default;
    assert.ok(T.speech, 'speech language');
    for (const [k, v] of Object.entries(en.ui)) {
      assert.ok(T.ui[k], `ui.${k} missing`);
      assert.equal(vars(T.ui[k]), vars(v), `ui.${k} placeholders differ`);
    }
    for (const lv of Object.keys(en.levels)) assert.ok(T.levels[lv], `level ${lv}`);
    for (const [k, q] of Object.entries(en.questions)) {
      assert.ok(T.questions[k]?.q, `question ${k}`);
      for (const o of Object.keys(q.opts)) assert.ok(T.questions[k].opts[o], `question ${k} option ${o}`);
    }
    for (const id of Object.keys(EXERCISES)) {
      assert.ok(T.exercises?.[id]?.name && T.exercises[id].how, `exercise ${id}`);
    }
    for (const [k, f] of Object.entries(en.feedback)) {
      for (const field of Object.keys(f)) assert.ok(T.feedback[k]?.[field], `feedback ${k}.${field}`);
    }
    for (const l of LESSONS) {
      const tl = T.lessons[l.id];
      if (!tl && code !== 'de') continue; // other languages may fall back to the English text in lessons.js
      assert.ok(tl, `lesson ${l.id}`);
      for (const field of ['title', 'goal', 'drill']) assert.ok(tl[field], `lesson ${l.id}.${field}`);
      assert.equal(tl.steps.length, l.steps.length, `lesson ${l.id} steps count`);
      assert.equal(tl.cues.length, l.cues.length, `lesson ${l.id} cues count`);
      for (const field of ['testText', 'camera', 'safety', 'selfCheck']) {
        if (l[field]) assert.ok(tl[field], `lesson ${l.id}.${field}`);
      }
    }
  });
}
