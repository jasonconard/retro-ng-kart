import { Injectable, computed, effect, signal } from "@angular/core";
import {
  ExamLevel,
  PermitLevel,
  SCHOOL_STORAGE_KEY,
  SchoolSave,
  WeaponId,
  cleanSchoolSave,
  emptySchoolSave,
} from "./weapon-school";

/**
 * La sauvegarde de l'école des armes (weapon-school.ts) : les permis DONNÉS d'ailleurs
 * (le prélude donne le missile débutant). Les médailles des examens sont celles des
 * défis (challenge.service.ts, qui en tire les permis : `ChallengeService.permits`).
 */
@Injectable({ providedIn: "root" })
export class WeaponSchoolService {
  private readonly save = signal<SchoolSave>(WeaponSchoolService.load());
  /** Les permis donnés, par arme */
  readonly grants = computed(() => this.save().grants);

  constructor() {
    effect(() => {
      try {
        localStorage.setItem(SCHOOL_STORAGE_KEY, JSON.stringify(this.save()));
      } catch {
        // (pas de stockage : gardé le temps de la page)
      }
    });
  }

  private static load(): SchoolSave {
    try {
      return cleanSchoolSave(
        JSON.parse(localStorage.getItem(SCHOOL_STORAGE_KEY) ?? "null")
      );
    } catch {
      return emptySchoolSave();
    }
  }

  /**
   * Un permis donné d'ailleurs (le prélude : `grant("missile", 1)`) ; jamais moins
   * qu'un permis déjà donné
   */
  grant(weapon: WeaponId, level: ExamLevel) {
    this.save.update((save) => ({
      ...save,
      grants: {
        ...save.grants,
        [weapon]: Math.max(level, save.grants[weapon] ?? 0) as PermitLevel,
      },
    }));
  }

  // ---- La sauvegarde (Options › Données) ----

  snapshot(): SchoolSave {
    return structuredClone(this.save());
  }

  import(saved: unknown) {
    this.save.set(cleanSchoolSave(saved));
  }

  reset() {
    this.save.set(emptySchoolSave());
  }
}
