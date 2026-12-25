import type { PerspectiveCamera } from "three";
import { Quaternion, Vector3 } from "three";
import type { FaunaFocus } from "./hub-fauna-track";

/**
 * The focus (a phone, a tablet: in place of the discovery's rear-view mirror): held,
 * the game's own camera looks at the animal or the place just found and zooms in on
 * it, from over the kart; let go, it comes back behind it. No second image drawn.
 */

/** A discovery can still be looked at this long after it was told (ms) */
export const FOCUS_TIME = 15_000;
/** ...and no further than this from the kart (map px) */
export const FOCUS_REACH = 900;
/** Its way to the discovery and back (ms) */
const FOCUS_EASE = 320;
/** The camera's place: over the kart's foot (px), a little towards what it looks at */
const EYE_UP = 15;
const EYE_AHEAD = 10;
/** Its field of view at least (degrees: a far crab, not a telescope) */
const FOV_MIN = 9;
/** What it looks at fills this share of the image's height */
const FILL = 0.42;
/** The relief between kept this far under its line of sight, the eye raised at most */
const SIGHT_MARGIN = 4;
const LIFT_MAX = 140;
const SIGHT_STEPS = 10;
/** The eye's rise over the relief smoothed (ms) */
const LIFT_EASE = 180;

/** The field of view (degrees) for a sphere of `radius` at `distance`, `widest` at most */
export function focusFov(
  radius: number,
  distance: number,
  widest: number
): number {
  const half = Math.atan(radius / FILL / Math.max(1, distance));
  return Math.min(widest, Math.max(FOV_MIN, (half * 360) / Math.PI));
}

/** How far the eye must rise to see `aim` over the relief between them (px) */
export function focusLift(
  eye: Vector3,
  aim: { x: number; y: number; z: number },
  groundAt: (x: number, y: number) => number
): number {
  let lift = 0;
  // (the last steps left out: what it looks at stands on its own ground)
  for (let k = 0; k < SIGHT_STEPS - 1; k++) {
    const s = k / SIGHT_STEPS;
    const ground =
      groundAt(eye.x + (aim.x - eye.x) * s, -(eye.y + (aim.y - eye.y) * s)) +
      SIGHT_MARGIN;
    const line = eye.z + (aim.z - eye.z) * s;
    if (line < ground) {
      lift = Math.max(lift, (ground - line) / (1 - s));
    }
  }
  return Math.min(LIFT_MAX, lift);
}

export class HubFocus {
  /** Pressed by the player */
  held = false;
  /** How far it is on its way (0: the usual view, 1: on the discovery) */
  private level = 0;
  private lift = 0;
  private readonly eye = new Vector3();
  private readonly aim = new Vector3();
  private readonly from = new Quaternion();
  private readonly to = new Quaternion();
  private fov = 50;

  /** Is the camera moved by it */
  get active(): boolean {
    return this.level > 0;
  }

  reset() {
    this.held = false;
    this.level = 0;
    this.lift = 0;
  }

  /**
   * The camera, placed as usual for this frame, brought to what is looked at (`focus`,
   * null: nothing any more, on its way back), the kart at (x, y, z) (world)
   */
  apply(
    camera: PerspectiveCamera,
    focus: FaunaFocus | null,
    x: number,
    y: number,
    z: number,
    delta: number,
    groundAt: (x: number, y: number) => number
  ) {
    const on = this.held && focus !== null;
    const step = delta / FOCUS_EASE;
    this.level = on
      ? Math.min(1, this.level + step)
      : Math.max(0, this.level - step);
    if (this.level <= 0) {
      this.lift = 0;
      return;
    }
    const { eye, aim } = this;
    if (focus) {
      aim.set(focus.x, focus.y, focus.z);
      eye.set(x, y, z + EYE_UP);
      const away = Math.hypot(aim.x - x, aim.y - y);
      const ahead = Math.min(EYE_AHEAD, away * 0.3) / Math.max(1, away);
      eye.x += (aim.x - x) * ahead;
      eye.y += (aim.y - y) * ahead;
      // (under a roof, in a tunnel: never up through its rock)
      const wanted =
        focus.hall || focus.eye ? 0 : focusLift(eye, aim, groundAt);
      this.lift +=
        (wanted - this.lift) *
        (1 - Math.exp(-Math.min(delta, 100) / LIFT_EASE));
      eye.z += this.lift;
      this.fov = focusFov(focus.radius, eye.distanceTo(aim), camera.fov);
    }
    const t = this.level * this.level * (3 - 2 * this.level);
    this.from.copy(camera.quaternion);
    camera.position.lerp(eye, t);
    camera.lookAt(aim);
    // (three's slerp reads its end after writing its start: never the same object)
    this.to.copy(camera.quaternion);
    camera.quaternion.slerpQuaternions(this.from, this.to, t);
    camera.fov += (this.fov - camera.fov) * t;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
