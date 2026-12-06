import {
  AdaptiveResolution,
  HUB_PROFILES,
  detectProfile,
  hubProfile,
} from "./hub-profile";

const device = (
  touch: boolean,
  screenSide: number,
  platform = "Linux",
  maxTouchPoints = 0
) => ({
  touch,
  screenSide,
  platform,
  maxTouchPoints,
});

describe("hub profiles", () => {
  it("knows the devices", () => {
    expect(detectProfile(device(false, 1080))).toBe("desktop");
    expect(detectProfile(device(true, 390, "iPhone", 5))).toBe("phone");
    expect(detectProfile(device(true, 820, "iPad", 5))).toBe("tablet");
    // (an iPad says it is a Mac)
    expect(detectProfile(device(false, 820, "MacIntel", 5))).toBe("tablet");
    expect(detectProfile(device(false, 900, "MacIntel", 0))).toBe("desktop");
  });

  it("takes the player's choice over the device", () => {
    expect(hubProfile("ultra", device(true, 390)).id).toBe("ultra");
    expect(hubProfile("auto", device(true, 390)).id).toBe("phone");
  });

  it("draws less on the smaller devices", () => {
    const { phone, tablet, desktop, ultra } = HUB_PROFILES;
    expect(phone.viewRings).toBeLessThanOrEqual(tablet.viewRings);
    expect(tablet.propRange).toBeLessThan(desktop.propRange);
    expect(desktop.particles).toBeLessThan(ultra.particles);
  });

  it("lowers the resolution while the frames are late, raises it back", () => {
    const resolution = new AdaptiveResolution(1.5, 0.6);
    // 30 fps for a while: down, never below the floor
    for (let k = 0; k < 600; k++) {
      resolution.frame(33);
    }
    expect(resolution.ratio).toBeCloseTo(0.6);
    // 60 fps for a while: back up, never above the start
    for (let k = 0; k < 6000; k++) {
      resolution.frame(16);
    }
    expect(resolution.ratio).toBeCloseTo(1.5);
  });

  it("ignores a long pause", () => {
    const resolution = new AdaptiveResolution(1.5, 0.6);
    expect(resolution.frame(5000)).toBeNull();
    expect(resolution.ratio).toBe(1.5);
  });
});
