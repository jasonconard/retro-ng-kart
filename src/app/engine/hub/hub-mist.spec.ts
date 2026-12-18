import { Color, Vector4 } from "three";
import { describe, expect, it } from "vitest";
import {
  GORGE_MIST,
  HUB_MIST,
  HubMist,
  MIST,
  MistWeather,
  driftMist,
  gorgeMistAt,
  mistCover,
} from "./hub-mist";
import { HUB_WIND } from "./hub-wind";

const CALM: MistWeather = {
  clouds: 0.3,
  fog: 0,
  rain: 0,
  drizzle: 0,
  wind: 0.3,
};
const SUNNY: MistWeather = {
  clouds: 0,
  fog: 0,
  rain: 0,
  drizzle: 0,
  wind: 0.3,
};
const RAIN: MistWeather = {
  clouds: 0.9,
  fog: 0.2,
  rain: 0.8,
  drizzle: 0,
  wind: 0.4,
};

describe("Gorge rouage's morning mist", () => {
  it("is thick at dawn, rises and thins in the morning, gone by day and at night", () => {
    const at = (hour: number, weather = CALM) => ({
      ...gorgeMistAt(hour, weather),
    });
    expect(at(2).amount).toBe(0);
    expect(at(5.5).amount).toBeGreaterThan(0.5);
    expect(at(6.5).amount).toBeGreaterThan(0.5);
    expect(at(8.5).amount).toBeLessThan(at(7).amount);
    expect(at(8.5).lift).toBeGreaterThan(at(6).lift);
    expect(at(8.5).thick).toBeGreaterThan(at(6).thick);
    for (const hour of [10.5, 12, 15, 17.5, 23, 0, 3]) {
      expect(at(hour).amount, `${hour} h`).toBe(0);
    }
    // (a thin return at dusk, lower than the dawn's)
    expect(at(20.5).amount).toBeGreaterThan(0);
    expect(at(20.5).amount).toBeLessThan(at(6).amount);
  });

  it("is denser in the rain, lighter under a clear sky, lingers when wet", () => {
    expect(gorgeMistAt(6, RAIN).amount).toBeGreaterThan(
      gorgeMistAt(6, SUNNY).amount
    );
    expect(gorgeMistAt(9.8, RAIN).amount).toBeGreaterThan(
      gorgeMistAt(9.8, SUNNY).amount
    );
    expect(gorgeMistAt(10.4, RAIN).amount).toBeGreaterThan(0);
    expect(gorgeMistAt(11.5, RAIN).amount).toBe(0);
  });
});

describe("the island's mist (shader banks)", () => {
  it("is thinner near the camera, thicker far, thinner high up", () => {
    const near = mistCover(0.6, 0, 0.5, 0);
    const far = mistCover(0.6, 5000, 0.5, 0);
    const high = mistCover(0.6, 5000, 0.5, 1000);
    expect(near).toBeCloseTo(0.6 * 0.35 * 0.85, 5);
    expect(far).toBeCloseTo(0.6 * 0.85, 5);
    expect(high).toBeCloseTo(far * 0.65, 5);
    expect(near).toBeLessThan(far);
  });

  it("follows the noise between 0.45 and 1.25, never above its cap, none at 0", () => {
    expect(mistCover(0.5, 5000, 0, 0)).toBeCloseTo(0.5 * 0.45, 5);
    expect(mistCover(0.5, 5000, 1, 0)).toBeCloseTo(0.5 * 1.25, 5);
    expect(mistCover(1, 5000, 1, 0)).toBe(MIST.cap);
    expect(mistCover(0, 5000, 1, 0)).toBe(0);
  });

  it("drifts with the wind (its layers opposite ways), faster in a strong wind, wrapped", () => {
    const calm = driftMist(new Vector4(), 1, 1, 0, 0);
    expect(calm.x).toBeCloseTo(MIST.drift[0][0], 5);
    const strong = driftMist(new Vector4(), 1, 1, 0, 1);
    expect(strong.x).toBeCloseTo(MIST.drift[0][1], 5);
    expect(strong.y).toBe(0);
    // (the second layer against the wind: wrapped below its period)
    expect(strong.z).toBeCloseTo(
      MIST.period * MIST.scales[1] - MIST.drift[1][1],
      3
    );
    // (a turn of the wind: the offset goes on from where it was, no jump)
    const d = driftMist(new Vector4(100, 100, 0, 0), 0.1, 0, 1, 0.5);
    expect(d.x).toBe(100);
    expect(d.y).toBeGreaterThan(100);
    expect(d.y).toBeLessThan(102);
  });

  it("eases between weathers, the gorge's mist at dawn, none under the rock", () => {
    const mist = new HubMist(true, false);
    const sky = { skyHorizon: new Color(0.5, 0.6, 0.7), night: 0 };
    HUB_WIND.uWindDir.value.set(1, 0);
    const fog: MistWeather = { ...SUNNY, fog: 1 };
    mist.update(0.5, 14, fog, sky);
    const first = HUB_MIST.uMist.value.x;
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(0.5);
    for (let k = 0; k < 40; k++) {
      mist.update(0.5, 14, fog, sky);
    }
    expect(HUB_MIST.uMist.value.x).toBeGreaterThan(0.95);
    expect(HUB_MIST.uMist.value.y).toBe(0);
    // (one noise layer on a low profile)
    expect(HUB_MIST.uMist.value.w).toBe(0);
    mist.update(0.5, 6, SUNNY, sky);
    expect(HUB_MIST.uMist.value.y).toBeGreaterThan(0);
    expect(HUB_MIST.uMist.value.z).toBeGreaterThan(GORGE_MIST.floor[0]);
    mist.update(0.5, 6, SUNNY, sky, true);
    expect(HUB_MIST.uMist.value.x + HUB_MIST.uMist.value.y).toBe(0);
    // (off: nothing)
    new HubMist(false, true).update(0.5, 6, fog, sky);
    expect(HUB_MIST.uMist.value.x + HUB_MIST.uMist.value.y).toBe(0);
  });

  it("is pale by day and dark at night", () => {
    const mist = new HubMist(true, true);
    const sky = { skyHorizon: new Color(0.5, 0.5, 0.5), night: 0 };
    mist.update(0.1, 12, SUNNY, sky);
    const day = HUB_MIST.uMistColor.value.r;
    mist.update(0.1, 0, SUNNY, { ...sky, night: 1 });
    expect(HUB_MIST.uMistColor.value.r).toBeLessThan(day / 2);
  });
});
