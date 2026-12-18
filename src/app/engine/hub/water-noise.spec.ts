import { WATER_NOISE_VOLUME, waterNoiseVolume } from "./water-noise";

describe("the water noise", () => {
  it("is silent out of the water, louder the faster the kart goes in it", () => {
    expect(waterNoiseVolume(0, 1)).toBe(0);
    const slow = waterNoiseVolume(4, 0.1);
    const fast = waterNoiseVolume(4, 1.2);
    expect(slow).toBeGreaterThan(0);
    expect(fast).toBeGreaterThan(slow);
    expect(waterNoiseVolume(4, 9)).toBe(WATER_NOISE_VOLUME);
  });
});
