import { TestBed, ComponentFixture } from "@angular/core/testing";
import { signal } from "@angular/core";
import { Router, provideRouter } from "@angular/router";
import { HubPageComponent } from "./hub-page.component";
import { HubService } from "../../engine/hub/hub.service";
import { Driver } from "../../engine/models/driver";
import { DriverService } from "../../engine/services/driver.service";
import { MenuStateService } from "../../menu/menu-state.service";
import { SettingsService } from "../../shared/services/settings.service";
import { DriverStats } from "../../engine/models/driverStats";
import { AudioService } from "../../engine/services/audio.service";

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

/** The hub without three.js: what the page reads and calls */
class FakeHub {
  loading = signal(false);
  error = signal<string | null>(null);
  windArrow = signal(0);
  padEntered = signal(null);
  hud = signal({
    site: null,
    biome: "Prairie",
    fps: 60,
    profile: "",
    clock: "09:00",
    weather: "",
    temperature: 18,
    weatherIcon: "",
    wind: { kmh: 0, word: "", bars: 0 },
    x: 0,
    y: 0,
  });
  clock = { shift: vi.fn() };
  setPaused = vi.fn();
  start = vi.fn();
  stop = vi.fn();
  resize = vi.fn();
  cycleWeather = vi.fn();
  setDriver = vi.fn<(driver: Driver) => Promise<void>>(() => Promise.resolve());
  position = vi.fn(() => ({ x: 10, y: 20, rotation: 90 }));
  islandInfo = () => null;
  islandAsset = (name: string) => name;
}

function escape() {
  document.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Escape", cancelable: true })
  );
}

describe("HubPageComponent: the pause menu", () => {
  let fixture: ComponentFixture<HubPageComponent>;
  let hub: FakeHub;
  let element: HTMLElement;

  beforeEach(async () => {
    localStorage.clear();
    hub = new FakeHub();
    await TestBed.configureTestingModule({
      imports: [HubPageComponent],
      providers: [
        provideRouter([]),
        { provide: HubService, useValue: hub },
        { provide: AudioService, useValue: SILENT },
      ],
    }).compileComponents();
    TestBed.inject(DriverService).drivers.set(testDrivers());
    TestBed.inject(SettingsService).update({ showMinimap: false });
    fixture = TestBed.createComponent(HubPageComponent);
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => fixture.destroy());

  const menu = () => element.querySelector("app-hub-pause-menu");

  it("opens with Escape, freezes the game, and closes with Escape", async () => {
    expect(menu()).toBeNull();
    escape();
    await fixture.whenStable();
    expect(menu()).not.toBeNull();
    expect(hub.setPaused).toHaveBeenLastCalledWith(true, true);
    expect(fixture.componentInstance.pauseOpen()).toBe(true);

    escape();
    await fixture.whenStable();
    expect(menu()).toBeNull();
    expect(hub.setPaused).toHaveBeenLastCalledWith(false);
  });

  it("opens with the Pause button, resumes with Reprendre", async () => {
    element.querySelector<HTMLElement>(".hud .back").click();
    await fixture.whenStable();
    expect(menu()).not.toBeNull();
    element.querySelector<HTMLElement>("[data-item=resume]").click();
    await fixture.whenStable();
    expect(menu()).toBeNull();
    expect(hub.setPaused).toHaveBeenLastCalledWith(false);
    expect(hub.setDriver).not.toHaveBeenCalled();
  });

  it("puts the new driver on the kart when the game resumes", async () => {
    const page = fixture.componentInstance;
    page.openPause();
    await fixture.whenStable();
    const state = TestBed.inject(MenuStateService);
    state.selectDriver(testDrivers()[1]);
    page.resume();
    expect(hub.setDriver).toHaveBeenCalledTimes(1);
    expect(hub.setDriver.mock.calls[0]?.[0]?.id).toBe("tooney");
    expect(TestBed.inject(DriverService).currentDriver.id).toBe("tooney");
  });

  it("rebuilds the island where the kart is after a new profile", async () => {
    const page = fixture.componentInstance;
    page.openPause();
    hub.start.mockClear();
    TestBed.inject(SettingsService).update({ hubProfile: "ultra" });
    page.resume();
    expect(hub.start).toHaveBeenCalledTimes(1);
    expect(hub.start.mock.calls[0][2]).toEqual({ x: 10, y: 20, rotation: 90 });
  });

  it("goes back to the title once confirmed", async () => {
    const navigate = vi
      .spyOn(TestBed.inject(Router), "navigate")
      .mockResolvedValue(true);
    escape();
    await fixture.whenStable();
    element.querySelector<HTMLElement>("[data-item=quit]").click();
    await fixture.whenStable();
    expect(navigate).not.toHaveBeenCalled();
    element.querySelector<HTMLElement>(".confirm .btn.danger").click();
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith(["/"]);
    expect(menu()).toBeNull();
  });
});
