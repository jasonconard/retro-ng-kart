import { Injectable, computed, signal } from "@angular/core";
import { ISLET_SECRETS, IsletSecret } from "./islets";

export const ISLETS_STORAGE_KEY = "retro-ng-kart.islets.v1";

const clean = (saved: unknown): IsletSecret[] =>
  Array.isArray(saved)
    ? ISLET_SECRETS.map((one) => one.id).filter((id) => saved.includes(id))
    : [];

/**
 * Les secrets des îlots trouvés (islets.ts), gardés dans le navigateur : le coffre
 * reste ouvert, le phare allumé. Les pièces et les sceaux : ProgressionService
 */
@Injectable({ providedIn: "root" })
export class IsletService {
  private readonly save = signal<IsletSecret[]>(IsletService.load());
  readonly found = this.save.asReadonly();
  readonly count = computed(() => this.save().length);

  has(id: IsletSecret): boolean {
    return this.save().includes(id);
  }

  /** Un secret trouvé : vrai la première fois */
  find(id: IsletSecret): boolean {
    if (this.has(id)) {
      return false;
    }
    this.store([...this.save(), id]);
    return true;
  }

  import(saved: unknown) {
    this.store(clean(saved));
  }

  reset() {
    this.store([]);
  }

  private store(found: IsletSecret[]) {
    this.save.set(found);
    try {
      localStorage.setItem(ISLETS_STORAGE_KEY, JSON.stringify(found));
    } catch {
      // (pas de stockage : gardés le temps de la page)
    }
  }

  private static load(): IsletSecret[] {
    try {
      return clean(
        JSON.parse(localStorage.getItem(ISLETS_STORAGE_KEY) ?? "[]")
      );
    } catch {
      return [];
    }
  }
}
