import type { Racer } from "../../models/racer";
import { CARAVAN, SAND, WORM, besideSpine, HEAD } from "./sandworm-layout";

/**
 * LA LIGNE DES CARAVANES : cinq dunes en file. Décoller de chaque crête entre ses fanions,
 * l'une après l'autre et sans en manquer une, allume ses lanternes ; la cinquième réveille un
 * œil du Grand Dormeur et donne la prime, une fois. Pur (ni dessin, ni son).
 */

/** La prime (climb.service.ts la garde, comme les autres trésors) */
export const CARAVAN_PRIZE = {
  id: "ver-caravanes",
  name: "Le grelot du Grand Dormeur",
  nameEn: "The Great Sleeper's bell",
  coins: 150,
} as const;

/** Le kart en l'air au-dessus d'une crête : à moins de ça d'elle, dans son sens et en travers (px) */
const BEFORE = 34;
const AFTER = 46;
const ASIDE = 62;
/** Il n'enchaîne plus si la crête suivante tarde (pas de 1/60 s) */
export const CHAIN_TICKS = 330;

type Kart = Pick<Racer, "x" | "y" | "h" | "airborne">;

/** La crête que le kart saute à cet endroit (-1 : aucune) */
export function crestAt({ x, y, airborne }: Kart): number {
  if (!airborne || Math.abs(y - CARAVAN.crests[0][1]) > ASIDE) {
    return -1;
  }
  return CARAVAN.crests.findIndex(([cx]) => x > cx - BEFORE && x < cx + AFTER);
}

/** Ce qu'un pas a fait : une dune de plus, la ligne entière, la file rompue */
export type RunEvent = "leap" | "line" | "lost" | null;

export class DuneRun {
  /** Les crêtes allumées, de la première à celle-là */
  count = 0;
  private wait = 0;

  tick(kart: Kart): RunEvent {
    if (this.count > 0 && --this.wait <= 0) {
      const { whole } = this;
      this.count = 0;
      return whole ? null : "lost";
    }
    const k = crestAt(kart);
    if (k < 0 || k === this.count - 1 || this.whole) {
      return null;
    }
    if (k === 0) {
      // (on repart du début)
      this.count = 0;
    } else if (k !== this.count) {
      const lost = this.count > 0;
      this.count = 0;
      return lost ? "lost" : null;
    }
    this.count++;
    this.wait = CHAIN_TICKS;
    return this.whole ? "line" : "leap";
  }

  /** Toute la ligne d'affilée (ses lanternes restent un moment) */
  get whole(): boolean {
    return this.count === CARAVAN.crests.length;
  }
}

/** Le kart sur le front du ver : il entrouvre un œil */
export function onBrow({ x, y, h }: Kart): boolean {
  if (Math.abs(x - WORM.x) > 600 || h < SAND + 20) {
    return false;
  }
  const [bx, by] = besideSpine(HEAD.crown - 10, 0);
  return Math.hypot(x - bx, y - by) < 60;
}
