import { Injectable, Injector, computed, inject, signal } from "@angular/core";
import {
  CARNET_COUNTED_SPECIES,
  CARNET_PLACES,
  CARNET_REGIONS,
  CARNET_SPECIES,
  CarnetPicto,
  CarnetPlace,
  CarnetRegionId,
} from "./carnet-catalog";
import {
  FaunaSighting,
  FaunaSpot,
  PlaceGrid,
  PlaceSpot,
} from "./carnet-detect";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";

export const CARNET_STORAGE_KEY = "retro-ng-kart.carnet.v1";
/** A toast's time on screen (ms) */
export const TOAST_TIME = 3000;
/** An animal's toast: longer (its rear-view mirror watched a while) */
export const ANIMAL_TOAST_TIME = 6500;
/** A place's: as long (its mirror on it too, hub-place-view.ts) */
export const PLACE_TOAST_TIME = ANIMAL_TOAST_TIME;

/** When and how a place or a species was found */
interface Found {
  /** Date (ms since 1970) */
  at: number;
  /** The island's clock then ("09:00"), its weather ("Pluie") */
  clock: string;
  weather: string;
  /** Not opened in the notebook yet (its « nouveau » badge) */
  fresh?: boolean;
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
}

/** The island's moment when something is found */
export interface CarnetMoment {
  clock: string;
  weather: string;
}

export type CarnetTab = "places" | "fauna";

/** A place's thumbnail */
export function placeThumb(id: string): string {
  return `assets/img/carnet/${id}.webp`;
}

/** A place's point found: where the mirror looks */
function placeSpot(place: CarnetPlace, point: number): PlaceSpot {
  const { x, y } = place.points[point];
  return { id: place.id, point, x, y, radius: place.radius };
}

function emptySave(): CarnetSave {
  return { places: {}, species: {} };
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
  readonly places = computed(() => this.state().places);
  readonly species = computed(() => this.state().species);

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
    for (const place of CARNET_PLACES) {
      counts[place.region].total++;
      if (places[place.id]) {
        counts[place.region].found++;
      }
    }
    return counts;
  });

  // ---- The toasts ----

  readonly toast = signal<CarnetToast | null>(null);
  private queue: CarnetToast[] = [];
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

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

  readonly tab = signal<CarnetTab>("places");
  /** The page open (a place's, a species' id), null: the grid */
  readonly openId = signal<string | null>(null);

  /**
   * The kart at (x, y) (map px), the animals near it: what is new written down and
   * told. Called by the hub 4 times a second while it drives.
   */
  observe(
    x: number,
    y: number,
    moment: CarnetMoment,
    animals: readonly FaunaSighting[] = []
  ) {
    const hits = this.grid.near(x, y);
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
      if (!record) {
        places = {
          ...places,
          [place.id]: { at: now, ...moment, points: [hit.point], fresh: true },
        };
        const found = CARNET_PLACES.filter((p) => places[p.id]);
        const regionDone = CARNET_PLACES.every(
          (p) => p.region !== place.region || places[p.id]
        );
        toasts.push({
          kind: "place",
          eyebrow: "Nouvelle découverte !",
          name: place.name,
          thumb: placeThumb(place.id),
          count: `${found.length} / ${CARNET_PLACES.length}`,
          regionDone,
          place: placeSpot(place, hit.point),
          time: PLACE_TOAST_TIME,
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
        toasts.push({
          kind: "species",
          eyebrow: kind.curiosity ? "Curiosité !" : "Nouvel animal !",
          name: kind.name,
          picto: kind.picto,
          count: kind.curiosity
            ? "bonus"
            : `${seen.length} / ${CARNET_COUNTED_SPECIES.length}`,
          at: animal.at,
          time: ANIMAL_TOAST_TIME,
        });
        continue;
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
          time: ANIMAL_TOAST_TIME,
        });
      }
    }

    if (places !== save.places || species !== save.species) {
      this.state.set({ places, species });
      this.save();
    }
    for (const toast of toasts) {
      this.tell(toast);
    }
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

  // ---- The save ----

  snapshot(): CarnetSave {
    return this.state();
  }

  import(saved: unknown) {
    this.state.set(CarnetService.valid(saved));
    this.save();
  }

  reset() {
    this.state.set(emptySave());
    this.save();
  }

  /** The toasts gone (the hub left) */
  clearToasts() {
    this.queue = [];
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.toast.set(null);
  }

  private tell(toast: CarnetToast) {
    this.queue.push(toast);
    if (!this.toastTimer) {
      this.next();
    }
  }

  private next() {
    const toast = this.queue.shift() ?? null;
    this.toast.set(toast);
    if (!toast) {
      this.toastTimer = null;
      return;
    }
    this.ding();
    this.toastTimer = setTimeout(() => this.next(), toast.time);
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
      places: save.places && typeof save.places === "object" ? save.places : {},
      species:
        save.species && typeof save.species === "object" ? save.species : {},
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
