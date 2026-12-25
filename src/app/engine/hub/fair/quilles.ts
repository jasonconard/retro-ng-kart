import { PINS } from "./fair-layout";

/**
 * Les quilles géantes, pures : le kart renverse celles qu'il touche, chacune tombe dans le
 * sens du choc et entraîne ses voisines ; un moment après la dernière chute, on compte,
 * puis, le kart parti, elles se relèvent toutes.
 */

/** Le kart touche une quille d'aussi près (px, du milieu de l'un à celui de l'autre) */
const TOUCH = 5.6;
/** Une quille qui tombe couche ce qui est devant elle : jusque-là, large d'autant */
const REACH = 11;
const WIDE = 6.2;
/** ... passé ce temps (ms) ; couchée tout à fait en FALL */
const KNOCK = 130;
export const FALL = 420;
/** Le calme avant de compter, puis avant de les relever (ms), le kart à CLEAR px */
const COUNT = 900;
const RAISE = 4200;
const CLEAR = 46;
const TOP = 9;

export interface Pin {
  x: number;
  y: number;
  /** Quand elle est tombée (ms, -1 : debout), vers où (unitaire, carte) */
  since: number;
  dx: number;
  dy: number;
  spent: boolean;
}

export class Quilles {
  readonly pins: Pin[] = PINS.map(({ x, y }) => ({
    x,
    y,
    since: -1,
    dx: 0,
    dy: 0,
    spent: false,
  }));
  private time = 0;
  private last = -1;
  private told = false;

  get now(): number {
    return this.time;
  }

  get down(): number {
    return this.pins.reduce((n, pin) => n + (pin.since < 0 ? 0 : 1), 0);
  }

  /** Un pas : rend le compte des quilles couchées quand le calme est revenu, sinon null */
  tick(
    dt: number,
    kart: { x: number; y: number; vx: number; vy: number; over: number }
  ): number | null {
    this.time += dt;
    const { time, pins } = this;
    const speed = Math.hypot(kart.vx, kart.vy);
    if (kart.over < TOP && speed > 0.1) {
      for (const pin of pins) {
        const [ox, oy] = [pin.x - kart.x, pin.y - kart.y];
        const away = Math.hypot(ox, oy);
        if (pin.since < 0 && away < TOUCH) {
          this.fell(
            pin,
            kart.vx / speed + (0.75 * ox) / (away || 1),
            kart.vy / speed + (0.75 * oy) / (away || 1)
          );
        }
      }
    }
    for (const pin of pins) {
      if (pin.since < 0 || pin.spent || time - pin.since < KNOCK) {
        continue;
      }
      pin.spent = true;
      for (const other of pins) {
        const [ox, oy] = [other.x - pin.x, other.y - pin.y];
        const along = ox * pin.dx + oy * pin.dy;
        const side = ox * pin.dy - oy * pin.dx;
        if (
          other.since < 0 &&
          along > 0 &&
          along < REACH &&
          Math.abs(side) < WIDE
        ) {
          this.fell(
            other,
            pin.dx - side * 0.09 * pin.dy,
            pin.dy + side * 0.09 * pin.dx
          );
        }
      }
    }
    if (this.last < 0) {
      return null;
    }
    const calm = time - this.last;
    if (
      calm > RAISE &&
      Math.hypot(kart.x - pins[4].x, kart.y - pins[4].y) > CLEAR
    ) {
      this.reset();
      return null;
    }
    if (!this.told && calm > COUNT) {
      this.told = true;
      return this.down;
    }
    return null;
  }

  private fell(pin: Pin, dx: number, dy: number) {
    const long = Math.hypot(dx, dy) || 1;
    pin.since = this.time;
    pin.dx = dx / long;
    pin.dy = dy / long;
    this.last = this.time;
    this.told = false;
  }

  reset() {
    for (const pin of this.pins) {
      pin.since = -1;
      pin.spent = false;
    }
    this.last = -1;
    this.told = false;
  }
}
