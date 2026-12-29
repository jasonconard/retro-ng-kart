/**
 * Les PLAISIRS des itinéraires et des duels (2026-12-29) : des mini-tremplins à côté de
 * la ligne (on les prend ou on les contourne), des bosses de terre hors des routes, des
 * pièces, un raccourci quand il y en a un vrai. Chaque chose est posée une à une et le
 * parcours reconduit : ce qui gêne est retiré.
 *
 *   npx esbuild tools/challenges/plan-treats.ts --bundle --platform=node --format=esm \
 *     --outfile=/tmp/plan-treats.mjs --log-level=warning --tsconfig=tsconfig.json \
 *     && node /tmp/plan-treats.mjs [défi…] --ecrit > sortie.txt \
 *     && node /tmp/plan-treats.mjs --reunir sortie.txt
 *
 * Écrit : course-treats.data.ts. Ensuite : measure-times.ts --ecrit, puis les essais.
 */
import { readFileSync } from "node:fs";
import { CHALLENGES } from "../../src/app/engine/hub/challenges/challenge-catalog";
import type { TrialCourse } from "../../src/app/engine/hub/challenges/challenge-courses";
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
} from "../../src/app/engine/hub/challenges/testing/challenge-drives";
import type { IslandStrip } from "../../src/app/engine/hub/hub-platforms";
import { bench } from "./bench-ground";
import { writeTreats } from "./treats-file";
import {
  type Coin,
  type Way,
  bumpPair,
  coinsAlong,
  coinsOver,
  hopAt,
  wayAlong,
} from "./way";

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
const { island, ground, pilot, withRamps, ownRamps } = await bench();
/** Pas de tremplin en ville ni là où roulent des voitures */
const traffic = JSON.parse(
  readFileSync("src/assets/hub/island1/traffic.json", "utf8")
) as { nodes: [number, number, number][] };
const CITY = new Set(["city"]);
/** Un tremplin à côté de la ligne (px) : on le prend ou on passe */
const ASIDE = 19;

const flat = (x: number, y: number, grade: number) =>
  pathFreeAt(ground, x, y, TRIAL_GRADE) &&
  !ground.bridge(x, y) &&
  !ground.reserved(x, y) &&
  gradeAt(ground, x, y) <= grade;

/** Un bout droit et plat, `wide` px de part et d'autre de l'écart `off` */
function calm(
  way: Way,
  s: number,
  t: number,
  off: number,
  wide: number,
  grade = 0.16
) {
  if (Math.abs(way.turn(s, t)) > 13) return false;
  for (let at = s; at <= t; at += 14) {
    for (const o of [-wide, 0, wide]) {
      const p = way.at(at, off + o);
      if (!flat(p.x, p.y, grade)) return false;
    }
  }
  return true;
}

for (const c of CHALLENGES) {
  if (c.kind !== "duel" && c.kind !== "route") continue;
  if (only.length > 0 && !only.includes(c.id)) continue;
  const route: TrialCourse = c.trial ?? c.theme!.course.route!;
  const way = wayAlong(route.path);
  const points = c.route?.points;
  // (sur un pont : la hauteur de la chaussée, pas celle de la rivière)
  const h = (x: number, y: number) => {
    const low = ground.heightAt(x, y);
    if (!points || !ground.bridge(x, y)) return low;
    let best = Infinity;
    let z = low;
    for (const p of points) {
      const d = Math.hypot(p[0] - x, p[1] - y);
      if (d < best && Number.isFinite(p[2])) [best, z] = [d, p[2]];
    }
    return Math.max(low, z);
  };
  const gates = [...route.gates, route.finish].map((g) => way.near(g.x, g.y));
  const clear = (s: number, t: number) =>
    s > 260 && t < way.length - 160 && !gates.some((g) => g > s - 30 && g < t);
  // (la façon de déraper qui va le mieux ici, pour juger ce qu'on pose)
  withRamps(ownRamps());
  const style =
    STYLES.map((one) => ({
      one,
      run: driveRoute(pilot(), route, 90, { coins: [], style: one }),
    }))
      .filter(({ run }) => run.ok)
      .sort((a, b) => a.run.walls - b.run.walls || a.run.time - b.run.time)[0]
      ?.one ?? STYLES[1];
  const hops: IslandStrip[] = [];
  const bumps: IslandStrip[] = [];
  const own = ownRamps();
  const drive = (path = route.path, coins: Coin[] = []) => {
    withRamps([...own, ...hops, ...bumps]);
    return driveRoute(pilot(), { ...route, path }, 90, { coins, style });
  };
  const cleanly = () => {
    withRamps([...own, ...hops, ...bumps]);
    const runs = [
      driveRoute(pilot(), route, 90),
      driveRoute(pilot(), route, 90, { coins: [], style }),
    ];
    return runs.every((r) => r.ok) ? runs.map((r) => r.walls + r.time) : null;
  };
  const base = cleanly();
  let state = base;
  /** Posé s'il ne gêne pas : pas un choc de plus, pas plus d'une demi-seconde */
  const keep = (list: IslandStrip[], added: IslandStrip[]) => {
    list.push(...added);
    const after = cleanly();
    const fine =
      after && (!state || after.every((v, k) => v <= state![k] + 0.5));
    if (fine) {
      state = after;
      return true;
    }
    list.splice(-added.length);
    return false;
  };
  const busy: [number, number][] = [];
  const apart = (s: number, t: number, gap: number) =>
    !busy.some(([a, b]) => s < b + gap && t > a - gap);
  // Les bosses : trois de suite, sur la terre, une fois ou deux
  let sets = 0;
  for (let s = 300; s < way.length - 560 && sets < 2; s += 30) {
    const road = [0, 100, 200, 300].some((d) =>
      [-50, 0, 50].some((o) => {
        const p = way.at(s + d, o);
        return ground.road(p.x, p.y);
      })
    );
    if (road || !clear(s - 40, s + 280) || !apart(s, s + 280, 700)) continue;
    const off = [30, -30].find((o) => calm(way, s - 40, s + 330, o, 30));
    if (off === undefined) continue;
    const three = [0, 1, 2].flatMap((k) => bumpPair(way, h, s + k * 118, off));
    if (keep(bumps, three)) {
      busy.push([s - 40, s + 280]);
      sets++;
    }
  }
  // Les mini-tremplins : jusqu'à trois, loin les uns des autres
  const most = way.length > 4200 ? 3 : 2;
  for (let s = 340; s < way.length - 380 && hops.length < most; s += 24) {
    const p = way.at(s);
    if (
      CITY.has(island.biomeAt(p.x, p.y)?.id ?? "") ||
      traffic.nodes.some(([x, y]) => Math.hypot(x - p.x, y - p.y) < 130) ||
      !clear(s, s + 60) ||
      !apart(s, s + 160, 420)
    ) {
      continue;
    }
    const half = points
      ? (points.find((q) => Math.hypot(q[0] - p.x, q[1] - p.y) < 40)?.[3] ?? 0)
      : 40;
    // (sur une route : tout au bord, la moitié au moins reste libre)
    const aside = ground.road(p.x, p.y) ? Math.min(ASIDE, half - 10) : ASIDE;
    if (aside < 11) continue;
    const off = [aside, -aside].find((o) => calm(way, s - 40, s + 190, o, 11));
    if (off === undefined) continue;
    if (keep(hops, [hopAt(way, h, s, off)])) busy.push([s, s + 160]);
  }
  // Les pièces : en file, cinq par cinq, dans les bouts droits d'après les courbes
  const coins: Coin[] = hops.flatMap((hop) => coinsOver(hop, h));
  const files = Math.min(5, Math.max(3, Math.round(way.length / 1000)));
  for (let k = 0; k < files; k++) {
    const middle = (way.length * (k + 0.6)) / files;
    for (const d of [0, 60, -60, 120, -120, 180, -180, 240]) {
      const s = middle + d;
      const line = [0, 20, 40, 60, 80].map((g) => way.at(s + g));
      if (
        s > 200 &&
        s < way.length - 160 &&
        Math.abs(way.turn(s, s + 80)) < 22 &&
        apart(s, s + 80, 40) &&
        line.every((p) => pathFreeAt(ground, p.x, p.y, 1))
      ) {
        coins.push(...coinsAlong(way, h, s, 0, 5));
        break;
      }
    }
  }
  // Un raccourci : une corde libre, nettement plus courte, qui passe quand même les
  // portes, et que le pilote fait plus vite
  const hard = drive(route.path, coins);
  let cut = "";
  let won = 0.35;
  let bonus: Coin[] = [];
  const free = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    for (let d = 0; d <= l; d += 12) {
      for (const o of [-13, 0, 13]) {
        const x = a.x + ((b.x - a.x) * d - (b.y - a.y) * o) / l;
        const y = a.y + ((b.y - a.y) * d + (b.x - a.x) * o) / l;
        if (!pathFreeAt(ground, x, y, TRIAL_GRADE)) return false;
      }
    }
    return true;
  };
  let tried = 0;
  for (let s = 240; s < way.length - 460 && tried < 60; s += 40) {
    for (let t = s + 280; t < Math.min(way.length - 160, s + 1000); t += 60) {
      const [a, b] = [way.at(s), way.at(t)];
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      if (l < 180 || t - s - l < 60 || l > (t - s) * 0.86 || !free(a, b)) {
        continue;
      }
      tried++;
      const line = wayAlong([
        ...way.points(20).filter(([x, y]) => way.near(x, y) < s),
        [a.x, a.y],
        [b.x, b.y],
        ...way.points(20).filter(([x, y]) => way.near(x, y) > t),
      ]);
      const n = Math.min(5, Math.floor((l - 60) / 22));
      const extra = coinsAlong(
        wayAlong([
          [a.x, a.y],
          [b.x, b.y],
        ]),
        h,
        (l - (n - 1) * 22) / 2,
        0,
        n,
        22
      );
      const run = drive(line.points(40), [...coins, ...extra]);
      if (run.ok && run.walls === 0 && hard.time - run.time > won) {
        won = hard.time - run.time;
        bonus = extra;
        cut = `raccourci (${Math.round(a.x)}, ${Math.round(a.y)}) → (${Math.round(b.x)}, ${Math.round(b.y)}) : -${won.toFixed(1)} s`;
      }
    }
  }
  coins.push(...bonus);
  withRamps([...own, ...hops, ...bumps]);
  const last = driveHard(() => pilot(), route, 90, coins);
  const clean = driveRoute(pilot(), route, 90);
  const other = driveRoute(pilot("turbo-tina"), route, 90, { coins, style });
  console.log(
    `${c.id.padEnd(21)} ${hops.length} tremplins, ${bumps.length / 2} bosses, ${coins.length} pièces | propre ${clean.time.toFixed(1)} s chocs ${clean.walls} | dérapant ${last.time.toFixed(1)} s chocs ${last.walls} ${last.ok ? "" : "PERDU "}(${last.note}), meilleur/propre ${(last.time / clean.time).toFixed(3)} | tina ${other.time.toFixed(1)} s chocs ${other.walls} | ${cut}`
  );
  if (write) {
    const treats: CourseTreats = { hops, bumps, vaults: [], coins };
    // (une ligne à relire : plusieurs zones se cherchent en même temps)
    console.log(`@${JSON.stringify([c.id, treats])}`);
  }
}
