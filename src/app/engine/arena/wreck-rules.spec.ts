import { Racer } from "../models/racer";
import {
  SHOVE_FADE,
  SHOVE_MOST,
  SPIN_POINTS,
  YAW_FADE,
  engineState,
  gearSlips,
  heatUp,
  hitPoints,
  impactOf,
  newWear,
  spinTurn,
  wearOut,
  wornPace,
  wornPull,
  zoneToward,
} from "./wreck-rules";

const TOP = 200 / 150;
const kart = (x: number, y: number, angle: number, speed: number) =>
  ({
    x,
    y,
    angle,
    speed,
    difficulty: 150,
    // (un pilote de l'ordinateur : son milieu est sa place)
    ai: {},
    hitHalfLength: 5,
    hitHalfWidth: 3,
    driver: { stats: { weight: 3 } },
  }) as unknown as Racer;

/** Tout ce qu'un tête-à-queue tourne avant de s'arrêter (degrés) */
const turned = (yaw: number) => Math.abs(yaw) / (1 - YAW_FADE);

describe("Destruction : les règles d'un choc", () => {
  it("dit la zone touchée", () => {
    // (angle 0 : le kart regarde vers +y, sa gauche est vers +x)
    expect(zoneToward(0, 0, 1)).toBe("front");
    expect(zoneToward(0, 0, -1)).toBe("back");
    expect(zoneToward(0, 1, 0)).toBe("left");
    expect(zoneToward(0, -1, 0)).toBe("right");
  });

  it("un choc de plein fouet dans le flanc : tout pour celui qui fonce, pas de rotation", () => {
    const hit = impactOf(kart(0, 0, 0, TOP), kart(0, 7, Math.PI / 2, 0))!;
    expect(hit.force).toBeCloseTo(1);
    expect(hit.a).toMatchObject({ zone: "front", share: 1 });
    expect(hit.b.share).toBe(0);
    expect(["left", "right"]).toContain(hit.b.zone);
    expect(hit.b.wear).toBeGreaterThan(hit.a.wear);
    expect(turned(hit.b.yaw)).toBeLessThan(5);
    expect(hitPoints(hit.force, hit.a.share)).toBe(10);
    expect(hitPoints(hit.force, hit.b.share)).toBe(0);
  });

  it("touché sur le coin arrière, il part en tête-à-queue, dans le bon sens", () => {
    // (b regarde vers +x ; a monte vers +y et tape derrière son milieu)
    const b = kart(3.5, 5, Math.PI / 2, 0);
    const hit = impactOf(kart(0, 0, 0, TOP), b)!;
    expect(spinTurn(turned(hit.b.yaw))).not.toBeNull();
    // (son arrière poussé vers +y, son nez vers -y : l'angle grandit de +x vers -y)
    expect(hit.b.yaw).toBeGreaterThan(0);
    const other = impactOf(kart(7, 0, 0, TOP), b)!;
    expect(other.b.yaw).toBeLessThan(0);
  });

  it("en marche arrière, le coffre encaisse : l'avant reste neuf", () => {
    const back = impactOf(
      kart(0, 0, Math.PI, -TOP),
      kart(0, 7, Math.PI / 2, 0)
    )!;
    const front = impactOf(kart(0, 0, 0, TOP), kart(0, 7, Math.PI / 2, 0))!;
    expect(back.a.zone).toBe("back");
    expect(back.a.share).toBe(1);
    expect(back.a.wear).toBeLessThan(front.a.wear / 2);
    expect(back.b.wear).toBeCloseTo(front.b.wear);
  });

  it("attaquer use peu l'avant ; le flanc touché, le moteur prend plus que celui qui fonce", () => {
    const hit = impactOf(kart(0, 0, 0, TOP), kart(0, 7, Math.PI / 2, 0))!;
    expect(hit.a.wear).toBeCloseTo(0.08);
    expect(hit.b.wear).toBeCloseTo(0.4);
    const [by, struck] = [newWear(), newWear()];
    wearOut(by, hit.a.zone, hit.a.wear);
    wearOut(struck, hit.b.zone, hit.b.wear);
    expect(struck.front).toBeGreaterThan(by.front * 1.5);
    // (de face, les deux trinquent)
    const headOn = impactOf(kart(0, 0, 0, TOP), kart(0, 9, Math.PI, TOP))!;
    expect(headOn.a.wear).toBeGreaterThan(hit.a.wear * 4);
    expect(headOn.b.wear).toBeCloseTo(headOn.a.wear);
  });

  it("le kart touché est poussé dans le sens du choc, plus loin s'il est rapide ou léger", () => {
    const far = (speed: number, weight = 3) => {
      const struck = kart(0, 7, Math.PI / 2, 0);
      struck.driver.stats.weight = weight;
      const hit = impactOf(kart(0, 0, 0, speed), struck)!;
      expect(hit.b.shoveY).toBeGreaterThan(0);
      expect(Math.hypot(hit.a.shoveX, hit.a.shoveY)).toBeLessThan(0.01);
      return Math.hypot(hit.b.shoveX, hit.b.shoveY) / (1 - SHOVE_FADE);
    };
    // (en px : trois à quatre longueurs de kart à pleine vitesse, une demie au ralenti)
    expect(far(TOP)).toBeGreaterThan(43);
    expect(far(TOP)).toBeLessThan(58);
    expect(far(TOP * 0.3)).toBeLessThan(10);
    expect(far(TOP, 1)).toBeGreaterThan(far(TOP, 5) * 1.2);
    expect(far(TOP * 3)).toBeCloseTo(SHOVE_MOST / (1 - SHOVE_FADE));
  });

  it("la fumée dit l'état du moteur : aucune, blanche, grise, noire", () => {
    const state = (front: number, heat = 0) =>
      engineState({ ...newWear(), left: 1, front, heat });
    expect([0, 0.2, 0.5, 0.95].map((front) => state(front))).toEqual([
      0, 1, 2, 3,
    ]);
    expect(state(0.6, 0.5)).toBe(3);
    expect(state(0, 0.1)).toBe(2);
  });

  it("un frôlement ou deux karts qui s'éloignent ne comptent pas", () => {
    expect(impactOf(kart(0, 0, 0, 0.1), kart(0, 7, 0, 0))).toBeNull();
    expect(impactOf(kart(0, 0, Math.PI, 1), kart(0, 7, 0, 1))).toBeNull();
  });

  it("compte les tête-à-queue, bien plus qu'un choc", () => {
    expect([40, 90, 200, -340].map((d) => spinTurn(d))).toEqual([
      null,
      90,
      180,
      360,
    ]);
    expect(SPIN_POINTS[90]).toBeGreaterThan(hitPoints(1, 1));
  });

  it("l'avant fini chauffe jusqu'à l'abandon ; une autre zone finie déborde sur lui", () => {
    const wear = newWear();
    heatUp(wear, 60_000);
    expect(wear.heat).toBe(0);
    wearOut(wear, "left", 0.9);
    wearOut(wear, "left", 0.5);
    expect(wear.left).toBe(1);
    // (un flanc : une part au moteur tout de suite, le reste une fois fini)
    expect(wear.front).toBeCloseTo(0.35 + 0.24);
    const back = newWear();
    wearOut(back, "back", 0.9);
    expect(back.front).toBe(0);
    wearOut(wear, "front", 1);
    heatUp(wear, 9000);
    expect(wear.heat).toBeCloseTo(1);
  });

  it("abîmé, il tire d'un côté, traîne et sa boîte lâche", () => {
    const wear = newWear();
    expect([wornPace(wear), wornPull(wear)]).toEqual([1, 0]);
    expect(gearSlips(wear, 0)).toBe(false);
    Object.assign(wear, { left: 1, front: 0.9, back: 0.6 });
    expect(wornPull(wear)).toBeGreaterThan(0);
    expect(wornPace(wear)).toBeLessThan(0.85);
    expect(gearSlips(wear, 100)).toBe(true);
    expect(gearSlips(wear, 2000)).toBe(false);
  });
});
