import { DataTexture, HalfFloatType, RGBAFormat, Vector4 } from "three";
import type { Texture } from "three";

/*
 * Le masque des ombres au sol (chantier « ombres v2 », 2026-12-22 ; étude :
 * docs/nuit/ombres/etude.md) : une image vue de dessus d'un carré autour du kart, où
 * hub-shadows.ts dessine les taches d'ombre des décors proches, que les matériaux de
 * l'île lisent par leur position monde (x, y) : le sol, les routes, les tabliers au
 * pixel ; les décors, l'herbe, les fleurs, les animaux à leur pied (une lecture par
 * sommet). Ses texels :
 * - r : la force de l'ombre (0..1 : la tache, sa forme et son opacité) ;
 * - g : le haut de la tranche ombrée (px, par rapport à uShadowMapBox.w) : au-dessus,
 *   rien (le sommet de l'arbre qui la jette, moins ce que le soleil descend en
 *   s'éloignant) ;
 * - b : le bas, en négatif (au-dessous, rien : le sol au pied d'une falaise n'a pas
 *   l'ombre des arbres du plateau, ni le souterrain celle des arbres au-dessus).
 * Plusieurs taches sur un texel : le plus fort et l'union des tranches (mélange MAX).
 *
 * Toujours lié, neutre quand c'est coupé (uShadowMapLight.z à 0) : aucune variante de
 * matériau, rien à recompiler en changeant de niveau. Ce module n'importe que three
 * (pas three/tsl) : les uniformes, lus par hub/tsl/hub-uniforms.tsl.ts.
 */

/**
 * La lumière ôtée au cœur d'une tache : la directe (soleil, lune), l'ambiante (l'ombre
 * de contact, qui reste sous un ciel couvert et la nuit)
 */
export const SHADOW_DIRECT = 1;
export const SHADOW_AMBIENT = 0.35;

/** Le masque avant le premier (un texel sans ombre) */
const NO_SHADOW_MAP = new DataTexture(
  new Uint16Array(4),
  1,
  1,
  RGBAFormat,
  HalfFloatType
);
NO_SHADOW_MAP.needsUpdate = true;

export const HUB_SHADOW_MAP = {
  /** L'image (la cible de rendu de hub-shadows.ts) */
  uShadowMap: { value: NO_SHADOW_MAP as Texture },
  /** x, y : le coin bas-gauche du carré (monde) ; z : 1 / son côté ; w : la hauteur de référence */
  uShadowMapBox: { value: new Vector4(0, 0, 1e-6, 0) },
  /** x, y : le kart (monde) ; z, w : le fondu des ombres de z à w px de lui */
  uShadowMapFade: { value: new Vector4(0, 0, 0, 1) },
  /**
   * x : la part de la lumière directe (soleil, lune) ôtée au cœur ; y : celle de
   * l'ambiante (l'ombre de contact, visible même sous un ciel couvert) ; z : 1 allumé,
   * 0 coupé (aucune ombre, le masque lu quand même) ; w : sa taille (texels de côté)
   */
  uShadowMapLight: { value: new Vector4(SHADOW_DIRECT, SHADOW_AMBIENT, 0, 1) },
};

/** Le masque d'avant remis (l'île quittée) */
export function resetHubShadowMap() {
  HUB_SHADOW_MAP.uShadowMap.value = NO_SHADOW_MAP;
  HUB_SHADOW_MAP.uShadowMapLight.value.z = 0;
}

/** La tranche ombrée lue au-dessous et au-dessus de ses bords (px : un fondu court) */
export const SHADOW_MAP_SOFT = 2;

/**
 * Le carré du masque recentré sur (x, y) (monde) : son coin bas-gauche calé sur la
 * grille des texels (`side` / `size` px chacun), pour que les taches immobiles tombent
 * sur les mêmes texels d'un recentrage à l'autre (pas de scintillement)
 */
export function snapShadowBox(
  x: number,
  y: number,
  side: number,
  size: number
): { x0: number; y0: number } {
  const texel = side / size;
  return {
    x0: Math.floor((x - side / 2) / texel) * texel,
    y0: Math.floor((y - side / 2) / texel) * texel,
  };
}

/**
 * Faut-il redessiner le masque ? le kart (monde) loin du centre du dernier (`step`
 * px), ou la lumière des ombres changée (direction de plus de `turn` rad, allongement
 * ou opacité de plus de `change`)
 */
export function shadowMapStale(
  drawn: { cx: number; cy: number; sun: Vector4 } | null,
  x: number,
  y: number,
  sun: Vector4,
  step: number,
  turn = 0.01,
  change = 0.02
): boolean {
  if (!drawn) {
    return true;
  }
  if (Math.hypot(x - drawn.cx, y - drawn.cy) >= step) {
    return true;
  }
  const a = drawn.sun;
  const cross = a.x * sun.y - a.y * sun.x;
  const dot = a.x * sun.x + a.y * sun.y;
  return (
    Math.abs(Math.atan2(cross, dot)) > turn ||
    Math.abs(a.z - sun.z) > change * Math.max(1, a.z) ||
    Math.abs(a.w - sun.w) > change
  );
}
