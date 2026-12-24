import type { CarnetRegionId } from "../carnet/carnet-catalog";
import type { ThemeCourse, ZoneThemes } from "./theme-courses";
import { THEME_COURSES_DATA } from "./theme-courses.data";

/**
 * Les parcours thématiques repris à la main, par zone (theme-courses.ts) : un parcours
 * donné ici (même `id`, entier) remplace celui généré (theme-courses.data.ts), un
 * nouveau s'ajoute ; `relay` remplace le relais généré. Le contrôle de chaque zone
 * (theme-planner.spec.ts) les vérifie de la même façon. Pour en partir, copier celui
 * généré (ou le renommer : `renamed`).
 */

/**
 * Un parcours généré dont le tracé reste, ses lieux renommés (le nom d'un lieu proche
 * de son départ, de son arrivée : le générateur prenait parfois un lieu d'une autre
 * zone, ou le même pour deux tracés)
 */
function renamed(
  region: CarnetRegionId,
  id: string,
  names: { from?: string; to?: string }
): ThemeCourse {
  const course = THEME_COURSES_DATA[region]?.themes.find((t) => t.id === id);
  if (!course?.route) {
    throw new Error(`Parcours thématique inconnu : ${id}`);
  }
  return {
    ...course,
    route: {
      ...course.route,
      from: names.from ?? course.route.from,
      to: names.to ?? course.route.to,
    },
  };
}

export const THEME_OVERRIDES: Partial<
  Record<
    CarnetRegionId,
    { themes?: ThemeCourse[]; relay?: ZoneThemes["relay"] }
  >
> = {
  // (2026-12-22, étape 3) Le duel du littoral finissait « Observatoire du Volcan »
  // (à 1,7 km, dans une autre zone) : son arrivée est aux phares (180 px)
  cote: { themes: [renamed("cote", "duel-cote", { to: "Les phares" })] },
  // (2026-12-22) Les deux fuites finissaient « Lande des Macareux » : celle de la
  // marée y est vraiment (32 px) ; la coulée s'arrête au pied du volcan, à l'abri,
  // loin de la lande (1,3 km)
  volcan: {
    themes: [
      renamed("volcan", "escape-volcan", { to: "Abri au pied du volcan" }),
      // (le duel finissait « La cage du dragon », à 950 px de là)
      renamed("volcan", "duel-volcan", { to: "Crête ouest du volcan" }),
    ],
  },
};
