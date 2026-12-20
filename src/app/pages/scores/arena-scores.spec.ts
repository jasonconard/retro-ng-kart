import { ArenaFacts, RaceResult } from "../../engine/models/raceResult";
import { ArenaGame, GameMode } from "../../engine/models/rules";
import { arenaScores } from "./scores-model";

const NAMES = ["Loki", "Turbo Tina", "Punk Fox", "Ninja Drift"];

/** A game of 4 in this order (the player: Loki), each kart's facts */
function game(
  kind: ArenaGame,
  order: string[],
  facts: ArenaFacts[],
  extra: Partial<NonNullable<RaceResult["battle"]>> = {},
  hearts: number[] = []
): RaceResult {
  return {
    mode: GameMode.arena,
    position: order.indexOf("Loki") + 1,
    raceTime: 180_000,
    lapTimes: [],
    points: 0,
    itemNb: 0,
    standings: order.map((name, i) => ({
      position: i + 1,
      name,
      driverId: name.toLowerCase().replace(" ", "-"),
      isPlayer: name === "Loki",
      time: null,
      hearts: hearts[i],
      facts: facts[i],
    })),
    battle: {
      knockedOut: false,
      timeUp: true,
      game: kind,
      duration: 180_000,
      ...extra,
    },
  };
}

const cells = (scores: ReturnType<typeof arenaScores>) =>
  scores?.rows.map((row) => [row.time, row.gap]);

describe("an arena game's scores", () => {
  it("is none for a race", () => {
    const race = game("battle", NAMES, []);
    delete race.battle;
    expect(arenaScores(race, "Cratère")).toBeNull();
  });

  it("battle: hearts or the K.O.'s time, the K.O. given, the hits", () => {
    const scores = arenaScores(
      game(
        "battle",
        NAMES,
        [
          { kos: 2 },
          { outAt: 161_000, kos: 1 },
          { outAt: 90_500, kos: 0 },
          { outAt: 31_000, kos: 0 },
        ],
        { timeUp: false, stat: 11 },
        [3, 0, 0, 0]
      ),
      "Cratère"
    );
    expect(scores?.heading.eyebrow).toBe("1ER · CRATÈRE · BATAILLE");
    expect(scores?.heading.victory).toBe(true);
    expect(scores?.heading.title).toBe("VICTOIRE !");
    expect(scores?.heading.summary).toBe("Dernier en lice · 2 K.O. donnés");
    expect(cells(scores)).toEqual([
      ["3 cœurs", "2 K.O."],
      ["K.O. 2:41", "1 K.O."],
      ["K.O. 1:30", "0 K.O."],
      ["K.O. 0:31", "0 K.O."],
    ]);
    expect(scores?.info).toBe("Bataille · 4 pilotes");
    expect(scores?.stat).toEqual({
      icon: "swords",
      label: "Coups donnés",
      value: "11",
    });
  });

  it("survival: the time held, behind the best, hit before the end", () => {
    const scores = arenaScores(
      game(
        "survival",
        ["Turbo Tina", "Loki", "Punk Fox", "Ninja Drift"],
        [{}, { outAt: 161_000 }, { outAt: 120_000 }, { outAt: 22_000 }],
        { stat: 37 }
      ),
      "Patinoire glacier"
    );
    expect(scores?.heading.victory).toBe(false);
    expect(scores?.heading.eyebrow).toBe("2E · PATINOIRE GLACIER · SURVIE");
    expect(scores?.heading.summary).toBe("Touché à 0:19 de la fin");
    expect(cells(scores)).toEqual([
      ["3:00", "—"],
      ["2:41", "−0:19"],
      ["2:00", "−1:00"],
      ["0:22", "−2:38"],
    ]);
    expect(scores?.info).toBe("Survie · 3 min");
    expect(scores?.stat?.label).toBe("Météorites esquivées");
  });

  it("bomb: the time with it, BOUM ! for the one it went off on", () => {
    const scores = arenaScores(
      game(
        "bomb",
        NAMES,
        [
          { heldMs: 4100 },
          { heldMs: 5800 },
          { heldMs: 6300 },
          { heldMs: 10_000, exploded: true },
        ],
        { stat: 6 }
      ),
      "Dojo Sakura"
    );
    expect(scores?.heading.summary).toBe(
      "4,1 s avec la bombe, le moins de tous"
    );
    expect(cells(scores)).toEqual([
      ["4,1 s", "—"],
      ["5,8 s", "+1,7"],
      ["6,3 s", "+2,2"],
      ["BOUM !", "10 s"],
    ]);
  });

  it("épidémie: healthy, contaminated at which minute, patient zero, its own", () => {
    const scores = arenaScores(
      game(
        "virus",
        NAMES,
        [
          { infections: 0 },
          { infectedAt: 151_000, infections: 3 },
          { infectedAt: 40_000, infections: 0 },
          { infectedAt: 0, patientZero: true, infections: 1 },
        ],
        { stat: 14 }
      ),
      "Toit Néon"
    );
    expect(scores?.heading.victory).toBe(true);
    expect(scores?.heading.title).toBe("SAIN JUSQU'AU BOUT !");
    expect(scores?.heading.eyebrow).toBe("SAIN · TOIT NÉON · ÉPIDÉMIE");
    expect(scores?.heading.summary).toBe("1 sain sur 4 au bout du chrono");
    expect(cells(scores)).toEqual([
      ["Sain", "—"],
      ["Contaminé 2:31", "3"],
      ["Contaminé 0:40", "0"],
      ["Patient zéro", "1"],
    ]);
    expect(scores?.stat?.label).toBe("Contacts esquivés");
  });

  it("zone: the points, behind the first, who scored the 5th", () => {
    const scores = arenaScores(
      game(
        "zone",
        ["Turbo Tina", "Loki", "Punk Fox", "Ninja Drift"],
        [{ points: 5 }, { points: 4 }, { points: 4 }, { points: 0 }],
        { stat: 4 }
      ),
      "Cratère"
    );
    expect(scores?.heading.summary).toBe(
      "4 points · Turbo Tina a marqué le 5e"
    );
    expect(cells(scores)).toEqual([
      ["5", "—"],
      ["4", "−1"],
      ["4", "−1"],
      ["0", "−5"],
    ]);
    expect(scores?.info).toBe("Zone · premier à 5");
  });

  it("flag: the teams' score as the title, the captures, each one's team", () => {
    const scores = arenaScores(
      game(
        "flag",
        NAMES,
        [
          { team: 0, captures: 2 },
          { team: 1, captures: 1 },
          { team: 0, captures: 1 },
          { team: 1, captures: 0 },
        ],
        { teams: [3, 1], stat: 3 }
      ),
      "Patinoire"
    );
    expect(scores?.heading.victory).toBe(true);
    expect(scores?.heading.title).toBe("BLEUS 3 – 1");
    expect(scores?.heading.eyebrow).toBe(
      "VICTOIRE DES BLEUS · PATINOIRE · DRAPEAU"
    );
    expect(scores?.heading.summary).toBe("Tu as ramené 2 drapeaux");
    expect(cells(scores)).toEqual([
      ["2 prises", "Bleus"],
      ["1 prise", "Rouges"],
      ["1 prise", "Bleus"],
      ["0", "Rouges"],
    ]);
    expect(scores?.rows.map((row) => row.team)).toEqual([
      "blue",
      "red",
      "blue",
      "red",
    ]);
    expect(scores?.info).toBe("Drapeau · 2 contre 2");
  });

  it("peinture: the teams' shares as the title, each one's share, the paint laid, the best painter", () => {
    const scores = arenaScores(
      game(
        "paint",
        ["Loki", "Punk Fox", "Turbo Tina", "Ninja Drift"],
        [
          { team: 0, share: 62, painted: 412 },
          { team: 1, share: 55, painted: 380 },
          { team: 0, share: 38, painted: 250 },
          { team: 1, share: 45, painted: 300 },
        ],
        { teams: [54, 46], stat: 412, duration: 120_000 }
      ),
      "Dojo Sakura"
    );
    expect(scores?.heading.victory).toBe(true);
    expect(scores?.heading.title).toBe("BLEUS 54 % – 46 %");
    expect(scores?.heading.compact).toEqual(["54 %", "Bleus"]);
    expect(scores?.heading.eyebrow).toBe(
      "VICTOIRE DES BLEUS · DOJO SAKURA · PEINTURE"
    );
    expect(scores?.heading.summary).toBe(
      "Tu as peint 62 % de la surface de ton équipe"
    );
    expect(cells(scores)).toEqual([
      ["62 % de son équipe", "Bleus"],
      ["55 % de son équipe", "Rouges"],
      ["38 % de son équipe", "Bleus"],
      ["45 % de son équipe", "Rouges"],
    ]);
    expect(scores?.info).toBe("Peinture · 2 contre 2");
    expect(scores?.stat).toEqual({
      icon: "paint-roller",
      label: "Peinture posée",
      value: "412 m²",
      stamp: "MEILLEUR PEINTRE",
    });
    // (another laid more: no badge; the reds ahead: lost)
    const lost = arenaScores(
      game(
        "paint",
        ["Punk Fox", "Ninja Drift", "Loki", "Turbo Tina"],
        [
          { team: 1, share: 60, painted: 500 },
          { team: 1, share: 40, painted: 300 },
          { team: 0, share: 70, painted: 400 },
          { team: 0, share: 30, painted: 100 },
        ],
        { teams: [41, 59], stat: 400 }
      ),
      "Dojo Sakura"
    );
    expect(lost?.heading.victory).toBe(false);
    expect(lost?.heading.title).toBe("ROUGES 59 % – 41 %");
    // (lost, its score still the title: a team game)
    expect(lost?.heading.teamScore).toBe(true);
    expect(lost?.stat?.stamp).toBeUndefined();
  });
});
