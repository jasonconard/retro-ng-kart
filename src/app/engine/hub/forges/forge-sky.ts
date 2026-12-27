import { Color } from "three";
import type { SkyState } from "../time-of-day";
import { CITY } from "./city-ground";

/**
 * La nuit de la vallée, rougeoyante : la lave et les fourneaux chauffent l'air. L'ambiante,
 * l'horizon et le haut du ciel tirent vers la braise, en douceur quand on approche. Le jour
 * ne change pas.
 */

/** Toute la chaleur jusque-là, plus rien ensuite (px, du milieu de la cité) */
const NEAR = 760;
const FAR = 1350;
const AMBIENT = new Color(0.15, 0.055, 0.0);
const HORIZON = new Color(0.36, 0.12, 0.06);
const TOP = new Color(0.1, 0.04, 0.06);

/** 0 … 1 : la caméra dans la vallée (px de la carte) */
export function forgeWarmth(x: number, y: number): number {
  const t = (FAR - Math.hypot(x - CITY[0], y - CITY[1])) / (FAR - NEAR);
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/** Le ciel réchauffé (sur place, après la météo) */
export function applyForgeSky(sky: SkyState, warmth: number) {
  const amount = warmth * sky.night;
  if (amount <= 0) {
    return;
  }
  sky.ambient.r += AMBIENT.r * amount;
  sky.ambient.g += AMBIENT.g * amount;
  sky.ambient.b += AMBIENT.b * amount;
  sky.skyHorizon.lerp(HORIZON, 0.62 * amount);
  sky.skyTop.lerp(TOP, 0.45 * amount);
  sky.stars *= 1 - 0.35 * amount;
}
