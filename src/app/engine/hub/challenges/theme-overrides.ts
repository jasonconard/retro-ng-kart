import type { CarnetRegionId } from "../carnet/carnet-catalog";
import type { ThemeCourse, ZoneThemes } from "./theme-courses";

/**
 * Les parcours thématiques repris à la main, par zone (theme-courses.ts) : un parcours
 * donné ici (même `id`, entier) remplace celui généré (theme-courses.data.ts), un
 * nouveau s'ajoute ; `relay` remplace le relais généré. Le contrôle de chaque zone
 * (theme-planner.spec.ts) les vérifie de la même façon. Pour en partir, copier celui
 * généré.
 */
export const THEME_OVERRIDES: Partial<
  Record<
    CarnetRegionId,
    { themes?: ThemeCourse[]; relay?: ZoneThemes["relay"] }
  >
> = {};
