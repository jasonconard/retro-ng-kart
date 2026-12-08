import { WebGLProgramParametersWithUniforms } from "three";
import {
  HUB_DECALS,
  decalPatch,
  disposeHubDecals,
  hubDecalsKey,
  setHubDecals,
} from "./hub-decals";
import { IslandDecal } from "./island";

/** A 1 x 1 transparent PNG (no file fetched) */
const PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

function decal(page: number, k: number): IslandDecal {
  return {
    x: k * 1000,
    y: 0,
    size: 768,
    fade: 64,
    page,
    rect: [(k % 5) * 768, 0, 768, 768],
    soft: k % 2 === 0,
    swept: k % 3 === 0,
  };
}

function patched(): string {
  const shader = {
    uniforms: {},
    fragmentShader: "void main() {\n// HUB_ALBEDO\n}",
    vertexShader: "",
  } as unknown as WebGLProgramParametersWithUniforms;
  decalPatch(shader);
  return shader.fragmentShader;
}

describe("the ground's decals", () => {
  afterEach(() => disposeHubDecals());

  it("read their atlas pages: a sampler per page, not per decal", () => {
    const decals = Array.from({ length: 12 }, (_, k) =>
      decal(k < 10 ? 0 : 1, k)
    );
    setHubDecals("", decals, [
      { image: PIXEL, width: 4096, height: 4096 },
      { image: PIXEL, width: 2048, height: 768 },
    ]);
    const code = patched();
    expect(code).toContain("uniform sampler2D uDecalPages[2];");
    expect(code).toContain("uniform vec4 uDecalRects[12];");
    expect(code.match(/textureGrad\(uDecalPages\[0]/g)?.length).toBe(10);
    expect(code.match(/textureGrad\(uDecalPages\[1]/g)?.length).toBe(2);
    expect(code.match(/hubSoft = max/g)?.length).toBe(6);
    // (the swept ones keep the weather's cover off: hub-light.ts)
    expect(code.match(/hubSwept = max/g)?.length).toBe(4);
    expect(HUB_DECALS.uDecalCells.value[11].toArray()).toEqual([
      768, 0, 768, 768,
    ]);
    expect(HUB_DECALS.uDecalPageSizes.value[1].toArray()).toEqual([2048, 768]);
    expect(hubDecalsKey()).toContain("-decals12-2-");
  });

  it("take 32 decals and 4 pages at most (7 texture units with the ground's 3)", () => {
    const decals = Array.from({ length: 40 }, (_, k) => decal(k % 4, k));
    setHubDecals(
      "",
      decals,
      Array.from({ length: 6 }, () => ({ image: PIXEL, width: 64, height: 64 }))
    );
    const code = patched();
    expect(code).toContain("uniform sampler2D uDecalPages[4];");
    // (32 at most)
    expect(code).toContain("uniform vec4 uDecalRects[32];");
  });

  it("read the smooth ones (the streets) between their texels, by their alpha", () => {
    setHubDecals(
      "",
      [decal(0, 0), { ...decal(0, 1), smooth: true }],
      [{ image: PIXEL, width: 4096, height: 4096 }]
    );
    const code = patched();
    // (one loop of 4 reads for the smooth one, a nearest read for the other)
    expect(code.match(/textureGrad\(uDecalPages\[0]/g)?.length).toBe(2);
    expect(code.match(/dC \+= vec4\(dS\.rgb \* dS\.a, dS\.a\)/g)?.length).toBe(
      1
    );
    expect(hubDecalsKey()).toMatch(/-01$/);
  });

  it("draw nothing without pages", () => {
    setHubDecals("", [decal(0, 0)], []);
    expect(patched()).not.toContain("uDecalPages");
    expect(hubDecalsKey()).toBe("");
  });
});
