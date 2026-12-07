import type { PropBuilder } from "../lowpoly";
import { ROOFTOP_PROPS } from "./rooftop";
import { DOJO_PROPS } from "./dojo";
import { ICE_PROPS } from "./ice";
import { HARBOUR_PROPS } from "./harbour";
import { ALIEN_PROPS } from "./alien";
import { FROST_PROPS } from "./frost";
import { CASTLE_PROPS } from "./castle";

/**
 * The arenas' own low-poly props, by type: each arena adds its own in its file
 * (rooftop.ts, dojo.ts, ice.ts; harbour.ts, alien.ts, frost.ts, castle.ts: a circuit's)
 */
export const PROP_BUILDERS: Record<string, PropBuilder> = {
  ...ROOFTOP_PROPS,
  ...DOJO_PROPS,
  ...ICE_PROPS,
  ...HARBOUR_PROPS,
  ...ALIEN_PROPS,
  ...FROST_PROPS,
  ...CASTLE_PROPS,
};
