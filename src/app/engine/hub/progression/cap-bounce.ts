import type { Racer } from "../../models/racer";
import type { IslandProp } from "../island";

/**
 * Les chapeaux de la Forêt des Champignons : un kart qui retombe dessus rebondit, plus
 * haut s'il tombe de haut. Seulement en venant d'au-dessus : on roule toujours dessous.
 * Les cotes sont celles de leurs modèles (hub-props.ts glowMushroom), en unités de
 * modèle : la hauteur du pied, le rayon du chapeau, son épaisseur, son penché.
 */
export interface CapShape {
  height: number;
  cap: number;
  capHeight: number;
  lean: number;
  /** Son élan (px par tick), au moins et au plus */
  launch: readonly [number, number];
}

export const BOUNCY_CAPS: Readonly<Record<string, CapShape>> = {
  glowgiant: {
    height: 44,
    cap: 24,
    capHeight: 7,
    lean: 4,
    launch: [1.2, 1.9],
  },
  glowtall: { height: 26, cap: 11, capHeight: 4, lean: 2.5, launch: [1, 1.5] },
  glowshroom: {
    height: 8,
    cap: 5.5,
    capHeight: 3.5,
    lean: 0.8,
    launch: [0.7, 1],
  },
};
/** Le plus loin de son pied qu'un chapeau porte (px) */
export const CAP_REACH = 90;
/** Ce qu'un chapeau rend de la vitesse de la chute */
const SPRING = 0.75;
/** Posé sur le bout du tronc (un solide) : compté sur le chapeau à ceci près (px) */
const REST = 4;
/** Le décor est posé un peu dans le sol (hub-props.ts PropPlacer) */
const SUNK = 0.5;

/** Le dessus du chapeau à (x, y), en px au-dessus de son pied ; NaN : hors de lui */
export function capTop(
  shape: CapShape,
  prop: IslandProp,
  x: number,
  y: number
): number {
  // (penché vers le +x du modèle, tourné avec lui ; la carte a son y vers le sud)
  const cx = prop.x + Math.cos(prop.rotation) * shape.lean * prop.scale;
  const cy = prop.y - Math.sin(prop.rotation) * shape.lean * prop.scale;
  const out = Math.hypot(x - cx, y - cy) / (shape.cap * prop.scale);
  if (out > 1) {
    return Number.NaN;
  }
  // (presque plat jusqu'à 0,62 du rayon, puis il plonge vers le bord)
  const rise =
    out < 0.62 ? 1 - (0.3 * out) / 0.62 : 0.7 - (0.8 * (out - 0.62)) / 0.38;
  return (shape.height + shape.capHeight * rise) * prop.scale - SUNK;
}

/**
 * L'élan (px par tick) du chapeau de hauteur `top` (px de la carte) sous un kart après
 * son pas : 0, s'il ne vient pas de le toucher en descendant. `fell` : sa vitesse
 * verticale avant le pas
 */
export function capLaunch(
  shape: CapShape,
  kart: Pick<Racer, "h" | "prevH" | "airborne">,
  top: number,
  fell: number
): number {
  if (Number.isNaN(top) || fell >= 0) {
    return 0;
  }
  const through = kart.airborne && kart.prevH >= top && kart.h < top;
  const rests = !kart.airborne && Math.abs(kart.h - top) <= REST;
  if (!through && !rests) {
    return 0;
  }
  const [least, most] = shape.launch;
  return Math.min(most, Math.max(least, -fell * SPRING));
}
