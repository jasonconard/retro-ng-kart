import { Injectable, signal } from "@angular/core";
import { VEHICLES } from "./catalog";

export const VEHICLES_STORAGE_KEY = "retro-ng-kart.vehicles.v1";

/** Les véhicules connus parmi ces ids, une fois chacun */
function clean(saved: unknown): string[] {
  return Array.isArray(saved)
    ? VEHICLES.filter((part) => saved.includes(part.id)).map((part) => part.id)
    : [];
}

/**
 * Les véhicules gagnés pour de bon (achetés à la boutique, ou donnés : `grant`), gardés
 * dans le navigateur. Ceux d'un boss s'ouvrent aussi tout seuls quand il est battu
 * (leur `unlockKey` « boss:<id> » : ProgressService.isUnlocked).
 */
@Injectable({ providedIn: "root" })
export class VehicleStoreService {
  readonly owned = signal<readonly string[]>(VehicleStoreService.load());

  has(id: string): boolean {
    return this.owned().includes(id);
  }

  grant(id: string) {
    this.set(clean([...this.owned(), id]));
  }

  snapshot(): string[] {
    return [...this.owned()];
  }

  import(saved: unknown) {
    this.set(clean(saved));
  }

  reset() {
    this.set([]);
  }

  private set(owned: string[]) {
    this.owned.set(owned);
    try {
      localStorage.setItem(VEHICLES_STORAGE_KEY, JSON.stringify(owned));
    } catch {
      // (pas de stockage : gardés le temps de la page)
    }
  }

  private static load(): string[] {
    try {
      return clean(
        JSON.parse(localStorage.getItem(VEHICLES_STORAGE_KEY) ?? "[]")
      );
    } catch {
      return [];
    }
  }
}
