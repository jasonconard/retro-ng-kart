import {
  Color,
  LinearSRGBColorSpace,
  MeshBasicMaterial,
  ShaderChunk,
  ShaderLib,
} from "three";
import type { WebGLProgramParametersWithUniforms } from "three";
import { describe, expect, it } from "vitest";
import { GRAIN_ALONG, LowPolyBuilder } from "../world/lowpoly";
import { PropMaterials, propModel } from "./hub-props";
import { GRAIN_ALONG_MATERIALS, MATERIAL } from "./hub-materials";

/** The materials found on a model's vertices (their motif's quarter turn left out) */
function materials(type: string): Set<number> {
  const attribute = propModel(type)?.getAttribute("hubMaterial");
  return new Set(
    attribute ? [...attribute.array].map((m) => m % GRAIN_ALONG) : []
  );
}

/**
 * Those of the colors found on a model's faces marked with a material (a face's color
 * is its own times its jitter, ±3 %, and its gain: matched by its proportions)
 */
function markedColors(type: string, colors: readonly string[]): string[] {
  const geometry = propModel(type);
  const color = geometry?.getAttribute("color");
  const marks = geometry?.getAttribute("hubMaterial");
  const found = new Set<string>();
  for (const hex of colors) {
    const c = new Color().setStyle(hex, LinearSRGBColorSpace);
    for (let i = 0; i < (color?.count ?? 0); i++) {
      const k = [
        (color?.getX(i) ?? 0) / c.r,
        (color?.getY(i) ?? 0) / c.g,
        (color?.getZ(i) ?? 0) / c.b,
      ];
      const like =
        Math.max(...k) - Math.min(...k) < 0.01 && k[0] > 0.95 && k[0] < 1.45;
      if (like && (marks?.getX(i) ?? 0) !== 0) {
        found.add(hex);
      }
    }
  }
  return [...found];
}

/** A three.js shader with its includes written out */
function resolve(source: string): string {
  return source.replace(/#include <(\w+)>/g, (_, name: string) =>
    resolve(ShaderChunk[name as keyof typeof ShaderChunk] as string)
  );
}

/** A prop type's vertex shader, as its material builds it (its includes written out) */
function vertexShader(type: string): string {
  const material = new PropMaterials().mesh(type, 1)
    ?.material as MeshBasicMaterial;
  const shader = {
    vertexShader: ShaderLib.basic.vertexShader,
    fragmentShader: ShaderLib.basic.fragmentShader,
    uniforms: {},
  } as unknown as WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, undefined as never);
  return resolve(shader.vertexShader);
}

/** A box's faces' materials, by their normal's axis (the one they do not span) */
function boxFaces(
  color: string,
  sx: number,
  sy: number,
  sz: number
): Record<string, Set<number>> {
  const b = new LowPolyBuilder(() => 0);
  b.grainAlong = GRAIN_ALONG_MATERIALS;
  b.materialOf = { [WOOD]: MATERIAL.wood, [IRON]: MATERIAL.iron };
  b.box([0, 0, 0], sx, sy, sz, 0, color);
  const geometry = b.mesh()?.geometry;
  const position = geometry?.getAttribute("position");
  const marks = geometry?.getAttribute("hubMaterial");
  const out: Record<string, Set<number>> = {
    x: new Set(),
    y: new Set(),
    z: new Set(),
  };
  for (let i = 0; i < (position?.count ?? 0); i += 3) {
    const spans = [0, 1, 2].map((k) => {
      const values = [0, 1, 2].map((t) => position?.getComponent(i + t, k));
      return new Set(values).size > 1;
    });
    out[["x", "y", "z"][spans.indexOf(false)]].add(marks?.getX(i) ?? -1);
  }
  return out;
}
const WOOD = "#8a5a2b";
const IRON = "#333333";

describe("the pixel-art materials (Gorge rouage's essay)", () => {
  it("mark all of Gorge rouage's decor in its own materials", () => {
    // (the mine: timbers, iron, its rock and its ore)
    expect(materials("gorgemine")).toEqual(
      new Set([
        MATERIAL.none,
        MATERIAL.wood,
        MATERIAL.iron,
        MATERIAL.rock,
        MATERIAL.copper,
      ])
    );
    // (the machinery and its props: brass, copper, iron, wood, bricks and stone)
    const metals = [MATERIAL.brass, MATERIAL.copper, MATERIAL.iron];
    for (const type of ["gorgeworks", "gorgeprop"]) {
      expect(materials(type), type).toEqual(
        new Set([MATERIAL.none, ...metals, MATERIAL.wood, MATERIAL.brick])
      );
    }
    // (the places: the tower-houses' stone in courses, no rock)
    expect(materials("gorgehouse")).toEqual(
      new Set([MATERIAL.none, ...metals, MATERIAL.wood, MATERIAL.brick])
    );
  });

  // (the glass, the plaster, the canvas, the crowds, the boards, the gauges, the
  // steam, the water and the greens: their colors in no table)
  it("leave the glass, the plaster, the fabrics and the boards plain", () => {
    for (const [type, plain] of [
      ["gorgehouse", ["#3c4a5a", "#e9dcc0", "#4fc4b4", "#5fa040"]],
      ["gorgeworks", ["#e6d8b2", "#a84a30", "#c4382e", "#ece6d2", "#231e1c"]],
      ["gorgemine", ["#2e2118", "#1a1410", "#e3a06a", "#55646c"]],
    ] as const) {
      expect(markedColors(type, plain), type).toEqual([]);
    }
    // (the match finding the marked ones: the brass, the tower-houses' stone)
    expect(markedColors("gorgeworks", ["#b8903c"])).toEqual(["#b8903c"]);
    expect(markedColors("gorgehouse", ["#a9825e"])).toEqual(["#a9825e"]);
  });

  it("leave the other props without the attribute", () => {
    expect(propModel("gorgesteam")?.getAttribute("hubMaterial")).toBeFalsy();
  });

  it("never mark a glowing face", () => {
    const b = new LowPolyBuilder(() => 0);
    b.material = MATERIAL.wood;
    b.tri([0, 0, 0], [1, 0, 0], [0, 1, 0], "#ffffff");
    b.tri([0, 0, 0], [1, 0, 0], [0, 1, 0], "#ffb040", false, true);
    const marks = b.mesh()?.geometry.getAttribute("hubMaterial").array;
    expect([...(marks ?? [])]).toEqual([1, 1, 1, 0, 0, 0]);
  });

  // (the gears' grain stood still on the screen while they turned: it was read from
  // the place they had turned to, the motif drawn where the face is, not on it)
  it("read the grain from the model at rest, whatever moves the parts", () => {
    for (const type of ["gorgeworks", "gorgeprop", "gorgemine", "gorgehouse"]) {
      const source = vertexShader(type);
      const writes = [...source.matchAll(/vHubGrain\s*=\s*([^;]+);/g)];
      expect(writes.length, type).toBe(1);
      // (the attribute at rest and the instance's scale: nothing moved; the
      // swizzles left out)
      const read = new Set(writes[0][1].match(/(?<![\w.])[A-Z_a-z]\w*/g));
      expect([...read].sort(), type).toEqual([
        "hubModel",
        "length",
        "position",
      ]);
    }
    // (the parts moved indeed, by `transformed`: the gears turned, the wagon rolled)
    expect(vertexShader("gorgeworks")).toMatch(
      /transformed\.x\s*=\s*hubTurn\.x/
    );
    expect(vertexShader("gorgemine")).toMatch(
      /transformed\.y\s*\+=\s*hubAlong/
    );
  });

  it("run the wood's grain along a post and a beam, the others' as drawn", () => {
    const wood = MATERIAL.wood;
    // (a post: its sides' projections run across it, their motif turned up it)
    const post = boxFaces(WOOD, 2, 2, 12);
    expect(post.x).toEqual(new Set([wood + GRAIN_ALONG]));
    expect(post.y).toEqual(new Set([wood + GRAIN_ALONG]));
    // (a beam along x: its sides' projections along it already)
    const beam = boxFaces(WOOD, 12, 2, 2);
    expect(beam.y).toEqual(new Set([wood]));
    expect(beam.z).toEqual(new Set([wood]));
    // (the iron, the brass, the bricks: as drawn, a wall's courses level)
    expect(boxFaces(IRON, 2, 2, 12).x).toEqual(new Set([MATERIAL.iron]));
  });
});
