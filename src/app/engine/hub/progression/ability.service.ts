import { Injectable, signal } from "@angular/core";
import { ABILITIES, AbilityId, AbilitySet, RaceLoan } from "./abilities";

export const ABILITIES_STORAGE_KEY = "retro-ng-kart.abilities.v1";

/**
 * Les capacités du kart (abilities.ts) : celles gagnées (gardées dans le navigateur),
 * celles prêtées le temps d'une course (`loan` : HubService le lance au départ d'une
 * course ou d'une arène sur l'île, le reprend à sa fin, et remet le kart où il était).
 */
@Injectable({ providedIn: "root" })
export class AbilityService {
  readonly set = new AbilitySet(AbilityService.load());
  readonly loan = new RaceLoan(this.set);
  /** Les capacités gagnées (pour l'interface) */
  readonly owned = signal<AbilityId[]>([...this.set.owned]);

  has(id: AbilityId): boolean {
    return this.set.has(id);
  }

  /** Une capacité gagnée (un boss battu, plus tard) */
  grant(id: AbilityId) {
    if (!ABILITIES.some((a) => a.id === id) || this.set.owned.has(id)) {
      return;
    }
    this.set.owned.add(id);
    this.owned.set([...this.set.owned]);
    this.store();
  }

  /** Toutes retirées (Options › Données : tout effacer) */
  reset() {
    this.set.owned.clear();
    this.set.lent.clear();
    this.owned.set([]);
    this.store();
  }

  private store() {
    try {
      localStorage.setItem(
        ABILITIES_STORAGE_KEY,
        JSON.stringify([...this.set.owned])
      );
    } catch {
      // (pas de stockage : gardées le temps de la page)
    }
  }

  private static load(): AbilityId[] {
    try {
      const saved = JSON.parse(
        localStorage.getItem(ABILITIES_STORAGE_KEY) ?? "[]"
      ) as unknown;
      return Array.isArray(saved)
        ? saved.filter((id): id is AbilityId =>
            ABILITIES.some((a) => a.id === id)
          )
        : [];
    } catch {
      return [];
    }
  }
}
