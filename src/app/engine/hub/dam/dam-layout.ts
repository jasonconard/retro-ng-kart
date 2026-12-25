import type { Racer } from "../../models/racer";
import { beside, nearest, smooth } from "../canopy/canopy-layout";
import type { IslandDeck } from "../hub-platforms";
import type { WildSpot } from "../oldtree/wild-places";
import ground from "./dam-ground.json";

/**
 * LE GRAND BARRAGE des castors, dans la forêt de l'ouest : un barrage de rondins en arc, dont
 * la crête se roule d'un bout à l'autre ; en amont un étang où l'on patauge et une hutte
 * géante, une salle à deux entrées ; en aval la Grande Glissade, une gouttière de bois qui
 * part de la crête, tourne, et finit par un saut au-dessus du ruisseau, dans la clairière. Le
 * sol, l'eau, les sentiers et la forêt autour : tools/hub/beaver_dam.py, les mêmes nombres
 * (dam-ground.json : des écarts depuis son milieu, x vers l'est, y vers le sud). Pur : px de
 * la carte, hauteurs au-dessus de la mer. Dessin : dam-models.ts, dam-view.ts ; le tout roulé
 * sur la vraie île : dam.spec.ts.
 */

type Point3 = [number, number, number];

const [CX, CY] = ground.center;
export const DAM = { x: CX, y: CY } as const;
/** Le sol en aval, la berge en amont, le pied de la rampe de l'est, le dessus de la crête */
export const LOW = ground.low;
export const HIGH = ground.high;
export const FOOT = ground.foot;
export const TOP = ground.crest.top;
export const POND_TOP = HIGH - ground.pond.deep;
export const GROUND = ground;
export const onMap = (x: number, y: number): [number, number] => [
  CX + x,
  CY + y,
];
/** Où on le trouve : au pied de la rampe de l'ouest, où arrive le sentier */
export const DAM_PLACE = { x: CX - 440, y: CY + 170 } as const;

const STEP = 9;
export const DAM_RIM = 5;
/** La montée des rampes, en douceur à ses deux bouts (px) */
const EASE = 70;

/** La hauteur gagnée à `gone` px du pied d'une rampe (0..1) */
function climbed(gone: number): number {
  const long = ground.crest.ramp;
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

function crestLine(): Point3[] {
  const flat = smooth(
    ground.crest.way.map(([x, y]) => [...onMap(x, y), 0]),
    STEP
  );
  const gone = [0];
  for (let k = 1; k < flat.length; k++) {
    gone.push(
      gone[k - 1] +
        Math.hypot(flat[k][0] - flat[k - 1][0], flat[k][1] - flat[k - 1][1])
    );
  }
  const whole = gone.at(-1)!;
  return flat.map(([x, y], k) => {
    const west = gone[k] < whole / 2;
    const low = (west ? LOW : FOOT) + 1;
    return [
      x,
      y,
      low + (TOP - low) * climbed(west ? gone[k] : whole - gone[k]),
    ];
  });
}

export interface DamWay {
  id: string;
  half: number;
  line: Point3[];
}
export const CREST: DamWay = {
  id: "barrage-crete",
  half: ground.crest.half,
  line: crestLine(),
};
export const FLUME: DamWay = {
  id: "barrage-gouttiere",
  half: ground.flume.half,
  line: smooth(
    ground.flume.way.map(([x, y, z]) => [...onMap(x, y), z]),
    STEP
  ),
};
export const DAM_WAYS = [CREST, FLUME] as const;

/** Le bout de la gouttière (px, carte), et où l'on vise */
export const LIP = FLUME.line.at(-1)!;
export const TARGET = {
  x: CX + ground.target.x,
  y: CY + ground.target.y,
  r: ground.target.r,
  z: ground.clearing.level,
} as const;

export const TRAILS = ground.trails.map((line) =>
  smooth(
    line.map(([x, y]) => [...onMap(x, y), 0]),
    22
  ).map(([x, y]) => [x, y] as const)
);

/** Sur la voie de l'autre, à la même hauteur ? */
const onOther = (own: string, x: number, y: number, z: number, more: number) =>
  DAM_WAYS.some(({ id, half, line }) => {
    const at = id === own ? null : nearest(line, x, y);
    return !!at && at.away < half + more && Math.abs(at.z - z) < 9;
  });
/** Le côté `s` du pas `k` est-il ouvert (l'autre voie s'y branche) ? */
export function opens({ id, half, line }: DamWay, k: number, s: number) {
  const [p, q] = [k, k + 1].map((n) => beside(line, n, s, half + DAM_RIM));
  return [0, 0.33, 0.67, 1].every((t) =>
    onOther(
      id,
      p[0] + (q[0] - p[0]) * t,
      p[1] + (q[1] - p[1]) * t,
      line[k][2],
      -1
    )
  );
}
/** Au ras du sol, aux pieds de la crête : on entre et on sort aussi par les côtés */
const grounded = (way: DamWay, k: number) =>
  way === CREST &&
  Math.max(way.line[k][2], way.line[k + 1][2]) <
    (k < way.line.length / 2 ? LOW : FOOT) + 2;

function railsOf(way: DamWay): [number, number, number][] {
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

/** Les chevalets de la gouttière : loin des sentiers, sous ce qui est assez haut */
function piersOf({ line, half }: DamWay): number[][] {
  const out: number[][] = [];
  for (let k = 12; k < line.length - 2; k += 7) {
    const feet = [1, -1].map((s) => beside(line, k, s, half + 3));
    const base = k > line.length / 2 ? ground.clearing.level : LOW;
    if (
      line[k][2] > base + 13 &&
      feet.every(
        ([x, y]) =>
          TRAILS.every((one) => nearest(one, x, y).away > 28) &&
          !damSolid(x, y, LOW)
      )
    ) {
      out.push([
        line[k][0],
        line[k][1],
        line[k][2],
        ...feet.flatMap(([x, y]) => [x, y, base]),
      ]);
    }
  }
  return out;
}

// ---- Ce qui arrête : le corps du barrage, la hutte, les bêtes, le grand arbre ----

/** Le corps du barrage : au ras de ses garde-corps en haut, plus large vers le bas */
export const BODY = { out: 4, lean: 0.3 } as const;
/** Pas de corps sous une rampe plus basse que ça */
export const BODY_LEAST = 7;
export const bodyHalf = (under: number) =>
  CREST.half + DAM_RIM + BODY.out + under * BODY.lean;

const HUT_AT = onMap(ground.hut.x, ground.hut.y);
/** L'axe de ses deux portes (carte, unitaire) : du nord-ouest vers le milieu de l'étang */
const [AX, AY] = [ground.pond.x - ground.hut.x, ground.pond.y - ground.hut.y];
const AXIS = Math.hypot(AX, AY);
export const HUT = {
  ...ground.hut,
  x: HUT_AT[0],
  y: HUT_AT[1],
  ux: AX / AXIS,
  uy: AY / AXIS,
} as const;
/** Le rayon du dôme à `up` px du sol ; celui de sa salle */
export const domeAt = (up: number) =>
  HUT.r * Math.sqrt(Math.max(0, 1 - (Math.max(0, up) / HUT.tall) ** 1.7));
export const roomAt = (up: number) =>
  HUT.room * Math.sqrt(Math.max(0, 1 - (Math.max(0, up) / HUT.roof) ** 2.4));

/** Un point dans le repère de la hutte : le long de ses portes, en travers */
export function hutFrame(x: number, y: number) {
  const [dx, dy] = [x - HUT.x, y - HUT.y];
  return { u: dx * HUT.ux + dy * HUT.uy, v: dy * HUT.ux - dx * HUT.uy };
}
/** La place du kart contre un mur (px) */
const SKIN = 3;
function hutSolid(x: number, y: number, h: number): boolean {
  const up = h - HIGH;
  const { u, v } = hutFrame(x, y);
  const r = Math.hypot(u, v);
  if (up >= HUT.tall || r >= domeAt(up) + SKIN) {
    return false;
  }
  if (r < roomAt(up + 8) - SKIN) {
    return false;
  }
  return Math.abs(v) > HUT.door - SKIN || up > HUT.lintel - 8;
}

export interface Round {
  x: number;
  y: number;
  r: number;
  top: number;
}
const { sleeper, slapper, gnawer } = ground.beavers;
const round = (
  one: { x: number; y: number; r: number },
  top: number
): Round => ({ x: CX + one.x, y: CY + one.y, r: one.r, top });
export const SLEEPER = round(sleeper, HIGH + 34);
export const SLAPPER = round(slapper, HIGH + 34);
export const GNAWER = round(gnawer, LOW + 62);
export const TREE = round(ground.tree, LOW + 170);
/** Dans la hutte : le lit de paille et la table, de part et d'autre du passage */
const inHut = (u: number, v: number, r: number, top: number): Round => ({
  x: HUT.x + HUT.ux * u - HUT.uy * v,
  y: HUT.y + HUT.uy * u + HUT.ux * v,
  r,
  top: HIGH + top,
});
export const BED = inHut(4, 43, 12, 8);
export const TABLE = inHut(-6, -43, 9, 9);
/** L'atelier du chef de chantier : son plan bleu sur un billot, son chevalet et sa bille */
const { chief } = ground.beavers;
export const PLAN = round(
  { x: chief.x + 24, y: chief.y + 12, r: 4.4 },
  LOW + 5
);
export const TRESTLE = [-9, 0, 9].map((d) =>
  round({ x: chief.x - 34 + d, y: chief.y + 20, r: 4.5 }, LOW + 10)
);
/** La tête de celui de l'eau dépasse de son rond : il regarde la hutte (dam-models.ts SLAP) */
const nose = Math.atan2(HUT.y - SLAPPER.y, HUT.x + 200 - SLAPPER.x);
const SLAPPER_HEAD: Round = {
  x: SLAPPER.x + Math.cos(nose) * 28,
  y: SLAPPER.y + Math.sin(nose) * 28,
  r: 9,
  top: HIGH + 24,
};
const ROUNDS = [
  SLAPPER_HEAD,
  SLEEPER,
  SLAPPER,
  GNAWER,
  TREE,
  BED,
  TABLE,
  PLAN,
  ...TRESTLE,
];

/** Quelque chose de plein, à cette hauteur ? */
export function damSolid(x: number, y: number, h: number): boolean {
  if (Math.abs(x - CX) > 560 || Math.abs(y - CY) > 470 || h > 300) {
    return false;
  }
  for (const one of ROUNDS) {
    if (h < one.top && Math.hypot(x - one.x, y - one.y) < one.r + SKIN) {
      return true;
    }
  }
  if (Math.hypot(x - HUT.x, y - HUT.y) < HUT.r + SKIN) {
    return hutSolid(x, y, h);
  }
  const { away, z } = nearest(CREST.line, x, y);
  // (sur le tablier, ou juste sous lui en y montant : ses garde-corps suffisent)
  return (
    z - h > BODY_LEAST - 1 &&
    away < bodyHalf(z - h) + SKIN &&
    z > LOW + BODY_LEAST
  );
}

/** Le kart y entrerait (déjà dedans, il en sort) */
export const damBlocks = (
  racer: Pick<Racer, "x" | "y" | "h">,
  x: number,
  y: number
) => damSolid(x, y, racer.h) && !damSolid(racer.x, racer.y, racer.h);

/** La caméra ramenée devant un mur : la part du chemin (0..1) du kart à elle */
export function damClear(
  kart: { x: number; y: number; h: number },
  x: number,
  y: number
): number {
  if (Math.abs(kart.x - CX) > 700 || Math.abs(kart.y - CY) > 600) {
    return 1;
  }
  const steps = Math.max(1, Math.ceil(Math.hypot(x - kart.x, y - kart.y) / 2));
  for (let k = 1; k <= steps; k++) {
    const t = k / steps;
    if (
      damSolid(
        kart.x + (x - kart.x) * t,
        kart.y + (y - kart.y) * t,
        kart.h + 14 * t
      )
    ) {
      return Math.max(0.12, (k - 2.5) / steps);
    }
  }
  return 1;
}

const DECKS: readonly IslandDeck[] = DAM_WAYS.map((one) => ({
  id: one.id,
  style: "trestle",
  half: one.half,
  rim: DAM_RIM,
  line: one.line,
  rails: railsOf(one),
  piers: one === FLUME ? piersOf(one) : [],
  // (le bout de la gouttière : un saut)
  ...(one === FLUME ? { lip: "end" as const } : {}),
}));
/** Les tabliers posés par le jeu (hub-decks.ts les dessine, on les roule) */
export const damDecks = (): IslandDeck[] => [...DECKS];

/** Le terrier de la berge (progression/nooks.ts) */
export const LARDER = {
  x: CX + ground.nook.x,
  y: CY + ground.nook.y,
  way: ground.nook.way,
  base: HIGH,
} as const;

// ---- Les lanternes ----

export interface DamLamp {
  x: number;
  y: number;
  z: number;
}
export const LAMP_UP = 19;
/** Le long de la crête et de la gouttière, d'un bord puis de l'autre */
export const LAMPS: readonly DamLamp[] = DAM_WAYS.flatMap((way) => {
  const out: DamLamp[] = [];
  let side = 1;
  for (let k = 7; k < way.line.length - 3; k += 9) {
    side = -side;
    for (const s of [side, -side]) {
      const [x, y] = beside(way.line, k, s, way.half + DAM_RIM + 2);
      if (!grounded(way, k) && !onOther(way.id, x, y, way.line[k][2], 9)) {
        out.push({ x, y, z: way.line[k][2] + LAMP_UP });
        break;
      }
    }
  }
  return out;
});

/** Les emprises sans herbe (x0, y0, x1, y1) : les pieds de la crête, la hutte, la cible */
export function damGrassless(): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (const { line, half } of DAM_WAYS) {
    for (let k = 0; k + 2 < line.length; k += 2) {
      const some = line.slice(k, k + 3);
      if (some.some((p) => p[2] < LOW + 18)) {
        const m = half + 8;
        const [xs, ys] = [0, 1].map((n) => some.map((p) => p[n]));
        out.push([
          Math.min(...xs) - m,
          Math.min(...ys) - m,
          Math.max(...xs) + m,
          Math.max(...ys) + m,
        ]);
      }
    }
  }
  for (const [{ x, y }, r] of [
    [HUT, 78],
    [TARGET, 40],
  ] as const) {
    out.push([x - r, y - r, x + r, y + r]);
  }
  return out;
}

/** Autour du barrage : son nom à l'écran */
export const inDam = (x: number, y: number, h: number) =>
  h < 400 && ((x - CX) / 560) ** 2 + ((y - CY - 60) / 540) ** 2 < 1;

/** Où poser le kart d'essai (hubDebug.lieu("barrage", …)) */
export const DAM_SPOTS: Record<string, WildSpot> = {
  entree: { x: CX - 510, y: CY + 160, h: LOW, way: 110 },
  glissade: { x: CX, y: CY - 10, h: TOP, way: 80 },
  hutte: { x: CX - 392, y: CY - 330, h: LOW, way: 150 },
};
