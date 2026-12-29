/**
 * Les drifts REFAITS de chaque zone (2026-12-29), sur la recette des moulins à vent : de
 * longues courbes enchaînées, une porte par courbe, un bout droit entre deux pour le
 * turbo. L'outil cherche près du départ actuel, sur le sol sans ses plantes (le jeu les
 * retire le long de la ligne : course-clearings.ts), et ne garde qu'un tracé que trois
 * pilotes finissent sans un choc, l'or largement pris par le kart par défaut.
 *
 *   npx esbuild tools/challenges/plan-drifts.ts --bundle --platform=node --format=esm \
 *     --outfile=/tmp/plan-drifts.mjs --log-level=warning --tsconfig=tsconfig.json \
 *     && node /tmp/plan-drifts.mjs zone… [--ecrit]
 *
 * Ensuite : measure-times.ts --ecrit drift-<zone>, redrawn-courses.ts, npx ng test.
 */
import { readFileSync } from "node:fs";
import { plants, random } from "./bare-ground";
import type { CarnetRegionId } from "../../src/app/engine/hub/carnet/carnet-catalog";
import {
  CHALLENGES,
  DRAWN_DRIFT_MEDALS,
  DRIFT_TIME,
} from "../../src/app/engine/hub/challenges/challenge-catalog";
import { DRAWN_COURSES } from "../../src/app/engine/hub/challenges/challenge-courses";
import { GENERATED_OVERRIDES } from "../../src/app/engine/hub/challenges/challenge-overrides.data";
import {
  TRIAL_GRADE,
  courseFaults,
  freeAt,
} from "../../src/app/engine/hub/challenges/course-planner";
import {
  amidRoad,
  laneTrouble,
} from "../../src/app/engine/hub/challenges/roadside";
import { driveDrift } from "../../src/app/engine/hub/challenges/testing/challenge-drives";
import { takenSpots } from "../../src/app/engine/hub/challenges/testing/challenge-spots";
import { bench } from "./bench-ground";
import { driftOf } from "./drawn-drift";
import { writeOverride } from "./treats-file";
import { type Way, wayRounded } from "./way";

const args = process.argv.slice(2);
const write = args.includes("--ecrit");
/** Une autre recherche : --graine=2 */
const seed = Number(
  args.find((a) => a.startsWith("--graine="))?.split("=")[1] ?? 0
);
const zones = args.filter((a) => !a.startsWith("--")) as CarnetRegionId[];
/** Une zone serrée : le départ cherché plus loin, la bande plus étroite (px) */
const TIGHT: Partial<Record<CarnetRegionId, { from: number; room: number }>> = {
  gres: { from: 1100, room: 34 },
  sakura: { from: 900, room: 38 },
};

const GATES = 6;
const HALF = 48;
/** La carte des endroits libres : son pas, jusqu'où, la place de part et d'autre (px) */
const CELL = 16;
const REACH = 2300;
const ROOM = 48;
const PILOTS = ["hat-trick", "loki", "turbo-tina"];

const { ground, pilot } = await bench();
const spots = takenSpots(
  JSON.parse(
    readFileSync("src/assets/hub/island1/arenas.json", "utf8")
  ) as Parameters<typeof takenSpots>[0]
);

for (const zone of zones) {
  const old = DRAWN_COURSES[zone]!.drift!.start;
  const t0 = Date.now();
  const { from: far, room } = TIGHT[zone] ?? { from: 550, room: ROOM };
  // Les autres défis : leurs départs, leurs portes, leurs cibles
  const taken: [number, number, number][] = [];
  for (const c of CHALLENGES) {
    if (c.id === `drift-${zone}` || !c.start) continue;
    taken.push([c.start.x, c.start.y, 190]);
    const route = c.trial ?? c.theme?.course.route;
    for (const g of route ? [...route.gates, route.finish] : []) {
      taken.push([g.x, g.y, 110]);
    }
    for (const g of [...(c.jump?.targets ?? []), ...(c.drift?.gates ?? [])]) {
      taken.push([g.x, g.y, 130]);
    }
    if (c.jump) taken.push([c.jump.ramp.b[0], c.jump.ramp.b[1], 130]);
  }
  // (les villages, les kiosques, ce que le jeu pose : challenge-spots.ts)
  taken.push(
    ...spots.map(({ x, y, r }): [number, number, number] => [x, y, r + 20])
  );
  const near = taken.filter(
    ([x, y]) => Math.hypot(x - old.x, y - old.y) < REACH + 300
  );
  const side = Math.ceil((REACH * 2) / CELL);
  const [ox, oy] = [old.x - REACH, old.y - REACH];
  const raw = new Uint8Array(side * side);
  const roads = new Uint8Array(side * side);
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const [x, y] = [ox + i * CELL, oy + j * CELL];
      const free =
        freeAt(ground, x, y, TRIAL_GRADE - 0.04) &&
        !near.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r);
      raw[j * side + i] = free ? 0 : 1;
      roads[j * side + i] = ground.road(x, y) ? 1 : 0;
    }
  }
  const shut = new Uint8Array(side * side);
  const k = Math.ceil(room / CELL);
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      if (!raw[j * side + i]) continue;
      for (let dj = -k; dj <= k; dj++) {
        for (let di = -k; di <= k; di++) {
          if (Math.hypot(di, dj) * CELL > room) continue;
          const [a, b] = [i + di, j + dj];
          if (a >= 0 && b >= 0 && a < side && b < side) shut[b * side + a] = 1;
        }
      }
    }
  }
  const cell = (x: number, y: number) => {
    const i = Math.round((x - ox) / CELL);
    const j = Math.round((y - oy) / CELL);
    return i < 0 || j < 0 || i >= side || j >= side ? -1 : j * side + i;
  };
  const open = (x: number, y: number) => {
    const c = cell(x, y);
    return c >= 0 && shut[c] === 0;
  };
  const rnd = random(
    20_261_229 + seed * 7919 + zone.length * 97 + zone.charCodeAt(0)
  );
  interface Found {
    corners: [number, number][];
    radius: number;
    cost: number;
  }
  const found: Found[] = [];
  const last = t0 + 45_000;
  let tries = 0;
  while (Date.now() < last && found.length < 400) {
    tries++;
    const a0 = rnd() * Math.PI * 2;
    const d0 = far * rnd();
    const start: [number, number] = [
      old.x + Math.cos(a0) * d0,
      old.y + Math.sin(a0) * d0,
    ];
    if (!open(...start) || roads[cell(...start)]) continue;
    const radius = 245 + rnd() * 40;
    let heading = rnd() * Math.PI * 2;
    const corners: [number, number][] = [start];
    let sign = rnd() < 0.5 ? -1 : 1;
    let cut = 0;
    let stuck = false;
    const trail: [number, number][] = [];
    // (un bout de plus : quelques essais, puis on repart de zéro)
    for (let n = 0; n <= GATES && !stuck; n++) {
      stuck = true;
      for (let attempt = 0; attempt < 14; attempt++) {
        const turn = ((68 + rnd() * 44) * Math.PI) / 180;
        const nextCut = n === GATES ? 0 : radius * Math.tan(turn / 2);
        const straight = n === 0 ? 300 : n === GATES ? 260 : 190;
        const length = cut + nextCut + straight + rnd() * 160;
        const from = corners.at(-1)!;
        const to: [number, number] = [
          from[0] + Math.sin(heading) * length,
          from[1] + Math.cos(heading) * length,
        ];
        const s = rnd() < 0.85 ? -sign : sign;
        const after = heading + s * turn;
        // Le nouveau bout, seul : son droit, puis son arc
        const bit = wayRounded(
          n === GATES
            ? [
                [
                  from[0] + Math.sin(heading) * cut,
                  from[1] + Math.cos(heading) * cut,
                ],
                to,
              ]
            : [
                [
                  from[0] + Math.sin(heading) * cut,
                  from[1] + Math.cos(heading) * cut,
                ],
                to,
                [
                  to[0] + Math.sin(after) * nextCut * 2.2,
                  to[1] + Math.cos(after) * nextCut * 2.2,
                ],
              ],
          radius
        );
        const until = n === GATES ? bit.length : bit.length - nextCut * 1.2;
        const points: [number, number][] = [];
        let good = true;
        for (let at = 0; at <= until && good; at += 16) {
          const p = bit.at(at);
          good =
            open(p.x, p.y) &&
            !trail.some(
              ([x, y], i) =>
                i < trail.length - 26 && Math.hypot(x - p.x, y - p.y) < 230
            );
          points.push([p.x, p.y]);
        }
        if (!good) {
          sign = rnd() < 0.5 ? -sign : sign;
          continue;
        }
        trail.push(...points);
        corners.push(to);
        heading = after;
        cut = nextCut;
        sign = s;
        stuck = false;
        break;
      }
    }
    if (stuck) continue;
    let crossed = 0;
    let climb = 0;
    trail.forEach(([x, y], i) => {
      crossed += roads[cell(x, y)];
      const q = trail[i - 1];
      if (q) climb += Math.abs(ground.heightAt(x, y) - ground.heightAt(...q));
    });
    let felled = 0;
    for (const [x, y] of plants) {
      if (
        Math.abs(x - old.x) < REACH &&
        Math.abs(y - old.y) < REACH &&
        trail.some(([a, b]) => Math.hypot(a - x, b - y) < 44)
      ) {
        felled++;
      }
    }
    found.push({
      corners,
      radius,
      cost: felled * 4 + crossed * 5 + climb * 0.8 + d0 * 0.06,
    });
  }
  found.sort((a, b) => a.cost - b.cost);
  console.log(
    `${zone} : ${found.length} tracés en ${tries} essais, ${((Date.now() - t0) / 1000).toFixed(0)} s`
  );
  let kept = false;
  const why: string[] = [];
  for (const { corners: exact, radius: r, cost } of found.slice(0, 260)) {
    if (Date.now() > last + 60_000) break;
    const radius = Math.round(r);
    const corners = exact.map(([x, y]): [number, number] => [
      Math.round(x),
      Math.round(y),
    ]);
    const way: Way = wayRounded(corners, radius);
    const drift = driftOf(way, corners, HALF, (x, y) => ground.heightAt(x, y));
    const faults = courseFaults(ground, "drift", drift);
    if (
      faults.length > 0 ||
      amidRoad(ground, drift.start.x, drift.start.y) ||
      laneTrouble(ground, drift.start, false) > 0
    ) {
      why.push(faults[0] ?? "départ");
      continue;
    }
    const window = DRIFT_TIME.base + DRIFT_TIME.gate * GATES;
    const runs = PILOTS.map((who) => driveDrift(pilot(who), drift, window));
    const gold = DRAWN_DRIFT_MEDALS[2] * GATES;
    // (l'or au kart par défaut et à un autre ; les trois finissent sans un choc)
    const golds = runs.filter((r) => r.points! >= gold * 1.1).length;
    if (
      !runs.every((r) => r.ok && r.walls === 0) ||
      runs[0].points! < gold * 1.1 ||
      golds < 2
    ) {
      why.push(
        runs.map((r) => `${r.points} ${r.note} chocs ${r.walls}`).join(" / ")
      );
      continue;
    }
    // (et sur la même ligne, parti un peu à côté : l'or ne tient pas à un pixel)
    const beside = [-5, 5].map((off) => {
      const { x, y, rotation } = drift.start;
      const a = (rotation * Math.PI) / 180;
      const start = {
        x: x + Math.cos(a) * off,
        y: y - Math.sin(a) * off,
        rotation,
      };
      return driveDrift(pilot(PILOTS[0]), { ...drift, start }, window);
    });
    if (!beside.every((r) => r.ok && r.points! >= gold)) {
      why.push(`fragile : ${beside.map((r) => r.points).join(" / ")}`);
      continue;
    }
    kept = true;
    console.log(
      `  gardé (coût ${cost.toFixed(0)}, rayon ${radius.toFixed(0)}, ${Math.round(way.length)} px, départ à ${Math.round(Math.hypot(drift.start.x - old.x, drift.start.y - old.y))} px) : ${runs.map((r) => `${r.points} pts ${r.time.toFixed(1)} s`).join(", ")}`
    );
    console.log(
      `  coins : ${JSON.stringify(corners.map((c) => c.map(Math.round)))}`
    );
    if (write) writeOverride(GENERATED_OVERRIDES, zone, { drift });
    break;
  }
  if (!kept)
    console.log(`  AUCUN tracé gardé\n    ${why.slice(0, 12).join("\n    ")}`);
}
