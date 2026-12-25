import type { Racer } from "../../models/racer";
import { beside, nearest, smooth } from "../canopy/canopy-layout";
import type { IslandDeck } from "../hub-platforms";
import ground from "./beach-ground.json";

/**
 * LA PLAGE DU CHÂTEAU DE SABLE, sur la côte sud du désert : un château de sable géant, une
 * rampe qui en fait le tour, un chemin de ronde autour du donjon ; de là part la pelle, un
 * jouet de géant dont on descend le manche et dont la lame lance le kart vers une serviette de
 * plage. Autour, les sillons du râteau, un seau, une paillote, des cabines. Le sable, les
 * mares, les sentiers et les décors semés : tools/hub/sand_castle.py, les mêmes nombres
 * (beach-ground.json : des écarts depuis le milieu du château, x vers l'est, y vers le sud).
 * Pur : px de la carte, hauteurs au-dessus de la mer. Dessin : beach-models.ts, beach-view.ts ;
 * le tout roulé sur la vraie île : beach.spec.ts.
 */

type Point3 = [number, number, number];

const [CX, CY] = ground.center;
export const BEACH = { x: CX, y: CY } as const;
export const LEVEL = ground.level;
export const GROUND = ground;
export const onMap = (x: number, y: number): [number, number] => [
  CX + x,
  CY + y,
];
/** Où on le trouve : devant la rampe, où arrivent les sentiers */
export const BEACH_PLACE = { x: CX + 8, y: CY - 142 } as const;

const STEP = 9;
/** Un pas plus court autour du château : ses murets s'ouvrent juste où il faut (degrés) */
const TURN_STEP = 2.5;
export const BEACH_RIM = 5;
const RAD = Math.PI / 180;

const { castle } = ground;
export const TOP = castle.top;

export interface BeachWay {
  id: string;
  half: number;
  line: Point3[];
}

/** La montée, en douceur à ses deux bouts (0..1) */
const EASE = 70;
function climbed(gone: number, long: number): number {
  const s = Math.min(long, Math.max(0, gone));
  const full = long - EASE;
  if (s < EASE) {
    return (s * s) / (2 * EASE) / full;
  }
  if (s > long - EASE) {
    return 1 - (long - s) ** 2 / (2 * EASE) / full;
  }
  return (s - EASE / 2) / full;
}

const round = (a: number, r: number, z: number): Point3 => [
  CX + Math.cos(a * RAD) * r,
  CY + Math.sin(a * RAD) * r,
  z,
];

/** La rampe : son élan droit, le tour du château, puis elle rejoint le chemin de ronde */
function rampLine(): Point3[] {
  const { from, climb, merge, lead, ring, ramp, top } = castle;
  const low = ground.level + 1;
  const out: Point3[] = [];
  const [fx, fy] = round(from, ramp, 0);
  const [tx, ty] = [-Math.sin(from * RAD), Math.cos(from * RAD)];
  for (let d = lead; d > 1; d -= STEP) {
    out.push([fx - tx * d, fy - ty * d, low]);
  }
  const long = climb * RAD * ramp;
  const over = 24;
  for (let a = 0; a <= climb + merge + over; a += TURN_STEP) {
    const t = Math.min(1, Math.max(0, (a - climb) / merge));
    const s = t * t * (3 - 2 * t);
    out.push(
      round(
        from + a,
        ramp + (ring - ramp) * s,
        low + (top - low) * climbed(a * RAD * ramp, long),
      ),
    );
  }
  return out;
}

export const RAMP: BeachWay = {
  id: "plage-rampe",
  half: castle.half,
  line: rampLine(),
};
export const RING: BeachWay = {
  id: "plage-ronde",
  half: castle.half,
  // (fermé à l'est, loin de la rampe et de la pelle)
  line: Array.from({ length: 360 / TURN_STEP + 1 }, (_, k) =>
    round(k * TURN_STEP, castle.ring, TOP),
  ),
};
const straight = (way: number[][], step: number) =>
  smooth(
    way.map(([x, y, z]) => [...onMap(x, y), z]),
    step,
  );
export const HANDLE: BeachWay = {
  id: "plage-manche",
  half: ground.handle.half,
  line: straight(ground.handle.way, 3),
};
export const BLADE: BeachWay = {
  id: "plage-pelle",
  half: ground.blade.half,
  line: straight(ground.blade.way, STEP),
};
export const BEACH_WAYS = [RAMP, RING, HANDLE, BLADE] as const;

/** Le bout de la pelle, et où l'on vise */
export const LIP = BLADE.line.at(-1)!;
export const TOWEL = {
  ...ground.towel,
  x: CX + ground.towel.x,
  y: CY + ground.towel.y,
  z: LEVEL,
} as const;

export const TRAILS = ground.trails.map((line) =>
  smooth(
    line.map(([x, y]) => [...onMap(x, y), 0]),
    22,
  ).map(([x, y]) => [x, y] as const),
);

// ---- Les garde-corps ----

/** Au ras du sable : on entre et on sort aussi par les côtés */
const grounded = ({ line }: BeachWay, k: number) =>
  Math.max(line[k][2], line[k + 1][2]) < LEVEL + 2.6;

/** Le côté `s` du pas `k` est-il ouvert (une autre voie s'y branche) ? */
export function opens({ id, half, line }: BeachWay, k: number, s: number) {
  // (le manche part du chemin de ronde, dont le muret le borde)
  if (id === HANDLE.id && line[k][0] < CX + (s > 0 ? 14 : 34)) {
    return true;
  }
  const [p, q] = [k, k + 1].map((n) => beside(line, n, s, half + BEACH_RIM));
  return [0, 0.5, 1].some((t) => {
    const x = p[0] + (q[0] - p[0]) * t;
    const y = p[1] + (q[1] - p[1]) * t;
    return BEACH_WAYS.some((other) => {
      const at = other.id === id ? null : nearest(other.line, x, y);
      return (
        !!at &&
        // (l'épaisseur du muret comprise)
        at.away < other.half + (other === HANDLE && x < CX + 50 ? 4.5 : 1.5) &&
        Math.abs(at.z - line[k][2]) < 5
      );
    });
  });
}

function railsOf(way: BeachWay): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let k = 0; k + 1 < way.line.length; k++) {
    const sides = grounded(way, k)
      ? 0
      : (opens(way, k, 1) ? 0 : 1) + (opens(way, k, -1) ? 0 : 2);
    const run = out.at(-1);
    if (run && run[1] === k && run[2] === sides) {
      run[1] = k + 1;
    } else if (sides) {
      out.push([k, k + 1, sides]);
    }
  }
  return out;
}

const DECKS: readonly IslandDeck[] = BEACH_WAYS.map((one) => ({
  id: one.id,
  style: "stone",
  half: one.half,
  rim: BEACH_RIM,
  line: one.line,
  rails: railsOf(one),
  piers: [],
  ...(one === BLADE ? { lip: "end" as const } : {}),
}));
/**
 * Ce qui se roule au-dessus du sable (hub-tunnels.ts). Seul beach-models.ts le dessine : pas
 * dans la liste de HubDecks (hub.service.ts)
 */
export const beachDecks = (): IslandDeck[] => [...DECKS];

// ---- Ce qui arrête ----

/** Le terrier dans le grand coquillage (progression/nooks.ts) */
export const SHELL = {
  x: CX + ground.shell.x,
  y: CY + ground.shell.y,
  way: ground.shell.way,
  base: LEVEL,
} as const;

/** Le donjon, au milieu du chemin de ronde */
export const KEEP = { r: castle.keep, top: TOP + 112 } as const;
/** Le mur sous le chemin de ronde */
export const WALL = castle.ring + castle.half + BEACH_RIM + 1;
/** Sous une voie, pas de corps si elle est plus basse que ça */
export const BODY_LEAST = 7;
const SKIN = 3;
/** Un kart ne passe pas sous le manche tant qu'il est plus bas que ça */
const HEADROOM = 13;

export interface Round {
  x: number;
  y: number;
  r: number;
  top: number;
}
const post = (x: number, y: number, r: number, tall: number): Round => ({
  x: CX + x,
  y: CY + y,
  r,
  top: LEVEL + tall,
});
export const TOWERS: readonly Round[] = ground.towers.map(([x, y, r, tall]) =>
  post(x, y, r, tall),
);
export const BUCKET = post(ground.bucket.x, ground.bucket.y, 36, 72);
export const TINES: readonly Round[] = Array.from(
  { length: ground.rake.tines },
  (_, k) =>
    post(ground.rake.from + k * ground.rake.every, ground.rake.y, 5, 60),
);
export const BAR = post(ground.bar.x, ground.bar.y, 17, 30);
export const ICE = post(ground.ice.x, ground.ice.y, 8, 16);
export const CHAIR = post(ground.chair.x, ground.chair.y, 7, 26);
export const CABINS: readonly Round[] = ground.cabins.map(([x, y]) =>
  post(x, y, 9, 24),
);
const ROUNDS = [...TOWERS, BUCKET, ...TINES, BAR, ICE, CHAIR, ...CABINS];

/** Quelque chose de plein, à cette hauteur ? */
export function beachSolid(x: number, y: number, h: number): boolean {
  if (Math.abs(x - CX) > 560 || Math.abs(y - CY) > 300 || h > 260) {
    return false;
  }
  for (const one of ROUNDS) {
    if (h < one.top && Math.hypot(x - one.x, y - one.y) < one.r + SKIN) {
      return true;
    }
  }
  const [dx, dy] = [x - CX, y - CY];
  // Le grand coquillage, autour du terrier (qui a ses propres murs, progression/nooks.ts)
  const [sx, sy] = [Math.abs(x - SHELL.x), y - SHELL.y];
  if (sx < 17 && sy > 2 && sy < 34 && h < LEVEL + 15) {
    return sx > 6.5 || sy > 17;
  }
  const away = Math.hypot(dx, dy);
  if (
    away < castle.ramp + 60 &&
    (away < KEEP.r ||
      (away < WALL + SKIN - 2 && h < TOP - BODY_LEAST) ||
      under(RAMP, x, y, h))
  ) {
    return away < KEEP.r ? h < KEEP.top : true;
  }
  // Le manche, là où il est trop bas pour passer dessous ; la lame et le sable qui la cale
  const off = Math.abs(dy - ground.towel.y);
  if (dx > 150 && dx < 262 && off < HANDLE.half + BEACH_RIM + SKIN) {
    const over = nearest(HANDLE.line, x, y).z - h;
    return over > BODY_LEAST - 1 && over < HEADROOM;
  }
  if (dx > 292 && x < LIP[0] - 1 && off < BLADE.half + BEACH_RIM + SKIN) {
    return nearest(BLADE.line, x, y).z - h > BODY_LEAST - 1;
  }
  return false;
}

function under({ line, half }: BeachWay, x: number, y: number, h: number) {
  const { away, z } = nearest(line, x, y);
  return (
    away < half + BEACH_RIM + SKIN &&
    z - h > BODY_LEAST - 1 &&
    z > LEVEL + BODY_LEAST
  );
}

/** Le kart y entrerait (déjà dedans, il en sort) */
export const beachBlocks = (
  racer: Pick<Racer, "x" | "y" | "h">,
  x: number,
  y: number,
) => beachSolid(x, y, racer.h) && !beachSolid(racer.x, racer.y, racer.h);

/** La caméra ramenée devant un mur : la part du chemin (0..1) du kart à elle */
export function beachClear(
  kart: { x: number; y: number; h: number },
  x: number,
  y: number,
): number {
  if (Math.abs(kart.x - CX) > 700 || Math.abs(kart.y - CY) > 440) {
    return 1;
  }
  const steps = Math.max(1, Math.ceil(Math.hypot(x - kart.x, y - kart.y) / 2));
  for (let k = 1; k <= steps; k++) {
    const t = k / steps;
    if (
      beachSolid(
        kart.x + (x - kart.x) * t,
        kart.y + (y - kart.y) * t,
        kart.h + 14 * t,
      )
    ) {
      return Math.max(0.12, (k - 2.5) / steps);
    }
  }
  return 1;
}

/** Les emprises sans herbe (x0, y0, x1, y1) : le château et la pelle, la serviette */
export const beachGrassless = (): [number, number, number, number][] => [
  [CX - 170, CY - 170, CX + 170, CY + 170],
  [CX + 170, CY - 110, CX + 640, CY - 14],
];

/** Autour du château : son nom à l'écran */
export const inBeach = (x: number, y: number, h: number) =>
  h < 300 && ((x - CX - 130) / 640) ** 2 + ((y - CY) / 340) ** 2 < 1;
