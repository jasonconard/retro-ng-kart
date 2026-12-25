import type { IslandStrip } from "../hub-platforms";
import type { ClimbWall, Crag } from "../progression/climber";

/**
 * IXCALUNE, LA CITÉ PERDUE de la jungle du centre-est : une pyramide à degrés mangée par les
 * lianes, que l'on monte en kart par cinq rampes, une par face, jusqu'au temple ; de là-haut,
 * le grand saut vers le Disque du Soleil et son coffre. tools/hub/ixcalune.py aplanit la
 * place, creuse le puits sacré et trace les chemins (les mêmes nombres : X, Y, GROUND, DISC,
 * WELL) ; ici, ce que le jeu y pose. Pur : px de la carte, hauteurs en px au-dessus de la
 * mer. La vue : ixcalune-view.ts ; le tout roulé sur la vraie île : ixcalune.spec.ts.
 *
 * Repère de la cité : (u, v, z) depuis le milieu de la pyramide, u vers l'est, v vers le
 * sud, z au-dessus de la place.
 */
export const IXCALUNE = { x: 19_950, y: 10_560, z: 79 } as const;
/** Où on le trouve : au bout de l'allée, devant la première rampe */
export const IXCALUNE_PLACE = { x: 19_720, y: 10_220 } as const;

type Spot = readonly [number, number];
type Point3 = readonly [number, number, number];

const { x: X, y: Y, z: G } = IXCALUNE;
const onMap = ([u, v, z]: Point3): [number, number, number] => [
  X + u,
  Y + v,
  G + z,
];

/** L'allée pavée, la boucle, le sentier de l'est (tools/hub/ixcalune.py : les mêmes) */
export const AVENUE: readonly Spot[] = [
  [19_905, 9480],
  [19_885, 9560],
  [19_840, 9680],
  [19_770, 9800],
  [19_700, 9920],
  [19_655, 10_020],
  [19_636, 10_110],
  [19_648, 10_172],
  [19_690, 10_204],
  [19_722, 10_207],
];
export const LOOP: readonly Spot[] = [
  [19_660, 10_010],
  [19_570, 10_110],
  [19_505, 10_240],
  [19_482, 10_420],
  [19_480, 10_640],
  [19_492, 10_840],
  [19_545, 10_975],
  [19_660, 11_045],
  [19_830, 11_068],
  [20_050, 11_062],
  [20_250, 11_036],
  [20_385, 10_950],
  [20_440, 10_800],
  [20_450, 10_620],
  [20_445, 10_440],
  [20_415, 10_290],
  [20_335, 10_185],
  [20_200, 10_136],
  [20_000, 10_112],
  [19_830, 10_080],
  [19_730, 10_020],
  [19_684, 9950],
];
export const EAST: readonly Spot[] = [
  [20_450, 10_590],
  [20_545, 10_510],
  [20_720, 10_440],
  [20_920, 10_400],
  [21_150, 10_370],
  [21_400, 10_330],
  [21_650, 10_270],
  [21_900, 10_200],
  [22_120, 10_140],
  [22_340, 10_070],
  [22_480, 10_030],
  [22_567, 10_013],
];

// ---- La pyramide ----

/** Par degré : la moitié de son côté, son dessus */
export const TIERS: readonly Spot[] = [
  [326, 62],
  [272, 120],
  [218, 174],
  [164, 222],
  [110, 260],
];
/** La moitié d'une rampe : elle prend toute la terrasse */
export const LANE = 27;
const [TOP_HALF, SUMMIT_Z] = TIERS[4];
export const SUMMIT = SUMMIT_Z;

/** Le milieu de la terrasse qui longe chaque degré */
const ring = (k: number) => TIERS[k][0] + LANE;

export interface Ramp {
  /** Son pied, son sommet : une droite ; puis le palier de l'angle */
  a: Point3;
  b: Point3;
  corner: Point3;
}

/** Une rampe par face, dans le sens des aiguilles d'une montre : nord, est, sud, ouest, nord */
export const RAMPS: readonly Ramp[] = (
  [
    [1, 0, -230],
    [0, 1, -230],
    [-1, 0, -200],
    [0, -1, -150],
    [1, 0, -100],
  ] as const
).map(([du, dv, start], k) => {
  const out = ring(k);
  const at = (s: number, z: number): Point3 => [
    dv * out + du * s,
    -du * out + dv * s,
    z,
  ];
  const next = k < 4 ? ring(k + 1) : TOP_HALF - LANE;
  return {
    a: at(start, k ? TIERS[k - 1][1] : 0),
    b: at(next - LANE, TIERS[k][1]),
    corner: at(next, TIERS[k][1]),
  };
});

/** Le tremplin du sommet : dans l'axe de l'arrivée, vers le sud, plein gaz */
export const LEAP = {
  u: TOP_HALF - LANE,
  from: -8,
  to: TOP_HALF + 6,
  rise: 27,
  half: 19,
  boost: 1.08,
  launch: 1.2,
} as const;

export const leapStrip = (): IslandStrip => ({
  a: onMap([LEAP.u, LEAP.from, SUMMIT + 0.4]),
  b: onMap([LEAP.u, LEAP.to, SUMMIT + LEAP.rise]),
  half: LEAP.half,
  boost: [LEAP.boost, 5000],
  launch: LEAP.launch,
});

/** Le temple, à l'ouest du tremplin : son socle, son corps (demi-côtés, dessus) ; sa crête */
export const TEMPLE = {
  u: -28,
  v: 34,
  base: [70, 50, 9],
  body: [56, 34, 42],
  crest: { half: 46, deep: 5, top: 92 },
} as const;

/** Les braseros : leur place, leur taille */
export const BRAZIERS: readonly {
  u: number;
  v: number;
  z: number;
  size: number;
}[] = [
  { u: -86, v: -86, z: SUMMIT, size: 1.5 },
  { u: 40, v: -96, z: SUMMIT, size: 0.9 },
  // (au pied de la première rampe, puis aux angles des terrasses)
  { u: -262, v: -314, z: 0, size: 1.2 },
  { u: -262, v: -394, z: 0, size: 1.2 },
  { u: -306, v: 306, z: 62, size: 1 },
  { u: 308, v: 308, z: 62, size: 1 },
  { u: -252, v: -252, z: 120, size: 1 },
  { u: 200, v: -200, z: 174, size: 1 },
];
export const BRAZIER_R = 6;

// ---- Les murets ----

/** Un muret au bord du vide (carte) : il arrête le kart, sans gêner la caméra */
export interface Rail {
  a: Point3;
  b: Point3;
}
/** La moitié de sa largeur, son haut */
export const RAIL_HALF = 3;
export const RAIL_TALL = 7;

/** Tout le long de la montée, une brèche au milieu de chaque face : on y saute d'une terrasse */
export const RAILS: readonly Rail[] = (() => {
  const out: Rail[] = [];
  const put = (a: Point3, b: Point3) => out.push({ a: onMap(a), b: onMap(b) });
  const edge = LANE - RAIL_HALF;
  for (const [k, { a, b, corner }] of RAMPS.entries()) {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [du, dv] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    // (le vide est à gauche de qui monte)
    const by = (p: Point3, along: number): Point3 => [
      p[0] + dv * edge + du * along,
      p[1] - du * edge + dv * along,
      p[2],
    ];
    const [p, q] = [by(a, 0), by(b, 0)];
    const mix = (t: number): Point3 => [
      p[0] + (q[0] - p[0]) * t,
      p[1] + (q[1] - p[1]) * t,
      p[2] + (q[2] - p[2]) * t,
    ];
    if (k > 0) {
      // (le plat, de l'angle au pied de la rampe)
      put(by(RAMPS[k - 1].corner, -edge), p);
    }
    put(mix(k ? 0 : 0.3), mix(0.5));
    put(mix(0.68), q);
    put(q, by(corner, edge));
  }
  // (au sommet : l'angle du nord-est, puis le bord est jusqu'au tremplin)
  const e = TOP_HALF - RAIL_HALF;
  put([e, -e - 2 * LANE, SUMMIT], [e, 6, SUMMIT]);
  return out;
})();

function onRail({ a, b }: Rail, x: number, y: number, h: number): boolean {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.min(
    1,
    Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))
  );
  const z = a[2] + (b[2] - a[2]) * t;
  return (
    h > z - 8 &&
    h < z + RAIL_TALL &&
    Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) < RAIL_HALF
  );
}

/** Un muret arrête en (x, y) un kart haut de `h` venu de `from` (déjà dedans, il en sort) */
export function ixcaluneRail(
  from: { x: number; y: number },
  h: number,
  x: number,
  y: number
): boolean {
  if (Math.abs(x - X) > 400 || Math.abs(y - Y) > 400) {
    return false;
  }
  for (const rail of RAILS) {
    if (onRail(rail, x, y, h) && !onRail(rail, from.x, from.y, h)) {
      return true;
    }
  }
  return false;
}

// ---- Le Disque du Soleil ----

/** Où retombe le grand saut : un disque de pierre sur son tambour, posé sur `ground` */
export const DISC = {
  x: 20_033,
  y: 11_222,
  r: 74,
  ground: 82,
  z: 116,
} as const;
export const DISC_CHEST = {
  id: "ixcalune-disque",
  name: "Le cœur du Soleil",
  coins: 200,
  x: DISC.x,
  y: DISC.y + 30,
  z: DISC.z,
  /** Il s'ouvre vers la pyramide (deg, comme un kart) */
  way: 180,
} as const;
const CHEST_REACH = 17;

/** Le coffre du disque à portée du kart (null : non) */
export const ixcaluneChestAt = (x: number, y: number, h: number) =>
  Math.abs(h - DISC_CHEST.z) < 7 &&
  Math.hypot(x - DISC_CHEST.x, y - DISC_CHEST.y) < CHEST_REACH
    ? DISC_CHEST
    : null;

// ---- Le puits sacré, la tour, les têtes ----

export const WELL = { x: 19_500, y: 11_170, r: 84, level: 65 } as const;

/** La Tour des Astres : sa paroi de lierre se grimpe aux griffes, face à la pyramide */
export const STAR_TOWER: ClimbWall = {
  id: "ixcalune-astres",
  x: 20_472,
  y: 10_080,
  way: 90,
  base: 79,
  height: 104,
  width: 46,
  rock: 78,
  depth: 66,
  look: "lierre",
  treasure: { coins: 80, name: "L'œil de l'astronome" },
};

/** Une tête de pierre : sa place (le milieu de son menton), où elle regarde (rad, monde :
 * 0 vers le nord, + vers l'ouest), sa taille, penchée de `lean` */
export interface Head {
  x: number;
  y: number;
  turn: number;
  size: number;
  lean: number;
  /** La bouche ouverte : on y entre rapetissé */
  open?: boolean;
}
export const HEADS: readonly Head[] = [
  { x: 19_434, y: 10_860, turn: -Math.PI / 2, size: 1.2, lean: 0, open: true },
  { x: 19_592, y: 10_212, turn: -0.9, size: 0.95, lean: 0.3 },
  { x: 20_310, y: 11_180, turn: 0.7, size: 0.85, lean: -0.42 },
];
/** À la taille 1 : sa demi-largeur, sa profondeur, son haut ; sa bouche, sa gorge */
export const HEAD = { half: 25, deep: 42, tall: 56, mouth: 4.6, throat: 15 };

/** Le trou du singe hurleur, entre les dents de la grande tête (progression/nooks.ts) */
export const HOWLER = { x: 19_433, y: 10_860, way: 270, base: 79 } as const;

// ---- Les colonnes, les arches, les stèles ----

export interface Column {
  x: number;
  y: number;
  z: number;
  tall: number;
  /** Tombée : le sens où elle est couchée (rad, monde : 0 vers l'est) */
  fallen?: number;
}
export const COLUMN_R = 6.5;

export const COLUMNS: readonly Column[] = [
  // La colonnade de l'ouest, à demi debout
  ...[-190, -130, -70, -10, 50, 110].flatMap((v, k) =>
    [-400, -438].map((u, n): Column => ({
      x: X + u,
      y: Y + v,
      z: G,
      tall: [44, 17, 44, 30, 9, 40][(k + n * 2) % 6],
    }))
  ),
  { x: X - 392, y: Y + 178, z: G, tall: 40, fallen: 0.5 },
  // Celles de l'est
  ...[-170, -90, -10].map((v, k): Column => ({
    x: X + 392,
    y: Y + v,
    z: G,
    tall: [38, 12, 26][k],
  })),
  { x: X + 396, y: Y + 96, z: G, tall: 36, fallen: 1.9 },
  // Autour du disque
  ...[0.35, 1.05, 5.2, 5.9, 2.4, 3.9].map((a, k): Column => ({
    x: DISC.x + Math.sin(a) * 124,
    y: DISC.y + Math.cos(a) * 124,
    z: DISC.ground,
    tall: [34, 14, 38, 22, 11, 30][k],
  })),
];

export interface Arch {
  x: number;
  y: number;
  /** Le sens du chemin qui passe dessous (rad, monde : 0 vers le nord, + vers l'ouest) */
  turn: number;
  /** La moitié du passage, son haut */
  half: number;
  tall: number;
}
/** L'arche de l'allée, celle du sentier de l'est */
export const ARCHES: readonly Arch[] = [
  { x: 19_829, y: 9700, turn: -0.52, half: 34, tall: 58 },
  { x: 20_640, y: 10_469, turn: -1.2, half: 28, tall: 46 },
];
/** La moitié d'une pile */
export const PILLAR = 9;

/** Les deux piles d'une arche */
export const archFeet = ({ x, y, turn, half }: Arch): Spot[] =>
  [-1, 1].map((s) => [
    x + Math.cos(turn) * s * (half + PILLAR),
    y - Math.sin(turn) * s * (half + PILLAR),
  ]);

/** Les stèles dressées : x, y, haut, où elles regardent (rad, monde) */
export const STELAE: readonly (readonly [number, number, number, number])[] = [
  [19_800, 10_152, 38, 0],
  [19_742, 10_134, 30, 0.2],
  [20_120, 10_170, 26, 0],
  [20_250, 10_122, 36, 0.1],
  [19_640, 10_934, 32, 3],
  [20_130, 10_945, 28, 3.2],
  [19_410, 10_545, 34, -1.5],
];
export const STELE = { half: 8, deep: 3.5 };

/** Le feu du campement ; la table des fouilles */
export const CAMP = { x: 20_552, y: 10_642 } as const;
export const TABLE = { x: 20_516, y: 10_640, half: 9, deep: 5 } as const;

// ---- Ce qui s'ajoute au sol ----

const box = (
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  top: number
): Crag => ({
  kind: "mass",
  points: [
    [X + u0, Y + v0],
    [X + u1, Y + v0],
    [X + u1, Y + v1],
    [X + u0, Y + v1],
  ],
  top: G + top,
});

/**
 * Une boîte tournée de `turn` (monde) : ses côtés dans son repère (à droite, devant), son
 * dessus
 */
function turned(
  { x, y, turn }: { x: number; y: number; turn: number },
  [a0, a1]: Spot,
  [d0, d1]: Spot,
  top: number
): Crag {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return {
    kind: "mass",
    points: (
      [
        [a0, d0],
        [a1, d0],
        [a1, d1],
        [a0, d1],
      ] as const
    ).map(([a, d]) => [x + a * c - d * s, y - a * s - d * c] as const),
    top,
  };
}

const around = (half: number): Spot => [-half, half];

/** Une tête : d'un bloc, ou ses joues de part et d'autre de sa bouche et l'arrière */
function headCrags(head: Head): Crag[] {
  const k = head.size;
  const [half, deep] = [HEAD.half * k, HEAD.deep * k];
  const { mouth, throat } = HEAD;
  const top = G + HEAD.tall * k * 0.9;
  return head.open
    ? [
        turned(head, [-half, -mouth], [-throat, 0], top),
        turned(head, [mouth, half], [-throat, 0], top),
        turned(head, [-half, half], [-deep, -throat], top),
      ]
    : [turned(head, [-half, half], [-deep, 0], top)];
}

/** On roule sur leur dessus, leurs flancs arrêtent, comme les rochers des parois */
export function ixcaluneCrags(): Crag[] {
  const { u, v, base, body } = TEMPLE;
  const block = ([w, d, top]: Point3) =>
    box(u - w, v - d, u + w, v + d, SUMMIT + top);
  return [
    ...TIERS.map(([s, top]) => box(-s, -s, s, s, top)),
    ...RAMPS.map(({ a, b }, k): Crag => {
      const id = `ixcalune-rampe-${k}`;
      return {
        kind: "run",
        run: { id, name: id, half: LANE, points: [onMap(a), onMap(b)] },
      };
    }),
    ...RAMPS.map(({ corner: [cu, cv, z] }) =>
      box(cu - LANE, cv - LANE, cu + LANE, cv + LANE, z)
    ),
    block(base),
    block(body),
    ...BRAZIERS.map((one): Crag => ({
      kind: "round",
      x: X + one.u,
      y: Y + one.v,
      r: BRAZIER_R * one.size,
      top: G + one.z + 13 * one.size,
    })),
    { kind: "round", x: DISC.x, y: DISC.y, r: DISC.r, top: DISC.z },
    // (la tête du dieu des pluies, au bord du puits)
    turned(
      { x: WELL.x, y: WELL.y + 99, turn: 0 },
      around(17),
      around(8),
      G + 22
    ),
    ...HEADS.flatMap(headCrags),
    ...COLUMNS.map(({ x, y, z, tall, fallen }): Crag =>
      fallen === undefined
        ? { kind: "round", x, y, r: COLUMN_R, top: z + tall }
        : turned(
            { x, y, turn: fallen },
            around(tall / 2),
            around(COLUMN_R * 0.9),
            z + COLUMN_R * 1.7
          )
    ),
    ...ARCHES.flatMap((arch) =>
      archFeet(arch).map(([x, y]) =>
        turned(
          { x, y, turn: arch.turn },
          around(PILLAR),
          around(PILLAR),
          G + arch.tall
        )
      )
    ),
    ...STELAE.map(([x, y, tall, turn]) =>
      turned({ x, y, turn }, around(STELE.half), around(STELE.deep), G + tall)
    ),
    turned(
      { ...TABLE, turn: 0 },
      around(TABLE.half),
      around(TABLE.deep),
      G + 6
    ),
  ];
}

/** Pas d'herbe haute sur la pyramide ni ses dalles, ni sur le disque (x0, y0, x1, y1) */
export const IXCALUNE_GRASSLESS: [number, number, number, number][] = [
  [X - 392, Y - 392, X + 392, Y + 392],
  [DISC.x - 78, DISC.y - 78, DISC.x + 78, DISC.y + 78],
];

// ---- Les lueurs ----

export interface Glow {
  x: number;
  y: number;
  z: number;
  size: number;
  jade?: boolean;
  /** Vue de toute la jungle : son halo de loin, tant de fois plus grand */
  beacon?: number;
}

/** Les lumières qui ont un halo la nuit : les feux, et le jade des anciens qui s'éveille */
export function ixcaluneGlows(): Glow[] {
  const circle = (n: number, from: number, r: number) =>
    Array.from({ length: n }, (_, k) => {
      const a = from + (k * 2 * Math.PI) / n;
      return [Math.sin(a) * r, Math.cos(a) * r] as const;
    });
  return [
    ...BRAZIERS.map(({ u, v, z, size }): Glow => ({
      x: X + u,
      y: Y + v,
      z: G + z + 18 * size,
      size: 34 * size,
      ...(z > 100 ? { beacon: 3 } : {}),
    })),
    // (les yeux de la crête du temple, vus de toute la jungle)
    ...[-17, 17].flatMap((d) =>
      [-1, 1].map((s): Glow => ({
        x: X + TEMPLE.u + d,
        y: Y + TEMPLE.v + s * (TEMPLE.crest.deep + 3),
        z: G + SUMMIT + 70,
        size: 40,
        jade: true,
        ...(s < 0 ? { beacon: 3.6 } : {}),
      }))
    ),
    ...circle(8, 0, 60).map(([dx, dy]): Glow => ({
      x: DISC.x + dx,
      y: DISC.y + dy,
      z: DISC.z + 3,
      size: 16,
      jade: true,
    })),
    ...circle(6, 1.2, 97).map(([dx, dy]): Glow => ({
      x: WELL.x + dx,
      y: WELL.y + dy,
      z: G + 9,
      size: 15,
      jade: true,
    })),
    ...ARCHES.flatMap((arch) =>
      archFeet(arch).map(([x, y]): Glow => ({
        x,
        y,
        z: G + arch.tall * 0.62,
        size: 24,
        jade: true,
      }))
    ),
    { x: CAMP.x, y: CAMP.y, z: G + 5, size: 30 },
  ];
}

/** Dans la cité : son nom à l'écran */
export const inIxcalune = (x: number, y: number, h: number) =>
  h < 700 && ((x - 19_960) / 640) ** 2 + ((y - 10_660) / 740) ** 2 < 1;
