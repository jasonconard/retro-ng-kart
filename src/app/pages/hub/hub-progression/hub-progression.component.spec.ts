import { ComponentFixture, TestBed } from "@angular/core/testing";
import { AudioService } from "../../../engine/services/audio.service";
import {
  CARNET_PLACES,
  CARNET_RARE_SPECIES,
  CARNET_REGIONS,
} from "../../../engine/hub/carnet/carnet-catalog";
import { CarnetService } from "../../../engine/hub/carnet/carnet.service";
import { zoneSpecies } from "../../../engine/hub/carnet/species-zones";
import { BOSSES } from "../../../engine/hub/boss/boss-catalog";
import { PreludeService } from "../../../engine/hub/prelude/prelude.service";
import { zoneChallenges } from "../../../engine/hub/progression/zone-progress";
import { SettingsService } from "../../../shared/services/settings.service";
import { HubProgressionComponent } from "./hub-progression.component";
import { signal } from "@angular/core";

const SILENT = {
  setVolumes: () => undefined,
  playSound: () => undefined,
  stopSound: () => undefined,
  synth: () => undefined,
  playFile: () => undefined,
};

const key = (name: string) =>
  new KeyboardEvent("keydown", { key: name, cancelable: true });

describe("HubProgressionComponent", () => {
  let fixture: ComponentFixture<HubProgressionComponent>;
  let view: HubProgressionComponent;
  let element: HTMLElement;
  let carnet: CarnetService;
  const prelude = signal(false);

  beforeEach(async () => {
    localStorage.clear();
    prelude.set(false);
    TestBed.configureTestingModule({
      providers: [
        { provide: AudioService, useValue: SILENT },
        { provide: PreludeService, useValue: { active: prelude } },
      ],
    });
    TestBed.inject(SettingsService).update({ language: "fr" });
    carnet = TestBed.inject(CarnetService);
    carnet.zone.set(null);
    carnet.openId.set(null);
    const temple = CARNET_PLACES.find((p) => p.id === "temple-sakura")!;
    carnet.observe(temple.points[0].x, temple.points[0].y, {
      clock: "09:00",
      weather: "Beau temps",
    });
    carnet.clearToasts();
    await create();
  });

  async function create() {
    fixture = TestBed.createComponent(HubProgressionComponent);
    view = fixture.componentInstance;
    element = fixture.nativeElement;
    await fixture.whenStable();
  }
  const card = (id: string) =>
    element.querySelector<HTMLButtonElement>(`[data-card="${id}"]`)!;

  it("shows a card per zone, the kart's first, and how much is done", () => {
    const cards = element.querySelectorAll(".card");
    expect(cards.length).toBe(15);
    expect(cards[0].textContent).toContain("Tu es ici");
    expect(card("sakura").textContent).toMatch(/[1-9]\d* %/);
    expect(card("sakura").querySelector(".fresh")).not.toBeNull();
    expect(card("prelude").textContent).toContain("100 %");
    expect(element.querySelector("h2")!.textContent).toContain("L'île n°1");
  });

  it("opens a zone: challenges, places and animals, the unknown ones as hints", async () => {
    card("sakura").click();
    await fixture.whenStable();
    expect(view.view()).toBe("zone");
    expect(element.querySelectorAll(".challenge").length).toBe(
      zoneChallenges("sakura").length
    );
    expect(element.querySelectorAll(".animal").length).toBe(
      zoneSpecies("sakura").length
    );
    expect(card("temple-sakura").textContent).toContain("Temple sakura");
    expect(card("dojo").textContent).toContain("???");
    expect(card("dojo").textContent).toContain("On s'incline avant de foncer");
    // (nothing behind a place not found)
    card("dojo").click();
    expect(view.view()).toBe("zone");
    card("temple-sakura").click();
    await fixture.whenStable();
    expect(view.view()).toBe("page");
    expect(carnet.places()["temple-sakura"].fresh).toBeFalsy();
  });

  it("goes back a screen at a time with Escape", async () => {
    let closed = 0;
    view.closed.subscribe(() => closed++);
    view.openZone("sakura");
    view.openEntry(view.places().find((e) => e.id === "temple-sakura")!);
    expect(view.view()).toBe("page");
    view.onKey(key("Escape"));
    expect(view.view()).toBe("zone");
    view.openChallenge(view.list()[0]);
    expect(view.view()).toBe("sheet");
    view.onKey(key("Escape"));
    expect(view.view()).toBe("zone");
    view.onKey(key("Escape"));
    expect(view.view()).toBe("zones");
    expect(closed).toBe(0);
    view.onKey(key("Escape"));
    expect(closed).toBe(1);
  });

  it("opens a challenge's panel: three medals, the record, the follow key", async () => {
    view.openZone("nord");
    const challenge = view.list().find((c) => c.start)!;
    await fixture.whenStable();
    card(challenge.id).click();
    await fixture.whenStable();
    const sheet = element.querySelector("app-progression-sheet")!;
    expect(sheet.querySelectorAll(".medal").length).toBe(3);
    expect(sheet.textContent).toContain("Pas encore tenté");
    view.onKey(key("c"));
    expect(view.challenges.tracked()?.id).toBe(challenge.id);
    sheet.querySelector<HTMLElement>(".close")!.click();
    await fixture.whenStable();
    expect(element.querySelector("app-progression-sheet")).toBeNull();
  });

  it("keeps the sleeping boss's name, tells what wakes it", async () => {
    view.openZone("nord");
    await fixture.whenStable();
    const boss = element.querySelector(".boss")!;
    expect(boss.className).toContain("asleep");
    expect(boss.querySelector("h3")!.textContent).toBe("???");
    expect(boss.textContent).toContain("0/3");
    expect(boss.querySelector(".go")).toBeNull();
    // (a zone without a boss: no banner)
    const calm = CARNET_REGIONS.find(
      ({ id }) => !BOSSES.some((one) => one.zone === id)
    );
    if (calm) {
      view.openZone(calm.id);
      await fixture.whenStable();
      expect(element.querySelector(".boss")).toBeNull();
    }
  });

  it("tells a rare animal's poem once its stele is read", async () => {
    const rare = CARNET_RARE_SPECIES[0];
    view.openZone(rare.hintRegion!);
    await fixture.whenStable();
    card(rare.id).click();
    await fixture.whenStable();
    const sheet = () => element.querySelector("app-progression-sheet")!;
    expect(sheet().querySelector("h2")!.textContent).toBe("???");
    expect(sheet().querySelector(".poem")).toBeNull();
    view.closeSheet();
    carnet.readHint(rare.id);
    view.openEntry(view.fauna().find((e) => e.id === rare.id)!);
    await fixture.whenStable();
    expect(sheet().querySelector(".poem")!.textContent).toContain(rare.hint!);
  });

  it("asks for the map on the zone's place, and goes round the zones", () => {
    const shown: string[] = [];
    view.showOnMap.subscribe((target) => shown.push(target.name));
    view.openZone("nord");
    view.onKey(key("f"));
    expect(shown.length).toBe(1);
    const ids = view.cards().map((c) => c.id);
    view.stepZone(1);
    expect(view.zone()).toBe(ids[(ids.indexOf("nord") + 1) % ids.length]);
    view.stepZone(-1);
    expect(view.zone()).toBe("nord");
  });

  it("keeps the other zones shut during the prelude", async () => {
    prelude.set(true);
    await create();
    const cards = [...element.querySelectorAll<HTMLButtonElement>(".card")];
    expect(cards[0].dataset["card"]).toBe("prelude");
    expect(cards.filter((c) => !c.disabled).length).toBe(1);
    view.openZone("nord");
    expect(view.zone()).toBeNull();
    view.openZone("prelude");
    await fixture.whenStable();
    expect(element.querySelectorAll(".challenge").length).toBe(
      zoneChallenges("prelude").length
    );
  });
});
