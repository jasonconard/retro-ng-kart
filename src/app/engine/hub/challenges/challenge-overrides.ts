import type { CarnetRegionId } from "../carnet/carnet-catalog";
import type { RegionCourses } from "./challenge-courses";

/**
 * Les parcours repris à la main, par zone (challenge-courses.ts) : un parcours donné
 * ici (`drift`, `jump` ou `trial`, entier) remplace celui généré
 * (challenge-courses.data.ts). Le contrôle de chaque zone (course-planner.spec.ts)
 * les vérifie de la même façon. Pour en partir, copier celui généré.
 */
export const COURSE_OVERRIDES: Partial<Record<CarnetRegionId, RegionCourses>> =
  {};
