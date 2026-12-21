import { float, mix, smoothstep, vec3 } from "three/tsl";
import type { Node } from "three/webgpu";

/*
 * Le style dessiné (hub-style.ts) dans les shaders : les morceaux partagés par la
 * lumière commune (hubLit) et celle de l'herbe. Chaque fonction rend la valeur
 * d'origine quand le style est éteint (uStyle = 1, 1, 1, 0), sans branche : le même
 * shader pour les deux rendus, rien à recompiler au basculement.
 */

type F = Node<"float">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

/**
 * Les paliers de la lumière directe (soleil, lune) : à l'ombre sous le 1er seuil,
 * à mi-lumière entre les deux, en pleine lumière au-dessus (`ndl` : le cosinus entre
 * la normale et l'astre). Comme les pilotes (kart3d.ts, deux marches), mais un palier
 * de plus pour les pentes du relief
 */
export const STYLE_BAND_SHADE = 0.06;
export const STYLE_BAND_FULL = 0.4;
/** La largeur des transitions (nettes, pas d'escalier qui scintille au seuil) */
export const STYLE_BAND_SOFT = 0.05;
/** La mi-lumière, la pleine lumière */
export const STYLE_BAND_MID = 0.6;
export const STYLE_BAND_TOP = 0.95;
/** Le soleil du style : un peu plus chaud (contre les ombres froides) */
export const STYLE_SUN_WARM = [1.06, 1.02, 0.92] as const;

/** La lumière directe en paliers (`ndl` déjà borné à 0) ; éteint : `ndl` */
export function styleBands(ndl: F, style: V4): F {
  const bands = smoothstep(
    STYLE_BAND_SHADE,
    STYLE_BAND_SHADE + STYLE_BAND_SOFT,
    ndl
  )
    .mul(STYLE_BAND_MID)
    .add(
      smoothstep(STYLE_BAND_FULL, STYLE_BAND_FULL + STYLE_BAND_SOFT, ndl).mul(
        STYLE_BAND_TOP - STYLE_BAND_MID
      )
    );
  return mix(ndl, bands, style.w) as unknown as F;
}

/** La couleur du soleil, plus chaude allumé */
export function styleSunColor(sun: V3, style: V4): V3 {
  return sun.mul(mix(vec3(1), vec3(...STYLE_SUN_WARM), style.w)) as V3;
}

/**
 * L'ambiante teintée du côté de l'ombre : des ombres colorées, pas grises ; la face
 * au soleil garde son ambiante (`sunBand` : la lumière du soleil en paliers, 0..1,
 * styleBands). Éteint, la teinte vaut 1 : l'ambiante d'origine
 */
export function styleAmbient(ambient: V3, style: V4, sunBand: F): V3 {
  const shade = float(1).sub(sunBand.div(STYLE_BAND_TOP)).clamp(0, 1);
  return ambient.mul(mix(vec3(1), style.xyz, shade)) as V3;
}
