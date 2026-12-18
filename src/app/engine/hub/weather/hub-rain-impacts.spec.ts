import { HUB_PROFILES } from "../hub-profile";
import { BASE_WEATHER } from "./hub-weather-types";
import {
  HubRainImpacts,
  IMPACT_LIFE,
  SPOT_GROUND,
  SPOT_NONE,
  SPOT_WATER,
  impactsAlive,
  rainImpactIntensity,
  rainImpactsOn,
} from "./hub-rain-impacts";

const ground = (_x: number, _y: number, out: [number]) => {
  out[0] = 10;
  return SPOT_GROUND;
};

describe("HubRainImpacts", () => {
  it("draws as many impacts as the rain is heavy", () => {
    expect(impactsAlive(256, 0)).toBe(0);
    expect(impactsAlive(256, 0.5)).toBe(128);
    expect(impactsAlive(256, 3)).toBe(256);
    expect(rainImpactIntensity({ ...BASE_WEATHER })).toBe(0);
    expect(rainImpactIntensity({ ...BASE_WEATHER, rain: 0.8 })).toBe(0.8);
    expect(rainImpactIntensity({ ...BASE_WEATHER, drizzle: 1 })).toBeLessThan(
      0.5
    );
    const impacts = new HubRainImpacts(64, ground);
    impacts.update(0.016, 0.5, 0, 0);
    impacts.update(IMPACT_LIFE * 0.6, 0.5, 0, 0);
    expect(impacts.alive).toBe(32);
    expect(impacts.mesh!.count).toBeGreaterThan(0);
    expect(impacts.mesh!.count).toBeLessThanOrEqual(32);
  });

  it("recycles its pool without allocating", () => {
    const impacts = new HubRainImpacts(64, ground);
    const mesh = impacts.mesh!;
    const matrices = mesh.instanceMatrix.array;
    const colors = mesh.instanceColor!.array;
    for (let f = 0; f < 200; f++) {
      impacts.update(0.016, 1, f, f);
    }
    expect(mesh.instanceMatrix.array).toBe(matrices);
    expect(mesh.instanceColor!.array).toBe(colors);
    expect(mesh.count).toBeLessThanOrEqual(64);
    expect(mesh.count).toBeGreaterThan(32);
  });

  it("puts nothing under a shelter, wider rings on the water", () => {
    const sheltered = new HubRainImpacts(32, () => SPOT_NONE);
    sheltered.update(0.1, 1, 0, 0);
    sheltered.update(0.1, 1, 0, 0);
    expect(sheltered.mesh!.count).toBe(0);
    expect(sheltered.mesh!.visible).toBe(false);
    const water = new HubRainImpacts(8, (_x, _y, out) => {
      out[0] = 0;
      return SPOT_WATER;
    });
    water.update(0, 1, 0, 0);
    water.update(IMPACT_LIFE * 0.55, 1, 0, 0);
    expect(water.mesh!.count).toBe(8);
  });

  it("stops when the rain stops, none without a pool", () => {
    const impacts = new HubRainImpacts(32, ground);
    impacts.update(0.1, 1, 0, 0);
    impacts.update(IMPACT_LIFE * 2, 0, 0, 0);
    expect(impacts.mesh!.count).toBe(0);
    const none = new HubRainImpacts(0, ground);
    expect(none.mesh).toBeNull();
    none.update(0.1, 1, 0, 0);
  });

  it("follows the setting and the profile, never with the weather off", () => {
    expect(HUB_PROFILES.phone.rainImpactsOn).toBe(false);
    expect(HUB_PROFILES.phone.rainImpacts).toBe(64);
    expect(HUB_PROFILES.ultra.rainImpacts).toBe(256);
    expect(rainImpactsOn("profile", false, "normal")).toBe(false);
    expect(rainImpactsOn("profile", true, "normal")).toBe(true);
    expect(rainImpactsOn("on", false, "light")).toBe(true);
    expect(rainImpactsOn("off", true, "normal")).toBe(false);
    expect(rainImpactsOn("on", true, "off")).toBe(false);
  });
});
