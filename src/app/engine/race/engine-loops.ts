import { Racer, RacerStatus } from "../models/racer";
import { MAX_SPEED_BASE } from "../services/driver.service";
import { itemVolume } from "../world/item-sounds";
import { START_STALL_FROM } from "./start-gauge";

/**
 * The engines, recorded (ElevenLabs, tools/sfx): three loops and the
 * neon bike's (Freesound, CC0: tools/sfx/game-sounds-8.json), a vehicle's own or one of
 * them set for it (ENGINE_TUNES), played
 * faster as the kart goes faster (a continuous rpm, no gear shifts), a little
 * higher in a boost and in the air. The player's engine, and the nearest karts'
 * (AIs, other players) by their distance.
 */
export type EngineLoopId = "kart" | "carotte" | "drakkar" | "moto";

export const ENGINE_LOOP_URLS: Record<EngineLoopId, string> = {
  kart: "assets/sfx/engine/kart.mp3",
  carotte: "assets/sfx/engine/carotte.mp3",
  drakkar: "assets/sfx/engine/drakkar.mp3",
  moto: "assets/sfx/jeu/moto-moteur.mp3",
};

/** How a vehicle plays a loop: which one, its rate's and its volume's factors */
export interface EngineTune {
  loop: EngineLoopId;
  rate: number;
  volume: number;
}

const KART_TUNE: EngineTune = { loop: "kart", rate: 1, volume: 1 };
/**
 * The vehicles without a loop of their own: an existing one, higher or lower. The
 * single-seater's howl high (the carrot's), the coupé a deep kart, the tractor's slow
 * heavy beat (the drakkar's), the carp a soft hum, the rover a lower, quieter one (its
 * electric motors), the sleigh the drakkar's beat, light and quick, the small sports car
 * a kart revving high, the cloud barely a murmur, the rocket the carrot's howl, loud
 */
export const ENGINE_TUNES: Readonly<Record<string, EngineTune>> = {
  kart: KART_TUNE,
  carotte: { loop: "carotte", rate: 1, volume: 1 },
  drakkar: { loop: "drakkar", rate: 1, volume: 1 },
  kaminari: { loop: "kart", rate: 0.86, volume: 1.05 },
  monoplace: { loop: "carotte", rate: 1.2, volume: 0.88 },
  "moto-neon": { loop: "moto", rate: 1, volume: 1.1 },
  tracteur: { loop: "drakkar", rate: 0.7, volume: 1 },
  carpe: { loop: "carotte", rate: 0.82, volume: 0.8 },
  nuage: { loop: "carotte", rate: 0.74, volume: 0.6 },
  rover: { loop: "carotte", rate: 0.66, volume: 0.75 },
  traineau: { loop: "drakkar", rate: 1.12, volume: 0.7 },
  tsubame: { loop: "kart", rate: 1.12, volume: 1 },
  fusee: { loop: "carotte", rate: 1.1, volume: 1.1 },
};

/** A vehicle's tune (the 3D look's vehicle model); the kart's when unknown */
export function engineTuneOf(vehicle: string | null | undefined): EngineTune {
  return (
    (vehicle && Object.hasOwn(ENGINE_TUNES, vehicle)
      ? ENGINE_TUNES[vehicle]
      : null) ?? KART_TUNE
  );
}

/** A vehicle's loop; a kart when unknown */
export function engineLoopOf(vehicle: string | null | undefined): EngineLoopId {
  return engineTuneOf(vehicle).loop;
}

/**
 * Each loop's playback rate idling and at the top speed (1: as recorded). The
 * carrot's howl was recorded at a high rpm: it starts lower
 */
export const ENGINE_RATES: Record<EngineLoopId, { idle: number; top: number }> =
  {
    kart: { idle: 0.72, top: 1.3 },
    carotte: { idle: 0.6, top: 1.12 },
    drakkar: { idle: 0.78, top: 1.32 },
    moto: { idle: 0.75, top: 1.38 },
  };
/** Never played faster than this (a boost in the air at the top speed) */
export const ENGINE_RATE_CAP = 1.5;

/** The volume (0 to 1, times the effects' one): idling, coasting, full throttle */
export const ENGINE_VOLUME_IDLE = 0.22;
export const ENGINE_VOLUME_COAST = 0.3;
export const ENGINE_VOLUME_LOAD = 0.45;
/** Revved on the grid (the start gauge): its volume at the gauge's end */
export const ENGINE_VOLUME_REV = 0.68;
/** After GO the revs come back down to the kart's speed at this pace (per second) */
export const ENGINE_REV_FALL = 2.5;
/** In the gauge's red the engine hits its limiter: the rate flutters (±), so fast (rad/s) */
export const ENGINE_LIMITER = { depth: 0.035, speed: 70 };
/** How fast the load follows the pedal (per second) */
export const ENGINE_LOAD_RATE = 6;

/** The light effects: rate and volume factors */
export const ENGINE_BOOST = { rate: 1.06, volume: 1.2 };
export const ENGINE_DRIFT = { rate: 1.03, volume: 0.92 };
export const ENGINE_AIR = { rate: 1.08, volume: 0.8 };
export const ENGINE_WATER = { rate: 0.95, volume: 0.7 };

/** Per driver: the rate's spread (±), two karts of a vehicle not quite the same */
export const ENGINE_VARIANT = 0.05;

/** The other karts heard: this many, the nearest, this much quieter than the player's */
export const ENGINE_NEAR_COUNT = 3;
export const ENGINE_NEAR_GAIN = 0.7;

/** What a loop plays at a moment: its playback rate and its volume (0 to 1) */
export interface EngineTone {
  rate: number;
  volume: number;
}

/** A driver's own rate factor (stable per name, ±5 %) */
export function engineVariant(name: string): number {
  let h = 2_166_136_261;
  for (let i = 0; i < name.length; i++) {
    h = Math.imul(h ^ name.charCodeAt(i), 16_777_619);
  }
  const a = ((h >>> 0) % 1000) / 999;
  return 1 + (a * 2 - 1) * ENGINE_VARIANT;
}

/** The volume by the load (0 coasting, 1 full throttle); a soft purr when idling */
export function engineVolume(
  load: number,
  share: number,
  idle: boolean
): number {
  if (idle) {
    return (
      ENGINE_VOLUME_IDLE + (ENGINE_VOLUME_COAST - ENGINE_VOLUME_IDLE) * load
    );
  }
  const base =
    ENGINE_VOLUME_COAST + (ENGINE_VOLUME_LOAD - ENGINE_VOLUME_COAST) * load;
  return base * (0.85 + 0.15 * share);
}

/** How fast a racer goes (a share of the top speed): its engine level, else its speed (other players) */
export function speedShare(racer: Racer): number {
  const level = Math.abs(racer.accelerationLevel || racer.speed || 0);
  return Math.min(1, level / MAX_SPEED_BASE);
}

/**
 * A kart's engine from frame to frame: the load (the pedal, read from its speed
 * rising or falling) and the tone. No audio here: `step` gives the tone.
 */
export class EngineRev {
  load = 0;
  private share: number | null = null;
  /** The revs on the grid (Racer.rev), up at once, down in a moment */
  private rev = 0;
  private time = 0;

  reset() {
    this.load = 0;
    this.share = null;
    this.rev = 0;
  }

  /** One frame (`dt` seconds) of the racer with this loop: the tone to play */
  step(racer: Racer, dt: number, tune: EngineTune): EngineTone {
    const share = speedShare(racer);
    const rise = this.share === null ? 0 : share - this.share;
    this.share = share;
    // (rising: full throttle; falling: lifted off; held at the top: still pressed)
    let pedal = share > 0.9 ? 0.85 : 0.35;
    if (rise > 0.000_25) {
      pedal = 1;
    } else if (rise < -0.000_25) {
      pedal = 0;
    }
    this.load += (pedal - this.load) * Math.min(1, ENGINE_LOAD_RATE * dt);

    const effect = {
      rate: engineVariant(racer.driver?.name ?? racer.name ?? "") * tune.rate,
      volume: tune.volume,
    };
    const apply = (e: { rate: number; volume: number }) => {
      effect.rate *= e.rate;
      effect.volume *= e.volume;
    };
    if ((racer.bonus ?? 1) > 1) {
      apply(ENGINE_BOOST);
    }
    if (racer.status === RacerStatus.drifting) {
      apply(ENGINE_DRIFT);
    }
    if (racer.airborne || racer.jumpStart >= 0) {
      apply(ENGINE_AIR);
    }
    if ((racer.sunk ?? 0) > 0) {
      apply(ENGINE_WATER);
    }

    this.time += dt;
    this.rev = Math.max(racer.rev ?? 0, this.rev - ENGINE_REV_FALL * dt);
    if ((racer.rev ?? 0) >= START_STALL_FROM) {
      effect.rate *=
        1 + ENGINE_LIMITER.depth * Math.sin(this.time * ENGINE_LIMITER.speed);
    }

    const { idle, top } = ENGINE_RATES[tune.loop];
    return {
      rate: Math.min(
        ENGINE_RATE_CAP,
        (idle + (top - idle) * Math.max(share, this.rev)) * effect.rate
      ),
      volume:
        Math.max(
          engineVolume(this.load, share, share < 0.02),
          this.rev > 0
            ? ENGINE_VOLUME_IDLE +
                (ENGINE_VOLUME_REV - ENGINE_VOLUME_IDLE) * this.rev
            : 0
        ) * effect.volume,
    };
  }
}

/** The other karts heard from `at`: the nearest ones in earshot, with their volume share */
export function nearEngines(
  at: { x: number; y: number },
  others: readonly Racer[],
  count = ENGINE_NEAR_COUNT
): { racer: Racer; hear: number }[] {
  return others
    .map((racer) => ({
      racer,
      hear: itemVolume(racer.x - at.x, racer.y - at.y),
    }))
    .filter((e) => e.hear > 0)
    .sort((a, b) => b.hear - a.hear)
    .slice(0, count);
}
