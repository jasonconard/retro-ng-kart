"""
Les bruitages des pneus à griffes et de l'Aigle des cimes (nuit du 2026-12-24) : de vraies prises de
Freesound (CC0 seulement), une version chacun, posées dans le jeu (src/assets/sfx/jeu/)
et au registre (sfx-catalog.json) « à valider à l'oreille ». Mêmes outils que
game-sounds.py ; pour en changer un : sa ligne ici, puis relancer.

    .venv/bin/python tools/sfx/griffes-aigle.py [id…]

(SFX_ENV : le dossier qui contient .env.freesound, si ce n'est pas celui-ci)
"""
import importlib.util
import json
import os
import subprocess
import sys
from datetime import date
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
WANTED = set(sys.argv[1:])
sys.argv = sys.argv[:1]
spec = importlib.util.spec_from_file_location("game_sounds", HERE / "game-sounds.py")
gs = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gs)
rv, fs = gs.rv, gs.fs
rv.ROOT = Path(os.environ.get("SFX_ENV", rv.ROOT))
TO = HERE.parents[1] / "src/assets/sfx/jeu"
CATALOG = HERE / "sfx-catalog.json"
STATUS = "à valider à l'oreille"

# (une boucle : son passage le plus régulier, la fin fondue dans le début)
LOOPS = {"sol-griffes": 1.6}
SOUNDS = {
    "sol-griffes": ("Rouler sur une paroi, pneus à griffes", [
        fs(846434, 6, 4, fx="highpass=f=220"), fs(380254, 5, -6, gain=.3)]),
    "kart-griffes": ("Les griffes s'accrochent à la paroi", [
        fs(743257, .35, -3), fs(669449, .7, 3, gain=.6, delay=.06)]),
    "aigle-cri": ("Aigle des cimes : il crie", [fs(575524, 1.8, -5), fs(697363, 1.9, -5, gain=.4)]),
    "aigle-ailes": ("Aigle des cimes : un battement d'ailes", [
        fs(596541, 1.1, -4), fs(389634, .7, -7, gain=.6)]),
    "aigle-ombre": ("Aigle des cimes : le piqué s'annonce", [fs(575524, .9, -1), fs(558736, 1.4, gain=.5)]),
    "aigle-pique": ("Aigle des cimes : il pique", [fs(234547, 1.5, 1)]),
    "aigle-serres": ("Aigle des cimes : ses serres frappent le sol", [
        fs(669714, .9), fs(567250, 1.2, gain=.5, delay=.05)]),
    "aigle-pose": ("Aigle des cimes : il se pose", [fs(389633, 1.0, -5), fs(536766, .5, -2, gain=.7, delay=.35)]),
    "aigle-rafale": ("Aigle des cimes : la bourrasque", [fs(726317, 2.8)]),
    "aigle-souffle": ("Aigle des cimes : le vent se lève", [fs(379463, 2.0, 2)]),
    "aigle-blesse": ("Aigle des cimes : touché", [fs(697363, .9, -3), fs(389634, .6, -4, gain=.5)]),
    "aigle-meurt": ("Aigle des cimes : il s'apaise", [
        fs(575524, 2.2, -6), fs(596541, 2.6, -5, gain=.4, delay=1.0)]),
    "aigle-pierres": ("Des pierres tombent du nid", [fs(567251, 1.8)]),
}


def main():
    TO.mkdir(parents=True, exist_ok=True)
    out = HERE / "out/griffes-aigle"
    out.mkdir(parents=True, exist_ok=True)
    rv.RAW.mkdir(parents=True, exist_ok=True)
    sounds = {k: v for k, v in SOUNDS.items() if not WANTED or k in WANTED}
    files, cards = rv.freesound(sorted({one["fs"] for _, layers in sounds.values() for one in layers}))
    catalog = json.loads(CATALOG.read_text())
    for name, (title, layers) in sounds.items():
        parts = [rv.layer(one, files[one["fs"]]) for one in layers]
        x = np.zeros(max(map(len, parts)))
        for p in parts:
            x[: len(p)] += p
        if name in LOOPS:
            x = gs.ring(gs.even(x), LOOPS[name])
        done = gs.finish(x, out / name, name in LOOPS)
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(out / done["file"]), "-ac", "1",
                        "-c:a", "libmp3lame", "-q:a", "4", str(TO / f"{name}.mp3")], check=True)
        entry = dict(
            cat="jeu", id=f"jeu-{name}", name=title, text="(tools/sfx/griffes-aigle.py)",
            duration=done["long"], loop=name in LOOPS, round=1, status=STATUS, generated=False,
            sources=[{"from": "Freesound", "id": i, "title": cards[str(i)]["name"],
                      "author": cards[str(i)]["username"], "url": f"https://freesound.org/s/{i}/",
                      "licence": "CC0", "taken": str(date.today())}
                     for i in dict.fromkeys(one["fs"] for one in layers)],
            integration=f"en jeu : assets/sfx/jeu/{name}.mp3 ({STATUS})")
        catalog = [one for one in catalog if one["id"] != entry["id"]] + [entry]
        print(done["file"], done["long"], "s, crête", done["peak"])
    CATALOG.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
