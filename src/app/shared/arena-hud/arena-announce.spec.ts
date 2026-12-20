import { announce, standing } from "./arena-announce";
import {
  ArenaHudKart,
  BattleHud,
  BombHud,
  FlagHud,
  ZoneHud,
} from "../../engine/arena/arena-hud";

const kart = (name: string, isPlayer = false): ArenaHudKart => ({
  name,
  driverId: name.toLowerCase(),
  isPlayer,
});

const battle = (over: Partial<BattleHud> = {}): BattleHud => ({
  game: "battle",
  hearts: 3,
  maxHearts: 3,
  left: 4,
  rivals: [],
  lastOut: null,
  hitsGiven: 0,
  ...over,
});

describe("arena announcements", () => {
  it("says nothing on the first state, nor when nothing changed", () => {
    expect(announce(null, battle())).toBeNull();
    expect(announce(battle(), battle())).toBeNull();
  });

  it("tells a battle's hit, K.O. and the last one standing", () => {
    expect(announce(battle(), battle({ hearts: 2 }))?.text).toBe(
      "Touché · −1 cœur",
    );
    expect(announce(battle({ hearts: 1 }), battle({ hearts: 0 }))?.tone).toBe(
      "white",
    );
    expect(announce(battle({ left: 2 }), battle({ left: 1 }))?.text).toBe(
      "Dernier debout !",
    );
  });

  it("tells who has the bomb", () => {
    const bomb = (holder: ArenaHudKart | null): BombHud => ({
      game: "bomb",
      holder,
      fuseLeft: 5000,
      fuse: 10000,
      exploded: null,
      times: [],
    });
    expect(announce(bomb(kart("Rex")), bomb(kart("Toi", true)))?.text).toBe(
      "Tu as la bombe",
    );
    expect(announce(bomb(kart("Toi", true)), bomb(kart("Rex")))?.tone).toBe(
      "gold",
    );
  });

  it("tells a zone scored, big when it's the player's", () => {
    const zone = (points: number, taken: boolean): ZoneHud => ({
      game: "zone",
      target: 5,
      open: !taken,
      distance: 40,
      takenBy: taken ? kart("Toi", true) : null,
      scores: [{ ...kart("Toi", true), points }],
    });
    const scored = announce(zone(2, false), zone(3, true));
    expect(scored?.text).toContain("3 / 5");
    expect(scored?.big).toBeTruthy();
  });

  it("keeps the flag carrier's line while nothing happens", () => {
    const flag: FlagHud = {
      game: "flag",
      scores: [0, 0],
      target: 3,
      carrying: true,
      stolen: false,
      dropped: false,
      blocked: false,
      baseDistance: 120,
      chasers: 0,
    };
    expect(standing(flag, null)?.short).toBe("Ramène le drapeau");
    // (its own flag away: it can't score, the line says so)
    expect(
      standing({ ...flag, stolen: true, blocked: true }, null)?.short
    ).toBe("Récupère ton drapeau");
    expect(standing(battle(), null)).toBeNull();
  });
});
