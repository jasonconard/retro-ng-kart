import type { CourseStart } from "./challenge-courses";
import { forwardOf, rotationOf } from "./challenge-courses";
import {
  type PlanGround,
  TRIAL_GRADE,
  clearBand,
  clearDisk,
} from "./course-planner";

/** Un départ : dégagé sur ce rayon (px), cherché jusqu'à cette distance de la route */
const CLEAR = 18;
const REACH = 150;

/** Au milieu de la route : de la chaussée des deux côtés de ce point */
export function amidRoad(ground: PlanGround, x: number, y: number): boolean {
  if (!ground.road(x, y)) {
    return false;
  }
  // (de part et d'autre dans TOUTES les directions sauf le long : au bord, un côté est
  // libre à moins de 12 px)
  let free = 0;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    if (!ground.road(x + Math.cos(a) * 12, y + Math.sin(a) * 12)) {
      free++;
    }
  }
  return free < 3;
}

/**
 * Un départ à côté de la route plutôt que dessus : le point dégagé le plus proche hors
 * de la chaussée, d'où l'on rejoint tout droit le tracé (`toward` : ses premiers
 * points) ; le même s'il n'y est pas, ou s'il n'y a pas la place
 */
export function besideRoad(
  ground: PlanGround,
  start: CourseStart,
  toward: readonly (readonly [number, number])[]
): CourseStart {
  if (!amidRoad(ground, start.x, start.y)) {
    return start;
  }
  const round1 = (n: number) => Math.round(n * 10) / 10;
  for (let r = 14; r <= REACH; r += 8) {
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const x = start.x + Math.cos(a) * r;
      const y = start.y + Math.sin(a) * r;
      if (ground.road(x, y) || !clearDisk(ground, x, y, CLEAR, TRIAL_GRADE)) {
        continue;
      }
      const goal = toward.find(
        ([px, py]) =>
          Math.hypot(px - x, py - y) > 60 &&
          clearBand(ground, x, y, px, py, 10, TRIAL_GRADE)
      );
      if (goal) {
        return {
          x: round1(x),
          y: round1(y),
          rotation: round1(rotationOf(goal[0] - x, goal[1] - y)),
        };
      }
    }
  }
  return start;
}

/** Le tracé qui part de ce départ : ses points d'avant le premier rejoint enlevés */
export function pathFrom(
  ground: PlanGround,
  start: CourseStart,
  path: [number, number][]
): [number, number][] {
  const k = path.findIndex(
    ([px, py]) =>
      Math.hypot(px - start.x, py - start.y) > 60 &&
      clearBand(ground, start.x, start.y, px, py, 10, TRIAL_GRADE)
  );
  return k < 0 ? path : [[start.x, start.y], ...path.slice(k)];
}

/** Le couloir devant un départ (px) : l'élan d'un saut, plus long */
const LANE = 50;
const LANE_JUMP = 90;

/** À combien de px devant un départ un solide barre l'élan du kart (0 : rien) */
export function laneTrouble(
  ground: PlanGround,
  start: CourseStart,
  jump = false
): number {
  const [fx, fy] = forwardOf(start.rotation);
  for (let ahead = 2; ahead <= (jump ? LANE_JUMP : LANE); ahead += 2) {
    for (const side of [-6, -3, 0, 3, 6]) {
      const x = start.x + fx * ahead + fy * side;
      const y = start.y + fy * ahead - fx * side;
      if (ground.blocked(x, y)) {
        return ahead;
      }
    }
  }
  return 0;
}

/**
 * Un départ décalé de peu, son élan libre : tourné vers le but (`goals` : les premiers
 * points du tracé), ou le long de son élan (sans but : un saut garde sa ligne) ; `fits` :
 * les autres règles du parcours
 */
export function clearStart(
  ground: PlanGround,
  start: CourseStart,
  goals: readonly (readonly [number, number])[],
  fits: (at: CourseStart) => boolean = () => true
): CourseStart | null {
  const round1 = (n: number) => Math.round(n * 10) / 10;
  const free = (at: CourseStart) =>
    !amidRoad(ground, at.x, at.y) &&
    clearDisk(ground, at.x, at.y, CLEAR, TRIAL_GRADE) &&
    laneTrouble(ground, at, goals.length === 0) === 0 &&
    fits(at);
  if (goals.length === 0) {
    const [fx, fy] = forwardOf(start.rotation);
    for (const d of [-20, 20, -40, 40, -60, 60, 80, 100]) {
      const at = {
        ...start,
        x: round1(start.x + fx * d),
        y: round1(start.y + fy * d),
      };
      if (free(at)) {
        return at;
      }
    }
    return null;
  }
  for (let r = 0; r <= REACH; r += 8) {
    for (let k = 0; k < (r ? 24 : 1); k++) {
      const a = (k / 24) * Math.PI * 2;
      const x = round1(start.x + Math.cos(a) * r);
      const y = round1(start.y + Math.sin(a) * r);
      const goal = goals.find(([gx, gy]) => Math.hypot(gx - x, gy - y) > 60);
      if (!goal) {
        continue;
      }
      const at = {
        x,
        y,
        rotation: round1(rotationOf(goal[0] - x, goal[1] - y)),
      };
      if (free(at)) {
        return at;
      }
    }
  }
  return null;
}
