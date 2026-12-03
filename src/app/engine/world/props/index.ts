import type { PropBuilder } from "../lowpoly";
import { ROOFTOP_PROPS } from "./rooftop";
import { DOJO_PROPS } from "./dojo";
import { ICE_PROPS } from "./ice";

/**
 * The arenas' own low-poly props, by type: each arena adds its own in its file
 * (rooftop.ts, dojo.ts, ice.ts)
 */
export const PROP_BUILDERS: Record<string, PropBuilder> = {
  ...ROOFTOP_PROPS,
  ...DOJO_PROPS,
  ...ICE_PROPS,
};
