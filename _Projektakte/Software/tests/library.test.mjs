import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { CATALOG } from '../catalog.js';
import { AREAS, entryForLesson, groupByArea } from '../library.js';
import { LESSONS } from '../lessons.js';
import { EXERCISES } from '../plan.js';

test('catalogue has the 105 OpenHandstand entries, unique ids', () => {
  assert.equal(CATALOG.length, 105);
  assert.equal(new Set(CATALOG.map((e) => e.id)).size, 105);
});
test('every entry has a valid area, a name and an existing sketch', () => {
  for (const e of CATALOG) {
    assert.ok(AREAS.includes(e.area), `${e.id} area ${e.area}`);
    assert.ok(e.name.en && e.name.de, `${e.id} name`);
    assert.ok(existsSync(new URL(`../sketches/${e.id}.svg`, import.meta.url)), `${e.id} sketch`);
  }
});
test('area order is fixed and every entry lands in exactly one group', () => {
  assert.deepEqual(AREAS, ['balance', 'endurance', 'entrances', 'figures', 'line', 'press', 'warmup']);
  const groups = groupByArea();
  const order = groups.map((g) => AREAS.indexOf(g.area));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  const ids = groups.flatMap((g) => g.items.map((e) => e.id));
  assert.equal(ids.length, 105);
  assert.equal(new Set(ids).size, 105);
});
test('links to lessons and exercises resolve', () => {
  for (const e of CATALOG) {
    if (e.lesson) assert.ok(LESSONS.some((l) => l.id === e.lesson), `${e.id} lesson`);
    if (e.exercise) assert.ok(EXERCISES[e.exercise], `${e.id} exercise`);
  }
  assert.ok(entryForLesson('wall'));
});
