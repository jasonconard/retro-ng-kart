import { TestBed } from "@angular/core/testing";
import { AudioService } from "../../services/audio.service";
import { CupProgressService } from "../../../menu/cup-progress.service";
import { CUPS, CIRCUITS } from "../../../menu/catalog";
import { circuitName } from "../../../menu/catalog-en";
import { ISLAND_FOLK } from "../village/hub-village";
import { CITY_RACE } from "../deep/city/city-course";
import { CUP_HOSTS, cupHostAt, cupOfHost } from "./cup-hosts";
import { CupService } from "./cup.service";

const finish = (mine: number) =>
  Array.from({ length: 8 }, (_, i) => ({
    position: i + 1,
    driverId: i + 1 === mine ? "moi" : `p${i + 1}`,
    name: `n${i}`,
    isPlayer: i + 1 === mine,
    time: null,
  }));

const AUDIO = { setVolumes: () => undefined, playFile: () => undefined };
const provideAudio = () =>
  TestBed.configureTestingModule({
    providers: [{ provide: AudioService, useValue: AUDIO }],
  });

describe("CupService", () => {
  let cups: CupService;

  beforeEach(() => {
    localStorage.clear();
    provideAudio();
    cups = TestBed.inject(CupService);
  });

  it("compte chaque arrivée une fois, puis paie la coupe finie", () => {
    expect(cups.start("inconnue", "cc100")).toBe(false);
    expect(cups.start("neon", "cc100")).toBe(true);
    // (une course hors de la coupe ne compte pas)
    expect(cups.score(finish(1))).toBe(0);
    expect(cups.next()).toBe("city");
    for (let i = 0; i < 4; i++) {
      cups.racing.set(true);
      cups.board.set(null);
      const coins = cups.score(finish(1), 5);
      expect(coins).toBe(i === 3 ? 300 : 0);
      expect(cups.score(finish(1))).toBe(0);
      expect(cups.board()?.done).toBe(i + 1);
    }
    expect(cups.board()?.final).toEqual({
      place: 1,
      coins: 300,
      record: true,
      trophy: true,
      paint: "coupe-neon",
    });
    expect(cups.run()).toBeNull();
    expect(
      TestBed.inject(CupProgressService).best("neon", "cc100")
    ).toMatchObject({ place: 1, points: 60 });
  });

  it("quittée, elle attend à sa prochaine course, même après un rechargement", () => {
    cups.start("neon", "cc150");
    cups.racing.set(true);
    cups.score(finish(3));
    cups.leave();
    TestBed.resetTestingModule();
    provideAudio();
    const again = TestBed.inject(CupService);
    expect(again.next()).toBe("harbour");
    expect(again.racing()).toBe(false);
    expect(again.rivals()).toHaveLength(7);
    again.reset();
    expect(again.run()).toBeNull();
    expect(localStorage.getItem("retro-ng-kart.cup-run.v1")).toBeNull();
  });
});

describe("la Coupe Prestige", () => {
  it("Tina, la Visite Urbaine, le Gala, puis la Riviera : jouable, sans la Route des illusions", () => {
    localStorage.clear();
    provideAudio();
    const cups = TestBed.inject(CupService);
    expect(cups.start("prestige", "cc100")).toBe(true);
    expect(cups.run()?.races).toEqual([
      "tina",
      "urban-tour",
      "gala",
      "riviera",
    ]);
    cups.reset();
    const label = (id: string) => CIRCUITS.find((c) => c.id === id)?.cup;
    expect(cups.start("prestige", "cc50")).toBe(true);
    for (const [k, id] of cups.run()!.races.entries()) {
      expect(label(id)).toBe(`Coupe Prestige · Circuit ${k + 1}`);
    }
    expect(label("illusions")).toBe("Hors coupe");
    // (son nom dans les deux langues ; les autres circuits gardent le leur)
    const said = (id: string, language: string) =>
      circuitName(id, CIRCUITS.find((c) => c.id === id)!.name, language);
    expect(said("riviera", "fr")).toBe("Grand Prix Riviera");
    expect(said("riviera", "en")).toBe("Riviera Grand Prix");
    expect(said("gala", "en")).toBe("Soirée de Gala");
    cups.reset();
  });
});

describe("les commissaires", () => {
  it("chacun sa coupe, dont chaque course existe, et des répliques courtes", () => {
    for (const host of CUP_HOSTS) {
      expect(cupOfHost(host.id)).toBe(host.cup);
      expect(ISLAND_FOLK).toContain(host);
      const cup = CUPS.find(({ id }) => id === host.cup);
      expect(cup?.races).toHaveLength(4);
      expect(cup?.races).toContain(host.circuit);
      const h = host.h ?? 12;
      expect(cupHostAt(host.x + 40, host.y, h, () => 12)).toBe(host.id);
      // (au sol sous le vaisseau, ou au-dessus de lui : pas à portée)
      expect(cupHostAt(host.x, host.y, h + 900, () => 12)).toBeNull();
      for (const race of cup!.races) {
        expect(
          ["gear-city", CITY_RACE].includes(race as string) ||
            CIRCUITS.some(({ id }) => id === race)
        ).toBe(true);
      }
      expect(host.linesEn).toHaveLength(host.lines.length);
      for (const line of [...host.lines, ...host.linesEn!]) {
        expect(line.length, line).toBeLessThanOrEqual(125);
      }
    }
    // (cinq coupes, un commissaire à chaque circuit)
    expect(CUP_HOSTS.map((host) => host.circuit).sort()).toEqual(
      CUPS.flatMap(({ races }) => races).sort()
    );
    expect(new Set(CUP_HOSTS.map(({ id }) => id)).size).toBe(20);
    expect(new Set(ISLAND_FOLK.map(({ name }) => name)).size).toBe(
      ISLAND_FOLK.length
    );
    expect(cupOfHost("village-crier")).toBeNull();
    expect(cupHostAt(0, 0, 0, () => 0)).toBeNull();
  });
});
