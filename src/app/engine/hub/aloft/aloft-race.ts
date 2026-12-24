import { type JumpRing, RING_KART, throughRing } from "../hub-rings";

/**
 * La Descente du Dragon, le défi de vol de l'archipel du ciel : on saute par le portique
 * rouge du temple, on suit les anneaux en planant entre les îles, on se pose sur le Perron
 * des Nuages. On part en traversant le grand anneau doré ; chaque anneau redonne l'élan ;
 * un anneau manqué coûte des secondes, il ne se reprend pas (on ne remonte pas en planant).
 * Se poser ailleurs, ou trop de temps : la descente s'arrête, sans rien perdre.
 * Pur : le temps est celui de la physique.
 */

const START = "#ffd23f";
const GATE = "#59d0ff";
const FINISH = "#ff6fa5";

const SPOTS: readonly [number, number, number][] = [
  // (juste au-delà du portique du temple, vers l'ouest)
  [26_106, 20_350, 718],
  [25_930, 20_356, 692],
  [25_745, 20_410, 662],
  [25_560, 20_392, 632],
  [25_385, 20_300, 600],
  [25_205, 20_322, 568],
  [25_100, 20_470, 536],
  [25_086, 20_650, 505],
  [25_080, 20_825, 472],
  [25_160, 20_985, 432],
  [25_325, 21_045, 390],
  [25_490, 20_965, 346],
  [25_535, 20_800, 304],
  // (au-dessus du Perron : on se pose juste après)
  [25_375, 20_706, 258],
];

export const DESCENT_RADIUS = 30;

/** Les anneaux : x, y, hauteur, rayon, sens (degrés, atan2(dy, dx)), couleur */
export const DESCENT_RINGS: readonly JumpRing[] = SPOTS.map(([x, y, h], k) => {
  const [x0, y0] = SPOTS[Math.max(0, k - 1)];
  const [x1, y1] = SPOTS[Math.min(SPOTS.length - 1, k + 1)];
  const way = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
  const color = k === 0 ? START : k === SPOTS.length - 1 ? FINISH : GATE;
  return [x, y, h, DESCENT_RADIUS, way, color];
});

/** Ceux à passer (sans celui du départ) */
export const DESCENT_COUNT = SPOTS.length - 1;
/** Un anneau manqué (s) ; au-delà, abandon (s) */
export const DESCENT_MISS = 3;
export const DESCENT_LIMIT = 90;
/** Les médailles (s) et leurs pièces */
export const DESCENT_MEDALS = [
  { id: "or", time: 31.5, coins: 300 },
  { id: "argent", time: 37, coins: 150 },
  { id: "bronze", time: 50, coins: 80 },
] as const;
export type DescentMedal = (typeof DESCENT_MEDALS)[number]["id"];

/** La médaille d'un temps (null : aucune) */
export function descentMedal(time: number): DescentMedal | null {
  return DESCENT_MEDALS.find((one) => time <= one.time)?.id ?? null;
}

/** Les pièces d'un temps : celles des médailles qu'on n'avait pas encore */
export function descentCoins(time: number, best: number | null): number {
  let coins = 0;
  for (const medal of DESCENT_MEDALS) {
    if (time <= medal.time && (best === null || best > medal.time)) {
      coins += medal.coins;
    }
  }
  return coins;
}

export type DescentEvent = "start" | "ring" | "missed" | "end" | "lost" | null;

export interface DescentKart {
  x: number;
  y: number;
  h: number;
  prevX: number;
  prevY: number;
  prevH: number;
  airborne: boolean;
}

export class DragonDescent {
  /** Le prochain anneau (0 : celui du départ) */
  next = 0;
  /** Depuis le départ, les anneaux manqués compris (s) */
  time = 0;
  /** Les anneaux manqués */
  missed = 0;
  running = false;
  /** Le dernier anneau traversé (son éclat), -1 : aucun */
  last = -1;

  step(kart: DescentKart, dt: number): DescentEvent {
    if (!this.running) {
      if (!this.through(0, kart) || !kart.airborne) {
        return null;
      }
      this.running = true;
      this.time = 0;
      this.missed = 0;
      this.next = 1;
      this.last = 0;
      return "start";
    }
    this.time += dt;
    // (le prochain, ou l'un des suivants : ceux d'avant sont manqués)
    for (let n = this.next; n <= DESCENT_COUNT; n++) {
      if (this.through(n, kart)) {
        const skipped = n - this.next;
        this.missed += skipped;
        this.time += skipped * DESCENT_MISS;
        this.last = n;
        if (n === DESCENT_COUNT) {
          this.stop();
          return "end";
        }
        this.next = n + 1;
        return skipped > 0 ? "missed" : "ring";
      }
    }
    if (!kart.airborne || this.time > DESCENT_LIMIT) {
      this.stop();
      return "lost";
    }
    return null;
  }

  stop() {
    this.running = false;
    this.next = 0;
  }

  private through(n: number, kart: DescentKart): boolean {
    const ring = DESCENT_RINGS[n];
    return (
      Math.abs(kart.x - ring[0]) < ring[3] + 40 &&
      Math.abs(kart.y - ring[1]) < ring[3] + 40 &&
      throughRing(
        ring,
        kart.prevX,
        kart.prevY,
        kart.prevH + RING_KART,
        kart.x,
        kart.y,
        kart.h + RING_KART
      )
    );
  }
}
