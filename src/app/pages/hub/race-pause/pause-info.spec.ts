import { ArenaGame } from "../../../engine/models/rules";
import { ARENA_RECAPS, arenaPauseInfo, racePauseInfo } from "./pause-info";

describe("the pause's texts", () => {
  it("has three rules for each of the six arena games", () => {
    const games: ArenaGame[] = [
      "battle",
      "survival",
      "bomb",
      "virus",
      "zone",
      "flag",
    ];
    for (const game of games) {
      expect(ARENA_RECAPS[game].length).toBe(3);
      const info = arenaPauseInfo(game, "Dojo", null, null, false);
      expect(info.recap?.rules).toBe(ARENA_RECAPS[game]);
      expect(info.note).toContain("La partie ne compte pas.");
    }
  });

  it("shows what counts in the game, the time left first", () => {
    const virus = arenaPauseInfo(
      "virus",
      "Toit Néon",
      { game: "virus", infected: false, healthy: 3, total: 8 },
      61,
      false
    );
    expect(virus.eyebrow).toBe("Arène en pause · Épidémie");
    expect(virus.chips.map((chip) => chip.text)).toEqual([
      "1:01 restantes",
      "3 sains sur 8",
      "Tu es sain",
    ]);
    const flag = arenaPauseInfo(
      "flag",
      "Patinoire",
      {
        game: "flag",
        scores: [2, 1],
        target: 3,
        carrying: true,
        stolen: false,
        dropped: false,
        blocked: false,
        baseDistance: 40,
        chasers: 0,
      },
      null,
      true
    );
    expect(flag.chips.map((chip) => chip.text)).toEqual([
      "Bleus 2 – 1 Rouges",
      "Tu portes le drapeau",
    ]);
    expect(flag.note).toContain("le dôme se retire");
  });

  it("says what giving up does to an arena's game together", () => {
    const note = (together: "none" | "host" | "guest") =>
      arenaPauseInfo("bomb", "Dojo", null, null, true, together).note;
    expect(note("none")).toContain("La partie ne compte pas");
    expect(note("host")).toBe(
      "Abandonner : la partie d'arène s'arrête pour tout le monde."
    );
    expect(note("guest")).toContain(
      "la partie d'arène continue pour les autres"
    );
    for (const who of ["none", "host", "guest"] as const) {
      expect(note(who)).not.toContain("course");
    }
  });

  it("shows a race's lap, place and time", () => {
    const info = racePauseInfo({
      name: "Jungle Volcanique",
      lap: 2,
      laps: 3,
      position: 4,
      count: 8,
      time: 102.6,
      note: null,
    });
    expect(info.recap).toBeNull();
    expect(info.chips.map((chip) => chip.text)).toEqual([
      "Tour 2/3",
      "4e sur 8",
      "1:42.6",
    ]);
  });
});
