"""Les petits thèmes du jeu, écrits ici et joués avec ses vrais instruments (CC0).

Trois fins de course (victoire, bien joué, raté) et un thème de boss, en plusieurs
versions à choisir à l'oreille ; et les airs des régions seuls, à donner à Suno.

    .venv/bin/python tools/music/themes.py <dossier de sortie>
    .venv/bin/python tools/music/themes.py src/assets/m4a --jeu   (les morceaux retenus)

Tout vient des notes enregistrées de src/assets/music (instruments.py) : aucun bruit
calculé (le joueur, 2026-12-26). Les tambours graves sont la vraie batterie, ralentie.
"""

import json
import subprocess
import sys
from pathlib import Path

import numpy as np

RATE = 44_100
ASSETS = Path(__file__).resolve().parents[2] / "src/assets/music"
CARDS = json.loads((ASSETS / "instruments.json").read_text())
STEPS = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
# force, côté (-1 à 1), part de la salle, extinction (s)
SEATS = {
    "basse": (0.52, -0.05, 0.05, 0.05),
    "batterie": (0.9, 0.1, 0.2, 0.1),
    "piano": (1.1, 0.25, 0.25, 0.14),
    "harpe": (1.1, 0.3, 0.4, 0.6),
    "vibraphone": (1.0, -0.2, 0.35, 0.4),
    "trompette": (1.05, 0.1, 0.3, 0.08),
    "sourdine": (1.2, 0.05, 0.4, 0.1),
    "clarinette": (1.2, -0.15, 0.3, 0.08),
    "flute": (1.0, -0.1, 0.4, 0.1),
}
_files = {}


def midi(name):
    step = STEPS[name[0]] + name.count("#") - name[1:].count("b")
    return step + 12 * (int(name[-1]) + 1)


def samples(instrument):
    if instrument not in _files:
        raw = subprocess.run(
            ["ffmpeg", "-v", "error", "-i", str(ASSETS / f"{instrument}.mp3"),
             "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"],
            check=True, capture_output=True).stdout
        _files[instrument] = np.frombuffer(raw, np.float32)
    return _files[instrument]


def tone(instrument, pitch, length, down=0):
    """Une note : la prise la plus proche, transposée, sans son attente"""
    card = CARDS[instrument]
    if isinstance(pitch, str):
        key, start, whole = next(n for n in card["notes"] if n[0] == pitch)
        rate = 2 ** (-down / 12)
    else:
        key, start, whole = min(card["notes"], key=lambda n: abs(n[0] - pitch))
        rate = 2 ** ((pitch - key) / 12)
    data = samples(instrument)
    first = max(0, int((start - 0.05) * RATE))
    cut = data[first:int((start + whole) * RATE)]
    head = np.abs(cut[:int(0.45 * RATE)])
    attack = int(np.argmax(head > head.max() * 0.04))
    cut = cut[max(0, attack - 80):]
    where = np.arange(0, len(cut) - 1, rate)
    out = np.interp(where, np.arange(len(cut)), cut) * card["gain"]
    release = SEATS[instrument][3]
    if not isinstance(pitch, str):
        held = int(length * RATE)
        if held < len(out):
            tail = np.arange(len(out) - held) / RATE
            out[held:] *= np.exp(-tail / release)
            out = out[:held + int(6 * release * RATE)]
    fade = min(len(out), 400)
    out[-fade:] *= np.linspace(1, 0, fade)
    return out


class Score:
    def __init__(self, bpm, beats, swing=0.5, seed=1):
        self.beat = 60 / bpm
        self.beats = beats
        self.swing = swing
        self.loose = np.random.default_rng(seed)
        self.dry = np.zeros((int((beats * self.beat + 4) * RATE), 2))
        self.wet = np.zeros_like(self.dry)

    def time(self, beat):
        whole = np.floor(beat + 1e-9)
        part = beat - whole
        if part <= 0.5:
            part *= self.swing / 0.5
        else:
            part = self.swing + (part - 0.5) * (1 - self.swing) / 0.5
        return (whole + part) * self.beat

    def hit(self, instrument, at, pitch, length=1, force=1.0, down=0):
        late = self.loose.normal(0, 0.003)
        start = max(0, int((self.time(at) + late) * RATE))
        note = tone(instrument, pitch, length * self.beat, down)
        note = note * force * self.loose.uniform(0.94, 1.04)
        gain, side, room, _ = SEATS[instrument]
        end = min(len(self.dry), start + len(note))
        note = note[:end - start] * gain
        both = np.stack([note * np.sqrt((1 - side) / 2),
                         note * np.sqrt((1 + side) / 2)], 1)
        self.dry[start:end] += both
        self.wet[start:end] += both * room

    def line(self, instrument, text, at=0, up=0, force=1.0):
        """« temps:note[+note]:durée[:force] », à partir du temps `at`"""
        for word in text.split():
            beat, notes, length, *own = word.split(":")
            for note in notes.split("+"):
                self.hit(instrument, at + float(beat), midi(note) + up,
                         float(length), force * (float(own[0]) if own else 1))

    def drums(self, text, at=0, force=1.0, down=0):
        for word in text.split():
            name, beats = word.split("=")
            for beat in beats.split(","):
                self.hit("batterie", at + float(beat), name, 1, force, down)

    def write(self, path, loop=False, drive=1.35, shelves=()):
        """La salle : quelques échos courts, sans bruit calculé ; `shelves` : le timbre de
        l'ensemble, (fréquence, dB en dessous, dB au-dessus), à phase nulle"""
        mix = self.dry.copy()
        for n, (delay, gain) in enumerate(
                [(0.023, 0.5), (0.037, 0.42), (0.053, 0.34), (0.079, 0.26),
                 (0.113, 0.19), (0.167, 0.13), (0.239, 0.08), (0.331, 0.05)]):
            d = int(delay * RATE)
            mix[d:] += (self.wet[:-d, ::-1] if n % 2 else self.wet[:-d]) * gain
        end = int(self.beats * self.beat * RATE)
        if loop:
            # (ce qui résonne après la fin revient au début : la boucle ne se coupe pas)
            tail = mix[end:]
            mix = mix[:end]
            mix[:len(tail)] += tail[:end]
        else:
            loud = np.nonzero(np.abs(mix).max(1) > 0.002)[0]
            mix = mix[:loud[-1] + 1]
            fade = min(len(mix), int(0.25 * RATE))
            mix[-fade:] *= np.linspace(1, 0, fade)[:, None]
        if shelves:
            tones = np.fft.rfftfreq(len(mix), 1 / RATE)
            shape = np.zeros(len(tones))
            for turn, under, over in shelves:
                share = 1 / (1 + (tones / turn) ** 2)
                shape += under * share + over * (1 - share)
            mix = np.fft.irfft(np.fft.rfft(mix, axis=0) * 10 ** (shape / 20)[:, None],
                               len(mix), axis=0)
        mix = np.tanh(mix / np.abs(mix).max() * drive) * 0.82
        path.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "2",
             "-i", "-", *(["-c:a", "pcm_s16le"] if path.suffix == ".wav"
                          else ["-c:a", "aac", "-b:a", "160k"]), str(path)],
            input=mix.astype(np.float32).tobytes(), check=True)
        return len(mix) / RATE


# ---------------------------------------------------------------- les trois fins


def win_a():
    """« Filature douce » en fanfare, qui finit en majeur"""
    s = Score(152, 16, 0.6, 11)
    s.drums("tap=0,.5,1 kick=0,2,3.5 claque=1,3 crash=0")
    s.line("trompette", "0:G4+D5:.45 .5:Bb4+F5:.45 1:D5+G5:.45 1.5:F5+Bb5:1.3 3:E5+G5:.45 3.5:D5+F5:.45")
    s.line("basse", "0:G2:.9 1:Bb2:.9 2:C3:.9 3:D3:.9")
    s.line("piano", "0:G3+Bb3+D4+F4:.4 1.5:C4+E4+Bb4:1")
    s.line("trompette", "4:Eb5+G4:.9 5:Eb5+G4:.4 5.5:F5+A4:1.3 7:F5+A4:.4 7.5:F#5+C5:.4")
    s.line("basse", "4:Eb2:1.3 5.5:F2:1.3 7:D2:.9")
    s.line("piano", "4:Eb4+G4+Bb4:1 5.5:F4+A4+C5:1.2")
    s.drums("kick=4,5.5,7 claque=5,7,7.25,7.5,7.75")
    s.line("trompette", "8:G5+B4+D5:3.6")
    s.line("basse", "8:G2:2.6")
    s.line("piano", "8:G3+B3+D4+A4:3")
    s.line("vibraphone", "8.5:G5:.4 9:B5:.4 9.5:D6:.4 10:G6:2", force=0.8)
    s.drums("crash=8 kick=8")
    return s


def win_b():
    """Une montée joyeuse, flûte et vibraphone, un dernier coup de cuivres"""
    s = Score(168, 16, 0.5, 12)
    for n, notes in enumerate(["G4 Bb4 D5 F5", "A4 C5 Eb5 G5", "B4 D5 F#5 A5"]):
        for k, note in enumerate(notes.split()):
            s.line("vibraphone", f"{n * 2 + k * .5}:{note}:.5")
            s.line("flute", f"{n * 2 + k * .5}:{note}:.4", up=12, force=.75)
    s.line("basse", "0:G2:.9 1:D3:.9 2:F2:.9 3:C3:.9 4:G2:.9 5:D3:.9")
    s.line("piano", "0.5:Bb3+D4+F4:.3 1.5:Bb3+D4+F4:.3 2.5:A3+C4+Eb4:.3 3.5:A3+C4+Eb4:.3 4.5:B3+D4+F#4:.3 5.5:B3+D4+F#4:.3")
    s.drums("kick=0,2,4 claque=1,3,5 ride=0,1,2,3,4,5 tap=5.5,5.75")
    s.line("trompette", "6:D5+G5:.4 6.5:D5+G5:.4 7.5:E5+A5:.4 8:D5+B5:3.4")
    s.line("trompette", "6:B4:.4 6.5:B4:.4 7.5:C5:.4 8:G4:3.4", force=.8)
    s.line("basse", "6:G2:.4 6.5:G2:.4 7.5:D2:.4 8:G2:2.6")
    s.line("piano", "8:G3+B3+D4+E4:3")
    s.drums("kick=6,6.5,7.5,8 crash=8 claque=7,7.5")
    return s


def win_c():
    """Question et réponse de big band, très balancée"""
    s = Score(138, 16, 0.64, 13)
    s.line("clarinette", "0:G4:.4 .5:Bb4:.4 1:D5:.4 1.5:F5:.9")
    s.line("trompette", "2.5:G4+Bb4+E5:.3 3:G4+Bb4+D5:.3")
    s.line("clarinette", "4:Bb4:.4 4.5:D5:.4 5:F5:.4 5.5:A5:.9")
    s.line("trompette", "6.5:A4+C5+F5:.3 7:A4+C5+F#5:.3")
    s.line("trompette", "8:B4+D5+G5:.3 9:B4+D5+G5:.3 9.5:D5+G5+B5:2.8")
    s.line("basse", "0:G2:.9 1:Bb2:.9 2:C3:.9 3:E3:.9 4:Eb3:.9 5:D3:.9 6:F2:.9 7:D2:.9 8:G2:.4 9:D2:.4 9.5:G2:2.4")
    s.line("piano", "1:Bb3+D4+F4:.3 5:G3+Bb3+D4:.3 9.5:G3+B3+E4+A4:2.6")
    s.drums("ride=0,1,1.5,2,3,3.5,4,5,5.5,6,7,7.5 pied=1,3,5,7 claque=2.5,3,6.5,7,8,9 kick=0,4,8,9.5 crash=9.5")
    return s


def well_a():
    """Vibraphone et sourdine, un clin d'œil"""
    s = Score(128, 12, 0.62, 21)
    s.line("vibraphone", "0:D5:.4 .5:F5:.4 1:D5:.4 1.5:C5:.4 2:Bb4:.9")
    s.line("sourdine", "2.5:C5:.4 3:D5:.4 3.5:G5:.9 5:E5:.4 5.5:G5:2")
    s.line("basse", "0:G2:.9 1:Bb2:.9 2:C3:.9 3:D3:.9 4:G2:.9 5.5:G2:2")
    s.line("piano", "1:Bb3+D4+F4:.3 3:C4+E4+Bb4:.3 5.5:G3+B3+E4:2")
    s.drums("ride=0,1,1.5,2,3,3.5,4 pied=1,3 kick=0,5.5 claque=5")
    return s


def well_b():
    """La clarinette sautille, la basse répond"""
    s = Score(140, 12, 0.6, 22)
    s.line("clarinette", "0:G4:.3 .5:D5:.3 1:Bb4:.3 1.5:F5:.6 2.5:E5:.3 3:C5:.3 3.5:E5:.3 4:D5:.8")
    s.line("basse", "0:G2:.4 1:D3:.4 2:C3:.4 3:G2:.4 4:G2:.4 5:D3:.3 5.5:F#3:.3 6:G3:1.4")
    s.line("piano", ".5:Bb3+D4:.2 1.5:Bb3+D4:.2 2.5:Bb3+E4:.2 3.5:Bb3+E4:.2 6:B3+D4+G4:1.6")
    s.line("clarinette", "6:B5:1.5", force=.8)
    s.drums("kick=0,2,4,6 tap=1,3,5,5.5 charley=.5,1.5,2.5,3.5")
    return s


def well_c():
    """Harpe et flûte : tranquille et content"""
    s = Score(112, 10, 0.5, 23)
    s.line("harpe", "0:G3:1 .25:D4:1 .5:Bb4:1 .75:D5:1 2:C4:1 2.25:G4:1 2.5:Bb4:1 2.75:E5:1 4:G3:3 4.12:D4:3 4.24:B4:3 4.36:E5:3 4.48:A5:3 4.6:B5:3")
    s.line("flute", "0:F5:.9 1:D5:.4 1.5:F5:.4 2:G5:1.4 3.5:A5:.4 4:B5:2.2")
    s.line("basse", "0:G2:1.8 2:C3:1.8 4:G2:2.5")
    return s


def lost_a():
    """La sourdine qui dégringole, et une dernière note de clarinette"""
    s = Score(104, 9, 0.5, 31)
    s.line("sourdine", "0:Bb4+D5:.8 1:A4+C#5:.8 2:Ab4+C5:.8 3:G4+B4:.5 3.5:F#4+Bb4:1.6")
    s.line("basse", "0:G2:.8 1:F#2:.8 2:F2:.8 3:E2:.5 3.5:Eb2:1.4")
    s.line("clarinette", "5.5:D4:.25 6:D3:.7")
    s.drums("tap2=0,1,2,3 kick=6")
    return s


def lost_b():
    """« Filature douce » qui trébuche, puis un gros « ploum »"""
    s = Score(120, 9, 0.6, 32)
    s.line("clarinette", "0:G4:.4 .5:Bb4:.4 1:D5:.4 1.5:C#5:.8 2.75:C5:.3 3.25:B4:.3 3.75:Bb4:.9")
    s.line("piano", "0:G3+Bb3:.3 1:G3+Bb3:.3 1.5:G3+Bb3:.7 5.5:C#2+D2:1.3")
    s.line("basse", "0:G2:.8 1:Bb2:.4 1.5:A2:.8 5.5:G1:1.4")
    s.drums("tap=0,1 claque=5.25 kick=5.5")
    return s


def lost_c():
    """La trompette commence une fanfare, et y renonce"""
    s = Score(126, 9, 0.5, 33)
    s.drums("tap=0,.25,.5,.75,1 kick=1")
    s.line("trompette", "1:G4+D5:.4 1.5:Bb4+F5:.4 2:D5+F#5:.9")
    s.line("sourdine", "3.5:D5:.5 4:C#5:.5 4.5:C5:.5 5:B4:1.5")
    s.line("basse", "1:G2:.4 1.5:G2:.4 2:Ab2:.8 5:E2:.4 6.5:Eb2:1")
    s.line("clarinette", "6.5:G3:1")
    return s


# ------------------------------------------- l'attente au classement, après chaque fin


def wait_win():
    """Après la fanfare : l'orchestre fait la fête, sans presser personne"""
    s = Score(126, 64, 0.62, 61)
    lines = ["G2:B2:D3:E3", "C3:E3:G3:Bb3", "G2:B2:D3:F3", "E2:G#2:B2:D3",
             "A2:C3:E3:G3", "D3:C3:A2:F#2", "G2:F2:E2:D2", "C3:C#3:D3:F#2"]
    chords = ["B3+D4+E4+A4", "Bb3+D4+E4+A4", "B3+D4+E4+A4", "G#3+D4+E4+B4",
              "G3+C4+E4+B4", "F#3+C4+E4+B4", "B3+D4+E4+A4", "C4+E4+F#4+A4"]
    for bar in range(16):
        at, n = bar * 4, bar % 8
        for k, note in enumerate(lines[n].split(":")):
            s.line("basse", f"{k}:{note}:.85", at)
        s.line("piano", f"{'.5' if n % 2 else '0'}:{chords[n]}:.4 2.5:{chords[n]}:.7", at, 0, .7)
        s.drums("ride=0,1,1.5,2,3,3.5 pied=1,3", at, .7)
        if n % 4 == 3:
            s.drums("claque=3,3.5", at, .5)
    tune = ["0:G4:.4 .5:B4:.4 1:D5:.4 1.5:F5:1.3 3:E5:.4 3.5:D5:.4", "0:Bb4:.4 .5:C5:2.2",
            "0:G4:.4 .5:B4:.4 1:D5:.4 1.5:G5:1.3 3:F5:.4 3.5:D5:.4", "0:E5:.4 .5:D5:.4 1:B4:1.8",
            "0:C5:.4 .5:E5:.4 1:G5:.4 1.5:B5:1.3 3:A5:.4 3.5:G5:.4", "0:F#5:.9 1:E5:.4 1.5:C5:1.6",
            "0:B4:.4 .5:D5:.4 1.5:G5:1.8", ""]
    for bar, text in enumerate(tune):
        s.line("vibraphone", text, bar * 4)
        s.line("trompette", text, (bar + 8) * 4, 0, .8)
        s.line("clarinette", text, (bar + 8) * 4, -12, .7)
    for bar in (1, 3, 5, 7):
        s.line("trompette", "2.5:D5+G4:.3 3.5:E5+A4:.3", bar * 4, 0, .55)
        s.line("vibraphone", "3:B5:.4 3.5:D6:.4", (bar + 8) * 4, 0, .6)
    return s


def wait_well():
    """Après le clin d'œil : vibraphone et trompette bouchée se donnent la réplique"""
    s = Score(108, 64, 0.6, 62)
    lines = ["G2:D3:F3:D3", "C3:G2:Bb2:B2", "G2:D3:F3:D3", "C3:E3:Eb3:D3",
             "Eb3:Bb2:G2:Bb2", "F2:C3:Eb3:E3", "G2:D3:F3:E3", "Eb3:Eb3:D3:F#2"]
    chords = ["Bb3+D4+F4+A4", "Bb3+D4+E4+A4", "Bb3+D4+F4+A4", "Bb3+D4+E4+G4",
              "G3+Bb3+D4+F4", "A3+C4+Eb4+G4", "Bb3+D4+F4+A4", "C4+F#4+A4"]
    for bar in range(16):
        at, n = bar * 4, bar % 8
        for k, note in enumerate(lines[n].split(":")):
            s.line("basse", f"{k}:{note}:.8", at, 0, .9)
        s.line("piano", f"1:{chords[n]}:.3 {'2.5' if n % 2 else '3'}:{chords[n]}:.5", at, 0, .6)
        s.drums("ride=0,2,3.5 pied=1,3", at, .55)
    asks = ["0:D5:.4 .5:F5:.4 1:D5:.4 1.5:C5:.4 2:Bb4:1.3", "", "0:D5:.4 .5:F5:.4 1:A5:.4 1.5:G5:1.6", "",
            "0:G5:.9 1:F5:.4 1.5:D5:1.3", "0:Eb5:.4 .5:F5:.4 1:G5:.4 1.5:A5:1.4", "0:F5:.4 .5:D5:.4 1:Bb4:.4 1.5:G4:1.6", ""]
    replies = ["", ".5:G4:.4 1:Bb4:.4 1.5:C5:1.6", "", ".5:E5:.4 1:D5:.4 1.5:C5:1.6", "", "", "", "0:G4:.4 .5:Bb4:.4 1:D5:.4 1.5:C5:.4 2:A4:1.4"]
    for bar in range(8):
        s.line("vibraphone", asks[bar], bar * 4)
        s.line("sourdine", replies[bar], bar * 4, 0, .8)
        s.line("clarinette", asks[bar], (bar + 8) * 4, 0, .75)
        s.line("vibraphone", replies[bar], (bar + 8) * 4, 12, .7)
    return s


def wait_lost():
    """Après la dégringolade : un petit blues penaud, plus drôle que triste"""
    s = Score(88, 48, 0.64, 63)
    roots = ["G2:G2:Bb2:B2", "C3:C3:Eb3:E3", "G2:Bb2:D3:Db3", "G2:F2:E2:Eb2",
             "C3:G2:Bb2:B2", "C3:Eb3:F3:F#3", "G2:D3:Bb2:G2", "E2:E2:G#2:B2",
             "Eb3:Eb3:D3:Db3", "D3:C3:A2:F#2", "G2:Bb2:C3:C#3", "D3:A2:F#2:D2"]
    chords = ["Bb3+D4+F4", "Bb3+E4+A4", "Bb3+D4+F4", "B3+F4+A4", "Bb3+E4+A4", "Bb3+Eb4+G4",
              "Bb3+D4+F4", "G#3+D4+F4", "G3+Bb3+Db4", "F#3+C4+Eb4", "Bb3+D4+F4", "F#3+C4+Eb4"]
    for bar in range(12):
        at = bar * 4
        for k, note in enumerate(roots[bar].split(":")):
            s.line("basse", f"{k}:{note}:.8", at)
        s.line("piano", f"1:{chords[bar]}:.3 3:{chords[bar]}:.3", at, 0, .65)
        s.drums("tap2=1,3 pied=1,3 ride=0,2", at, .5)
    s.line("sourdine", "0:Bb4:.4 .5:A4:.4 1:Ab4:.4 1.5:G4:1.8 4.5:G4:.4 5:Bb4:.4 5.5:C5:.9 6.5:Bb4:1", 0)
    s.line("clarinette", "2.5:D4:.4 3:F4:.4 3.5:D4:1.5", 8, 0, .8)
    s.line("sourdine", "0:Eb5:.4 .5:D5:.4 1:C5:.4 1.5:Bb4:1.8 4.5:C5:.4 5:Bb4:.4 5.5:G4:1.4", 16)
    s.line("clarinette", "2.5:D4:.4 3:Db4:.4 3.5:C4:.4 4:B3:1.5", 24, 0, .8)
    s.line("sourdine", "0:Db5:.9 1:C5:.4 1.5:Bb4:1.4 4:A4:.4 4.5:C5:.4 5:Eb5:.4 5.5:F#4:1.4", 32)
    s.line("clarinette", "0:G4:.4 .5:Bb4:.4 1:D5:.4 1.5:C#5:1.4 4:C5:.4 4.5:A4:.4 5:F#4:.4 5.5:D4:1.6", 40)
    return s


# ------------------------------------------------------------------- les boss

SLY = [
    "0:G4:.3 .5:Bb4:.3 1:D5:.3 1.5:F5:.8 3:E5:.3 3.5:D5:.3",
    "0:Bb4:.3 .5:C5:.3 1.5:C#5:.3 2:D5:1.2",
    "0:G5:.3 .5:F#5:.3 1:F5:.3 1.5:D5:.8 3:C#5:.3 3.5:D5:.3",
    "0:Ab4:.3 .5:Bb4:.3 1:C5:.3 1.5:B4:.3 2:G4:1.2",
]
# (le second air : sol mineur, mi bémol, fa, ré)
BRAVE = [
    ("G", "0:D5:1.4 1.5:G5:.4 2:F5:.4 2.5:D5:1.3", "G4+Bb4"),
    ("Eb", "0:Eb5:1.4 1.5:G5:.4 2:Bb5:1.8", "G4+Bb4"),
    ("F", "0:A5:.9 1:G5:.4 1.5:F5:.4 2:C5:1.8", "F4+A4"),
    ("D", "0:F#5:.9 1:A5:.4 1.5:G5:.4 2:F#5:.9 3:D5:.9", "F#4+C5"),
]


def boss(kind):
    """48 mesures en boucle : entrée, air malicieux, tous, coulisses, montée, air brave,
    l'air malicieux une tierce plus haut, et retour. a : Marche ; b : Galop (dernières phases)"""
    fast = kind == "b"
    s = Score(156 if fast else 136, 192, 0.5, 41 + fast)
    roots = [0, 0, -4, -2, 0, 0, 1, 1] if fast else [0, 0, 0, 1, 0, 0, 3, 2]

    def ground(bar, up=0):
        at, r = bar * 4, roots[bar % 8] + up
        if fast:
            s.line("basse", "0:G2:.4 .5:G2:.2 .75:G2:.2 1:G2:.4 1.5:Bb2:.4 2:G2:.4 2.5:G2:.2 2.75:G2:.2 3:Db3:.4 3.5:C3:.4", at, r)
            s.line("piano", "0:G1+G2:.4 1.5:Bb1+Bb2:.4 3:Db2+Db3:.4 3.5:C2+C3:.4", at, r, .75)
        else:
            s.line("basse", "0:G2:.8 1:G2:.4 1.5:G2:.4 2:Bb2:.8 3:Db3:.4 3.5:C3:.4", at, r)
            s.line("piano", "0:G1+G2:.8 2:Bb1+Bb2:.8 3:Db2+Db3:.4 3.5:C2+C3:.4", at, r, .8)

    def beat(bar, force=1.0):
        at = bar * 4
        if fast:
            s.drums("kick=0,.75,2,2.75 claque=1,3", at, .9 * force)
            s.drums("tap2=0,1.5,2,3.5", at, force, 9)
        else:
            s.drums("kick=0,1.5,2 claque=3", at, .85 * force)
            s.drums("tap2=0,1,1.5,2,3,3.5", at, 1.1 * force, 10)

    def roll(bar):
        s.drums("tap2=2,2.25,2.5,2.75,3,3.25,3.5,3.75", bar * 4, 1.0, 7)

    for bar in (*range(16), *range(36, 48)):
        up = 3 if 36 <= bar < 44 else 0
        ground(bar, up)
        beat(bar)
        if bar % 4 == 0:
            s.drums("crash=0", bar * 4, .45)
        if bar % 4 == 3:
            roll(bar)
        if bar >= 4 and bar % 2 == 0:
            s.line("trompette", "0:G3+D4+G4:.5 .75:G3+D4+G4:.4 1.5:Bb3+F4:.9", bar * 4,
                   roots[bar % 8] + up, .85)
    for n, text in enumerate(SLY):
        s.line("clarinette", text, (4 + n) * 4, 0, 1.7)
        s.line("clarinette", text, (12 + n) * 4, -12, 1.2)
        s.line("flute", text, (12 + n) * 4, 12, .9)
        s.line("trompette", text, (12 + n) * 4, 0, 1.1)
        # (une tierce plus haut : l'un demande, tous répondent)
        s.line("clarinette", text, (36 + n) * 4, 3, 1.6)
        s.line("trompette", text, (40 + n) * 4, 3, 1.1)
        s.line("flute", text, (40 + n) * 4, 15, .8)
    for bar in (8, 9, 10, 11):
        s.line("trompette", "0:G4+D5:1.4 1.5:Bb4+F5:.4 2:Db5+G5:1.6", bar * 4, roots[bar % 8], .9)

    # les coulisses : presque rien, on entend qu'il prépare quelque chose
    for bar in range(16, 24):
        at, low = bar * 4, [0, 0, -4, -4, 1, 1, -5, -5][bar - 16]
        s.line("basse", "0:G2:.3 1.5:G2:.3 2:Bb2:.3", at, low)
        s.drums("tap2=0,1.5,2", at, .6, 11)
        s.drums("pied=1,3", at, .7)
    s.line("harpe", "0:G3:1 .5:Bb3:1 1:D4:1 1.5:G4:1 4:G3:1 4.5:Bb3:1 5:Db4:1 5.5:G4:1 8:Eb3:1 8.5:G3:1 9:Bb3:1 9.5:Eb4:1 12:Eb3:1 12.5:G3:1 13:A3:1 13.5:Eb4:1", 64, 0, .9)
    s.line("clarinette", "2.5:D4:.3 3:Db4:.3 3.5:D4:.3 6.5:F4:.3 7:E4:.3 7.5:D4:.3 10.5:Bb3:.3 11:B3:.3 11.5:C4:.3 14.5:Eb4:.3 15:D4:.3 15.5:C4:.3", 64, 0, 1.4)
    s.line("vibraphone", "0:Ab4:.9 1:C5:.4 1.5:Eb5:1.5 4:Ab4:.9 5:C5:.4 5.5:F5:1.5 8:F#4:.9 9:A4:.4 9.5:C5:1.5 12:F#4:.4 12.5:A4:.4 13:C5:.4 13.5:Eb5:1.8", 80, 0, .9)
    # la montée
    for n in range(4):
        at = (24 + n) * 4
        s.line("trompette", "0:G4+D5:.3 1:G4+D5:.3 2:G4+D5:.3 2.5:G4+D5:.3 3:G4+D5:.3 3.5:G4+D5:.3", at, n, .6 + n * .15)
        s.line("basse", "0:G2:.4 .5:G2:.4 1:G2:.4 1.5:G2:.4 2:G2:.4 2.5:G2:.4 3:G2:.4 3.5:G2:.4", at, n)
        s.drums("kick=0,1,2,3", at, .8)
        s.drums("tap2=0,.5,1,1.5,2,2.5,3,3.5", at, .6 + n * .15, 8)
    roll(27)
    # l'air brave, deux fois
    for n in range(8):
        root, text, held = BRAVE[n % 4]
        at = (28 + n) * 4
        s.line("trompette", text, at, 0, 1.2)
        s.line("trompette", f"0:{held}:.4 .75:{held}:.4 1.5:{held}:.4 3:{held}:.4", at, 0, .5)
        if n >= 4:
            s.line("flute", text, at, 12, .8)
        for k in ("0", "1", "2", "3") if not fast else ("0", ".5", "1", "1.5", "2", "2.5", "3", "3.5"):
            s.line("basse", f"{k}:{root}{3 if root in ('D', 'Eb') else 2}:.4", at)
        s.line("piano", f"0:{root}2+{root}3:.8 2:{root}2+{root}3:.8", at, 0, .7)
        beat(28 + n)
        if n % 4 == 0:
            s.drums("crash=0", at, .5)
    roll(35)
    # le retour : tous ensemble, vers le début
    s.line("trompette", "0:G4+G5:.4 .5:F#4+F#5:.4 1:F4+F5:.4 1.5:D4+D5:1.4 4:Db4+Db5:.4 4.5:D4+D5:.4 5.5:G4+G5:1.4 8:G4+G5:.4 8.5:F#4+F#5:.4 9:F4+F5:.4 9.5:D4+D5:1.4 12:C5+F#4:.4 13:C5+F#4:.4 14:D5+F#4:1.6", 176, 0, .85)
    return s


# --------------------------------------------------- les airs des régions, pour Suno

AIRS = {
    "coeur": (150, "trompette", "vibraphone",
              "0:G4:.5 .5:Bb4:.5 1:D5:.5 1.5:F5:1.5 3:E5:.5 3.5:D5:.5",
              "0:Bb4:.5 .5:C5:2.5"),
    "jardins": (152, "flute", "harpe",
                "0:F5:1 1:D5:.5 1.5:Bb4:.5 2:G4:1 3:Bb4:1", "0:D5:1.5 1.5:C5:1.5"),
    "grand-nord": (148, "clarinette", "trompette",
                   "0:G4:1 1:C5:.5 1.5:D5:.5 2:G5:2", "0:F5:.5 .5:Bb4:.5 1:C5:2"),
    "feu": (158, "trompette", "clarinette",
            "0:D5:.5 .5:C#5:.5 1:D5:.5 2:F5:.5 2.5:D5:.5 3.5:Bb4:.5",
            "0:C5:.5 1:Bb4:.5 1.5:C5:1"),
    "sables": (150, "sourdine", "clarinette",
               "0:G4:1 1:Bb4:.5 1.5:G4:.5 2:D5:1 3:C#5:.5 3.5:D5:.5",
               "0:Bb4:.5 .5:C5:2"),
}


def air(name):
    bpm, lead, second, one, two = AIRS[name]
    s = Score(bpm, 64, 0.5, 51)
    # (l'air quatre fois, une quarte plus haut, et retour)
    for n, up in enumerate([0, 0, 0, 0, 5, 5, 0, 0]):
        at = n * 8
        s.line(lead, one, at, up)
        s.line(lead, two, at + 4, up)
        if n % 2:
            s.line(second, one, at, up - 12, .6)
            s.line(second, two, at + 4, up - 12, .6)
        if n:
            low = up if up == 0 else -7
            s.line("basse", "0:G2:.4 .5:G2:.4 1.5:Bb2:.4 2:D3:.9 3:F3:.4 3.5:D3:.4 4:C3:.4 4.5:C3:.4 5.5:E3:.4 6:G3:.9 7:E3:.4 7.5:F#3:.4", at, low)
            s.line("piano", ".5:Bb3+D4+F4:.3 1.5:Bb3+D4+F4:.3 3:Bb3+D4+F4:.3 4.5:Bb3+D4+E4:.3 5.5:Bb3+D4+E4:.3 7:Bb3+D4+E4:.3", at, up, .8)
            s.drums("kick=0,1.5,2,4,5.5,6 claque=1,3,5,7 charley=0,.5,1,1.5,2,2.5,3,3.5,4,4.5,5,5.5,6,6.5,7,7.5", at, .75)
    return s


def game(out):
    """Les morceaux retenus, pour le jeu (src/assets/m4a), et leurs boucles (s) : à
    recopier dans src/app/engine/music/library/music-catalog.ts. Chaque fichier dépasse
    un peu la fin de sa boucle : elle se referme sans trou, quel que soit le codage."""
    over, tail = 0.2, 4.5
    for name, version, last, title in (("win", "a", 11, "la-fete-continue"),
                                       ("well", "a", 7.5, "la-replique"),
                                       ("lost", "a", 7, "petit-blues-penaud")):
        first, then = globals()[f"{name}_{version}"](), globals()[f"wait_{name}"]()
        one, two = out / f"{title}-1.wav", out / f"{title}-2.wav"
        first.write(one)
        long = then.write(two, True)
        late = int(last * first.beat * 1000)
        start = late / 1000 + tail
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-i", str(one), "-stream_loop", "1", "-i", str(two),
             "-filter_complex",
             f"[1]volume=0.6,adelay={late}:all=1[w];[0][w]amix=inputs=2:normalize=0:duration=longest,"
             f"atrim=0:{start + long + over},alimiter=limit=0.95:level=0",
             "-c:a", "aac", "-b:a", "160k", str(out / f"{title}.m4a")], check=True)
        one.unlink()
        two.unlink()
        print(title, "boucle", round(start, 3), round(start + long, 3))
    for version, title in (("a", "marche"), ("b", "galop")):
        wav = out / f"{title}-1.wav"
        long = boss(version).write(wav, True)
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-stream_loop", "1", "-i", str(wav),
             "-af", f"atrim=0:{long + over}", "-c:a", "aac", "-b:a", "160k",
             str(out / f"{title}.m4a")], check=True)
        wav.unlink()
        print(title, "boucle", 0.1, round(0.1 + long, 3))


def main():
    out = Path(sys.argv[1])
    if "--jeu" in sys.argv:
        game(out)
        return
    for name in ("win", "well", "lost"):
        for version in "abc":
            score = globals()[f"{name}_{version}"]()
            print(name, version, round(score.write(out / f"{name}-{version}.m4a"), 1))
    for name, version, last in (("win", "a", 11), ("well", "a", 7.5), ("lost", "a", 7)):
        first, then = globals()[f"{name}_{version}"](), globals()[f"wait_{name}"]()
        print("attente", name, round(then.write(out / f"wait-{name}.m4a", True), 1))
        # (à l'écoute : la fin, puis l'attente qui entre sur le temps)
        first.write(out / f"suite-{name}.wav")
        then.write(out / f"suite-{name}-wait.wav", True)
        late = int(last * first.beat * 1000)
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-i", str(out / f"suite-{name}.wav"),
             "-stream_loop", "1", "-i", str(out / f"suite-{name}-wait.wav"), "-filter_complex",
             f"[1]volume=0.6,adelay={late}:all=1[w];[0][w]amix=inputs=2:normalize=0,atrim=0:55,"
             "afade=t=out:st=52:d=3,alimiter=limit=0.95:level=0", "-c:a", "aac", "-b:a", "160k",
             str(out / f"suite-{name}.m4a")], check=True)
        for extra in ("", "-wait"):
            (out / f"suite-{name}{extra}.wav").unlink()
    for version in "ab":
        print("boss", version, round(boss(version).write(out / f"boss-{version}.m4a", True), 1))
    for name in AIRS:
        print("air", name, round(air(name).write(out / f"suno-{name}.wav"), 1))


if __name__ == "__main__":
    main()
