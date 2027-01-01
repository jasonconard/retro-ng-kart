"""
Les sons des objets qui arrivent (alertes) et de leurs chocs : trois versions par son,
fabriquées sur le Mac (Audio Studio, sm-sfx ; rien de téléchargé), à choisir à l'oreille.

    .venv/bin/python tools/sfx/item-alerts.py   (puis node tools/sfx/game-sounds.mjs 14)

game-sounds-14.json : `mac`, la description ; `long`, la durée demandée ; `keep`, ce qu'on
garde (s) à partir de l'attaque ; `loop`, une boucle ; `race`, une suite de plus en plus
rapide, comme en jeu (bouton « En jeu »).
"""
import importlib.util
import json
from datetime import date
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("game_sounds", HERE / "game-sounds.py")
gs = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gs)
rv, RATE = gs.rv, gs.RATE
OUT = HERE / "out/objets"


def attack(x, keep):
    """Le son depuis son attaque la plus nette, `keep` secondes, la fin fondue"""
    e = rv.level(x)
    size = max(1, int(keep * 100))
    power = np.convolve(e ** 2, np.ones(size), "valid") if len(e) > size else np.array([1.0])
    top = int(np.argmax(power))
    window = e[top: top + size]
    top += int(np.argmax(window > window.max() * .15))
    y = x[max(0, top * 441 - 200): top * 441 + int(keep * RATE)].copy()
    ramp = min(200, len(y))
    y[:ramp] *= np.linspace(0, 1, ramp)
    return rv.fade(y, keep * .35)


def race(x):
    """Le bip comme en jeu : de plus en plus serré, deux secondes et demie"""
    at, gap, starts = 0.0, .46, []
    while at < 2.5:
        starts.append(at)
        at += gap
        gap = max(.13, gap * .84)
    y = np.zeros(int(at * RATE) + len(x))
    for s in starts:
        k = int(s * RATE)
        y[k: k + len(x)] += x
    return y


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    rv.RAW.mkdir(parents=True, exist_ok=True)
    groups = json.loads((HERE / "game-sounds-14.json").read_text())
    sounds = [s for g in groups for s in g["sounds"]]
    files = rv.studio([v for s in sounds for v in s["versions"]])
    register = {}
    for s in sounds:
        for k, v in enumerate(s["versions"]):
            x = rv.decode(files[rv.key(v)], v.get("fx", "highpass=f=90"))
            name = OUT / f"{s['id']}-{'abc'[k]}"
            if s.get("loop"):
                x = gs.ring(gs.even(x), s["loop"])
            else:
                x = attack(x, v.get("keep", s.get("keep", 1)))
            done = gs.finish(x, name, bool(s.get("loop")))
            if s.get("race"):
                done["air"] = gs.finish(race(x), OUT / f"{name.name}-jeu", False)["file"]
            done["sources"] = [{"from": "Audio Studio 1.3.1, Stable Audio 3 sm-sfx", "prompt": v["mac"],
                                "seed": v["seed"], "licence": "Stability AI Community License",
                                "taken": str(date.today())}]
            register.setdefault(s["id"], []).append(done)
            print(done["file"], done["long"], "s, crête", done["peak"])
    (OUT / "registre.json").write_text(json.dumps(register, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
