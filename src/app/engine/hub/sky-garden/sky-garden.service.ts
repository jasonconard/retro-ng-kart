import { Injectable, computed, signal } from "@angular/core";
import { SKY_ISLES, type SkyIsleId } from "./sky-isles";
import { SKY_CHESTS } from "./sky-places";
import { SKY_TRIALS, type SkyTrialId, skyBetter } from "./sky-trials";

export const SKY_GARDEN_STORAGE_KEY = "retro-ng-kart.jardins.v1";

/** Ce qu'on garde des Jardins suspendus */
export interface SkyGardenSave {
  /** Les coffres ouverts */
  chests: string[];
  /** Les îles où l'on s'est posé : leur nom sur la carte */
  isles: SkyIsleId[];
  /** Le meilleur résultat de chaque défi (secondes, ou figures) */
  best: Partial<Record<SkyTrialId, number>>;
}

const known = <T extends string>(all: readonly { id: T }[], saved: unknown) =>
  Array.isArray(saved)
    ? all.map((one) => one.id).filter((id) => saved.includes(id))
    : [];

function clean(saved: unknown): SkyGardenSave {
  const from = (
    saved && typeof saved === "object" ? saved : {}
  ) as Partial<SkyGardenSave>;
  const best: SkyGardenSave["best"] = {};
  for (const { id } of SKY_TRIALS) {
    const score = from.best?.[id];
    if (typeof score === "number" && score > 0 && score < 1000) {
      best[id] = score;
    }
  }
  return {
    chests: known(SKY_CHESTS, from.chests),
    isles: known(SKY_ISLES, from.isles),
    best,
  };
}

/** Les Jardins suspendus (sky-isles.ts), gardés dans le navigateur */
@Injectable({ providedIn: "root" })
export class SkyGardenService {
  private readonly save = signal<SkyGardenSave>(SkyGardenService.load());
  readonly found = this.save.asReadonly();
  readonly chests = computed<ReadonlySet<string>>(
    () => new Set(this.save().chests)
  );

  /** Un coffre ouvert : vrai la première fois */
  claim(id: string): boolean {
    const save = this.save();
    if (
      save.chests.includes(id) ||
      !SKY_CHESTS.some((chest) => chest.id === id)
    ) {
      return false;
    }
    this.store({ ...save, chests: [...save.chests, id] });
    return true;
  }

  /** Posé sur une île : vrai la première fois */
  visit(id: SkyIsleId): boolean {
    const save = this.save();
    if (save.isles.includes(id)) {
      return false;
    }
    this.store({ ...save, isles: [...save.isles, id] });
    return true;
  }

  best(id: SkyTrialId): number | null {
    return this.save().best[id] ?? null;
  }

  /** Un défi fini : l'ancien meilleur résultat (null : le premier) */
  record(id: SkyTrialId, score: number): number | null {
    const old = this.best(id);
    if (score > 0 && skyBetter(id, score, old)) {
      const save = this.save();
      this.store({ ...save, best: { ...save.best, [id]: score } });
    }
    return old;
  }

  import(saved: unknown) {
    this.store(clean(saved));
  }

  reset() {
    this.store(clean(null));
  }

  private store(save: SkyGardenSave) {
    this.save.set(save);
    try {
      localStorage.setItem(SKY_GARDEN_STORAGE_KEY, JSON.stringify(save));
    } catch {
      // (pas de stockage : gardé le temps de la page)
    }
  }

  private static load(): SkyGardenSave {
    try {
      return clean(
        JSON.parse(localStorage.getItem(SKY_GARDEN_STORAGE_KEY) ?? "{}")
      );
    } catch {
      return clean(null);
    }
  }
}
