import { signal } from "@angular/core";
import { AudioService } from "../../services/audio.service";
import { SettingsService } from "../../../shared/services/settings.service";
import { TestBed } from "@angular/core/testing";
import { ProgressService } from "../../../menu/progress.service";
import { CarnetService, faunaRegion } from "../carnet/carnet.service";
import {
  CARNET_COUNTED_SPECIES,
  CARNET_PLACES,
} from "../carnet/carnet-catalog";
import { ChallengeService } from "../challenges/challenge.service";
import { NoticeService } from "../notices/notice.service";
import { BOSSES, BOSSES_STORAGE_KEY, bossBeaten } from "./boss-catalog";
import {
  ABILITIES_STORAGE_KEY,
  AbilityService,
} from "../progression/ability.service";
import { BOSS_RULE, BossService } from "./boss.service";

/** The carnet of a zone all found, as the former rule counted it */
const zoneFound = (zone: string) => ({
  places: Object.fromEntries(
    CARNET_PLACES.filter((place) => place.region === zone).map((place) => [
      place.id,
      { at: 0, clock: "", weather: "" },
    ])
  ),
  species: Object.fromEntries(
    CARNET_COUNTED_SPECIES.filter(
      (kind) => faunaRegion(kind.group) === zone
    ).map((kind) => [kind.id, { at: 0, clock: "", weather: "" }])
  ),
});

describe("BossService", () => {
  let award: ReturnType<typeof vi.fn>;
  let places: ReturnType<typeof signal<Record<string, unknown>>>;
  let species: ReturnType<typeof signal<Record<string, unknown>>>;
  let medals: ReturnType<typeof signal<Record<string, number>>>;

  beforeEach(() => {
    localStorage.removeItem(BOSSES_STORAGE_KEY);
    award = vi.fn();
    places = signal<Record<string, unknown>>({});
    species = signal<Record<string, unknown>>({});
    medals = signal<Record<string, number>>({});
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CarnetService,
          useValue: { places, species },
        },
        { provide: ChallengeService, useValue: { award, medals } },
        { provide: AudioService, useValue: { setVolumes: vi.fn() } },
      ],
    });
    TestBed.inject(SettingsService).update({ language: "fr" });
  });

  afterEach(() => localStorage.removeItem(BOSSES_STORAGE_KEY));

  it("gives its coins, its success and its accessory once", () => {
    const bosses = TestBed.inject(BossService);
    const first = bosses.defeated("sand-serpent", 90_000);
    TestBed.tick();
    expect(first).toEqual({
      first: true,
      coins: 250,
      accessory: "Crête des dunes",
      success: "Charmeur de serpent",
      record: true,
    });
    expect(award).toHaveBeenCalledExactlyOnceWith("Charmeur de serpent", 250);
    // (the garage's accessory: unlocked by the save)
    expect(bossBeaten("sand-serpent")).toBe(true);
    const again = bosses.defeated("sand-serpent", 100_000);
    expect(again).toEqual(
      expect.objectContaining({ first: false, coins: 0, record: false })
    );
    expect(award).toHaveBeenCalledTimes(1);
    // (faster: a record, still no reward)
    expect(bosses.defeated("sand-serpent", 80_000)?.record).toBe(true);
    expect(award).toHaveBeenCalledTimes(1);
  });

  it("Bourbeux gives the amphibious kart for good, told once", () => {
    const { set } = TestBed.inject(AbilityService);
    set.owned.delete("amphibie");
    const bosses = TestBed.inject(BossService);
    const notices = TestBed.inject(NoticeService);
    expect(bosses.defeated("bourbeux", 200_000)?.ability).toBe("Kart amphibie");
    expect(set.owned.has("amphibie")).toBe(true);
    const told = () => notices.shown().filter((one) => one.kind === "hint");
    expect(told()).toHaveLength(1);
    bosses.defeated("bourbeux", 190_000);
    expect(told()).toHaveLength(1);
    set.owned.delete("amphibie");
    localStorage.removeItem("retro-ng-kart.abilities.v1");
  });

  it("the Kraken beaten: the diving won", () => {
    const { set } = TestBed.inject(AbilityService);
    set.owned.delete("plongee");
    const bosses = TestBed.inject(BossService);
    expect(bosses.defeated("kraken", 150_000)?.ability).toBe("Plongée");
    expect(set.owned.has("plongee")).toBe(true);
    set.owned.delete("plongee");
    localStorage.removeItem("retro-ng-kart.abilities.v1");
  });

  it("the eagle beaten gives the claw tyres", () => {
    const { set } = TestBed.inject(AbilityService);
    set.owned.delete("grimpeur");
    const reward = TestBed.inject(BossService).defeated("aigle", 200_000);
    expect(reward?.ability).toBe("Pneus à griffes");
    expect(reward?.coins).toBe(600);
    expect(set.owned.has("grimpeur")).toBe(true);
    set.owned.delete("grimpeur");
    localStorage.removeItem("retro-ng-kart.abilities.v1");
  });

  it("a defeat gives and takes nothing", () => {
    TestBed.inject(BossService);
    TestBed.tick();
    expect(award).not.toHaveBeenCalled();
    expect(bossBeaten("sand-serpent")).toBe(false);
  });

  it("tells a boss opening once (its 3 challenges in bronze), on top of the notices", () => {
    const bosses = TestBed.inject(BossService);
    const notices = TestBed.inject(NoticeService);
    TestBed.tick();
    expect(notices.shown()).toEqual([]);
    // (the zone all found: no longer enough)
    const found = zoneFound("desert");
    places.set(found.places);
    species.set(found.species);
    TestBed.tick();
    expect(bosses.unlocked()).toEqual([]);
    expect(notices.shown()).toEqual([]);
    // (2 challenges out of 3: still asleep, how many told)
    medals.set({ "trial-desert": 1, "drift-desert": 3, "carnet-desert": 3 });
    TestBed.tick();
    expect(bosses.unlocked()).toEqual([]);
    expect(bosses.progress()["sand-serpent"]).toEqual({ done: 2, total: 3 });
    expect(notices.shown()[0]).toEqual(
      expect.objectContaining({
        kind: "hint",
        eyebrow: "Boss endormi · défis 2/3",
        name: "Réussis les 3 défis en bronze",
      })
    );
    notices.clear();
    medals.set({ ...medals(), "jump-desert": 1 });
    TestBed.tick();
    expect(bosses.guide()).toBe("sand-serpent");
    expect(notices.shown()[0]).toEqual(
      expect.objectContaining({
        kind: "boss",
        name: "Un boss vous attend…",
        eyebrow: "Boss · Désert d'Ocre · défis 3/3",
      })
    );
    medals.set({ ...medals() });
    TestBed.tick();
    expect(
      [...notices.shown(), notices.waiting()].filter(
        (notice) => notice?.kind === "boss"
      )
    ).toHaveLength(1);
    notices.clear();
  });

  it("keeps open a boss a former player had at 80 % of its zone", () => {
    const found = zoneFound("desert");
    places.set(found.places);
    species.set(found.species);
    // (a save of the former rule: no `rule`)
    localStorage.setItem(
      BOSSES_STORAGE_KEY,
      JSON.stringify({ beaten: [], best: {}, announced: [] })
    );
    const bosses = TestBed.inject(BossService);
    TestBed.tick();
    expect(bosses.unlocked()).toEqual(["sand-serpent"]);
    const saved = JSON.parse(localStorage.getItem(BOSSES_STORAGE_KEY)!);
    expect(saved).toEqual(
      expect.objectContaining({ kept: ["sand-serpent"], rule: BOSS_RULE })
    );
    // (told once: its opening's notice not again)
    TestBed.inject(NoticeService).clear();
  });

  it("keeps open a boss already announced, a boss beaten", () => {
    localStorage.setItem(
      BOSSES_STORAGE_KEY,
      JSON.stringify({ beaten: ["wukong"], announced: ["sand-serpent"] })
    );
    const bosses = TestBed.inject(BossService);
    TestBed.tick();
    expect(bosses.unlocked()).toEqual(["sand-serpent", "wukong"]);
    expect(bosses.guide()).toBe("sand-serpent");
  });

  it("does not open a boss to a new player at 80 % once under the new rule", () => {
    localStorage.setItem(
      BOSSES_STORAGE_KEY,
      JSON.stringify({ beaten: [], announced: [], kept: [], rule: BOSS_RULE })
    );
    const found = zoneFound("desert");
    places.set(found.places);
    species.set(found.species);
    const bosses = TestBed.inject(BossService);
    TestBed.tick();
    expect(bosses.unlocked()).toEqual([]);
  });

  it("Wukong now wakes with the bamboo grove's 3 challenges, no longer the sakura hills'", () => {
    const bosses = TestBed.inject(BossService);
    TestBed.tick();
    medals.set({ "trial-sakura": 1, "drift-sakura": 1, "jump-sakura": 1 });
    TestBed.tick();
    // (les collines sakura ont leur boss à elles : la Carpe céleste)
    expect(bosses.unlocked()).toEqual(["carpe-celeste"]);
    medals.set({ "trial-bambou": 1, "drift-bambou": 1, "jump-bambou": 1 });
    TestBed.tick();
    expect(bosses.unlocked()).toEqual(["wukong"]);
    TestBed.inject(NoticeService).clear();
  });

  it("keeps Wukong open to whom had woken him with the sakura hills' challenges (rule 2)", () => {
    medals.set({ "trial-sakura": 1, "drift-sakura": 2, "jump-sakura": 1 });
    localStorage.setItem(
      BOSSES_STORAGE_KEY,
      JSON.stringify({ beaten: [], announced: [], kept: [], rule: 2 })
    );
    const bosses = TestBed.inject(BossService);
    TestBed.tick();
    expect(bosses.unlocked()).toEqual(["wukong", "carpe-celeste"]);
    const saved = JSON.parse(localStorage.getItem(BOSSES_STORAGE_KEY)!);
    expect(saved).toEqual(
      expect.objectContaining({ kept: ["wukong"], rule: BOSS_RULE })
    );
    TestBed.inject(NoticeService).clear();
  });

  it("keeps a rule 2 save's bosses, and not Wukong without his former challenges", () => {
    medals.set({ "trial-sakura": 1 });
    localStorage.setItem(
      BOSSES_STORAGE_KEY,
      JSON.stringify({
        beaten: [],
        announced: ["sand-serpent"],
        kept: ["sand-serpent"],
        rule: 2,
      })
    );
    const bosses = TestBed.inject(BossService);
    TestBed.tick();
    expect(bosses.unlocked()).toEqual(["sand-serpent"]);
    expect(BOSS_RULE).toBe(3);
  });

  it("the countryside's challenges wake the Harvester, who gives the tractor", () => {
    const bosses = TestBed.inject(BossService);
    const progress = TestBed.inject(ProgressService);
    TestBed.tick();
    medals.set({ "trial-campagne": 1, "drift-campagne": 1 });
    TestBed.tick();
    expect(bosses.unlocked()).not.toContain("moissonneuse");
    medals.set({
      "trial-campagne": 1,
      "drift-campagne": 1,
      "jump-campagne": 1,
    });
    TestBed.tick();
    expect(bosses.unlocked()).toContain("moissonneuse");
    // (son véhicule s'ouvre au garage quand elle est battue, pas avant)
    expect(progress.isUnlocked("boss:moissonneuse")).toBe(false);
    const reward = bosses.defeated("moissonneuse", 130_000);
    expect(reward).toEqual(
      expect.objectContaining({ first: true, coins: 600 })
    );
    TestBed.tick();
    expect(progress.isUnlocked("boss:moissonneuse")).toBe(true);
    TestBed.inject(NoticeService).clear();
  });

  it("the tundra's challenges wake the Frost Colossus, who gives the studded tyres", () => {
    const bosses = TestBed.inject(BossService);
    TestBed.tick();
    medals.set({ "trial-toundra": 1, "drift-toundra": 1, "jump-toundra": 1 });
    TestBed.tick();
    expect(bosses.unlocked()).toContain("colosse");
    const reward = bosses.defeated("colosse", 100_000);
    expect(reward?.ability).toBe("Pneus à crampons");
  });

  it("the sandstone pillars' challenges wake the Azure Dragon, who gives the glider", () => {
    const bosses = TestBed.inject(BossService);
    TestBed.tick();
    medals.set({ "trial-gres": 1, "drift-gres": 1, "jump-gres": 1 });
    TestBed.tick();
    expect(bosses.unlocked()).toContain("dragon-azur");
    const reward = bosses.defeated("dragon-azur", 100_000);
    expect(reward?.ability).toBe("Planeur");
    expect(TestBed.inject(AbilityService).has("planeur")).toBe(true);
  });

  it("a beaten boss stays open (whatever its challenges)", () => {
    const bosses = TestBed.inject(BossService);
    TestBed.tick();
    expect(bosses.unlocked()).toEqual([]);
    bosses.defeated("wukong", 60_000);
    TestBed.tick();
    expect(bosses.unlocked()).toEqual(["wukong"]);
    TestBed.inject(NoticeService).clear();
  });
});

describe("les capacités données après coup", () => {
  const create = (beaten: string[], owned: string[] = []) => {
    localStorage.clear();
    localStorage.setItem(BOSSES_STORAGE_KEY, JSON.stringify({ beaten }));
    localStorage.setItem(ABILITIES_STORAGE_KEY, JSON.stringify(owned));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CarnetService,
          useValue: { places: signal({}), species: signal({}) },
        },
        {
          provide: ChallengeService,
          useValue: { award: vi.fn(), medals: signal({}) },
        },
        { provide: AudioService, useValue: { setVolumes: vi.fn() } },
      ],
    });
    TestBed.inject(BossService);
    TestBed.tick();
    TestBed.tick();
    return TestBed.inject(AbilityService).owned();
  };
  const all = BOSSES.map(({ id }) => id);

  it("Wukong déjà battu donne le super saut", () => {
    expect(create(["wukong"])).toEqual(["super-saut"]);
    expect(create(["sand-serpent"])).toEqual([]);
  });

  it("tous les boss battus : tous les pouvoirs, donc le vol", () => {
    expect(create(all)).toContain("vol");
    expect(create(all.slice(1))).not.toContain("vol");
    localStorage.clear();
  });
});
