// SEB-SYNTHFOU : les mains (gauche et droite), par leur centroïde, désignent les éléments. Rester 0,7 s sur un bouton le bascule ;
// rester 0,5 s sur un fader le saisit, il suit alors la hauteur de la main. Main immobile 1 s : la hauteur est fixée, et il faut
// sortir de la zone puis y revenir pour la modifier. Parti avant (sur le côté, ou main perdue) : le fader revient à 0.
const $ = id => document.getElementById(id);
const bar = document.querySelector('header'); let barTimer, barUsed = false;   // barre du haut
const DWELL_BTN = 0.7, DWELL_FADER = 0.5, DWELL_KEY = 0.08, STILL = 1, TOL = 0.03;   // TOL : tremblement toléré, en fraction de la course
const strips = [];
const TITLES = ['Filtre', 'Résonance', 'Saturation', 'Redux', 'Chorus', 'Phaser', 'Auto Pan', 'Delay', 'Reverb', 'Volume'];
const BTN_KEYS = 'AZERTYUIOP', FADER_KEYS = 'QSDFGHJKLM';   // raccourcis des boutons et faders 1 à 10
// deux zones distinctes : les boutons en haut, les faders en dessous ; dans chacune, 1 à 5 à gauche, 6 à 10 à droite
const zone = id => { const z = document.createElement('div'); z.className = 'zone'; z.id = id; document.querySelector('main').appendChild(z); return z; };
const zButtons = zone('buttons'), zFaders = zone('faders');
for (const [side, first] of [['L', 1], ['R', 6]]) {
  const group = z => { const g = document.createElement('section'); g.className = 'hand ' + side; z.appendChild(g); return g; };
  const buttons = group(zButtons), faders = group(zFaders);
  for (let i = first; i < first + 5; i++) {
    const btn = document.createElement('div'); btn.className = 'btn'; btn.id = 'B' + i; btn.innerHTML = i + '<kbd>' + BTN_KEYS[i - 1] + '</kbd>';
    buttons.appendChild(btn);
    const el = document.createElement('div'); el.className = 'strip'; el.id = 'S' + i;
    el.innerHTML = '<div class="track"><div class="fill"></div><div class="knob"></div></div><div class="val">0</div><div class="name">' + TITLES[i - 1] + '</div><kbd>' + FADER_KEYS[i - 1] + '</kbd>';
    faders.appendChild(el);
    const q = c => el.querySelector(c);
    q('.knob').style.bottom = '0%';
    strips.push({ el, btn, track: q('.track'), fill: q('.fill'), knob: q('.knob'), val: q('.val') });
  }
}
const zKeys = zone('keyboard');
zKeys.innerHTML = '<button id="scaleBtn"></button><div id="keys"></div>';
buildKeyboard($('keys'));
for (const [box, names, key] of [['roots', ROOTS, 'root'], ['modes', MODES.map(x => x[0]), 'mode']])
  names.forEach((n, i) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => setScale({ [key]: i }); $(box).appendChild(b); });
$('scaleBtn').onclick = () => { setKeys(new Set()); $('scalePanel').hidden = false; };
$('scaleOk').onclick = () => { $('scalePanel').hidden = true; };
showScale();
// bouton à icône de clavier, à droite : affiche ou masque le clavier (choix mémorisé)
const kbBtn = document.createElement('button'); kbBtn.id = 'kbBtn'; kbBtn.title = 'Afficher / masquer le clavier';
kbBtn.innerHTML = '<svg viewBox="0 0 48 32" width="48" height="32"><rect x="1" y="1" width="46" height="30" rx="3" fill="#e8ebf7"/><path d="M12.5 1V31M24 1V31M35.5 1V31" stroke="#10121f" stroke-width="1.5"/><path d="M9 1h7v18H9zM20.5 1h7v18h-7zM32 1h7v18h-7z" fill="#10121f"/></svg>';
document.querySelector('main').appendChild(kbBtn);
function showKeyboard(show) {
  if (!show) setKeys(new Set());
  zKeys.hidden = !show; kbBtn.classList.toggle('on', show);
  try { localStorage.setItem('seb-airfaders-clavier', show ? '1' : '0'); } catch (e) {}
}
kbBtn.onclick = () => showKeyboard(zKeys.hidden);
// plein écran et barre de réglages : au doigt ou à la souris (le navigateur refuse le plein écran à un geste filmé)
const sideButton = (id, text, title, action) => { const b = document.createElement('button'); b.id = id; b.textContent = text; b.title = title; b.onclick = action; document.querySelector('main').appendChild(b); };
sideButton('fsBtn', '⛶', 'Plein écran', () => {
  const d = document, el = d.documentElement, ask = el.requestFullscreen || el.webkitRequestFullscreen;
  if (d.fullscreenElement || d.webkitFullscreenElement) return (d.exitFullscreen || d.webkitExitFullscreen).call(d);
  if (!ask) return say('Sur iPhone : Partager, puis « Sur l’écran d’accueil », et ouvrir depuis l’icône pour le plein écran.');
  ask.call(el);
});
sideButton('menuBtn', '☰', 'Réglages', () => showBar());
let shown = true; try { shown = localStorage.getItem('seb-airfaders-clavier') !== '0'; } catch (e) {}
showKeyboard(shown);
const ui = el => el.target || (el.target = { el });   // bouton d'interface visé par un index
const inside = (el, p) => { const r = el.getBoundingClientRect(); return p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom; };

// un curseur par main : les deux index agissent en même temps, chacun avec son élément, son décompte et sa prise
const cursors = ['L', 'R'].map(side => {
  const el = document.createElement('div'); el.className = 'cursor ' + side; el.hidden = true; el.innerHTML = '<i></i>';
  document.body.appendChild(el);
  return { side, el, pos: null, target: null, since: 0, done: false, held: null, anchor: 0, moved: 0, key: null, block: null };
});
const other = c => cursors[c.side === 'L' ? 1 : 0];
function aim(c, next, t) {   // nouvel élément visé : le décompte repart
  if (c.target && next && c.target.s === next.s && c.target.kind === next.kind) return;
  if (c.target) c.target.s.el.classList.remove('locked');
  c.target = next; c.since = t; c.done = false;
}
function release(c) { if (c.held) c.held.el.classList.remove('held'); c.held = null; }
function cancel(c) { if (c.held) setFader(c.held, Infinity); release(c); }   // parti avant la fin du délai : retour à 0
function lock(c) { const s = c.held; release(c); c.target = { s, kind: 'fader' }; c.done = true; s.el.classList.add('locked'); }   // figé tant que la visée reste dans la zone
function setFader(s, y) {
  const r = s.track.getBoundingClientRect();
  setValue(s, (r.bottom - y) / r.height);
}
function setValue(s, x) {   // x : position de 0 à 1
  const v = s.v = Math.max(0, Math.min(1, x));
  s.fill.style.height = s.knob.style.bottom = (v * 100).toFixed(1) + '%';
  const cc = Math.round(v * 127); if (+s.val.textContent === cc) return;
  s.val.textContent = cc; sendFader(strips.indexOf(s) + 1, cc);
}

const toggle = s => sendButton(strips.indexOf(s) + 1, s.btn.classList.toggle('on'));

// ---------- clavier de l'ordinateur ----------
// A Z E R T Y U I O P : boutons 1 à 10. Q S D F G H J K L M : faders 1 à 10, montent tant que la touche est tenue ; avec Maj, descendent.
const SPEED = 0.6;   // SPEED : courses par seconde
const pressed = new Map();   // touche physique → { s, dir }
let last = 0;
function ramp(now) {
  if (!pressed.size) return;
  const dt = Math.max(0, now - last) / 1000; last = now;
  for (const { s, dir } of pressed.values()) setValue(s, (s.v || 0) + dir * SPEED * dt);
  requestAnimationFrame(ramp);
}
addEventListener('keydown', e => {
  if (e.key === 'Shift') return pressed.forEach(p => p.dir = -1);
  if (e.key === 'Meta') return pressed.clear();   // macOS n'envoie pas le relâchement pendant que Cmd est enfoncée
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches('select, input:not([type=checkbox])')) return;
  const k = e.key.toUpperCase(), b = BTN_KEYS.indexOf(k), f = FADER_KEYS.indexOf(k);
  if (k.length !== 1 || (b < 0 && f < 0)) return;
  e.preventDefault();
  if (e.repeat) return;
  if (b >= 0) return toggle(strips[b]);
  const s = strips[f], dir = e.shiftKey ? -1 : 1, idle = !pressed.size;
  pressed.set(e.code, { s, dir });
  setValue(s, (s.v || 0) + dir / 127);   // un appui bref : un pas MIDI
  if (idle) { last = performance.now(); requestAnimationFrame(ramp); }
});
addEventListener('keyup', e => {
  if (e.key === 'Shift') pressed.forEach(p => p.dir = 1); else pressed.delete(e.code);
});
addEventListener('blur', () => pressed.clear());

// pointeur : les mains, ou la tête (un seul curseur) ; choix mémorisé
const usePointer = () => { AirHands.config.head = $('pointer').value === 'tete'; };
try { $('pointer').value = localStorage.getItem('seb-airfaders-pointeur') === 'tete' ? 'tete' : 'mains'; } catch (e) {}
$('pointer').addEventListener('change', () => { $('pointer').blur(); usePointer(); try { localStorage.setItem('seb-airfaders-pointeur', $('pointer').value); } catch (e) {} });
usePointer();
function process(frame) {
  const hands = frame.head ? [{ side: 'L', head: frame.head }] : frame.hands;
  strips.forEach(s => { s.el.classList.remove('hover'); s.btn.classList.remove('hover'); });
  document.querySelectorAll('button.hover').forEach(b => b.classList.remove('hover'));
  for (const c of cursors) point(c, hands.find(h => h.side === c.side), frame.t);
  setKeys(new Set(cursors.map(c => c.key).filter(m => m !== null)));
  if (!bar.classList.contains('away') && !bar.matches(':hover') && cursors.some(c => c.pos && c.pos.y < bar.offsetHeight)) hideBar();
}
// pointeur : le centroïde de la main (moyenne des 21 repères)
const centroid = lm => ({ x: lm.reduce((a, p) => a + p.x, 0) / lm.length, y: lm.reduce((a, p) => a + p.y, 0) / lm.length });
function point(c, hand, t) {
  c.el.hidden = !hand; c.key = null;
  if (!hand) { c.pos = c.block = null; aim(c, null, t); cancel(c); return; }
  // le centre de l'image suffit à couvrir tout l'écran (image en miroir)
  // la tête bouge moins qu'une main : son mouvement est davantage amplifié
  const mid = hand.head || centroid(hand.lm), [mx, my] = hand.head ? [0.35, 0.35] : [0.2, 0.25], clamp = v => Math.max(0, Math.min(1, v));
  const x = clamp((1 - mid.x - mx) / (1 - 2 * mx)) * innerWidth, y = clamp((mid.y - my) / (1 - 2 * my)) * innerHeight;
  const pos = c.pos = c.pos ? { x: c.pos.x + 0.5 * (x - c.pos.x), y: c.pos.y + 0.5 * (y - c.pos.y) } : { x, y };
  c.el.style.left = pos.x + 'px'; c.el.style.top = pos.y + 'px';

  let progress = 0;
  if (c.held) {
    const r = c.held.el.getBoundingClientRect();
    if (pos.x < r.left - r.width * 0.2 || pos.x > r.right + r.width * 0.2) cancel(c);
    else {
      if (Math.abs(pos.y - c.anchor) > TOL * c.held.track.getBoundingClientRect().height) { c.anchor = pos.y; c.moved = t; }
      if (t - c.moved >= STILL) lock(c); else { setFader(c.held, pos.y); progress = (t - c.moved) / STILL; }   // le disque se remplit jusqu'à la fixation
    }
  }
  if (!c.held) {
    // après l'ouverture ou la fermeture du panneau, l'index doit bouger avant d'actionner un autre bouton d'interface
    if (c.block && Math.hypot(pos.x - c.block.x, pos.y - c.block.y) > 40) c.block = null;
    const panel = !$('scalePanel').hidden;
    const b = (panel ? [...document.querySelectorAll('#scalePanel button')] : [kbBtn, ...(zKeys.hidden ? [] : [$('scaleBtn')])]).find(b => inside(b, pos));
    let kind = 'ui', s = b && !c.block ? ui(b) : null;
    if (!b && !panel) {
      const k = zKeys.hidden ? null : keys.find(k => inside(k.el, pos));
      if (k) { kind = 'key'; s = k; }
      else { kind = 'btn'; s = strips.find(s => inside(s.btn, pos)); if (!s) { kind = 'fader'; s = strips.find(s => inside(s.el, pos)); } }
    }
    const o = other(c).target, taken = s && kind !== 'key' && (other(c).held === s || (o && o.s === s && o.kind === kind));   // déjà pris par l'autre index
    aim(c, s && !taken ? { s, kind } : null, t);
    if (c.target) {
      const { kind: k } = c.target;
      (k === 'btn' ? s.btn : s.el).classList.add('hover');
      progress = c.done ? 0 : Math.min(1, (t - c.since) / (k === 'key' ? DWELL_KEY : k === 'fader' ? DWELL_FADER : DWELL_BTN));
      if (k === 'key' && t - c.since >= DWELL_KEY) { c.key = s.m; progress = 1; }
      if (progress === 1 && k !== 'key') {
        if (k === 'ui') { c.done = true; c.block = { ...pos }; s.el.click(); }
        else if (k === 'btn') { toggle(s); c.done = true; }
        else { c.held = s; c.anchor = pos.y; c.moved = t; s.el.classList.add('held'); setFader(s, pos.y); }
      }
    }
  }
  c.el.firstChild.style.transform = 'scale(' + progress + ')';
}

const ctx = $('view').getContext('2d');
function skeleton(frame) {
  ctx.clearRect(0, 0, 320, 180); ctx.lineWidth = 3;
  for (const h of frame.hands) {
    ctx.strokeStyle = h.side === 'L' ? '#5fb4ff' : '#ffb347'; ctx.beginPath();
    for (const [a, b] of AirHands.CONN) { ctx.moveTo(h.lm[a].x * 320, h.lm[a].y * 180); ctx.lineTo(h.lm[b].x * 320, h.lm[b].y * 180); }
    ctx.stroke();
  }
}

let seen = null;
(function loop() {
  requestAnimationFrame(loop);
  const frame = AirHands.latest;
  if (frame === seen) return;
  seen = frame; process(frame); skeleton(frame);
})();

// barre de paramètres : posée par-dessus, masquée à l'ouverture ; la souris en haut de l'écran la ramène, elle se masque seule 4 s après
function showBar() {
  bar.classList.remove('away'); clearTimeout(barTimer);
  barTimer = setTimeout(() => {
    // elle reste tant qu'on s'en sert
    if (bar.matches(':hover') || document.activeElement.matches('header select, header input:not([type=checkbox])')) showBar();
    else bar.classList.add('away');
  }, 1500);
}
// elle s'efface aussitôt que la souris, après y être passée, la quitte
const hideBar = () => { clearTimeout(barTimer); barUsed = false; if (!document.activeElement.matches('header select, header input:not([type=checkbox])')) bar.classList.add('away'); };
addEventListener('mousemove', e => {
  if (bar.contains(e.target)) { barUsed = true; showBar(); }
  else if (e.clientY < 12) showBar();
  else if (barUsed && e.clientY > bar.offsetHeight) hideBar();
});
const say = (t, quiet) => { $('msg').textContent = t; if (!quiet) showBar(); };
const camLabel = () => { $('cam').textContent = AirHands.status.running ? '■ Arrêter la caméra' : '▶ Démarrer la caméra'; };
async function startCamera(quiet) {   // quiet : à l'ouverture, seule une erreur fait apparaître la barre
  $('cam').disabled = true; say('Chargement du moteur…', quiet);
  // témoin toujours visible tant que la détection se prépare
  const wait = $('wait'), tick = () => {
    const s = AirHands.status;
    wait.textContent = (s.camera ? 'Caméra allumée' : 'Ouverture de la caméra…') + ' · détection ' + (s.progress >= 100 ? 'en préparation…' : (s.progress || 0) + ' %');
  };
  tick(); wait.hidden = false; const timer = setInterval(tick, 200);
  try { await AirHands.start(); say('Pointez avec les mains ou la tête : restez sur un bouton pour l’actionner, sur un fader pour le saisir, sur une touche pour la jouer.', quiet); }
  catch (e) { say('Caméra : ' + e.message); }
  clearInterval(timer); wait.hidden = true;
  camLabel(); $('cam').disabled = false;
}
$('cam').onclick = () => { if (!AirHands.status.running) return startCamera(false); AirHands.stop(); camLabel(); say('Caméra arrêtée.'); };
// page masquée : plus d'images analysées, aucune note ne doit rester tenue
addEventListener('visibilitychange', () => { if (document.hidden) setKeys(new Set()); });
addEventListener('pagehide', () => setKeys(new Set()));
setValue(strips[9], 0.8);   // volume à 80 % à l'ouverture
startCamera(true);   // la caméra démarre dès l'ouverture
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// si le navigateur a refusé ce démarrage sans geste, le premier toucher ou la première touche la relance
const retry = e => { if (e.target !== $('cam') && !AirHands.status.running && !$('cam').disabled) startCamera(true); removeEventListener('pointerup', retry); removeEventListener('keydown', retry); };
addEventListener('pointerup', retry); addEventListener('keydown', retry);

// plein écran par défaut : le navigateur ne l'accorde qu'à un vrai geste, donc au premier clic, toucher ou appui de touche
const goFull = e => {
  if (e.key === 'Escape' || e.metaKey || e.ctrlKey) return;
  removeEventListener('pointerup', goFull); removeEventListener('keydown', goFull);
  const el = document.documentElement, ask = el.requestFullscreen || el.webkitRequestFullscreen;
  if (ask && e.target.id !== 'fsBtn' && !document.fullscreenElement) Promise.resolve(ask.call(el)).catch(() => {});
};
addEventListener('pointerup', goFull); addEventListener('keydown', goFull);
