import { ComponentFixture, TestBed } from "@angular/core/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ARCHIPEL_STORAGE_KEY,
  newPlot,
  writeArchipel,
} from "../../../engine/hub/archipel/archipel-save";
import { ArchipelService } from "../../../engine/hub/archipel/archipel.service";
import { HomeCamera } from "../../../engine/hub/archipel/home-camera";
import { PLOTS } from "../../../engine/hub/archipel/plot";
import { purse } from "../../../engine/hub/archipel/testing/purse";
import { ring } from "../../../engine/hub/archipel/testing/tracks";
import { ChallengeService } from "../../../engine/hub/challenges/challenge.service";
import { HubService } from "../../../engine/hub/hub.service";
import { recordRace } from "../../../engine/hub/race/race-rewards";
import { AudioService } from "../../../engine/services/audio.service";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { ArchipelHomeComponent } from "./archipel-home.component";

/** L'accueil sur une première île bouclée, sans three.js, dans une image de 1920 × 1080 */
async function open(coins: number) {
  localStorage.setItem(
    ARCHIPEL_STORAGE_KEY,
    writeArchipel([{ ...newPlot("Île aux Copains"), pieces: ring() }])
  );
  recordRace(PLOTS[0].id, 90_000, 24_000);
  const wallet = purse(coins);
  const hub = {
    archipel: {
      homeView: new HomeCamera(),
      select: vi.fn(),
      setTrack: vi.fn(),
      prepareRace: vi.fn(() => true),
      courseOf: vi.fn(() => ({})),
      ends: vi.fn(),
      hold: vi.fn(),
      choose: vi.fn(),
      holdShape: vi.fn(),
      chooseShape: vi.fn(),
      brushAt: vi.fn(),
      showLevels: vi.fn(),
      holdDecor: vi.fn(),
      chooseDecor: vi.fn(),
    },
    onArchipel: null,
    openPlots: vi.fn(async () => true),
    stopBuilding: vi.fn(),
    ownPlots: vi.fn(),
    risePlot: vi.fn(),
    setPlotLand: vi.fn(),
    setPlotDecor: vi.fn(),
    playCoins: vi.fn(),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: HubService, useValue: hub },
      { provide: ChallengeService, useValue: wallet },
      {
        provide: AudioService,
        useValue: { setSound: () => undefined, setVolumes: () => undefined },
      },
      {
        provide: MenuSfxService,
        useValue: { play: () => undefined, setOverlay: () => undefined },
      },
    ],
  });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const box = (x: number, y: number, width: number, height: number) =>
        new DOMRect(x, y, width, height);
      return this.classList.contains("bar")
        ? box(0, 0, 1920, 96)
        : this.classList.contains("side")
          ? box(1508, 128, 380, 600)
          : box(0, 0, 1920, 1080);
    }
  );
  const service = TestBed.inject(ArchipelService);
  await service.openHome();
  const fixture = TestBed.createComponent(ArchipelHomeComponent);
  document.body.append(fixture.nativeElement as HTMLElement);
  await fixture.whenStable();
  return { hub, wallet, service, fixture };
}

const all = (fixture: ComponentFixture<unknown>, selector: string) => [
  ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
    selector
  ),
];

describe("l'accueil de l'archipel", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("montre ses îles, la prochaine à acheter, les autres sous cadenas", async () => {
    const { fixture } = await open(500);
    const tags = all(fixture, ".tag");
    expect(tags.map(({ classList }) => classList[1])).toEqual([
      "own",
      "next",
      "locked",
      "locked",
      "locked",
    ]);
    expect(tags[0].textContent).toContain("Île aux Copains");
    expect(tags[0].textContent).toContain("0:24");
    // (chacune à sa place : entre la barre et la colonne)
    for (const { style } of tags) {
      expect(Number.parseFloat(style.left)).toBeGreaterThan(0);
      expect(Number.parseFloat(style.left)).toBeLessThan(1508);
      expect(Number.parseFloat(style.top)).toBeGreaterThan(96);
      expect(Number.parseFloat(style.top)).toBeLessThan(1080);
    }
  });

  it("sans assez de pièces : ce qu'il manque, pas de bouton", async () => {
    const { fixture } = await open(500);
    expect(all(fixture, ".chosen .gold")).toHaveLength(0);
    expect(all(fixture, ".missing")[0].textContent).toMatch(/2.500/);
  });

  it("achète en deux temps, l'île neuve prête à construire", async () => {
    const { fixture, hub, wallet, service } = await open(3100);
    const home = fixture.componentInstance;
    all(fixture, ".chosen .gold")[0].click();
    await fixture.whenStable();
    expect([wallet.coins(), service.count()]).toEqual([3100, 1]);
    // (Échap : on n'achète pas, on reste)
    const closed = vi.fn();
    home.closed.subscribe(closed);
    home.onKey(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(home.asking()).toBe(false);
    expect(closed).not.toHaveBeenCalled();

    all(fixture, ".chosen .gold")[0].click();
    await fixture.whenStable();
    all(fixture, ".chosen .gold")[0].click();
    await fixture.whenStable();
    expect([wallet.coins(), service.count()]).toEqual([100, 2]);
    expect(hub.risePlot).toHaveBeenCalledWith(1);
    expect(hub.playCoins).toHaveBeenCalledTimes(1);
    expect(all(fixture, ".isle")).toHaveLength(2);
    const built = vi.fn();
    home.built.subscribe(built);
    all(fixture, ".chosen .gold")[0].click();
    expect(built).toHaveBeenCalledWith(1);
  });

  it("au clavier : d'une île à l'autre, d'un bouton à l'autre", async () => {
    const { fixture } = await open(0);
    const home = fixture.componentInstance;
    const press = (key: string) =>
      home.onKey(new KeyboardEvent("keydown", { key }));
    expect(home.picked()).toBe(1);
    press("ArrowLeft");
    expect(home.picked()).toBe(0);
    press("ArrowLeft");
    expect(home.picked()).toBe(PLOTS.length - 1);
    press("ArrowRight");
    await fixture.whenStable();
    const stops = all(fixture, ".side button");
    stops[0].focus();
    press("ArrowDown");
    expect(document.activeElement).toBe(stops[1]);
    press("ArrowUp");
    press("ArrowUp");
    expect(document.activeElement).toBe(stops[0]);
    const closed = vi.fn();
    home.closed.subscribe(closed);
    press("Escape");
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it("dit pourquoi une île plus loin ne s'achète pas encore", async () => {
    const { fixture, service } = await open(90_000);
    all(fixture, ".tag")[3].click();
    await fixture.whenStable();
    expect(all(fixture, ".chosen .gold")).toHaveLength(0);
    expect(all(fixture, ".chosen p")[0].textContent).toContain("3");
    expect(service.count()).toBe(1);
  });

  it("chez un ami : ses îles seulement, y aller ou y proposer une course", async () => {
    const { fixture, service } = await open(500);
    const theirs = ["Volcan", "Plage"].map((name) => ({
      ...newPlot(name),
      pieces: ring(),
    }));
    service.visit("Max", theirs);
    await service.openHome();
    await fixture.whenStable();
    expect(all(fixture, "h2")[0].textContent).toContain("Max");
    expect(all(fixture, ".tag")).toHaveLength(2);
    expect(all(fixture, ".tag.own")).toHaveLength(2);
    // (ni ses pièces, ni son record à soi, ni construire)
    expect(all(fixture, ".coins, .price")).toHaveLength(0);
    expect(all(fixture, ".tag")[0].textContent).not.toContain("0:24");
    expect(all(fixture, ".isle .square")).toHaveLength(2);
    const home = fixture.componentInstance;
    const [travelled, proposed] = [vi.fn(), vi.fn()];
    home.travelled.subscribe(travelled);
    home.proposed.subscribe(proposed);
    home.pick(1);
    await fixture.whenStable();
    all(fixture, ".chosen .gold")[0].click();
    all(fixture, ".chosen .dark")[0].click();
    expect(travelled).toHaveBeenCalledWith(1);
    expect(proposed).toHaveBeenCalledWith(1);
    // (l'ami n'en a plus qu'une : on montre celle qui reste)
    service.visit("Max", theirs.slice(0, 1));
    await fixture.whenStable();
    expect(all(fixture, ".chosen h3")[0].textContent).toBe("Volcan");
  });
});
