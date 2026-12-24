import { Injectable, signal } from "@angular/core";
import { GHOST_CHESTS } from "./spectral-places";

export const GHOST_FIND_STORAGE_KEY = "retro-ng-kart.fantomes.v1";

const clean = (saved: unknown): string[] =>
  Array.isArray(saved)
    ? GHOST_CHESTS.map((one) => one.id).filter((id) => saved.includes(id))
    : [];

/** Les coffres fantômes trouvés (spectral-places.ts), gardés dans le navigateur */
@Injectable({ providedIn: "root" })
export class GhostFindService {
  readonly found = signal<string[]>(GhostFindService.load());

  has(id: string): boolean {
    return this.found().includes(id);
  }

  /** Un coffre trouvé : vrai la première fois */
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
      localStorage.setItem(GHOST_FIND_STORAGE_KEY, JSON.stringify(found));
    } catch {
      // (pas de stockage : gardé le temps de la page)
    }
  }

  private static load(): string[] {
    try {
      return clean(
        JSON.parse(localStorage.getItem(GHOST_FIND_STORAGE_KEY) ?? "[]")
      );
    } catch {
      return [];
    }
  }
}
