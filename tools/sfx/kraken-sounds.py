"""
Les bruitages du Kraken (src/app/engine/hub/boss/kraken-sounds.ts) : de vraies prises de
Freesound (CC0 seulement), faites comme celles du grand fond (deep-sounds.py), posées dans
src/assets/sfx/jeu/ et notées au registre « à valider à l'oreille ».

    .venv/bin/python tools/sfx/kraken-sounds.py [dossier où est .env.freesound]
"""
import importlib.util
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("deep_sounds", HERE / "deep-sounds.py")
ds = importlib.util.module_from_spec(spec)
# (il lit le dossier de la clé dans les mêmes arguments)
spec.loader.exec_module(ds)
fs = ds.fs

#: Tout vient de l'eau : les aigus ôtés, les prises ralenties (une très grosse bête)
SHOTS = {
    "kraken-cri": ("Le Kraken rugit", [
        fs(563690, 2.3, -4, fx="lowpass=f=1800"),
        fs(345733, 1.6, -3, gain=.45, delay=.15, fx="lowpass=f=1200")]),
    "kraken-mal": ("Le Kraken est touché", [
        fs(132874, .9, -4, fx="lowpass=f=1600"), fs(495118, .5, -4, gain=.35)]),
    "kraken-claque": ("Un tentacule s'abat sur l'eau", [
        fs(316744, 1.3, -4), fs(166977, .6, -5, gain=.6)]),
    "kraken-encre": ("Un jet d'encre", [
        fs(453769, .9, -3, fx="lowpass=f=3400"), fs(495117, .4, -3, gain=.5, delay=.3)]),
    "kraken-vague": ("Une vague géante se lève", [
        fs(789511, 2.4, -3, fx="highpass=f=80,lowpass=f=2600"), fs(316744, 1.4, -9, gain=.45, delay=.1, fx="highpass=f=80")]),
    "kraken-tourbillon": ("Le grand tourbillon s'ouvre", [
        fs(193755, 3, -4, fx="lowpass=f=1500"), fs(422659, 3, -5, gain=.6, fx="lowpass=f=900")]),
    "kraken-gerbe": ("Une gerbe d'eau", [fs(148317, .9, -2, fx="lowpass=f=4200")]),
}


def main():
    for one in (ds.OUT, ds.rv.RAW, ds.TO):
        one.mkdir(parents=True, exist_ok=True)
    ids = {one["fs"] for _, layers in SHOTS.values() for one in layers}
    files, cards = ds.rv.freesound(sorted(ids))
    for name, (title, layers) in SHOTS.items():
        ds.shot(name, title, layers, files, cards, "kraken-sounds.py")


if __name__ == "__main__":
    main()
