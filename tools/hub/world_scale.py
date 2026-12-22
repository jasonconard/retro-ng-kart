"""
La mise à l'échelle : une passe sur tous les décors posés, juste avant l'écriture des
régions (island1_map.py export). Chaque lieu a été dessiné à son époque avec sa propre
idée de l'échelle ; ici UNE table (world_scale.json) ramène chaque type à sa taille.

La référence : 3,5 px le mètre (la règle de wildlife.py et de la ville ; une unité de
modèle fait 1,5 px à l'échelle 100). Un adulte ~6 px (7,1 avec le chapeau pointu des
villageois, village-folk.ts ADULT), une porte ~7 à 9 px, un étage ~9 px. Le « kart » de
cette règle fait 3,5 px (l'ancien sprite) ; le kart en 3D et son pilote en font 2,2 à
2,7 (hub-kart3d.ts).

Une règle : l'échelle posée × k, bornée par lo et hi (%). Rien ne bouge (ni place, ni
tour, ni nombre au hasard) et aucun décor ne grandit : ce qui était dégagé le reste.
Un élément nouveau se pose directement à sa taille ; s'il est d'un type de la table,
ses bornes s'appliquent. hub-scale.spec.ts tient les tailles dessinées par famille,
`check` (check_island.py) les échelles écrites.
"""

import json
import os

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "world_scale.json"),
          encoding="utf-8") as _f:
    RULES = json.load(_f)["rules"]

#: (type, variante ou None) → sa règle
_BY_KEY = {(r["type"], r.get("hue")): r for r in RULES}


#: Les types en pente ou levés : leur variante sous ce pas (island.ts SLOPED_PROPS)
_SPAN = {"lavaprop": 64}


def rule(kind, hue=0):
    """La règle d'un décor (sa variante d'abord, son type sinon), ou None"""
    if kind in _SPAN:
        hue %= _SPAN[kind]
    return _BY_KEY.get((kind, hue)) or _BY_KEY.get((kind, None))


def scaled(kind, hue, scale):
    """L'échelle (%) à laquelle ce décor est dessiné, posé à `scale` (jamais plus grand)"""
    r = rule(kind, hue)
    if r is None:
        return scale
    return min(scale, max(r["lo"], min(r["hi"], int(round(scale * r["k"])))))


def apply(props, prop_types):
    """Les décors à l'échelle (des listes neuves pour ceux qui changent)"""
    out, changed = [], 0
    for p in props:
        s = scaled(prop_types[p[0]], int(p[5]) if len(p) > 5 else 0, p[3])
        if s != p[3]:
            p = [*p[:3], s, *p[4:]]
            changed += 1
        out.append(p)
    print("mise à l'échelle : %d décors ramenés à leur taille" % changed)
    return out


def check(props, prop_types):
    """check_island.py : (problèmes, rapport)"""
    problems, held = [], 0
    for p in props:
        kind, hue = prop_types[p[0]], int(p[5]) if len(p) > 5 else 0
        r = rule(kind, hue)
        if r is None:
            continue
        held += 1
        if p[3] > r["hi"]:
            problems.append("échelle : %s (%s) à %d %% en (%d, %d), %d au plus" % (
                r["name"], kind, p[3], p[1], p[2], r["hi"]))
    return problems, {"décors tenus à l'échelle": held}
