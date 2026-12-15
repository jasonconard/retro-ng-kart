import { DriverStats } from "../engine/models/driverStats";
import { TestBed } from "@angular/core/testing";
import { Difficulty, GameMode } from "../engine/models/rules";
import { KART_GADGETS, TYRES } from "./catalog";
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
