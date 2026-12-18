import { ComponentFixture, TestBed } from "@angular/core/testing";
import { HubArenaChoiceComponent } from "./hub-arena-choice.component";
import { MenuStateService } from "../../../menu/menu-state.service";
import { AudioService } from "../../../engine/services/audio.service";
import { DriverService } from "../../../engine/services/driver.service";
import { Driver } from "../../../engine/models/driver";
import { DriverStats } from "../../../engine/models/driverStats";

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
    state = TestBed.inject(MenuStateService);
    fixture = TestBed.createComponent(HubArenaChoiceComponent);
    fixture.componentRef.setInput("arenaId", "rooftop-arena");
    fixture.componentRef.setInput("place", "Ville");
    component = fixture.componentInstance;
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => fixture.destroy());

  it("shows the arena, the 6 games, the last one played chosen", async () => {
    expect(element.querySelector(".sheet > .driver")?.textContent).toContain(
      "Loki · kart de l'île"
    );
    state.arenaGame.set("zone");
    await fixture.whenStable();
    expect(element.querySelector(".title")?.textContent).toContain("Toit Néon");
    expect(element.querySelector(".where")?.textContent).toContain(
      "Île · Ville"
    );
    expect(element.querySelectorAll(".game").length).toBe(6);
    expect(element.querySelector(".game.selected")?.textContent).toContain(
      "Zone"
    );
    expect(element.querySelector(".cta")?.textContent).toContain(
      "Lancer la Zone"
    );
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

  it("chooses the game with ↑ ↓ (around the list)", async () => {
    state.arenaGame.set("battle");
    expect(key(component, "ArrowDown").defaultPrevented).toBe(true);
    expect(state.arenaGame()).toBe("survival");
    key(component, "ArrowUp");
    key(component, "ArrowUp");
    expect(state.arenaGame()).toBe("flag");
    await fixture.whenStable();
    expect(element.querySelector(".cta")?.textContent).toContain(
      "Lancer le Drapeau"
    );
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

  it("sets a setting with a tap", async () => {
    state.arenaGame.set("battle");
    await fixture.whenStable();
    const rivals = element.querySelectorAll<HTMLElement>(".param")[2];
    rivals.querySelector<HTMLElement>("button")?.click();
    await fixture.whenStable();
    expect(state.arenaSettings()["rivals"]).toBe(0);
    expect(rivals.classList).toContain("focused");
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
});
