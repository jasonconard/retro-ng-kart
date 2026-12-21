"""
The farms' animals out of Blender into the game: run inside Blender (e.g. through
the Blender MCP) after design/hub/blender/livestock_kit.py built them:
    p = "<repo>/tools/hub/livestock_export.py"
    exec(compile(open(p).read(), p, "exec"), {"__file__": p})

Writes
    src/app/engine/hub/livestock-models.ts   their triangles and colours (TypeScript
                                             data: no .glb loaded at run time)
    design/hub/livestock.blend               the collection "Livestock3F" alone
                                             (the open file is neither saved nor
                                             changed)

Each animal: its triangles' corners (x, y, z: model units, the game's axes, its
own origin: the object's location left out) and each triangle's palette index;
the palette (sRGB hex). hub-props.ts draws them with LowPolyBuilder.tri (its flat
normal worked out there, as every prop's), in the order of farms.py's variants:
the sheep, the brown cow, the black cow, the pig.
"""

import os

import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_TS = os.path.join(ROOT, "src", "app", "engine", "hub", "livestock-models.ts")
OUT_BLEND = os.path.join(ROOT, "design", "hub", "livestock.blend")
COLLECTION = "Livestock3F"
ORDER = [
    ("sheep", "Livestock_sheep"),
    ("cowBrown", "Livestock_cow_brown"),
    ("cowBlack", "Livestock_cow_black"),
    ("pig", "Livestock_pig"),
]


def _num(v):
    text = f"{v:.3f}".rstrip("0").rstrip(".")
    return "0" if text in ("-0", "") else text


def export():
    models = []
    for key, name in ORDER:
        obj = bpy.data.objects[name]
        mesh = obj.data
        pal = mesh.attributes["pal"].data
        positions = []
        colors = []
        for poly in mesh.polygons:
            if len(poly.vertices) != 3:
                raise ValueError(f"{name}: a face of {len(poly.vertices)} corners")
            for vi in poly.vertices:
                positions.extend(mesh.vertices[vi].co)
            colors.append(pal[poly.index].value)
        models.append((key, list(obj["palette"]), positions, colors))
    lines = [
        "// Généré par tools/hub/livestock_export.py (Blender) depuis",
        "// design/hub/blender/livestock_kit.py : ne pas modifier à la main.",
        "",
        "/**",
        " * A model as data: its triangles' corners (x, y, z: model units, +y its front,",
        " * z up, its feet on z = 0), each triangle's palette index, its palette (sRGB)",
        " */",
        "export interface DataModel {",
        "  readonly palette: readonly string[];",
        "  readonly positions: readonly number[];",
        "  readonly colors: readonly number[];",
        "}",
        "",
        "/**",
        " * The farms' animals (hub-props.ts `livestock`), in the order of farms.py's",
        " * variants: the sheep, the brown cow, the black cow, the pig",
        " */",
        "export const LIVESTOCK_MODELS: readonly DataModel[] = [",
    ]
    for key, palette, positions, colors in models:
        lines.append(f"  // ({key}: {len(colors)} triangles)")
        lines.append("  {")
        lines.append("    palette: [" + ", ".join(f'"{c}"' for c in palette) + "],")
        lines.append("    positions: [" + ", ".join(_num(v) for v in positions) + "],")
        lines.append("    colors: [" + ", ".join(str(c) for c in colors) + "],")
        lines.append("  },")
    lines.append("];")
    with open(OUT_TS, "w") as f:
        f.write("\n".join(lines) + "\n")
    print("wrote", OUT_TS, [(k, len(c)) for k, _, _, c in models])
    # (the collection alone in its own file: the open one untouched)
    col = bpy.data.collections[COLLECTION]
    col.use_fake_user = True
    os.makedirs(os.path.dirname(OUT_BLEND), exist_ok=True)
    bpy.data.libraries.write(OUT_BLEND, {col}, fake_user=True, compress=True)
    col.use_fake_user = False
    print("wrote", OUT_BLEND)


export()
