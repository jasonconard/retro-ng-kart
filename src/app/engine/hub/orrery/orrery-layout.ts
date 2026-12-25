import type { Racer } from "../../models/racer";
import type { IslandDeck } from "../hub-platforms";
import type { Crag } from "../progression/climber";
import ground from "./orrery-ground.json";

/**
 * LE GRAND PLANÉTAIRE DU BOUT DU MONDE, sur le cap rocheux du nord : une coupole de cuivre et
 * sa lunette géante au bord de la falaise, et un système solaire mécanique à ciel ouvert, dont
 * les planètes tournent autour d'un soleil. On roule sur le cadran, entre les planètes, sur
 * l'anneau incliné qui l'entoure et sous lui, à travers la coupole, et on s'envole au bout de la
 * piste. Le sol est taillé par tools/hub/north_orrery.py ; les mêmes nombres,
 * orrery-ground.json. Pur : px de la carte, hauteurs en px. La vue : orrery-view.ts ; le tout
 * roulé sur la vraie île : orrery.spec.ts.
 */

export type Spot = readonly [number, number];
export type Point3 = readonly [number, number, number];

export const LEVEL = ground.level;
/** Le soleil : le milieu du lieu, l'origine de son dessin */
export const SUN = { ...ground.sun, r: 17, z: LEVEL + 52, mast: 5 } as const;
/** Où on le trouve : au pied de l'anneau, où arrive la piste de l'est */
export const ORRERY_PLACE = { x: 20_420, y: 1690 } as const;
/** Ce que porte un corps au kart : sa demi-largeur à lui */
const BODY = 3;

/** Un point à `r` px du soleil, sous l'angle `a` (rad, carte : 0 vers l'est, + vers le sud) */
export const around = (r: number, a: number): [number, number] => [
  SUN.x + r * Math.cos(a),
  SUN.y + r * Math.sin(a),
];

// ---- Les planètes ----

export interface Planet {
  id: string;
  orbit: number;
  r: number;
  /** Son milieu ; son bras, à quelle hauteur il part du mât */
  z: number;
  arm: number;
  /** Un tour (s), où elle part (rad) */
  lap: number;
  from: number;
  /** Elle roule sur le cadran : elle pousse le kart. Sinon on passe dessous */
  rolls: boolean;
}
export const PLANETS: readonly Planet[] = [
  {
    id: "cendre",
    orbit: 46,
    r: 6.5,
    z: LEVEL + 6.5,
    arm: LEVEL + 17,
    lap: 48,
    from: 0.4,
    rolls: true,
  },
  {
    id: "mer",
    orbit: 84,
    r: 10,
    z: LEVEL + 10,
    arm: LEVEL + 24,
    lap: 84,
    from: 2.6,
    rolls: true,
  },
  {
    id: "rouille",
    orbit: 116,
    r: 13,
    z: LEVEL + 30,
    arm: LEVEL + 30,
    lap: 130,
    from: 4.4,
    rolls: false,
  },
  {
    id: "geante",
    orbit: 197,
    r: 20,
    z: LEVEL + 78,
    arm: LEVEL + 78,
    lap: 220,
    from: 3.5,
    rolls: false,
  },
];
/** Le cadran d'ardoise, sous elles */
export const DIAL = 132;

/** L'angle d'une planète à `time` (s) */
export const planetTurn = ({ from, lap }: Planet, time: number) =>
  from + (time * 2 * Math.PI) / lap;

/** De combien une planète qui roule pousse le kart (px, vers le dehors) ; null : aucune */
export function planetPush(
  racer: Pick<Racer, "x" | "y" | "h">,
  time: number
): { dx: number; dy: number } | null {
  if (Math.hypot(racer.x - SUN.x, racer.y - SUN.y) > DIAL) {
    return null;
  }
  for (const one of PLANETS) {
    if (!one.rolls || racer.h > one.z + one.r) {
      continue;
    }
    const [x, y] = around(one.orbit, planetTurn(one, time));
    const [dx, dy] = [racer.x - x, racer.y - y];
    const away = Math.hypot(dx, dy);
    const deep = one.r + BODY + 1 - away;
    if (deep > 0) {
      const k = Math.min(deep, 1.2) / (away || 1);
      return away > 0.01 ? { dx: dx * k, dy: dy * k } : { dx: 1, dy: 0 };
    }
  }
  return null;
}

// ---- L'anneau incliné ----

/** Il touche le sol au sud-est et passe à `high` px au-dessus au nord-ouest */
export const RING = { r: 150, half: 13, high: 34, low: Math.PI / 4 } as const;
export const ringZ = (a: number) =>
  LEVEL + 0.3 + (RING.high * (1 - Math.cos(a - RING.low))) / 2;
export const RING_CUTS = 96;
/** Ses piliers : là où l'on passe dessous, jamais sur la ligne des étoiles */
export const RING_PIERS: readonly number[] = [-1.35, -0.8, 0.3, 1.35].map(
  (a) => RING.low + Math.PI + a
);
/** Sa rambarde, au bord du dehors là où il est haut : plein gaz, on s'y appuie */
export const RING_RIM = 4;
export const RING_RAIL = [14, RING_CUTS - 14] as const;
export const RAIL_TALL = 6;
const RING_LINE = Array.from({ length: RING_CUTS + 1 }, (_, k) => {
  const a = RING.low + (k / RING_CUTS) * 2 * Math.PI;
  const [x, y] = around(RING.r, a);
  return [x, y, ringZ(a)] as [number, number, number];
});

// ---- La piste d'envol ----

export const RUNWAY = (() => {
  const { from, to, rise, half } = ground.runway;
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const way: Spot = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
  return {
    from: from as unknown as Spot,
    to: to as unknown as Spot,
    rise,
    half,
    long,
    way,
  };
})();
export const runwayZ = (t: number) =>
  LEVEL + 0.3 + RUNWAY.rise * Math.max(0, t) ** 1.7;
const RUNWAY_LINE = Array.from({ length: 15 }, (_, k) => {
  const t = k / 14;
  const { from, to } = RUNWAY;
  return [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t,
    runwayZ(t),
  ] as [number, number, number];
});
/** Où elle fait retomber qui n'a pas de voile ; le courant d'air qui remonte les autres */
export const LANDING = ground.landing;
export const LIFT = ground.draft;

/** On y monte de côté là où il est au ras du sol ; plus haut, son flanc est un muret (px) */
export const SIDE_STEP = 1.6;
const KART_TALL = 12;
function flankAt(x: number, y: number): number {
  const [dx, dy] = [x - SUN.x, y - SUN.y];
  if (Math.abs(Math.hypot(dx, dy) - RING.r) < RING.half) {
    return ringZ(Math.atan2(dy, dx));
  }
  const { from, way, long, half } = RUNWAY;
  const t = ((x - from[0]) * way[0] + (y - from[1]) * way[1]) / long;
  const off = Math.abs((y - from[1]) * way[0] - (x - from[0]) * way[1]);
  return t > 0 && t < 1 && off < half ? runwayZ(t) : Number.NaN;
}
/** Le kart va-t-il dans le flanc de l'anneau, ou de la piste ? */
function hitsFlank(
  { x: fx, y: fy, h }: Pick<Racer, "x" | "y" | "h">,
  x: number,
  y: number
) {
  const up = flankAt(x, y) - h;
  if (!(up > SIDE_STEP && up < KART_TALL)) {
    return false;
  }
  const from = flankAt(fx, fy) - h;
  return !(from > SIDE_STEP && from < KART_TALL);
}

const DECKS: readonly IslandDeck[] = [
  {
    id: "planetaire-anneau",
    style: "iron",
    half: RING.half,
    rim: RING_RIM,
    line: RING_LINE,
    rails: [[RING_RAIL[0], RING_RAIL[1], 1]],
    piers: RING_PIERS.map((a) => [
      ...around(RING.r, a),
      ringZ(a),
      ...around(RING.r - RING.half - 3, a),
      LEVEL,
      ...around(RING.r + RING.half + 3, a),
      LEVEL,
    ]),
  },
  {
    id: "planetaire-envol",
    style: "trestle",
    half: RUNWAY.half,
    rim: 0,
    line: RUNWAY_LINE,
    rails: [],
    piers: [],
    lip: "end",
  },
];
/** L'anneau et la piste, pour les roues (hub-tunnels.ts) ; orrery-models.ts les dessine */
export const orreryDecks = (): IslandDeck[] => [...DECKS];

// ---- La coupole ----

export const DOME = { ...ground.dome, r: 50, wall: 34, door: 18 } as const;
/** Ses trois portes (rad, carte) : l'est, le sud, l'ouest ; la moitié de leur largeur */
export const DOORS: readonly number[] = [0, Math.PI / 2, Math.PI];
export const DOOR_HALF = Math.PI / 8;
/** Le mur au-dessus de la falaise, entre les portes de l'ouest et de l'est */
const WALLS: readonly Spot[] = [
  [DOOR_HALF, Math.PI / 2 - DOOR_HALF],
  [Math.PI / 2 + DOOR_HALF, Math.PI - DOOR_HALF],
  [Math.PI + DOOR_HALF, 2 * Math.PI - DOOR_HALF],
];
/** Un tour de la lunette (s), son inclinaison, sa longueur devant et derrière son pivot */
export const SCOPE = {
  lap: 170,
  rise: 0.66,
  long: 104,
  back: 34,
  z: 42,
} as const;
export const scopeTurn = (time: number) =>
  0.9 + (time * 2 * Math.PI) / SCOPE.lap;
/** Le bout de la lunette, à `time` */
export function scopeTip(time: number): [number, number, number] {
  const out = SCOPE.long * Math.cos(SCOPE.rise);
  const a = scopeTurn(time);
  return [
    DOME.x + out * Math.cos(a),
    DOME.y + out * Math.sin(a),
    LEVEL + SCOPE.z + SCOPE.long * Math.sin(SCOPE.rise),
  ];
}

const domeSpot = (r: number, a: number): [number, number] => [
  DOME.x + r * Math.cos(a),
  DOME.y + r * Math.sin(a),
];

// ---- Le muret de la falaise ----

/** Ses points, de l'ouest à l'est, et la hauteur du sol à chacun */
export const PARAPET: readonly Point3[] = ground.parapet as unknown as Point3[];
export const PARAPET_TALL = 12;
const PARAPET_WIDE = 2.8;

// ---- Le campement des astronomes ----

export const CAMPFIRE = { x: 20_030, y: 1500 } as const;
/** Les tentes rondes : x, y, leur porte (rad, monde), taille, couleur */
export const TENTS: readonly {
  x: number;
  y: number;
  turn: number;
  size: number;
  look: number;
}[] = [
  { x: 19_992, y: 1474, turn: 2.3, size: 1.1, look: 0 },
  { x: 20_036, y: 1454, turn: 3.2, size: 0.95, look: 1 },
  { x: 19_972, y: 1524, turn: 1.4, size: 1, look: 2 },
  { x: 20_082, y: 1470, turn: -2.4, size: 1.15, look: 3 },
];
export const TENT_R = 11;
/** Les lunettes sur leur trépied : x, y, vers où (rad, monde) */
export const SPYGLASSES: readonly Point3[] = [
  [20_010, 1428, 0.5],
  [20_066, 1420, -0.4],
  [20_104, 1512, -0.9],
  [19_978, 1572, 1.9],
  [20_352, 1402, 0.7],
  [20_530, 1392, -0.8],
];

// ---- Les étoiles ----

/** La Grande Casserole : du manche au bord, dans l'ordre où elles s'allument */
export const STARS: readonly Spot[] = ground.stars as unknown as Spot[];
export const STAR_R = 9;

/** Les petites constellations de pierres, de part et d'autre : leurs points, leurs traits */
export const CONSTELLATIONS: readonly {
  points: readonly Spot[];
  links: readonly Spot[];
}[] = [
  // (Cassiopée)
  {
    points: [
      [20_128, 1812],
      [20_152, 1842],
      [20_182, 1830],
      [20_206, 1862],
      [20_240, 1852],
    ],
    links: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ],
  },
  // (le Cygne)
  {
    points: [
      [20_290, 1842],
      [20_312, 1866],
      [20_336, 1890],
      [20_338, 1842],
      [20_290, 1892],
    ],
    links: [
      [0, 1],
      [1, 2],
      [3, 1],
      [1, 4],
    ],
  },
  // (la Lyre)
  {
    points: [
      [20_010, 1690],
      [20_030, 1712],
      [20_022, 1744],
      [20_046, 1748],
      [20_052, 1716],
    ],
    links: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 1],
    ],
  },
  // (le Petit Kart)
  {
    points: [
      [20_516, 1660],
      [20_528, 1690],
      [20_552, 1688],
      [20_560, 1660],
      [20_538, 1648],
    ],
    links: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 0],
    ],
  },
];

// ---- Les météorites ----

export interface Meteor {
  x: number;
  y: number;
  r: number;
  z: number;
}
/** Une par cratère, à demi enfoncée dans son fond */
export const METEORS: readonly Meteor[] = ground.craters.map(
  ([x, y, r, z]) => ({
    x,
    y,
    r: r * 0.24,
    z,
  })
);

/** Le trou du lièvre de Lune (progression/nooks.ts) */
export const HARE = { ...ground.nook, base: LEVEL } as const;

// ---- Les lampes ----

/** Sur leur pied, le long de la terrasse : x, y */
export const LAMPS: readonly Spot[] = [
  ...DOORS.flatMap((a) =>
    [-1, 1].map((s) => domeSpot(DOME.r + 9, a + s * (DOOR_HALF + 0.06)))
  ),
  [20_418, 1556],
  [20_474, 1632],
  [20_446, 1722],
  [20_468, 1690],
  [20_098, 1822],
  [20_044, 1796],
];
export const LAMP_TALL = 11;
/** Les petites lampes du bord de l'anneau : x, y, hauteur */
export const RING_LAMPS: readonly Point3[] = Array.from(
  { length: 24 },
  (_, k) => {
    const a = RING.low + ((k + 0.5) / 24) * 2 * Math.PI;
    const [x, y] = around(
      RING.r + (k % 2 ? RING.half + 1 : 0.8 - RING.half),
      a
    );
    const railed = k % 2 === 1 && k > 3 && k < 20;
    return [x, y, ringZ(a) + (railed ? RAIL_TALL + 1.4 : 0.8)] as const;
  }
);

// ---- Ce qui arrête le kart ----

/** Les masses pleines (la caméra les évite aussi) */
export function orreryCrags(): Crag[] {
  const out: Crag[] = [];
  for (const [from, to] of WALLS) {
    const cuts = Math.ceil((to - from) / 0.42);
    for (let k = 0; k < cuts; k++) {
      const [a, b] = [k, k + 1].map((n) => from + ((to - from) * n) / cuts);
      out.push({
        kind: "mass",
        points: [
          domeSpot(DOME.r + 1.5, a),
          domeSpot(DOME.r + 1.5, b),
          domeSpot(DOME.r - 5, b),
          domeSpot(DOME.r - 5, a),
        ],
        top: LEVEL + DOME.wall + DOME.r * 0.8,
      });
    }
  }
  out.push(
    { kind: "round", x: DOME.x, y: DOME.y, r: 8, top: LEVEL + SCOPE.z },
    { kind: "round", x: SUN.x, y: SUN.y, r: SUN.mast + 5, top: LEVEL + 76 }
  );
  for (const { x, y, size } of TENTS) {
    out.push({ kind: "round", x, y, r: TENT_R * size, top: LEVEL + 9 * size });
  }
  for (const { x, y, r, z } of METEORS) {
    out.push({ kind: "round", x, y, r: r + 1, top: z + r * 1.1 });
  }
  // (une borne à chaque coude : le mur n'y a pas de fente)
  for (const [x, y, z] of PARAPET) {
    out.push({ kind: "round", x, y, r: 3.6, top: z + PARAPET_TALL + 1 });
  }
  for (let k = 0; k + 1 < PARAPET.length; k++) {
    const [a, b] = [PARAPET[k], PARAPET[k + 1]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [nx, ny] = [
      (-(b[1] - a[1]) / long) * PARAPET_WIDE,
      ((b[0] - a[0]) / long) * PARAPET_WIDE,
    ];
    out.push({
      kind: "mass",
      points: [
        [a[0] + nx, a[1] + ny],
        [b[0] + nx, b[1] + ny],
        [b[0] - nx, b[1] - ny],
        [a[0] - nx, a[1] - ny],
      ],
      top: Math.max(a[2], b[2]) + PARAPET_TALL,
    });
  }
  return out;
}

/** Une petite chose ronde qui arrête le kart : x, y, rayon, hauteur */
const POSTS: readonly (readonly [number, number, number, number])[] = [
  ...LAMPS.map(([x, y]) => [x, y, 0.8, LAMP_TALL] as const),
  ...SPYGLASSES.map(([x, y]) => [x, y, 2, 6] as const),
  [CAMPFIRE.x, CAMPFIRE.y, 4, 5],
];

/** Le kart ne peut pas aller là ; déjà dedans, il en sort */
export function orreryBlocks(
  racer: Pick<Racer, "x" | "y" | "h">,
  x: number,
  y: number,
  time: number
): boolean {
  if (Math.abs(x - SUN.x) > 420 || Math.abs(y - SUN.y) > 420) {
    return false;
  }
  const into = (px: number, py: number, r: number) => {
    const off = Math.hypot(x - px, y - py);
    return off < r && off < Math.hypot(racer.x - px, racer.y - py);
  };
  for (const [px, py, r, tall] of POSTS) {
    if (racer.h < LEVEL + tall && into(px, py, r + BODY)) {
      return true;
    }
  }
  for (const one of PLANETS) {
    if (one.rolls && racer.h < one.z + one.r) {
      const [px, py] = around(one.orbit, planetTurn(one, time));
      if (into(px, py, one.r + BODY)) {
        return true;
      }
    }
  }
  if (hitsFlank(racer, x, y)) {
    return true;
  }
  // (la coupole, pour qui vole : par-dessus ses portes aussi)
  return (
    racer.h > LEVEL + DOME.door &&
    racer.h < LEVEL + DOME.wall + DOME.r &&
    into(DOME.x, DOME.y, DOME.r + BODY)
  );
}

/** Les emprises où l'herbe ne pousse pas (x0, y0, x1, y1) */
export const ORRERY_GRASSLESS: readonly [number, number, number, number][] =
  ground.pads.map(([x, y, r]) => [x - r, y - r, x + r, y + r]);

/** Au planétaire : son nom à l'écran */
export const inOrrery = (x: number, y: number, h: number) =>
  h < LEVEL + 320 &&
  ground.pads.some(([px, py, r]) => Math.hypot(x - px, y - py) < r + 20);

// ---- Les repères de nuit ----

/** Ceux qui ne bougent pas, vus de loin : x, y, hauteur, taille */
export const BEACONS: readonly (readonly [number, number, number, number])[] = [
  [SUN.x, SUN.y, SUN.z, 190],
  [DOME.x, DOME.y, LEVEL + DOME.wall + DOME.r + 4, 90],
  [DOME.x, DOME.y, LEVEL + 24, 130],
  [CAMPFIRE.x, CAMPFIRE.y, LEVEL + 8, 84],
  [...RUNWAY.to, LEVEL + RUNWAY.rise + 26, 56],
];

/** Tout ce qui a un petit halo la nuit : x, y, hauteur, taille */
export function orreryLights(): [number, number, number, number][] {
  return [
    ...LAMPS.map(([x, y]): [number, number, number, number] => [
      x,
      y,
      LEVEL + LAMP_TALL,
      20,
    ]),
    ...RING_LAMPS.map(([x, y, z]): [number, number, number, number] => [
      x,
      y,
      z + 1,
      15,
    ]),
    ...TENTS.map(({ x, y }): [number, number, number, number] => [
      x,
      y,
      LEVEL + 6,
      26,
    ]),
  ];
}
/** Ceux des pierres et des météorites, bleus : x, y, hauteur, taille */
export function starLights(): [number, number, number, number][] {
  return [
    ...CONSTELLATIONS.flatMap(({ points }) =>
      points.map(([x, y]): [number, number, number, number] => [
        x,
        y,
        LEVEL + 3,
        22,
      ])
    ),
    ...METEORS.map(({ x, y, z, r }): [number, number, number, number] => [
      x,
      y,
      z + r,
      r * 4,
    ]),
  ];
}
