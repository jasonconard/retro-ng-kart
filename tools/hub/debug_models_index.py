"""L'index des décors de l'île pour la page cachée /debug/models.

Lit les données exportées de l'île (src/assets/hub/island1 : island.json, les régions
r*-*.props.json et r*-*.bin, landmarks.json) et, pour chaque type de décor : combien il
y en a, dans quels biomes (les plus fréquents d'abord), ses variantes vues (le 6e nombre
d'un décor : la teinte, les bits des pièces), s'il est un lieu emblématique
(landmarks.json), et les outils de tools/ qui l'écrivent (son nom entre guillemets).

Écrit src/app/pages/debug-models/models-index.ts (à relancer après un export de l'île) :

    .venv/bin/python tools/hub/debug_models_index.py
    npx eslint --fix src/app/pages/debug-models/models-index.ts
"""

from __future__ import annotations

import json
import re
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ISLAND = ROOT / "src/assets/hub/island1"
OUT = ROOT / "src/app/pages/debug-models/models-index.ts"
NO_BIOME = 255
#: Les biomes gardés par type, les variantes, les outils
TOP_BIOMES = 3
MAX_HUES = 64
MAX_TOOLS = 4


def main() -> None:
    info = json.loads((ISLAND / "island.json").read_text())
    types: list[str] = info["propTypes"]
    biomes = [b["id"] for b in info["biomes"]]
    cell, region = info["cell"], info["region"]
    side = region + 1
    count = side * side
    v2 = info.get("format", 1) >= 2

    counts: Counter[str] = Counter()
    per_biome: dict[str, Counter[str]] = defaultdict(Counter)
    hues: dict[str, Counter[int]] = defaultdict(Counter)
    for props_file in sorted(ISLAND.glob("r*-*.props.json")):
        rx, ry = (int(n) for n in props_file.name[1:].split(".")[0].split("-"))
        props = json.loads(props_file.read_text())
        if not props:
            continue
        data = (ISLAND / f"r{rx}-{ry}.bin").read_bytes()
        for prop in props:
            name = types[prop[0]]
            counts[name] += 1
            hues[name][prop[5] if len(prop) > 5 else 0] += 1
            i = min(side - 1, max(0, round(prop[1] / cell) - rx * region))
            j = min(side - 1, max(0, round(prop[2] / cell) - ry * region))
            k = j * side + i
            biome = data[count * 3 + k] if v2 else data[count * 2 + k] & 0x0F
            if not v2 and biome == 0x0F:
                biome = NO_BIOME
            if biome < len(biomes):
                per_biome[name][biomes[biome]] += 1

    landmarks = Counter()
    landmark_file = ISLAND / "landmarks.json"
    if landmark_file.exists():
        for mark in json.loads(landmark_file.read_text()):
            landmarks[types[mark[0]]] += 1

    # (the tools naming each type between quotes: the most mentions first)
    sources = {
        path: path.read_text(errors="ignore")
        for path in sorted((ROOT / "tools").rglob("*.py"))
        if path.name != Path(__file__).name
    }
    tools: dict[str, list[str]] = {}
    for name in types:
        pattern = re.compile(rf"[\"']{re.escape(name)}[\"']")
        found = Counter(
            {
                str(path.relative_to(ROOT)): len(pattern.findall(text))
                for path, text in sources.items()
            }
        )
        tools[name] = [path for path, n in found.most_common(MAX_TOOLS) if n > 0]

    entries = []
    for name in types:
        entry = {
            "count": counts[name],
            "biomes": [b for b, _ in per_biome[name].most_common(TOP_BIOMES)],
            "hues": sorted(h for h, _ in hues[name].most_common(MAX_HUES)),
            "tools": tools[name],
        }
        if landmarks[name]:
            entry["landmarks"] = landmarks[name]
        entries.append(f"  {json.dumps(name)}: {json.dumps(entry, ensure_ascii=False)},")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        "/*\n"
        " * Généré par tools/hub/debug_models_index.py (ne pas modifier à la main) : par type\n"
        " * de décor de l'île, son nombre, ses biomes (les plus fréquents d'abord), ses\n"
        " * variantes vues, ses lieux emblématiques et les outils qui l'écrivent.\n"
        " */\n\n"
        "export interface IslandPropIndex {\n"
        "  count: number;\n"
        "  biomes: string[];\n"
        "  hues: number[];\n"
        "  tools: string[];\n"
        "  landmarks?: number;\n"
        "}\n\n"
        "/** Les biomes de l'île (island.json) : identifiant, nom, couleur (0..255) */\n"
        "export const ISLAND_BIOMES: readonly (readonly [\n"
        "  string,\n"
        "  string,\n"
        "  readonly [number, number, number],\n"
        "])[] = "
        + json.dumps(
            [[b["id"], b["name"], b["color"]] for b in info["biomes"]], ensure_ascii=False
        )
        + ";\n\n"
        "export const ISLAND_PROP_INDEX: Record<string, IslandPropIndex> = {\n"
        + "\n".join(entries)
        + "\n};\n"
    )
    print(f"{OUT.relative_to(ROOT)} : {len(types)} types, {sum(counts.values())} décors")


if __name__ == "__main__":
    main()
