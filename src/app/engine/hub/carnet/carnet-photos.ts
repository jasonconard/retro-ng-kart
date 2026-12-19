import { InjectionToken } from "@angular/core";

/**
 * The notebook's discovery photos (a place's, a species' id → its small picture, webp
 * or jpeg, ~20 KB), kept on the device in IndexedDB: not in the save (its JSON keeps
 * only their date, `photoAt`), not in its export.
 */
export interface CarnetPhotoStore {
  /** Every photo kept (its id → its picture) */
  all(): Promise<Map<string, Blob>>;
  put(id: string, photo: Blob): Promise<void>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

const DB_NAME = "retro-ng-kart.carnet-photos";
const STORE = "photos";

/** A request's result as a promise */
function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** A transaction's end as a promise */
function committed(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

/** The photos in the browser's IndexedDB (one store, keyed by the id) */
export function idbPhotoStore(factory: IDBFactory): CarnetPhotoStore {
  let opened: Promise<IDBDatabase> | null = null;
  const open = () => {
    opened ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) {
          request.result.createObjectStore(STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("IndexedDB bloquée"));
    }).catch((error: unknown) => {
      // (tried again next time: a private window, a full disk)
      opened = null;
      throw error;
    });
    return opened;
  };
  const write = async (
    change: (store: IDBObjectStore) => void
  ): Promise<void> => {
    const db = await open();
    const transaction = db.transaction(STORE, "readwrite");
    change(transaction.objectStore(STORE));
    await committed(transaction);
  };
  return {
    async all() {
      const db = await open();
      const store = db.transaction(STORE, "readonly").objectStore(STORE);
      const [keys, values] = await Promise.all([
        done(store.getAllKeys()),
        done(store.getAll()),
      ]);
      const photos = new Map<string, Blob>();
      keys.forEach((key, k) => {
        if (typeof key === "string" && values[k] instanceof Blob) {
          photos.set(key, values[k]);
        }
      });
      return photos;
    },
    put: (id, photo) => write((store) => store.put(photo, id)),
    remove: (id) => write((store) => store.delete(id)),
    clear: () => write((store) => store.clear()),
  };
}

/** The photos in memory (no IndexedDB: the tests, a browser without it) */
export function memoryPhotoStore(): CarnetPhotoStore {
  const photos = new Map<string, Blob>();
  return {
    all: () => Promise.resolve(new Map(photos)),
    put: (id, photo) => {
      photos.set(id, photo);
      return Promise.resolve();
    },
    remove: (id) => {
      photos.delete(id);
      return Promise.resolve();
    },
    clear: () => {
      photos.clear();
      return Promise.resolve();
    },
  };
}

/** Where the notebook keeps its photos (IndexedDB if the browser has it) */
export const CARNET_PHOTO_STORE = new InjectionToken<CarnetPhotoStore>(
  "CarnetPhotoStore",
  {
    providedIn: "root",
    factory: () =>
      typeof indexedDB === "undefined"
        ? memoryPhotoStore()
        : idbPhotoStore(indexedDB),
  }
);

/** The photo's size (px, 3:2: the notebook's page 372 × 252, its cards cropped) */
export const PHOTO_WIDTH = 360;
export const PHOTO_HEIGHT = 240;
/** Its quality (webp, else jpeg): ~20 KB */
const PHOTO_QUALITY = 0.8;

/**
 * A photo's pixels (RGBA, top row first, as read from its target) made into a small
 * picture: webp where the browser writes it, else jpeg (encoded off the frame by
 * the browser: convertToBlob, toBlob)
 */
export async function encodePhoto(
  pixels: ArrayLike<number>,
  width: number,
  height: number,
  /** Its rows bottom first (read upside down): turned over */
  flip = false
): Promise<Blob | null> {
  const data = new Uint8ClampedArray(width * height * 4);
  const row = width * 4;
  const source =
    pixels instanceof Uint8Array || pixels instanceof Uint8ClampedArray
      ? pixels
      : Uint8Array.from(pixels);
  for (let y = 0; y < height; y++) {
    const from = (flip ? height - 1 - y : y) * row;
    data.set(source.subarray(from, from + row), y * row);
  }
  // (opaque: the alpha the scene left ignored)
  for (let k = 3; k < data.length; k += 4) {
    data[k] = 255;
  }
  const image = new ImageData(data, width, height);
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d");
    if (!context) {
      return null;
    }
    context.putImageData(image, 0, 0);
    const webp = await canvas.convertToBlob({
      type: "image/webp",
      quality: PHOTO_QUALITY,
    });
    // (a browser without webp's writer gives a png: jpeg instead)
    return webp.type === "image/webp"
      ? webp
      : canvas.convertToBlob({ type: "image/jpeg", quality: PHOTO_QUALITY });
  }
  if (typeof document === "undefined") {
    return null;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")?.putImageData(image, 0, 0);
  const blob = (type: string) =>
    new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, type, PHOTO_QUALITY)
    );
  const webp = await blob("image/webp");
  return webp?.type === "image/webp" ? webp : blob("image/jpeg");
}

/** « Photo du 19 déc. à 23:56 » */
export function photoDate(at: number): string {
  const date = new Date(at);
  const day = date.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
  });
  const time = date.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `Photo du ${day} à ${time}`;
}
