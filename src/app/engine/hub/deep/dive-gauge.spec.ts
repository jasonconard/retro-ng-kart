import { diveGauge } from "./dive-gauge";

const WATER = { surface: 0, floorAt: () => -200 };
const at = (h: number) => ({ x: 0, y: 0, h });

describe("la jauge de profondeur (dive-gauge.ts)", () => {
  it("va du fond à la surface, sans hauteur visée en balade", () => {
    expect(diveGauge(at(-200), WATER, null, null)).toEqual({
      at: 0,
      aim: null,
      way: 0,
    });
    expect(diveGauge(at(-50), WATER, null, null)?.at).toBe(0.76);
    expect(diveGauge(at(-50), null, null, null)).toBeNull();
  });

  it("dit s'il faut monter ou descendre vers la route", () => {
    const aim = { h: -100, low: -235 };
    expect(diveGauge(at(-180), WATER, aim, null)?.way).toBe(1);
    expect(diveGauge(at(-40), WATER, aim, null)?.way).toBe(-1);
    expect(diveGauge(at(-108), WATER, aim, null)?.way).toBe(0);
  });

  it("rend la même jauge tant que rien ne change (pas de rendu pour rien)", () => {
    const one = diveGauge(at(-100), WATER, null, null);
    expect(diveGauge(at(-100.5), WATER, null, one)).toBe(one);
    expect(diveGauge(at(-60), WATER, null, one)).not.toBe(one);
  });
});
