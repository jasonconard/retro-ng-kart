"""Les thèmes de course provisoires, un par grande région, joués avec les instruments du jeu.

    .venv/bin/python tools/music/race_themes.py <dossier> [thème…]
    .venv/bin/python tools/music/race_themes.py src/assets/m4a --jeu   (les retenus)

Un fichier par thème et par habillage : course-<thème>-a à -f (voir `WAYS` et `KEYS`) ;
`--def` : ceux-là seulement.

Chacun part de l'air de sa région (jazz/tunes.ts, MOTIFS) et a quatre idées : l'air (A), sa
reprise qui conclut (A2), un refrain (B), un solo (S). Soixante mesures qui bouclent :
entrée, A, A2, B, S, montée, B, A2 un ton plus haut, retour. Tout est écrit en sol mineur,
puis transposé (`key`). Une mesure : « note/durée », r = silence ; `check` la vérifie.
"""

import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from themes import STEPS, Score, midi

LOUDNESS = -16.0
# au-dessus de la fondamentale : ce que joue l'accompagnement ; ce que l'air peut tenir
CHORDS = {
    "m7": ([3, 7, 10, 14], {0, 2, 3, 5, 7, 9, 10}),
    "7": ([4, 7, 10, 14], {0, 2, 4, 7, 9, 10}),
    "7b9": ([4, 7, 10, 13], {0, 1, 4, 7, 10}),
    "7sus": ([5, 7, 10, 14], {0, 2, 5, 7, 9, 10}),
    "maj7": ([4, 7, 11, 14], {0, 2, 4, 6, 7, 9, 11}),
    "m7b5": ([3, 6, 10, 12], {0, 3, 5, 6, 8, 10}),
}


def chord(symbol):
    size = 2 if len(symbol) > 1 and symbol[1] in "b#" else 1
    name, kind = symbol[:size], symbol[size:]
    root = STEPS[name[0]] + name.count("#") - name[1:].count("b")
    return root % 12, kind


def notes(bar):
    at, out = 0.0, []
    for word in bar.split():
        name, length = word.split("/")
        if name != "r":
            out.append((at, midi(name), float(length)))
        at += float(length)
    assert abs(at - 4) < 1e-9, f"{at} temps : {bar}"
    return out


def bars(text):
    return [b.strip() for b in text.strip().split("|")]


THEMES = {
    "coeur": {
        "bpm": 150, "swing": 0.5, "key": 0, "seed": 101,
        "lead": "trompette", "second": "clarinette", "solo": "vibraphone",
        "A": ("Gm7 C7 Gm7 C7 Ebmaj7 F7 Gm7 D7", """
            G4/.5 Bb4/.5 D5/.5 F5/1.5 E5/.5 D5/.5 | Bb4/.5 C5/2 r/.5 D5/.5 E5/.5 |
            G4/.5 Bb4/.5 D5/.5 G5/1.5 F5/.5 D5/.5 | E5/.5 D5/.5 C5/1.5 r/.5 Bb4/.5 C5/.5 |
            D5/1.5 Bb4/.5 G4/.5 Bb4/.5 D5/1 | C5/1.5 A4/.5 F4/.5 A4/.5 C5/1 |
            D5/.5 D5/.5 r/.5 F5/.5 G5/1 F5/.5 D5/.5 | F#5/1.5 D5/.5 C5/.5 A4/.5 F#4/1"""),
        "end": ("D7 Gm7", "A5/.5 F#5/.5 D5/.5 C5/.5 A4/.5 C5/.5 D5/1 | G5/2.5 r/1.5"),
        "B": ("Bbmaj7 Ebmaj7 Cm7 F7 Bbmaj7 G7 Cm7 D7", """
            F5/1 D5/.5 F5/1 Bb5/1.5 | G5/1.5 F5/.5 Eb5/.5 D5/.5 Bb4/1 |
            C5/.5 D5/.5 Eb5/.5 G5/1.5 F5/.5 Eb5/.5 | C5/1.5 A4/.5 C5/2 |
            F5/1 D5/.5 F5/1 A5/1.5 | B4/.5 D5/.5 F5/.5 A5/1.5 G5/.5 F5/.5 |
            Eb5/.5 G5/.5 Bb5/1 G5/.5 F5/.5 Eb5/1 | A5/1 F#5/.5 D5/.5 C5/2"""),
        "S": ("Gm7 C7 Gm7 C7 Ebmaj7 F7 Am7b5 D7b9", """
            r/1 D5/.5 F5/.5 G5/.5 r/.5 Bb5/1 | A5/.5 G5/.5 E5/.5 C5/1.5 r/1 |
            r/.5 Bb4/.5 C5/.5 C#5/.5 D5/.5 F5/.5 D5/.5 C5/.5 | E5/1 r/.5 G4/.5 Bb4/.5 C5/1.5 |
            G5/.5 F5/.5 D5/.5 Bb4/.5 G4/.5 Bb4/.5 D5/1 | A5/.5 G5/.5 Eb5/.5 C5/.5 A4/.5 C5/.5 Eb5/1 |
            G5/.5 Eb5/.5 C5/.5 A4/.5 G4/1 r/1 | A4/.5 C5/.5 Eb5/.5 F#5/.5 A5/2"""),
        # funk : la basse saute à l'octave, la caisse claire sur 2 et 4
        "bass": "0:R:.4 .75:R:.2 1.5:8:.4 2:R:.4 2.5:7:.4 3:5:.4 3.5:a:.4",
        "comp": "0.5:.25 1.5:.4 2.75:.2 3.5:.3", "stabs": "1.5:.3 3.5:.3",
        "drums": "kick=0,.75,2,2.75 claque=1,3", "hats": "charley=0,.5,1,1.5,2,2.5,3 tap=1.75,3.75",
        "calm": "kick=0,2.5 pied=1,3 ride=0,1,1.5,2,3",
    },
    "jardins": {
        "bpm": 152, "swing": 0.5, "key": 2, "seed": 102,
        "lead": "flute", "second": "clarinette", "solo": "harpe", "arp": "harpe",
        "A": ("Gm7 C7 Fmaj7 Bbmaj7 Ebmaj7 Cm7 D7sus D7", """
            F5/1 D5/.5 Bb4/.5 G4/1 Bb4/1 | D5/1.5 C5/1.5 r/1 | E5/1 C5/.5 A4/.5 F4/1 A4/1 |
            C5/1.5 Bb4/1.5 r/1 | G5/1 F5/.5 D5/.5 Bb4/1 D5/1 | Eb5/1.5 D5/.5 C5/.5 Bb4/.5 G4/1 |
            A4/.5 C5/.5 D5/1.5 E5/.5 G5/1 | F#5/2 D5/1 r/1"""),
        "end": ("D7 Gm7", "A4/.5 C5/.5 D5/.5 F#5/.5 A5/1 F#5/1 | G5/2.5 r/1.5"),
        "B": ("Ebmaj7 F7 Dm7 Gm7 Ebmaj7 F7 Bbmaj7 D7", """
            Bb5/1.5 G5/.5 F5/.5 Eb5/.5 D5/1 | C5/1 Eb5/.5 F5/.5 A5/2 | A5/1.5 F5/.5 D5/.5 C5/.5 A4/1 |
            Bb4/1 D5/.5 F5/.5 G5/2 | G5/.5 F5/.5 D5/.5 Bb4/.5 G4/1 Bb4/1 |
            A4/.5 C5/.5 Eb5/.5 F5/.5 A5/1 C6/1 | Bb5/1 F5/.5 D5/.5 Bb4/1 D5/1 | C5/1 A4/.5 C5/.5 F#5/2"""),
        "S": ("Gm7 Gm7 Ebmaj7 Ebmaj7 Cm7 F7 D7sus D7", """
            G4/.5 Bb4/.5 D5/.5 F5/.5 G5/.5 F5/.5 D5/.5 Bb4/.5 | C5/.5 D5/.5 F5/1 D5/.5 C5/.5 Bb4/1 |
            G4/.5 Bb4/.5 D5/.5 G5/.5 Bb5/.5 G5/.5 D5/.5 Bb4/.5 | F5/1.5 D5/.5 Bb4/1 r/1 |
            Eb5/.5 D5/.5 C5/.5 Bb4/.5 G4/.5 Bb4/.5 C5/.5 Eb5/.5 | F5/.5 Eb5/.5 C5/.5 A4/.5 C5/.5 Eb5/.5 F5/.5 A5/.5 |
            G5/1 D5/.5 C5/.5 A4/1 r/1 | D5/.5 F#5/.5 A5/.5 C6/.5 A5/2"""),
        "bass": "0:R:.9 1.5:5:.4 2:8:.4 2.5:5:.4 3.5:a:.4",
        "comp": "0:.3 1.5:.3 3:.3", "stabs": "3:.3 3.5:.3",
        "drums": "kick=0,1.5,2.5 tap=1,3", "hats": "shaker1=0,1,2,3 shaker2=.5,1.5,2.5,3.5 tap2=3.5",
        "calm": "kick=0,2.5 tap2=1,3 shaker2=.5,1.5,2.5,3.5",
    },
    "grand-nord": {
        "bpm": 148, "swing": 0.6, "key": -3, "seed": 103,
        "lead": "trompette", "second": "clarinette", "solo": "flute", "front": 1.35,
        "A": ("Gm7 C7 Ebmaj7 F7 Gm7 C7 Ebmaj7 D7sus", """
            G4/1 C5/.5 D5/.5 G5/2 | F5/.5 Bb4/.5 C5/2 r/1 | G4/1 C5/.5 D5/.5 Bb5/2 | A5/.5 G5/.5 F5/2 r/1 |
            D5/1 G5/.5 A5/.5 Bb5/1 A5/.5 G5/.5 | E5/1 G5/.5 E5/.5 C5/1 r/1 |
            Eb5/1 D5/.5 Bb4/.5 G4/1 Bb4/1 | C5/1 D5/3"""),
        "end": ("D7 Gm7", "A4/1 C5/.5 D5/.5 F#5/1 A5/1 | G5/3 r/1"),
        "B": ("Ebmaj7 Bbmaj7 F7 Gm7 Ebmaj7 Bbmaj7 Cm7 D7", """
            G5/2 Bb5/1 G5/1 | F5/2 D5/1 Bb4/1 | C5/1.5 D5/.5 Eb5/1 F5/1 | D5/3 r/1 |
            G5/2 Bb5/1 C6/1 | D6/2 Bb5/1 F5/1 | G5/1 Eb5/1 C5/1 D5/1 | F#5/3 r/1"""),
        "S": ("Gm7 Gm7 F7 F7 Ebmaj7 Ebmaj7 D7 D7", """
            r/1 G4/.5 Bb4/.5 D5/1 C5/.5 Bb4/.5 | C5/1 D5/2 r/1 | r/1 F4/.5 A4/.5 C5/1 Eb5/1 |
            D5/.5 C5/.5 A4/2 r/1 | r/1 G4/.5 Bb4/.5 Eb5/1 F5/1 | G5/1 F5/.5 D5/.5 Bb4/2 |
            A4/.5 C5/.5 D5/.5 F#5/.5 A5/1 F#5/1 | D5/1 C5/1 A4/2"""),
        # des tambours de peau, et des quintes de cor dessous
        "bass": "0:R:.9 1:R:.4 1.5:5:.4 2:8:.9 3:5:.4 3.5:a:.4",
        "comp": "0:.5 2:.5 3.5:.3", "stabs": "0:.7 1.5:.3 2:1", "fifths": True,
        "drums": "kick=0,2 claque=1,3", "hats": "ride=0,1,1.5,2,3,3.5", "skins": "tap2=0,1.5,2,3.5",
        "calm": "kick=0 pied=1,3", "calmskins": "tap2=0,1,1.5,2.5,3",
    },
    "feu": {
        "bpm": 158, "swing": 0.5, "key": 2, "seed": 104,
        "lead": "trompette", "second": "flute", "solo": "clarinette", "front": 1.3,
        "A": ("Gm7 C7 Gm7 C7 Cm7 F7 Am7b5 D7b9", """
            D5/.5 C#5/.5 D5/.5 r/.5 F5/.5 D5/.5 r/.5 Bb4/.5 | C5/.5 r/.5 Bb4/.5 C5/1.5 r/1 |
            D5/.5 C#5/.5 D5/.5 r/.5 G5/.5 F5/.5 r/.5 D5/.5 | E5/.5 r/.5 D5/.5 E5/.5 C5/1 r/1 |
            G5/.5 F#5/.5 G5/.5 r/.5 Eb5/.5 C5/.5 r/.5 D5/.5 | Eb5/.5 r/.5 C5/.5 A4/.5 F4/1 r/1 |
            Eb5/.5 D5/.5 C5/.5 r/.5 A4/.5 C5/.5 Eb5/.5 G5/.5 | F#5/1 Eb5/.5 C5/.5 A4/1 r/1"""),
        "end": ("D7b9 Gm7", "F#5/.5 r/.5 A5/.5 F#5/.5 Eb5/.5 C5/.5 A4/.5 F#4/.5 | G4/.5 r/.5 G5/2 r/1"),
        "B": ("Ebmaj7 D7 Gm7 G7 Cm7 F7 Bbmaj7 D7", """
            G5/1.5 Bb5/1.5 G5/1 | F#5/1.5 A5/1.5 F#5/1 | F5/1.5 D5/.5 Bb4/1 D5/1 | F5/1.5 D5/.5 B4/2 |
            Eb5/1.5 G5/1.5 C5/1 | Eb5/1.5 F5/1.5 A4/1 | D5/.5 F5/.5 Bb5/1.5 A5/.5 F5/1 |
            F#5/.5 r/.5 F#5/.5 r/.5 C5/1 A4/1"""),
        "S": ("Gm7 C7 Gm7 C7 Ebmaj7 D7b9 Gm7 D7b9", """
            r/.5 G4/.5 r/.5 Bb4/.5 C5/.5 C#5/.5 D5/1 | r/.5 E5/.5 r/.5 G5/.5 E5/.5 D5/.5 C5/1 |
            r/.5 D5/.5 r/.5 F5/.5 G5/.5 Bb5/.5 G5/1 | r/.5 Bb5/.5 A5/.5 G5/.5 E5/1 r/1 |
            G5/.5 F5/.5 Eb5/.5 D5/.5 Bb4/1 G4/1 | F#4/.5 A4/.5 C5/.5 Eb5/.5 F#5/1 A5/1 |
            Bb5/.5 A5/.5 G5/.5 F5/.5 D5/.5 C5/.5 Bb4/1 | A4/.5 C5/.5 Eb5/.5 F#5/.5 A5/1 r/1"""),
        # latin : la basse anticipe, le piano syncope, les peaux répondent
        "bass": "0:R:.4 1.5:5:.4 2:8:.4 3:5:.4 3.5:a:.4",
        "comp": "0:.25 .5:.25 1.5:.25 2.5:.25 3.5:.25", "stabs": "0:.25 1.5:.25 2.5:.4",
        "drums": "kick=0,1.5,2,3.5 claque=3", "hats": "ride=0,.5,1.5,2,2.5,3.5",
        "skins": "tap=1,1.5,2.75,3,3.5", "calm": "kick=0,1.5,2,3.5 shaker1=0,1,2,3 shaker2=.5,1.5,2.5,3.5",
        "calmskins": "tap=.75,1,2.5,3,3.5",
    },
    "sables": {
        "bpm": 150, "swing": 0.54, "key": 0, "seed": 105,
        "lead": "sourdine", "second": "clarinette", "solo": "clarinette", "arp": "harpe", "front": 1.25,
        "A": ("Gm7 C7 Gm7 Abmaj7 Gm7 C7 Abmaj7 D7b9", """
            G4/1 Bb4/.5 G4/.5 D5/1 C#5/.5 D5/.5 | Bb4/.5 C5/2 r/1.5 | G4/1 Bb4/.5 G4/.5 F5/1 Eb5/.5 D5/.5 |
            Eb5/.5 C5/2 r/1.5 | D5/1 F5/.5 D5/.5 G5/1 F#5/.5 G5/.5 | E5/.5 D5/.5 C5/1.5 r/.5 Bb4/.5 G4/.5 |
            Ab4/1 C5/.5 Ab4/.5 Eb5/1 D5/.5 C5/.5 | F#4/.5 A4/.5 C5/.5 Eb5/.5 D5/2"""),
        "end": ("D7b9 Gm7", "C5/.5 Eb5/.5 D5/.5 C5/.5 A4/1 F#4/1 | G4/2 r/2"),
        "B": ("Ebmaj7 Ebmaj7 Dm7 Dm7 Cm7 Cm7 Abmaj7 D7", """
            G5/1.5 F5/.5 D5/1 Bb4/1 | D5/.5 F5/.5 G5/2 r/1 | F5/1.5 D5/.5 C5/1 A4/1 | C5/.5 D5/.5 F5/2 r/1 |
            Eb5/1.5 D5/.5 C5/1 G4/1 | Bb4/.5 C5/.5 Eb5/2 r/1 | C5/.5 Eb5/.5 G5/.5 Ab5/.5 G5/1 Eb5/1 |
            D5/.5 C#5/.5 D5/.5 F#5/.5 A5/2"""),
        "S": ("Gm7 Gm7 Abmaj7 Abmaj7 Gm7 Gm7 Abmaj7 D7b9", """
            r/1 D5/.5 C#5/.5 D5/1 F5/1 | D5/.5 C5/.5 Bb4/.5 G4/1.5 r/1 | r/1 Eb5/.5 D5/.5 Eb5/1 G5/1 |
            Eb5/.5 C5/.5 Ab4/2 r/1 | r/.5 G4/.5 Bb4/.5 D5/.5 G5/1 F5/.5 D5/.5 | C5/.5 C#5/.5 D5/2 r/1 |
            Ab5/.5 G5/.5 Eb5/.5 C5/.5 Ab4/1 C5/1 | Eb5/.5 D5/.5 C5/.5 A4/.5 F#4/1 r/1"""),
        "bass": "0:R:.4 .5:R:.3 1.5:8:.4 2.5:7:.3 3:5:.4 3.5:a:.4",
        "comp": "1.5:.25 3:.3", "stabs": "2.5:.25 3:.25 3.5:.25",
        # le rythme d'une darbouka : doum tak-a-tak doum tak
        "drums": "kick=0,2 claque=3", "hats": "shaker1=0,1,2,3 shaker2=.5,1.5,2.5,3.5",
        "skins": "tap2=0,2 tap=.5,1.5,1.75,3,3.75", "calm": "kick=0 pied=1,3",
        "calmskins": "tap2=0,2 tap=.5,1.5,3",
    },
    "espace": {
        "bpm": 154, "swing": 0.5, "key": -2, "seed": 106,
        "lead": "vibraphone", "second": "flute", "solo": "harpe", "arp": "harpe",
        # « Filature douce » étirée, comme en apesanteur, puis à sa vraie vitesse
        "A": ("Gm7 Gm7 Ebmaj7 Ebmaj7 Cm7 F7 D7sus D7", """
            G4/1 Bb4/1 D5/1 F5/1 | F5/1.5 E5/1 D5/1.5 | Bb4/1 D5/1 G5/1 A5/1 | A5/1.5 G5/1 D5/1.5 |
            Eb5/1 G5/.5 Bb5/1.5 G5/1 | A5/1.5 F5/.5 Eb5/1 C5/1 | D5/1 G5/1 A5/2 | F#5/3 r/1"""),
        "A2": ("Gm7 C7 Bbmaj7 Ebmaj7 Cm7 F7 D7 Gm7", """
            G4/.5 Bb4/.5 D5/.5 F5/1.5 E5/.5 D5/.5 | Bb4/.5 C5/2.5 r/1 | Bb4/.5 D5/.5 F5/.5 A5/1.5 G5/.5 F5/.5 |
            Bb4/.5 D5/2.5 r/1 | C5/.5 Eb5/.5 G5/.5 Bb5/1.5 G5/.5 Eb5/.5 | F5/.5 A5/2.5 r/1 |
            A5/.5 F#5/.5 D5/.5 C5/.5 A4/.5 C5/.5 D5/1 | G5/3 r/1"""),
        "B": ("Abmaj7 Bbmaj7 Cm7 Cm7 Abmaj7 Bbmaj7 Gm7 D7", """
            C6/1.5 G5/.5 Eb5/1 G5/1 | D6/1.5 A5/.5 F5/1 A5/1 | G5/1 Eb5/.5 D5/.5 C5/2 | r/1 G5/.5 Bb5/.5 C6/2 |
            C6/1.5 Bb5/.5 G5/1 Eb5/1 | D5/.5 F5/.5 A5/1 Bb5/2 | D6/1 Bb5/.5 G5/.5 F5/1 D5/1 | F#5/1 A5/1 C6/2"""),
        "S": ("Gm7 Gm7 Abmaj7 Abmaj7 Ebmaj7 Ebmaj7 D7sus D7", """
            G5/.5 D5/.5 r/1 F5/.5 C5/.5 r/1 | D5/.5 Bb4/.5 r/1 G4/2 | G5/.5 Eb5/.5 r/1 C5/.5 G4/.5 r/1 |
            Ab4/.5 C5/.5 Eb5/1 G5/2 | Bb5/.5 G5/.5 r/1 F5/.5 D5/.5 r/1 | G4/.5 Bb4/.5 D5/1 F5/2 |
            G5/.5 E5/.5 D5/.5 C5/.5 A4/1 C5/1 | D5/.5 F#5/.5 A5/.5 C6/.5 D6/2"""),
        "bass": "0:R:.4 .5:8:.2 1:R:.2 1.5:8:.4 2.5:R:.2 3:8:.4 3.5:a:.4",
        "comp": "0:1.4 2.5:.4", "stabs": "2.5:.3 3.5:.3",
        "drums": "kick=0,1,2,3 claque=1,3", "hats": "charley=.5,1.5,2.5,3.5 ride2=0,2",
        "calm": "kick=0,2.5 pied=1,3 ride=0,1,2,3",
    },
    "soirees-chics": {
        "bpm": 160, "swing": 0.62, "key": 1, "seed": 107,
        "lead": "trompette", "second": "clarinette", "solo": "clarinette",
        "A": ("Gm7 D7b9 Gm7 G7 Cm7 F7 Bbmaj7 D7", """
            G4/.5 Bb4/.5 D5/.5 F5/1.5 E5/.5 D5/.5 | Eb5/.5 D5/1.5 C5/.5 A4/.5 F#4/1 |
            G4/.5 Bb4/.5 D5/.5 G5/1.5 F5/.5 D5/.5 | F5/.5 B4/2.5 r/1 |
            C5/.5 Eb5/.5 G5/.5 Bb5/1.5 A5/.5 G5/.5 | F5/.5 A5/1 F5/.5 Eb5/.5 C5/.5 A4/1 |
            D5/1 F5/.5 Bb5/1 A5/.5 F5/1 | F#5/.5 A5/.5 r/.5 F#5/.5 D5/1 C5/1"""),
        "end": ("D7b9 Gm7", "A5/.5 r/.5 F#5/.5 Eb5/.5 C5/.5 A4/.5 F#4/1 | G4/.5 r/1 G5/1.5 r/1"),
        "B": ("G7 G7 Cm7 Cm7 F7 F7 Bbmaj7 D7", """
            B4/.5 D5/.5 F5/1 r/.5 A5/.5 G5/1 | F5/.5 D5/.5 B4/2 r/1 | C5/.5 Eb5/.5 G5/1 r/.5 Bb5/.5 G5/1 |
            Eb5/.5 C5/.5 G4/2 r/1 | A4/.5 C5/.5 Eb5/1 r/.5 G5/.5 F5/1 | Eb5/.5 C5/.5 A4/2 r/1 |
            Bb4/.5 D5/.5 F5/.5 A5/1.5 F5/.5 D5/.5 | C5/1 F#5/1 A5/1 r/1"""),
        "S": ("Gm7 C7 Gm7 C7 Ebmaj7 Am7b5 D7b9 D7b9", """
            D5/.5 F5/.5 G5/.5 Bb5/.5 A5/.5 F5/.5 D5/.5 Bb4/.5 | C5/.5 E5/.5 G5/1 r/2 |
            D5/.5 C#5/.5 D5/.5 F5/.5 Bb5/1 G5/1 | E5/.5 G5/.5 Bb5/.5 A5/.5 G5/1 r/1 |
            G5/.5 F5/.5 Eb5/.5 D5/.5 Bb4/.5 G4/.5 Bb4/.5 D5/.5 | C5/.5 Eb5/.5 G5/1 Eb5/1 C5/1 |
            A5/.5 F#5/.5 Eb5/.5 C5/.5 A4/.5 F#4/.5 A4/.5 C5/.5 | Eb5/1 D5/2 r/1"""),
        "bass": "0:R:.9 1:3:.9 2:5:.9 3:a:.9",
        "comp": "0.5:.3 2.5:.4", "stabs": "1.5:.25 3.5:.3",
        "drums": "kick=0,2 pied=1,3", "hats": "ride=0,1,1.5,2,3,3.5 claque=3.5",
        "calm": "pied=1,3 ride=0,1,1.5,2,3,3.5",
    },
}

# Trois habillages du même morceau. a : celui d'au-dessus. b, « club » : feutré, balais et
# cymbale, l'air au vibraphone ou aux bois. c, « turbo » : grosse caisse à chaque temps,
# basse en croches, un peu plus vite.
CLUB = {
    "swing": 0.62, "front": 1.2, "bass": "0:R:.9 1:3:.9 2:5:.9 3:a:.9",
    "comp": "0.5:.3 2.5:.4", "stabs": "3.5:.3",
    "drums": "kick=0,2 pied=1,3", "hats": "ride=0,1,1.5,2,3,3.5", "skins": "tap=3.5",
    "calm": "pied=1,3 ride=0,1,2,3", "calmskins": "tap2=1.5",
}
TURBO = {
    "swing": 0.5, "front": 1.35,
    "bass": "0:R:.35 .5:8:.3 1:R:.35 1.5:8:.3 2:5:.35 2.5:8:.3 3:5:.35 3.5:a:.35",
    "comp": "0.5:.25 1.5:.25 2.5:.25 3.5:.25", "stabs": "1.5:.25 2.5:.25",
    "drums": "kick=0,1,2,3 claque=1,3", "hats": "charley=.5,1.5,2.5,3.5",
    "skins": "tap=1.75,3.75", "calm": "kick=0,1,2,3 charley=.5,1.5,2.5,3.5",
    "calmskins": "tap=1.75,3.75",
}
WAYS = {
    "coeur": ({"lead": "vibraphone", "solo": "sourdine"}, {"lead": "trompette", "solo": "piano"}),
    "jardins": ({"lead": "clarinette", "second": "vibraphone", "solo": "flute"}, {"solo": "vibraphone"}),
    "grand-nord": ({"lead": "clarinette", "second": "flute", "solo": "vibraphone"}, {"second": "flute", "solo": "clarinette"}),
    "feu": ({"lead": "sourdine", "second": "clarinette", "solo": "vibraphone"}, {"second": "clarinette", "solo": "piano"}),
    "sables": ({"lead": "clarinette", "second": "sourdine", "solo": "vibraphone"}, {"lead": "trompette", "solo": "sourdine"}),
    "espace": ({"lead": "flute", "second": "vibraphone", "solo": "clarinette"}, {"lead": "trompette", "second": "vibraphone"}),
    "soirees-chics": ({"lead": "clarinette", "second": "sourdine", "solo": "vibraphone"}, {"solo": "piano"}),
}
# Le choix du joueur (2026-12-31) : le turbo partout, mais aucun vent (nos quelques notes
# de flûte, de clarinette et de trompette sonnent raides et criardes). d : le piano porte
# l'air ; e : le vibraphone ; f : ils se répondent, avec la harpe. (deux noms : tour à tour)
KEYS = {
    "d": {"lead": "piano", "second": "vibraphone", "solo": "piano"},
    "e": {"lead": "vibraphone", "second": "piano", "solo": ("piano", "vibraphone")},
    "f": {"lead": ("piano", "vibraphone"), "second": ("vibraphone", "harpe"),
          "solo": ("harpe", "piano", "vibraphone", "piano")},
}
# les percussions de la région, par-dessus la grosse caisse du turbo
SKINS = {
    "coeur": "tap=1.75,3.75 charley=0,1,2,3",
    "jardins": "shaker1=0,1,2,3 shaker2=.5,1.5,2.5,3.5 tap2=1.5,3.5",
    "grand-nord": "tap2=0,.75,1.5,2,3.5 tap=3.75",
    "feu": "tap=.5,1.5,1.75,2.75,3.5 shaker1=0,1,2,3",
    "sables": "tap2=0,2 tap=.5,1.5,1.75,3,3.75",
    "espace": "ride2=0,2 tap=2.75",
    "soirees-chics": "ride=0,1,1.5,2,3,3.5",
}


def dressed(name, way):
    """Un thème dans son habillage : a, b, c, ou d, e, f (sans vents)"""
    theme = THEMES[name]
    if way == "a":
        return theme
    club, turbo = WAYS[name]
    if way in KEYS:
        swing = 0.6 if name == "soirees-chics" else 0.5
        return {**theme, **TURBO, **KEYS[way], "bpm": theme["bpm"] + 6, "swing": swing,
                "front": 1.15, "arp": "harpe", "skins": SKINS[name], "calmskins": SKINS[name],
                "keys": True}
    if way == "b":
        return {**theme, **CLUB, **club, "bpm": theme["bpm"] - 2}
    return {**theme, **TURBO, **turbo, "bpm": theme["bpm"] + 6}


def second(theme):
    """La reprise de l'air : ses six premières mesures, puis sa fin à elle"""
    if "A2" in theme:
        return theme["A2"][0].split(), bars(theme["A2"][1])
    names, tune = theme["A"][0].split(), bars(theme["A"][1])
    return names[:6] + theme["end"][0].split(), tune[:6] + bars(theme["end"][1])


def part(theme, name):
    if name == "A2":
        return second(theme)
    return theme[name][0].split(), bars(theme[name][1])


def check(theme):
    """Chaque note tenue, ou posée sur 1 ou 3, est de son accord"""
    odd = []
    for name in ("A", "A2", "B", "S"):
        names, tune = part(theme, name)
        assert len(names) == len(tune) == 8, name
        for n, (symbol, bar) in enumerate(zip(names, tune)):
            root, kind = chord(symbol)
            for at, pitch, length in notes(bar):
                held = length >= 1 or (at % 2 == 0 and length > 0.5)
                if held and (pitch - root) % 12 not in CHORDS[kind][1]:
                    odd.append(f"{name}{n + 1} {symbol} {at}:{pitch}")
    return odd


class Band:
    def __init__(self, theme):
        self.t = theme
        self.s = Score(theme["bpm"], 240, theme["swing"], theme["seed"])
        self.voices = None

    def comp(self, symbol, low=57):
        """L'accord au plus près du précédent, entre la2 et la3 : les voix glissent"""
        root, kind = chord(symbol)
        tones = [(root + self.up + n) % 12 for n in CHORDS[kind][0]]
        ways = []
        for floor in range(low - 4, low + 6):
            ways.append(sorted(floor + (tone - floor) % 12 for tone in tones))
        middle = self.voices or [58, 62, 65, 69]
        self.voices = min(ways, key=lambda w: sum(abs(a - b) for a, b in zip(w, middle))
                          + abs(sum(w) / 4 - 64) * 0.6)
        return self.voices

    def ground(self, bar, symbol, after, force=1.0):
        root = (chord(symbol)[0] + self.up - 7) % 12 + 31
        kind = chord(symbol)[1]
        goal = (chord(after)[0] + self.up - 7) % 12 + 31
        steps = {"R": 0, "8": 12, "5": 6 if kind == "m7b5" else 7,
                 "7": 11 if kind == "maj7" else 10, "3": 3 if kind[0] == "m" and kind[1] == "7" else 4}
        for word in self.t["bass"].split():
            at, role, length = word.split(":")
            # (a : un demi-ton sous la fondamentale suivante, qui l'appelle)
            pitch = goal - 1 if role == "a" else root + steps[role]
            self.s.hit("basse", bar * 4 + float(at), pitch, float(length), force)

    def chords(self, bar, symbol, rhythm, instrument="piano", force=0.6, top=4):
        held = self.comp(symbol)
        for word in rhythm.split():
            at, length = word.split(":")
            for pitch in held[-top:]:
                self.s.hit(instrument, bar * 4 + float(at), pitch, float(length), force)

    def arpeggio(self, bar, symbol, force=0.42):
        held = self.comp(symbol)
        for k, n in enumerate((0, 1, 2, 3, 2, 1, 2, 3)):
            self.s.hit(self.t["arp"], bar * 4 + k / 2, held[n] + 12, 0.6, force)

    def sing(self, bar, text, instrument, force=1.0, octave=0):
        for at, pitch, length in notes(text):
            # (une croche sur le temps un peu plus appuyée : l'air respire)
            touch = force * self.t.get("front", 1.1) * (1.06 if at % 1 == 0 else 0.94)
            self.s.hit(instrument, bar * 4 + at, pitch + self.up + octave,
                       length * (0.92 if length > 0.5 else 0.85), touch)

    def voice(self, bar, n, symbol, text, who, force=1.0, octave=0):
        """L'air par `who` (tour à tour, deux mesures chacun) ; au piano, à deux mains :
        l'octave dessous, et une note de l'accord sous celles qui durent"""
        if isinstance(who, tuple):
            who = who[n // 2 % len(who)]
        self.sing(bar, text, who, force * self.loud.get(who, 1), octave)
        if not self.t.get("keys") or who == "harpe":
            return
        root, kind = chord(symbol)
        tones = {(root + tone) % 12 for tone in CHORDS[kind][0]} | {root}
        for at, pitch, length in notes(text):
            under = [pitch - k for k in (3, 4, 5, 6, 7) if (pitch - k) % 12 in tones]
            if length >= 1 and under:
                self.s.hit(who, bar * 4 + at, under[0] + self.up + octave, length * 0.9, force * 0.6)
            if who == "piano":
                self.s.hit(who, bar * 4 + at, pitch - 12 + self.up + octave, length * 0.85, force * 0.5)

    def beat(self, bar, force=1.0, calm=False, fill=False):
        t, at = self.t, bar * 4
        if calm:
            self.s.drums(t["calm"], at, 0.6 * force)
            if "calmskins" in t:
                self.s.drums(t["calmskins"], at, 0.8 * force, 5)
            return
        self.s.drums(t["drums"], at, 0.8 * force)
        self.s.drums(t["hats"], at, 0.5 * force)
        if "skins" in t:
            self.s.drums(t["skins"], at, 0.85 * force, 5)
        if fill:
            self.s.drums("tap=2,2.5 tap2=3,3.25,3.5,3.75", at, 0.8 * force, 3)

    def play(self):
        t, s = self.t, self.s
        self.up = t["key"]
        lead, other, solo = t["lead"], t["second"], t["solo"]
        loud = {"clarinette": 1.35, "flute": 1.15, "sourdine": 1.15, "harpe": 1.15, "vibraphone": 1.15}
        self.loud = loud
        brass = "vibraphone" if t.get("keys") else "trompette"
        parts = {name: part(t, name) for name in ("A", "A2", "B", "S")}
        first = parts["A"][0][0]

        # l'entrée : le rythme s'installe, puis les cuivres appellent
        for n, symbol in enumerate(("Gm7", "Gm7", "Gm7", "D7")):
            self.ground(n, symbol, ("Gm7", "Gm7", "D7", first)[n])
            self.beat(n, 0.7 + n * 0.1, fill=n == 3)
            if n >= 1:
                self.chords(n, symbol, t["comp"], force=0.55)
            if n >= 2:
                self.chords(n, symbol, t["stabs"], brass, 0.36, 3)
        s.drums("crash=0", 0, 0.4)

        def section(bar, name, sing, *, after, arp=False, stabs=False, calm=False, force=1.0):
            names, tune = parts[name]
            if not calm:
                s.drums("crash=0", bar * 4, 0.38)
            for n, symbol in enumerate(names):
                here = bar + n
                # (la dernière mesure du second refrain annonce déjà le ton d'après)
                self.up = t["key"] + (2 if sing == "last" and n == 7 else 0) + self.lift
                self.ground(here, symbol, names[n + 1] if n < 7 else after, 0.85 if calm else 1)
                self.beat(here, force, calm, fill=n == 7 and not calm)
                if arp and "arp" in t:
                    self.arpeggio(here, symbol)
                elif not calm or n >= 4:
                    self.chords(here, symbol, t["comp"], force=0.45 if calm else 0.58)
                if stabs and n % 2:
                    self.chords(here, symbol, t["stabs"], brass, 0.34, 3)
                if t.get("fifths") and not calm and name != "B":
                    root = (chord(symbol)[0] + self.up - 7) % 12 + 43
                    for pitch in (root, root + 7):
                        s.hit("piano" if t.get("keys") else "clarinette", here * 4, pitch, 3.6, 0.3 if t.get("keys") else 0.55)
                text = tune[n]
                if t.get("keys"):
                    who = {"other": other, "solo": solo}.get(sing, lead)
                    self.voice(here, n, symbol, text, who, 1.4 if sing in ("last", "all") else 1.2)
                    if sing in ("two", "last", "all"):
                        # (la réponse d'un timbre à l'autre : l'air s'épaissit sans crier)
                        pair = other if isinstance(who, str) else ("vibraphone", "piano")
                        self.voice(here, n, symbol, text, pair, 0.55)
                    if sing in ("last", "all"):
                        self.arpeggio(here, symbol, 0.28)
                elif sing == "one":
                    self.sing(here, text, lead, loud.get(lead, 1))
                elif sing == "two":
                    self.sing(here, text, lead, loud.get(lead, 1))
                    self.sing(here, text, other, 0.6 * loud.get(other, 1), 12 if other == "flute" else -12)
                elif sing == "other":
                    self.sing(here, text, other, 1.05 * loud.get(other, 1))
                elif sing == "solo":
                    self.sing(here, text, solo, 1.05 * loud.get(solo, 1))
                elif sing in ("last", "all"):
                    self.sing(here, text, lead, 1.05 * loud.get(lead, 1))
                    self.sing(here, text, "trompette" if lead != "trompette" else "vibraphone", 0.6)
                    if sing == "all":
                        self.sing(here, text, "flute", 0.5, 12)

        self.lift = 0
        section(4, "A", "one", after="Gm7", force=0.9)
        section(12, "A2", "two", after=parts["B"][0][0], stabs=True)
        section(20, "B", "other", after=parts["S"][0][0], arp=True)
        section(28, "S", "solo", after="Cm7", calm=True)

        # la montée : le motif du solo s'arrête, l'orchestre grimpe vers le refrain
        self.up = t["key"]
        climb = ("Cm7", "Am7b5", "D7sus", "D7")
        for n, symbol in enumerate(climb):
            here = 36 + n
            self.ground(here, symbol, (*climb[1:], parts["B"][0][0])[n])
            s.drums("kick=0,1,2,3", here * 4, 0.55 + n * 0.08)
            s.drums("tap=" + ",".join(str(k / 2) for k in range(8)), here * 4, 0.3 + n * 0.14)
            self.chords(here, symbol, "0:.4 1.5:.4 3:.4", brass, 0.3 + n * 0.05, 3)
            self.chords(here, symbol, "0:.9 1.5:.9 3:.6", force=0.5)
        s.drums("tap2=2,2.25,2.5,2.75,3,3.25,3.5,3.75", 39 * 4, 0.8, 4)

        section(40, "B", "last", after=parts["A2"][0][0], stabs=False)
        self.lift = 2
        section(48, "A2", "all", after="Ebmaj7", stabs=True)
        self.lift = 0

        # le retour : l'air en écho, et l'accord qui ramène au début
        self.up = t["key"]
        tail = ("Ebmaj7", "F7", "Gm7", "D7")
        echo = parts["A"][1][0]
        for n, symbol in enumerate(tail):
            here = 56 + n
            self.ground(here, symbol, (*tail[1:], "Gm7")[n])
            self.beat(here, 0.85, fill=n == 3)
            self.chords(here, symbol, t["comp"], force=0.55)
            self.chords(here, symbol, t["stabs"], brass, 0.34, 3)
        self.voice(58, 0, "C7", echo, solo, 0.9)
        return s


def render(job):
    name, way, out, title = job
    theme = dressed(name, way)
    name = f"{name}-{way}"
    odd = check(theme)
    # (moins de graves, plus de clarté, presque pas de saturation ; tous au même volume)
    wav, song = Path(out) / f"{name}.wav", Path(out) / f"course-{name}.m4a"
    long = Band(theme).play().write(wav, True, 1.12, ((170, -5.5, 0), (2600, 0, 3.5 if theme.get("keys") else 6)))
    said = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(wav), "-af", "ebur128", "-f", "null", "-"],
                          capture_output=True, text=True).stderr
    loud = float(said.split("Integrated loudness")[1].split("I:")[1].split("LUFS")[0])
    cut = ""
    if title:
        # (en jeu, la boucle va de 0,1 s à 0,1 s + sa durée : le fichier la dépasse un peu)
        song, cut = Path(out) / f"{title}.m4a", f",atrim=0:{long + 0.2}"
    subprocess.run(["ffmpeg", "-v", "error", "-y", *(["-stream_loop", "1"] if title else []),
                    "-i", str(wav), "-af",
                    f"volume={LOUDNESS - loud}dB,alimiter=limit=0.95:level=0{cut}",
                    "-c:a", "aac", "-b:a", "160k", str(song)], check=True)
    wav.unlink()
    return (title or name), (f"boucle 0.1 {0.1 + long:.3f}" if title else f"{long:.1f} s"), odd


# (le Cœur, la Station orbitale, le Gala : des morceaux de Suno, loop-song.py)
KEPT = {
    "jardins": "petales-au-vent", "grand-nord": "aurore-en-cavale",
    "feu": "semelles-de-feu", "sables": "caravane-express", "espace": "filature-en-orbite",
    "soirees-chics": "filature-en-smoking",
}


def main():
    out = sys.argv[1]
    if "--jeu" in sys.argv:
        # les retenus (le joueur, 2026-12-31 : f partout) ; leurs boucles se recopient dans
        # src/app/engine/music/library/music-catalog.ts
        jobs = [(name, "f", out, title) for name, title in KEPT.items()]
    else:
        jobs = None
    # (les habillages : --d, --def… ; sinon tous)
    ways = next((a[2:] for a in sys.argv[2:] if a.startswith("--")), "abcdef")
    names = [a for a in sys.argv[2:] if not a.startswith("--")] or list(THEMES)
    with ProcessPoolExecutor(4) as pool:
        for name, long, odd in pool.map(render, jobs or [(n, w, out, None) for n in names for w in ways]):
            print(name, long, "à revoir : " + ", ".join(odd) if odd else "notes en accord")


if __name__ == "__main__":
    main()
