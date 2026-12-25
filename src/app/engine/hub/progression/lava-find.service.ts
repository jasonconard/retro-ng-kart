import { Injectable, signal } from "@angular/core";
import { LAVA_TREASURE } from "./obsidian-places";

export const LAVA_FIND_STORAGE_KEY = "retro-ng-kart.lave.v1";

const clean = (saved: unknown): string[] =>
  Array.isArray(saved) && saved.includes(LAVA_TREASURE.id)
    ? [LAVA_TREASURE.id]
    : [];

/** Le trésor de l'îlot du Titan (obsidian-places.ts), gardé dans le navigateur */
@Injectable({ providedIn: "root" })
export class LavaFindService {
  readonly found = signal<string[]>(LavaFindService.load());

  has(id: string): boolean {
    return this.found().includes(id);
  }

  /** Un trésor trouvé : vrai la première fois */
  claim(id: string): boolean {
    if (this.has(id) || clean([id]).length === 0) {
      return false;
    }
    this.store([...this.found(), id]);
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
      localStorage.setItem(LAVA_FIND_STORAGE_KEY, JSON.stringify(found));
    } catch {
      // (pas de stockage : gardé le temps de la page)
    }
  }

  private static load(): string[] {
    try {
      return clean(
        JSON.parse(localStorage.getItem(LAVA_FIND_STORAGE_KEY) ?? "[]")
      );
    } catch {
      return [];
    }
  }
}
