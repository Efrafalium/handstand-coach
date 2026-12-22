// Spoken coach + shape names. Only de and en; every other language falls back to en.
const de = {
  shapes: { straight: 'gestreckt', tuck: 'Päckchen', diamond: 'Diamant', straddle: 'Grätsche', stag: 'Stag', pike: 'Winkel' },
  slower: 'Langsamer, ruhiger',
  hold: '{shape} – halten',
  to: {
    straight: 'Beine zusammen und strecken', tuck: 'Knie anziehen', diamond: 'Knie auseinander, Füße zusammen',
    straddle: 'Beine auseinander', stag: 'Ein Bein beugen', pike: 'Hüfte beugen',
  },
  line: {
    elbow: 'Arme strecken', shoulder: 'Schultern öffnen', knee: 'Knie strecken', stack: 'Schultern über die Hände',
    vertical: 'Körper senkrecht stapeln', archy: 'Rippen rein, Hohlkreuz weg', piked: 'Hüfte nach oben öffnen',
    sway: 'Mit den Fingern steuern', pikeHip: 'Hüfte auf 90 Grad',
  },
  good: 'Gut! Noch eine Runde',
  fixAgain: '{fix}. Noch eine Runde',
  rest: 'Pause, dann ruhiger',
  shapeMissed: '{fix}. Noch eine Runde',
};
const en = {
  shapes: { straight: 'straight', tuck: 'tuck', diamond: 'diamond', straddle: 'straddle', stag: 'stag', pike: 'pike' },
  slower: 'Slower, calmer',
  hold: '{shape} – hold it',
  to: {
    straight: 'Legs together and straight', tuck: 'Pull your knees in', diamond: 'Knees apart, feet together',
    straddle: 'Open your legs', stag: 'Bend one leg', pike: 'Fold at the hips',
  },
  line: {
    elbow: 'Lock your arms', shoulder: 'Open your shoulders', knee: 'Straighten your knees', stack: 'Shoulders over hands',
    vertical: 'Stack your body vertically', archy: 'Ribs in, no banana back', piked: 'Open your hips up',
    sway: 'Steer with your fingers', pikeHip: 'Hips to 90 degrees',
  },
  good: 'Good! One more round',
  fixAgain: '{fix}. One more round',
  rest: 'Take a break, then calmer',
  shapeMissed: '{fix}. One more round',
};
const ALL = { de, en };
export const coachStrings = (lang) => ALL[lang] || en;
export const shapeName = (lang, shape) => (coachStrings(lang).shapes[shape] ?? en.shapes[shape] ?? '');
export const fillText = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
export default ALL;
