import type { Rolling } from "../airport/suitcase";
import { BANK, LANE, LEVEL, MID, RING, angleOf, polar } from "./bayou-layout";

/**
 * LE DENTIER DE L'ALLIGATOR, la petite quête de Gédéon Sourire : son dentier claque et
 * s'enfuit en sautillant autour de la lagune, entre les racines. Il détale quand le kart
 * approche, puis s'essouffle ; touché trois fois, il est pris. Rendu, Gédéon sourit. Trop.
 * Pur, rien d'alloué par pas.
 */
export const TOUCHES = 3;
export const TOUCH = 20;
const SCARED = 210;
/** px/s : en promenade, en fuite, essoufflé, juste échappé */
const STROLL = 30;
const DASH = 158;
const TIRED = 34;
const BOLT = 215;
const BREATH = 2.2;
const REST = 3.4;
const FREE = 1.2;
/** Rendu : il saute dans la bouche, puis Gédéon sourit à tout le monde (s) */
export const LEAP = 0.8;
export const SHOW = 9;

export class Denture {
  open = false;
  home = false;
  touched = 0;
  readonly at: Rolling = { x: 0, y: 0, h: LEVEL, turn: 0 };
  tired = false;
  show = -1;
  speed = 0;
  /** Où il en est de ses sauts (rad) */
  beat = 0;
  /** Autour du milieu (rad), son écart au milieu de la berge, son sens */
  private angle = -0.5;
  private way = 1;
  private run = BREATH;
  private rest = 0;
  private free = 0;

  constructor(private readonly mouth: Readonly<Rolling>) {
    this.place();
  }

  get left(): number {
    return TOUCHES - this.touched;
  }

  /** Dans la bouche de Gédéon : 0 pas encore … 1 un sourire trop large */
  get grin(): number {
    if (this.show >= 0) {
      return Math.min(1, Math.max(0, (this.show - LEAP) / 0.5));
    }
    return this.home && !this.open ? 0.8 : 0;
  }

  sync(open: boolean, all: boolean, home: boolean) {
    this.home = home;
    if (open !== this.open) {
      this.open = open;
      this.touched = 0;
      this.run = BREATH;
      this.rest = this.free = 0;
      if (open) {
        this.show = -1;
      }
    }
    if (open && all) {
      this.touched = TOUCHES;
    }
  }

  give() {
    this.open = false;
    this.home = true;
    this.touched = 0;
    this.show = 0;
  }

  grab(x: number, y: number, h: number): number {
    const { at } = this;
    if (
      !this.open ||
      this.free > 0 ||
      this.left === 0 ||
      Math.abs(h - LEVEL) > 16 ||
      Math.hypot(at.x - x, at.y - y) > TOUCH
    ) {
      return -1;
    }
    this.free = FREE;
    this.run = BREATH;
    this.rest = 0;
    // (il file de l'autre côté)
    this.way = -this.side(x, y);
    return this.touched++;
  }

  nearest(): Rolling | null {
    return this.left > 0 ? this.at : null;
  }

  /** De quel côté est le kart, le long de la berge */
  private side(x: number, y: number): number {
    const gap = (angleOf(x, y) * Math.PI) / 180 - this.angle;
    return Math.sin(gap) >= 0 ? 1 : -1;
  }

  move(dt: number, x: number, y: number, h: number, rotation: number) {
    const { at, mouth } = this;
    if (this.show >= 0) {
      this.show += dt;
      if (this.show >= SHOW) {
        this.show = -1;
      }
    }
    if (!this.open && (this.home || this.show >= 0)) {
      Object.assign(at, mouth);
      this.speed = 0;
      return;
    }
    if (this.left === 0) {
      const a = (rotation * Math.PI) / 180;
      at.x = x - Math.sin(a) * 4;
      at.y = y - Math.cos(a) * 4;
      at.h = h + 6;
      at.turn = a + Math.PI;
      this.beat += dt * 9;
      this.speed = 0;
      return;
    }
    this.flee(dt, x, y);
  }

  private flee(dt: number, x: number, y: number) {
    const { at } = this;
    const scared =
      this.open && Math.hypot(at.x - x, at.y - y) < SCARED && this.left > 0;
    this.free = Math.max(0, this.free - dt);
    if (this.rest > 0) {
      this.rest -= dt;
      this.run = BREATH;
    } else if (scared) {
      this.run -= dt;
      if (this.run <= 0) {
        this.rest = REST;
      }
    } else {
      // (hors de vue, il reprend son souffle, pas d'un coup)
      this.run = Math.min(BREATH, this.run + dt * 0.3);
    }
    this.tired = this.rest > 0;
    let want = STROLL;
    if (this.free > 0) {
      want = BOLT;
    } else if (this.tired) {
      want = TIRED;
    } else if (scared) {
      want = DASH;
    }
    if (scared && this.free <= 0) {
      this.way = -this.side(x, y);
    }
    this.speed += (want - this.speed) * Math.min(1, dt * 6);
    this.angle += ((this.way * this.speed) / LANE) * dt;
    this.beat += dt * (3 + this.speed * 0.075);
    this.place();
  }

  private place() {
    const { at } = this;
    // (entre les arbres : jamais dans un tronc)
    const degrees = (this.angle * 180) / Math.PI;
    const weave = Math.cos(((degrees - 15) * Math.PI) / 30) * 34;
    [at.x, at.y] = polar(degrees, LANE + weave);
    at.h = LEVEL;
    const dx = MID.x - at.x;
    const dy = MID.y - at.y;
    // (il regarde où il va)
    at.turn = Math.atan2(-dy * this.way, dx * this.way);
  }
}
export const onBank = (x: number, y: number) => {
  const d = Math.hypot(x - MID.x, y - MID.y);
  return d > BANK && d < RING;
};
