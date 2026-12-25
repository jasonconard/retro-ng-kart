import { MathUtils, Vector4 } from "three";
import { setHubPalette } from "./hub-light";
import { setWaterStyle } from "./hub-water";
import { daylightAt, twilightAt } from "./time-of-day";

/*
 * Le « style dessiné » de l'île (feuille de route graphique, étape 3a) : l'ombrage en
 * aplats et les ombres colorées, vers l'illustration de référence
 * (docs/nuit/style-reference-2026-12-20.png). Les étapes suivantes (palettes, sol,
 * eau, contours) s'y sont ajoutées ; allumé par défaut depuis le 2026-12-21 (réglage
 * drawStyle ; coupé : le style classique).
 *
 * Un seul uniforme, lu par la lumière commune (hubLit : décors, sol, faune, ponts)
 * et par celle de l'herbe et des cultures. Les deux rendus sont dans le même shader
 * et l'uniforme les mélange : basculer le style ne change qu'un nombre, aucun shader
 * ne se recompile, aucun matériau ne change. Éteint, le résultat est exactement
 * l'ancien (`mix(a, b, 0) = a`, la teinte des ombres à 1).
 *
 * uStyle :
 * - xyz : la teinte de la lumière ambiante, celle des ombres (multiplie uAmbient ;
 *   1, 1, 1 éteint) — un bleu violet froid le jour, plus violet aux crépuscules,
 *   presque rien la nuit (la nuit déjà bleue, pas assombrie) ;
 * - w : 0 éteint, 1 allumé (le soleil et la lune en paliers : hub-style.tsl.ts ; la
 *   palette des biomes, étape 3b).
 *
 * La palette (étape 3b) : par biome, une saturation, une chaleur, un gain et des verts
 * jaunis appliqués à l'albédo avant la lumière (sol, décors, faune, herbe, cultures ;
 * pas ce qui luit, ni l'eau), un vecteur par biome rangé après l'humidité dans le
 * tableau par biome (hub-light.ts uHubBiome : le même tampon d'uniformes) et mêlés
 * par uStyle.w : écrits une fois au chargement de l'île, rien à changer en basculant.
 *
 * Le sol calmé (étape 3c) : de grands aplats et quelques motifs francs au lieu du
 * grain fin, mêlé par uStyle.w × le calme du biome (hub-ground.ts, uGroundQ.z ;
 * hub/tsl/hub-ground.tsl.ts) : aucun uniforme de plus.
 *
 * L'eau et l'écume (étape 3d) : aplats selon la profondeur, liseré d'écume, vagues en
 * traits, reflets en aplats, mêlés par la part de style de l'eau rangée dans
 * uWaveCalm.w (hub-water.ts setWaterStyle ; hub/tsl/hub-water.tsl.ts) : aucun uniforme
 * de plus.
 */

/** Les ombres le jour : un bleu froid (la teinte, sa luminance ramenée à 1) */
export const SHADOW_DAY = [0.8, 0.9, 1.28] as const;
/** Aux crépuscules (aube et soir) : un violet */
export const SHADOW_TWILIGHT = [0.9, 0.78, 1.32] as const;
/** La nuit : à peine (l'ambiante de la nuit est déjà bleue) */
export const SHADOW_NIGHT = [0.94, 0.97, 1.08] as const;
/** La profondeur des ombres le jour (leur luminance ; la nuit : 1, pas plus noire) */
export const SHADOW_DEPTH_DAY = 0.94;

export const HUB_STYLE = {
  uStyle: { value: new Vector4(1, 1, 1, 0) },
};

const luma = (r: number, g: number, b: number) =>
  0.299 * r + 0.587 * g + 0.114 * b;

/**
 * La teinte des ombres à une heure (la multiplication de l'ambiante, sa luminance
 * gardée à la profondeur près), écrite dans `out` (x, y, z)
 */
export function shadowTintAt(hour: number, out: Vector4): Vector4 {
  const day = daylightAt(hour);
  const twilight = twilightAt(hour).amount;
  const mixed = [0, 1, 2].map((i) =>
    MathUtils.lerp(
      MathUtils.lerp(SHADOW_NIGHT[i], SHADOW_DAY[i], day),
      SHADOW_TWILIGHT[i],
      twilight
    )
  );
  const depth = MathUtils.lerp(1, SHADOW_DEPTH_DAY, day);
  const scale = depth / luma(mixed[0], mixed[1], mixed[2]);
  return out.set(mixed[0] * scale, mixed[1] * scale, mixed[2] * scale, out.w);
}

const tint = new Vector4();

/**
 * Le style à cette heure, allumé (`on`) ou éteint : à chaque image, quelques
 * nombres, rien à compiler
 */
export function updateHubStyle(hour: number, on: boolean) {
  const style = HUB_STYLE.uStyle.value;
  // (l'eau, étape 3d : sa part dans le tampon de l'eau)
  setWaterStyle(on ? 1 : 0);
  if (!on) {
    style.set(1, 1, 1, 0);
    return;
  }
  shadowTintAt(hour, tint);
  style.set(tint.x, tint.y, tint.z, 1);
}

/**
 * La palette d'un biome (étape 3b) : sa saturation (1 : inchangée), sa chaleur (> 0 :
 * plus chaude, < 0 : plus froide), son gain (1 : inchangé), ses verts jaunis (0 :
 * inchangés ; ~0,3 : des verts d'herbe au soleil)
 */
export interface StylePalette {
  saturation: number;
  warmth: number;
  gain: number;
  green: number;
}

/** La palette neutre (un biome sans palette, le style à moitié : hubDebug) */
export const PALETTE_NEUTRAL: StylePalette = {
  saturation: 1,
  warmth: 0,
  gain: 1,
  green: 0,
};

const palette = (
  saturation: number,
  warmth: number,
  gain = 1,
  green = 0
): StylePalette => ({ saturation, warmth, gain, green });

/**
 * Les palettes des biomes, vers l'illustration de référence : des verts francs et
 * plus jaunes, le sable et les roches chauds, la neige un peu bleutée, les biomes
 * sombres ou étranges gardés à peine poussés (leur ambiance d'abord). Par
 * l'identifiant du biome (island.json) : un biome absent reste neutre
 */
export const STYLE_PALETTES: Readonly<Record<string, StylePalette>> = {
  sea: palette(1.1, 0),
  beach: palette(1.25, 0.06, 1, 0.3),
  city: palette(1.12, 0.03, 1, 0.3),
  meadow: palette(1.08, 0.03, 0.96, 0.12),
  forest: palette(1.15, 0.04, 1.06, 0.25),
  sakura: palette(1.2, 0.02, 1, 0.25),
  taiga: palette(1.2, 0.03, 1.05, 0.3),
  rock: palette(1.3, 0.07, 1, 0.3),
  snow: palette(1.1, -0.05, 0.95, 0.2),
  jungle: palette(1.2, 0.05, 1.06, 0.45),
  volcano: palette(1.25, 0.06),
  desert: palette(1.25, 0.05),
  swamp: palette(1.15, 0.02, 1.02, 0.12),
  wasteland: palette(1.2, 0.05, 1, 0.3),
  mushroom: palette(1.2, -0.02),
  gorge: palette(1.25, 0.05, 1.03, 0.3),
  redcanyon: palette(1.35, 0.06),
  crystalwaste: palette(1.2, -0.02),
  forgevalley: palette(1.2, 0.04),
  helcrater: palette(1.15, 0),
  // (la bambouseraie : un vert de jade franc, à peine jauni, un peu plus sombre)
  bamboo: palette(1.15, 0, 0.95, 0.1),
  // (la toundra : des ocres et des roux francs, un peu froids, la lumière claire du
  // nord)
  tundra: palette(1.05, 0, 1, 0),
  // (la côte de basalte : des verts de gris salés, sourds, un peu sombres ; les
  // lichens orange gardent leur éclat)
  basalt: palette(1.0, 0, 0.95, 0),
  // (les piliers de grès : des ocres chauds et des verts francs, la lumière dorée des
  // gorges)
  sandstone: palette(1.2, 0.05, 1.02, 0.3),
  // (la Côte noire : un sable presque noir, à peine violet ; on garde ses ombres lisibles)
  blacksand: palette(1.0, 0, 1.0, 0),
};

/** La palette d'un biome par son identifiant (neutre : inconnu) */
export function stylePaletteOf(id: string): StylePalette {
  return STYLE_PALETTES[id] ?? PALETTE_NEUTRAL;
}

/** Les biomes de l'île (leurs identifiants, dans l'ordre de leurs emplacements) */
let paletteBiomes: readonly string[] = [];

/**
 * Écrit les palettes des biomes de l'île à leurs emplacements (au chargement, après
 * leur nombre : setHubBiomeCount) ; `neutral` : toutes neutres (l'étape 3a seule,
 * pour comparer : hubDebug.style(true, false))
 */
export function applyHubPalettes(
  biomes: readonly string[] = paletteBiomes,
  neutral = false
) {
  paletteBiomes = biomes;
  biomes.forEach((id, slot) => {
    const { saturation, warmth, gain, green } = neutral
      ? PALETTE_NEUTRAL
      : stylePaletteOf(id);
    setHubPalette(slot, saturation, warmth, gain, green);
  });
}
