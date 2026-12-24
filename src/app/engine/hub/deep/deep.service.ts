import { Injectable, computed, signal } from "@angular/core";
import { DEEP_CHESTS, DEEP_ZONES } from "./deep-layout";
import { DEEP_PAGES } from "./deep-lore";

export const DEEP_STORAGE_KEY = "retro-ng-kart.deep.v1";

/** Ce qu'on garde du grand fond : ses zones vues, ses coffres, ses pages, la Ronde */
export interface DeepSave {
  zones: string[];
  chests: string[];
  pages: string[];
  /** Le meilleur temps de la Ronde des perles (s) */
  best: number | null;
}

const known = (saved: unknown, ids: readonly { id: string }[]): string[] =>
  Array.isArray(saved)
    ? ids.map((one) => one.id).filter((id) => saved.includes(id))
    : [];

function clean(saved: unknown): DeepSave {
  const from = (
    saved && typeof saved === "object" ? saved : {}
  ) as Partial<DeepSave>;
  return {
    zones: known(from.zones, DEEP_ZONES),
    chests: known(from.chests, DEEP_CHESTS),
    pages: known(from.pages, DEEP_PAGES),
    best:
      typeof from.best === "number" && from.best > 0 && from.best < 1000
        ? from.best
        : null,
  };
}

@Injectable({ providedIn: "root" })
export class DeepService {
  private readonly save = signal<DeepSave>(DeepService.load());
  readonly found = this.save.asReadonly();
  readonly pages = computed(() => new Set(this.save().pages));
  readonly chests = computed(() => new Set(this.save().chests));
  readonly zones = computed(() => new Set(this.save().zones));

  /** Une zone vue, un coffre ouvert, une page écrite : vrai la première fois */
  add(list: "zones" | "chests" | "pages", id: string): boolean {
    const save = this.save();
    if (save[list].includes(id)) {
      return false;
    }
    this.store({ ...save, [list]: [...save[list], id] });
    return true;
  }

  /** Un temps de la Ronde : l'ancien meilleur (null : le premier) */
  round(time: number): number | null {
    const save = this.save();
    if (save.best === null || time < save.best) {
      this.store({ ...save, best: Math.round(time * 100) / 100 });
    }
    return save.best;
  }

  import(saved: unknown) {
    this.store(clean(saved));
  }

  reset() {
    this.store(clean(null));
  }

  /**
   * Les pièces remises à zéro : ce qui en rapporte se regagne (les coffres, les pages,
   * la Ronde des perles) ; les zones vues restent sur la carte, comme le carnet de l'île
   */
  restart() {
    this.store({ ...clean(null), zones: this.save().zones });
  }

  private store(save: DeepSave) {
    this.save.set(save);
    try {
      localStorage.setItem(DEEP_STORAGE_KEY, JSON.stringify(save));
    } catch {
      // (pas de stockage : gardé le temps de la page)
    }
  }

  private static load(): DeepSave {
    try {
      return clean(JSON.parse(localStorage.getItem(DEEP_STORAGE_KEY) ?? "{}"));
    } catch {
      return clean(null);
    }
  }
}
