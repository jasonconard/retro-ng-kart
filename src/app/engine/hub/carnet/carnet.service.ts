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

export const CARNET_STORAGE_KEY = "retro-ng-kart.carnet.v1";
/** A discovery's time on screen (ms): the pile's 4 s (notice.service.ts) */
export const TOAST_TIME = 4000;
export const ANIMAL_TOAST_TIME = TOAST_TIME;
export const PLACE_TOAST_TIME = TOAST_TIME;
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
}

/** The island's moment when something is found */
export interface CarnetMoment {
  clock: string;
  weather: string;
}

/**
 * Les lieux dont la photo reste à prendre (carnet/<id>.webp, 1 280 × 720), et celle
 * montrée en attendant. La photo prise : retirer sa ligne (carnet.service.spec.ts y veille)
 */
export const PLACE_PHOTOS_AWAITED: Readonly<Record<string, string>> = {
  riviera: "retro-city",
};

/** A place's picture (taken in the game, the same for every player) */
export function placeThumb(id: string): string {
  return `assets/img/carnet/${PLACE_PHOTOS_AWAITED[id] ?? id}.webp`;
}

/** A place's point found: where the mirror looks */
function placeSpot(place: CarnetPlace, point: number): PlaceSpot {
  const { x, y } = place.points[point];
  return { id: place.id, point, x, y, radius: place.radius };
}

/**
 * An animal's picture (taken in the game, on the island, at its best: the same for
 * every player), shown once it is found
 */
export function speciesImage(id: string): string {
  return `assets/img/carnet/faune/${id}.webp`;
}

/** A save's records (an older one: its photo's fields, no longer used, dropped) */
function validRecords<T extends Found>(
  records: Record<string, T>
): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [id, record] of Object.entries(records)) {
    if (!record || typeof record !== "object") {
      continue;
    }
    const next: T & { photoAt?: unknown; retake?: unknown } = { ...record };
    delete next.photoAt;
    delete next.retake;
    out[id] = next;
  }
  return out;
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

  /** A save read */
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
    this.notices.clear();
  }

  /** A discovery in the pile, its zone's progress with it */
  private tell(toast: CarnetToast, save: CarnetSave) {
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
          ? validRecords(save.places)
          : {},
      species:
        save.species && typeof save.species === "object"
          ? validRecords(save.species)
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
