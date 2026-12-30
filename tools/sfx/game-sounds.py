"""
Les bruitages qui manquent au jeu : trois versions par son, à choisir à l'oreille.
De vraies prises de Freesound (CC0 seulement), avec les outils de rare-voices.py ; en plus,
des boucles sans couture (rouler sur le gravier) et des suites de coups (des planches).

    .venv/bin/python tools/sfx/game-sounds.py   (puis node tools/sfx/game-sounds.mjs)

La deuxième page (ceux à corriger ou à reproposer) : les mêmes commandes, avec `2`
(game-sounds-2.json) ; la troisième (la pièce, les animaux muets, d'autres lieux) : `3` ; la
quatrième (deux bruits du Kraken et un du Dragon, refusés) : `4` ; la
cinquième (le Roi champignon et « rapetisser ») : `5`, dans tools/sfx/out/roi-champignon/ ; la
sixième (le Titan de lave et les roues d'obsidienne) : `6`, dans tools/sfx/out/titan-lave/ ; la
septième (le Colosse de givre et le Capitaine fantôme) : `7`, dans tools/sfx/out/colosse-capitaine/ ;
la huitième (DJ Néon et sa moto) : `8`, dans tools/sfx/out/dj-neon/ ; sa musique, synthétisée :
`node tools/sfx/neon-music.mjs`, avant la page ;
la neuvième (la Moissonneuse) : `9`, dans tools/sfx/out/moissonneuse/ ;
la dixième (la Carpe céleste) : `10`, dans tools/sfx/out/carpe-celeste/ ;
la onzième (cinq lieux de l'île ; `tune` : l'air que joue le son, en demi-tons) : `11`, dans
tools/sfx/out/sons-lieux/ ; la douzième (le Cratère de la météorite) : `12`, dans tools/sfx/out/cratere/ ;
la treizième (l'aéroport, le stade, les montgolfières, le bayou) : `13`, dans tools/sfx/out/quatre-lieux/.
Brouillons et registre : tools/sfx/out/jeu/, jeu-2/, jeu-3/ et jeu-4/ (hors de git).
"""
import importlib.util
import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("rare_voices", HERE / "rare-voices.py")
rv = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rv)
# (SFX_ENV : le dossier qui contient .env.freesound, si ce n'est pas celui-ci)
rv.ROOT = Path(os.environ.get("SFX_ENV", rv.ROOT))
fs, RATE, RAW = rv.fs, rv.RATE, rv.RAW
PAGE = f"-{sys.argv[1]}" if sys.argv[1:2] in (["2"], ["3"], ["4"], ["5"], ["6"], ["7"], ["8"], ["9"], ["10"], ["11"], ["12"], ["13"]) else ""
OUT = HERE / ("out/" + {"-5": "roi-champignon", "-6": "titan-lave", "-7": "colosse-capitaine", "-8": "dj-neon", "-9": "moissonneuse",
                        "-10": "carpe-celeste", "-11": "sons-lieux", "-12": "cratere", "-13": "quatre-lieux"}.get(PAGE, f"jeu{PAGE}"))
SOUNDS = json.loads((HERE / f"game-sounds{PAGE}.json").read_text())


def hits(x, count=8, long=0.16):
    """Ses coups les plus nets, un par un"""
    e = rv.level(x)
    rise = e[1:] - e[:-1]
    found = []
    for k in np.argsort(rise)[::-1]:
        if all(abs(k - f) > 14 for f in found):
            found.append(int(k))
        if len(found) == count:
            break
    cut = []
    for k in found:
        one = x[max(0, k * 441 - 100): k * 441 + int(long * RATE)].copy()
        if len(one) > 2000:
            one = rv.fade(one, long * .7)
            cut.append(one / (np.sqrt((one ** 2).mean()) + 1e-9))
    return cut


def ring(x, long, fade=0.4):
    """Une boucle : son passage le plus régulier, la fin fondue dans le début"""
    n, m = int(long * RATE), int(fade * RATE)
    if len(x) < n + m:
        n = max(RATE // 2, len(x) - m)
    e = rv.level(x)
    size = (n + m) // 441
    starts = range(0, max(1, len(e) - size), 10)
    best = min(starts, key=lambda k: e[k:k + size].std() / (e[k:k + size].mean() + 1e-4)
               + (1 if e[k:k + size].mean() < e.mean() * .5 else 0))
    y = x[best * 441: best * 441 + n + m].copy()
    m = min(m, len(y) // 3)
    ramp = np.sin(np.linspace(0, np.pi / 2, m))
    y[:m] = y[:m] * ramp + y[-m:] * ramp[::-1]
    return y[:-m]


def tones(x):
    """Ce qui sonne comme une note dans un passage (un klaxon, une voix) : 0, du bruit"""
    p = np.abs(np.fft.rfft(x * np.hanning(len(x)))) ** 2
    f = np.fft.rfftfreq(len(x), 1 / RATE)
    p = p[(f > 250) & (f < 4000)]
    p = p[: len(p) // 24 * 24].reshape(-1, 24).mean(1)
    return float(p.max() / (np.median(p) + 1e-12))


def grains(x, long, size, seed, calm=False):
    """
    Une matière continue : des passages de `size` s, tous au même niveau, fondus les uns
    dans les autres (ni saut, ni couture) ; `calm` : les moins musicaux seulement
    """
    m = int(size * RATE)
    starts = np.arange(0, max(1, len(x) - m), max(1, m // 4))
    loud = np.array([np.sqrt((x[k:k + m] ** 2).mean()) for k in starts])
    middle = np.median(loud)
    good = starts[(loud > middle * .7) & (loud < middle * 1.4)]
    if calm:
        good = np.array(sorted(good, key=lambda k: tones(x[k:k + m]))[: max(4, len(good) // 4)])
    rng = np.random.default_rng(seed)
    y = np.zeros(int(long * RATE))
    window = np.sin(np.linspace(0, np.pi, m))
    count = round(len(y) / (m / 7))
    last = -1
    for k in range(count):
        pick = rng.choice([g for g in good if g != last] or good)
        last = pick
        g = x[pick:pick + m]
        g = g / (np.sqrt((g ** 2).mean()) + 1e-9) * window[: len(g)]
        at = int((k + rng.uniform(-.4, .4)) * len(y) / count) % len(y)
        y[(at + np.arange(len(g))) % len(y)] += g
    return y


def even(x):
    """Le même passage, sans ses à-coups : son niveau suivi (0,3 s) et ramené à la moyenne"""
    e = np.convolve(rv.level(x), np.ones(30) / 30, "same")
    gain = np.clip(np.median(e) / (e + 1e-6), .2, 3)
    return x * np.interp(np.arange(len(x)), np.arange(len(gain)) * 441, gain)


def clatter(x, keep=1.0):
    """
    La vaisselle sans les voix : ce qui tient une note (une voix, une musique) retiré, les
    chocs gardés (séparation harmonique / percussive, filtres médians)
    """
    from scipy.ndimage import median_filter
    from scipy.signal import istft, stft
    f, _, z = stft(x, RATE, nperseg=4096, noverlap=3072)
    power = np.abs(z)
    held = median_filter(power, (1, 41))
    struck = median_filter(power, (41, 1))
    mask = struck ** 2 / (struck ** 2 + (2.5 * held) ** 2 + 1e-12)
    # (la bande d'une voix : plus sévère)
    voice = (f > 90) & (f < 3500)
    mask[voice] = mask[voice] ** 1.6
    return istft(z * mask, RATE, nperseg=4096, noverlap=3072)[1][: len(x)] * keep


def take(one, files):
    x = rv.decode(files[one["fs"]], one.get("fx", ""))
    x = x[int(one.get("from", 0) * RATE): int(one.get("to", 1e4) * RATE)]
    if one.get("clatter"):
        x = clatter(x)
    k = 2 ** (one.get("pitch", 0) / 12)
    if k != 1:
        x = np.interp(np.arange(0, len(x) - 1, k), np.arange(len(x)), x)
    return x


def make_loop(layers, files, long, seed):
    total = np.zeros(int(long * RATE))
    for one in layers:
        x = take(one, files)
        if "every" in one:
            rng = np.random.default_rng(seed)
            cut = hits(x)
            y = np.zeros(len(total))
            steps = round(long / one["every"])
            for k in range(steps):
                c = cut[rng.integers(len(cut))] * rng.uniform(.55, 1)
                at = int((k + rng.uniform(-.12, .12)) * len(y) / steps) % len(y)
                y[(at + np.arange(len(c))) % len(y)] += c
        elif "grain" in one:
            y = grains(x, long, one["grain"], seed, one.get("calm", False))
        else:
            y = ring(even(x) if one.get("even") else x, long)
            y = np.tile(y, len(total) // len(y) + 1)[: len(total)] if len(y) < len(total) else y[: len(total)]
        total += y / (np.sqrt((y ** 2).mean()) + 1e-9) * one.get("gain", 1)
    return total


def tune(x, notes, beat):
    """L'air d'un son : la même prise, plus haute ou plus basse à chaque note"""
    cut = [np.interp(np.arange(0, len(x) - 1, 2 ** (note / 12)), np.arange(len(x)), x) for note in notes]
    step = int(beat * RATE)
    y = np.zeros(max(k * step + len(c) for k, c in enumerate(cut)))
    for k, c in enumerate(cut):
        y[k * step: k * step + len(c)] += c
    return y


def finish(x, file, loop):
    spectrum = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / RATE)
    heard = rv.level(np.fft.irfft(spectrum * (f / np.hypot(f, 250)), len(x)))
    x = x * 10 ** (-20 / 20) / np.sqrt((heard[heard > heard.max() * .1] ** 2).mean())
    x = np.where(np.abs(x) > .5, np.sign(x) * (.5 + .35 * np.tanh((np.abs(x) - .5) / .35)), x)
    if not loop:
        keep = np.nonzero(rv.level(x) > .002)[0]
        x = rv.fade(x[: (keep[-1] + 1) * 441], .08)
    # (une boucle : en flac, un mp3 ajoute un silence au début)
    file = file.with_suffix(".flac" if loop else ".mp3")
    codec = ["-ar", "24000", "-c:a", "flac", "-sample_fmt", "s16"] if loop else ["-c:a", "libmp3lame", "-q:a", "3"]
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
                    *codec, str(file)], input=x.astype(np.float32).tobytes(), check=True)
    return dict(file=file.name, long=round(len(x) / RATE, 2), peak=round(float(np.abs(x).max()), 2))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    RAW.mkdir(parents=True, exist_ok=True)
    only = set(sys.argv[1:]) - {"2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13"}
    sounds = [s for g in SOUNDS for s in g["sounds"]
              if "made" not in s and (not only or s["id"] in only)]
    every = [one for s in sounds for layers in s["versions"] for one in layers]
    files, cards = rv.freesound(sorted({one["fs"] for one in every}))
    path = OUT / "registre.json"
    register = json.loads(path.read_text()) if path.exists() else {}

    def make(job):
        s, k, layers = job
        file = OUT / f"{s['id']}-{'abc'[k]}"
        if s.get("loop"):
            x = make_loop(layers, files, s["loop"], k)
        else:
            parts = [rv.layer({**fs(one["fs"], one["long"]), **one}, files[one["fs"]]) for one in layers]
            x = np.zeros(max(map(len, parts)))
            for p in parts:
                x[: len(p)] += p
        done = finish(x, file, bool(s.get("loop")))
        if "tune" in s:
            done["air"] = finish(tune(x, s["tune"], s["beat"]), OUT / f"{file.name}-air", False)["file"]
        done["sources"] = [dict(**{"from": "Freesound"}, id=i, title=cards[str(i)]["name"],
                                author=cards[str(i)]["username"], url=f"https://freesound.org/s/{i}/",
                                licence="CC0", taken=str(date.today()))
                           for i in dict.fromkeys(one["fs"] for one in layers)]
        return s["id"], k, done

    jobs = [(s, k, layers) for s in sounds for k, layers in enumerate(s["versions"])]
    with ThreadPoolExecutor(4) as pool:
        for name, k, done in pool.map(make, jobs):
            if k == 0:
                register[name] = []
            register[name].append(done)
            print(done["file"], done["long"], "s, crête", done["peak"])
    path.write_text(json.dumps(register, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
