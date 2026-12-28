import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { AudioService } from "../../services/audio.service";
import { StyleRewardsService } from "../../../menu/style-rewards.service";
import { VehicleStoreService } from "../../../menu/vehicle-store.service";
import {
  type ChallengeResult,
  ChallengeService,
} from "../challenges/challenge.service";
import { HubService } from "../hub.service";
import { NoticeService } from "../notices/notice.service";
import { FAIR_CHALLENGES, FAIR_STORAGE_KEY } from "./fair-catalog";
import { FairService } from "./fair.service";
import {
  PRELUDE_STORAGE_KEY,
  finishedPrelude,
  freshPrelude,
} from "./prelude-catalog";

describe("FairService : le carnet de fête", () => {
  const result = signal<Partial<ChallengeResult> | null>(null);
  const coasterDone = signal<{ rings: number } | null>(null);
  const talk = signal<{ on: boolean; npc: { id: string } } | null>(null);
  const told: string[] = [];
  const fairFireworks = vi.fn();
  const award = vi.fn();
  const record = vi.fn(() => ({ medal: 2, coins: 30, record: true }));

  beforeEach(() => {
    localStorage.clear();
    result.set(null);
    talk.set(null);
    coasterDone.set(null);
    told.length = 0;
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: AudioService, useValue: { setVolumes: () => undefined } },
        { provide: HubService, useValue: { talk, coasterDone, fairFireworks } },
        { provide: ChallengeService, useValue: { result, award, record } },
        {
          provide: NoticeService,
          useValue: { push: ({ name }: { name: string }) => told.push(name) },
        },
      ],
    });
  });

  const finish = (id: string, learned: boolean) => {
    const challenge = FAIR_CHALLENGES.find((one) => one.id === id)!;
    result.set({ challenge, learned, value: 10, medal: 0 });
    TestBed.tick();
  };

  it("tamponne le geste compris, une fois, même sans médaille", () => {
    const fair = TestBed.inject(FairService);
    finish("fair-start", false);
    expect(fair.stamps()).toEqual([]);
    finish("fair-start", true);
    expect(fair.stamps()).toEqual(["fair-start"]);
    expect(fair.fresh()).toEqual({ id: "fair-start", n: 1 });
    result.set(null);
    TestBed.tick();
    expect(fair.fresh()).toBeNull();
    finish("fair-start", true);
    expect(fair.fresh()).toBeNull();
    expect(award).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(FAIR_STORAGE_KEY)).toContain("fair-start");
  });

  it("paie les anneaux du Grand Tour au-delà du record, une pièce chacun", () => {
    TestBed.inject(FairService);
    for (const [rings, paid] of [
      [12, 12],
      [9, null],
      [20, 8],
    ] as const) {
      award.mockClear();
      coasterDone.set({ rings });
      TestBed.tick();
      expect((award.mock.calls[0] as unknown[] | undefined)?.[1] ?? null).toBe(
        paid
      );
    }
  });

  it("compte les combats dans leur unité, la course à sa place", () => {
    const fair = TestBed.inject(FairService);
    const boss = { time: 41_260, playerHp: 4, hp: 7, maxHp: 19 };
    const value = (id: string) => {
      fair.fought({ ...boss, id });
      return (record.mock.calls.at(-1) as unknown[])[1];
    };
    expect(value("casse-boites")).toBe(41.3);
    expect(value("canon-tomates")).toBe(4);
    expect(value("loterie")).toBe(12);
    expect(value("gardien")).toBe(41.3);
    expect(fair.fought({ ...boss, id: "kraken" })).toBeNull();
    fair.raced("city", 1);
    expect(record).toHaveBeenCalledTimes(4);
    fair.raced("course-voisins", 2);
    expect((record.mock.calls.at(-1) as unknown[])[1]).toBe(2);
    expect(fair.stamps().length).toBe(5);
  });

  it("donne la clé à cinq tampons, la peinture et le feu d'artifice à dix", () => {
    const fair = TestBed.inject(FairService);
    const key = () => TestBed.inject(VehicleStoreService).has("cle-kermesse");
    const paint = () => TestBed.inject(StyleRewardsService).has("kermesse");
    for (const [k, { id }] of FAIR_CHALLENGES.entries()) {
      expect(key(), `${k}`).toBe(k >= 5);
      expect(paint()).toBe(false);
      finish(id, true);
    }
    expect(paint()).toBe(true);
    expect(fairFireworks).toHaveBeenCalledTimes(1);
    expect(told.length).toBe(2);
    expect(fair.gifts()).toEqual(["cle-kermesse", "kermesse"]);
  });

  it("donne le carnet une fois l'accueil de Tante Rustine fini", () => {
    const fair = TestBed.inject(FairService);
    TestBed.tick();
    expect(fair.lines().length).toBe(1);
    talk.set({ on: true, npc: { id: "mentor" } });
    TestBed.tick();
    expect(fair.met()).toBe(false);
    talk.set({ on: false, npc: { id: "mentor" } });
    TestBed.tick();
    expect(fair.met()).toBe(true);
    expect(told.length).toBe(1);
  });

  it("reprend les leçons d'une partie d'avant lui, au chargement et à l'import", () => {
    const prelude = freshPrelude();
    prelude.lessons.jump = true;
    localStorage.setItem(PRELUDE_STORAGE_KEY, JSON.stringify(prelude));
    const fair = TestBed.inject(FairService);
    expect(fair.stamps()).toEqual(["jump-prelude"]);
    fair.import(undefined, finishedPrelude());
    const saved = fair.snapshot();
    fair.reset();
    expect(fair.stamps()).toEqual([]);
    fair.import({ ...saved, stamps: ["fair-race"] }, prelude);
    expect(fair.stamps()).toEqual(["fair-race"]);
  });
});
