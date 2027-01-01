import { TestBed } from "@angular/core/testing";
import { signal } from "@angular/core";
import { CARNET_REGIONS } from "../../hub/carnet/carnet-catalog";
import { CarnetService } from "../../hub/carnet/carnet.service";
import { BOSSES_STORAGE_KEY } from "../../hub/boss/boss-catalog";
import { AudioService } from "../../services/audio.service";
import { MenuMusicService } from "../../../shared/services/menu-music.service";
import { FR } from "../../../shared/i18n/fr";
import {
  ARENA_MUSIC,
  MUSIC_TRACKS,
  RACE_VOLUME,
  raceEnd,
  trackOfFile,
  trackOfZone,
} from "./music-catalog";
import { RACE_MUSICS, raceSound } from "../race-music";
import RACES from "../../../../assets/hub/island1/races.json";
import ARENAS from "../../../../assets/hub/island1/arenas.json";
import { MUSIC_STORAGE_KEY, musicSaveOf } from "./music-library.service";
import { MusicPlayerService, ZONE_STAYS } from "./music-player.service";
import {
  FileVoice,
  NEON_LENGTH,
  biomeOfZone,
  neonPhaseAt,
  placeInFile,
  playLength,
} from "./music-voices";

function setup() {
  const places = signal<Record<string, object>>({});
  const open = signal(true);
  const replace = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      { provide: CarnetService, useValue: { places } },
      { provide: MenuMusicService, useValue: { open, replace } },
      {
        provide: AudioService,
        useValue: {
          musicOutput: () => null,
          resume: () => Promise.resolve(true),
          wholeMusic: () => Promise.resolve(null),
        },
      },
    ],
  });
  const player = TestBed.inject(MusicPlayerService);
  return { places, open, replace, player, library: player.library };
}

beforeEach(() => localStorage.clear());

describe("le catalogue des musiques", () => {
  it("un morceau par zone, ses textes, une pochette", () => {
    for (const { id } of CARNET_REGIONS) {
      expect(trackOfZone(id), id).toBeDefined();
      expect(biomeOfZone(id), id).toBeTruthy();
    }
    expect(new Set(MUSIC_TRACKS.map((t) => t.id)).size).toBe(
      MUSIC_TRACKS.length
    );
    for (const track of MUSIC_TRACKS) {
      expect(track.cover, track.id).toMatch(/^assets\/img\/.+\.webp$/);
      expect(FR[track.place], track.id).toBeTruthy();
      expect(FR[track.hint], track.id).toBeTruthy();
    }
  });

  it("chaque circuit de l'île a son thème, une boucle ; les arènes ont la leur", () => {
    for (const { id } of RACES.circuits) {
      expect(RACE_MUSICS[id], id).toBeDefined();
    }
    for (const id of Object.keys(RACE_MUSICS)) {
      const sound = raceSound({ id, music: "autre.m4a", musicVolume: 0.1 })!;
      expect(trackOfFile(sound.url)?.family, id).toBe("race");
      expect(sound.volume, id).toBe(RACE_VOLUME);
      expect("span" in sound && sound.span!.end, id).toBeGreaterThan(80);
    }
    expect(ARENAS.arenas).toHaveLength(5);
    for (const { id } of ARENAS.arenas) {
      const sound = raceSound({ id, music: "autre.m4a", musicVolume: 0.1 })!;
      expect(sound, id).toMatchObject({
        url: ARENA_MUSIC,
        volume: RACE_VOLUME,
      });
      expect("span" in sound && sound.span!.end, id).toBeGreaterThan(80);
    }
    expect(
      raceSound({ id: "autre", music: "autre.m4a", musicVolume: 0.4 })
    ).toMatchObject({ url: "autre.m4a", volume: 0.4 });
    expect(raceSound({ id: "sans", music: null })).toBeNull();
  });

  it("la fin d'une épreuve : gagnée, placée, perdue", () => {
    expect(raceEnd(1, 8)).toBe("won");
    expect(raceEnd(2, 8)).toBe("placed");
    expect(raceEnd(4, 8)).toBe("placed");
    expect(raceEnd(5, 8)).toBe("lost");
    // (un duel perdu ; éliminé dans une arène)
    expect(raceEnd(2, 2)).toBe("lost");
    expect(raceEnd(2, 8, true)).toBe("lost");
    expect(raceEnd(1, 8, true)).toBe("lost");
  });
});

describe("la collection", () => {
  it("commence avec la musique des menus, un morceau entendu s'ajoute", () => {
    const { library } = setup();
    expect(library.unlocked().map((t) => t.id)).toEqual(["lap-of-leisure"]);
    library.heardZone("ville");
    library.heardZone("ville");
    expect(library.has("filature")).toBe(true);
    expect(library.fresh().map((t) => t.id)).toEqual(["filature"]);
    expect(JSON.parse(localStorage.getItem(MUSIC_STORAGE_KEY)!).heard).toEqual([
      "filature",
    ]);
  });

  it("une partie d'avant : ses zones visitées, sans annonce", () => {
    localStorage.setItem(
      BOSSES_STORAGE_KEY,
      JSON.stringify({ beaten: ["dj-neon"] })
    );
    const { library, places } = setup();
    places.set({ "retro-city": {} });
    expect(library.has("filature")).toBe(true);
    expect(library.has("dj-neon")).toBe(true);
    library.heardZone("ville");
    expect(library.fresh()).toEqual([]);
  });

  it("une partie d'avant retrouve les thèmes des courses courues", () => {
    localStorage.setItem(
      "retro-ng-kart.race-records.v1",
      JSON.stringify({ gala: { race: 90_000 } })
    );
    const { library } = setup();
    expect(library.unlocked().map((t) => t.id)).toEqual([
      "gala-waltz",
      "pixel-speedster",
      "lap-of-leisure",
    ]);
  });

  it("une arène jouée donne sa musique, et l'ancienne en souvenir", () => {
    const { library } = setup();
    library.heardFile(ARENA_MUSIC);
    expect(library.fresh().map((t) => t.id)).toEqual(["bumper-brawl"]);
    expect(library.has("pixel-speedster")).toBe(true);
  });

  it("un contenu abîmé ou inconnu ne casse rien", () => {
    expect(musicSaveOf(null).heard).toEqual([]);
    const save = musicSaveOf({
      heard: ["filature", "filature", "inconnu", 3],
      favourites: "non",
      current: "inconnu",
      version: "autre",
      radio: 1,
    });
    expect(save).toEqual({
      heard: ["filature"],
      favourites: [],
      current: null,
      version: "day",
      shuffle: false,
      repeat: false,
      radio: false,
    });
  });
});

describe("le lecteur", () => {
  it("prend la place de la musique des menus, s'arrête avec eux", () => {
    const { player, open, replace } = setup();
    player.choose("lap-of-leisure");
    TestBed.tick();
    expect(player.audible()).toBe(true);
    expect(replace).toHaveBeenLastCalledWith(true);
    open.set(false);
    TestBed.tick();
    expect(player.playing()).toBe(false);
    TestBed.tick();
    expect(replace).toHaveBeenLastCalledWith(false);
  });

  it("l'autoradio : continue en balade, attend pendant une course", () => {
    const { player, open } = setup();
    player.toggleRadio();
    player.choose("lap-of-leisure");
    open.set(false);
    player.ride(true, "meadow", 0.1);
    TestBed.tick();
    expect(player.audible()).toBe(true);
    player.ride(false, "meadow", 0.1);
    expect(player.audible()).toBe(false);
    expect(player.playing()).toBe(true);
    player.ride(true, "meadow", 0.1);
    expect(player.audible()).toBe(true);
    player.toggle();
  });

  it("rester dans une zone donne son air, la traverser non", () => {
    const { player, library } = setup();
    player.ride(true, "city", ZONE_STAYS - 1);
    player.ride(true, "sakura", ZONE_STAYS - 1);
    player.ride(true, "city", ZONE_STAYS - 1);
    expect(library.unlocked()).toHaveLength(1);
    player.ride(true, "city", 2);
    expect(library.has("filature")).toBe(true);
  });

  it("suivant et précédent font le tour de la vue choisie", () => {
    const { player, library } = setup();
    for (const zone of ["ville", "campagne", "sakura"] as const) {
      library.heardZone(zone);
    }
    player.choose("petales", "ride");
    player.next();
    expect(player.current()?.id).toBe("filature");
    player.previous();
    expect(player.current()?.id).toBe("petales");
    // (un morceau pas encore entendu ne se joue pas)
    player.choose("sieste");
    expect(player.current()?.id).toBe("petales");
    player.toggle();
  });

  it("un seul morceau qui ne se charge pas : le lecteur ne s'emballe pas", async () => {
    const { player } = setup();
    player.choose("lap-of-leisure");
    for (let n = 0; n < 5; n++) {
      player.step(0.1);
      await Promise.resolve();
    }
    expect(player.started()).toBeLessThanOrEqual(1);
    expect(player.playing()).toBe(false);
  });
});

describe("la lecture d'un fichier", () => {
  it("une boucle courte se rejoue, une longue une fois", () => {
    const loop = { start: 8, end: 38 };
    expect(playLength(100)).toBe(100);
    expect(playLength(39, loop)).toBe(68);
    expect(playLength(85, { start: 0.1, end: 84.8 })).toBe(84.8);
    expect(placeInFile(20, loop)).toBe(20);
    expect(placeInFile(38, loop)).toBe(8);
    expect(placeInFile(45, loop)).toBe(15);
  });

  it("en pause elle garde sa place, et repart de là", async () => {
    const param = () => ({
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      cancelScheduledValues: vi.fn(),
      setTargetAtTime: vi.fn(),
    });
    const starts: number[] = [];
    const ctx = {
      state: "running",
      currentTime: 10,
      createGain: () => ({
        gain: param(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      }),
      createBufferSource: () => ({
        connect: vi.fn(),
        disconnect: vi.fn(),
        stop: vi.fn(),
        start: (_: number, at: number) => starts.push(at),
      }),
    };
    const voice = new FileVoice(
      () => ({ ctx, out: {} }) as never,
      () => Promise.resolve({ duration: 100 } as AudioBuffer),
      0.5
    );
    voice.tick();
    await Promise.resolve();
    voice.tick();
    ctx.currentTime = 17;
    expect(voice.position).toBe(7);
    voice.pause();
    ctx.currentTime = 50;
    expect(voice.position).toBe(7);
    voice.tick();
    voice.seek(500);
    voice.tick();
    expect(starts).toEqual([0, 7, 99]);
    ctx.currentTime = 51;
    expect(voice.done).toBe(true);
  });

  it("DJ Néon : ses quatre phases, de plus en plus vite", () => {
    expect(neonPhaseAt(0)).toBe(0);
    expect(neonPhaseAt(29)).toBe(1);
    expect(neonPhaseAt(NEON_LENGTH - 1)).toBe(3);
  });
});
