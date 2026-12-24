import { ForecastKeeper, forecastFor, forecastLine } from "./hub-forecast";
import { HubWeatherSchedule, WEATHER_SLOT, fitsHour } from "./hub-weather";
import { BIOME_WEATHERS, HUB_WEATHERS } from "./hub-weather-catalog";

const BIOMES = Object.keys(BIOME_WEATHERS);

describe("la météo annoncée par Vieux Brumaire", () => {
  beforeEach(() => localStorage.clear());

  it("annonce une météo de l'heure, à venir, jamais celle qu'il fait", () => {
    const seen = new Set<string>();
    for (let hours = 0; hours < 24 * 20; hours += 0.35) {
      const one = forecastFor(hours, "rainy");
      const left = one.from * WEATHER_SLOT - hours;
      expect(left).toBeGreaterThan(0.5);
      expect(left).toBeLessThanOrEqual(WEATHER_SLOT + 0.6);
      expect(one.weather).not.toBe("rainy");
      for (let slot = one.from; slot < one.to; slot++) {
        expect(
          fitsHour(HUB_WEATHERS[one.weather], (slot + 0.5) * WEATHER_SLOT),
          `${one.weather} à ${hours}`
        ).toBe(true);
      }
      seen.add(one.weather);
    }
    expect(seen.size).toBeGreaterThanOrEqual(6);
  });

  it("arrive vraiment, partout, en fondu, puis l'île reprend son cycle", () => {
    const told = forecastFor(19);
    expect(told).toMatchObject({ from: 7, to: 9 });
    expect(forecastLine(told, 19)).toContain("cette nuit");
    const own = new HubWeatherSchedule(BIOMES);
    const schedule = new HubWeatherSchedule(BIOMES);
    schedule.announced = told;
    for (let b = 0; b < BIOMES.length; b++) {
      expect(schedule.at(b, 19).weather).toBe(own.at(b, 19).weather);
      // (le fondu vers elle, puis elle, puis le fondu vers celle de l'île)
      expect(schedule.at(b, 20.9).next.id).toBe(told.weather);
      expect(schedule.at(b, 20.9).fade).toBeGreaterThan(0);
      expect(schedule.at(b, 22).weather.id).toBe(told.weather);
      expect(schedule.at(b, 25).weather.id).toBe(told.weather);
      expect(schedule.at(b, 26.9).next).toBe(own.at(b, 26.9).next);
      expect(schedule.at(b, 28)).toEqual(own.at(b, 28));
    }
    // (une météo imposée — la console, un défi dans la brume — passe devant)
    schedule.forced = "snow";
    expect(schedule.pick(0, 7).id).toBe("snow");
  });

  it("tient sa parole une fois dite, une annonce à la fois, même la page rechargée", () => {
    const keeper = new ForecastKeeper();
    const line = keeper.line(10);
    // (la bulle jamais affichée : rien n'est promis)
    expect(keeper.current(10)).toBeNull();
    expect(new ForecastKeeper().current(10)).toBeNull();
    keeper.line(10);
    keeper.told();
    const made = keeper.current(10)!;
    expect(made).toEqual(forecastFor(10));
    expect(keeper.line(10.2)).toBe(line);
    keeper.told();
    const later = new ForecastKeeper();
    expect(later.current(10.5)).toEqual(made);
    expect(later.line(made.from * WEATHER_SLOT + 1)).toContain("Tu vois ?");
    // (finie : une autre au prochain passage)
    expect(later.current(made.to * WEATHER_SLOT)).toBeNull();
    later.line(made.to * WEATHER_SLOT);
    later.told();
    expect(later.current(made.to * WEATHER_SLOT)).not.toEqual(made);
  });

  it("oublie une annonce abîmée, ou d'une horloge remise à zéro", () => {
    const key = "retro-ng-kart.hub-forecast.v1";
    localStorage.setItem(key, '{"weather":"constructor","from":1,"to":2}');
    expect(new ForecastKeeper().current(1)).toBeNull();
    localStorage.setItem(key, "pas du JSON");
    expect(new ForecastKeeper().current(1)).toBeNull();
    localStorage.setItem(key, '{"weather":"fog","from":900,"to":902}');
    expect(new ForecastKeeper().current(9)).toBeNull();
  });
});
