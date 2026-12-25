"""
Les bruitages du Capitaine fantôme et de la lanterne spectrale (nuit du 2026-12-25) : de
vraies prises de Freesound (CC0 seulement), une version chacun, posées dans le jeu
(src/assets/sfx/jeu/) et au registre (sfx-catalog.json) « à valider à l'oreille ». Mêmes
outils que colosse-sounds.py ; pour en changer un : sa ligne ici, puis relancer.

ATTENTION : le joueur a depuis choisi ses versions (page 7, game-sounds-keep.json) ; relancer
ce script remettrait les anciennes. Ensuite : game-sounds-keep.py.

    .venv/bin/python tools/sfx/capitaine-sounds.py [id…]

(SFX_ENV : le dossier qui contient .env.freesound, si ce n'est pas celui-ci)
"""
import importlib.util
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("colosse_sounds", HERE / "colosse-sounds.py")
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
fs = base.fs

SOUNDS = {
    "capitaine-ordre": ("Le Capitaine lève son sabre : feu !", [fs(471147, 1.2, -6), fs(353233, 1.6, -9, gain=.35)]),
    "capitaine-canon": ("Un canon tire", [fs(467883, 1.4, -7, fx="lowpass=f=3400")]),
    "capitaine-boulet": ("Un boulet s'enfonce dans le sable", [
        fs(536766, .5, -6), fs(340313, .9, -8, gain=.6)]),
    "capitaine-baril": ("Un baril retombe sur la grève", [fs(520144, .7, -5), fs(536766, .4, -9, gain=.6)]),
    "capitaine-pousse": ("Un baril part, poussé par le kart", [
        fs(520140, .7, -4), fs(485245, .9, -7, gain=.7, delay=.05)]),
    "capitaine-coque": ("Un baril saute dans la batterie", [
        fs(563010, 2.4, -7, fx="lowpass=f=4200"), fs(669453, 1.8, -5, gain=.8, delay=.06)]),
    "capitaine-explose": ("Un baril saute pour rien", [fs(186957, .9, -5), fs(66769, 1.1, -7, gain=.6, delay=.03)]),
    "capitaine-marin": ("Un marin sort du sable", [fs(349457, 1.0, -7), fs(762890, .8, -12, gain=.4, delay=.3)]),
    "capitaine-os": ("Un marin tombe en morceaux", [fs(762888, 1.0, -7), fs(788380, 1.0, -8, gain=.6)]),
    "capitaine-lame": ("Un coup de sabre d'un marin", [fs(733889, .3, -4)]),
    "capitaine-meche": ("Un boutefeu allume sa mèche", [fs(237407, 1.0, -7)]),
    "capitaine-tombe": ("Il tombe sur le pont", [fs(504626, 1.3, -6), fs(343164, 1.8, -9, gain=.7, delay=.05)]),
    "capitaine-grille": ("La grille spectrale bouge", [fs(691474, 1.6, -8), fs(359153, 1.8, -10, gain=.5)]),
    "capitaine-souffle": ("Il souffle le kart hors du pont", [fs(471854, 2.6, -5, at=.6)]),
    "capitaine-rire": ("Il rit : une phase commence", [fs(267639, 3.0, -7)]),
    "capitaine-bond": ("Il bondit", [fs(522693, 1.3, -6)]),
    "capitaine-atterrit": ("Il retombe", [fs(504626, 1.2, -4), fs(340313, 1.0, -7, gain=.6)]),
    "capitaine-tourne": ("L'ancre passe au bout de sa chaîne", [
        fs(485247, 1.1, -5, fx="lowpass=f=1800"), fs(386174, .9, -13, gain=.5)]),
    "capitaine-lance": ("L'ancre file, sa chaîne se déroule", [fs(485246, .8, -4), fs(871036, 1.3, -7, gain=.8)]),
    "capitaine-plante": ("L'ancre se plante", [fs(813054, 1.3, -6), fs(340313, 1.0, -7, gain=.7)]),
    "capitaine-tire": ("Il arrache l'ancre", [fs(871035, 1.2, -5), fs(349459, .6, -8, gain=.7)]),
    "capitaine-sabre": ("Sa lame verte balaie le pont", [fs(724716, .4, -4), fs(485243, 1.1, -7, gain=.6)]),
    "capitaine-charge": ("Il charge", [fs(485262, 1.1, -4), fs(522693, 1.2, -9, gain=.6)]),
    "capitaine-pont": ("Sa lame se plante dans le pont", [fs(536736, .5, -4), fs(271663, .9, -5, gain=.8)]),
    "capitaine-roule": ("Un baril roule sur le pont", [fs(103998, 1.8, -8, fx="lowpass=f=1600")]),
    "capitaine-touche": ("Le Capitaine prend un coup", [fs(762885, 1.0, -6), fs(865789, .7, -9, gain=.5)]),
    "capitaine-meurt": ("Le Capitaine s'en va", [
        fs(329519, 2.9, -6), fs(359153, 2.4, -9, gain=.6, delay=.9), fs(353233, 3.2, -10, gain=.5, delay=1.4)]),
    "kart-lanterne": ("La lanterne spectrale révèle un passage", [
        fs(448754, 1.6, -11, gain=.5), fs(353233, 1.8, -12, gain=.45)]),
}

if __name__ == "__main__":
    base.LOOPS, base.SOUNDS, base.SCRIPT = {}, SOUNDS, "capitaine-sounds.py"
    base.main()
