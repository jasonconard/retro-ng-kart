import { FISHERMAN } from "./islet-folk";
import type { IslandDeck, IslandSurface } from "../hub-platforms";

/**
 * LES ÎLOTS SECRETS (cahier 2026-12-23) : quatre lieux en pleine mer, que seul le kart
 * amphibie atteint. Aucun n'est dans la carte générée ni sur le plan : ce sont des sols
 * posés par le jeu au-dessus de la mer (TunnelTerrain.islets). Pur : leurs formes,
 * leurs murs, leurs champignons. islet-models.ts dessine les mêmes nombres.
 *
 * Repère d'un îlot : `u` devant lui, `v` à sa gauche (px), tourné de `turn` ; hauteurs
 * en px au-dessus de 0 (la mer est vers -1). Un sol sous l'eau n'en est pas un : la mer
 * le couvre (`IsletGround.at`), d'où des plages sans marche.
 */

export type IsletId = "tortue" | "galion" | "phare" | "atoll";

export interface Islet {
  id: IsletId;
  x: number;
  y: number;
  /** Son tour (rad, sens trigonométrique vu du dessus, nord en haut) */
  turn: number;
  /** Rien de lui au-delà (px) */
  reach: number;
}

export const ISLETS: readonly Islet[] = [
  { id: "tortue", x: 6976, y: 21_700, turn: 0.5, reach: 250 },
  { id: "galion", x: 1900, y: 17_800, turn: -0.35, reach: 230 },
  { id: "phare", x: 27_200, y: 4100, turn: 0, reach: 190 },
  { id: "atoll", x: 20_560, y: 21_900, turn: 0, reach: 270 },
];

export const islet = (id: IsletId): Islet =>
  ISLETS.find((one) => one.id === id)!;

/** Un point de la carte dans le repère d'un îlot */
export function toIslet(one: Islet, x: number, y: number): [number, number] {
  const dx = x - one.x;
  const dy = one.y - y;
  const cos = Math.cos(one.turn);
  const sin = Math.sin(one.turn);
  return [dx * cos + dy * sin, dy * cos - dx * sin];
}

/** Et retour, sur la carte */
export function fromIslet(one: Islet, u: number, v: number): [number, number] {
  const cos = Math.cos(one.turn);
  const sin = Math.sin(one.turn);
  return [one.x + u * cos - v * sin, one.y - (u * sin + v * cos)];
}

/** Un sol : sa hauteur ; un mur (jusqu'à `top`) n'arrête que ce qui est plus bas */
export interface IsletSpot {
  h: number;
  wall: boolean;
}

/** La pente douce de 0 à 1, plate aux deux bouts */
export const soft = (t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

// ---- La tortue géante ----

export const TURTLE = {
  /** Sa carapace : demi-longueur, demi-largeur ; elle s'enfonce sous l'eau au-delà */
  a: 176,
  b: 138,
  top: 32,
  foot: -6,
  /** Son dos se soulève de tant (px), en tant de temps (ms) */
  breath: 1.5,
  breathTime: 6500,
  head: { u: 214, v: 0, r: 23, top: 30 },
  palm: { u: -34, v: 26, r: 4 },
} as const;

/** Sa respiration (px, autour de 0) */
export const turtleBreath = (time: number): number =>
  TURTLE.breath * Math.sin((time / TURTLE.breathTime) * Math.PI * 2);

/** Sa carapace, sans sa respiration ; NaN au-delà */
export function shellHeight(u: number, v: number): number {
  const d = Math.hypot(u / TURTLE.a, v / TURTLE.b);
  if (d >= 1) {
    return Number.NaN;
  }
  const dome = Math.cos((d * Math.PI) / 2) ** 2;
  return TURTLE.foot + (TURTLE.top - TURTLE.foot) * dome;
}

const inside = (
  u: number,
  v: number,
  disc: { u: number; v: number; r: number }
) => Math.hypot(u - disc.u, v - disc.v) < disc.r;

function turtle(u: number, v: number, level: number, time: number) {
  const { head, palm } = TURTLE;
  if (inside(u, v, head) && level < head.top) {
    return { h: 0, wall: true };
  }
  const h = shellHeight(u, v);
  if (Number.isNaN(h)) {
    return null;
  }
  return {
    h: h + turtleBreath(time),
    wall: inside(u, v, palm) && level < TURTLE.top + 26,
  };
}

// ---- L'épave du galion ----

export const GALLEON = {
  /** De sa proue éventrée (on y entre) à sa poupe */
  bow: -150,
  stern: 165,
  /** Sa coque : demi-largeur au milieu, épaisseur, hauteur du bord */
  half: 48,
  hull: 7,
  rail: 34,
  /** Le trou dans son flanc gauche : on en sort */
  breach: [16, 74] as const,
  /** Le fond de cale au sec, la rampe vers la dunette, la dunette */
  hold: 3,
  dry: [-70, -10] as const,
  ramp: [58, 142] as const,
  poop: 27,
  /** Le bord de la rampe : de l'autre côté, la cache du coffre */
  nook: 4,
  bulkhead: 136,
  chest: { u: 116, v: 25, r: 8 },
  mast: { u: -24, v: 0, r: 5, top: 96 },
  rocks: [
    { u: -120, v: 82, r: 17, top: 20 },
    { u: 96, v: -92, r: 20, top: 26 },
    { u: 176, v: 74, r: 14, top: 14 },
  ],
} as const;

/** La demi-largeur de sa coque (px), resserrée à la proue et à la poupe */
export function hullHalf(u: number): number {
  const fore = Math.max(0, -u - 40) / 110;
  const aft = Math.max(0, u - 60) / 105;
  return GALLEON.half - 15 * fore * fore - 9 * aft * aft;
}

function galleonFloor(u: number, v: number): number {
  const { hold, dry, ramp, poop, nook, bulkhead } = GALLEON;
  if (u > bulkhead || v < nook) {
    const up = (u - ramp[0]) / (ramp[1] - ramp[0]);
    if (up > 0) {
      return hold + (poop - hold) * Math.min(1, up);
    }
  }
  return -6 + (hold + 6) * soft((u - dry[0]) / (dry[1] - dry[0]));
}

function galleon(u: number, v: number, level: number): IsletSpot | null {
  const { bow, stern, hull, rail, breach, mast, chest, rocks, hold } = GALLEON;
  for (const rock of rocks) {
    if (inside(u, v, rock) && level < rock.top) {
      return { h: 0, wall: true };
    }
  }
  if (u < bow || u > stern) {
    return null;
  }
  const half = hullHalf(u);
  const side = Math.abs(v) - half;
  const open = v > 0 && u > breach[0] && u < breach[1];
  if (open && side >= 0) {
    // (par la brèche : le sable descend vers la mer)
    const h = hold - 0.3 * side;
    return h > -8 ? { h, wall: false } : null;
  }
  if (side >= hull) {
    return null;
  }
  if (side >= 0) {
    const top = Math.max(rail, u > GALLEON.ramp[1] ? GALLEON.poop + 8 : 0);
    return level < top
      ? { h: Math.max(0, galleonFloor(u, v)), wall: true }
      : null;
  }
  const h = galleonFloor(u, v);
  return {
    h,
    wall:
      (inside(u, v, mast) && level < mast.top) ||
      (inside(u, v, chest) && level < hold + 9),
  };
}

// ---- Le phare éteint ----

export const LIGHTHOUSE = {
  /** Son rocher : plat jusque-là, puis en pente jusqu'à la mer */
  flat: 94,
  shore: 172,
  ground: 14,
  /** Sa tour */
  tower: 26,
  /** Sa rampe : son rayon, sa demi-largeur, son parapet, ses tours */
  ramp: { r: 53, half: 13, rim: 3, turns: 2.5, from: -Math.PI / 2 },
  /** Sa galerie : on roule sous la lampe */
  gallery: 96,
  deck: 42,
  /** Sous la lampe, d'aussi près : il se rallume */
  light: 17,
  lamp: 122,
} as const;

function lighthouse(u: number, v: number, level: number): IsletSpot | null {
  const r = Math.hypot(u, v);
  const { flat, shore, ground, tower, gallery } = LIGHTHOUSE;
  if (r >= shore) {
    return null;
  }
  return {
    h: ground - (ground + 6) * soft((r - flat) / (shore - flat)),
    wall: r < tower && level < gallery - 6,
  };
}

/** Un point de sa rampe, `t` de 0 (le rocher) à 1 (la galerie) */
export function rampPoint(t: number): [number, number, number] {
  const { ramp, ground, gallery } = LIGHTHOUSE;
  const angle = ramp.from + t * ramp.turns * Math.PI * 2;
  // (son dernier dixième s'enroule vers la lampe, à plat)
  const last = Math.max(0, (t - 0.9) / 0.1);
  const r = ramp.r - (ramp.r - 22) * soft(last);
  const h = ground + (gallery - ground) * soft2(t / 0.92);
  return [Math.cos(angle) * r, Math.sin(angle) * r, h];
}

/** De 0 à 1 d'une pente égale, arrondie seulement à ses deux bouts */
function soft2(t: number): number {
  const k = Math.min(1, Math.max(0, t));
  const e = 0.06;
  const slope = 1 / (1 - e);
  if (k < e) {
    return (slope * k * k) / (2 * e);
  }
  if (k > 1 - e) {
    return 1 - (slope * (1 - k) ** 2) / (2 * e);
  }
  return slope * (k - e / 2);
}

const RAMP_POINTS = 64;

/** La rampe et la galerie, en étages du terrain (hub-platforms.ts) */
export function lighthouseDecks(): {
  decks: IslandDeck[];
  platforms: IslandSurface[];
} {
  const one = islet("phare");
  const { ramp, deck, gallery } = LIGHTHOUSE;
  const line = Array.from({ length: RAMP_POINTS + 1 }, (_, k) => {
    const [u, v, h] = rampPoint(k / RAMP_POINTS);
    const [x, y] = fromIslet(one, u, v);
    return [x, y, h] as [number, number, number];
  });
  // (ses parapets : pas à son pied ni sur la galerie, où l'on entre et sort)
  const railed = Math.floor(RAMP_POINTS * 0.86);
  const cell = 6;
  const cols = 2 * Math.ceil(deck / cell) + 1;
  const mid = (cols - 1) / 2;
  const heights = Array.from({ length: cols * cols }, (_, k) => {
    const i = (k % cols) - mid;
    const j = Math.floor(k / cols) - mid;
    return Math.hypot(i, j) * cell <= deck ? gallery : null;
  });
  return {
    decks: [
      {
        id: "phare-rampe",
        style: "helix",
        half: ramp.half,
        rim: ramp.rim,
        line,
        rails: [[3, railed, 3]],
        piers: [],
      },
    ],
    platforms: [
      { x: one.x - mid * cell, y: one.y - mid * cell, cell, cols, heights },
    ],
  };
}

// ---- L'atoll aux champignons ----

/** Un champignon : son chapeau (rayon, dessus), l'élan qu'il donne (px par tick) */
export interface Cap {
  u: number;
  v: number;
  r: number;
  top: number;
  launch: number;
  /** Le champignon visé : à combien de px, combien plus haut */
  leap?: readonly [number, number];
  /** Son pied : un mur sous le chapeau (0 : posé sur le sable) */
  stem: number;
  hue: number;
}

const round = (a: number, r: number) => ({
  u: Math.cos(a) * r,
  v: Math.sin(a) * r,
});

export const ATOLL = {
  /** Le milieu de son anneau de sable, sa demi-largeur, son dessus */
  ring: 194,
  half: 58,
  top: 7,
  /** Ses deux passes : on entre dans le lagon à flot */
  gaps: [0.3, 3.7] as const,
  gapHalf: 0.25,
  caps: [
    // (trois sur le sable, d'où l'on s'élance vers le grand du milieu)
    ...[1.35, 2.75, 5.1].map((a, k) => ({
      ...round(a, 178),
      r: 21,
      top: 9,
      launch: 1.5,
      leap: [178, 27],
      stem: 0,
      hue: k,
    })),
    { u: 0, v: 0, r: 48, top: 36, launch: 2.2, stem: 13, hue: 0 },
    // (quatre dans le lagon, vers celui du milieu ; la course des vagues passe entre)
    ...[1.25, 2.3, 4.6, 5.55].map((a, k) => ({
      ...round(a, 104),
      r: 25,
      top: 22,
      launch: 1.6,
      leap: [104, 14],
      stem: 7,
      hue: k + 1,
    })),
  ] as readonly Cap[],
  palms: [0.75, 1.9, 2.35, 3.2, 4.3, 4.75, 5.65].map((a) => ({
    ...round(a, 206),
    r: 3.5,
  })),
} as const;

/** L'écart entre deux angles (0..π) */
const apart = (a: number, b: number) =>
  Math.abs(
    ((((a - b) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI
  );

/** Le sable de l'atoll (sous l'eau : le lagon, les passes, le large) */
export function sandHeight(u: number, v: number): number {
  const r = Math.hypot(u, v);
  const { ring, half, top, gaps, gapHalf } = ATOLL;
  const bank = soft(1.25 * (1 - Math.abs(r - ring) / half));
  const a = Math.atan2(v, u);
  let gate = 1;
  for (const gap of gaps) {
    gate = Math.min(gate, soft((apart(a, gap) - gapHalf) / 0.14));
  }
  return -7 + (top + 7) * bank * gate;
}

/** Le chapeau sous un kart à cette hauteur (`level`), null : aucun */
export function capAt(u: number, v: number, level: number): Cap | null {
  for (const cap of ATOLL.caps) {
    if (inside(u, v, cap) && level > cap.top - 6) {
      return cap;
    }
  }
  return null;
}

/** Le dessus bombé d'un chapeau à `d` px de son milieu */
export const capHeight = (cap: Cap, d: number): number =>
  cap.top - (cap.stem > 0 ? 4 : 5) * (d / cap.r) ** 2;

function atoll(u: number, v: number, level: number): IsletSpot | null {
  const cap = capAt(u, v, level);
  const sand = sandHeight(u, v);
  if (cap) {
    const h = capHeight(cap, Math.hypot(u - cap.u, v - cap.v));
    return { h: Math.max(h, sand), wall: false };
  }
  const wall =
    ATOLL.caps.some(
      (one) => one.stem > 0 && inside(u, v, { ...one, r: one.stem })
    ) ||
    (level < 26 && ATOLL.palms.some((palm) => inside(u, v, palm)));
  return wall || sand > -7
    ? { h: wall ? Math.max(0, sand) : sand, wall }
    : null;
}

// ---- Leur sol ----

const SHAPES: Record<
  IsletId,
  (u: number, v: number, level: number, time: number) => IsletSpot | null
> = { tortue: turtle, galion: galleon, phare: lighthouse, atoll };

/** La chute d'un kart en l'air (px par tick²), celle de RacerService */
const GRAVITY = 0.022;

/** Le sol des îlots pour le terrain du kart (TunnelTerrain.islets) */
export class IsletGround {
  /** Leur temps (ms) : avance avec les pas du jeu, s'arrête avec la pause */
  time = 0;
  /** Des murs posés sur l'eau le temps d'une course (la coque des vagues) */
  walls: ((x: number, y: number) => boolean) | null = null;
  /** Le sol sous le pêcheur (islet-folk.ts) */
  folkGround = 0;

  /** `seaAt` : la surface de la mer là, vagues comprises (px) */
  constructor(private readonly seaAt: (x: number, y: number) => number) {}

  /** L'îlot dont (x, y) est proche, s'il y en a un */
  near(x: number, y: number): Islet | null {
    for (const one of ISLETS) {
      const dx = x - one.x;
      const dy = y - one.y;
      if (dx * dx + dy * dy < one.reach * one.reach) {
        return one;
      }
    }
    return null;
  }

  /**
   * Leur sol en (x, y) pour un kart à la hauteur `level` ; null : la mer (aussi là où
   * elle couvre le sable : la plage continue la vague)
   */
  at(x: number, y: number, level: number): IsletSpot | null {
    // (le pêcheur sur sa plage : on ne lui passe pas au travers)
    if (Math.hypot(x - FISHERMAN.x, y - FISHERMAN.y) < 5) {
      return { h: this.folkGround, wall: true };
    }
    if (this.walls?.(x, y)) {
      return { h: 0, wall: true };
    }
    const one = this.near(x, y);
    if (!one) {
      return null;
    }
    const [u, v] = toIslet(one, x, y);
    const height = Number.isNaN(level) ? 0 : level;
    const spot = SHAPES[one.id](u, v, height, this.time);
    return spot && (spot.wall || spot.h > this.seaAt(x, y)) ? spot : null;
  }

  /**
   * L'élan d'un champignon sous un kart posé là (px par tick), 0 : aucun. Réglé sur
   * sa vitesse : à fond ou au ralenti, il retombe sur le champignon suivant
   */
  launchAt(x: number, y: number, level: number, speed = 0): number {
    const one = this.near(x, y);
    if (one?.id !== "atoll") {
      return 0;
    }
    const [u, v] = toIslet(one, x, y);
    const cap = capAt(u, v, level);
    if (!cap?.leap || speed <= 0) {
      return cap?.launch ?? 0;
    }
    const [far, rise] = cap.leap;
    const ticks = far / speed;
    const launch = rise / ticks + (GRAVITY * ticks) / 2;
    return Math.min(2.4, Math.max(0.9, launch));
  }
}

// ---- Leurs secrets ----

/** Ce qui s'y fait une fois pour toutes (la sauvegarde : islet.service.ts) */
export type IsletSecret = "oeil" | "coffre" | "lumiere" | "rebond";
export const ISLET_SECRETS: readonly {
  id: IsletSecret;
  islet: IsletId;
  coins: number;
}[] = [
  { id: "oeil", islet: "tortue", coins: 50 },
  { id: "coffre", islet: "galion", coins: 200 },
  { id: "lumiere", islet: "phare", coins: 100 },
  { id: "rebond", islet: "atoll", coins: 100 },
];

/** Arrêté devant sa tête aussi longtemps (ms), elle ouvre l'œil */
export const EYE_WAIT = 900;
const EYE_REACH = 75;
const STILL = 0.25;
/** Le coffre s'ouvre d'aussi près (px, de son milieu) */
const CHEST_REACH = 27;

/** Le secret qu'un kart fait en ce lieu, null : aucun */
export function secretAt(
  x: number,
  y: number,
  h: number,
  speed: number
): IsletSecret | null {
  for (const one of ISLETS) {
    if (Math.hypot(x - one.x, y - one.y) > one.reach + 80) {
      continue;
    }
    const [u, v] = toIslet(one, x, y);
    const { head } = TURTLE;
    const { chest, hold } = GALLEON;
    if (
      one.id === "tortue" &&
      Math.abs(speed) < STILL &&
      u > head.u - 40 &&
      Math.hypot(u - head.u, v - head.v) < EYE_REACH
    ) {
      return "oeil";
    }
    if (
      one.id === "galion" &&
      h < hold + 12 &&
      Math.hypot(u - chest.u, v - chest.v) < CHEST_REACH
    ) {
      return "coffre";
    }
    if (
      one.id === "phare" &&
      h > LIGHTHOUSE.gallery - 5 &&
      Math.hypot(u, v) < LIGHTHOUSE.light
    ) {
      return "lumiere";
    }
    if (one.id === "atoll" && h > 34 && capAt(u, v, h)?.stem === 13) {
      return "rebond";
    }
  }
  return null;
}
