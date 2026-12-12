import { Camera, Object3D, Quaternion, Sprite, Vector3 } from "three";
import { AntiGravity, SurfacePose } from "./antigravity";

const Z = new Vector3(0, 0, 1);

/**
 * What lies on the road (a slick, a ring) is drawn this much higher on a section: its
 * surface's sheet is itself drawn a little above the map's (AntiGravityView's lift)
 */
export const SHEET_CLEARANCE = 0.3;

/**
 * Where a point `height` above the flat ground (world z `ground`) over the map
 * position (x, y) is drawn on an anti-gravity section (its pose there): moved to the
 * surface's point, then along its normal. The karts' own move (AntiGravityRig): the
 * flat place turned round the ground's point to the normal, shifted onto the surface.
 */
export function surfacePoint(
  pose: SurfacePose,
  x: number,
  y: number,
  ground: number,
  height: number,
  out: Vector3
): Vector3 {
  return out.set(
    x + pose.shiftX + pose.nx * height,
    -(y + pose.shiftY) + pose.ny * height,
    ground + pose.lift + pose.nz * height
  );
}

/**
 * Lays what is not a kart on a circuit's anti-gravity sections: the item boxes, the
 * objects dropped or thrown, the rings, the decor standing on the road. Off the
 * sections nothing changes (one test per call, the zones' boxes first: cheap).
 */
export class SurfacePlacer {
  /** The last pose read (place's) */
  readonly pose: SurfacePose = AntiGravity.blank();
  private readonly normal = new Vector3();
  private readonly turn = new Quaternion();
  private readonly spin = new Quaternion();

  constructor(readonly track: AntiGravity) {}

  /**
   * The pose at the map position (x, y), null off the sections. `level`: the height
   * of the ground what is placed there is on (the island's: a sheet lying under
   * driven ground holds only what is at its own height, world/antigravity.ts)
   */
  poseAt(x: number, y: number, level?: number): SurfacePose | null {
    return this.track.pose(x, y, this.pose, level) ? this.pose : null;
  }

  /**
   * The world point `height` above the ground (world z `ground`) over the map
   * position (x, y) on a section's surface, in `out`: true. Off the sections: false,
   * `out` left as it was.
   */
  at(x: number, y: number, ground: number, height: number, out: Vector3) {
    const pose = this.poseAt(x, y, ground);
    if (!pose) {
      return false;
    }
    surfacePoint(pose, x, y, ground, height, out);
    return true;
  }

  /**
   * The object over the map position (x, y), `height` above the ground (world z
   * `ground`), on the section's surface: true. Off the sections: false, its position
   * left as it was (the caller's flat place). `orient`: a mesh lying on the road (a
   * slick, a ring) turned to the surface's normal, `spin` its own turn round it
   * (radians), lifted clear of the surface's sheet. A sprite (it faces the camera)
   * stands on the surface: its up turned on screen to the surface's normal
   * (standOn), upright again off the sections.
   */
  place(
    obj: Object3D,
    x: number,
    y: number,
    ground: number,
    height: number,
    orient = false,
    spin = 0
  ): boolean {
    const pose = this.poseAt(x, y, ground);
    if (!pose) {
      if (orient) {
        obj.quaternion.setFromAxisAngle(Z, spin);
      }
      if (obj instanceof Sprite) {
        standOn(obj, null);
      }
      return false;
    }
    if (obj instanceof Sprite) {
      standOn(obj, pose);
    }
    surfacePoint(
      pose,
      x,
      y,
      ground,
      orient ? height + SHEET_CLEARANCE : height,
      obj.position
    );
    if (orient) {
      this.normal.set(pose.nx, pose.ny, pose.nz);
      this.turn.setFromUnitVectors(Z, this.normal);
      this.spin.setFromAxisAngle(Z, spin);
      obj.quaternion.multiplyQuaternions(this.turn, this.spin);
    }
    return true;
  }
}

const UP = new Vector3();

/**
 * The point `height` above a kart's object, along its up (the surface's normal on an
 * anti-gravity section, where its object is turned to it; world z elsewhere): what it
 * carries over its head (a bomb, a flag, its hearts)
 */
export function aboveObject(
  obj: Object3D,
  height: number,
  out: Vector3
): Vector3 {
  UP.set(0, 0, height).applyQuaternion(obj.quaternion);
  return out.copy(obj.position).add(UP);
}

/** A sprite's surface normal (world axes), set while it stands on a section */
const NORMAL = "surfaceNormal";
/** The turn standOn gave its material (radians), taken back off the sections */
const LEAN = "surfaceLean";
/**
 * Below this length of the normal on screen (unit: seen side on), the sprite's up
 * blends toward the world's up: a wall seen face on (its normal toward the camera)
 * gives no way on screen
 */
const FACE_ON = 0.5;

const VIEW_NORMAL = new Vector3();
const VIEW_UP = new Vector3();
const WORLD_UP = new Vector3(0, 0, 1);

/**
 * A sprite on an anti-gravity section (its pose; null: off them) stands on it: when
 * drawn, its up turned on screen to the surface's normal, as if it were held to the
 * wall (seen from a kart on the wall, its camera rolled: upright; from a kart on the
 * flat, lying across the wall). Its material must be its own (the turn is its
 * rotation); a turn of its own (a spinning shuriken) is kept.
 */
export function standOn(sprite: Sprite, pose: SurfacePose | null) {
  const data = sprite.userData as {
    [NORMAL]?: Vector3 | null;
    [LEAN]?: number;
  };
  if (!pose) {
    if (data[NORMAL]) {
      data[NORMAL] = null;
      sprite.material.rotation -= data[LEAN] ?? 0;
      data[LEAN] = 0;
    }
    return;
  }
  if (!data[NORMAL]) {
    data[NORMAL] = new Vector3();
    data[LEAN] ??= 0;
    sprite.onBeforeRender = leanToNormal;
  }
  data[NORMAL].set(pose.nx, pose.ny, pose.nz);
}

/**
 * The turn on screen (radians, a sprite material's rotation) that brings a sprite's
 * up onto the surface's normal (world axes) seen by the camera (its matrices up to
 * date: the renderer's)
 */
export function screenLean(normal: Vector3, camera: Camera): number {
  const view = camera.matrixWorldInverse;
  VIEW_NORMAL.copy(normal).transformDirection(view);
  VIEW_UP.copy(WORLD_UP).transformDirection(view);
  const seen = Math.hypot(VIEW_NORMAL.x, VIEW_NORMAL.y);
  const blend = Math.max(0, 1 - seen / FACE_ON) ** 2;
  const ux = VIEW_NORMAL.x + VIEW_UP.x * blend;
  const uy = VIEW_NORMAL.y + VIEW_UP.y * blend;
  if (ux * ux + uy * uy < 1e-8) {
    return 0;
  }
  // (a sprite's rotation r turns its up (0, 1) to (-sin r, cos r) on screen)
  return Math.atan2(-ux, uy);
}

/** A sprite's onBeforeRender while it stands on a section: its lean for this camera */
function leanToNormal(this: Sprite, ...args: unknown[]) {
  const camera = args[2] as Camera;
  const data = this.userData as { [NORMAL]?: Vector3 | null; [LEAN]?: number };
  const normal = data[NORMAL];
  if (!normal) {
    return;
  }
  const lean = screenLean(normal, camera);
  this.material.rotation += lean - (data[LEAN] ?? 0);
  data[LEAN] = lean;
}
