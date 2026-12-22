import type { CarnetRegionId } from "../carnet/carnet-catalog";
import type { RegionCourses } from "./challenge-courses";
import {
  GENERATED_OVERRIDES,
  GENERATED_PLACES,
} from "./challenge-overrides.data";

/**
 * Les parcours repris, par zone (challenge-courses.ts) : un parcours donné ici
 * (`drift`, `jump` ou `trial`, entier) remplace celui généré
 * (challenge-courses.data.ts). Ceux repris par l'outil (tools/challenges/
 * plan-overrides.ts : cherchés dans les biomes de leur zone, ou plus courts) sont dans
 * challenge-overrides.data.ts ; ceux repris à la main (HAND_OVERRIDES) passent
 * par-dessus. Le contrôle de chaque zone (course-planner.spec.ts) les vérifie de la
 * même façon. Pour en partir, copier celui généré.
 */
const HAND_OVERRIDES: Partial<Record<CarnetRegionId, RegionCourses>> = {};

export const COURSE_OVERRIDES: Partial<Record<CarnetRegionId, RegionCourses>> =
  mergeOverrides(GENERATED_OVERRIDES, HAND_OVERRIDES);

/**
 * Le lieu dont un drift ou un saut repris porte le nom (son id dans le carnet : il a
 * été reposé près d'un autre lieu de sa zone)
 */
export const COURSE_PLACES: Partial<
  Record<CarnetRegionId, { drift?: string; jump?: string }>
> = GENERATED_PLACES;

function mergeOverrides(
  a: Partial<Record<CarnetRegionId, RegionCourses>>,
  b: Partial<Record<CarnetRegionId, RegionCourses>>
): Partial<Record<CarnetRegionId, RegionCourses>> {
  const out: Partial<Record<CarnetRegionId, RegionCourses>> = { ...a };
  for (const [region, courses] of Object.entries(b) as [
    CarnetRegionId,
    RegionCourses,
  ][]) {
    out[region] = { ...out[region], ...courses };
  }
  return out;
}
