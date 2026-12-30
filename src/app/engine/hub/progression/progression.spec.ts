import { describe, expect, it } from "vitest";
import { CARNET_REGIONS } from "../carnet/carnet-catalog";
import { bossChallenges, bossUnlocked } from "../boss/boss-catalog";
import { CHALLENGES } from "../challenges/challenge-catalog";
import { THEME_COURSES } from "../challenges/theme-courses";
import {
  SEALS,
  SEAL_EXCHANGES,
  SEAL_MILESTONES,
  milestoneOpen,
  nextMilestone,
  relayOpen,
  sealBalance,
  sealsEarned,
} from "./progression";
import { AbilitySet, PassageLock, RaceLoan, lockedAt } from "./abilities";

describe("seals", () => {
  it("counts 1 per bronze, 2 per silver, 3 per gold, 5 per boss", () => {
    expect(sealsEarned({}, 0)).toBe(0);
    expect(sealsEarned({ a: 1, b: 2, c: 3, d: 0 }, 0)).toBe(6);
    expect(sealsEarned({ a: 3 }, 2)).toBe(3 + 2 * SEALS.boss);
    expect(sealsEarned({}, 0, 0, 4)).toBe(4 * SEALS.islet);
    // (a value out of range from an old save: kept within 0..3)
    expect(sealsEarned({ a: 7, b: -1 }, 0)).toBe(3);
  });

  it("reads an old save as it is (its medals and bosses: nothing to convert)", () => {
    const medals = Object.fromEntries(
      CHALLENGES.filter((c) => c.kind === "trial").map((c) => [c.id, 1])
    );
    expect(sealsEarned(medals, 1)).toBe(
      Object.keys(medals).length + SEALS.boss
    );
  });

  it("opens its milestones in order, the next one to come", () => {
    const seals = SEAL_MILESTONES.map((m) => m.seals);
    expect([...seals].sort((a, b) => a - b)).toEqual(seals);
    expect(nextMilestone(0)).toBe(SEAL_MILESTONES[0]);
    expect(milestoneOpen(SEAL_MILESTONES[0], SEAL_MILESTONES[0].seals)).toBe(
      true
    );
    expect(nextMilestone(10_000)).toBeNull();
    // (every tier reachable with all the island's gold medals and its bosses)
    const all = CHALLENGES.length * 3 + 2 * SEALS.boss;
    expect(SEAL_MILESTONES.every((m) => m.seals <= all)).toBe(true);
  });

  it("spends seals on exchanges, never the total earned, never below zero", () => {
    const item = SEAL_EXCHANGES[0];
    expect(sealBalance(30, [item.id])).toBe(30 - item.price);
    expect(sealBalance(3, [item.id])).toBe(0);
    expect(sealBalance(30, ["unknown"])).toBe(30);
  });
});

describe("relays", () => {
  it("places one relay in every zone", () => {
    for (const region of CARNET_REGIONS) {
      expect(THEME_COURSES[region.id]?.relay, region.id).toBeTruthy();
    }
  });

  it("opens a zone's relay with bronze on its three base challenges (the boss rule)", () => {
    for (const region of CARNET_REGIONS) {
      const base = bossChallenges(region.id);
      expect(base.length, region.id).toBe(3);
      const medals: Record<string, number> = {};
      expect(relayOpen(region.id, medals, bossChallenges)).toBe(false);
      for (const challenge of base.slice(0, 2)) {
        medals[challenge.id] = 3;
      }
      expect(relayOpen(region.id, medals, bossChallenges)).toBe(false);
      medals[base[2].id] = 1;
      expect(relayOpen(region.id, medals, bossChallenges)).toBe(true);
      expect(bossUnlocked(region.id, medals)).toBe(true);
    }
  });

  it("does not count themes for the boss or the relay", () => {
    const region = CARNET_REGIONS[0].id;
    const medals = Object.fromEntries(
      CHALLENGES.filter((c) => c.region === region && c.theme).map((c) => [
        c.id,
        3,
      ])
    );
    expect(relayOpen(region, medals, bossChallenges)).toBe(false);
    expect(bossUnlocked(region, medals)).toBe(false);
  });
});

describe("abilities", () => {
  const lock: PassageLock = {
    id: "lac",
    name: "Lac",
    ability: "amphibie",
    x: 100,
    y: 100,
    radius: 50,
  };

  it("locks a passage without its ability, frees it with it", () => {
    const set = new AbilitySet();
    expect(lockedAt(110, 100, (id) => set.has(id), [lock])).toBe(lock);
    expect(lockedAt(300, 100, (id) => set.has(id), [lock])).toBeNull();
    set.owned.add("amphibie");
    expect(lockedAt(110, 100, (id) => set.has(id), [lock])).toBeNull();
  });

  it("lends a course's abilities for the race, takes them back after", () => {
    const set = new AbilitySet();
    const loan = new RaceLoan(set);
    loan.start({ x: 10, y: 20, rotation: 30 } as never, ["amphibie"]);
    expect(set.has("amphibie")).toBe(true);
    expect(loan.active).toBe(true);
    expect(loan.finish()).toEqual({ x: 10, y: 20, rotation: 30 });
    expect(set.has("amphibie")).toBe(false);
    expect(loan.active).toBe(false);
  });

  it("never takes back an ability owned", () => {
    const set = new AbilitySet(["amphibie"]);
    const loan = new RaceLoan(set);
    loan.start(null, ["amphibie"]);
    // (lent all the same: the race reads the loan only; owned, no floats at sea before)
    expect(set.lent.has("amphibie")).toBe(true);
    loan.finish();
    expect(set.lent.has("amphibie")).toBe(false);
    expect(set.has("amphibie")).toBe(true);
  });

  it("annonce le prêt à qui n'a pas la capacité, jamais à qui l'a", () => {
    const loan = new RaceLoan(new AbilitySet(["amphibie"]));
    loan.start(null, ["amphibie", "rapetisser"]);
    expect(loan.news).toEqual(["rapetisser"]);
    loan.finish();
    expect(loan.news).toEqual([]);
  });

  it("puts a guest back where it was before the race, wherever it raced", () => {
    // (the guest invited far from the race: its spot kept at the start, given back)
    const loan = new RaceLoan(new AbilitySet());
    const before = { x: 4200, y: 9100, rotation: 90 };
    loan.start(before as never);
    expect(loan.finish()).toEqual(before);
    // (a second finish: nothing more to put back)
    expect(loan.finish()).toBeNull();
  });
});
