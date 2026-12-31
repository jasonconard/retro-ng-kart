import { TestBed } from "@angular/core/testing";
import { node } from "../engine/ai/testing/circuit-files";
import { CARNET_REGIONS } from "../engine/hub/carnet/carnet-catalog";
import { COSMETICS } from "../engine/hub/challenges/challenge-catalog";
import { ChallengeService } from "../engine/hub/challenges/challenge.service";
import { DriverJson } from "../engine/models/gameData";
import { GameMode } from "../engine/models/rules";
import { AudioService } from "../engine/services/audio.service";
import { DriverService } from "../engine/services/driver.service";
import { EFFECT_COLORS, KART_GADGETS } from "./catalog";
import { PARTS_EN } from "./catalog-en";
import { GarageStockService } from "./garage-stock.service";
import { MenuStateService, kart3dLookOf } from "./menu-state.service";
import { VehicleShopService } from "./vehicle-shop.service";
import { ZONE_COLORS, zoneGoods } from "./zone-goods";

const rgb = (hex: string) =>
  [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
const gap = (a: string, b: string) =>
  Math.hypot(...rgb(a).map((v, k) => v - rgb(b)[k]));

describe("les spécialités des zones", () => {
  it("deux ou trois par zone : sa peinture, sa couleur, parfois un accessoire", () => {
    for (const { id } of CARNET_REGIONS) {
      const { paints, colors, gadgets } = zoneGoods(id);
      expect(paints, id).toHaveLength(1);
      expect(colors, id).toHaveLength(1);
      expect(gadgets.length, id).toBeLessThan(2);
    }
    expect(KART_GADGETS.filter((part) => part.zone)).toHaveLength(6);
  });

  it("un accessoire teint : les écarts et le modèle de l'original, rien de mieux", () => {
    for (const part of KART_GADGETS.filter((one) => one.zone)) {
      const original = KART_GADGETS.find(
        (one) => one.model === part.model && !one.zone
      )!;
      expect(original.unlock, part.id).toBeUndefined();
      expect(part.deltas, part.id).toEqual(original.deltas);
      expect(part.tint, part.id).toMatch(/^#[\da-f]{6}$/);
      expect(PARTS_EN[part.id]?.description, part.id).toBeTruthy();
      expect(
        kart3dLookOf({
          driver: "loki",
          vehicle: "kart",
          tyres: "slicks",
          gadget: part.id,
        })
      ).toMatchObject({ accessory: original.model, tint: part.tint });
    }
    // (l'original : la teinte du pilote)
    expect(
      kart3dLookOf({
        driver: "loki",
        vehicle: "kart",
        tyres: "slicks",
        gadget: "wing",
      }).tint
    ).toBeUndefined();
  });

  it("des couleurs qu'on distingue de toutes les autres", () => {
    const all = [
      ...EFFECT_COLORS,
      ...COSMETICS.map(({ color }) => color),
      ...ZONE_COLORS.map(({ color }) => color),
    ];
    for (const { color, name } of ZONE_COLORS) {
      for (const other of all.filter((one) => one !== color)) {
        expect(gap(color, other), `${name} / ${other}`).toBeGreaterThan(40);
      }
      expect(all.filter((one) => one === color)).toHaveLength(1);
    }
  });
});

describe("chez un marchand de zone", () => {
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
    return {
      state,
      shop: TestBed.inject(VehicleShopService),
      stock: TestBed.inject(GarageStockService),
      coins: TestBed.inject(ChallengeService),
    };
  }

  it("ne vend que ce qui ne se trouve que là ; ailleurs, rien n'en paraît", async () => {
    const { shop, stock } = await create();
    const ids = () => stock.sold().map(({ id }) => id);
    // (le garage de la pause : rien ne s'achète)
    expect(ids()).toEqual([]);
    shop.openAt("campagne");
    expect(new Set(stock.sold().map(({ kind }) => kind))).toEqual(
      new Set(["vehicle", "outfit", "paint", "tyres", "gadget", "color"])
    );
    for (const id of ["zone-ville-metro", "taxi-antenna", "effets-ville"]) {
      expect(ids()).not.toContain(id);
      expect(stock.buy(id), id).toBe(false);
    }
    shop.open.set(false);
    shop.openAt("ville");
    expect(ids()).toEqual(["zone-ville-metro", "taxi-antenna", "effets-ville"]);
    shop.open.set(false);
    expect(ids()).toEqual([]);
  });

  it("acheté là, gardé partout : au garage, sur le kart", async () => {
    const { shop, stock, coins, state } = await create();
    for (const { id: zone } of CARNET_REGIONS) {
      shop.openAt(zone);
      const { paints, colors, gadgets } = zoneGoods(zone);
      const own = new Set(
        [...paints, ...colors, ...gadgets].map(({ id }) => id)
      );
      for (const { id, price } of stock
        .sold()
        .filter((item) => own.has(item.id))) {
        expect(price, id).toBeGreaterThan(0);
        coins.earn(price);
        const held = coins.coins();
        expect(stock.buy(id), id).toBe(true);
        expect(coins.coins(), id).toBe(held - price);
        expect(stock.buy(id), `${id} deux fois`).toBe(false);
      }
      shop.open.set(false);
    }
    const mine = (list: "paint" | "gadget" | "neon", start: RegExp) =>
      stock
        .lists()
        [list].filter(({ id, state: s }) => start.test(id) && s === "owned");
    expect(mine("paint", /^zone-/)).toHaveLength(13);
    expect(mine("neon", /^effets-/)).toHaveLength(13);
    // (le dernier accessoire et la dernière peinture achetés : sur le kart)
    expect(state.gadget().id).toBe("buoy-bumper");
    expect(state.kartLook()).toMatchObject({
      accessory: "pare-choc",
      tint: "#ffd23a",
      paint: "zone-cote-mariniere",
    });
  });
});
