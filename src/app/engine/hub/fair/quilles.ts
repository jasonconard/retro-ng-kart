import { PINS } from "./fair-layout";

/**
 * Les quilles géantes, pures : le kart renverse celles qu'il touche, chacune tombe dans le
 * sens du choc et entraîne ses voisines ; un moment après la dernière chute, on compte,
 * puis, le kart parti, elles se relèvent toutes.
 *
 * Frappée, une quille s'envole devant le kart, d'autant plus loin qu'il va vite : un petit
 * arc, un tour sur elle-même, un rebond, une glissade. Celles qu'une voisine renverse ne
 * font qu'un petit bond. Son vol ne compte pas : seul le choc fait tomber les autres.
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

/** Le poids d'une quille en l'air (px par pas²) ; l'air, le sol la freinent (par pas) */
const WEIGHT = 0.1;
const AIR = 0.95;
const FLOOR_DRAG = 0.86;
/** Frappée : sa part de la vitesse du kart ; en hauteur, un bond et sa part */
const PUSH = 1.1;
const HOP = 0.45;
const LIFT = 0.27;
/** La vitesse du kart (px par pas) au-delà de laquelle elle n'en prend pas plus */
const FASTEST = 2.6;
/** Au-dessus de cette vitesse, elle fait un tour entier avant de se coucher */
const TUMBLE = 1.4;
/** Ce que prend une quille renversée par sa voisine */
const NUDGE = 0.45;
const BOUNCE = 0.34;
/** Couchée (rad), un peu en pointe */
export const LYING = 1.42;
const STEP = 1000 / 60;

export interface Pin {
  x: number;
  y: number;
  /** Son vol : où elle en est de sa place (carte), au-dessus du sol, penchée (rad) */
  ox: number;
  oy: number;
  up: number;
  tilt: number;
  /** Sa vitesse (px par pas) ; combien elle se penche en tout, en combien de pas */
  vx: number;
  vy: number;
  vz: number;
  roll: number;
  air: number;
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
    ox: 0,
    oy: 0,
    up: 0,
    tilt: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    roll: 0,
    air: 1,
    since: -1,
    dx: 0,
    dy: 0,
    spent: false,
  }));
  /** Le kart en a renversé une à ce pas */
  struck = false;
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
    this.struck = false;
    const { time, pins } = this;
    const speed = Math.hypot(kart.vx, kart.vy);
    if (kart.over < TOP && speed > 0.1) {
      for (const pin of pins) {
        const [ox, oy] = [pin.x - kart.x, pin.y - kart.y];
        const away = Math.hypot(ox, oy);
        if (pin.since < 0 && away < TOUCH) {
          this.struck = true;
          this.fell(
            pin,
            kart.vx / speed + (0.75 * ox) / (away || 1),
            kart.vy / speed + (0.75 * oy) / (away || 1),
            Math.min(FASTEST, speed)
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
            pin.dy + side * 0.09 * pin.dx,
            Math.hypot(pin.vx, pin.vy) * NUDGE
          );
        }
      }
    }
    for (const pin of pins) {
      if (pin.since >= 0) {
        Quilles.fly(pin, dt / STEP, time - pin.since);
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

  /** Un pas de son vol (`steps` pas de 1/60 s), `age` ms après le choc */
  private static fly(pin: Pin, steps: number, age: number) {
    pin.ox += pin.vx * steps;
    pin.oy += pin.vy * steps;
    pin.vz -= WEIGHT * steps;
    pin.up += pin.vz * steps;
    if (pin.up <= 0) {
      pin.up = 0;
      pin.vz = pin.vz < -0.5 ? -pin.vz * BOUNCE : 0;
    }
    const drag = (pin.up > 0 ? AIR : FLOOR_DRAG) ** steps;
    pin.vx *= drag;
    pin.vy *= drag;
    const t = Math.min(1, age / pin.air);
    // (elle part d'un coup quand elle vole, elle bascule de plus en plus vite sinon)
    pin.tilt = pin.roll * (pin.roll > LYING ? t * (2 - t) : t * t);
  }

  /** Renversée vers (dx, dy), poussée à `force` px par pas */
  private fell(pin: Pin, dx: number, dy: number, force: number) {
    const long = Math.hypot(dx, dy) || 1;
    pin.since = this.time;
    pin.dx = dx / long;
    pin.dy = dy / long;
    pin.vx = pin.dx * force * PUSH;
    pin.vy = pin.dy * force * PUSH;
    pin.vz = Math.min(HOP, force) + force * LIFT;
    pin.roll = LYING + (force > TUMBLE ? Math.PI * 2 : 0);
    pin.air = Math.max(FALL, ((2 * pin.vz) / WEIGHT) * STEP);
    this.last = this.time;
    this.told = false;
  }

  reset() {
    for (const pin of this.pins) {
      pin.since = -1;
      pin.spent = false;
      pin.ox = pin.oy = pin.up = pin.tilt = 0;
      pin.vx = pin.vy = pin.vz = 0;
    }
    this.last = -1;
    this.told = false;
  }
}
