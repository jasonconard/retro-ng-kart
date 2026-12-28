import { Racer } from "../models/racer";
import {
  SPIN_POINTS,
  YAW_FADE,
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
    expect(wear.front).toBeCloseTo(0.24);
    wearOut(wear, "front", 1);
    heatUp(wear, 11_000);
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
