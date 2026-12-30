import { Racer } from "../models/racer";
import { hitCenter, hitRadius, kartMass } from "../race/kart-bumps";
import { bumpTaken } from "../race/talents";
import { MAX_SPEED_BASE } from "../services/driver.service";

/**
 * Le mode Destruction, ses règles seules (destruction.ts les joue) : ce que fait un choc
 * entre deux karts (sa force, la zone touchée, le tête-à-queue), ce que chaque zone
 * abîmée enlève au kart, les points. Rien d'affiché ici, rien d'alloué par pas hors
 * d'un choc.
 */

export type WreckZone = "front" | "back" | "left" | "right";
export const WRECK_ZONES: readonly WreckZone[] = [
  "front",
  "back",
  "left",
  "right",
];

/** Les dégâts d'un kart : chaque zone de 0 (neuve) à 1 (finie), la surchauffe à 1 : abandon */
export type Wear = Record<WreckZone, number> & { heat: number };

export const newWear = (): Wear => ({
  front: 0,
  back: 0,
  left: 0,
  right: 0,
  heat: 0,
});

/** Une vitesse d'approche plus faible (part de la vitesse de pointe) : un frôlement */
export const FORCE_LEAST = 0.22;
/** Ce qu'un choc à pleine vitesse (force 1) abîme, au plus par choc */
const WEAR = 0.4;
const WEAR_MOST = 0.5;
/** Celui qui fonce encaisse bien moins que celui qu'il touche */
const STRIKER_SPARED = 0.8;
/** Le coffre encaisse : il s'abîme bien moins que l'avant ou qu'un flanc */
const ZONE_WEAR: Record<WreckZone, number> = {
  front: 1,
  back: 0.4,
  left: 1,
  right: 1,
};
/** Un flanc touché : cette part va tout de suite au moteur, juste derrière */
const FLANK_ENGINE = 0.35;
/** Une zone finie : le reste passe au moteur, pour cette part */
const SPILL = 0.6;
/** Le choc vient de face (de dos) au-dessus de ce cosinus, de côté en dessous */
const END_ON = 0.62;

/**
 * Le kart touché glisse : sa vitesse (px par pas) à la force 1, au plus ; ce qu'il en
 * reste à chaque pas. En tout vingt fois la première : trois à quatre longueurs de kart
 */
const SHOVE = 2.5;
export const SHOVE_MOST = 3.4;
export const SHOVE_FADE = 0.95;

/** Le tête-à-queue : degrés par pas pour une force et un bras de levier de 1 */
const YAW = 17;
export const YAW_MOST = 24;
/** Ce qu'il en reste à chaque pas */
export const YAW_FADE = 0.94;
/** Plus lent (degrés par pas) : le pilote a de nouveau son volant */
export const YAW_FREE = 2;

/** Les points : un choc (force 1, seul à foncer), un tête-à-queue, une épave, la manche */
const HIT_POINTS = 10;
export const SPIN_POINTS = { 90: 20, 180: 45, 360: 100 } as const;
export type SpinTurn = keyof typeof SPIN_POINTS;
export const WRECK_POINTS = 30;
export const ROUND_POINTS = 100;

/** Le radiateur fuit à partir de cet avant-là ; crevé, il tient ce temps (ms) */
export const LEAK_FROM = 0.6;
const HEAT_TIME = 9000;

/** Ce qu'un choc fait à un kart */
export interface Blow {
  /** Sa zone touchée */
  zone: WreckZone;
  /** Ce qu'elle perd (0..1) */
  wear: number;
  /** Son tête-à-queue : degrés par pas (positif : vers sa gauche) */
  yaw: number;
  /** Sa part de l'élan (0..1) : celui qui fonce */
  share: number;
  /** Où il est poussé : px par pas, sur la carte */
  shoveX: number;
  shoveY: number;
}

export interface Impact {
  /** La vitesse d'approche, sur la vitesse de pointe (deux karts de face : 2) */
  force: number;
  a: Blow;
  b: Blow;
}

/** La zone d'un kart touchée par ce qui est dans la direction (nx, ny), de longueur 1 */
export function zoneToward(angle: number, nx: number, ny: number): WreckZone {
  const along = nx * Math.sin(angle) + ny * Math.cos(angle);
  if (along > END_ON) {
    return "front";
  }
  if (along < -END_ON) {
    return "back";
  }
  // (l'angle grandit vers la gauche)
  return nx * Math.cos(angle) - ny * Math.sin(angle) > 0 ? "left" : "right";
}

/**
 * Le levier d'un choc : poussé dans la direction (ux, uy) au point touché, dans la
 * direction (nx, ny) de son milieu ; 0 en plein centre, vers 1 au coin
 */
function lever(
  racer: Racer,
  nx: number,
  ny: number,
  ux: number,
  uy: number
): number {
  const reach = hitRadius(racer, nx, ny, 1) / racer.hitHalfLength;
  return (ux * ny - uy * nx) * reach;
}

/** Le choc de deux karts qui se touchent (null : ils se frôlent ou s'éloignent) */
export function impactOf(a: Racer, b: Racer): Impact | null {
  const from = hitCenter(a);
  const to = hitCenter(b);
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  if (dist === 0) {
    return null;
  }
  const nx = (to.x - from.x) / dist;
  const ny = (to.y - from.y) / dist;
  const ax = Math.sin(a.angle) * a.speed;
  const ay = Math.cos(a.angle) * a.speed;
  const bx = Math.sin(b.angle) * b.speed;
  const by = Math.cos(b.angle) * b.speed;
  // (chacun vers l'autre)
  const pushA = Math.max(0, ax * nx + ay * ny);
  const pushB = Math.max(0, -(bx * nx + by * ny));
  const closing = (ax - bx) * nx + (ay - by) * ny;
  const force = closing / (MAX_SPEED_BASE / a.difficulty);
  if (force < FORCE_LEAST) {
    return null;
  }
  const drive = pushA + pushB || 1;
  const rel = Math.hypot(ax - bx, ay - by) || 1;
  const ux = (ax - bx) / rel;
  const uy = (ay - by) / rel;
  const mass = kartMass(a) + kartMass(b);
  const blow = (
    racer: Racer,
    other: Racer,
    tx: number,
    ty: number,
    fx: number,
    fy: number,
    share: number
  ): Blow => {
    const zone = zoneToward(racer.angle, tx, ty);
    const turn =
      YAW *
      force *
      lever(racer, tx, ty, fx, fy) *
      ((2 * kartMass(other)) / mass);
    // (vers là où va l'élan, et loin du point touché : dévié, pas seulement repoussé)
    const wx = fx - tx;
    const wy = fy - ty;
    const shove =
      Math.min(
        SHOVE_MOST,
        SHOVE *
          force ** 1.5 *
          (1 - share) *
          ((2 * kartMass(other)) / mass) *
          bumpTaken(racer, kartMass(racer), other, kartMass(other))
      ) / (Math.hypot(wx, wy) || 1);
    return {
      zone,
      shoveX: wx * shove,
      shoveY: wy * shove,
      wear: Math.min(
        WEAR_MOST,
        WEAR * force * ZONE_WEAR[zone] * (1 - STRIKER_SPARED * share)
      ),
      yaw: Math.max(-YAW_MOST, Math.min(YAW_MOST, turn)),
      share,
    };
  };
  return {
    force,
    a: blow(a, b, nx, ny, -ux, -uy, pushA / drive),
    b: blow(b, a, -nx, -ny, ux, uy, pushB / drive),
  };
}

/** Les points d'un choc pour un kart : à sa part de l'élan (0 : il l'a subi) */
export function hitPoints(force: number, share: number): number {
  return share < 0.15 ? 0 : Math.max(1, Math.round(force * share * HIT_POINTS));
}

/** Le tête-à-queue compté pour un kart tourné de tant de degrés (null : trop peu) */
export function spinTurn(degrees: number): SpinTurn | null {
  const turned = Math.abs(degrees);
  if (turned >= 310) {
    return 360;
  }
  if (turned >= 150) {
    return 180;
  }
  return turned >= 75 ? 90 : null;
}

/**
 * Une zone abîmée ; finie, le reste passe au moteur (l'avant). Un flanc le touche dès
 * le premier choc
 */
export function wearOut(wear: Wear, zone: WreckZone, amount: number) {
  const over = Math.max(0, wear[zone] + amount - 1);
  wear[zone] = Math.min(1, wear[zone] + amount);
  if (zone === "front") {
    return;
  }
  const flank = zone === "back" ? 0 : (amount - over) * FLANK_ENGINE;
  wear.front = Math.min(1, wear.front + flank + over * SPILL);
}

/**
 * L'état du moteur, pour sa fumée : 0 bon (aucune), 1 touché (blanche), 2 à moitié
 * (grise), 3 il va lâcher (noire)
 */
export type EngineState = 0 | 1 | 2 | 3;
export function engineState({ front, heat }: Wear): EngineState {
  if (front >= 0.9 || heat >= 0.35) {
    return 3;
  }
  if (front >= 0.45 || heat >= 0.08) {
    return 2;
  }
  return front >= 0.1 || heat > 0 ? 1 : 0;
}

/** Un pas de `ms` : le radiateur percé chauffe, d'autant plus vite qu'il l'est */
export function heatUp(wear: Wear, ms: number) {
  if (wear.front >= LEAK_FROM) {
    const leak = 0.25 + (0.75 * (wear.front - LEAK_FROM)) / (1 - LEAK_FROM);
    wear.heat = Math.min(1, wear.heat + (leak * ms) / HEAT_TIME);
  }
}

/** L'usure de tout le kart (0..1) */
export function wornOut(wear: Wear): number {
  return (wear.front + wear.back + wear.left + wear.right) / 4;
}

/** Sa vitesse de pointe : abîmé, puis en surchauffe, il traîne */
export function wornPace(wear: Wear): number {
  return 1 - 0.32 * wornOut(wear) - 0.12 * wear.heat;
}

/** Sa direction qui tire vers le côté le plus abîmé : degrés par pas à pleine vitesse */
export function wornPull(wear: Wear): number {
  return 0.55 * (wear.left - wear.right);
}

/** Sa boîte qui lâche : le moteur coupé un instant, de plus en plus long */
const GEAR_FROM = 0.45;
const GEAR_EVERY = 2600;
export function gearSlips(wear: Wear, clock: number): boolean {
  const worn = wornOut(wear);
  return worn > GEAR_FROM && clock % GEAR_EVERY < 200 + 500 * worn;
}
