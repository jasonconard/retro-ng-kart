import type { Material } from "three";
import type { Node } from "three/webgpu";

/** The node slots the island sets on its basic materials */
const SLOTS = [
  "positionNode",
  "colorNode",
  "opacityNode",
  "outputNode",
] as const;

/**
 * A basic material's program key from its node slots (the graph's own key, as a
 * NodeMaterial's). WebGPURenderer converts a MeshBasicMaterial whose slots are set,
 * but keys its program by `customProgramCacheKey()`, which for a plain material is
 * its onBeforeCompile's source: the same on every material, so two graphs (the low
 * crops and the tall ones, two props' motions) would share the first one's program
 * and uniforms. Call once the slots are set.
 */
export function keyByNodes(material: Material): void {
  material.customProgramCacheKey = () => {
    const slots = material as unknown as Record<
      string,
      Node | null | undefined
    >;
    return [
      "hub-nodes",
      ...SLOTS.map((slot) => slots[slot]?.getCacheKey() ?? "-"),
    ].join(",");
  };
}
