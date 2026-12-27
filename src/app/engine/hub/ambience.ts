/**
 * The world's ambience (recorded with ElevenLabs, tools/sfx): a loop for the
 * ground the kart is on (the island's biome, a cave), crossfaded when it changes,
 * the crickets in place of the meadow's and the forest's at night, and the weather
 * over it (rain, wind, snow storm, sand) as strong as it is. A storm's lightning
 * brings a thunder clap, near or far, a moment after its flash. No audio here: the
 * volumes to play, AudioService plays them.
 */
export type AmbienceLoop =
  | "waves"
  | "wind"
  | "rain"
  | "waterfall"
  | "lava"
  | "cave"
  | "jungle"
  | "forest"
  | "snow"
  | "desert"
  | "night"
  | "meadow"
  | "marsh"
  | "town"
  | "mushroom"
  | "ship";

const NATURE = "assets/sfx/nature/";

export const AMBIENCE_URLS: Record<AmbienceLoop, string> = {
  waves: NATURE + "waves.mp3",
  wind: NATURE + "wind.mp3",
  rain: NATURE + "rain.mp3",
  waterfall: NATURE + "waterfall.mp3",
  lava: NATURE + "lava.mp3",
  cave: NATURE + "cave.mp3",
  jungle: NATURE + "jungle.mp3",
  forest: NATURE + "forest.mp3",
  snow: NATURE + "snow.mp3",
  desert: NATURE + "desert.mp3",
  night: NATURE + "night.mp3",
  meadow: "assets/sfx/jeu/amb-prairie.mp3",
  marsh: "assets/sfx/jeu/amb-marais.mp3",
  town: "assets/sfx/jeu/amb-ville.mp3",
  mushroom: "assets/sfx/jeu/amb-champignons.mp3",
  ship: "assets/sfx/jeu/amb-vaisseau.mp3",
};

/** Every loop's volume at its fullest (0 to 1, times the ambience's one): a background */
export const AMBIENCE_VOLUME = 0.35;

/** Some loops louder than the background (a waterfall roars over the wind), or softer */
const LOOP_GAIN: Partial<Record<AmbienceLoop, number>> = {
  waterfall: 2.2,
  meadow: 0.4,
  town: 0.6,
  mushroom: 0.7,
};

/**
 * Each biome's loop by day, and whether the crickets take its place at night (the
 * meadows' and the forests'), or another loop (the swamp's frogs). A biome missing here: none (only the weather)
 */
export const BIOME_AMBIENCE: Record<
  string,
  { day: AmbienceLoop; night: boolean | AmbienceLoop }
> = {
  sea: { day: "waves", night: false },
  beach: { day: "waves", night: false },
  city: { day: "town", night: false },
  // (a light breeze: the skylarks only pass over it, Skylarks)
  meadow: { day: "wind", night: true },
  forest: { day: "forest", night: true },
  sakura: { day: "forest", night: true },
  bamboo: { day: "forest", night: true },
  tundra: { day: "wind", night: false },
  basalt: { day: "waves", night: false },
  sandstone: { day: "forest", night: true },
  blacksand: { day: "waves", night: false },
  taiga: { day: "forest", night: false },
  mushroom: { day: "mushroom", night: false },
  swamp: { day: "jungle", night: "marsh" },
  jungle: { day: "jungle", night: false },
  rock: { day: "wind", night: false },
  gorge: { day: "wind", night: false },
  redcanyon: { day: "wind", night: false },
  snow: { day: "snow", night: false },
  volcano: { day: "lava", night: false },
  helcrater: { day: "lava", night: false },
  forgevalley: { day: "lava", night: false },
  desert: { day: "desert", night: false },
  wasteland: { day: "desert", night: false },
  crystalwaste: { day: "desert", night: false },
};

/** The meadow's skylarks: silent this long (s, min to max), then heard this long */
const LARKS_REST: readonly [number, number] = [60, 150];
const LARKS_SONG = 7;
/** None this near a village's middle (world px) */
export const LARKS_VILLAGE = 700;

/**
 * The skylarks passing over the meadow now and then (the player, 2026-12-24: the loop
 * played all along was far too present): never at night, in the rain nor by a village
 */
export class Skylarks {
  private rest = -1;
  private song = 0;

  constructor(private readonly random: () => number = Math.random) {}

  /** How much they are heard at this frame (0 or 1: AmbienceMix fades it) */
  update(
    dt: number,
    place: Pick<
      AmbiencePlace,
      "biome" | "night" | "cave" | "space" | "weather"
    >,
    village: number
  ): number {
    if (this.rest < 0) {
      this.rest = this.wait();
    }
    const w = place.weather;
    const here =
      place.biome === "meadow" &&
      !place.cave &&
      !place.space &&
      place.night < 0.3 &&
      (w ? w.rain + w.drizzle < 0.1 : true) &&
      village > LARKS_VILLAGE;
    if (!here) {
      this.song = 0;
      return 0;
    }
    if (this.song > 0) {
      this.song -= dt;
      return 1;
    }
    this.rest -= dt;
    if (this.rest <= 0) {
      this.rest = this.wait();
      this.song = LARKS_SONG;
    }
    return 0;
  }

  private wait() {
    return LARKS_REST[0] + (LARKS_REST[1] - LARKS_REST[0]) * this.random();
  }
}

/** Where the kart is and what the weather does there (the hub's weather, 0 to 1) */
export interface AmbiencePlace {
  biome: string | null;
  /** 0 day .. 1 night */
  night: number;
  /** In a tunnel, a cave, a mine */
  cave: boolean;
  /** Up in the alien ship or the orbital station: their hum only */
  space?: boolean;
  weather?: {
    rain: number;
    drizzle: number;
    wind: number;
    snow: number;
    sand: number;
  };
}

/** The wind heard over this much of it (the island's calm air is about 0.2) */
const WIND_CALM = 0.25;

/** The loops to play and their volume (0 to 1) at a place */
export function ambienceTargets(
  place: AmbiencePlace
): Map<AmbienceLoop, number> {
  const targets = new Map<AmbienceLoop, number>();
  const add = (loop: AmbienceLoop, share: number) => {
    const v = Math.min(1, (targets.get(loop) ?? 0) + share);
    if (v > 0.001) {
      targets.set(loop, v);
    }
  };
  if (place.space) {
    add("ship", 1);
    return targets;
  }
  if (place.cave) {
    // (underground: the cave only, no weather)
    add("cave", 1);
    return targets;
  }
  const ground = place.biome ? BIOME_AMBIENCE[place.biome] : undefined;
  if (ground) {
    const night = ground.night ? Math.min(1, Math.max(0, place.night)) : 0;
    add(ground.day, 1 - night);
    add(typeof ground.night === "string" ? ground.night : "night", night);
  }
  const w = place.weather;
  if (w) {
    add("rain", w.rain + w.drizzle * 0.5);
    add("wind", Math.max(0, w.wind - WIND_CALM) / (1 - WIND_CALM));
    add("snow", w.snow * (0.3 + 0.7 * w.wind));
    add("desert", w.sand);
  }
  return targets;
}

/**
 * The loops' volumes from frame to frame: each one going towards its target, in
 * about `fade` seconds (a crossfade when the kart changes ground)
 */
export class AmbienceMix {
  readonly volumes = new Map<AmbienceLoop, number>();

  constructor(private readonly fade = 1.5) {}

  step(targets: ReadonlyMap<AmbienceLoop, number>, dt: number) {
    const k = Math.min(1, dt / this.fade);
    const loops = new Set([...this.volumes.keys(), ...targets.keys()]);
    for (const loop of loops) {
      const from = this.volumes.get(loop) ?? 0;
      const to = targets.get(loop) ?? 0;
      const v = from + (to - from) * k;
      if (v < 0.002 && to === 0) {
        this.volumes.delete(loop);
      } else {
        this.volumes.set(loop, v);
      }
    }
    return this.volumes;
  }

  /** What to play: each loop's file and its volume (times AMBIENCE_VOLUME) */
  heard(scale = 1): Map<string, { url: string; volume: number }> {
    const heard = new Map<string, { url: string; volume: number }>();
    for (const [loop, v] of this.volumes) {
      heard.set(loop, {
        url: AMBIENCE_URLS[loop],
        volume: Math.min(
          1,
          v * AMBIENCE_VOLUME * (LOOP_GAIN[loop] ?? 1) * scale
        ),
      });
    }
    return heard;
  }
}

/** The thunder claps: near, at a middle distance, far */
export type ThunderKind = "near" | "middle" | "far";

export const THUNDER_URLS: Record<ThunderKind, string> = {
  near: NATURE + "thunder-near.mp3",
  middle: NATURE + "thunder-middle.mp3",
  far: NATURE + "thunder-far.mp3",
};

/**
 * A lightning flash's thunder: near more often in a strong storm, its volume a
 * little random, heard after the flash (the farther, the later: s). `random`
 * gives 0..1 (Math.random)
 */
export function thunderFor(
  lightning: number,
  random: () => number = Math.random
): { kind: ThunderKind; volume: number; delay: number } {
  const roll = random() * (0.6 + 0.4 * Math.min(1, Math.max(0, lightning)));
  let kind: ThunderKind = "far";
  if (roll > 0.65) {
    kind = "near";
  } else if (roll > 0.3) {
    kind = "middle";
  }
  const delay = { near: 0.1, middle: 0.6, far: 1.4 }[kind] + random() * 0.8;
  const volume =
    { near: 0.8, middle: 0.6, far: 0.45 }[kind] * (0.7 + 0.3 * random());
  return { kind, volume, delay };
}

/**
 * The classic circuits' ambience (no biome there): one or two loops each, quiet
 * under the music; their rain or snow over it. A circuit missing here: none
 * (indoors, in space)
 */
export const CIRCUIT_AMBIENCE: Record<string, AmbienceLoop[]> = {
  city: ["wind"],
  harbour: ["waves"],
  "frost-peak": ["snow"],
  "lava-works": ["lava"],
  "urban-tour": ["wind"],
  riviera: ["waves"],
  "soup-forest": ["forest"],
  "ninja-maze": ["forest"],
  "volcano-jungle": ["lava", "jungle"],
  valhalla: ["wind", "snow"],
  "crater-arena": ["lava"],
  "rooftop-arena": ["wind"],
  "dojo-arena": ["forest"],
  "ice-arena": ["snow"],
};

/** Under a classic circuit's music: this much of the island's ambience */
export const CIRCUIT_AMBIENCE_SCALE = 0.6;

/** A classic circuit's loops (its own, its weather's) at their volume (0 to 1) */
export function circuitAmbience(
  id: string,
  weather: "rain" | "snow" | null
): Map<AmbienceLoop, number> {
  const targets = new Map<AmbienceLoop, number>();
  for (const loop of CIRCUIT_AMBIENCE[id] ?? []) {
    targets.set(loop, 1);
  }
  if (weather) {
    targets.set(weather, 1);
  }
  return targets;
}
