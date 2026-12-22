/**
 * Ce que partagent les outils des défis (plan-courses, plan-overrides, plan-themes) :
 * l'île chargée depuis le disque, entière, et son sol praticable (CourseGround), les
 * parcours déjà posés réservés, un sol restreint à quelques biomes.
 */
import { readFileSync } from "node:fs";
import { Island } from "../../src/app/engine/hub/island";
import { decodeBossArenas } from "../../src/app/engine/hub/boss/boss-catalog";
import {
  CourseGround,
  closedRaceBoxes,
} from "../../src/app/engine/hub/challenges/course-ground";
import type { PlanGround } from "../../src/app/engine/hub/challenges/course-planner";
import type { RegionCourses } from "../../src/app/engine/hub/challenges/challenge-courses";

export const DIR = "src/assets/hub/island1/";

globalThis.fetch = (async (url: string) => {
  try {
    return new Response(readFileSync(String(url)));
  } catch {
    return new Response(null, { status: 404 });
  }
}) as typeof fetch;

/** L'île entière chargée et son sol praticable */
export async function loadGround(): Promise<{
  island: Island;
  ground: CourseGround;
}> {
  const island = await Island.load(DIR);
  for (let ry = 0; ry < island.info.regionRows; ry++) {
    for (let rx = 0; rx < island.info.regionCols; rx++) {
      await island.ensureRegion(rx, ry);
    }
  }
  const features = JSON.parse(readFileSync(`${DIR}features.json`, "utf8")) as {
    circuits: { box: [number, number, number, number] }[];
  };
  // (les circuits courus sur l'île dans un domaine fermé, races.json `box` — le
  // Gala, sans pièges, n'est pas dans features.json)
  const races = JSON.parse(readFileSync(`${DIR}races.json`, "utf8")) as {
    circuits: { id: string; box?: [number, number, number, number] }[];
  };
  const ground = new CourseGround(island, {
    circuits: [
      ...features.circuits.map((c) => c.box),
      ...closedRaceBoxes(races),
    ],
    bosses: decodeBossArenas(island.info.bosses),
    spots: ((island.info.hintSteles ?? []) as { x: number; y: number }[]).map(
      (s) => [s.x, s.y, 90] as const
    ),
  });
  return { island, ground };
}

/** Les points d'un parcours du socle réservés pour les suivants (plan-courses.ts) */
export function takeCourse(ground: CourseGround, course: RegionCourses) {
  const r = 220;
  for (const c of [course.drift, course.jump]) {
    if (!c) continue;
    ground.taken.push([c.start.x, c.start.y, r]);
  }
  for (const g of course.drift?.gates ?? []) ground.taken.push([g.x, g.y, r]);
  for (const t of course.jump?.targets ?? []) ground.taken.push([t.x, t.y, r]);
  if (course.jump) {
    ground.taken.push([course.jump.ramp.a[0], course.jump.ramp.a[1], r]);
  }
  const trial = course.trial;
  if (trial) {
    for (const g of [trial.start, ...trial.gates, trial.finish]) {
      ground.taken.push([g.x, g.y, 160]);
    }
  }
}

/** Le sol restreint à ces biomes (ailleurs : réservé) */
export function biomeGround(
  island: Island,
  ground: PlanGround,
  biomes: readonly string[]
): PlanGround {
  const set = new Set(biomes);
  return {
    inside: (x, y) => ground.inside(x, y),
    heightAt: (x, y) => ground.heightAt(x, y),
    wet: (x, y) => ground.wet(x, y),
    blocked: (x, y) => ground.blocked(x, y),
    covered: (x, y) => ground.covered(x, y),
    bridge: (x, y) => ground.bridge(x, y),
    road: (x, y) => ground.road(x, y),
    reserved: (x, y) =>
      ground.reserved(x, y) || !set.has(island.biomeAt(x, y)?.id ?? ""),
  };
}

/** Le texte d'un fichier de données généré (JSON compact, une zone par ligne) */
export function dataBody(value: unknown): string {
  return JSON.stringify(value, null, 0).replace(/},"(\w+)":{/g, '},\n"$1":{');
}

/**
 * Le sol à chaque point d'un tracé (island.ground, la moyenne d'un petit disque, les
 * murs et l'eau profonde comptés comme le sol voisin) : 2 décimales
 */
export function routeGrip(
  island: Island,
  path: readonly (readonly [number, number])[]
): number[] {
  return path.map(([x, y]) => {
    let sum = 0;
    let n = 0;
    for (const [dx, dy] of [
      [0, 0],
      [10, 0],
      [-10, 0],
      [0, 10],
      [0, -10],
    ]) {
      const g = island.ground(x + dx, y + dy);
      if (g > 0.3) {
        sum += Math.min(1, g);
        n++;
      }
    }
    return n > 0 ? Math.round((sum / n) * 100) / 100 : 1;
  });
}
