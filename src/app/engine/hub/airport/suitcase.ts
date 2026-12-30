import { LEVEL } from "./airport-layout";

/**
 * LA VALISE FUGUEUSE, la petite quête d'Odette Plumard : sa valise à roulettes file entre les
 * avions. Elle suit des lignes libres du tarmac, détale quand le kart approche, puis
 * s'essouffle ; touchée deux fois elle s'échappe encore, la troisième elle est prise. Rendue,
 * elle s'ouvre : trois poules pédalaient dedans. Pure, rien d'alloué par pas.
 */

export interface Rolling {
  x: number;
  y: number;
  h: number;
  /** Où elle va (rad, monde : 0 vers le nord, + vers l'ouest) */
  turn: number;
}

/** Les colonnes et les rangées du tarmac, entre les avions garés (px de la carte) */
const WEST = 636;
const EAST = 898;
const ROWS = [13_100, 13_276, 13_496, 13_694, 13_890] as const;
/** Ses carrefours : deux par rangée, à l'ouest puis à l'est */
export const CROSSINGS: readonly (readonly [number, number])[] = ROWS.flatMap(
  (y) => [[WEST, y] as const, [EAST, y] as const]
);
/** De chacun, où l'on peut aller tout droit */
export const WAYS: readonly (readonly number[])[] = CROSSINGS.map((_, k) => [
  k ^ 1,
  ...(k >= 2 ? [k - 2] : []),
  ...(k + 2 < CROSSINGS.length ? [k + 2] : []),
]);

export const TOUCHES = 3;
/** On la touche d'aussi loin (px) ; elle a peur d'aussi loin */
export const TOUCH = 19;
const SCARED = 230;
/** Ses vitesses (px/s) : en promenade, en fuite, essoufflée, juste échappée */
const STROLL = 34;
const DASH = 150;
const TIRED = 48;
const BOLT = 225;
/** Elle détale tant de temps, puis souffle ; échappée, on ne la reprend pas aussitôt (s) */
const BREATH = 2.7;
const REST = 2.6;
const FREE = 1.3;
/** Rendue : elle s'ouvre, les poules sortent, courent autour d'elle, rentrent (s) */
export const OPENING = 0.9;
export const RUN = 13;
export const SHOW = OPENING * 2 + RUN;

export class Suitcase {
  /** À attraper maintenant : la quête est prise */
  open = false;
  /** Rendue un jour : elle attend sagement près d'Odette */
  home = false;
  touched = 0;
  readonly at: Rolling = { x: EAST, y: ROWS[2], h: LEVEL, turn: 0 };
  /** Sa vitesse (px/s) : ses roues, ses cahots */
  speed = 0;
  /** Essoufflée, juste échappée : son dessin */
  tired = false;
  /** Depuis quand elle est ouverte (s) ; -1 : fermée */
  show = -1;
  private from = 5;
  private to = 4;
  private run = 0;
  private rest = 0;
  private free = 0;

  constructor(
    private readonly place: Readonly<Rolling>,
    private readonly aboard = { back: 1, up: 5.3 }
  ) {}

  get left(): number {
    return TOUCHES - this.touched;
  }

  /** La quête prise, en cours, laissée ; `all` : elle est déjà à bord ; `home` : rendue */
  sync(open: boolean, all: boolean, home: boolean) {
    // (chez Odette ou à bord, elle repart de l'aérogare ; sinon, de là où elle est)
    if (open !== this.open && (this.home || this.left === 0)) {
      this.settle();
    }
    this.home = home;
    if (open !== this.open) {
      this.open = open;
      this.touched = 0;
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

  /** Le kart la touche ? Le combientième coup (0..2) ; -1 : non */
  grab(x: number, y: number, h: number): number {
    const { at } = this;
    if (
      !this.open ||
      this.free > 0 ||
      this.touched >= TOUCHES ||
      Math.abs(h - at.h) > 16 ||
      Math.hypot(at.x - x, at.y - y) > TOUCH
    ) {
      return -1;
    }
    this.touched++;
    this.free = FREE;
    this.run = BREATH;
    this.rest = 0;
    return this.touched - 1;
  }

  /** Où elle est ; null : à bord */
  nearest(): Rolling | null {
    return this.touched < TOUCHES ? this.at : null;
  }

  /** Une image (s) : le kart, et vers où il regarde (degrés du kart) */
  move(dt: number, x: number, y: number, h: number, rotation: number) {
    const { at, place } = this;
    if (this.show >= 0) {
      this.show += dt;
      if (this.show >= SHOW) {
        this.show = -1;
      }
    }
    if (this.home && !this.open) {
      at.x = place.x;
      at.y = place.y;
      at.h = place.h;
      at.turn = place.turn;
      this.speed = 0;
      return;
    }
    if (this.touched >= TOUCHES) {
      // (sur la tête du pilote)
      const a = (rotation * Math.PI) / 180;
      at.x = x - Math.sin(a) * this.aboard.back;
      at.y = y - Math.cos(a) * this.aboard.back;
      at.h = h + this.aboard.up;
      at.turn = a + Math.PI;
      this.speed = 0;
      return;
    }
    at.h = LEVEL;
    this.flee(dt, x, y);
  }

  private settle() {
    [this.from, this.to] = [5, 4];
    [this.at.x, this.at.y] = CROSSINGS[this.from];
    this.at.h = LEVEL;
    this.run = this.rest = this.free = this.speed = 0;
  }

  private flee(dt: number, x: number, y: number) {
    const { at } = this;
    const away = Math.hypot(at.x - x, at.y - y);
    const scared = this.open && away < SCARED;
    this.free = Math.max(0, this.free - dt);
    if (this.rest > 0) {
      this.rest -= dt;
      this.run = this.rest > 0 ? 0 : BREATH;
    } else if (scared) {
      this.run -= dt;
      if (this.run <= 0) {
        this.rest = REST;
      }
    } else {
      this.run = BREATH;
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
    this.speed += (want - this.speed) * Math.min(1, dt * 7);
    // (le kart lui barre la route, et il est plus près devant que derrière : demi-tour)
    const [bx, by] = CROSSINGS[this.to];
    const long = Math.hypot(bx - at.x, by - at.y);
    if (scared && long > 1) {
      const ahead =
        ((x - at.x) * (bx - at.x) + (y - at.y) * (by - at.y)) / long;
      if (ahead > away * 0.72 && away < SCARED * 0.7) {
        [this.from, this.to] = [this.to, this.from];
      }
    }
    let step = this.speed * dt;
    for (let turns = 0; turns < 3 && step > 0; turns++) {
      const [tx, ty] = CROSSINGS[this.to];
      const gap = Math.hypot(tx - at.x, ty - at.y);
      if (gap > step) {
        at.x += ((tx - at.x) / gap) * step;
        at.y += ((ty - at.y) / gap) * step;
        this.face(at.x - tx, at.y - ty, dt);
        return;
      }
      at.x = tx;
      at.y = ty;
      step -= gap;
      this.choose(x, y, scared);
    }
  }

  /** Au carrefour : le plus loin du kart ; en promenade, elle suit son chemin */
  private choose(x: number, y: number, scared: boolean) {
    const here = this.to;
    let best = -Infinity;
    let next = this.from;
    for (const k of WAYS[here]) {
      const [cx, cy] = CROSSINGS[k];
      const [mx, my] = [(cx + this.at.x) / 2, (cy + this.at.y) / 2];
      const back = k === this.from ? 1 : 0;
      const value = scared
        ? Math.min(
            Math.hypot(cx - x, cy - y),
            Math.hypot(mx - x, my - y) * 1.6
          ) -
          back * 60
        : ((here * 3 + k * 5) % 7) - back * 20;
      if (value > best) {
        best = value;
        next = k;
      }
    }
    this.from = here;
    this.to = next;
  }

  private face(dx: number, dy: number, dt: number) {
    const want = Math.atan2(dx, dy);
    const gap = Math.atan2(
      Math.sin(want - this.at.turn),
      Math.cos(want - this.at.turn)
    );
    this.at.turn += gap * Math.min(1, dt * 12);
  }
}
