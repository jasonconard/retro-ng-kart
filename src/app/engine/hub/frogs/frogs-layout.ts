import type { Racer } from "../../models/racer";
import { nearest, smooth } from "../canopy/canopy-layout";
import type { IslandDeck } from "../hub-platforms";
import ground from "./frogs-ground.json";

/**
 * LE GRAND ORCHESTRE DES GRENOUILLES, au milieu du marais du sud : un chef géant sur sa souche,
 * au milieu d'une fosse d'eau peu profonde, quatre musiciens autour, cinq tambours-nénuphars
 * qui lancent le kart de l'un à l'autre, un long xylophone de rondins qui y mène, une passerelle
 * basse, un kiosque à lampions. La vase, les mares, les sentiers et le marais semé :
 * tools/hub/frog_orchestra.py, les mêmes nombres (frogs-ground.json : des écarts depuis le
 * milieu de la fosse, x vers l'est, y vers le sud). Pur : px de la carte, hauteurs au-dessus
 * de la mer. Dessin : frogs-models.ts, frogs-view.ts ; roulé sur la vraie île : frogs.spec.ts.
 */

type Point3 = [number, number, number];

const [CX, CY] = ground.center;
export const PIT = { x: CX, y: CY } as const;
export const LEVEL = ground.level;
export const WATER = ground.pools[0].top;
export const GROUND = ground;
export const onMap = (x: number, y: number): [number, number] => [
  CX + x,
  CY + y,
];
/** Où on le trouve : entre les musiciens et la fosse, sur la promenade */
export const FROGS_PLACE = { x: CX, y: CY - 160 } as const;

export interface FrogsWay {
  id: string;
  half: number;
  line: Point3[];
}
const way = (
  id: string,
  { half, way: by }: typeof ground.bridge
): FrogsWay => ({
  id,
  half,
  line: smooth(
    by.map(([x, y, z]) => [...onMap(x, y), z]),
    9
  ),
});
export const XYLOPHONE = way("grenouilles-xylophone", ground.xylophone);
export const BRIDGE = way("grenouilles-passerelle", ground.bridge);
export const FROGS_WAYS = [XYLOPHONE, BRIDGE] as const;

export const TRAILS = ground.trails.map((line) =>
  smooth(
    line.map(([x, y]) => [...onMap(x, y), 0]),
    22
  ).map(([x, y]) => [x, y] as const)
);

/**
 * Ce qui se roule au-dessus du sol (hub-tunnels.ts), bas : on y monte et on en descend aussi
 * par les côtés, sans garde-corps. frogs-models.ts le dessine : pas dans la liste de HubDecks
 */
export const frogsDecks = (): IslandDeck[] =>
  FROGS_WAYS.map(({ id, half, line }) => ({
    id,
    style: "trestle",
    half,
    rim: 2,
    line,
    rails: [],
    piers: [],
  }));

// ---- Les tambours ----

export interface Drum {
  x: number;
  y: number;
}
export const DRUMS: readonly Drum[] = ground.drums.map(([x, y]) => ({
  x: CX + x,
  y: CY + y,
}));
/** Le rayon qui lance (px) */
export const DRUM_R = 16;

// ---- Ce qui arrête ----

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
const { maestro, kiosk } = ground;
export const MAESTRO = post(maestro.x, maestro.y, maestro.r, maestro.tall);
export const PLAYERS = ground.players.map(({ what, x, y, z, size }) => ({
  ...post(x, y, 26 * size, 58 * size),
  what,
  z,
  size,
}));
export const KIOSK = post(kiosk.x, kiosk.y, kiosk.r, 60);
export const WILLOWS = ground.willows.map(([x, y, size]) => ({
  ...post(x, y, 3 * size, 40 * size),
  size,
}));
export const LAMPS = ground.lamps.map(([x, y]) => post(x, y, 1.6, 34));
export const BENCHES = ground.benches.map(([x, y, turn]) => ({
  ...post(x, y, 5, 7),
  turn,
}));
export const BOATS = ground.boats.map(([x, y, turn]) => ({
  ...post(x, y, 7, 5),
  turn,
}));
export const HOST = post(ground.host.x, ground.host.y, 3, 12);
const ROUNDS: readonly Round[] = [
  MAESTRO,
  ...PLAYERS,
  KIOSK,
  ...WILLOWS,
  ...LAMPS,
  ...BENCHES,
  ...BOATS,
];
const SKIN = 3;

/** Le terrier, dans l'étui de la contrebasse (progression/nooks.ts) */
export const CASE = {
  x: CX + ground.case.x,
  y: CY + ground.case.y,
  way: ground.case.way,
  base: LEVEL,
  /** Le dessus de l'étui, sa longueur avec le manche */
  tall: 5.6,
  long: 56,
} as const;

/** Quelque chose de plein, à cette hauteur ? */
export function frogsSolid(x: number, y: number, h: number): boolean {
  if (Math.abs(x - CX) > 480 || Math.abs(y - CY) > 380 || h > 150) {
    return false;
  }
  for (const one of ROUNDS) {
    if (h < one.top && Math.hypot(x - one.x, y - one.y) < one.r + SKIN) {
      return true;
    }
  }
  // L'étui, autour du terrier (qui a ses propres murs)
  const [u, v] = [Math.abs(x - CASE.x), y - CASE.y];
  return (
    h < LEVEL + CASE.tall &&
    v > 1 &&
    v < CASE.long &&
    u < (v < 36 ? 9 : 4) &&
    (u > 5.5 || v > 15.5)
  );
}

/** Le kart y entrerait (déjà dedans, il en sort) */
export const frogsBlocks = (
  racer: Pick<Racer, "x" | "y" | "h">,
  x: number,
  y: number
) => frogsSolid(x, y, racer.h) && !frogsSolid(racer.x, racer.y, racer.h);

/** La caméra ramenée devant un corps : la part du chemin (0..1) du kart à elle */
export function frogsClear(
  kart: { x: number; y: number; h: number },
  x: number,
  y: number
): number {
  if (Math.abs(kart.x - CX) > 620 || Math.abs(kart.y - CY) > 520) {
    return 1;
  }
  const steps = Math.max(1, Math.ceil(Math.hypot(x - kart.x, y - kart.y) / 2));
  for (let k = 1; k <= steps; k++) {
    const t = k / steps;
    const [px, py] = [kart.x + (x - kart.x) * t, kart.y + (y - kart.y) * t];
    // (les poteaux et les troncs sont minces : elle passe devant)
    const wide = [MAESTRO, KIOSK, ...PLAYERS].some(
      (one) =>
        kart.h + 14 * t < one.top &&
        Math.hypot(px - one.x, py - one.y) < one.r + SKIN
    );
    if (wide) {
      return Math.max(0.12, (k - 2.5) / steps);
    }
  }
  return 1;
}

/** Les emprises sans herbe (x0, y0, x1, y1) : le xylophone, le kiosque, les mares */
export const frogsGrassless = (): [number, number, number, number][] => [
  [CX - 445, CY - 230, CX - 225, CY + 165],
  [CX - 215, CY - 130, CX + 215, CY + 130],
  [CX + 320, CY - 102, CX + 404, CY - 18],
  [CX - 155, CY + 180, CX + 75, CY + 345],
];

/** Autour de la fosse : son nom à l'écran */
export const inFrogs = (x: number, y: number, h: number) =>
  h < 260 && ((x - CX + 20) / 500) ** 2 + ((y - CY) / 400) ** 2 < 1;

/** La touche du xylophone sous le kart (-1 : aucune) */
export function barUnder({ x, y, h }: Pick<Racer, "x" | "y" | "h">): number {
  if (Math.abs(x - CX + 335) > 120 || Math.abs(y - CY + 30) > 220) {
    return -1;
  }
  const { away, z, k } = nearest(XYLOPHONE.line, x, y);
  return away < XYLOPHONE.half && Math.abs(z - h) < 2.5 ? k : -1;
}
