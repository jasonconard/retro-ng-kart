import {
  AdaptiveResolution,
  FarModels,
  HUB_PROFILES,
  HubProfileId,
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
});

/** Frames of `delta` ms fed for `ms` ms (delta: a number, or from the ratio now) */
function run(
  resolution: AdaptiveResolution,
  delta: number | ((ratio: number) => number),
  ms: number
): number {
  let changes = 0;
  for (let t = 0; t < ms;) {
    const d = typeof delta === "number" ? delta : delta(resolution.ratio);
    if (resolution.frame(d) !== null) {
      changes++;
    }
    t += d;
  }
  return changes;
}

describe("La résolution adaptative", () => {
  it("lowers the resolution while the frames are late, raises it back", () => {
    const resolution = new AdaptiveResolution(1.5, 0.6);
    // 30 fps for a while: down, never below the floor
    run(resolution, 33, 60_000);
    expect(resolution.ratio).toBeCloseTo(0.6);
    expect(resolution.lowered).toBe(true);
    // 60 fps for a while: back up to the start exactly, never above it
    run(resolution, 16, 150_000);
    expect(resolution.ratio).toBe(1.5);
    expect(resolution.lowered).toBe(false);
  });

  it("ignores the first seconds after the loading", () => {
    // (the iPad: 25 ms for the first seconds, then 17)
    const resolution = new AdaptiveResolution(1.5, 0.75);
    expect(run(resolution, 25, 4500)).toBe(0);
    expect(run(resolution, 17, 60_000)).toBe(0);
    expect(resolution.ratio).toBe(1.5);
  });

  it("goes back up to the profile's once the frames keep up (the iPad at ×1.08)", () => {
    const resolution = new AdaptiveResolution(1.5, 0.75);
    // (a slow start beyond the grace: lowered twice, ×1.08)
    run(resolution, 30, 15_000);
    expect(resolution.ratio).toBeLessThan(1.2);
    // (17 ms, the iPad's rhythm at ×1.5): back up, and kept
    run(resolution, 17, 120_000);
    expect(resolution.ratio).toBe(1.5);
    expect(run(resolution, 17, 120_000)).toBe(0);
  });

  it("does not count the hitches as a slow rhythm", () => {
    const resolution = new AdaptiveResolution(1.5, 0.75);
    // (16 ms, a 120 ms hitch each second)
    let changes = 0;
    for (let k = 0; k < 60; k++) {
      changes += run(resolution, 16, 1000);
      if (resolution.frame(120) !== null) {
        changes++;
      }
    }
    expect(changes).toBe(0);
    expect(resolution.ratio).toBe(1.5);
  });

  it("does not go down for a short slowdown", () => {
    const resolution = new AdaptiveResolution(1.5, 0.75);
    run(resolution, 16, 6000);
    // (one window at 45 a second, then 60 again)
    run(resolution, 22, 2000);
    run(resolution, 16, 2000);
    run(resolution, 22, 2000);
    run(resolution, 16, 2000);
    expect(resolution.ratio).toBe(1.5);
    // (far too slow: down after one window)
    run(resolution, 50, 4500);
    expect(resolution.ratio).toBeLessThan(1.5);
  });

  it("waits after a pause, a teleport, a hidden tab", () => {
    const resolution = new AdaptiveResolution(1.5, 0.75);
    run(resolution, 16, 6000);
    // (a teleport: its first frames slow)
    resolution.settle();
    expect(run(resolution, 40, 2900)).toBe(0);
    run(resolution, 16, 6000);
    // (a hidden tab: one long frame, then slow ones for a while)
    expect(resolution.frame(5000)).toBeNull();
    expect(run(resolution, 40, 2900)).toBe(0);
    expect(resolution.ratio).toBe(1.5);
  });

  it("goes up to the screen's resolution while the frames keep up", () => {
    const resolution = new AdaptiveResolution(1.5, 0.6, 2);
    run(resolution, 16, 200_000);
    expect(resolution.ratio).toBeCloseTo(2);
  });

  it("undoes a step up that was too much, and tries again later and later", () => {
    // (beyond 1.6 the frames are slow)
    const cost = (ratio: number) => (ratio > 1.6 ? 40 : 16);
    const resolution = new AdaptiveResolution(1.5, 0.6, 2);
    let k = 0;
    while (resolution.ratio <= 1.5 && k++ < 2000) {
      resolution.frame(16);
    }
    expect(resolution.ratio).toBeCloseTo(1.65);
    // (undone at once: back to 1.5, not lower)
    run(resolution, cost, 6000);
    expect(resolution.ratio).toBe(1.5);
    // (ten minutes: a few tries only, each further apart, and never lower than 1.5)
    let lowest = resolution.ratio;
    let changes = 0;
    for (let t = 0; t < 600; t++) {
      changes += run(resolution, cost, 1000);
      lowest = Math.min(lowest, resolution.ratio);
    }
    expect(changes).toBeLessThanOrEqual(14);
    expect(lowest).toBe(1.5);
  });

  it("settles where the frames keep up, without going up and down", () => {
    // (the frame's time growing with its pixels: 60 a second up to ×1.29)
    const cost = (ratio: number) => 10 * ratio * ratio;
    const resolution = new AdaptiveResolution(1.5, 0.6);
    run(resolution, cost, 30_000);
    expect(resolution.ratio).toBeLessThanOrEqual(1.3);
    const changes = run(resolution, cost, 600_000);
    expect(changes).toBeLessThanOrEqual(14);
    expect(resolution.ratio).toBeLessThanOrEqual(1.3);
    expect(resolution.ratio).toBeGreaterThan(1.05);
  });

  it("starts where the last game left it, and goes down at once by what is asked", () => {
    const again = new AdaptiveResolution(1.5, 0.75, 1.5, 60, 0, 0.92);
    expect(again.ratio).toBe(0.92);
    expect(again.lowered).toBe(true);
    expect(new AdaptiveResolution(1.5, 0.75, 1.5, 60, 0, 9).ratio).toBe(1.5);
    // (28 a second at ×1.5: near the right one in a single step)
    const slow = new AdaptiveResolution(1.5, 0.75);
    run(slow, 35, 7500);
    expect(slow.ratio).toBeLessThan(1.15);
  });

  it("light views then heavy ones: the tries further and further apart", () => {
    const resolution = new AdaptiveResolution(1.5, 0.6);
    let heavy = false;
    // (a light view for 24 s, a heavy one for 12 s: ×1.1 at most in it)
    const cost = (ratio: number) => (heavy ? 13.5 : 8) * ratio * ratio;
    let changes = 0;
    for (let t = 0; t < 900; t++) {
      heavy = t % 36 >= 24;
      const seen = run(resolution, cost, 1000);
      changes += t >= 300 ? seen : 0;
    }
    expect(changes).toBeLessThanOrEqual(20);
  });

  it("aims at the frames per second capped", () => {
    // (30 a second, capped so: kept)
    const resolution = new AdaptiveResolution(1.5, 0.6, 1.5, 30);
    run(resolution, 33, 20_000);
    expect(resolution.ratio).toBeCloseTo(1.5);
  });

  it("keeps the sharpness while a compromise's frames per second hold", () => {
    // (45 a second: kept at a compromise of 45, lowered when aiming at 60)
    const kept = new AdaptiveResolution(1.5, 0.6, 1.5, 60, 45);
    const lowered = new AdaptiveResolution(1.5, 0.6, 1.5, 60);
    run(kept, 22, 20_000);
    run(lowered, 22, 20_000);
    expect(kept.ratio).toBeCloseTo(1.5);
    expect(lowered.ratio).toBeLessThan(1.5);
    // (under them: lowered)
    run(kept, 28, 20_000);
    expect(kept.ratio).toBeLessThan(1.5);
  });

  it("never changes when not adaptive", () => {
    const fixed = new AdaptiveResolution(1.5, 1.5);
    for (let k = 0; k < 600; k++) {
      expect(fixed.frame(40)).toBeNull();
    }
    expect(fixed.ratio).toBe(1.5);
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

describe("les pilotes selon le profil", () => {
  it("économiques sur téléphone et tablette ; « Tôt » : un cran de moins", () => {
    const pilots = (id: HubProfileId, far: FarModels) =>
      withDistances(HUB_PROFILES[id], "profile", far).pilots;
    expect(pilots("phone", "profile")).toBe("eco");
    expect(pilots("tablet", "normal")).toBe("eco");
    expect(pilots("desktop", "profile")).toBe("full");
    expect(pilots("phone", "near")).toBe("mini");
    expect(pilots("desktop", "near")).toBe("eco");
  });
});
