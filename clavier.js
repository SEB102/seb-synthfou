// Clavier à l'air : la note sonne tant qu'un index reste sur la touche. Gammes comme dans SEB-SYNTH : en mode gamme, chaque
// touche (blanche ou noire) joue le degré suivant, à partir du Do grave qui donne la fondamentale.
const ROOTS = ['Do', 'Do♯', 'Ré', 'Ré♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];
const MODES = [
  ['Libre', null],
  ['Majeur', [0, 2, 4, 5, 7, 9, 11]], ['Mineur', [0, 2, 3, 5, 7, 8, 10]], ['Mineur harmonique', [0, 2, 3, 5, 7, 8, 11]],
  ['Dorien', [0, 2, 3, 5, 7, 9, 10]], ['Phrygien', [0, 1, 3, 5, 7, 8, 10]], ['Lydien', [0, 2, 4, 6, 7, 9, 11]],
  ['Mixolydien', [0, 2, 4, 5, 7, 9, 10]], ['Locrien', [0, 1, 3, 5, 6, 8, 10]],
  ['Pentatonique majeure', [0, 2, 4, 7, 9]], ['Pentatonique mineure', [0, 3, 5, 7, 10]], ['Blues', [0, 3, 5, 6, 7, 10]],
];
let scale = { root: 0, mode: 0 };
try { const x = JSON.parse(localStorage.getItem('seb-airfaders-gamme')); if (MODES[x.mode] && ROOTS[x.root]) scale = x; } catch (e) {}
function snap(m) {
  const steps = MODES[scale.mode][1]; if (!steps) return m;
  const n = m - LO, len = steps.length, base = LO + scale.root;
  return base + 12 * Math.floor(n / len) + steps[((n % len) + len) % len];
}

// ---------- touches (Do3 à Do5) ----------
const LO = 48, HI = 72, isBlack = m => [1, 3, 6, 8, 10].includes(m % 12);
const keys = [], playing = new Map();   // playing : touche → { q, stop }
function buildKeyboard(box) {
  const whites = Array.from({ length: HI - LO + 1 }, (_, i) => LO + i).filter(m => !isBlack(m)).length;
  let w = 0;
  for (let m = LO; m <= HI; m++) {
    const el = document.createElement('div'); el.className = 'key' + (isBlack(m) ? ' black' : ''); el.id = 'K' + m;
    if (isBlack(m)) { el.style.width = 64 / whites + '%'; el.style.left = w / whites * 100 - 32 / whites + '%'; } else w++;
    box.appendChild(el); keys.push({ el, m });
  }
  keys.sort((a, b) => isBlack(b.m) - isBlack(a.m));   // les noires, posées par-dessus, sont testées d'abord
}
function setKeys(wanted) {   // ensemble des touches sous les index
  for (const [m, v] of playing) if (!wanted.has(m)) { playing.delete(m); v.stop(); document.getElementById('K' + m).classList.remove('on'); }
  for (const m of wanted) if (!playing.has(m)) { const q = snap(m); playing.set(m, { q, stop: voice(q) }); document.getElementById('K' + m).classList.add('on'); }
}

// ---------- choix de la gamme ----------
function showScale() {
  const g = id => document.getElementById(id), free = !MODES[scale.mode][1];
  g('scaleBtn').textContent = free ? 'Gamme : libre' : ROOTS[scale.root] + ' ' + MODES[scale.mode][0];
  [...g('roots').children].forEach((b, i) => b.classList.toggle('on', i === scale.root));
  [...g('modes').children].forEach((b, i) => b.classList.toggle('on', i === scale.mode));
  keys.forEach(k => { const q = snap(k.m); k.el.textContent = ROOTS[q % 12] + (q % 12 ? '' : q / 12 - 2); });   // le nom de la note réellement jouée
}
function setScale(change) {
  setKeys(new Set()); Object.assign(scale, change);
  try { localStorage.setItem('seb-airfaders-gamme', JSON.stringify(scale)); } catch (e) {}
  showScale(); retune();
}
retune();   // boucles chargées avant la lecture de la gamme mémorisée
