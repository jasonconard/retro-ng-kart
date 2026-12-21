import { dot, float, max, mix, smoothstep, vec3 } from "three/tsl";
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

/**
 * Les poids de la luminance (couleurs linéaires, Rec. 709) : la saturation tourne
 * autour d'elle, la teinte chaude ou froide la garde
 */
export const STYLE_LUMA = [0.2126, 0.7152, 0.0722] as const;
/** Le bleu ôté aux verts jaunis (sa part du rouge ajouté) */
export const STYLE_GREEN_BLUE = 0.5;
/** La palette moins poussée la nuit (sa part gardée à la nuit noire : 1 - ceci) */
export const STYLE_PALETTE_NIGHT = 0.5;

/**
 * La part de la palette du style (étape 3b) : 0 éteint, moins la nuit (les couleurs
 * vives sous la lune deviendraient criardes)
 */
export function stylePaletteAmount(style: V4, night: F): F {
  return style.w.mul(float(1).sub(night.mul(STYLE_PALETTE_NIGHT))) as F;
}

/**
 * La palette d'un biome sur une couleur (son albédo, avant la lumière), `palette` :
 * - x : la saturation autour de la luminance (1 : inchangée) ;
 * - y : la chaleur (> 0 : plus de rouge, moins de bleu ; < 0 : plus froide), à
 *   luminance gardée ;
 * - z : le gain (1 : inchangé) ;
 * - w : les verts jaunis (du rouge ajouté à ce qui est plus vert que rouge et bleu,
 *   un peu de bleu ôté : des verts d'herbe, pas bleutés ; le reste intact).
 * `amount` 0 : la couleur d'origine au bit près (`mix(a, b, 0)`)
 */
export function stylePalette(color: V3, palette: V4, amount: F): V3 {
  const luma = vec3(...STYLE_LUMA);
  const grey = dot(color, luma);
  const saturated = max(mix(vec3(grey), color, palette.x), vec3(0));
  const green = max(saturated.y.sub(max(saturated.x, saturated.z)), 0).mul(
    palette.w
  );
  const yellowed = max(
    saturated.add(vec3(green, 0, green.mul(-STYLE_GREEN_BLUE))),
    vec3(0)
  );
  const warmth = palette.y;
  const tint = vec3(float(1).add(warmth), 1, float(1).sub(warmth));
  const toned = yellowed.mul(tint.div(dot(tint, luma))).mul(palette.z);
  return mix(color, toned, amount) as unknown as V3;
}

/** Les aplats de l'eau du style (hub-water.ts WATER_TSL.tones.style) */
export interface StyleWaterBands {
  lagoon: readonly number[];
  open: readonly number[];
  deep: readonly number[];
  lagoonBand: number;
  deepBand: number;
  soft: number;
}

/**
 * L'eau du style dessiné (étape 3d) en trois aplats doux selon la distance au rivage
 * (`d`, px : + dans l'eau ; `dDeep` : la même, plus ondulée, pour le large) : le lagon
 * turquoise le long des côtes, le bleu franc du large, le bleu profond loin des terres.
 * `aa` : l'anticrénelage (px), le fondu jamais plus étroit. L'eau près (hub-water.tsl.ts)
 * et l'eau lointaine (hub-ground.tsl.ts farWaterLit) : les mêmes couleurs
 */
export function styleWaterBands(
  d: F,
  dDeep: F,
  aa: F,
  bands: StyleWaterBands
): V3 {
  const v = (rgb: readonly number[]) => vec3(rgb[0], rgb[1], rgb[2]);
  const soft = max(aa, float(bands.soft));
  const open = smoothstep(
    float(bands.lagoonBand).sub(soft),
    float(bands.lagoonBand).add(soft),
    d
  );
  const deep = smoothstep(
    float(bands.deepBand).sub(soft.mul(4)),
    float(bands.deepBand).add(soft.mul(4)),
    dDeep
  );
  return mix(
    mix(v(bands.lagoon), v(bands.open), open),
    v(bands.deep),
    deep
  ) as unknown as V3;
}
