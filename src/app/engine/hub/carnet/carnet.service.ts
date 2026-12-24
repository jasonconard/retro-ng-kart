import {
  Injectable,
  Injector,
  Signal,
  computed,
  inject,
  signal,
} from "@angular/core";
import {
  CARNET_COUNTED_SPECIES,
  CARNET_FAUNA_GROUPS,
  CARNET_PLACES,
  inRegion,
  CARNET_RARE_SPECIES,
  CARNET_REGIONS,
  CARNET_SPECIES,
  CarnetFaunaGroup,
  CarnetPicto,
  CarnetPlace,
  CarnetRegionId,
} from "./carnet-catalog";
import type { ZoneId } from "../progression/zone-progress";
import { countedInZone, speciesZones } from "./species-zones";
import { NoticeService, ZoneProgress } from "../notices/notice.service";
import {
  FaunaSighting,
  FaunaSpot,
  PlaceGrid,
  PlaceSpot,
} from "./carnet-detect";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { CARNET_PHOTO_STORE } from "./carnet-photos";

export const CARNET_STORAGE_KEY = "retro-ng-kart.carnet.v1";
/** A discovery's time on screen (ms): the pile's 4 s (notice.service.ts) */
export const TOAST_TIME = 4000;
export const ANIMAL_TOAST_TIME = TOAST_TIME;
export const PLACE_TOAST_TIME = TOAST_TIME;
/**
 * A photo asked again (« Reprendre la photo »): its next visit's view not asked again
 * for this long (ms) if its photo could not be taken (another notice on screen, a race)
 */
export const RETAKE_AGAIN = 20_000;

/**
 * The animals' groups by zone (a region's own animals: its counter in the cards; the
 * rare animals in none: their own counter, rareProgress)
 */
export const REGION_FAUNA: Record<CarnetRegionId, readonly CarnetFaunaGroup[]> =
  {
    ville: ["ville"],
    campagne: ["campagne"],
    sakura: ["prairie"],
    bambou: ["bambou"],
    nord: ["bois"],
    toundra: ["toundra"],
    montagne: ["montagne"],
    volcan: ["jungle"],
    basalte: ["basalte"],
    gres: ["gres"],
    desert: ["desert"],
    sud: ["gorge"],
    cote: ["cote"],
  };

/** The zone an animal's group belongs to (the rare animals: none) */
export function faunaRegion(
  group: CarnetFaunaGroup
): CarnetRegionId | undefined {
  return (Object.keys(REGION_FAUNA) as CarnetRegionId[]).find((region) =>
    REGION_FAUNA[region].includes(group)
  );
}

/** The rare animals' own progress (their discovery's card: « Animaux rares 1/1 ») */
export function rareProgress(save: Pick<CarnetSave, "species">): ZoneProgress {
  return {
    name:
      CARNET_FAUNA_GROUPS.find((g) => g.id === "rare")?.name.replace(
        /^✦ /,
        ""
      ) ?? "",
    places: { found: 0, total: 0 },
    animals: {
      found: CARNET_RARE_SPECIES.filter((kind) => save.species[kind.id]).length,
      total: CARNET_RARE_SPECIES.length,
    },
    fresh: "animals",
    // (never the golden « Zone complète ! »: its own azure card)
    complete: false,
  };
}

/**
 * The zone's progress as the former boss rule counted it (up to v0.1.59: each animal in
 * one zone, by its group): BossService's save only, once
 */
export function legacyZoneProgress(
  region: CarnetRegionId,
  save: Pick<CarnetSave, "places" | "species">
): ZoneProgress {
  return zoneProgress(
    region,
    save,
    null,
    CARNET_COUNTED_SPECIES.filter((kind) =>
      REGION_FAUNA[region].includes(kind.group)
    )
  );
}

/**
 * A zone's progress with this save: its places found, the animals living there seen (the
 * curiosities apart: species-zones.ts, as the Progression tab counts them), the count
 * just raised
 */
export function zoneProgress(
  region: CarnetRegionId,
  save: Pick<CarnetSave, "places" | "species">,
  fresh: ZoneProgress["fresh"],
  animals: readonly { id: string }[] = countedInZone(region)
): ZoneProgress {
  const places = CARNET_PLACES.filter((place) => inRegion(place, region));
  const placesFound = places.filter((place) => save.places[place.id]).length;
  const animalsFound = animals.filter((kind) => save.species[kind.id]).length;
  return {
    name: CARNET_REGIONS.find((r) => r.id === region)?.name ?? "",
    places: { found: placesFound, total: places.length },
    animals: { found: animalsFound, total: animals.length },
    fresh,
    complete: placesFound === places.length && animalsFound === animals.length,
  };
}

/** When and how a place or a species was found */
interface Found {
  /** Date (ms since 1970) */
  at: number;
  /** The island's clock then ("09:00"), its weather ("Pluie") */
  clock: string;
  weather: string;
  /** Not opened in the notebook yet (its « nouveau » badge) */
  fresh?: boolean;
  /**
   * Its discovery photo's date (ms; the picture itself on the device, IndexedDB:
   * carnet-photos.ts); none: its drawing (an older discovery)
   */
  photoAt?: number;
  /** « Reprendre la photo »: a new one taken at its next visit */
  retake?: boolean;
}

export interface PlaceRecord extends Found {
  /** Its points found (the lighthouses' stamps) */
  points: number[];
}

export interface SpeciesRecord extends Found {
  /** The animals seen (each one once) */
  ids: string[];
  /** Its colors seen (a collection's) */
  variants: number[];
}

export interface CarnetSave {
  places: Record<string, PlaceRecord>;
  species: Record<string, SpeciesRecord>;
  /** The rare animals' hints read (their species' ids: a stele's poem, hint-steles.ts) */
  hints: string[];
}

/** What is told when something is found (top centre, 6.5 s: its mirror watched) */
export interface CarnetToast {
  kind: "place" | "species";
  /** « Nouvelle découverte ! », « Nouvel animal ! »... */
  eyebrow: string;
  name: string;
  /** Its thumbnail (a place), its picto (a species) */
  thumb?: string;
  picto?: CarnetPicto;
  /** « 13 / 40 » */
  count: string;
  /** Its region completed by it */
  regionDone?: boolean;
  /** An animal's: where it is (the rear-view mirror aims at it) */
  at?: FaunaSpot;
  /** A place's: its point found (the rear-view mirror aims at it) */
  place?: PlaceSpot;
  /** Its time on screen (ms) */
  time: number;
  /** Its zone (its region; an animal's: its group's) */
  region?: CarnetRegionId;
  /** Its zone's progress (the card's two counters) */
  zone?: ZoneProgress;
  /** A rare animal's (its azure card in the pile) */
  rare?: boolean;
  /** Its photo to take (the place's, the species' id), its view settled */
  photo?: string;
  /** A photo taken again (« Nouvelle photo »: no count) */
  retake?: boolean;
}

/** The island's moment when something is found */
export interface CarnetMoment {
  clock: string;
  weather: string;
}

/**
 * Places whose photo is not taken yet in the game: another's, close to them, lent
 * meanwhile (to remove with their own <id>.webp)
 */
const LENT_PHOTOS: Readonly<Record<string, string>> = {
  "chapeau-bas": "champignons",
};

/** A place's thumbnail */
export function placeThumb(id: string): string {
  return `assets/img/carnet/${LENT_PHOTOS[id] ?? id}.webp`;
}

/** A photo taken again's card (« Nouvelle photo · Neon Harbour »): its view, no count */
function retakeToast(
  id: string,
  name: string,
  kind: CarnetToast["kind"],
  aim: Pick<CarnetToast, "place" | "at" | "picto">
): CarnetToast {
  return {
    kind,
    eyebrow: "Nouvelle photo",
    name,
    ...(kind === "place" ? { thumb: placeThumb(id) } : {}),
    ...aim,
    count: "",
    time: TOAST_TIME,
    photo: id,
    retake: true,
  };
}

/** A place's point found: where the mirror looks */
function placeSpot(place: CarnetPlace, point: number): PlaceSpot {
  const { x, y } = place.points[point];
  return { id: place.id, point, x, y, radius: place.radius };
}

/**
 * A save's records, their photo's fields checked (an older save: none, its drawings;
 * a wrong date, a wrong flag: dropped)
 */
function validPhotos<T extends Found>(
  records: Record<string, T>
): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [id, record] of Object.entries(records)) {
    if (!record || typeof record !== "object") {
      continue;
    }
    const next = { ...record };
    if (
      next.photoAt !== undefined &&
      !(typeof next.photoAt === "number" && next.photoAt > 0)
    ) {
      delete next.photoAt;
    }
    if (next.retake !== undefined && next.retake !== true) {
      delete next.retake;
    }
    out[id] = next;
  }
  return out;
}

/** A picture's URL for the page ("" where the browser makes none) */
function objectUrl(photo: Blob): string {
  return typeof URL.createObjectURL === "function"
    ? URL.createObjectURL(photo)
    : "";
}

function revoke(url: string | undefined) {
  if (url && typeof URL.revokeObjectURL === "function") {
    URL.revokeObjectURL(url);
  }
}

function emptySave(): CarnetSave {
  return { places: {}, species: {}, hints: [] };
}

/**
 * The island's notebook: what the kart has found (places, animals), kept in the
 * browser. The hub tells it where the kart is 4 times a second (observe): a place
 * within its radius, an animal near, are written down, a toast tells it.
 */
@Injectable({ providedIn: "root" })
export class CarnetService {
  private injector = inject(Injector);
  private readonly grid = new PlaceGrid(CARNET_PLACES);

  private readonly state = signal<CarnetSave>(CarnetService.load());
  /** Un animal rare rencontré pour la première fois (ses pièces : la progression) */
  onRareFound: ((name: string) => void) | null = null;
  readonly places = computed(() => this.state().places);
  readonly species = computed(() => this.state().species);
  /** The rare animals' hints read (their species' ids) */
  readonly hintsRead: Signal<ReadonlySet<string>> = computed(
    () => new Set(this.state().hints)
  );

  /** Places found / in all */
  readonly placesFound = computed(
    () => CARNET_PLACES.filter((place) => this.state().places[place.id]).length
  );
  readonly placesTotal = CARNET_PLACES.length;
  /** Species seen / in all (the curiosities apart) */
  readonly speciesFound = computed(
    () =>
      CARNET_COUNTED_SPECIES.filter((s) => this.state().species[s.id]).length
  );
  readonly speciesTotal = CARNET_COUNTED_SPECIES.length;

  /**
   * Found, not opened yet: the pause's badge, the gold dot. Of the notebook's own
   * pages only: a page saved that it no longer has (a place taken off the island,
   * Route des illusions) is left alone, never counted (it could not be opened)
   */
  readonly freshPlaces = computed(
    () =>
      CARNET_PLACES.filter((place) => this.state().places[place.id]?.fresh)
        .length
  );
  readonly freshSpecies = computed(
    () => CARNET_SPECIES.filter((s) => this.state().species[s.id]?.fresh).length
  );
  readonly freshCount = computed(
    () => this.freshPlaces() + this.freshSpecies()
  );

  /** Per region: found, in all */
  readonly regionCounts = computed(() => {
    const places = this.state().places;
    const counts = {} as Record<
      CarnetRegionId,
      { found: number; total: number }
    >;
    for (const region of CARNET_REGIONS) {
      counts[region.id] = { found: 0, total: 0 };
    }
    for (const place of CARNET_PLACES.filter((one) => !one.apart)) {
      counts[place.region].total++;
      if (places[place.id]) {
        counts[place.region].found++;
      }
    }
    return counts;
  });

  // ---- The toasts ----

  private readonly notices = inject(NoticeService);
  /** The newest discovery on screen (the pointer by the kart aims at it) */
  readonly toast = this.notices.discovery;

  /**
   * The animals' and places' rear-view mirror: on (the hub's profile draws it), and where on the
   * screen it goes (the toast's frame, set by it; the hub draws into its box)
   */
  readonly mirror = signal(false);
  mirrorSlot: HTMLElement | null = null;
  /**
   * An animal's toast, a place's: the triangle by the kart pointing at it (its element, set by
   * carnet-pointer.component.ts; the hub moves and turns it each frame)
   */
  pointerSlot: HTMLElement | null = null;

  // ---- The notebook's screen (kept while the map shows a place) ----

  /** The zone open in the Progression tab, null: the zones' cards */
  readonly zone = signal<ZoneId | null>(null);
  /** The page open (a place's, a species' id), null: the grid */
  readonly openId = signal<string | null>(null);

  /**
   * The kart at (x, y) (map px), the animals near it: what is new written down and
   * told. Called by the hub 4 times a second while it drives (`h`: the kart's height).
   */
  observe(
    x: number,
    y: number,
    moment: CarnetMoment,
    animals: readonly FaunaSighting[] = [],
    h?: number
  ) {
    const hits = this.grid.near(x, y, h);
    if (hits.length === 0 && animals.length === 0) {
      return;
    }
    const save = this.state();
    let places = save.places;
    let species = save.species;
    const toasts: CarnetToast[] = [];
    const now = Date.now();

    for (const hit of hits) {
      const place = CARNET_PLACES[hit.place];
      const record = places[place.id];
      // (its photo asked again: taken now, this visit's view)
      if (record?.retake && this.askRetake(place.id, now)) {
        toasts.push(
          retakeToast(place.id, place.name, "place", {
            place: placeSpot(place, hit.point),
          })
        );
      }
      if (!record) {
        places = {
          ...places,
          [place.id]: { at: now, ...moment, points: [hit.point], fresh: true },
        };
        const found = CARNET_PLACES.filter((p) => places[p.id]);
        const regionDone =
          !place.apart &&
          CARNET_PLACES.every(
            (p) => !inRegion(p, place.region) || places[p.id]
          );
        toasts.push({
          kind: "place",
          eyebrow: "Lieu découvert",
          name: place.name,
          thumb: placeThumb(place.id),
          count: `${found.length} / ${CARNET_PLACES.length}`,
          regionDone,
          place: placeSpot(place, hit.point),
          region: place.region,
          time: PLACE_TOAST_TIME,
          photo: place.id,
        });
      } else if (!record.points.includes(hit.point)) {
        places = {
          ...places,
          [place.id]: {
            ...record,
            points: [...record.points, hit.point],
            fresh: record.fresh || place.stamps,
          },
        };
        if (place.stamps) {
          toasts.push({
            kind: "place",
            eyebrow: "Nouveau tampon !",
            name: `${place.name} · ${place.points[hit.point].name ?? ""}`,
            thumb: placeThumb(place.id),
            count: `${record.points.length + 1} / ${place.points.length}`,
            place: placeSpot(place, hit.point),
            time: PLACE_TOAST_TIME,
          });
        }
      }
    }

    const rares: string[] = [];
    for (const animal of animals) {
      const kind = CARNET_SPECIES.find((s) => s.id === animal.species);
      if (!kind) {
        continue;
      }
      const record = species[kind.id];
      if (!record) {
        species = {
          ...species,
          [kind.id]: {
            at: now,
            ...moment,
            ids: [animal.key],
            variants: [animal.variant],
            fresh: true,
          },
        };
        const seen = CARNET_COUNTED_SPECIES.filter((s) => species[s.id]);
        if (kind.group === "rare") {
          // (a rare animal: its azure card, its own count)
          const rare = CARNET_RARE_SPECIES.filter((s) => species[s.id]);
          rares.push(kind.name);
          toasts.push({
            kind: "species",
            eyebrow: "Animal rare découvert",
            name: kind.name,
            picto: kind.picto,
            count: `${rare.length} / ${CARNET_RARE_SPECIES.length}`,
            at: animal.at,
            time: ANIMAL_TOAST_TIME,
            rare: true,
            photo: kind.id,
          });
          continue;
        }
        toasts.push({
          kind: "species",
          eyebrow: kind.curiosity ? "Curiosité !" : "Animal découvert",
          name: kind.name,
          picto: kind.picto,
          count: kind.curiosity
            ? "bonus"
            : `${seen.length} / ${CARNET_COUNTED_SPECIES.length}`,
          at: animal.at,
          region: speciesZones(kind)[0],
          time: ANIMAL_TOAST_TIME,
          photo: kind.id,
        });
        continue;
      }
      // (its photo asked again: this animal seen, its view)
      if (record.retake && this.askRetake(kind.id, now)) {
        toasts.push(
          retakeToast(kind.id, kind.name, "species", {
            picto: kind.picto,
            at: animal.at,
          })
        );
      }
      const newOne = !record.ids.includes(animal.key);
      const newColor =
        kind.variants.length > 0 && !record.variants.includes(animal.variant);
      if (!newOne && !newColor) {
        continue;
      }
      species = {
        ...species,
        [kind.id]: {
          ...record,
          ids: newOne ? [...record.ids, animal.key] : record.ids,
          variants: newColor
            ? [...record.variants, animal.variant]
            : record.variants,
          fresh: record.fresh || newColor,
        },
      };
      if (newColor) {
        toasts.push({
          kind: "species",
          eyebrow: "Nouvelle couleur !",
          name: `${kind.name} · ${kind.variants[animal.variant]?.name ?? ""}`,
          picto: kind.picto,
          count: `${record.variants.length + 1} / ${kind.variants.length}`,
          at: animal.at,
          region: speciesZones(kind)[0],
          time: ANIMAL_TOAST_TIME,
        });
      }
    }

    if (places !== save.places || species !== save.species) {
      this.state.set({ ...save, places, species });
      this.save();
    }
    const after = { ...save, places, species };
    for (const toast of toasts) {
      this.tell(toast, after);
    }
    for (const name of rares) {
      this.onRareFound?.(name);
    }
  }

  // ---- The discovery photos (carnet-photos.ts) ----

  private readonly photoStore = inject(CARNET_PHOTO_STORE);
  /** The photos kept on the device: an id → its picture's URL (loaded at the start) */
  private readonly photoUrls = signal<Readonly<Record<string, string>>>({});
  /** The photos asked again, when their view was last asked (ms) */
  private readonly retakeAsked = new Map<string, number>();
  /** The photos loaded from the device (the tests wait for it) */
  readonly photosLoaded: Promise<void>;

  constructor() {
    this.photosLoaded = this.loadPhotos();
  }

  /** Its discovery photo's URL (a place's, a species' id), null: its drawing */
  photo(id: string): string | null {
    const record = this.recordOf(id);
    return (record?.photoAt && this.photoUrls()[id]) || null;
  }

  /** « Reprendre la photo »: a new one at its next visit (the old one kept meanwhile) */
  retakePhoto(id: string) {
    this.retakeAsked.delete(id);
    this.patch(id, { retake: true });
  }

  /** « Garder celle-ci »: the photo asked again no longer */
  keepPhoto(id: string) {
    this.patch(id, { retake: undefined });
  }

  /**
   * A discovery's photo taken (the hub's view of it, encoded): kept on the device, shown
   * in the notebook in place of its drawing (or of its older photo), its date saved
   */
  async storePhoto(id: string, photo: Blob): Promise<boolean> {
    if (!this.recordOf(id)) {
      return false;
    }
    try {
      await this.photoStore.put(id, photo);
    } catch {
      // (no room, a private window: shown for the session)
    }
    // (the record may have gone meanwhile: the notebook reset)
    if (!this.recordOf(id)) {
      return false;
    }
    this.patch(id, { photoAt: Date.now(), retake: undefined });
    this.retakeAsked.delete(id);
    const url = objectUrl(photo);
    this.photoUrls.update((urls) => {
      revoke(urls[id]);
      return url ? { ...urls, [id]: url } : urls;
    });
    return true;
  }

  /** The photos of the save's discoveries read from the device */
  private async loadPhotos() {
    let photos: Map<string, Blob>;
    try {
      photos = await this.photoStore.all();
    } catch {
      return;
    }
    const urls: Record<string, string> = {};
    for (const [id, photo] of photos) {
      const url = this.recordOf(id)?.photoAt ? objectUrl(photo) : "";
      if (url) {
        urls[id] = url;
      }
    }
    this.photoUrls.update((before) => {
      // (one taken while they were read: the newer kept)
      for (const [id, url] of Object.entries(before)) {
        revoke(urls[id]);
        urls[id] = url;
      }
      return urls;
    });
  }

  /**
   * A place's photo taken again now (hubDebug.photo): its view from the kart at (x, y),
   * its nearest point; no id: the nearest place found. A species': at its next sighting
   */
  photoNow(id: string | null, x: number, y: number): string {
    const save = this.state();
    const distance = (place: CarnetPlace) =>
      Math.min(...place.points.map((p) => Math.hypot(p.x - x, p.y - y)));
    const place = id
      ? CARNET_PLACES.find((p) => p.id === id)
      : CARNET_PLACES.filter((p) => save.places[p.id]).sort(
          (a, b) => distance(a) - distance(b)
        )[0];
    if (!place) {
      if (id && save.species[id]) {
        this.retakePhoto(id);
        return `${id} : nouvelle photo à sa prochaine rencontre`;
      }
      return id ? `inconnu ou pas encore vu : ${id}` : "aucun lieu découvert";
    }
    if (!save.places[place.id]) {
      return `lieu pas encore découvert : ${place.id}`;
    }
    const point = place.points.reduce(
      (best, p, k) =>
        Math.hypot(p.x - x, p.y - y) <
        Math.hypot(place.points[best].x - x, place.points[best].y - y)
          ? k
          : best,
      0
    );
    this.retakeAsked.set(place.id, Date.now());
    this.tell(
      retakeToast(place.id, place.name, "place", {
        place: placeSpot(place, point),
      }),
      save
    );
    return `${place.id} : photo dans ${Math.round(distance(place))} px de vue`;
  }

  /** A photo asked again: its view asked now, unless asked a moment ago */
  private askRetake(id: string, now: number): boolean {
    const last = this.retakeAsked.get(id);
    if (last !== undefined && now - last < RETAKE_AGAIN) {
      return false;
    }
    this.retakeAsked.set(id, now);
    return true;
  }

  /** A place's or a species' record */
  private recordOf(id: string): PlaceRecord | SpeciesRecord | undefined {
    const save = this.state();
    return save.places[id] ?? save.species[id];
  }

  /** A record changed (a place's or a species'), the save written */
  private patch(id: string, change: Partial<Found>) {
    const save = this.state();
    const clean = <T extends Found>(record: T): T => {
      const next = { ...record, ...change };
      for (const key of Object.keys(change) as (keyof Found)[]) {
        if (change[key] === undefined) {
          delete next[key];
        }
      }
      return next;
    };
    if (save.places[id]) {
      this.state.set({
        ...save,
        places: { ...save.places, [id]: clean(save.places[id]) },
      });
    } else if (save.species[id]) {
      this.state.set({
        ...save,
        species: { ...save.species, [id]: clean(save.species[id]) },
      });
    } else {
      return;
    }
    this.save();
  }

  /** A page opened: no longer new */
  markSeen(id: string) {
    const save = this.state();
    if (save.places[id]?.fresh) {
      this.state.set({
        ...save,
        places: { ...save.places, [id]: { ...save.places[id], fresh: false } },
      });
      this.save();
    } else if (save.species[id]?.fresh) {
      this.state.set({
        ...save,
        species: {
          ...save.species,
          [id]: { ...save.species[id], fresh: false },
        },
      });
      this.save();
    }
  }

  /**
   * A rare animal's hint read (a stele's poem): written down the first time (true),
   * already there after (false)
   */
  readHint(speciesId: string): boolean {
    const save = this.state();
    if (save.hints.includes(speciesId)) {
      return false;
    }
    this.state.set({ ...save, hints: [...save.hints, speciesId] });
    this.save();
    return true;
  }

  // ---- The save ----

  snapshot(): CarnetSave {
    return this.state();
  }

  /** A save read (its photos not in it: the device's kept for its discoveries) */
  import(saved: unknown) {
    this.state.set(CarnetService.valid(saved));
    this.save();
    this.dropPhotoUrls();
    void this.loadPhotos();
  }

  reset() {
    this.state.set(emptySave());
    this.save();
    this.dropPhotoUrls();
    this.retakeAsked.clear();
    void this.photoStore.clear().catch(() => undefined);
  }

  private dropPhotoUrls() {
    for (const url of Object.values(this.photoUrls())) {
      revoke(url);
    }
    this.photoUrls.set({});
  }

  /** The toasts gone (the hub left) */
  clearToasts() {
    this.notices.clear();
  }

  /** A discovery in the pile, its zone's progress with it */
  private tell(toast: CarnetToast, save: CarnetSave) {
    if (toast.retake) {
      // (a small card: its name, no count, no chime)
      this.notices.push({
        kind: toast.kind,
        eyebrow: toast.eyebrow,
        name: toast.name,
        waiting: `Nouvelle photo : ${toast.name}`,
        toast,
        time: toast.time,
      });
      return;
    }
    if (toast.rare) {
      const zone = rareProgress(save);
      this.notices.push({
        kind: toast.kind,
        tone: "rare",
        eyebrow: toast.eyebrow,
        name: toast.name,
        waiting: `Animal rare : ${toast.name}`,
        zone,
        toast: { ...toast, zone },
        time: toast.time,
      });
      this.ding();
      return;
    }
    const region = toast.region;
    const newOne =
      toast.eyebrow === "Lieu découvert" ||
      toast.eyebrow === "Animal découvert";
    const zone = region
      ? zoneProgress(
          region,
          save,
          newOne ? (toast.kind === "place" ? "places" : "animals") : null
        )
      : undefined;
    const full: CarnetToast = { ...toast, zone };
    const complete = !!zone?.complete && newOne;
    this.notices.push({
      kind: toast.kind,
      eyebrow: complete ? "Zone complète !" : toast.eyebrow,
      name: complete && zone ? zone.name : toast.name,
      waiting: `${toast.kind === "place" ? "Lieu" : "Animal"} : ${toast.name}`,
      zone,
      toast: full,
      time: toast.time,
    });
    this.ding();
  }

  /** A small chime (the menus' one) */
  private ding() {
    try {
      this.injector.get(MenuSfxService).play("confirm");
    } catch {
      // (no sound: nothing)
    }
  }

  private save() {
    try {
      localStorage.setItem(CARNET_STORAGE_KEY, JSON.stringify(this.state()));
    } catch {
      // (private browsing: kept for the session)
    }
  }

  private static valid(saved: unknown): CarnetSave {
    const save = saved as Partial<CarnetSave> | null;
    if (!save || typeof save !== "object") {
      return emptySave();
    }
    return {
      places:
        save.places && typeof save.places === "object"
          ? validPhotos(save.places)
          : {},
      species:
        save.species && typeof save.species === "object"
          ? validPhotos(save.species)
          : {},
      // (an older save: none read)
      hints: Array.isArray(save.hints)
        ? save.hints.filter((id): id is string => typeof id === "string")
        : [],
    };
  }

  private static load(): CarnetSave {
    try {
      return CarnetService.valid(
        JSON.parse(localStorage.getItem(CARNET_STORAGE_KEY) ?? "null")
      );
    } catch {
      return emptySave();
    }
  }
}
