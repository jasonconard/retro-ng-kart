/**
 * Guided bounces (la Forêt des Champignons : tools/hub/mushroom_forest.py) : a kart
 * driving onto a bounce pad on the ground is thrown along a FIXED arc to the next
 * mushroom, which throws it on to the next, the last putting it down on the track.
 * Every kart flies the same arc in the same time (reliable for the AIs, the same on
 * every side of a race together); in the air the player may shift it a little to a
 * side (`steer` px at most, toward the arc's end). The kart's speed and its keys'
 * effects are kept for the landing.
 *
 * The physics steps count (60 a second), not the clock: deterministic.
 */

/** A bounce mushroom (island px; heights in world units, the ground's) */
export interface Bouncer {
  x: number;
  y: number;
  /** Its top's height (where the arc starts) */
  z: number;
  /** Its top's radius (px) */
  r: number;
  /** A pad on the ground (driven onto) ; else reached in the air only (a cap) */
  ground: boolean;
  /** Where its arc ends: x, y, height */
  to: [number, number, number];
  /** The arc's top this much over its higher end */
  peak: number;
  /** The arc's time (ms) */
  time: number;
  /** The next bouncer's index in its list (its arc from where this one ends), -1 */
  next: number;
  /** The player's shift across the arc at most (px) */
  steer: number;
  /**
   * A tractor beam (le Vaisseau alien : tools/hub/alien_mothership.py), not a bounce:
   * entered whatever the kart's way and speed, the kart stopped and carried along a
   * straight line (eased at both ends, no arc) to its end; only out of the races
   */
  beam?: boolean;
  /**
   * A teleporter (la Station orbitale's : tools/hub/orbital_station.py), a beam that
   * does not carry: the kart held where it entered, lifted a little in its light,
   * then put at once at its end on the last step (the screen veiled meanwhile:
   * `teleportVeil`), turned to `face` (degrees, as a kart's heading) if given
   */
  teleport?: boolean;
  face?: number;
}

/** A teleporter's kart lifted this much in its light (world units) */
const TELEPORT_LIFT = 6;
export interface BounceKart {
  x: number;
  y: number;
  h: number;
  heading: number;
  /** The way it is drawn facing (a Racer's: turned with its heading in the air) */
  rotation?: number;
  /** Its heading in radians (a Racer's) */
  angle?: number;
  speed: number;
  airborne: boolean;
  /** Its fall in the air (a Racer's: none on an arc) */
  vz?: number;
  /** Its height the step before (a Racer's: drawn between the two) */
  prevH?: number;
  /** Its speed level (a Racer's: none kept in a beam) */
  accelerationLevel?: number;
}

/** A kart in the air from a bouncer */
export interface Flight {
  /** The bouncer whose arc it flies */
  index: number;
  /** The physics steps flown on this arc */
  step: number;
  /** The arc's start (where the kart left the bouncer) */
  from: [number, number, number];
  /** The heading it had there (turned toward the arc's way on the way up) */
  heading: number;
  /**
   * Its shift across the arc (px, + the way a right turn takes a kart: its heading
   * growing, RotateDirection.right)
   */
  shift: number;
}

const PHYSICS_STEP = 1000 / 60;
/** A pad throws a kart this far over it at most (world units) */
const PAD_REACH = 8;
/** ...going within this of its arc's way (degrees) */
const PAD_ANGLE = 100;
/** ...at least this fast (px a step): not a kart stopped on it */
const PAD_SPEED = 0.3;
/** The player's shift across the arc a step (px), full steering */
const STEER_RATE = 0.6;
/** The kart turned toward the arc's way over this share of it */
const TURN_SHARE = 0.25;

/** The arc's way (degrees, as a kart's heading: sin east, cos south) */
export function arcHeading(b: Bouncer, from: readonly number[]): number {
  const dx = b.to[0] - from[0];
  const dy = b.to[1] - from[1];
  return ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
}

const turnOf = (from: number, to: number) =>
  ((((to - from) % 360) + 540) % 360) - 180;

/** The arc's steps (at least one) */
export function arcSteps(b: Bouncer): number {
  return Math.max(1, Math.round(b.time / PHYSICS_STEP));
}

/**
 * The pad (on the ground) a kart is thrown from now, -1: on it (within its radius,
 * at most PAD_REACH over its top), on the ground, driving its arc's way (a beam's:
 * whatever its way and speed; none when `beams` is false: a race)
 */
export function padUnder(
  bouncers: readonly Bouncer[],
  kart: BounceKart,
  beams = true
) {
  if (kart.airborne) {
    return -1;
  }
  return bouncers.findIndex(
    (b) =>
      b.ground &&
      (b.beam ? beams : kart.speed >= PAD_SPEED) &&
      Math.hypot(kart.x - b.x, kart.y - b.y) <= b.r &&
      Math.abs(kart.h - b.z) <= PAD_REACH &&
      (b.beam ||
        Math.abs(turnOf(kart.heading, arcHeading(b, [b.x, b.y]))) <= PAD_ANGLE)
  );
}

/** A kart in a beam: stopped, held in the air (from its first step) */
function beamHold(kart: BounceKart) {
  kart.speed = 0;
  if (kart.accelerationLevel !== undefined) {
    kart.accelerationLevel = 0;
  }
  kart.airborne = true;
}

/** A beam's ease: slow away, slow in (0..1) */
function beamEase(u: number): number {
  return u * u * (3 - 2 * u);
}

/**
 * The kart's pose `step` steps into its arc: from its start to the arc's end (moved
 * `shift` px across), up to `peak` over the higher end; its heading turned toward the
 * arc's way
 */
export function flightPose(
  b: Bouncer,
  flight: Flight,
  step = flight.step
): { x: number; y: number; z: number; heading: number } {
  const u = Math.min(1, step / arcSteps(b));
  const [x0, y0, z0] = flight.from;
  if (b.teleport) {
    // (a teleporter: held in its light, then at its end on the last step)
    if (u >= 1) {
      return {
        x: b.to[0],
        y: b.to[1],
        z: b.to[2],
        heading: b.face ?? flight.heading,
      };
    }
    return {
      x: x0,
      y: y0,
      z: z0 + TELEPORT_LIFT * beamEase(u),
      heading: flight.heading,
    };
  }
  if (b.beam) {
    // (a beam: a straight line, eased, its heading kept)
    const e = beamEase(u);
    return {
      x: x0 + (b.to[0] - x0) * e,
      y: y0 + (b.to[1] - y0) * e,
      z: z0 + (b.to[2] - z0) * e,
      heading: flight.heading,
    };
  }
  const way = arcHeading(b, flight.from);
  const rad = (way * Math.PI) / 180;
  // (the way a right turn takes the kart: d(sin h, cos h) / dh)
  const rx = Math.cos(rad);
  const ry = -Math.sin(rad);
  const x1 = b.to[0] + rx * flight.shift;
  const y1 = b.to[1] + ry * flight.shift;
  const z1 = b.to[2];
  const rise = Math.max(z0, z1) - (z0 + z1) / 2 + b.peak;
  const turn = Math.min(1, u / TURN_SHARE);
  return {
    x: x0 + (x1 - x0) * u,
    y: y0 + (y1 - y0) * u,
    z: z0 + (z1 - z0) * u + 4 * rise * u * (1 - u),
    heading: (flight.heading + turnOf(flight.heading, way) * turn + 360) % 360,
  };
}

/** The screen's veil in a teleporter's light (0..1: whole at its end) */
export function teleportVeil(b: Bouncer, flight: Flight): number {
  const u = Math.min(1, flight.step / arcSteps(b));
  return u * u;
}

/** A flight starting from a bouncer, where the kart is */
export function startFlight(
  bouncers: readonly Bouncer[],
  index: number,
  kart: BounceKart
): Flight {
  const b = bouncers[index];
  return {
    index,
    step: 0,
    from: [kart.x, kart.y, Math.max(kart.h, b.z)],
    heading: kart.heading,
    shift: 0,
  };
}

/**
 * One step of a flight (`steer`: the player's steering, -1 left .. 1 right (its
 * heading growing), 0 an AI):
 * the kart moved along its arc; at its end the next bouncer's arc from there, or the
 * landing. Returns the flight going on, or null: landed (the kart on its arc's end,
 * its heading the arc's way)
 */
export function stepFlight(
  bouncers: readonly Bouncer[],
  flight: Flight,
  kart: BounceKart,
  steer = 0
): Flight | null {
  const b = bouncers[flight.index];
  flight.step++;
  flight.shift = Math.max(
    -b.steer,
    Math.min(b.steer, flight.shift + steer * STEER_RATE)
  );
  const pose = flightPose(b, flight);
  if (kart.prevH !== undefined) {
    kart.prevH = kart.h;
  }
  kart.x = pose.x;
  kart.y = pose.y;
  kart.h = pose.z;
  kart.heading = pose.heading;
  if (kart.rotation !== undefined) {
    kart.rotation = pose.heading;
  }
  if (kart.angle !== undefined) {
    kart.angle = (pose.heading * Math.PI) / 180;
  }
  if (kart.vz !== undefined) {
    kart.vz = 0;
  }
  if (b.beam) {
    beamHold(kart);
  }
  kart.airborne = true;
  if (flight.step < arcSteps(b)) {
    return flight;
  }
  if (b.next >= 0 && b.next < bouncers.length) {
    return startFlight(bouncers, b.next, kart);
  }
  return null;
}

/** Every kart in the air from a list of bouncers */
export class Bounces {
  private readonly flights = new Map<BounceKart, Flight>();

  constructor(private readonly bouncers: readonly Bouncer[]) {}

  flying(kart: BounceKart): boolean {
    return this.flights.has(kart);
  }

  /** In a beam (le Vaisseau alien's tractor beam), not on a bounce's arc */
  beaming(kart: BounceKart): boolean {
    const flight = this.flights.get(kart);
    return flight !== undefined && !!this.bouncers[flight.index]?.beam;
  }

  /**
   * A kart in a teleporter's light: how veiled the screen is (0..1, whole on its
   * last step), 0 elsewhere
   */
  veil(kart: BounceKart): number {
    const flight = this.flights.get(kart);
    const b = flight ? this.bouncers[flight.index] : undefined;
    return flight && b?.teleport ? teleportVeil(b, flight) : 0;
  }

  /** The flights, as they are (a race together's state, a debug view) */
  flight(kart: BounceKart): Flight | undefined {
    return this.flights.get(kart);
  }

  /**
   * A physics step: the karts in the air moved on their arcs (`landed` once down),
   * the karts on a pad thrown (`thrown`); `steerOf`: a kart's steering; `beams`:
   * the beams take karts (not in a race)
   */
  tick<K extends BounceKart>(
    karts: readonly K[],
    steerOf: (kart: K) => number,
    landed: (kart: K) => void,
    thrown?: (kart: K) => void,
    beams = true
  ) {
    for (const kart of karts) {
      const flight = this.flights.get(kart);
      if (flight) {
        const next = stepFlight(this.bouncers, flight, kart, steerOf(kart));
        if (next) {
          this.flights.set(kart, next);
          // (thrown again by the next pad of its chain)
          if (next.index !== flight.index) {
            thrown?.(kart);
          }
        } else {
          this.flights.delete(kart);
          landed(kart);
        }
        continue;
      }
      const pad = padUnder(this.bouncers, kart, beams);
      if (pad >= 0) {
        this.flights.set(kart, startFlight(this.bouncers, pad, kart));
        if (this.bouncers[pad].beam) {
          beamHold(kart);
        }
        thrown?.(kart);
      }
    }
  }

  /** A kart put elsewhere (a respawn, the race's end): out of the air */
  cancel(kart: BounceKart) {
    this.flights.delete(kart);
  }

  clear() {
    this.flights.clear();
  }
}
