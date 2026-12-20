import { Color, DataTexture, Scene } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { Racer } from "../../models/racer";
import { PaintMode } from "../../arena/paint";
import { hubNodes, setHubNodes } from "../hub-node-materials";
import { HUB_NODE_MATERIALS } from "./hub-materials.tsl";
import { paintMaterial } from "./hub-paint.tsl";
import { TslBackend, compileMaterial } from "./tsl-test-kit";

const BACKENDS: TslBackend[] = ["glsl", "wgsl"];

function uniforms() {
  return {
    tPaint: {
      value: new DataTexture(new Uint8Array(16 * 16 * 4), 16, 16),
    },
    uBlue: { value: new Color("#2E6FE0") },
    uRed: { value: new Color("#D93445") },
  };
}

describe("the Peinture's paint in TSL", () => {
  afterEach(() => setHubNodes(null));

  it("is made by the game's layer when installed: transparent, over the floor", () => {
    setHubNodes(HUB_NODE_MATERIALS);
    const racers = [new Racer({ x: 0, y: 0, rotation: 0, ai: null })];
    const paint = new PaintMode({
      scene: new Scene(),
      racers,
      player: racers[0],
      active: () => racers,
      heightAt: () => 0,
      open: (x, y) => Math.hypot(x, y) < 100,
      arena: { x: 0, y: 0, radius: 100 },
      spots: [],
      bases: [
        { x: -50, y: 0 },
        { x: 50, y: 0 },
      ],
      knockOut: () => {},
      spin: () => false,
      sound: () => {},
      boost: () => {},
      elapsed: () => 0,
    });
    setHubNodes(null);
    const material = (
      paint as unknown as {
        layer: { mesh: { material: { isNodeMaterial?: boolean } } };
      }
    ).layer.mesh.material as unknown as {
      isNodeMaterial: boolean;
      transparent: boolean;
      depthWrite: boolean;
      polygonOffset: boolean;
    };
    expect(material.isNodeMaterial).toBe(true);
    expect([
      material.transparent,
      material.depthWrite,
      material.polygonOffset,
    ]).toEqual([true, false, true]);
    paint.dispose();
    expect(hubNodes()).toBeNull();
  });

  describe.each(BACKENDS)("compiled for %s", (backend) => {
    it("one texture read, thresholded (smoothstep), the night's light", () => {
      const out = compileMaterial(
        paintMaterial(uniforms()),
        undefined,
        backend
      );
      expect(out.fragment).toMatch(/smoothstep/);
      expect(out.fragment).toMatch(/uNight/);
      expect(out.budget.textures).toBe(1);
    });
  });
});
