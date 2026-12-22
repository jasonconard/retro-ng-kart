import type {
  JumpCourse,
  RegionCourses,
} from "../challenges/challenge-courses";
import { PRELUDE_COURSES, PRELUDE_PLACES } from "./prelude-courses.data";

/*
 * Les tremplins de l'arène du Gardien (prelude/guardian.ts) :
 *
 * - les deux GRANDS, face à face d'est en ouest, tournés vers le milieu où il titube
 *   une fois fracassé au mur ; un saut depuis l'un lui retombe dessus (ses cristaux).
 *   Dessinés et posés comme ceux des défis de saut (challenges/hub-challenge-courses.ts,
 *   challengeRamps) : des parcours de saut sans cibles ;
 * - les PETITS (GUARDIAN_HOPS), tout autour : un anneau de huit, en travers (pris en
 *   tournant autour de lui, un sur deux dans chaque sens), deux de plus près du
 *   milieu ; un petit saut (HOP_LAUNCH) qui passe son onde de choc. Si bas
 *   (HOP_RISE, PLATFORM_STEP) qu'on monte dessus par derrière sans buter. Un seul
 *   maillage pour tous (hub-challenge-courses.ts).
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

/** Un petit tremplin : sa longueur, sa hauteur au bord, sa demi-largeur (px) */
const HOP_LENGTH = 34;
const HOP_RISE = 5.5;
const HOP_HALF = 17;
/**
 * La vitesse verticale donnée à son bord (px par tick) : ~38 ticks en l'air (0,6 s),
 * l'onde (guardian.ts, ~1,75 px par tick) passe sous le kart
 */
export const HOP_LAUNCH = 0.42;
/** Les petits : (distance au milieu en px, angle en degrés, sens : 1 ou -1) */
const HOPS: readonly (readonly [number, number, number])[] = [
  ...[0, 1, 2, 3, 4, 5, 6, 7].map(
    (k) => [160, 22.5 + 45 * k, k % 2 ? -1 : 1] as const
  ),
  [78, 270, 1],
  [78, 90, -1],
];

function guardianHops(): JumpCourse["ramp"][] {
  const { x, y } = PRELUDE_PLACES.guardian;
  const floor = PRELUDE_COURSES.jump?.ramp.a[2] ?? 16;
  return HOPS.map(([r, deg, way]) => {
    const a = (deg * Math.PI) / 180;
    const cx = x + Math.cos(a) * r;
    const cy = y + Math.sin(a) * r;
    // (en travers : la tangente au cercle, dans un sens ou dans l'autre)
    const tx = -Math.sin(a) * way;
    const ty = Math.cos(a) * way;
    const half = HOP_LENGTH / 2;
    return {
      a: [cx - tx * half, cy - ty * half, floor],
      b: [cx + tx * half, cy + ty * half, floor + HOP_RISE],
      half: HOP_HALF,
    };
  });
}

export const GUARDIAN_HOPS: readonly JumpCourse["ramp"][] = guardianHops();
