import { Vector3 } from "three";
import { CINEMA_CLEARANCE, CinemaGround, CinemaKart } from "../hub-camera";

/**
 * The scores' show (design « 10 · Scores », planche « plans caméra »): once its race
 * is over the player's kart drives on by itself (hub-race.ts autopilotActions), a
 * cinema camera films it and its pilot celebrates its place.
 * - A win: a side travelling at the wheels' height (0-3 s, the hop and the fist up),
 *   a wide shot from the ground ahead looking up as it passes (3-7 s), then a slow
 *   orbit, high, looping (a turn in ORBIT_TURN).
 * - Another place: a calm 3/4 chase from behind (0-4 s, a small wave), then the orbit.
 * Clean cuts between the shots (no fade).
 */
export type ScoresMood = "victory" | "place";

export type ScoresShot = "side" | "low" | "chase" | "orbit";

/** A win's shots: the travelling until SIDE_END, the low shot until LOW_END (ms) */
export const SIDE_END = 3000;
export const LOW_END = 7000;
/** The low shot's camera where the kart will be this long after its start (s) */
export const LOW_REACH = 3;
/** Another place's chase until CHASE_END (ms) */
export const CHASE_END = 4000;
/** The orbit: a full turn in this long (ms) */
export const ORBIT_TURN = 12_000;

/**
 * Where the kart is put on the screen (-1…1 from its middle): left of the panel on
 * a wide screen (its x), over it on a phone upright (its y)
 */
export const FRAME_X = 0.38;
export const FRAME_Y = 0.4;

/** The mood of a place: a win, or the calmer one */
export function scoresMood(position: number): ScoresMood {
  return position === 1 ? "victory" : "place";
}

/** The shot `ms` after the finish, and when it began (ms) */
export function scoresShot(
  mood: ScoresMood,
  ms: number
): { shot: ScoresShot; since: number } {
  if (mood === "victory") {
    if (ms < SIDE_END) {
      return { shot: "side", since: 0 };
    }
    if (ms < LOW_END) {
      return { shot: "low", since: SIDE_END };
    }
    return { shot: "orbit", since: LOW_END };
  }
  return ms < CHASE_END
    ? { shot: "chase", since: 0 }
    : { shot: "orbit", since: CHASE_END };
}

/** The pilot's celebration at a time: how its kart is lifted, turned, its arm up */
export interface Celebration {
  /** Over the ground (px): a hop */
  lift: number;
  /** An extra turn (deg): the hop's trick */
  spin: number;
  /** 0…1: its arm raised (the fist, the wave) */
  arm: number;
}

/** A win's hop: from HOP_AT, HOP_TIME long, this high (px), again every HOP_EVERY */
export const HOP_AT = 450;
export const HOP_TIME = 800;
export const HOP_HEIGHT = 3.2;
export const HOP_EVERY = 6000;

/** The celebration `ms` after the finish */
export function celebration(mood: ScoresMood, ms: number): Celebration {
  if (ms < 0) {
    return { lift: 0, spin: 0, arm: 0 };
  }
  if (mood === "victory") {
    const t = ms < HOP_AT ? -1 : (ms - HOP_AT) % HOP_EVERY;
    const hop = t >= 0 && t < HOP_TIME ? t / HOP_TIME : -1;
    return {
      lift: hop >= 0 ? Math.sin(Math.PI * hop) * HOP_HEIGHT : 0,
      // (a full turn in the air, eased)
      spin: hop >= 0 ? 360 * (0.5 - Math.cos(Math.PI * hop) / 2) : 0,
      // (the fist up from the hop on)
      arm: ms < HOP_AT ? ms / HOP_AT : 1,
    };
  }
  // Another place: a small wave now and then (1-2.6 s, then every 8 s)
  const t = (ms - 1000) % 8000;
  const wave = ms >= 1000 && t < 1600 ? Math.sin((Math.PI * t) / 1600) : 0;
  return { lift: 0, spin: 0, arm: 0.55 * wave };
}

/**
 * The scores' camera: each frame its `position` and `target` from the kart (the
 * map's y is the scene's -y, as the cinema's), kept over the ground
 */
export class ScoresCamera {
  readonly position = new Vector3();
  readonly target = new Vector3();
  shot: ScoresShot | null = null;
  private heading = Number.NaN;
  /** The low shot's camera, put on the ground ahead of the kart */
  private readonly anchor = new Vector3();
  /** The orbit's angle at its start (rad, around the kart) */
  private orbitFrom = 0;

  reset() {
    this.shot = null;
    this.heading = Number.NaN;
  }

  update(
    kart: CinemaKart,
    mood: ScoresMood,
    ms: number,
    delta: number,
    ground: CinemaGround,
    lens?: { fov: number; aspect: number }
  ) {
    const { shot, since } = scoresShot(mood, ms);
    const fresh = shot !== this.shot;
    this.shot = shot;
    // (the heading smoothed: the following shots don't shake with the steering)
    if (Number.isNaN(this.heading) || fresh) {
      this.heading = kart.heading;
    } else {
      let d = (kart.heading - this.heading) % (Math.PI * 2);
      if (d > Math.PI) {
        d -= Math.PI * 2;
      } else if (d < -Math.PI) {
        d += Math.PI * 2;
      }
      this.heading += d * (1 - Math.exp(-delta / 400));
    }
    const c = Math.cos(this.heading);
    const s = Math.sin(this.heading);
    // (the kart's left)
    const lx = -s;
    const ly = c;
    const p = this.position;
    const t = this.target;
    switch (shot) {
      case "side":
        // At the wheels' height, alongside, the same speed
        p.set(
          kart.x + lx * 11 + c * 1.5,
          kart.y + ly * 11 + s * 1.5,
          kart.z + 1.4
        );
        t.set(kart.x + c * 1.5, kart.y + s * 1.5, kart.z + 1.6);
        break;
      case "low": {
        // On the ground ahead (fixed), looking up at the kart coming and going
        if (fresh) {
          // (where the kart will be near the shot's end: it comes, then goes by)
          const ahead = Math.min(140, Math.max(20, kart.speed * LOW_REACH));
          this.anchor.set(
            kart.x + c * ahead + lx * 4,
            kart.y + s * ahead + ly * 4,
            0
          );
          // (at the kart's road level: a deck over the relief is driven on, the
          // ground read under it may be the relief's)
          const h = ground(this.anchor.x, this.anchor.y);
          this.anchor.z =
            (Number.isFinite(h) && h > kart.z && h < kart.z + 3 ? h : kart.z) +
            0.7;
        }
        p.copy(this.anchor);
        t.set(kart.x, kart.y, kart.z + 3);
        break;
      }
      case "chase":
        // 3/4 behind, a little high
        p.set(kart.x - c * 13 + lx * 6, kart.y - s * 13 + ly * 6, kart.z + 5);
        t.set(kart.x + c * 3, kart.y + s * 3, kart.z + 2.5);
        break;
      case "orbit":
      default: {
        // High (3/4 from above) around the kart, a turn in ORBIT_TURN
        if (fresh) {
          // (from behind the kart on its left: the cut keeps the scene readable)
          this.orbitFrom = Math.atan2(-s + ly * 0.6, -c + lx * 0.6);
        }
        const a = this.orbitFrom + ((ms - since) / ORBIT_TURN) * Math.PI * 2;
        p.set(kart.x + Math.cos(a) * 11, kart.y + Math.sin(a) * 11, kart.z + 6);
        t.set(kart.x, kart.y, kart.z + 1.5);
        break;
      }
    }
    // (the kart framed beside the panel: left of it on a wide screen, over it on a
    // phone held upright; the target moved the other way)
    if (lens) {
      const fx = t.x - p.x;
      const fy = t.y - p.y;
      const flat = Math.hypot(fx, fy) || 1;
      const dist = Math.hypot(fx, fy, t.z - p.z);
      const tanY = Math.tan((lens.fov * Math.PI) / 360);
      if (lens.aspect >= 1) {
        const shift = FRAME_X * tanY * lens.aspect * dist;
        t.x += (fy / flat) * shift;
        t.y += (-fx / flat) * shift;
      } else {
        t.z -= FRAME_Y * tanY * dist;
      }
    }
    // (never under the ground nor the props)
    const floor = ground(p.x, p.y);
    if (Number.isFinite(floor)) {
      p.z = Math.max(
        p.z,
        floor + CINEMA_CLEARANCE * (shot === "low" ? 0.5 : 1)
      );
    }
  }
}
