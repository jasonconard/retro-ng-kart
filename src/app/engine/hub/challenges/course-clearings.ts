import { DRAWN_COURSES, gatePosts } from "./challenge-courses";
import { COURSE_TREATS } from "./course-treats";
import { allThemes } from "./theme-courses";

/**
 * Autour des obstacles des défis (tremplins, cibles, portes), rien ne pousse : les
 * plantes de l'île qui les traverseraient (un bambou dans une planche, une fougère sur
 * une cible) sont retirées à sa lecture (Island.fetchRegion). Le reste du décor, posé à
 * la main, ne bouge pas.
 */

/** Ce qui pousse : retiré d'un obstacle */
const PLANTS: ReadonlySet<string> = new Set([
  "pine",
  "snowpine",
  "oak",
  "birch",
  "palm",
  "jungletree",
  "sakura",
  "deadtree",
  "bush",
  "rock",
  "mushroom",
  "grass",
  "flowers",
  "fern",
  "bamboo",
  "bamboogrove",
  "glowtall",
  "glowshroom",
  "glowcluster",
  "pebbles",
  "deadwood",
  "log",
  "woodland",
  "swamptree",
  "undergrowth",
]);

/** Libre jusque-là au-delà d'un tremplin, d'une cible, d'un poteau (px) */
const RAMP_ROOM = 12;
const TARGET_ROOM = 6;
const POST_ROOM = 9;
const COIN_ROOM = 16;
/** Un tremplin : un rond tous les… (px) */
const RAMP_STEP = 12;

type Circle = readonly [x: number, y: number, r: number];

function rampCircles(ramp: {
  a: readonly number[];
  b: readonly number[];
  half: number;
}): Circle[] {
  const { a, b, half } = ramp;
  const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / RAMP_STEP);
  return Array.from({ length: steps + 1 }, (_, k) => [
    a[0] + ((b[0] - a[0]) * k) / steps,
    a[1] + ((b[1] - a[1]) * k) / steps,
    half + RAMP_ROOM,
  ]);
}

/** Les ronds à garder libres, une fois pour toutes */
function circles(): Circle[] {
  const all: Circle[] = [];
  const gates = [];
  for (const course of Object.values(DRAWN_COURSES)) {
    if (course?.jump) {
      all.push(...rampCircles(course.jump.ramp));
      for (const { x, y, r } of course.jump.targets) {
        all.push([x, y, r + TARGET_ROOM]);
      }
    }
    gates.push(...(course?.drift?.gates ?? []));
    if (course?.trial) {
      gates.push(...course.trial.gates, course.trial.finish);
    }
  }
  for (const { ramps, route } of allThemes()) {
    all.push(...(ramps ?? []).flatMap(rampCircles));
    if (route) {
      gates.push(...route.gates, route.finish);
    }
  }
  for (const { hops, bumps, vaults, coins } of Object.values(COURSE_TREATS)) {
    all.push(
      ...[...(hops ?? []), ...(bumps ?? []), ...(vaults ?? [])].flatMap(
        rampCircles
      ),
      ...coins.map(([x, y]): Circle => [x, y, COIN_ROOM])
    );
  }
  for (const gate of gates) {
    for (const [x, y] of gatePosts(gate)) {
      all.push([x, y, POST_ROOM]);
    }
  }
  return all;
}
let kept: Circle[] | null = null;

/** Une plante dans un obstacle : à retirer (`type` : son nom, island.json propTypes) */
export function growsInCourse(type: string, x: number, y: number): boolean {
  if (!PLANTS.has(type)) {
    return false;
  }
  kept ??= circles();
  // (un bosquet de bambous est plus large que son pied)
  const wide = type === "bamboogrove" ? 14 : 0;
  return kept.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r + wide);
}
