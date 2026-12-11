import { MathUtils } from "three";
import { HUB_LIGHT } from "./hub-light";

/** The beam's source: a little above the kart's foot (px) */
const BEAM_HIGH = 10;
/** How far behind the kart's foot the beam starts (px: the light under its nose) */
const BEAM_BACK = 4;
/** The night (uNight) from which the headlights fade in, at which they are full */
const NIGHT_ON: [number, number] = [0.04, 0.45];

/**
 * The kart's headlights at night: a warm cone of light ahead of it, added to the hub's
 * light in its shared shader (litByHub: the ground, the roads, the props; no three.js
 * light, no shadow). Fade in at dusk, out at dawn.
 */
export function setHubHeadlights(
  x: number,
  y: number,
  z: number,
  cos: number,
  sin: number,
  shown: boolean
) {
  const on = shown
    ? MathUtils.smoothstep(HUB_LIGHT.uNight.value, NIGHT_ON[0], NIGHT_ON[1])
    : 0;
  HUB_LIGHT.uHeadPos.value.set(
    x - cos * BEAM_BACK,
    y - sin * BEAM_BACK,
    z + BEAM_HIGH
  );
  HUB_LIGHT.uHeadDir.value.set(cos, sin, on);
}
