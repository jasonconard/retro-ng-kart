import { Difficulty } from "../../models/rules";
import type { DriveActions } from "../../models/racer";
import { MoveAction } from "../../models/racer";

/**
 * LA PLONGÉE (la capacité « plongee », abilities.ts) : la conduite sous l'eau. Pur :
 * ni three.js, ni service, rien d'alloué par pas. Le grand fond (hub/deep/) et la fin
 * du combat du Kraken s'en servent.
 *
 * Les touches de toujours (clavier, manette, tactile) :
 * - accélérer, freiner et reculer, tourner : comme à terre, avec l'inertie de l'eau ;
 * - SAUT GARDÉ : le kart monte ; relâché : il redescend doucement jusqu'au fond, où il
 *   roule. Pas de limite d'air ici (une règle de jeu l'ajoute si elle en veut une) ;
 * - PIQUER GARDÉ (C au clavier, LB à la manette, le bouton PIQUER au toucher) : il
 *   descend quatre fois plus vite, le nez vers le bas, et freine juste avant le fond ;
 *   les deux ensemble : il garde sa hauteur.
 *
 * S'en servir (un pas de physique : 1/60 s) :
 *
 *     const motion = diveMotion();                    // une fois, au plongeon
 *     const water: DiveWater = { surface: 0, floorAt: (x, y) => -120 };
 *     // à chaque pas, le `Racer` lui-même (x, y, h, rotation, heading, angle, speed) :
 *     diveKeys(this.controls.getAction(), keys);
 *     const event = diveStep(racer, motion, keys, water);
 *
 * Le repère est celui du jeu : x vers l'est, y vers le sud, h vers le haut (px de
 * carte) ; rotation 0 regarde +y, 90 regarde +x, tourner à droite la diminue.
 * `prevX`, `prevY`, `prevRotation` restent à celui qui dessine (comme à terre).
 */

/** La vitesse de croisière sous l'eau (px par pas) : plus lente qu'à terre */
export const DIVE_TOP = 1.25;
/** En marche arrière (part de la vitesse de pointe) */
export const DIVE_BACK = 0.4;
/** Les deux pédales : l'allure tenue (part), et ce qu'il tourne en plus */
export const DIVE_BRAKE = { hold: 0.45, turn: 1.5 } as const;
/** Part de l'écart à la vitesse voulue rattrapée par pas : élan, roue libre, frein */
export const DIVE_EASE = { push: 0.022, coast: 0.012, brake: 0.045 } as const;
/** La dérive (sa vitesse en travers) perdue par pas : il glisse dans les virages */
export const DIVE_SLIP = 0.05;
/** Il tourne au plus de ça (degrés par pas), et la part rattrapée par pas */
export const DIVE_TURN = { rate: 1.25, still: 0.6, ease: 0.12 } as const;
/** Il monte (saut gardé), il redescend (relâché) : px par pas */
export const DIVE_RISE = 0.62;
export const DIVE_SINK = 0.24;
/** Il pique (la touche gardée) : quatre fois plus vite qu'en se laissant couler */
export const DIVE_PLUNGE = 1.06;
/** En piqué, il freine sur les derniers px au-dessus du fond, jusqu'à cette part */
const FLOOR_EASE = 26;
const FLOOR_PACE = 0.2;
/** Leur élan : part de l'écart rattrapée par pas (la descente vient doucement) */
export const DIVE_LIFT_EASE = {
  up: 0.055,
  down: 0.02,
  plunge: 0.06,
  /** Le piqué relâché : il se redresse, plus vite qu'il ne se laisse couler */
  level: 0.05,
} as const;
/** Son toit reste à ça sous la surface (px) : il ne sort pas de l'eau tout seul */
export const DIVE_ROOF = 6;
/** La montée est freinée sur les derniers px sous la surface */
const ROOF_EASE = 14;
/** Une marche du fond plus haute que ça d'un coup est un mur (px) ; sinon il la suit */
export const DIVE_STEP = 3;
/** Le courant s'établit et tombe en douceur (part rattrapée par pas) */
export const DIVE_CURRENT_EASE = 0.05;
/** Un choc : une vitesse vers le mur au-delà de ça (px par pas), et ce qu'il en rend */
const BUMP_SPEED = 0.45;
const BUMP_BACK = 0.3;

/** Les touches sous l'eau */
export interface DiveKeys {
  forward: boolean;
  back: boolean;
  /** Les deux pédales : il tient une petite allure et tourne plus court */
  brakeTurn: boolean;
  left: boolean;
  right: boolean;
  up: boolean;
  /** Piquer vers le fond */
  down: boolean;
  /** Un stick : -1 à fond à gauche, 1 à droite (aucun : les touches, tout ou rien) */
  steer?: number;
}

/** Une vitesse de l'eau (px par pas) */
export interface DiveFlow {
  x: number;
  y: number;
  h: number;
}

/** L'eau où il plonge */
export interface DiveWater {
  /** La hauteur de la surface (px) */
  readonly surface: number;
  /** La hauteur du fond en (x, y) (px) */
  floorAt(x: number, y: number): number;
  /** Un mur à cette hauteur (un rocher, une coque, le bord de la zone) */
  solid?(x: number, y: number, h: number): boolean;
  /** Le courant là : à écrire dans `out` (à zéro en entrant), px par pas */
  current?(x: number, y: number, h: number, out: DiveFlow): void;
}

/** Ce que la plongée déplace : un `Racer` convient tel quel */
export interface DiveBody {
  x: number;
  y: number;
  h: number;
  prevH: number;
  rotation: number;
  heading: number;
  angle: number;
  speed: number;
}

/** L'élan du kart dans l'eau, gardé d'un pas à l'autre */
export interface DiveMotion {
  /** Sa vitesse dans l'eau (px par pas), sans le courant */
  vx: number;
  vy: number;
  vh: number;
  /** Sa vitesse de rotation (degrés par pas, > 0 : la rotation augmente) */
  turn: number;
  /** Le courant qui le porte (établi en douceur) */
  flow: DiveFlow;
  /** Il roule sur le fond ; il touche la surface */
  onFloor: boolean;
  atSurface: boolean;
}

/** Ce qui vient d'arriver (un seul par pas) : pour les sons et les bulles */
export type DiveEvent = "floor" | "surface" | "bump" | null;

export function diveMotion(): DiveMotion {
  return {
    vx: 0,
    vy: 0,
    vh: 0,
    turn: 0,
    flow: { x: 0, y: 0, h: 0 },
    onFloor: false,
    atSurface: false,
  };
}

/** Arrêté net (une arrivée, un repêchage) */
export function stopDive(motion: DiveMotion) {
  motion.vx = motion.vy = motion.vh = motion.turn = 0;
  motion.flow.x = motion.flow.y = motion.flow.h = 0;
  motion.onFloor = motion.atSurface = false;
}

export function noDiveKeys(): DiveKeys {
  return {
    forward: false,
    back: false,
    brakeTurn: false,
    left: false,
    right: false,
    up: false,
    down: false,
  };
}

/** Les actions du jeu (ControlsService.getAction) lues comme touches de plongée */
export function diveKeys(
  actions: DriveActions,
  out: DiveKeys = noDiveKeys()
): DiveKeys {
  out.forward = !!actions[MoveAction.go_forward];
  out.back = !!actions[MoveAction.go_backward];
  out.brakeTurn = !!actions[MoveAction.brake_turn];
  out.left = !!actions[MoveAction.turn_left];
  out.right = !!actions[MoveAction.turn_right];
  out.up = !!actions[MoveAction.jump];
  out.down = !!actions[MoveAction.dive];
  out.steer = actions.steer;
  return out;
}

const RAD = Math.PI / 180;
/** (réemployé à chaque pas : rien d'alloué) */
const asked: DiveFlow = { x: 0, y: 0, h: 0 };

/** Un passage libre à cette hauteur (le fond n'y monte pas d'une marche trop haute) */
function open(water: DiveWater, x: number, y: number, h: number): boolean {
  return water.floorAt(x, y) <= h + DIVE_STEP && !water.solid?.(x, y, h);
}

/** La vitesse voulue vers l'avant, et la part de l'écart rattrapée */
function wanted(keys: DiveKeys, along: number, top: number): [number, number] {
  if (keys.brakeTurn) {
    return [top * DIVE_BRAKE.hold, DIVE_EASE.push];
  }
  if (keys.back) {
    return [-top * DIVE_BACK, along > 0 ? DIVE_EASE.brake : DIVE_EASE.push];
  }
  return keys.forward ? [top, DIVE_EASE.push] : [0, DIVE_EASE.coast];
}

function steer(
  body: DiveBody,
  motion: DiveMotion,
  keys: DiveKeys,
  pace: number,
  nimble: number
) {
  let way = 0;
  if (keys.steer !== undefined) {
    way = -keys.steer;
  } else if (keys.left !== keys.right) {
    way = keys.left ? 1 : -1;
  }
  // (il pivote même arrêté : jamais coincé le nez contre un rocher)
  const reach = DIVE_TURN.still + (1 - DIVE_TURN.still) * Math.min(1, pace);
  const rate =
    DIVE_TURN.rate * nimble * reach * (keys.brakeTurn ? DIVE_BRAKE.turn : 1);
  motion.turn += (way * rate - motion.turn) * DIVE_TURN.ease;
  body.rotation = (body.rotation + motion.turn + 360) % 360;
}

/** La vitesse voulue en hauteur, et la part de l'écart rattrapée */
function wantedLift(
  keys: DiveKeys,
  vh: number,
  over: number,
  k: number
): [number, number] {
  if (keys.up && keys.down) {
    return [0, DIVE_LIFT_EASE.up];
  }
  if (keys.up) {
    return [DIVE_RISE * k, DIVE_LIFT_EASE.up];
  }
  if (keys.down) {
    // (freiné juste au-dessus du fond : il s'y pose, sans choc)
    const near = Math.max(FLOOR_PACE, Math.min(1, over / (FLOOR_EASE * k)));
    return [
      -DIVE_PLUNGE * k * near,
      near < 1 ? DIVE_LIFT_EASE.plunge * 2.5 : DIVE_LIFT_EASE.plunge,
    ];
  }
  const sink = -DIVE_SINK * k;
  return [sink, vh < sink ? DIVE_LIFT_EASE.level : DIVE_LIFT_EASE.down];
}

function lift(
  body: DiveBody,
  motion: DiveMotion,
  keys: DiveKeys,
  water: DiveWater,
  roof: number,
  k: number
) {
  const over = keys.down
    ? body.h - water.floorAt(body.x, body.y)
    : Number.POSITIVE_INFINITY;
  const wish = wantedLift(keys, motion.vh, over, k);
  let target = wish[0];
  const left = roof - body.h;
  if (target > 0 && left < ROOF_EASE) {
    target *= Math.max(0, left / ROOF_EASE);
  }
  motion.vh += (target - motion.vh) * wish[1];
}

/**
 * Plus vite en avant, plus vif en hauteur et en virage (mais moins que d'autant : le
 * virage s'élargit) : sa vitesse de pointe comptée en DIVE_TOP
 */
const livelier = (top: number) => Math.sqrt(top / DIVE_TOP);

/** La vitesse de pointe au grand fond, par cylindrée (px par pas) : la balade en 200cc */
export function deepTop(difficulty: Difficulty): number {
  switch (difficulty) {
    case Difficulty.cc50:
      return DIVE_TOP * 0.88;
    case Difficulty.cc150:
      return DIVE_TOP * 1.15;
    case Difficulty.cc200:
      return DIVE_TOP * 1.45;
    default:
      return DIVE_TOP;
  }
}

/**
 * Un pas sous l'eau : `body` avancé (jamais sous le fond, jamais au-dessus de la
 * surface, jamais dans un mur), son élan tenu dans `motion`. `top` : sa vitesse de
 * pointe (px par pas), qui l'aide aussi à virer et à monter (`livelier`). Rend ce qui
 * vient d'arriver
 */
export function diveStep(
  body: DiveBody,
  motion: DiveMotion,
  keys: DiveKeys,
  water: DiveWater,
  top = DIVE_TOP
): DiveEvent {
  body.prevH = body.h;
  const k = livelier(top);
  steer(body, motion, keys, Math.hypot(motion.vx, motion.vy) / top, k);
  const angle = body.rotation * RAD;
  const ax = Math.sin(angle);
  const ay = Math.cos(angle);
  // (sa vitesse partagée : le long de son nez, et en travers)
  let along = motion.vx * ax + motion.vy * ay;
  let aside = motion.vx * ay - motion.vy * ax;
  const [target, ease] = wanted(keys, along, top);
  along += (target - along) * ease;
  aside -= aside * DIVE_SLIP;
  motion.vx = ax * along + ay * aside;
  motion.vy = ay * along - ax * aside;

  asked.x = asked.y = asked.h = 0;
  water.current?.(body.x, body.y, body.h, asked);
  const flow = motion.flow;
  flow.x += (asked.x - flow.x) * DIVE_CURRENT_EASE;
  flow.y += (asked.y - flow.y) * DIVE_CURRENT_EASE;
  flow.h += (asked.h - flow.h) * DIVE_CURRENT_EASE;

  const roof = water.surface - DIVE_ROOF;
  lift(body, motion, keys, water, roof, k);

  // En avant : tout droit, sinon le long du mur (un axe après l'autre)
  let event: DiveEvent = null;
  const pace = Math.hypot(motion.vx, motion.vy);
  const nx = body.x + motion.vx + flow.x;
  const ny = body.y + motion.vy + flow.y;
  // (déjà dans un mur, posé là ou rattrapé par lui : il peut toujours en sortir)
  const free = !!water.solid?.(body.x, body.y, body.h);
  if (free || open(water, nx, ny, body.h)) {
    body.x = nx;
    body.y = ny;
  } else if (open(water, nx, body.y, body.h)) {
    body.x = nx;
    event = Math.abs(motion.vy) > BUMP_SPEED ? "bump" : null;
    motion.vy *= event ? -BUMP_BACK : 0.5;
  } else if (open(water, body.x, ny, body.h)) {
    body.y = ny;
    event = Math.abs(motion.vx) > BUMP_SPEED ? "bump" : null;
    motion.vx *= event ? -BUMP_BACK : 0.5;
  } else {
    motion.vx *= -BUMP_BACK;
    motion.vy *= -BUMP_BACK;
    if (pace > BUMP_SPEED) {
      event = "bump";
    }
  }

  // En hauteur : entre le fond et la surface
  const h = body.h + motion.vh + flow.h;
  const floor = water.floorAt(body.x, body.y);
  const wasOnFloor = motion.onFloor;
  const wasAtSurface = motion.atSurface;
  motion.onFloor = false;
  if (h <= floor) {
    // (un fond qui monte le soulève : il le suit)
    motion.onFloor = true;
    body.h = floor;
    motion.vh = Math.max(0, motion.vh);
    event ??= wasOnFloor ? null : "floor";
  } else if (h >= roof) {
    body.h = Math.max(floor, roof);
    motion.vh = Math.min(0, motion.vh);
  } else if (!free && water.solid?.(body.x, body.y, h)) {
    // (une voûte au-dessus, un pont en dessous)
    motion.vh = 0;
  } else {
    body.h = h;
  }
  motion.atSurface = body.h > roof - 1;
  if (motion.atSurface && !wasAtSurface) {
    event ??= "surface";
  }

  body.speed = motion.vx * ax + motion.vy * ay;
  body.angle =
    pace > 0.02 && body.speed > 0 ? Math.atan2(motion.vx, motion.vy) : angle;
  body.heading = (((body.angle / RAD) % 360) + 360) % 360;
  return event;
}

/** Son inclinaison montrée (rad) : le nez dans le sens de la montée, penché en virage */
export function divePitch(motion: DiveMotion): number {
  const ahead = Math.max(0.5, Math.hypot(motion.vx, motion.vy));
  const pitch = motion.onFloor ? 0 : Math.atan2(motion.vh, ahead) * 0.7;
  // (en piqué, le nez plonge davantage)
  return Math.max(-0.62, Math.min(0.45, pitch));
}

/** (positif : son côté gauche monte ; un virage à gauche le baisse) */
export function diveRoll(motion: DiveMotion): number {
  return motion.onFloor ? 0 : (-motion.turn / DIVE_TURN.rate) * 0.22;
}
