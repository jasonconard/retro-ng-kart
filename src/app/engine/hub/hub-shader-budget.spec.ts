import { MeshBasicMaterial, ShaderChunk, ShaderLib } from "three";
import type { WebGLProgramParametersWithUniforms } from "three";
import { describe, expect, it } from "vitest";
import { setHubDecals } from "./hub-decals";
import { setHubGroundBiomes, withHubGround } from "./hub-ground";
import { litByHub, setHubBiomeCount } from "./hub-light";
import type { Island } from "./island";

interface NodeFs {
  readFileSync(path: string, encoding?: string): string;
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

/**
 * The uniform vectors a phone's GPU gives a fragment shader: WebGL 2 promises 224,
 * many Android phones (Adreno) stop at 256. Over it the shader does not compile and
 * its meshes are not drawn (the island's ground vanished on Android in 0.1.18, at 259)
 */
const PHONE_FRAGMENT_VECTORS = 256;
/** Kept free under it: what three.js declares itself (diffuse, opacity, the fog...) */
const THREE_OWN = 8;
/** And a margin, for the next biome or decal */
const MARGIN = 6;
/** The texture units WebGL 2 promises a fragment shader */
const PHONE_TEXTURE_UNITS = 16;

/** A three.js shader with its includes written out */
function resolve(source: string): string {
  return source.replace(/#include <(\w+)>/g, (_, name: string) =>
    resolve(ShaderChunk[name as keyof typeof ShaderChunk] as string)
  );
}

/** The uniform vectors a matrix takes (one per row) */
const MATRIX_ROWS: Record<string, number> = { mat3: 3, mat4: 4 };

/** The uniform vectors and texture units a shader's own declarations take */
function cost(source: string): { vectors: number; samplers: number } {
  let vectors = 0;
  let samplers = 0;
  for (const m of source.matchAll(
    /uniform\s+(?:highp\s+|mediump\s+|lowp\s+)?(\w+)\s+\w+\s*(?:\[(\d+)])?\s*;/g
  )) {
    const size = m[2] ? Number(m[2]) : 1;
    if (m[1].startsWith("sampler")) {
      samplers += size;
    } else {
      vectors += size * (MATRIX_ROWS[m[1]] ?? 1);
    }
  }
  return { vectors, samplers };
}

describe("the island's ground shaders on a phone", () => {
  it("stay under a phone GPU's uniform vectors and texture units", async () => {
    const fs = await nodeFs();
    const info = JSON.parse(
      fs.readFileSync("src/assets/hub/island1/island.json", "utf8")
    ) as Island["info"];
    setHubBiomeCount(info.biomes.length);
    setHubGroundBiomes(info.biomes);
    setHubDecals("", info.decals, info.decalPages);
    const base = resolve(ShaderLib.basic.fragmentShader);
    const three = cost(base);
    for (const mode of ["terrain", "road"] as const) {
      const material = litByHub(
        new MeshBasicMaterial({ vertexColors: true }),
        withHubGround(mode)
      );
      const shader = {
        vertexShader: resolve(ShaderLib.basic.vertexShader),
        fragmentShader: base,
        uniforms: {},
      } as unknown as WebGLProgramParametersWithUniforms;
      material.onBeforeCompile(shader, undefined as never);
      const own = cost(shader.fragmentShader);
      const vectors = own.vectors - three.vectors + THREE_OWN;
      const samplers = own.samplers - three.samplers + 1;
      expect(vectors, `${mode}: uniform vectors`).toBeLessThanOrEqual(
        PHONE_FRAGMENT_VECTORS - MARGIN
      );
      expect(samplers, `${mode}: texture units`).toBeLessThanOrEqual(
        PHONE_TEXTURE_UNITS
      );
    }
  });
});
