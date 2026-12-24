"""
Les bruitages gardés par le joueur (game-sounds-keep.json : « b », « 2b », « 3b » ou « 4b » pour les
pages suivantes) : leurs fichiers dans le jeu (src/assets/sfx/jeu/, mp3) et leurs sources au
registre (sfx-catalog.json).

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


def main():
    TO.mkdir(parents=True, exist_ok=True)
    pages = {}
    for page in ("", "-2", "-3", "-4"):
        path = HERE / f"game-sounds{page}.json"
        register = HERE / f"out/jeu{page}/registre.json"
        if path.exists() and register.exists():
            pages[page] = (json.loads(register.read_text()),
                           {s["id"]: s for g in json.loads(path.read_text()) for s in g["sounds"]})
    catalog = json.loads(CATALOG.read_text())
    before = {one["id"]: one for one in catalog}
    for name, choice in KEEP.items():
        page = f"-{choice[0]}" if choice[0] in "234" else ""
        letter = choice[-1]
        register, sounds = pages[page]
        one, sound = register[name]["abc".index(letter)], sounds[name]
        loop = bool(sound.get("loop"))
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(HERE / f"out/jeu{page}" / one["file"]),
                        "-ac", "1", "-c:a", "libmp3lame", "-q:a", "5" if loop else "4", str(TO / f"{name}.mp3")],
                       check=True)
        entry = dict(cat="jeu", id=f"jeu-{name}", name=sound["name"],
                     text=f"(tools/sfx/game-sounds.py{page.replace('-', ' ')}, version {letter})",
                     duration=one["long"], loop=loop, round=int(page[1:] or 1), status="ok", generated=False,
                     sources=one["sources"],
                     integration=f"en jeu : assets/sfx/jeu/{name}.mp3 (choisi par le joueur le {date.today()})")
        old = before.get(entry["id"])
        if old and old["text"] == entry["text"]:
            entry["integration"] = old["integration"]
        if old:
            catalog[catalog.index(old)] = entry
        else:
            catalog.append(entry)
    CATALOG.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n")
    print(len(KEEP), "sons,", sum(f.stat().st_size for f in TO.glob("*.mp3")) // 1024, "Ko")


if __name__ == "__main__":
    main()
