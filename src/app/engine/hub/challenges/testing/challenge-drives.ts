import type { Challenge } from "../challenge-catalog";
import { JUMP_TRY_TIME } from "../challenge-catalog";
import type {
  DriftCourse,
  JumpCourse,
  TrialCourse,
} from "../challenge-courses";
import { forwardOf } from "../challenge-courses";
import { DriftScorer, JumpScorer, TrialProgress } from "../challenge-rules";
import type { PlanGround } from "../course-planner";
import { planWay } from "../course-planner";
import { RacerStatus } from "../../../models/racer";
import type { ThemeCourse } from "../theme-courses";
import { COIN_BOOST } from "../../race/race-treats-view";
import {
  CollectRules,
  PrecisionRules,
  RingsRules,
  type ThemeRules,
} from "../theme-rules";
import {
  type CleanPilot,
  type Pedals,
  linePlan,
  smoothLine,
} from "./clean-pilot";

/**
 * Chaque sorte de défi conduite par le pilote propre (clean-pilot.ts), comptée par les
 * vraies règles : son temps ou ses points, ses chocs, où il s'est arrêté s'il ne finit
 * pas. Pour l'outil des temps de référence (tools/challenges/measure-times.ts), celui
 * des tracés (retrace.ts) et le contrôle (challenge-audit.spec.ts).
 */
export interface Drive {
  ok: boolean;
  /** Le temps (s) ; les points (null : un défi au temps) */
  time: number;
  points: number | null;
  /** Les chocs francs contre un mur */
  walls: number;
  /** Les secondes passées dans l'eau */
  wet: number;
  /** Où il était à la fin */
  at: [number, number];
  note: string;
}

const STEP_DT = 1 / 60;

function over(
  pilot: CleanPilot,
  ok: boolean,
  wet: number,
  points: number | null = null,
  note = ""
): Drive {
  return {
    ok,
    time: pilot.seconds,
    points,
    walls: pilot.racer.wallHits,
    wet: wet / 60,
    at: [Math.round(pilot.racer.x), Math.round(pilot.racer.y)],
    note,
  };
}

const soaked = (pilot: CleanPilot) =>
  !pilot.racer.airborne &&
  pilot.terrain.waterDepth(pilot.racer.x, pilot.racer.y) > 0.6
    ? 1
    : 0;

/** Le pilote vise un point à cette distance après la ligne (px) */
const PAST = 60;

/** Une pièce se prend à cette distance (px) : race-treats-view.ts REACH, REACH_UP */
const COIN_REACH = [9, 14] as const;
/** Un virage d'au moins tant (degrés, sur les 40 points qui suivent) mérite un dérapage */
const DRIFT_BEND = 32;

/** Un pilote qui se donne du mal : ses dérapages, leurs turbos, les pièces du chemin */
export interface Effort {
  coins: readonly (readonly [number, number, number])[];
  /** Sa façon de déraper (STYLES) */
  style?: DriftStyle;
}

/** Quand il commence (degrés du virage à venir, vus d'aussi loin), quand il lâche */
export interface DriftStyle {
  bend: number;
  far: number;
  release: number;
  /** De combien il peut couper à l'intérieur (px) */
  inside: number;
}

/** Les longues courbes seulement ; puis de plus en plus tôt, de plus en plus longtemps */
export const STYLES: readonly DriftStyle[] = [
  { bend: DRIFT_BEND, far: 40, release: 2.5, inside: 30 },
  // (jamais : les pièces seulement)
  { bend: Infinity, far: 40, release: 0, inside: 0 },
  ...[14, 22].flatMap((bend) =>
    [24, 40].flatMap((far) =>
      [-2, 1].flatMap((release) =>
        [16, 30].map((inside) => ({ bend, far, release, inside }))
      )
    )
  ),
];

/** De combien la ligne tourne sur les `far` prochains points (degrés, > 0 : à gauche) */
function bendAhead(line: [number, number][], at: number, far: number): number {
  const way = (i: number) => {
    const a = line[Math.min(line.length - 2, i)];
    const b = line[Math.min(line.length - 1, i + 1)];
    return Math.atan2(b[0] - a[0], b[1] - a[1]);
  };
  const turn = way(at + far) - way(at);
  return (Math.atan2(Math.sin(turn), Math.cos(turn)) * 180) / Math.PI;
}

/** Qui dérape dans chaque longue courbe et lâche son turbo dans le bout droit */
class DriftHand {
  /** Le côté du dérapage en cours, 0 : aucun */
  private side = 0;

  constructor(
    private readonly pilot: CleanPilot,
    private readonly line: [number, number][],
    private readonly style: DriftStyle = STYLES[0]
  ) {}

  /** Les pédales d'une conduite propre, reprises */
  pedals(clean: Pedals): Pedals {
    const { pilot, line, style } = this;
    const { racer, lineIndex } = pilot;
    const bend = bendAhead(line, lineIndex, style.far);
    // (il commence, il finit : la ligne juste devant)
    const now = bendAhead(line, lineIndex + 2, 6);
    const off = pilot.offLine(line);
    if (this.side === 0) {
      if (
        Math.abs(bend) > style.bend &&
        now * bend > 0 &&
        Math.abs(now) > 3 &&
        racer.speed > 1.6
      ) {
        this.side = Math.sign(bend);
      }
    } else if (
      // (le petit saut va jusqu'au bout : son côté est pris à l'atterrissage)
      racer.status !== RacerStatus.jumping &&
      (now * this.side < style.release || off * this.side < -style.inside)
    ) {
      this.side = 0;
    }
    const { side } = this;
    return side === 0
      ? clean
      : {
          gas: !clean.brake || pilot.drifting,
          jump: true,
          // (le saut part du bon côté ; en dérapage le volant dose le virage)
          steer: pilot.drifting
            ? Math.max(-1, Math.min(1, off / 8 + side * 0.15))
            : side,
        };
  }
}

/** Une pièce à côté de la ligne, jusqu'à tant (px) : il s'écarte pour la prendre */
const ASIDE_MOST = 40;
/** … en tant de chemin (px) */
const ASIDE_EASE = 130;

/** Le tracé qui va chercher les pièces posées à côté de lui (au-dessus d'un tremplin) */
export function throughCoins(
  path: [number, number][],
  coins: Effort["coins"]
): [number, number][] {
  const line = smoothLine(path, 2);
  const run = [0];
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    run.push(run[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const side = (i: number) => {
    const [a, b] = [
      line[Math.max(0, i - 2)],
      line[Math.min(line.length - 1, i + 2)],
    ];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] as const;
  };
  // (où chaque pièce est le long du tracé, de combien elle s'en écarte)
  const marks = coins.flatMap(([x, y]) => {
    let at = 0;
    let least = Infinity;
    line.forEach((p, i) => {
      const d = Math.hypot(p[0] - x, p[1] - y);
      if (d < least) [least, at] = [d, i];
    });
    const [nx, ny] = side(at);
    const off = (x - line[at][0]) * nx + (y - line[at][1]) * ny;
    return least < ASIDE_MOST ? [{ s: run[at], off }] : [];
  });
  return line.map(([x, y], i) => {
    let sum = 0;
    let weight = 0;
    let most = 0;
    for (const { s, off } of marks) {
      const near = Math.max(0, 1 - Math.abs(run[i] - s) / ASIDE_EASE);
      const w = near * near;
      sum += w * w * w * off;
      weight += w * w * w;
      most = Math.max(most, near);
    }
    const ease = Math.min(1, most * 1.6);
    const off = weight > 0 ? (sum / weight) * ease * ease * (3 - 2 * ease) : 0;
    const [nx, ny] = side(i);
    return [x + nx * off, y + ny * off];
  });
}

/** Un tracé et ses portes (contre-la-montre, itinéraire, thème au temps) */
export function driveRoute(
  pilot: CleanPilot,
  route: TrialCourse,
  limit = 150,
  effort: Effort | null = null
): Drive {
  const { start } = route;
  pilot.put(start.x, start.y, start.rotation);
  const progress = new TrialProgress(route);
  // (jusqu'après la ligne : elle ne compte que franchie)
  const { finish } = route;
  const [fx, fy] = forwardOf(finish.rotation);
  const line = smoothLine([
    [start.x, start.y],
    ...route.path.slice(1),
    [finish.x + fx * PAST, finish.y + fy * PAST],
  ]);
  const plan = linePlan(line, pilot.racer);
  let wet = 0;
  const hand = new DriftHand(pilot, line, effort?.style);
  const taken = new Set<number>();
  while (pilot.seconds < limit) {
    let pedals = pilot.follow(line, plan);
    if (effort) {
      const { racer } = pilot;
      pedals = hand.pedals(pedals);
      effort.coins.forEach(([x, y, h], k) => {
        if (
          !taken.has(k) &&
          Math.abs(racer.x - x) < COIN_REACH[0] &&
          Math.abs(racer.y - y) < COIN_REACH[0] &&
          Math.abs(racer.h + 3 - h) < COIN_REACH[1]
        ) {
          taken.add(k);
          if (racer.bonus <= COIN_BOOST.boost) {
            pilot.service.setBonus(racer, COIN_BOOST.boost, COIN_BOOST.time);
          }
        }
      });
    }
    pilot.step(pedals);
    wet += soaked(pilot);
    if (progress.step(pilot.racer.x, pilot.racer.y) === "finish") {
      return over(
        pilot,
        true,
        wet,
        null,
        effort
          ? `${pilot.racer.miniTurbos} turbos, ${taken.size}/${effort.coins.length} pièces`
          : ""
      );
    }
  }
  return over(
    pilot,
    false,
    wet,
    null,
    `porte ${progress.next}/${route.gates.length}`
  );
}

/**
 * Le meilleur temps d'un pilote qui dérape : chaque façon essayée (STYLES), la plus rapide
 * qui finit sans un choc. `fresh` : un pilote neuf
 */
export function driveHard(
  fresh: () => CleanPilot,
  route: TrialCourse,
  limit: number,
  coins: Effort["coins"]
): Drive {
  let best: Drive | null = null;
  const lines = [route.path, throughCoins(route.path, coins)];
  for (const [path, style] of lines.flatMap((one) =>
    STYLES.map((style) => [one, style] as const)
  )) {
    const run = driveRoute(fresh(), { ...route, path }, limit, {
      coins,
      style,
    });
    if (
      !best ||
      (run.ok &&
        (!best.ok ||
          (run.walls === 0 && best.walls > 0) ||
          (run.walls <= best.walls && run.time < best.time)))
    ) {
      best = run;
    }
  }
  return best!;
}

/** Le saut : un essai par allure, chaque cible visée ; ses points : les cinq meilleurs */
export function driveJump(pilot: CleanPilot, jump: JumpCourse): Drive {
  const [bx, by] = jump.ramp.b;
  const [fx, fy] = forwardOf(jump.start.rotation);
  const best = [0, 0, 0];
  let walls = 0;
  let far = 0;
  for (const target of [2, 1, 0]) {
    const goal = jump.targets[target];
    // (l'allure cherchée : de la plus lente à la plus rapide)
    for (let top = 0.9; top <= 2.75; top += 0.05) {
      pilot.put(jump.start.x, jump.start.y, jump.start.rotation);
      const scorer = new JumpScorer(jump);
      while (pilot.seconds < JUMP_TRY_TIME) {
        const { racer } = pilot;
        // (droit au pied du tremplin, puis il se tourne vers la cible sur la rampe)
        const s = (racer.x - bx) * fx + (racer.y - by) * fy;
        const aim =
          s < -40
            ? { x: bx - fx * 40, y: by - fy * 40 }
            : { x: goal.x, y: goal.y };
        pilot.step({
          steer: pilot.steerTo(aim.x, aim.y),
          gas: racer.speed < top,
        });
        const landing = scorer.step({
          x: racer.x,
          y: racer.y,
          drifting: false,
          miniTurbos: 0,
          bonus: 1,
          airborne: racer.airborne,
          trick: false,
          now: 0,
        });
        if (landing) {
          far = Math.max(far, Math.hypot(landing.x - bx, landing.y - by));
          if (landing.target === target) {
            best[target] = Math.max(best[target], landing.points);
          }
          break;
        }
      }
      walls += pilot.racer.wallHits;
    }
  }
  const drive = over(
    pilot,
    best.every((p) => p > 0),
    0,
    Math.max(...best) * 5
  );
  return {
    ...drive,
    walls,
    note: `cibles ${best.join("/")}, vol ${Math.round(far)}`,
  };
}

/**
 * Le drift : d'une porte à l'autre en dérapant du côté du virage, à fond (ou sans
 * dépasser `top` px par pas)
 */
export function driveDrift(
  pilot: CleanPilot,
  drift: DriftCourse,
  window: number,
  top = Infinity
): Drive {
  pilot.put(drift.start.x, drift.start.y, drift.start.rotation);
  const scorer = new DriftScorer(drift);
  // (la corde : les portes prises au quart, du côté de l'intérieur)
  const middle = drift.gates.map((g, i) => {
    const a = drift.gates[i - 1] ?? drift.start;
    const b = drift.gates[i + 1] ?? g;
    const [mx, my] = [(a.x + b.x) / 2 - g.x, (a.y + b.y) / 2 - g.y];
    const d = Math.hypot(mx, my) || 1;
    const k = Math.min(g.half * 0.45, d) / d;
    return [g.x + mx * k, g.y + my * k] as [number, number];
  });
  const last = drift.gates.at(-1)!;
  const [fx, fy] = forwardOf(last.rotation);
  const line = smoothLine(
    [
      [drift.start.x, drift.start.y],
      ...(drift.path?.slice(1) ?? middle),
      [last.x + fx * 120, last.y + fy * 120],
    ],
    10
  );
  const plan = linePlan(line, pilot.racer);
  const hand = drift.path ? new DriftHand(pilot, line) : null;
  let side = 0;
  let wet = 0;
  while (pilot.seconds < window && !scorer.done) {
    const { racer } = pilot;
    const pedals: Pedals = pilot.follow(line, plan);
    const off = pilot.offLine(line);
    if (side === 0 && Math.abs(off) > 5 && racer.speed > 1) {
      side = Math.sign(off);
    } else if (side !== 0 && off * side < -7) {
      side = 0;
    }
    pilot.step(
      hand?.pedals(pedals) ?? {
        ...pedals,
        both: false,
        brake: false,
        gas: racer.speed < top,
        jump: side !== 0,
        steer:
          side === 0
            ? pedals.steer
            : pilot.drifting
              ? Math.max(-1, Math.min(1, off / 8))
              : side,
      }
    );
    wet += soaked(pilot);
    scorer.step({
      x: racer.x,
      y: racer.y,
      drifting: pilot.drifting,
      miniTurbos: racer.miniTurbos,
      bonus: racer.bonus,
      airborne: racer.airborne,
      trick: false,
      now: pilot.seconds * 1000,
    });
  }
  return over(
    pilot,
    scorer.done,
    wet,
    scorer.total(window - pilot.seconds),
    `porte ${scorer.next}/${drift.gates.length}, ${scorer.drifted} en dérapage`
  );
}

function sampled(pilot: CleanPilot, rules: ThemeRules) {
  const { racer } = pilot;
  return rules.step(
    {
      x: racer.x,
      y: racer.y,
      h: racer.h,
      speed: Math.abs(racer.speed),
      airborne: racer.airborne,
      vz: racer.vz,
      wallHits: racer.wallHits,
    },
    pilot.seconds,
    STEP_DT
  );
}

/** Les anneaux : les tremplins à la suite, droit dans l'axe */
export function driveRings(
  pilot: CleanPilot,
  theme: ThemeCourse,
  window: number,
  top = Infinity
): Drive {
  const { start } = theme;
  pilot.put(start.x, start.y, start.rotation);
  const rules = new RingsRules(theme.rings!, window);
  const line: [number, number][] = [[start.x, start.y]];
  for (const { a, b } of theme.ramps!) {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [fx, fy] = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
    line.push(
      [a[0] - fx * 90, a[1] - fy * 90],
      [a[0], a[1]],
      [b[0] + fx * 285, b[1] + fy * 285]
    );
  }
  const way = smoothLine(line, 3);
  const plan = linePlan(way, pilot.racer).fill(top);
  let wet = 0;
  for (;;) {
    pilot.step(pilot.follow(way, plan));
    wet += soaked(pilot);
    const { done } = sampled(pilot, rules);
    if (done) {
      const count = rules.state.count![0];
      return over(
        pilot,
        count === theme.rings!.length,
        wet,
        done.value,
        `${count}/${theme.rings!.length} anneaux`
      );
    }
  }
}

/** La précision : rouler, freiner, s'arrêter sur chaque cible */
export function drivePads(
  pilot: CleanPilot,
  theme: ThemeCourse,
  window: number
): Drive {
  const { start } = theme;
  pilot.put(start.x, start.y, start.rotation);
  const rules = new PrecisionRules(theme.pads!, window);
  for (;;) {
    const { racer } = pilot;
    const pad = theme.pads![rules.state.next];
    const d = Math.hypot(pad.x - racer.x, pad.y - racer.y);
    const speed = Math.abs(racer.speed);
    // (ses freins : ~0,05 px par pas²)
    const allowed = d < 5 ? 0 : Math.min(2.4, Math.sqrt(2 * 0.034 * d));
    const wayward = pilot.offTo(pad.x, pad.y);
    pilot.step({
      steer: d > 12 ? pilot.steerTo(pad.x, pad.y) : 0,
      gas: speed < allowed && Math.abs(wayward) < 100,
      brake: speed > allowed * 1.1 && speed > 0.08,
      both: Math.abs(wayward) >= 60 && speed > 0.6,
    });
    const { done } = sampled(pilot, rules);
    if (done) {
      const [n, total] = rules.state.count!;
      return over(pilot, n === total, 0, done.value, `${n}/${total} cibles`);
    }
  }
}

/** La collecte : le tour des objets le plus court, par les chemins praticables */
export function driveItems(
  pilot: CleanPilot,
  ground: PlanGround,
  theme: ThemeCourse,
  window: number
): Drive {
  const { start } = theme;
  const items = theme.items!;
  const from: [number, number] = [start.x, start.y];
  const ways = new Map<string, { way: [number, number][]; length: number }>();
  const spots: [number, number][] = [
    from,
    ...items.map((i) => [i.x, i.y] as [number, number]),
  ];
  const wayOf = (a: number, b: number) => {
    const key = `${a}|${b}`;
    let found = ways.get(key);
    if (!found) {
      const way = planWay(ground, spots[a], spots[b]);
      let length = way ? 0 : 1e6;
      way?.forEach((p, i) => {
        if (i > 0) {
          length += Math.hypot(p[0] - way[i - 1][0], p[1] - way[i - 1][1]);
        }
      });
      found = { way: way ?? [spots[a], spots[b]], length };
      ways.set(key, found);
    }
    return found;
  };
  // (le plus court des tours : au plus proche, puis des échanges)
  let order = items.map((_, i) => i + 1);
  const lengthOf = (list: number[]) =>
    list.reduce((sum, b, i) => sum + wayOf(list[i - 1] ?? 0, b).length, 0);
  for (let better = true; better;) {
    better = false;
    for (let i = 0; i < order.length; i++) {
      for (let j = i + 1; j < order.length; j++) {
        const tried = [
          ...order.slice(0, i),
          ...order.slice(i, j + 1).reverse(),
          ...order.slice(j + 1),
        ];
        if (lengthOf(tried) < lengthOf(order) - 1) {
          order = tried;
          better = true;
        }
      }
    }
  }
  const points: [number, number][] = [from];
  order.forEach((b, i) => {
    points.push(...wayOf(order[i - 1] ?? 0, b).way.slice(1, -1), spots[b]);
  });
  const line = smoothLine(points, 3);
  pilot.put(start.x, start.y, start.rotation);
  const plan = linePlan(line, pilot.racer);
  const rules = new CollectRules(items, window);
  let wet = 0;
  for (;;) {
    pilot.step(pilot.follow(line, plan));
    wet += soaked(pilot);
    const { done } = sampled(pilot, rules);
    if (done) {
      const [n, total] = rules.state.count!;
      return over(
        pilot,
        n === total,
        wet,
        done.value,
        `${n}/${total} objets, tour de ${Math.round(lengthOf(order))} px`
      );
    }
  }
}

/** Le défi conduit, selon sa sorte (null : le carnet, les examens, la grimpe) */
export function drive(
  pilot: CleanPilot,
  ground: PlanGround,
  challenge: Challenge
): Drive | null {
  const { theme } = challenge;
  if (challenge.kind === "climb" || challenge.kind === "exam") {
    return null;
  }
  const route = challenge.trial ?? theme?.course.route;
  if (route) {
    return driveRoute(pilot, route);
  }
  if (challenge.drift) {
    return driveDrift(pilot, challenge.drift, challenge.window);
  }
  if (challenge.jump) {
    return driveJump(pilot, challenge.jump);
  }
  if (theme?.course.rings) {
    return driveRings(pilot, theme.course, challenge.window);
  }
  if (theme?.course.pads) {
    return drivePads(pilot, theme.course, challenge.window);
  }
  if (theme?.course.items) {
    return driveItems(pilot, ground, theme.course, challenge.window);
  }
  return null;
}
