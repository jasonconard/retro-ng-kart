import { Injectable, signal } from "@angular/core";

export const TINY_STORAGE_KEY = "retro-ng-kart.tiny.v1";

/** Ce qu'on garde de Chapeau-Bas : son trésor, le meilleur temps de la Tournée (s) */
export interface TinySave {
  treasure: boolean;
  best: number | null;
}

function clean(saved: unknown): TinySave {
  const { treasure, best } = (
    saved && typeof saved === "object" ? saved : {}
  ) as Partial<TinySave>;
  return {
    treasure: treasure === true,
    best: typeof best === "number" && best > 0 && best < 1000 ? best : null,
  };
}

/** Le village miniature (tiny-village.ts), gardé dans le navigateur */
@Injectable({ providedIn: "root" })
export class TinyService {
  private readonly save = signal<TinySave>(TinyService.load());
  readonly found = this.save.asReadonly();

  /** Le trésor trouvé : vrai la première fois */
  claim(): boolean {
    if (this.save().treasure) {
      return false;
    }
    this.store({ ...this.save(), treasure: true });
    return true;
  }

  /** Un temps de la Tournée : l'ancien meilleur (null : le premier) */
  record(time: number): number | null {
    const save = this.save();
    if (save.best === null || time < save.best) {
      this.store({ ...save, best: time });
    }
    return save.best;
  }

  import(saved: unknown) {
    this.store(clean(saved));
  }

  reset() {
    this.store(clean(null));
  }

  private store(save: TinySave) {
    this.save.set(save);
    try {
      localStorage.setItem(TINY_STORAGE_KEY, JSON.stringify(save));
    } catch {
      // (pas de stockage : gardé le temps de la page)
    }
  }

  private static load(): TinySave {
    try {
      return clean(JSON.parse(localStorage.getItem(TINY_STORAGE_KEY) ?? "{}"));
    } catch {
      return clean(null);
    }
  }
}
