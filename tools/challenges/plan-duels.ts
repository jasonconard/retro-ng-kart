/**
 * Les DUELS redessinés (2026-12-29) : le même départ, la même arrivée, mais de longues
 * courbes où un mini-turbo a le temps de se charger, et des bouts droits pour le lâcher.
 * L'outil part d'un zigzag au hasard et le déforme jusqu'à ce qu'il passe partout, puis
 * fait conduire les meilleurs : celui où déraper rapporte le plus est gardé.
 *
 *   npx esbuild tools/challenges/plan-duels.ts --bundle --platform=node --format=esm \
 *     --outfile=/tmp/plan-duels.mjs --log-level=warning --tsconfig=tsconfig.json \
 *     && node /tmp/plan-duels.mjs zone… [--graine=n]
 *
 * Écrit une ligne par zone ; draw-duels.ts les réunit (duel-courses.data.ts).
 */
import { plants, FreeMap, random } from "./bare-ground";
import {
  CHALLENGES,
  HARD_MEDALS,
} from "../../src/app/engine/hub/challenges/challenge-catalog";
import type {
  CourseGate,
  TrialCourse,
} from "../../src/app/engine/hub/challenges/challenge-courses";
import { gatePosts } from "../../src/app/engine/hub/challenges/challenge-courses";
import {
  TRIAL_GRADE,
  courseFaults,
  pathFreeAt,
} from "../../src/app/engine/hub/challenges/course-planner";
import {
  amidRoad,
  laneTrouble,
} from "../../src/app/engine/hub/challenges/roadside";
import { driveRoute } from "../../src/app/engine/hub/challenges/testing/challenge-drives";
import { bench } from "./bench-ground";
import { routeGrip } from "./tool-ground";
import { type Way, wayAlong, wayRounded } from "./way";

const args = process.argv.slice(2);
const zones = args.filter((a) => !a.startsWith("--"));
const seed = Number(
  args.find((a) => a.startsWith("--graine="))?.split("=")[1] ?? 0
);
const { ground, island, pilot } = await bench();

/** La ligne de qui coupe : de porte en porte, au ras du poteau intérieur */
function cutThrough({ start, gates, finish }: TrialCourse): [number, number][] {
  const all = [start, ...gates, finish];
  const near = all.map((g, i): [number, number] => {
    const [a, b] = [all[i - 1], all[i + 1]];
    if (!a || !b) return [g.x, g.y];
    const [mx, my] = [(a.x + b.x) / 2 - g.x, (a.y + b.y) / 2 - g.y];
    const d = Math.hypot(mx, my) || 1;
    const k = Math.min((g as CourseGate).half - 12, d) / d;
    return [g.x + mx * k, g.y + my * k];
  });
  return wayAlong(near).points(54);
}
const RADIUS = 285;
/** La place de part et d'autre ; `--etroit` : une zone serrée, une courbe de moins */
/** `--souple` : le dernier recours, deux courbes de moins */
const loose = args.includes("--souple");
const narrow = loose || args.includes("--etroit");
const ROOM = narrow ? 20 : 34;
const round = (n: number) => Math.round(n * 10) / 10;

for (const zone of zones) {
  const duel = CHALLENGES.find((c) => c.id === `duel-${zone}`)!;
  const { route: old, npc } = duel.theme!.course;
  const { start, finish } = old!;
  const before = wayAlong(old!.path);
  const [dx, dy] = [finish.x - start.x, finish.y - start.y];
  const far = Math.hypot(dx, dy);
  const [ux, uy] = [dx / far, dy / far];
  const pad = 1100;
  const map = new FreeMap(
    [
      Math.min(start.x, finish.x) - pad,
      Math.min(start.y, finish.y) - pad,
      Math.max(start.x, finish.x) + pad,
      Math.max(start.y, finish.y) + pad,
    ],
    ROOM,
    (x, y) => pathFreeAt(ground, x, y, TRIAL_GRADE - 0.02)
  );
  const rnd = random(77 + seed * 7919 + zone.length * 97 + zone.charCodeAt(0));
  const t0 = Date.now();
  type Corner = [number, number];
  const wayOf = (mid: Corner[]) =>
    wayRounded([[start.x, start.y], ...mid, [finish.x, finish.y]], RADIUS);
  /** 0 : il passe partout, en longues courbes */
  const cost = (way: Way) => {
    let shut = 0;
    let tight = 0;
    let arcs = 0;
    let run = 0;
    for (let s = 0; s <= way.length; s += 24) {
      const p = way.at(s);
      if (!map.open(p.x, p.y) && s > 60 && s < way.length - 40) {
        shut++;
      }
      const bend = s > 50 && s < way.length - 50 ? way.turn(s - 40, s + 40) : 0;
      if (Math.abs(bend) > 21) tight++;
      // (une longue courbe : au moins 260 px qui tournent du même côté)
      const same = Math.abs(bend) > 10 && Math.sign(bend) === Math.sign(run);
      run = same
        ? run + Math.sign(bend)
        : Math.abs(bend) > 10
          ? Math.sign(bend)
          : 0;
      if (Math.abs(run) === 11) arcs++;
    }
    const want = (far > 2600 ? 4 : 3) - (loose ? 2 : narrow ? 1 : 0);
    return (
      shut * 3 +
      tight * 2 +
      Math.max(0, want - arcs) * 9 +
      Math.max(0, way.length / far - 1.75) * 60 +
      Math.max(0, way.length - 5600) / 40
    );
  };
  let least = Infinity;
  const found: { mid: Corner[]; way: Way; price: number }[] = [];
  while (Date.now() - t0 < 38_000 && found.length < 60) {
    const n = Math.max(3, Math.round(far / 640) + Math.floor(rnd() * 3) - 1);
    const bow = (rnd() - 0.5) * 900;
    let side = rnd() < 0.5 ? -1 : 1;
    let mid = Array.from({ length: n }, (_, k): Corner => {
      const t = (k + 0.6 + (rnd() - 0.5) * 0.4) / (n + 0.2);
      side = -side;
      const off = side * (120 + rnd() * 330) + bow * Math.sin(Math.PI * t);
      return [start.x + dx * t - uy * off, start.y + dy * t + ux * off];
    });
    // (une fois sur deux : le long du tracé d'avant, là où l'on sait que ça passe)
    if (rnd() < (narrow ? 0.8 : 0.4)) {
      const wide = narrow ? 60 + rnd() * 160 : 100 + rnd() * 240;
      mid = mid.map((_, k) => {
        side = -side;
        const p = before.at(
          (before.length * (k + 0.6 + (rnd() - 0.5) * 0.4)) / (n + 0.2),
          side * wide * rnd()
        );
        return [p.x, p.y];
      });
    }
    let price = cost(wayOf(mid));
    for (let step = 0; step < 260 && price > 0; step++) {
      const k = Math.floor(rnd() * n);
      const wide = step < 120 ? 260 : 90;
      const next = mid.map((c, i): Corner =>
        i === k
          ? [c[0] + (rnd() - 0.5) * wide * 2, c[1] + (rnd() - 0.5) * wide * 2]
          : c
      );
      const after = cost(wayOf(next));
      if (after <= price) [mid, price] = [next, after];
    }
    least = Math.min(least, price);
    if (price > 0) continue;
    const way = wayOf(mid);
    const line = way.points(24);
    let felled = 0;
    for (const [x, y] of plants) {
      if (
        line.some(
          ([a, b]) => Math.abs(a - x) < 30 && Math.hypot(a - x, b - y) < 30
        )
      ) {
        felled++;
      }
    }
    if (
      line.some(([x, y], i) => i > 3 && Math.hypot(x - npc.x, y - npc.y) < 26)
    ) {
      continue;
    }
    found.push({ mid, way, price: felled + way.length / 100 });
  }
  found.sort((a, b) => a.price - b.price);
  let best: { gain: number; text: string; out: unknown } | null = null;
  const why: string[] = [];
  for (const { mid, way, price } of found.slice(0, 40)) {
    if (Date.now() - t0 > 75_000) break;
    const gateAt = (s: number, half: number, turn?: number): CourseGate => {
      const p = way.at(s);
      return {
        x: round(p.x),
        y: round(p.y),
        z: round(ground.heightAt(p.x, p.y)),
        rotation: turn ?? round(p.rotation),
        half,
      };
    };
    const good = (g: CourseGate) =>
      !ground.bridge(g.x, g.y) &&
      !ground.reserved(g.x, g.y) &&
      gatePosts(g).every(
        ([x, y]) =>
          pathFreeAt(ground, x, y, TRIAL_GRADE) && !amidRoad(ground, x, y)
      );
    const gates: CourseGate[] = [];
    for (const [x, y] of mid) {
      const s = way.near(x, y);
      for (const d of [30, 60, 0, 100, -40, 150, -90, 200]) {
        const g = [60, 48, 40]
          .map((h) => gateAt(s + d, h))
          .find((g) => good(g));
        if (g) {
          gates.push(g);
          break;
        }
      }
    }
    // (deux portes éloignées : une de plus entre elles, dans le bout droit)
    for (let i = gates.length - 1; i > 0; i--) {
      const [a, b] = [gates[i - 1], gates[i]].map((g) => way.near(g.x, g.y));
      if (b - a > 760) {
        const g = [0, 40, -40, 90, -90]
          .flatMap((d) => [60, 48].map((h) => gateAt((a + b) / 2 + d, h)))
          .find((g) => good(g));
        if (g) gates.splice(i, 0, g);
      }
    }
    const end = [round(way.at(-1).rotation), finish.rotation]
      .flatMap((r) => [60, 48, 40].map((h) => gateAt(way.length, h, r)))
      .find((g) =>
        gatePosts(g).every(
          ([x, y]) =>
            pathFreeAt(ground, x, y, TRIAL_GRADE) && !amidRoad(ground, x, y)
        )
      );
    if (gates.length < 3 || !end) {
      why.push(`portes ${gates.length}, arrivée ${!!end}`);
      continue;
    }
    const route: TrialCourse = {
      from: old!.from,
      to: old!.to,
      start: { x: start.x, y: start.y, rotation: round(way.at(0).rotation) },
      gates,
      finish: end,
      path: way.points(54).map(([x, y]) => [round(x), round(y)]),
      length: Math.round(way.length),
    };
    const faults = courseFaults(ground, "trial", route);
    if (faults.length > 0 || laneTrouble(ground, route.start, false) > 0) {
      why.push(faults[0] ?? "devant le départ");
      continue;
    }
    // (tout droit de porte en porte : ça ne doit pas valoir l'or)
    const cut = driveRoute(pilot(), { ...route, path: cutThrough(route) }, 60);
    const clean = driveRoute(pilot(), route, 60);
    const hard = driveRoute(pilot(), route, 60, { coins: [] });
    const other = driveRoute(pilot("loki"), route, 60, { coins: [] });
    if (![clean, hard, other].every((r) => r.ok && r.walls === 0)) {
      why.push(
        `propre ${clean.note} ${clean.walls}, dérapant ${hard.note} ${hard.walls} (${hard.at})`
      );
      continue;
    }
    if (cut.ok && cut.time < hard.time * HARD_MEDALS.gold + (loose ? 0 : 0.3)) {
      why.push(
        `coupé en ${cut.time.toFixed(1)}, dérapant ${hard.time.toFixed(1)}`
      );
      continue;
    }
    // (ce que rapporte le dérapage, moins les arbres abattus)
    // (une conduite propre bien plus lente : elle s'est perdue, l'argent serait donné)
    if (clean.time > hard.time * 1.3) {
      why.push(
        `propre ${clean.time.toFixed(1)}, dérapant ${hard.time.toFixed(1)}`
      );
      continue;
    }
    const gain = clean.time - hard.time - price * 0.01;
    if (!best || gain > best.gain) {
      best = {
        gain,
        text: `propre ${clean.time.toFixed(1)} s, dérapant ${hard.time.toFixed(1)} s (${hard.note}), ${gates.length} portes, ${route.length} px`,
        out: { start: route.start, route, grip: routeGrip(island, route.path) },
      };
    }
  }
  console.log(
    `# ${zone} : ${found.length} tracés, ${((Date.now() - t0) / 1000).toFixed(0)} s ; ${best?.text ?? `RIEN (au mieux ${least.toFixed(0)})\n#   ${why.slice(0, 8).join("\n#   ")}`}`
  );
  if (best) console.log(JSON.stringify({ zone, ...(best.out as object) }));
}
