import { TestBed } from "@angular/core/testing";
import { AudioService } from "../../services/audio.service";
import { CIRCUITS } from "../../../menu/catalog";
import type { Standing } from "../../models/raceResult";
import { CUP_ORGANISER, cupHostAt, cupOfHost } from "./cup-hosts";
import { CupProgressService } from "../../../menu/cup-progress.service";
import { CupService } from "./cup.service";
import {
  CUP_NAME_LENGTH,
  CUP_SETTINGS,
  CUP_TRACKS,
  TRACK_PHOTOS_AWAITED,
  trackPhoto,
  CUSTOM_CUP,
  cleanCustom,
  cupLaps,
  cupRules,
  cupShare,
  customCoins,
  drawName,
  drawRaces,
  moveRace,
} from "./custom-cup";
import { CustomCupService } from "./custom-cup.service";
import { ISLAND_FOLK } from "../village/hub-village";

const finish = (place: number): Standing[] =>
  Array.from({ length: 8 }, (_, k) => ({
    position: k + 1,
    name: `P${k + 1}`,
    driverId: k + 1 === place ? "me" : `d${k + 1}`,
    isPlayer: k + 1 === place,
    time: k + 1,
  }));

const AUDIO = { setVolumes: () => undefined, playFile: () => undefined };
const provideAudio = () =>
  TestBed.configureTestingModule({
    providers: [{ provide: AudioService, useValue: AUDIO }],
  });

describe("la coupe à composer, en données", () => {
  it("a une photo par circuit", async () => {
    const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as {
      existsSync(path: string): boolean;
    };
    for (const { id } of CUP_TRACKS) {
      expect(fs.existsSync(`src/${trackPhoto(id)}`), id).toBe(true);
    }
    // (une photo arrivée : sa ligne d'attente à retirer)
    for (const id of Object.keys(TRACK_PHOTOS_AWAITED)) {
      expect(fs.existsSync(`src/assets/img/coupes/${id}.webp`), id).toBe(false);
    }
  });

  it("propose les 20 circuits de l'île, tous connus", () => {
    expect(CUP_TRACKS).toHaveLength(20);
    expect(new Set(CUP_TRACKS.map(({ id }) => id)).size).toBe(20);
    for (const { id } of CUP_TRACKS) {
      expect(
        ["gear-city", "sunken-city"].includes(id) ||
          CIRCUITS.some((circuit) => circuit.id === id),
        id
      ).toBe(true);
    }
  });

  it("compte les tours et les pièces selon les réglages", () => {
    expect(
      (["short", "normal", "long"] as const).map((l) => cupLaps("city", l))
    ).toEqual([2, 3, 5]);
    expect(
      (["short", "normal", "long"] as const).map((l) =>
        cupLaps("lava-works", l)
      )
    ).toEqual([1, 2, 3]);
    // (quatre courses normales à sept rivaux : les pièces des autres coupes)
    expect(customCoins(1, 4, CUP_SETTINGS)).toBe(300);
    const quick = { ...CUP_SETTINGS, length: "short", opponents: 1 } as const;
    expect(cupShare(quick)).toBeCloseTo(1 / 14);
    expect(customCoins(1, 2, quick)).toBeLessThan(15);
  });

  it("donne à chaque course ses règles et son ciel", () => {
    const settings = {
      ...CUP_SETTINGS,
      cc: "cc150",
      opponents: 3,
      hour: "night",
      weather: "rain",
      items: false,
    } as const;
    expect(cupRules("city", "cc150", ["loki"], settings)).toMatchObject({
      laps: 3,
      opponents: 3,
      items: false,
      opponentIds: ["loki"],
      sky: { hour: 23, weather: "rainy" },
    });
    expect(cupRules("frost-peak", "cc150", null, settings).sky?.weather).toBe(
      "snow"
    );
    // (« Île » : rien de forcé ; une coupe de l'île n'a pas de ciel à elle)
    expect(cupRules("city", "cc100", null, CUP_SETTINGS).sky).toEqual({
      hour: null,
      weather: null,
    });
    expect(cupRules("city", "cc100", null).sky).toBeUndefined();
  });

  it("tire des noms assez courts et des circuits tous différents", () => {
    for (const language of ["fr", "en"] as const) {
      for (let a = 0; a < 1; a += 0.05) {
        for (let b = 0; b < 1; b += 0.05) {
          const draws = [a, b];
          const name = drawName(language, () => draws.shift()!);
          expect(name.length, name).toBeLessThanOrEqual(CUP_NAME_LENGTH);
        }
      }
    }
    expect(new Set(drawRaces(8)).size).toBe(8);
    expect(moveRace(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveRace(["a", "b"], 0, 5)).toEqual(["a", "b"]);
  });

  it("relit une sauvegarde abîmée sans rien casser", () => {
    expect(cleanCustom(null)).toBeNull();
    expect(
      cleanCustom({ id: "x", name: "N", races: ["nulle-part"] })
    ).toBeNull();
    expect(
      cleanCustom({
        id: "x",
        name: "  Ma   coupe ",
        races: ["city", "nulle-part", "tina"],
        settings: { cc: "cc999", opponents: 40 },
        best: 1,
      })
    ).toEqual({
      id: "x",
      name: "Ma coupe",
      races: ["city", "tina"],
      settings: CUP_SETTINGS,
      best: 0,
    });
  });
});

describe("CustomCupService", () => {
  let customs: CustomCupService;
  beforeEach(() => {
    localStorage.clear();
    provideAudio();
    customs = TestBed.inject(CustomCupService);
    customs.open();
  });

  const compose = (...races: string[]) => {
    for (const race of races) {
      customs.add(race);
    }
  };

  it("compose, garde, et ne va pas au-delà de huit courses", () => {
    expect(customs.ready()).toBe(false);
    compose("city", "city", "tina");
    expect(customs.dirty()).toBe(true);
    customs.save();
    expect(customs.dirty()).toBe(false);
    expect(customs.count()).toBe(1);
    compose("gala", "gala", "gala", "gala", "gala");
    expect(customs.add("gala")).toBe(false);
    expect(customs.cup()?.races).toHaveLength(8);
    TestBed.resetTestingModule();
    provideAudio();
    const again = TestBed.inject(CustomCupService);
    expect(again.cup()?.races).toEqual(["city", "city", "tina"]);
  });

  it("garde un brouillon par place", () => {
    compose("city", "tina");
    customs.open(1);
    expect(customs.cup()?.races).toEqual([]);
    customs.open(0);
    expect(customs.cup()?.races).toEqual(["city", "tina"]);
    customs.erase(0);
    expect(customs.cup()?.races).toEqual([]);
  });

  it("court la coupe : pièces, meilleure place, remise à zéro au changement", () => {
    const cups = TestBed.inject(CupService);
    compose("city", "tina");
    const cup = customs.save()!;
    const run = (place: number) => {
      cups.leave();
      expect(cups.startCustom(cup)).toBe(true);
      expect(cups.next()).toBe("city");
      cups.racing.set(true);
      expect(cups.score(finish(place))).toBe(0);
      cups.board.set(null);
      return cups.score(finish(place));
    };
    expect(run(2)).toBe(90);
    expect(cups.board()?.final).toMatchObject({
      place: 2,
      record: true,
      trophy: false,
      paint: null,
      custom: true,
    });
    expect(customs.last()).toMatchObject({ name: cup.name, place: 2 });
    expect(run(3)).toBe(50);
    expect(cups.board()?.final?.record).toBe(false);
    expect(customs.cup()?.best).toBe(2);
    expect(
      TestBed.inject(CupProgressService).best(CUSTOM_CUP, "cc100")
    ).toBeFalsy();
    // (un autre nom : la même coupe ; d'autres réglages : à refaire)
    customs.rename("Coupe du Test");
    expect(customs.cup()?.best).toBe(2);
    customs.set({ opponents: 3 });
    expect(customs.cup()?.best).toBe(0);
  });

  it("une coupe quittée se retrouve après un rechargement", () => {
    const cups = TestBed.inject(CupService);
    compose("city", "tina", "gala");
    customs.set({ cc: "cc200" });
    cups.startCustom(customs.save()!);
    cups.racing.set(true);
    cups.score(finish(1));
    cups.leave();
    TestBed.resetTestingModule();
    provideAudio();
    const again = TestBed.inject(CupService);
    expect(again.next()).toBe("tina");
    expect(again.run()?.custom?.settings.cc).toBe("cc200");
  });
});

describe("l'organisateur", () => {
  it("est au village, à sa coupe, avec des répliques courtes", () => {
    expect(ISLAND_FOLK).toContain(CUP_ORGANISER);
    expect(cupOfHost(CUP_ORGANISER.id)).toBe(CUSTOM_CUP);
    const { x, y, lines, linesEn } = CUP_ORGANISER;
    expect(cupHostAt(x + 30, y, 12, () => 12)).toBe(CUP_ORGANISER.id);
    expect(linesEn).toHaveLength(lines.length);
    for (const line of [...lines, ...linesEn!]) {
      expect(line.length, line).toBeLessThanOrEqual(125);
    }
  });
});
