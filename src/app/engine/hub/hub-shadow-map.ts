import { DataTexture, HalfFloatType, RGBAFormat, Vector4 } from "three";
import type { Texture } from "three";
import { wordBuffer } from "./hub-buffers";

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
 * - a : le sommet de l'objet qui jette l'ombre la plus haute ici (px, par rapport à
 *   uShadowMapBox.w, plus SHADOW_TOP_BIAS), abaissé de SHADOW_TOP_FALL vers le bord de
 *   sa tache (shadowTopCode) : un grand décor (un arbre, une maison) ne lit l'ombre que
 *   d'un objet nettement plus haut que lui — jamais la sienne.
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
const NO_SHADOW_WORDS = wordBuffer(new Uint32Array(2), "hub-shadow-map");

export const HUB_SHADOW_MAP = {
  /** L'image (la cible de rendu de hub-shadows.ts) */
  uShadowMap: { value: NO_SHADOW_MAP as Texture },
  /**
   * La même en tampon (WebGPU : hub-buffers.ts) : deux mots par texel, ses quatre
   * demi-flottants ; recopiée par hub-shadows.ts après chaque dessin
   */
  uShadowWords: { value: NO_SHADOW_WORDS },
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
  const words = HUB_SHADOW_MAP.uShadowWords;
  if (words.value !== NO_SHADOW_WORDS) {
    words.value.dispose();
    words.value = NO_SHADOW_WORDS;
  }
  HUB_SHADOW_MAP.uShadowMapLight.value.z = 0;
}

/** La tranche ombrée lue au-dessous et au-dessus de ses bords (px : un fondu court) */
export const SHADOW_MAP_SOFT = 2;

/**
 * Le canal a du masque : le sommet du plus haut objet qui jette son ombre sur le texel
 * (px, par rapport à la référence), décalé de SHADOW_TOP_BIAS (le fond de la cible,
 * effacé à 1 par three, en dessous de tout sommet possible ; un demi-flottant y garde
 * le px près), abaissé de SHADOW_TOP_FALL à mesure que la tache s'efface (son bord :
 * le sommet lu y baisse, la lecture d'un grand décor s'y efface en douceur)
 */
export const SHADOW_TOP_BIAS = 1024;
export const SHADOW_TOP_FALL = 160;
/**
 * Un grand décor lit l'ombre d'un objet plus haut que son sommet d'au moins
 * SHADOW_TOP_MARGIN px, pleinement à SHADOW_TOP_MARGIN + SHADOW_TOP_SOFT
 */
export const SHADOW_TOP_MARGIN = 2;
export const SHADOW_TOP_SOFT = 12;

/**
 * Le canal a d'une tache (pure : le même calcul que le matériau du masque) : `top` le
 * sommet de l'objet (px, par rapport à la référence), `cover` 0..1 sa tache en ce
 * point (sa forme, sans l'opacité)
 */
export function shadowTopCode(top: number, cover: number): number {
  return SHADOW_TOP_BIAS + top - SHADOW_TOP_FALL * (1 - cover);
}

/**
 * La part de l'ombre lue par un grand décor (pure, testée ; la même que
 * hubShadowAt) : le canal a lu (`code`), le sommet du décor (px, par rapport à la
 * référence) ; 0 si le plus haut objet n'est pas nettement plus haut que lui
 */
export function shadowAboveShare(code: number, top: number): number {
  const t = Math.min(
    1,
    Math.max(
      0,
      (code - SHADOW_TOP_BIAS - top - SHADOW_TOP_MARGIN) / SHADOW_TOP_SOFT
    )
  );
  return t * t * (3 - 2 * t);
}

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
