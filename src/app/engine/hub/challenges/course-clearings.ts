import { DRAWN_COURSES, TrialCourse, gatePosts } from "./challenge-courses";
import { COURSE_TREATS } from "./course-treats";
import { FOGGY, fogWay, wisps } from "./fog-way";
import { allThemes } from "./theme-courses";

/**
 * Autour des obstacles des défis (tremplins, cibles, portes), rien ne pousse : les
 * plantes de l'île qui les traverseraient (un bambou dans une planche, une fougère sur
 * une cible) sont retirées à sa lecture (Island.fetchRegion). Le reste du décor, posé à
 * la main, ne bouge pas.
 */

/** Ce qui pousse : retiré d'un obstacle */
export const PLANTS: ReadonlySet<string> = new Set([
  "pine",
  "snowpine",
  "oak",
  "birch",
  "palm",
  "jungletree",
  "sakura",
  "deadtree",
  "cactus",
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
/** De part et d'autre d'une ligne dessinée pour déraper : on y passe en travers */
const DRIFT_ROOM = 44;
/** De part et d'autre du chemin droit d'une lueur à la suivante, dans la brume */
const WISP_ROOM = 24;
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

/** Un tracé dessiné à travers la végétation : son passage */
const pathCircles = ({ path, cleared }: TrialCourse): Circle[] =>
  cleared ? path.map(([x, y]) => [x, y, cleared]) : [];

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
    all.push(
      ...(course?.drift?.path ?? []).map(([x, y]): Circle => [x, y, DRIFT_ROOM])
    );
    if (course?.trial) {
      gates.push(...course.trial.gates, course.trial.finish);
      all.push(...pathCircles(course.trial));
    }
  }
  for (const { ramps, route, id } of allThemes()) {
    all.push(...(ramps ?? []).flatMap(rampCircles));
    if (route) {
      gates.push(...route.gates, route.finish);
      all.push(...pathCircles(route));
      if (FOGGY.has(id)) {
        const lights = wisps(fogWay(route.path));
        for (let k = 1; k < lights.length; k++) {
          const [a, b] = [lights[k - 1], lights[k]];
          all.push(
            ...rampCircles({
              a: [a.x, a.y],
              b: [b.x, b.y],
              half: WISP_ROOM - RAMP_ROOM,
            })
          );
        }
      }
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

/** Les ronds par case de la carte : une plante ne regarde que les siens */
const CELL = 128;
let kept: Map<string, Circle[]> | null = null;

function sorted(): Map<string, Circle[]> {
  const cells = new Map<string, Circle[]>();
  for (const circle of circles()) {
    const [x, y, r] = circle;
    const reach = r + WIDE;
    for (let i = cellOf(x - reach); i <= cellOf(x + reach); i++) {
      for (let j = cellOf(y - reach); j <= cellOf(y + reach); j++) {
        const key = `${i},${j}`;
        const list = cells.get(key);
        if (list) {
          list.push(circle);
        } else {
          cells.set(key, [circle]);
        }
      }
    }
  }
  return cells;
}

const cellOf = (v: number) => Math.floor(v / CELL);
/** Un bosquet de bambous est plus large que son pied (px) */
const WIDE = 14;

/** Une plante dans un obstacle : à retirer (`type` : son nom, island.json propTypes) */
export function growsInCourse(type: string, x: number, y: number): boolean {
  if (!PLANTS.has(type)) {
    return false;
  }
  kept ??= sorted();
  const wide = type === "bamboogrove" ? WIDE : 0;
  return (kept.get(`${cellOf(x)},${cellOf(y)}`) ?? []).some(
    ([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r + wide
  );
}
