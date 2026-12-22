// Pure helpers for the exercise library (no DOM): area order, grouping, links to lessons/exercises.
import { CATALOG } from './catalog.js';

export const AREAS = ['balance', 'endurance', 'entrances', 'figures', 'line', 'press', 'warmup'];
export const sketchUrl = (e) => `./sketches/${e.id}.svg`;
export const pick = (obj, lang) => obj?.[lang] ?? obj?.en;
export function groupByArea(list = CATALOG) {
  return AREAS.map((area) => ({ area, items: list.filter((e) => e.area === area) })).filter((g) => g.items.length);
}
export const entryForLesson = (id) => CATALOG.find((e) => e.lesson === id);
export const entryForExercise = (id) => CATALOG.find((e) => e.exercise === id);
