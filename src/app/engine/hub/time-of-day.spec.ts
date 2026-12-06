import { Vector3 } from "three";
import {
  createSkyState,
  daylightAt,
  formatHour,
  skyAt,
  sunDirection,
} from "./time-of-day";

describe("time-of-day", () => {
  it("has day, night and twilights", () => {
    expect(daylightAt(12)).toBe(1);
    expect(daylightAt(2)).toBe(0);
    expect(daylightAt(23.9)).toBe(0);
    expect(daylightAt(7)).toBeGreaterThan(0);
    expect(daylightAt(7)).toBeLessThan(1);
    expect(daylightAt(19)).toBeGreaterThan(0);
    expect(daylightAt(19)).toBeLessThan(1);
  });

  it("formats the hour", () => {
    expect(formatHour(7.5)).toBe("07:30");
    expect(formatHour(0)).toBe("00:00");
    expect(formatHour(24)).toBe("00:00");
    expect(formatHour(-1)).toBe("23:00");
  });

  it("puts the sun east at dawn, high in the south at noon, under at night", () => {
    const sun = new Vector3();
    sunDirection(7, sun);
    expect(sun.x).toBeGreaterThan(0.8);
    sunDirection(13, sun);
    expect(sun.z).toBeGreaterThan(0.8);
    expect(sun.y).toBeLessThan(0);
    sunDirection(19, sun);
    expect(sun.x).toBeLessThan(0);
    sunDirection(1, sun);
    expect(sun.z).toBeLessThan(0);
  });

  it("lights by day, shows the stars at night", () => {
    const sky = createSkyState();
    skyAt(12, sky);
    expect(sky.sun.r).toBeGreaterThan(0.3);
    expect(sky.stars).toBe(0);
    skyAt(1, sky);
    expect(sky.sun.r).toBe(0);
    expect(sky.stars).toBe(1);
    expect(sky.night).toBe(1);
  });
});
