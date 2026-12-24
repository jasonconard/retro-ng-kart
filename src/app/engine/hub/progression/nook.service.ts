import { Injectable, signal } from "@angular/core";
import { OLD_TREE } from "../oldtree/old-tree";
import { NOOKS } from "./nooks";

export const NOOK_STORAGE_KEY = "retro-ng-kart.nooks.v1";

const TREASURES: readonly string[] = [
  ...NOOKS.filter((nook) => nook.treasure).map((nook) => nook.id),
  // (la larme d'ambre : oldtree/)
  OLD_TREE.id,
];

const clean = (saved: unknown): string[] =>
  Array.isArray(saved) ? TREASURES.filter((id) => saved.includes(id)) : [];

/** Les trésors trouvés au fond des passages (nooks.ts), gardés dans le navigateur */
@Injectable({ providedIn: "root" })
export class NookService {
  readonly found = signal<string[]>(NookService.load());

  has(id: string): boolean {
    return this.found().includes(id);
  }

  /** Un trésor trouvé : vrai la première fois */
  claim(id: string): boolean {
    if (this.has(id) || !TREASURES.includes(id)) {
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
      localStorage.setItem(NOOK_STORAGE_KEY, JSON.stringify(found));
    } catch {
      // (pas de stockage : gardés le temps de la page)
    }
  }

  private static load(): string[] {
    try {
      return clean(JSON.parse(localStorage.getItem(NOOK_STORAGE_KEY) ?? "[]"));
    } catch {
      return [];
    }
  }
}
