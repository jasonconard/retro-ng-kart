"""
Les bruitages du grand fond (src/app/engine/hub/deep/) : une version par son, faite avec
les outils de game-sounds.py (de vraies prises de Freesound, CC0 seulement), posée dans
src/assets/sfx/jeu/ et notée au registre (sfx-catalog.json) « à valider à l'oreille ».

    .venv/bin/python tools/sfx/deep-sounds.py [dossier où est .env.freesound]
"""
import importlib.util
import json
import subprocess
import sys
from datetime import date
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("game_sounds", HERE / "game-sounds.py")
folder, sys.argv = (sys.argv[1] if sys.argv[1:] else None), sys.argv[:1]
gs = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gs)
rv, fs = gs.rv, gs.fs
if folder:
    rv.ROOT = Path(folder)

OUT = HERE / "out/fond"
TO = HERE.parents[1] / "src/assets/sfx/jeu"
CATALOG = HERE / "sfx-catalog.json"

#: Les boucles : leur durée (s), leurs couches
LOOPS = {
    "fond-ambiance": ("Sous l'eau", 16, [
        dict(fs=504641, fx="lowpass=f=900"),
        dict(fs=349882, gain=.22, fx="lowpass=f=1800")]),
    "fond-fosse": ("La fosse", 16, [dict(fs=875512, pitch=-4, fx="lowpass=f=700")]),
    "fond-bulles": ("Colonne de bulles", 8, [dict(fs=733812, even=True, fx="lowpass=f=3200")]),
}
#: Les coups : leurs couches
SHOTS = {
    "fond-plonge": ("Le kart plonge", [
        fs(679407, 2.2), fs(882270, 1.8, gain=.45, delay=.5)]),
    "fond-sort": ("Le kart remonte en mer", [
        fs(882270, .9, 3, gain=.4), fs(212143, 1.6, delay=.35)]),
    "fond-choc": ("Un choc sous l'eau", [fs(336494, .6, -2, fx="lowpass=f=500")]),
    "fond-coffre": ("Un coffre englouti s'ouvre", [
        fs(771164, 1.2, fx="lowpass=f=2600"), fs(882270, 1.2, gain=.35, delay=.4)]),
}


def note(name, title, done, layers, loop, cards, script="deep-sounds.py"):
    """Le son posé dans le jeu, sa fiche au registre (« à valider à l'oreille »)"""
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(OUT / done["file"]), "-ac", "1",
                    "-c:a", "libmp3lame", "-q:a", "5" if loop else "4", str(TO / f"{name}.mp3")],
                   check=True)
    entry = dict(
        cat="jeu", id=f"jeu-{name}", name=title, text=f"(tools/sfx/{script})",
        duration=done["long"], loop=loop, round=1, status="todo", generated=False,
        sources=[{"from": "Freesound", "id": i, "title": cards[str(i)]["name"],
                  "author": cards[str(i)]["username"], "url": f"https://freesound.org/s/{i}/",
                  "licence": "CC0", "taken": str(date.today())}
                 for i in dict.fromkeys(one["fs"] for one in layers)],
        integration=f"en jeu : assets/sfx/jeu/{name}.mp3 — à valider à l'oreille")
    catalog = json.loads(CATALOG.read_text())
    at = next((k for k, one in enumerate(catalog) if one["id"] == entry["id"]), None)
    if at is None:
        catalog.append(entry)
    else:
        catalog[at] = entry
    CATALOG.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n")
    print(name, done)


def shot(name, title, layers, files, cards, script="deep-sounds.py"):
    """Un coup : ses couches ensemble"""
    parts = [rv.layer(one, files[one["fs"]]) for one in layers]
    x = np.zeros(max(map(len, parts)))
    for p in parts:
        x[: len(p)] += p
    note(name, title, gs.finish(x, OUT / name, False), layers, False, cards, script)


def main():
    for one in (OUT, rv.RAW, TO):
        one.mkdir(parents=True, exist_ok=True)
    ids = {one["fs"] for _, _, layers in LOOPS.values() for one in layers}
    ids |= {one["fs"] for _, layers in SHOTS.values() for one in layers}
    files, cards = rv.freesound(sorted(ids))
    for name, (title, long, layers) in LOOPS.items():
        x = gs.make_loop(layers, files, long, 1)
        note(name, title, gs.finish(x, OUT / name, True), layers, True, cards)
    for name, (title, layers) in SHOTS.items():
        shot(name, title, layers, files, cards)


if __name__ == "__main__":
    main()
