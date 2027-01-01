import { Injectable, computed, inject, signal } from "@angular/core";
import { BOSSES_STORAGE_KEY } from "../../hub/boss/boss-catalog";
import { CARNET_PLACES, CarnetRegionId } from "../../hub/carnet/carnet-catalog";
import { CarnetService } from "../../hub/carnet/carnet.service";
import { loadRecords } from "../../hub/race/race-rewards";
import {
  MUSIC_TRACKS,
  MusicTrack,
  RACE_THEMES,
  trackOf,
  trackOfFile,
  trackOfZone,
} from "./music-catalog";
import { RACE_MUSICS } from "../race-music";

export const MUSIC_STORAGE_KEY = "retro-ng-kart.musiques.v1";

/** Le jour, la nuit, ou comme pendant un défi (les airs de balade seulement) */
export type MusicVersion = "day" | "night" | "fast";
const VERSIONS: ReadonlySet<unknown> = new Set<MusicVersion>([
  "day",
  "night",
  "fast",
]);

/** Ce qui se garde : les morceaux entendus, les favoris, les réglages du lecteur */
export interface MusicSave {
  heard: string[];
  favourites: string[];
  /** Le dernier morceau choisi */
  current: string | null;
  version: MusicVersion;
  shuffle: boolean;
  repeat: boolean;
  /** L'autoradio : le morceau continue en balade */
  radio: boolean;
}

const EMPTY: MusicSave = {
  heard: [],
  favourites: [],
  current: null,
  version: "day",
  shuffle: false,
  repeat: false,
  radio: false,
};

/** Un contenu lu (navigateur, fichier) : ce qui n'en est pas est laissé */
export function musicSaveOf(data: unknown): MusicSave {
  const save = (data && typeof data === "object" ? data : {}) as Record<
    string,
    unknown
  >;
  const ids = (list: unknown) =>
    Array.isArray(list)
      ? [...new Set(list)].filter(
          (id): id is string => typeof id === "string" && !!trackOf(id)
        )
      : [];
  const current = save["current"];
  const version = save["version"] as MusicVersion;
  return {
    heard: ids(save["heard"]),
    favourites: ids(save["favourites"]),
    current: typeof current === "string" && trackOf(current) ? current : null,
    version: VERSIONS.has(version) ? version : "day",
    shuffle: save["shuffle"] === true,
    repeat: save["repeat"] === true,
    radio: save["radio"] === true,
  };
}

/** DJ Néon déjà battu, d'après la sauvegarde des boss */
function neonBeaten(): boolean {
  try {
    const save = JSON.parse(
      localStorage.getItem(BOSSES_STORAGE_KEY) ?? "null"
    ) as { beaten?: unknown } | null;
    return Array.isArray(save?.beaten) && save.beaten.includes("dj-neon");
  } catch {
    return false;
  }
}

/**
 * La collection du joueur : un morceau s'y ajoute quand le jeu l'a joué, ou quand on a
 * roulé dans sa zone. Une partie d'avant l'écran Musiques retrouve les zones de ses lieux
 * découverts, les thèmes des courses courues, DJ Néon s'il est battu.
 */
@Injectable({ providedIn: "root" })
export class MusicLibraryService {
  private readonly carnet = inject(CarnetService);
  private readonly state = signal<MusicSave>(MusicLibraryService.load());
  readonly save = this.state.asReadonly();
  /** Les morceaux tout juste ajoutés, à annoncer en roulant (music-pill) */
  readonly fresh = signal<readonly MusicTrack[]>([]);

  readonly total = MUSIC_TRACKS.length;
  private readonly open = computed(() => {
    const open = new Set(this.state().heard);
    const places = this.carnet.places();
    for (const place of CARNET_PLACES) {
      const track = places[place.id] && trackOfZone(place.region);
      if (track) {
        open.add(track.id);
      }
    }
    for (const id of this.raced) {
      const theme = RACE_MUSICS[id];
      const track = theme && trackOfFile(RACE_THEMES[theme]);
      if (track) {
        open.add(track.id);
      }
    }
    if (this.raced.length > 0 || open.has("bumper-brawl")) {
      // (l'ancienne musique des courses et des arènes, en souvenir)
      open.add("pixel-speedster");
    }
    if (this.neon) {
      open.add("dj-neon");
    }
    for (const track of MUSIC_TRACKS) {
      if (track.free) {
        open.add(track.id);
      }
    }
    return open;
  });
  // (lus dans le navigateur : le service des boss a besoin de l'île, qui a besoin d'ici)
  private raced = Object.keys(loadRecords());
  private neon = neonBeaten();
  /** Les morceaux à écouter, dans l'ordre du catalogue */
  readonly unlocked = computed(() =>
    MUSIC_TRACKS.filter((track) => this.open().has(track.id))
  );
  readonly favourites = computed(() =>
    this.unlocked().filter((track) =>
      this.state().favourites.includes(track.id)
    )
  );

  has(id: string): boolean {
    return this.open().has(id);
  }

  isFavourite(id: string): boolean {
    return this.state().favourites.includes(id);
  }

  /** Le jeu joue ce fichier */
  heardFile(url: string | null) {
    this.heard(url ? trackOfFile(url) : undefined);
  }

  /** Le kart roule dans cette zone depuis un moment */
  heardZone(zone: CarnetRegionId) {
    this.heard(trackOfZone(zone));
  }

  heardTrack(id: string) {
    this.heard(trackOf(id));
  }

  toggleFavourite(id: string) {
    const { favourites } = this.state();
    if (this.has(id)) {
      this.update({
        favourites: favourites.includes(id)
          ? favourites.filter((one) => one !== id)
          : [...favourites, id],
      });
    }
  }

  update(change: Partial<MusicSave>) {
    this.state.update((save) => ({ ...save, ...change }));
    this.store();
  }

  snapshot(): MusicSave {
    return this.state();
  }

  import(data: unknown) {
    this.raced = Object.keys(loadRecords());
    this.neon = neonBeaten();
    this.state.set(musicSaveOf(data));
    this.store();
  }

  reset() {
    this.neon = neonBeaten();
    this.fresh.set([]);
    this.state.set(EMPTY);
    this.store();
  }

  private heard(track: MusicTrack | undefined) {
    if (!track || this.state().heard.includes(track.id)) {
      return;
    }
    const known = this.has(track.id);
    this.update({ heard: [...this.state().heard, track.id] });
    if (!known) {
      this.fresh.update((list) => [...list, track]);
    }
  }

  private store() {
    try {
      localStorage.setItem(MUSIC_STORAGE_KEY, JSON.stringify(this.state()));
    } catch {
      // (pas de stockage : gardée le temps de la page)
    }
  }

  private static load(): MusicSave {
    try {
      return musicSaveOf(
        JSON.parse(localStorage.getItem(MUSIC_STORAGE_KEY) ?? "null")
      );
    } catch {
      return EMPTY;
    }
  }
}
