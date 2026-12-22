import { Injectable, inject } from "@angular/core";
import { ProgressService } from "../../menu/progress.service";
import { CupProgressService } from "../../menu/cup-progress.service";
import { CarnetService } from "../../engine/hub/carnet/carnet.service";
import { SettingsService } from "./settings.service";
import { ChallengeService } from "../../engine/hub/challenges/challenge.service";
import { ProgressionService } from "../../engine/hub/progression/progression.service";
import { AbilityService } from "../../engine/hub/progression/ability.service";
import type { AbilityId } from "../../engine/hub/progression/abilities";
import { WeaponSchoolService } from "../../engine/hub/school/weapon-school.service";

/** The save file's mark (kept: the files exported before Roam Riders still load) */
const SAVE_APP = "retro-ng-kart";
const SAVE_VERSION = 1;

/** What a reset erases */
export type ResetTarget = "challenges" | "cups" | "all";

/**
 * The player's save as a file: exported (the progress, the cups, the notebook, the
 * settings), loaded back, or erased. Shared by the Paramètres page and the pause's
 * Options › Données.
 */
@Injectable({ providedIn: "root" })
export class SaveService {
  private readonly progress = inject(ProgressService);
  private readonly cups = inject(CupProgressService);
  private readonly carnet = inject(CarnetService);
  private readonly settings = inject(SettingsService);
  private readonly challenges = inject(ChallengeService);
  private readonly progression = inject(ProgressionService);
  private readonly abilities = inject(AbilityService);
  private readonly school = inject(WeaponSchoolService);

  /** The save downloaded as a file */
  exportSave() {
    const save = {
      app: SAVE_APP,
      version: SAVE_VERSION,
      at: new Date().toISOString(),
      progress: this.progress.snapshot(),
      cups: this.cups.snapshot(),
      carnet: this.carnet.snapshot(),
      challenges: this.challenges.snapshot(),
      // (étape 2 des défis : les échanges de sceaux, les capacités gagnées)
      progression: this.progression.snapshot(),
      abilities: this.abilities.owned(),
      // (étape 3 : les permis d'armes donnés d'ailleurs, le prélude ; les médailles
      // des examens sont dans `challenges`)
      school: this.school.snapshot(),
      settings: this.settings.value,
    };
    const blob = new Blob([JSON.stringify(save, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `roam-riders-sauvegarde-${save.at.slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** A save file loaded: true when it was one */
  async importSave(file: File): Promise<boolean> {
    try {
      const save = JSON.parse(await file.text());
      if (save?.app !== SAVE_APP) {
        return false;
      }
      this.progress.import(save.progress);
      this.cups.import(save.cups);
      if (save.carnet) {
        this.carnet.import(save.carnet);
      }
      if (save.challenges) {
        this.challenges.import(save.challenges);
      }
      if (save.progression) {
        this.progression.import(save.progression);
      }
      if (Array.isArray(save.abilities)) {
        for (const id of save.abilities as AbilityId[]) {
          this.abilities.grant(id);
        }
      }
      if (save.school) {
        this.school.import(save.school);
      }
      if (save.settings) {
        this.settings.import(save.settings);
      }
      return true;
    } catch {
      return false;
    }
  }

  reset(target: ResetTarget) {
    if (target === "challenges" || target === "all") {
      this.progress.reset();
      this.challenges.reset();
      this.progression.reset();
    }
    if (target === "cups" || target === "all") {
      this.cups.reset();
    }
    if (target === "all") {
      this.carnet.reset();
      this.abilities.reset();
      this.school.reset();
    }
  }
}
