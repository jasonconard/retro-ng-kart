import type { RegionCourses } from "../challenges/challenge-courses";
import { PRELUDE_COURSES, PRELUDE_PLACES } from "./prelude-courses.data";

/*
 * Les deux tremplins de l'arène du Gardien (prelude/guardian.ts) : face à face, d'est
 * en ouest, tournés vers le milieu où il titube une fois fracassé au mur ; un saut
 * depuis l'un lui retombe dessus (ses cristaux). Dessinés et posés comme ceux des
 * défis de saut (challenges/hub-challenge-courses.ts, challengeRamps) : des parcours
 * de saut sans cibles.
 */

/** Le pied d'un tremplin, son bord : à ces distances du milieu (px) */
export const GUARDIAN_RAMP_FOOT = 176;
export const GUARDIAN_RAMP_LIP = 112;
/** Leur hauteur au bord (px : celle des défis, challenge-courses.ts RAMP) */
const RAMP_RISE = 20;
const RAMP_HALF = 24;

function guardianRamps(): Record<string, RegionCourses> {
  const { x, y } = PRELUDE_PLACES.guardian;
  // (le fond de la cuvette : celui du tremplin de la leçon, tout est à son niveau)
  const floor = PRELUDE_COURSES.jump?.ramp.a[2] ?? 16;
  const ramps: Record<string, RegionCourses> = {};
  for (const [k, side] of [-1, 1].entries()) {
    const a: [number, number, number] = [
      x + side * GUARDIAN_RAMP_FOOT,
      y,
      floor,
    ];
    const b: [number, number, number] = [
      x + side * GUARDIAN_RAMP_LIP,
      y,
      floor + RAMP_RISE,
    ];
    ramps[`prelude-gardien-${k + 1}`] = {
      jump: {
        // (le cap des karts : 90 vers l'est, 270 vers l'ouest)
        start: { x: a[0] + side * 60, y, rotation: side > 0 ? 270 : 90 },
        ramp: { a, b, half: RAMP_HALF },
        targets: [],
      },
    };
  }
  return ramps;
}

export const GUARDIAN_RAMPS: Readonly<Record<string, RegionCourses>> =
  guardianRamps();
