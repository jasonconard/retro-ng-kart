import { AIM_FORWARD, PowerId } from "../models/power";
import { Driver } from "../models/driver";
import { DRIFT_BLUE_TIME, DRIFT_TURBOS, Racer } from "../models/racer";
import { TALENTS } from "../../menu/catalog";
import { TALENTS_EN } from "../../menu/catalog-en";
import { Scene } from "three";
import { spinKart } from "../traps/trap";
import { PowerHost, Powers, STRIKE } from "../world/powers";
import { bumpKarts } from "./kart-bumps";
import { topSpeed } from "./kart-items";
import { applyStart } from "./start-gauge";
import {
  boostTime,
  CANNON_START,
  CANNON_TIME,
  CHILI_TIME,
  driftCharge,
  easeAura,
  KEEP_CHANCE,
  keepsItem,
  lightningProof,
  RECIPE_TIME,
  RIFF_SPIN,
  ROAR_PUSH,
  SHADE_PACE,
  SHADE_REACH,
  shaded,
  SHADOW_CHARGE,
  shieldTime,
  shockTaken,
  spinShare,
  splashBoost,
  STAR_PACE,
  startBoost,
  stepTalents,
  VIKING_SHOCK,
} from "./talents";

function kart(id: string, x = 0, y = 0, weight = 3): Racer {
  const racer = new Racer({
    driver: {
      id,
      stats: { speed: 3, traction: 3, handling: 3, weight },
    } as Driver,
    rotation: 0,
  });
  racer.x = x;
  racer.y = y;
  racer.angle = 0;
  racer.difficulty = 1;
  racer.fallStart = -1;
  racer.jumpStart = -1;
  racer.accelerationLevel = 200;
  racer.speed = 0;
  racer.hitHalfLength = 6;
  racer.hitHalfWidth = 5;
  return racer;
}

/** Des objets sans rien autour : ce qui a été donné, les boosts reçus */
function objects(racers: Racer[]) {
  const boosts: [Racer, number, number][] = [];
  const kept: Racer[] = [];
  const host: PowerHost = {
    heightAt: () => 0,
    isWall: () => false,
    setBonus: (racer, amount, time) => boosts.push([racer, amount, time]),
    push: () => undefined,
    rankOf: () => 0.5,
    swap: () => undefined,
    sound: () => undefined,
    kept: (racer) => kept.push(racer),
  };
  const powers = new Powers(new Scene(), racers, host, null, { spots: [] });
  const use = (racer: Racer, power: PowerId, now: number, uses = 1) => {
    racer.power = power;
    racer.powerUses = uses;
    powers.use(racer, now, AIM_FORWARD);
  };
  return { powers, use, boosts, kept };
}

/** Le dernier pas de chaque kart, jusqu'à ce que son allure se pose */
const settle = (racers: Racer[], starlit?: (racer: Racer) => boolean) => {
  for (let k = 0; k < 300; k++) {
    stepTalents(racers, starlit);
  }
};

describe("les talents des pilotes", () => {
  afterEach(() => vi.restoreAllMocks());

  it("ont chacun leur texte, en français et en anglais, sans objet de soin inventé", () => {
    expect(Object.keys(TALENTS_EN).sort()).toEqual(Object.keys(TALENTS).sort());
    expect(Object.keys(TALENTS)).toHaveLength(14);
    expect(TALENTS["nonna-nitro"].description).toContain("bouclier");
    expect(TALENTS_EN["nonna-nitro"].description).toContain("shield");
  });

  it("un pilote inconnu, ou sans talent de course, n'a rien", () => {
    for (const id of ["inconnu", "dj-neon", "capitaine-fantome"]) {
      const one = kart(id);
      expect(shockTaken(one)).toBe(1);
      expect(boostTime(one)).toBe(1);
      expect(shieldTime(one)).toBe(1);
      expect(driftCharge(one)).toBe(1);
      expect(spinShare(one)).toBe(1);
      expect(splashBoost(one)).toBeNull();
      expect(startBoost(one, null)).toBeNull();
      expect(lightningProof(one)).toBe(false);
      expect(keepsItem(one, false, () => 0)).toBe(false);
    }
    expect(shockTaken({})).toBe(1);
    expect(shockTaken({ driver: null })).toBe(1);
  });

  describe("Dark Bald", () => {
    it("ralentit un peu les karts tout proches, pas lui, pas les autres", () => {
      const dark = kart("dark-bald");
      const near = kart("loki", SHADE_REACH - 5);
      const far = kart("tooney", SHADE_REACH + 5);
      const twin = kart("dark-bald", -10);
      settle([dark, near, far, twin]);
      expect(near.aura).toBe(SHADE_PACE);
      expect(far.aura).toBe(1);
      expect(dark.aura).toBe(1);
      expect(twin.aura).toBe(1);
      expect(topSpeed(near)).toBeCloseTo(topSpeed(far) * SHADE_PACE);
      // (reparti : son allure revient)
      dark.x = twin.x = 500;
      settle([dark, near, far, twin]);
      expect(near.aura).toBe(1);
    });

    it("ni sur un autre étage de la piste, ni quand il tombe", () => {
      const dark = kart("dark-bald");
      const near = kart("loki", 10);
      expect(shaded(near, [dark, near])).toBe(true);
      expect(shaded(near, [dark, near], () => true)).toBe(false);
      dark.fallStart = 5;
      expect(shaded(near, [dark, near])).toBe(false);
    });
  });

  it("Luna Star file sous les étoiles, et seulement là", () => {
    const luna = kart("luna-star");
    const other = kart("loki", 200);
    settle([luna, other], () => true);
    expect(luna.aura).toBe(STAR_PACE);
    expect(other.aura).toBe(1);
    settle([luna, other], () => false);
    expect(luna.aura).toBe(1);
    settle([luna, other]);
    expect(luna.aura).toBe(1);
  });

  it("l'allure change en douceur", () => {
    const one = kart("loki");
    easeAura(one, 0.9);
    expect(one.aura).toBeLessThan(1);
    expect(one.aura).toBeGreaterThan(0.98);
  });

  describe("les chocs", () => {
    /** `by` fonce dans `racer`, devant lui : la poussée que `racer` reçoit */
    const crash = (racer: Racer, by: Racer) => {
      racer.y = 8;
      by.y = 0;
      by.speed = 3;
      racer.speed = 1;
      bumpKarts(
        [racer, by],
        () => false,
        () => undefined
      );
      return Math.hypot(racer.knockX, racer.knockY);
    };

    it("Loki en prend moins", () => {
      const taken = crash(kart("loki"), kart("tooney"));
      const usual = crash(kart("tina"), kart("tooney"));
      expect(usual).toBeGreaterThan(0);
      expect(taken).toBeCloseTo(usual * VIKING_SHOCK);
    });

    it("Rex écarte les karts plus légers que lui, pas les autres", () => {
      const light = crash(kart("tina", 0, 0, 2), kart("rex-rumble", 0, 0, 6));
      const usual = crash(kart("tina", 0, 0, 2), kart("captain", 0, 0, 6));
      expect(light).toBeCloseTo(usual * ROAR_PUSH);
      const heavy = crash(kart("bolt", 0, 0, 6), kart("rex-rumble", 0, 0, 6));
      const same = crash(kart("bolt", 0, 0, 6), kart("captain", 0, 0, 6));
      expect(heavy).toBeCloseTo(same);
    });
  });

  it("Tooney repart avec un élan, les autres non", () => {
    expect(splashBoost(kart("tooney"))?.boost).toBeGreaterThan(1);
    expect(splashBoost(kart("loki"))).toBeNull();
  });

  describe("Hat Trick", () => {
    it("garde un objet une fois sur six, jamais deux fois le même", () => {
      const hat = kart("hat-trick");
      expect(keepsItem(hat, false, () => KEEP_CHANCE - 0.01)).toBe(true);
      expect(keepsItem(hat, false, () => KEEP_CHANCE)).toBe(false);
      expect(keepsItem(hat, true, () => 0)).toBe(false);
    });

    it("l'objet reste dans sa main, une fois de plus, et il le voit", () => {
      vi.spyOn(Math, "random").mockReturnValue(0);
      const hat = kart("hat-trick");
      const { use, powers, kept } = objects([hat]);
      use(hat, "carrot", 1000);
      expect(hat.power).toBe("carrot");
      expect(hat.powerUses).toBe(1);
      expect(kept).toEqual([hat]);
      // (gardé : le même, utilisé encore, s'en va)
      powers.use(hat, 5000, AIM_FORWARD);
      expect(hat.power).toBeNull();
      expect(kept).toHaveLength(1);
    });

    it("un objet à plusieurs coups : seul le dernier peut rester, une fois", () => {
      vi.spyOn(Math, "random").mockReturnValue(0);
      const hat = kart("hat-trick");
      const { use, powers, kept } = objects([hat]);
      use(hat, "tripleStar", 1000, 2);
      expect(hat.powerUses).toBe(1);
      expect(kept).toHaveLength(0);
      powers.use(hat, 3000, AIM_FORWARD);
      expect(hat.power).toBe("tripleStar");
      expect(hat.powerUses).toBe(1);
      expect(kept).toHaveLength(1);
    });

    it("jamais la soucoupe, jamais pour un autre pilote", () => {
      vi.spyOn(Math, "random").mockReturnValue(0);
      const hat = kart("hat-trick");
      const other = kart("loki", 300);
      const { use, kept } = objects([hat, other]);
      use(hat, "ufo", 1000);
      use(other, "carrot", 1000);
      expect(hat.power).toBeNull();
      expect(other.power).toBeNull();
      expect(kept).toHaveLength(0);
    });
  });

  it("Turbo Tina : un élan même sans départ réussi, plus long s'il l'est ; calée, comme les autres", () => {
    const start = (id: string, result: Parameters<typeof applyStart>[1]) => {
      const racer = kart(id);
      const given: number[][] = [];
      applyStart(racer, result, 100, (_, boost, time) =>
        given.push([boost, time])
      );
      return { racer, given };
    };
    expect(start("turbo-tina", "normal").given).toEqual([
      [CANNON_START.boost, CANNON_START.time],
    ]);
    expect(start("loki", "normal").given).toEqual([]);
    const { boost, time } = DRIFT_TURBOS[2];
    expect(start("turbo-tina", "turbo").given).toEqual([
      [boost, time * CANNON_TIME],
    ]);
    expect(start("loki", "turbo").given).toEqual([[boost, time]]);
    // (le petit élan reste sous celui d'un bon départ)
    expect(CANNON_START.time).toBeLessThan(DRIFT_TURBOS[1].time * CANNON_TIME);
    const stalled = start("turbo-tina", "stall");
    expect(stalled.given).toEqual([]);
    expect(stalled.racer.spinUntil).toBeGreaterThan(100);
  });

  it("Captain Bolt : la Foudre de guerre ne lui fait rien, ni à son bouclier", () => {
    const caster = kart("loki");
    const bolt = kart("captain-bolt", 0, 60);
    const { use, powers } = objects([caster, bolt]);
    bolt.shieldUntil = 9000;
    use(caster, "lightning", 1000);
    powers.update(1000 + STRIKE.time);
    expect(bolt.spinUntil).toBeLessThan(1000);
    expect(bolt.shieldUntil).toBe(9000);
    const other = kart("tooney", 0, 60);
    const again = objects([caster, other]);
    again.use(caster, "lightning", 1000);
    again.powers.update(1000 + STRIKE.time);
    expect(other.spinUntil).toBeGreaterThan(1000);
  });

  it("Nonna Nitro : son bouclier tient plus longtemps", () => {
    const shield = (id: string) => {
      const one = kart(id);
      objects([one]).use(one, "shield", 1000);
      return one.shieldUntil - 1000;
    };
    expect(shield("nonna-nitro")).toBeCloseTo(shield("loki") * RECIPE_TIME);
  });

  it("Chef Pepper : les boosts de ses objets durent plus longtemps, sans être plus forts", () => {
    for (const power of ["carrot", "burger", "rainbow", "comet"] as const) {
      const given = (id: string) => {
        const one = kart(id);
        const { use, boosts } = objects([one]);
        use(one, power, 1000);
        return boosts[0];
      };
      const [, amount, time] = given("chef-pepper");
      const [, usual, usualTime] = given("loki");
      expect(amount).toBe(usual);
      expect(time).toBeCloseTo(usualTime * CHILI_TIME);
    }
  });

  it("Ninja Drift : ses mini-turbos chargent plus vite", () => {
    expect(driftCharge(kart("ninja-drift"))).toBe(SHADOW_CHARGE);
    expect(DRIFT_BLUE_TIME * SHADOW_CHARGE).toBeLessThan(DRIFT_BLUE_TIME);
  });

  it("Punk Fox : ses tête-à-queue durent moins (un piège, un objet)", () => {
    const fox = kart("punk-fox");
    const other = kart("loki");
    spinKart(fox, 1000, 1500);
    spinKart(other, 1000, 1500);
    expect(fox.spinUntil - 1000).toBeCloseTo(1500 * RIFF_SPIN);
    expect(other.spinUntil - 1000).toBe(1500);
  });
});
