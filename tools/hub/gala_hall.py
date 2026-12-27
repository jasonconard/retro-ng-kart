"""
La salle de bal de la Soirée de Gala dessinée par le jeu (src/app/engine/hub/gala/) : les
anciennes pièces de l'aile ouest (`palaisprop` : murs, toits, lustres, danseurs...) retirées
de l'île déjà exportée. Rien d'autre n'est touché (ni le relief, ni le tracé, ni les autres
décors). Le relancer ne change rien.

usage : .venv/bin/python tools/hub/gala_hall.py [dossier de l'île]
"""

import glob
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, "../../src/assets/hub/island1"))
#: L'aile ouest (gala_palace.py WEST_WING, px de carte) et ses murs
WING = (8880, 14850, 9392, 15292)


def strip(out=OUT):
    kind = json.load(open(os.path.join(out, "island.json")))["propTypes"].index(
        "palaisprop")
    x0, y0, x1, y1 = WING
    gone = 0
    for path in sorted(glob.glob(os.path.join(out, "r*.props.json"))):
        props = json.load(open(path))
        kept = [p for p in props if not (
            p[0] == kind and x0 <= p[1] <= x1 and y0 <= p[2] <= y1)]
        if len(kept) != len(props):
            gone += len(props) - len(kept)
            with open(path, "w") as f:
                json.dump(kept, f, separators=(",", ":"))
    return gone


if __name__ == "__main__":
    print("salle de bal : %d anciennes pièces retirées" % strip(*sys.argv[1:2]))
