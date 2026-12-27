import { Color, DataTexture } from "three";
import { describe, expect, it } from "vitest";
import { lavaMaterial } from "./hub-lava.tsl";
import { type TslBackend, compileMaterial } from "./tsl-test-kit";
import { lavaSheet } from "../forges/lava-view";
import "./hub-materials.tsl";

const BACKENDS: TslBackend[] = ["glsl", "wgsl"];

describe.each(BACKENDS)("La lave des forges en TSL (%s)", (backend) => {
  it("deux lectures d'une même texture, la nuit, le courant", () => {
    const material = lavaMaterial({
      tPlates: { value: new DataTexture(new Uint8Array(4), 1, 1) },
      uLavaTime: { value: 0 },
      uLava: { value: new Color("#ff681c") },
    });
    const out = compileMaterial(material, lavaSheet(), backend);
    expect(out.fragment).toMatch(/uNight/);
    expect(out.vertex).toMatch(/flow/);
    expect(out.budget.textures).toBe(1);
  });
});
