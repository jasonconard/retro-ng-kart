import type { CarnetRegionId } from "../carnet/carnet-catalog";
import { GENERATED_COURSES } from "./challenge-courses.data";
import { COURSE_OVERRIDES } from "./challenge-overrides";
import { PRELUDE_COURSES } from "../prelude/prelude-courses.data";
import { GUARDIAN_RAMPS } from "../prelude/prelude-ramps";

/**
 * Les parcours des défis du socle, posés sur l'île (docs : JEU.md « Défis ») :
 *
 * - drift : des portes de cônes à passer dans l'ordre, en dérapage ;
 * - saut : un tremplin, son élan et trois cibles au sol devant lui ;
 * - contre-la-montre : des portes obligatoires le long du tracé, l'arrivée.
 *
 * Générés depuis la carte (relief, eau, obstacles, routes) par
 * `tools/challenges/plan-courses.ts` (course-planner.ts) dans
 * challenge-courses.data.ts ; une zone peut être reprise à la main dans
 * challenge-overrides.ts (un parcours entier remplace celui généré). Le contrôle de
 * chaque zone : course-planner.spec.ts (sur les données de l'île).
 *
 * Coordonnées en px de la carte ; hauteurs en px ; caps en degrés comme ceux du kart
 * (0 : vers le bas de la carte, dx = sin, dy = cos).
 */

/** Une porte : son milieu, sa hauteur, son cap (le sens de passage), sa demi-largeur */
export interface CourseGate {
  x: number;
  y: number;
  z: number;
  rotation: number;
  half: number;
}

/** Un départ : où le kart est posé, son cap */
export interface CourseStart {
  x: number;
  y: number;
  rotation: number;
}

export interface DriftCourse {
  start: CourseStart;
  gates: CourseGate[];
  /** Sa ligne, quand elle est dessinée (tools/challenges/draw-trial.ts) */
  path?: [number, number][];
  /**
   * Une leçon : le bonus de fin à la mesure des portes passées en dérapage, des portes
   * plus larges que leurs cônes, une porte manquée laissée derrière
   */
  lesson?: boolean;
}

/** Une cible au sol : son milieu, sa hauteur, son rayon extérieur, son multiplicateur */
export interface JumpTarget {
  x: number;
  y: number;
  z: number;
  r: number;
  mult: number;
}

export interface JumpCourse {
  start: CourseStart;
  /** Le tremplin : son pied a, son bord b (x, y, hauteur), sa demi-largeur */
  ramp: {
    a: [number, number, number];
    b: [number, number, number];
    half: number;
  };
  targets: JumpTarget[];
}

export interface TrialCourse {
  /** Les lieux du départ et de l'arrivée (le nom du défi : « A → B ») */
  from: string;
  to: string;
  start: CourseStart;
  gates: CourseGate[];
  /** L'arrivée : une porte de plus, en damier */
  finish: CourseGate;
  /** Le tracé trouvé (un point tous les ~64 px), sa longueur (px) */
  path: [number, number][];
  length: number;
  /** Les plantes s'écartent du tracé, de tant de chaque côté (px, course-clearings.ts) */
  cleared?: number;
}

export interface RegionCourses {
  trial?: TrialCourse;
  drift?: DriftCourse;
  jump?: JumpCourse;
}

export type CourseKind = keyof RegionCourses;

/**
 * Le tremplin : sa longueur, sa hauteur, sa demi-largeur (px), la vitesse verticale
 * donnée à son bord (px par tick : la plateforme `launch`, hub-platforms.ts)
 */
export const RAMP = { length: 64, height: 20, half: 24, launch: 0.8 };

/**
 * Les cibles devant le bord du tremplin : leur distance, leur décalage sur le côté
 * (px, à droite du cap positif), leur rayon extérieur, leur multiplicateur. La plus
 * proche se prend en levant le pied (à demi-vitesse), la plus loin à fond en 200cc (la
 * cylindrée de l'île, ~245 px de vol : mesuré à la vraie conduite, 2026-12-25)
 */
export const JUMP_TARGETS = [
  { ahead: 118, side: -38, r: 32, mult: 1 },
  { ahead: 178, side: 38, r: 30, mult: 1.5 },
  { ahead: 240, side: -8, r: 28, mult: 2 },
] as const;

/** Les anneaux d'une cible : leur part du rayon (centre, milieu ; le reste : le bord) */
export const TARGET_RINGS = [0.3, 0.62] as const;

/** Les parcours de toutes les zones : ceux générés, ceux repris à la main par-dessus */
export const COURSES: Readonly<Partial<Record<CarnetRegionId, RegionCourses>>> =
  applyOverrides(GENERATED_COURSES, COURSE_OVERRIDES);

/**
 * Les parcours dessinés sur l'île : ceux des zones, plus ceux des leçons du prélude
 * (prelude/prelude-courses.data.ts, écrits par tools/hub/prelude_island.py) et les
 * deux tremplins de l'arène du Gardien (prelude/prelude-ramps.ts)
 */
export const DRAWN_COURSES: Readonly<
  Record<string, RegionCourses | undefined>
> = { ...COURSES, prelude: PRELUDE_COURSES, ...GUARDIAN_RAMPS };

export function applyOverrides(
  generated: Partial<Record<CarnetRegionId, RegionCourses>>,
  overrides: Partial<Record<CarnetRegionId, RegionCourses>>
): Partial<Record<CarnetRegionId, RegionCourses>> {
  const out: Partial<Record<CarnetRegionId, RegionCourses>> = {};
  const regions = new Set([
    ...Object.keys(generated),
    ...Object.keys(overrides),
  ] as CarnetRegionId[]);
  for (const region of regions) {
    out[region] = { ...generated[region], ...overrides[region] };
  }
  return out;
}

/** Le cap (degrés, celui du kart) d'un vecteur de la carte */
export function rotationOf(dx: number, dy: number): number {
  return ((((Math.atan2(dx, dy) * 180) / Math.PI) % 360) + 360) % 360;
}

/** Le sens d'un cap : [dx, dy] unitaire */
export function forwardOf(rotation: number): [number, number] {
  const a = (rotation * Math.PI) / 180;
  return [Math.sin(a), Math.cos(a)];
}

/** Les deux poteaux d'une porte (gauche puis droite, vus dans son sens) */
export function gatePosts(
  gate: CourseGate
): [[number, number], [number, number]] {
  const [fx, fy] = forwardOf(gate.rotation);
  // (à droite du sens : (fy, -fx) sur la carte, y vers le bas)
  const rx = -fy;
  const ry = fx;
  return [
    [gate.x - rx * gate.half, gate.y - ry * gate.half],
    [gate.x + rx * gate.half, gate.y + ry * gate.half],
  ];
}

/**
 * Le kart passé de (ax, ay) à (bx, by) a traversé la porte dans son sens (entre ses
 * poteaux, en avançant) : true. À l'envers, à côté, ou sans la traverser : false
 */
export function crossedGate(
  gate: CourseGate,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  margin = 0
): boolean {
  const [fx, fy] = forwardOf(gate.rotation);
  const before = (ax - gate.x) * fx + (ay - gate.y) * fy;
  const after = (bx - gate.x) * fx + (by - gate.y) * fy;
  if (!(before < 0 && after >= 0)) {
    return false;
  }
  const t = before / (before - after);
  const cx = ax + (bx - ax) * t;
  const cy = ay + (by - ay) * t;
  // (le long de la porte : à droite du sens)
  const across = (cx - gate.x) * -fy + (cy - gate.y) * fx;
  return Math.abs(across) <= gate.half + margin;
}

/**
 * Les points d'un atterrissage sur une cible : centre 100, milieu 50, bord 25, fois
 * son multiplicateur ; 0 hors de la cible
 */
export function targetPoints(target: JumpTarget, x: number, y: number): number {
  const d = Math.hypot(x - target.x, y - target.y) / target.r;
  if (d > 1) {
    return 0;
  }
  const base = d <= TARGET_RINGS[0] ? 100 : d <= TARGET_RINGS[1] ? 50 : 25;
  return Math.round(base * target.mult);
}

/** La meilleure cible sous un atterrissage, ses points (0 et -1 : aucune) */
export function landingOn(
  course: JumpCourse,
  x: number,
  y: number
): { points: number; target: number } {
  let best = { points: 0, target: -1 };
  course.targets.forEach((target, i) => {
    const points = targetPoints(target, x, y);
    if (points > best.points) {
      best = { points, target: i };
    }
  });
  return best;
}
