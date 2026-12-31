import { TestBed } from "@angular/core/testing";
import { node } from "../engine/ai/testing/circuit-files";
import { ChallengeService } from "../engine/hub/challenges/challenge.service";
import { DriverJson } from "../engine/models/gameData";
import { AudioService } from "../engine/services/audio.service";
import { DriverService } from "../engine/services/driver.service";
import { BOSSES_STORAGE_KEY } from "../engine/hub/boss/boss-catalog";
import { SettingsService } from "../shared/services/settings.service";
import { CARNET_REGIONS } from "../engine/hub/carnet/carnet-catalog";
import {
  GARAGE_CATEGORIES,
  GarageItem,
  GarageList,
  categoryOf,
  priced,
  sorted,
} from "./garage-items";
import { GARAGE_SECRETS } from "./garage-secrets";
import { GarageStockService } from "./garage-stock.service";
import { KART_GADGETS, TYRES, VEHICLES } from "./catalog";
import { MenuStateService } from "./menu-state.service";
import { PAINTS, isPrize } from "./paints";
import { SHOP_STORAGE_KEY, ShopStoreService } from "./shop-store.service";
import { StyleRewardsService } from "./style-rewards.service";
import { VehicleShopService } from "./vehicle-shop.service";

describe("les articles du garage", () => {
  it("à soi, à portée, trop chers", () => {
    expect(priced(300, true, 0)).toEqual({
      price: 300,
      missing: 0,
      state: "owned",
    });
    expect(priced(300, false, 300).state).toBe("buy");
    expect(priced(300, false, 299)).toMatchObject({
      state: "short",
      missing: 1,
    });
  });

  it("rangés : à soi, puis ce qui se trouve, puis les surprises", () => {
    const item = (id: string, state: string, secret = false) =>
      ({ id, state, secret }) as GarageItem;
    expect(
      sorted([
        item("a", "locked", true),
        item("b", "short"),
        item("c", "owned"),
        item("d", "locked"),
        item("e", "owned"),
      ]).map(({ id }) => id)
    ).toEqual(["c", "e", "b", "d", "a"]);
  });

  it("chaque genre a sa catégorie", () => {
    expect(categoryOf("sticker")).toBe("paint");
    expect(categoryOf("neon")).toBe("effects");
    expect(categoryOf("color")).toBe("effects");
    expect(categoryOf("tyres")).toBe("tyres");
  });
});

describe("ShopStoreService", () => {
  beforeEach(() => localStorage.clear());

  it("garde les achats, une fois chacun ; une sauvegarde abîmée ne casse rien", () => {
    const store = TestBed.inject(ShopStoreService);
    store.grant("a");
    store.grant("a");
    store.grant("b");
    TestBed.resetTestingModule();
    expect(TestBed.inject(ShopStoreService).snapshot()).toEqual(["a", "b"]);
    for (const [odd, kept] of [
      ["{pas du JSON", []],
      ["3", []],
      [`["a", 3, "a", null, "", "${"x".repeat(80)}"]`, ["a"]],
    ] as const) {
      TestBed.resetTestingModule();
      localStorage.setItem(SHOP_STORAGE_KEY, odd);
      expect(TestBed.inject(ShopStoreService).snapshot()).toEqual(kept);
    }
  });
});

describe("GarageStockService", () => {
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
    TestBed.inject(SettingsService).update({ language: "fr" });
    TestBed.inject(VehicleShopService).openAt("campagne");
    return {
      stock: TestBed.inject(GarageStockService),
      state: TestBed.inject(MenuStateService),
      coins: TestBed.inject(ChallengeService),
      store: TestBed.inject(ShopStoreService),
    };
  }

  it("une tenue : payée une fois, jamais à découvert, portée par son pilote, gardée", async () => {
    const { stock, state, coins } = await create();
    coins.earn(1499);
    expect(stock.find("sold", "loki-vacances")).toMatchObject({
      state: "short",
      missing: 1,
    });
    expect(stock.buy("loki-vacances")).toBe(false);
    coins.earn(901);
    expect(stock.buy("loki-vacances")).toBe(true);
    expect(coins.coins()).toBe(900);
    expect(state.driver().id).toBe("loki");
    expect(state.outfit()?.id).toBe("loki-vacances");
    expect(stock.find("outfit", "loki-vacances")).toMatchObject({
      state: "owned",
      worn: true,
      how: "",
    });
    expect(stock.buy("loki-vacances")).toBe(false);
    expect(coins.coins()).toBe(900);
    stock.take(stock.find("outfit", "outfit-none")!);
    expect(state.outfit()).toBeNull();
    // (achetée une fois : le reste, et se remet)
    TestBed.tick();
    TestBed.resetTestingModule();
    const again = await create();
    const mine = again.stock.find("outfit", "loki-vacances")!;
    expect(mine.state).toBe("owned");
    again.stock.take(mine);
    expect(again.state.outfit()?.id).toBe("loki-vacances");
    // (plus à soi : l'originale, sans rien casser)
    again.store.reset();
    expect(again.state.outfit()).toBeNull();
    // (pas à soi : ne se porte pas)
    again.stock.take(again.stock.find("sold", "tooney-super-carotte")!);
    expect(again.state.outfitWorn("tooney")).toBeNull();
  });

  it("un pilote pas encore gagné : une surprise, sa tenue pas en vente avant", async () => {
    const { stock, coins, state } = await create();
    coins.earn(5000);
    const pilot = stock.find("pilot", "dj-neon")!;
    expect(pilot).toMatchObject({ state: "locked", secret: true, name: "" });
    expect(pilot.how).toBeTruthy();
    expect(pilot.how).not.toContain("Néon");
    const before = state.driver().id;
    stock.take(pilot);
    expect(state.driver().id).toBe(before);
    expect(stock.find("sold", "dj-neon-disco")).toBeUndefined();
    expect(stock.buy("dj-neon-disco")).toBe(false);
    // (le boss battu, le garage rouvert)
    localStorage.setItem(
      BOSSES_STORAGE_KEY,
      JSON.stringify({ beaten: ["dj-neon"] })
    );
    stock.refresh();
    expect(stock.find("pilot", "dj-neon")).toMatchObject({
      state: "owned",
      secret: false,
    });
    expect(stock.buy("dj-neon-disco")).toBe(true);
    expect(state.driver().id).toBe("dj-neon");
  });

  it("une peinture : achetée, posée, enlevée ; celles des champions se gagnent", async () => {
    const { stock, state, coins } = await create();
    coins.earn(5000);
    expect(stock.find("sold", "damier")!.change).toEqual({ paint: "damier" });
    expect(stock.find("paint", "damier")!.how).toContain("village");
    expect(stock.buy("damier")).toBe(true);
    expect(coins.coins()).toBe(4650);
    expect(state.paint()?.id).toBe("damier");
    stock.take(stock.find("paint", "paint-none")!);
    expect(state.paint()).toBeNull();
    expect(stock.find("paint", "damier")?.state).toBe("owned");
    const prize = () => stock.find("paint", "champion-ville")!;
    expect(prize().state).toBe("locked");
    expect(prize().how).toContain("Ampère");
    expect(stock.find("paint", "quetes-ile")!.how).toContain("quêtes");
    expect(stock.buy("champion-ville")).toBe(false);
    stock.take(prize());
    expect(state.paint()).toBeNull();
    expect(coins.coins()).toBe(4650);
    TestBed.inject(StyleRewardsService).award("champion-ville");
    expect(prize()).toMatchObject({ state: "owned", how: "" });
    stock.take(prize());
    expect(state.paint()?.id).toBe("champion-ville");
    // (celle d'un seul marchand : le garage dit chez qui)
    expect(stock.find("sold", "zone-sakura-koi")).toBeUndefined();
    expect(stock.find("paint", "zone-sakura-koi")).toMatchObject({
      secret: false,
    });
    expect(stock.find("paint", "zone-sakura-koi")!.how).toBeTruthy();
  });

  it("les surprises : ni nom ni allure, un indice ; le reste dit où aller", async () => {
    const { stock } = await create();
    const lists = stock.lists();
    for (const [name, list] of Object.entries(lists)) {
      for (const item of list) {
        if (item.state === "owned") {
          expect(item.how, item.id).toBe("");
        } else {
          expect(item.how, `${name} ${item.id}`).toBeTruthy();
        }
        // (rien de ce qui est secret ne porte son nom)
        expect(!!item.name, item.id).toBe(!item.secret);
      }
    }
    const secret = Object.values(lists)
      .flat()
      .filter((item) => item.secret && item.kind !== "sticker")
      .map(({ id }) => id);
    expect(secret.sort()).toEqual(Object.keys(GARAGE_SECRETS).sort());
  });

  it("chaque liste a ses articles, d'identifiants différents, dans les deux langues", async () => {
    const { stock } = await create();
    const ids = () =>
      GARAGE_CATEGORIES.flatMap(({ lists }) =>
        lists.flatMap((list: GarageList) => {
          const items = stock.lists()[list];
          expect(items.length, list).toBeGreaterThan(1);
          expect(
            items.filter((item) => item.worn),
            list
          ).toHaveLength(1);
          return items.map(({ id }) => `${list} ${id}`);
        })
      );
    const french = ids();
    expect(new Set(french).size).toBe(french.length);
    // (rien d'oublié)
    expect(stock.lists().vehicle).toHaveLength(VEHICLES.length);
    expect(stock.lists().tyres).toHaveLength(TYRES.length);
    expect(stock.lists().gadget).toHaveLength(KART_GADGETS.length);
    TestBed.inject(SettingsService).update({ language: "en" });
    expect(ids()).toEqual(french);
    expect(JSON.stringify(stock.lists())).not.toContain("pièces");
  });

  it("chaque accessoire a son modèle : aucun invisible sur le kart", () => {
    for (const part of KART_GADGETS.filter(({ id }) => id !== "none")) {
      expect(part.model, part.id).toBeTruthy();
    }
  });

  it("chaque vignette a son image", async () => {
    const { stock } = await create();
    const { fs } = await node();
    for (const item of [
      ...Object.values(stock.lists()).flat(),
      ...stock.sold(),
    ]) {
      if (item.image) {
        expect(
          () => fs.readFileSync(`src/${item.image}`, "latin1"),
          `${item.id} : ${item.image}`
        ).not.toThrow();
      } else {
        expect(item.icon, item.id).toBeTruthy();
      }
    }
  });
});

describe("le catalogue des peintures", () => {
  it("dix en vente partout, une par champion, celle des quêtes, une par marchand de zone", () => {
    const zones = CARNET_REGIONS.map((region) => region.id);
    expect(PAINTS.filter((p) => p.price && !p.zone)).toHaveLength(10);
    expect(PAINTS.filter((p) => p.champion).map((p) => p.id)).toEqual(
      expect.arrayContaining(zones.map((zone) => `champion-${zone}`))
    );
    expect(PAINTS.filter((p) => p.champion)).toHaveLength(zones.length);
    expect(PAINTS.filter((p) => p.quest).map((p) => p.id)).toEqual([
      "quetes-ile",
    ]);
    expect(PAINTS.filter((p) => p.cup).map((p) => p.cup)).toEqual([
      "neon",
      "prestige",
      "wild",
      "galaxy",
      "mystery",
    ]);
    for (const paint of PAINTS) {
      // (en vente ou à gagner, jamais les deux ; un identifiant envoyé en ligne)
      expect(paint.price > 0, paint.id).toBe(!isPrize(paint));
      expect(paint.id.length).toBeLessThanOrEqual(40);
      if (paint.zone) {
        expect(paint.id).toMatch(new RegExp(`^zone-${paint.zone}-`));
      }
    }
  });
});
