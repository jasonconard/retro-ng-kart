import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { CarnetService, faunaRegion } from "../carnet/carnet.service";
import {
  CARNET_COUNTED_SPECIES,
  CARNET_PLACES,
} from "../carnet/carnet-catalog";
import { ChallengeService } from "../challenges/challenge.service";
import { NoticeService } from "../notices/notice.service";
import { BOSSES_STORAGE_KEY, bossBeaten } from "./boss-catalog";
import { BossService } from "./boss.service";

describe("BossService", () => {
  let award: ReturnType<typeof vi.fn>;
  let places: ReturnType<typeof signal<Record<string, unknown>>>;
  let species: ReturnType<typeof signal<Record<string, unknown>>>;

  beforeEach(() => {
    localStorage.removeItem(BOSSES_STORAGE_KEY);
    award = vi.fn();
    places = signal<Record<string, unknown>>({});
    species = signal<Record<string, unknown>>({});
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CarnetService,
          useValue: { places, species },
        },
        { provide: ChallengeService, useValue: { award } },
      ],
    });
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

  it("a defeat gives and takes nothing", () => {
    TestBed.inject(BossService);
    TestBed.tick();
    expect(award).not.toHaveBeenCalled();
    expect(bossBeaten("sand-serpent")).toBe(false);
  });

  it("tells a boss opening once, on top of the notices", () => {
    const bosses = TestBed.inject(BossService);
    const notices = TestBed.inject(NoticeService);
    TestBed.tick();
    expect(notices.shown()).toEqual([]);
    places.set(
      Object.fromEntries(
        CARNET_PLACES.filter((place) => place.region === "desert").map(
          (place) => [place.id, { at: 0, clock: "", weather: "" }]
        )
      )
    );
    species.set(
      Object.fromEntries(
        CARNET_COUNTED_SPECIES.filter(
          (kind) => faunaRegion(kind.group) === "desert"
        ).map((kind) => [kind.id, { at: 0, clock: "", weather: "" }])
      )
    );
    TestBed.tick();
    expect(bosses.guide()).toBe("sand-serpent");
    expect(notices.shown()[0]).toEqual(
      expect.objectContaining({
        kind: "boss",
        name: "Un boss vous attend…",
        eyebrow: "Boss · Désert d'Ocre 80 %",
      })
    );
    places.set({ ...places() });
    TestBed.tick();
    expect(
      [...notices.shown(), notices.waiting()].filter(
        (notice) => notice?.kind === "boss"
      )
    ).toHaveLength(1);
    notices.clear();
  });
});
