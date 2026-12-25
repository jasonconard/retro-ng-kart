import { Injectable, computed, signal } from "@angular/core";
import { COLLECTION, TREASURES } from "./treasures";

export const TREASURE_STORAGE_KEY = "retro-ng-kart.tresors.v1";

const IDS: readonly string[] = TREASURES.map((one) => one.id);

const clean = (saved: unknown): string[] => {
  const list = Array.isArray(saved) ? saved : [];
  const found = IDS.filter((id) => list.includes(id));
  // (la fête du musée n'a lieu qu'une fois tout réuni)
  return found.length === IDS.length && list.includes(COLLECTION)
    ? [...found, COLLECTION]
    : found;
};

/** Ce que montre la carte d'indice, sur place ou devant un socle du musée */
export interface TreasureCard {
  treasure: string;
  /** Au musée : le socle */
  museum: boolean;
}

/** Les trésors légendaires trouvés (treasures.ts), gardés dans le navigateur */
@Injectable({ providedIn: "root" })
export class TreasureService {
  readonly found = signal<readonly string[]>(TreasureService.load());
  readonly count = computed(
    () => this.found().filter((id) => id !== COLLECTION).length
  );
  readonly all = computed(() => this.count() === IDS.length);
  readonly card = signal<TreasureCard | null>(null);

  has(id: string): boolean {
    return this.found().includes(id);
  }

  /** Un trésor trouvé : vrai la première fois */
  claim(id: string): boolean {
    const next = clean([...this.found(), id]);
    if (this.has(id) || !next.includes(id)) {
      return false;
    }
    this.store(next);
    return true;
  }

  import(saved: unknown) {
    this.store(clean(saved));
  }

  reset() {
    this.store([]);
  }

  private store(found: string[]) {
    this.found.set(found);
    try {
      localStorage.setItem(TREASURE_STORAGE_KEY, JSON.stringify(found));
    } catch {
      // (pas de stockage : gardé le temps de la page)
    }
  }

  private static load(): string[] {
    try {
      return clean(
        JSON.parse(localStorage.getItem(TREASURE_STORAGE_KEY) ?? "[]")
      );
    } catch {
      return [];
    }
  }
}
