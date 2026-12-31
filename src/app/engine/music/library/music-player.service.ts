import { Injectable, computed, effect, inject, signal } from "@angular/core";
import { MenuMusicService } from "../../../shared/services/menu-music.service";
import type { CarnetRegionId } from "../../hub/carnet/carnet-catalog";
import { AudioService } from "../../services/audio.service";
import { JazzBand } from "../jazz/jazz-music";
import { zoneOf } from "../jazz/zones";
import { MusicFamily, MusicTrack, trackOf } from "./music-catalog";
import { MusicLibraryService, MusicVersion } from "./music-library.service";
import { FileVoice, JazzVoice, MusicVoice, NeonVoice } from "./music-voices";

/** Ce que l'écran montre, et où suivant et précédent se promènent */
export type MusicScope = "all" | "favourites" | MusicFamily;

/** Un pas du lecteur (ms) */
const STEP = 100;
/** Plus rien ne le laisse jouer depuis tant : il se tait (la pause qui se ferme) */
const LINGERS = 250;
/** Dans une zone depuis si longtemps (s), son air est à lui */
export const ZONE_STAYS = 5;
/** Précédent, au-delà de ça (s) : d'abord le début du morceau */
const BACK_TO_START = 4;

/**
 * Le lecteur de musique : le morceau choisi dans l'écran Musiques. Il joue dans les
 * menus à la place de leur musique et, l'autoradio mis, en balade à la place de celle de
 * l'île. Une course, un boss, un défi gardent la leur : il attend, puis reprend.
 */
@Injectable({ providedIn: "root" })
export class MusicPlayerService {
  private readonly audio = inject(AudioService);
  private readonly menus = inject(MenuMusicService);
  readonly library = inject(MusicLibraryService);
  /** L'orchestre du jazz, le même que celui de l'île */
  readonly band = new JazzBand(() => this.audio.musicOutput());

  readonly current = computed<MusicTrack | null>(() => {
    const id = this.library.save().current;
    return (id !== null && this.library.has(id) && trackOf(id)) || null;
  });
  /** Voulu (il peut attendre la fin d'une course) */
  readonly playing = signal(false);
  /** Le kart est en balade : l'autoradio peut jouer */
  private readonly riding = signal(false);
  readonly audible = computed(
    () =>
      this.playing() &&
      (this.menus.open() || (this.library.save().radio && this.riding()))
  );
  /** L'avancée (s), par pas d'une demi-seconde ; la durée, null sans barre */
  readonly position = signal(0);
  readonly length = signal<number | null>(null);
  readonly scope = signal<MusicScope>("all");
  /** Compte les morceaux commencés : l'annonce en roulant */
  readonly started = signal(0);
  /** Le dernier annoncé (music-pill) */
  announced = 0;

  private voice: MusicVoice | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private silentFor = 0;
  /** Les morceaux joués avant celui-ci (précédent, en aléatoire) */
  private past: string[] = [];
  private zone: CarnetRegionId | null = null;
  private stayed = 0;

  constructor() {
    // (les menus fermés sans autoradio : le morceau s'arrête là)
    let open = this.menus.open();
    effect(() => {
      const now = this.menus.open();
      if (open && !now && !this.library.save().radio) {
        this.playing.set(false);
      }
      open = now;
    });
    effect(() => this.menus.replace(this.playing()));
    effect(() => this.run(this.playing()));
  }

  /** Les morceaux de cette vue, parmi ceux du joueur */
  list(scope = this.scope()): readonly MusicTrack[] {
    const all = this.library.unlocked();
    return scope === "all"
      ? all
      : scope === "favourites"
        ? this.library.favourites()
        : all.filter((track) => track.family === scope);
  }

  /** Ce morceau, du début ; `scope` : la vue d'où il est choisi */
  choose(id: string, scope = this.scope()) {
    if (!this.library.has(id)) {
      return;
    }
    const before = this.library.save().current;
    if (before && before !== id) {
      this.past = [...this.past.slice(-49), before];
    }
    this.scope.set(scope);
    this.begin(id);
  }

  toggle() {
    if (this.playing()) {
      this.playing.set(false);
      return;
    }
    if (!this.current()) {
      const first = this.list()[0] ?? this.library.unlocked()[0];
      if (first) {
        this.choose(first.id);
      }
      return;
    }
    void this.audio.resume();
    this.playing.set(true);
  }

  next() {
    const list = this.queue();
    const at = list.findIndex((track) => track.id === this.current()?.id);
    const others = list.filter((_, n) => n !== at);
    const next = this.library.save().shuffle
      ? others[Math.floor(Math.random() * others.length)]
      : list[(at + 1) % list.length];
    const one = next ?? list[0];
    if (one) {
      this.choose(one.id);
    }
  }

  previous() {
    if (this.position() > BACK_TO_START) {
      this.seek(0);
      return;
    }
    if (this.library.save().shuffle) {
      const before = this.past.pop();
      if (before && this.library.has(before)) {
        this.begin(before);
        return;
      }
    }
    const list = this.queue();
    const at = list.findIndex((track) => track.id === this.current()?.id);
    const one = list[(Math.max(at, 0) - 1 + list.length) % list.length];
    if (one) {
      this.choose(one.id);
    }
  }

  seek(position: number) {
    this.voice?.seek(position);
    this.position.set(this.voice?.position ?? 0);
  }

  setVersion(version: MusicVersion) {
    if (version === this.library.save().version) {
      return;
    }
    this.library.update({ version });
    if (this.current()?.source.kind === "jazz") {
      this.drop();
    }
  }

  toggleShuffle() {
    this.library.update({ shuffle: !this.library.save().shuffle });
  }

  toggleRepeat() {
    this.library.update({ repeat: !this.library.save().repeat });
  }

  toggleRadio() {
    this.library.update({ radio: !this.library.save().radio });
  }

  /**
   * À chaque image de l'île : `free`, le kart en balade (ni course, ni défi, ni pause) ;
   * son biome. Rester dans une zone donne son air
   */
  ride(free: boolean, biome: string | null, dt: number) {
    this.riding.set(free);
    if (!free) {
      return;
    }
    const zone = zoneOf(biome);
    if (zone !== this.zone) {
      this.zone = zone;
      this.stayed = 0;
    }
    if (this.stayed < ZONE_STAYS) {
      this.stayed += dt;
      if (this.stayed >= ZONE_STAYS) {
        this.library.heardZone(zone);
      }
    }
  }

  /** L'île quittée */
  parked() {
    this.riding.set(false);
  }

  /** Un pas du lecteur (l'horloge le donne ; les tests aussi) */
  step(dt: number) {
    if (!this.audible()) {
      this.silentFor += dt * 1000;
      if (this.silentFor >= LINGERS) {
        this.voice?.pause();
      }
      return;
    }
    this.silentFor = 0;
    const track = this.current();
    if (!track) {
      this.playing.set(false);
      return;
    }
    this.voice ??= this.voiceOf(track);
    if (this.voice.failed) {
      // (sans réseau : il s'arrête, le bouton le redemandera)
      this.drop();
      this.playing.set(false);
      return;
    }
    if (this.voice.done) {
      if (this.library.save().repeat || this.queue().length < 2) {
        this.begin(track.id);
      } else {
        this.next();
      }
      return;
    }
    this.voice.tick(dt);
    this.length.set(this.voice.length);
    this.position.set(Math.floor(this.voice.position * 2) / 2);
  }

  /** La vue choisie, si le morceau en est ; sinon tous */
  private queue(): readonly MusicTrack[] {
    const list = this.list();
    const id = this.current()?.id;
    return list.some((track) => track.id === id)
      ? list
      : this.library.unlocked();
  }

  private begin(id: string) {
    this.drop();
    this.library.update({ current: id });
    this.started.update((n) => n + 1);
    // (le geste du joueur : le son est permis à partir de là)
    void this.audio.resume();
    this.playing.set(true);
  }

  /** Le morceau rendu (son fichier décodé avec lui) */
  private drop() {
    this.voice?.pause();
    this.voice = null;
    this.position.set(0);
    this.length.set(null);
  }

  private run(on: boolean) {
    if (on && this.timer === null) {
      this.silentFor = 0;
      this.timer = setInterval(() => this.step(STEP / 1000), STEP);
    } else if (!on && this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
      this.voice?.pause();
    }
  }

  private voiceOf({ source }: MusicTrack): MusicVoice {
    const output = () => this.audio.musicOutput();
    switch (source.kind) {
      case "jazz":
        return new JazzVoice(
          output,
          this.band,
          source.zone,
          this.library.save().version
        );
      case "neon":
        return new NeonVoice(output);
      case "file":
        return new FileVoice(
          output,
          () => this.audio.wholeMusic(source.url),
          source.volume,
          source.loop
        );
    }
  }
}
