"""Les instruments de la musique jazz de l'île (src/app/engine/music/jazz/).

Des notes d'instruments enregistrés, toutes en CC0, coupées, mises au même niveau et
rangées bout à bout : un fichier par instrument, et leur carte (instruments.json).

    .venv/bin/python tools/music/instruments.py <dossier des originaux>

Les originaux (200 Mo) ne sont pas dans le dépôt ; où les reprendre :
- VSCO 2 Community Edition, Versilian Studios, CC0 1.0
  (https://github.com/sgossner/VSCO-2-CE) : dossier vsco/, « / » du chemin en « __ » ;
- Freesound, tout en CC0, dossier fs/, « <id>__<nom>.mp3 » :
  vibraphone d'atonia (une note sur trois, MIDI 53 à 89) : 116348, 116351, 116354, 116357, 116360, 116363, 116366, 116369, 116372, 116375, 116378,
  116381, 116384
  batterie jazz de soneproject : 459187, 459211, 459212, 459258, 459259, 459283, 459299, 459309, 459316
- le frottement des balais est calculé ici.
"""

import glob
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

RATE = 44_100
OUT = Path(__file__).resolve().parents[2] / "src/assets/music"
# Un silence avant chaque note : le jeu y cherche l'attaque (un mp3 se décale au décodage)
GAP = 0.08
NOTES = {n: i for i, n in enumerate("C C# D D# E F F# G G# A A# B".split())}

# instrument : (motif du fichier, durée gardée, décalage d'octave du nom, notes voulues)
PITCHED = {
    "basse": (r"Contrabass__Pizz__.*_Pizz_([A-G]#?)(\d)_v1_rr1", 1.9, 2, None),
    "trompette": (r"susvib__.*_susvib_([A-G]#?)(\d)_v1_rr1", 2.2, 2, None),
    "sourdine": (r"harmonM-sus_([A-G]#?)(\d)_v1_rr1", 2.8, 2, None),
    "clarinette": (r"susLong_([A-G]#?)(\d)_v1_rr1", 2.4, 2, range(50, 88)),
    "flute": (r"LDFlute_susvib_([A-G]#?)(\d)_v1_1", 2.4, 2, None),
    "harpe": (r"KSHarp_([A-G]#?)(\d)_mf", 2.4, 1, range(36, 90)),
}
DRUMS = {
    "ride": "ride2", "ride2": "brushride1", "pied": "hat36F8", "charley": "hat44G9",
    "tap": "snare03D4", "tap2": "snare18C_6", "claque": "snare15A_5",
    "kick": "kick25C7", "crash": "crash1",
}


def load(path):
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(RATE), "-"],
        capture_output=True, check=True,
    ).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    start = np.argmax(np.abs(x) > 0.02 * np.abs(x).max())
    return x[max(0, start - int(0.002 * RATE)):]


def pitch(x):
    """La hauteur MIDI mesurée (autocorrélation), pour corriger la justesse"""
    a = x[int(0.12 * RATE):int(0.12 * RATE) + 16_384]
    if len(a) < 8_000:
        a = x[:16_384]
    n = 1 << 16
    s = np.fft.irfft(np.abs(np.fft.rfft(a * np.hanning(len(a)), n)) ** 2)[: n // 2]
    lo, hi = RATE // 1_500, RATE // 38
    d = s[lo:hi] / s[0]
    top = d.max()
    for i in range(1, len(d) - 1):
        if d[i] > 0.86 * top and d[i] >= d[i - 1] and d[i] >= d[i + 1]:
            q = i + 0.5 * (d[i - 1] - d[i + 1]) / (d[i - 1] - 2 * d[i] + d[i + 1] + 1e-12)
            return 69 + 12 * np.log2(RATE / (q + lo) / 440)
    return None


def cut(x, seconds, fade=0.25):
    x = x[: int(seconds * RATE)].copy()
    n = min(len(x), int(fade * RATE))
    x[-n:] *= np.linspace(1, 0, n) ** 1.5
    return x


def level(x, target=0.1):
    """Le même volume à l'oreille : le moment le plus fort de la note (0,3 s), les aigus
    comptés un peu plus que les graves (une clarinette enfle après l'attaque)"""
    n = 1 << int(np.ceil(np.log2(len(x))))
    f = np.fft.rfftfreq(n, 1 / RATE)
    ear = 1 / np.sqrt(1 + (180 / np.maximum(f, 1)) ** 2) * (1 + 0.4 * (f > 1_500))
    heard = np.fft.irfft(np.fft.rfft(x, n) * ear, n)[: len(x)] ** 2
    w = min(len(x), int(0.3 * RATE))
    total = np.concatenate([[0], np.cumsum(heard)])
    return x / np.sqrt(np.max(total[w:] - total[:-w]) / w) * target


def write(name, notes):
    """Les notes bout à bout ; la carte : hauteur (ou nom), début et durée (s)"""
    at, parts, card = 0.0, [], []
    for key, x in notes:
        gap = np.zeros(int(GAP * RATE))
        card.append([key, round(at + GAP, 4), round(len(x) / RATE, 3)])
        parts += [gap, x]
        at += GAP + len(x) / RATE
    y = np.concatenate([*parts, np.zeros(int(0.1 * RATE))])
    peak = np.abs(y).max()
    y = y / peak * 0.89
    (OUT / f"{name}.mp3").unlink(missing_ok=True)
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
         "-c:a", "libmp3lame", "-b:a", "80k", str(OUT / f"{name}.mp3")],
        input=y.astype("<f4").tobytes(), check=True,
    )
    # le gain rend le niveau d'avant : tous les instruments à la même force
    return {"gain": round(peak / 0.89, 4), "notes": card}


def main(root):
    OUT.mkdir(parents=True, exist_ok=True)
    cards = {}
    for name, (pattern, seconds, octave, keep) in PITCHED.items():
        found = {}
        for path in sorted(glob.glob(f"{root}/vsco/*")):
            hit = re.search(pattern, path)
            if not hit:
                continue
            named = NOTES[hit[1]] + 12 * (int(hit[2]) + octave)
            if keep is not None and named not in keep:
                continue
            x = load(path)
            seen = pitch(x)
            if seen is not None and abs(seen - named) > 0.6:
                print(f"  {name} {hit[1]}{hit[2]} : nommée {named}, mesurée {seen:.2f}, le nom fait foi")
            key = seen if seen is not None and abs(seen - named) <= 0.6 else named
            found[named] = (round(key, 2), level(cut(x, seconds)))
        cards[name] = write(name, [found[k] for k in sorted(found)])
    vibes = {}
    for path in glob.glob(f"{root}/fs/*"):
        hit = re.search(r"/\d+__(\d\d)\.wav\.mp3$", path)
        if hit and int(hit[1]) % 3 == 2:
            x = load(path)
            vibes[int(hit[1])] = (round(pitch(x), 2), level(cut(x, 3.2)))
    cards["vibraphone"] = write("vibraphone", [vibes[k] for k in sorted(vibes)])
    piano = {}
    for path in glob.glob(f"{root}/vsco/*Player_dyn2_rr1_*"):
        midi = 21 + 2 * int(re.search(r"rr1_(\d+)", path)[1])
        if 36 <= midi <= 84 and (midi - 37) % 4 == 0:
            piano[midi] = (midi, level(cut(load(path), 2.6)))
    cards["piano"] = write("piano", [piano[k] for k in sorted(piano)])
    drums = []
    for key, file in DRUMS.items():
        x = load(glob.glob(f"{root}/fs/*__{file}.flac.mp3")[0])
        drums.append((key, cut(x / np.abs(x).max() * 0.8, 1.3 if key == "crash" else 0.7, 0.08)))
    for k in range(1, 4):
        x = load(glob.glob(f"{root}/vsco/*__shake{k}.wav")[0])
        drums.append((f"shaker{k}", cut(x / np.abs(x).max() * 0.8, 0.3, 0.08)))
    # le frottement des balais : un souffle filtré, en deux longueurs
    rng = np.random.default_rng(4_114)
    for k, seconds in (("frotte", 0.62), ("frotte2", 0.62)):
        n = int(seconds * RATE)
        noise = np.fft.rfft(rng.standard_normal(n))
        f = np.fft.rfftfreq(n, 1 / RATE)
        noise *= np.exp(-((np.log2(np.maximum(f, 1) / 2_700)) ** 2) / 0.9)
        x = np.fft.irfft(noise, n) * np.sin(np.pi * np.arange(n) / n) ** 1.3
        drums.append((k, x / np.abs(x).max() * 0.5))
    cards["batterie"] = write("batterie", drums)
    (OUT / "instruments.json").write_text(json.dumps(cards, separators=(",", ":")) + "\n")
    total = sum(p.stat().st_size for p in OUT.glob("*"))
    for name, card in cards.items():
        long = card["notes"][-1][1] + card["notes"][-1][2]
        print(f"{name:11s} {len(card['notes']):3d} notes {long:5.1f} s {(OUT / f'{name}.mp3').stat().st_size / 1024:5.0f} Ko")
    print(f"total {total / 1e6:.2f} Mo")


if __name__ == "__main__":
    main(sys.argv[1])
