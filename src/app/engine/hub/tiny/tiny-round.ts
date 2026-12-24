import { TINY_VILLAGE, wallDepth } from "./tiny-village";

/**
 * La Tournée des loupiotes, le défi de Chapeau-Bas : l'allumeur s'est endormi, on allume
 * ses dix lampions à sa place en passant tout près, dans l'ordre qu'on veut, contre la
 * montre. On part en roulant sur le bouton doré ; sortir du village ou traîner arrête la
 * tournée, sans rien perdre. Pur : le temps est celui de la physique.
 */

/** Le bouton du départ, à l'écart du chemin qui entre */
export const ROUND_START = { u: 15, v: -26, r: 4.5 } as const;

/**
 * Les lampions (repère du village) : une boucle autour du pied, assez ronde pour un kart
 * à cette taille (il braque large), qui passe entre le pied et la mairie
 */
export const LAMPS: readonly { u: number; v: number }[] = [
  { u: 12, v: -37 },
  { u: 25, v: -17 },
  { u: 37, v: 0 },
  { u: 25, v: 18 },
  { u: 8, v: 22 },
  { u: -8, v: 22 },
  { u: -25, v: 18 },
  { u: -37, v: 0 },
  { u: -25, v: -17 },
  { u: -12, v: -37 },
];
/** À cette distance, il s'allume (px) */
export const LAMP_REACH = 7;
/** Au-delà, la tournée s'arrête (s) */
export const TINY_ROUND_LIMIT = 60;

/** Les médailles (s) et leurs pièces */
export const TINY_MEDALS = [
  { id: "or", time: 8.5, coins: 300 },
  { id: "argent", time: 13, coins: 150 },
  { id: "bronze", time: 24, coins: 80 },
] as const;
export type TinyMedal = (typeof TINY_MEDALS)[number]["id"];

/** La médaille d'un temps (null : aucune) */
export function tinyMedal(time: number): TinyMedal | null {
  return TINY_MEDALS.find((one) => time <= one.time)?.id ?? null;
}

/** Les pièces d'un temps : celles des médailles qu'on n'avait pas encore */
export function tinyCoins(time: number, best: number | null): number {
  let coins = 0;
  for (const medal of TINY_MEDALS) {
    if (time <= medal.time && (best === null || best > medal.time)) {
      coins += medal.coins;
    }
  }
  return coins;
}

export type TinyRoundEvent = "start" | "lamp" | "end" | "lost" | null;

export class LampRound {
  running = false;
  /** Depuis le départ (s) */
  time = 0;
  /** Les lampions allumés */
  readonly lit: boolean[] = LAMPS.map(() => false);
  /** Le kart est sorti du bouton depuis la dernière fois : il peut repartir */
  private armed = true;

  get count(): number {
    return this.lit.filter(Boolean).length;
  }

  /** Un pas : le kart en (u, v) */
  step(u: number, v: number, dt: number): TinyRoundEvent {
    const off = Math.hypot(u - ROUND_START.u, v - ROUND_START.v);
    if (!this.running) {
      if (off > ROUND_START.r * 2) {
        this.armed = true;
      }
      if (off > ROUND_START.r || !this.armed) {
        return null;
      }
      this.armed = false;
      this.running = true;
      this.time = 0;
      this.lit.fill(false);
      return "start";
    }
    this.time += dt;
    if (this.time > TINY_ROUND_LIMIT || Math.hypot(u, v) > TINY_VILLAGE.outer) {
      this.stop();
      return "lost";
    }
    const k = LAMPS.findIndex(
      (lamp, i) =>
        !this.lit[i] && Math.hypot(u - lamp.u, v - lamp.v) <= LAMP_REACH
    );
    if (k < 0) {
      return null;
    }
    this.lit[k] = true;
    if (this.count < LAMPS.length) {
      return "lamp";
    }
    // (finie : les lampions restent allumés jusqu'à la prochaine)
    this.running = false;
    return "end";
  }

  /** Arrêtée : les lampions s'éteignent */
  stop() {
    this.running = false;
    this.armed = false;
    this.lit.fill(false);
  }
}

/** Un lampion est accessible : ni dans un mur, ni contre lui (les tests) */
export const lampFree = (lamp: { u: number; v: number }): boolean =>
  wallDepth(lamp.u, lamp.v, 1.6) <= 0;
