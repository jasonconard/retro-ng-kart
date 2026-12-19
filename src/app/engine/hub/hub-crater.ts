import { Color, MathUtils } from "three";
import { CRATER_AMBIENT, CRATER_UP, HUB_LIGHT } from "./hub-light";
import type { SkyState } from "./time-of-day";
import type { HubWeatherParams } from "./weather/hub-weather-types";

/**
 * Lava Works' crater's own light (the player's choice: red-orange and neons, a smoky
 * sky at every hour): while the camera is in the volcano's crater, the sky and the
 * fog turn a smoky brown-red (the island's hour still under it: the night darker but
 * glowing), the weather there stays dry (no rain nor snow in it, its embers rising).
 * In the shaders (hub-light.ts uCraterBox / uCraterZ / uCraterLight, hubLit), the
 * facets inside the bowl, wherever the camera, get the sun dimmed by the smoke, the
 * ambient light cast warm, the lava's orange light from below, the neons and the
 * glow map as bright as at night: as the mine's box (hub-lamps.ts) keeps the sun out.
 * Elsewhere nothing is computed (off past CRATER_OFF from it), nothing changes.
 *
 * The crater's place, mirrored from tools/hub/volcano_crater.py (CENTRE, FLOOR_R,
 * WALL_R, CREST_R, FLOOR_H, RIM_H): the first island's only (its `lava-works` site).
 */
export const LAVA_CRATER = {
  /** Its middle (map px) */
  x: 23_547,
  y: 5417,
  /** The floor's radius, the wall's top, the crest's outer edge (px) */
  floor: 1320,
  wall: 1520,
  crest: 1600,
  /** The floor's height, the crest's (px) */
  floorZ: 170,
  rimZ: 640,
} as const;

/** The island's site in the crater (its presence: the crater's) */
export const CRATER_SITE = "lava-works";

/**
 * Its light on the facets: whole to the wall's top, none past the crest (+ this, px);
 * whole up to the crest's height (+ RIM_UP), none past RIM_OFF over it
 */
const RIM_PAST = 90;
const RIM_UP = 20;
const RIM_OFF = 170;
/** The camera's share (the sky, the fog, the weather): its radius whole, none */
const VIEW_NEAR = LAVA_CRATER.floor;
const VIEW_FAR = LAVA_CRATER.crest + 220;
/** ... its height (px over the crest): whole under, none over */
const VIEW_LOW = -40;
const VIEW_HIGH = 360;
/** The shaders' part on within CRATER_ON of its middle, off past CRATER_OFF (px) */
const CRATER_ON = 4000;
const CRATER_OFF = 6000;

/** The share of the sun's (and the moon's) light kept through the smoke */
export const CRATER_SUN = 0.35;
/** The lava's light from below (on a facet looking down on the floor), by day, at night */
export const CRATER_WARM = new Color(1, 0.42, 0.15);
export const CRATER_WARM_DAY = 0.5;
export const CRATER_WARM_NIGHT = 0.58;
/** The smoky sky: its top and its horizon by day, at night (still glowing red) */
export const CRATER_SKY = {
  topDay: new Color(0.34, 0.2, 0.15),
  horizonDay: new Color(0.62, 0.34, 0.2),
  topNight: new Color(0.07, 0.025, 0.02),
  horizonNight: new Color(0.3, 0.08, 0.03),
  /** The sky's share taken (the hour's color a little under it) */
  share: 0.88,
  /** The sun's disc through the smoke (a dim orange) */
  disc: new Color(1, 0.5, 0.22),
} as const;
/** The scene fog's amount at least in it (weather-fx.ts fogRange: the smoke) */
export const CRATER_FOG = 0.3;
/** The embers rising in it, the ash falling, its air's temperature (°C) at least */
export const CRATER_EMBERS = 0.45;
export const CRATER_ASH = 0.08;
export const CRATER_HEAT = 42;
/**
 * The HUD's weather in it (hub.service.ts weatherName / weatherIcon): smoky, the
 * island's rain kept out (its temperature already the crater's: applyCraterWeather)
 */
export const CRATER_WEATHER = { name: "Enfumé", icon: "🌋" } as const;
/** The camera's share in it past which the HUD says so */
export const CRATER_HUD = 0.5;

/** The weather's falls kept out of it (rain, snow...: the smoky dry air) */
const DRY_KEYS = [
  "rain",
  "drizzle",
  "hail",
  "acidRain",
  "poisonRain",
  "sunRain",
  "snow",
  "sand",
  "drift",
  "leaves",
  "petals",
  "fireflies",
  "pollen",
  "magicSnow",
  "crystals",
  "plankton",
  "fairy",
  "lightning",
  "aurora",
  "wet",
  "cover",
] as const satisfies readonly (keyof HubWeatherParams)[];

function smooth(edge0: number, edge1: number, x: number): number {
  return MathUtils.smoothstep(x, edge0, edge1);
}

/** 0..1: the camera's share in the crater (map px x, y; its height z, px) */
export function craterView(x: number, y: number, z: number): number {
  const r = Math.hypot(x - LAVA_CRATER.x, y - LAVA_CRATER.y);
  return (
    (1 - smooth(VIEW_NEAR, VIEW_FAR, r)) *
    (1 - smooth(LAVA_CRATER.rimZ + VIEW_LOW, LAVA_CRATER.rimZ + VIEW_HIGH, z))
  );
}

/**
 * 0..1: the crater's light at a world point (as the shaders' hubCrater: its uniforms
 * read, 0 while off)
 */
export function craterAt(x: number, y: number, z: number): number {
  const box = HUB_LIGHT.uCraterBox.value;
  const zz = HUB_LIGHT.uCraterZ.value;
  if (zz.w <= 0) {
    return 0;
  }
  const r = Math.hypot(x - box.x, y - box.y);
  return zz.w * (1 - smooth(box.z, box.w, r)) * (1 - smooth(zz.x, zz.y, z));
}

/**
 * The light of the hub's kart sprites and 3D karts (in place: their ambient-like
 * light) at a world point in the crater: the smoke's cast, the lava's light from
 * below (as a facet facing the sky gets it, a little more: they stand up)
 */
export function craterTint(out: Color, x: number, y: number, z: number): Color {
  const k = craterAt(x, y, z);
  if (k <= 0) {
    return out;
  }
  const warm = HUB_LIGHT.uCraterLight.value;
  const lift = k * (CRATER_UP + 1) * 0.5;
  return out.setRGB(
    out.r * (1 - k * (1 - CRATER_AMBIENT[0])) + warm.x * lift,
    out.g * (1 - k * (1 - CRATER_AMBIENT[1])) + warm.y * lift,
    out.b * (1 - k * (1 - CRATER_AMBIENT[2])) + warm.z * lift
  );
}

const top = new Color();

/** The sky turned smoky (in place, after the weather's: applyWeather) */
export function applyCraterSky(sky: SkyState, amount: number, day: number) {
  if (amount <= 0) {
    return;
  }
  const share = amount * CRATER_SKY.share;
  sky.skyTop.lerp(
    top.copy(CRATER_SKY.topNight).lerp(CRATER_SKY.topDay, day),
    share
  );
  sky.skyHorizon.lerp(
    top.copy(CRATER_SKY.horizonNight).lerp(CRATER_SKY.horizonDay, day),
    share
  );
  sky.sunDisc.lerp(CRATER_SKY.disc, amount);
  sky.sunVisible *= 1 - 0.6 * amount;
  sky.moonVisible *= 1 - 0.7 * amount;
  sky.stars *= 1 - amount;
}

/** The weather in the crater (in place, the kart's target): dry, smoky, embers rising */
export function applyCraterWeather(params: HubWeatherParams, amount: number) {
  if (amount <= 0) {
    return;
  }
  const keep = 1 - amount;
  for (const key of DRY_KEYS) {
    params[key] *= keep;
  }
  params.grip += (1 - params.grip) * amount;
  params.embers = Math.max(params.embers, CRATER_EMBERS * amount);
  params.ash = Math.max(params.ash, CRATER_ASH * amount);
  params.temperature += Math.max(0, CRATER_HEAT - params.temperature) * amount;
  params.nightTemperature +=
    Math.max(0, CRATER_HEAT - 6 - params.nightTemperature) * amount;
}

/**
 * The crater's light on the island (its uniforms set each frame from the camera's
 * place): none on an island without it
 */
export class HubCrater {
  /** 0..1: the camera's share in the crater now (the sky, the fog, the weather) */
  view = 0;

  constructor(private readonly present: boolean) {
    const c = LAVA_CRATER;
    // (world: y = -map y)
    HUB_LIGHT.uCraterBox.value.set(c.x, -c.y, c.wall, c.crest + RIM_PAST);
    HUB_LIGHT.uCraterZ.value.set(
      c.rimZ + RIM_UP,
      c.rimZ + RIM_OFF,
      c.floorZ,
      0
    );
  }

  /** The camera at map (x, y), height z; the night now (0..1) */
  update(x: number, y: number, z: number, night: number) {
    if (!this.present) {
      this.view = 0;
      HUB_LIGHT.uCraterZ.value.w = 0;
      return;
    }
    const d = Math.hypot(x - LAVA_CRATER.x, y - LAVA_CRATER.y);
    HUB_LIGHT.uCraterZ.value.w = 1 - smooth(CRATER_ON, CRATER_OFF, d);
    this.view = craterView(x, y, z);
    const warm = MathUtils.lerp(CRATER_WARM_DAY, CRATER_WARM_NIGHT, night);
    HUB_LIGHT.uCraterLight.value.set(
      CRATER_WARM.r * warm,
      CRATER_WARM.g * warm,
      CRATER_WARM.b * warm,
      CRATER_SUN
    );
  }

  /** Off (the hub left) */
  dispose() {
    this.view = 0;
    HUB_LIGHT.uCraterZ.value.w = 0;
  }
}
