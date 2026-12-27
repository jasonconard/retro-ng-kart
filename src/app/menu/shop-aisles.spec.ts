import { TestBed } from "@angular/core/testing";
import { node } from "../engine/ai/testing/circuit-files";
import { ChallengeService } from "../engine/hub/challenges/challenge.service";
import { DriverJson } from "../engine/models/gameData";
import { AudioService } from "../engine/services/audio.service";
import { DriverService } from "../engine/services/driver.service";
import { BOSSES_STORAGE_KEY } from "../engine/hub/boss/boss-catalog";
import { SettingsService } from "../shared/services/settings.service";
import { CARNET_REGIONS } from "../engine/hub/carnet/carnet-catalog";
import { MenuStateService } from "./menu-state.service";
import { PAINTS, isPrize } from "./paints";
import { ShopAislesService } from "./shop-aisles.service";
import { ShopItem, firstShown, priced } from "./shop-items";
import { SHOP_STORAGE_KEY, ShopStoreService } from "./shop-store.service";
import { StyleRewardsService } from "./style-rewards.service";
import { VehicleShopService } from "./vehicle-shop.service";

describe("les articles de la boutique", () => {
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

  it("un rayon s'ouvre sur ce qu'on porte, sinon sur le premier à portée", () => {
    const item = (id: string, state: string, taken = false) =>
      ({ id, state, taken }) as ShopItem;
    const items = [item("a", "boss"), item("b", "short"), item("c", "buy")];
    expect(firstShown(items)).toBe("c");
    expect(firstShown(items.slice(0, 2))).toBe("b");
    expect(firstShown(items.slice(0, 1))).toBe("a");
    expect(firstShown([...items, item("d", "owned", true)])).toBe("d");
    expect(firstShown([])).toBeUndefined();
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

describe("ShopAislesService", () => {
  beforeEach(() => localStorage.clear());

  async function create() {
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: { setVolumes: vi.fn() } }],
    });
    const { fs } = await node();
    const { drivers } = JSON.parse(
      fs.readFileSync("src/assets/json/gamedata.json", "utf8")
    ) as { drivers: DriverJson[] };
    TestBed.inject(DriverService).loadDrivers(drivers);
    TestBed.inject(SettingsService).update({ language: "fr" });
    return {
      stock: TestBed.inject(ShopAislesService),
      state: TestBed.inject(MenuStateService),
      coins: TestBed.inject(ChallengeService),
      store: TestBed.inject(ShopStoreService),
    };
  }

  it("une tenue : payée une fois, jamais à découvert, portée par son pilote, gardée", async () => {
    const { stock, state, coins } = await create();
    coins.earn(1499);
    expect(stock.find("loki-vacances")).toMatchObject({
      state: "short",
      missing: 1,
      over: "Loki",
    });
    expect(stock.buy("loki-vacances")).toBe(false);
    coins.earn(901);
    expect(stock.buy("loki-vacances")).toBe(true);
    expect(coins.coins()).toBe(900);
    expect(state.driver().id).toBe("loki");
    expect(state.outfit()?.id).toBe("loki-vacances");
    expect(stock.find("loki-vacances")).toMatchObject({
      state: "owned",
      taken: true,
    });
    expect(stock.buy("loki-vacances")).toBe(false);
    expect(coins.coins()).toBe(900);
    stock.undress("loki-vacances");
    expect(state.outfit()).toBeNull();
    // (achetée une fois : le reste, et se remet)
    TestBed.tick();
    TestBed.resetTestingModule();
    const again = await create();
    expect(again.stock.find("loki-vacances")?.state).toBe("owned");
    again.stock.take("loki-vacances");
    expect(again.state.outfit()?.id).toBe("loki-vacances");
    // (plus à soi : l'originale, sans rien casser)
    again.store.reset();
    expect(again.state.outfit()).toBeNull();
    // (pas à soi : ne se porte pas)
    again.stock.take("tooney-super-carotte");
    expect(again.state.outfitWorn("tooney")).toBeNull();
  });

  it("un pilote pas encore gagné : sa tenue se voit, ce qui la bloque avec, sans se vendre", async () => {
    const { stock, coins, state } = await create();
    coins.earn(5000);
    const item = stock.find("dj-neon-disco")!;
    expect(item.state).toBe("pilot");
    expect(item.way).toContain("Bats DJ Néon");
    expect(stock.buy("dj-neon-disco")).toBe(false);
    expect(coins.coins()).toBe(5000);
    expect(state.lookWith(stock.preview("dj-neon-disco"))).toMatchObject({
      driver: "dj-neon",
      outfit: "dj-neon-tenue",
    });
    // (le boss battu, la boutique rouverte : elle se vend)
    localStorage.setItem(
      BOSSES_STORAGE_KEY,
      JSON.stringify({ beaten: ["dj-neon"] })
    );
    TestBed.inject(VehicleShopService).open.set(true);
    expect(stock.buy("dj-neon-disco")).toBe(true);
    expect(state.driver().id).toBe("dj-neon");
  });

  it("une peinture : achetée, posée, enlevée ; celles des champions se gagnent", async () => {
    const { stock, state, coins } = await create();
    coins.earn(5000);
    expect(stock.preview("damier")).toEqual({ paint: "damier" });
    expect(stock.buy("damier")).toBe(true);
    expect(coins.coins()).toBe(4650);
    expect(state.paint()?.id).toBe("damier");
    expect(stock.find("damier")?.taken).toBe(true);
    stock.undress("damier");
    expect(state.paint()).toBeNull();
    expect(stock.find("damier")?.state).toBe("owned");
    const prize = () => stock.find("champion-ville")!;
    expect(prize()).toMatchObject({
      state: "prize",
      way: "À gagner contre Ampère",
    });
    expect(stock.find("quetes-ile")).toMatchObject({
      state: "prize",
      way: "Fais toutes les quêtes des habitants",
    });
    expect(stock.buy("champion-ville")).toBe(false);
    stock.take("champion-ville");
    expect(state.paint()).toBeNull();
    expect(coins.coins()).toBe(4650);
    TestBed.inject(StyleRewardsService).award("champion-ville");
    expect(prize()).toMatchObject({ state: "owned", way: "", lock: "" });
    stock.take("champion-ville");
    expect(state.paint()?.id).toBe("champion-ville");
    // (celles d'un seul marchand : ici une fois à soi seulement)
    expect(stock.find("zone-sakura-koi")).toBeUndefined();
    TestBed.inject(ShopStoreService).grant("zone-sakura-koi");
    expect(stock.find("zone-sakura-koi")?.state).toBe("owned");
  });

  it("chaque rayon a ses articles, d'identifiants tous différents, dans les deux langues", async () => {
    const { stock } = await create();
    const texts = () =>
      stock.aisles().flatMap(({ items }) => {
        expect(items.length).toBeGreaterThan(0);
        return items.map(({ id, name, description }) => {
          expect(name, id).toBeTruthy();
          expect(description, id).toBeTruthy();
          return id;
        });
      });
    const ids = texts();
    expect(new Set(ids).size).toBe(ids.length);
    TestBed.inject(SettingsService).update({ language: "en" });
    expect(texts()).toEqual(ids);
    for (const id of ids) {
      expect(stock.aisles().map((a) => a.id)).toContain(stock.aisleOf(id));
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
