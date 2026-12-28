import { CROSSES, FAIR_CHALLENGES, START_LANE } from "../prelude/fair-catalog";
import { STAND_ARENAS } from "../prelude/fair-stands";
import type { Crag } from "../progression/climber";
import {
  PRELUDE_COURSES,
  PRELUDE_PLACES,
} from "../prelude/prelude-courses.data";
import { ALLEY, HUT_WALLS, WAYS } from "./kermesse-ground.data";

/**
 * LA KERMESSE DE TANTE RUSTINE, dans la cuvette du prélude : ce que le jeu y pose. Le
 * terrain, les allées et les pistes viennent de tools/hub/kermesse.py
 * (kermesse-ground.data.ts, prelude-courses.data.ts). Une fête de village bricolée : du
 * bois, de la tôle, des pneus peints, des fanions. Pur : px de la carte, hauteurs en px
 * au-dessus de la mer. Les modèles : kermesse-models.ts ; la vue : kermesse-view.ts.
 */

/*
 * L'échelle : un habitant fait 7 px de haut, un kart 14 de long avec un pilote à 9. Un
 * comptoir arrive à sa taille, une toile passe au-dessus du kart. Ce qui se voit de loin
 * (l'arche, la roue, le colisée) est grand, ce qu'on touche ne l'est pas.
 */
export const FOLK = 7;

/** Le fond de la cuvette */
export const FLOOR = 16;
export const KERMESSE = { x: 11_040, y: 21_360 } as const;
const TAU = Math.PI * 2;

/** Un point de l'allée principale à `s` px de son début, `off` px à droite (au sud) */
export function onAlley(s: number, off = 0) {
  let left = s;
  for (let k = 1; k < ALLEY.length; k++) {
    const [ax, ay] = ALLEY[k - 1];
    const [bx, by] = ALLEY[k];
    const long = Math.hypot(bx - ax, by - ay);
    if (left <= long || k === ALLEY.length - 1) {
      const [ux, uy] = [(bx - ax) / long, (by - ay) / long];
      return {
        x: ax + ux * left - uy * off,
        y: ay + uy * left + ux * off,
        way: Math.atan2(uy, ux),
      };
    }
    left -= long;
  }
  return { x: ALLEY[0][0], y: ALLEY[0][1], way: 0 };
}

/** Jusqu'au bord de la voie la plus proche, allée ou piste (px, < 0 : dessus) */
export function offWays(x: number, y: number): number {
  let best = Infinity;
  for (const { half, line } of WAYS) {
    for (let k = 1; k < line.length; k++) {
      const [ax, ay] = line[k - 1];
      const [dx, dy] = [line[k][0] - ax, line[k][1] - ay];
      const t = Math.min(
        1,
        Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))
      );
      best = Math.min(
        best,
        Math.hypot(x - ax - dx * t, y - ay - dy * t) - half
      );
    }
  }
  return best;
}

// ---- L'arrivée ----

/** L'arche : deux piles de pneus de part et d'autre de l'allée, son enseigne */
export const GATE = { x: 9790, y: 21_360, half: 38, tall: 44, r: 7 } as const;

// ---- Le garage de Tante Rustine ----

/** Ouvert au sud, vers l'allée : on y entre. Demi-côtés, hauteurs du toit */
export const GARAGE = {
  x: 10_890,
  y: 21_272,
  half: 66,
  deep: 37,
  eave: 27,
  ridge: 41,
  wall: 2,
  /** Les modèles sont dessinés à cette part de leurs cotes */
  scale: 0.635,
} as const;

// ---- La Roue des Pneus ----

/** À cheval sur le chemin du tunnel : on passe entre ses pieds */
const TUNNEL_WAY = Math.atan2(21_200 - 21_340, 11_330 - 11_215);
export const WHEEL = {
  x: 11_246,
  y: 21_302,
  /** Son plan est en travers du chemin (rad, carte) */
  way: TUNNEL_WAY + Math.PI / 2,
  r: 84,
  hub: FLOOR + 124,
  cabins: 10,
  /** Un tour (s) */
  lap: 80,
  leg: { u: 66, v: 26, r: 4.5 },
} as const;
export const wheelLegs = () =>
  [-1, 1].flatMap((s) =>
    [-1, 1].map((t) => {
      const [c, n] = [Math.cos(WHEEL.way), Math.sin(WHEEL.way)];
      const [u, v] = [s * WHEEL.leg.u, t * WHEEL.leg.v];
      return { x: WHEEL.x + u * c - v * n, y: WHEEL.y + u * n + v * c };
    })
  );

// ---- La gare des montagnes russes, encore en travaux ----

export const YARD = { x: 11_208, y: 21_128 } as const;

// ---- Les stands ----

export type StallKind =
  | "gaufres"
  | "limonade"
  | "barbe"
  | "canards"
  | "boulons"
  | "glaces"
  | "ballons";
export interface Stall {
  x: number;
  y: number;
  r: number;
  kind: StallKind;
  tint: number;
}
/** La part des cotes du modèle : un stand de 9 px de rayon, sa toile à 21 px */
export const STALL_SCALE = 0.52;
export const STALLS: readonly Stall[] = (
  [
    { x: 9990, y: 21_210, r: 17, kind: "gaufres", tint: 0 },
    { x: 10_090, y: 21_236, r: 15, kind: "limonade", tint: 1 },
    { x: 10_110, y: 21_480, r: 17, kind: "canards", tint: 3 },
    { x: 10_460, y: 21_244, r: 16, kind: "barbe", tint: 4 },
    { x: 11_346, y: 21_034, r: 15, kind: "boulons", tint: 2 },
    { x: 11_590, y: 21_330, r: 17, kind: "glaces", tint: 1 },
    { x: 11_990, y: 21_352, r: 16, kind: "ballons", tint: 0 },
    { x: 9940, y: 21_440, r: 16, kind: "limonade", tint: 2 },
    { x: 10_062, y: 21_188, r: 15, kind: "glaces", tint: 4 },
    { x: 10_376, y: 21_440, r: 17, kind: "boulons", tint: 1 },
    { x: 10_612, y: 21_300, r: 16, kind: "ballons", tint: 3 },
    { x: 11_420, y: 21_326, r: 15, kind: "barbe", tint: 1 },
    { x: 11_740, y: 21_346, r: 17, kind: "gaufres", tint: 2 },
  ] as const
).map((one) => ({ ...one, r: one.r * STALL_SCALE }));

/** La Loterie des objets : son chapiteau rond, ses mâts, sa roue */
export const LOTTERY = {
  x: 10_270,
  y: 21_084,
  r: 44,
  masts: 8,
  eave: 20,
  high: 43,
} as const;
/** (aucun mât devant l'entrée, au sud) */
export const lotteryMast = (k: number) => {
  const a = ((k + 0.5) / LOTTERY.masts) * TAU;
  return {
    x: LOTTERY.x + Math.cos(a) * (LOTTERY.r - 3),
    y: LOTTERY.y + Math.sin(a) * (LOTTERY.r - 3),
  };
};

// ---- L'étang ----

export const POND = { x: 12_200, y: 21_584, r: 96, level: 13 } as const;
/** Le ponton, sur la rive nord-est ; les canards et leur ronde */
export const PONTOON = { x: 12_262, y: 21_514, way: 2.3, long: 40 } as const;
export const DUCKS = [
  { r: 30, from: 0, lap: 46 },
  { r: 36, from: 0.45, lap: 46 },
  { r: 26, from: 0.85, lap: 46 },
  { r: 52, from: 3.2, lap: -70 },
  { r: 57, from: 3.55, lap: -70 },
] as const;

// ---- Les pistes : leurs pneus, leur portique ----

export interface Tyre {
  x: number;
  y: number;
  r: number;
  /** Combien d'empilés */
  stack: number;
  tint: number;
}

const JUMP = PRELUDE_COURSES.jump!;
const { guardian: ARENA } = PRELUDE_PLACES;
/** Les arènes des stands d'objets (le Casse-boîtes et la Loterie : la même) */
export const STAND_RINGS = STAND_ARENAS.filter(({ id }) => id !== "loterie");

/** Rien ne se pose là : le saut de l'étang, les arènes, les départs */
const reserved = (x: number, y: number) => {
  const [rx] = JUMP.ramp.a;
  return (
    (Math.abs(x - rx) < 78 && y > JUMP.start.y - 40 && y < 21_830) ||
    Math.hypot(x - ARENA.x, y - ARENA.y) < ARENA.radius + 70 ||
    STAND_RINGS.some(
      (one) => Math.hypot(x - one.x, y - one.y) < one.radius + 28
    ) ||
    Math.hypot(x - POND.x, y - POND.y) < POND.r + 8
  );
};

/** Un pneu de bordure : son rayon, son épaisseur */
export const TYRE = { r: 5, tall: 3.4 } as const;

/** Des piles de pneus au bord d'une piste, dehors et dedans, par petits groupes */
function kerbs(loop: number, more: number): Tyre[] {
  const { half, line } = WAYS[loop];
  const mid = line.reduce(
    (sum, [x, y]) => [sum[0] + x / line.length, sum[1] + y / line.length],
    [0, 0]
  );
  const out: Tyre[] = [];
  let along = 0;
  let last = -Infinity;
  for (let k = 1; k < line.length; k++) {
    const [ax, ay] = line[k - 1];
    const [bx, by] = line[k];
    const long = Math.hypot(bx - ax, by - ay);
    along += long;
    // (des groupes de cinq, un vide : on entre et on sort de la piste)
    const gap = Math.floor(along / 118) % 3 === 2;
    if (gap || along - last < 15) {
      continue;
    }
    last = along;
    const [nx, ny] = [(by - ay) / long, -(bx - ax) / long];
    const away = Math.hypot(bx + nx - mid[0], by + ny - mid[1]);
    const s = away > Math.hypot(bx - mid[0], by - mid[1]) ? 1 : -1;
    const off = (half + more) * s;
    const spot = { x: bx + nx * off, y: by + ny * off };
    if (offWays(spot.x, spot.y) > more - 3 && !reserved(spot.x, spot.y)) {
      const n = out.length;
      out.push({
        ...spot,
        r: TYRE.r,
        stack: 1 + ((n * 7) % 3 ? 1 : 0),
        tint: n,
      });
    }
  }
  return out;
}
/** Le Manège des Drifts, la Course des Voisins : les deux dernières voies */
export const DRIFT_LOOP = WAYS.length - 2;
export const RACE_LOOP = WAYS.length - 1;
export const TYRES: readonly (readonly Tyre[])[] = [
  kerbs(DRIFT_LOOP, 10),
  kerbs(RACE_LOOP, 10),
];

/** Au milieu du Manège des Drifts : le grand kart de ferraille sur son socle */
export const STATUE = { x: 10_560, y: 21_745, r: 30 } as const;

/** Le portique de la Course des Voisins, en travers de sa ligne droite */
export const GANTRY = { x: 11_610, y: 21_530, half: 44, tall: 28 } as const;

/** Les gradins, au bord de la course */
export interface Stand {
  x: number;
  y: number;
  /** Vers où ils regardent (rad, carte) */
  way: number;
  half: number;
}
/** Leurs marches : la largeur d'une assise, sa hauteur, leur nombre */
export const STEP = { deep: 6.4, tall: 3.4, count: 5 } as const;
export const STAND_DEEP = (STEP.deep * STEP.count) / 2;
export const STANDS: readonly Stand[] = [
  { x: 11_610, y: 21_606, way: -Math.PI / 2, half: 62 },
];

// ---- Les dix attractions : leurs pancartes, les feux, les croix ----

/** Ce que dit chaque pancarte, sa couleur (son rang dans le carnet) */
const SIGN_TEXT: Readonly<Record<string, string>> = {
  "drift-prelude": "DRIFTS",
  "jump-prelude": "SAUT",
  "fair-start": "FEUX",
  "fair-carpet": "TAPIS",
  "fair-race": "COURSE",
  "fair-boxes": "BOITES",
  "fair-cannon": "TOMATES",
  "fair-lottery": "LOTERIE",
  "fair-treasure": "TRESOR",
  "fair-guardian": "GARDIEN",
};
export interface Sign {
  id: string;
  x: number;
  y: number;
  /** Vers le départ qu'elle annonce (rad, carte) */
  way: number;
  text: string;
}
/** À côté de chaque départ, hors des voies et des arènes, tournée vers lui */
export const SIGNS: readonly Sign[] = FAIR_CHALLENGES.map(
  ({ id, start, rotation }) => {
    const { x, y } = start!;
    // (devant à droite d'abord, puis de plus en plus loin tout autour)
    const front = Math.PI / 2 - (rotation * Math.PI) / 180;
    let best = { x: x + 40, y };
    search: for (let r = 34; r < 100; r += 6) {
      for (const turn of [0.9, -0.9, 1.4, -1.4, 0.4, -0.4, 2, -2, 2.7]) {
        const spot = {
          x: x + Math.cos(front + turn) * r,
          y: y + Math.sin(front + turn) * r,
        };
        const lane =
          Math.abs(spot.y - START_LANE.y) < 26 &&
          spot.x > START_LANE.x - 30 &&
          spot.x < START_LANE.x + START_LANE.length;
        if (
          offWays(spot.x, spot.y) > 7 &&
          !reserved(spot.x, spot.y) &&
          !lane &&
          // (ni devant l'entrée d'un stand)
          STAND_RINGS.every(
            (one) =>
              Math.abs(spot.x - one.x) > 26 || spot.y > one.y + one.radius + 90
          ) &&
          TYRES.flat().every(
            (one) => Math.hypot(spot.x - one.x, spot.y - one.y) > 16
          ) &&
          STALLS.every(
            (one) => Math.hypot(spot.x - one.x, spot.y - one.y) > one.r + 14
          )
        ) {
          best = spot;
          break search;
        }
      }
    }
    return {
      id,
      ...best,
      way: Math.atan2(y - best.y, x - best.x),
      text: SIGN_TEXT[id],
    };
  }
);

/** Les Feux de Rustine : un petit portique en travers de la piste d'essai */
export const LIGHTS = {
  x: START_LANE.x + 62,
  y: START_LANE.y,
  half: 24,
  tall: 21,
} as const;
/** Les croix rouges de la Chasse au trésor, peintes au sol */
export const RED_CROSSES = CROSSES.map(([x, y]) => ({ x, y, r: 11 }));

/** Autour des stands d'objets : des piquets et des fanions, l'entrée au sud */
const RING_POSTS = 14;
export const RING_POLES = STAND_RINGS.map(({ x, y, radius }) =>
  Array.from({ length: RING_POSTS }, (_, k) => {
    // (les deux premiers et les deux derniers encadrent l'entrée)
    const a = Math.PI / 2 + 0.34 + (k / (RING_POSTS - 1)) * (TAU - 0.68);
    // (hors du dôme, qui déborde de 26 px : rien où se coincer pendant une partie)
    const r = radius + 34;
    return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, tall: 13 };
    // (aucun piquet sur l'allée qui y mène)
  }).filter((one) => offWays(one.x, one.y) > 6)
);

// ---- Le colisée du Gardien ----

/**
 * Autour de l'arène : un mur bas, des gradins, une façade à deux étages d'arcades, plus
 * basse là où elle est en ruine. Le Gardien s'y fracasse (guardian.ts CHARGE_REACH). Deux
 * entrées : à l'ouest par le sentier, au sud par l'allée.
 */
export const COLISEUM = {
  x: ARENA.x,
  y: ARENA.y,
  inner: ARENA.radius + 12,
  outer: ARENA.radius + 42,
  bays: 40,
  podium: 8,
  steps: 4,
  step: { deep: 5, tall: 3.4 },
  storey: 21,
} as const;
/** Les travées des entrées (leur numéro ; la travée k : l'angle k / bays de tour) */
const DOORS = new Set([9, 10, 19, 20]);
export interface Bay {
  k: number;
  /** De son début à sa fin (rad, carte) */
  from: number;
  to: number;
  /** Le haut de sa façade, au-dessus du fond */
  tall: number;
}
export const isDoor = (k: number) => DOORS.has(k);
/** La façade : deux étages au nord, en ruine vers le sud-est (l'élan du saut) */
const RUIN = [2, 2, 1.7, 1, 0.8, 0.8, 1, 1.4, 2];
export const BAYS: readonly Bay[] = Array.from(
  { length: COLISEUM.bays },
  (_, k) => ({
    k,
    from: (k / COLISEUM.bays) * TAU,
    to: ((k + 1) / COLISEUM.bays) * TAU,
    tall: COLISEUM.storey * (RUIN[k] ?? 2) + (k % 3) * 0.6,
  })
).filter(({ k }) => !isDoor(k));

/** De part et d'autre de chaque entrée : une tête de golem sur une pile de pneus */
export const TOTEMS = [9, 11, 19, 21].map((k) => {
  const a = (k / COLISEUM.bays) * TAU;
  const s = k % 10 === 9 ? -1 : 1;
  const r = COLISEUM.outer + 9;
  return {
    x: ARENA.x + Math.cos(a) * r - Math.sin(a) * 6 * s,
    y: ARENA.y + Math.sin(a) * r + Math.cos(a) * 6 * s,
    way: a,
  };
});

// ---- Les guirlandes ----

/** Les poteaux de l'allée, des deux côtés en quinconce ; rien dans les branches */
export const POLES: readonly { x: number; y: number; tall: number }[] =
  Array.from({ length: 52 }, (_, k) => {
    const s = 190 + k * 44;
    return { ...onAlley(s, (k % 2 ? 1 : -1) * 38), tall: 21 + ((k * 3) % 5) };
  }).filter(
    ({ x, y }) =>
      offWays(x, y) > 5 &&
      !reserved(x, y) &&
      Math.hypot(x - WHEEL.x, y - WHEEL.y) > 100 &&
      // (la façade du garage se voit de l'allée)
      !(Math.abs(x - GARAGE.x) < 84 && y < GARAGE.y + 160) &&
      STALLS.every((one) => Math.hypot(x - one.x, y - one.y) > one.r + 12)
  );

export interface Rope {
  a: readonly [number, number, number];
  b: readonly [number, number, number];
  sag: number;
  /** Un fanion, une ampoule : tous les tant de px */
  every: number;
  /** La taille des fanions */
  size: number;
}
export function onRope({ a, b, sag }: Rope, t: number) {
  const at = (k: number) => a[k] + (b[k] - a[k]) * t;
  return [at(0), at(1), at(2) - sag * 4 * t * (1 - t)] as const;
}
/** D'un poteau au suivant, s'ils sont voisins */
const alleyRopes: readonly Rope[] = POLES.flatMap((p, k) => {
  const q = POLES[k + 1];
  return q && Math.hypot(q.x - p.x, q.y - p.y) < 130
    ? [
        {
          a: [p.x, p.y, FLOOR + p.tall] as const,
          b: [q.x, q.y, FLOOR + q.tall] as const,
          sag: 5,
          every: 8,
          size: 3.2,
        },
      ]
    : [];
});

export const ROPES: readonly Rope[] = [
  ...alleyRopes,
  ...RING_POLES.flatMap((ring) =>
    ring.slice(1).map((q, k): Rope => ({
      a: [ring[k].x, ring[k].y, FLOOR + ring[k].tall],
      b: [q.x, q.y, FLOOR + q.tall],
      sag: 3,
      every: 11,
      size: 3,
    }))
  ),
];

/** Les deux grandes, d'un bord à l'autre de la cuvette */
export const GREAT_ROPES: readonly Rope[] = [
  [HUT_WALLS[4], HUT_WALLS[9]],
  [HUT_WALLS[2], HUT_WALLS[7]],
].map(([p, q]) => ({
  a: [p.x - p.nx * 14, p.y - p.ny * 14, p.top - 34],
  b: [q.x - q.nx * 14, q.y - q.ny * 14, q.top - 34],
  sag: 62,
  every: 24,
  size: 11,
}));

// ---- Les cabanes des falaises ----

export interface Hut {
  /** Le milieu de sa terrasse, son plancher */
  x: number;
  y: number;
  z: number;
  /** Vers la cuvette (rad, carte) */
  way: number;
  tint: number;
  size: number;
  /** Une échelle jusqu'à la terrasse voisine, le linge qui sèche */
  linen: boolean;
}
/** La part des cotes du modèle : une porte de 9 px */
export const HUT_SCALE = 0.62;
/** La paroi recule de tant par px de haut */
const LEAN = 24 / 216;
export const HUTS: readonly Hut[] = HUT_WALLS.flatMap((wall, k) => {
  const at = (n: number, side: number, z: number): Hut => {
    const back = LEAN * (z - FLOOR) - 7;
    return {
      x: wall.x - wall.nx * back - wall.ny * side,
      y: wall.y - wall.ny * back + wall.nx * side,
      z,
      way: Math.atan2(wall.ny, wall.nx),
      tint: k * 2 + n,
      size: 1 + (((k + n) * 5) % 3) * 0.1,
      linen: (k + n) % 3 === 0,
    };
  };
  // (deux ou trois étages, en quinconce : les voisins du dessous et du dessus)
  const low = 62 + ((k * 37) % 40);
  const row = [at(0, -14, low), at(1, 20, low + 38)];
  return k % 3 === 1 ? [...row, at(2, -20, low + 74)] : row;
});

// ---- Ce qui arrête le kart ----

function block(
  x: number,
  y: number,
  half: number,
  deep: number,
  way: number,
  top: number
): Crag {
  const [c, s] = [Math.cos(way), Math.sin(way)];
  return {
    kind: "mass",
    points: [
      [-half, -deep],
      [half, -deep],
      [half, deep],
      [-half, deep],
    ].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c] as const),
    top,
  };
}

/** Les murs, les stands, les gradins : la caméra les évite aussi (progression/climber.ts) */
export function kermesseCrags(): Crag[] {
  const { x, y, half, deep, wall } = GARAGE;
  const top = FLOOR + GARAGE.eave;
  return [
    // Le garage : le fond, les deux côtés, l'établi
    block(x, y - deep, half, wall, 0, top),
    block(x - half, y, wall, deep, 0, top),
    block(x + half, y, wall, deep, 0, top),
    block(x - 37, y - deep + 8, 22, 5, 0, FLOOR + 5),
    ...STALLS.map((one): Crag => ({
      kind: "round",
      x: one.x,
      y: one.y,
      r: one.r * 0.72,
      top: FLOOR + 14,
    })),
    ...STANDS.map((one) =>
      block(
        one.x,
        one.y,
        STAND_DEEP,
        one.half,
        one.way,
        FLOOR + STEP.tall * STEP.count
      )
    ),
    block(YARD.x, YARD.y, 17, 7, 0.12, FLOOR + 6),
    { kind: "round", x: STATUE.x, y: STATUE.y, r: STATUE.r, top: FLOOR + 8 },
    // Le colisée, travée par travée : ses premiers gradins, bas (la caméra passe
    // au-dessus), puis le reste
    ...BAYS.flatMap(({ from, to, tall }): Crag[] =>
      (
        [
          [COLISEUM.inner, COLISEUM.inner + 14, 15],
          [COLISEUM.inner + 14, COLISEUM.outer, tall],
        ] as const
      ).map(([near, far, top]) => ({
        kind: "mass",
        points: (
          [
            [from, near],
            [to, near],
            [to, far],
            [from, far],
          ] as const
        ).map(([a, r]) => [
          COLISEUM.x + Math.cos(a) * r,
          COLISEUM.y + Math.sin(a) * r,
        ]),
        top: FLOOR + top,
      }))
    ),
  ];
}

interface Post {
  x: number;
  y: number;
  r: number;
  top: number;
}
const posts: readonly Post[] = [
  ...[-1, 1].map((s) => ({
    x: GATE.x,
    y: GATE.y + s * GATE.half,
    r: GATE.r + 2,
    top: GATE.tall,
  })),
  ...[-1, 1].map((s) => ({
    x: GANTRY.x,
    y: GANTRY.y + s * GANTRY.half,
    r: 4,
    top: GANTRY.tall,
  })),
  ...wheelLegs().map((leg) => ({ ...leg, r: WHEEL.leg.r + 1, top: 40 })),
  ...Array.from({ length: LOTTERY.masts }, (_, k) => ({
    ...lotteryMast(k),
    r: 2,
    top: LOTTERY.eave,
  })),
  { x: LOTTERY.x, y: LOTTERY.y - 12, r: 12, top: 24 },
  ...[-0.47, 0.47].map((s) => ({
    x: GARAGE.x + s * 2 * GARAGE.half,
    y: GARAGE.y + GARAGE.deep,
    r: 2.5,
    top: GARAGE.eave,
  })),
  ...[...POLES, ...RING_POLES.flat()].map(({ x, y, tall }) => ({
    x,
    y,
    r: 1.2,
    top: tall,
  })),
  ...SIGNS.map(({ x, y }) => ({ x, y, r: 1.6, top: 12 })),
  ...[-1, 1].map((s) => ({
    x: LIGHTS.x,
    y: LIGHTS.y + s * LIGHTS.half,
    r: 2,
    top: LIGHTS.tall,
  })),
  ...TYRES.flat().map(({ x, y, r, stack }) => ({
    x,
    y,
    r,
    top: TYRE.tall * stack,
  })),
  ...TOTEMS.map(({ x, y }) => ({ x, y, r: 6, top: 28 })),
];

/** Les poteaux et les pneus, rangés par cases : peu à regarder à chaque pas */
const SQUARE = 64;
const squares = new Map<number, Post[]>();
const squareOf = (x: number, y: number) =>
  Math.floor(y / SQUARE) * 4096 + Math.floor(x / SQUARE);
const SKIN = 5;
for (const one of posts) {
  const reach = one.r + SKIN;
  const keys = new Set(
    [-1, 1].flatMap((u) =>
      [-1, 1].map((v) => squareOf(one.x + u * reach, one.y + v * reach))
    )
  );
  for (const key of keys) {
    squares.set(key, [...(squares.get(key) ?? []), one]);
  }
}
export const POSTS = posts;

export function kermesseSolid(x: number, y: number, h: number): boolean {
  const near = squares.get(squareOf(x, y));
  if (!near) {
    return false;
  }
  for (const one of near) {
    if (
      h < FLOOR + one.top &&
      Math.hypot(x - one.x, y - one.y) < one.r + SKIN
    ) {
      return true;
    }
  }
  return false;
}

/** Le kart y entrerait (déjà dedans, il en sort) */
export const kermesseBlocks = (
  racer: { x: number; y: number; h: number },
  x: number,
  y: number
) => kermesseSolid(x, y, racer.h) && !kermesseSolid(racer.x, racer.y, racer.h);

/** L'herbe ne perce ni les planchers ni les socles (x0, y0, x1, y1) */
const patch = (
  x: number,
  y: number,
  u: number,
  v = u
): [number, number, number, number] => [x - u, y - v, x + u, y + v];
export const KERMESSE_GRASSLESS: [number, number, number, number][] = [
  patch(GARAGE.x, GARAGE.y + 6, GARAGE.half + 4, GARAGE.deep + 8),
  patch(LOTTERY.x, LOTTERY.y, LOTTERY.r - 8),
  patch(STATUE.x, STATUE.y, STATUE.r),
  // (le sable du colisée : des bandes d'un bord à l'autre)
  ...Array.from({ length: 17 }, (_, k): [number, number, number, number] => {
    const off = (k - 8) * 32;
    const half = Math.sqrt(Math.max(0, 280 ** 2 - off * off));
    return patch(COLISEUM.x, COLISEUM.y + off, half, 17);
  }),
  // (celui des stands d'objets, de même)
  ...STAND_RINGS.flatMap(({ x, y, radius }) =>
    Array.from({ length: 11 }, (_, k): [number, number, number, number] => {
      const off = (k - 5) * 31;
      const half = Math.sqrt(Math.max(0, (radius + 22) ** 2 - off * off));
      return patch(x, y + off, half, 17);
    })
  ),
  patch(YARD.x, YARD.y, 34, 14),
  // (le damier des Feux de Rustine)
  patch(START_LANE.x + 59.5, START_LANE.y, 6, 23),
  ...STALLS.map(({ x, y, r }) => patch(x, y, r)),
  ...STANDS.map(({ x, y, half }) => patch(x, y, half * 0.7)),
];

/** À la kermesse : son nom à l'écran (pas sur les hauteurs, ni dans le tunnel) */
export const inKermesse = (x: number, y: number, h: number) =>
  Math.hypot((x - KERMESSE.x) / 1500, (y - KERMESSE.y) / 790) < 1 &&
  h > 0 &&
  h < 190;

/** Où poser le kart d'essai (hubDebug.lieu("kermesse", …)) */
export const KERMESSE_SPOTS = {
  arrivee: { ...PRELUDE_PLACES.spawn, h: FLOOR, way: 90 },
  garage: { x: GARAGE.x, y: GARAGE.y + 88, h: FLOOR, way: 180 },
  roue: { x: 11_130, y: 21_436, h: FLOOR, way: 140 },
  loterie: { x: LOTTERY.x, y: LOTTERY.y + 130, h: FLOOR, way: 180 },
  etang: { x: JUMP.start.x, y: JUMP.start.y, h: FLOOR, way: 0 },
  drifts: { x: 10_560, y: 21_480, h: FLOOR, way: 90 },
  voisins: { x: 11_480, y: 21_530, h: FLOOR, way: 90 },
  gardien: { x: ARENA.x - 370, y: ARENA.y, h: FLOOR, way: 90 },
  arene: { x: ARENA.x - 40, y: ARENA.y + 190, h: FLOOR, way: 180 },
  tunnel: { x: 11_560, y: 20_800, h: FLOOR, way: 180 },
} as const;
