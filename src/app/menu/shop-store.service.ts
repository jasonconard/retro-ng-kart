import { Injectable, signal } from "@angular/core";

export const SHOP_STORAGE_KEY = "retro-ng-kart.shop.v1";
/** Un identifiant plus long n'est pas d'ici */
const ID_MAX = 60;

function clean(data: unknown): string[] {
  return Array.isArray(data)
    ? [
        ...new Set(
          data.filter(
            (id): id is string =>
              typeof id === "string" && !!id && id.length <= ID_MAX
          )
        ),
      ]
    : [];
}

/**
 * Ce qui s'est acheté à la boutique hors des véhicules (vehicle-store.service.ts) et des
 * quatre couleurs d'effets du départ (challenge.service.ts) : tenues, peintures, pièces
 * du kart, spécialités des zones. Gardé dans le navigateur, et dans le fichier de
 * sauvegarde avec les pièces qui l'ont payé (save.service.ts). Un achat d'une version
 * plus récente du jeu est gardé tel quel.
 */
@Injectable({ providedIn: "root" })
export class ShopStoreService {
  private readonly saved = signal<readonly string[]>(ShopStoreService.load());
  readonly owned = this.saved.asReadonly();

  has(id: string): boolean {
    return this.saved().includes(id);
  }

  grant(id: string) {
    if (!this.has(id)) {
      this.store(clean([...this.saved(), id]));
    }
  }

  snapshot(): string[] {
    return [...this.saved()];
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
      localStorage.setItem(SHOP_STORAGE_KEY, JSON.stringify(ids));
    } catch {
      // (pas de stockage : gardé le temps de la page)
    }
  }

  private static load(): readonly string[] {
    try {
      return clean(JSON.parse(localStorage.getItem(SHOP_STORAGE_KEY) ?? "[]"));
    } catch {
      return [];
    }
  }
}
