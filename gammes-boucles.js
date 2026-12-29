// Parties mélodiques des boucles 5, 6, 8 et 9, recalculées dans la gamme choisie (tonique et mode).
// Les fichiers 05, 06 et 08 ne contiennent que la batterie ; le 09 n'est plus utilisé que pour sa durée.
const LEVELS = [0.861, 0.8797, 0.9295, 1.5573, 0.6342, 0.6626, 0.421, 0.794, 1.2301, 0.71];   // niveau de chaque boucle, donné par boucles.py
const MINOR = [0, 2, 3, 5, 7, 8, 10], MAJOR = [0, 2, 4, 5, 7, 9, 11];
const bassLine = roots => roots.flatMap((r, bar) => [[2, 0], [6, 0], [10, 12], [14, 7]].map(([s, up]) => [bar * 16 + s, [r + up], 1.8, 0.7, 500, 0.7]));
const stabLine = (chords, bars) => Array.from({ length: bars }, (_, bar) => [3, 11].map(s => [bar * 16 + s, chords[bar % chords.length], 2.5, 0.45, 2200, 0.8])).flat();
// par boucle (numéro à partir de 0) : tonique d'origine (mineure), niveau, notes [double croche, hauteurs, durée, gain, coupure, volume]
const TONAL = {
  4: { tonic: 9, level: LEVELS[4], notes: [...bassLine([33, 33, 36, 31, 33, 33, 36, 31]), ...stabLine([[57, 60, 64], [57, 60, 64], [60, 64, 67], [55, 59, 62]], 8)] },
  5: { tonic: 4, level: LEVELS[5], notes: [...bassLine([40, 38, 40, 38]), ...stabLine([[64, 67, 71], [62, 66, 69]], 4)] },
  7: { tonic: 4, level: LEVELS[7], notes: [3, 6, 9, 14, 19, 22, 25, 30].map(s => [s, [28], 1.2, 0.8, 500, 0.7]) },
  8: { tonic: 4, level: LEVELS[8], pad: [[40, 0.5], [52, 0.35], [59, 0.25], [64, 0.2], [67, 0.15], [71, 0.1]] },
};
// gamme à sept notes suivie par les accords : les pentatoniques et le blues prennent le majeur ou le mineur correspondant
function steps7() {
  const [name, steps] = MODES[scale.mode];
  if (!steps) return null;
  if (steps.length === 7) return steps;
  return name === 'Pentatonique majeure' ? MAJOR : MINOR;
}
// une note de la gamme mineure d'origine → même degré dans la gamme choisie (« Libre » : inchangée)
function retuned(m, tonic) {
  const steps = steps7(); if (!steps) return m;
  const base = 48 + tonic, rel = m - base, degree = MINOR.indexOf(((rel % 12) + 12) % 12);
  const shift = ((scale.root - tonic + 18) % 12) - 6;   // la tonique la plus proche
  return base + shift + 12 * Math.floor(rel / 12) + steps[degree];
}
const freq = m => 440 * 2 ** ((m - 69) / 12);
function render(part, drums) {
  const sr = drums.sampleRate, n = drums.length, buffer = ac.createBuffer(1, n, sr), out = buffer.getChannelData(0);
  if (part.pad) {
    const D = n / sr, fit = f => Math.round(f * D) / D;   // un nombre entier de périodes : la boucle est sans couture
    for (const [m, g] of part.pad) for (const detune of [0.997, 1.003]) {
      const w = 2 * Math.PI * fit(freq(retuned(m, part.tonic)) * detune) / sr;
      for (let i = 0; i < n; i++) out[i] += Math.sin(w * i) * g;
    }
    for (let i = 0; i < n; i++) out[i] *= (0.75 + 0.25 * Math.sin(2 * Math.PI * 4 * i / n)) * 0.35 * part.level;
    return buffer;
  }
  out.set(drums.getChannelData(0));
  const step = 60 / TEMPO / 4;
  for (const [s, notes, length, gain, cut, vol] of part.notes) {
    const d = length * step, len = Math.floor(d * sr), start = Math.round(s * step * sr);
    const fs = notes.map(m => freq(retuned(m, part.tonic)));
    // passe-bas du second ordre
    const w = 2 * Math.PI * cut / sr, al = Math.sin(w) / Math.SQRT2, c = Math.cos(w), a0 = 1 + al;
    const b0 = (1 - c) / 2 / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    const decay = d * (notes.length > 1 ? 0.6 : 0.7);
    for (let i = 0; i < len; i++) {
      const t = i / sr, x = fs.reduce((a, f) => a + 2 * ((t * f) % 1) - 1, 0) / fs.length;
      const y = b0 * (x + 2 * x1 + x2) - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      out[(start + i) % n] += y * Math.exp(-t / decay) * vol * gain * part.level;
    }
  }
  return buffer;
}
// gamme changée : les boucles mélodiques sont recalculées ; celles qui jouent changent à la mesure suivante, sans perdre leur place
function retune() {
  for (const [i, part] of Object.entries(TONAL)) {
    const l = loops[i]; if (!l.drums) continue;
    l.buffer = render(part, l.drums);
    if (l.src) restart(l);
  }
}
