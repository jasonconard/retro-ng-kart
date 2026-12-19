/**
 * Lava Works' dangers (tools/hub/lava_hazards.py): the ladles pouring molten iron over
 * the foundry's high deck, the lava spouts by the track's edge, the bombs of the lake's
 * chimney. Their settings and their pure logic (timing from the race clock, where they
 * hit), tested on their own; their visuals: lava-traps.ts.
 *
 * As every trap (trap.ts): map pixels for the positions, world units for the heights,
 * ms for the times, a loop of `period` ms shifted by `phase`: the same race time gives
 * the same state. Each one has its track's height (`z`): a kart on another level
 * (a deck over it, the ground under a deck) is left alone.
 */
import { cycleTime, FiringState, firingState, Point2 } from "./trap";

/**
 * A ladle of molten iron on its portal straddling the track (hub-props.ts LAVA_WORKS
 * `ladle`, its legs either side of the road): it tips its pot over a band of the road
 * now and then, half its width or all of it in turn (`pours`), and rights it
 */
export interface LadleTrap {
  type: "ladle";
  /** The portal's middle on the road's line (map pixels), the road's height there */
  x: number;
  y: number;
  z: number;
  /** The road's way under it (map degrees: 0 +x, 90 +y): the pot pours ahead */
  angle: number;
  /** The road's rise per px along (the band's height ahead) */
  grade?: number;
  /** Half the road's width (map pixels) */
  half: number;
  period: number;
  phase?: number;
  /** Each pour's side in turn: -1 the left half (of the way), 1 the right, 0 both */
  pours: number[];
}

/** A spout of lava by the road's edge, throwing an arc of lava over it now and then */
export interface SpoutTrap {
  type: "spout";
  /** Its vent beside the road (map pixels) */
  vent: [number, number];
  /** Where its lava falls on the road, how far round (map pixels), the road's height */
  to: [number, number];
  radius: number;
  z: number;
  period: number;
  /** How long it spurts, from the start of the loop */
  on: number;
  phase?: number;
}

/**
 * The lake's chimney throwing lava bombs (world/volcano.ts's), one on each zone of the
 * track an eruption, every `period` ms from `phase` on
 */
export interface BombsTrap {
  type: "bombs";
  /** The chimney's mouth (map pixels), its height, its radius */
  vent: [number, number];
  top: number;
  mouth: number;
  /** Where they fall: x, y, z (the track's height there), x, y, z... zone by zone */
  targets: number[];
  /** The targets of each zone, in their order */
  zones: number[];
  period: number;
  phase?: number;
}

export type LavaTrap = LadleTrap | SpoutTrap | BombsTrap;

export function isLavaTrap(trap: { type: string }): trap is LavaTrap {
  return (
    trap.type === "ladle" || trap.type === "spout" || trap.type === "bombs"
  );
}

// ---- A kart's level ----

/** A kart this far above or under a danger's track (world units) is on another level */
export const LEVEL_REACH = 12;
/** ...this high over its track, it flies over the lava (a jump) */
export const LAVA_CLEAR = 7;

/** A kart at height h on the danger's level (on its track, not flying over it) */
export function onLevel(h: number, z: number): boolean {
  return !Number.isNaN(h) && h - z < LAVA_CLEAR && z - h < LEVEL_REACH;
}

// ---- The ladle ----

/**
 * The ladle's model (hub-props.ts LAVA_WORKS.ladle, model units): its legs at y ±
 * `legs`, its beam's top, its pot's tilt axis (along y) through (x, z) `pivot`, its
 * lip (x, z); drawn SCALE map px a unit (its legs clear of a 52 px half road's rails)
 */
export const LADLE_MODEL = {
  legs: 21,
  beam: 54,
  pivot: [0, 34],
  lip: [17, 46],
} as const;
export const LADLE_SCALE = 3.1;
/** Its warning (the pot shivers and glows, its shadow on the road), its tilt (ms) */
export const LADLE_WARN = 1500;
export const LADLE_TILT = 450;
/** Its pour (ms: the road burning under it), its righting */
export const LADLE_POUR = 2000;
export const LADLE_BACK = 800;
/** The pot's tilt as it pours (rad) */
export const LADLE_TIPPED = 1;
/** The band poured on: its length along the road (map pixels) */
export const LADLE_BAND = 40;
/** A kart's half size (map pixels): touched this far from the band */
const KART_REACH = 4;

export type LadleStage =
  "idle" | "warning" | "tilting" | "pouring" | "righting";

export interface LadleState {
  stage: LadleStage;
  /** 0..1 in the stage */
  progress: number;
  /** The pot's tilt now, 0..1 of LADLE_TIPPED */
  tilt: number;
  /** This loop's pour's side: -1 the left half, 1 the right, 0 both */
  side: number;
}

/** Where a ladle is in its loop: warning, tipping, pouring, righting, at rest */
export function ladleState(trap: LadleTrap, t: number): LadleState {
  const period = Math.max(
    LADLE_WARN + LADLE_TILT + LADLE_POUR + LADLE_BACK,
    trap.period
  );
  const phase = trap.phase ?? 0;
  const loop = Math.floor((t - phase) / period);
  const pours = trap.pours.length > 0 ? trap.pours : [0];
  const side = pours[((loop % pours.length) + pours.length) % pours.length];
  const c = cycleTime(t, period, phase);
  if (c < LADLE_WARN) {
    return { stage: "warning", progress: c / LADLE_WARN, tilt: 0, side };
  }
  let at = c - LADLE_WARN;
  if (at < LADLE_TILT) {
    const p = at / LADLE_TILT;
    // (slowly at first, then all at once)
    return { stage: "tilting", progress: p, tilt: p * p, side };
  }
  at -= LADLE_TILT;
  if (at < LADLE_POUR) {
    return { stage: "pouring", progress: at / LADLE_POUR, tilt: 1, side };
  }
  at -= LADLE_POUR;
  if (at < LADLE_BACK) {
    const p = at / LADLE_BACK;
    return { stage: "righting", progress: p, tilt: 1 - p * (2 - p), side };
  }
  return { stage: "idle", progress: 0, tilt: 0, side };
}

/** The ladle's lip ahead of its portal along the road (map pixels), tipped as `tilt` */
export function ladleReach(tilt = 1): { along: number; height: number } {
  const [px, pz] = LADLE_MODEL.pivot;
  const [lx, lz] = LADLE_MODEL.lip;
  const a = LADLE_TIPPED * tilt;
  const dx = lx - px;
  const dz = lz - pz;
  return {
    along: (px + dx * Math.cos(a) + dz * Math.sin(a)) * LADLE_SCALE,
    height: (pz - dx * Math.sin(a) + dz * Math.cos(a)) * LADLE_SCALE,
  };
}

/** The road's frame at the ladle: its way, its left (map pixels, y down) */
export function ladleFrame(trap: LadleTrap): { way: Point2; left: Point2 } {
  const a = (trap.angle * Math.PI) / 180;
  const way: Point2 = [Math.cos(a), Math.sin(a)];
  return { way, left: [way[1], -way[0]] };
}

/**
 * The band a pour burns (in the road's frame at the portal: along it, across it to
 * its left), its middle's height
 */
export function ladleBand(
  trap: LadleTrap,
  side: number
): { from: number; to: number; left: number; right: number; z: number } {
  const along = ladleReach().along;
  return {
    from: along - LADLE_BAND / 2,
    to: along + LADLE_BAND / 2,
    left: side > 0 ? 0 : trap.half,
    right: side < 0 ? 0 : trap.half,
    z: trap.z + (trap.grade ?? 0) * along,
  };
}

/** Is (x, y) in the band the pour of `side` burns (a kart's size round it) */
export function inLadleBand(
  trap: LadleTrap,
  side: number,
  x: number,
  y: number
): boolean {
  const { way, left } = ladleFrame(trap);
  const dx = x - trap.x;
  const dy = y - trap.y;
  const along = dx * way[0] + dy * way[1];
  const across = dx * left[0] + dy * left[1];
  const band = ladleBand(trap, side);
  return (
    along > band.from - KART_REACH &&
    along < band.to + KART_REACH &&
    across < band.left + KART_REACH &&
    across > -band.right - KART_REACH
  );
}

/**
 * Along the ray from o (unit d), in and out of the band of `side` (a margin round it),
 * null: it misses it
 */
export function rayLadleBand(
  trap: LadleTrap,
  side: number,
  o: Point2,
  d: Point2,
  margin = 3
): [number, number] | null {
  const { way, left } = ladleFrame(trap);
  const band = ladleBand(trap, side);
  // (the ray in the band's frame: along, across)
  const ox = (o[0] - trap.x) * way[0] + (o[1] - trap.y) * way[1];
  const oy = (o[0] - trap.x) * left[0] + (o[1] - trap.y) * left[1];
  const dx = d[0] * way[0] + d[1] * way[1];
  const dy = d[0] * left[0] + d[1] * left[1];
  let near = -Infinity;
  let far = Infinity;
  const spans: [number, number, number, number][] = [
    [ox, dx, band.from - margin, band.to + margin],
    [oy, dy, -band.right - margin, band.left + margin],
  ];
  for (const [p, v, min, max] of spans) {
    if (Math.abs(v) < 1e-9) {
      if (p <= min || p >= max) {
        return null;
      }
      continue;
    }
    let t1 = (min - p) / v;
    let t2 = (max - p) / v;
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
    }
    near = Math.max(near, t1);
    far = Math.min(far, t2);
  }
  return near > far || far < 0 ? null : [near, far];
}

// ---- The spout ----

/** A spout's warning: its vent bubbles and glows, its lava's shadow on the road (ms) */
export const SPOUT_WARN = 1500;

export function spoutState(trap: SpoutTrap, t: number): FiringState {
  return firingState(t, trap.period, trap.on, trap.phase ?? 0, SPOUT_WARN);
}

// ---- The bombs ----

/** A bomb's flight and the time between two of an eruption (world/volcano.ts's) */
export { BOMB_FLIGHT, BOMB_STAGGER, BOMB_BLAST } from "../world/volcano";

/** The eruption under way at race time t (its index, from 0), -1 before the first */
export function eruptionAt(trap: BombsTrap, t: number): number {
  const period = Math.max(1, trap.period);
  return Math.floor((t - (trap.phase ?? 0)) / period);
}

/** When the eruption k starts (race time) */
export function eruptionStart(trap: BombsTrap, k: number): number {
  return (trap.phase ?? 0) + k * Math.max(1, trap.period);
}

/**
 * The eruption k's bombs, in their order (one a zone, its target the next one of the
 * zone's each eruption): x, y (map pixels), z (the track's height there)
 */
export function eruptionTargets(
  trap: BombsTrap,
  k: number
): [number, number, number][] {
  const out: [number, number, number][] = [];
  let first = 0;
  trap.zones.forEach((count, zone) => {
    if (count > 0) {
      const i = first + ((((k + zone) % count) + count) % count);
      const [x, y, z] = trap.targets.slice(i * 3, i * 3 + 3);
      if (z !== undefined) {
        out.push([x, y, z]);
      }
    }
    first += count;
  });
  return out;
}
