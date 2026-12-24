import { Injectable, computed, signal } from "@angular/core";
import { ALOFT_PLACES } from "./aloft-places";

export const ALOFT_STORAGE_KEY = "retro-ng-kart.aloft.v1";

/** Ce qu'on garde du ciel : ses trésors trouvés, le meilleur temps de la Descente */
export interface AloftSave {
  chests: string[];
  /** Le meilleur temps de la Descente du Dragon (s) */
  best: number | null;
}

const CHESTS = ALOFT_PLACES.filter((one) => one.chest).map((one) => one.id);

function clean(saved: unknown): AloftSave {
  const from = (
    saved && typeof saved === "object" ? saved : {}
  ) as Partial<AloftSave>;
  const { chests, best } = from;
  return {
    chests: Array.isArray(chests)
      ? CHESTS.filter((id) => chests.includes(id))
      : [],
    best: typeof best === "number" && best > 0 && best < 1000 ? best : null,
  };
}

/** Les îles du ciel (aloft-places.ts), gardées dans le navigateur */
@Injectable({ providedIn: "root" })
export class AloftService {
  private readonly save = signal<AloftSave>(AloftService.load());
  readonly found = this.save.asReadonly();
  readonly chests = computed<ReadonlySet<string>>(
    () => new Set(this.save().chests)
  );

  /** Un trésor trouvé : vrai la première fois */
  claim(id: string): boolean {
    const save = this.save();
    if (save.chests.includes(id) || !CHESTS.includes(id)) {
      return false;
    }
    this.store({ ...save, chests: [...save.chests, id] });
    return true;
  }

  /** Un temps de la Descente : l'ancien meilleur (null : le premier) */
  record(time: number): number | null {
    const save = this.save();
    if (save.best === null || time < save.best) {
      // (tel quel : arrondi, un temps juste au-dessus d'une médaille l'aurait déjà payée)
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

  private store(save: AloftSave) {
    this.save.set(save);
    try {
      localStorage.setItem(ALOFT_STORAGE_KEY, JSON.stringify(save));
    } catch {
      // (pas de stockage : gardé le temps de la page)
    }
  }

  private static load(): AloftSave {
    try {
      return clean(JSON.parse(localStorage.getItem(ALOFT_STORAGE_KEY) ?? "{}"));
    } catch {
      return clean(null);
    }
  }
}
