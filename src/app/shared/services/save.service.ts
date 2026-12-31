import { isNativeApp, shareFile } from "../native";
import { Injectable, inject } from "@angular/core";
import { ProgressService } from "../../menu/progress.service";
import { VehicleStoreService } from "../../menu/vehicle-store.service";
import { ShopStoreService } from "../../menu/shop-store.service";
import { CupProgressService } from "../../menu/cup-progress.service";
import { CarnetService } from "../../engine/hub/carnet/carnet.service";
import { CupService } from "../../engine/hub/cup/cup.service";
import { CustomCupService } from "../../engine/hub/cup/custom-cup.service";
import { SettingsService } from "./settings.service";
import { ChallengeService } from "../../engine/hub/challenges/challenge.service";
import { ProgressionService } from "../../engine/hub/progression/progression.service";
import { AbilityService } from "../../engine/hub/progression/ability.service";
import { IsletService } from "../../engine/hub/islets/islet.service";
import { StyleRewardsService } from "../../menu/style-rewards.service";
import { QuestService } from "../../engine/hub/quests/quest.service";
import { ArchipelService } from "../../engine/hub/archipel/archipel.service";
import { DeepService } from "../../engine/hub/deep/deep.service";
import { AloftService } from "../../engine/hub/aloft/aloft.service";
import { SkyGardenService } from "../../engine/hub/sky-garden/sky-garden.service";
import { TinyService } from "../../engine/hub/tiny/tiny.service";
import { SanctuaryService } from "../../engine/hub/sanctuary/sanctuary.service";
import { ClimbService } from "../../engine/hub/progression/climb.service";
import { NookService } from "../../engine/hub/progression/nook.service";
import { LavaFindService } from "../../engine/hub/progression/lava-find.service";
import { GhostFindService } from "../../engine/hub/progression/ghost-find.service";
import { TreasureService } from "../../engine/hub/treasures/treasure.service";
import type { AbilityId } from "../../engine/hub/progression/abilities";
import { WeaponSchoolService } from "../../engine/hub/school/weapon-school.service";
import { BossService } from "../../engine/hub/boss/boss.service";
import { FairService } from "../../engine/hub/prelude/fair.service";
import { MusicLibraryService } from "../../engine/music/library/music-library.service";
import { PreludeService } from "../../engine/hub/prelude/prelude.service";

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
  private readonly cupRun = inject(CupService);
  private readonly customCups = inject(CustomCupService);
  private readonly carnet = inject(CarnetService);
  private readonly settings = inject(SettingsService);
  private readonly challenges = inject(ChallengeService);
  private readonly progression = inject(ProgressionService);
  private readonly abilities = inject(AbilityService);
  private readonly vehicles = inject(VehicleStoreService);
  private readonly shop = inject(ShopStoreService);
  private readonly islets = inject(IsletService);
  private readonly deep = inject(DeepService);
  private readonly climbs = inject(ClimbService);
  private readonly nooks = inject(NookService);
  private readonly style = inject(StyleRewardsService);
  private readonly quests = inject(QuestService);
  private readonly lava = inject(LavaFindService);
  private readonly ghosts = inject(GhostFindService);
  private readonly treasures = inject(TreasureService);
  private readonly aloft = inject(AloftService);
  private readonly skyGarden = inject(SkyGardenService);
  private readonly tiny = inject(TinyService);
  private readonly sanctuary = inject(SanctuaryService);
  private readonly school = inject(WeaponSchoolService);
  private readonly bosses = inject(BossService);
  private readonly prelude = inject(PreludeService);
  private readonly fair = inject(FairService);
  private readonly archipel = inject(ArchipelService);
  private readonly musics = inject(MusicLibraryService);

  /** The save as its file has it */
  snapshot() {
    return {
      app: SAVE_APP,
      version: SAVE_VERSION,
      at: new Date().toISOString(),
      progress: this.progress.snapshot(),
      cups: this.cups.snapshot(),
      // (la coupe commencée, à reprendre)
      cupRun: this.cupRun.snapshot(),
      // (les coupes composées, leurs meilleures places)
      customCups: this.customCups.snapshot(),
      carnet: this.carnet.snapshot(),
      challenges: this.challenges.snapshot(),
      // (the time trials' ghosts: their records' runs)
      ghosts: this.challenges.ghostsSnapshot(),
      // (the bosses beaten: their seals, their best times)
      bosses: this.bosses.snapshot(),
      // (the prelude: where the player is in it, its permit)
      prelude: this.prelude.snapshot(),
      // (le carnet de fête de la kermesse)
      fair: this.fair.snapshot(),
      // (l'archipel : ses îles et tout ce qu'on y a construit)
      archipel: this.archipel.snapshot(),
      // (étape 2 des défis : les échanges de sceaux, les capacités gagnées)
      progression: this.progression.snapshot(),
      abilities: this.abilities.owned(),
      // (les véhicules achetés à la boutique, ou donnés)
      vehicles: this.vehicles.snapshot(),
      // (tenues, peintures, pièces du kart et spécialités achetées)
      shop: this.shop.snapshot(),
      // (les secrets des îlots)
      islets: this.islets.found(),
      // (le grand fond : ses zones, ses coffres, ses pages, la Ronde des perles)
      deep: this.deep.found(),
      // (les trésors en haut des parois marquées)
      climbs: this.climbs.found(),
      nooks: this.nooks.found(),
      // (ce qui se gagne et ne s'achète pas : les peintures des champions, les quêtes)
      style: this.style.snapshot(),
      // (les petites quêtes : celle en cours, les faites)
      quests: this.quests.snapshot(),
      // (le trésor de l'îlot du Titan)
      lava: this.lava.found(),
      // (les coffres que montre la lanterne spectrale)
      lantern: this.ghosts.found(),
      // (les trésors légendaires, au musée)
      treasures: this.treasures.found(),
      // (les îles du ciel : leurs trésors, la Descente du Dragon)
      aloft: this.aloft.found(),
      jardins: this.skyGarden.found(),
      // (le village miniature : son trésor, la Tournée des loupiotes)
      tiny: this.tiny.found(),
      // (le sanctuaire des Quatre Sceaux : son étape, ses roues, son temps)
      sanctuary: this.sanctuary.state(),
      // (étape 3 : les permis d'armes donnés d'ailleurs, le prélude ; les médailles
      // des examens sont dans `challenges`)
      school: this.school.snapshot(),
      // (les morceaux entendus, les favoris)
      musics: this.musics.snapshot(),
      settings: this.settings.value,
    };
  }

  /** The save downloaded as a file */
  exportSave() {
    const save = this.snapshot();
    const name = `roam-riders-sauvegarde-${save.at.slice(0, 10)}.json`;
    const text = JSON.stringify(save, null, 2);
    if (isNativeApp()) {
      void shareFile(name, text);
      return;
    }
    const blob = new Blob([text], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** A save file loaded: true when it was one */
  async importSave(file: File): Promise<boolean> {
    try {
      return this.importData(JSON.parse(await file.text()));
    } catch {
      return false;
    }
  }

  /**
   * A save file's content loaded: true when it was one. A part the file has
   * replaces the browser's; a part it has not (a file of an older version) stays
   * as it is — but the prelude (a file without it: a player who had played, the
   * prelude finished), the ghosts (they go with the records loaded), and what the
   * coins bought or gave (the vehicles, the treasures of the islets, the deep, the
   * walls and the sky: they go with the coins loaded, else a file of before them
   * would give the coins back and keep the rest)
   */
  importData(save: Record<string, unknown> | null): boolean {
    try {
      if (save?.["app"] !== SAVE_APP) {
        return false;
      }
      this.progress.import(save["progress"]);
      this.cups.import(save["cups"]);
      this.cupRun.import(save["cupRun"]);
      if (save["customCups"]) {
        this.customCups.import(save["customCups"]);
      }
      if (save["carnet"]) {
        this.carnet.import(save["carnet"]);
      }
      if (save["challenges"]) {
        this.challenges.import(save["challenges"], save["ghosts"]);
        this.vehicles.import(save["vehicles"]);
        this.shop.import(save["shop"]);
        this.islets.import(save["islets"]);
        this.deep.import(save["deep"]);
        this.climbs.import(save["climbs"]);
        this.nooks.import(save["nooks"]);
        this.style.import(save["style"]);
        // (une sauvegarde d'avant les peintures des coupes)
        this.cupRun.grant();
        this.quests.import(save["quests"]);
        this.lava.import(save["lava"]);
        this.ghosts.import(save["lantern"]);
        this.treasures.import(save["treasures"]);
        this.aloft.import(save["aloft"]);
        this.skyGarden.import(save["jardins"]);
        this.tiny.import(save["tiny"]);
        this.sanctuary.import(save["sanctuary"]);
      }
      if (save["bosses"]) {
        this.bosses.import(save["bosses"]);
      }
      if (save["progression"]) {
        this.progression.import(save["progression"]);
      }
      if (Array.isArray(save["abilities"])) {
        // (the file's abilities, none more)
        this.abilities.reset();
        for (const id of save["abilities"] as AbilityId[]) {
          this.abilities.grant(id);
        }
      }
      if (save["school"]) {
        this.school.import(save["school"]);
      }
      this.prelude.import(save["prelude"]);
      // (un fichier d'avant lui : les leçons déjà faites y sont tamponnées)
      this.fair.import(save["fair"], this.prelude.snapshot());
      this.archipel.import(save["archipel"]);
      if (save["musics"]) {
        this.musics.import(save["musics"]);
      }
      if (save["settings"]) {
        this.settings.import(save["settings"]);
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
      // (la même règle qu'au chargement d'un fichier : ce que les pièces ont acheté
      // et ce qui en a donné suit les pièces, donc tout trésor de l'île se regagne)
      this.vehicles.reset();
      // (ses cadeaux aussi se regagnent)
      this.fair.reset();
      this.shop.reset();
      this.islets.reset();
      this.climbs.reset();
      this.nooks.reset();
      this.style.reset();
      this.quests.reset();
      this.lava.reset();
      this.ghosts.reset();
      this.treasures.reset();
      this.aloft.reset();
      this.skyGarden.reset();
      this.tiny.reset();
      this.sanctuary.reset();
      this.deep.restart();
    }
    if (target === "cups" || target === "all") {
      this.cups.reset();
      this.cupRun.reset();
      this.customCups.reset();
    }
    if (target === "all") {
      this.carnet.reset();
      this.abilities.reset();
      this.deep.reset();
      this.school.reset();
      this.bosses.reset();
      // (a new game: the prelude again, the kart in its basin)
      this.prelude.reset();
      this.archipel.reset();
      this.musics.reset();
    }
  }
}
