import type { Clearing } from "../boss/mushroom-glade";
import type { Crag } from "../progression/climber";
import { MUSEUM } from "./museum-layout";

/**
 * L'AILE DES COUPES, contre la sortie est du Musée des Trésors : une cour ronde à ciel
 * ouvert que l'on traverse en kart. Un socle par coupe contre son mur (son trophée en
 * bronze, en argent ou en or), et au milieu la place d'honneur du champion. Repère :
 * (u, v) depuis son milieu, u vers l'est, v vers le SUD, hauteurs au-dessus du sol du
 * musée. Pur, sans three.js.
 */

export const WING = {
  x: MUSEUM.x + 178,
  y: MUSEUM.y,
  floor: MUSEUM.floor,
  terrace: 78,
  inner: 66,
  outer: 70,
  wall: 26,
  /** Ses deux passages, vers le musée et vers l'est : leur demi-largeur */
  half: 25,
} as const;

/** La place d'honneur, au milieu */
export const HONOUR = { r: 15, tall: 4 } as const;

export interface CupPlinth {
  /** La coupe (menu/catalog.ts, CUPS) */
  cup: string;
  a: number;
  u: number;
  v: number;
}

const RING = 54;
const at = (cup: string, degrees: number): CupPlinth => {
  const a = (degrees * Math.PI) / 180;
  return { cup, a, u: Math.cos(a) * RING, v: Math.sin(a) * RING };
};

/** Trois socles au nord, deux au sud, dans l'ordre où on les croise en sortant du musée */
export const CUP_PLINTHS: readonly CupPlinth[] = [
  at("neon", -134),
  at("wild", -90),
  at("galaxy", -46),
  at("mystery", 124),
  at("prestige", 56),
];
export const CUP_PLINTH = { r: 6.5, tall: 11 } as const;

/** La part du kart */
const BODY = 3.5;

export const onWing = (u: number, v: number) => ({
  x: WING.x + u,
  y: WING.y + v,
});

const near = (x: number, y: number, r: number) =>
  Math.abs(x - WING.x) < r && Math.abs(y - WING.y) < r;

/** Le mur, à `body` px de là (ouvert aux deux passages) */
function wallAt(x: number, y: number, body: number): boolean {
  const r = Math.hypot(x - WING.x, y - WING.y);
  return (
    r > WING.inner - body &&
    r < WING.outer + body &&
    Math.abs(y - WING.y) > WING.half - body
  );
}

/** Le mur, un socle ou la place d'honneur, à `body` px de là */
export function wingSolid(x: number, y: number, body = BODY): boolean {
  if (!near(x, y, WING.terrace)) {
    return false;
  }
  if (
    wallAt(x, y, body) ||
    Math.hypot(x - WING.x, y - WING.y) < HONOUR.r + body
  ) {
    return true;
  }
  for (const one of CUP_PLINTHS) {
    if (
      Math.hypot(x - WING.x - one.u, y - WING.y - one.v) <
      CUP_PLINTH.r + body
    ) {
      return true;
    }
  }
  return false;
}

/** Ce qui arrête un kart ; déjà dedans, il en sort. Par-dessus le mur, il passe */
export const wingBlocks = (
  kart: { x: number; y: number; h: number },
  x: number,
  y: number
): boolean =>
  near(x, y, WING.terrace) &&
  kart.h < WING.floor + WING.wall &&
  wingSolid(x, y) &&
  !wingSolid(kart.x, kart.y);

/** Entre ses murs */
export const inWing = (x: number, y: number, h: number): boolean =>
  near(x, y, WING.inner) &&
  Math.hypot(x - WING.x, y - WING.y) < WING.inner &&
  h > WING.floor - 12 &&
  h < WING.floor + WING.wall;

/** Ce que le kart a devant lui : la coupe d'un socle, « honneur », ou rien */
export function wingStand(x: number, y: number): string | null {
  let best: string | null = null;
  let least = 24;
  for (const one of CUP_PLINTHS) {
    const away = Math.hypot(x - WING.x - one.u, y - WING.y - one.v);
    if (away < least) {
      least = away;
      best = one.cup;
    }
  }
  if (!best && Math.hypot(x - WING.x, y - WING.y) < HONOUR.r + 10) {
    return "honneur";
  }
  return best;
}

export const wingCrags = (): Crag[] => [
  { kind: "round", x: WING.x, y: WING.y, r: WING.terrace, top: WING.floor },
];

export const WING_CLEARING: Clearing = {
  x: WING.x,
  y: WING.y,
  r: WING.terrace + 10,
};
export const WING_GRASSLESS: [number, number, number, number][] = [
  [
    WING.x - WING.terrace,
    WING.y - WING.terrace,
    WING.x + WING.terrace,
    WING.y + WING.terrace,
  ],
];

/** Un mur presse la caméra d'aussi près (px) */
const EYE_BODY = 3;

/** La caméra (dans la scène : y vers le nord) ramenée vers le kart, jamais dans le mur */
export function keepWingCamera(
  kart: { x: number; y: number; h: number },
  eye: { x: number; y: number; z: number }
) {
  if (
    !near(kart.x, kart.y, 160) ||
    kart.h < WING.floor - 12 ||
    kart.h > WING.floor + WING.wall ||
    eye.z > WING.floor + WING.wall + EYE_BODY
  ) {
    return;
  }
  const dx = eye.x - kart.x;
  const dy = -eye.y - kart.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 2));
  let k = 0;
  while (
    k < steps &&
    !wallAt(
      kart.x + (dx * (k + 1)) / steps,
      kart.y + (dy * (k + 1)) / steps,
      EYE_BODY
    )
  ) {
    k++;
  }
  eye.x = kart.x + (dx * k) / steps;
  eye.y = -(kart.y + (dy * k) / steps);
}
