import { TestBed } from "@angular/core/testing";
import { AudioService } from "../../services/audio.service";
import { CARNET_PLACES } from "./carnet-catalog";
import {
  CARNET_STORAGE_KEY,
  CarnetService,
  RETAKE_AGAIN,
} from "./carnet.service";
import {
  CARNET_PHOTO_STORE,
  CarnetPhotoStore,
  PHOTO_HEIGHT,
  PHOTO_WIDTH,
  idbPhotoStore,
  memoryPhotoStore,
  photoDate,
} from "./carnet-photos";
import { NoticeService } from "../notices/notice.service";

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

/**
 * A small IndexedDB (one database, its object stores as maps), its requests answered
 * on the next task as the browser's: enough for carnet-photos.ts
 */
function fakeIndexedDb(): IDBFactory {
  const stores = new Map<string, Map<IDBValidKey, unknown>>();
  const later = (fn: () => void) => setTimeout(fn, 0);
  const request = <T>(result: () => T) => {
    const req = {} as {
      result: T;
      error: null;
      onsuccess: (() => void) | null;
      onerror: (() => void) | null;
    };
    later(() => {
      req.result = result();
      req.onsuccess?.();
    });
    return req;
  };
  const db = {
    objectStoreNames: { contains: (name: string) => stores.has(name) },
    createObjectStore: (name: string) => stores.set(name, new Map()),
    transaction: (name: string) => {
      const map = stores.get(name)!;
      const tx = {
        oncomplete: null as (() => void) | null,
        onerror: null,
        onabort: null,
        objectStore: () => ({
          put: (value: unknown, key: IDBValidKey) =>
            request(() => map.set(key, value)),
          delete: (key: IDBValidKey) => request(() => map.delete(key)),
          clear: () => request(() => map.clear()),
          getAll: () => request(() => [...map.values()]),
          getAllKeys: () => request(() => [...map.keys()]),
        }),
      };
      later(() => later(() => tx.oncomplete?.()));
      return tx;
    },
  };
  return {
    open: () => {
      const req = {} as {
        result: typeof db;
        onupgradeneeded: (() => void) | null;
        onsuccess: (() => void) | null;
      };
      later(() => {
        req.result = db;
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  } as unknown as IDBFactory;
}

describe("Photos du carnet", () => {
  describe("their store on the device", () => {
    it("keeps, reads, replaces and drops them in IndexedDB by id", async () => {
      const store = idbPhotoStore(fakeIndexedDb());
      const a = new Blob(["a"], { type: "image/webp" });
      const b = new Blob(["bb"], { type: "image/webp" });
      await store.put("village", a);
      await store.put("mouton", b);
      expect([...(await store.all()).keys()].sort()).toEqual([
        "mouton",
        "village",
      ]);
      await store.put("village", b);
      expect((await store.all()).get("village")).toBe(b);
      await store.remove("mouton");
      expect([...(await store.all()).keys()]).toEqual(["village"]);
      await store.clear();
      expect((await store.all()).size).toBe(0);
    });

    it("is 3:2 and small (the notebook's page 372 × 252)", () => {
      expect(PHOTO_WIDTH / PHOTO_HEIGHT).toBeCloseTo(1.5, 5);
      expect(PHOTO_WIDTH * PHOTO_HEIGHT).toBeLessThanOrEqual(90_000);
    });

    it("dates them « Photo du 19 déc. à 23:56 »", () => {
      expect(photoDate(new Date(2026, 11, 19, 23, 56).getTime())).toBe(
        "Photo du 19 déc. à 23:56"
      );
    });
  });

  describe("in the notebook", () => {
    let carnet: CarnetService;
    let store: CarnetPhotoStore;
    let notices: NoticeService;
    let urls = 0;

    const setUp = () => {
      TestBed.configureTestingModule({
        providers: [
          { provide: AudioService, useValue: SILENT },
          { provide: CARNET_PHOTO_STORE, useValue: store },
        ],
      });
      carnet = TestBed.inject(CarnetService);
      notices = TestBed.inject(NoticeService);
    };

    beforeEach(() => {
      localStorage.clear();
      store = memoryPhotoStore();
      urls = 0;
      vi.stubGlobal("URL", {
        ...URL,
        createObjectURL: () => `blob:photo-${++urls}`,
        revokeObjectURL: () => undefined,
      });
    });

    afterEach(() => {
      carnet?.clearToasts();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    });

    it("asks a photo of a place, of an animal, at their discovery", () => {
      setUp();
      const village = place("village").points[0];
      carnet.observe(village.x, village.y, MOMENT);
      expect(carnet.toast()?.photo).toBe("village");
      carnet.clearToasts();
      carnet.observe(0, 0, MOMENT, [
        { species: "mouton", variant: 0, key: "a" },
      ]);
      expect(carnet.toast()?.photo).toBe("mouton");
      // (a new color, a new stamp: no photo)
      carnet.clearToasts();
      carnet.observe(0, 0, MOMENT, [
        { species: "papillon", variant: 1, key: "a" },
      ]);
      carnet.clearToasts();
      carnet.observe(0, 0, MOMENT, [
        { species: "papillon", variant: 2, key: "b" },
      ]);
      expect(carnet.toast()?.eyebrow).toBe("Nouvelle couleur !");
      expect(carnet.toast()?.photo).toBeUndefined();
    });

    it("keeps the photo taken on the device, its date in the save only", async () => {
      setUp();
      const village = place("village").points[0];
      carnet.observe(village.x, village.y, MOMENT);
      expect(carnet.photo("village")).toBeNull();
      const photo = new Blob(["webp"], { type: "image/webp" });
      expect(await carnet.storePhoto("village", photo)).toBe(true);
      expect(carnet.photo("village")).toBe("blob:photo-1");
      expect((await store.all()).get("village")).toBe(photo);
      const saved = JSON.parse(localStorage.getItem(CARNET_STORAGE_KEY)!);
      expect(saved.places.village.photoAt).toBeGreaterThan(0);
      // (the picture itself never in the save, nor in its export)
      expect(JSON.stringify(carnet.snapshot())).not.toContain("blob:");
      // (nothing found: no photo kept)
      expect(await carnet.storePhoto("tina", photo)).toBe(false);
    });

    it("reads its photos back from the device on the next start", async () => {
      const village = place("village").points[0];
      setUp();
      carnet.observe(village.x, village.y, MOMENT);
      await carnet.storePhoto("village", new Blob(["x"]));
      // (a photo kept for a discovery the save no longer dates: not shown)
      await store.put("tina", new Blob(["y"]));
      TestBed.resetTestingModule();
      setUp();
      await carnet.photosLoaded;
      expect(carnet.photo("village")).toMatch(/^blob:photo-/);
      expect(carnet.photo("tina")).toBeNull();
    });

    it("keeps an older save's discoveries on their drawings (migration)", async () => {
      localStorage.setItem(
        CARNET_STORAGE_KEY,
        JSON.stringify({
          places: {
            village: { at: 1, clock: "09:00", weather: "", points: [0] },
            tina: {
              at: 1,
              clock: "09:00",
              weather: "",
              points: [0],
              photoAt: "hier",
              retake: "oui",
            },
            phares: {
              at: 1,
              clock: "09:00",
              weather: "",
              points: [0],
              photoAt: 5,
              retake: true,
            },
          },
          species: {},
        })
      );
      await store.put("village", new Blob(["x"]));
      setUp();
      await carnet.photosLoaded;
      const places = carnet.places();
      expect(places["village"].photoAt).toBeUndefined();
      expect(carnet.photo("village")).toBeNull();
      expect("photoAt" in places["tina"]).toBe(false);
      expect("retake" in places["tina"]).toBe(false);
      expect(places["phares"].photoAt).toBe(5);
      expect(places["phares"].retake).toBe(true);
    });

    it("takes it again at the next visit of a place, once; « Garder celle-ci » cancels", async () => {
      vi.useFakeTimers();
      setUp();
      const village = place("village").points[0];
      carnet.observe(village.x, village.y, MOMENT);
      await carnet.storePhoto("village", new Blob(["old"]));
      carnet.clearToasts();

      carnet.retakePhoto("village");
      expect(carnet.places()["village"].retake).toBe(true);
      carnet.keepPhoto("village");
      expect("retake" in carnet.places()["village"]).toBe(false);
      carnet.observe(village.x, village.y, MOMENT);
      expect(carnet.toast()).toBeNull();

      carnet.retakePhoto("village");
      carnet.observe(village.x, village.y, MOMENT);
      const toast = carnet.toast();
      expect(toast?.eyebrow).toBe("Nouvelle photo");
      expect(toast?.name).toBe(place("village").name);
      expect(toast?.retake).toBe(true);
      expect(toast?.photo).toBe("village");
      expect(toast?.place?.id).toBe("village");
      // (a small card: no count, no zone)
      const card = notices.shown()[0];
      expect(card.zone).toBeUndefined();
      expect(card.gain).toBeUndefined();
      // (still near: not asked again a moment later)
      carnet.observe(village.x, village.y, MOMENT);
      expect(notices.shown().length + notices.waitingCount()).toBe(1);

      // (its photo taken: the new one shown, asked no more)
      const before = carnet.photo("village");
      await carnet.storePhoto("village", new Blob(["new"]));
      expect(carnet.photo("village")).not.toBe(before);
      expect("retake" in carnet.places()["village"]).toBe(false);
      carnet.clearToasts();
      vi.advanceTimersByTime(RETAKE_AGAIN + 1);
      carnet.observe(village.x, village.y, MOMENT);
      expect(carnet.toast()).toBeNull();
    });

    it("asks it again later if it could not be taken", () => {
      vi.useFakeTimers();
      setUp();
      const village = place("village").points[0];
      carnet.observe(village.x, village.y, MOMENT);
      carnet.clearToasts();
      carnet.retakePhoto("village");
      carnet.observe(village.x, village.y, MOMENT);
      carnet.clearToasts();
      vi.advanceTimersByTime(RETAKE_AGAIN + 1);
      carnet.observe(village.x, village.y, MOMENT);
      expect(carnet.toast()?.eyebrow).toBe("Nouvelle photo");
    });

    it("takes an animal's again when it is seen again (the white fox too)", () => {
      setUp();
      const at = { x: 120, y: 340, prop: "livestock", scale: 1.2 };
      for (const species of ["mouton", "renard-blanc"]) {
        carnet.observe(0, 0, MOMENT, [{ species, variant: 0, key: "a", at }]);
        carnet.clearToasts();
        carnet.retakePhoto(species);
        carnet.observe(0, 0, MOMENT, [{ species, variant: 0, key: "a", at }]);
        const toast = carnet.toast();
        expect(toast?.eyebrow).toBe("Nouvelle photo");
        expect(toast?.photo).toBe(species);
        expect(toast?.at).toEqual(at);
        expect(toast?.rare).toBeUndefined();
        carnet.clearToasts();
      }
    });

    it("forgets the photos with the notebook (reset), keeps them out of an import", async () => {
      setUp();
      const village = place("village").points[0];
      carnet.observe(village.x, village.y, MOMENT);
      await carnet.storePhoto("village", new Blob(["x"]));
      const exported = carnet.snapshot();
      carnet.reset();
      await Promise.resolve();
      expect(carnet.photo("village")).toBeNull();
      expect((await store.all()).size).toBe(0);
      // (a save imported: its photos' dates kept, no picture on this device)
      carnet.import(exported);
      await carnet.photosLoaded;
      expect(carnet.places()["village"].photoAt).toBeGreaterThan(0);
      expect(carnet.photo("village")).toBeNull();
    });
  });
});
