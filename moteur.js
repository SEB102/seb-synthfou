// Moteur audio de SEB-SYNTHFOU. Boucles (boutons 1-10), effets (faders 1-9), volume (fader 10), laser (clavier).
const TEMPO = 125, BAR = 4 * 60 / TEMPO, BEATS = [8, 8, 8, 8, 32, 16, 8, 8, 32, 8];
const ac = new AudioContext();
function audio() { if (ac.state === 'suspended') ac.resume(); return ac; }
for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) addEventListener(ev, audio);
const G = v => { const g = ac.createGain(); g.gain.value = v; return g; };
const set = (param, v) => param.setTargetAtTime(v, ac.currentTime, 0.02);
const chain = (...n) => n.reduce((a, b) => (a.connect(b), b));
const filter = (type, f, q) => { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = f; if (q !== undefined) x.Q.value = q; return x; };
function lfo(freq, depth, param) { const o = ac.createOscillator(), g = G(depth); o.frequency.value = freq; o.connect(g).connect(param); o.start(); return g; }

// chaque effet : dosage sec / traité, neutre à 0
function mix(input, wetIn, wetOut, max = 1) {
  const out = G(1), dry = G(1), wet = G(0);
  chain(input, dry, out); input.connect(wetIn); chain(wetOut, wet, out);
  return { out, amount: v => { set(wet.gain, v * max); set(dry.gain, 1 - v * max); } };
}
const bus = G(1), fx = [];

// 1 et 2 : passe-bas 24 dB, fréquence puis résonance
const lp = [filter('lowpass', 19900, 0), filter('lowpass', 19900, 0)];
chain(bus, ...lp);
const cutoff = v => lp.forEach(f => set(f.frequency, Math.min(440 * 2 ** ((135 - 100 * v - 69) / 12), ac.sampleRate / 2)));
const resonance = v => set(lp[0].Q, v * 28);
fx.push(cutoff, resonance);
let node = lp[1];

// 3 : saturation
const drive = G(25), shaper = ac.createWaveShaper();
shaper.curve = Float32Array.from({ length: 1024 }, (_, i) => Math.tanh(i / 511.5 - 1) / Math.tanh(1));
shaper.oversample = '2x';
const trim = G(0.35); chain(drive, shaper, trim);
let m = mix(node, drive, trim); fx.push(m.amount); node = m.out;

// 4 : redux (réduction d'échantillonnage), dans un AudioWorklet
const redIn = G(1), redOut = G(1); chain(node, redIn); let redux = null;
redIn.connect(redOut);
ac.audioWorklet.addModule('redux.js').then(() => {
  redux = new AudioWorkletNode(ac, 'redux', { outputChannelCount: [2] });
  redIn.disconnect(); chain(redIn, redux, redOut);
});
fx.push(v => { if (redux) set(redux.parameters.get('pas'), 1 + 39 * v); });
node = redOut;

// 5 : chorus
const chIn = G(1), chOut = G(1);
for (const [time, rate] of [[0.010, 0.97], [0.0145, 0.8]]) { const d = ac.createDelay(0.05); d.delayTime.value = time; lfo(rate, 0.006, d.delayTime); chain(chIn, d, chOut); }
m = mix(node, chIn, chOut, 0.75); fx.push(m.amount); node = m.out;

// 6 : phaser 8 pôles
const stages = Array.from({ length: 8 }, () => filter('allpass', 1500, 1));
const phOut = G(1), back = G(0.85), loop = ac.createDelay(); chain(...stages, phOut); chain(stages[7], loop, back, stages[0]);
stages.forEach(s => lfo(0.5, 1400, s.frequency));
m = mix(node, stages[0], phOut, 0.5); fx.push(m.amount); node = m.out;

// 7 : auto pan, un cycle par temps, avec hachage en croches
const pan = ac.createStereoPanner(), panDepth = lfo(TEMPO / 60, 0, pan.pan);
const chop = G(1), chopLfo = ac.createOscillator(), chopDepth = G(0);
chopLfo.type = 'square'; chopLfo.frequency.value = TEMPO / 30; chain(chopLfo, chopDepth).connect(chop.gain); chopLfo.start();
chain(node, chop, pan); fx.push(v => { set(panDepth.gain, v); set(chop.gain, 1 - v / 2); set(chopDepth.gain, v / 2); }); node = pan;

// 8 : delay ping-pong, 3 et 4 doubles croches
const dIn = G(1), dL = ac.createDelay(2), dR = ac.createDelay(2), fbL = G(0.8), fbR = G(0.8), merge = ac.createChannelMerger(2);
dL.delayTime.value = 3 * 15 / TEMPO; dR.delayTime.value = 4 * 15 / TEMPO;
chain(dIn, dL, fbL, dR, fbR, dL); dL.connect(merge, 0, 0); dR.connect(merge, 0, 1);
m = mix(node, dIn, merge, 0.75); fx.push(m.amount); node = m.out;

// 9 : réverbération (8 s, pré-délai 30 ms)
const conv = ac.createConvolver(), pre = ac.createDelay(); pre.delayTime.value = 0.03;
const ir = ac.createBuffer(2, 8 * ac.sampleRate, ac.sampleRate);
for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-6.9 * i / d.length); }
conv.buffer = ir; chain(pre, conv);
m = mix(node, pre, conv, 1); fx.push(m.amount); node = m.out;

// 10 : volume général (0 dB tant qu'on n'y touche pas), puis limiteur de sécurité
const master = G(1), limiter = ac.createDynamicsCompressor();
limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.003; limiter.release.value = 0.1;
chain(node, master, limiter, ac.destination);
fx.push(v => set(master.gain, v ** 2.5));

function sendFader(n, cc) { fx[n - 1](cc / 127); }

// ---------- boucles : bouton allumé = la boucle joue ; départs et arrêts au début d'une mesure ----------
const loops = BEATS.map((beats, i) => ({ beats, buffer: null, src: null }));
loops.forEach(async (l, i) => {
  try {
    l.buffer = await ac.decodeAudioData(await (await fetch('samples/' + String(i + 1).padStart(2, '0') + '.wav?v=5')).arrayBuffer());
    if (TONAL[i]) { l.drums = l.buffer; l.buffer = render(TONAL[i], l.drums); }
  }
  catch (e) { say('Boucle ' + (i + 1) + ' illisible.'); }
  if (l.wanted) sendButton(i + 1, true);
});
const sounding = new Set();   // boucles qui jouent ou vont s'arrêter à la prochaine mesure
let origin = 0;
const nextBar = () => origin + Math.ceil((ac.currentTime - origin) / BAR - 1e-6) * BAR;
function sendButton(n, on) {
  const l = loops[n - 1]; l.wanted = on;
  if (ac.state !== 'running') { audio(); say('Cliquez une fois dans la page pour activer le son.'); }
  if (!on) {
    if (!l.src) return;
    l.src.stop(l.start > ac.currentTime ? 0 : nextBar()); l.src = null; return;
  }
  if (!l.buffer || l.src) return;
  if (!sounding.size) origin = ac.currentTime + 0.05;   // rien ne joue : départ immédiat
  l.start = Math.max(origin, nextBar());
  play(l, l.start, 0);
}
function play(l, when, offset) {
  const src = l.src = ac.createBufferSource();
  src.buffer = l.buffer; src.loop = true; src.loopEnd = l.beats * 60 / TEMPO;
  src.connect(bus); src.start(when, offset); sounding.add(src); src.onended = () => sounding.delete(src);
}
// remplace le son d'une boucle en cours par sa nouvelle version, à la mesure suivante
function restart(l) {
  const when = Math.max(l.start, nextBar());
  l.src.stop(l.start > ac.currentTime ? 0 : when);
  play(l, when, (when - l.start) % (l.beats * 60 / TEMPO));
}

// ---------- clavier « laser » : la hauteur plonge sur la note, puis tient tant qu'on reste sur la touche ----------
function voice(q) {
  const a = audio(), t = a.currentTime, f = 440 * 2 ** ((q - 69) / 12), g = G(0), lpf = filter('lowpass', 12000, 14);
  const oscs = [['sawtooth', 1], ['square', 1.006]].map(([type, ratio]) => {
    const o = a.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f * ratio * 8, t); o.frequency.exponentialRampToValueAtTime(f * ratio, t + 0.18);
    o.connect(lpf); o.start(); return o;
  });
  const vib = a.createOscillator(), depth = G(f * 0.03); vib.frequency.value = 11; vib.connect(depth); oscs.forEach(o => depth.connect(o.frequency)); vib.start(t + 0.18);
  lpf.frequency.setValueAtTime(12000, t); lpf.frequency.exponentialRampToValueAtTime(Math.min(f * 6, 12000), t + 0.25);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.11, t + 0.005);
  chain(lpf, g, bus);
  return () => {
    const u = a.currentTime; g.gain.cancelScheduledValues(u); g.gain.setValueAtTime(g.gain.value, u); g.gain.linearRampToValueAtTime(0, u + 0.12);
    for (const o of oscs) { o.frequency.cancelScheduledValues(u); o.frequency.setValueAtTime(f, u); o.frequency.exponentialRampToValueAtTime(f / 4, u + 0.12); o.stop(u + 0.13); }
    vib.stop(u + 0.13);
  };
}
