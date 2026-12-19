"""
Compteur Geiger de l'Épidémie (série 8) : des clics brefs joués au hasard, de plus en plus serrés quand un
contaminé approche. Écrit 3 clics (le jeu les tire au hasard) et 2 démos d'écoute :
  geiger-demo-a : clics secs (tube classique), de 1 à 30 clics/s en 8 s
  geiger-demo-b : clics plus graves avec un léger grésillement, même montée
Lancement : .venv/bin/python tools/sfx/synth-geiger.py <dossier>
"""
import sys, wave, numpy as np
SR = 44100
rng = np.random.default_rng(7)

def write(path, x):
    x = x / max(1e-9, np.max(np.abs(x))) * 0.85
    with wave.open(path, 'w') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype(np.int16).tobytes())

def click(kind, seed):
    r = np.random.default_rng(seed)
    n = int(SR * 0.025); t = np.arange(n) / SR
    noise = r.standard_normal(n) * np.exp(-t * (2600 if kind == 'a' else 1500))
    f = (3400 if kind == 'a' else 1900) * r.uniform(0.92, 1.08)
    ring = np.sin(2 * np.pi * f * t) * np.exp(-t * (900 if kind == 'a' else 600)) * 0.6
    body = np.sin(2 * np.pi * (180 if kind == 'a' else 120) * t) * np.exp(-t * 400) * 0.5
    return noise + ring + body

def demo(kind, secs=8.0):
    out = np.zeros(int(SR * (secs + 0.1))); t = 0.0
    while t < secs:
        k = t / secs
        rate = 1 + 29 * k ** 2          # clics par seconde
        c = click(kind, int(rng.integers(0, 1 << 30))) * rng.uniform(0.6, 1.0)
        s = int(t * SR); out[s:s + len(c)] += c[:len(out) - s]
        t += rng.exponential(1 / rate)
    if kind == 'b':
        hiss = rng.standard_normal(len(out)) * 0.02 * np.linspace(0.2, 1, len(out))
        out += np.convolve(hiss, np.ones(4) / 4, 'same')
    return out

d = sys.argv[1]
for i in range(3):
    write(f'{d}/geiger-click-{i + 1}.wav', np.concatenate([click('a', 100 + i), np.zeros(200)]))
write(f'{d}/geiger-demo-a.wav', demo('a'))
write(f'{d}/geiger-demo-b.wav', demo('b'))
