import { Color, Mesh, MeshBasicMaterial, Scene } from "three";
import {
  CRATER_EMBERS,
  CRATER_HALO,
  CRATER_HEAT,
  CRATER_WEATHER,
  HubCrater,
  LAVA_CRATER,
  applyCraterSky,
  applyCraterWeather,
  craterAt,
  craterHalo,
  craterTint,
  craterView,
} from "./hub-crater";
import { weatherIcon } from "./hub-hud";
import { HUB_LIGHT } from "./hub-light";
import { createSkyState, skyAt } from "./time-of-day";
import { HUB_WEATHERS } from "./weather/hub-weather-catalog";
import { cloneParams } from "./weather/hub-weather-types";

const C = LAVA_CRATER;

describe("hub crater: Lava Works' smoky light", () => {
  afterEach(() => {
    HUB_LIGHT.uCraterZ.value.w = 0;
  });

  it("is whole on the floor, partial on the rim, none outside or high over it", () => {
    expect(craterView(C.x, C.y + 600, C.floorZ + 80)).toBe(1);
    const rim = craterView(C.x + C.crest - 30, C.y, C.rimZ + 60);
    expect(rim).toBeGreaterThan(0.1);
    expect(rim).toBeLessThan(0.9);
    expect(craterView(C.x + C.crest + 400, C.y, 300)).toBe(0);
    expect(craterView(C.x, C.y, C.rimZ + 800)).toBe(0);
  });

  it("lights the bowl's facets only while on, near the camera", () => {
    const crater = new HubCrater(true);
    // (world: y = -map y)
    expect(craterAt(C.x, -C.y, C.floorZ)).toBe(0);
    crater.update(C.x, C.y + 500, C.floorZ + 60, 0);
    expect(crater.view).toBe(1);
    expect(craterAt(C.x, -C.y, C.floorZ)).toBe(1);
    expect(craterAt(C.x + 3000, -C.y, C.floorZ)).toBe(0);
    crater.update(C.x + 9000, C.y, 100, 0);
    expect(HUB_LIGHT.uCraterZ.value.w).toBe(0);
    crater.dispose();
  });

  it("stays off on an island without the crater", () => {
    const crater = new HubCrater(false);
    crater.update(C.x, C.y, C.floorZ, 0);
    expect(crater.view).toBe(0);
    expect(HUB_LIGHT.uCraterZ.value.w).toBe(0);
  });

  it("tints a kart warm in it, leaves it alone elsewhere", () => {
    const crater = new HubCrater(true);
    crater.update(C.x, C.y, C.floorZ + 60, 0);
    const inside = craterTint(new Color(0.5, 0.5, 0.5), C.x, -C.y, C.floorZ);
    expect(inside.r).toBeGreaterThan(inside.b);
    const outside = craterTint(new Color(0.5, 0.5, 0.5), C.x + 3000, -C.y, 0);
    expect(outside.getHex()).toBe(new Color(0.5, 0.5, 0.5).getHex());
  });

  it("turns the sky smoky at noon and red at midnight", () => {
    const noon = skyAt(12, createSkyState());
    const blue = noon.skyTop.b;
    applyCraterSky(noon, 1, 1);
    expect(noon.skyTop.b).toBeLessThan(blue);
    expect(noon.skyHorizon.r).toBeGreaterThan(noon.skyHorizon.b);
    const midnight = skyAt(0, createSkyState());
    applyCraterSky(midnight, 1, 0);
    expect(midnight.skyHorizon.r).toBeGreaterThan(midnight.skyHorizon.b * 2);
    expect(midnight.stars).toBe(0);
  });

  it("keeps the rain and the snow out, the embers rising", () => {
    const rainy = cloneParams(HUB_WEATHERS["rainy"].params);
    expect(rainy.rain).toBeGreaterThan(0);
    applyCraterWeather(rainy, 1);
    expect(rainy.rain).toBe(0);
    expect(rainy.snow).toBe(0);
    expect(rainy.grip).toBe(1);
    expect(rainy.embers).toBe(CRATER_EMBERS);
  });

  it("tells the HUD it is smoky and hot, not the island's rain", () => {
    const rainy = cloneParams(HUB_WEATHERS["rainy"].params);
    applyCraterWeather(rainy, 1);
    expect(CRATER_WEATHER.name).toBe("Enfumé");
    // (the icon the crater's own weather would show anyway: its embers)
    expect(weatherIcon(rainy, 0)).toBe(CRATER_WEATHER.icon);
    expect(rainy.temperature).toBe(CRATER_HEAT);
  });

  it("glows over the rim from afar at night only, never near it", () => {
    expect(craterHalo(C.crest + 100, 1)).toBe(0);
    expect(craterHalo(4000, 0)).toBe(0);
    expect(craterHalo(4000, 1)).toBeCloseTo(CRATER_HALO.strength, 5);
    const near = new Scene();
    const far = new Scene();
    const crater = new HubCrater(true);
    crater.addHalo(near, far);
    const halo = (scene: Scene) => scene.children[0] as Mesh;
    // (from afar, past the island's view: the far scene's copy only)
    crater.update(C.x - 3800, C.y, 300, 1, 3000);
    expect(halo(far).visible).toBe(true);
    expect(halo(near).visible).toBe(false);
    expect((halo(far).material as MeshBasicMaterial).opacity).toBeGreaterThan(
      0.5
    );
    // (nearer, within it: the island's)
    crater.update(C.x - 2600, C.y, 300, 1, 4500);
    expect(halo(near).visible).toBe(true);
    expect(halo(far).visible).toBe(false);
    // (by day, on the rim: none)
    crater.update(C.x - 3800, C.y, 300, 0, 3000);
    expect(halo(far).visible).toBe(false);
    crater.update(C.x - C.wall, C.y, C.rimZ, 1, 3000);
    expect(halo(near).visible || halo(far).visible).toBe(false);
    crater.dispose();
    expect(near.children.length + far.children.length).toBe(0);
  });
});
