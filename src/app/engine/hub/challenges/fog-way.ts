import type { Challenge } from "./challenge-catalog";
import { type RouteArrow, routeArrows } from "./route-arrows";
import { THEME_TABLE } from "./theme-table";

/**
 * LE CHEMIN DE LUEURS d'un défi dans la brume (hub-fog-lights.ts) : un point sur
 * WISP_EVERY porte un feu, tous les 240 px. On roule droit d'un feu au suivant : rien ne
 * pousse entre eux (course-clearings.ts).
 */
export const WISP_EVERY = 5;

/** Ce défi se court dans la brume */
export const isFoggy = (challenge: Pick<Challenge, "theme">): boolean =>
  challenge.theme?.entry.mood === "fog";

/** Tout le chemin, un point tous les 48 px */
export const fogWay = (
  path: readonly (readonly [number, number])[]
): RouteArrow[] => routeArrows(path.map(([x, y]) => [x, y, 0, 0]));

/** Ses feux, dans l'ordre */
export const wisps = (way: readonly RouteArrow[]): RouteArrow[] =>
  way.filter((_, k) => k % WISP_EVERY === 0);

/** Les parcours dans la brume (theme-courses.ts : `${famille}-${zone}`) */
export const FOGGY: ReadonlySet<string> = new Set(
  Object.entries(THEME_TABLE).flatMap(([zone, entries]) =>
    entries
      .filter(({ mood }) => mood === "fog")
      .map(({ family }) => `${family}-${zone}`)
  )
);
