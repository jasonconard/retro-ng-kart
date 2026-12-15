import { setHubNodes } from "../hub-node-materials";
import { HUB_NODE_MATERIALS } from "./hub-materials.tsl";

/*
 * The island in TSL (the WebGPU migration's groundwork): its shared uniforms as nodes
 * and its shared shader functions. Loaded on demand only (`import("./tsl")`): it
 * pulls three/tsl, kept out of the initial bundle (tsl-isolation.spec.ts).
 */

export * from "./hub-fauna.tsl";
export * from "./hub-functions.tsl";
export * from "./hub-grass.tsl";
export * from "./hub-ground.tsl";
export * from "./hub-lit.tsl";
export * from "./hub-materials.tsl";
export * from "./hub-uniforms.tsl";
export * from "./hub-water.tsl";
export * from "./tsl-bind";
export * from "./tsl-budget";

/**
 * The island's TSL twins installed: its modules build them instead of their GLSL
 * (the island on a node renderer, hub-node-materials.ts)
 */
export function installHubNodeMaterials() {
  setHubNodes(HUB_NODE_MATERIALS);
}
