/**
 * Les pièces et les mini-tremplins des GRANDS TOURS (duels et contre-la-montre) : les
 * pièces assez espacées pour que le petit élan de chacune porte jusqu'à la suivante,
 * dans les bouts droits d'après les courbes ; les tremplins à côté de la ligne, quelques
 * pièces au-dessus. Chaque chose est posée une à une et le tour reconduit : ce qui gêne
 * est retiré, chaque file va là où elle fait gagner le plus.
 *
 *   npx esbuild tools/challenges/plan-tour-treats.ts --bundle --platform=node \
 *     --format=esm --outfile=/tmp/plan-tour-treats.mjs --log-level=warning \
 *     --tsconfig=tsconfig.json \
 *     && node /tmp/plan-tour-treats.mjs [défi…] --ecrit > sortie.txt \
 *     && node /tmp/plan-tour-treats.mjs --reunir sortie.txt
 *
 * Écrit : course-treats.data.ts. Ensuite : measure-times.ts --ecrit, puis les essais.
 */
import { readFileSync } from "node:fs";
import { CHALLENGES } from "../../src/app/engine/hub/challenges/challenge-catalog";
import {
  TRIAL_GRADE,
  gradeAt,
  pathFreeAt,
} from "../../src/app/engine/hub/challenges/course-planner";
import type { CourseTreats } from "../../src/app/engine/hub/challenges/course-treats";
import {
  STYLES,
  driveHard,
  driveRoute,
  throughCoins,
} from "../../src/app/engine/hub/challenges/testing/challenge-drives";
import type { IslandStrip } from "../../src/app/engine/hub/hub-platforms";
import { bench } from "./bench-ground";
import { writeTreats } from "./treats-file";
import { type Coin, coinsAlong, coinsOver, hopAt, wayAlong } from "./way";

const args = process.argv.slice(2);
const write = args.includes("--ecrit");
const only = args.filter((a) => !a.startsWith("--"));
if (args.includes("--reunir")) {
  for (const file of only) {
    for (const line of readFileSync(file, "utf8").split("\n")) {
      if (line.startsWith("@")) {
        writeTreats(...(JSON.parse(line.slice(1)) as [string, CourseTreats]));
      }
    }
  }
  process.exit(0);
}
/** Pas plus de pièces par défi (course-treats.spec.ts) */
const MOST = 45;
/** D'une pièce à la suivante (px) : l'élan d'une prise (350 ms) y mène juste */
const GAP = 46;
const FILE = 6;
/** Au-dessus d'un tremplin */
const OVER = 3;
const ASIDE = 19;
/** Un tremplin tous les… (px) */
const HOP_EVERY = 1900;
/** La part de la route qu'un tremplin laisse libre, au moins */
const FREE_SHARE = 0.5;
const LIMIT = 170;
const CITY = new Set(["city"]);

const { island, ground, pilot, withRamps, ownRamps, nearTo } = await bench();
const traffic = JSON.parse(
  readFileSync("src/assets/hub/island1/traffic.json", "utf8")
) as { nodes: [number, number, number][] };

for (const c of CHALLENGES) {
  if (c.kind !== "duel" && c.kind !== "trial") continue;
  if (only.length > 0 && !only.includes(c.id)) continue;
  const route = (c.trial ?? c.theme!.course.route)!;
  const way = wayAlong(route.path);
  const h = (x: number, y: number) => ground.heightAt(x, y);
  const own = ownRamps(c.id);
  const lay = (hops: IslandStrip[]) => {
    withRamps([...own, ...hops]);
    nearTo(route.path);
  };
  const gates = [...route.gates, route.finish].map((g) => way.near(g.x, g.y));
  const clear = (s: number, t: number) =>
    s > 260 && t < way.length - 160 && !gates.some((g) => g > s - 30 && g < t);
  /** Un bout droit, sec et plat, `wide` px de part et d'autre de l'écart `off` */
  const calm = (s: number, t: number, off: number, wide: number) => {
    if (Math.abs(way.turn(s, t)) > 13) return false;
    for (let at = s; at <= t; at += 14) {
      for (const o of [-wide, 0, wide]) {
        const { x, y } = way.at(at, off + o);
        if (
          !pathFreeAt(ground, x, y, TRIAL_GRADE) ||
          ground.bridge(x, y) ||
          ground.reserved(x, y) ||
          gradeAt(ground, x, y) > 0.16
        ) {
          return false;
        }
      }
    }
    return true;
  };
  /** La largeur de la route en travers du tracé (0 : hors d'une route) */
  const wide = (s: number) => {
    let n = 0;
    for (let o = -80; o <= 80; o += 4) {
      const p = way.at(s, o);
      if (ground.road(p.x, p.y)) n += 4;
    }
    return n;
  };
  const hops: IslandStrip[] = [];
  const coins: Coin[] = [];
  lay(hops);
  const style =
    STYLES.map((one) => ({
      one,
      run: driveRoute(pilot(), route, LIMIT, { coins: [], style: one }),
    }))
      .filter(({ run }) => run.ok)
      .sort((a, b) => a.run.walls - b.run.walls || a.run.time - b.run.time)[0]
      ?.one ?? STYLES[1];
  const clean = () => driveRoute(pilot(), route, LIMIT);
  const hard = () =>
    driveRoute(
      pilot(),
      { ...route, path: throughCoins(route.path, coins) },
      LIMIT,
      { coins, style }
    );
  const first = clean();
  let state = hard();
  const busy: [number, number][] = [];
  const apart = (s: number, t: number, gap: number) =>
    !busy.some(([a, b]) => s < b + gap && t > a - gap);
  // Les mini-tremplins, loin les uns des autres, jamais au milieu
  const most = Math.round(way.length / HOP_EVERY);
  for (let s = 340; s < way.length - 380 && hops.length < most; s += 24) {
    const p = way.at(s);
    if (
      CITY.has(island.biomeAt(p.x, p.y)?.id ?? "") ||
      traffic.nodes.some(([x, y]) => Math.hypot(x - p.x, y - p.y) < 130) ||
      !clear(s, s + 60) ||
      !apart(s, s + 160, way.length / (most + 2))
    ) {
      continue;
    }
    const road = Math.max(wide(s), wide(s + 24));
    if (road > 0 && 22 > road * FREE_SHARE) continue;
    const off = [ASIDE, -ASIDE].find((o) => calm(s - 40, s + 190, o, 11));
    if (off === undefined) continue;
    const hop = hopAt(way, h, s, off);
    const over = coinsOver(hop, h, OVER);
    hops.push(hop);
    coins.push(...over);
    lay(hops);
    const run = hard();
    const straight = clean();
    if (
      run.ok &&
      run.walls <= state.walls &&
      run.time < state.time + 0.3 &&
      straight.ok &&
      straight.walls === 0 &&
      straight.time < first.time + 0.3
    ) {
      state = run;
      busy.push([s, s + 160]);
    } else {
      hops.pop();
      coins.splice(-over.length);
      lay(hops);
    }
  }
  // Les pièces : chaque file, là où elle fait gagner le plus dans son bout de tour
  const files = Math.floor((MOST - coins.length) / FILE);
  const long = (FILE - 1) * GAP;
  for (let k = 0; k < files; k++) {
    const from = 220 + ((way.length - 420) * k) / files;
    const to = 220 + ((way.length - 420) * (k + 1)) / files;
    let best: { run: typeof state; file: Coin[]; s: number } | null = null;
    for (let s = from; s + long < to + 120; s += 70) {
      if (
        s + long > way.length - 120 ||
        Math.abs(way.turn(s, s + long)) > 30 ||
        !apart(s, s + long, 50)
      ) {
        continue;
      }
      const file = coinsAlong(way, h, s, 0, FILE, GAP);
      if (!file.every(([x, y]) => pathFreeAt(ground, x, y, 1))) continue;
      coins.push(...file);
      const run = hard();
      coins.splice(-FILE);
      if (
        run.ok &&
        run.walls <= state.walls &&
        (!best || run.time < best.run.time)
      ) {
        best = { run, file, s };
      }
    }
    if (best) {
      coins.push(...best.file);
      busy.push([best.s, best.s + long]);
      state = best.run;
    }
  }
  const last = driveHard(() => pilot(), route, LIMIT, coins);
  const straight = clean();
  const other = driveRoute(pilot("turbo-tina"), route, LIMIT, { coins, style });
  console.log(
    `${c.id.padEnd(16)} ${hops.length} tremplins, ${coins.length} pièces | propre ${straight.time.toFixed(1)} s chocs ${straight.walls} | dérapant ${last.time.toFixed(1)} s chocs ${last.walls} ${last.ok ? "" : "PERDU "}(${last.note}) : ${(straight.time - last.time).toFixed(1)} s de mieux | tina ${other.time.toFixed(1)} s chocs ${other.walls}`
  );
  if (write) {
    const treats: CourseTreats = { hops, coins };
    console.log(`@${JSON.stringify([c.id, treats])}`);
  }
}
