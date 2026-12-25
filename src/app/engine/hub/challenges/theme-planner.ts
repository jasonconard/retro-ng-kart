import { forwardOf, rotationOf } from "./challenge-courses";
import {
  FLAT_GRADE,
  PlanGround,
  TRIAL_GRADE,
  clearBand,
  clearDisk,
  courseFaults,
  freeAt,
  jumpAt,
  pathFreeAt,
} from "./course-planner";
import {
  PAD_RADIUS,
  RING_PLACE,
  RING_RAMP,
  ThemeCourse,
  ThemeItem,
  ThemePad,
  ThemeRing,
  ThemeSpot,
} from "./theme-courses";
import type { JumpCourse } from "./challenge-courses";

/**
 * Le placement des parcours thématiques (theme-courses.ts) : des fonctions pures sur
 * le sol (PlanGround, comme course-planner.ts), pour l'outil qui les génère
 * (tools/challenges/plan-themes.ts) et le contrôle de chaque zone
 * (theme-planner.spec.ts). Le tracé d'une `route` est celui d'un contre-la-montre
 * (course-planner.ts planTrial).
 */

const round1 = (n: number) => Math.round(n * 10) / 10;

function* spiral(
  x: number,
  y: number,
  reach: number,
  step: number
): Generator<[number, number]> {
  yield [x, y];
  for (let r = step; r <= reach; r += step) {
    const count = Math.max(8, Math.round((2 * Math.PI * r) / step));
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2;
      yield [x + Math.cos(a) * r, y + Math.sin(a) * r];
    }
  }
}

// ---- Ce qu'on atteint en roulant ----

/** La grille de l'atteignable : une case de ce côté (px) */
const REACH_CELL = 24;
/**
 * Le dégagement d'une case atteignable (px autour de son milieu) : le kart passe entre
 * deux solides (des cannes de bambou serrées, essai Chrome 2026-12-22 : un objet entre
 * elles, atteignable sur la grille mais pas en kart)
 */
const REACH_CLEAR = 12;

/**
 * Les points qu'on atteint en roulant depuis (x, y), dans un rayon (px) : un
 * remplissage sur une grille de REACH_CELL px, de case praticable en case praticable
 * (sec ou pont, hors des solides, pente du contre-la-montre). Une fonction : (x, y)
 * atteint ou non
 */
export function reachableFrom(
  ground: PlanGround,
  x: number,
  y: number,
  radius: number
): (px: number, py: number) => boolean {
  const n = Math.ceil((2 * radius) / REACH_CELL);
  const x0 = x - radius;
  const y0 = y - radius;
  const seen = new Uint8Array(n * n);
  const queue: number[] = [];
  const ci = Math.floor((x - x0) / REACH_CELL);
  const cj = Math.floor((y - y0) / REACH_CELL);
  const ok = (i: number, j: number) =>
    clearDisk(
      ground,
      x0 + (i + 0.5) * REACH_CELL,
      y0 + (j + 0.5) * REACH_CELL,
      REACH_CLEAR,
      TRIAL_GRADE,
      pathFreeAt
    );
  if (ok(ci, cj)) {
    seen[cj * n + ci] = 1;
    queue.push(cj * n + ci);
  }
  while (queue.length > 0) {
    const k = queue.pop()!;
    const i = k % n;
    const j = (k - i) / n;
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const a = i + di;
      const b = j + dj;
      if (a < 0 || b < 0 || a >= n || b >= n || seen[b * n + a]) {
        continue;
      }
      const cx = x0 + (a + 0.5) * REACH_CELL;
      const cy = y0 + (b + 0.5) * REACH_CELL;
      if ((cx - x) ** 2 + (cy - y) ** 2 > radius * radius) {
        continue;
      }
      if (ok(a, b)) {
        seen[b * n + a] = 1;
        queue.push(b * n + a);
      }
    }
  }
  return (px, py) => {
    const i = Math.floor((px - x0) / REACH_CELL);
    const j = Math.floor((py - y0) / REACH_CELL);
    return i >= 0 && j >= 0 && i < n && j < n && seen[j * n + i] === 1;
  };
}

// ---- Les anneaux ----

/** Les tremplins d'un défi d'anneaux : leur nombre, l'élan, l'atterrissage */
export const RINGS_PLAN = {
  // (2026-12-25, 200cc : six tremplins, et ~285 px de vol à fond)
  count: 6,
  minCount: 4,
  runUp: 190,
  landing: 310,
  band: 40,
  reach: 2600,
};

const RING_TURNS = [0, 20, -20, 35, -35];

/**
 * Un défi d'anneaux près de (x, y) : RINGS_PLAN.count tremplins à la suite (chacun son
 * élan droit, son atterrissage, les mêmes règles que le saut : course-planner.ts
 * jumpAt), un anneau en l'air au-dessus de chacun, là où passe le vol (RING_PLACE).
 * Null : pas la place
 */
export function planRings(
  ground: PlanGround,
  x: number,
  y: number,
  plan = RINGS_PLAN
): Pick<ThemeCourse, "start" | "ramps" | "rings"> | null {
  let budget = 90_000;
  const jumpPlan = {
    runUp: plan.runUp,
    landing: plan.landing,
    band: plan.band,
    reach: 0,
  };
  for (const [cx, cy] of spiral(x, y, plan.reach, 90)) {
    if (budget <= 0) {
      break;
    }
    if (!freeAt(ground, cx, cy, FLAT_GRADE)) {
      continue;
    }
    for (let k = 0; k < 12; k++) {
      const units: JumpCourse[] = [];
      let heading = k * 30;
      let foot: [number, number] = [cx, cy];
      while (units.length < plan.count && budget-- > 0) {
        let unit: JumpCourse | null = null;
        for (const next of units.length === 0
          ? [{ at: foot, heading }]
          : ringLegs(foot, heading, plan)) {
          const tried = jumpAt(
            ground,
            next.at[0],
            next.at[1],
            next.heading,
            jumpPlan
          );
          if (tried && !overlaps(units, tried, plan)) {
            unit = tried;
            heading = next.heading;
            break;
          }
        }
        if (!unit) {
          break;
        }
        units.push(unit);
        foot = [unit.ramp.b[0], unit.ramp.b[1]];
      }
      if (units.length >= plan.minCount) {
        return ringsOf(units);
      }
    }
  }
  return null;
}

/**
 * Où poser le tremplin suivant : droit devant ou un peu tourné, sinon demi-tour après
 * l'atterrissage, sur une file parallèle (un plateau étroit : les piliers de grès)
 */
function ringLegs(
  foot: [number, number],
  heading: number,
  plan: typeof RINGS_PLAN
): { at: [number, number]; heading: number }[] {
  const ahead = RING_TURNS.map((turn) => {
    const [fx, fy] = forwardOf(heading + turn);
    const d = plan.landing + plan.runUp;
    return {
      at: [foot[0] + fx * d, foot[1] + fy * d] as [number, number],
      heading: heading + turn,
    };
  });
  const [fx, fy] = forwardOf(heading);
  const back = [240, -240, 300, -300, 380, -380].map((side) => ({
    at: [
      foot[0] + fx * (plan.landing - plan.runUp) - fy * side,
      foot[1] + fy * (plan.landing - plan.runUp) + fx * side,
    ] as [number, number],
    heading: heading + 180,
  }));
  return [...ahead, ...back];
}

/** Un tremplin dont l'élan ou l'atterrissage vient sur ceux d'un autre */
function overlaps(
  units: JumpCourse[],
  unit: JumpCourse,
  plan: typeof RINGS_PLAN
): boolean {
  const lane = ({ ramp: { a, b } }: JumpCourse, from: number, to: number) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [fx, fy] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    const points: [number, number][] = [];
    for (let d = from; d <= to; d += 40) {
      points.push([a[0] + fx * d, a[1] + fy * d]);
    }
    return points;
  };
  const mine = lane(unit, -plan.runUp, plan.landing);
  return units.some((other, i) => {
    // (le précédent : son atterrissage touche notre élan, c'est voulu)
    const last = i === units.length - 1;
    return lane(other, last ? 0 : -plan.runUp, last ? 200 : plan.landing).some(
      ([x, y]) => mine.some(([mx, my]) => Math.hypot(mx - x, my - y) < 150)
    );
  });
}

function ringsOf(
  units: JumpCourse[]
): Pick<ThemeCourse, "start" | "ramps" | "rings"> {
  const ramps = units.map((u) => {
    // (plus haut et plus lancé que le saut : RING_RAMP)
    const [ax, ay, az] = u.ramp.a;
    const [bx, by] = u.ramp.b;
    return {
      a: [ax, ay, az] as [number, number, number],
      b: [bx, by, round1(az + 1 + RING_RAMP.height)] as [
        number,
        number,
        number,
      ],
      half: RING_RAMP.half,
    };
  });
  const rings: ThemeRing[] = ramps.map((ramp) => {
    const [ax, ay] = ramp.a;
    const [bx, by, bz] = ramp.b;
    const rotation = rotationOf(bx - ax, by - ay);
    const [fx, fy] = forwardOf(rotation);
    return {
      x: round1(bx + fx * RING_PLACE.ahead),
      y: round1(by + fy * RING_PLACE.ahead),
      z: round1(bz + RING_PLACE.lift),
      r: RING_PLACE.r,
      rotation: round1(rotation),
    };
  });
  return { start: units[0].start, ramps, rings };
}

// ---- La précision ----

export const PADS_PLAN = {
  // (2026-12-25, 200cc : cinq cibles, 60 px pour s'arrêter à fond)
  count: 5,
  step: 380,
  /** Le dégagé autour d'une cible (px de plus que son rayon), la bande entre deux */
  clear: 26,
  band: 40,
  runUp: 260,
  reach: 2000,
};

const PAD_TURNS = [0, 35, -35, 60, -60];

/**
 * Des cibles où s'arrêter près de (x, y) : PADS_PLAN.count à la suite sur le plat
 * dégagé, de quoi rouler de l'une à l'autre, le départ un élan avant la première.
 * Null : pas la place
 */
export function planPads(
  ground: PlanGround,
  x: number,
  y: number,
  plan = PADS_PLAN
): Pick<ThemeCourse, "start" | "pads"> | null {
  const r = PAD_RADIUS + plan.clear;
  for (const [cx, cy] of spiral(x, y, plan.reach, 90)) {
    if (!clearDisk(ground, cx, cy, r, FLAT_GRADE)) {
      continue;
    }
    for (let k = 0; k < 12; k++) {
      const heading = k * 30;
      const [fx, fy] = forwardOf(heading);
      const sx = cx - fx * plan.runUp;
      const sy = cy - fy * plan.runUp;
      if (
        !freeAt(ground, sx, sy, TRIAL_GRADE) ||
        !clearBand(ground, sx, sy, cx, cy, plan.band, FLAT_GRADE + 0.1, 30)
      ) {
        continue;
      }
      const pads: [number, number, number][] = [[cx, cy, heading]];
      while (pads.length < plan.count) {
        const [px, py, h] = pads.at(-1)!;
        let next: [number, number, number] | null = null;
        for (const turn of PAD_TURNS) {
          const [gx, gy] = forwardOf(h + turn);
          const nx = px + gx * plan.step;
          const ny = py + gy * plan.step;
          if (
            pads.every(([qx, qy]) => Math.hypot(qx - nx, qy - ny) > 200) &&
            clearDisk(ground, nx, ny, r, FLAT_GRADE) &&
            clearBand(ground, px, py, nx, ny, plan.band, FLAT_GRADE + 0.1, 30)
          ) {
            next = [nx, ny, h + turn];
            break;
          }
        }
        if (!next) {
          break;
        }
        pads.push(next);
      }
      if (pads.length >= plan.count) {
        return {
          start: { x: round1(sx), y: round1(sy), rotation: round1(heading) },
          pads: pads.map(([px, py]): ThemePad => ({
            x: round1(px),
            y: round1(py),
            z: round1(ground.heightAt(px, py)),
            r: PAD_RADIUS,
          })),
        };
      }
    }
  }
  return null;
}

// ---- La collecte ----

export const ITEMS_PLAN = {
  count: 8,
  /** Les objets dans ce rayon du départ (px), à cette distance l'un de l'autre au moins */
  radius: 1400,
  apart: 300,
  /** Pas trop près du départ */
  near: 160,
  clear: 22,
};

/**
 * Des objets éparpillés autour de (x, y) : un départ praticable près du point, puis
 * ITEMS_PLAN.count objets sur le praticable atteignable depuis lui (reachableFrom),
 * espacés, pris en tournant autour du départ (pas tous du même côté). Null : pas assez
 */
export function planItems(
  ground: PlanGround,
  x: number,
  y: number,
  plan = ITEMS_PLAN
): Pick<ThemeCourse, "start" | "items"> | null {
  for (const [sx, sy] of spiral(x, y, 1200, 60)) {
    if (!clearDisk(ground, sx, sy, 30, FLAT_GRADE + 0.1)) {
      continue;
    }
    const reach = reachableFrom(ground, sx, sy, plan.radius + 60);
    const items: ThemeItem[] = [];
    // (huit secteurs autour du départ, de plus en plus loin dans chacun)
    for (let round = 0; round < 4 && items.length < plan.count; round++) {
      for (let s = 0; s < 8 && items.length < plan.count; s++) {
        const base = (s / 8) * Math.PI * 2 + round * 0.4;
        for (
          let d = plan.radius * (0.35 + round * 0.18);
          d <= plan.radius;
          d += 60
        ) {
          let placed = false;
          for (const da of [0, 0.25, -0.25]) {
            const a = base + da;
            const px = sx + Math.cos(a) * d;
            const py = sy + Math.sin(a) * d;
            if (
              Math.hypot(px - sx, py - sy) >= plan.near &&
              items.every(
                (it) => Math.hypot(it.x - px, it.y - py) >= plan.apart
              ) &&
              reach(px, py) &&
              clearDisk(ground, px, py, plan.clear, TRIAL_GRADE)
            ) {
              items.push({
                x: round1(px),
                y: round1(py),
                z: round1(ground.heightAt(px, py)),
              });
              placed = true;
              break;
            }
          }
          if (placed) {
            break;
          }
        }
      }
    }
    if (items.length >= plan.count) {
      // (le départ tourné vers le premier objet)
      const first = items[0];
      return {
        start: {
          x: round1(sx),
          y: round1(sy),
          rotation: round1(rotationOf(first.x - sx, first.y - sy)),
        },
        items,
      };
    }
  }
  return null;
}

// ---- Les PNJ, les relais ----

/**
 * Où poser le donneur d'un défi : à côté de son départ (de part et d'autre, de plus en
 * plus loin), sur le praticable, tourné vers le départ. Null : nulle part
 */
export function npcSpot(
  ground: PlanGround,
  start: { x: number; y: number; rotation: number },
  avoid: readonly { x: number; y: number }[] = []
): ThemeSpot | null {
  const [fx, fy] = forwardOf(start.rotation);
  // (de plus en plus loin, de plus en plus en pente : un départ sur une route étroite)
  for (const [grade, r] of [
    [FLAT_GRADE + 0.15, 10],
    [TRIAL_GRADE - 0.15, 8],
  ] as const) {
    for (const d of [44, 56, 70, 90, 110, 130]) {
      for (const back of [0, -30, 30, -60, 60]) {
        for (const side of [1, -1]) {
          const x = start.x - fy * d * side + fx * back;
          const y = start.y + fx * d * side + fy * back;
          if (
            clearDisk(ground, x, y, r, grade) &&
            avoid.every((p) => Math.hypot(p.x - x, p.y - y) > 40)
          ) {
            return {
              x: round1(x),
              y: round1(y),
              rotation: round1(rotationOf(start.x - x, start.y - y)),
            };
          }
        }
      }
    }
  }
  return null;
}

/** Le relais d'une zone : le praticable dégagé le plus près de (x, y) */
export function relaySpot(
  ground: PlanGround,
  x: number,
  y: number
): { x: number; y: number } | null {
  for (const [px, py] of spiral(x, y, 900, 30)) {
    if (clearDisk(ground, px, py, 34, FLAT_GRADE)) {
      return { x: round1(px), y: round1(py) };
    }
  }
  return null;
}

// ---- Le contrôle ----

/**
 * Ce qui ne va pas dans un parcours thématique (vide : rien) : son départ et son
 * donneur sur le praticable ; un tracé comme un contre-la-montre ; chaque tremplin
 * comme un saut, son anneau au-dessus du sol ; chaque cible dégagée ; chaque objet
 * sur le praticable, atteignable depuis le départ
 */
export function themeFaults(ground: PlanGround, theme: ThemeCourse): string[] {
  const faults: string[] = [];
  const at = (x: number, y: number) => `(${Math.round(x)}, ${Math.round(y)})`;
  if (!freeAt(ground, theme.start.x, theme.start.y, TRIAL_GRADE)) {
    faults.push(`départ ${at(theme.start.x, theme.start.y)}`);
  }
  if (!freeAt(ground, theme.npc.x, theme.npc.y, TRIAL_GRADE)) {
    faults.push(`donneur ${at(theme.npc.x, theme.npc.y)}`);
  }
  if (theme.route) {
    faults.push(...courseFaults(ground, "trial", theme.route));
  }
  (theme.ramps ?? []).forEach((ramp, i) => {
    const [ax, ay] = ramp.a;
    const [bx, by] = ramp.b;
    const length = Math.hypot(bx - ax, by - ay) || 1;
    const fx = (bx - ax) / length;
    const fy = (by - ay) / length;
    if (
      !clearBand(
        ground,
        ax - fx * RINGS_PLAN.runUp,
        ay - fy * RINGS_PLAN.runUp,
        bx + fx * RINGS_PLAN.landing,
        by + fy * RINGS_PLAN.landing,
        RINGS_PLAN.band,
        FLAT_GRADE + 0.1,
        24
      )
    ) {
      faults.push(`tremplin ${at(ax, ay)}`);
    }
    const ring = theme.rings?.[i];
    if (ring && ring.z - ring.r < ground.heightAt(ring.x, ring.y) + 4) {
      faults.push(`anneau trop bas ${at(ring.x, ring.y)}`);
    }
  });
  for (const pad of theme.pads ?? []) {
    if (!clearDisk(ground, pad.x, pad.y, pad.r, FLAT_GRADE + 0.1)) {
      faults.push(`cible ${at(pad.x, pad.y)}`);
    }
  }
  if (theme.items) {
    const reach = reachableFrom(
      ground,
      theme.start.x,
      theme.start.y,
      ITEMS_PLAN.radius + 160
    );
    for (const item of theme.items) {
      if (!freeAt(ground, item.x, item.y, TRIAL_GRADE + 0.1)) {
        faults.push(`objet ${at(item.x, item.y)}`);
      } else if (!reach(item.x, item.y)) {
        faults.push(`objet hors d'atteinte ${at(item.x, item.y)}`);
      }
    }
  }
  return faults;
}
