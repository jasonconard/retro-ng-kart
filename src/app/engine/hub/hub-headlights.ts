import { MathUtils } from "three";
import { HUB_LIGHT } from "./hub-light";

/** The lamps over the kart's foot (px: low, the light grazing the ground) */
const LAMP_HIGH = 2;
/** The lamps' spread: a share of the kart's width */
const LAMP_SPREAD = 0.35;
/** The night (uNight) from which the headlights fade in, at which they are full */
const NIGHT_ON: [number, number] = [0.04, 0.45];
/** How much stronger in fog, rain (a share, at full fog or rain) */
const MIST_BOOST = 0.35;

/**
 * The kart's headlights at night: two soft beams ahead of it, added to the hub's
 * light in its shared shader (litByHub: the ground, the roads, the props; no three.js
 * light, no shadow). Fade in at dusk, out at dawn.
 */
export function setHubHeadlights(
  /** The middle of the kart's front (world) */
  x: number,
  y: number,
  z: number,
  /** Its heading (world, unit): the lamps sit across it, as the sprite is seen */
  cos: number,
  sin: number,
  /** Where the beams aim (world, unit): where the sprite shows the kart turned */
  aimCos: number,
  aimSin: number,
  /** The kart's width (px) */
  width: number,
  /** 0..1: fog, rain */
  mist: number,
  /** Hidden, falling: off */
  shown: boolean
) {
  const on = shown
    ? MathUtils.smoothstep(HUB_LIGHT.uNight.value, NIGHT_ON[0], NIGHT_ON[1])
    : 0;
  const half = width * LAMP_SPREAD;
  HUB_LIGHT.uHeadPos.value.set(x, y, z + LAMP_HIGH);
  HUB_LIGHT.uHeadDir.value.set(aimCos, aimSin, on);
  HUB_LIGHT.uHeadSide.value.set(-sin * half, cos * half, 1 + MIST_BOOST * mist);
}
