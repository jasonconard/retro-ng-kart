import { HALL } from "../airport/airport-layout";
import { MID as CAMP } from "../balloons/balloons-layout";
import { MID as LAGOON } from "../bayou/bayou-layout";
import { WHEEL } from "../fair/fair-layout";
import { MAESTRO } from "../frogs/frogs-layout";
import { OWL } from "../canopy/canopy-layout";
import { LIGHTHOUSE } from "../eastcoast/black-layout";
import { MID } from "../meteorite/meteorite-layout";
import { YARD } from "../stadium/stadium-layout";
import { WAY } from "../torii/torii-layout";
import type { GameSoundId } from "./game-sounds";

/**
 * Les sons des lieux de l'île (docs/nuit/2026-12-28-sons-lieux.md), choisis à l'oreille par le
 * joueur : leurs airs (une seule prise, plus haute ou plus basse) et leur signature, un seul
 * son de temps en temps, tout près. Les airs sont ceux de la page d'écoute
 * (tools/sfx/game-sounds-11.json et -12.json, `tune`). Pur.
 */

/** Les airs, en demi-tons au-dessus de la prise */
export const TUNES = {
  /** Le xylophone : ses lames montent, puis redescendent */
  "grenouilles-lame": [0, 2, 4, 7, 9, 12, 14, 16],
  "grenouilles-tambour": [0, 3, 5, 7, 12],
  /** Les cloches : l'air se déroule, dans quelque ordre qu'on les prenne */
  "toriis-cloche": [7, 8, 7, 3, 2, 3, 0],
  "perche-cloche": [0, 4, 7, 9, 7, 4, 12],
  /** Le cratère : les passages de l'Ascension, les éclats pris dans le même envol */
  "cratere-passage": [0, 2, 4, 7, 12],
  "cratere-eclat": [0, 4, 7],
} as const satisfies Partial<Record<GameSoundId, readonly number[]>>;

/** La vitesse de la prise pour la note `k` de son air (au-delà : la dernière) */
export function noteRate(id: keyof typeof TUNES, k: number): number {
  const tune = TUNES[id];
  return 2 ** (tune[Math.max(0, Math.min(tune.length - 1, k))] / 12);
}

/** La vitesse de la lame `bar` du xylophone : l'air monte et redescend le long des rondins */
export function barRate(bar: number): number {
  const last = TUNES["grenouilles-lame"].length - 1;
  const k = bar % (2 * last);
  return noteRate("grenouilles-lame", k > last ? 2 * last - k : k);
}

/** La signature d'un lieu : d'où elle vient, sa portée (px), l'écart entre deux (s) */
export interface SiteCall {
  id: GameSoundId;
  spots: readonly (readonly [number, number])[];
  reach: number;
  every: [number, number];
}

const EVERY: [number, number] = [20, 40];

export const SITE_CALLS: readonly SiteCall[] = [
  {
    id: "grenouilles-chant",
    spots: [[MAESTRO.x, MAESTRO.y]],
    reach: 420,
    every: EVERY,
  },
  { id: "foire-roue", spots: [[WHEEL.x, WHEEL.y]], reach: 380, every: EVERY },
  {
    id: "toriis-vent",
    spots: WAY.map(([x, y]) => [x, y] as const),
    reach: 260,
    every: EVERY,
  },
  { id: "perche-hibou", spots: [[OWL.x, OWL.y]], reach: 520, every: EVERY },
  {
    id: "noire-corne",
    spots: [[LIGHTHOUSE.x, LIGHTHOUSE.y]],
    reach: 1100,
    every: EVERY,
  },
  { id: "cratere-lieu", spots: [[MID.x, MID.y]], reach: 640, every: EVERY },
  // (l'aérogare est longue : trois haut-parleurs)
  {
    id: "air-annonce",
    spots: [-250, 0, 250].map((v) => [HALL.x, HALL.y + v] as const),
    reach: 340,
    every: EVERY,
  },
  {
    id: "stade-casse",
    spots: [[(YARD.x0 + YARD.x1) / 2, (YARD.y0 + YARD.y1) / 2]],
    reach: 480,
    every: EVERY,
  },
  {
    id: "ballon-bruleur",
    spots: [[CAMP.x, CAMP.y]],
    reach: 560,
    every: EVERY,
  },
  { id: "bayou-lieu", spots: [[LAGOON.x, LAGOON.y]], reach: 560, every: EVERY },
];

/** Ses sons se chargent quand le kart approche d'autant de plus que sa portée (px) */
const AHEAD = 600;

/** De (x, y) à la source la plus proche de ce lieu (px) */
export function siteAway({ spots }: SiteCall, x: number, y: number): number {
  let least = Infinity;
  for (const [sx, sy] of spots) {
    least = Math.min(least, Math.hypot(sx - x, sy - y));
  }
  return least;
}

/** Le kart arrive bientôt à ce lieu : la famille de ses sons (« foire »), sinon null */
export function siteAhead(call: SiteCall, x: number, y: number): string | null {
  return siteAway(call, x, y) < call.reach + AHEAD
    ? call.id.slice(0, call.id.indexOf("-"))
    : null;
}
