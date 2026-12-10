// Language registry. Each language file is loaded on demand.
export const LANGS = {
  en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español', pt: 'Português',
  ja: '日本語', zh: '中文（简体）', uk: 'Українська',
};
const cache = {};
export async function loadLang(code) {
  if (!LANGS[code]) code = 'en';
  if (!cache[code]) cache[code] = (await import(`./${code}.js`)).default;
  return cache[code];
}
export function detectLang() {
  for (const l of navigator.languages || [navigator.language || 'en']) {
    const c = String(l).slice(0, 2).toLowerCase();
    if (LANGS[c]) return c;
  }
  return 'en';
}
