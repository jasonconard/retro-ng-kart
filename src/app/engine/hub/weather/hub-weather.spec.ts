import { BIOME_WEATHERS, HUB_WEATHERS } from "./hub-weather-catalog";
import {
  HubWeatherSchedule,
  HubWeatherState,
  WEATHER_SLOT,
  fitsHour,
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
