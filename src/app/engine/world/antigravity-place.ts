import { Object3D, Quaternion, Vector3 } from "three";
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

  /** The pose at the map position (x, y), null off the sections */
  poseAt(x: number, y: number): SurfacePose | null {
    return this.track.pose(x, y, this.pose) ? this.pose : null;
  }

  /**
   * The object over the map position (x, y), `height` above the ground (world z
   * `ground`), on the section's surface: true. Off the sections: false, its position
   * left as it was (the caller's flat place). `orient`: a mesh lying on the road (a
   * slick, a ring) turned to the surface's normal, `spin` its own turn round it
   * (radians), lifted clear of the surface's sheet; a sprite (it faces the camera)
   * needs none.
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
    const pose = this.poseAt(x, y);
    if (!pose) {
      if (orient) {
        obj.quaternion.setFromAxisAngle(Z, spin);
      }
      return false;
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
