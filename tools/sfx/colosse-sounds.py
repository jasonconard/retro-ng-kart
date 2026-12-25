"""
Les bruitages du Colosse de givre et des pneus à crampons (nuit du 2026-12-25) : de vraies prises de
Freesound (CC0 seulement), une version chacun, posées dans le jeu (src/assets/sfx/jeu/)
et au registre (sfx-catalog.json) « à valider à l'oreille ». Mêmes outils que
game-sounds.py ; pour en changer un : sa ligne ici, puis relancer.

ATTENTION : le joueur a depuis choisi ses versions (page 7, game-sounds-keep.json) ; relancer
ce script remettrait les anciennes. Ensuite : game-sounds-keep.py.

    .venv/bin/python tools/sfx/colosse-sounds.py [id…]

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

SCRIPT = "colosse-sounds.py"
LOOPS = {"colosse-blizzard": 6.0}
SOUNDS = {
    "colosse-grogne": ("Le Colosse grogne (une phase, il se relève)", [
        fs(718009, 2.0, -5, fx="lowpass=f=2600"), fs(667283, 1.2, -9, gain=.4)]),
    "colosse-rugit": ("Le Colosse hurle : le blizzard se lève", [
        fs(204912, 2.8, -3, fx="lowpass=f=3200"), fs(718007, 2.6, -7, gain=.5)]),
    "colosse-pas": ("Un pas du Colosse", [
        fs(364690, .7, -8), fs(389618, .7, -9, gain=.5, fx="lowpass=f=1800")]),
    "colosse-leve": ("Il arrache un bloc de glace", [fs(262633, 1.3, -5), fs(667284, .9, -6, gain=.6)]),
    "colosse-lance": ("Il lance ses blocs", [fs(485245, .9, -5)]),
    "colosse-eclat": ("Un bloc de glace se brise", [fs(719973, .9, -2), fs(422625, 1.1, -4, gain=.6)]),
    "colosse-glisse": ("Un bloc glisse au ras du sol", [fs(488508, 1.1, -5), fs(321488, 1.2, -4, gain=.4)]),
    "colosse-poings": ("Ses poings frappent le sol", [
        fs(364690, .8, -10), fs(567250, 1.4, -6, gain=.6, delay=.04)]),
    "colosse-verglas": ("Le verglas prend", [fs(844260, 1.8, 0), fs(262634, 1.0, 2, gain=.5, delay=.2)]),
    "colosse-vise": ("Il gratte le sol avant de charger", [
        fs(667284, 1.1, -7), fs(77632, 1.4, -7, gain=.7, delay=.1)]),
    "colosse-charge": ("Il charge", [fs(576105, 2.2, -8, fx="lowpass=f=1500"), fs(718006, 1.6, -6, gain=.6)]),
    "colosse-ecroule": ("Il se brise contre un rocher et s'écroule", [
        fs(567249, 2.8, -6), fs(422624, 1.8, -4, gain=.8, delay=.03), fs(364690, .8, -10, gain=.7)]),
    "colosse-coeur": ("Coup sur son cœur de glace", [
        fs(865789, .9, -3), fs(422669, .4, -1, gain=.9), fs(562196, 1.3, -5, gain=.4)]),
    "colosse-rebati": ("Ses morceaux reviennent à lui", [
        fs(530988, 2.3, -5), fs(489642, 2.2, -5, gain=.6)]),
    "colosse-blizzard": ("Le blizzard souffle (en boucle)", [fs(875997, 14, at=8)]),
    "colosse-feu": ("Un feu se rallume", [fs(739471, .9, -5, fx="lowpass=f=4500"), fs(398448, .8, -2, gain=.7)]),
    "colosse-meurt": ("Le Colosse se défait pour de bon", [
        fs(748550, 3.4, -4, fx="lowpass=f=3000"), fs(567251, 3.2, -5, gain=.6, delay=.5),
        fs(562196, 1.6, -7, gain=.5, delay=1.6)]),
    "colosse-rocher": ("Un rocher repousse", [fs(576106, 1.3, -7, fx="lowpass=f=2400")]),
    "kart-crampons": ("Les crampons mordent la glace", [fs(422669, .3, 4), fs(262635, .5, 3, gain=.5, delay=.05)]),
}


def main():
    TO.mkdir(parents=True, exist_ok=True)
    out = HERE / "out" / SCRIPT.split("-")[0]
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
            cat="jeu", id=f"jeu-{name}", name=title, text=f"(tools/sfx/{SCRIPT})",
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
