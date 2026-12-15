import { TestBed } from "@angular/core/testing";
import { ComponentFixture } from "@angular/core/testing";
import { HubPauseMenuComponent } from "./hub-pause-menu.component";
import { DriverService } from "../../../engine/services/driver.service";
import { Driver } from "../../../engine/models/driver";
import { DriverStats } from "../../../engine/models/driverStats";
import { MenuStateService } from "../../../menu/menu-state.service";
import { SettingsService } from "../../../shared/services/settings.service";
import { AudioService } from "../../../engine/services/audio.service";

/** Two drivers for the menus */
function testDrivers(): Driver[] {
  return ["loki", "tooney"].map(
    (id) =>
      new Driver({
        id,
        name: id.toUpperCase(),
        sprite: { url: `${id}.png`, mat: null },
        mainColor: "#ff0000",
        stats: new DriverStats({
          speed: 3,
          acceleration: 3,
          weight: 3,
          handling: 3,
          traction: 3,
          luck: 3,
          width: 6,
        }),
      })
  );
}

/** No Web Audio in the tests */
const SILENT = {
  setVolumes: () => undefined,
  playSound: () => undefined,
  stopSound: () => undefined,
  synth: () => undefined,
};

function key(key: string): KeyboardEvent {
  return new KeyboardEvent("keydown", { key, cancelable: true });
}

describe("HubPauseMenuComponent", () => {
  let fixture: ComponentFixture<HubPauseMenuComponent>;
  let menu: HubPauseMenuComponent;
  let element: HTMLElement;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: SILENT }],
    });
    TestBed.inject(DriverService).drivers.set(testDrivers());
    fixture = TestBed.createComponent(HubPauseMenuComponent);
    fixture.componentRef.setInput("place", "Île n°1 · Prairie · 09:00");
    menu = fixture.componentInstance;
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  const click = async (selector: string) => {
    element.querySelector<HTMLElement>(selector).click();
    await fixture.whenStable();
  };

  it("shows its seven lines, Reprendre first, the kart's place", () => {
    const labels = [...element.querySelectorAll(".item .item-label")].map(
      (label) => label.textContent.trim()
    );
    expect(labels).toEqual([
      "Reprendre",
      "Jouer à plusieurs",
      "Carnet de l'île",
      "Pilote et accessoires",
      "Cylindrée",
      "Paramètres",
      "Retour au titre",
    ]);
    expect(element.querySelector(".where").textContent).toContain("Prairie");
    expect(element.querySelector("[role=dialog]")).not.toBeNull();
  });

  it("resumes with Reprendre and with Escape on the main screen", async () => {
    const resumed = vi.fn();
    menu.resumed.subscribe(resumed);
    await click("[data-item=resume]");
    expect(resumed).toHaveBeenCalledTimes(1);
    menu.onKey(key("Escape"));
    expect(resumed).toHaveBeenCalledTimes(2);
  });

  it("opens « Jouer à plusieurs », its party's state on its line", async () => {
    const opened = vi.fn();
    menu.multi.subscribe(opened);
    await click("[data-item=multi]");
    expect(opened).toHaveBeenCalledTimes(1);
    fixture.componentRef.setInput("online", "En ligne · 2");
    fixture.detectChanges();
    expect(element.querySelector("[data-item=multi]").textContent).toContain(
      "En ligne · 2"
    );
  });

  it("opens the island's notebook from its third line", async () => {
    const opened = vi.fn();
    menu.carnet.subscribe(opened);
    expect(element.querySelector("[data-item=carnet]").textContent).toContain(
      "0/68"
    );
    await click("[data-item=carnet]");
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it("goes back to the main screen with Escape from a sub-screen", async () => {
    const resumed = vi.fn();
    menu.resumed.subscribe(resumed);
    await click("[data-item=settings]");
    expect(menu.view()).toBe("settings");
    expect(element.querySelector(".sheet h2").textContent).toContain(
      "Paramètres"
    );
    menu.onKey(key("Escape"));
    await fixture.whenStable();
    expect(menu.view()).toBe("main");
    expect(resumed).not.toHaveBeenCalled();
  });

  it("changes the cylinder class of the races", async () => {
    const state = TestBed.inject(MenuStateService);
    await click("[data-item=cc]");
    const classes = [...element.querySelectorAll<HTMLElement>(".cc")];
    expect(
      classes.map((c) => c.querySelector(".cc-value").textContent)
    ).toEqual(["50cc", "100cc", "150cc", "200cc"]);
    classes[3].click();
    await fixture.whenStable();
    expect(state.difficultyId()).toBe("cc200");
    expect(state.raceRules().difficulty).toBe(state.difficulty().value);
    expect(classes[3].getAttribute("aria-checked")).toBe("true");
  });

  it("changes the driver and the parts", async () => {
    const state = TestBed.inject(MenuStateService);
    await click("[data-item=driver]");
    const drivers = [...element.querySelectorAll<HTMLElement>(".option")];
    expect(drivers.length).toBe(2);
    drivers[1].click();
    await fixture.whenStable();
    expect(state.driver().id).toBe("tooney");
    await click("[data-tab=tyres]");
    const tyres = [
      ...element.querySelectorAll<HTMLButtonElement>(".option:not(:disabled)"),
    ];
    tyres.at(-1).click();
    await fixture.whenStable();
    expect(state.loadout().tyres).not.toBe("standard");
  });

  it("changes the shared settings", async () => {
    const settings = TestBed.inject(SettingsService);
    await click("[data-item=settings]");
    const before = settings.value.musicVolume;
    const row = element.querySelector<HTMLElement>(
      "[data-row=musicVolume] [role=slider]"
    );
    row.focus();
    menu.onKey(key("ArrowLeft"));
    expect(settings.value.musicVolume).toBe(before - 1);
    expect(
      JSON.parse(localStorage.getItem("retro-ng-kart.settings.v1")).musicVolume
    ).toBe(before - 1);
  });

  it("asks before going back to the title", async () => {
    const quit = vi.fn();
    menu.quit.subscribe(quit);
    await click("[data-item=quit]");
    expect(element.querySelector("[role=alertdialog]")).not.toBeNull();
    expect(quit).not.toHaveBeenCalled();
    await click(".confirm .btn.danger");
    expect(quit).toHaveBeenCalledTimes(1);
  });

  it("stays on the island when the return is cancelled", async () => {
    const quit = vi.fn();
    menu.quit.subscribe(quit);
    await click("[data-item=quit]");
    menu.onKey(key("Escape"));
    await fixture.whenStable();
    expect(menu.view()).toBe("main");
    expect(quit).not.toHaveBeenCalled();
  });
});
