#!/usr/bin/env python3
"""Fabrique les dix boucles de SEB-SYNTHFOU (125 BPM) : tout est synthétisé ici, aucun échantillon extérieur."""
import os, wave
import numpy as np

SR, BPM = 44100, 125
STEP = 60 / BPM / 4                      # durée d'une double croche
rng = np.random.default_rng(1)

def t(d): return np.arange(int(d * SR)) / SR
def env(x, decay): return x * np.exp(-t(len(x) / SR)[:len(x)] / decay)
def noise(d, lo, hi):                    # bruit filtré entre lo et hi (Hz)
    n = int(d * SR); s = np.fft.rfft(rng.uniform(-1, 1, n)); f = np.fft.rfftfreq(n, 1 / SR)
    s[(f < lo) | (f > hi)] = 0
    y = np.fft.irfft(s, n); return y / max(1e-9, np.abs(y).max())
def sweep(d, f0, f1, k): return np.sin(2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t(d) / k)) / SR)
def saw(f, d): return 2 * ((t(d) * f) % 1) - 1
def lowpass(x, fc):
    s = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(s / (1 + (f / fc) ** 4), len(x))
def hz(midi): return 440 * 2 ** ((midi - 69) / 12)

kick  = lambda: env(sweep(0.4, 150, 48, 0.03), 0.13)
snare = lambda: env(noise(0.25, 900, 9000), 0.06) * 0.7 + env(np.sin(2 * np.pi * 185 * t(0.25)), 0.05) * 0.5
def clap():                              # trois petites rafales très rapprochées
    out = np.zeros(int(0.24 * SR))
    for k in (0, 0.012, 0.024):
        b = env(noise(0.2, 800, 4000), 0.04); o = int(k * SR); out[o:o + len(b)] += b
    return out * 0.45
hat   = lambda d=0.03: env(noise(0.2, 7000, 18000), d) * 0.4
shake = lambda: noise(0.09, 4000, 11000) * np.sin(np.pi * t(0.09) / 0.09) ** 2 * 0.45
conga = lambda f, d=0.11: env(sweep(0.3, f * 1.5, f, 0.012), d) + env(noise(0.3, 1000, 5000), 0.008) * 0.3
def bass(m, d): return env(lowpass(saw(hz(m), d), 500), d * 0.7) * 0.7
def chord(ms, d): return env(lowpass(sum(saw(hz(m), d) for m in ms) / len(ms), 2200), d * 0.6) * 0.8

def loop(beats, events):
    """events : liste de (double croche, son, gain). Les queues qui dépassent reviennent au début : boucle sans couture."""
    n = int(round(beats * 60 / BPM * SR)); out = np.zeros(n)
    for step, sound, gain in events:
        start = int(round(step * STEP * SR))
        np.add.at(out, (start + np.arange(len(sound))) % n, sound * gain)
    return out

def every(steps, make, gain=1.0, total=32): return [(s, make(), gain) for s in range(total) if s % 16 in steps]
def house(total, snd_bass, stabs):
    ev = every({0, 4, 8, 12}, kick, 1, total) + every({4, 12}, clap, 0.8, total) + every({2, 6, 10, 14}, lambda: hat(0.07), 0.8, total)
    for bar in range(total // 16):
        o = bar * 16
        ev += [(o + s, bass(snd_bass[bar % len(snd_bass)] + up, STEP * 1.8), 0.7) for s, up in ((2, 0), (6, 0), (10, 12), (14, 7))]
        ev += [(o + s, chord(stabs[bar % len(stabs)], STEP * 2.5), 0.45) for s in (3, 11)]
    return ev

loops = [
    loop(8, every({0, 4, 8, 12}, kick)),
    loop(8, every(set(range(0, 16, 2)), hat, 0.9) + every({7, 15}, lambda: hat(0.02), 0.5) + every({4, 12}, snare, 0.9) + every({11}, snare, 0.3)),
    loop(8, [(s, conga(f), g) for bar in (0, 16) for s, f, g in ((bar + a, b, c) for a, b, c in
             ((0, 220, .8), (3, 330, .6), (6, 330, .7), (8, 220, .5), (10, 262, .8), (11, 262, .5), (14, 392, .7)))]),
    loop(8, [(s, shake(), 1.0 if s % 4 == 2 else 0.45) for s in range(32)] + every({4, 12}, lambda: conga(1100, 0.02), 0.5)),
    loop(32, house(128, [33, 33, 36, 31], [(57, 60, 64), (57, 60, 64), (60, 64, 67), (55, 59, 62)])),
    loop(16, house(64, [40, 38], [(64, 67, 71), (62, 66, 69)])),
    loop(8, every({0, 10}, kick) + [(26, kick(), 0.8)] + every({4, 12}, snare) + every({7, 9, 15}, snare, 0.25) + every(set(range(0, 16, 2)), hat, 0.8)),
    loop(8, every({0, 4, 8, 12}, kick) + every({2, 6, 10, 14}, lambda: hat(0.09), 0.8) + every(set(range(1, 16, 2)), hat, 0.35) + every({3, 6, 9, 14}, lambda: bass(28, STEP * 1.2), 0.8)),
]
# nappe en mi mineur : la durée de boucle contient un nombre entier de battements lents, les fréquences sont ajustées pour boucler
D = 32 * 60 / BPM; x = t(D); q = lambda f: round(f * D) / D
pad = sum(np.sin(2 * np.pi * q(hz(m) * det) * x) * g for m, g in ((40, .5), (52, .35), (59, .25), (64, .2), (67, .15), (71, .1)) for det in (0.997, 1.003))
loops.append(pad * (0.75 + 0.25 * np.sin(2 * np.pi * x * 4 / D)) * 0.35)
# effet : souffle qui monte sur une mesure, puis impact qui retombe
up = noise(1.92, 300, 12000) * (t(1.92) / 1.92) ** 3 * 0.6
loops.append(loop(8, [(0, up, 0.8), (16, env(sweep(1.5, 900, 40, 0.25), 0.5), 0.8), (16, env(noise(1.8, 200, 9000), 0.35), 0.6)]))

# les boucles 5, 6 et 8 ne gardent que la batterie : leurs notes sont jouées par gammes-boucles.js, dans la gamme choisie
drums = {5: every({0, 4, 8, 12}, kick, 1, 128) + every({4, 12}, clap, 0.8, 128) + every({2, 6, 10, 14}, lambda: hat(0.07), 0.8, 128),
         6: every({0, 4, 8, 12}, kick, 1, 64) + every({4, 12}, clap, 0.8, 64) + every({2, 6, 10, 14}, lambda: hat(0.07), 0.8, 64),
         8: every({0, 4, 8, 12}, kick) + every({2, 6, 10, 14}, lambda: hat(0.09), 0.8) + every(set(range(1, 16, 2)), hat, 0.35)}
os.makedirs('samples', exist_ok=True)
for i, y in enumerate(loops, 1):
    level = 0.85 / np.abs(y).max()      # niveau de la boucle complète (à reporter dans LEVELS de gammes-boucles.js)
    if i in drums: y = loop(round(len(y) / SR * BPM / 60), drums[i])
    print('niveau', i, round(float(level), 4))
    y = y * level
    with wave.open(f'samples/{i:02d}.wav', 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32767).astype('<i2').tobytes())
    print(i, round(len(y) / SR * BPM / 60), 'temps')
