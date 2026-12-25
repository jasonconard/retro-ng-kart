/**
 * Les tabliers des îles construites, sous les roues (hub-tunnels.ts `built`) : un jeu
 * par île, refait seul quand on y touche.
 */
import {
  type IslandDeck,
  type PlatformFloor,
  PlatformSet,
} from "../hub-platforms";

export class BuiltDecks implements Pick<
  PlatformSet,
  "floor" | "over" | "pier"
> {
  private readonly sets: PlatformSet[] = [];

  /** Ceux de cette île (son rang) à la place des précédents */
  lay(at: number, decks: readonly IslandDeck[]) {
    while (this.sets.length <= at) {
      this.sets.push(new PlatformSet([]));
    }
    this.sets[at] = new PlatformSet([], decks);
  }

  floor(x: number, y: number, level: number): PlatformFloor | null {
    // (deux îles ne partagent jamais un endroit : la première réponse est la bonne)
    for (const set of this.sets) {
      const floor = set.floor(x, y, level);
      if (floor) {
        return floor;
      }
    }
    return null;
  }

  over(x: number, y: number, level: number): number {
    let over = Infinity;
    for (const set of this.sets) {
      over = Math.min(over, set.over(x, y, level));
    }
    return over;
  }

  pier(x: number, y: number, level: number): boolean {
    for (const set of this.sets) {
      if (set.pier(x, y, level)) {
        return true;
      }
    }
    return false;
  }
}
