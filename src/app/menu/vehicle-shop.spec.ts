import { TestBed } from "@angular/core/testing";
import { ChallengeService } from "../engine/hub/challenges/challenge.service";
import { AudioService } from "../engine/services/audio.service";
import { ENGINE_TUNES } from "../engine/race/engine-loops";
import { DriverStats } from "../engine/models/driverStats";
import { HubService } from "../engine/hub/hub.service";
import { NoticeService } from "../engine/hub/notices/notice.service";
import { CHALLENGES } from "../engine/hub/challenges/challenge-catalog";
import { node } from "../engine/ai/testing/circuit-files";
import { CUPS, KART_GADGETS, VEHICLES } from "./catalog";
import { PARTS_EN } from "./catalog-en";
import { CupProgressService } from "./cup-progress.service";
import {
  MenuStateService,
  kart3dLookOf,
  lookStats,
} from "./menu-state.service";
import { offerOf, shopParts, wonByMedals, wonByRace } from "./vehicle-shop";
import { VehicleShopService } from "./vehicle-shop.service";
import {
  VEHICLES_STORAGE_KEY,
  VehicleStoreService,
} from "./vehicle-store.service";

const part = (id: string) => VEHICLES.find((p) => p.id === id)!;

describe("les véhicules du catalogue", () => {
  it("de petites différences : un point en plus et un en moins au plus, le kart neutre", () => {
    expect(part("kart").deltas).toEqual({});
    for (const { id, deltas } of VEHICLES) {
      const values = Object.values(deltas).filter((n) => n !== 0);
      expect(values.filter((n) => n > 0).length, id).toBeLessThan(2);
      expect(values.filter((n) => n < 0).length, id).toBeLessThan(2);
      expect(
        values.every((n) => Math.abs(n) === 1),
        id
      ).toBe(true);
      expect(
        values.reduce((a, b) => a + b, 0),
        id
      ).toBe(0);
    }
  });

  it("chacun a son moteur réglé ; un véhicule verrouillé dit comment le gagner", () => {
    for (const vehicle of VEHICLES) {
      expect(ENGINE_TUNES[vehicle.id], vehicle.id).toBeTruthy();
      expect(!!vehicle.unlock, vehicle.id).toBe(
        vehicle.price !== undefined || !!vehicle.boss || !!vehicle.feat
      );
      expect(PARTS_EN[vehicle.id]?.name, vehicle.id).toBeTruthy();
    }
  });

  it("un exploit : une vraie course de l'île, un vrai défi, dits dans les deux langues", async () => {
    const { fs } = await node();
    const island = JSON.parse(
      fs.readFileSync("src/assets/hub/island1/island.json", "utf8")
    ) as { sites: { id: string; kind: string }[] };
    const feats = VEHICLES.flatMap(({ feat }) => (feat ? [feat] : []));
    expect(feats).toHaveLength(3);
    for (const { race, challenge, cups, goal, goalEn, way, wayEn } of feats) {
      expect([race, challenge, cups].filter(Boolean)).toHaveLength(1);
      if (race) {
        const site = island.sites.find((one) => one.id === race.id);
        expect(site?.kind, race.id).toBe("race");
      }
      if (challenge) {
        expect(CHALLENGES.map((one) => one.id)).toContain(challenge.id);
      }
      for (const text of [goal, goalEn, way, wayEn]) {
        expect(text).toBeTruthy();
      }
    }
  });
});

describe("offerOf", () => {
  it("à soi, à acheter, trop cher, sur un boss", () => {
    const car = part("kaminari");
    expect(offerOf(car, false, 0).state).toBe("owned");
    expect(offerOf(car, true, car.price!).state).toBe("buy");
    expect(offerOf(car, true, car.price! - 1)).toMatchObject({
      state: "short",
      missing: 1,
    });
    expect(offerOf(part("tracteur"), true, 99_999).state).toBe("boss");
    expect(offerOf(part("rover"), true, 99_999).state).toBe("feat");
    expect(offerOf(part("rover"), false, 0).state).toBe("owned");
  });

  it("en vente d'abord, du moins cher au plus cher, puis les boss, puis les exploits", () => {
    expect(shopParts(VEHICLES).map((p) => p.id)).toEqual([
      "kaminari",
      "tsubame",
      "monoplace",
      "moto-neon",
      "tracteur",
      "carpe",
      "nuage",
      "rover",
      "traineau",
      "fusee",
    ]);
  });
});

describe("les exploits", () => {
  const ids = (list: { id: string }[]) => list.map((one) => one.id);

  it("le rover : un podium à la Station orbitale, pas la quatrième place ni ailleurs", () => {
    for (const place of [1, 2, 3]) {
      expect(ids(wonByRace(VEHICLES, "orbital-station", place))).toEqual([
        "rover",
      ]);
    }
    expect(wonByRace(VEHICLES, "orbital-station", 4)).toEqual([]);
    expect(wonByRace(VEHICLES, "orbital-station", 0)).toEqual([]);
    expect(wonByRace(VEHICLES, "alien-ship", 1)).toEqual([]);
    expect(wonByRace(VEHICLES, "", 1)).toEqual([]);
  });

  it("le traîneau : l'argent ou l'or à l'avalanche, pas le bronze", () => {
    expect(wonByMedals(VEHICLES, {})).toEqual([]);
    expect(wonByMedals(VEHICLES, { "escape-toundra": 1 })).toEqual([]);
    expect(wonByMedals(VEHICLES, { "escape-volcan": 3 })).toEqual([]);
    for (const medal of [2, 3]) {
      expect(ids(wonByMedals(VEHICLES, { "escape-toundra": medal }))).toEqual([
        "traineau",
      ]);
    }
  });
});

describe("VehicleShopService", () => {
  function create() {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: { setSound: () => undefined, setVolumes: vi.fn() },
        },
      ],
    });
    return {
      shop: TestBed.inject(VehicleShopService),
      coins: TestBed.inject(ChallengeService),
      state: TestBed.inject(MenuStateService),
      store: TestBed.inject(VehicleStoreService),
      notices: TestBed.inject(NoticeService),
    };
  }
  beforeEach(() => localStorage.clear());

  it("achète une fois, jamais à découvert, et prend le véhicule", () => {
    const { shop, coins, state } = create();
    coins.earn(1999);
    expect(shop.buy("kaminari")).toBe(false);
    expect(shop.coins()).toBe(1999);
    coins.earn(2001);
    expect(shop.buy("kaminari")).toBe(true);
    expect(shop.coins()).toBe(2000);
    expect(state.vehicle().id).toBe("kaminari");
    expect(state.deltas()).toMatchObject(part("kaminari").deltas);
    // (ni deux fois, ni un véhicule de boss, ni un inconnu)
    expect(shop.buy("kaminari")).toBe(false);
    expect(shop.buy("tracteur")).toBe(false);
    expect(shop.buy("zeppelin")).toBe(false);
    expect(shop.coins()).toBe(2000);
  });

  it("un podium à la Station orbitale donne le rover, annoncé une seule fois", () => {
    const { shop, state, notices } = create();
    const told = vi.spyOn(notices, "push");
    shop.raceDone("orbital-station", 4);
    expect(state.isLocked(part("rover"))).toBe(true);
    shop.raceDone("orbital-station", 3);
    shop.raceDone("orbital-station", 1);
    // (l'île se charge encore : l'avis attend, elle les viderait)
    TestBed.tick();
    expect(told).not.toHaveBeenCalled();
    TestBed.inject(HubService).loading.set(false);
    TestBed.tick();
    expect(state.isLocked(part("rover"))).toBe(false);
    expect(told.mock.calls.map(([one]) => one.name)).toEqual([
      PARTS_EN["rover"].name,
    ]);
    // (gagné, pas pris : le joueur choisit)
    expect(state.vehicle().id).toBe("kart");
    expect(shop.buy("traineau")).toBe(false);
  });

  it("une médaille d'argent déjà gagnée à l'avalanche donne le traîneau", () => {
    const save = (medal: number) =>
      localStorage.setItem(
        "retro-ng-kart.challenges.v1",
        JSON.stringify({ rule: 3, kept: { "escape-toundra": medal } })
      );
    save(1);
    const first = create();
    TestBed.tick();
    expect(first.store.has("traineau")).toBe(false);
    TestBed.resetTestingModule();
    save(2);
    const again = create();
    TestBed.tick();
    expect(again.store.has("traineau")).toBe(true);
    expect(again.state.isLocked(part("traineau"))).toBe(false);
  });

  it("la fusée : l'or aux cinq coupes, cylindrées mêlées, déjà gagné ou à l'instant", () => {
    const win = (
      progress: CupProgressService,
      cup: string,
      cc: string,
      place = 1
    ) =>
      progress.record(cup, cc, { place, points: 9, driverId: "loki", at: 1 });
    const first = create();
    const progress = TestBed.inject(CupProgressService);
    const [last, ...others] = CUPS;
    others.forEach(({ id }, k) => win(progress, id, ["cc50", "cc200"][k % 2]));
    win(progress, last.id, "cc50", 2);
    TestBed.tick();
    expect(first.state.isLocked(part("fusee"))).toBe(true);
    win(progress, last.id, "cc100");
    const told = vi.spyOn(first.notices, "push");
    TestBed.inject(HubService).loading.set(false);
    TestBed.tick();
    TestBed.tick();
    expect(first.state.isLocked(part("fusee"))).toBe(false);
    expect(told).toHaveBeenCalledTimes(1);
    // (les coupes gagnées avant cette version : donnée au chargement)
    TestBed.resetTestingModule();
    localStorage.removeItem(VEHICLES_STORAGE_KEY);
    const again = create();
    TestBed.tick();
    expect(again.store.has("fusee")).toBe(true);
  });

  it("le nuage : à qui a déjà battu Wukong", () => {
    expect(create().state.isLocked(part("nuage"))).toBe(true);
    TestBed.resetTestingModule();
    localStorage.setItem(
      "retro-ng-kart.bosses.v1",
      JSON.stringify({ beaten: ["wukong"] })
    );
    expect(create().state.isLocked(part("nuage"))).toBe(false);
  });

  it("le parapluie : l'argent à la marée montante, gardé, annoncé", () => {
    const save = (medal: number) =>
      localStorage.setItem(
        "retro-ng-kart.challenges.v1",
        JSON.stringify({ rule: 3, kept: { "escape-basalte": medal } })
      );
    const umbrella = KART_GADGETS.find(({ id }) => id === "umbrella")!;
    save(1);
    const first = create();
    TestBed.tick();
    expect(first.state.isLocked(umbrella)).toBe(true);
    TestBed.resetTestingModule();
    save(2);
    const again = create();
    TestBed.tick();
    expect(again.state.isLocked(umbrella)).toBe(false);
    TestBed.resetTestingModule();
    localStorage.removeItem("retro-ng-kart.challenges.v1");
    expect(create().state.isLocked(umbrella)).toBe(false);
  });

  it("l'achat reste après un rechargement", () => {
    const first = create();
    first.coins.earn(3000);
    expect(first.shop.buy("monoplace")).toBe(true);
    TestBed.tick();
    TestBed.resetTestingModule();
    const again = create();
    expect(again.store.has("monoplace")).toBe(true);
    expect(again.shop.coins()).toBe(0);
    expect(again.state.isLocked(part("monoplace"))).toBe(false);
    expect(again.state.isLocked(part("kaminari"))).toBe(true);
  });

  it("une sauvegarde abîmée : les véhicules inconnus laissés", () => {
    localStorage.setItem(VEHICLES_STORAGE_KEY, '["monoplace","x",3]');
    expect(create().store.snapshot()).toEqual(["monoplace"]);
  });

  it("un véhicule verrouillé dans le chargement gardé : le kart", () => {
    const { state, store } = create();
    state.setLoadout({ vehicle: "monoplace" });
    expect(state.vehicle().id).toBe("kart");
    store.grant("monoplace");
    expect(state.vehicle().id).toBe("monoplace");
  });

  it("un boss battu ouvre son véhicule (sa clé prête)", () => {
    localStorage.setItem(
      "retro-ng-kart.bosses.v1",
      JSON.stringify({ beaten: ["dj-neon"] })
    );
    const { state } = create();
    expect(state.isLocked(part("moto-neon"))).toBe(false);
    expect(state.isLocked(part("tracteur"))).toBe(true);
  });
});

describe("un autre joueur en ligne", () => {
  const look = { driver: "tooney", vehicle: "", gadget: "", tyres: "" };
  const stats = {
    speed: 3,
    acceleration: 3,
    weight: 3,
    handling: 3,
    traction: 3,
    luck: 3,
  } as DriverStats;

  it("voit le véhicule ; un véhicule inconnu de sa version : le kart", () => {
    const of = (vehicle: string) =>
      kart3dLookOf({ ...look, vehicle } as Parameters<typeof kart3dLookOf>[0]);
    expect(of("monoplace").vehicle).toBe("monoplace");
    expect(of("zeppelin-2030").vehicle).toBe("kart");
  });

  it("garde ses performances ; un véhicule inconnu : neutre", () => {
    expect(lookStats(stats, { ...look, vehicle: "monoplace" })).toMatchObject({
      speed: 4,
      weight: 2,
    });
    expect(lookStats(stats, { ...look, vehicle: "zeppelin" })).toEqual(stats);
  });
});
