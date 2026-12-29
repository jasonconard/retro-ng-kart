import {
  CourseGate,
  CourseStart,
  DriftCourse,
  JUMP_TARGETS,
  JumpCourse,
  RAMP,
  TrialCourse,
  forwardOf,
  gatePosts,
  rotationOf,
} from "./challenge-courses";

/**
 * Le placement des parcours des défis (challenge-courses.ts) sur la carte : des
 * fonctions pures sur ce que l'île dit d'un point (`PlanGround`), pour l'outil qui les
 * génère (tools/challenges/plan-courses.ts) et pour le contrôle de chaque zone
 * (course-planner.spec.ts : les mêmes règles sur les données publiées).
 *
 * Un point praticable : sur l'île, au sec (ni eau, même peu profonde, ni lave, ni
 * glace d'un lac), hors des troncs, rochers et bâtiments (leurs solides), hors des
 * tunnels, ponts, passerelles et plateformes, loin des entrées des courses et arènes,
 * des arènes des boss et des circuits (leurs pièges) ; et sa pente douce.
 */
export interface PlanGround {
  inside(x: number, y: number): boolean;
  heightAt(x: number, y: number): number;
  /** De l'eau (même peu profonde), de la lave, de la glace d'un lac */
  wet(x: number, y: number): boolean;
  /** Un solide (tronc, rocher, bâtiment), un plancher de décor, une plateforme */
  blocked(x: number, y: number): boolean;
  /** Un tunnel, un pont, une passerelle */
  covered(x: number, y: number): boolean;
  /** Un pont (le tracé d'un contre-la-montre y passe, aucune porte n'y est posée) */
  bridge(x: number, y: number): boolean;
  /** Une route (moins chère pour le contre-la-montre) */
  road(x: number, y: number): boolean;
  /** Une zone réservée (entrée, arène de boss, circuit) */
  reserved(x: number, y: number): boolean;
}

/** Les pentes permises : terrain de drift et de saut, tracé du contre-la-montre */
export const FLAT_GRADE = 0.2;
export const TRIAL_GRADE = 0.75;
/** Le contrôle d'un drift : sa pente au plus (un peu de marge sur la plus permise) */
export const DRIFT_CHECK_GRADE = 0.38;

/** La pente du sol en un point (sur ±4 px) */
export function gradeAt(ground: PlanGround, x: number, y: number): number {
  const s = 4;
  const gx = (ground.heightAt(x + s, y) - ground.heightAt(x - s, y)) / (2 * s);
  const gy = (ground.heightAt(x, y + s) - ground.heightAt(x, y - s)) / (2 * s);
  return Math.hypot(gx, gy);
}

/** Un point praticable, sa pente au plus `grade` */
export function freeAt(
  ground: PlanGround,
  x: number,
  y: number,
  grade: number
): boolean {
  return (
    ground.inside(x, y) &&
    !ground.wet(x, y) &&
    !ground.blocked(x, y) &&
    !ground.covered(x, y) &&
    !ground.reserved(x, y) &&
    gradeAt(ground, x, y) <= grade
  );
}

/**
 * Un point où passe le tracé d'un contre-la-montre : au sec ou sur un pont, hors des
 * solides et des tunnels, sa pente au plus `grade` (devant une entrée, dans un circuit :
 * permis, aucune porte n'y est posée)
 */
export function pathFreeAt(
  ground: PlanGround,
  x: number,
  y: number,
  grade: number
): boolean {
  if (!ground.inside(x, y) || ground.blocked(x, y)) {
    return false;
  }
  if (ground.bridge(x, y)) {
    return true;
  }
  return (
    !ground.wet(x, y) && !ground.covered(x, y) && gradeAt(ground, x, y) <= grade
  );
}

/** Un disque praticable : son centre, 8 points à mi-rayon, 12 au bord */
export function clearDisk(
  ground: PlanGround,
  x: number,
  y: number,
  r: number,
  grade: number,
  test = freeAt
): boolean {
  if (!test(ground, x, y, grade)) {
    return false;
  }
  for (const [count, share] of [
    [8, 0.5],
    [12, 1],
  ] as const) {
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2;
      if (
        !test(
          ground,
          x + Math.cos(a) * r * share,
          y + Math.sin(a) * r * share,
          grade
        )
      ) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Une bande praticable de (ax, ay) à (bx, by), `half` px de part et d'autre : des
 * points tous les `step` px le long, en travers ; true si tous le sont
 */
export function clearBand(
  ground: PlanGround,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  half: number,
  grade: number,
  step = 24,
  test = freeAt
): boolean {
  const length = Math.hypot(bx - ax, by - ay);
  const n = Math.max(1, Math.ceil(length / step));
  const ux = (bx - ax) / (length || 1);
  const uy = (by - ay) / (length || 1);
  const across = Math.max(1, Math.ceil((2 * half) / step));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const cx = ax + (bx - ax) * t;
    const cy = ay + (by - ay) * t;
    for (let j = 0; j <= across; j++) {
      const s = -half + (2 * half * j) / across;
      if (!test(ground, cx - uy * s, cy + ux * s, grade)) {
        return false;
      }
    }
  }
  return true;
}

/** Le plus bas et le plus haut le long d'une bande (px) */
function heightSpan(
  ground: PlanGround,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  half: number
): [number, number] {
  let low = Infinity;
  let high = -Infinity;
  const length = Math.hypot(bx - ax, by - ay);
  const n = Math.max(1, Math.ceil(length / 32));
  const ux = (bx - ax) / (length || 1);
  const uy = (by - ay) / (length || 1);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    for (const s of [-half, 0, half]) {
      const h = ground.heightAt(
        ax + (bx - ax) * t - uy * s,
        ay + (by - ay) * t + ux * s
      );
      low = Math.min(low, h);
      high = Math.max(high, h);
    }
  }
  return [low, high];
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/** Les points d'une spirale autour de (x, y) : tous les `step` px jusqu'à `reach` */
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

// ---- Le drift en portes ----

/** Les portes du drift : leur nombre, leur écart, leur décalage, leur largeur */
export const DRIFT_PLAN = {
  gates: 10,
  minGates: 7,
  // (2026-12-25, 200cc : un demi-tour de slalom dure ~2,3 s à fond, comme avant en
  // 100cc avec 210 px ; le virage d'un dérapage est ~1,8 fois plus large)
  step: 310,
  weave: 68,
  half: 38,
  /** La bande praticable autour de la ligne (px de part et d'autre) */
  band: 115,
  /** L'élan avant la première porte (px) */
  runUp: 220,
  /** Le parcours ne revient pas à moins de ça de lui-même (px) */
  apart: 380,
  /** Jusqu'où chercher autour du lieu du défi (px) */
  reach: 2000,
  /** La pente permise */
  grade: FLAT_GRADE,
};

const TURNS = [0, 25, -25, 45, -45];

/**
 * Un parcours de drift près de (x, y) : une ligne de DRIFT_PLAN.gates pas qui serpente
 * sur un terrain plat et dégagé (cherchée en spirale autour du point, dans 12 caps), ses
 * portes de part et d'autre de la ligne, l'une à gauche, l'autre à droite ; null : rien
 */
export function planDrift(
  ground: PlanGround,
  x: number,
  y: number,
  plan = DRIFT_PLAN
): DriftCourse | null {
  let budget = 80_000;
  for (const [cx, cy] of spiral(x, y, plan.reach, 120)) {
    if (budget <= 0) {
      break;
    }
    if (!clearDisk(ground, cx, cy, plan.band, plan.grade)) {
      continue;
    }
    for (let k = 0; k < 12; k++) {
      const heading = k * 30;
      const [fx, fy] = forwardOf(heading);
      const bx = cx - fx * plan.runUp;
      const by = cy - fy * plan.runUp;
      if (!clearBand(ground, bx, by, cx, cy, plan.band * 0.6, plan.grade, 30)) {
        continue;
      }
      const line: [number, number, number][] = [[cx, cy, heading]];
      const found = snake(ground, line, plan, () => --budget > 0);
      const course = found ? driftCourse(ground, [bx, by], found, plan) : null;
      const kept = course ? soundDrift(ground, course, plan.minGates) : null;
      if (kept) {
        return kept;
      }
    }
  }
  return null;
}

/** Un drift gardé jusqu'à sa première porte qui ne va pas (assez de portes : null sinon) */
function soundDrift(
  ground: PlanGround,
  course: DriftCourse,
  minGates: number
): DriftCourse | null {
  for (let n = course.gates.length; n >= minGates; n--) {
    const cut = { ...course, gates: course.gates.slice(0, n) };
    if (courseFaults(ground, "drift", cut).length === 0) {
      return cut;
    }
  }
  return null;
}

/** Des plans de plus en plus serrés : des pas plus courts, une bande plus étroite */
const DRIFT_PLANS: readonly (typeof DRIFT_PLAN)[] = [
  DRIFT_PLAN,
  { ...DRIFT_PLAN, step: 285, band: 95, weave: 58, apart: 340 },
  { ...DRIFT_PLAN, step: 265, band: 80, weave: 50, half: 36, apart: 310 },
  { ...DRIFT_PLAN, step: 245, band: 70, weave: 40, half: 36, apart: 290 },
  // (une bambouseraie : des clairières étroites)
  { ...DRIFT_PLAN, step: 265, band: 50, weave: 40, apart: 305, runUp: 200 },
];

/**
 * Un parcours de drift près de (x, y) : le plan le plus large qui tienne près du lieu,
 * sinon de plus en plus loin
 */
export function planDriftAnyhow(
  ground: PlanGround,
  x: number,
  y: number
): DriftCourse | null {
  for (const reach of [800, 1500, 2400]) {
    for (const plan of DRIFT_PLANS) {
      const found = planDrift(ground, x, y, { ...plan, reach });
      if (found) {
        return found;
      }
    }
  }
  return planDrift(ground, x, y, {
    ...DRIFT_PLANS[3],
    reach: 3200,
    grade: 0.3,
  });
}

/** La ligne prolongée pas à pas (en profondeur, les virages essayés dans l'ordre) */
function snake(
  ground: PlanGround,
  line: [number, number, number][],
  plan: typeof DRIFT_PLAN,
  more: () => boolean
): [number, number, number][] | null {
  if (line.length > plan.gates) {
    return line;
  }
  const [x, y, heading] = line.at(-1);
  for (const turn of TURNS) {
    if (!more()) {
      return null;
    }
    const next = heading + turn;
    const [fx, fy] = forwardOf(next);
    const nx = x + fx * plan.step;
    const ny = y + fy * plan.step;
    if (
      line
        .slice(0, -2)
        .some(([px, py]) => Math.hypot(px - nx, py - ny) < plan.apart)
    ) {
      continue;
    }
    if (!clearBand(ground, x, y, nx, ny, plan.band, plan.grade, 30)) {
      continue;
    }
    const [low, high] = heightSpan(ground, x, y, nx, ny, plan.band);
    if (high - low > 40) {
      continue;
    }
    line.push([nx, ny, next]);
    const done = snake(ground, line, plan, more);
    if (done) {
      return done;
    }
    line.pop();
  }
  // (assez de portes, même si la ligne ne va pas plus loin)
  return line.length > plan.minGates ? [...line] : null;
}

function driftCourse(
  ground: PlanGround,
  from: [number, number],
  line: [number, number, number][],
  plan: typeof DRIFT_PLAN
): DriftCourse {
  const gates: CourseGate[] = [];
  for (let i = 1; i < line.length; i++) {
    const [x, y] = line[i];
    const [px, py] = line[i - 1];
    const next = line[i + 1];
    const dx = next ? next[0] - px : x - px;
    const dy = next ? next[1] - py : y - py;
    const rotation = rotationOf(dx, dy);
    const [fx, fy] = forwardOf(rotation);
    const side = i % 2 === 0 ? 1 : -1;
    const gx = x - fy * plan.weave * side;
    const gy = y + fx * plan.weave * side;
    gates.push({
      x: round1(gx),
      y: round1(gy),
      z: round1(ground.heightAt(gx, gy)),
      rotation: round1(rotation),
      half: plan.half,
    });
  }
  const [sx, sy] = from;
  return {
    start: {
      x: round1(sx),
      y: round1(sy),
      rotation: round1(rotationOf(gates[0].x - sx, gates[0].y - sy)),
    },
    gates,
  };
}

// ---- Le saut sur cibles ----

export const JUMP_PLAN = {
  /**
   * L'élan avant le pied du tremplin, la zone d'atterrissage après son bord (px : à
   * fond en 200cc on retombe vers 245, 290 en descente)
   */
  runUp: 340,
  landing: 345,
  band: 62,
  reach: 2000,
};

/**
 * Un saut près de (x, y) : un élan droit et plat, le tremplin, une zone d'atterrissage
 * à peu près à la même hauteur (jamais plus haute que le pied : on y retombe), ses trois
 * cibles (JUMP_TARGETS). Le plus près du point et le plus plat parmi les premiers
 * trouvés ; null : rien
 */
export function planJump(
  ground: PlanGround,
  x: number,
  y: number,
  plan = JUMP_PLAN
): JumpCourse | null {
  let best: { score: number; course: JumpCourse } | null = null;
  let found = 0;
  for (const [cx, cy] of spiral(x, y, plan.reach, 90)) {
    if (found >= 12) {
      break;
    }
    if (!freeAt(ground, cx, cy, FLAT_GRADE)) {
      continue;
    }
    for (let k = 0; k < 16; k++) {
      const course = jumpAt(ground, cx, cy, k * 22.5, plan);
      if (course) {
        found++;
        const [low, high] = heightSpan(
          ground,
          course.start.x,
          course.start.y,
          course.targets[2].x,
          course.targets[2].y,
          plan.band
        );
        const score = Math.hypot(cx - x, cy - y) + 12 * (high - low);
        if (!best || score < best.score) {
          best = { score, course };
        }
        break;
      }
    }
  }
  return best?.course ?? null;
}

/** Le saut dont le pied du tremplin est en (x, y), dans ce cap ; null : pas possible */
export function jumpAt(
  ground: PlanGround,
  x: number,
  y: number,
  rotation: number,
  plan = JUMP_PLAN
): JumpCourse | null {
  const [fx, fy] = forwardOf(rotation);
  const sx = x - fx * plan.runUp;
  const sy = y - fy * plan.runUp;
  const lx = x + fx * RAMP.length;
  const ly = y + fy * RAMP.length;
  const ex = lx + fx * plan.landing;
  const ey = ly + fy * plan.landing;
  if (!clearBand(ground, sx, sy, ex, ey, plan.band, FLAT_GRADE, 24)) {
    return null;
  }
  const base = ground.heightAt(x, y);
  const [runLow, runHigh] = heightSpan(ground, sx, sy, x, y, plan.band * 0.5);
  const [landLow, landHigh] = heightSpan(ground, lx, ly, ex, ey, plan.band);
  if (runHigh - runLow > 24 || landHigh > base + 4 || landLow < base - 24) {
    return null;
  }
  const top = base + RAMP.height;
  const course: JumpCourse = {
    start: { x: round1(sx), y: round1(sy), rotation: round1(rotation) },
    ramp: {
      a: [round1(x), round1(y), round1(base - 1)],
      b: [round1(lx), round1(ly), round1(top)],
      half: RAMP.half,
    },
    targets: JUMP_TARGETS.map((t) => {
      const tx = lx + fx * t.ahead - fy * t.side;
      const ty = ly + fy * t.ahead + fx * t.side;
      return {
        x: round1(tx),
        y: round1(ty),
        z: round1(ground.heightAt(tx, ty)),
        r: t.r,
        mult: t.mult,
      };
    }),
  };
  return courseFaults(ground, "jump", course).length === 0 ? course : null;
}

// ---- Le contre-la-montre ----

export const TRIAL_PLAN = {
  cell: 16,
  /** Le rayon dégagé autour du tracé (px), la marge de la recherche autour des lieux */
  clear: 8,
  margin: 3500,
  /** Une porte tous les ~ce nombre de px, entre 4 et 9 */
  every: 600,
  min: 4,
  max: 9,
  half: 60,
  /** Les portes ne viennent pas à moins de ça du départ ni de l'arrivée (px) */
  ends: 260,
  /** L'arrivée hors d'atteinte : le tracé s'arrête au plus près, à moins de ça (px) */
  reachFinish: 420,
  /** La somme des distances aux deux bouts au plus (px) : sans limite d'ordinaire */
  span: Infinity,
};

/** Le point praticable le plus proche de (x, y) pour le tracé, cherché en spirale */
export function nearestTrialPoint(
  ground: PlanGround,
  x: number,
  y: number,
  reach = 900
): [number, number] | null {
  for (const [px, py] of spiral(x, y, reach, 24)) {
    if (
      clearDisk(ground, px, py, TRIAL_PLAN.clear * 2, TRIAL_GRADE, pathFreeAt)
    ) {
      return [px, py];
    }
  }
  return null;
}

/**
 * Le tracé d'un contre-la-montre de `from` à `to` : le plus court sur le praticable
 * (A* sur une grille de 32 px, les routes moins chères, les pentes plus), tendu, puis
 * ses portes le long de lui (les mêmes intervalles) et l'arrivée ; null : pas de tracé
 */
export function planTrial(
  ground: PlanGround,
  from: [number, number] | [number, number][],
  to: [number, number],
  plan = TRIAL_PLAN,
  via: [number, number] | null = null
): TrialCourse | null {
  const starts = (typeof from[0] === "number" ? [from] : from) as [
    number,
    number,
  ][];
  for (const start of starts) {
    const first = astar(ground, start, via ?? to, plan);
    const last = first && via ? astar(ground, via, to, plan) : [];
    const raw = first && last ? [...first, ...last.slice(1)] : null;
    if (!raw) {
      trialTrouble.push(
        `pas de chemin depuis (${Math.round(start[0])}, ${Math.round(start[1])})`
      );
    }
    const course = raw && raw.length > 8 ? trialAlong(ground, raw, plan) : null;
    if (course) {
      return course;
    }
  }
  return null;
}

/**
 * Le chemin praticable d'un point à un autre, tendu (celui d'un contre-la-montre, sans
 * ses portes) ; null : pas de chemin
 */
export function planWay(
  ground: PlanGround,
  from: [number, number],
  to: [number, number],
  margin = 900
): [number, number][] | null {
  const plan = { ...TRIAL_PLAN, margin, reachFinish: 24 };
  const raw = astar(ground, from, to, plan);
  return raw && raw.length > 1 ? tighten(ground, raw, plan) : raw;
}

/** Pourquoi le dernier contre-la-montre n'a pas été posé (l'outil le dit) */
export const trialTrouble: string[] = [];

function trialAlong(
  ground: PlanGround,
  raw: [number, number][],
  plan: typeof TRIAL_PLAN
): TrialCourse | null {
  const path = tighten(ground, raw, plan);
  const fine = densify(path, 64);
  const length = pathLength(fine);
  const count = Math.max(
    plan.min,
    Math.min(plan.max, Math.round(length / plan.every))
  );
  const gates: CourseGate[] = [];
  for (let k = 1; k <= count; k++) {
    const at = plan.ends + ((length - 2 * plan.ends) * k) / (count + 1);
    const gate = gateAlong(ground, fine, at, plan.half);
    if (gate) {
      gates.push(gate);
    }
  }
  const finish = gateAlong(ground, fine, length - 1, plan.half, true);
  if (!finish || gates.length < plan.min) {
    trialTrouble.push(finish ? `${gates.length} portes` : "pas d'arrivée");
    return null;
  }
  const [sx, sy] = fine[0];
  const [nx, ny] = fine[Math.min(2, fine.length - 1)];
  const course: TrialCourse = {
    from: "",
    to: "",
    start: {
      x: round1(sx),
      y: round1(sy),
      rotation: round1(rotationOf(nx - sx, ny - sy)),
    },
    gates,
    finish,
    path: fine.map(([x, y]) => [round1(x), round1(y)]),
    length: Math.round(length),
  };
  const faults = courseFaults(ground, "trial", course);
  trialTrouble.push(...faults.slice(0, 3));
  return faults.length === 0 ? course : null;
}

/** Des départs possibles près de (x, y) : praticables, à 64 px au moins l'un de l'autre */
export function trialStarts(
  ground: PlanGround,
  x: number,
  y: number,
  count = 6,
  reach = 1300
): [number, number][] {
  const out: [number, number][] = [];
  for (const [px, py] of spiral(x, y, reach, 24)) {
    if (
      out.every(([ox, oy]) => Math.hypot(ox - px, oy - py) >= 64) &&
      clearDisk(ground, px, py, TRIAL_PLAN.clear * 2, TRIAL_GRADE)
    ) {
      out.push([px, py]);
      if (out.length >= count) {
        break;
      }
    }
  }
  return out;
}

/** Une porte à `at` px le long du tracé, assez large et posée sur le praticable */
function gateAlong(
  ground: PlanGround,
  path: [number, number][],
  at: number,
  half: number,
  exact = false
): CourseGate | null {
  const shifts = exact
    ? [0, -32, -64, -96, -128, -160, -200]
    : [0, 40, -40, 80, -80, 120, -120, 160, -160];
  for (const shift of shifts) {
    const [x, y, rotation] = pointAlong(path, at + shift);
    for (let h = half; h >= 30; h -= 10) {
      const gate: CourseGate = {
        x: round1(x),
        y: round1(y),
        z: round1(ground.heightAt(x, y)),
        rotation: round1(rotation),
        half: h,
      };
      if (gateStands(ground, gate, TRIAL_GRADE, pathFreeAt)) {
        return gate;
      }
    }
  }
  return null;
}

/** Les deux poteaux d'une porte et son milieu sur le praticable */
export function gateStands(
  ground: PlanGround,
  gate: CourseGate,
  grade: number,
  test = freeAt
): boolean {
  const posts = gatePosts(gate);
  return (
    test(ground, gate.x, gate.y, grade) &&
    posts.every(([x, y]) => test(ground, x, y, grade + 0.3))
  );
}

/** Le point à `at` px le long d'une ligne brisée, le cap là */
export function pointAlong(
  path: [number, number][],
  at: number
): [number, number, number] {
  let left = Math.max(0, at);
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1];
    const [bx, by] = path[i];
    const d = Math.hypot(bx - ax, by - ay);
    if (left <= d || i === path.length - 1) {
      const t = d > 0 ? Math.min(1, left / d) : 0;
      return [
        ax + (bx - ax) * t,
        ay + (by - ay) * t,
        rotationOf(bx - ax, by - ay),
      ];
    }
    left -= d;
  }
  const [x, y] = path[0];
  return [x, y, 0];
}

export function pathLength(path: [number, number][]): number {
  let length = 0;
  for (let i = 1; i < path.length; i++) {
    length += Math.hypot(
      path[i][0] - path[i - 1][0],
      path[i][1] - path[i - 1][1]
    );
  }
  return length;
}

/** Une ligne brisée, ses sommets gardés, des points ajoutés : au plus `step` px entre eux */
function densify(path: [number, number][], step: number): [number, number][] {
  const out: [number, number][] = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1];
    const [bx, by] = path[i];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 1; k <= n; k++) {
      out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
    }
  }
  return out;
}

/** Le tracé tendu : chaque point relié au plus loin qu'il voit par une bande praticable */
function tighten(
  ground: PlanGround,
  path: [number, number][],
  plan: typeof TRIAL_PLAN
): [number, number][] {
  const out: [number, number][] = [path[0]];
  let i = 0;
  while (i < path.length - 1) {
    let j = Math.min(path.length - 1, i + 24);
    while (
      j > i + 1 &&
      !clearBand(
        ground,
        path[i][0],
        path[i][1],
        path[j][0],
        path[j][1],
        plan.clear,
        TRIAL_GRADE,
        8,
        pathFreeAt
      )
    ) {
      j--;
    }
    out.push(path[j]);
    i = j;
  }
  return out;
}

/** Un tas binaire de [priorité, clé] */
class Heap {
  private readonly items: [number, number][] = [];

  get size() {
    return this.items.length;
  }

  push(key: number, priority: number) {
    const items = this.items;
    items.push([priority, key]);
    let c = items.length - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (items[p][0] <= items[c][0]) {
        break;
      }
      [items[p], items[c]] = [items[c], items[p]];
      c = p;
    }
  }

  pop(): number {
    const items = this.items;
    const top = items[0];
    const last = items.pop()!;
    if (items.length > 0) {
      items[0] = last;
      let c = 0;
      for (;;) {
        const l = 2 * c + 1;
        const r = l + 1;
        let m = c;
        if (l < items.length && items[l][0] < items[m][0]) {
          m = l;
        }
        if (r < items.length && items[r][0] < items[m][0]) {
          m = r;
        }
        if (m === c) {
          break;
        }
        [items[m], items[c]] = [items[c], items[m]];
        c = m;
      }
    }
    return top[1];
  }
}

/** Le plus court chemin praticable sur une grille de `plan.cell` px (A*, 8 voisins) */
function astar(
  ground: PlanGround,
  from: [number, number],
  to: [number, number],
  plan: typeof TRIAL_PLAN
): [number, number][] | null {
  const cell = plan.cell;
  const x0 = Math.min(from[0], to[0]) - plan.margin;
  const y0 = Math.min(from[1], to[1]) - plan.margin;
  const cols = Math.ceil((Math.max(from[0], to[0]) + plan.margin - x0) / cell);
  const rows = Math.ceil((Math.max(from[1], to[1]) + plan.margin - y0) / cell);
  const at = (i: number, j: number): [number, number] => [
    x0 + i * cell,
    y0 + j * cell,
  ];
  const free = new Int8Array(cols * rows).fill(-1);
  const passable = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= cols || j >= rows) {
      return false;
    }
    // (trop loin des deux bouts : un tracé trop long de toute façon)
    const [px, py] = at(i, j);
    if (
      Math.hypot(px - from[0], py - from[1]) +
        Math.hypot(px - to[0], py - to[1]) >
      plan.span
    ) {
      return false;
    }
    const k = j * cols + i;
    if (free[k] < 0) {
      const [x, y] = at(i, j);
      free[k] = clearDisk(ground, x, y, plan.clear, TRIAL_GRADE, pathFreeAt)
        ? 1
        : 0;
    }
    return free[k] === 1;
  };
  // (le départ et l'arrivée : la case praticable la plus proche)
  const snap = ([x, y]: [number, number]): [number, number] | null => {
    const ci = Math.round((x - x0) / cell);
    const cj = Math.round((y - y0) / cell);
    for (let r = 0; r <= 8; r++) {
      for (let dj = -r; dj <= r; dj++) {
        for (let di = -r; di <= r; di++) {
          if (
            Math.max(Math.abs(di), Math.abs(dj)) === r &&
            passable(ci + di, cj + dj)
          ) {
            return [ci + di, cj + dj];
          }
        }
      }
    }
    return null;
  };
  const s0 = snap(from);
  const t0 = snap(to);
  if (!s0 || !t0) {
    return null;
  }
  const [si, sj] = s0;
  const [ti, tj] = t0;
  const cost = new Float64Array(cols * rows).fill(Infinity);
  const came = new Int32Array(cols * rows).fill(-1);
  const heap = new Heap();
  const h = (i: number, j: number) => Math.hypot(i - ti, j - tj) * cell * 0.6;
  const start = sj * cols + si;
  const goal = tj * cols + ti;
  cost[start] = 0;
  heap.push(start, h(si, sj));
  const done = new Uint8Array(cols * rows);
  while (heap.size > 0) {
    const k = heap.pop();
    if (k === goal) {
      break;
    }
    if (done[k]) {
      continue;
    }
    done[k] = 1;
    const i = k % cols;
    const j = (k - i) / cols;
    const [ax, ay] = at(i, j);
    const ah = ground.heightAt(ax, ay);
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) {
          continue;
        }
        const ni = i + di;
        const nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) {
          continue;
        }
        const nk = nj * cols + ni;
        if (!passable(ni, nj)) {
          continue;
        }
        // (en diagonale : les deux voisins droits aussi, pas de coin rogné)
        if (di && dj && (!passable(i + di, j) || !passable(i, j + dj))) {
          continue;
        }
        const [bx, by] = at(ni, nj);
        const d = cell * Math.hypot(di, dj);
        const climb = Math.abs(ground.heightAt(bx, by) - ah) / d;
        const step = d * (1 + 3 * climb) * (ground.road(bx, by) ? 0.6 : 1);
        const c = cost[k] + step;
        if (c < cost[nk]) {
          cost[nk] = c;
          came[nk] = k;
          heap.push(nk, c + h(ni, nj));
        }
      }
    }
  }
  // (l'arrivée hors d'atteinte : la case atteinte la plus proche, si elle est près)
  let end = goal;
  if (!Number.isFinite(cost[goal])) {
    let near = Infinity;
    for (const [k, element] of done.entries()) {
      if (element) {
        const i = k % cols;
        const d = Math.hypot(i - ti, (k - i) / cols - tj) * cell;
        if (d < near) {
          near = d;
          end = k;
        }
      }
    }
    if (near > plan.reachFinish) {
      return null;
    }
  }
  const out: [number, number][] = [];
  for (let k = end; k >= 0; k = came[k]) {
    const i = k % cols;
    out.push(at(i, (k - i) / cols));
    if (k === start) {
      break;
    }
  }
  out.reverse();
  return out;
}

// ---- Le contrôle d'une zone ----

/**
 * Ce qui ne va pas dans un parcours (vide : rien), les mêmes règles que le placement
 * (un peu de marge sur les pentes) : chaque porte, cible, le tremplin, l'élan et
 * l'atterrissage, le tracé, sur le praticable
 */
export function courseFaults(
  ground: PlanGround,
  kind: "drift" | "jump" | "trial",
  course: DriftCourse | JumpCourse | TrialCourse
): string[] {
  const faults: string[] = [];
  const at = (x: number, y: number) => `(${Math.round(x)}, ${Math.round(y)})`;
  const start: CourseStart = course.start;
  if (!freeAt(ground, start.x, start.y, TRIAL_GRADE)) {
    faults.push(`départ ${at(start.x, start.y)}`);
  }
  if (kind === "drift") {
    const drift = course as DriftCourse;
    // (dessiné : moins de portes, une par longue courbe)
    if (drift.gates.length < (drift.path ? 6 : DRIFT_PLAN.minGates)) {
      faults.push(`${drift.gates.length} portes`);
    }
    let prev: [number, number] = [start.x, start.y];
    for (const gate of drift.gates) {
      if (!gateStands(ground, gate, DRIFT_CHECK_GRADE)) {
        faults.push(`porte ${at(gate.x, gate.y)}`);
      }
      if (
        !drift.path &&
        !clearBand(
          ground,
          prev[0],
          prev[1],
          gate.x,
          gate.y,
          20,
          DRIFT_CHECK_GRADE
        )
      ) {
        faults.push(`passage vers ${at(gate.x, gate.y)}`);
      }
      prev = [gate.x, gate.y];
    }
    for (const [x, y] of drift.path ?? []) {
      if (!pathFreeAt(ground, x, y, TRIAL_GRADE + 0.15)) {
        faults.push(`tracé ${at(x, y)}`);
      }
    }
  } else if (kind === "jump") {
    const jump = course as JumpCourse;
    const [bx, by] = jump.ramp.b;
    if (
      !clearBand(
        ground,
        start.x,
        start.y,
        bx,
        by,
        jump.ramp.half,
        FLAT_GRADE + 0.1
      )
    ) {
      faults.push(`élan ou tremplin ${at(bx, by)}`);
    }
    for (const target of jump.targets) {
      if (!clearDisk(ground, target.x, target.y, target.r, FLAT_GRADE + 0.1)) {
        faults.push(`cible ${at(target.x, target.y)}`);
      }
      if (target.z > jump.ramp.a[2] + 6) {
        faults.push(
          `cible plus haute que le tremplin ${at(target.x, target.y)}`
        );
      }
    }
  } else {
    const trial = course as TrialCourse;
    for (const gate of [...trial.gates, trial.finish]) {
      if (!gateStands(ground, gate, TRIAL_GRADE + 0.1, pathFreeAt)) {
        faults.push(`porte ${at(gate.x, gate.y)}`);
      }
    }
    for (let i = 1; i < trial.path.length; i++) {
      const [ax, ay] = trial.path[i - 1];
      const [bx, by] = trial.path[i];
      for (const t of [0.5, 1]) {
        const x = ax + (bx - ax) * t;
        const y = ay + (by - ay) * t;
        if (!pathFreeAt(ground, x, y, TRIAL_GRADE + 0.15)) {
          faults.push(`tracé ${at(x, y)}`);
        }
      }
    }
  }
  return faults;
}
