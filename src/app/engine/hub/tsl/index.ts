import { setHubNodes } from "../hub-node-materials";
import { HubFunctions, buildHubFunctions } from "./hub-functions.tsl";
import { HUB_NODE_MATERIALS } from "./hub-materials.tsl";
import { HubUniformNodes, hubUniforms } from "./hub-uniforms.tsl";

/*
 * The island in TSL (the WebGPU migration's groundwork): its shared uniforms as nodes
 * and its shared shader functions. Loaded on demand only (`import("./tsl")`): it
 * pulls three/tsl, kept out of the initial bundle (tsl-isolation.spec.ts).
 */

export * from "./hub-functions.tsl";
export * from "./hub-materials.tsl";
export * from "./hub-uniforms.tsl";
export * from "./tsl-bind";
export * from "./tsl-budget";

export interface HubTsl {
  uniforms: HubUniformNodes;
  fn: HubFunctions;
}

let cached: HubTsl | null = null;

/**
 * The island's uniforms and functions for its biome slots now (built again with
 * them: another island)
 */
export function hubTsl(): HubTsl {
  const uniforms = hubUniforms();
  if (cached?.uniforms !== uniforms) {
    cached = { uniforms, fn: buildHubFunctions(uniforms) };
  }
  return cached;
}

/**
 * The island's TSL twins installed: its modules build them instead of their GLSL
 * (the island on a node renderer, hub-node-materials.ts)
 */
export function installHubNodeMaterials() {
  setHubNodes(HUB_NODE_MATERIALS);
}
