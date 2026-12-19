import { HUB_LIGHT } from "./hub-light";
import { lanternGlowAt, setLanternGlows } from "./hub-kart3d";

describe("the lanterns' warm light on the karts (lanternGlowAt)", () => {
  afterEach(() => {
    setLanternGlows([]);
    HUB_LIGHT.uNight.value = 0;
  });

  it("lights the grove at night only, whole near its middle, none beyond its reach", () => {
    setLanternGlows([{ x: 3344, y: 5328, reach: 500 }]);
    // (world: y = -map y)
    HUB_LIGHT.uNight.value = 0;
    expect(lanternGlowAt(3344, -5328)).toBe(0);
    HUB_LIGHT.uNight.value = 1;
    expect(lanternGlowAt(3344, -5328)).toBe(1);
    expect(lanternGlowAt(3344 + 300, -5328)).toBe(1);
    expect(lanternGlowAt(3344 + 440, -5328)).toBeGreaterThan(0);
    expect(lanternGlowAt(3344 + 440, -5328)).toBeLessThan(1);
    expect(lanternGlowAt(3344 + 520, -5328)).toBe(0);
    HUB_LIGHT.uNight.value = 0.5;
    expect(lanternGlowAt(3344, -5328)).toBe(0.5);
  });

  it("lights nothing without a grove", () => {
    HUB_LIGHT.uNight.value = 1;
    expect(lanternGlowAt(0, 0)).toBe(0);
  });
});
