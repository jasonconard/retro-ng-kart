import { ComponentFixture, TestBed } from "@angular/core/testing";
import { HubCarnetComponent } from "./hub-carnet.component";
import { SettingsService } from "../../../shared/services/settings.service";
import { AudioService } from "../../../engine/services/audio.service";
import { CarnetService } from "../../../engine/hub/carnet/carnet.service";
import {
  CARNET_PLACES,
  CARNET_RARE_SPECIES,
} from "../../../engine/hub/carnet/carnet-catalog";

const SILENT = {
  setVolumes: () => undefined,
  playSound: () => undefined,
  stopSound: () => undefined,
  synth: () => undefined,
  playFile: () => undefined,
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
    TestBed.inject(SettingsService).update({ language: "fr" });
    fixture = TestBed.createComponent(HubCarnetComponent);
    view = fixture.componentInstance;
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  it("shows a region's places (the first without a kart), the ones not found as hints", async () => {
    expect(view.region()).toBe("ville");
    expect(element.querySelector("h2")!.textContent).toContain(
      "Retro City et le port"
    );
    view.setSide("sakura");
    await fixture.whenStable();
    // (the dojo, the temple, the maze, the ninja village, the fox shrine, the
    // semaphore; the bamboo grove's clearing now its own zone's; the hanging garden and
    // the lighthouse in the sky, out of the zone's tally)
    expect(element.querySelectorAll(".card").length).toBe(8);
    expect(element.querySelectorAll(".card.unknown").length).toBe(7);
    expect(element.querySelector(".card.unknown")!.textContent).toContain(
      "Indice"
    );
    const temple = element.querySelector('[data-card="temple-sakura"]')!;
    expect(temple.textContent).toContain("Temple sakura");
    expect(temple.querySelector(".new")).not.toBeNull();
    expect(element.querySelector(".tabs")!.textContent).toContain("1/103");
    expect(view.challenge()).toEqual(
      expect.objectContaining({ found: 1, total: 6 })
    );
  });

  it("changes tab with Tab (LB / RB) and with a touch", async () => {
    view.onKey(key("Tab"));
    await fixture.whenStable();
    expect(view.tab()).toBe("fauna");
    // (the first group's animals)
    expect(view.group()).not.toBeNull();
    expect(element.querySelectorAll(".card").length).toBe(
      view.entries().length
    );
    expect(view.entries().every((e) => e.group === view.group())).toBe(true);
    view.onKey(key("Tab"));
    await fixture.whenStable();
    expect(view.tab()).toBe("places");
    element.querySelectorAll<HTMLElement>(".tabs button")[1].click();
    await fixture.whenStable();
    expect(view.tab()).toBe("fauna");
  });

  it("filters by region", async () => {
    view.setSide("sakura");
    await fixture.whenStable();
    expect(view.entries().every((e) => e.region === "sakura")).toBe(true);
    view.setSide("ville");
    await fixture.whenStable();
    expect(view.entries().every((e) => e.region === "ville")).toBe(true);
  });

  it("opens a page found (no longer new), not a silhouette; Escape goes back", async () => {
    const closed = vi.fn();
    view.closed.subscribe(closed);
    view.setSide("sakura");
    await fixture.whenStable();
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
    view.setSide("sakura");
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

describe("HubCarnetComponent, the rare animals", () => {
  let fixture: ComponentFixture<HubCarnetComponent>;
  let view: HubCarnetComponent;
  let element: HTMLElement;
  let carnet: CarnetService;

  const card = () => element.querySelector('[data-card="renard-blanc"]')!;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: SILENT }],
    });
    carnet = TestBed.inject(CarnetService);
    carnet.tab.set("fauna");
    carnet.openId.set(null);
    TestBed.inject(SettingsService).update({ language: "fr" });
    fixture = TestBed.createComponent(HubCarnetComponent);
    view = fixture.componentInstance;
    element = fixture.nativeElement;
    view.setSide("rare");
    await fixture.whenStable();
  });

  it("has its own group, last, in azure, counted apart", () => {
    const chips = [...element.querySelectorAll(".regions .chip")];
    const last = chips.at(-1)!;
    expect(last.textContent).toContain("✦ Animaux rares");
    expect(last.textContent).toContain(`0/${CARNET_RARE_SPECIES.length}`);
    expect(last.classList).toContain("rare");
    expect(element.querySelector(".tabs")!.textContent).toContain(
      `0/${carnet.speciesTotal}`
    );
  });

  it("shows its hint not found: « ??? », where its stele hides", () => {
    expect(card().classList).toContain("unknown");
    expect(card().querySelector(".card-name")!.textContent).toBe("???");
    expect(card().querySelector(".rare-region")!.textContent).toContain(
      "Collines sakura"
    );
    expect(card().textContent).toContain(
      "Indice non trouvé : une stèle se cache dans les Collines sakura."
    );
    expect(card().querySelector(".condition")).toBeNull();
  });

  it("shows its poem and its three conditions once its hint is read", async () => {
    carnet.readHint("renard-blanc");
    await fixture.whenStable();
    const conditions = [...card().querySelectorAll(".condition")].map((c) =>
      c.textContent!.trim()
    );
    expect(conditions).toEqual([
      "La nuit",
      "Brume",
      "Sanctuaire du Renard blanc",
    ]);
    expect(card().querySelector(".rare-sub.poem")!.textContent).toContain(
      "« Quand la brume couvre les cerisiers endormis, une lueur d'azur veille au seuil du sanctuaire. »"
    );
    expect(card().querySelector(".card-name")!.textContent).toBe("???");
  });

  it("shows its drawing, when and in what weather, the RARE badge once seen", async () => {
    carnet.observe(6950, 2500, { clock: "23:40", weather: "Brouillard" }, [
      { species: "renard-blanc", variant: 0, key: "renard-blanc" },
    ]);
    carnet.clearToasts();
    await fixture.whenStable();
    expect(card().classList).not.toContain("unknown");
    expect(card().querySelector("app-carnet-rare-drawing")).not.toBeNull();
    expect(card().querySelector(".rare-badge")!.textContent).toContain("Rare");
    expect(card().querySelector(".card-name")!.textContent).toBe(
      "Renard blanc"
    );
    expect(card().querySelector(".rare-seen")!.textContent).toContain(
      "Vu aujourd'hui à 23:40 · brouillard"
    );
    // (not among the island's animals' count)
    expect(element.querySelector(".tabs")!.textContent).toContain(
      `0/${carnet.speciesTotal}`
    );
    expect(element.querySelector(".chip.rare")!.textContent).toContain(
      `1/${CARNET_RARE_SPECIES.length}`
    );
  });
});
