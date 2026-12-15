import { ComponentFixture, TestBed } from "@angular/core/testing";
import { HubCarnetComponent } from "./hub-carnet.component";
import { AudioService } from "../../../engine/services/audio.service";
import { CarnetService } from "../../../engine/hub/carnet/carnet.service";
import { CARNET_PLACES } from "../../../engine/hub/carnet/carnet-catalog";

const SILENT = {
  setVolumes: () => undefined,
  playSound: () => undefined,
  stopSound: () => undefined,
  synth: () => undefined,
};

function key(key: string): KeyboardEvent {
  return new KeyboardEvent("keydown", { key, cancelable: true });
}

describe("HubCarnetComponent", () => {
  let fixture: ComponentFixture<HubCarnetComponent>;
  let view: HubCarnetComponent;
  let element: HTMLElement;
  let carnet: CarnetService;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: SILENT }],
    });
    carnet = TestBed.inject(CarnetService);
    carnet.tab.set("places");
    carnet.openId.set(null);
    const temple = CARNET_PLACES.find((p) => p.id === "temple-sakura")!;
    carnet.observe(temple.points[0].x, temple.points[0].y, {
      clock: "09:00",
      weather: "Beau temps",
    });
    carnet.clearToasts();
    fixture = TestBed.createComponent(HubCarnetComponent);
    view = fixture.componentInstance;
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  it("shows the 68 places, the ones not found as silhouettes", () => {
    const cards = element.querySelectorAll(".card");
    expect(cards.length).toBe(68);
    expect(element.querySelectorAll(".card.unknown").length).toBe(67);
    const temple = element.querySelector('[data-card="temple-sakura"]')!;
    expect(temple.textContent).toContain("Temple sakura");
    expect(temple.querySelector(".new")).not.toBeNull();
    expect(element.querySelector(".progress").textContent).toContain("1");
  });

  it("changes tab with Tab (LB / RB) and with a touch", async () => {
    view.onKey(key("Tab"));
    await fixture.whenStable();
    expect(view.tab()).toBe("fauna");
    // (39 species, the wisps and the gorge's airship)
    expect(element.querySelectorAll(".card").length).toBe(41);
    view.onKey(key("Tab"));
    await fixture.whenStable();
    expect(view.tab()).toBe("places");
    element.querySelectorAll<HTMLElement>(".tabs button")[1].click();
    await fixture.whenStable();
    expect(view.tab()).toBe("fauna");
  });

  it("filters by region, by state, by biome (F / X)", async () => {
    view.setSide("sakura");
    await fixture.whenStable();
    // (the dojo, the temple, the maze, the ninja village, the fox shrine, the
    // semaphore)
    expect(element.querySelectorAll(".card").length).toBe(6);
    view.setShow("found");
    await fixture.whenStable();
    expect(element.querySelectorAll(".card").length).toBe(1);
    view.setSide(null);
    view.setShow("all");
    view.onKey(key("f"));
    await fixture.whenStable();
    expect(view.biome()).toBe("city");
    expect(view.entries().every((e) => e.biome === "city")).toBe(true);
  });

  it("opens a page found (no longer new), not a silhouette; Escape goes back", async () => {
    const closed = vi.fn();
    view.closed.subscribe(closed);
    element.querySelector<HTMLElement>(".card.unknown")!.click();
    await fixture.whenStable();
    expect(view.openId()).toBeNull();
    element.querySelector<HTMLElement>('[data-card="temple-sakura"]')!.click();
    await fixture.whenStable();
    expect(view.openId()).toBe("temple-sakura");
    expect(carnet.freshCount()).toBe(0);
    expect(element.querySelector("app-carnet-page h2")!.textContent).toContain(
      "Temple sakura"
    );
    view.onKey(key("Escape"));
    await fixture.whenStable();
    expect(view.openId()).toBeNull();
    expect(closed).not.toHaveBeenCalled();
    view.onKey(key("Escape"));
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it("shows a place on the map from its page", async () => {
    const shown = vi.fn();
    view.showOnMap.subscribe(shown);
    view.openEntry(view.entries().find((e) => e.id === "temple-sakura")!);
    await fixture.whenStable();
    element.querySelector<HTMLElement>("app-carnet-page .cta")!.click();
    expect(shown).toHaveBeenCalledWith({
      x: 6304,
      y: 8304,
      name: "Temple sakura",
    });
  });
});
