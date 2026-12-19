import { TestBed } from "@angular/core/testing";
import { AudioService } from "../../services/audio.service";
import { CARNET_STORAGE_KEY, CarnetService } from "./carnet.service";
import { NoticeService } from "../notices/notice.service";
import {
  HintStele,
  HintSteleService,
  HintSteleWatch,
  STELE_CLOSE,
  STELE_OPEN,
  STELE_POEMS,
  decodeHintSteles,
  steleFront,
} from "./hint-steles";
import { SOLID_PROPS } from "../island";
import { FAR_MODEL_FROM, hasFarModel, propModel } from "../hub-props";

const SILENT = {
  setVolumes: () => undefined,
  playSound: () => undefined,
  stopSound: () => undefined,
  synth: () => undefined,
  playFile: () => undefined,
};

const FOX: HintStele = {
  id: "stele-renard-blanc",
  species: "renard-blanc",
  x: 5000,
  y: 4500,
  direction: 0,
};

describe("Les stèles d'indice", () => {
  it("reads island.json's steles, their poem known (an older island: none)", () => {
    expect(decodeHintSteles(undefined)).toEqual([]);
    expect(
      decodeHintSteles([
        { ...FOX, direction: 214 },
        { id: "x", species: "licorne", x: 1, y: 2 },
        { id: "y", species: "renard-blanc", x: "a", y: 2 },
      ])
    ).toEqual([{ ...FOX, direction: 214 }]);
    expect(STELE_POEMS["renard-blanc"].name).toBe("Renard blanc");
    expect(STELE_POEMS["renard-blanc"].lines.join(" ")).toBe(
      "Quand la brume couvre les cerisiers endormis, une lueur d'azur veille " +
        "au seuil du sanctuaire. Viens sans bruit, à l'heure où les lanternes " +
        "s'éteignent."
    );
  });

  it("opens within ~80 px, closes beyond ~110 px (no flicker between)", () => {
    const watch = new HintSteleWatch([FOX]);
    expect(watch.update(FOX.x + STELE_OPEN + 5, FOX.y)).toBeNull();
    expect(watch.update(FOX.x + STELE_OPEN - 5, FOX.y)).toBe(FOX);
    // (between the two: still open)
    expect(watch.update(FOX.x + 100, FOX.y)).toBe(FOX);
    expect(watch.update(FOX.x, FOX.y + STELE_CLOSE - 1)).toBe(FOX);
    expect(watch.update(FOX.x + STELE_CLOSE + 1, FOX.y)).toBeNull();
    // (closed, back between the two: stays closed)
    expect(watch.update(FOX.x + 100, FOX.y)).toBeNull();
  });

  it("faces its road: the debug's point in front of it", () => {
    // (as hint_steles.py facing: a turn of 0 faces -y, 90 faces -x)
    expect(steleFront(FOX, 58)).toEqual({ x: 5000, y: 4442 });
    const east = steleFront({ ...FOX, direction: 90 }, 58);
    expect(east.x).toBeCloseTo(4942);
    expect(east.y).toBeCloseTo(4500);
  });

  it("is a light stone that stops the kart, poorer afar", () => {
    const near = propModel("hintstele")!.getAttribute("position").count / 3;
    const far =
      propModel("hintstele", true)!.getAttribute("position").count / 3;
    expect(near).toBeLessThan(260);
    expect(far).toBeLessThan(50);
    expect(hasFarModel("hintstele")).toBe(true);
    expect(FAR_MODEL_FROM).toBeGreaterThan(STELE_CLOSE);
    expect(SOLID_PROPS["hintstele"]).toBeTruthy();
  });

  describe("its card", () => {
    let steles: HintSteleService;
    let carnet: CarnetService;
    let notices: NoticeService;

    beforeEach(() => {
      localStorage.clear();
      vi.useFakeTimers();
      TestBed.configureTestingModule({
        providers: [{ provide: AudioService, useValue: SILENT }],
      });
      steles = TestBed.inject(HintSteleService);
      carnet = TestBed.inject(CarnetService);
      notices = TestBed.inject(NoticeService);
      steles.setSteles([FOX]);
    });

    afterEach(() => {
      notices.clear();
      vi.useRealTimers();
    });

    it("opens by itself near the stele, the hint written down the first time", () => {
      steles.observe(FOX.x + 200, FOX.y, "drive");
      expect(steles.card()).toBeNull();
      steles.observe(FOX.x + 60, FOX.y, "drive");
      expect(steles.card()?.stele).toBe(FOX);
      expect(steles.card()?.fresh).toBe(true);
      expect(carnet.hintsRead().has("renard-blanc")).toBe(true);
      const saved = JSON.parse(localStorage.getItem(CARNET_STORAGE_KEY)!);
      expect(saved.hints).toEqual(["renard-blanc"]);
      // (told in the pile, in azure: its kind)
      expect(notices.shown().map((n) => [n.kind, n.eyebrow, n.name])).toEqual([
        ["hint", "Indice trouvé", "Renard blanc"],
      ]);
      // (it stays as it was while the kart stays by it)
      steles.observe(FOX.x + 90, FOX.y, "drive");
      expect(steles.card()?.fresh).toBe(true);
      // (away: closed)
      steles.observe(FOX.x + 140, FOX.y, "drive");
      expect(steles.card()).toBeNull();
      // (again: already in the notebook, told once)
      steles.observe(FOX.x, FOX.y + 30, "drive");
      expect(steles.card()?.fresh).toBe(false);
      expect(notices.shown().length + notices.waitingCount()).toBe(1);
    });

    it("never opens in a race nor during a challenge; held while the game waits", () => {
      steles.observe(FOX.x, FOX.y, "off");
      expect(steles.card()).toBeNull();
      steles.blocked.set(true);
      steles.observe(FOX.x, FOX.y, "drive");
      expect(steles.card()).toBeNull();
      expect(carnet.hintsRead().size).toBe(0);
      steles.blocked.set(false);
      steles.observe(FOX.x, FOX.y, "drive");
      expect(steles.card()).not.toBeNull();
      // (paused: as it is, even away)
      steles.observe(FOX.x + 500, FOX.y, "hold");
      expect(steles.card()).not.toBeNull();
      // (a race: closed at once)
      steles.observe(FOX.x, FOX.y, "off");
      expect(steles.card()).toBeNull();
    });
  });
});
