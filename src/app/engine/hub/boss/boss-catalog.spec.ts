import {
  BOSSES,
  BOSS_CHALLENGE_KINDS,
  LEGACY_UNLOCK_SHARE,
  HEAVY_DAMAGE,
  HIT_DAMAGE,
  PLAYER_MAX_HP,
  PLAYER_MIN_HP,
  bossBeaten,
  bossChallengeProgress,
  bossChallenges,
  bossInfo,
  bossUnlocked,
  decodeBossArenas,
  drawBossPower,
  legacyBossUnlocked,
  playerBossHp,
  zoneShare,
} from "./boss-catalog";

const progress = (places: number, animals: number) => ({
  places: { found: places, total: 10 },
  animals: { found: animals, total: 10 },
});

describe("boss-catalog", () => {
  it("unlocks a boss once its zone's 3 challenges have bronze", () => {
    expect(BOSS_CHALLENGE_KINDS).toEqual(["trial", "drift", "jump"]);
    expect(bossUnlocked("desert", {})).toBe(false);
    expect(
      bossUnlocked("desert", {
        "trial-desert": 1,
        "drift-desert": 1,
        "jump-desert": 1,
      })
    ).toBe(true);
    // (silver, gold: as good)
    expect(
      bossUnlocked("desert", {
        "trial-desert": 3,
        "drift-desert": 2,
        "jump-desert": 1,
      })
    ).toBe(true);
    // (another zone's medals: not its own)
    expect(
      bossUnlocked("sakura", {
        "trial-desert": 1,
        "drift-desert": 1,
        "jump-desert": 1,
      })
    ).toBe(false);
  });

  it("2 challenges out of 3: no boss, its progress told", () => {
    const medals = { "trial-desert": 2, "jump-desert": 1, "drift-desert": 0 };
    expect(bossUnlocked("desert", medals)).toBe(false);
    expect(bossChallengeProgress("desert", medals)).toEqual({
      done: 2,
      total: 3,
    });
  });

  it("the notebook's challenge does not count", () => {
    const medals = { "trial-desert": 1, "drift-desert": 1, "carnet-desert": 3 };
    expect(bossUnlocked("desert", medals)).toBe(false);
    expect(bossChallengeProgress("desert", medals).done).toBe(2);
    expect(
      bossChallenges("desert").some((challenge) => challenge.kind === "carnet")
    ).toBe(false);
  });

  it("each boss's zone has its 3 challenges (a time trial, a drift, a jump)", () => {
    for (const boss of BOSSES) {
      expect(
        bossChallenges(boss.zone)
          .map((challenge) => challenge.kind)
          .sort()
      ).toEqual(["drift", "jump", "trial"]);
    }
    expect(BOSSES.map((boss) => [boss.id, boss.zone])).toEqual([
      ["sand-serpent", "desert"],
      ["wukong", "bambou"],
      ["bourbeux", "sud"],
      ["kraken", "basalte"],
      ["dragon-azur", "gres"],
      ["aigle", "montagne"],
      ["roi-champignon", "nord"],
      ["colosse", "toundra"],
      ["titan-lave", "volcan"],
      ["capitaine", "cote"],
      ["dj-neon", "ville"],
      ["moissonneuse", "campagne"],
      ["carpe-celeste", "sakura"],
    ]);
  });

  it("the former rule: 80 % of its zone (places and animals together)", () => {
    expect(LEGACY_UNLOCK_SHARE).toBe(0.8);
    expect(zoneShare(progress(8, 7))).toBeCloseTo(0.75);
    expect(legacyBossUnlocked(progress(8, 7))).toBe(false);
    expect(legacyBossUnlocked(progress(10, 6))).toBe(true);
    expect(legacyBossUnlocked(progress(6, 10))).toBe(true);
    // (an empty zone: never)
    expect(
      legacyBossUnlocked({
        places: { found: 0, total: 0 },
        animals: { found: 0, total: 0 },
      })
    ).toBe(false);
  });

  it("gives the player 3 to 7 hearts by weight, accessory and talent", () => {
    expect([PLAYER_MIN_HP, PLAYER_MAX_HP]).toEqual([3, 7]);
    expect(playerBossHp({ weight: 1 })).toBe(3);
    expect(playerBossHp({ weight: 2 })).toBe(3);
    expect(playerBossHp({ weight: 3 })).toBe(4);
    expect(playerBossHp({ weight: 7 })).toBe(6);
    expect(playerBossHp({ weight: 3, gadget: "pare-choc" })).toBe(5);
    expect(playerBossHp({ weight: 3, gadget: "anchor" })).toBe(5);
    expect(playerBossHp({ weight: 3, gadget: "dune-crest" })).toBe(5);
    // (an accessory with no defence)
    expect(playerBossHp({ weight: 3, gadget: "wing" })).toBe(4);
    expect(playerBossHp({ weight: 3, driver: "loki" })).toBe(5);
    // (kept within 3..7, whatever the kart)
    expect(
      playerBossHp({ weight: 7, gadget: "pare-choc", driver: "loki" })
    ).toBe(7);
    expect(playerBossHp({ weight: 99, gadget: "anchor", driver: "loki" })).toBe(
      7
    );
    expect(playerBossHp({ weight: -4 })).toBe(3);
    expect(playerBossHp({ weight: Number.NaN })).toBe(3);
    for (let weight = 0; weight <= 9; weight++) {
      for (const gadget of [null, "anchor", "dune-crest"]) {
        for (const driver of [null, "loki"]) {
          const hp = playerBossHp({ weight, gadget, driver });
          expect(hp).toBeGreaterThanOrEqual(3);
          expect(hp).toBeLessThanOrEqual(7);
        }
      }
    }
  });

  it("takes a heart for a rock, two for the serpent's blow", () => {
    expect(HIT_DAMAGE).toBe(1);
    expect(HEAVY_DAMAGE).toBe(2);
  });

  it("names the serpent's texts, its reward, its success", () => {
    expect(BOSSES[0]).toEqual(
      expect.objectContaining({
        success: "Charmeur de serpent",
        coins: 250,
        place: "Désert d'Ocre",
        accessory: { id: "dune-crest", name: "Crête des dunes" },
      })
    );
  });

  it("reads the bosses beaten in the browser (the garage's reward)", () => {
    localStorage.removeItem("retro-ng-kart.bosses.v1");
    expect(bossBeaten("sand-serpent")).toBe(false);
    localStorage.setItem(
      "retro-ng-kart.bosses.v1",
      JSON.stringify({ beaten: ["sand-serpent"] })
    );
    expect(bossBeaten("sand-serpent")).toBe(true);
    localStorage.setItem("retro-ng-kart.bosses.v1", "{broken");
    expect(bossBeaten("sand-serpent")).toBe(false);
    localStorage.removeItem("retro-ng-kart.bosses.v1");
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

  it("names Wukong: the bamboo grove's zone, 4 phases, 5 hearts, 400 coins, no accessory", () => {
    expect(bossInfo("wukong")).toEqual(
      expect.objectContaining({
        zone: "bambou",
        place: "Clairière des bambous",
        phases: 4,
        playerHp: 5,
        coins: 400,
        success: "Dompteur du roi singe",
        accessory: null,
      })
    );
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      seen.add(drawBossPower(bossInfo("wukong")!, () => i / 200));
    }
    expect(seen.has("missile")).toBe(true);
  });

  it("reads Wukong's perches, leaves out the broken ones", () => {
    const arena = {
      id: "wukong",
      name: "Clairière des bambous",
      zone: "sakura",
      x: 100,
      y: 200,
      radius: 200,
      direction: 0,
      perches: [{ x: 120, y: 230, h: 40 }, { x: "a", y: 0, h: 3 }, null],
    };
    expect(decodeBossArenas([arena])[0].perches).toEqual([
      { x: 120, y: 230, h: 40 },
    ]);
    expect(
      decodeBossArenas([{ ...arena, perches: undefined }])[0].perches
    ).toBeUndefined();
  });
});
