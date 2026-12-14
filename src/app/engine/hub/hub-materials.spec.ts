import { MeshBasicMaterial, ShaderChunk, ShaderLib } from "three";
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
  it("mark the mine's timbers and wagons, the gears, the foundry's bricks", () => {
    expect(materials("gorgemine")).toEqual(
      new Set([MATERIAL.none, MATERIAL.wood, MATERIAL.iron])
    );
    const works = materials("gorgeworks");
    for (const m of [MATERIAL.brass, MATERIAL.copper, MATERIAL.iron]) {
      expect(works.has(m)).toBe(true);
    }
    expect(materials("gorgehouse").has(MATERIAL.brick)).toBe(true);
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
