import { MathUtils, Vector4 } from "three";
import { daylightAt, twilightAt } from "./time-of-day";

/*
 * Le « style dessiné » de l'île (feuille de route graphique, étape 3a) : l'ombrage en
 * aplats et les ombres colorées, vers l'illustration de référence
 * (docs/nuit/style-reference-2026-12-20.png). Les étapes suivantes (palettes, sol,
 * eau, contours) s'y ajouteront ; d'ici là, éteint par défaut (réglage drawStyle).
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
 * - w : 0 éteint, 1 allumé (le soleil et la lune en paliers : hub-style.tsl.ts).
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
  if (!on) {
    style.set(1, 1, 1, 0);
    return;
  }
  shadowTintAt(hour, tint);
  style.set(tint.x, tint.y, tint.z, 1);
}
