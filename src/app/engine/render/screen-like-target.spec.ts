import { describe, expect, it } from "vitest";
import { bgraToRgba, likeScreen } from "./screen-like-target";

const target = () => ({
  samples: 0,
  depthBuffer: false,
  stencilBuffer: false,
  texture: { colorSpace: "", internalFormat: null as string | null },
});

describe("likeScreen", () => {
  it("gives a target the screen's samples, color space, depth-stencil and canvas format", () => {
    const made = target();
    const bgra = likeScreen(made, {
      samples: 4,
      outputColorSpace: "srgb-linear",
      backend: {
        isWebGPUBackend: true,
        utils: { getPreferredCanvasFormat: () => "bgra8unorm" },
      },
    });
    expect(bgra).toBe(true);
    expect(made.samples).toBe(4);
    expect(made.depthBuffer && made.stencilBuffer).toBe(true);
    expect(made.texture.colorSpace).toBe("srgb-linear");
    expect(made.texture.internalFormat).toBe("bgra8unorm");
  });

  it("leaves the format to three on WebGL 2 (its internal format a GL one)", () => {
    const made = target();
    expect(
      likeScreen(made, {
        samples: 0,
        outputColorSpace: "srgb-linear",
        backend: {},
      })
    ).toBe(false);
    expect(made.texture.internalFormat).toBeNull();
  });
});

describe("Les constructions TSL partagées avec l'écran", () => {
  it("gives a screen-like target's context the screen's state, not another one's", () => {
    // (three's contexts: a state by target)
    const made: Record<string, { stateKey: string }> = {};
    const contexts = {
      get: (target: { id: string } | null) => {
        const key = target ? target.id : "default";
        made[key] ??= { stateKey: key };
        return made[key];
      },
    };
    const renderer = {
      samples: 4,
      outputColorSpace: "srgb",
      backend: {},
      _renderContexts: contexts,
    };
    const like = { ...target(), id: "like" };
    const other = { ...target(), id: "other" };
    likeScreen(like, renderer);
    likeScreen(like, renderer);
    expect(contexts.get(like).stateKey).toBe("default");
    expect(contexts.get(other).stateKey).toBe("other");
    expect(contexts.get(null).stateKey).toBe("default");
  });
});

describe("bgraToRgba", () => {
  it("swaps red and blue", () => {
    expect([...bgraToRgba(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))]).toEqual([
      3, 2, 1, 4, 7, 6, 5, 8,
    ]);
  });
});
