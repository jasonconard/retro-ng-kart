import { TestBed } from "@angular/core/testing";
import { ChallengeService } from "../engine/hub/challenges/challenge.service";
import { AudioService } from "../engine/services/audio.service";
import { ENGINE_TUNES } from "../engine/race/engine-loops";
import { DriverStats } from "../engine/models/driverStats";
import { VEHICLES } from "./catalog";
import {
  MenuStateService,
  kart3dLookOf,
  lookStats,
} from "./menu-state.service";
import { offerOf, shopParts } from "./vehicle-shop";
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
        vehicle.price !== undefined || !!vehicle.boss
      );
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
  });

  it("en vente d'abord, du moins cher au plus cher, puis les boss", () => {
    expect(shopParts(VEHICLES).map((p) => p.id)).toEqual([
      "kaminari",
      "monoplace",
      "moto-neon",
      "tracteur",
      "carpe",
    ]);
  });
});

describe("VehicleShopService", () => {
  function create() {
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: { setVolumes: vi.fn() } }],
    });
    return {
      shop: TestBed.inject(VehicleShopService),
      coins: TestBed.inject(ChallengeService),
      state: TestBed.inject(MenuStateService),
      store: TestBed.inject(VehicleStoreService),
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
