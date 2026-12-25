import { deepZone } from "./deep-layout";

/**
 * La Ronde des perles, le défi de Coquilleville : douze anneaux autour de la grande
 * perle, en montant puis en redescendant, contre la montre. On part en traversant le
 * grand anneau doré ; un anneau manqué se reprend, trop de temps : la ronde s'arrête.
 * Pur : le temps est celui de la physique.
 */

export interface PearlRing {
  u: number;
  v: number;
  /** Au-dessus du fond de la mer (la hauteur du monde, négative) */
  h: number;
  /** Le cap de son axe (degrés : 0 sud, 90 est) */
  way: number;
}

export const RING_COUNT = 12;
/** Le rayon de l'anneau (px), ce qu'on en traverse */
export const RING_RADIUS = 21;
/** Au-delà : la ronde est abandonnée (s) */
export const ROUND_LIMIT = 90;
/** Les médailles (s) et leurs pièces, pour la balade en 200cc (deepTop) */
export const ROUND_MEDALS = [
  { id: "or", time: 17, coins: 300 },
  { id: "argent", time: 22, coins: 150 },
  { id: "bronze", time: 34, coins: 80 },
] as const;
export type RoundMedal = (typeof ROUND_MEDALS)[number]["id"];

const CENTRE = { u: 3130, v: 2862 };
const AROUND = 105;

/** L'anneau de départ (0), puis les douze : deux tours autour de la perle */
export const PEARL_RINGS: readonly PearlRing[] = Array.from(
  { length: RING_COUNT + 1 },
  (_, k) => {
    const a = 5.1 + k;
    const up = k <= 6 ? 26 + k * 24 : 170 - (k - 6) * 12;
    return {
      u: CENTRE.u + Math.sin(a) * AROUND,
      v: CENTRE.v + Math.cos(a) * AROUND,
      h: deepZone("village").floor + up,
      way: ((a * 180) / Math.PI + 90) % 360,
    };
  }
);

export type RoundEvent = "start" | "ring" | "end" | "lost" | null;

/** La médaille d'un temps (null : aucune) */
export function roundMedal(time: number): RoundMedal | null {
  return ROUND_MEDALS.find((one) => time <= one.time)?.id ?? null;
}

export function medalRank(medal: RoundMedal | null): number {
  return medal
    ? ROUND_MEDALS.length - ROUND_MEDALS.findIndex((one) => one.id === medal)
    : 0;
}

export class PearlRound {
  /** Le prochain anneau (0 : celui de départ) */
  next = 0;
  /** Depuis le départ (s) */
  time = 0;
  running = false;
  private side = 0;

  /** Un pas : le kart en (u, v, h) */
  step(u: number, v: number, h: number, dt: number): RoundEvent {
    if (this.running) {
      this.time += dt;
      if (this.time > ROUND_LIMIT) {
        this.stop();
        return "lost";
      }
    }
    if (!this.crossed(PEARL_RINGS[this.next], u, v, h)) {
      return null;
    }
    this.side = 0;
    if (this.next === 0) {
      this.running = true;
      this.time = 0;
      this.next = 1;
      return "start";
    }
    if (this.next === RING_COUNT) {
      this.running = false;
      this.next = 0;
      return "end";
    }
    this.next++;
    return "ring";
  }

  stop() {
    this.running = false;
    this.next = 0;
    this.side = 0;
  }

  /** Le plan de l'anneau traversé, dans son cercle, dans un sens ou dans l'autre */
  private crossed(ring: PearlRing, u: number, v: number, h: number): boolean {
    const a = (ring.way * Math.PI) / 180;
    const du = u - ring.u;
    const dv = v - ring.v;
    const along = du * Math.sin(a) + dv * Math.cos(a);
    const across = du * Math.cos(a) - dv * Math.sin(a);
    // (le kart fait 8 px de haut : son milieu)
    const near = Math.hypot(across, h + 4 - ring.h) < RING_RADIUS;
    const side = Math.sign(along) || 1;
    const passed = near && this.side !== 0 && side !== this.side;
    this.side = near && Math.abs(along) < 30 ? side : 0;
    return passed;
  }
}
