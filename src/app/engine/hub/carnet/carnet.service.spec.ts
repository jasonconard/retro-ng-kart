import { TestBed } from "@angular/core/testing";
import { AudioService } from "../../services/audio.service";
import { CARNET_PLACES, CARNET_SPECIES } from "./carnet-catalog";
import {
  ANIMAL_TOAST_TIME,
  CARNET_STORAGE_KEY,
  CarnetService,
  PLACE_TOAST_TIME,
  TOAST_TIME,
  PLACE_PHOTOS_AWAITED,
  placeThumb,
  speciesImage,
  zoneProgress,
} from "./carnet.service";
import { countedInZone } from "./species-zones";
import { NOTICE_TIME, NoticeService } from "../notices/notice.service";
import {
  PlaceGrid,
  faunaAround,
  propSighting,
  speciesShown,
} from "./carnet-detect";
import type { Island } from "../island";

const SILENT = {
  setVolumes: () => undefined,
  playSound: () => undefined,
  stopSound: () => undefined,
  synth: () => undefined,
  playFile: () => undefined,
};
const MOMENT = { clock: "09:00", weather: "Beau temps" };

function place(id: string) {
  return CARNET_PLACES.find((p) => p.id === id)!;
}

describe("Carnet de l'île", () => {
  let carnet: CarnetService;

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: SILENT }],
    });
    carnet = TestBed.inject(CarnetService);
  });

  afterEach(() => {
    carnet.clearToasts();
    vi.useRealTimers();
  });

  it("has 124 places in 13 regions and 48 species (and two curiosities)", () => {
    expect(carnet.placesTotal).toBe(124);
    expect(Object.keys(carnet.regionCounts()).length).toBe(13);
    expect(carnet.speciesTotal).toBe(48);
    expect(new Set(CARNET_PLACES.map((p) => p.id)).size).toBe(124);
  });

  describe("places", () => {
    it("finds a place within its radius, not beyond", () => {
      const temple = place("temple-sakura");
      const { x, y } = temple.points[0];
      carnet.observe(x + temple.radius + 20, y, MOMENT);
      expect(carnet.places()["temple-sakura"]).toBeUndefined();
      carnet.observe(x + temple.radius - 20, y, MOMENT);
      const record = carnet.places()["temple-sakura"];
      expect(record).toBeDefined();
      expect(record.fresh).toBe(true);
      expect(record.clock).toBe("09:00");
      expect(record.weather).toBe("Beau temps");
      expect(carnet.placesFound()).toBe(1);
      expect(carnet.regionCounts().sakura).toEqual({ found: 1, total: 7 });
    });

    it("tells it once in the pile, the newest above, 4 s each", () => {
      const notices = TestBed.inject(NoticeService);
      const a = place("village").points[0];
      const b = place("tina").points[0];
      carnet.observe(a.x, a.y, MOMENT);
      carnet.observe(a.x, a.y, MOMENT);
      carnet.observe(b.x, b.y, MOMENT);
      expect(notices.shown().map((n) => n.name)).toEqual([
        "Circuit Tina",
        "Village du hub",
      ]);
      expect(carnet.toast()?.name).toBe("Circuit Tina");
      expect(carnet.toast()?.count).toBe("2 / 124");
      expect(PLACE_TOAST_TIME).toBe(NOTICE_TIME);
      vi.advanceTimersByTime(PLACE_TOAST_TIME);
      expect(carnet.toast()).toBeNull();
    });

    it("finds a place by any of its points, stamps the lighthouses one by one", () => {
      const lighthouses = place("phares");
      const [first, second] = lighthouses.points;
      carnet.observe(second.x, second.y, MOMENT);
      expect(carnet.places()["phares"].points).toEqual([1]);
      carnet.markSeen("phares");
      vi.advanceTimersByTime(PLACE_TOAST_TIME);
      carnet.observe(first.x, first.y, MOMENT);
      expect(carnet.places()["phares"].points).toEqual([1, 0]);
      expect(carnet.places()["phares"].fresh).toBe(true);
      expect(carnet.toast()?.eyebrow).toBe("Nouveau tampon !");
      expect(carnet.toast()?.count).toBe("2 / 5");
    });

    it("marks a region complete", () => {
      for (const p of CARNET_PLACES.filter((p) => p.region === "volcan")) {
        carnet.observe(p.points[0].x, p.points[0].y, MOMENT);
      }
      expect(carnet.regionCounts().volcan).toEqual({ found: 4, total: 4 });
      // (the last place's card, waiting while the two before it show)
      vi.advanceTimersByTime(PLACE_TOAST_TIME);
      expect(carnet.toast()?.regionDone).toBe(true);
      expect(carnet.toast()?.zone?.places).toEqual({ found: 4, total: 4 });
    });
  });

  it("finds a place on top of its cliff from up there only", () => {
    const top = place("jardin-suspendu");
    const { x, y } = top.points[0];
    carnet.observe(x, y, MOMENT, [], 60);
    expect(carnet.placesFound()).toBe(0);
    carnet.observe(x, y, MOMENT, [], 172);
    expect(carnet.places()["jardin-suspendu"]).toBeDefined();
  });

  describe("a zone's progress", () => {
    it("counts its places and its animals apart", () => {
      const temple = place("temple-sakura").points[0];
      carnet.observe(temple.x, temple.y, MOMENT);
      const zone = carnet.toast()?.zone;
      expect(zone?.name).toBe("Collines sakura");
      expect(zone?.places).toEqual({ found: 1, total: 7 });
      expect(zone?.animals.found).toBe(0);
      expect(zone?.fresh).toBe("places");
      expect(zone?.complete).toBe(false);
    });

    it("raises an animal's zone's own counter", () => {
      carnet.observe(0, 0, MOMENT, [
        { species: "mouton", variant: 0, key: "a" },
      ]);
      const zone = carnet.toast()?.zone;
      expect(zone?.fresh).toBe("animals");
      expect(zone?.animals.found).toBe(1);
      expect(zone?.places.found).toBe(0);
    });

    it("is complete once all its places and animals are found", () => {
      const save = { places: {}, species: {} } as Parameters<
        typeof zoneProgress
      >[1];
      for (const p of CARNET_PLACES.filter((p) => p.region === "volcan")) {
        save.places[p.id] = { at: 0, clock: "", weather: "", points: [0] };
      }
      expect(zoneProgress("volcan", save, null).complete).toBe(false);
      for (const { id: kind } of countedInZone("volcan")) {
        save.species[kind] = {
          at: 0,
          clock: "",
          weather: "",
          ids: [],
          variants: [],
        };
      }
      const zone = zoneProgress("volcan", save, null);
      expect(zone.animals.found).toBe(zone.animals.total);
      expect(zone.complete).toBe(true);
    });
  });

  describe("wildlife", () => {
    it("writes a species down, counts each animal once", () => {
      carnet.observe(0, 0, MOMENT, [
        { species: "mouton", variant: 0, key: "a" },
        { species: "mouton", variant: 0, key: "a" },
        { species: "mouton", variant: 0, key: "b" },
      ]);
      expect(carnet.species()["mouton"].ids).toEqual(["a", "b"]);
      expect(carnet.speciesFound()).toBe(1);
      expect(carnet.toast()?.eyebrow).toBe("Animal découvert");
      expect(carnet.toast()?.count).toBe("1 / 48");
    });

    it("collects a collection's colors (3 / 5 butterflies)", () => {
      const see = (variant: number, key: string) =>
        carnet.observe(0, 0, MOMENT, [{ species: "papillon", variant, key }]);
      see(2, "a");
      carnet.markSeen("papillon");
      see(2, "b");
      expect(carnet.species()["papillon"].fresh).toBe(false);
      see(4, "c");
      see(0, "d");
      const record = carnet.species()["papillon"];
      expect(record.variants).toEqual([2, 4, 0]);
      expect(record.ids.length).toBe(4);
      expect(record.fresh).toBe(true);
      expect(carnet.toast()?.eyebrow).toBe("Nouvelle couleur !");
      expect(carnet.toast()?.name).toBe("Papillons · Rose");
      expect(carnet.toast()?.count).toBe("2 / 5");
    });

    it("tells an animal as long as a place (4 s), where it is with it", () => {
      expect(ANIMAL_TOAST_TIME).toBe(TOAST_TIME);
      expect(TOAST_TIME).toBe(4000);
      const at = { x: 120, y: 340, prop: "livestock", scale: 1.2 };
      carnet.observe(0, 0, MOMENT, [
        { species: "mouton", variant: 0, key: "a", at },
      ]);
      expect(carnet.toast()?.at).toEqual(at);
      expect(carnet.toast()?.time).toBe(ANIMAL_TOAST_TIME);
      vi.advanceTimersByTime(ANIMAL_TOAST_TIME - 100);
      expect(carnet.toast()?.name).toBe("Mouton");
      vi.advanceTimersByTime(100);
      expect(carnet.toast()).toBeNull();
    });

    it("keeps the wisps out of the total", () => {
      carnet.observe(0, 0, MOMENT, [
        { species: "feu-follet", variant: 1, key: "w" },
      ]);
      expect(carnet.speciesFound()).toBe(0);
      expect(carnet.toast()?.eyebrow).toBe("Curiosité !");
    });

    it("maps the props to species and variants", () => {
      const prop = (hue: number) => ({
        type: 0,
        x: 100,
        y: 200,
        scale: 1,
        rotation: 0,
        hue,
      });
      expect(propSighting("livestock", prop(1))?.species).toBe("vache-brune");
      expect(propSighting("livestock", prop(3))?.species).toBe("cochon");
      expect(propSighting("birds", prop(0))?.species).toBe("mouette");
      expect(propSighting("butterflies", prop(7))).toEqual({
        species: "papillon",
        variant: 2,
        key: propSighting("butterflies", prop(0))!.key,
        at: { x: 100, y: 200, prop: "butterflies", scale: 1, rotation: 0 },
      });
      expect(propSighting("tree", prop(0))).toBeNull();
    });

    it("sees the animals out at this hour only", () => {
      expect(speciesShown("papillon", 0)).toBe(true);
      expect(speciesShown("papillon", 0.9)).toBe(false);
      expect(speciesShown("feu-follet", 0)).toBe(false);
      expect(speciesShown("feu-follet", 0.9)).toBe(true);
      expect(speciesShown("crabe", 0.9)).toBe(true);
    });

    it("looks only at the animals of the loaded regions near the kart", () => {
      const props = [
        { type: 1, x: 150, y: 150, scale: 1, rotation: 0, hue: 0 },
        { type: 1, x: 900, y: 150, scale: 1, rotation: 0, hue: 1 },
        { type: 0, x: 160, y: 160, scale: 1, rotation: 0, hue: 0 },
      ];
      const island = {
        info: { propTypes: ["tree", "livestock"], region: 64, cell: 16 },
        region: (rx: number, ry: number) =>
          rx === 0 && ry === 0 ? { props } : undefined,
      } as unknown as Island;
      const seen = faunaAround(island, 100, 100, 0);
      expect(seen.map((s) => s.species)).toEqual(["mouton"]);
    });

    it("finds the mine's bats only when told they fly (hub-mine-bats.ts)", () => {
      const props = [
        { type: 0, x: 150, y: 150, scale: 0.6, rotation: 0, hue: 2 },
        { type: 0, x: 170, y: 150, scale: 0.6, rotation: 0, hue: 1 },
      ];
      const island = {
        info: { propTypes: ["bat"], region: 64, cell: 16 },
        region: (rx: number, ry: number) =>
          rx === 0 && ry === 0 ? { props } : undefined,
      } as unknown as Island;
      // (by night: the island's bat out, the mine's hung in the dark not)
      expect(faunaAround(island, 100, 100, 1).map((s) => s.at?.x)).toEqual([
        170,
      ]);
      expect(
        faunaAround(island, 100, 100, 0, (p) => p.x === 150).map((s) => s.at?.x)
      ).toEqual([150]);
    });
  });

  it("keeps the notebook in the browser, reloads it", () => {
    const p = place("frost-peak").points[0];
    carnet.observe(p.x, p.y, MOMENT, [
      { species: "crabe", variant: 1, key: "c" },
    ]);
    const saved = JSON.parse(localStorage.getItem(CARNET_STORAGE_KEY)!);
    expect(saved.places["frost-peak"].points).toEqual([0]);
    expect(saved.species["crabe"].variants).toEqual([1]);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: SILENT }],
    });
    const again = TestBed.inject(CarnetService);
    expect(again.placesFound()).toBe(1);
    expect(again.speciesFound()).toBe(1);
    expect(again.freshCount()).toBe(2);
    expect(again.places()["frost-peak"].at).toBeGreaterThan(0);
  });

  it("leaves alone a saved page it no longer has (Route des illusions, off the island)", () => {
    // (a save from before Gorge rouage: the place's page found and never opened, a
    // place's name of the map, an animal that is no more)
    const record = { at: 1, clock: "09:00", weather: "", fresh: true };
    localStorage.setItem(
      CARNET_STORAGE_KEY,
      JSON.stringify({
        places: {
          illusions: { ...record, points: [0] },
          "area-8": { ...record, points: [0, 3] },
          tina: { ...record, points: [0] },
        },
        species: { licorne: { ...record, count: 1, variants: [7] } },
      })
    );
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: SILENT }],
    });
    const again = TestBed.inject(CarnetService);
    expect(again.placesFound()).toBe(1);
    expect(again.speciesFound()).toBe(0);
    // (nothing to open for them: no badge left on for ever)
    expect(again.freshCount()).toBe(1);
    expect(
      Object.values(again.regionCounts()).reduce((n, r) => n + r.found, 0)
    ).toBe(1);
    // (the notebook goes on: a place found, the old pages kept as they were)
    const p = place("gorge-rouage").points[0];
    again.observe(p.x, p.y, MOMENT, []);
    expect(again.placesFound()).toBe(2);
    expect(CARNET_PLACES.some((c) => c.id === "illusions")).toBe(false);
    again.markSeen("illusions");
    expect(again.snapshot().places["illusions"].points).toEqual([0]);
    again.clearToasts();
  });

  it("counts the new pages until they are opened", () => {
    const a = place("village").points[0];
    carnet.observe(a.x, a.y, MOMENT, [
      { species: "cochon", variant: 0, key: "p" },
    ]);
    expect(carnet.freshCount()).toBe(2);
    carnet.markSeen("village");
    expect(carnet.freshPlaces()).toBe(0);
    expect(carnet.freshCount()).toBe(1);
    carnet.markSeen("cochon");
    expect(carnet.freshCount()).toBe(0);
  });

  it("imports, resets", () => {
    carnet.import({
      places: { tina: { at: 1, clock: "", weather: "", points: [0] } },
    });
    expect(carnet.placesFound()).toBe(1);
    carnet.import("nonsense");
    expect(carnet.placesFound()).toBe(0);
    carnet.import({
      places: { tina: { at: 1, clock: "", weather: "", points: [0] } },
    });
    carnet.reset();
    expect(carnet.snapshot()).toEqual({ places: {}, species: {}, hints: [] });
  });

  it("reads a rare animal's hint once, kept in the save", () => {
    expect(carnet.hintsRead().size).toBe(0);
    expect(carnet.readHint("renard-blanc")).toBe(true);
    expect(carnet.readHint("renard-blanc")).toBe(false);
    expect([...carnet.hintsRead()]).toEqual(["renard-blanc"]);
    expect(JSON.parse(localStorage.getItem(CARNET_STORAGE_KEY)!).hints).toEqual(
      ["renard-blanc"]
    );
    // (a place found after: the hints kept)
    const v = place("village").points[0];
    carnet.observe(v.x, v.y, MOMENT);
    expect(carnet.snapshot().hints).toEqual(["renard-blanc"]);
  });

  it("reads an older save without hints (none read), drops a broken list's junk", () => {
    carnet.import({ places: {}, species: {} });
    expect(carnet.snapshot().hints).toEqual([]);
    carnet.import({
      places: {},
      species: {},
      hints: ["renard-blanc", 3, null],
    });
    expect([...carnet.hintsRead()]).toEqual(["renard-blanc"]);
    carnet.import({ places: {}, species: {}, hints: "renard-blanc" });
    expect(carnet.hintsRead().size).toBe(0);
  });

  describe("rare animals", () => {
    const FOX = { species: "renard-blanc", variant: 0, key: "renard-blanc" };

    it("reads a hint once, kept in the save", () => {
      expect(carnet.hintsRead().has("renard-blanc")).toBe(false);
      expect(carnet.readHint("renard-blanc")).toBe(true);
      expect(carnet.readHint("renard-blanc")).toBe(false);
      expect(carnet.hintsRead().has("renard-blanc")).toBe(true);
      expect(
        JSON.parse(localStorage.getItem(CARNET_STORAGE_KEY)!).hints
      ).toEqual(["renard-blanc"]);
    });

    it("migrates a save from before the hints (none read), drops bad ones", () => {
      localStorage.setItem(
        CARNET_STORAGE_KEY,
        JSON.stringify({ places: {}, species: {} })
      );
      carnet.import(JSON.parse(localStorage.getItem(CARNET_STORAGE_KEY)!));
      expect(carnet.snapshot().hints).toEqual([]);
      carnet.import({ places: {}, species: {}, hints: ["renard-blanc", 3] });
      expect(carnet.snapshot().hints).toEqual(["renard-blanc"]);
      // (an animal seen later keeps the hints read)
      carnet.observe(0, 0, MOMENT, [FOX]);
      expect(carnet.snapshot().hints).toEqual(["renard-blanc"]);
    });

    it("tells the white fox in azure, counted apart from the animals", () => {
      const notices = TestBed.inject(NoticeService);
      carnet.observe(6950, 2500, MOMENT, [FOX]);
      const card = notices.shown()[0];
      expect(card).toEqual(
        expect.objectContaining({
          kind: "species",
          tone: "rare",
          eyebrow: "Animal rare découvert",
          name: "Renard blanc",
        })
      );
      expect(card.zone).toEqual(
        expect.objectContaining({
          name: "Animaux rares",
          places: { found: 0, total: 0 },
          animals: { found: 1, total: 18 },
          complete: false,
        })
      );
      expect(carnet.species()["renard-blanc"].weather).toBe("Beau temps");
      expect(carnet.speciesFound()).toBe(0);
      expect(carnet.speciesTotal).toBe(48);
      // (once)
      carnet.observe(6950, 2500, MOMENT, [FOX]);
      expect(notices.shown().length + notices.waitingCount()).toBe(2);
    });
  });

  it("measures only the grid's nearby cells", () => {
    const grid = new PlaceGrid(CARNET_PLACES);
    const v = place("village").points[0];
    expect(grid.near(v.x, v.y).map((h) => CARNET_PLACES[h.place].id)).toContain(
      "village"
    );
    expect(grid.near(14_000, 19_900)).toEqual([]);
  });
});

describe("Carnet de l'île : les photos des lieux", () => {
  it("gives every place its photo taken in the game, a large one, light enough (src/assets/img/carnet)", async () => {
    const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as {
      existsSync(path: string): boolean;
      readFileSync(path: string): Uint8Array;
    };
    const wrong = CARNET_PLACES.flatMap((place) => {
      const path = `src/${placeThumb(place.id)}`;
      if (!fs.existsSync(path)) {
        return [`${path} : absente`];
      }
      const file = fs.readFileSync(path);
      // (webp avec pertes, « VP8 » : sa largeur, sa hauteur, sur 14 bits chacune)
      const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
      const width = view.getUint16(26, true) & 0x3f_ff;
      const height = view.getUint16(28, true) & 0x3f_ff;
      return width === 1280 && height === 720 && file.length <= 160_000
        ? []
        : [`${path} : ${width} × ${height}, ${file.length} octets`];
    });
    expect(wrong, wrong.join("\n")).toEqual([]);
    // (une photo arrivée : sa ligne d'attente à retirer)
    for (const id of Object.keys(PLACE_PHOTOS_AWAITED)) {
      expect(fs.existsSync(`src/assets/img/carnet/${id}.webp`), id).toBe(false);
    }
  });

  it("gives every animal its picture, a light one (src/assets/img/carnet/faune)", async () => {
    const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as {
      existsSync(path: string): boolean;
      statSync(path: string): { size: number };
    };
    const wrong = CARNET_SPECIES.map((s) => `src/${speciesImage(s.id)}`).filter(
      (path) => !fs.existsSync(path) || fs.statSync(path).size > 60_000
    );
    expect(wrong, wrong.join("\n")).toEqual([]);
  });

  it("forgets an older save's photos, keeps its discoveries", () => {
    const carnet = TestBed.inject(CarnetService);
    const found = { at: 1, clock: "09:00", weather: "Pluie", points: [0] };
    carnet.import({
      places: { village: { ...found, photoAt: 5, retake: true } },
      species: {},
    });
    expect(carnet.places()["village"]).toEqual(found);
    carnet.reset();
  });
});
