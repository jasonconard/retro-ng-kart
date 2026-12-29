import { LEVEL, MID } from "./meteorite-layout";

/**
 * LA SOUPE EN ORBITE, la petite quête de Barnabé Binocle : son pain, sa cuillère et sa soupe
 * tournent lentement autour de la météorite ; on les attrape en sautant, ils suivent le
 * kart. Rendus, ils repartent, et Barnabé avec, pour un tour. Pur, rien d'alloué par pas.
 */

/** Une chose, ou quelqu'un : px de la carte, hauteur, cap (rad) */
export interface Afloat {
  x: number;
  y: number;
  h: number;
  turn: number;
}
interface Orbit {
  /** Loin de la météorite, haut au-dessus de la terrasse (px) */
  r: number;
  up: number;
  /** D'où il part, sa vitesse (rad, rad/s) */
  from: number;
  pace: number;
}
/** Le pain (un saut), la cuillère (un bon saut), la soupe (deux sauts) : hors des rochers */
export const ORBITS: readonly Orbit[] = [
  { r: 262, up: 30, from: 3.4, pace: 0.035 },
  { r: 104, up: 44, from: 1.2, pace: -0.09 },
  { r: 262, up: 64, from: 0.7, pace: 0.032 },
];
export const DISHES = ORBITS.length;
/** On l'attrape d'aussi loin, d'aussi haut ou bas (px, du milieu du kart) */
export const GRAB = 32;
const GRAB_HIGH = 18;
const KART_MIDDLE = 6;
/** Le tour de Barnabé : l'assiette part, puis lui ; il fait un tour ; il se repose (s) */
export const PLATE_OFF = 1.6;
export const COOK_OFF = 4;
const LIFT = 4;
const LAP = 17;
export const TOUR = COOK_OFF + LIFT + LAP + LIFT;
const TOUR_R = 262;
const TOUR_UP = 74;
const TAU = Math.PI * 2;
const ease = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

export class Soup {
  /** À attraper maintenant : la quête est prise */
  open = false;
  readonly taken = [false, false, false];
  readonly dishes: readonly Afloat[] = ORBITS.map(() => ({
    x: 0,
    y: 0,
    h: 0,
    turn: 0,
  }));
  /** Barnabé, où qu'il soit */
  readonly cook: Afloat;
  /** Depuis quand il est parti (s) ; -1 : chez lui */
  tour = -1;
  private time = 0;

  constructor(private readonly home: Readonly<Afloat>) {
    this.cook = { ...home };
    this.move(0, home.x, home.y, home.h);
  }

  get left(): number {
    return this.taken.filter((one) => !one).length;
  }

  /** La quête prise, en cours, laissée ; `all` : tout est déjà à bord */
  sync(open: boolean, all: boolean) {
    if (open !== this.open) {
      this.open = open;
      this.taken.fill(false);
    }
    if (open && all) {
      this.taken.fill(true);
    }
  }

  /** Rendue : l'assiette et le reste repartent, Barnabé suit */
  give() {
    this.open = false;
    this.taken.fill(false);
    this.tour = 0;
  }

  /** Ce que le kart attrape là ; -1 : rien */
  grab(x: number, y: number, h: number): number {
    if (!this.open) {
      return -1;
    }
    for (let k = 0; k < DISHES; k++) {
      const one = this.dishes[k];
      if (
        !this.taken[k] &&
        Math.abs(one.h - h - KART_MIDDLE) < GRAB_HIGH &&
        Math.hypot(one.x - x, one.y - y) < GRAB
      ) {
        this.taken[k] = true;
        return k;
      }
    }
    return -1;
  }

  /** La plus proche encore en l'air ; null : aucune */
  nearest(x: number, y: number): Afloat | null {
    let best: Afloat | null = null;
    let least = Infinity;
    for (let k = 0; k < DISHES; k++) {
      const one = this.dishes[k];
      const away = Math.hypot(one.x - x, one.y - y);
      if (!this.taken[k] && away < least) {
        least = away;
        best = one;
      }
    }
    return best;
  }

  /** Une image (s), le kart là */
  move(dt: number, x: number, y: number, h: number) {
    this.time += dt;
    if (this.tour >= 0) {
      this.tour += dt;
      if (this.tour >= TOUR) {
        this.tour = -1;
      }
    }
    this.fly();
    for (let k = 0; k < DISHES; k++) {
      const one = this.dishes[k];
      one.turn = this.time * 0.6 + k;
      if (this.taken[k]) {
        // (à bord : tout tourne au-dessus du kart)
        const a = this.time * 1.7 + (k / DISHES) * TAU;
        one.x = x + Math.cos(a) * 7;
        one.y = y + Math.sin(a) * 7;
        one.h = h + 15 + Math.sin(this.time * 2.3 + k) * 1.2;
        continue;
      }
      const { r, up, from, pace } = ORBITS[k];
      const a = from + this.time * pace;
      one.x = MID.x + Math.cos(a) * r;
      one.y = MID.y + Math.sin(a) * r;
      one.h = LEVEL + up + Math.sin(this.time * 0.9 + k * 2) * 3;
      if (this.tour >= 0) {
        // (rendus : devant Barnabé, puis juste devant lui en l'air ; à la fin, leur orbite)
        const { cook } = this;
        const b = this.time * 0.8 + (k / DISHES) * TAU;
        const off = ease((this.tour - PLATE_OFF) / 3);
        const back = ease((this.tour - TOUR + 5) / 5);
        const near = 8 + 15 * off;
        const cx = cook.x + Math.cos(b) * near;
        const cy = cook.y + Math.sin(b) * near;
        const ch = cook.h + 7 + 11 * off + 2 * Math.sin(b * 2);
        one.x = cx + (one.x - cx) * back;
        one.y = cy + (one.y - cy) * back;
        one.h = ch + (one.h - ch) * back;
      }
    }
  }

  /** Barnabé : il décolle, s'écarte des rochers, fait un tour, revient se poser */
  private fly() {
    const { home, cook } = this;
    const t = this.tour - COOK_OFF;
    if (this.tour < 0 || t <= 0) {
      cook.x = home.x;
      cook.y = home.y;
      cook.h = home.h;
      cook.turn = home.turn;
      return;
    }
    const out = ease(t / LIFT) * ease((LIFT + LAP + LIFT - t) / LIFT);
    const a0 = Math.atan2(home.y - MID.y, home.x - MID.x);
    const r0 = Math.hypot(home.x - MID.x, home.y - MID.y);
    const a = a0 + TAU * ease((t - LIFT * 0.5) / (LAP + LIFT));
    const r = r0 + (TOUR_R - r0) * out;
    cook.x = MID.x + Math.cos(a) * r;
    cook.y = MID.y + Math.sin(a) * r;
    cook.h = home.h + TOUR_UP * out + Math.sin(t * 1.3) * 3 * out;
    cook.turn = home.turn + TAU * 2 * ease(t / (LIFT + LAP + LIFT));
  }
}
