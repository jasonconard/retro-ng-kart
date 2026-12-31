import { TestBed } from "@angular/core/testing";
import { node } from "../engine/ai/testing/circuit-files";
import { ChallengeService } from "../engine/hub/challenges/challenge.service";
import { DriverJson } from "../engine/models/gameData";
import { GameMode } from "../engine/models/rules";
import { AudioService } from "../engine/services/audio.service";
import { DriverService } from "../engine/services/driver.service";
import { GaragePart, KART_GADGETS, STATS, TYRES, VEHICLES } from "./catalog";
import { PARTS_EN } from "./catalog-en";
import { GarageStockService } from "./garage-stock.service";
import {
  PLAYER_STORAGE_KEY,
  MenuStateService,
  kart3dLookOf,
  sumDeltas,
} from "./menu-state.service";
import { VehicleShopService } from "./vehicle-shop.service";
import { ShopStoreService } from "./shop-store.service";

// (les accessoires teints des zones : zone-goods.spec.ts)
const sold = [...TYRES, ...KART_GADGETS].filter(
  (part) => part.price && !part.zone
);
const total = (part: Pick<GaragePart, "deltas">) =>
  Object.values(part.deltas).reduce((a, b) => a + b, 0);

/** Les écarts de tous les karts possibles : chaque véhicule, roues et accessoire */
function karts(tyres: GaragePart[], gadgets: GaragePart[]) {
  return VEHICLES.flatMap((vehicle) =>
    tyres.flatMap((tyre) =>
      gadgets.map((gadget) => sumDeltas([vehicle, tyre, gadget]))
    )
  );
}

describe("les pièces de la boutique : différentes, jamais meilleures", () => {
  it("trois roues, trois accessoires : un point en plus, un en moins, dans les deux langues", () => {
    expect(sold).toHaveLength(6);
    for (const part of sold) {
      expect(Object.values(part.deltas).sort(), part.id).toEqual([-1, 1]);
      expect(part.unlock, part.id).toBeTruthy();
      expect(part.unlockKey, part.id).toBeUndefined();
      expect(PARTS_EN[part.id]?.description, part.id).toBeTruthy();
      expect(part.model, part.id).toBeTruthy();
    }
    // (aucune ne répète une pièce libre, ni une autre)
    for (const list of [TYRES, KART_GADGETS]) {
      const profiles = list
        .filter((part) => !part.zone)
        .map(({ deltas }) => JSON.stringify(Object.entries(deltas).sort()));
      expect(new Set(profiles).size).toBe(profiles.length);
    }
  });

  it("aucun kart ne dépasse, dans aucune statistique ni au total, ceux d'avant la boutique", () => {
    const free = (list: GaragePart[]) => list.filter((part) => !part.price);
    const before = karts(free(TYRES), free(KART_GADGETS));
    const now = karts(TYRES, KART_GADGETS);
    expect(now.length).toBeGreaterThan(before.length * 2);
    for (const { key } of STATS) {
      const values = (list: typeof now) => list.map((one) => one[key] ?? 0);
      expect(Math.max(...values(now)), key).toBeLessThanOrEqual(
        Math.max(...values(before))
      );
      expect(Math.min(...values(now)), key).toBeGreaterThanOrEqual(
        Math.min(...values(before))
      );
    }
    const totals = (list: typeof now) =>
      list.map((deltas) => total({ deltas }));
    expect(Math.max(...totals(now))).toBe(Math.max(...totals(before)));
  });

  it("leurs modèles : légers, dans le budget des pièces d'origine", async () => {
    const { fs } = await node();
    const triangles = (name: string) => {
      const file: string = fs.readFileSync(
        `src/assets/models/${name}.glb`,
        "latin1"
      );
      const size = [0, 1, 2, 3].reduce(
        (sum, i) => sum + file.charCodeAt(12 + i) * 256 ** i,
        0
      );
      const gltf = JSON.parse(file.slice(20, 20 + size)) as {
        meshes: { primitives: { indices: number }[] }[];
        accessors: { count: number }[];
      };
      return gltf.meshes
        .flatMap((mesh) => mesh.primitives)
        .reduce((sum, p) => sum + gltf.accessors[p.indices].count / 3, 0);
    };
    for (const part of sold) {
      const wheel = TYRES.includes(part);
      const count = triangles(`${wheel ? "wheel" : "acc"}-${part.model}`);
      // (la Classique : 928 ; le pare-choc : 876)
      expect(count, part.id).toBeLessThanOrEqual(930);
      expect(count, part.id).toBeGreaterThan(100);
    }
  });
});

describe("les pièces achetées", () => {
  beforeEach(() => localStorage.clear());

  async function create() {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: { setSound: () => undefined, setVolumes: vi.fn() },
        },
      ],
    });
    const { fs } = await node();
    const { drivers } = JSON.parse(
      fs.readFileSync("src/assets/json/gamedata.json", "utf8")
    ) as { drivers: DriverJson[] };
    TestBed.inject(DriverService).loadDrivers(drivers);
    const state = TestBed.inject(MenuStateService);
    state.mode.set(GameMode.hub);
    TestBed.inject(VehicleShopService).openAt("campagne");
    return {
      state,
      stock: TestBed.inject(GarageStockService),
      coins: TestBed.inject(ChallengeService),
      store: TestBed.inject(ShopStoreService),
    };
  }

  it("achetées, montées, démontées ; leurs écarts comptent sur le kart", async () => {
    const { state, stock, coins } = await create();
    coins.earn(1000);
    expect(
      state.lookWith(stock.find("sold", "solid-discs")!.change).wheel
    ).toBe("pleine");
    expect(
      state.lookWith(stock.find("sold", "horseshoe")!.change).accessory
    ).toBe("fer");
    expect(stock.buy("solid-discs")).toBe(true);
    expect(stock.buy("horseshoe")).toBe(true);
    expect(coins.coins()).toBe(50);
    expect(state.deltas()).toEqual({ speed: 1, acceleration: -2, luck: 1 });
    expect(state.kartLook()).toMatchObject({
      wheel: "pleine",
      accessory: "fer",
    });
    stock.take(stock.find("tyres", "standard")!);
    stock.take(stock.find("gadget", "none")!);
    expect(state.deltas()).toEqual({});
    stock.take(stock.find("gadget", "horseshoe")!);
    expect(state.gadget().id).toBe("horseshoe");
    // (pas à soi : ne se monte pas)
    stock.take(stock.find("tyres", "wire-wheels")!);
    expect(state.tyres().id).toBe("standard");
  });

  it("plus à soi (la partie recommencée) : celles d'origine, sans rien casser", async () => {
    const first = await create();
    first.store.grant("wire-wheels");
    first.state.setLoadout({ tyres: "wire-wheels", gadget: "wing" });
    TestBed.tick();
    expect(localStorage.getItem(PLAYER_STORAGE_KEY)).toContain("wire-wheels");
    first.store.reset();
    expect(first.state.tyres().id).toBe("standard");
    expect(first.state.kartLook().wheel).toBe("classique");
    // (une pièce libre : comme avant)
    expect(first.state.gadget().id).toBe("wing");
    TestBed.resetTestingModule();
    const again = await create();
    expect(again.state.tyres().id).toBe("standard");
    again.store.grant("wire-wheels");
    expect(again.state.tyres().id).toBe("wire-wheels");
  });

  it("celles d'un ami en ligne se voient ; inconnues : la Classique, aucun accessoire", () => {
    const look = { driver: "loki", vehicle: "kart" };
    expect(
      kart3dLookOf({ ...look, tyres: "white-walls", gadget: "travel-trunk" })
    ).toMatchObject({ wheel: "flancs-blancs", accessory: "malle" });
    expect(
      kart3dLookOf({ ...look, tyres: "roues-2030", gadget: "truc-2030" })
    ).toMatchObject({ wheel: "classique", accessory: null });
  });
});
