/**
 * The hub's performance profiles: how much of the island is drawn and how finely, by
 * device (phone, tablet, computer, ultra). "Auto" picks the device's one; the player
 * may choose another (Affichage). On top of it the resolution adapts to the frame rate:
 * lowered while the frames are late, raised back when they keep up.
 */

export type HubProfileId = "phone" | "tablet" | "desktop" | "ultra";
export type HubProfileChoice = HubProfileId | "auto";

export interface HubProfile {
  id: HubProfileId;
  /** French name (settings, HUD) */
  name: string;
  /** Chunks drawn around the kart's one (rings of 1024 px) */
  viewRings: number;
  /** Rings of the finest detail (1 cell facets): 0 = the kart's chunk only */
  fineRings: number;
  /** The chunks built per frame stop after this long (ms) */
  buildBudget: number;
  /** The props (trees, rocks...) drawn within this distance (px) */
  propRange: number;
  /** The low props (a fence, a hedge, a crop row) drawn within this share of it */
  lowRange: number;
  /** The landmarks (hub-landmarks.ts) drawn beyond it within this distance (px; 0: none) */
  landmarkRange: number;
  /** The grass grown around the kart: how far (px), how thick (clumps per 32 px square) */
  grassRadius: number;
  grassDensity: number;
  /**
   * The farms' crops in relief (hub-crops.ts): how far (px), how thick (a share of the
   * tufts along their rows)
   */
  cropRadius: number;
  cropDensity: number;
  /** The sea's waves: half the side of their grid around the camera, its cell (px) */
  waveHalf: number;
  waveCell: number;
  /** Share of each weather particle pool drawn */
  particles: number;
  /** The rain's impacts on the ground: their pool, drawn by default (the setting's « Profil ») */
  rainImpacts: number;
  rainImpactsOn: boolean;
  /** The resolution (pixel ratio, at most the screen's): where it starts, its bounds */
  pixelRatio: number;
  minPixelRatio: number;
  /** Frames drawn per second at most (0: as the screen refreshes) */
  maxFps: number;
  /**
   * A laid circuit's traps and belts (hub-features.ts) built and running within this
   * distance of its square (px), let go a little further
   */
  featureRange: number;
  /**
   * An animal's discovery: its rear-view mirror (hub-mirror.ts) drawn again every this
   * many frames (0: no mirror, its picto shown instead)
   */
  mirrorEvery: number;
  /**
   * The heavy props without a hand-made poorer model seen afar in one made from their
   * own, their small pieces left out (hub-props.ts AUTO_FAR): fewer triangles drawn
   */
  lighterFar: boolean;
  /** The wake behind the kart in the shallows (hub-wake.ts): its points (0: none) */
  wakePoints: number;
  /**
   * The grass laid down behind the kart (hub-trample.ts): its trail's points (0: none,
   * the blades only pushed aside around the kart)
   */
  tramplePoints: number;
  /**
   * The ground's decals' pages (the circuits', the fields', Gorge rouage's setts:
   * hub-decals.ts) loaded at this share of their texels a side: 0.5, a quarter of
   * their graphics memory (the gorge's setts, 1 792 texels a side: ~17 MB of a ~84 MB
   * page at 1, ~4 MB of ~21 MB at 0.5)
   */
  decalScale: number;
  /**
   * The mine's lanterns lighting it for real (hub-lamps.ts): the lights in use near the
   * kart in it (at most HUB_LOCAL_LIGHTS, the shaders' fixed count; 0: their light
   * painted only by their glowing lanterns)
   */
  localLights: number;
  /**
   * Gorge rouage's pixel-art grain on a few props (hub-materials.ts: one texture read
   * more per fragment of their marked faces; false: their plain colors)
   */
  materialGrain: boolean;
  /**
   * The island's mist (hub-mist.ts, in the shaders): two noise layers (true) or one
   * (the low profiles)
   */
  mistDetail: boolean;
  /**
   * The poorer models' distances (hub-props.ts farModelFrom) scaled by this: lower,
   * the props seen poorer sooner (the settings' « Modèles simplifiés »)
   */
  farScale: number;
}

export const HUB_PROFILES: Record<HubProfileId, HubProfile> = {
  phone: {
    id: "phone",
    name: "Téléphone",
    viewRings: 2,
    fineRings: 0,
    buildBudget: 3,
    propRange: 1700,
    lowRange: 0.6,
    landmarkRange: 14_000,
    grassRadius: 220,
    grassDensity: 14,
    cropRadius: 240,
    cropDensity: 0.5,
    waveHalf: 1200,
    waveCell: 48,
    particles: 0.3,
    rainImpacts: 64,
    rainImpactsOn: false,
    pixelRatio: 1.25,
    minPixelRatio: 0.6,
    maxFps: 60,
    featureRange: 600,
    mirrorEvery: 3,
    lighterFar: true,
    wakePoints: 24,
    tramplePoints: 0,
    decalScale: 0.5,
    localLights: 3,
    materialGrain: true,
    mistDetail: false,
    farScale: 1,
  },
  tablet: {
    id: "tablet",
    name: "Tablette",
    viewRings: 3,
    fineRings: 1,
    buildBudget: 4,
    propRange: 2200,
    lowRange: 0.8,
    landmarkRange: 22_000,
    grassRadius: 300,
    grassDensity: 20,
    cropRadius: 320,
    cropDensity: 0.7,
    waveHalf: 1600,
    waveCell: 44,
    particles: 0.55,
    rainImpacts: 128,
    rainImpactsOn: true,
    pixelRatio: 1.5,
    minPixelRatio: 0.75,
    maxFps: 60,
    featureRange: 750,
    mirrorEvery: 3,
    lighterFar: true,
    wakePoints: 40,
    tramplePoints: 4,
    decalScale: 1,
    localLights: 4,
    materialGrain: true,
    mistDetail: true,
    farScale: 1,
  },
  desktop: {
    id: "desktop",
    name: "Ordinateur",
    viewRings: 3,
    fineRings: 1,
    buildBudget: 6,
    propRange: 2600,
    lowRange: 1,
    landmarkRange: 30_000,
    grassRadius: 420,
    grassDensity: 28,
    cropRadius: 440,
    cropDensity: 1,
    waveHalf: 2400,
    waveCell: 40,
    particles: 0.8,
    rainImpacts: 192,
    rainImpactsOn: true,
    pixelRatio: 1.5,
    minPixelRatio: 0.85,
    maxFps: 0,
    featureRange: 900,
    mirrorEvery: 1,
    lighterFar: false,
    wakePoints: 56,
    tramplePoints: 7,
    decalScale: 1,
    localLights: 6,
    materialGrain: true,
    mistDetail: true,
    farScale: 1,
  },
  ultra: {
    id: "ultra",
    name: "Ultra",
    viewRings: 4,
    fineRings: 2,
    buildBudget: 8,
    propRange: 3400,
    lowRange: 1,
    landmarkRange: 40_000,
    grassRadius: 520,
    grassDensity: 32,
    cropRadius: 540,
    cropDensity: 1.1,
    waveHalf: 3000,
    waveCell: 36,
    particles: 1,
    rainImpacts: 256,
    rainImpactsOn: true,
    pixelRatio: 2,
    minPixelRatio: 1,
    maxFps: 0,
    featureRange: 900,
    mirrorEvery: 1,
    lighterFar: false,
    wakePoints: 64,
    tramplePoints: 7,
    decalScale: 1,
    localLights: 6,
    materialGrain: true,
    mistDetail: true,
    farScale: 1,
  },
};

/** The settings' view distance: the profile's, or the one of another profile */
export type ViewDistance = "profile" | "short" | "medium" | "long" | "max";
export const VIEW_DISTANCES: ViewDistance[] = [
  "profile",
  "short",
  "medium",
  "long",
  "max",
];
/** The profile whose distances (rings, props, landmarks) each view distance takes */
const VIEW_DISTANCE_PROFILE: Record<
  Exclude<ViewDistance, "profile">,
  HubProfileId
> = { short: "phone", medium: "tablet", long: "desktop", max: "ultra" };

/** The settings' poorer models afar: the profile's, sooner, as usual, later */
export type FarModels = "profile" | "near" | "normal" | "far";
export const FAR_MODELS_CHOICES: FarModels[] = [
  "profile",
  "near",
  "normal",
  "far",
];
const FAR_MODEL_SCALE: Record<Exclude<FarModels, "profile">, number> = {
  near: 0.6,
  normal: 1,
  far: 1.75,
};

/**
 * A profile with the settings' distances: how far the island is drawn (its rings, its
 * props, its landmarks, taken from another profile) and where the poorer models start
 * (sooner: the heavy props' own made from theirs too; later: those left out)
 */
export function withDistances(
  profile: HubProfile,
  view: ViewDistance,
  far: FarModels
): HubProfile {
  const result = { ...profile };
  if (view !== "profile") {
    const from = HUB_PROFILES[VIEW_DISTANCE_PROFILE[view]];
    result.viewRings = from.viewRings;
    result.fineRings = Math.min(profile.fineRings, from.viewRings);
    result.propRange = from.propRange;
    result.landmarkRange = from.landmarkRange;
  }
  if (far !== "profile") {
    result.farScale = FAR_MODEL_SCALE[far];
    if (far !== "normal") {
      result.lighterFar = far === "near";
    }
  }
  return result;
}

/** What the device tells about itself */
export interface DeviceInfo {
  touch: boolean;
  /** The screen's smaller side (CSS px) */
  screenSide: number;
  /** navigator.platform, navigator.maxTouchPoints (an iPad says "MacIntel", 5) */
  platform: string;
  maxTouchPoints: number;
}

export function deviceInfo(): DeviceInfo {
  return {
    touch: "ontouchstart" in document.documentElement,
    screenSide: Math.min(screen.width, screen.height),
    platform: navigator.platform ?? "",
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
  };
}

/** The device's profile: a phone (small touch screen), a tablet, a computer */
export function detectProfile(device: DeviceInfo): HubProfileId {
  const ipad = device.platform === "MacIntel" && device.maxTouchPoints > 1;
  if (!device.touch && !ipad) {
    return "desktop";
  }
  return device.screenSide < 600 ? "phone" : "tablet";
}

export function hubProfile(
  choice: HubProfileChoice,
  device = deviceInfo()
): HubProfile {
  return (
    HUB_PROFILES[choice === "auto" ? detectProfile(device) : choice] ??
    HUB_PROFILES.desktop
  );
}

/** Checked this often (ms of frames) */
const WINDOW = 2000;
/**
 * Below this share of the frames per second aimed at the resolution goes down, above
 * this one back up (50 and 57 at 60)
 */
const SLOW_SHARE = 50 / 60;
/** A compromise's frames per second held: a little under them still (42 for 45) */
const FLOOR_SHARE = 0.93;
const FAST_SHARE = 57 / 60;
/**
 * Fast windows in a row before going back up (10 s: each change of resolution makes
 * the GPU's images again, a hitch, a flash of the page behind on an iPad)
 */
const FAST_WINDOWS = 5;
const DOWN = 0.85;
const UP = 1.1;
/** Windows after a step up in which slow frames undo it */
const PROBE_WINDOWS = 2;

/**
 * The resolution following the frame rate: each window of frames, down a step when too
 * slow, up a step after a few fast ones, never below the floor. Up to where it started
 * (the profile's), or beyond up to `top` (the screen's own: the display's option) while
 * the frames keep up: a step up followed by slow frames brings it back down and makes
 * the ratio before it the new top (no going up and down again: each change a hitch)
 */
export class AdaptiveResolution {
  ratio: number;
  private elapsed = 0;
  private frames = 0;
  private fast = 0;
  /** How high it may go now (lowered when a step up beyond the start was too much) */
  private top: number;
  /** The ratio before the last step up beyond the start, and the windows since it */
  private before: number | null = null;
  private since = 0;

  private readonly slowFps: number;
  private readonly fastFps: number;

  constructor(
    private readonly start: number,
    private readonly min: number,
    top = start,
    /** The frames per second aimed at (the display's cap, 60 at most) */
    fps = 60,
    /**
     * The frames per second kept at the least before going down (the display's
     * compromise, 45 or 30: the sharpness kept while they hold; 0: as `fps` aims)
     */
    floor = 0
  ) {
    this.ratio = start;
    this.top = Math.max(start, top);
    this.slowFps =
      floor > 0
        ? Math.min(fps * SLOW_SHARE, floor * FLOOR_SHARE)
        : fps * SLOW_SHARE;
    this.fastFps = fps * FAST_SHARE;
  }

  /** Under where it started (the frames too slow: the quality lowered) */
  get lowered(): boolean {
    return this.ratio < this.start - 0.01;
  }

  /** A frame took this long (ms): the new ratio when it changes, else null */
  frame(delta: number): number | null {
    // (a long pause: a hidden tab, a loading, not a slow frame)
    if (delta > 250) {
      return null;
    }
    this.elapsed += delta;
    this.frames++;
    if (this.elapsed < WINDOW) {
      return null;
    }
    const fps = (this.frames * 1000) / this.elapsed;
    this.elapsed = 0;
    this.frames = 0;
    let next = this.ratio;
    if (fps < this.slowFps) {
      this.fast = 0;
      // (slow just after a step up: that step was too much, not tried again; no
      // going down and up again)
      if (this.before !== null && this.since <= PROBE_WINDOWS) {
        this.top = this.before;
        next = this.before;
      } else {
        next = Math.max(this.min, this.ratio * DOWN);
      }
      this.before = null;
    } else if (fps >= this.fastFps) {
      this.fast++;
      if (this.fast >= FAST_WINDOWS) {
        this.fast = 0;
        next = Math.min(this.top, this.ratio * UP);
        this.before = this.ratio;
        this.since = 0;
      }
    } else {
      this.fast = 0;
    }
    this.since++;
    if (Math.abs(next - this.ratio) < 0.01) {
      return null;
    }
    this.ratio = next;
    return next;
  }
}

/** The quality's words, lowest first (the frame counter's « Qualité Normale ») */
const QUALITY_LEVELS = ["Basse", "Normale", "Haute", "Ultra"];
const PROFILE_QUALITY: Record<HubProfileId, number> = {
  phone: 0,
  tablet: 1,
  desktop: 2,
  ultra: 3,
};

/**
 * The quality now, as a word: the profile's own (Mobile: Basse, Tablette: Normale, PC:
 * Haute, Ultra), a step lower while the resolution is lowered (the frames too slow)
 */
export function qualityLevel(profile: HubProfileId, lowered: boolean): string {
  const level = PROFILE_QUALITY[profile] - (lowered ? 1 : 0);
  return QUALITY_LEVELS[Math.max(0, level)];
}
