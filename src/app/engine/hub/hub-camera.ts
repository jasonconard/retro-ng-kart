import { Vector3 } from "three";

/**
 * The island's views (V, the pad's left stick pressed, the touch button by the
 * pause): the chase camera as it always was (the default), a closer and lower one,
 * the pilot's eyes, and a cinema camera (GTA's): shots cut every few seconds, black
 * bars above and below. Whatever the view, the kart is steered as seen from itself
 * (left is the kart's left), never from the screen.
 */
export type HubView = "chase" | "close" | "first" | "cinema";

/** The views in the order V goes through them */
export const HUB_VIEWS: readonly HubView[] = [
  "chase",
  "close",
  "first",
  "cinema",
];

/** Each view's name, shown a moment when it is chosen */
export const HUB_VIEW_LABELS: Record<HubView, string> = {
  chase: "Vue normale",
  close: "Vue proche",
  first: "Vue pilote",
  cinema: "Vue cinéma",
};

/** The view after this one (back to the first after the last) */
export function nextHubView(view: HubView): HubView {
  const i = HUB_VIEWS.indexOf(view);
  return HUB_VIEWS[(i + 1) % HUB_VIEWS.length];
}

/** A saved value as a view (anything else: the default one) */
export function hubViewOf(value: unknown): HubView {
  return HUB_VIEWS.includes(value as HubView) ? (value as HubView) : "chase";
}

/** Each view's field of view (degrees, vertical): the chase camera's own is 100 */
export const HUB_VIEW_FOV: Record<HubView, number> = {
  chase: 100,
  close: 92,
  first: 84,
  cinema: 58,
};

/**
 * The cinema's shots seen at least this wide across (degrees): a phone held upright
 * (a narrow screen) sees them wider, the kart kept in the frame
 */
export const CINEMA_MIN_WIDTH = 56;

/** A view's vertical field of view (degrees) on a screen this wide for its height */
export function hubViewFov(view: HubView, aspect: number): number {
  const fov = HUB_VIEW_FOV[view];
  if (view !== "cinema" || !(aspect > 0)) {
    return fov;
  }
  const across = Math.tan((CINEMA_MIN_WIDTH * Math.PI) / 360) / aspect;
  return Math.max(fov, (Math.atan(across) * 360) / Math.PI);
}

/**
 * The chase camera's distance behind the kart (px): further than the races' on their
 * maps (CAMERA_BACK), the island's karts being bigger (kart-bumps.ts ISLAND_KART_SIZE)
 */
export const CHASE_BACK = -10;
/** The close view: the camera's distance behind the kart and height (px) */
export const CLOSE_BACK = -7;
export const CLOSE_HEIGHT = 6.5;
/**
 * The pilot's view: its eyes this far up the kart's model (share of its height:
 * the helmet's visor) and this far ahead of the kart's foot (px); the road seen
 * this far down (px, at the chase camera's focus distance)
 */
export const EYE_SHARE = 0.78;
export const EYE_AHEAD = 0.6;
export const EYE_LOOK_DOWN = 3.5;

// ---- The chase camera's pitch ----

/** px: the road read this far ahead of the kart for the camera's pitch */
export const CAMERA_SLOPE_PROBE = 46;
/** The aim's rise (px) for each px the road climbs over the probe's length */
export const CAMERA_SLOPE_LOOK = 0.9;
/**
 * px: a step of the road ahead falling more than this is a brink (a jump's lip, a
 * deck's end, a bank): read no further (hub-tunnels.ts heightToward's `drop`)
 */
export const CAMERA_EDGE_DROP = 12;
/**
 * px: the aim raised or lowered this much at most (a 68 % slope over the probe:
 * the steepest decks' 63 % within it), the camera never diving at a void
 */
export const CAMERA_PITCH_MAX = 28;

/**
 * The chase camera's aim raised (px, negative: lowered) for the road `ahead`'s
 * height, CAMERA_SLOPE_PROBE px ahead of the kart on its `ground`: following its
 * slope, bounded; level in the air (a jump's flight: the horizon kept)
 */
export function cameraSlopePitch(
  ground: number,
  ahead: number,
  airborne: boolean
): number {
  if (airborne || !Number.isFinite(ahead - ground)) {
    return 0;
  }
  const pitch = (ahead - ground) * CAMERA_SLOPE_LOOK;
  return Math.max(-CAMERA_PITCH_MAX, Math.min(CAMERA_PITCH_MAX, pitch));
}

// ---- The chase camera and the walls ----

/** px: a solid this wide on both sides of the camera's line is a wall, not a post */
const WALL_HALF = 3;
/** px: the camera kept this far in front of a wall, never nearer the kart's foot */
const WALL_GAP = 1.5;
const WALL_NEAREST = 4.5;

/**
 * How far (px) to pull the camera at (cx, cy), `cz` high, toward the kart at (kx, ky)
 * for no wall to stand between them (a kart stopped with its back to a hall's wall: the
 * camera was in it, or behind it); `topAt`: the top of the solids at a point
 * (-Infinity: none). A post, a trunk, a wall lower than the camera: left alone
 */
export function wallPull(
  topAt: (x: number, y: number) => number,
  kx: number,
  ky: number,
  cx: number,
  cy: number,
  cz: number
): number {
  const length = Math.hypot(cx - kx, cy - ky);
  if (length <= WALL_NEAREST) {
    return 0;
  }
  const ux = (cx - kx) / length;
  const uy = (cy - ky) / length;
  const high = (x: number, y: number) => topAt(x, y) > cz - WALL_GAP;
  for (let d = 1; d < length + WALL_GAP; d++) {
    const x = kx + ux * d;
    const y = ky + uy * d;
    if (
      high(x, y) &&
      high(x - uy * WALL_HALF, y + ux * WALL_HALF) &&
      high(x + uy * WALL_HALF, y - ux * WALL_HALF)
    ) {
      return length - Math.max(WALL_NEAREST, Math.min(length, d - WALL_GAP));
    }
  }
  return 0;
}

// ---- The cinema camera ----

export type CinemaShot = "side" | "low" | "roadside" | "aerial" | "offset";

const SHOTS: readonly CinemaShot[] = [
  "side",
  "low",
  "roadside",
  "aerial",
  "offset",
];

/** A shot lasts this long (ms), more or less (CUT_SPREAD) */
const SHOT_TIME = 4200;
const CUT_SPREAD = 2600;
/** The camera this far over the ground, the props' tops, the water (px) */
export const CINEMA_CLEARANCE = 1.2;
/** A kart hidden from the camera this long (ms): cut to another shot */
const BLOCKED_CUT = 250;
/** The line from the camera to the kart checked at this many points */
const SIGHT_SAMPLES = 8;
/** The kart moved this far in a frame (a respawn, a teleport): a new shot (px) */
const JUMP_CUT = 60;
/** The heading the following shots keep to, smoothed (ms) */
const HEADING_SMOOTHING = 380;
/** Their height, smoothed (ms; never under the ground's) */
const HEIGHT_SMOOTHING = 220;
/** The roadside shot: cut once the kart is this far from it (px) */
const ROADSIDE_GONE = 85;

/** Where the kart is (scene px: the map's y is the scene's -y) and where it goes */
export interface CinemaKart {
  x: number;
  y: number;
  /** Its ground's height (px) */
  z: number;
  /** Its heading (radians, scene: forward is (cos, sin)) */
  heading: number;
  /** Its speed (px per second) */
  speed: number;
}

/**
 * The height (px) the camera must stay over at the scene's (x, y): the relief, the
 * props' solids, the decks, the water. Not finite: unknown, the camera kept away
 */
export type CinemaGround = (x: number, y: number) => number;

/**
 * The cinema camera: shots that cut every few seconds (a travelling along the kart,
 * a camera low at the ground's level, a fixed one by the road watching it go by, an
 * aerial one, an offset chase), never through the relief nor the props (the ground
 * read under it), the kart kept in sight (the line to it checked; hidden, a cut).
 * No shot framed (a tunnel, a deck over the kart...): `update` says false, the hub
 * uses its chase camera. Costs a few ground reads per frame, no other rendering.
 */
export class HubCinema {
  readonly position = new Vector3();
  readonly target = new Vector3();
  shot: CinemaShot | null = null;
  /** The shot that ran before (the next cut picks another one) */
  private previous: CinemaShot | null = null;
  /** When the shot cuts (ms) */
  private until = 0;
  /** Which side of the kart (+1 its left, -1 its right) */
  private side = 1;
  private heading = 0;
  private height = 0;
  private blocked = 0;
  private readonly anchor = new Vector3();
  private readonly last = new Vector3(Number.NaN, 0, 0);
  private readonly probe = new Vector3();
  private readonly eye = new Vector3();

  constructor(private readonly random: () => number = Math.random) {}

  /** Starts again with a new shot (the view chosen again, a respawn) */
  reset() {
    this.shot = null;
    this.last.x = Number.NaN;
  }

  /**
   * The camera for this frame (`position`, `target`); false: no shot frames the
   * kart now (the chase camera instead)
   */
  update(
    kart: CinemaKart,
    now: number,
    delta: number,
    ground: CinemaGround
  ): boolean {
    const moved = Number.isNaN(this.last.x)
      ? Infinity
      : Math.hypot(kart.x - this.last.x, kart.y - this.last.y);
    this.last.set(kart.x, kart.y, kart.z);
    if (moved > JUMP_CUT) {
      this.shot = null;
    }
    if (this.shot) {
      const turn = angleTo(this.heading, kart.heading);
      this.heading += turn * (1 - Math.exp(-delta / HEADING_SMOOTHING));
      this.frame(this.shot, kart, ground, delta, false);
      this.blocked = this.hidden(kart, ground) ? this.blocked + delta : 0;
      if (
        now >= this.until ||
        this.blocked > BLOCKED_CUT ||
        (this.shot === "roadside" && this.gone(kart))
      ) {
        this.shot = null;
      }
    }
    if (!this.shot) {
      return this.cut(kart, now, ground);
    }
    return true;
  }

  /** A new shot (another one than the last), the first that sees the kart */
  private cut(kart: CinemaKart, now: number, ground: CinemaGround): boolean {
    const was = this.previous;
    const order = [...SHOTS].sort(() => this.random() - 0.5);
    // (the last one at the end: another one if any can)
    order.sort((a, b) => Number(a === was) - Number(b === was));
    this.heading = kart.heading;
    for (const shot of order) {
      this.side = this.random() < 0.5 ? 1 : -1;
      this.frame(shot, kart, ground, 0, true);
      if (!this.hidden(kart, ground)) {
        this.shot = shot;
        this.previous = shot;
        this.until = now + SHOT_TIME + this.random() * CUT_SPREAD;
        this.blocked = 0;
        return true;
      }
    }
    this.shot = null;
    return false;
  }

  /** The kart too far past the roadside camera (or never coming to it) */
  private gone(kart: CinemaKart): boolean {
    return (
      Math.hypot(kart.x - this.anchor.x, kart.y - this.anchor.y) > ROADSIDE_GONE
    );
  }

  /** The shot's camera and target, from the kart (`fresh`: its first frame) */
  private frame(
    shot: CinemaShot,
    kart: CinemaKart,
    ground: CinemaGround,
    delta: number,
    fresh: boolean
  ) {
    const c = Math.cos(this.heading);
    const s = Math.sin(this.heading);
    // (the kart's left, across its heading)
    const lx = -s * this.side;
    const ly = c * this.side;
    const p = this.position;
    const t = this.target;
    let z: number;
    switch (shot) {
      case "side":
        // A travelling alongside, a little ahead
        p.set(kart.x + lx * 17 + c * 3, kart.y + ly * 17 + s * 3, 0);
        z = kart.z + 4;
        t.set(kart.x + c * 2, kart.y + s * 2, kart.z + 1.5);
        break;
      case "low":
        // Low at the ground, behind and beside: the road rushing by
        p.set(kart.x - c * 13 + lx * 4, kart.y - s * 13 + ly * 4, 0);
        z = kart.z + CINEMA_CLEARANCE;
        t.set(kart.x + c * 9, kart.y + s * 9, kart.z + 1.8);
        break;
      case "roadside": {
        // Fixed by the road ahead, watching the kart come and go
        if (fresh) {
          const ahead = Math.min(46, Math.max(22, kart.speed));
          this.anchor.set(
            kart.x + c * ahead + lx * 13,
            kart.y + s * ahead + ly * 13,
            0
          );
          this.anchor.z =
            safeHeight(ground(this.anchor.x, this.anchor.y)) + 3.5;
        }
        p.copy(this.anchor);
        t.set(kart.x, kart.y, kart.z + 1.5);
        this.height = p.z;
        return;
      }
      case "aerial":
        // High behind, following
        p.set(kart.x - c * 20, kart.y - s * 20, 0);
        z = kart.z + 28;
        t.set(kart.x + c * 12, kart.y + s * 12, kart.z);
        break;
      case "offset":
      default:
        // A chase from behind, off to one side
        p.set(kart.x - c * 15 + lx * 7, kart.y - s * 15 + ly * 7, 0);
        z = kart.z + 7;
        t.set(kart.x + c * 18, kart.y + s * 18, kart.z + 1);
        break;
    }
    this.height = fresh
      ? z
      : this.height +
        (z - this.height) * (1 - Math.exp(-delta / HEIGHT_SMOOTHING));
    p.z = Math.max(
      this.height,
      safeHeight(ground(p.x, p.y)) + CINEMA_CLEARANCE
    );
  }

  /**
   * Something between the camera and the kart (the line to the kart's middle read at
   * SIGHT_SAMPLES points: the ground or a prop over it), or the camera itself where
   * the ground is unknown
   */
  private hidden(kart: CinemaKart, ground: CinemaGround): boolean {
    const p = this.position;
    if (!Number.isFinite(ground(p.x, p.y))) {
      return true;
    }
    const eye = this.eye.set(kart.x, kart.y, kart.z + 1.5);
    for (let i = 1; i < SIGHT_SAMPLES; i++) {
      const at = this.probe.lerpVectors(p, eye, i / SIGHT_SAMPLES);
      const top = ground(at.x, at.y);
      if (!Number.isFinite(top) || top > at.z) {
        return true;
      }
    }
    return false;
  }
}

/** A height read as a number to stay over (unknown: very high, the shot refused) */
function safeHeight(h: number): number {
  return Number.isFinite(h) ? h : 1e6;
}

/** The shortest turn from one angle to another (radians, -π..π) */
function angleTo(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) {
    d -= Math.PI * 2;
  } else if (d < -Math.PI) {
    d += Math.PI * 2;
  }
  return d;
}
