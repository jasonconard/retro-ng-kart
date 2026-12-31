import { BOSSES_STORAGE_KEY } from "../../engine/hub/boss/boss-catalog";
import { CARNET_RARE_SPECIES } from "../../engine/hub/carnet/carnet-catalog";
import { ChallengeService } from "../../engine/hub/challenges/challenge.service";
import { SanctuaryService } from "../../engine/hub/sanctuary/sanctuary.service";
import { CarnetService } from "../../engine/hub/carnet/carnet.service";
import { TestBed } from "@angular/core/testing";
import { Component, input, signal } from "@angular/core";
import { GarageBoardComponent } from "./garage-board.component";
import { MenuStateService } from "../../menu/menu-state.service";
import { GameMode } from "../../engine/models/rules";
import { AudioService } from "../../engine/services/audio.service";
import { VehicleShopService } from "../../menu/vehicle-shop.service";
import { KartShowroomComponent } from "../../menu/ui/kart-showroom.component";
import { SettingsService } from "../../shared/services/settings.service";
import {
  COMBAT_GADGETS,
  DIFFICULTIES,
  EFFECTS,
  KART_GADGETS,
  PILOT_BIOS,
  TALENTS,
  TYRES,
  VEHICLES,
} from "../../menu/catalog";
import {
  DIFFICULTY_NAMES_EN,
  EFFECTS_EN,
  NICKNAMES_EN,
  PARTS_EN,
  TALENTS_EN,
} from "../../menu/catalog-en";
import { DriverService } from "../../engine/services/driver.service";
import { DriverJson } from "../../engine/models/gameData";
import { node } from "../../engine/ai/testing/circuit-files";

async function drivers(): Promise<DriverJson[]> {
  const { fs } = await node();
  return (
    JSON.parse(fs.readFileSync("src/assets/json/gamedata.json", "utf8")) as {
      drivers: DriverJson[];
    }
  ).drivers;
}

@Component({ selector: "app-kart-showroom", template: "" })
class FakeShowroom {
  readonly look = input<unknown>();
  readonly pose = input<string>();
  readonly shadow = input<boolean>();
  readonly room = input<boolean>();
  readonly detail = input<string>();
  readonly lantern = input<boolean>();
  readonly waiting = signal(false);
  turn = vi.fn();
}

describe("GarageBoardComponent", () => {
  async function create(
    language: "fr" | "en" = "fr",
    { merchant = false, coins = 0, before = (): unknown => null } = {}
  ) {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [GarageBoardComponent],
      providers: [
        {
          provide: AudioService,
          useValue: {
            setSound: () => undefined,
            setVolumes: vi.fn(),
            playFile: vi.fn(),
          },
        },
      ],
    })
      .overrideComponent(GarageBoardComponent, {
        remove: { imports: [KartShowroomComponent] },
        add: { imports: [FakeShowroom] },
      })
      .compileComponents();
    TestBed.inject(SettingsService).update({ language });
    TestBed.inject(DriverService).loadDrivers(await drivers());
    const state = TestBed.inject(MenuStateService);
    state.mode.set(GameMode.hub);
    before();
    const wallet = TestBed.inject(ChallengeService);
    wallet.earn(coins);
    if (merchant) {
      TestBed.inject(VehicleShopService).openAt("campagne");
    }
    const fixture = TestBed.createComponent(GarageBoardComponent);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const board = fixture.componentInstance;
    return {
      fixture,
      state,
      wallet,
      board,
      el,
      key: async (key: string, more: KeyboardEventInit = {}) => {
        const used = board.onKey(
          new KeyboardEvent("keydown", { key, ...more })
        );
        await fixture.whenStable();
        return used;
      },
      look: async (id: string) => {
        board.pick(board.items().find((item) => item.id === id)!);
        await fixture.whenStable();
      },
    };
  }

  it("s'ouvre sur le pilote : ses statistiques, son talent, les sept catégories", async () => {
    const { el, state, board } = await create();
    expect(el.querySelectorAll(".cat")).toHaveLength(7);
    expect(el.querySelectorAll(".tile")).toHaveLength(14);
    expect(el.querySelectorAll(".stat")).toHaveLength(6);
    expect(el.querySelector("h2")!.textContent).toContain(state.driver().name);
    expect(el.querySelector(".talent")!.textContent).toContain(
      TALENTS[state.driver().id].name
    );
    expect(board.pose()).toBe("face");
    expect(el.querySelector(".trader")).toBeNull();
  });

  it("à soi : pris aussitôt ; pas à soi : essayé seulement, avec où le trouver", async () => {
    const { el, state, board, fixture, look } = await create();
    board.select("vehicle");
    await fixture.whenStable();
    expect(board.item().id).toBe("kart");
    await look("drakkar");
    expect(state.vehicle().id).toBe("drakkar");
    await look("kaminari");
    expect(state.vehicle().id).toBe("drakkar");
    expect(board.look().vehicle).toBe("kaminari");
    expect(el.querySelector(".how")!.textContent).toContain("village");
    expect(board.shadow()).toBe(false);
    // (une autre catégorie : le kart redevient le sien)
    board.select("paint");
    await fixture.whenStable();
    expect(board.look().vehicle).toBe("drakkar");
    expect(board.pose()).toBe("side");
    expect(el.querySelectorAll(".stat")).toHaveLength(0);
  });

  it("une surprise : son ombre, un indice, ni son nom ni ses statistiques", async () => {
    const { el, board, fixture, look } = await create();
    board.select("vehicle");
    await fixture.whenStable();
    await look("moto-neon");
    expect(board.shadow()).toBe(true);
    expect(el.querySelector("h2")!.textContent).toContain("? ? ?");
    expect(el.querySelector(".how.clue")).not.toBeNull();
    expect(el.querySelectorAll(".stat")).toHaveLength(0);
    const name = VEHICLES.find(({ id }) => id === "moto-neon")!.name;
    expect(el.innerHTML).not.toContain(name);
    expect(el.innerHTML).not.toContain("DJ Néon");
  });

  it("les flèches : ← → les articles, ↑ ↓ les catégories, en boucle", async () => {
    const { state, board, key } = await create();
    const first = state.driver().id;
    expect(await key("ArrowRight")).toBe(true);
    expect(state.driver().id).not.toBe(first);
    await key("ArrowLeft");
    expect(state.driver().id).toBe(first);
    await key("ArrowUp");
    expect(board.category()).toBe("effects");
    await key("ArrowDown");
    expect(board.category()).toBe("pilot");
    // (Tab et Échap : à la pause)
    expect(await key("Tab")).toBe(false);
    expect(await key("Escape")).toBe(false);
  });

  it("Entrée : le garage est fini, sauf sur un article pas à soi", async () => {
    const { board, key, fixture, look } = await create();
    const done = vi.fn();
    board.confirmed.subscribe(done);
    await key("Enter");
    expect(done).toHaveBeenCalledTimes(1);
    board.select("tyres");
    await fixture.whenStable();
    await look("wire-wheels");
    await key("Enter");
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("le second choix : l'autocollant, les effets l'un après l'autre", async () => {
    const { el, state, board, key, fixture } = await create();
    expect(el.querySelector(".second")).toBeNull();
    board.select("paint");
    await fixture.whenStable();
    expect(el.querySelectorAll(".second button")).toHaveLength(2);
    await key("f");
    expect(board.list()).toBe("sticker");
    board.select("effects");
    await fixture.whenStable();
    await key("f");
    expect(board.list()).toBe("neon");
    board.pick(board.items()[1]);
    expect(state.effects().neon).toEqual({
      on: true,
      color: board.items()[1].color,
    });
    board.pick(board.items()[0]);
    expect(state.effects().neon.on).toBe(false);
    // (retenu quand on revient)
    board.select("paint");
    expect(board.list()).toBe("sticker");
  });

  it("chaque écart sur les statistiques : gagné, perdu", async () => {
    const { board, fixture, look } = await create();
    board.select("tyres");
    await fixture.whenStable();
    await look("solid-discs");
    const { deltas } = TYRES.find(({ id }) => id === "solid-discs")!;
    for (const line of board.statLines()) {
      const change = (deltas as Record<string, number>)[line.key] ?? 0;
      expect(line.cells.filter((c) => c === "gain")).toHaveLength(
        Math.max(0, line.delta)
      );
      expect(line.cells.filter((c) => c === "loss")).toHaveLength(
        Math.max(0, -line.delta)
      );
      expect(Math.sign(line.delta) === Math.sign(change) || !line.delta).toBe(
        true
      );
    }
  });

  it("au hasard : seulement ce qu'on a", async () => {
    const { state, key } = await create();
    for (let k = 0; k < 25; k++) {
      await key("c");
      for (const part of [state.vehicle(), state.tyres(), state.gadget()]) {
        expect(state.isLocked(part), part.id).toBe(false);
      }
    }
  });

  it("chez le marchand : son nom, ses prix, essayé puis acheté et équipé", async () => {
    const { el, state, board, wallet, key, fixture, look } = await create(
      "fr",
      { merchant: true, coins: 2500 }
    );
    expect(el.querySelector(".trader .who")!.textContent).toContain("Clémence");
    expect(el.querySelector(".coins")!.textContent).toContain("2\u202f500");
    expect(el.querySelector("app-kart-powers")).toBeNull();
    expect(board.item().id).toBe("kaminari");
    expect(state.vehicle().id).toBe("kart");
    expect(el.querySelector(".deal")!.textContent).toContain("Acheter");
    // (tenue enfoncée : rien ne s'achète)
    await key("Enter", { repeat: true });
    expect(wallet.coins()).toBe(2500);
    await key("Enter");
    expect(wallet.coins()).toBe(500);
    expect(state.vehicle().id).toBe("kaminari");
    expect(el.querySelector(".tile.on .yours")).not.toBeNull();
    // (encore : rien de plus)
    await key("Enter");
    expect(wallet.coins()).toBe(500);
    // (trop cher : ce qui manque, et rien ne se passe)
    await look("loki-vacances");
    expect(el.querySelector(".deal")!.textContent).toContain("1\u202f000");
    expect(board.look().outfit).toBeTruthy();
    await key("Enter");
    expect(wallet.coins()).toBe(500);
    expect(state.outfitWorn("loki")).toBeNull();
    // (Tab : ses rayons, « Tout » d'abord)
    expect(await key("Tab")).toBe(true);
    expect(board.aisle()).toBe("outfit");
    expect(board.items().every(({ kind }) => kind === "outfit")).toBe(true);
    await key("Tab", { shiftKey: true });
    expect(board.aisle()).toBe("all");
    // (Échap : à la pause, qui rend l'île ; le marchand fermé avec elle)
    expect(await key("Escape")).toBe(false);
    fixture.destroy();
    expect(TestBed.inject(VehicleShopService).open()).toBe(false);
  });

  it("the merchant's in English", async () => {
    const { el } = await create("en", { merchant: true, coins: 5000 });
    expect(el.textContent).toContain("Buy");
    expect(el.textContent).not.toContain("Acheter");
    expect(el.textContent).not.toContain("Encore");
  });

  it("la livrée légendaire : une fois tous les animaux rares rencontrés", async () => {
    const met = signal<Record<string, unknown>>({});
    const { state, board, look, fixture } = await create("fr", {
      before: () =>
        Object.assign(TestBed.inject(CarnetService), { species: met }),
    });
    const all = CARNET_RARE_SPECIES.map((s) => [s.id, {}] as const);
    board.select("paint");
    met.set(Object.fromEntries(all.slice(1)));
    await fixture.whenStable();
    await look("legend");
    expect(state.lookWith({}).legend).toBeUndefined();
    expect(board.look().legend).toBe(true);
    met.set(Object.fromEntries(all));
    await look("legend");
    expect(state.lookWith({}).legend).toBe(true);
    await look("paint-none");
    expect(state.lookWith({}).legend).toBeUndefined();
  });

  it("les roues runiques : essayées, puis gardées une fois le sanctuaire fini", async () => {
    const { el, state, board, key, fixture } = await create();
    const place = TestBed.inject(SanctuaryService);
    place.reset();
    board.select("tyres");
    await fixture.whenStable();
    await key("f");
    expect(state.lookWith({}).runes).toBeUndefined();
    expect(board.look().runes).toBe(true);
    expect(el.querySelector(".runes-how")).not.toBeNull();
    place.finish();
    await key("f");
    expect(board.runes()).toBe(true);
    expect(state.lookWith({}).runes).toBe(true);
    await key("f");
    expect(state.lookWith({}).runes).toBeUndefined();
    place.reset();
  });

  it("la lanterne spectrale : gagnée, elle se cache et se remontre", async () => {
    const { el, state, board, key, fixture } = await create();
    const { AbilityService } =
      await import("../../engine/hub/progression/ability.service");
    board.select("gadget");
    await fixture.whenStable();
    // (pas gagnée : rien n'en paraît)
    expect(el.querySelector(".second")).toBeNull();
    expect(await key("f")).toBe(true);
    expect(state.loadout().noLantern).toBeUndefined();
    TestBed.inject(AbilityService).grant("lanterne");
    await fixture.whenStable();
    const toggle = () => el.querySelector<HTMLButtonElement>(".second button")!;
    expect(toggle().getAttribute("aria-checked")).toBe("true");
    toggle().click();
    await fixture.whenStable();
    expect(toggle().getAttribute("aria-checked")).toBe("false");
    expect(state.kartLook().noLantern).toBe(true);
    await key("f");
    expect(state.kartLook().noLantern).toBeUndefined();
  });

  it("les capacités : gagnées avec leur nom, les autres muettes", async () => {
    const { el, fixture } = await create();
    const { AbilityService } =
      await import("../../engine/hub/progression/ability.service");
    const { ABILITIES } =
      await import("../../engine/hub/progression/abilities");
    const panel = () => el.querySelector("app-kart-powers")!;
    expect(panel().querySelectorAll(".off")).toHaveLength(ABILITIES.length);
    for (const { name } of ABILITIES) {
      expect(panel().innerHTML).not.toContain(name);
    }
    const abilities = TestBed.inject(AbilityService);
    abilities.grant(ABILITIES[0].id);
    await fixture.whenStable();
    expect(panel().textContent).toContain(ABILITIES[0].name);
    expect(panel().querySelectorAll(".off")).toHaveLength(ABILITIES.length - 1);
  });

  it("has an English text for each of the garage's catalogue texts", () => {
    for (const part of [
      ...VEHICLES,
      ...TYRES,
      ...KART_GADGETS,
      ...COMBAT_GADGETS,
    ]) {
      expect(PARTS_EN[part.id]?.name, part.id).toBeTruthy();
      expect(PARTS_EN[part.id]?.description, part.id).toBeTruthy();
    }
    for (const fx of EFFECTS) {
      expect(EFFECTS_EN[fx.id].name, fx.id).toBeTruthy();
    }
    for (const id of Object.keys(TALENTS)) {
      expect(TALENTS_EN[id]?.description, id).toBeTruthy();
    }
    for (const id of Object.keys(PILOT_BIOS)) {
      expect(NICKNAMES_EN[id], id).toBeTruthy();
    }
    for (const d of DIFFICULTIES) {
      expect(DIFFICULTY_NAMES_EN[d.id], d.id).toBeTruthy();
    }
  });

  it("in English, the garage no longer shows the catalogue's French texts", async () => {
    const { el, board, fixture } = await create("en");
    localStorage.setItem(
      BOSSES_STORAGE_KEY,
      JSON.stringify({ beaten: ["capitaine", "dj-neon"] })
    );
    board.stock.refresh();
    for (const item of board.items()) {
      board.pick(item);
      await fixture.whenStable();
      const talent = TALENTS[item.id];
      if (talent) {
        expect(el.textContent).toContain(TALENTS_EN[item.id].name);
        expect(el.textContent).not.toContain(talent.description);
      }
    }
    for (const [category, list] of [
      ["vehicle", VEHICLES],
      ["tyres", TYRES],
      ["gadget", KART_GADGETS],
    ] as const) {
      board.select(category);
      await fixture.whenStable();
      for (const part of list) {
        if (part.name !== PARTS_EN[part.id].name) {
          expect(
            [...el.querySelectorAll(".tile b")].map((b) =>
              b.textContent!.trim()
            )
          ).not.toContain(part.name);
        }
      }
    }
  });
});
