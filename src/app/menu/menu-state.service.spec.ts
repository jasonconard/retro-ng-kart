import { DriverStats } from "../engine/models/driverStats";
import { TestBed } from "@angular/core/testing";
import { Difficulty, GameMode } from "../engine/models/rules";
import { KART_GADGETS, TYRES } from "./catalog";
import { OUTFITS } from "./outfits";
import { ShopStoreService } from "./shop-store.service";
import { StyleRewardsService } from "./style-rewards.service";
import {
  DIFFICULTY_STORAGE_KEY,
  PLAYER_STORAGE_KEY,
  MenuStateService,
  DEFAULT_EFFECTS,
  STAT_LIMIT,
  applyDeltas,
  decodeEffects,
  encodeEffects,
  kart3dLookOf,
  isLocked,
  sumDeltas,
} from "./menu-state.service";

const stats = () =>
  new DriverStats({
    speed: 6,
    acceleration: 1,
    weight: 5,
    handling: 3,
    traction: 3,
    luck: 2,
    width: 6,
  });

describe("garage parts", () => {
  const part = (list: typeof TYRES, id: string) =>
    list.find((p) => p.id === id);

  it("adds up the deltas of the parts", () => {
    // Wing: +1 handling −1 speed; slicks: +1 speed −1 traction
    expect(
      sumDeltas([part(KART_GADGETS, "wing"), part(TYRES, "slicks")])
    ).toEqual({ handling: 1, speed: 0, traction: -1 });
  });

  it("keeps the stats between 1 and the limit", () => {
    const result = applyDeltas(stats(), {
      speed: 2,
      acceleration: -3,
      weight: 1,
    });
    expect(result.speed).toBe(STAT_LIMIT);
    expect(result.acceleration).toBe(1);
    expect(result.weight).toBe(6);
    // Untouched
    expect(result.handling).toBe(3);
    expect(result.width).toBe(6);
  });

  it("unlocks everything in the sandbox, the rest with the challenges", () => {
    const umbrella = part(KART_GADGETS, "umbrella");
    expect(isLocked(umbrella, GameMode.race)).toBe(true);
    expect(isLocked(umbrella, GameMode.sandbox)).toBe(false);
    expect(isLocked(part(KART_GADGETS, "wing"), GameMode.race)).toBe(false);
    // Won in the challenges
    expect(isLocked(umbrella, GameMode.race, true)).toBe(false);
  });
});

describe("MenuStateService: the cylinder class kept", () => {
  beforeEach(() => localStorage.clear());

  it("keeps the class chosen in the browser, read back at the next start", () => {
    const state = TestBed.inject(MenuStateService);
    expect(state.difficultyId()).toBe("cc100");
    state.difficultyId.set("cc200");
    TestBed.tick();
    expect(localStorage.getItem(DIFFICULTY_STORAGE_KEY)).toBe("cc200");

    TestBed.resetTestingModule();
    const again = TestBed.inject(MenuStateService);
    expect(again.difficultyId()).toBe("cc200");
    expect(again.raceRules().difficulty).toBe(Difficulty.cc200);
  });

  it("ignores an unknown saved class", () => {
    localStorage.setItem(DIFFICULTY_STORAGE_KEY, "cc999");
    expect(TestBed.inject(MenuStateService).difficultyId()).toBe("cc100");
  });
});

describe("the 3D look online", () => {
  it("sends the effects in a short text and reads them back", () => {
    const effects = {
      flame: { on: true, color: "#3db8ff" },
      neon: { on: false, color: "#ff4fa0" },
      trail: { on: true, color: "#e8333a" },
    };
    const text = encodeEffects(effects);
    expect(text).toBe("1#3db8ff,0#ff4fa0,1#e8333a");
    expect(text.length).toBeLessThanOrEqual(40);
    expect(decodeEffects(text)).toEqual(effects);
  });

  it("keeps the defaults for effects it can't read", () => {
    expect(decodeEffects(undefined)).toEqual(DEFAULT_EFFECTS);
    expect(decodeEffects("x,1#zzzzzz")).toEqual(DEFAULT_EFFECTS);
  });

  it("turns a player's look into its models", () => {
    const look = kart3dLookOf({
      driver: "loki",
      vehicle: "carotte",
      gadget: "wing",
      tyres: "offroad",
    });
    expect(look).toEqual({
      driver: "loki",
      vehicle: "carotte",
      wheel: "tout-terrain",
      accessory: "aileron",
      effects: DEFAULT_EFFECTS,
    });
    // (unknown parts: the kart, classic wheels, nothing mounted)
    const odd = kart3dLookOf({
      driver: "loki",
      vehicle: "?",
      gadget: "?",
      tyres: "?",
    });
    expect([odd.vehicle, odd.wheel, odd.accessory]).toEqual([
      "kart",
      "classique",
      null,
    ]);
  });

  it("shows a player's outfit; unknown or another driver's: the original", () => {
    const look = {
      driver: "loki",
      vehicle: "kart",
      gadget: "none",
      tyres: "standard",
    };
    const worn = (driver: string, outfit?: string) =>
      kart3dLookOf({ ...look, driver, outfit }).outfit;
    expect(worn("loki", "loki-vacances")).toBe("loki-tenue");
    expect(worn("loki", "loki-2030")).toBeUndefined();
    expect(worn("tooney", "loki-vacances")).toBeUndefined();
    expect(worn("loki")).toBeUndefined();
  });
});

describe("MenuStateService: the player kept", () => {
  beforeEach(() => localStorage.clear());

  it("is unknown until the garage is passed, then remembered with its loadout", () => {
    const state = TestBed.inject(MenuStateService);
    expect(state.known()).toBe(false);
    state.mode.set(GameMode.hub);
    state.setLoadout({ tyres: "slicks" });
    state.rememberPlayer();
    TestBed.tick();

    TestBed.resetTestingModule();
    const again = TestBed.inject(MenuStateService);
    again.mode.set(GameMode.hub);
    expect(again.loadout().tyres).toBe("slicks");
    expect(again.known()).toBe(again.driver() !== undefined);
  });

  it("ignores unknown saved parts", () => {
    localStorage.setItem(
      PLAYER_STORAGE_KEY,
      JSON.stringify({ loadouts: { hub: { tyres: "nope", vehicle: 3 } } })
    );
    const state = TestBed.inject(MenuStateService);
    state.mode.set(GameMode.hub);
    expect(state.loadout().tyres).toBe("standard");
  });
});

describe("MenuStateService: the outfits", () => {
  beforeEach(() => localStorage.clear());
  const saved = () =>
    JSON.parse(localStorage.getItem(PLAYER_STORAGE_KEY) ?? "null");

  /** Toutes achetées (la boutique : shop-store.service.ts) */
  const buyAll = () =>
    OUTFITS.forEach(({ id }) => TestBed.inject(ShopStoreService).grant(id));

  it("une peinture : à soi seulement, gardée, à la place des couleurs du pilote", () => {
    const state = TestBed.inject(MenuStateService);
    const shop = TestBed.inject(ShopStoreService);
    const won = TestBed.inject(StyleRewardsService);
    // (aucun pilote chargé ici : le sien nommé)
    const shown = () => state.lookWith({ driver: "loki" }).paint;
    state.wearPaint("damier");
    expect([state.paint(), shown()]).toEqual([null, undefined]);
    // (essayée avant l'achat : le podium seul la montre)
    expect(state.lookWith({ driver: "loki", paint: "damier" }).paint).toBe(
      "damier"
    );
    shop.grant("damier");
    expect([state.paint()?.id, shown()]).toEqual(["damier", "damier"]);
    // (celle d'un champion ne s'achète pas : elle se gagne)
    state.wearPaint("champion-ville");
    shop.grant("champion-ville");
    expect(shown()).toBeUndefined();
    won.award("champion-ville");
    expect(shown()).toBe("champion-ville");
    // (inconnue : les couleurs du pilote)
    state.wearPaint("peinture-2030");
    expect(shown()).toBeUndefined();
    state.wearPaint("damier");
    TestBed.tick();
    TestBed.resetTestingModule();
    const again = TestBed.inject(MenuStateService);
    expect(again.paint()?.id).toBe("damier");
    TestBed.inject(ShopStoreService).reset();
    expect(again.lookWith({ driver: "loki" }).paint).toBeUndefined();
  });

  it("la livrée légendaire passe sur la peinture ; une peinture posée l'enlève", () => {
    const state = TestBed.inject(MenuStateService);
    TestBed.inject(ShopStoreService).grant("pois");
    const look = () => state.lookWith({ driver: "loki" });
    state.wearPaint("pois");
    state.setLoadout({ legend: true });
    expect(look()).toMatchObject({ legend: true });
    expect(look().paint).toBeUndefined();
    // (à la boutique : la peinture essayée se voit quand même)
    const tried = state.lookWith({ driver: "loki", paint: "zebre" });
    expect([tried.paint, tried.legend]).toEqual(["zebre", undefined]);
    state.setLoadout({ legend: undefined });
    expect(look().paint).toBe("pois");
    state.setLoadout({ legend: true });
    state.wearPaint("pois");
    expect(look()).toMatchObject({ paint: "pois" });
    expect(look().legend).toBeUndefined();
  });

  it("la peinture d'un ami en ligne ; inconnue ici : les couleurs de son pilote", () => {
    const look = {
      driver: "loki",
      vehicle: "kart",
      gadget: "none",
      tyres: "x",
    };
    expect(kart3dLookOf({ ...look, paint: "tartan" }).paint).toBe("tartan");
    expect(kart3dLookOf(look).paint).toBeUndefined();
    expect(kart3dLookOf({ ...look, paint: "2030" }).paint).toBeUndefined();
    expect(
      kart3dLookOf({ ...look, paint: "tartan", legend: true }).paint
    ).toBeUndefined();
  });

  it("keeps one outfit per driver, whatever the mode, read back at the next start", () => {
    const state = TestBed.inject(MenuStateService);
    buyAll();
    state.wearOutfit("loki", "loki-vacances");
    state.wearOutfit("tooney", "tooney-super-carotte");
    state.wearOutfit("dj-neon", "dj-neon-disco");
    state.wearOutfit("dj-neon", null);
    TestBed.tick();
    expect(saved().outfits).toEqual({
      loki: "loki-vacances",
      tooney: "tooney-super-carotte",
    });

    TestBed.resetTestingModule();
    const again = TestBed.inject(MenuStateService);
    again.mode.set(GameMode.hub);
    expect(again.outfitWorn("loki")?.model).toBe("loki-tenue");
    expect(again.outfitWorn("dj-neon")).toBeNull();
    expect(again.outfitWorn("punk-fox")).toBeNull();
  });

  it("refuses an unknown outfit, or another driver's", () => {
    const state = TestBed.inject(MenuStateService);
    buyAll();
    state.wearOutfit("loki", "loki-vacances");
    state.wearOutfit("loki", "loki-2030");
    state.wearOutfit("loki", "tooney-super-carotte");
    expect(state.outfitWorn("loki")?.id).toBe("loki-vacances");
  });

  it("opens an older save as it was, and drops what it doesn't know", () => {
    localStorage.setItem(
      PLAYER_STORAGE_KEY,
      JSON.stringify({ known: true, loadouts: { hub: { tyres: "slicks" } } })
    );
    const state = TestBed.inject(MenuStateService);
    state.mode.set(GameMode.hub);
    expect(state.loadout().tyres).toBe("slicks");
    expect(state.outfitWorn("loki")).toBeNull();

    for (const outfits of [
      "?",
      [1],
      { loki: "loki-2030", tooney: 3, rex: null },
      { loki: "tooney-super-carotte" },
    ]) {
      TestBed.resetTestingModule();
      localStorage.setItem(PLAYER_STORAGE_KEY, JSON.stringify({ outfits }));
      const odd = TestBed.inject(MenuStateService);
      TestBed.tick();
      expect(saved().outfits).toEqual({});
      expect(odd.outfitWorn("loki")).toBeNull();
    }
  });

  it("dresses the 3D look, or shows an outfit not worn yet on any driver", () => {
    const state = TestBed.inject(MenuStateService);
    const shown = (change: Parameters<typeof state.lookWith>[0]) => {
      const { driver, outfit } = state.lookWith({ driver: "loki", ...change });
      return [driver, outfit];
    };
    expect(shown({})).toEqual(["loki", undefined]);
    expect(shown({ outfit: "loki-vacances" })).toEqual(["loki", "loki-tenue"]);
    state.wearOutfit("loki", "loki-vacances");
    // (pas achetée, ou plus à soi : l'originale)
    expect(shown({})).toEqual(["loki", undefined]);
    buyAll();
    expect(shown({})).toEqual(["loki", "loki-tenue"]);
    expect(shown({ outfit: null })).toEqual(["loki", undefined]);
    expect(shown({ driver: "rex-rumble" })).toEqual(["rex-rumble", undefined]);
    expect(shown({ driver: "rex-rumble", outfit: "rex-rumble-dodo" })).toEqual([
      "rex-rumble",
      "rex-rumble-tenue",
    ]);
  });
});

describe("la cylindrée des jeux d'arène", () => {
  it("Destruction se joue en 200cc, les autres en 100cc", () => {
    const state = TestBed.inject(MenuStateService);
    state.arenaGame.set("destruction");
    expect(state.arenaRules().difficulty).toBe(Difficulty.cc200);
    state.arenaGame.set("battle");
    expect(state.arenaRules().difficulty).toBe(Difficulty.cc100);
  });
});
