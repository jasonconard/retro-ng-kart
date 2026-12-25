import { TREASURES, type Treasure, TREASURE_COINS } from "./treasures";

/**
 * La chasse aux trésors légendaires, sans dessin ni son : ce qu'un pas du kart déclenche.
 * Les lampions d'une épreuve se touchent dans l'ordre qu'on veut ; le premier lance le
 * temps, le dernier lève la cloche jusqu'à ce qu'on parte. Rien d'alloué par pas.
 */

export interface HuntKart {
  x: number;
  y: number;
  h: number;
}

export type HuntEvent =
  | { kind: "near" | "open" | "lost"; treasure: Treasure }
  | { kind: "light"; treasure: Treasure; count: number }
  | { kind: "found"; treasure: Treasure; coins: number };

/** La lueur et le son commencent là (px) ; plus loin, on l'a quitté */
export const GLOW_REACH = 170;
const LEFT = 420;
/** Un lampion se touche d'aussi près */
export const LIGHT_REACH = 20;
const LIGHT_TALL = 26;
/** Une épreuve ratée se reprend après (s) */
const REST = 1;
const STEP = 1 / 60;

export class TreasureHunt {
  /** L'épreuve en cours, ou ouverte */
  trial: Treasure | null = null;
  /** Ses lampions touchés (un bit chacun), le temps qui reste (s) */
  touched = 0;
  left = 0;
  /** La cloche levée */
  open = false;
  private rest = 0;
  private close: Treasure | null = null;

  constructor(private readonly has: (id: string) => boolean) {}

  /** Son objet est là, aux yeux du kart (`lit` : la lanterne spectrale brûle) */
  shown(one: Treasure, lit: boolean): boolean {
    return !this.has(one.id) && (!one.ghost || lit);
  }

  /** Sous cloche : l'épreuve n'est pas faite */
  locked(one: Treasure): boolean {
    return !!one.lights && !(this.open && this.trial === one);
  }

  lightOn(one: Treasure, k: number): boolean {
    return this.trial === one && (this.touched & (1 << k)) !== 0;
  }

  /** Un pas en balade ; null : rien de neuf */
  tick(kart: HuntKart, lit: boolean): HuntEvent | null {
    this.rest = Math.max(0, this.rest - STEP);
    if (this.trial) {
      const late = this.clock(kart, this.trial, lit);
      if (late) {
        return late;
      }
    }
    let near: Treasure | null = null;
    for (const one of TREASURES) {
      if (
        Math.abs(one.x - kart.x) > LEFT ||
        Math.abs(one.y - kart.y) > LEFT ||
        !this.shown(one, lit)
      ) {
        continue;
      }
      const away = Math.hypot(one.x - kart.x, one.y - kart.y);
      const level = Math.abs(one.z - kart.h) < one.tall;
      if (level && away < one.reach && !this.locked(one)) {
        this.reset();
        return { kind: "found", treasure: one, coins: TREASURE_COINS };
      }
      const light = this.touch(kart, one);
      if (light) {
        return light;
      }
      if (away < GLOW_REACH || (one === this.close && away < LEFT)) {
        near = one;
      }
    }
    if (near === this.close) {
      return null;
    }
    this.close = near;
    return near && { kind: "near", treasure: near };
  }

  private clock(kart: HuntKart, one: Treasure, lit: boolean): HuntEvent | null {
    this.left -= STEP;
    const gone = Math.hypot(one.x - kart.x, one.y - kart.y) > LEFT;
    if (this.open ? !gone : this.left > 0 && !gone && this.shown(one, lit)) {
      return null;
    }
    const lost = !this.open;
    this.reset();
    this.rest = REST;
    return lost ? { kind: "lost", treasure: one } : null;
  }

  private touch(kart: HuntKart, one: Treasure): HuntEvent | null {
    const { lights } = one;
    if (!lights || !this.locked(one) || this.rest > 0) {
      return null;
    }
    for (let k = 0; k < lights.at.length; k++) {
      const [x, y, z] = lights.at[k];
      if (
        Math.hypot(x - kart.x, y - kart.y) > LIGHT_REACH ||
        Math.abs(z - kart.h) > LIGHT_TALL ||
        this.lightOn(one, k)
      ) {
        continue;
      }
      if (this.trial !== one) {
        this.trial = one;
        this.touched = 0;
        this.left = lights.time;
      }
      this.touched |= 1 << k;
      let count = 0;
      for (let n = 0; n < lights.at.length; n++) {
        count += (this.touched >> n) & 1;
      }
      this.open = count === lights.at.length;
      return this.open
        ? { kind: "open", treasure: one }
        : { kind: "light", treasure: one, count };
    }
    return null;
  }

  /** L'épreuve oubliée (emmené ailleurs, en course) */
  reset() {
    this.trial = null;
    this.touched = 0;
    this.left = 0;
    this.open = false;
    this.close = null;
  }
}

/** Ce qu'on lit près d'un indice */
export const CLUE_OPEN = 58;
export const CLUE_SHUT = 84;

/** L'indice à lire (un habitant, lui, parle : hub-talk.ts) : celui déjà ouvert le reste un peu plus loin (null : aucun) */
export function clueNear(
  { x, y, h }: HuntKart,
  open: string | null
): Treasure | null {
  for (const one of TREASURES) {
    const { clue } = one;
    if (clue.kind === "habitant") {
      continue;
    }
    const reach = one.id === open ? CLUE_SHUT : CLUE_OPEN;
    if (
      Math.abs(clue.x - x) < reach &&
      Math.abs(clue.y - y) < reach &&
      Math.hypot(clue.x - x, clue.y - y) < reach &&
      Math.abs(clue.z - h) < 30
    ) {
      return one;
    }
  }
  return null;
}
