import {
  AdaptiveResolution,
  HUB_PROFILES,
  detectProfile,
  hubProfile,
  qualityLevel,
  withDistances,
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
    for (let k = 0; k < 9000; k++) {
      resolution.frame(16);
    }
    expect(resolution.ratio).toBeCloseTo(1.5);
  });

  it("goes up to the screen's resolution while the frames keep up", () => {
    const resolution = new AdaptiveResolution(1.5, 0.6, 2);
    for (let k = 0; k < 12_000; k++) {
      resolution.frame(16);
    }
    expect(resolution.ratio).toBeCloseTo(2);
  });

  it("goes back down after a step up that was too much, and stays below it", () => {
    const resolution = new AdaptiveResolution(1.5, 0.6, 2);
    // (fast: up beyond the start once, 1.65)
    let k = 0;
    while (resolution.ratio <= 1.5 && k++ < 2000) {
      resolution.frame(16);
    }
    expect(resolution.ratio).toBeCloseTo(1.65);
    // (then slow: back to 1.5, the new top)
    for (let j = 0; j < 50; j++) {
      resolution.frame(40);
    }
    expect(resolution.ratio).toBeCloseTo(1.5);
    for (let j = 0; j < 12_000; j++) {
      resolution.frame(16);
    }
    expect(resolution.ratio).toBeCloseTo(1.5);
  });

  it("aims at the frames per second capped", () => {
    // (30 a second, capped so: kept)
    const resolution = new AdaptiveResolution(1.5, 0.6, 1.5, 30);
    for (let k = 0; k < 600; k++) {
      resolution.frame(33);
    }
    expect(resolution.ratio).toBeCloseTo(1.5);
  });

  it("does not go up again past a step that was too much, even below the start", () => {
    const resolution = new AdaptiveResolution(1.5, 0.6);
    // (slow: down a step, 1.275)
    for (let k = 0; k < 50; k++) {
      resolution.frame(40);
    }
    expect(resolution.ratio).toBeCloseTo(1.275);
    // (fast: up a step, 1.4)
    let k = 0;
    while (resolution.ratio < 1.3 && k++ < 2000) {
      resolution.frame(16);
    }
    expect(resolution.ratio).toBeCloseTo(1.4025);
    // (slow at once: back to 1.275, its top now)
    for (let j = 0; j < 50; j++) {
      resolution.frame(40);
    }
    expect(resolution.ratio).toBeCloseTo(1.275);
    for (let j = 0; j < 12_000; j++) {
      resolution.frame(16);
    }
    expect(resolution.ratio).toBeCloseTo(1.275);
  });

  it("keeps the sharpness while a compromise's frames per second hold", () => {
    // (45 a second: kept at a compromise of 45, lowered when aiming at 60)
    const kept = new AdaptiveResolution(1.5, 0.6, 1.5, 60, 45);
    const lowered = new AdaptiveResolution(1.5, 0.6, 1.5, 60);
    for (let k = 0; k < 600; k++) {
      kept.frame(22);
      lowered.frame(22);
    }
    expect(kept.ratio).toBeCloseTo(1.5);
    expect(lowered.ratio).toBeLessThan(1.5);
    // (under them: lowered)
    for (let k = 0; k < 600; k++) {
      kept.frame(28);
    }
    expect(kept.ratio).toBeLessThan(1.5);
  });

  it("never changes when not adaptive", () => {
    const fixed = new AdaptiveResolution(1.5, 1.5);
    for (let k = 0; k < 600; k++) {
      expect(fixed.frame(40)).toBeNull();
    }
    expect(fixed.ratio).toBe(1.5);
  });

  it("ignores a long pause", () => {
    const resolution = new AdaptiveResolution(1.5, 0.6);
    expect(resolution.frame(5000)).toBeNull();
    expect(resolution.ratio).toBe(1.5);
  });
});

describe("Le niveau de qualité (compteur FPS)", () => {
  it("is the profile's, a step lower while the resolution is lowered", () => {
    expect(qualityLevel("phone", false)).toBe("Basse");
    expect(qualityLevel("tablet", false)).toBe("Normale");
    expect(qualityLevel("desktop", false)).toBe("Haute");
    expect(qualityLevel("desktop", true)).toBe("Normale");
    expect(qualityLevel("phone", true)).toBe("Basse");
  });

  it("knows when the resolution went under its start", () => {
    const resolution = new AdaptiveResolution(2, 1);
    expect(resolution.lowered).toBe(false);
    resolution.ratio = 1.7;
    expect(resolution.lowered).toBe(true);
  });

  it("the settings' distances: another profile's reach, the poorer models' scale", () => {
    const phone = HUB_PROFILES.phone;
    expect(withDistances(phone, "profile", "profile")).toEqual(phone);
    const far = withDistances(phone, "max", "far");
    expect(far.viewRings).toBe(HUB_PROFILES.ultra.viewRings);
    expect(far.propRange).toBe(HUB_PROFILES.ultra.propRange);
    expect(far.landmarkRange).toBe(HUB_PROFILES.ultra.landmarkRange);
    expect(far.farScale).toBeGreaterThan(1);
    expect(far.lighterFar).toBe(false);
    // (the rest the profile's own)
    expect(far.grassRadius).toBe(phone.grassRadius);
    const near = withDistances(HUB_PROFILES.ultra, "short", "near");
    expect(near.viewRings).toBe(HUB_PROFILES.phone.viewRings);
    expect(near.fineRings).toBeLessThanOrEqual(near.viewRings);
    expect(near.farScale).toBeLessThan(1);
    expect(near.lighterFar).toBe(true);
  });
});
