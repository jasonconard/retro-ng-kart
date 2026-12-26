import { signal } from "@angular/core";
import { BOSSES_STORAGE_KEY } from "../../engine/hub/boss/boss-catalog";
import { CARNET_RARE_SPECIES } from "../../engine/hub/carnet/carnet-catalog";
import { ChallengeService } from "../../engine/hub/challenges/challenge.service";
import { SanctuaryService } from "../../engine/hub/sanctuary/sanctuary.service";
import { CarnetService } from "../../engine/hub/carnet/carnet.service";
import { TestBed } from "@angular/core/testing";
import { Component, input } from "@angular/core";
import { GarageBoardComponent } from "./garage-board.component";
import { MenuStateService } from "../../menu/menu-state.service";
import { GameMode } from "../../engine/models/rules";
import { AudioService } from "../../engine/services/audio.service";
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
  turn = vi.fn();
}

describe("GarageBoardComponent", () => {
  async function create(language: "fr" | "en" = "fr") {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [GarageBoardComponent],
      providers: [
        {
          provide: AudioService,
          useValue: { setVolumes: vi.fn(), playFile: vi.fn() },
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
    const fixture = TestBed.createComponent(GarageBoardComponent);
    await fixture.whenStable();
    return { fixture, state, board: fixture.componentInstance };
  }

  it("shows the pilots, the parts and the stats", async () => {
    const { fixture, state } = await create();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll(".cell").length).toBe(
      fixture.componentInstance.drivers().length
    );
    // (the vehicle, the tyres, the accessory, the cylinder class, the effects, the shop)
    expect(el.querySelectorAll(".part").length).toBe(5);
    expect(el.querySelectorAll(".stat").length).toBe(6);
    expect(el.textContent).toContain(state.driver().name);
  });

  it("opens phones on the pilots, a tap on one choosing it", async () => {
    const { fixture, state, board } = await create();
    const el: HTMLElement = fixture.nativeElement;
    expect(board.sub()).toBe("pilot");
    expect(el.querySelector(".board")!.getAttribute("data-sub")).toBe("pilot");
    const other = board.drivers().find((d) => d.id !== state.driver().id)!;
    el.querySelector<HTMLButtonElement>(
      `.cell[aria-label="${other.name}"]`
    )!.click();
    await fixture.whenStable();
    expect(state.driver().id).toBe(other.id);
  });

  it("un pilote à gagner : son ombre, le boss à battre, puis pris une fois battu", async () => {
    const { fixture, state, board } = await create();
    const el: HTMLElement = fixture.nativeElement;
    const cell = () => el.querySelectorAll<HTMLButtonElement>(".cell")[12];
    const before = state.driver().id;
    expect(cell().classList).toContain("locked");
    expect(cell().getAttribute("aria-label")).not.toContain("Capitaine");
    cell().click();
    await fixture.whenStable();
    expect(state.driver().id).toBe(before);
    expect(el.querySelector(".lock-hint")!.textContent).toContain(
      "Bats le Capitaine fantôme"
    );
    // (les flèches le sautent)
    for (let k = 0; k < board.drivers().length; k++) {
      board.step("pilot", 1);
      expect(state.driver().id).not.toBe("capitaine-fantome");
    }
    localStorage.setItem(
      BOSSES_STORAGE_KEY,
      JSON.stringify({ beaten: ["capitaine"] })
    );
    cell().click();
    await fixture.whenStable();
    expect(state.driver().id).toBe("capitaine-fantome");
    expect(el.querySelector(".lock-hint")).toBeNull();
    // (quatorze pilotes, deux lignes pleines au téléphone ; DJ Néon, lui, encore fermé)
    const cells = el.querySelectorAll<HTMLButtonElement>(".cell");
    expect(cells).toHaveLength(14);
    expect(cells[13].classList).toContain("locked");
    // (la partie remise à zéro : plus à lui)
    localStorage.removeItem(BOSSES_STORAGE_KEY);
    state.selectDriver(state.driver());
    expect(state.driver().id).toBe(board.drivers()[0].id);
  });

  it("changes a part with the arrows and moves between the lines", async () => {
    const { fixture, state, board } = await create();
    board.row.set("tyres");
    const before = state.tyres().id;
    expect(
      board.onKey(new KeyboardEvent("keydown", { key: "ArrowRight" }))
    ).toBe(true);
    await fixture.whenStable();
    expect(state.tyres().id).not.toBe(before);
    const index = TYRES.findIndex((t) => t.id === state.tyres().id);
    expect(fixture.nativeElement.textContent).toContain(
      `${index + 1}/${TYRES.length}`
    );

    board.onKey(new KeyboardEvent("keydown", { key: "ArrowUp" }));
    expect(board.row()).toBe("vehicle");
  });

  it("changes the pilot from its line, and opens the effects", async () => {
    const { fixture, state, board } = await create();
    const first = state.driver().id;
    board.row.set("pilot");
    board.onKey(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    expect(state.driver().id).not.toBe(first);

    board.row.set("custom");
    board.onKey(new KeyboardEvent("keydown", { key: "Enter" }));
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector(".fx")).not.toBeNull();
    board.onKey(new KeyboardEvent("keydown", { key: "Escape" }));
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector(".fx")).toBeNull();
  });

  it("the pilot first, Enter to the vehicle, Escape back", async () => {
    const { board, state } = await create();
    const key = (k: string) =>
      board.onKey(new KeyboardEvent("keydown", { key: k }));
    expect(board.row()).toBe("pilot");
    const drivers = board.drivers();
    state.selectDriver(drivers[0]);
    key("ArrowDown");
    // (a row down: 5 pilots further)
    expect(drivers.findIndex((d) => d.id === state.driver().id)).toBe(5);
    key("Enter");
    expect(board.row()).toBe("vehicle");
    // (the vehicle's top: ↑ stays, Escape goes back)
    key("ArrowUp");
    expect(board.row()).toBe("vehicle");
    expect(key("Escape")).toBe(true);
    expect(board.row()).toBe("pilot");
    // (on the pilot, Escape is the host's)
    expect(key("Escape")).toBe(false);
  });

  it("works the effects' window with the keys", async () => {
    const { fixture, state, board } = await create();
    const key = (k: string) =>
      board.onKey(new KeyboardEvent("keydown", { key: k }));
    board.row.set("custom");
    key("Enter");
    await fixture.whenStable();
    const first = board.effects[0].id;
    const on = state.effects()[first].on;
    key("Enter");
    expect(state.effects()[first].on).toBe(!on);
    const color = state.effects()[first].color;
    key("ArrowRight");
    expect(state.effects()[first].color).not.toBe(color);
    expect(state.effects()[first].on).toBe(true);
    key("ArrowDown");
    expect(board.fxIndex()).toBe(1);
    await fixture.whenStable();
    expect(
      fixture.nativeElement.querySelectorAll(".fx-row")[1].classList
    ).toContain("focus");
    // (l'autocollant, puis la livrée légendaire, pas encore gagnée : rien)
    for (let i = 0; i < board.effects.length; i++) {
      key("ArrowDown");
    }
    key("Enter");
    expect(board.legend()).toBe(false);
    expect(state.loadout().legend).toBeUndefined();
    // (les roues runiques, pas gagnées non plus)
    key("ArrowDown");
    key("Enter");
    expect(state.loadout().runes).toBeUndefined();
    expect(board.effectsOpen()).toBe(true);
    key("ArrowDown");
    key("Enter");
    await fixture.whenStable();
    expect(board.effectsOpen()).toBe(false);
  });

  it("the shop: the locked vehicles seen, one bought after a question", async () => {
    const { fixture, state, board } = await create();
    const el: HTMLElement = fixture.nativeElement;
    const key = (k: string) =>
      board.onKey(new KeyboardEvent("keydown", { key: k }));
    const coins = TestBed.inject(ChallengeService);
    coins.earn(2500);
    board.row.set("shop");
    key("Enter");
    await fixture.whenStable();
    expect(el.querySelectorAll(".offer").length).toBe(8);
    expect(el.textContent).toContain("Bats DJ Néon");
    expect(el.textContent).toContain("Podium à la Station orbitale");
    expect(el.textContent).toContain(
      "Argent au défi «\u00a0L'avalanche\u00a0»"
    );
    expect(el.textContent).toContain("Encore 500 pièces");
    // (the podium: the vehicle looked at, not driven yet)
    expect(board.podiumLook().vehicle).toBe("kaminari");
    expect(el.querySelector(".note")!.textContent).toContain("Pas encore");
    expect(state.vehicle().id).toBe("kart");
    // (the question refused, then accepted)
    key("Enter");
    await fixture.whenStable();
    expect(el.querySelector(".ask")!.textContent).toContain("Kaminari");
    expect(board.hints().map((h) => h.label)).toEqual(["Confirmer", "Annuler"]);
    key("Escape");
    expect(coins.coins()).toBe(2500);
    key("Enter");
    key("Enter");
    await fixture.whenStable();
    expect(coins.coins()).toBe(500);
    expect(state.vehicle().id).toBe("kaminari");
    expect(el.textContent).toContain("est à toi");
    // (a boss's: Enter does nothing; Escape closes the shop, then the line)
    key("ArrowDown");
    key("ArrowDown");
    key("ArrowDown");
    expect(board.shopPick()).toBe("moto-neon");
    key("Enter");
    expect(state.vehicle().id).toBe("kaminari");
    // (un exploit : où aller, au pied de la boutique)
    board.shopPick.set("traineau");
    await fixture.whenStable();
    expect(el.querySelector(".soon")!.textContent).toContain("Sigrid");
    key("Enter");
    expect(state.vehicle().id).toBe("kaminari");
    key("Escape");
    await fixture.whenStable();
    expect(el.querySelector(".offer")).toBeNull();
    expect(board.podiumLook().vehicle).toBe("kaminari");
  });

  it("the shop: an effects' colour bought, shown on the podium first", async () => {
    const { fixture, state, board } = await create();
    const el: HTMLElement = fixture.nativeElement;
    const coins = TestBed.inject(ChallengeService);
    coins.earn(400);
    board.openShop();
    const vehicle = state.vehicle().id;
    board.shopPick.set("cyan-neon");
    await fixture.whenStable();
    // (son rayon ouvert avec elle)
    expect(el.querySelector(".aisles .on")!.textContent).toContain("Effets");
    expect(board.podiumLook().vehicle).toBe(state.kartLook().vehicle);
    expect(board.podiumLook().effects?.neon).toEqual({
      on: true,
      color: "#35d6ff",
    });
    expect(board.podiumLocked()).toBe(true);
    const enter = () =>
      board.onKey(new KeyboardEvent("keydown", { key: "Enter" }));
    enter();
    enter();
    await fixture.whenStable();
    expect(coins.owned()).toEqual(["cyan-neon"]);
    expect(coins.coins()).toBe(100);
    expect(state.vehicle().id).toBe(vehicle);
    expect(board.podiumLocked()).toBe(false);
    expect(coins.extraColors()).toEqual(["#35d6ff"]);
    // (the next one: 400 coins short)
    board.shopPick.set("fluo-pink");
    await fixture.whenStable();
    expect(el.textContent).toContain("Encore 400 pièces");
  });

  it("the shop's aisles: LB / RB, the grid's arrows, an outfit bought, worn, taken off", async () => {
    const { fixture, state, board } = await create();
    const el: HTMLElement = fixture.nativeElement;
    const key = (k: string, shiftKey = false) =>
      board.onKey(new KeyboardEvent("keydown", { key: k, shiftKey }));
    const coins = TestBed.inject(ChallengeService);
    coins.earn(1600);
    const tooney = board.drivers().find((d) => d.id === "tooney")!;
    state.selectDriver(tooney);
    board.openShop();
    await fixture.whenStable();
    key("Tab");
    await fixture.whenStable();
    // (celle du pilote choisi d'abord ; les quatorze sont là)
    expect(board.shopPick()).toBe("tooney-super-carotte");
    expect(el.querySelectorAll(".tile")).toHaveLength(14);
    expect(el.querySelector(".tile.on img")!.getAttribute("src")).toBe(
      "assets/img/outfits/tooney.webp"
    );
    expect(board.podiumLook()).toMatchObject({
      driver: "tooney",
      outfit: "tooney-tenue",
    });
    expect(state.kartLook().outfit).toBeUndefined();
    expect(board.podiumLocked()).toBe(true);
    // (achetée : une question, puis portée)
    key("Enter");
    await fixture.whenStable();
    expect(el.querySelector(".ask")!.textContent).toContain("1\u202f000");
    key("Tab");
    expect(board.shopPick()).toBe("tooney-super-carotte");
    key("Enter");
    await fixture.whenStable();
    expect(coins.coins()).toBe(600);
    expect(state.kartLook().outfit).toBe("tooney-tenue");
    expect(el.querySelector(".sheet")!.textContent).toContain("la porte déjà");
    expect(board.hints().map((h) => h.label)).toContain("Remettre l'originale");
    // (l'originale remise, la tenue gardée)
    key("Enter");
    expect(state.kartLook().outfit).toBeUndefined();
    await fixture.whenStable();
    expect(el.querySelector(".sheet")!.textContent).toContain("Porter");
    // (une autre, sur son pilote : le podium la montre, trop chère : rien ne se passe)
    key("ArrowLeft");
    key("ArrowLeft");
    key("ArrowLeft");
    key("ArrowLeft");
    expect(board.shopPick()).toBe("loki-vacances");
    expect(board.podiumLook().driver).toBe("loki");
    key("Enter");
    await fixture.whenStable();
    expect(el.querySelector(".ask")).toBeNull();
    expect(el.querySelector(".sheet")!.textContent).toContain(
      "Encore 900 pièces"
    );
    key("ArrowUp");
    expect(board.shopPick()).toBe("loki-vacances");
    // (celle d'un pilote à gagner : vue, avec ce qui la bloque)
    board.shopPick.set("dj-neon-disco");
    await fixture.whenStable();
    expect(el.querySelector(".sheet")!.textContent).toContain("Bats DJ Néon");
    key("Enter");
    expect(state.driver().id).toBe("tooney");
    // (en boucle : des tenues aux peintures, aux pièces, aux effets, aux véhicules)
    key("Tab");
    await fixture.whenStable();
    expect(el.querySelectorAll(".tile").length).toBeGreaterThan(20);
    expect(board.podiumLook().paint).toBe(board.shopPick());
    key("Tab");
    await fixture.whenStable();
    expect(el.querySelectorAll(".offer")).toHaveLength(6);
    key("Tab");
    key("Tab");
    await fixture.whenStable();
    expect(el.querySelectorAll(".offer")).toHaveLength(8);
    key("Tab", true);
    await fixture.whenStable();
    expect(el.querySelector(".aisles .on")!.textContent).toContain("Effets");
  });

  it("the shop in English", async () => {
    const { fixture, board } = await create("en");
    board.openShop();
    await fixture.whenStable();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain("Garage shop");
    expect(text).toContain("Beat The Harvester");
    expect(text).not.toContain("pièces");
  });

  it("offers the legendary livery once every rare animal is met", async () => {
    const { state, board } = await create();
    const carnet = TestBed.inject(CarnetService);
    const met = signal<Record<string, unknown>>({});
    Object.assign(carnet, { species: met });
    const all = CARNET_RARE_SPECIES.map((s) => [s.id, {}] as const);
    met.set(Object.fromEntries(all.slice(1)));
    board.toggleLegend();
    expect(board.legend()).toBe(false);
    met.set(Object.fromEntries(all));
    board.toggleLegend();
    expect(board.legend()).toBe(true);
    expect(state.lookWith({}).legend).toBe(true);
    board.toggleLegend();
    expect(state.lookWith({}).legend).toBeUndefined();
  });

  it("offers the runic wheels once the sanctuary's heart is reached", async () => {
    const { state, board } = await create();
    const place = TestBed.inject(SanctuaryService);
    place.reset();
    board.toggleRunes();
    expect(state.lookWith({}).runes).toBeUndefined();
    place.finish();
    board.toggleRunes();
    expect(board.runes()).toBe(true);
    expect(state.lookWith({}).runes).toBe(true);
    board.toggleRunes();
    expect(state.lookWith({}).runes).toBeUndefined();
    place.reset();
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
    const { fixture, state, board } = await create("en");
    const el: HTMLElement = fixture.nativeElement;
    const text = async () => {
      await fixture.whenStable();
      return el.textContent ?? "";
    };
    // (each pilot: its talent and its nickname; those of the bosses won)
    localStorage.setItem(
      BOSSES_STORAGE_KEY,
      JSON.stringify({ beaten: ["capitaine", "dj-neon"] })
    );
    for (const driver of board.drivers()) {
      board.selectDriver(driver);
      const shown = await text();
      const talent = TALENTS[driver.id];
      if (talent) {
        expect(shown).not.toContain(talent.description);
        expect(shown).toContain(TALENTS_EN[driver.id].name);
      }
      const nickname = PILOT_BIOS[driver.id]?.nickname;
      if (nickname && nickname !== NICKNAMES_EN[driver.id]) {
        expect(shown).not.toContain(`« ${nickname} »`);
      }
    }
    // (each part on its line)
    const lines = [
      ["vehicle", VEHICLES],
      ["tyres", TYRES],
      ["gadget", state.gadgets()],
    ] as const;
    for (const [row, list] of lines) {
      for (let i = 0; i < list.length; i++) {
        board.step(row, 1);
        const shown = await text();
        const part = list.find((p) => shown.includes(PARTS_EN[p.id].name));
        expect(part, row).toBeTruthy();
        for (const p of list) {
          if (p.name !== PARTS_EN[p.id].name) {
            expect(shown).not.toContain(p.name);
          }
        }
      }
    }
    // (the effects' window)
    board.openEffects();
    const shown = await text();
    for (const fx of EFFECTS) {
      expect(shown).not.toContain(fx.name);
      expect(shown).not.toContain(fx.description);
      expect(shown).toContain(EFFECTS_EN[fx.id].name);
    }
    expect(shown).not.toContain("Échap");
  });
});
