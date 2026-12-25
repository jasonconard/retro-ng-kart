import { Injectable, computed, signal } from "@angular/core";

export const SANCTUARY_STORAGE_KEY = "retro-ng-kart.sanctuary.v1";

/** Ce qu'on garde du sanctuaire des Quatre Sceaux */
export interface SanctuarySave {
  /** Les sceaux allumés de la visite en cours (0..3) */
  seals: number;
  /** Son cœur a été touché : les roues runiques sont gagnées */
  done: boolean;
  /** Le meilleur temps contre la montre (s) */
  best: number | null;
}

function clean(saved: unknown): SanctuarySave {
  const { seals, done, best } = (
    saved && typeof saved === "object" ? saved : {}
  ) as Partial<SanctuarySave>;
  return {
    seals:
      typeof seals === "number" && seals >= 0 && seals <= 3
        ? Math.floor(seals)
        : 0,
    done: done === true,
    best: typeof best === "number" && best > 0 && best < 3600 ? best : null,
  };
}

/** Le sanctuaire (sanctuary.ts), gardé dans le navigateur */
@Injectable({ providedIn: "root" })
export class SanctuaryService {
  private readonly save = signal<SanctuarySave>(SanctuaryService.load());
  readonly state = this.save.asReadonly();
  readonly done = computed(() => this.save().done);

  /** L'étape atteinte */
  reach(seals: number) {
    if (this.save().seals !== seals) {
      this.store({ ...this.save(), seals });
    }
  }

  /** Le cœur touché : vrai la première fois */
  finish(): boolean {
    const first = !this.save().done;
    this.store({ ...this.save(), seals: 0, done: true });
    return first;
  }

  /** Un temps contre la montre : l'ancien meilleur (null : le premier) */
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

  private store(save: SanctuarySave) {
    this.save.set(save);
    try {
      localStorage.setItem(SANCTUARY_STORAGE_KEY, JSON.stringify(save));
    } catch {
      // (pas de stockage : gardé le temps de la page)
    }
  }

  private static load(): SanctuarySave {
    try {
      return clean(
        JSON.parse(localStorage.getItem(SANCTUARY_STORAGE_KEY) ?? "{}")
      );
    } catch {
      return clean(null);
    }
  }
}
