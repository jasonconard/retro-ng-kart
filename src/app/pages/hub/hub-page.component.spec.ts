import { CHALLENGES } from "../../engine/hub/challenges/challenge-catalog";
import { ChallengeService } from "../../engine/hub/challenges/challenge.service";
import { TestBed, ComponentFixture } from "@angular/core/testing";
import { signal } from "@angular/core";
import { Router, provideRouter } from "@angular/router";
import { HubPageComponent, TOUCH_ROW } from "./hub-page.component";
import { HubService } from "../../engine/hub/hub.service";
import type { SkyHud } from "../../engine/hub/progression/kart-sky";
import type { ObsidianHud } from "../../engine/hub/progression/obsidian";
import type { ShrinkHud } from "../../engine/hub/progression/kart-shrink";
import type { DiveHud } from "../../engine/hub/deep/dive-gauge";
import { FOCUS_ZOOM, HubMapService } from "./hub-map/hub-map.service";
import { Driver } from "../../engine/models/driver";
import { DriverService } from "../../engine/services/driver.service";
import { MenuStateService } from "../../menu/menu-state.service";
import { SettingsService } from "../../shared/services/settings.service";
import { DriverStats } from "../../engine/models/driverStats";
import { landing } from "../../engine/hub/archipel/ferry";
import { MultiService } from "../../engine/multi/multi.service";
import { AudioService } from "../../engine/services/audio.service";
import { CircuitService } from "../../engine/services/circuit.service";
import { Difficulty, GameMode, Rules } from "../../engine/models/rules";
import { BossService } from "../../engine/hub/boss/boss.service";
import { HubRaceHud } from "../../engine/hub/race/hub-race";
import { CUP_SETTINGS } from "../../engine/hub/cup/custom-cup";
import { RaceResult } from "../../engine/models/raceResult";
import { CUP_HOSTS, CUP_ORGANISER } from "../../engine/hub/cup/cup-hosts";
import type { CustomCupService } from "../../engine/hub/cup/custom-cup.service";
import { IslandSite } from "../../engine/hub/island";
import { HubTalkShown } from "../../engine/hub/hub-talk";
import { VehicleShopService } from "../../menu/vehicle-shop.service";
import { GARAGE_KEEPER } from "../../engine/hub/village/village-folk";
import { FIELD_GARAGES } from "../../engine/hub/village/zone-folk";
import { SHOP_KEEPERS } from "../../engine/hub/village/zone-merchants";
import { of } from "rxjs";
import { ControlsKey } from "../../engine/enums/controls";
import { ControlsService } from "../../engine/services/controls.service";
import { GamepadService, PAD } from "../../engine/services/gamepad.service";
import {
  HUB_VIEW_LABELS,
  HubView,
  nextHubView,
} from "../../engine/hub/hub-camera";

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
  setSound: () => undefined,
  setVolumes: () => undefined,
  playSound: () => undefined,
  stopSound: () => undefined,
  synth: () => undefined,
  playFile: () => undefined,
  suspend: () => Promise.resolve(),
  resume: () => Promise.resolve(true),
};

/** The app sent behind (as a phone or another tab does), or shown again */
function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", {
    value: state,
    configurable: true,
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

/** The hub without three.js: what the page reads and calls */
class FakeHub {
  loading = signal(false);
  loadProgress = signal({ value: 0, step: "" });
  rendererNotice = signal<string | null>(null);
  error = signal<string | null>(null);
  windArrow = signal(0);
  veil = signal(0);
  inDeep = signal(false);
  /** L'île construite où est le kart (son rang) ; -1 : aucune */
  plot = -1;
  plotHere = () => this.plot;
  ownPlots = vi.fn();
  podiumMusic = vi.fn();
  openPlots = vi.fn(async () => true);
  stopBuilding = vi.fn();
  distanceToSite = (): number | null => null;
  setPlotLand = () => undefined;
  setPlotDecor = () => undefined;
  dock = (): string | null => null;
  deepVeil = signal(false);
  deepRound = signal(null);
  raceComing = signal(false);
  shrinkHud = signal<ShrinkHud | null>(null);
  lockHud = signal<boolean | null>(null);
  focusHud = signal<string | null>(null);
  diveHud = signal<DiveHud | null>(null);
  obsidianHud = signal<ObsidianHud | null>(null);
  skyHud = signal<SkyHud | null>(null);
  aloft = { round: signal(null) };
  skyGarden = { round: signal(null) };
  tiny = { round: signal(null) };
  sanctuary = { round: signal(null) };
  deepSpot = () => null;
  /** A talking character's bubble (HubService.talk): none by default */
  coasterNear = signal(false);
  coasterHud = signal(null);
  tourNear = signal(null);
  tourHud = signal(null);
  boardTour = vi.fn();
  coasterDone = signal<{ rings: number } | null>(null);
  talk = signal<HubTalkShown | null>(null);
  cupHost = signal<string | null>(null);
  talkSlot: HTMLElement | null = null;
  // (an arena's game on the island: its marks' layer, placed by the hub)
  endArenaRound = vi.fn();
  watchArenaKart = vi.fn();
  arenaView = { layer: null as HTMLElement | null, markers: signal([]) };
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
  resolutionChanged = vi.fn();
  cycleWeather = vi.fn();
  /** The island's views (HubService.cycleView: kept in the settings) */
  view = signal<HubView>("chase");
  cycleView = vi.fn(() => {
    this.view.set(nextHubView(this.view()));
    return HUB_VIEW_LABELS[this.view()];
  });
  setDriver = vi.fn<(driver: Driver) => Promise<void>>(() => Promise.resolve());
  position = vi.fn(() => ({ x: 10, y: 20, rotation: 90 }));
  height = vi.fn(() => 50);
  islandInfo = () => null;
  setPermits = () => undefined;
  setChallengeStarts = () => undefined;
  objectKey = () => ({ fire: false, back: false, aim: null });
  spinPlayer = () => undefined;
  islandAsset = (name: string) => name;
  setLook = vi.fn();
  /** The bosses (HubService.setBosses, setGadget, bossEntered, startBoss) */
  setBosses = vi.fn();
  /** The prelude (HubService.setPrelude, playPanorama: prelude.service.ts) */
  setPrelude = vi.fn();
  playPanorama = vi.fn(() => Promise.resolve());
  setGadget = vi.fn();
  bossEntered = signal<string | null>(null);
  startBoss = vi.fn(() => Promise.resolve(true));
  kart = () => null;
  /** A race run on the island itself (HubService.startRace): none by default */
  raceHud = signal<HubRaceHud | null>(null);
  powerKept = signal(0);
  bossIntro = signal(false);
  bossHeartsSlot: HTMLElement | null = null;
  bossHeartsFloor: HTMLElement | null = null;
  playCoins = vi.fn();
  raceResult = signal<RaceResult | null>(null);
  raceThreats = signal([]);
  raceSlipstream = signal(0);
  raceSlipstreamBoost = signal(0);
  racing = () => this.raceHud() !== null;
  raceCourse = vi.fn<(id: string) => object | null>(() => null);
  startRace = vi.fn<(id: string, rules: Rules) => Promise<boolean>>(() => {
    this.raceHud.set(raceHud());
    return Promise.resolve(true);
  });
  retryRace = vi.fn(() => Promise.resolve(true));
  /** Une coupe : la course suivante, son plan de caméra */
  nextRace = vi.fn<(id: string, rules: Rules) => Promise<boolean>>(() => {
    this.raceResult.set(null);
    this.raceHud.set(raceHud());
    return Promise.resolve(true);
  });
  raceIntro = signal(false);
  raceLoan = signal<readonly string[]>([]);
  skipRaceIntro = vi.fn();
  /** An arena laid on the island (HubService.arenaCourse): its games played there */
  arenaCourse = vi.fn<(id: string) => object | null>(() => ({}));
  startBattle = vi.fn<(id: string, rules: Rules) => Promise<boolean>>(() => {
    this.raceHud.set({
      ...raceHud(),
      id: "crater-arena",
      name: "Cratère",
      battle: {
        hearts: 3,
        timeLeft: 180,
        left: 8,
        standings: [
          { name: "LOKI", isPlayer: false, hearts: 3, out: false },
          { name: "TOONEY", isPlayer: true, hearts: 3, out: false },
        ],
      },
    });
    return Promise.resolve(true);
  });
  /** A race run together (an online party): none */
  onlineRacing = () => false;
  raceSolo = vi.fn();
  pickAis = vi.fn(() => []);
  endRace = vi.fn(() => {
    this.raceHud.set(null);
    this.raceResult.set(null);
  });
}

/** The HUD of a race on the island, at its countdown */
function raceHud(): HubRaceHud {
  return {
    id: "soup-forest",
    name: "Forêt Potage",
    lap: 1,
    laps: 3,
    position: 8,
    count: 8,
    standings: [
      { name: "LOKI", isPlayer: false },
      { name: "TOONEY", isPlayer: true },
    ],
    countdown: 3,
    time: 0,
    lapTimes: [],
    notice: null,
    finished: false,
    items: true,
    power: null,
    powerUses: 0,
    powerRolling: false,
    poisoned: false,
    waiting: false,
    start: null,
  };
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
    TestBed.inject(SettingsService).update({
      showMinimap: false,
      language: "fr",
    });
    fixture = TestBed.createComponent(HubPageComponent);
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => fixture.destroy());

  const menu = () => element.querySelector("app-hub-pause, app-race-pause");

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

  it("en pause au grand fond : sa zone, pas l'île", async () => {
    const page = fixture.componentInstance;
    expect(page.pauseWhere().name).toBe("Île n°1");
    hub.inDeep.set(true);
    hub.hud.update((hud) => ({ ...hud, biome: "Coquilleville" }));
    expect(page.pauseWhere().name).toBe("Coquilleville");
    expect(page.pauseWhere().eyebrow).toContain("Le grand fond");
  });

  it("au bout du ponton : la navette passe d'une île à l'autre", async () => {
    const page = fixture.componentInstance;
    const teleport = vi.fn(async (x: number, y: number) => ({ x, y }));
    Object.assign(hub, { teleport, dock: () => "home" });
    // (ouverte à une partie neuve aussi)
    expect(page.prelude.active()).toBe(true);
    hub.hud.update((hud) => ({ ...hud }));
    await fixture.whenStable();
    expect(element.querySelector(".site b")?.textContent).toContain(
      page.archipel.name()
    );
    await page.board();
    const there = landing("archipel-1");
    expect(teleport).toHaveBeenLastCalledWith(there.x, there.y, there.rotation);
    // (« Rentrer » ramène au pied du ponton d'où l'on est parti)
    await page.leaveArchipel();
    const home = landing("home");
    expect(teleport).toHaveBeenLastCalledWith(home.x, home.y, home.rotation);
    // (une course en cours : pas de navette)
    hub.raceHud.set(raceHud());
    expect(page.dock()).toBeNull();
  });

  it("sur l'île construite : son nom, et sa carte pour construire ou courir", async () => {
    const page = fixture.componentInstance;
    expect(page.onArchipel()).toBe(false);
    hub.plot = 0;
    hub.hud.update((hud) => ({ ...hud }));
    await fixture.whenStable();
    expect(page.spot().name).toBe(page.archipel.name());
    expect(page.place()).toContain(page.archipel.name());
    expect(page.pauseWhere().name).toBe(page.archipel.name());
    const card = element.querySelector(".site.plot");
    expect(card?.textContent).toContain(page.archipel.name());
    // (sans boucle fermée : construire ou rentrer, pas courir)
    expect(card?.querySelectorAll("button")).toHaveLength(2);
    hub.raceHud.set(raceHud());
    await fixture.whenStable();
    expect(element.querySelector(".site.plot")).toBeNull();
  });

  it("ouvre la boutique du garage près de chaque garagiste, pas des autres habitants", () => {
    const page = fixture.componentInstance;
    const near = (id: string) => {
      hub.talk.set({
        npc: { id, name: id, x: 0, y: 0, head: 7, view: [0, 0], lines: ["…"] },
        line: "…",
        lineEn: "…",
        on: true,
      });
      return page.atGarage();
    };
    for (const id of [GARAGE_KEEPER, ...FIELD_GARAGES]) {
      expect(near(id), id).toBe(true);
    }
    // (les marchands des zones aussi, chacun sur ses spécialités)
    const shop = TestBed.inject(VehicleShopService);
    for (const [id, zone] of SHOP_KEEPERS) {
      expect(near(id), id).toBe(true);
      page.openShop();
      expect(shop.open(), id).toBe(true);
      expect(shop.zone(), id).toBe(zone);
      page.resume();
      shop.open.set(false);
    }
    expect(near("indice-desert")).toBe(false);
    hub.talk.set(null);
  });

  it("shows a talking character's bubble, none in the pause nor a race", async () => {
    hub.talk.set({
      npc: {
        id: "brumaire",
        name: "Vieux Brumaire",
        x: 0,
        y: 0,
        head: 21.6,
        view: [0, 0],
        lines: ["Je crois que ça va être brumeux cette nuit…"],
      },
      line: "Je crois que ça va être brumeux cette nuit…",
      lineEn: "Je crois que ça va être brumeux cette nuit…",
      on: true,
    });
    await fixture.whenStable();
    const bubble = () => element.querySelector("app-hub-talk .bubble");
    expect(bubble()?.classList.contains("on")).toBe(true);
    expect(bubble()?.textContent).toContain("Vieux Brumaire");
    expect(bubble()?.textContent).toContain("brumeux cette nuit");
    // (its slot given to the hub, which moves it)
    expect(hub.talkSlot).toBe(element.querySelector("app-hub-talk .slot"));
    escape();
    await fixture.whenStable();
    expect(bubble()).toBeNull();
    expect(hub.talkSlot).toBeNull();
    escape();
    await fixture.whenStable();
    expect(bubble()).not.toBeNull();
    hub.raceHud.set(raceHud());
    await fixture.whenStable();
    expect(bubble()).toBeNull();
  });

  it("un boss tout près : son invite, et rien ne part sans « Combattre »", async () => {
    hub.bossEntered.set("colosse");
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    expect(hub.startBoss).not.toHaveBeenCalled();
    page.querySelector<HTMLButtonElement>("app-boss-invite .go")?.click();
    expect(hub.startBoss).toHaveBeenCalledTimes(1);
    hub.bossEntered.set(null);
    await fixture.whenStable();
    expect(page.querySelector("app-boss-invite")).toBeNull();
  });

  it("un pouvoir gagné : le jeu attend sous sa carte, puis repart", async () => {
    const bosses = TestBed.inject(BossService);
    const paused = vi.spyOn(hub, "setPaused");
    const page = fixture.nativeElement as HTMLElement;
    bosses.freshPowers.set(["vol"]);
    await fixture.whenStable();
    expect(page.querySelector("app-power-card .name")?.textContent).toBe("Vol");
    expect(paused).toHaveBeenLastCalledWith(true, true);
    fixture.componentInstance.powerSeen();
    await fixture.whenStable();
    expect(page.querySelector("app-power-card")).toBeNull();
    expect(paused).toHaveBeenLastCalledWith(false, true);
  });

  it("a boss beaten, left before the victory shows: its ability is won", async () => {
    const bosses = TestBed.inject(BossService);
    const defeated = vi.spyOn(bosses, "defeated");
    const boss = {
      id: "dragon-azur",
      name: "Dragon azur",
      place: "Sanctuaire des nuées",
      hp: 0,
      maxHp: 30,
      phase: 3,
      phases: 4,
      notches: [0.75, 0.5, 0.25],
      weak: false,
      bubble: null,
      jump: false,
      playerHp: 2,
      playerMaxHp: 5,
      outcome: null,
      won: true,
      hits: 0,
      time: 90_000,
      radar: {
        player: { x: 0, y: 0, direction: 0 },
        serpent: null,
        warning: null,
        others: [],
      },
    } as unknown as NonNullable<HubRaceHud["boss"]>;
    hub.raceHud.set({ ...raceHud(), countdown: null, boss });
    await fixture.whenStable();
    // (then its outcome: the reward given once)
    hub.raceHud.set({
      ...raceHud(),
      countdown: null,
      boss: { ...boss, outcome: "won" },
    });
    await fixture.whenStable();
    hub.raceHud.set(null);
    await fixture.whenStable();
    expect(defeated).toHaveBeenCalledExactlyOnceWith("dragon-azur", 90_000);
    expect(bosses.beaten()).toContain("dragon-azur");
  });

  it("opens when the app goes to the background, stays open when back", async () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    setVisibility("hidden");
    await fixture.whenStable();
    expect(menu()).not.toBeNull();
    expect(hub.setPaused).toHaveBeenLastCalledWith(true, true);
    // (5 s in the background)
    now.mockReturnValue(1_005_000);
    setVisibility("visible");
    await fixture.whenStable();
    expect(menu()).not.toBeNull();
    expect(fixture.componentInstance.pauseOpen()).toBe(true);
    now.mockRestore();
  });

  it("hidden for an instant only (a reload's flicker, a click elsewhere): the pause closed again", async () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    setVisibility("hidden");
    await fixture.whenStable();
    expect(fixture.componentInstance.pauseOpen()).toBe(true);
    now.mockReturnValue(1_000_200);
    setVisibility("visible");
    await fixture.whenStable();
    expect(fixture.componentInstance.pauseOpen()).toBe(false);
    expect(menu()).toBeNull();
    now.mockRestore();
  });

  it("leaves the notebook open over the pause when hidden", async () => {
    const page = fixture.componentInstance;
    page.openPause(true, "progression");
    await fixture.whenStable();
    hub.setPaused.mockClear();
    setVisibility("hidden");
    setVisibility("visible");
    await fixture.whenStable();
    expect(page.pauseTab()).toBe("progression");
    expect(element.querySelector("app-hub-progression")).not.toBeNull();
    expect(page.pauseOpen()).toBe(true);
    expect(hub.setPaused).not.toHaveBeenCalled();
  });

  it("shows a notebook's place in the pause's Carte tab, zoomed in", async () => {
    const page = fixture.componentInstance;
    page.openPause(true, "progression");
    await fixture.whenStable();
    fixture.debugElement
      .query((el) => el.name === "app-hub-pause")
      .componentInstance.showOnMap({ x: 5000, y: 4000, name: "Phare" });
    await fixture.whenStable();
    expect(TestBed.inject(HubMapService).focus()).toEqual({
      x: 5000,
      y: 4000,
      zoom: FOCUS_ZOOM,
      label: "Phare",
    });
    expect(page.pauseTab()).toBe("map");
    expect(element.querySelector("app-hub-pause app-hub-map")).not.toBeNull();
    expect(element.querySelector("app-hub-progression")).toBeNull();
    escape();
    await fixture.whenStable();
    expect(page.pauseOpen()).toBe(false);
  });

  it("opens the pause on its Carte tab when asked from anywhere (openMapAt)", async () => {
    const page = fixture.componentInstance;
    TestBed.inject(HubMapService).openMapAt(100, 200);
    await fixture.whenStable();
    expect(page.pauseOpen()).toBe(true);
    expect(page.pauseTab()).toBe("map");
    expect(element.querySelector("app-hub-pause app-hub-map")).not.toBeNull();
    expect(hub.setPaused).toHaveBeenLastCalledWith(true, true);
  });

  it("propose tous les jeux d'arène à un joueur seul, Destruction compris", async () => {
    const site = { id: "crater-arena", kind: "arena", name: "Cratère" };
    fixture.componentInstance.openArena(site as IslandSite);
    await fixture.whenStable();
    const names = [...element.querySelectorAll(".game-name")].map((name) =>
      name.textContent?.trim()
    );
    expect(names).toHaveLength(8);
    expect(names).toContain("Destruction");
  });

  it("opens with the Pause button, resumes with Reprendre", async () => {
    element.querySelector<HTMLElement>(".hud .back").click();
    await fixture.whenStable();
    expect(menu()).not.toBeNull();
    element.querySelector<HTMLElement>("app-hub-pause .resume").click();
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

  it("applies retro pixels changed in the pause when the game resumes", async () => {
    const page = fixture.componentInstance;
    page.openPause();
    TestBed.inject(SettingsService).update({ retroPixels: true });
    page.resume();
    expect(hub.resolutionChanged).toHaveBeenCalledTimes(1);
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

  it("rebuilds the island after another renderer", async () => {
    const page = fixture.componentInstance;
    page.openPause();
    hub.start.mockClear();
    TestBed.inject(SettingsService).update({ renderer: "webgpu" });
    page.resume();
    expect(hub.start).toHaveBeenCalledTimes(1);
    expect(hub.start.mock.calls[0][2]).toEqual({ x: 10, y: 20, rotation: 90 });
  });

  it("goes back to the title once confirmed", async () => {
    const navigate = vi
      .spyOn(TestBed.inject(Router), "navigate")
      .mockResolvedValue(true);
    fixture.componentInstance.openPause(true, "options");
    await fixture.whenStable();
    element.querySelector<HTMLElement>("app-options-panel .row.quit").click();
    await fixture.whenStable();
    expect(navigate).not.toHaveBeenCalled();
    element.querySelector<HTMLElement>(".confirm .btn.gold").click();
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith(["/"]);
    expect(menu()).toBeNull();
  });

  it("chooses the class at a race's start: ← →, kept for the next one, Escape back", async () => {
    const state = TestBed.inject(MenuStateService);
    state.difficultyId.set("cc100");
    const page = fixture.componentInstance;
    const key = async (name: string) => {
      page.onKey(new KeyboardEvent("keydown", { key: name }));
      await fixture.whenStable();
    };
    hub.raceCourse.mockReturnValue({});
    page.enter({
      id: "tina",
      kind: "race",
      name: "Circuit Tina",
    } as IslandSite);
    await fixture.whenStable();
    const panel = () => element.querySelector("app-hub-race-choice");
    expect(panel()?.textContent).toContain("Circuit Tina");
    expect(hub.setPaused).toHaveBeenLastCalledWith(true, true);
    expect(panel()?.querySelector(".class.on")?.textContent).toContain("100cc");
    await key("ArrowRight");
    expect(state.difficultyId()).toBe("cc150");
    await key("ArrowRight");
    await key("ArrowRight");
    expect(panel()?.querySelector(".class.on")?.textContent).toContain("200cc");
    await key("Escape");
    expect(panel()).toBeNull();
    expect(hub.setPaused).toHaveBeenLastCalledWith(false);
    expect(hub.startRace).not.toHaveBeenCalled();
    page.enter({
      id: "tina",
      kind: "race",
      name: "Circuit Tina",
    } as IslandSite);
    await fixture.whenStable();
    await key("Enter");
    expect(panel()).toBeNull();
    expect(hub.startRace.mock.calls[0][1].difficulty).toBe(Difficulty.cc200);
  });

  it("starts a race from the island at the cylinder class chosen", async () => {
    const navigate = vi
      .spyOn(TestBed.inject(Router), "navigate")
      .mockResolvedValue(true);
    vi.spyOn(TestBed.inject(CircuitService), "selectCircuit").mockReturnValue(
      of(null as never)
    );
    const state = TestBed.inject(MenuStateService);
    state.difficultyId.set("cc150");
    const site = { id: "city", kind: "race", name: "Retro City" };
    fixture.componentInstance.enter(site as IslandSite);
    fixture.componentInstance.launchRace();
    expect(navigate).toHaveBeenCalledWith(["/course"]);
    // (the race page's rules: MenuStateService.raceRules)
    expect(state.circuitId()).toBe("city");
    expect(state.raceRules().difficulty).toBe(Difficulty.cc150);
  });

  describe("a circuit raced on the island itself", () => {
    const site = { id: "soup-forest", kind: "race", name: "Forêt Potage" };
    let navigate: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      navigate = vi
        .spyOn(TestBed.inject(Router), "navigate")
        .mockResolvedValue(true) as never;
      hub.raceCourse.mockImplementation((id) =>
        id === "soup-forest" ? {} : null
      );
    });

    it("races where it lies: the island's page stays, its own laps, its objects", async () => {
      const state = TestBed.inject(MenuStateService);
      state.difficultyId.set("cc150");
      fixture.componentInstance.enter(site as IslandSite);
      fixture.componentInstance.launchRace();
      await fixture.whenStable();
      expect(navigate).not.toHaveBeenCalled();
      expect(hub.startRace).toHaveBeenCalledTimes(1);
      const [id, rules] = hub.startRace.mock.calls[0];
      expect(id).toBe("soup-forest");
      expect(rules.mode).toBe(GameMode.race);
      expect(rules.difficulty).toBe(Difficulty.cc150);
      expect(rules.laps).toBe(state.raceRules().laps);
      expect(rules.opponents).toBe(7);
      expect(rules.items).toBe(true);
      // Its HUD: the lap at the top, the position big, the countdown, the standings
      expect(
        element.querySelector("app-hub-race-hud .lap").textContent
      ).toContain("Tour 1/3");
      expect(
        element.querySelector("app-hub-race-hud .rank").textContent
      ).toContain("8");
      expect(
        element.querySelector("app-hub-race-hud app-start-gauge .count")
          .textContent
      ).toContain("3");
      expect(
        element.querySelectorAll("app-hub-race-hud .standings li").length
      ).toBe(2);
    });

    it("shows the races' HUD of the object held, the poison and the slipstream", async () => {
      fixture.componentInstance.enter(site as IslandSite);
      fixture.componentInstance.launchRace();
      await fixture.whenStable();
      const slot = () => element.querySelector("app-power-slot.race-power");
      expect(slot()).not.toBeNull();
      expect(slot().classList.contains("full")).toBe(false);
      expect(element.querySelector("app-race-fx .poison")).toBeNull();
      expect(element.querySelector("app-race-fx .wind")).toBeNull();
      hub.raceHud.set({
        ...raceHud(),
        countdown: null,
        power: "shuriken",
        powerUses: 3,
        poisoned: true,
      });
      hub.raceSlipstream.set(0.5);
      hub.raceSlipstreamBoost.set(1234);
      await fixture.whenStable();
      expect(slot().classList.contains("full")).toBe(true);
      expect(slot().querySelector(".name").textContent).toContain("Shuriken");
      expect(slot().querySelector("img").src).toContain("shuriken-3.png");
      expect(element.querySelector("app-race-fx .poison")).not.toBeNull();
      expect(element.querySelector("app-race-fx .wind")).not.toBeNull();
      expect(element.querySelector("app-race-fx .wind.burst")).not.toBeNull();
      // (still drawn: the slot machine)
      hub.raceHud.set({ ...raceHud(), power: "oil", powerRolling: true });
      await fixture.whenStable();
      expect(slot().querySelector(".reel")).not.toBeNull();
      // (a race without objects: no slot; the island again: nothing left)
      hub.raceHud.set({ ...raceHud(), items: false });
      await fixture.whenStable();
      expect(slot()).toBeNull();
      hub.raceHud.set(null);
      await fixture.whenStable();
      expect(element.querySelector("app-race-fx")).toBeNull();
    });

    it("keeps the other circuits on their map apart", () => {
      vi.spyOn(TestBed.inject(CircuitService), "selectCircuit").mockReturnValue(
        of(null as never)
      );
      fixture.componentInstance.enter({
        id: "city",
        kind: "race",
        name: "Retro City",
      } as IslandSite);
      fixture.componentInstance.launchRace();
      expect(hub.startRace).not.toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith(["/course"]);
    });

    it("no entrance while a challenge runs past it", async () => {
      const challenges = TestBed.inject(ChallengeService);
      hub.hud.update((hud) => ({ ...hud, site: site as never }));
      await fixture.whenStable();
      expect(fixture.componentInstance.entrance()).not.toBeNull();
      challenges.run.set({} as never);
      expect(fixture.componentInstance.entrance()).toBeNull();
      challenges.run.set(null);
      expect(fixture.componentInstance.entrance()).not.toBeNull();
      // (son donneur à côté : son défi d'abord)
      challenges.nearby.set(CHALLENGES.find((c) => c.id === "duel-ville")!);
      expect(fixture.componentInstance.entrance()).toBeNull();
      challenges.nearby.set(null);
      expect(fixture.componentInstance.entrance()).not.toBeNull();
    });

    it("no entrance, no map and no second race while it is run", async () => {
      hub.hud.update((hud) => ({ ...hud, site: site as never }));
      await fixture.whenStable();
      expect(fixture.componentInstance.entrance()).not.toBeNull();
      fixture.componentInstance.enter();
      fixture.componentInstance.launchRace();
      await fixture.whenStable();
      expect(fixture.componentInstance.entrance()).toBeNull();
      expect(element.querySelector(".site")).toBeNull();
      fixture.componentInstance.enter(site as IslandSite);
      fixture.componentInstance.launchRace();
      expect(hub.startRace).toHaveBeenCalledTimes(1);
      fixture.componentInstance.openMapTab();
      expect(fixture.componentInstance.pauseOpen()).toBe(false);
    });

    it("« Abandonner » in the race's pause gives the race up", async () => {
      fixture.componentInstance.enter(site as IslandSite);
      fixture.componentInstance.launchRace();
      await fixture.whenStable();
      escape();
      await fixture.whenStable();
      const leave = element.querySelector<HTMLButtonElement>(
        "app-race-pause .action.red"
      );
      expect(leave).not.toBeNull();
      leave.click();
      await fixture.whenStable();
      expect(hub.endRace).toHaveBeenCalledTimes(1);
      expect(fixture.componentInstance.pauseOpen()).toBe(false);
      expect(hub.setPaused).toHaveBeenLastCalledWith(false);
      expect(element.querySelector("app-hub-race-hud")).toBeNull();
      // (the island driven freely: its own pause, with its tabs)
      escape();
      await fixture.whenStable();
      expect(element.querySelector("app-race-pause")).toBeNull();
      expect(element.querySelector("app-hub-pause")).not.toBeNull();
    });

    it("shows the scores at the end: back to the island, or the race again", async () => {
      fixture.componentInstance.enter(site as IslandSite);
      fixture.componentInstance.launchRace();
      await fixture.whenStable();
      let now = 1000;
      const clock = vi.spyOn(performance, "now").mockImplementation(() => now);
      hub.raceResult.set({
        mode: GameMode.race,
        position: 2,
        raceTime: 120_000,
        lapTimes: [40_000, 41_000, 39_000],
        standings: [
          {
            position: 1,
            name: "LOKI",
            driverId: "loki",
            isPlayer: false,
            time: 118_000,
          },
          {
            position: 2,
            name: "TOONEY",
            driverId: "tooney",
            isPlayer: true,
            time: 120_000,
          },
        ],
        points: 0,
        itemNb: 0,
      });
      await fixture.whenStable();
      // (no map over the scores' title)
      expect(element.querySelector("app-hub-minimap")).toBeNull();
      const buttons = [
        ...element.querySelectorAll<HTMLButtonElement>("app-scores button"),
      ];
      // (no « Quitter »: « Rejouer » at the left, « Continuer » at the right)
      expect(buttons.map((button) => button.textContent.trim())).toEqual([
        "Rejouer",
        "Continuer",
      ]);
      // (during the appearance: a skip only; then the race again)
      buttons[0].click();
      expect(hub.retryRace).not.toHaveBeenCalled();
      now += 400;
      buttons[0].click();
      await fixture.whenStable();
      expect(hub.retryRace).toHaveBeenCalledTimes(1);
      // (« Continuer »: back to the island)
      buttons[1].click();
      await fixture.whenStable();
      expect(hub.endRace).toHaveBeenCalledTimes(1);
      expect(fixture.componentInstance.pauseOpen()).toBe(false);
      expect(element.querySelector("app-scores")).toBeNull();
      clock.mockRestore();
    });

    it("une coupe : du commissaire à la 2e course, puis quittée et reprise", async () => {
      const page = fixture.componentInstance;
      const ziggy = CUP_HOSTS[0];
      const settled = async () => {
        await new Promise((done) => setTimeout(done, 350));
        await fixture.whenStable();
      };
      // (dans le cercle de l'entrée du circuit : loin de lui, la course ; près, la coupe)
      hub.hud.update((hud) => ({ ...hud, site: site as never }));
      expect(page.entrance()?.id).toBe("soup-forest");
      expect(page.atCup()).toBeNull();
      hub.cupHost.set(ziggy.id);
      expect(page.entrance()).toBeNull();
      await fixture.whenStable();
      expect(page.atCup()).toMatchObject({ id: "neon", resume: null });
      page.startHere();
      await fixture.whenStable();
      expect(element.querySelectorAll(".races li")).toHaveLength(4);
      page.launchCup();
      await settled();
      expect(hub.startRace.mock.calls[0][0]).toBe("city");
      expect(hub.startRace.mock.calls[0][1].opponentIds).toBeUndefined();
      expect(element.querySelector("app-cup-veil")).toBeNull();
      hub.raceResult.set({
        mode: GameMode.race,
        position: 1,
        raceTime: 1,
        lapTimes: [1],
        standings: [
          {
            position: 1,
            name: "TOONEY",
            driverId: "tooney",
            isPlayer: true,
            time: 1,
          },
          {
            position: 2,
            name: "LOKI",
            driverId: "loki",
            isPlayer: false,
            time: null,
          },
        ],
        points: 0,
        itemNb: 0,
      });
      await fixture.whenStable();
      // (l'onglet caché sous les scores : pas de pause, donc pas de « Recommencer »)
      page.openPause();
      expect(page.pauseOpen()).toBe(false);
      page.closeScores();
      await fixture.whenStable();
      expect(element.querySelector("app-scores")).toBeNull();
      expect(element.querySelector("app-cup-board")?.textContent).toContain(
        "15 pts"
      );
      // (le podium : à la fin de la coupe seulement, pour les trois premiers)
      const board = page.cups.board()!;
      const final = { coins: 0, record: false, trophy: false, paint: null };
      expect(hub.podiumMusic).not.toHaveBeenCalledWith(true);
      page.cups.board.set({ ...board, final: { ...final, place: 4 } });
      await fixture.whenStable();
      expect(hub.podiumMusic).not.toHaveBeenCalledWith(true);
      page.cups.board.set({ ...board, final: { ...final, place: 3 } });
      await fixture.whenStable();
      expect(hub.podiumMusic).toHaveBeenLastCalledWith(true);
      page.cups.board.set(board);
      await fixture.whenStable();
      expect(hub.podiumMusic).toHaveBeenLastCalledWith(false);
      page.continueCup();
      await settled();
      expect(hub.nextRace.mock.calls[0][0]).toBe("harbour");
      expect(hub.nextRace.mock.calls[0][1].opponentIds).toEqual(["loki"]);
      expect(element.querySelector("app-cup-board")).toBeNull();
      page.leaveRace();
      await fixture.whenStable();
      expect(page.cups.racing()).toBe(false);
      expect(page.atCup()?.resume).toEqual({ n: 2, total: 4 });
      page.startHere();
      await settled();
      expect(hub.startRace.mock.calls[1][0]).toBe("harbour");
    });

    it("la coupe d'un ami : invitation, salon, classement, puis l'île, sans rien gagner", async () => {
      const page = fixture.componentInstance;
      const multi = TestBed.inject(MultiService);
      const sent: unknown[] = [];
      const row = (id: string, name: string, points: number) => ({
        id,
        name,
        driver: "loki",
        points,
        gained: points,
        status: "wait" as const,
      });
      const view = {
        phase: "compose" as const,
        name: "Coupe du Radis",
        races: ["soup-forest", "harbour"],
        settings: { ...CUP_SETTINGS },
        ais: 0,
        members: ["h"],
        asks: {},
        done: 0,
        rows: [] as ReturnType<typeof row>[],
        left: 0,
      };
      const told = async (change: object) => {
        multi.cup.received("h", { t: "cup", c: { ...view, ...change } });
        await fixture.whenStable();
      };
      Object.assign(multi, {
        guest: {
          id: "p1",
          sendRace: (message: unknown) => sent.push(message),
          setPresence: vi.fn(),
        },
      });
      multi.role.set("guest");
      multi.hostName.set("Jay");
      await told({});
      expect(element.querySelector("app-cup-call")).not.toBeNull();
      element.querySelector<HTMLButtonElement>("app-cup-call .yes")!.click();
      expect(sent).toEqual([{ t: "cup-do", a: "join" }]);
      const members = ["h", "p1"];
      await told({ members });
      expect(element.querySelector("app-cup-call")).toBeNull();
      expect(element.querySelector("app-cup-composer")).not.toBeNull();
      const rows = [row("p1", "Lou", 15), row("h", "Jay", 12)];
      await told({ members, rows, done: 1, phase: "board", left: 20_000 });
      expect(element.querySelector("app-cup-composer")).toBeNull();
      expect(element.querySelector("app-cup-table")?.textContent).toContain(
        "15 pts"
      );
      // (sous le classement, pas de pause)
      page.openPause();
      expect(page.pauseOpen()).toBe(false);
      expect(hub.podiumMusic).not.toHaveBeenCalledWith(true);
      await told({ members, rows, done: 2, phase: "final" });
      expect(hub.podiumMusic).toHaveBeenLastCalledWith(true);
      expect(element.querySelector("app-cup-table")).not.toBeNull();
      expect(page.cups.run()).toBeNull();
      expect(page.cups.board()).toBeNull();
      page.leaveCup();
      await fixture.whenStable();
      expect(sent.at(-1)).toEqual({ t: "cup-do", a: "leave" });
      expect(element.querySelector("app-cup-table")).toBeNull();
      expect(hub.podiumMusic).toHaveBeenLastCalledWith(false);
      multi.role.set("none");
    });

    it("la coupe à composer : chez l'organisateur, ses règles à chaque course", async () => {
      const page = fixture.componentInstance;
      const { customs } = page.cups as never as { customs: CustomCupService };
      hub.cupHost.set(CUP_ORGANISER.id);
      await fixture.whenStable();
      expect(page.atCup()).toMatchObject({ own: true, resume: null });
      page.startHere();
      await fixture.whenStable();
      expect(element.querySelector("app-cup-composer")).not.toBeNull();
      expect(hub.setPaused).toHaveBeenLastCalledWith(true, true);
      customs.add("tina");
      customs.add("gala");
      customs.set({ length: "short", opponents: 2, hour: "night" });
      await fixture.whenStable();
      element.querySelector<HTMLButtonElement>("app-cup-composer .go")!.click();
      await new Promise((done) => setTimeout(done, 350));
      await fixture.whenStable();
      expect(element.querySelector("app-cup-composer")).toBeNull();
      expect(hub.startRace.mock.calls[0][0]).toBe("tina");
      expect(hub.startRace.mock.calls[0][1]).toMatchObject({
        laps: 2,
        opponents: 2,
        sky: { hour: 23, weather: null },
      });
      page.leaveRace();
      await fixture.whenStable();
      expect(page.atCup()).toMatchObject({
        name: customs.last()?.name,
        resume: { n: 1, total: 2 },
      });
    });
  });

  describe("an arena's entrance", () => {
    const panel = () => element.querySelector("app-hub-arena-choice");
    const press = (key: string) =>
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key, cancelable: true })
      );
    let navigate: ReturnType<typeof vi.fn>;

    beforeEach(async () => {
      navigate = vi
        .spyOn(TestBed.inject(Router), "navigate")
        .mockResolvedValue(true) as never;
      hub.hud.update((hud) => ({
        ...hud,
        site: { id: "crater-arena", kind: "arena", name: "Cratère" } as never,
      }));
      await fixture.whenStable();
    });

    it("opens the game's choice with Enter over the frozen island, Escape back", async () => {
      press("Enter");
      await fixture.whenStable();
      expect(panel()).not.toBeNull();
      expect(hub.setPaused).toHaveBeenLastCalledWith(true, true);
      expect(navigate).not.toHaveBeenCalled();
      // (its keys, not the island's: no pause menu)
      press("Escape");
      await fixture.whenStable();
      expect(panel()).toBeNull();
      expect(menu()).toBeNull();
      expect(hub.setPaused).toHaveBeenLastCalledWith(false);
    });

    it("launches the game chosen with its settings", async () => {
      const state = TestBed.inject(MenuStateService);
      state.arenaGame.set("battle");
      press("Enter");
      await fixture.whenStable();
      press("ArrowDown"); // Survie
      press("ArrowRight"); // its first setting: Durée, 5 min
      press("Enter");
      expect(navigate).not.toHaveBeenCalled();
      expect(state.arenaId()).toBe("crater-arena");
      expect(hub.startBattle).toHaveBeenCalledTimes(1);
      const [id, rules] = hub.startBattle.mock.calls[0];
      expect(id).toBe("crater-arena");
      expect(rules.battle?.game).toBe("survival");
      expect(rules.battle?.duration).toBe(5 * 60_000);
    });

    it("plays the last game again with Enter twice", async () => {
      const state = TestBed.inject(MenuStateService);
      state.arenaGame.set("zone");
      press("Enter");
      await fixture.whenStable();
      press("Enter");
      expect(navigate).not.toHaveBeenCalled();
      expect(hub.startBattle).toHaveBeenCalledTimes(1);
      expect(hub.startBattle.mock.calls[0][1].battle?.game).toBe("zone");
    });

    it("plays the Bataille on the island itself, in the arena", async () => {
      const state = TestBed.inject(MenuStateService);
      state.arenaGame.set("battle");
      press("Enter");
      await fixture.whenStable();
      press("Enter");
      await fixture.whenStable();
      expect(navigate).not.toHaveBeenCalled();
      expect(hub.startBattle).toHaveBeenCalledTimes(1);
      const [id, rules] = hub.startBattle.mock.calls[0];
      expect(id).toBe("crater-arena");
      expect(rules.battle?.game).toBe("battle");
      expect(panel()).toBeNull();
      expect(hub.setPaused).toHaveBeenLastCalledWith(false);
      // Its HUD (the arena's): the time left, the karts in play, the hearts, the rivals
      expect(
        element.querySelector("app-hub-race-hud app-arena-hud .pill-time")
          .textContent
      ).toBe("3:00");
      expect(
        element.querySelector("app-hub-race-hud app-arena-hud .band")
          .textContent
      ).toContain("8 en lice");
      expect(
        element.querySelectorAll("app-hub-race-hud app-hearts-arc .heart")
          .length
      ).toBe(3);
      expect(
        element.querySelectorAll("app-hub-race-hud .heads .head").length
      ).toBe(1);
      expect(element.querySelector("app-hub-race-hud .rank")).toBeNull();
    });

    it("plays the other games on the island too (the Zone: its own rules)", async () => {
      const state = TestBed.inject(MenuStateService);
      state.arenaGame.set("zone");
      press("Enter");
      await fixture.whenStable();
      press("Enter");
      expect(hub.startBattle).toHaveBeenCalledTimes(1);
      const [id, rules] = hub.startBattle.mock.calls[0];
      expect(id).toBe("crater-arena");
      expect(rules.battle?.game).toBe("zone");
      expect(navigate).not.toHaveBeenCalled();
    });
  });

  it("changes the view with V: its name a moment, the cinema's black bars", async () => {
    const key = (code: string) =>
      document.dispatchEvent(new KeyboardEvent("keydown", { code }));
    key("KeyV");
    await fixture.whenStable();
    expect(hub.cycleView).toHaveBeenCalledTimes(1);
    expect(element.querySelector(".view-label")?.textContent).toContain(
      "Vue proche"
    );
    expect(element.querySelector(".letterbox")).toBeNull();
    key("KeyV");
    key("KeyV");
    await fixture.whenStable();
    expect(hub.view()).toBe("cinema");
    expect(element.querySelector(".view-label")?.textContent).toContain(
      "Vue cinéma"
    );
    expect(element.querySelector(".letterbox")).not.toBeNull();
    // (the pause open: V is not the views')
    escape();
    key("KeyV");
    expect(hub.cycleView).toHaveBeenCalledTimes(3);
  });

  it("shows the speedometer, hidden by its setting", async () => {
    expect(element.querySelector("app-speedometer")).not.toBeNull();
    TestBed.inject(SettingsService).update({ showSpeedometer: false });
    await fixture.whenStable();
    expect(element.querySelector("app-speedometer")).toBeNull();
  });
});

/** A fake standard pad (the Gamepad API's shape), given by navigator.getGamepads */
class FakePad {
  id = "GameSir Galaxy X (STANDARD GAMEPAD)";
  index = 0;
  connected = true;
  mapping = "standard";
  axes = [0, 0, 0, 0];
  buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  vibrationActuator = null;

  press(button: number, pressed = true) {
    this.buttons[button] = { pressed, value: pressed ? 1 : 0 };
    return this;
  }
}

describe("HubPageComponent: a game pad", () => {
  let fixture: ComponentFixture<HubPageComponent>;
  let hub: FakeHub;
  let element: HTMLElement;
  let pad: FakePad;

  beforeEach(async () => {
    localStorage.clear();
    pad = new FakePad();
    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: () => [pad],
    });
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
    TestBed.inject(SettingsService).update({
      showMinimap: false,
      language: "fr",
    });
    // (a touch screen: its stick and buttons on screen; the island driven)
    const controls = TestBed.inject(ControlsService);
    controls.isTouchDevice = true;
    controls.setRacing(true);
    fixture = TestBed.createComponent(HubPageComponent);
    element = fixture.nativeElement;
    await fixture.whenStable();
    window.dispatchEvent(
      Object.assign(new Event("gamepadconnected"), { gamepad: pad })
    );
  });

  afterEach(() => {
    fixture.destroy();
    document.documentElement.classList.remove("input-pad");
    delete (navigator as unknown as Record<string, unknown>)["getGamepads"];
  });

  const gamepad = () => TestBed.inject(GamepadService);
  const tap = async (button: number) => {
    pad.press(button);
    gamepad().poll();
    pad.press(button, false);
    gamepad().poll();
    await fixture.whenStable();
  };

  it("hides the touch controls once the pad is used, back at a touch", async () => {
    expect(element.querySelector(".touch-buttons")).not.toBeNull();
    await tap(PAD.X);
    expect(element.querySelector(".touch-buttons")).toBeNull();
    expect(element.querySelector("kart-stick")).toBeNull();
    gamepad().otherInput(performance.now() + 5000);
    await fixture.whenStable();
    expect(element.querySelector(".touch-buttons")).not.toBeNull();
  });

  it("a race with objects: the object button in the touch row, the speedometer kept clear of it", async () => {
    const row = () =>
      element
        .querySelector<HTMLElement>(".hub")
        .style.getPropertyValue("--touch-row");
    expect(element.querySelector(".touch-btn.item")).toBeNull();
    expect(row()).toBe(`${TOUCH_ROW.base}px`);
    hub.raceHud.set({ ...raceHud(), countdown: null });
    await fixture.whenStable();
    const item = element.querySelector(".touch-btn.item");
    expect(item).not.toBeNull();
    expect(item.getAttribute("aria-label")).toBe("Objet");
    expect(row()).toBe(`${TOUCH_ROW.base + TOUCH_ROW.item}px`);
    // (the island again: FREIN and SAUT only)
    hub.raceHud.set(null);
    await fixture.whenStable();
    expect(element.querySelector(".touch-btn.item")).toBeNull();
    expect(row()).toBe(`${TOUCH_ROW.base}px`);
  });

  it("rapetisser : son bouton une fois gagné seulement, tactile ou touche affichée", async () => {
    const button = () => element.querySelector("app-shrink-button button");
    const cap = () => element.querySelector(".shrink-key kbd");
    expect(element.querySelector("app-shrink-button")).toBeNull();
    hub.shrinkHud.set({ small: false, gauge: 1, waiting: false });
    await fixture.whenStable();
    if (fixture.componentInstance.showTouch()) {
      expect(button()?.getAttribute("aria-label")).toBe("Rapetisser");
      const controls = TestBed.inject(ControlsService);
      button()!.dispatchEvent(new Event("touchstart", { cancelable: true }));
      expect(controls.isDown(ControlsKey.shrink)).toBe(true);
      button()!.dispatchEvent(new Event("touchend", { cancelable: true }));
      expect(controls.isDown(ControlsKey.shrink)).toBe(false);
      hub.shrinkHud.set({ small: true, gauge: 0.5, waiting: false });
      await fixture.whenStable();
      expect(button()?.getAttribute("aria-label")).toBe("Regrandir");
    } else {
      expect(cap()?.textContent).toBe("E");
    }
    hub.shrinkHud.set(null);
    await fixture.whenStable();
    expect(element.querySelector("app-shrink-button")).toBeNull();
  });

  it("cibler le boss : son bouton pendant le combat seulement, la touche de « Regarder derrière »", async () => {
    const button = () => element.querySelector("app-boss-lock-button");
    expect(button()).toBeNull();
    hub.lockHud.set(false);
    await fixture.whenStable();
    if (fixture.componentInstance.showTouch()) {
      const controls = TestBed.inject(ControlsService);
      const ring = button()!.querySelector("button")!;
      ring.dispatchEvent(new Event("touchstart", { cancelable: true }));
      expect(controls.isDown(ControlsKey.look_back)).toBe(true);
      ring.dispatchEvent(new Event("touchend", { cancelable: true }));
      expect(controls.isDown(ControlsKey.look_back)).toBe(false);
    } else {
      expect(button()!.textContent).toContain("Cibler le boss");
      hub.lockHud.set(true);
      await fixture.whenStable();
      expect(button()!.textContent).toContain("Vue normale");
    }
    hub.lockHud.set(null);
    await fixture.whenStable();
    expect(button()).toBeNull();
  });

  it("sous l'eau : le bouton qui pique à côté du saut, ou ses touches montrées", async () => {
    const dive = () => element.querySelector(".touch-btn.dive");
    expect(dive()).toBeNull();
    expect(element.querySelector("app-dive-hud")).toBeNull();
    hub.diveHud.set({ at: 0.5, aim: null, way: 0 });
    await fixture.whenStable();
    expect(element.querySelector("app-dive-hud .at")).not.toBeNull();
    if (fixture.componentInstance.showTouch()) {
      const controls = TestBed.inject(ControlsService);
      dive()!.dispatchEvent(new Event("touchstart", { cancelable: true }));
      expect(controls.isDown(ControlsKey.dive)).toBe(true);
      dive()!.dispatchEvent(new Event("touchend", { cancelable: true }));
      expect(controls.isDown(ControlsKey.dive)).toBe(false);
      expect(
        element.querySelector(".touch-btn.jump")?.textContent?.trim()
      ).toBe("MONTER");
    } else {
      expect(
        element.querySelector("app-dive-hud .keys")?.textContent
      ).toContain("Piquer");
    }
    hub.diveHud.set(null);
    await fixture.whenStable();
    expect(dive()).toBeNull();
  });

  it("les roues d'obsidienne : leur jauge sur la lave, l'alerte, puis le repos", async () => {
    const gauge = () => element.querySelector("app-lava-gauge .gauge");
    expect(gauge()).toBeNull();
    hub.obsidianHud.set({ gauge: 0.6, soon: false, on: true });
    await fixture.whenStable();
    expect(gauge()?.getAttribute("aria-valuenow")).toBe("60");
    expect(gauge()?.textContent).toContain("Lave");
    hub.obsidianHud.set({ gauge: 0.2, soon: true, on: true });
    await fixture.whenStable();
    expect(gauge()?.classList.contains("soon")).toBe(true);
    hub.obsidianHud.set({ gauge: 0.4, soon: false, on: false });
    await fixture.whenStable();
    expect(gauge()?.textContent).toContain("refroidissent");
    hub.obsidianHud.set(null);
    await fixture.whenStable();
    expect(gauge()).toBeNull();
  });

  it("opens the pause with Start, goes back with B, resumes with Start", async () => {
    const page = fixture.componentInstance;
    await tap(PAD.START);
    expect(page.pauseOpen()).toBe(true);
    expect(hub.setPaused).toHaveBeenLastCalledWith(true, true);
    // (the pause's keys come from the pad: RB the next tab)
    await tap(PAD.RB);
    expect(page.pauseTab()).toBe("progression");
    expect(page.pauseOpen()).toBe(true);
    await tap(PAD.START);
    expect(page.pauseOpen()).toBe(false);
    expect(hub.setPaused).toHaveBeenLastCalledWith(false);
  });

  it("changes the view with the left stick pressed, or the touch button", async () => {
    await tap(PAD.LS);
    expect(hub.cycleView).toHaveBeenCalledTimes(1);
    expect(hub.view()).toBe("close");
    // (a touch: the touch controls back, the views' button by the pause)
    gamepad().otherInput(performance.now() + 5000);
    await fixture.whenStable();
    const button = element.querySelector<HTMLElement>(".view-btn");
    expect(button?.getAttribute("aria-label")).toBe("Changer de vue");
    button.click();
    expect(hub.view()).toBe("first");
  });

  it("opens the pause on its Carte tab with Select, Select again resumes", async () => {
    await tap(PAD.SELECT);
    expect(fixture.componentInstance.pauseOpen()).toBe(true);
    expect(element.querySelector("app-hub-pause .tab.on")?.textContent).toMatch(
      /Carte|Map/
    );
    await tap(PAD.SELECT);
    expect(fixture.componentInstance.pauseOpen()).toBe(false);
  });

  it("l'archipel est sur Select : A accélère, et n'ouvre rien", async () => {
    const page = fixture.componentInstance;
    const open = vi.spyOn(page.archipel, "open").mockResolvedValue(true);
    const board = vi.spyOn(page, "board").mockResolvedValue(undefined);
    hub.plot = 0;
    hub.hud.update((hud) => ({ ...hud }));
    await fixture.whenStable();
    await tap(PAD.A);
    expect(open).not.toHaveBeenCalled();
    await tap(PAD.SELECT);
    expect(open).toHaveBeenCalledTimes(1);
    expect(page.pauseOpen()).toBe(false);
    // (au bout du ponton : la navette)
    hub.dock = () => "archipel-1";
    hub.hud.update((hud) => ({ ...hud }));
    await fixture.whenStable();
    await tap(PAD.A);
    expect(board).not.toHaveBeenCalled();
    await tap(PAD.SELECT);
    expect(board).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("en promenade, le guide du boss laisse sa place au bandeau", async () => {
    const challenges = TestBed.inject(ChallengeService);
    challenges.bossAim.set({ distance: 5200, bearing: 0 });
    await fixture.whenStable();
    expect(element.querySelector(".boss-guide")).not.toBeNull();
    hub.tourHud.set({ ride: "boat", open: false, share: 0.4 } as never);
    await fixture.whenStable();
    expect(element.querySelector("app-tour-hud")).not.toBeNull();
    expect(element.querySelector(".boss-guide")).toBeNull();
    hub.tourHud.set(null);
    await fixture.whenStable();
    expect(element.querySelector(".boss-guide")).not.toBeNull();
  });

  it("un ami propose une course pendant qu'on construit : Select ou Entrée, jamais A", async () => {
    const page = fixture.componentInstance;
    const multi = TestBed.inject(MultiService);
    const proposal = {
      from: "lou",
      name: "Lou",
      driver: "tooney",
      course: "archipel-1",
      until: performance.now() + 60_000,
    };
    const take = vi.spyOn(multi, "takeProposal").mockReturnValue(proposal);
    const decline = vi.spyOn(multi, "declineProposal");
    Object.assign(page.archipel, { building: () => true });
    multi.role.set("guest");
    multi.proposal.set(proposal);
    await fixture.whenStable();
    await tap(PAD.A);
    expect(take).not.toHaveBeenCalled();
    await tap(PAD.SELECT);
    expect(take).toHaveBeenCalledTimes(1);
    // (pas l'hôte ici : aucun salon ne s'ouvre, et l'ami le sait)
    expect(decline).toHaveBeenLastCalledWith(proposal);
    const enter = {
      key: "Enter",
      isTrusted: true,
      target: document.body,
      preventDefault: vi.fn(),
    };
    multi.proposal.set(proposal);
    await fixture.whenStable();
    page.onKey(enter as unknown as KeyboardEvent);
    expect(take).toHaveBeenCalledTimes(2);
    multi.proposal.set(proposal);
    await fixture.whenStable();
    // (sur un bouton, Entrée est à lui)
    page.onKey({
      ...enter,
      target: document.createElement("button"),
    } as unknown as KeyboardEvent);
    expect(take).toHaveBeenCalledTimes(2);
  });

  it("launches the race at its entrance with A, shown instead of Jouer", async () => {
    const navigate = vi
      .spyOn(TestBed.inject(Router), "navigate")
      .mockResolvedValue(true);
    vi.spyOn(TestBed.inject(CircuitService), "selectCircuit").mockReturnValue(
      of(null as never)
    );
    hub.hud.update((hud) => ({
      ...hud,
      site: { id: "city", kind: "race", name: "Retro City" } as never,
    }));
    await fixture.whenStable();
    expect(element.querySelector(".play")).not.toBeNull();
    await tap(PAD.A);
    expect(element.querySelector(".play")).toBeNull();
    expect(element.querySelector(".go app-pad-button")).not.toBeNull();
    // (its class first, A again: off)
    expect(element.querySelector("app-hub-race-choice")).not.toBeNull();
    await tap(PAD.A);
    expect(navigate).toHaveBeenCalledWith(["/course"]);
  });

  it("opens an arena's game choice with A, closes it with B", async () => {
    const navigate = vi
      .spyOn(TestBed.inject(Router), "navigate")
      .mockResolvedValue(true);
    hub.hud.update((hud) => ({
      ...hud,
      site: { id: "crater-arena", kind: "arena", name: "Cratère" } as never,
    }));
    await fixture.whenStable();
    await tap(PAD.A);
    expect(element.querySelector("app-hub-arena-choice")).not.toBeNull();
    expect(navigate).not.toHaveBeenCalled();
    await tap(PAD.B);
    expect(element.querySelector("app-hub-arena-choice")).toBeNull();
    expect(fixture.componentInstance.pauseOpen()).toBe(false);
  });
});
