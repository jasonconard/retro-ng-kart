import { Injectable, signal } from "@angular/core";
import { KART_GADGETS, VEHICLES } from "./catalog";

export const VEHICLES_STORAGE_KEY = "retro-ng-kart.vehicles.v1";

/** Ce qui se garde ici : les véhicules, les accessoires gagnés par un exploit */
export const WINNABLE = [
  ...VEHICLES,
  ...KART_GADGETS.filter((part) => part.feat),
];

/** Les pièces connues parmi ces ids, une fois chacune */
function clean(saved: unknown): string[] {
  return Array.isArray(saved)
    ? WINNABLE.filter((part) => saved.includes(part.id)).map((part) => part.id)
    : [];
}

/** Ce véhicule gagné dans ce navigateur (les adversaires : engine/race/ai-vehicles.ts) */
export function vehicleWon(id: string): boolean {
  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem(VEHICLES_STORAGE_KEY) ?? "[]"
    );
    return Array.isArray(saved) && saved.includes(id);
  } catch {
    return false;
  }
}

/**
 * Les véhicules gagnés pour de bon (achetés à la boutique, gagnés par un exploit), et les
 * accessoires d'un exploit (le parapluie), gardés dans le navigateur. Ceux d'un boss s'ouvrent aussi tout seuls quand il est battu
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
