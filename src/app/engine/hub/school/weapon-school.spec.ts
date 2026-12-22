import { describe, expect, it } from "vitest";
import { Scene } from "three";
import { Racer } from "../../models/racer";
import { Driver } from "../../models/driver";
import { POWERS, PowerId } from "../../models/power";
import { PowerHost, Powers } from "../../world/powers";
import {
  NO_BOOST,
  NO_PERMITS,
  SCHOOL_STORAGE_KEY,
  WEAPONS,
  WEAPON_UPGRADES,
  boostFor,
  cleanSchoolSave,
  examId,
  examLocked,
  nextExam,
  permitLevels,
  weaponBoost,
} from "./weapon-school";
import {
  EXAM_CHALLENGES,
  SCHOOL_SITE,
  examMedals,
  examSpec,
  examTargets,
  padOf,
} from "./exam-specs";

describe("l'école des armes : permis et améliorations", () => {
  it("un permis s'obtient au bronze de son examen, dans l'ordre", () => {
    expect(permitLevels({})).toEqual(NO_PERMITS);
    const medals = {
      [examId("missile", 1)]: 1,
      [examId("missile", 2)]: 3,
      // (le maître du rocher sans le débutant : rien)
      [examId("rock", 3)]: 2,
      [examId("shield", 1)]: 0,
    };
    const levels = permitLevels(medals);
    expect(levels.missile).toBe(2);
    expect(levels.rock).toBe(0);
    expect(levels.shield).toBe(0);
  });

  it("le permis donné par le prélude compte, et l'examen suivant prolonge la filière", () => {
    const levels = permitLevels({ [examId("missile", 2)]: 1 }, { missile: 1 });
    expect(levels.missile).toBe(2);
    expect(nextExam("missile", levels)).toBe(3);
    expect(nextExam("rock", levels)).toBe(1);
    // (tous obtenus : le maître reste proposé, pour l'or)
    expect(nextExam("missile", { ...levels, missile: 3 })).toBe(3);
    expect(examLocked("rock", 2, levels)).toBe("ex.locked");
    expect(examLocked("missile", 3, levels)).toBeNull();
  });

  it("les améliorations suivent le barème, jamais plus du double", () => {
    expect(weaponBoost(NO_PERMITS)).toEqual(NO_BOOST);
    const boost = weaponBoost({
      missile: 1,
      rock: 2,
      shuriken: 3,
      oil: 0,
      shield: 3,
    });
    expect(boost.missileSpeed).toBe(1.25);
    expect(boost.rockBlast).toBe(1.3);
    expect(boost.shurikenSpeed).toBe(1.5);
    expect(boost.oilSize).toBe(1);
    expect(boost.shieldTime).toBe(2);
    for (const weapon of WEAPONS) {
      const factors = WEAPON_UPGRADES[weapon].factors;
      expect(factors[0]).toBe(1);
      for (let i = 1; i < factors.length; i++) {
        expect(factors[i]).toBeGreaterThan(factors[i - 1]);
        expect(factors[i]).toBeLessThanOrEqual(2);
      }
    }
  });

  it("actives sur l'île en solo, coupées en ligne et dans les courses à part", () => {
    const levels = { ...NO_PERMITS, missile: 3 as const, shield: 2 as const };
    expect(boostFor("island", levels).missileSpeed).toBe(1.75);
    expect(boostFor("online", levels)).toEqual(NO_BOOST);
    expect(boostFor("classic", levels)).toEqual(NO_BOOST);
  });

  it("la sauvegarde : nettoyée, et le drapeau du prélude accepté sous ses formes", () => {
    expect(SCHOOL_STORAGE_KEY).toBe("retro-ng-kart.weapon-school.v1");
    expect(cleanSchoolSave(null).grants).toEqual({});
    expect(
      cleanSchoolSave({ grants: { missile: 2, rock: 9, nope: 1, oil: 1.5 } })
        .grants
    ).toEqual({ missile: 2 });
    expect(cleanSchoolSave({ missileBeginner: true }).grants).toEqual({
      missile: 1,
    });
    expect(cleanSchoolSave({ prelude: { missile: true } }).grants).toEqual({
      missile: 1,
    });
    // (un permis plus haut déjà là : gardé)
    expect(
      cleanSchoolSave({ grants: { missile: 3 }, missileBeginner: true }).grants
    ).toEqual({ missile: 3 });
  });
});

describe("l'école des armes : les examens", () => {
  it("quinze examens, cinq armes × trois permis, au stand du village", () => {
    expect(EXAM_CHALLENGES.length).toBe(15);
    expect(new Set(EXAM_CHALLENGES.map((c) => c.id)).size).toBe(15);
    for (const challenge of EXAM_CHALLENGES) {
      const spec = challenge.exam!;
      expect(challenge.kind).toBe("exam");
      expect(challenge.start).toEqual({
        x: padOf(spec.weapon).x,
        y: padOf(spec.weapon).y,
        name: "École des armes",
      });
      // (toutes les cibles dans le stand)
      const points = [
        ...spec.posts,
        ...spec.crosses,
        ...spec.turrets,
        ...spec.movers.map((m) => ({ x: m.cx + m.r, y: m.cy })),
        ...spec.movers.map((m) => ({ x: m.cx - m.r, y: m.cy })),
      ];
      for (const p of points) {
        expect(
          Math.hypot(p.x - SCHOOL_SITE.x, p.y - SCHOOL_SITE.y)
        ).toBeLessThan(SCHOOL_SITE.radius);
      }
      expect(examTargets(spec)).toBeGreaterThan(0);
    }
  });

  it("les médailles : bronze à 60 % (le permis), argent tout, or avec du temps", () => {
    const spec = examSpec("missile", 1);
    expect(examTargets(spec)).toBe(5);
    expect(examMedals(spec)).toEqual([300, 500, 650]);
    const shield = examSpec("shield", 1);
    expect(examMedals(shield)).toEqual([500, 700, 800]);
  });

  it("chaque filière se corse : du fixe, puis en roulant, puis en dérapage", () => {
    expect(examSpec("missile", 1).rule).toBe("any");
    expect(examSpec("missile", 2).rule).toBe("moving");
    expect(examSpec("missile", 3).rule).toBe("drift");
    expect(examSpec("missile", 1).movers.length).toBe(0);
    expect(examSpec("missile", 3).movers.length).toBe(6);
    expect(examSpec("oil", 3).pursuers.length).toBe(4);
    expect(examSpec("shield", 3).bolts!.count).toBeGreaterThan(
      examSpec("shield", 1).bolts!.count
    );
  });
});

function kart(x: number, y: number): Racer {
  const racer = new Racer({
    driver: { stats: { traction: 3, handling: 3, speed: 3 } } as Driver,
    rotation: 0,
    difficulty: 100,
  });
  racer.x = x;
  racer.y = y;
  racer.angle = 0;
  racer.fallStart = -1;
  racer.accelerationLevel = 200;
  return racer;
}

function host(): PowerHost {
  return {
    heightAt: () => 0,
    isWall: () => false,
    setBonus: () => undefined,
    push: () => undefined,
    rankOf: () => 0,
    swap: () => undefined,
    sound: () => undefined,
  };
}

function give(racer: Racer, power: PowerId) {
  racer.power = power;
  racer.powerUses = POWERS[power].uses;
  racer.powerRollUntil = -1;
}

describe("l'école des armes : les améliorations dans la course (world/powers.ts)", () => {
  it("le bouclier du joueur dure plus longtemps avec son permis, pas celui des IA", () => {
    const player = kart(0, 0);
    const ai = kart(50, 0);
    const levels = { ...NO_PERMITS, shield: 3 as const };
    const powers = new Powers(new Scene(), [player, ai], host(), null, {
      upgrades: (racer) =>
        racer === player ? boostFor("island", levels) : null,
    });
    give(player, "shield");
    give(ai, "shield");
    powers.use(player, 1000);
    powers.use(ai, 1000);
    expect(player.shieldUntil).toBe(1000 + 20_000);
    expect(ai.shieldUntil).toBe(1000 + 10_000);
  });

  it("en ligne (aucune amélioration donnée) : l'arme de base", () => {
    const player = kart(0, 0);
    const levels = { ...NO_PERMITS, shield: 3 as const };
    const powers = new Powers(new Scene(), [player], host(), null, {
      upgrades: () => boostFor("online", levels),
    });
    give(player, "shield");
    powers.use(player, 1000);
    expect(player.shieldUntil).toBe(11_000);
    expect(powers.boostOf(player)).toEqual(NO_BOOST);
  });

  it("la flaque d'huile plus large fait glisser plus loin de son centre", () => {
    const player = kart(0, 0);
    // (un kart à 11 px de la flaque : hors de la flaque de base, 8 px)
    const victim = kart(0, -14 - 11);
    const levels = { ...NO_PERMITS, oil: 3 as const };
    const powers = new Powers(new Scene(), [player, victim], host(), null, {
      upgrades: (racer) =>
        racer === player ? boostFor("island", levels) : null,
    });
    give(player, "oil");
    powers.use(player, 1000);
    powers.update(1016);
    expect(victim.spinUntil).toBeGreaterThan(1016);
  });
});
