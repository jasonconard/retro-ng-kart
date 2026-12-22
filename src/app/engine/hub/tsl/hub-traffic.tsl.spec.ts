import {
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshBasicMaterial,
  Texture,
} from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { HUB_GLOW, litByHub, setHubBiomeCount } from "../hub-light";
import { setHubNodes } from "../hub-node-materials";
import { TRAFFIC_SHAPES, trafficModel } from "../traffic/traffic-models";
import { HUB_NODE_MATERIALS } from "./hub-materials.tsl";
import { overBudget } from "./tsl-budget";
import { compileObject } from "./tsl-test-kit";

describe("la circulation en TSL", () => {
  let index: Texture;
  beforeEach(() => {
    index = HUB_GLOW.uGlowIndex.value;
    HUB_GLOW.uGlowIndex.value = new Texture();
    setHubBiomeCount(20);
    setHubNodes(HUB_NODE_MATERIALS);
  });
  afterEach(() => {
    HUB_GLOW.uGlowIndex.value = index;
    setHubNodes(null);
    setHubBiomeCount(15);
  });

  it.each(["glsl", "wgsl"] as const)("compile en %s, dans le budget", (to) => {
    const material = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
      HUB_NODE_MATERIALS.props.traffic()
    );
    for (const shape of TRAFFIC_SHAPES) {
      const geometry = trafficModel(shape)!;
      geometry.setAttribute(
        "trafficPaint",
        new InstancedBufferAttribute(new Float32Array(16), 4)
      );
      geometry.setAttribute(
        "trafficBrake",
        new InstancedBufferAttribute(new Float32Array(4), 1)
      );
      const compiled = compileObject(
        new InstancedMesh(geometry, material, 4),
        to
      );
      for (const name of ["trafficPaint", "trafficBrake", "uNight"]) {
        expect(compiled.vertex + compiled.fragment).toContain(name);
      }
      expect(overBudget(compiled.budget)).toEqual([]);
      if (to === "glsl") {
        const locations = compiled.vertex.match(/layout\( location/g) ?? [];
        expect(locations.length).toBeLessThanOrEqual(16);
      }
      geometry.dispose();
    }
  });
});
