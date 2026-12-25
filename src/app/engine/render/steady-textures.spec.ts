import {
  BoxGeometry,
  DataTexture,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
} from "three";
import { shaderBuilder } from "../hub/tsl/tsl-test-kit";
import { type BuilderLike, steadyTextures } from "./steady-textures";

/** A box with a pixel texture (no sampler bound) or a smooth one */
function box(filter: typeof NearestFilter | typeof LinearFilter): Mesh {
  const map = new DataTexture(new Uint8Array(4), 1, 1);
  map.minFilter = map.magFilter = filter;
  return new Mesh(new BoxGeometry(), new MeshBasicMaterial({ map }));
}

type Filter = typeof NearestFilter | typeof LinearFilter;

/**
 * A texture's shader built in the background, another one built at once in one of its
 * pauses (the frame that runs meanwhile; `at`: which one, none: in every pause): the
 * bindings declared in its code, the ones bound
 */
async function bindings(own: Filter, other: Filter, steady: boolean, at = -1) {
  const builder = shaderBuilder(box(own), "wgsl");
  if (steady) {
    steadyTextures(builder as unknown as BuilderLike);
  }
  let pauses = 0;
  await builder.buildAsync(async () => {
    if (at < 0 || pauses === at) {
      shaderBuilder(box(other), "wgsl").build();
    }
    pauses++;
  });
  const bound = builder
    .getBindings()
    .flatMap((group) => (group as unknown as { bindings: unknown[] }).bindings);
  const code = builder.vertexShader + builder.fragmentShader;
  return {
    pauses,
    declared: new Set(code.match(/@binding\( \d+ \) @group\( \d+ \)/g)).size,
    bound: bound.length,
    samplers: builder.fragmentShader.match(/: sampler;/g)?.length ?? 0,
  };
}

describe("steadyTextures: a shader declares the textures it was bound with", () => {
  it("three alone: a frame in the wrong pause, a sampler nobody bound", async () => {
    const { pauses } = await bindings(NearestFilter, NearestFilter, false);
    let broken = 0;
    for (let at = 0; at < pauses; at++) {
      const one = await bindings(NearestFilter, LinearFilter, false, at);
      broken += one.declared === one.bound ? 0 : 1;
    }
    // (the day this fails, three does it right: this module can go)
    expect(broken).toBeGreaterThan(0);
  });

  it.each([
    ["pixel", NearestFilter, LinearFilter, 0],
    ["smooth", LinearFilter, NearestFilter, 1],
  ] as const)(
    "a %s texture: as bound, its own way, whenever the frame comes",
    async (_name, own, other, samplers) => {
      const { pauses } = await bindings(own, own, true);
      for (let at = -1; at < pauses; at++) {
        const one = await bindings(own, other, true, at);
        expect(one.declared, `pause ${at}`).toBe(one.bound);
        expect(one.samplers, `pause ${at}`).toBe(samplers);
      }
    }
  );
});
