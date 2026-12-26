import { Injectable, signal } from "@angular/core";

export const STYLE_REWARDS_STORAGE_KEY = "retro-ng-kart.style-rewards.v1";

/**
 * Ce qui se gagne sur l'île et ne s'achète pas (une peinture de champion, le cadeau
 * d'une quête) : les identifiants gagnés, gardés dans le navigateur. Ce que chacun
 * habille est à la boutique ; un identifiant inconnu de cette version est gardé.
 */
@Injectable({ providedIn: "root" })
export class StyleRewardsService {
  private readonly saved = signal<readonly string[]>(
    StyleRewardsService.load()
  );

  readonly won = this.saved.asReadonly();

  has(id: string): boolean {
    return this.saved().includes(id);
  }

  /** Gagné : vrai la première fois */
  award(id: string): boolean {
    if (!id || this.has(id)) {
      return false;
    }
    this.store([...this.saved(), id]);
    return true;
  }

  // ---- La sauvegarde (Options › Données) ----

  snapshot(): readonly string[] {
    return this.saved();
  }

  import(data: unknown) {
    this.store(clean(data));
  }

  reset() {
    this.store([]);
  }

  private store(ids: readonly string[]) {
    this.saved.set(ids);
    try {
      localStorage.setItem(STYLE_REWARDS_STORAGE_KEY, JSON.stringify(ids));
    } catch {
      // (navigation privée : gardé le temps de la page)
    }
  }

  private static load(): readonly string[] {
    try {
      return clean(
        JSON.parse(localStorage.getItem(STYLE_REWARDS_STORAGE_KEY) ?? "[]")
      );
    } catch {
      return [];
    }
  }
}

function clean(data: unknown): string[] {
  return Array.isArray(data)
    ? [...new Set(data.filter((id): id is string => typeof id === "string"))]
    : [];
}
