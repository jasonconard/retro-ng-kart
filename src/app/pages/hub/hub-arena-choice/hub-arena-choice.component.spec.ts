import { ComponentFixture, TestBed } from "@angular/core/testing";
import { SettingsService } from "../../../shared/services/settings.service";
import {
  HubArenaChoiceComponent,
  revealOffset,
} from "./hub-arena-choice.component";
import { MenuStateService } from "../../../menu/menu-state.service";
import { AudioService } from "../../../engine/services/audio.service";
import { DriverService } from "../../../engine/services/driver.service";
import { Driver } from "../../../engine/models/driver";
import { DriverStats } from "../../../engine/models/driverStats";
import { GamepadService, PAD } from "../../../engine/services/gamepad.service";

const SILENT = {
  setVolumes: () => undefined,
  playSound: () => undefined,
  stopSound: () => undefined,
  synth: () => undefined,
  playFile: () => undefined,
  suspend: () => Promise.resolve(),
  resume: () => Promise.resolve(true),
};

function key(
  component: HubArenaChoiceComponent,
  name: string,
  shiftKey = false
) {
  const event = new KeyboardEvent("keydown", {
    key: name,
    shiftKey,
    cancelable: true,
  });
  component.onKey(event);
  return event;
}

describe("HubArenaChoiceComponent", () => {
  let fixture: ComponentFixture<HubArenaChoiceComponent>;
  let component: HubArenaChoiceComponent;
  let element: HTMLElement;
  let state: MenuStateService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HubArenaChoiceComponent],
      providers: [{ provide: AudioService, useValue: SILENT }],
    }).compileComponents();
    TestBed.inject(DriverService).drivers.set([
      new Driver({
        id: "loki",
        name: "Loki",
        sprite: { url: "loki.png", mat: null },
        mainColor: "#c07030",
        stats: new DriverStats({
          speed: 3,
          acceleration: 3,
          weight: 3,
          handling: 3,
          traction: 3,
          luck: 3,
          width: 6,
        }),
      }),
    ]);
    TestBed.inject(SettingsService).update({ language: "fr" });
    state = TestBed.inject(MenuStateService);
    fixture = TestBed.createComponent(HubArenaChoiceComponent);
    fixture.componentRef.setInput("arenaId", "rooftop-arena");
    fixture.componentRef.setInput("place", "Ville");
    component = fixture.componentInstance;
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => fixture.destroy());

  it("shows the arena, the 8 games, the last one played chosen", async () => {
    expect(element.querySelector(".foot .driver")?.textContent).toContain(
      "Loki · kart de l'île"
    );
    state.arenaGame.set("zone");
    await fixture.whenStable();
    expect(element.querySelector(".title")?.textContent).toContain("Toit Néon");
    expect(element.querySelector(".where")?.textContent).toContain(
      "Ville · 8 pilotes"
    );
    expect(element.querySelectorAll(".game").length).toBe(8);
    expect(element.querySelector(".game.selected")?.textContent).toContain(
      "Zone"
    );
    expect(element.querySelector(".cta")?.textContent).toContain(
      "Lancer la Zone"
    );
    expect(element.querySelector(".game.selected .game-tag")?.textContent).toBe(
      "Premier dedans"
    );
    expect(element.querySelector(".game-eyebrow")?.textContent).toContain(
      "Jeu 05 · Course au point · Objets"
    );
    // (the player's team: only the flag has teams)
    expect(element.querySelector(".team")).toBeNull();
    state.arenaGame.set("flag");
    await fixture.whenStable();
    expect(element.querySelector(".team")?.textContent).toContain("Tu es bleu");
  });

  it("counts the drivers from the rivals set", async () => {
    state.arenaSettings.update((values) => ({ ...values, rivals: 0 }));
    await fixture.whenStable();
    expect(element.querySelector(".where")?.textContent).toContain("4 pilotes");
  });

  it("shows only the game's settings", async () => {
    state.arenaGame.set("bomb");
    await fixture.whenStable();
    const labels = [...element.querySelectorAll(".param-label")].map((el) =>
      el.textContent?.trim()
    );
    expect(labels).toEqual(["Adversaires"]);
    expect(element.querySelector(".cta")?.textContent).toContain(
      "Lancer la Bombe"
    );
  });

  it("proposes the game to the host, an online party's guest", async () => {
    state.arenaGame.set("virus");
    fixture.componentRef.setInput("proposeTo", "Hote");
    await fixture.whenStable();
    expect(element.querySelector(".cta-label")?.textContent).toBe(
      "Proposer l'Épidémie à Hote"
    );
    expect(element.querySelector(".cta-short")?.textContent).toContain(
      "Proposer"
    );
  });

  it("propose la Destruction à son hôte, comme les autres jeux", async () => {
    state.arenaGame.set("destruction");
    fixture.componentRef.setInput("proposeTo", "Hote");
    await fixture.whenStable();
    expect(element.querySelectorAll(".game").length).toBe(8);
    expect(element.querySelector(".cta-label")?.textContent).toBe(
      "Proposer la Destruction à Hote"
    );
  });

  it("chooses the game with ↑ ↓ (around the list)", async () => {
    state.arenaGame.set("battle");
    expect(key(component, "ArrowDown").defaultPrevented).toBe(true);
    expect(state.arenaGame()).toBe("survival");
    key(component, "ArrowUp");
    key(component, "ArrowUp");
    expect(state.arenaGame()).toBe("destruction");
    key(component, "ArrowUp");
    expect(state.arenaGame()).toBe("paint");
    await fixture.whenStable();
    expect(element.querySelector(".cta")?.textContent).toContain(
      "Lancer la Peinture"
    );
    expect(element.querySelector(".game.selected")?.textContent).toContain(
      "Peins le sol"
    );
    key(component, "ArrowUp");
    expect(state.arenaGame()).toBe("flag");
  });

  it("changes the highlighted setting with ← →, the next one with Tab", async () => {
    state.arenaGame.set("battle");
    state.arenaSettings.set({ hearts: 0, duration: 1, rivals: 2, items: 0 });
    await fixture.whenStable();
    key(component, "ArrowRight");
    key(component, "ArrowRight");
    expect(state.arenaSettings()["hearts"]).toBe(1);
    key(component, "Tab");
    key(component, "ArrowLeft");
    expect(state.arenaSettings()["duration"]).toBe(0);
    key(component, "Tab", true);
    key(component, "Tab", true);
    key(component, "ArrowRight");
    expect(state.arenaSettings()["items"]).toBe(1);
    await fixture.whenStable();
    expect(element.querySelector(".param.focused")?.textContent).toContain(
      "Objets"
    );
  });

  it("sets a setting with its arrows", async () => {
    state.arenaGame.set("battle");
    state.arenaSettings.set({ hearts: 0, duration: 1, rivals: 2, items: 0 });
    await fixture.whenStable();
    const rivals = element.querySelectorAll<HTMLElement>(".param")[2];
    expect(rivals.querySelector(".param-pos")?.textContent).toBe("3/3");
    expect(rivals.querySelector<HTMLButtonElement>(".next")?.disabled).toBe(
      true
    );
    rivals.querySelector<HTMLElement>(".prev")?.click();
    await fixture.whenStable();
    expect(state.arenaSettings()["rivals"]).toBe(1);
    expect(rivals.classList).toContain("focused");
    expect(rivals.querySelector(".param-value")?.textContent).toBe("5");
  });

  it("launches with Enter, closes with Escape", () => {
    const launched = vi.fn();
    const closed = vi.fn();
    component.launched.subscribe(launched);
    component.closed.subscribe(closed);
    key(component, "Enter");
    expect(launched).toHaveBeenCalledTimes(1);
    key(component, "Escape");
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it("works with a pad: its buttons give the keyboard's keys", async () => {
    // (the pad's service sends the menus' keys to the focused element; the hub's
    // page hands them to the panel: here, straight to it)
    const pad = TestBed.inject(GamepadService);
    const sent: KeyboardEvent[] = [];
    const listener = (event: Event) => {
      sent.push(event as KeyboardEvent);
      component.onKey(event as KeyboardEvent);
    };
    document.addEventListener("keydown", listener);
    const launched = vi.fn();
    const closed = vi.fn();
    component.launched.subscribe(launched);
    component.closed.subscribe(closed);
    state.arenaGame.set("battle");
    try {
      pad["press"](PAD.RB, false);
      await fixture.whenStable();
      expect(
        element.querySelector(".param.focused .param-label")?.textContent
      ).toBe(component.settings()[1].label);
      pad["press"](PAD.LB, false);
      await fixture.whenStable();
      expect(
        element.querySelector(".param.focused .param-label")?.textContent
      ).toBe(component.settings()[0].label);
      pad.sendKey("ArrowDown", "ArrowDown");
      await fixture.whenStable();
      expect(component.game().id).toBe("survival");
      pad["press"](PAD.A, false);
      expect(launched).toHaveBeenCalledTimes(1);
      pad["press"](PAD.B, false);
      expect(closed).toHaveBeenCalledTimes(1);
      expect(sent.map((event) => event.key)).toEqual([
        "Tab",
        "Tab",
        "ArrowDown",
        "Enter",
        "Escape",
      ]);
    } finally {
      document.removeEventListener("keydown", listener);
    }
  });

  it("shows the pad's buttons once a pad is used, the keyboard's keys else", async () => {
    state.arenaGame.set("battle");
    await fixture.whenStable();
    const hints = () =>
      [...element.querySelectorAll(".keys .key-hint")].map((hint) =>
        hint.textContent?.trim()
      );
    expect(hints()).toContain("TabRéglage");
    expect(element.querySelector(".keys kbd")).not.toBeNull();
    TestBed.inject(GamepadService).active.set(true);
    await fixture.whenStable();
    expect(element.querySelectorAll(".keys .pad-glyph").length).toBe(5);
    expect(element.querySelector(".keys kbd")).toBeNull();
  });
});

describe("revealOffset (the selection kept in sight in a short panel)", () => {
  const box = { top: 100, bottom: 400 };

  it("leaves an item already seen", () => {
    expect(revealOffset({ top: 150, bottom: 200 }, box)).toBe(0);
  });

  it("scrolls down to an item under the box, up to one above it", () => {
    expect(revealOffset({ top: 380, bottom: 440 }, box)).toBe(48);
    expect(revealOffset({ top: 60, bottom: 120 }, box)).toBe(-48);
  });

  it("shows the top of an item taller than the box", () => {
    expect(revealOffset({ top: 150, bottom: 600 }, box)).toBe(42);
  });
});
