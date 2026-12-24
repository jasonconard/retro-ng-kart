import type { Point } from "../../models/point";
import type { IslandDeck } from "../hub-platforms";
import type { BossArena } from "./boss-catalog";

/**
 * La Grève aux Fantômes, au bout du désert, et son galion échoué : l'arène du Capitaine
 * fantôme (« Le littoral »). Le navire est cassé en deux : sa coque ouverte sert de rampe,
 * du sable jusqu'au grand pont ; au bout, le château arrière, où se tient le Capitaine.
 * Il est là en balade aussi : on monte sur son pont, on ne traverse pas sa coque.
 * tools/hub/ghost_beach.py aplanit la grève et y mène un sentier (ghost-ship.spec.ts
 * compare les nombres). Pur.
 *
 * Deux repères : (u, v) depuis le milieu de l'arène, v vers là où le kart entre en
 * regardant, u à sa droite ; (s, t) le long du navire, s depuis le pied de la rampe vers
 * la poupe, t vers la plage (sa batterie est de ce côté). Hauteurs z au-dessus du sable.
 */

export const CAPITAINE_ID = "capitaine";

export const CAPITAINE_ARENA: BossArena = {
  id: CAPITAINE_ID,
  name: "Le Capitaine fantôme",
  zone: "cote",
  x: 14_780,
  y: 18_720,
  radius: 310,
  // (du sentier des Nomades vers la mer, le galion devant)
  direction: 15,
  floor: 7,
};

/** Une arène : son milieu, le cap du kart qui entre (degrés) */
export type ShipFrame = Point & { direction?: number };

const DEG = Math.PI / 180;

export function fromFrame(frame: ShipFrame, u: number, v: number): Point {
  const a = (frame.direction ?? 0) * DEG;
  return {
    x: frame.x - u * Math.cos(a) + v * Math.sin(a),
    y: frame.y + u * Math.sin(a) + v * Math.cos(a),
  };
}

export function toFrame(
  frame: ShipFrame,
  x: number,
  y: number
): { u: number; v: number } {
  const a = (frame.direction ?? 0) * DEG;
  const dx = x - frame.x;
  const dy = y - frame.y;
  return {
    u: -dx * Math.cos(a) + dy * Math.sin(a),
    v: dx * Math.sin(a) + dy * Math.cos(a),
  };
}

/** Le pied de la rampe, le sens de la quille (depuis v, vers u), en degrés */
export const FOOT = { u: -208, v: 32 } as const;
export const KEEL = 60;
const AU = Math.sin(KEEL * DEG);
const AV = Math.cos(KEEL * DEG);

/** La rampe, le grand pont, le château : jusqu'où ils vont (s) */
export const RAMP_LONG = 150;
export const DECK_END = 380;
export const STERN = 435;
/** Le pont où l'on roule, la coque (demi-largeurs) ; leurs hauteurs */
export const DECK_HALF = 56;
export const HULL_HALF = 66;
export const DECK_Z = 42;
export const CASTLE_Z = 74;
const RAIL = 4;
/** Un kart plus haut que le bord, à tant près, est dessus */
const STEP = 7;
/** La rampe : ses deux bouts adoucis (part de sa longueur) */
const SOFT = 0.16;

/** La grille spectrale en bas de la rampe, fermée tant qu'il est hors de portée (s) */
export const GATE = { from: 27, to: 37 } as const;

/** Les sabords de la batterie : leur place (s), leur hauteur */
export const PORTS: readonly number[] = [172, 210, 248, 286, 324, 362];
export const PORT_Z = 25;
/** Il est là, sur le château, quand il commande */
export const HELM = { s: 402, t: 0 } as const;

export const alongShip = (s: number, t: number): { u: number; v: number } => ({
  u: FOOT.u + s * AU + t * AV,
  v: FOOT.v + s * AV - t * AU,
});

export function ofShip(u: number, v: number): { s: number; t: number } {
  const du = u - FOOT.u;
  const dv = v - FOOT.v;
  return { s: du * AU + dv * AV, t: du * AV - dv * AU };
}

/** Un point du navire sur la carte */
export function shipPoint(frame: ShipFrame, s: number, t: number): Point {
  const { u, v } = alongShip(s, t);
  return fromFrame(frame, u, v);
}

/** Un point de la carte, vu du navire */
export function onShip(
  frame: ShipFrame,
  x: number,
  y: number
): { s: number; t: number } {
  const { u, v } = toFrame(frame, x, y);
  return ofShip(u, v);
}

/** Le cap (rad, vers (sin, cos)) de la rampe vers la poupe */
export const keelWay = (frame: ShipFrame): number => {
  const { x: x0, y: y0 } = shipPoint(frame, 0, 0);
  const { x, y } = shipPoint(frame, 1, 0);
  return Math.atan2(x - x0, y - y0);
};

/** La hauteur du pont, s px après le pied de la rampe */
export function deckZ(s: number): number {
  const p = Math.min(1, Math.max(0, s / RAMP_LONG));
  const top = 1 - SOFT;
  if (p < SOFT) {
    return (DECK_Z * p * p) / (2 * SOFT * top);
  }
  if (p > top) {
    return DECK_Z * (1 - (1 - p) ** 2 / (2 * SOFT * top));
  }
  return (DECK_Z * (p - SOFT / 2)) / top;
}

/** Sur la rampe ou le pont (z : la hauteur au-dessus du sable) ; null : non */
export function aboard(
  frame: ShipFrame,
  x: number,
  y: number,
  z: number
): { s: number; t: number } | null {
  const at = onShip(frame, x, y);
  return at.s > 0 &&
    at.s < DECK_END + 4 &&
    Math.abs(at.t) < HULL_HALF &&
    z > 5 &&
    z > deckZ(at.s) - STEP
    ? at
    : null;
}

/** La coque et le château arrêtent un kart à cette hauteur (z au-dessus du sable) */
export function shipWall(
  frame: ShipFrame,
  x: number,
  y: number,
  z: number
): boolean {
  const dx = x - frame.x;
  const dy = y - frame.y;
  if (dx * dx + dy * dy > 360 * 360) {
    return false;
  }
  const { s, t } = onShip(frame, x, y);
  const out = Math.abs(t);
  if (s < 0 || s > STERN + 5 || out > HULL_HALF + 5) {
    return false;
  }
  if (s > DECK_END - 5) {
    return z < CASTLE_Z - STEP;
  }
  return z < deckZ(s) - STEP;
}

/** Le mur, pour un kart venu de `from` : pris dedans, il en sort */
export function shipBlocks(
  frame: ShipFrame,
  from: Point,
  x: number,
  y: number,
  z: number
): boolean {
  return shipWall(frame, x, y, z) && !shipWall(frame, from.x, from.y, z);
}

/** Dans la grille, en travers du pied de la rampe */
export function inGate(frame: ShipFrame, x: number, y: number): boolean {
  const { s, t } = onShip(frame, x, y);
  return s > GATE.from && s < GATE.to && Math.abs(t) < HULL_HALF;
}

const POINTS = 38;

/** Le pont, de la rampe au château, comme ceux de l'île (hub-platforms.ts) */
export function shipDeck(arena: BossArena = CAPITAINE_ARENA): IslandDeck {
  const floor = arena.floor ?? 0;
  return {
    id: "galion-fantome",
    style: "trestle",
    half: DECK_HALF,
    rim: RAIL,
    line: Array.from({ length: POINTS + 1 }, (_, k) => {
      const s = (k / POINTS) * DECK_END;
      const { x, y } = shipPoint(arena, s, 0);
      return [x, y, floor + deckZ(s)] as [number, number, number];
    }),
    // (ouvert au pied, où l'on entre)
    rails: [[3, POINTS, 3]],
    piers: [],
  };
}

/** Les caisses du combat (u, v), sur la plage, loin de la coque */
const BOXES: readonly (readonly [number, number])[] = [
  [-150, -70],
  [-20, -55],
  [110, 10],
  [225, 60],
  [-90, -165],
  [40, -150],
  [160, -90],
  [70, -245],
];
export const ghostBoxes = (arena: ShipFrame): Point[] =>
  BOXES.map(([u, v]) => fromFrame(arena, u, v));

/** L'anneau où l'aimant repose le kart : sur la plage (son milieu, son rayon) */
export const BEACH = { u: 40, v: -110, r: 105 } as const;

/** L'entrée du combat : devant la batterie, sur la plage */
const door = (arena: BossArena): NonNullable<BossArena["door"]> => ({
  ...fromFrame(arena, 20, -70),
  h: arena.floor ?? 7,
  r: 42,
});

/** Les arènes de l'île, la sienne comprise (une carte pas encore régénérée) */
export function withGhostShip(arenas: readonly BossArena[]): BossArena[] {
  const own = arenas.some((arena) => arena.id === CAPITAINE_ID)
    ? arenas
    : [...arenas, CAPITAINE_ARENA];
  return own.map((arena) =>
    arena.id === CAPITAINE_ID ? { ...arena, door: door(arena) } : arena
  );
}
