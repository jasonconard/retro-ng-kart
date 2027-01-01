"""
Les bruitages gardés par le joueur (game-sounds-keep.json : « b », « 2b » à « 14b » pour les
pages suivantes) : leurs fichiers dans le jeu (src/assets/sfx/jeu/, mp3) et leurs sources au
registre (sfx-catalog.json). Un choix déjà en place n'est pas refait. Une musique calculée
par le jeu lui-même (« made » : neon-music.mjs) n'a que sa ligne au registre, sans fichier.

    .venv/bin/python tools/sfx/game-sounds-keep.py
"""
import json
import subprocess
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
TO = HERE.parents[1] / "src/assets/sfx/jeu"
KEEP = json.loads((HERE / "game-sounds-keep.json").read_text())
CATALOG = HERE / "sfx-catalog.json"


def drafts(page):
    return HERE / ("out/" + {"-5": "roi-champignon", "-6": "titan-lave", "-7": "colosse-capitaine",
                               "-8": "dj-neon", "-9": "moissonneuse",
                               "-10": "carpe-celeste", "-11": "sons-lieux", "-12": "cratere", "-13": "quatre-lieux", "-14": "objets"}.get(page, f"jeu{page}"))


def main():
    TO.mkdir(parents=True, exist_ok=True)
    pages = {}
    for page in ("", "-2", "-3", "-4", "-5", "-6", "-7", "-8", "-9", "-10", "-11", "-12", "-13", "-14"):
        path = HERE / f"game-sounds{page}.json"
        register = drafts(page) / "registre.json"
        if path.exists() and register.exists():
            pages[page] = (json.loads(register.read_text()),
                           {s["id"]: s for g in json.loads(path.read_text()) for s in g["sounds"]})
    catalog = json.loads(CATALOG.read_text())
    before = {one["id"]: one for one in catalog}
    for name, choice in KEEP.items():
        number = choice.rstrip("?")[:-1]
        page = f"-{number}" if number else ""
        # (« 6a? » : mis en jeu en attendant l'oreille du joueur)
        waiting = choice.endswith("?")
        letter = choice.rstrip("?")[-1]
        text = f"(tools/sfx/game-sounds.py{page.replace('-', ' ')}, version {letter})"
        old = before.get(f"jeu-{name}")
        status = "à valider" if waiting else "ok"
        played = f"{name}.mp3"
        if old and old["text"] == text and old["status"] == status and (
                old["generated"] or (TO / played).exists()):
            continue
        register, sounds = pages[page]
        one, sound = register[name]["abc".index(letter)], sounds[name]
        loop = bool(sound.get("loop"))
        made = "made" in sound
        if not made:
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(drafts(page) / one["file"]),
                            "-ac", "1", "-c:a", "libmp3lame", "-q:a", "5" if loop else "4", str(TO / played)],
                           check=True)
        entry = dict(cat="jeu", id=f"jeu-{name}", name=sound["name"],
                     text=text,
                     duration=one["long"], loop=loop, round=int(page[1:] or 1), status=status, generated=made,
                     sources=one["sources"],
                     integration=("en jeu : jouée en direct, sans fichier " if made else
                                  f"en jeu : assets/sfx/jeu/{played} ") + (
                         "(à valider à l'oreille)" if waiting else f"(choisi par le joueur le {date.today()})"))
        if old:
            catalog[catalog.index(old)] = entry
        else:
            catalog.append(entry)
    CATALOG.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n")
    print(len(KEEP), "sons,", sum(f.stat().st_size for f in TO.glob("*.mp3")) // 1024, "Ko")


if __name__ == "__main__":
    main()
