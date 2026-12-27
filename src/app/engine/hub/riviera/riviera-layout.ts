/**
 * LE GRAND PRIX RIVIERA, sur la baie au nord de Retro City : son quai gagné sur la mer, le
 * bassin du port, l'éperon et sa galerie, le palace, les tribunes, le phare. Les contours
 * sont ceux du relief (tools/hub/riviera.py : QUAY, CAPE, PADDOCK) ; la piste, elle, est
 * lue dans island.json (riviera-plan.ts). Pur : px de la carte (y vers le sud), hauteurs
 * en px au-dessus de la mer.
 */

export type Spot = readonly [number, number];
export type Spot3 = readonly [number, number, number];
export interface Facing {
  x: number;
  y: number;
  /** Vers où (radians, carte) */
  way: number;
}

/** La surface de la mer ; le dallage, une main au-dessus du terre-plein du relief */
export const SEA = -1;
export const PAVE = 7;
/** Le tablier de la piste (island.json) ; ce qu'on lui laisse de chaque côté de l'axe */
export const DECK = "riviera-circuit";
export const CLEAR = 52;
/** L'entrée du port, sous le saut ; le plus haut d'un yacht qui y passe */
export const ENTRY = { x: 2650, y: [10_910, 11_000] } as const;
export const YACHT_TOP = 22;

/** Le tour du terre-plein, le bassin laissé ouvert au nord-ouest */
export const QUAY: readonly Spot[] = [
  [3060, 10_560],
  [3250, 10_560],
  [3310, 10_860],
  [3400, 11_300],
  [3400, 11_600],
  [3300, 11_860],
  // (à l'ouest de ce point, le bord sud donne sur l'eau)
  [2930, 11_889.6],
  [2800, 11_900],
  [2640, 11_800],
  [2555, 11_600],
  [2570, 11_000],
  [2740, 11_000],
  [2760, 11_250],
  [2770, 11_480],
  [2760, 11_600],
  [2820, 11_690],
  [2900, 11_690],
  [2950, 11_600],
  [3010, 11_480],
  [3075, 11_200],
  [3045, 10_900],
];
/** Ses bords sur l'eau (de tel point au suivant) : le large, le bassin */
export const SEA_EDGES: readonly number[] = [6, 7, 8, 9];
export const BASIN_EDGES: readonly number[] = [
  10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
];
export const WET_EDGES: readonly number[] = [...SEA_EDGES, ...BASIN_EDGES];

/** L'éperon rocheux, au niveau de la mer */
export const SPUR: readonly Spot[] = [
  [3080, 10_230],
  [3010, 10_560],
  [2880, 10_640],
  [2800, 10_800],
  [2740, 10_900],
  [2570, 10_900],
  [2560, 10_700],
  [2600, 10_520],
  [2680, 10_340],
  [2850, 10_250],
];

export function inside(poly: readonly Spot[], x: number, y: number): boolean {
  let odd = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i];
    const [bx, by] = poly[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
      odd = !odd;
    }
  }
  return odd;
}

/** À combien du segment ab */
export function offLine(
  a: Spot | Spot3,
  b: Spot | Spot3,
  x: number,
  y: number
): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.min(
    1,
    Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))
  );
  return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
}

export const quayEdge = (k: number): readonly [Spot, Spot] => [
  QUAY[k],
  QUAY[(k + 1) % QUAY.length],
];

/** Des points le long d'un bord du quai, `inset` px en dedans ; `way` : le long du bord */
export function alongQuay(edge: number, step: number, inset: number): Facing[] {
  const [a, b] = quayEdge(edge);
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [ux, uy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  const count = Math.max(1, Math.round(long / step));
  return Array.from({ length: count }, (_, k) => {
    const s = ((k + 0.5) / count) * long;
    return {
      x: a[0] + ux * s - uy * inset,
      y: a[1] + uy * s + ux * inset,
      way: Math.atan2(uy, ux),
    };
  });
}

/** Le garde-corps du quai */
export const RAIL_TALL = 5.5;

/** La galerie : ses deux portails sur l'axe, son gabarit au-dessus de la piste */
export const TUNNEL = {
  from: [2890, 10_352],
  to: [2690, 10_580],
  /** Les murs, à ça de l'axe ; le haut des murs ; la clé de voûte */
  half: 57,
  wall: 40,
  crown: 64,
  /** Les baies côté mer : du parapet au sommet de l'arc */
  sill: 7,
  arch: 34,
} as const;
/** La hauteur libre sous la voûte, à `off` px de l'axe */
export function vaultAt(off: number): number {
  const { half, wall, crown } = TUNNEL;
  const s = Math.min(1, Math.abs(off) / half);
  return wall + (crown - wall) * Math.sqrt(1 - s * s);
}

/** Le palace : son corps, sa rotonde à l'est, sa terrasse devant l'épingle */
export const PALACE = {
  x: 3712,
  y: 10_450,
  /** Le rez-de-chaussée ; l'étage noble, au niveau de la terrasse ; la corniche */
  ground: 20,
  noble: 44,
  storey: 16.5,
  eave: 93.5,
  u: [-98, 58],
  v: 36,
  rotunda: { u: 58, r: 31 },
  terrace: { u: 116, v: [-32, 34] },
  /** Le perron, au sud */
  stoop: { u: -20, half: 22, deep: 20 },
  /** Les fondations descendent jusque-là (la rue est en pente) */
  root: 5,
} as const;

/** Les trois tribunes : leurs bouts (y) ; leur bord ouest, leur profondeur */
export const STANDS: readonly Spot[] = [
  [11_044, 11_152],
  [11_172, 11_282],
  [11_322, 11_430],
];
export const STAND = { x: 3243, deep: 48, rows: 5, roof: 54 } as const;

/** Les stands du paddock : une file de boxes, dos à la ville */
export const PITS = { y: [11_150, 11_450], count: 6, deep: 24 } as const;
export const pitAt = (k: number) => {
  const y = PITS.y[0] + ((k + 0.5) / PITS.count) * (PITS.y[1] - PITS.y[0]);
  // (le long du bord est du quai)
  const edge = y < 11_300 ? 3310 + (90 * (y - 10_860)) / 440 : 3400;
  return { x: edge - 20, y };
};
/** Du raccord de la route à la piste : la voie d'accès, toujours libre */
export const ACCESS = { x: [3190, 3325], y: [10_890, 11_036] } as const;

/** L'arche de départ (sur la ligne), ses piles ; la tour de chronométrage ; le podium */
export const GATE = {
  at: [3185, 11_300],
  off: 60,
  half: 3.5,
  clear: 48,
  top: 72,
} as const;
export const TOWER = { x: 3100, y: 11_250, half: 8, tall: 74 } as const;
export const PODIUM = { x: 3088, y: 11_372, u: 26, v: 11 } as const;

/** Le phare du môle ; son socle, tourné vers le large */
export const LIGHT = {
  x: 2592,
  y: 11_060,
  r: 6,
  tall: 92,
  foot: { x: 2585, y: 11_060, r: 12 },
} as const;

/** Le pavillon du yacht-club et la fontaine, sur l'esplanade du sud */
export const CLUB = { x: 3262, y: 11_708, u: 54, v: 26 } as const;
/** Celle du palace, devant sa façade nord (tools/hub/riviera.py BASIN) */
export const PALACE_FOUNTAIN = { x: 3712, y: 10_394, r: 12, z: 19 } as const;
export const FOUNTAIN = { x: 3140, y: 11_690, r: 17 } as const;

/** Les kiosques des cafés : leur comptoir regarde `way` */
export interface Cafe extends Facing {
  hue: number;
  tables: readonly Spot[];
}
export const KIOSK = { u: 7, v: 12, tall: 17 } as const;
export const CAFES: readonly Cafe[] = [
  {
    x: 3232,
    y: 10_726,
    way: Math.PI * 0.8,
    hue: 0,
    tables: [
      [3208, 10_752],
      [3228, 10_770],
      [3204, 10_784],
      [3252, 10_762],
    ],
  },
  {
    x: 3046,
    y: 11_410,
    way: 0,
    hue: 1,
    tables: [
      [3070, 11_430],
      [3048, 11_436],
      [3064, 11_412],
    ],
  },
  {
    x: 3150,
    y: 11_812,
    way: -Math.PI / 2,
    hue: 2,
    tables: [
      [3122, 11_790],
      [3146, 11_778],
      [3170, 11_790],
      [3112, 11_812],
    ],
  },
  {
    x: 2856,
    y: 11_712,
    way: -Math.PI / 2,
    hue: 0,
    tables: [
      [2830, 11_708],
      [2882, 11_708],
    ],
  },
];

/** Les palmiers : leur place, leur taille */
export const PALMS: readonly Spot3[] = [
  [3209, 10_569, 1],
  [3264, 10_704, 1.1],
  [3268, 10_812, 1],
  [3078, 10_600, 1.05],
  [3072, 10_690, 0.95],
  [3058, 10_774, 1.05],
  [3060, 10_860, 0.9],
  [3064, 10_990, 1],
  [3086, 11_110, 0.95],
  [3084, 11_310, 1.05],
  [3098, 11_426, 1],
  [3044, 11_470, 0.95],
  [3262, 11_486, 1.1],
  [3310, 11_500, 1],
  [3178, 11_570, 1],
  [3108, 11_628, 1.1],
  [3172, 11_742, 1.05],
  [3100, 11_744, 0.95],
  [3196, 11_640, 1.05],
  [3334, 11_640, 1],
  [3334, 11_770, 1.1],
  [3216, 11_800, 1],
  [3060, 11_844, 1.05],
  [2972, 11_860, 0.95],
  [2860, 11_866, 1.1],
  [2770, 11_852, 1],
  [2922, 11_700, 0.9],
  [2800, 11_694, 0.9],
  [2744, 11_612, 0.95],
  [2750, 11_440, 1],
  [2738, 11_180, 0.95],
  [2722, 11_040, 1],
  [2580, 11_390, 1],
  [2576, 11_250, 0.95],
  [2586, 11_640, 0.9],
];
export const PALM_TALL = 38;

export const LAMP_TALL = 27;
/** Les réverbères de l'esplanade (ceux du bord de l'eau : riviera-plan.ts) */
export const PLAZA_LAMPS: readonly Spot[] = [
  [3244, 10_612],
  [3280, 10_760],
  [3214, 10_866],
  [3297, 11_162],
  [3297, 11_302],
  [3297, 11_446],
  [3210, 11_560],
  [3290, 11_600],
  [3190, 11_700],
  [3180, 11_836],
  [3310, 11_800],
];

/** Les mâts des fanions tendus au-dessus de la ligne droite (y sur l'axe) */
export const PENNANT_ROWS = [11_404, 11_212, 11_114, 10_860] as const;
export const PENNANT = { off: 58, tall: 66, sag: 9 } as const;

// ---- Le port ----

export type BoatKind = "voilier" | "sloop" | "vedette" | "canot";
export const BOATS: Readonly<
  Record<BoatKind, { long: number; beam: number; tall: number }>
> = {
  voilier: { long: 50, beam: 13, tall: 66 },
  sloop: { long: 38, beam: 10.5, tall: 50 },
  vedette: { long: 48, beam: 15, tall: 20 },
  canot: { long: 25, beam: 8.5, tall: 8 },
};

/** Un ponton : du quai (x) vers le milieu du bassin (`dir`), long de `long` */
export interface Jetty {
  x: number;
  y: number;
  dir: 1 | -1;
  long: number;
}
export const JETTY_HALF = 3;
/** Le bord du bassin à cette hauteur de la carte : à l'est (1), à l'ouest (-1) */
export function basinEdge(y: number, side: 1 | -1): number {
  const cuts = BASIN_EDGES.flatMap((k) => {
    const [a, b] = quayEdge(k);
    return a[1] > y === b[1] > y
      ? []
      : [a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])];
  });
  return side > 0 ? Math.max(...cuts) : Math.min(...cuts);
}
const jetty = (y: number, side: 1 | -1, long: number): Jetty => ({
  x: basinEdge(y, side),
  y,
  dir: side > 0 ? -1 : 1,
  long,
});
export const JETTIES: readonly Jetty[] = [
  jetty(11_045, 1, 62),
  jetty(11_130, 1, 66),
  jetty(11_215, 1, 64),
  jetty(11_300, 1, 58),
  jetty(11_100, -1, 62),
  jetty(11_205, -1, 64),
  jetty(11_310, -1, 62),
  jetty(11_392, 1, 52),
  jetty(11_415, -1, 60),
];

export interface Moored extends Facing {
  kind: BoatKind;
}
const berth = (j: number, side: 1 | -1, kind: BoatKind): Moored => {
  const { x, y, dir } = JETTIES[j];
  const { long, beam } = BOATS[kind];
  return {
    kind,
    x: x + dir * (13 + long / 2),
    y: y + side * (JETTY_HALF + 2.5 + beam / 2),
    // (l'étrave vers le quai)
    way: dir > 0 ? Math.PI : 0,
  };
};
export const MOORED: readonly Moored[] = [
  berth(0, 1, "vedette"),
  berth(0, -1, "sloop"),
  berth(1, -1, "voilier"),
  berth(1, 1, "canot"),
  berth(2, -1, "vedette"),
  berth(2, 1, "voilier"),
  berth(3, -1, "sloop"),
  berth(3, 1, "canot"),
  berth(4, -1, "voilier"),
  berth(4, 1, "vedette"),
  berth(5, -1, "sloop"),
  berth(5, 1, "voilier"),
  berth(6, -1, "canot"),
  berth(6, 1, "sloop"),
  berth(7, -1, "canot"),
  berth(7, 1, "sloop"),
  berth(8, -1, "vedette"),
  berth(8, 1, "voilier"),
  { kind: "canot", x: 2858, y: 11_681, way: 0 },
];

/** Les deux grands yachts : une seule boucle, un demi-tour d'écart */
export const YACHT = { long: 98, beam: 21, speed: 17, count: 2 } as const;
export const YACHT_WAY: readonly Spot[] = [
  // (ils entrent par le sud de la passe, tournent dans l'avant-port, ressortent au nord)
  [2560, 10_974],
  [2660, 10_973],
  [2760, 10_978],
  [2860, 10_976],
  [2934, 10_944],
  [2962, 10_884],
  [2944, 10_826],
  [2892, 10_814],
  [2846, 10_856],
  [2790, 10_912],
  [2720, 10_934],
  [2640, 10_937],
  [2540, 10_936],
  [2420, 10_920],
  [2280, 10_880],
  [2150, 10_900],
  [2070, 11_000],
  [2070, 11_140],
  [2150, 11_250],
  [2280, 11_270],
  [2390, 11_190],
  [2450, 11_060],
  [2495, 10_990],
];

/** La boucle rendue lisse (Catmull-Rom), un point tous les `STRIDE` px */
const STRIDE = 6;
const LOOP: readonly Spot[] = (() => {
  const n = YACHT_WAY.length;
  const fine: Spot[] = YACHT_WAY.flatMap((_, k) => {
    const [a, b, c, d] = [0, 1, 2, 3].map((i) => YACHT_WAY[(k + i) % n]);
    return Array.from({ length: 40 }, (_, s) => {
      const t = s / 40;
      const blend = (i: 0 | 1) =>
        0.5 *
        (2 * b[i] +
          (c[i] - a[i]) * t +
          (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t +
          (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t * t * t);
      return [blend(0), blend(1)] as const;
    });
  });
  const out: Spot[] = [];
  let next = 0;
  for (const [k, [ax, ay]] of fine.entries()) {
    const [bx, by] = fine[(k + 1) % fine.length];
    const long = Math.hypot(bx - ax, by - ay);
    for (; next < long; next += STRIDE) {
      out.push([
        ax + ((bx - ax) * next) / long,
        ay + ((by - ay) * next) / long,
      ]);
    }
    next -= long;
  }
  return out;
})();
export const YACHT_LAP = LOOP.length * STRIDE;

/** Où est un yacht après `s` px, et son cap ; écrit dans `out` (rien d'alloué) */
export function yachtAt(s: number, out: Facing): Facing {
  const n = LOOP.length;
  const at = (((s / STRIDE) % n) + n) % n;
  const low = Math.floor(at);
  const t = at - low;
  const p = LOOP[low];
  const q = LOOP[(low + 1) % n];
  out.x = p[0] + (q[0] - p[0]) * t;
  out.y = p[1] + (q[1] - p[1]) * t;
  // (le cap d'un long bateau : de sa poupe à son étrave)
  const a = LOOP[(low + n - 6) % n];
  const b = LOOP[(low + n - 5) % n];
  const c = LOOP[(low + 6) % n];
  const d = LOOP[(low + 7) % n];
  out.way = Math.atan2(
    c[1] + (d[1] - c[1]) * t - a[1] - (b[1] - a[1]) * t,
    c[0] + (d[0] - c[0]) * t - a[0] - (b[0] - a[0]) * t
  );
  return out;
}

/** Le grand rectangle du circuit : ailleurs, rien à demander ici */
export const nearRiviera = (x: number, y: number) =>
  x > 2500 && x < 4010 && y > 10_200 && y < 11_940;

/** Le bord du quai, plein jusqu'à l'arête (le relief y descend déjà vers l'eau) */
const BRINK = 26;
export function quayTop(x: number, y: number, level: number): number {
  if (!nearRiviera(x, y) || level > 40 || !inside(QUAY, x, y)) {
    return Number.NaN;
  }
  for (const k of WET_EDGES) {
    if (offLine(QUAY[k], QUAY[(k + 1) % QUAY.length], x, y) < BRINK) {
      return PAVE;
    }
  }
  return Number.NaN;
}
