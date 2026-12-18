import {
  BOSSES,
  BOSS_UNLOCK_SHARE,
  PLAYER_BASE_HP,
  bossUnlocked,
  decodeBossArenas,
  drawBossPower,
  playerBossHp,
  zoneShare,
} from "./boss-catalog";

const progress = (places: number, animals: number) => ({
  places: { found: places, total: 10 },
  animals: { found: animals, total: 10 },
});

describe("boss-catalog", () => {
  it("unlocks a boss at 80 % of its zone (places and animals together)", () => {
    expect(BOSS_UNLOCK_SHARE).toBe(0.8);
    expect(zoneShare(progress(8, 7))).toBeCloseTo(0.75);
    expect(bossUnlocked(progress(8, 7))).toBe(false);
    expect(bossUnlocked(progress(10, 6))).toBe(true);
    expect(bossUnlocked(progress(6, 10))).toBe(true);
    expect(bossUnlocked(progress(10, 10))).toBe(true);
    // (an empty zone: never)
    expect(
      bossUnlocked({
        places: { found: 0, total: 0 },
        animals: { found: 0, total: 0 },
      })
    ).toBe(false);
    expect(BOSSES[0]).toEqual(
      expect.objectContaining({ id: "sand-serpent", zone: "desert" })
    );
  });

  it("gives the player 5 + weight / 2 + its defence accessory + its talent", () => {
    expect(PLAYER_BASE_HP).toBe(5);
    expect(playerBossHp({ weight: 1 })).toBe(5);
    expect(playerBossHp({ weight: 3 })).toBe(6);
    expect(playerBossHp({ weight: 6 })).toBe(8);
    expect(playerBossHp({ weight: 3, gadget: "pare-choc" })).toBe(8);
    expect(playerBossHp({ weight: 3, gadget: "anchor" })).toBe(7);
    // (an accessory with no defence)
    expect(playerBossHp({ weight: 3, gadget: "wing" })).toBe(6);
    expect(playerBossHp({ weight: 3, driver: "loki" })).toBe(7);
    expect(
      playerBossHp({ weight: 7, gadget: "pare-choc", driver: "loki" })
    ).toBe(11);
    expect(playerBossHp({ weight: Number.NaN })).toBe(5);
  });

  it("draws only the boss's own objects: missiles ×1 / ×3, rocks", () => {
    const boss = BOSSES[0];
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      seen.add(drawBossPower(boss, () => i / 200));
    }
    expect([...seen].sort()).toEqual(["missile", "rock", "tripleMissile"]);
    expect(drawBossPower(boss, () => 0.999_999)).toBe("rock");
  });

  it("reads the arenas of island.json, leaves out the broken ones", () => {
    const good = {
      id: "sand-serpent",
      name: "Serpent des sables",
      zone: "desert",
      x: 100,
      y: 200,
      radius: 230,
      direction: 90,
    };
    expect(decodeBossArenas([good])).toEqual([good]);
    expect(decodeBossArenas([{ ...good, id: "nobody" }])).toEqual([]);
    expect(decodeBossArenas([{ ...good, radius: 10 }])).toEqual([]);
    expect(decodeBossArenas(undefined)).toEqual([]);
  });
});
