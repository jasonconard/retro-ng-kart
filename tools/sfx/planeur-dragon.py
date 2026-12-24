"""
Les bruitages du planeur et du Dragon azur (nuit du 2026-12-24) : de vraies prises de
Freesound (CC0 seulement), une version chacun, posées dans le jeu (src/assets/sfx/jeu/)
et au registre (sfx-catalog.json) « à valider à l'oreille ». Mêmes outils que
game-sounds.py ; pour en changer un : sa ligne ici, puis relancer.

    .venv/bin/python tools/sfx/planeur-dragon.py [id…]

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

SOUNDS = {
    "kart-voile": ("La voile du planeur s'ouvre", [
        fs(244982, .8, -4), fs(494788, .6, -3, gain=.5, delay=.12)]),
    "kart-voile-replie": ("La voile se replie", [fs(494793, .5, -2)]),
    "kart-courant": ("Un courant d'air emporte le kart", [fs(379464, 2.4, fx="highpass=f=180")]),
    "dragon-rugit": ("Dragon azur : il rugit", [fs(85568, 2.4, -3)]),
    "dragon-blesse": ("Dragon azur : touché", [fs(315814, 1.5)]),
    "dragon-meurt": ("Dragon azur : il s'apaise", [fs(276577, 4.2)]),
    "dragon-charge": ("Dragon azur : la foudre s'annonce", [fs(881272, .6, -5)]),
    "dragon-foudre": ("Dragon azur : la foudre tombe", [
        fs(195439, 1.7), fs(881279, .5, gain=.4)]),
    "dragon-queue": ("Dragon azur : le coup de queue", [fs(475135, 1.0, -3)]),
    "dragon-rail": ("Dragon azur : un rail de nuage se brise", [
        fs(332602, 1.0, -4), fs(336625, .7, -6, gain=.5)]),
    "dragon-perle": ("Dragon azur : il crache une perle", [fs(376745, 1.0, -4)]),
    "dragon-renvoi": ("Dragon azur : une perle renvoyée", [
        fs(715784, .8), fs(376745, .9, 3, gain=.5, delay=.08)]),
    "dragon-ecaille": ("Dragon azur : une écaille se brise", [
        fs(336621, .9, -7), fs(262118, .8, -2, gain=.6)]),
    "dragon-gong": ("Le gong chargé", [fs(879271, 2.8)]),
    "dragon-fusee": ("Une fusée de fête part", [fs(186956, .7, 2)]),
    "dragon-eclat": ("Une fusée de fête éclate", [fs(186957, .8)]),
    # (dragon-prise, les fusées ramassées : game-sounds-4.json)
    "dragon-nuage": ("Changer de rail", [fs(714257, .45, 2)]),
}


def main():
    TO.mkdir(parents=True, exist_ok=True)
    out = HERE / "out/planeur-dragon"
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
        done = gs.finish(x, out / name, False)
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(out / done["file"]), "-ac", "1",
                        "-c:a", "libmp3lame", "-q:a", "4", str(TO / f"{name}.mp3")], check=True)
        entry = dict(
            cat="jeu", id=f"jeu-{name}", name=title, text="(tools/sfx/planeur-dragon.py)",
            duration=done["long"], loop=False, round=1, status=STATUS, generated=False,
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
