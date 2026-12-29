import { signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { HubService } from "../../../engine/hub/hub.service";
import {
  PRELUDE_STORAGE_KEY,
  finishedPrelude,
} from "../../../engine/hub/prelude/prelude-catalog";
import { AudioService } from "../../../engine/services/audio.service";
import { HubMapComponent } from "./hub-map.component";
import { SettingsService } from "../../../shared/services/settings.service";
import { HubMapService } from "./hub-map.service";
import { ISLES_AT } from "./map-plots";

type Spot = { x: number; y: number } | null;

/** The hub without three.js: the island's description, the kart, its teleport */
class FakeHub {
  readonly coasterDone = signal<{ rings: number } | null>(null);
  talk = () => null;
  /** The prelude (prelude.service.ts) */
  setPrelude = vi.fn();
  playPanorama = vi.fn(() => Promise.resolve());
  info = {
    name: "Île n°1",
    cell: 16,
    cols: 1751,
    rows: 1251,
    sites: [
      { id: "city", name: "Retro City", kind: "race", x: 7000, y: 5000, h: 0 },
    ],
    propTypes: [],
    tunnels: [],
    minimap: "minimap.png",
    minimapScale: 32,
  };
  islandInfo = () => this.info;
  setPermits = () => undefined;
  setChallengeStarts = () => undefined;
  islandAsset = (name: string) => name;
  position = vi.fn(() => ({ x: 14_000, y: 10_000, rotation: 0 }));
  height = vi.fn(() => 120);
  landAt = vi.fn<(x: number, y: number) => Promise<Spot>>((x, y) =>
    Promise.resolve({ x, y })
  );
  nearestLand = vi.fn<(x: number, y: number) => Promise<Spot>>(() =>
    Promise.resolve(null)
  );
  teleport = vi.fn<(x: number, y: number) => Promise<Spot>>((x, y) =>
    Promise.resolve({ x, y })
  );
}

describe("HubMapComponent: the island's big map", () => {
  let fixture: ComponentFixture<HubMapComponent>;
  let map: HubMapComponent;
  let hub: FakeHub;
  let element: HTMLElement;
  let closed: boolean[];

  const create = async () => {
    TestBed.inject(SettingsService).update({ language: "fr" });
    fixture = TestBed.createComponent(HubMapComponent);
    map = fixture.componentInstance;
    element = fixture.nativeElement;
    closed = [];
    map.closed.subscribe((travelled) => closed.push(travelled));
    await fixture.whenStable();
    // (jsdom has no layout: a 1000×500 frame, 1 CSS px = 40 map px at zoom 1)
    map.setFrameSize(1000, 500);
    await fixture.whenStable();
  };

  /** A tap on the map at (x, y) of its frame */
  const tapAt = async (x: number, y: number) => {
    const frame = element.querySelector<HTMLElement>(".frame")!;
    const event = (type: string) =>
      ({
        type,
        pointerId: 1,
        pointerType: "touch",
        clientX: x,
        clientY: y,
        target: frame,
        currentTarget: frame,
      }) as unknown as PointerEvent;
    map.down(event("pointerdown"));
    map.up(event("pointerup"));
    await fixture.whenStable();
  };

  const key = (k: string) => {
    const event = new KeyboardEvent("keydown", { key: k, cancelable: true });
    map.onKey(event);
    return fixture.whenStable();
  };

  /** The prelude done (else only its island's points: one test below) */
  const preludeDone = () =>
    localStorage.setItem(
      PRELUDE_STORAGE_KEY,
      JSON.stringify(finishedPrelude(false))
    );

  beforeEach(async () => {
    localStorage.clear();
    preludeDone();
    // (the challenges' starts, the school and the relays hidden: the island's own
    // points under test)
    localStorage.setItem(
      "retro-ng-kart.hub-map.hidden.v1",
      JSON.stringify(["todo", "won", "school", "relay"])
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    hub = new FakeHub();
    await TestBed.configureTestingModule({
      imports: [HubMapComponent],
      providers: [
        { provide: HubService, useValue: hub },
        {
          provide: AudioService,
          useValue: {
            setVolumes: () => undefined,
            playSound: () => undefined,
            stopSound: () => undefined,
            synth: () => undefined,
            playFile: () => undefined,
          },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
    vi.restoreAllMocks();
  });

  it("opens on the whole island, the kart's coordinates shown", async () => {
    await create();
    expect(map.view()).toEqual(
      expect.objectContaining({ cx: 14_000, cy: 10_000, zoom: 1 })
    );
    expect(element.querySelector(".kart-at")?.textContent).toContain("14 000");
    expect(element.querySelectorAll(".poi").length).toBe(1);
  });

  it("aims at a tapped point, teleports only with the button", async () => {
    await create();
    await tapAt(600, 300);
    // (100 px right of the centre, 50 below: 4000 and 2000 map px)
    expect(map.target()).toEqual({ x: 18_000, y: 12_000, poi: undefined });
    expect(hub.landAt).toHaveBeenCalledWith(18_000, 12_000);
    expect(hub.teleport).not.toHaveBeenCalled();
    const panel = element.querySelector(".panel")!;
    expect(panel.textContent).toContain("x 18 000 · y 12 000");
    panel.querySelector<HTMLButtonElement>(".go")!.click();
    await fixture.whenStable();
    expect(hub.teleport).toHaveBeenCalledWith(18_000, 12_000);
    expect(closed).toEqual([true]);
  });

  it("names a point of interest tapped, Enter teleports, Escape cancels then closes", async () => {
    await create();
    // (Retro City: 7000, 5000 → 325, 125 on screen)
    await tapAt(330, 128);
    expect(element.querySelector(".panel .poi-name")?.textContent).toContain(
      "Retro City"
    );
    await key("Escape");
    expect(map.target()).toBeNull();
    expect(closed).toEqual([]);
    await tapAt(330, 128);
    await key("Enter");
    expect(hub.teleport).toHaveBeenCalledWith(7000, 5000);
    await key("Escape");
    await key("Escape");
    expect(closed).toEqual([true, false]);
  });

  it("offers the nearest ground for a point in the water", async () => {
    hub.landAt.mockResolvedValue(null);
    hub.nearestLand.mockResolvedValue({ x: 1500.4, y: 7980.7 });
    await create();
    await tapAt(160, 200);
    const panel = element.querySelector(".panel.water")!;
    expect(panel.textContent).toContain("De l'eau ici");
    expect(panel.textContent).toContain("x 1 500 · y 7 981");
    expect(element.querySelector(".nearest")).not.toBeNull();
    panel.querySelector<HTMLButtonElement>(".go")!.click();
    await fixture.whenStable();
    expect(hub.teleport).toHaveBeenCalledWith(1500, 7981);
  });

  it("refused by the island: the water's panel, the kart still there", async () => {
    hub.teleport.mockResolvedValue(null);
    hub.nearestLand.mockResolvedValue({ x: 100, y: 200 });
    await create();
    await tapAt(600, 300);
    element.querySelector<HTMLButtonElement>(".panel .go")!.click();
    await fixture.whenStable();
    expect(closed).toEqual([]);
    expect(map.targetState()).toBe("water");
    expect(map.nearest()).toEqual({ x: 100, y: 200 });
  });

  it("shows the challenges' starts as a kind of their own", async () => {
    localStorage.clear();
    preludeDone();
    await create();
    expect(map.counts().todo).toBeGreaterThan(0);
    // (the whole island in the frame: its zones, its big places only)
    expect(element.querySelector(".poi.k-todo")).toBeNull();
    map.zoomBy(2);
    await fixture.whenStable();
    expect(
      element.querySelectorAll(".poi.k-todo, .cluster .witness.k-todo").length
    ).toBeGreaterThan(0);
  });

  it("shows the whole island to a new player too, the archipelago with it", async () => {
    localStorage.clear();
    await create();
    expect(map.counts().todo).toBeGreaterThan(0);
    expect(map.shown().length).toBeGreaterThan(0);
    const asked = vi.fn();
    map.isles.subscribe(asked);
    await key("i");
    expect(asked).toHaveBeenCalled();
  });

  it("montre l'école des armes une fois le prélude fini", async () => {
    localStorage.setItem("retro-ng-kart.hub-map.hidden.v1", "[]");
    await create();
    expect(map.pois().find((p) => p.kind === "school")?.name).toBe(
      "École des armes"
    );
    await key("f");
    expect(element.querySelector(".legend")?.textContent).toContain("Relais");
  });

  it("hides a kind from the legend, and remembers it", async () => {
    await create();
    await key("f");
    const circuits = [
      ...element.querySelectorAll<HTMLElement>(".legend .filter"),
    ]
      .find((f) => f.textContent?.includes("Circuits"))!
      .querySelector<HTMLInputElement>("input")!;
    circuits.click();
    await fixture.whenStable();
    expect(element.querySelectorAll(".poi").length).toBe(0);
    fixture.destroy();
    await create();
    await key("f");
    expect(map.hidden().has("circuit")).toBe(true);
    expect(
      [...element.querySelectorAll<HTMLElement>(".legend .filter")]
        .find((f) => f.textContent?.includes("Circuits"))!
        .querySelector<HTMLInputElement>("input")!.checked
    ).toBe(false);
  });

  it("ouvre les filtres d'une touche, les parcourt, en cache un, les referme", async () => {
    await create();
    expect(element.querySelector(".legend.open")).toBeNull();
    await key("f");
    const rows = () => [
      ...element.querySelectorAll<HTMLElement>(".legend .filter"),
    ];
    expect(rows()[0].classList).toContain("held");
    const before = map.view();
    await key("ArrowDown");
    expect(rows()[1].classList).toContain("held");
    // (la carte, elle, ne bouge pas)
    expect(map.view()).toBe(before);
    const kind = map.kinds()[1].kind;
    const was = map.hidden().has(kind);
    await key("Enter");
    expect(map.hidden().has(kind)).toBe(!was);
    await key("Escape");
    expect(element.querySelector(".legend.open")).toBeNull();
    expect(closed).toEqual([]);
  });

  it("zooms with + / − and the buttons, about the centre", async () => {
    await create();
    await key("+");
    expect(map.view().zoom).toBeCloseTo(1.6);
    element.querySelector<HTMLButtonElement>(".zoom button")!.click();
    expect(map.view().zoom).toBeCloseTo(2.56);
    await key("-");
    expect(map.view().zoom).toBeCloseTo(1.6);
  });

  it("writes the archipelago's name on the sea: a tap leads there", async () => {
    await create();
    const asked = vi.fn();
    map.isles.subscribe(asked);
    const look = (cx: number, cy: number) => {
      map.view.update((view) => ({ ...view, cx, cy, zoom: 6 }));
      return fixture.whenStable();
    };
    const name = () => element.querySelector<HTMLButtonElement>(".isles");
    await look(ISLES_AT.x, ISLES_AT.y);
    expect(name()?.textContent).toContain("Mon archipel");
    name()!.click();
    expect(asked).toHaveBeenCalledTimes(1);
    // (loin de ses îles : rien sur la carte, mais sa touche y mène encore)
    await look(5000, 5000);
    expect(name()).toBeNull();
    await key("i");
    expect(asked).toHaveBeenCalledTimes(2);
  });

  it("opens where openMapAt asks, the place ringed", async () => {
    TestBed.inject(HubMapService).openMapAt(5000, 4000, 4, "Phare");
    await create();
    expect(map.view()).toEqual(
      expect.objectContaining({ cx: 5000, cy: 4000, zoom: 4 })
    );
    expect(element.querySelector(".focus")?.textContent).toContain("Phare");
  });
});
