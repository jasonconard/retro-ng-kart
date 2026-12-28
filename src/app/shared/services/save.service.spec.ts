import { QuestService } from "../../engine/hub/quests/quest.service";
import { TestBed } from "@angular/core/testing";
import { SaveService } from "./save.service";
import { AudioService } from "../../engine/services/audio.service";
import { HubService } from "../../engine/hub/hub.service";
import { ChallengeService } from "../../engine/hub/challenges/challenge.service";
import { PreludeService } from "../../engine/hub/prelude/prelude.service";
import { WeaponSchoolService } from "../../engine/hub/school/weapon-school.service";
import { BossService } from "../../engine/hub/boss/boss.service";
import { ProgressionService } from "../../engine/hub/progression/progression.service";
import { AbilityService } from "../../engine/hub/progression/ability.service";
import {
  PRELUDE_PLACES,
  PRELUDE_STORAGE_KEY,
  finishedPrelude,
} from "../../engine/hub/prelude/prelude-catalog";
import { BOSSES } from "../../engine/hub/boss/boss-catalog";
import { IsletService } from "../../engine/hub/islets/islet.service";
import { ABILITIES } from "../../engine/hub/progression/abilities";
import { VehicleStoreService } from "../../menu/vehicle-store.service";
import { ShopStoreService } from "../../menu/shop-store.service";
import { DEEP_CHESTS } from "../../engine/hub/deep/deep-layout";
import { VEHICLES } from "../../menu/catalog";
import { AloftService } from "../../engine/hub/aloft/aloft.service";
import { SkyGardenService } from "../../engine/hub/sky-garden/sky-garden.service";
import { TinyService } from "../../engine/hub/tiny/tiny.service";
import { SanctuaryService } from "../../engine/hub/sanctuary/sanctuary.service";
import { ClimbService } from "../../engine/hub/progression/climb.service";
import { NookService } from "../../engine/hub/progression/nook.service";
import { LavaFindService } from "../../engine/hub/progression/lava-find.service";
import { GhostFindService } from "../../engine/hub/progression/ghost-find.service";
import { CLIMB_WALLS } from "../../engine/hub/progression/climb-places";
import { DeepService } from "../../engine/hub/deep/deep.service";
import { ArchipelService } from "../../engine/hub/archipel/archipel.service";
import { StyleRewardsService } from "../../menu/style-rewards.service";
import { TreasureService } from "../../engine/hub/treasures/treasure.service";

describe("SaveService (Options › Données)", () => {
  /** The hub: anything asked of it answered by a spy; the kart on the big island */
  const kart = { x: 10_900, y: 12_300 };
  let hub: Record<string | symbol, unknown>;
  let saves: SaveService;

  beforeEach(() => {
    localStorage.clear();
    hub = new Proxy(
      // (`archipel` : null tant que l'île n'est pas chargée, comme dans le jeu)
      {
        kart: () => kart,
        teleport: vi.fn(async () => null),
        archipel: null,
      },
      {
        get: (target: Record<string | symbol, unknown>, key) =>
          key in target ? target[key] : (target[key] = vi.fn()),
      }
    );
    TestBed.configureTestingModule({
      providers: [
        { provide: HubService, useValue: hub },
        { provide: AudioService, useValue: { setVolumes: () => undefined } },
      ],
    });
    saves = TestBed.inject(SaveService);
    TestBed.tick();
  });

  it("exporte le prélude, l'école, les boss, les fantômes, les échanges et les capacités", () => {
    const prelude = TestBed.inject(PreludeService);
    TestBed.inject(WeaponSchoolService).grant("rock", 2);
    const save = saves.snapshot();
    expect(save.prelude).toEqual(prelude.snapshot());
    expect(save.school.grants.rock).toBe(2);
    expect(save.bosses.beaten).toEqual([]);
    expect(save.ghosts).toEqual({});
    expect(save.progression).toEqual({ exchanged: [] });
    expect(save.abilities).toEqual([]);
    expect(save.islets).toEqual([]);
    // (relu tel quel : JSON)
    expect(JSON.parse(JSON.stringify(save)).prelude.version).toBe(1);
  });

  it("recharge un fichier : prélude, permis, boss, fantômes et capacités remplacés", () => {
    const boss = BOSSES[0].id;
    const ability = ABILITIES[0].id;
    const file = {
      ...saves.snapshot(),
      challenges: {
        ...TestBed.inject(ChallengeService).snapshot(),
        best: { "trial-ville": 30 },
      },
      prelude: finishedPrelude(),
      school: { version: 1, grants: { shuriken: 3 } },
      bosses: { beaten: [boss], best: { [boss]: 61_000 }, announced: [boss] },
      // (le second : son record remis à zéro, le fantôme part avec)
      ghosts: { "trial-ville": "abc", "trial-nord": "abc" },
      abilities: [ability, "inconnue"],
      islets: ["coffre", "inconnu"],
    };
    expect(saves.importData(JSON.parse(JSON.stringify(file)))).toBe(true);
    TestBed.tick();
    const prelude = TestBed.inject(PreludeService);
    expect(prelude.active()).toBe(false);
    expect(JSON.parse(localStorage.getItem(PRELUDE_STORAGE_KEY)!).done).toBe(
      true
    );
    // (le permis missile du prélude donné à l'école, le shuriken du fichier gardé)
    const school = TestBed.inject(WeaponSchoolService).grants();
    expect(school.shuriken).toBe(3);
    expect(school.missile).toBe(1);
    expect(TestBed.inject(BossService).beaten()).toEqual([boss]);
    expect(TestBed.inject(ChallengeService).hasGhost("trial-ville")).toBe(true);
    expect(TestBed.inject(ChallengeService).hasGhost("trial-nord")).toBe(false);
    expect(TestBed.inject(AbilityService).owned()).toEqual([ability]);
    expect(TestBed.inject(IsletService).found()).toEqual(["coffre"]);
    saves.reset("challenges");
    // (les pièces du coffre sont parties : il se regagne)
    expect(TestBed.inject(IsletService).count()).toBe(0);
    // (la sortie de la cuvette : pas de retour forcé, le prélude est fini)
    expect(hub["teleport"]).not.toHaveBeenCalled();
  });

  it("les petites quêtes : exportées, rechargées, reperdues avec les pièces", () => {
    const quests = TestBed.inject(QuestService);
    const file = JSON.parse(JSON.stringify(saves.snapshot()));
    expect(file.quests).toEqual({ active: null, done: [] });
    file.quests = { active: { id: "hulotte" }, done: ["balai-fugueur"] };
    saves.importData(file);
    expect(quests.active()?.id).toBe("hulotte");
    expect(quests.done()).toEqual(["balai-fugueur"]);
    // (un fichier d'avant les quêtes : ses pièces, donc aucune faite)
    delete file.quests;
    saves.importData(file);
    expect(quests.done()).toEqual([]);
    quests.import({ done: ["hulotte"] });
    saves.reset("challenges");
    expect(quests.done()).toEqual([]);
  });

  it("le grand fond : exporté, rechargé (l'inconnu écarté), remis à zéro", () => {
    const deep = TestBed.inject(DeepService);
    expect(deep.add("zones", "coraux")).toBe(true);
    expect(deep.add("zones", "coraux")).toBe(false);
    expect(deep.round(30)).toBeNull();
    expect(deep.round(35)).toBe(30);
    const file = JSON.parse(JSON.stringify(saves.snapshot()));
    expect(file.deep).toMatchObject({ zones: ["coraux"], best: 30 });
    file.deep.zones.push("inconnue");
    file.deep.best = -4;
    saves.importData(file);
    expect(deep.found()).toMatchObject({ zones: ["coraux"], best: null });
    saves.reset("all");
    expect(deep.found().zones).toEqual([]);
  });

  it("les îles du ciel : exportées, rechargées avec les pièces, remises à zéro", () => {
    const aloft = TestBed.inject(AloftService);
    expect(aloft.claim("gres-temple")).toBe(true);
    expect(aloft.claim("gres-temple")).toBe(false);
    expect(aloft.claim("gres-nuage")).toBe(false);
    expect(aloft.record(40)).toBeNull();
    expect(aloft.record(33)).toBe(40);
    const file = JSON.parse(JSON.stringify(saves.snapshot()));
    expect(file.aloft).toEqual({ chests: ["gres-temple"], best: 33 });
    saves.reset("all");
    expect(aloft.found()).toEqual({ chests: [], best: null });
    file.aloft.chests.push("inconnue");
    saves.importData(file);
    expect(aloft.found()).toEqual({ chests: ["gres-temple"], best: 33 });
    // (un fichier d'avant le ciel : ses pièces, donc aucun de ses trésors)
    delete file.aloft;
    saves.importData(file);
    expect(aloft.chests().size).toBe(0);
    // (un fichier sans les pièces : rien de touché)
    aloft.claim("nid");
    saves.importData({ app: "retro-ng-kart", version: 1 });
    expect(aloft.chests().has("nid")).toBe(true);
  });

  it("les Jardins suspendus : exportés, rechargés avec les pièces, remis à zéro", () => {
    const garden = TestBed.inject(SkyGardenService);
    expect(garden.claim("jarre")).toBe(true);
    expect(garden.claim("jarre")).toBe(false);
    expect(garden.claim("inconnu")).toBe(false);
    expect(garden.visit("seuil")).toBe(true);
    expect(garden.record("sauts", 40)).toBeNull();
    expect(garden.record("sauts", 30)).toBe(40);
    expect(garden.record("figures", 6)).toBeNull();
    expect(garden.record("figures", 4)).toBe(6);
    const kept = {
      chests: ["jarre"],
      isles: ["seuil"],
      best: { sauts: 30, figures: 6 },
    };
    const file = JSON.parse(JSON.stringify(saves.snapshot()));
    expect(file.jardins).toEqual(kept);
    saves.reset("challenges");
    expect(garden.found()).toEqual({ chests: [], isles: [], best: {} });
    file.jardins.chests.push("inconnu");
    file.jardins.best.vol = "vite";
    saves.importData(file);
    expect(garden.found()).toEqual(kept);
    // (un fichier d'avant les jardins : ses pièces, donc aucun de leurs coffres)
    delete file.jardins;
    saves.importData(file);
    expect(garden.chests().size).toBe(0);
    saves.reset("all");
  });

  it("le village miniature : exporté, rechargé avec les pièces, remis à zéro ; un fichier d'avant lui reste valide", () => {
    const tiny = TestBed.inject(TinyService);
    expect(tiny.claim()).toBe(true);
    expect(tiny.claim()).toBe(false);
    expect(tiny.record(12)).toBeNull();
    const file = JSON.parse(JSON.stringify(saves.snapshot()));
    expect(file.tiny).toEqual({ treasure: true, best: 12 });
    saves.reset("all");
    expect(tiny.found()).toEqual({ treasure: false, best: null });
    saves.importData(file);
    expect(tiny.found()).toEqual({ treasure: true, best: 12 });
    delete file.tiny;
    saves.importData(file);
    expect(tiny.found()).toEqual({ treasure: false, best: null });
  });

  it("le sanctuaire : exporté, rechargé avec les pièces, remis à zéro ; un fichier d'avant lui reste valide", () => {
    const place = TestBed.inject(SanctuaryService);
    place.reach(2);
    expect(place.finish()).toBe(true);
    expect(place.finish()).toBe(false);
    expect(place.record(70)).toBeNull();
    expect(place.record(90)).toBe(70);
    place.reach(1);
    const kept = { seals: 1, done: true, best: 70 };
    const file = JSON.parse(JSON.stringify(saves.snapshot()));
    expect(file.sanctuary).toEqual(kept);
    saves.reset("challenges");
    expect(place.state()).toEqual({ seals: 0, done: false, best: null });
    saves.importData(file);
    expect(place.state()).toEqual(kept);
    saves.importData({
      ...file,
      sanctuary: { seals: 9, done: "oui", best: -3 },
    });
    expect(place.state()).toEqual({ seals: 0, done: false, best: null });
    delete file.sanctuary;
    saves.importData(file);
    expect(place.done()).toBe(false);
  });

  it("les trésors légendaires : exportés, rechargés, remis à zéro ; un fichier d'avant eux reste valide", () => {
    const treasures = TestBed.inject(TreasureService);
    expect(treasures.claim("gres")).toBe(true);
    const file = JSON.parse(JSON.stringify(saves.snapshot()));
    expect(file.treasures).toEqual(["gres"]);
    saves.reset("challenges");
    expect(treasures.count()).toBe(0);
    saves.importData(file);
    expect(treasures.has("gres")).toBe(true);
    delete file.treasures;
    saves.importData(file);
    expect(treasures.count()).toBe(0);
  });

  it("les défis remis à zéro : tout trésor qui a donné des pièces se regagne, d'une seule règle", () => {
    const challenges = TestBed.inject(ChallengeService);
    const deep = TestBed.inject(DeepService);
    const islets = TestBed.inject(IsletService);
    const climbs = TestBed.inject(ClimbService);
    const aloft = TestBed.inject(AloftService);
    const nooks = TestBed.inject(NookService);
    const lava = TestBed.inject(LavaFindService);
    const ghosts = TestBed.inject(GhostFindService);
    const wall = CLIMB_WALLS.find((one) => one.treasure)!.id;
    const fill = () => {
      challenges.earn(500);
      deep.add("zones", "coraux");
      deep.add("chests", DEEP_CHESTS[0].id);
      deep.add("pages", "corail");
      deep.round(30);
      islets.find("coffre");
      expect(climbs.claim(wall)).toBe(true);
      expect(nooks.claim("terrier-foret")).toBe(true);
      expect(lava.claim("ilot-titan")).toBe(true);
      expect(ghosts.claim("noyes")).toBe(true);
      expect(aloft.claim("gres-temple")).toBe(true);
    };
    fill();
    // (les coupes n'ont rien à voir avec les trésors)
    saves.reset("cups");
    expect(deep.chests().size).toBe(1);
    saves.reset("challenges");
    expect(challenges.coins()).toBe(0);
    // (les zones vues restent sur la carte, comme le carnet de l'île)
    expect(deep.found()).toEqual({
      zones: ["coraux"],
      chests: [],
      pages: [],
      best: null,
    });
    expect(islets.count()).toBe(0);
    expect(climbs.found()).toEqual([]);
    expect(nooks.found()).toEqual([]);
    expect(lava.found()).toEqual([]);
    expect(ghosts.found()).toEqual([]);
    expect(aloft.found()).toEqual({ chests: [], best: null });
    // (et se regagne vraiment)
    fill();
    expect(challenges.coins()).toBe(500);
    // Un fichier d'avant ces trésors : ses pièces, donc aucun d'eux
    const file = JSON.parse(JSON.stringify(saves.snapshot()));
    for (const part of [
      "deep",
      "islets",
      "climbs",
      "nooks",
      "lava",
      "lantern",
      "aloft",
      "tiny",
    ]) {
      delete file[part];
    }
    saves.importData(file);
    expect(
      deep.chests().size +
        islets.count() +
        climbs.found().length +
        nooks.found().length +
        lava.found().length +
        ghosts.found().length +
        aloft.chests().size
    ).toBe(0);
    saves.reset("all");
    expect(deep.found().zones).toEqual([]);
  });

  it("garde les îles de l'archipel et les récompenses de style dans le fichier", () => {
    const archipel = TestBed.inject(ArchipelService);
    const style = TestBed.inject(StyleRewardsService);
    archipel.rename("Mon atoll");
    style.award("champion-ville");
    const file = JSON.parse(JSON.stringify(saves.snapshot()));
    saves.reset("all");
    expect(archipel.plots()[0].name).not.toBe("Mon atoll");
    expect(style.won()).toEqual([]);
    expect(saves.importData(file)).toBe(true);
    expect(archipel.plots()[0].name).toBe("Mon atoll");
    expect(style.won()).toEqual(["champion-ville"]);
    // (un fichier d'avant l'archipel : les îles restent)
    delete file.archipel;
    saves.importData(file);
    expect(archipel.plots()[0].name).toBe("Mon atoll");
  });

  it("un fichier d'avant la boutique et le fond : ses pièces, donc ni achats ni coffres", () => {
    const vehicles = TestBed.inject(VehicleStoreService);
    const deep = TestBed.inject(DeepService);
    const id = VEHICLES.at(-1)!.id;
    vehicles.grant(id);
    deep.add("chests", DEEP_CHESTS[0].id);
    // (un aller et retour : tout gardé)
    const file = JSON.parse(JSON.stringify(saves.snapshot()));
    vehicles.reset();
    deep.reset();
    saves.importData(file);
    expect(vehicles.owned()).toEqual([id]);
    expect(deep.chests().has(DEEP_CHESTS[0].id)).toBe(true);
    delete file.vehicles;
    delete file.deep;
    expect(saves.importData(file)).toBe(true);
    expect(vehicles.owned()).toEqual([]);
    expect(deep.chests().size).toBe(0);
    // (un fichier sans les pièces : rien de touché)
    vehicles.grant(id);
    saves.importData({ app: "retro-ng-kart", version: 1 });
    expect(vehicles.owned()).toEqual([id]);
  });

  it("les achats de la boutique suivent les pièces : chargées, d'un fichier d'avant, remises à zéro", () => {
    const shop = TestBed.inject(ShopStoreService);
    shop.grant("loki-vacances");
    // (un achat d'une version plus récente : gardé)
    shop.grant("peinture-2030");
    const file = JSON.parse(JSON.stringify(saves.snapshot()));
    saves.reset("cups");
    expect(shop.owned()).toHaveLength(2);
    saves.reset("challenges");
    expect(shop.owned()).toEqual([]);
    expect(saves.importData(file)).toBe(true);
    expect(shop.owned()).toEqual(["loki-vacances", "peinture-2030"]);
    delete file.shop;
    expect(saves.importData(file)).toBe(true);
    expect(shop.owned()).toEqual([]);
    shop.grant("loki-vacances");
    saves.importData({ app: "retro-ng-kart", version: 1 });
    expect(shop.owned()).toEqual(["loki-vacances"]);
  });

  it("un fichier d'avant le prélude : le prélude compté fini ; les fantômes repartent de zéro", () => {
    TestBed.inject(ChallengeService).import({}, { "trial-ville": "abc" });
    const old = { app: "retro-ng-kart", version: 1, challenges: {} };
    expect(saves.importData(old)).toBe(true);
    expect(TestBed.inject(PreludeService).active()).toBe(false);
    expect(TestBed.inject(PreludeService).legacy()).toBe(true);
    expect(TestBed.inject(ChallengeService).hasGhost("trial-ville")).toBe(
      false
    );
    expect(saves.importData({ app: "autre" })).toBe(false);
  });

  it("tout remettre à zéro : prélude neuf (le kart ramené dans la cuvette), école, boss, échanges", () => {
    const prelude = TestBed.inject(PreludeService);
    saves.importData({ ...saves.snapshot(), prelude: finishedPrelude() });
    TestBed.inject(WeaponSchoolService).grant("oil", 2);
    expect(prelude.active()).toBe(false);
    saves.reset("challenges");
    // (les défis seulement : le prélude et l'école gardés)
    expect(prelude.active()).toBe(false);
    expect(TestBed.inject(WeaponSchoolService).grants().oil).toBe(2);
    saves.reset("all");
    TestBed.tick();
    expect(prelude.active()).toBe(true);
    expect(TestBed.inject(WeaponSchoolService).grants()).toEqual({});
    expect(TestBed.inject(BossService).beaten()).toEqual([]);
    expect(TestBed.inject(ProgressionService).snapshot()).toEqual({
      exchanged: [],
    });
    const spawn = PRELUDE_PLACES.spawn;
    expect(hub["teleport"]).toHaveBeenCalledWith(
      spawn.x,
      spawn.y,
      spawn.direction,
      true
    );
  });
});
