import { BIOME_WEATHERS, HUB_WEATHERS } from "./hub-weather-catalog";
import {
  HubWeatherSchedule,
  HubWeatherState,
  WEATHER_SLOT,
  fitsHour,
  rainOf,
} from "./hub-weather";

const BIOMES = Object.keys(BIOME_WEATHERS);

describe("hub weather", () => {
  it("lists only known weathers", () => {
    for (const [biome, list] of Object.entries(BIOME_WEATHERS)) {
      for (const [id] of list) {
        expect(HUB_WEATHERS[id], `${biome}: ${id}`).toBeDefined();
      }
    }
  });

  it("draws the same weathers for the same hours, from the biome's list", () => {
    const a = new HubWeatherSchedule(BIOMES);
    const b = new HubWeatherSchedule(BIOMES);
    for (let slot = 0; slot < 200; slot++) {
      for (const [biome, BIOME] of BIOMES.entries()) {
        const weather = a.pick(biome, slot);
        expect(b.pick(biome, slot).id).toBe(weather.id);
        const ids = BIOME_WEATHERS[BIOME].map(([id]) => id);
        expect(ids).toContain(weather.id);
        expect(fitsHour(weather, slot * WEATHER_SLOT + WEATHER_SLOT / 2)).toBe(
          true
        );
      }
    }
  });

  it("varies over the days", () => {
    const schedule = new HubWeatherSchedule(BIOMES);
    const meadow = BIOMES.indexOf("meadow");
    const seen = new Set<string>();
    for (let slot = 0; slot < 400; slot++) {
      seen.add(schedule.pick(meadow, slot).id);
    }
    expect(seen.size).toBeGreaterThan(6);
  });

  it("fades into the next weather at the end of a slot", () => {
    const schedule = new HubWeatherSchedule(BIOMES);
    expect(schedule.at(0, 0.5).fade).toBe(0);
    expect(schedule.at(0, WEATHER_SLOT - 0.001).fade).toBeGreaterThan(0.99);
  });

  it("forces a weather everywhere", () => {
    const state = new HubWeatherState(BIOMES);
    state.schedule.forced = "snow";
    const snow = BIOMES.indexOf("snow");
    state.update(0.016, 30, 0, 0, { biomeIndexAt: () => snow });
    expect(state.here?.weather.id).toBe("snow");
    expect(state.local.snow).toBeCloseTo(HUB_WEATHERS["snow"].params.snow);
    expect(state.cover[snow]).toBeCloseTo(HUB_WEATHERS["snow"].params.cover);
  });
});

describe("the rain seen coming", () => {
  it("gathers its clouds before it falls, lets them go after, without a jump", () => {
    const schedule = new HubWeatherSchedule(["plains"]);
    schedule.pick = (_, slot) => HUB_WEATHERS[slot === 1 ? "rainy" : "sunny"];
    const front = (hours: number) => schedule.at(0, hours).front;
    expect(front(1)).toBe(0);
    expect(front(2)).toBeGreaterThan(0.2);
    expect(front(2.5)).toBeGreaterThan(0.7);
    expect(schedule.at(0, 2.4).fade).toBe(0);
    expect(front(4)).toBeGreaterThan(0.7);
    expect(front(6.1)).toBeGreaterThan(0.1);
    expect(front(7.1)).toBe(0);
    for (let h = 0; h < 9; h += 0.01) {
      expect(Math.abs(front(h + 0.01) - front(h))).toBeLessThan(0.04);
    }
  });

  it("is a rain's only", () => {
    expect(rainOf(HUB_WEATHERS["storm"].params)).toBeGreaterThan(0.9);
    expect(rainOf(HUB_WEATHERS["drizzle"].params)).toBeGreaterThan(0.6);
    expect(rainOf(HUB_WEATHERS["cloudy"].params)).toBe(0);
    expect(rainOf(HUB_WEATHERS["sunny"].params)).toBe(0);
  });
});
