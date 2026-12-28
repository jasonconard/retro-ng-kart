import { applyCraterWeather } from "../hub-crater";
import { daylightAt } from "../time-of-day";
import {
  BIOME_WEATHERS,
  HUB_WEATHERS,
  RARITY_WEIGHT,
} from "./hub-weather-catalog";
import {
  BASE_WEATHER,
  HubWeather,
  HubWeatherParams,
  addParams,
  cloneParams,
  lerpParams,
  zeroParams,
} from "./hub-weather-types";

/**
 * The island's weathers: each biome has its own, drawn for a slot of a few hours from
 * its list (common ones more often than rare ones, only the ones fitting the slot's
 * hour), fading into the next one at the end of the slot. The same hours give the same
 * weathers (drawn from the clock's hours gone by, not at random): nothing to save.
 *
 * Around the kart, the weathers of the nearby biomes are blended (the fog, the sky, the
 * particles change smoothly from a biome to the next). On the ground, each biome keeps
 * its own wetness and cover (snow, sand...), building up slowly while it lasts.
 */

/** A biome's weather lasts this many hours of the island (3 min) */
export const WEATHER_SLOT = 3;
/** The last hours of a slot fade into the next weather */
const FADE = 0.5;
/**
 * The rain seen coming: its clouds gather this many hours before it fades in, and leave
 * in as many after it (the rest of them at the slot's turn)
 */
const FRONT_LEAD = 1;
const FRONT_LEFT = 0.5;
/** Around the kart: the biomes sampled (rings of points, px) and their weights */
const RINGS: readonly { radius: number; weight: number }[] = [
  { radius: 700, weight: 1 },
  { radius: 1600, weight: 0.5 },
];
const RING_POINTS = 8;
const CENTER_WEIGHT = 4;
/** Easing times (s): the local weather, the ground's wetness and cover (up, down) */
const LOCAL_EASE = 1.5;
const WET_UP = 25;
const WET_DOWN = 60;
const COVER_UP = 60;
const COVER_DOWN = 120;
/**
 * The sand always blowing low over some grounds, whatever the weather (the particles
 * scale it with the wind): biome id -> drift
 */
const BIOME_DRIFT: Record<string, number> = {
  desert: 0.8,
  beach: 0.15,
  redcanyon: 0.55,
  crystalwaste: 0.2,
};
/** The spores always in the air of a biome (the glowing mushroom forest) */
const BIOME_SPORES: Record<string, number> = { mushroom: 0.75 };
/** The glittering dust always in the air of a biome (the crystal waste) */
const BIOME_STARDUST: Record<string, number> = { crystalwaste: 0.35 };
/** The embers always rising in a biome (Lava Works' valley of forges) */
const BIOME_EMBERS: Record<string, number> = { forgevalley: 0.3 };

/**
 * The aurora always over a biome at night (Valhalla's crater,
 * tools/hub/valhalla_crater.py: its own biome, inside its wall)
 */
const BIOME_AURORA: Record<string, number> = { helcrater: 1 };
/**
 * The aurora over a biome by clear nights (the tundra, tools/hub/tundra_biome.py):
 * this much under a clear sky, fading out under the clouds (gone at 60 %) and the
 * falling snow (CLEAR_AURORA_CLOUDS, CLEAR_AURORA_SNOW). Green, whatever the
 * weather's; seen most in and near the biome (the weather around the kart, blended)
 */
export const BIOME_CLEAR_AURORA: Record<string, number> = { tundra: 0.9 };
const CLEAR_AURORA_CLOUDS = 1.2;
const CLEAR_AURORA_SNOW = 0.8;

/** A clear night's aurora over a biome: its level, less under clouds and snow */
export function clearAurora(level: number, clouds: number, snow: number) {
  return (
    level *
    Math.max(0, 1 - clouds * CLEAR_AURORA_CLOUDS) *
    Math.max(0, 1 - snow * CLEAR_AURORA_SNOW)
  );
}

export interface BiomeWeatherNow {
  /** The weather of the slot, the next one, and how far the fade to it is (0..1) */
  weather: HubWeather;
  next: HubWeather;
  fade: number;
  /** 0..1: the rain's clouds, there, coming or leaving */
  front: number;
}

/** How much a weather is a rain's (0..1): its sky's clouds swollen and dark */
export function rainOf(params: Readonly<HubWeatherParams>): number {
  const falling = Math.max(
    params.rain,
    params.drizzle * 0.7,
    params.hail,
    params.acidRain,
    params.poisonRain
  );
  return Math.min(1, falling * 1.4) * Math.min(1, params.clouds * 1.5);
}

const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

/** A small integer hash (deterministic draws) */
function hash(a: number, b: number, c: number): number {
  let h = Math.imul(a ^ 0x9e_37_79_b9, 0x85_eb_ca_6b);
  h = Math.imul(h ^ (b + 0x7f_4a_7c_15), 0xc2_b2_ae_35);
  h = Math.imul(h ^ (c + 0x16_56_67_b1), 0x27_d4_eb_2f);
  h ^= h >>> 15;
  return (h >>> 0) / 4_294_967_296;
}

/** Can this weather be drawn at this hour? */
export function fitsHour(weather: HubWeather, hour: number): boolean {
  const day = daylightAt(hour);
  switch (weather.when) {
    case "day": {
      return day >= 0.5;
    }
    case "night": {
      return day < 0.5;
    }
    case "morning": {
      const h = ((hour % 24) + 24) % 24;
      return h >= 4.5 && h < 10.5;
    }
    default: {
      return true;
    }
  }
}

export class HubWeatherSchedule {
  /** A weather forced everywhere (tests, story), or null */
  forced: string | null = null;
  /**
   * A weather announced by a character (hub-forecast.ts): everywhere from its slot
   * `from` up to `to` (out), fading in and out as the others; null: none
   */
  announced: { weather: string; from: number; to: number } | null = null;

  /** Les tirages déjà faits (biome et créneau) : le même temps tout le créneau */
  private readonly drawn = new Map<number, HubWeather>();

  constructor(
    /** The biomes' ids, by index (island.json) */
    private readonly biomes: readonly string[],
    private readonly seed = 1
  ) {}

  /** The weather drawn for a biome in a slot */
  pick(biome: number, slot: number): HubWeather {
    if (this.forced && HUB_WEATHERS[this.forced]) {
      return HUB_WEATHERS[this.forced];
    }
    const told = this.announced;
    if (told && slot >= told.from && slot < told.to) {
      return HUB_WEATHERS[told.weather] ?? HUB_WEATHERS["neutral"];
    }
    // (un biome : 0 à 15, ou -1)
    const key = slot * 256 + biome;
    let weather = this.drawn.get(key);
    if (!weather) {
      weather = this.draw(biome, slot);
      // (les créneaux passés s'oublient)
      if (this.drawn.size > 1000) {
        this.drawn.clear();
      }
      this.drawn.set(key, weather);
    }
    return weather;
  }

  /** Le tirage d'un biome pour un créneau : toujours le même */
  private draw(biome: number, slot: number): HubWeather {
    const hour = slot * WEATHER_SLOT + WEATHER_SLOT / 2;
    const list = (BIOME_WEATHERS[this.biomes[biome]] ?? []).filter(
      ([id]) => HUB_WEATHERS[id] && fitsHour(HUB_WEATHERS[id], hour)
    );
    const total = list.reduce(
      (sum, [, rarity]) => sum + RARITY_WEIGHT[rarity],
      0
    );
    let draw = hash(biome, slot, this.seed) * total;
    for (const [id, rarity] of list) {
      draw -= RARITY_WEIGHT[rarity];
      if (draw < 0) {
        return HUB_WEATHERS[id];
      }
    }
    return HUB_WEATHERS["neutral"];
  }

  /** A biome's weather at some hours gone by */
  at(biome: number, hours: number): BiomeWeatherNow {
    const slot = Math.floor(hours / WEATHER_SLOT);
    const into = hours - slot * WEATHER_SLOT;
    const turn = WEATHER_SLOT - FADE;
    const fade = smooth((into - turn) / FADE);
    const weather = this.pick(biome, slot);
    const next = this.pick(biome, slot + 1);
    const left =
      into < FRONT_LEAD
        ? rainOf(this.pick(biome, slot - 1).params) *
          FRONT_LEFT *
          (1 - smooth(into / FRONT_LEAD))
        : 0;
    const front = Math.max(
      left,
      rainOf(weather.params) * (1 - (1 - FRONT_LEFT) * fade),
      rainOf(next.params) * smooth((into - turn + FRONT_LEAD) / FRONT_LEAD)
    );
    return { weather, next, fade, front };
  }
}

/** Where the biome of a point comes from (the island) */
export interface BiomeSource {
  biomeIndexAt(x: number, y: number): number;
}

/**
 * The weather, each frame: every biome's params, the blend around the kart (eased),
 * every biome's ground (wetness, cover, eased slowly).
 */
export class HubWeatherState {
  readonly schedule: HubWeatherSchedule;
  /** Every biome's params now (index = biome) */
  readonly biomeParams: HubWeatherParams[];
  /** Every biome's weather now */
  readonly biomeNow: BiomeWeatherNow[];
  /** Every biome's ground: wetness and cover (0..1), eased */
  readonly wet: Float32Array;
  readonly cover: Float32Array;
  /** The weather around the kart (eased) */
  readonly local = cloneParams(BASE_WEATHER);
  /** The main weather around the kart (the one of the kart's biome) */
  here: BiomeWeatherNow | null = null;
  /**
   * 0..1: the camera in Lava Works' crater (hub-crater.ts): the weather there dry
   * and smoky, its embers rising, whatever the biomes' around
   */
  crater = 0;
  /**
   * 0..1: how much of the kart's surroundings is a clear nights' aurora biome (the
   * tundra: BIOME_CLEAR_AURORA), eased: its aurora drawn high, across the sky
   * (hub-sky.ts), not only low in the north
   */
  auroraOverhead = 0;
  /** 0..1: the rain's clouds round the kart, there, coming or leaving (eased) */
  front = 0;
  private readonly target = cloneParams(BASE_WEATHER);
  private readonly sum = cloneParams(BASE_WEATHER);
  private started = false;
  private readonly drift: number[];
  private readonly spores: number[];
  private readonly stardust: number[];
  private readonly embers: number[];
  private readonly aurora: number[];
  private readonly clearAurora: number[];

  constructor(biomes: readonly string[], seed = 1) {
    this.drift = biomes.map((id) => BIOME_DRIFT[id] ?? 0);
    this.spores = biomes.map((id) => BIOME_SPORES[id] ?? 0);
    this.stardust = biomes.map((id) => BIOME_STARDUST[id] ?? 0);
    this.embers = biomes.map((id) => BIOME_EMBERS[id] ?? 0);
    this.aurora = biomes.map((id) => BIOME_AURORA[id] ?? 0);
    this.clearAurora = biomes.map((id) => BIOME_CLEAR_AURORA[id] ?? 0);
    this.schedule = new HubWeatherSchedule(biomes, seed);
    this.biomeParams = biomes.map(() => cloneParams(BASE_WEATHER));
    this.biomeNow = biomes.map((_, index) => this.schedule.at(index, 0));
    this.wet = new Float32Array(biomes.length);
    this.cover = new Float32Array(biomes.length);
  }

  /** The time goes on (dt in s), the kart is at (x, y) */
  update(dt: number, hours: number, x: number, y: number, source: BiomeSource) {
    for (let b = 0; b < this.biomeParams.length; b++) {
      const now = this.schedule.at(b, hours);
      this.biomeNow[b] = now;
      lerpParams(
        this.biomeParams[b],
        now.weather.params,
        now.next.params,
        now.fade
      );
      const params = this.biomeParams[b];
      // (a sandstorm blows the ground's sand too)
      params.drift = Math.max(params.drift, this.drift[b], params.sand * 0.8);
      params.spores = Math.max(params.spores, this.spores[b]);
      params.stardust = Math.max(params.stardust, this.stardust[b]);
      params.embers = Math.max(params.embers, this.embers[b]);
      const own = Math.max(
        this.aurora[b],
        clearAurora(this.clearAurora[b], params.clouds, params.snow)
      );
      if (own > params.aurora) {
        // (its own: green, whatever the weather's)
        params.aurora = own;
        params.auroraRed = 0;
      }
    }

    // Around the kart: the nearby biomes' weathers, weighted
    zeroParams(this.sum);
    let total = 0;
    let overhead = 0;
    let front = 0;
    const add = (px: number, py: number, weight: number) => {
      const b = source.biomeIndexAt(px, py);
      const params = this.biomeParams[b];
      if (params) {
        addParams(this.sum, params, weight);
        total += weight;
        front += weight * this.biomeNow[b].front;
        if (this.clearAurora[b] > 0) {
          overhead += weight;
        }
      }
    };
    add(x, y, CENTER_WEIGHT);
    for (const ring of RINGS) {
      for (let k = 0; k < RING_POINTS; k++) {
        const a = (k / RING_POINTS) * Math.PI * 2;
        add(
          x + Math.cos(a) * ring.radius,
          y + Math.sin(a) * ring.radius,
          ring.weight
        );
      }
    }
    if (total > 0) {
      zeroParams(this.target);
      addParams(this.target, this.sum, 1 / total);
      applyCraterWeather(this.target, this.crater);
      const t = this.started ? 1 - Math.exp(-dt / LOCAL_EASE) : 1;
      lerpParams(this.local, this.local, this.target, t);
      this.auroraOverhead += (overhead / total - this.auroraOverhead) * t;
      this.front += (front / total - this.front) * t;
    }
    this.here = this.biomeNow[source.biomeIndexAt(x, y)] ?? null;

    // The ground of every biome
    for (let b = 0; b < this.biomeParams.length; b++) {
      const params = this.biomeParams[b];
      this.wet[b] = this.ease(this.wet[b], params.wet, dt, WET_UP, WET_DOWN);
      this.cover[b] = this.ease(
        this.cover[b],
        params.cover,
        dt,
        COVER_UP,
        COVER_DOWN
      );
    }
    this.started = true;
  }

  /** At once (a teleport, the first frame): no easing */
  snap() {
    this.started = false;
  }

  private ease(
    value: number,
    target: number,
    dt: number,
    up: number,
    down: number
  ) {
    if (!this.started) {
      return target;
    }
    const time = target > value ? up : down;
    return value + (target - value) * (1 - Math.exp(-dt / time));
  }
}
