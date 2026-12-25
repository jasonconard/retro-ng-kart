import type { Racer } from "../../models/racer";
import type { IslandDeck } from "../hub-platforms";
import type { Crag } from "../progression/climber";
import ground from "./canopy-ground.json";

/**
 * HAUTEBRANCHE, le village perché de la forêt du centre : des arbres géants, une spirale de
 * planches autour du premier pour y monter, deux anneaux et deux passerelles (l'une pendue à
 * ses cordes au-dessus de la mare) qui font une boucle en l'air, un toboggan pour en sortir ;
 * au milieu, le Grand Hibou, une maison à deux visages qui dépasse la canopée et tourne la
 * tête. Le sol, les mares, les sentiers et le sous-bois : tools/hub/canopy_village.py, les
 * mêmes nombres (canopy-ground.json : des écarts depuis son milieu). Pur : px de la carte,
 * hauteurs au-dessus de la mer. Dessin : canopy-models.ts, canopy-view.ts ; le tout roulé sur
 * la vraie île : canopy.spec.ts.
 */

type Point2 = readonly [number, number];
type Point3 = readonly [number, number, number];

const [CX, CY] = ground.center;
export const CANOPY = { x: CX, y: CY } as const;
export const CANOPY_LEVEL = ground.level;
/** La hauteur des passerelles */
export const WALK_Z = CANOPY_LEVEL + ground.high;
/** Où on le trouve : au pied de la spirale */
export const CANOPY_PLACE = { x: CX - 120, y: CY + 120 } as const;
/** Un point donné depuis le milieu, sur la carte */
export const onMap = (x: number, y: number): [number, number] => [
  CX + x,
  CY + y,
];

/** Le bord des passerelles, au-delà de ce qui se roule */
export const WALK_RIM = 5;
const STEP = 9;
const TURN = Math.PI * 2;

/** La distance d'un point à une ligne, et sa hauteur là */
export function nearest(
  line: readonly (readonly number[])[],
  x: number,
  y: number
): { away: number; z: number; k: number } {
  const best = { away: Infinity, z: 0, k: 0 };
  for (let k = 1; k < line.length; k++) {
    const [ax, ay, az = 0] = line[k - 1];
    const [bx, by, bz = 0] = line[k];
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.min(
      1,
      Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))
    );
    const away = Math.hypot(x - ax - dx * t, y - ay - dy * t);
    if (away < best.away) {
      best.away = away;
      best.z = az + (bz - az) * t;
      best.k = k - 1;
    }
  }
  return best;
}

/** Une ligne douce par ces points (Catmull-Rom), un point tous les `step` px environ */
export function smooth(
  way: readonly (readonly number[])[],
  step: number
): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let k = 0; k + 1 < way.length; k++) {
    const [a, b, c, d] = [k - 1, k, k + 1, k + 2].map(
      (n) => way[Math.min(way.length - 1, Math.max(0, n))]
    );
    const cuts = Math.max(
      1,
      Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)
    );
    for (let i = 0; i < cuts; i++) {
      const t = i / cuts;
      out.push(
        [0, 1, 2].map(
          (n) =>
            0.5 *
            (2 * b[n] +
              (c[n] - a[n]) * t +
              (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t +
              (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3)
        ) as [number, number, number]
      );
    }
  }
  out.push([...way.at(-1)!] as [number, number, number]);
  return out;
}

interface Laid {
  id: string;
  half: number;
  line: [number, number, number][];
  rope?: boolean;
}

// ---- La spirale ----

export const SPIRAL = ground.spiral;
/** Sa montée et sa sortie, en douceur (px) */
const EASE = 90;
function spiralLine(): [number, number, number][] {
  const { x, y, r, turns, from, to } = SPIRAL;
  const flat: Point2[] = [];
  const straight = (a: Point2, b: Point2) => {
    const cuts = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP);
    for (let k = 0; k < cuts; k++) {
      flat.push([
        a[0] + ((b[0] - a[0]) * k) / cuts,
        a[1] + ((b[1] - a[1]) * k) / cuts,
      ]);
    }
  };
  straight(from as unknown as Point2, [x, y + r]);
  const arc = Math.round((TURN * turns * r) / STEP);
  for (let k = 0; k < arc; k++) {
    const a = Math.PI / 2 + (TURN * turns * k) / arc;
    flat.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  const top = flat.length;
  straight([x, y - r], to as unknown as Point2);
  flat.push(to as unknown as Point2);
  // (sa pente : nulle au sol, égale, nulle en haut)
  const climb = [0];
  for (let k = 1; k <= top; k++) {
    const gone = (k - 0.5) * STEP;
    climb.push(
      climb[k - 1] +
        Math.min(1, gone / EASE, ((top - k + 0.5) * STEP) / EASE) * STEP
    );
  }
  return flat.map(([px, py], k) => [
    ...onMap(px, py),
    CANOPY_LEVEL +
      0.3 +
      (ground.high - 0.3) * (climb[Math.min(k, top)] / climb[top]),
  ]);
}

const lift = (way: readonly (readonly number[])[]) =>
  way.map(([x, y, z]) => [...onMap(x, y), WALK_Z + z]);

export const RINGS = ground.rings;
const ring = (one: (typeof RINGS)[number]): [number, number, number][] => {
  const cuts = Math.round((TURN * one.r) / 8);
  // (il se referme sur lui-même : son dernier point passe le premier d'un pas)
  return Array.from({ length: cuts + 2 }, (_, k) => {
    const a = (k / cuts) * TURN;
    return [
      ...onMap(one.x + Math.cos(a) * one.r, one.y + Math.sin(a) * one.r),
      WALK_Z,
    ];
  });
};

const SAG = 3.2;
const LAID: readonly Laid[] = [
  { id: "perche-spirale", half: SPIRAL.half, line: spiralLine() },
  ...RINGS.map((one) => ({
    id: `perche-${one.id}`,
    half: one.half,
    line: ring(one),
  })),
  ...ground.walks.map((one) => {
    const line = smooth(lift(one.way), STEP);
    if (one.rope) {
      for (const [k, p] of line.entries()) {
        p[2] -= SAG * Math.sin((Math.PI * k) / (line.length - 1)) ** 2;
      }
    }
    return {
      id: `perche-${one.id}`,
      half: one.half,
      line,
      rope: "rope" in one,
    };
  }),
  {
    id: "perche-toboggan",
    half: ground.slide.half,
    line: smooth(lift(ground.slide.way), STEP),
  },
];
export const walkOf = (id: string): Laid =>
  LAID.find((one) => one.id === `perche-${id}`)!;
export const SLIDE = walkOf("toboggan");

/** Le côté `s` (1 : la gauche de sa marche) d'une ligne, à `off` px de son axe */
export function beside(
  line: Laid["line"],
  k: number,
  s: number,
  off: number
): Point2 {
  const a = line[Math.max(0, k - 1)];
  const b = line[Math.min(line.length - 1, k + 1)];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [
    line[k][0] + ((b[1] - a[1]) / long) * off * s,
    line[k][1] + ((b[0] - a[0]) / long) * -off * s,
  ];
}

/** Un point est-il sur la voie d'une autre passerelle, à la même hauteur ? */
export const onOther = (
  own: string,
  x: number,
  y: number,
  z: number,
  more: number
) =>
  LAID.some(({ id, half, line }) => {
    if (id === own) {
      return false;
    }
    const at = nearest(line, x, y);
    return at.away < half + more && Math.abs(at.z - z) < 9;
  });

const SAMPLES = [0, 0.33, 0.67, 1];
/**
 * Les garde-corps : partout, sauf où une autre passerelle s'y branche, et au ras du sol (on
 * entre et on sort par les côtés aussi)
 */
function railsOf({ id, half, line }: Laid): [number, number, number][] {
  const out: [number, number, number][] = [];
  const clear = (k: number, s: number) => {
    const p = beside(line, k, s, half + WALK_RIM);
    const q = beside(line, k + 1, s, half + WALK_RIM);
    return SAMPLES.some(
      (t) =>
        !onOther(
          id,
          p[0] + (q[0] - p[0]) * t,
          p[1] + (q[1] - p[1]) * t,
          line[k][2],
          -1
        )
    );
  };
  for (let k = 0; k + 1 < line.length; k++) {
    const low = Math.max(line[k][2], line[k + 1][2]) < CANOPY_LEVEL + 2;
    const sides = low ? 0 : (clear(k, 1) ? 1 : 0) + (clear(k, -1) ? 2 : 0);
    const run = out.at(-1);
    if (run && run[1] === k && run[2] === sides) {
      run[1] = k + 1;
    } else if (sides) {
      out.push([k, k + 1, sides]);
    }
  }
  return out;
}

/** Les portiques d'un pont de corde : au-delà du bord, si hauts (hub-decks.ts) */
const PORTAL = { out: 6, tall: 34 } as const;
/** Les étais : tous les tant de pas, assez hauts, loin des sentiers et de l'eau d'en bas */
const PIER_EVERY = 8;
const PIER_LEAST = 24;
const TRAIL_CLEAR = 26;

function piersOf({ id, half, line, rope }: Laid): number[][] {
  const pier = (k: number, off: number, top: number) => [
    line[k][0],
    line[k][1],
    top,
    ...[1, -1].flatMap((s) => [...beside(line, k, s, off), CANOPY_LEVEL]),
  ];
  if (rope) {
    return [0, line.length - 1].map((k) =>
      pier(k, half + WALK_RIM + PORTAL.out, line[k][2] + PORTAL.tall)
    );
  }
  // (la spirale et les anneaux tiennent à leur arbre : canopy-models.ts)
  if (!["perche-nord", "perche-toboggan"].includes(id)) {
    return [];
  }
  const out: number[][] = [];
  for (let k = 7; k < line.length - 3; k += PIER_EVERY) {
    const feet = [1, -1].map((s) => beside(line, k, s, half + 3));
    if (
      line[k][2] > CANOPY_LEVEL + PIER_LEAST &&
      feet.every(([x, y]) =>
        TRAILS.every((one) => nearest(one, x, y).away > TRAIL_CLEAR)
      )
    ) {
      out.push(pier(k, half + 3, line[k][2]));
    }
  }
  return out;
}
export const TRAILS: readonly Point2[][] = ground.trails.map((line) =>
  smooth(
    line.map(([x, y]) => [...onMap(x, y), 0]),
    22
  ).map(([x, y]) => [x, y] as const)
);

const DECKS: readonly IslandDeck[] = LAID.map((one) => ({
  id: one.id,
  style: one.rope ? "suspended" : "trestle",
  half: one.half,
  rim: WALK_RIM,
  line: one.line,
  rails: railsOf(one),
  piers: piersOf(one),
}));
/** Les passerelles posées par le jeu (hub-decks.ts les dessine, on les roule) */
export const canopyDecks = (): IslandDeck[] => [...DECKS];

// ---- Les arbres géants, les cabanes, le Grand Hibou ----

export interface Giant {
  x: number;
  y: number;
  r: number;
  tall: number;
  crown: number;
}
export const GIANTS: readonly Giant[] = ground.trees.map((one) => ({
  ...one,
  x: CX + one.x,
  y: CY + one.y,
}));

export interface Cabin {
  x: number;
  y: number;
  /** Son plancher ; ses murs ; le rayon de son balcon autour d'eux */
  z: number;
  r: number;
  look: number;
  /** Vers sa passerelle (carte, unitaire), ce qui les sépare (px, du balcon au bord) */
  to: Point2;
  gap: number;
  /** La hauteur de la passerelle à cet endroit */
  meet: number;
  /** Une seconde, au-dessus d'une autre */
  upper: boolean;
}
export const PORCH = 7;
export const CABIN_TALL = 17;
export const CABINS: readonly Cabin[] = ground.cabins.map((one) => {
  const { x, y } = GIANTS[one.tree];
  let best = { gap: Infinity, meet: WALK_Z, to: [0, 1] as Point2 };
  for (const { line, half } of LAID) {
    // (seulement ce qui passe à sa hauteur : la spirale a deux étages)
    for (const [px, py, z] of line) {
      const long = Math.hypot(px - x, py - y);
      const gap = long - half - WALK_RIM - one.r - PORCH;
      if (gap < best.gap && Math.abs(z - WALK_Z) < 14) {
        best = { gap, meet: z, to: [(px - x) / long, (py - y) / long] };
      }
    }
  }
  return {
    x,
    y,
    z: WALK_Z + one.z,
    r: one.r,
    look: one.look,
    ...best,
    upper: one.z > 25,
  };
});

/** Le Grand Hibou : son corps, sa tête (canopy-models.ts) */
export const OWL = {
  x: CX,
  y: CY,
  low: CANOPY_LEVEL + 122,
  neck: CANOPY_LEVEL + 196,
  top: CANOPY_LEVEL + 246,
  r: 44,
} as const;

/** Les troncs : du sol à leurs premières branches */
export function canopyCrags(): Crag[] {
  return GIANTS.map(({ x, y, r, tall }) => ({
    kind: "round" as const,
    x,
    y,
    r: r + 1,
    top: CANOPY_LEVEL + tall,
  }));
}

/** Ce qui arrête un kart qui vole : les cabanes et le hibou, entre leur bas et leur toit */
const BODIES = [
  ...CABINS.map(({ x, y, z, r }) => ({
    x,
    y,
    r: r + PORCH,
    low: z - 8,
    top: z + CABIN_TALL + 12,
  })),
  { x: OWL.x, y: OWL.y, r: OWL.r, low: OWL.low - 8, top: OWL.top },
];
export function canopyBlocks(
  racer: Pick<Racer, "x" | "y" | "h">,
  x: number,
  y: number
): boolean {
  if (Math.abs(x - CX) > 560 || Math.abs(y - CY) > 400) {
    return false;
  }
  for (const one of BODIES) {
    const away = Math.hypot(x - one.x, y - one.y);
    if (
      racer.h > one.low &&
      racer.h < one.top &&
      away < one.r + 3 &&
      away < Math.hypot(racer.x - one.x, racer.y - one.y)
    ) {
      return true;
    }
  }
  return false;
}

// ---- Le carillon ----

export interface Bell {
  x: number;
  y: number;
  /** Le plancher sous elle ; le cap de la passerelle (rad, carte) ; sa demi-largeur */
  z: number;
  way: number;
  half: number;
}
const bellOn = (id: string, share: number): Bell => {
  const { line, half } = walkOf(id);
  const k = Math.max(1, Math.round((line.length - 2) * share));
  const [a, b] = [line[k - 1], line[k + 1]];
  return {
    x: line[k][0],
    y: line[k][1],
    z: line[k][2],
    way: Math.atan2(b[1] - a[1], b[0] - a[0]),
    half,
  };
};
/** Leurs places : trois en montant, une par anneau, une par passerelle, une au toboggan */
export const BELLS: readonly Bell[] = [
  bellOn("spirale", 0.455),
  bellOn("spirale", 0.93),
  bellOn("hibou", 0.36),
  bellOn("nord", 0.5),
  bellOn("guet", 0.5),
  bellOn("corde", 0.5),
  bellOn("toboggan", 0.55),
];

// ---- Le terrier de l'écureuil (progression/nooks.ts) ----

export const HOARD = {
  x: CX + ground.nook.x,
  y: CY + ground.nook.y,
  way: ground.nook.way,
  base: CANOPY_LEVEL,
} as const;

// ---- Les lanternes ----

export interface Lamp {
  x: number;
  y: number;
  z: number;
  size: number;
  /** Au bout d'une corde (entre deux arbres), sinon sur un poteau du garde-corps */
  hung: boolean;
  tint: number;
}
export const POST_LAMP = 15;
const POST_EVERY = 8;
const POST_OUT = 2;

/** Le long des passerelles, d'un côté puis de l'autre, jamais à un branchement */
export const POSTS: readonly Lamp[] = LAID.flatMap(
  ({ id, half, line, rope }) => {
    const out: Lamp[] = [];
    let side = 1;
    for (let k = 5; !rope && k < line.length - 3; k += POST_EVERY) {
      side = -side;
      for (const s of [side, -side]) {
        const [x, y] = beside(line, k, s, half + WALK_RIM + POST_OUT);
        // (pas dans l'étage du dessus de la spirale, ni dans une cabane)
        if (
          line[k][2] > CANOPY_LEVEL + 3 &&
          !onOther(id, x, y, line[k][2], 8) &&
          CABINS.every((c) => Math.hypot(c.x - x, c.y - y) > c.r + PORCH + 3)
        ) {
          out.push({
            x,
            y,
            z: line[k][2] + POST_LAMP,
            size: 20,
            hung: false,
            tint: k,
          });
          break;
        }
      }
    }
    return out;
  }
);

/** Les cordes tendues d'un arbre à l'autre : leurs bouts, leur creux, leurs lanternes */
export interface Garland {
  a: Point3;
  b: Point3;
  dip: number;
  lamps: number;
}
const rope = (
  a: number,
  b: number,
  za: number,
  zb: number,
  lamps: number
): Garland => {
  const [p, q] = [GIANTS[a], GIANTS[b]];
  return {
    a: [p.x, p.y, CANOPY_LEVEL + za],
    b: [q.x, q.y, CANOPY_LEVEL + zb],
    dip: 9,
    lamps,
  };
};
export const GARLANDS: readonly Garland[] = [
  rope(0, 6, 112, 106, 3),
  rope(6, 14, 108, 104, 3),
  rope(14, 3, 106, 108, 3),
  rope(3, 4, 108, 112, 3),
  rope(4, 5, 112, 104, 3),
  rope(5, 9, 104, 100, 2),
  rope(9, 8, 98, 106, 4),
  rope(8, 7, 106, 102, 4),
  rope(7, 12, 102, 98, 4),
  rope(12, 0, 98, 110, 4),
  rope(0, 1, 114, 112, 4),
  rope(1, 2, 112, 106, 5),
  rope(0, 10, 100, 98, 2),
  rope(8, 13, 98, 88, 3),
  rope(4, 15, 98, 90, 4),
];
/** Un point d'une corde (0..1) */
export function onGarland({ a, b, dip }: Garland, t: number): Point3 {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t - dip * 4 * t * (1 - t),
  ];
}
export const HUNG: readonly Lamp[] = GARLANDS.flatMap((one, n) =>
  Array.from({ length: one.lamps }, (_, k) => {
    const [x, y, z] = onGarland(one, (k + 1) / (one.lamps + 1));
    return { x, y, z: z - 7, size: 34, hung: true, tint: n + k };
  })
);

/** Les emprises sans herbe (x0, y0, x1, y1) : le bas de la spirale et du toboggan */
export function canopyGrassless(): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (const { line, half } of [walkOf("spirale"), SLIDE]) {
    for (let k = 0; k + 2 < line.length; k += 2) {
      if (line[k][2] < CANOPY_LEVEL + 7 || line[k + 2][2] < CANOPY_LEVEL + 7) {
        const some = line.slice(k, k + 3);
        const m = half + 6;
        out.push([
          Math.min(...some.map((p) => p[0])) - m,
          Math.min(...some.map((p) => p[1])) - m,
          Math.max(...some.map((p) => p[0])) + m,
          Math.max(...some.map((p) => p[1])) + m,
        ]);
      }
    }
  }
  return out;
}

/** Dans le village, en bas comme en haut : son nom à l'écran */
export const inCanopy = (x: number, y: number, h: number) =>
  h < 400 && ((x - CX - 60) / 520) ** 2 + ((y - CY - 10) / 340) ** 2 < 1;
